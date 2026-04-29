import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { readSheet, appendRow, updateRow, deleteRow } from '../services/sheets';
import { useAuth } from './AuthContext';
import { v4 as uuid } from 'uuid';

export const SHEETS = {
  PROPERTIES:               'properties',
  CONTRACTS:                'contracts',
  TENANTS:                  'tenants',
  DEPOSITS:                 'deposits',
  RENT_RECORDS:             'rent_records',
  MGMT_FEE_RECORDS:         'mgmt_fee_records',
  LANDLORD_RENT_RECORDS:    'landlord_rent_records',
  MAINTENANCE:              'maintenance',
  ACTIVITY_LOG:             'activity_log',
  NOTIFICATION_RECIPIENTS:  'notification_recipients',
  LANDLORDS:                'landlords',
  MASTER_LEASES:            'master_leases',
  VENDORS:                  'vendors',
  VENDOR_CATEGORIES:        'vendor_categories'
};

// 各資料表的中文名稱
const TABLE_LABELS = {
  properties:             '物件',
  contracts:              '合約',
  tenants:                '房客',
  deposits:               '押金',
  rent_records:           '租金',
  mgmt_fee_records:       '管理費',
  landlord_rent_records:  '房東租金',
  maintenance:            '修繕',
  landlords:              '大房東',
  master_leases:          '主租合約',
  vendors:                '廠商',
  vendor_categories:      '廠商分類',
};

// 各資料表用來產生摘要的關鍵欄位
const TABLE_SUMMARY_FIELDS = {
  properties:             r => r.name,
  contracts:              r => `${r.propertyName} — ${r.tenantName}`,
  tenants:                r => r.name,
  deposits:               r => `${r.propertyName} — ${r.tenantName}`,
  rent_records:           r => `${r.propertyName} — ${r.tenantName} ${r.year}/${r.month}`,
  mgmt_fee_records:       r => `${r.propertyName} — ${r.tenantName} ${r.year}/${r.month}`,
  landlord_rent_records:  r => `${r.propertyName} — ${r.landlordName} ${r.year}/${r.month}`,
  maintenance:            r => `${r.propertyName} — ${r.category}`,
  landlords:              r => r.name,
  master_leases:          r => r.propertyId,
  vendors:                r => r.name,
  vendor_categories:      r => r.name,
};

// 計算兩個物件之間有哪些欄位有差異（before/after）
function diffRecords(before, after) {
  const changed = {};
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of allKeys) {
    if (key === 'id' || key === 'createdAt') continue;
    if (String(before[key] ?? '') !== String(after[key] ?? '')) {
      changed[key] = { before: before[key] ?? '', after: after[key] ?? '' };
    }
  }
  return changed;
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { user, apisReady } = useAuth();

  const [data, setData] = useState({
    properties: [], contracts: [], tenants: [],
    deposits: [], rent_records: [], mgmt_fee_records: [],
    landlord_rent_records: [],
    maintenance: [], activity_log: [],
    landlords: [], master_leases: [],
    vendors: [], vendor_categories: []
  });
  const [error, setError] = useState(null);

  const loadSheet = useCallback(async (sheetName) => {
    try {
      const rows = await readSheet(sheetName);
      setData(prev => ({ ...prev, [sheetName]: rows }));
    } catch (e) {
      const msg = e?.result?.error?.message || e?.message || String(e);
      // 只設定第一個錯誤，避免 9 個並發 loadSheet 互相覆蓋
      // SPREADSHEET_NOT_FOUND 優先保留，不被後續其他錯誤覆蓋
      setError(prev => {
        if (prev === 'SPREADSHEET_NOT_FOUND') return prev;
        return msg;
      });
      console.warn(`[loadSheet] ${sheetName} 載入失敗:`, msg);
    }
  }, []);

  // 當 user 已登入 且 gapi 完全就緒時才載入資料表
  // 兩個條件必須同時成立，避免 iOS Safari/PWA 上 gapi typed clients 尚未
  // 註冊完成就呼叫 readSheet，導致 gapi.client.sheets 為 undefined
  useEffect(() => {
    if (!user || !apisReady) return;
    const sheets = [
      SHEETS.PROPERTIES, SHEETS.CONTRACTS, SHEETS.TENANTS,
      SHEETS.DEPOSITS, SHEETS.RENT_RECORDS, SHEETS.MGMT_FEE_RECORDS,
      SHEETS.LANDLORD_RENT_RECORDS,
      SHEETS.MAINTENANCE, SHEETS.LANDLORDS, SHEETS.MASTER_LEASES,
    ];
    sheets.forEach(sheet => loadSheet(sheet));
  }, [user, apisReady, loadSheet]);

  // 寫入操作日誌（fire-and-forget，不阻擋主流程）
  const writeLog = useCallback(async (action, tableName, recordId, summary, changedFields = {}) => {
    try {
      const logRow = {
        id:            uuid(),
        timestamp:     new Date().toISOString(),
        action,
        table:         tableName,
        recordId,
        summary:       `[${TABLE_LABELS[tableName] || tableName}] ${summary}`,
        changedFields: Object.keys(changedFields).length > 0
                         ? JSON.stringify(changedFields, null, 0)
                         : '',
        userEmail:     user?.email || '未知'
      };
      await appendRow('activity_log', logRow);
    } catch (e) {
      console.warn('[ActivityLog] 寫入失敗:', e.message);
    }
  }, [user]);

  // ═══════════════════════════════════════════════════════════════════════════
  // 全面級聯更新：修改【房客】任何欄位後，同步所有關聯表格
  //
  // 資料流：tenants → contracts (tenantId) → rent_records / mgmt_fee_records (contractId)
  //                                         → deposits (tenantName 比對)
  // ═══════════════════════════════════════════════════════════════════════════
  const cascadeTenantChanges = useCallback(async (tenantId, before, after) => {
    const updated = new Set();

    // 1. 取得此房客所有合約
    //    雙重比對：tenantId 匹配（正確建檔）OR 舊 tenantName 匹配（舊資料沒有 tenantId）
    const allContracts = await readSheet('contracts');
    const tenantContracts = allContracts.filter(c =>
      c.tenantId === tenantId ||
      (!c.tenantId && c.tenantName === before.name)
    );
    const tenantContractIds = new Set(tenantContracts.map(c => c.id));

    // 2. 名稱變更 → 更新合約 tenantName，同步所有財務記錄
    if (before.name !== after.name) {
      for (const c of tenantContracts) {
        await updateRow('contracts', c.id, { ...c, tenantId: tenantId, tenantName: after.name });
      }
      if (tenantContracts.length > 0) updated.add('contracts');

      // rent_records, mgmt_fee_records：
      // contractId 匹配（新記錄）OR 舊 tenantName 匹配（舊記錄沒有 contractId）
      for (const sheet of ['rent_records', 'mgmt_fee_records']) {
        const rows = await readSheet(sheet);
        const targets = rows.filter(r =>
          (r.contractId && tenantContractIds.has(r.contractId)) ||
          r.tenantName === before.name
        );
        for (const r of targets) {
          await updateRow(sheet, r.id, { ...r, tenantName: after.name });
        }
        if (targets.length > 0) updated.add(sheet);
      }

      // deposits：contractId 或舊 tenantName 比對
      const deposits = await readSheet('deposits');
      const depTargets = deposits.filter(r =>
        (r.contractId && tenantContractIds.has(r.contractId)) ||
        r.tenantName === before.name
      );
      for (const r of depTargets) {
        await updateRow('deposits', r.id, { ...r, tenantName: after.name });
      }
      if (depTargets.length > 0) updated.add('deposits');
    } else {
      // 名稱未變，但合約內可能因錯字不一致 → 修正並補回 tenantId
      const mismatched = tenantContracts.filter(c =>
        c.tenantName !== after.name || c.tenantId !== tenantId
      );
      for (const c of mismatched) {
        await updateRow('contracts', c.id, { ...c, tenantId: tenantId, tenantName: after.name });
      }
      if (mismatched.length > 0) updated.add('contracts');
    }

    // 重新載入有變動的表格
    for (const sheet of updated) await loadSheet(sheet);
  }, [loadSheet]);

  // ═══════════════════════════════════════════════════════════════════════════
  // 全面級聯更新：修改【物件】任何欄位後，同步所有關聯表格
  //
  // 資料流：properties → contracts (propertyId) → rent_records / mgmt_fee_records (contractId)
  //                                              → deposits (propertyName 比對)
  //                    → maintenance (propertyId)
  // ═══════════════════════════════════════════════════════════════════════════
  const cascadePropertyChanges = useCallback(async (propertyId, before, after) => {
    const updated = new Set();

    // 1. 取得此物件所有合約
    //    雙重比對：propertyId 匹配 OR 舊 propertyName 匹配（舊資料沒有 propertyId）
    const allContracts = await readSheet('contracts');
    const propContracts = allContracts.filter(c =>
      c.propertyId === propertyId ||
      (!c.propertyId && c.propertyName === before.name)
    );
    const propContractIdSet = new Set(propContracts.map(c => c.id));

    // 2. 名稱變更 → 更新合約 propertyName，並補回 propertyId
    if (before.name !== after.name) {
      for (const c of propContracts) {
        await updateRow('contracts', c.id, { ...c, propertyId: propertyId, propertyName: after.name });
      }
      if (propContracts.length > 0) updated.add('contracts');

      // rent_records, mgmt_fee_records：contractId 匹配 OR 舊 propertyName 匹配
      for (const sheet of ['rent_records', 'mgmt_fee_records']) {
        const rows = await readSheet(sheet);
        const targets = rows.filter(r =>
          (r.contractId && propContractIdSet.has(r.contractId)) ||
          r.propertyName === before.name
        );
        for (const r of targets) {
          await updateRow(sheet, r.id, { ...r, propertyName: after.name });
        }
        if (targets.length > 0) updated.add(sheet);
      }

      // maintenance：propertyId 比對 OR 舊 propertyName 比對
      const maintRows = await readSheet('maintenance');
      const maintTargets = maintRows.filter(r =>
        r.propertyId === propertyId || r.propertyName === before.name
      );
      for (const r of maintTargets) {
        await updateRow('maintenance', r.id, { ...r, propertyId: propertyId, propertyName: after.name });
      }
      if (maintTargets.length > 0) updated.add('maintenance');

      // deposits：contractId 或舊 propertyName 比對
      const deposits = await readSheet('deposits');
      const depTargets = deposits.filter(r =>
        (r.contractId && propContractIdSet.has(r.contractId)) ||
        r.propertyName === before.name
      );
      for (const r of depTargets) {
        await updateRow('deposits', r.id, { ...r, propertyName: after.name });
      }
      if (depTargets.length > 0) updated.add('deposits');
    } else {
      // 名稱未變，但合約可能沒有 propertyId → 補回
      const mismatched = propContracts.filter(c =>
        c.propertyName !== after.name || c.propertyId !== propertyId
      );
      for (const c of mismatched) {
        await updateRow('contracts', c.id, { ...c, propertyId: propertyId, propertyName: after.name });
      }
      if (mismatched.length > 0) updated.add('contracts');
    }

    // 重新載入有變動的表格
    for (const sheet of updated) await loadSheet(sheet);
  }, [loadSheet]);

  // ═══════════════════════════════════════════════════════════════════════════
  // 全面級聯更新：直接修改【合約】後，同步租金/管理費/押金記錄
  //
  // 合約的 tenantName / propertyName 改變 → 更新所有財務記錄的顯示名稱
  // ═══════════════════════════════════════════════════════════════════════════
  const cascadeContractChanges = useCallback(async (contractId, before, after) => {
    const updated = new Set();

    // 組合需要 patch 的欄位
    const namePatch = {};
    if (before.tenantName !== after.tenantName)   namePatch.tenantName   = after.tenantName;
    if (before.propertyName !== after.propertyName) namePatch.propertyName = after.propertyName;
    if (Object.keys(namePatch).length === 0) return;

    // rent_records, mgmt_fee_records：contractId 比對（或舊名稱 fallback）
    for (const sheet of ['rent_records', 'mgmt_fee_records']) {
      const rows = await readSheet(sheet);
      const targets = rows.filter(r =>
        r.contractId === contractId ||
        (
          (!r.contractId) &&
          (!namePatch.tenantName   || r.tenantName   === before.tenantName) &&
          (!namePatch.propertyName || r.propertyName === before.propertyName)
        )
      );
      for (const r of targets) {
        await updateRow(sheet, r.id, { ...r, ...namePatch });
      }
      if (targets.length > 0) updated.add(sheet);
    }

    // deposits：contractId 比對（或舊 propertyName + tenantName 組合）
    const deposits = await readSheet('deposits');
    const depTargets = deposits.filter(r =>
      r.contractId === contractId ||
      (
        r.propertyName === before.propertyName &&
        r.tenantName   === before.tenantName
      )
    );
    for (const r of depTargets) {
      await updateRow('deposits', r.id, { ...r, ...namePatch });
    }
    if (depTargets.length > 0) updated.add('deposits');

    // 重新載入有變動的表格
    for (const sheet of updated) await loadSheet(sheet);
  }, [loadSheet]);

  // ═══════════════════════════════════════════════════════════════════════════
  // CRUD 主要操作
  // ═══════════════════════════════════════════════════════════════════════════
  const addRecord = useCallback(async (tableName, record) => {
    await appendRow(tableName, record);
    await loadSheet(tableName);

    const summaryFn = TABLE_SUMMARY_FIELDS[tableName];
    const summary   = summaryFn ? `新增 ${summaryFn(record)}` : `新增 ID: ${record.id}`;
    writeLog('CREATE', tableName, record.id, summary, {});
  }, [loadSheet, writeLog]);

  // 批次新增：全部 appendRow 完成後只做一次 loadSheet，避免 API 配額超限
  const batchAddRecords = useCallback(async (tableName, records) => {
    if (!records || records.length === 0) return;
    for (const record of records) {
      await appendRow(tableName, record);
    }
    await loadSheet(tableName);
    writeLog('CREATE', tableName, records[0]?.id, `批次新增 ${records.length} 筆`, {});
  }, [loadSheet, writeLog]);

  const editRecord = useCallback(async (tableName, id, updates) => {
    // 取出修改前的舊資料以便 diff
    const before = data[tableName]?.find(r => r.id === id) || {};
    const after  = { ...before, ...updates };
    const diff   = diffRecords(before, after);

    await updateRow(tableName, id, updates);
    await loadSheet(tableName);

    // ─── 全面級聯同步 ──────────────────────────────────────────────────────
    // 房客修改 → 同步合約/租金/管理費/押金
    if (tableName === 'tenants') {
      await cascadeTenantChanges(id, before, after);
    }
    // 物件修改 → 同步合約/租金/管理費/修繕/押金
    if (tableName === 'properties') {
      await cascadePropertyChanges(id, before, after);
    }
    // 合約直接修改 → 同步租金/管理費/押金的顯示名稱
    if (tableName === 'contracts') {
      await cascadeContractChanges(id, before, after);
    }
    // ───────────────────────────────────────────────────────────────────────

    const summaryFn = TABLE_SUMMARY_FIELDS[tableName];
    const label     = summaryFn ? summaryFn(after) : `ID: ${id}`;
    const fieldList = Object.keys(diff).join(', ');
    const summary   = `修改 ${label}${fieldList ? ` [${fieldList}]` : ''}`;
    writeLog('UPDATE', tableName, id, summary, diff);
  }, [data, loadSheet, writeLog, cascadeTenantChanges, cascadePropertyChanges, cascadeContractChanges]);

  const removeRecord = useCallback(async (tableName, id) => {
    const record    = data[tableName]?.find(r => r.id === id) || {};
    const summaryFn = TABLE_SUMMARY_FIELDS[tableName];
    const label     = summaryFn ? summaryFn(record) : `ID: ${id}`;

    await deleteRow(tableName, id);
    await loadSheet(tableName);

    writeLog('DELETE', tableName, id, `刪除 ${label}`, {});
  }, [data, loadSheet, writeLog]);

  return (
    <AppContext.Provider value={{
      data, error, SHEETS,
      loadSheet, addRecord, batchAddRecords, editRecord, removeRecord,
      clearError: () => setError(null)
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

import React, { useEffect, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { useApp } from '../context/AppContext';
import Modal from '../components/Common/Modal';
import { paymentStatusBadge, contractStatusBadge } from '../components/Common/Badge';
import { parseISO, format, addMonths, isValid, differenceInDays } from 'date-fns';
import { syncRentToIncome, syncLandlordRentToExpense, getImsSpreadsheetId } from '../services/investmentSyncApi';

const S = {
  label: { fontSize: '0.75rem', fontWeight: 600, color: '#6e7681', marginBottom: '0.375rem', display: 'block' },
  td: { color: '#c9d1d9', padding: '0.75rem 1rem', borderBottom: '1px solid #21262d', fontSize: '0.875rem' },
  th: { color: '#6e7681', padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'left', background: '#0d1117', borderBottom: '1px solid #21262d' },
  tableWrap: { background: '#161b22', border: '1px solid #21262d', borderRadius: '0.75rem', overflow: 'hidden' },
  tableScroll: { overflowX: 'auto', WebkitOverflowScrolling: 'touch' },
  row: { borderBottom: '1px solid #21262d', transition: 'background 0.12s' },
};

// ─── 合約狀態計算（同 Contracts.jsx）────────────────────────────────────────
function calcContractStatus(endDate, earlyTermination) {
  if (earlyTermination === 'true' || earlyTermination === true) return '提前解約';
  if (!endDate) return '生效中';
  const d = parseISO(endDate);
  if (!isValid(d)) return '生效中';
  const days = differenceInDays(d, new Date());
  if (days < 0) return '已到期';
  if (days <= 30) return '即將到期';
  return '生效中';
}

// ─── 租金 Tab ─────────────────────────────────────────────────────────────────
function PaymentTab({ sheetKey, title }) {
  const { data, loadSheet, addRecord, batchAddRecords, editRecord, removeRecord, SHEETS } = useApp();
  const [modal,        setModal]        = useState(null);
  const [form,         setForm]         = useState({});
  const [saving,       setSaving]       = useState(false);
  const [genContractId,setGenContractId]= useState('');
  const [generating,   setGenerating]   = useState(false);

  // 篩選條件
  const [fProperty, setFProperty] = useState('');
  const [fTenant,   setFTenant]   = useState('');
  const [fStatus,   setFStatus]   = useState('');
  const [fSearch,   setFSearch]   = useState('');

  // 排序
  const [sortKey, setSortKey] = useState('yearMonth');
  const [sortDir, setSortDir] = useState('desc');

  // 多選
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkSaving,  setBulkSaving]  = useState(false);

  const sheetName = SHEETS[sheetKey];

  useEffect(() => {
    loadSheet(sheetName);
    loadSheet(SHEETS.CONTRACTS);
    loadSheet(SHEETS.PROPERTIES);
    loadSheet(SHEETS.TENANTS);
  }, [sheetName]);

  // 切換篩選時清除選取
  useEffect(() => { setSelectedIds(new Set()); }, [fProperty, fTenant, fStatus, fSearch, sheetName]);

  const EMPTY = { id:'', contractId:'', propertyName:'', tenantName:'', amount:'', year: new Date().getFullYear().toString(), month:'', dueDate:'', paidDate:'', paidAmount:'', status:'未繳', paymentMethod:'', notes:'', monthlyRent:'', carParkingFee:'', motoParkingFee:'', managementFee:'', mgmtFeeStatus:'未繳' };
  const MONTHS  = Array.from({length:12}, (_,i) => String(i+1).padStart(2,'0'));
  const METHODS = ['現金','銀行轉帳','LINE Pay','其他'];
  const activeContracts = data.contracts.filter(c => c.status === '生效中' || c.status === '已到期');

  // 即時查詢函數（必須在 filtered / tenantOptions 之前定義）
  const liveName = (tenantId, fallback) =>
    data.tenants.find(t => t.id === tenantId)?.name || fallback;
  const liveNameByContractId = (contractId, fallback) => {
    const c = data.contracts.find(c => c.id === contractId);
    return liveName(c?.tenantId, fallback);
  };

  // 從合約即時計算應繳金額（租金 = 月租金+管理費+機車停車費+汽車停車費）
  const liveAmountByContractId = (contractId, storedAmount) => {
    if (sheetKey !== 'RENT_RECORDS') return storedAmount; // 管理費 Tab 不加總
    const c = data.contracts.find(c => c.id === contractId);
    if (!c) return storedAmount; // 找不到合約就用原儲存值
    const total =
      (Number(c.rentAmount)      || 0) +
      (Number(c.managementFee)   || 0) +
      (Number(c.motoParkingFee)  || 0) +
      (Number(c.carParkingFee)   || 0);
    return total > 0 ? String(total) : storedAmount;
  };

  // 排序點擊
  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ' ↕';

  // 所有記錄套用篩選
  const all = data[sheetName] || [];
  const filtered = all.filter(r => {
    const liveTenant = liveNameByContractId(r.contractId, r.tenantName);
    if (fProperty && r.propertyName !== fProperty) return false;
    if (fTenant   && liveTenant     !== fTenant)   return false;
    if (fStatus   && r.status       !== fStatus)   return false;
    if (fSearch   && !r.propertyName?.includes(fSearch) && !liveTenant?.includes(fSearch) && !r.notes?.includes(fSearch)) return false;
    return true;
  }).sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    const liveTenantA = liveNameByContractId(a.contractId, a.tenantName);
    const liveTenantB = liveNameByContractId(b.contractId, b.tenantName);
    switch (sortKey) {
      case 'propertyName': return dir * (a.propertyName || '').localeCompare(b.propertyName || '');
      case 'tenantName':   return dir * liveTenantA.localeCompare(liveTenantB);
      case 'yearMonth':    return dir * (`${a.year}${a.month}`).localeCompare(`${b.year}${b.month}`);
      case 'amount':       return dir * (Number(liveAmountByContractId(a.contractId, a.amount)) - Number(liveAmountByContractId(b.contractId, b.amount)));
      case 'dueDate':      return dir * (a.dueDate || '').localeCompare(b.dueDate || '');
      case 'paidDate':     return dir * (a.paidDate || '').localeCompare(b.paidDate || '');
      case 'paidAmount':   return dir * (Number(a.paidAmount) - Number(b.paidAmount));
      case 'paymentMethod':return dir * (a.paymentMethod || '').localeCompare(b.paymentMethod || '');
      case 'status':       return dir * (a.status || '').localeCompare(b.status || '');
      default:             return 0;
    }
  });

  // 分組展開狀態
  const [expandedGroups, setExpandedGroups] = useState(new Set());
  const [groupCounts,    setGroupCounts]    = useState({});
  const toggleGroup = (name) => setExpandedGroups(prev => {
    const next = new Set(prev);
    next.has(name) ? next.delete(name) : next.add(name);
    return next;
  });

  // 依物件分組，每組預覽最接近當月的 2 筆
  const nowYM = parseInt(`${new Date().getFullYear()}${String(new Date().getMonth()+1).padStart(2,'0')}`);
  const ymInt = r => parseInt(`${r.year}${r.month || '01'}`);
  const groupMap = {};
  filtered.forEach(r => {
    const gk = r.propertyName || '未指定物件';
    if (!groupMap[gk]) groupMap[gk] = [];
    groupMap[gk].push(r);
  });
  const groups = Object.entries(groupMap).map(([name, rows]) => {
    const sortedByDist = [...rows].sort((a,b) => Math.abs(ymInt(a)-nowYM) - Math.abs(ymInt(b)-nowYM));
    const cnt = groupCounts[name] ?? 2;
    const previewCount = cnt === '全部' ? rows.length : Math.min(Number(cnt), rows.length);
    const previewRows = sortedByDist.slice(0, previewCount);
    const previewIds = new Set(previewRows.map(r => r.id));
    const restRows = rows.filter(r => !previewIds.has(r.id));
    const maxYM = Math.max(...rows.map(ymInt));
    return { name, rows, previewRows, restRows, maxYM };
  }).sort((a,b) => b.maxYM - a.maxYM);

  // 多選輔助
  const filteredIds = filtered.map(r => r.id);
  const allSelected  = filteredIds.length > 0 && filteredIds.every(id => selectedIds.has(id));
  const someSelected = filteredIds.some(id => selectedIds.has(id)) && !allSelected;
  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filteredIds));
  };
  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // 同步結果提示
  const [syncMsg, setSyncMsg] = useState(null); // { ok, text }
  function showSyncMsg(ok, text) {
    setSyncMsg({ ok, text });
    setTimeout(() => setSyncMsg(null), 5000);
  }

  // 批次標記已繳
  const bulkMarkPaid = async () => {
    const targets = filtered.filter(r => selectedIds.has(r.id) && r.status !== '已繳');
    if (targets.length === 0) { setSelectedIds(new Set()); return; }
    setBulkSaving(true);
    try {
      for (const r of targets) {
        const amt = liveAmountByContractId(r.contractId, r.amount);
        const today = new Date().toISOString().slice(0,10);
        const update = { status: '已繳', paidDate: today, paidAmount: amt };
        if (sheetKey === 'RENT_RECORDS') update.mgmtFeeStatus = '已繳';
        await editRecord(sheetName, r.id, update);
        // 同步至盈佳投資系統（僅房客租金）
        if (sheetKey === 'RENT_RECORDS' && getImsSpreadsheetId()) {
          const fullRecord = { ...r, ...update, managementFee: r.managementFee };
          try {
            const res = await syncRentToIncome(fullRecord);
            showSyncMsg(res.ok, res.msg);
          } catch (e) {
            showSyncMsg(false, `同步失敗：${e?.result?.error?.message || e?.message || e}`);
          }
        }
      }
      setSelectedIds(new Set());
    } finally { setBulkSaving(false); }
  };

  // 唯一物件 / 房客列表（for 篩選下拉）—— 用即時名稱，不用舊的 tenantName
  const propOptions   = [...new Set(all.map(r => r.propertyName).filter(Boolean))];
  const tenantOptions = [...new Set(all.map(r => liveNameByContractId(r.contractId, r.tenantName)).filter(Boolean))];

  const openAdd  = () => { setForm({ ...EMPTY, id: uuid() }); setModal('add'); };
  const openEdit = (row) => { setForm(row); setModal('edit'); };

  const save = async () => {
    setSaving(true);
    try {
      if (modal === 'add') {
        await addRecord(sheetName, form);
      } else {
        await editRecord(sheetName, form.id, form);
        // 編輯後若狀態為已繳，嘗試同步至盈佳（ALREADY_SYNCED 時靜默成功）
        if (sheetKey === 'RENT_RECORDS' && form.status === '已繳' && getImsSpreadsheetId()) {
          try {
            const res = await syncRentToIncome(form);
            showSyncMsg(res.ok, res.msg);
          } catch (e) {
            showSyncMsg(false, `同步失敗：${e?.result?.error?.message || e?.message || e}`);
          }
        }
      }
      setModal(null);
    } finally { setSaving(false); }
  };

  const generateMonthly = async () => {
    const contract = data.contracts.find(c => c.id === genContractId);
    if (!contract) return;
    const start = parseISO(contract.startDate);
    const end   = parseISO(contract.endDate);
    if (!isValid(start) || !isValid(end)) { alert('合約日期格式有誤'); return; }
    // 租金記錄：月租金 + 管理費 + 機車停車費 + 汽車停車費 的總和
    const amountField = sheetKey === 'RENT_RECORDS'
      ? String(
          (Number(contract.rentAmount)      || 0) +
          (Number(contract.managementFee)   || 0) +
          (Number(contract.motoParkingFee)  || 0) +
          (Number(contract.carParkingFee)   || 0)
        )
      : (contract.managementFee || '');
    const existing = new Set((data[sheetName] || []).filter(r => r.contractId === genContractId).map(r => `${r.year}-${r.month}`));
    const records = [];
    let cur = start;
    while (cur <= end) {
      const year = format(cur, 'yyyy'), month = format(cur, 'MM');
      if (!existing.has(`${year}-${month}`)) {
        records.push({
          id: uuid(), contractId: contract.id, propertyName: contract.propertyName,
          tenantName: liveName(contract.tenantId, contract.tenantName),
          amount: amountField, year, month, dueDate: format(cur, 'yyyy-MM-') + '05',
          paidDate:'', paidAmount:'', status:'未繳', paymentMethod:'', notes:'',
          ...(sheetKey === 'RENT_RECORDS' ? {
            monthlyRent:    String(Number(contract.rentAmount)      || 0),
            managementFee:  String(Number(contract.managementFee)   || 0),
            motoParkingFee: String(Number(contract.motoParkingFee)  || 0),
            carParkingFee:  String(Number(contract.carParkingFee)   || 0),
            mgmtFeeStatus: '未繳',
          } : {}),
        });
      }
      cur = addMonths(cur, 1);
    }
    if (records.length === 0) { alert('所有月份已存在！'); setModal(null); return; }
    setGenerating(true);
    try {
      await batchAddRecords(sheetName, records);  // 批次寫入，最後只 readSheet 一次
      alert(`已生成 ${records.length} 筆${title}記錄`);
      setModal(null);
    } finally { setGenerating(false); }
  };

  const togglePaid = async (row) => {
    if (row.status === '已繳') {
      await editRecord(sheetName, row.id, { status: '未繳', paidDate: '', paidAmount: '' });
    } else {
      const amt = liveAmountByContractId(row.contractId, row.amount);
      const today = new Date().toISOString().slice(0,10);
      await editRecord(sheetName, row.id, { status: '已繳', paidDate: today, paidAmount: amt });
      // 同步至盈佳投資系統（僅房客租金）
      if (sheetKey === 'RENT_RECORDS' && getImsSpreadsheetId()) {
        const fullRecord = { ...row, status: '已繳', paidDate: today, paidAmount: amt };
        try {
          const res = await syncRentToIncome(fullRecord);
          showSyncMsg(res.ok, res.msg);
        } catch (e) {
          showSyncMsg(false, `同步失敗：${e?.result?.error?.message || e?.message || e}`);
        }
      }
    }
  };

  const toggleMgmtPaid = async (row) => {
    await editRecord(sheetName, row.id, { mgmtFeeStatus: row.mgmtFeeStatus === '已繳' ? '未繳' : '已繳' });
  };

  const genContract = data.contracts.find(c => c.id === genContractId);
  const colCount = 10;

  return (
    <div>
      {/* IMS 同步結果提示 */}
      {syncMsg && (
        <div style={{
          marginBottom: '12px', padding: '10px 16px', borderRadius: '8px', fontSize: '13px',
          background: syncMsg.ok ? 'rgba(35,134,54,0.12)' : 'rgba(248,81,73,0.12)',
          border: `1px solid ${syncMsg.ok ? 'rgba(35,134,54,0.35)' : 'rgba(248,81,73,0.35)'}`,
          color: syncMsg.ok ? '#3fb950' : '#f85149',
          display: 'flex', alignItems: 'center', gap: '8px',
        }}>
          <span>{syncMsg.ok ? '✓ 盈佳系統同步成功' : '⚠ 盈佳系統同步'}</span>
          <span style={{ color: syncMsg.ok ? '#8b949e' : '#f85149' }}>{syncMsg.text}</span>
        </div>
      )}
      {/* 工具列 */}
      <div className="flex flex-wrap gap-2 mb-5">
        <input placeholder="搜尋..." value={fSearch} onChange={e => setFSearch(e.target.value)} className="filter-input w-40" />
        <select value={fProperty} onChange={e => setFProperty(e.target.value)} className="filter-input">
          <option value="">所有物件</option>
          {propOptions.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={fTenant} onChange={e => setFTenant(e.target.value)} className="filter-input">
          <option value="">所有房客</option>
          {tenantOptions.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={fStatus} onChange={e => setFStatus(e.target.value)} className="filter-input">
          <option value="">全部狀態</option>
          {['未繳','已繳','逾期','部分繳納'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="self-center text-xs ml-1" style={{ color: '#484f58' }}>{filtered.length} 筆</span>
        <div className="ml-auto flex gap-2">
          <button onClick={() => { setGenContractId(''); setModal('generate'); }} className="btn-success">⚡ 一鍵生成</button>
          <button onClick={openAdd} className="btn-primary">+ 新增{title}</button>
        </div>
      </div>

      {/* 批次操作列 */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-3 mb-3 px-4 py-2 rounded-lg text-sm"
          style={{ background: 'rgba(56,139,253,0.1)', border: '1px solid rgba(56,139,253,0.3)' }}>
          <span style={{ color: '#58a6ff' }}>已選 {selectedIds.size} 筆</span>
          <button onClick={bulkMarkPaid} disabled={bulkSaving} className="btn-success text-xs" style={{ padding: '0.25rem 0.75rem' }}>
            {bulkSaving ? '處理中...' : '✓ 標記已繳'}
          </button>
          <button onClick={() => setSelectedIds(new Set())} className="text-xs" style={{ color: '#6e7681', background: 'none', border: 'none', cursor: 'pointer' }}>取消選取</button>
        </div>
      )}

      {/* 表格 */}
      <div style={S.tableWrap}>
        <div style={S.tableScroll}>
        <table style={{ width: '100%', minWidth: sheetKey === 'RENT_RECORDS' ? '1200px' : '750px' }} className="text-sm">
          <thead><tr>
            <th style={{ ...S.th, width: '3rem', textAlign: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                <div style={{ display: 'flex', gap: '3px' }}>
                  <button onClick={() => setSelectedIds(new Set(filteredIds))} style={{ fontSize: '9px', color: '#58a6ff', background: 'none', border: '1px solid rgba(88,166,255,0.35)', borderRadius: '3px', padding: '1px 5px', cursor: 'pointer', lineHeight: 1.5 }}>全選</button>
                  <button onClick={() => setSelectedIds(new Set())} style={{ fontSize: '9px', color: '#6e7681', background: 'none', border: '1px solid rgba(110,118,129,0.35)', borderRadius: '3px', padding: '1px 5px', cursor: 'pointer', lineHeight: 1.5 }}>清除</button>
                </div>
                <input type="checkbox" checked={allSelected} ref={el => { if (el) el.indeterminate = someSelected; }}
                  onChange={toggleSelectAll} className="w-4 h-4 cursor-pointer rounded accent-blue-500" />
              </div>
            </th>
            <th style={S.th}>操作</th>
            <th style={{ ...S.th, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('status')}>
              {sheetKey === 'RENT_RECORDS' ? '應繳總額狀態' : '狀態'}<span style={{ opacity: 0.5, fontSize: '0.65rem' }}>{sortIcon('status')}</span>
            </th>
            {sheetKey === 'RENT_RECORDS' && (
              <th style={{ ...S.th, whiteSpace: 'nowrap' }}>管理費狀態</th>
            )}
            {[
              { label: '物件', key: 'propertyName' },
              { label: '房客', key: 'tenantName' },
              { label: '年月', key: 'yearMonth' },
            ].map(col => (
              <th key={col.key} style={{ ...S.th, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                onClick={() => handleSort(col.key)}>
                {col.label}<span style={{ opacity: 0.5, fontSize: '0.65rem' }}>{sortIcon(col.key)}</span>
              </th>
            ))}
            <th style={{ ...S.th, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('amount')}>
              {sheetKey === 'RENT_RECORDS' ? '應繳總額' : '應繳'}<span style={{ opacity: 0.5, fontSize: '0.65rem' }}>{sortIcon('amount')}</span>
            </th>
            {[
              { label: '確認收款日', key: 'paidDate' },
              ...(sheetKey !== 'RENT_RECORDS' ? [{ label: '實繳', key: 'paidAmount' }] : []),
              { label: '方式', key: 'paymentMethod' },
            ].map(col => (
              <th key={col.key} style={{ ...S.th, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                onClick={() => handleSort(col.key)}>
                {col.label}<span style={{ opacity: 0.5, fontSize: '0.65rem' }}>{sortIcon(col.key)}</span>
              </th>
            ))}
          </tr></thead>
          <tbody>
            {filtered.length === 0
              ? <tr><td colSpan={colCount} className="text-center py-10" style={{ color: '#484f58' }}>尚無{title}資料</td></tr>
              : groups.map(group => {
                const isExpanded = expandedGroups.has(group.name);
                const displayRows = isExpanded ? group.rows : group.previewRows;
                const unpaidCount = group.rows.filter(r => r.status === '未繳').length;
                return (
                  <React.Fragment key={group.name}>
                    {/* 物件群組標頭列 */}
                    <tr style={{ background: '#0d1117', borderTop: '2px solid #21262d' }}>
                      <td colSpan={colCount} style={{ padding: '7px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <button onClick={() => toggleGroup(group.name)}
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', color: '#e6edf3', fontSize: '13px', fontWeight: 600, padding: 0 }}>
                            <span style={{ fontSize: '11px', color: '#6e7681', transition: 'transform 0.2s', display: 'inline-block', transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}>▶</span>
                            {group.name}
                          </button>
                          <span style={{ fontSize: '11px', color: '#484f58' }}>{group.rows.length} 筆</span>
                          {unpaidCount > 0 && (
                            <span style={{ fontSize: '11px', color: '#f0883e', background: 'rgba(240,136,62,0.12)', border: '1px solid rgba(240,136,62,0.3)', borderRadius: '10px', padding: '1px 7px' }}>
                              未繳 {unpaidCount} 筆
                            </span>
                          )}
                          {!isExpanded && group.restRows.length > 0 && (
                            <span style={{ fontSize: '11px', color: '#484f58' }}>（展開顯示全部）</span>
                          )}
                          <select
                            value={groupCounts[group.name] ?? 2}
                            onChange={e => setGroupCounts(prev => ({ ...prev, [group.name]: e.target.value }))}
                            onClick={e => e.stopPropagation()}
                            style={{ marginLeft: 'auto', fontSize: '11px', background: '#1c2128', color: '#6e7681', border: '1px solid #30363d', borderRadius: '4px', padding: '1px 6px', cursor: 'pointer' }}
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, '全部'].map(v => <option key={v} value={v}>顯示 {v} 筆</option>)}
                          </select>
                        </div>
                      </td>
                    </tr>
                    {/* 資料列 */}
                    {displayRows.map(r => {
                      const isSelected = selectedIds.has(r.id);
                      return (
                        <tr key={r.id} style={{ ...S.row, opacity: r.status === '已繳' ? 0.55 : 1, background: isSelected ? 'rgba(56,139,253,0.06)' : 'transparent' }}
                          onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#1c2128'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = isSelected ? 'rgba(56,139,253,0.06)' : 'transparent'; }}>
                          <td style={{ ...S.td, textAlign: 'center' }}>
                            <input type="checkbox" checked={isSelected} onChange={() => toggleSelect(r.id)}
                              className="w-4 h-4 cursor-pointer rounded accent-blue-500" />
                          </td>
                          <td style={S.td}>
                            <div className="flex gap-3">
                              <button onClick={() => openEdit(r)} className="text-xs transition-colors" style={{ color: '#58a6ff' }} onMouseEnter={e => e.currentTarget.style.color='#79c0ff'} onMouseLeave={e => e.currentTarget.style.color='#58a6ff'}>編輯</button>
                              <button onClick={() => { if (window.confirm('確定刪除？')) removeRecord(sheetName, r.id); }} className="text-xs transition-colors" style={{ color: '#6e7681' }} onMouseEnter={e => e.currentTarget.style.color='#f85149'} onMouseLeave={e => e.currentTarget.style.color='#6e7681'}>刪除</button>
                            </div>
                          </td>
                          <td style={{ ...S.td, cursor: 'pointer' }} title="點選切換繳款狀態" onClick={() => togglePaid(r)}>
                            <div style={{ display: 'inline-flex' }}>{paymentStatusBadge(r.status)}</div>
                          </td>
                          {sheetKey === 'RENT_RECORDS' && (
                            <td style={{ ...S.td, cursor: 'pointer' }} title="點選切換管理費狀態" onClick={() => toggleMgmtPaid(r)}>
                              <div style={{ display: 'inline-flex' }}>{paymentStatusBadge(r.mgmtFeeStatus || '未繳')}</div>
                            </td>
                          )}
                          <td style={{ ...S.td, fontWeight: 500, color: '#e6edf3' }}>{r.propertyName}</td>
                          <td style={S.td}>{liveNameByContractId(r.contractId, r.tenantName)}</td>
                          <td style={{ ...S.td, color: '#8b949e' }}>{r.year}/{r.month}</td>
                          <td style={S.td}>{(() => {
                            const liveAmt = liveAmountByContractId(r.contractId, r.amount);
                            return liveAmt ? `$${Number(liveAmt).toLocaleString()}` : '-';
                          })()}</td>
                          <td style={{ ...S.td, color: r.paidDate ? '#3fb950' : '#484f58', fontSize: '12px' }}>{r.paidDate || '—'}</td>
                          {sheetKey !== 'RENT_RECORDS' && (
                            <td style={S.td}>{r.paidAmount ? `$${Number(r.paidAmount).toLocaleString()}` : '-'}</td>
                          )}
                          <td style={{ ...S.td, color: '#8b949e' }}>{r.paymentMethod || '-'}</td>
                        </tr>
                      );
                    })}
                    {/* 收合時顯示"展開"提示列 */}
                    {!isExpanded && group.restRows.length > 0 && (
                      <tr style={{ background: '#13191f' }}>
                        <td colSpan={colCount} style={{ padding: '6px 14px', textAlign: 'center' }}>
                          <button onClick={() => toggleGroup(group.name)}
                            style={{ fontSize: '11px', color: '#58a6ff', background: 'none', border: '1px solid rgba(88,166,255,0.25)', borderRadius: '12px', padding: '3px 16px', cursor: 'pointer' }}>
                            ＋ 顯示其餘 {group.restRows.length} 筆記錄
                          </button>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            }
          </tbody>
        </table>
        </div>
      </div>

      {/* 一鍵生成 Modal */}
      {modal === 'generate' && (
        <Modal title={`⚡ 一鍵生成${title}每月記錄`} onClose={() => setModal(null)}>
          <div className="space-y-4">
            <div>
              <label style={S.label}>選擇合約</label>
              <select className="input-field" value={genContractId} onChange={e => setGenContractId(e.target.value)}>
                <option value="">-- 選擇合約 --</option>
                {activeContracts.map(c => <option key={c.id} value={c.id}>{c.propertyName} — {liveName(c.tenantId, c.tenantName)}（{c.startDate} ~ {c.endDate}）</option>)}
              </select>
            </div>
            {genContract && (() => {
              const rent    = Number(genContract.rentAmount)     || 0;
              const mgmt    = Number(genContract.managementFee)  || 0;
              const moto    = Number(genContract.motoParkingFee) || 0;
              const car     = Number(genContract.carParkingFee)  || 0;
              const total   = rent + mgmt + moto + car;
              return (
                <div className="rounded-lg p-4 text-sm space-y-1.5" style={{ background: 'rgba(56,139,253,0.08)', border: '1px solid rgba(56,139,253,0.2)' }}>
                  <p className="font-semibold" style={{ color: '#58a6ff' }}>合約資訊</p>
                  <p style={{ color: '#8b949e' }}>物件：<span style={{ color: '#c9d1d9' }}>{genContract.propertyName}</span></p>
                  <p style={{ color: '#8b949e' }}>房客：<span style={{ color: '#c9d1d9' }}>{liveName(genContract.tenantId, genContract.tenantName)}</span></p>
                  <p style={{ color: '#8b949e' }}>期間：<span style={{ color: '#c9d1d9' }}>{genContract.startDate} ～ {genContract.endDate}</span></p>
                  {sheetKey === 'RENT_RECORDS' ? (
                    <>
                      <div style={{ borderTop: '1px solid rgba(56,139,253,0.15)', paddingTop: '6px', marginTop: '4px' }}>
                        {rent > 0 && <p style={{ color: '#8b949e' }}>月租金：<span style={{ color: '#c9d1d9' }}>${rent.toLocaleString()}</span></p>}
                        {mgmt > 0 && <p style={{ color: '#8b949e' }}>管理費：<span style={{ color: '#c9d1d9' }}>${mgmt.toLocaleString()}</span></p>}
                        {moto > 0 && <p style={{ color: '#8b949e' }}>機車停車費：<span style={{ color: '#c9d1d9' }}>${moto.toLocaleString()}</span></p>}
                        {car  > 0 && <p style={{ color: '#8b949e' }}>汽車停車費：<span style={{ color: '#c9d1d9' }}>${car.toLocaleString()}</span></p>}
                      </div>
                      <p style={{ color: '#8b949e', borderTop: '1px solid rgba(56,139,253,0.15)', paddingTop: '6px' }}>
                        每月應繳總計：<span style={{ color: '#3fb950', fontWeight: 600, fontSize: '15px' }}>${total.toLocaleString()}</span>
                      </p>
                    </>
                  ) : (
                    <p style={{ color: '#8b949e' }}>管理費：<span style={{ color: '#3fb950' }}>${mgmt.toLocaleString()}</span></p>
                  )}
                  <p className="text-xs" style={{ color: '#484f58' }}>※ 已存在月份不會重複新增</p>
                </div>
              );
            })()}
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setModal(null)} className="btn-ghost">取消</button>
            <button onClick={generateMonthly} disabled={!genContractId || generating} className="btn-success">{generating ? '生成中...' : '確認生成'}</button>
          </div>
        </Modal>
      )}

      {/* 新增/編輯 Modal */}
      {(modal === 'add' || modal === 'edit') && (
        <Modal title={`${modal === 'add' ? '新增' : '編輯'}${title}記錄`} onClose={() => setModal(null)}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label style={S.label}>物件</label>
              <select className="input-field" value={form.propertyName||''} onChange={e => setForm(f => ({...f, propertyName: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {data.properties.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>房客</label>
              <select className="input-field" value={form.tenantName||''} onChange={e => setForm(f => ({...f, tenantName: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {data.tenants.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>年份</label>
              <input type="number" className="input-field" value={form.year||''} onChange={e => setForm(f => ({...f, year: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>月份</label>
              <select className="input-field" value={form.month||''} onChange={e => setForm(f => ({...f, month: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {MONTHS.map(m => <option key={m} value={m}>{m} 月</option>)}
              </select>
            </div>
            {sheetKey === 'RENT_RECORDS' && (<>
              <div>
                <label style={S.label}>月租金</label>
                <input type="number" className="input-field" value={form.monthlyRent||''} onChange={e => setForm(f => ({...f, monthlyRent: e.target.value}))} />
              </div>
              <div>
                <label style={S.label}>管理費</label>
                <input type="number" className="input-field" value={form.managementFee||''} onChange={e => setForm(f => ({...f, managementFee: e.target.value}))} />
              </div>
              <div>
                <label style={S.label}>機車停車費</label>
                <input type="number" className="input-field" value={form.motoParkingFee||''} onChange={e => setForm(f => ({...f, motoParkingFee: e.target.value}))} />
              </div>
              <div>
                <label style={S.label}>汽車停車費</label>
                <input type="number" className="input-field" value={form.carParkingFee||''} onChange={e => setForm(f => ({...f, carParkingFee: e.target.value}))} />
              </div>
            </>)}
            <div>
              <label style={S.label}>{sheetKey === 'RENT_RECORDS' ? '應繳金額（總計）' : '應繳金額'}</label>
              <input type="number" className="input-field" value={form.amount||''} onChange={e => setForm(f => ({...f, amount: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>繳費截止日</label>
              <input type="date" className="input-field" value={form.dueDate||''} onChange={e => setForm(f => ({...f, dueDate: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>實際繳費日</label>
              <input type="date" className="input-field" value={form.paidDate||''} onChange={e => setForm(f => ({...f, paidDate: e.target.value}))} />
            </div>
            {sheetKey !== 'RENT_RECORDS' && (
              <div>
                <label style={S.label}>實繳金額</label>
                <input type="number" className="input-field" value={form.paidAmount||''} onChange={e => setForm(f => ({...f, paidAmount: e.target.value}))} />
              </div>
            )}
            <div>
              <label style={S.label}>繳費方式</label>
              <select className="input-field" value={form.paymentMethod||''} onChange={e => setForm(f => ({...f, paymentMethod: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>{sheetKey === 'RENT_RECORDS' ? '應繳總額繳交狀態' : '狀態'}</label>
              <select className="input-field" value={form.status||'未繳'} onChange={e => setForm(f => ({...f, status: e.target.value}))}>
                {['未繳','已繳','逾期','部分繳納'].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            {sheetKey === 'RENT_RECORDS' && (
              <div>
                <label style={S.label}>管理費繳交狀態</label>
                <select className="input-field" value={form.mgmtFeeStatus||'未繳'} onChange={e => setForm(f => ({...f, mgmtFeeStatus: e.target.value}))}>
                  {['未繳','已繳','逾期','部分繳納'].map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            )}
            <div className="col-span-2">
              <label style={S.label}>備註</label>
              <textarea className="input-field" rows={2} value={form.notes||''} onChange={e => setForm(f => ({...f, notes: e.target.value}))} />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setModal(null)} className="btn-ghost">取消</button>
            <button onClick={save} disabled={saving} className="btn-primary">{saving ? '儲存中...' : '儲存'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ─── 房東租金 Tab ─────────────────────────────────────────────────────────────
function LandlordPaymentTab() {
  const { data, loadSheet, addRecord, batchAddRecords, editRecord, removeRecord, SHEETS } = useApp();
  const [modal,         setModal]        = useState(null);
  const [form,          setForm]         = useState({});
  const [saving,        setSaving]       = useState(false);
  const [genLeaseId,    setGenLeaseId]   = useState('');
  const [generating,    setGenerating]   = useState(false);

  // 篩選條件
  const [fProperty, setFProperty] = useState('');
  const [fLandlord, setFLandlord] = useState('');
  const [fStatus,   setFStatus]   = useState('');
  const [fSearch,   setFSearch]   = useState('');

  // 排序
  const [sortKey, setSortKey] = useState('yearMonth');
  const [sortDir, setSortDir] = useState('desc');

  // 多選
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkSaving,  setBulkSaving]  = useState(false);

  // 分組展開
  const [expandedGroups, setExpandedGroups] = useState(new Set());

  const sheetName = SHEETS.LANDLORD_RENT_RECORDS;

  useEffect(() => {
    loadSheet(sheetName);
    loadSheet(SHEETS.MASTER_LEASES);
    loadSheet(SHEETS.PROPERTIES);
    loadSheet(SHEETS.LANDLORDS);
  }, []);

  useEffect(() => { setSelectedIds(new Set()); }, [fProperty, fLandlord, fStatus, fSearch]);

  const EMPTY = { id:'', masterLeaseId:'', propertyName:'', landlordName:'', amount:'', year: new Date().getFullYear().toString(), month:'', dueDate:'', paidDate:'', paidAmount:'', status:'未繳', paymentMethod:'', notes:'' };
  const MONTHS  = Array.from({length:12}, (_,i) => String(i+1).padStart(2,'0'));
  const METHODS = ['現金','銀行轉帳','LINE Pay','其他'];

  // 只顯示生效中或已到期的主租合約
  const activeLeases = (data.master_leases || []).filter(ml => {
    if (!ml.endDate) return true;
    const d = parseISO(ml.endDate);
    return isValid(d);
  });

  // 即時查詢大房東名稱
  const liveLandlordName = (landlordId, fallback) =>
    data.landlords.find(l => l.id === landlordId)?.name || fallback;

  const liveLandlordByLeaseId = (masterLeaseId, fallback) => {
    const ml = (data.master_leases || []).find(ml => ml.id === masterLeaseId);
    return liveLandlordName(ml?.landlordId, fallback);
  };

  const livePropertyByLeaseId = (masterLeaseId, fallback) => {
    const ml = (data.master_leases || []).find(ml => ml.id === masterLeaseId);
    if (!ml) return fallback;
    const prop = data.properties.find(p => p.id === ml.propertyId);
    return prop?.name || ml.propertyId || fallback;
  };

  // 從主租合約即時計算應繳金額
  const liveAmountByLeaseId = (masterLeaseId, storedAmount) => {
    const ml = (data.master_leases || []).find(ml => ml.id === masterLeaseId);
    if (!ml) return storedAmount;
    const amt = Number(ml.monthlyRent) || 0;
    return amt > 0 ? String(amt) : storedAmount;
  };

  // 排序點擊
  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ' ↕';

  // 篩選
  const all = data[sheetName] || [];
  const filtered = all.filter(r => {
    const liveLandlord = liveLandlordByLeaseId(r.masterLeaseId, r.landlordName);
    const liveProp     = livePropertyByLeaseId(r.masterLeaseId, r.propertyName);
    if (fProperty && liveProp         !== fProperty) return false;
    if (fLandlord && liveLandlord     !== fLandlord) return false;
    if (fStatus   && r.status         !== fStatus)   return false;
    if (fSearch   && !liveProp?.includes(fSearch) && !liveLandlord?.includes(fSearch) && !r.notes?.includes(fSearch)) return false;
    return true;
  }).sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    switch (sortKey) {
      case 'propertyName':  return dir * (livePropertyByLeaseId(a.masterLeaseId, a.propertyName) || '').localeCompare(livePropertyByLeaseId(b.masterLeaseId, b.propertyName) || '');
      case 'landlordName':  return dir * (liveLandlordByLeaseId(a.masterLeaseId, a.landlordName) || '').localeCompare(liveLandlordByLeaseId(b.masterLeaseId, b.landlordName) || '');
      case 'yearMonth':     return dir * (`${a.year}${a.month}`).localeCompare(`${b.year}${b.month}`);
      case 'amount':        return dir * (Number(liveAmountByLeaseId(a.masterLeaseId, a.amount)) - Number(liveAmountByLeaseId(b.masterLeaseId, b.amount)));
      case 'dueDate':       return dir * (a.dueDate || '').localeCompare(b.dueDate || '');
      case 'paidDate':      return dir * (a.paidDate || '').localeCompare(b.paidDate || '');
      case 'paidAmount':    return dir * (Number(a.paidAmount) - Number(b.paidAmount));
      case 'status':        return dir * (a.status || '').localeCompare(b.status || '');
      default:              return 0;
    }
  });

  // 依物件分組
  const toggleGroup = (name) => setExpandedGroups(prev => {
    const next = new Set(prev);
    next.has(name) ? next.delete(name) : next.add(name);
    return next;
  });

  const nowYM = parseInt(`${new Date().getFullYear()}${String(new Date().getMonth()+1).padStart(2,'0')}`);
  const ymInt = r => parseInt(`${r.year}${r.month || '01'}`);
  const groupMap = {};
  filtered.forEach(r => {
    const gk = livePropertyByLeaseId(r.masterLeaseId, r.propertyName) || '未指定物件';
    if (!groupMap[gk]) groupMap[gk] = [];
    groupMap[gk].push(r);
  });
  const groups = Object.entries(groupMap).map(([name, rows]) => {
    const sortedByDist = [...rows].sort((a,b) => Math.abs(ymInt(a)-nowYM) - Math.abs(ymInt(b)-nowYM));
    const previewIds  = new Set(sortedByDist.slice(0,2).map(r => r.id));
    const previewRows = sortedByDist.slice(0,2);
    const restRows    = rows.filter(r => !previewIds.has(r.id));
    const maxYM       = Math.max(...rows.map(ymInt));
    return { name, rows, previewRows, restRows, maxYM };
  }).sort((a,b) => b.maxYM - a.maxYM);

  // 多選
  const filteredIds   = filtered.map(r => r.id);
  const allSelected   = filteredIds.length > 0 && filteredIds.every(id => selectedIds.has(id));
  const someSelected  = filteredIds.some(id => selectedIds.has(id)) && !allSelected;
  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filteredIds));
  };
  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // 同步結果提示
  const [syncMsg, setSyncMsg] = useState(null);
  function showSyncMsg(ok, text) {
    setSyncMsg({ ok, text });
    setTimeout(() => setSyncMsg(null), 5000);
  }

  // 批次標記已繳
  const bulkMarkPaid = async () => {
    const targets = filtered.filter(r => selectedIds.has(r.id) && r.status !== '已繳');
    if (targets.length === 0) { setSelectedIds(new Set()); return; }
    setBulkSaving(true);
    try {
      for (const r of targets) {
        const amt = liveAmountByLeaseId(r.masterLeaseId, r.amount);
        const today = new Date().toISOString().slice(0,10);
        await editRecord(sheetName, r.id, { status: '已繳', paidDate: today, paidAmount: amt });
        // 同步至盈佳投資系統
        if (getImsSpreadsheetId()) {
          const fullRecord = { ...r, status: '已繳', paidDate: today, paidAmount: amt };
          try {
            const res = await syncLandlordRentToExpense(fullRecord);
            showSyncMsg(res.ok, res.msg);
          } catch (e) {
            showSyncMsg(false, `同步失敗：${e?.result?.error?.message || e?.message || e}`);
          }
        }
      }
      setSelectedIds(new Set());
    } finally { setBulkSaving(false); }
  };

  // 篩選下拉選項
  const propOptions     = [...new Set(all.map(r => livePropertyByLeaseId(r.masterLeaseId, r.propertyName)).filter(Boolean))];
  const landlordOptions = [...new Set(all.map(r => liveLandlordByLeaseId(r.masterLeaseId, r.landlordName)).filter(Boolean))];

  const openAdd  = () => { setForm({ ...EMPTY, id: uuid() }); setModal('add'); };
  const openEdit = (row) => { setForm(row); setModal('edit'); };

  const save = async () => {
    setSaving(true);
    try {
      if (modal === 'add') {
        await addRecord(sheetName, form);
      } else {
        await editRecord(sheetName, form.id, form);
        // 編輯後若狀態為已繳，嘗試同步至盈佳（ALREADY_SYNCED 時靜默成功）
        if (form.status === '已繳' && getImsSpreadsheetId()) {
          try {
            const res = await syncLandlordRentToExpense(form);
            showSyncMsg(res.ok, res.msg);
          } catch (e) {
            showSyncMsg(false, `同步失敗：${e?.result?.error?.message || e?.message || e}`);
          }
        }
      }
      setModal(null);
    } finally { setSaving(false); }
  };

  // 一鍵生成
  const generateMonthly = async () => {
    const lease = (data.master_leases || []).find(ml => ml.id === genLeaseId);
    if (!lease) return;
    const start = parseISO(lease.startDate);
    const end   = parseISO(lease.endDate);
    if (!isValid(start) || !isValid(end)) { alert('主租合約日期格式有誤'); return; }
    const landlordName = liveLandlordName(lease.landlordId, lease.landlordId || '');
    const prop = data.properties.find(p => p.id === lease.propertyId);
    const propertyName = prop?.name || lease.propertyId || '';
    const amount = String(Number(lease.monthlyRent) || 0);
    const dueDay = String(lease.paymentDueDay || '05').padStart(2, '0');
    const existing = new Set((data[sheetName] || []).filter(r => r.masterLeaseId === genLeaseId).map(r => `${r.year}-${r.month}`));
    const records = [];
    let cur = start;
    while (cur <= end) {
      const year = format(cur, 'yyyy'), month = format(cur, 'MM');
      if (!existing.has(`${year}-${month}`)) {
        records.push({ id: uuid(), masterLeaseId: lease.id, propertyName, landlordName, amount, year, month, dueDate: `${year}-${month}-${dueDay}`, paidDate:'', paidAmount:'', status:'未繳', paymentMethod:'', notes:'' });
      }
      cur = addMonths(cur, 1);
    }
    if (records.length === 0) { alert('所有月份已存在！'); setModal(null); return; }
    setGenerating(true);
    try {
      await batchAddRecords(sheetName, records);
      alert(`已生成 ${records.length} 筆房東租金記錄`);
      setModal(null);
    } finally { setGenerating(false); }
  };

  const togglePaid = async (row) => {
    if (row.status === '已繳') {
      await editRecord(sheetName, row.id, { status: '未繳', paidDate: '', paidAmount: '' });
    } else {
      const amt = liveAmountByLeaseId(row.masterLeaseId, row.amount);
      const today = new Date().toISOString().slice(0,10);
      await editRecord(sheetName, row.id, { status: '已繳', paidDate: today, paidAmount: amt });
      // 同步至盈佳投資系統
      if (getImsSpreadsheetId()) {
        const fullRecord = { ...row, status: '已繳', paidDate: today, paidAmount: amt };
        try {
          const res = await syncLandlordRentToExpense(fullRecord);
          showSyncMsg(res.ok, res.msg);
        } catch (e) {
          showSyncMsg(false, `同步失敗：${e?.result?.error?.message || e?.message || e}`);
        }
      }
    }
  };

  const genLease = (data.master_leases || []).find(ml => ml.id === genLeaseId);

  return (
    <div>
      {/* IMS 同步結果提示 */}
      {syncMsg && (
        <div style={{
          marginBottom: '12px', padding: '10px 16px', borderRadius: '8px', fontSize: '13px',
          background: syncMsg.ok ? 'rgba(35,134,54,0.12)' : 'rgba(248,81,73,0.12)',
          border: `1px solid ${syncMsg.ok ? 'rgba(35,134,54,0.35)' : 'rgba(248,81,73,0.35)'}`,
          color: syncMsg.ok ? '#3fb950' : '#f85149',
          display: 'flex', alignItems: 'center', gap: '8px',
        }}>
          <span>{syncMsg.ok ? '✓ 盈佳系統同步成功' : '⚠ 盈佳系統同步'}</span>
          <span style={{ color: syncMsg.ok ? '#8b949e' : '#f85149' }}>{syncMsg.text}</span>
        </div>
      )}
      {/* 說明提示 */}
      <div className="mb-4 rounded-lg px-4 py-2 text-xs" style={{ background: 'rgba(248,81,73,0.06)', border: '1px solid rgba(248,81,73,0.15)', color: '#6e7681' }}>
        🏢 記錄<strong style={{color:'#8b949e'}}>每月繳給大房東</strong>的租金，對應「合約管理 → 房東合約管理」中的主租合約。
      </div>

      {/* 工具列 */}
      <div className="flex flex-wrap gap-2 mb-5">
        <input placeholder="搜尋..." value={fSearch} onChange={e => setFSearch(e.target.value)} className="filter-input w-40" />
        <select value={fProperty} onChange={e => setFProperty(e.target.value)} className="filter-input">
          <option value="">所有物件</option>
          {propOptions.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={fLandlord} onChange={e => setFLandlord(e.target.value)} className="filter-input">
          <option value="">所有大房東</option>
          {landlordOptions.map(l => <option key={l} value={l}>{l}</option>)}
        </select>
        <select value={fStatus} onChange={e => setFStatus(e.target.value)} className="filter-input">
          <option value="">全部狀態</option>
          {['未繳','已繳','逾期','部分繳納'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="self-center text-xs ml-1" style={{ color: '#484f58' }}>{filtered.length} 筆</span>
        <div className="ml-auto flex gap-2">
          <button onClick={() => { setGenLeaseId(''); setModal('generate'); }} className="btn-success">⚡ 一鍵生成</button>
          <button onClick={openAdd} className="btn-primary">+ 新增房東租金</button>
        </div>
      </div>

      {/* 批次操作列 */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-3 mb-3 px-4 py-2 rounded-lg text-sm"
          style={{ background: 'rgba(248,81,73,0.08)', border: '1px solid rgba(248,81,73,0.25)' }}>
          <span style={{ color: '#f85149' }}>已選 {selectedIds.size} 筆</span>
          <button onClick={bulkMarkPaid} disabled={bulkSaving} className="btn-success text-xs" style={{ padding: '0.25rem 0.75rem' }}>
            {bulkSaving ? '處理中...' : '✓ 標記已繳'}
          </button>
          <button onClick={() => setSelectedIds(new Set())} className="text-xs" style={{ color: '#6e7681', background: 'none', border: 'none', cursor: 'pointer' }}>取消選取</button>
        </div>
      )}

      {/* 表格 */}
      <div style={S.tableWrap}>
        <div style={S.tableScroll}>
        <table style={{ width: '100%', minWidth: '750px' }} className="text-sm">
          <thead><tr>
            <th style={{ ...S.th, width: '3rem', textAlign: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                <div style={{ display: 'flex', gap: '3px' }}>
                  <button onClick={() => setSelectedIds(new Set(filteredIds))} style={{ fontSize: '9px', color: '#f85149', background: 'none', border: '1px solid rgba(248,81,73,0.35)', borderRadius: '3px', padding: '1px 5px', cursor: 'pointer', lineHeight: 1.5 }}>全選</button>
                  <button onClick={() => setSelectedIds(new Set())} style={{ fontSize: '9px', color: '#6e7681', background: 'none', border: '1px solid rgba(110,118,129,0.35)', borderRadius: '3px', padding: '1px 5px', cursor: 'pointer', lineHeight: 1.5 }}>清除</button>
                </div>
                <input type="checkbox" checked={allSelected} ref={el => { if (el) el.indeterminate = someSelected; }}
                  onChange={toggleSelectAll} className="w-4 h-4 cursor-pointer rounded accent-red-500" />
              </div>
            </th>
            <th style={{ ...S.th, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('status')}>
              狀態<span style={{ opacity: 0.5, fontSize: '0.65rem' }}>{sortIcon('status')}</span>
            </th>
            {[
              { label: '物件', key: 'propertyName' },
              { label: '大房東', key: 'landlordName' },
              { label: '年月', key: 'yearMonth' },
              { label: '應繳', key: 'amount' },
              { label: '確認繳費日', key: 'paidDate' },
              { label: '實繳', key: 'paidAmount' },
              { label: '方式', key: 'paymentMethod' },
            ].map(col => (
              <th key={col.key} style={{ ...S.th, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                onClick={() => handleSort(col.key)}>
                {col.label}<span style={{ opacity: 0.5, fontSize: '0.65rem' }}>{sortIcon(col.key)}</span>
              </th>
            ))}
            <th style={S.th}>操作</th>
          </tr></thead>
          <tbody>
            {filtered.length === 0
              ? <tr><td colSpan={11} className="text-center py-10" style={{ color: '#484f58' }}>尚無房東租金資料</td></tr>
              : groups.map(group => {
                const isExpanded = expandedGroups.has(group.name);
                const displayRows = isExpanded ? group.rows : group.previewRows;
                const unpaidCount = group.rows.filter(r => r.status === '未繳').length;
                return (
                  <React.Fragment key={group.name}>
                    <tr style={{ background: '#0d1117', borderTop: '2px solid #21262d' }}>
                      <td colSpan={11} style={{ padding: '7px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <button onClick={() => toggleGroup(group.name)}
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', color: '#e6edf3', fontSize: '13px', fontWeight: 600, padding: 0 }}>
                            <span style={{ fontSize: '11px', color: '#6e7681', transition: 'transform 0.2s', display: 'inline-block', transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}>▶</span>
                            {group.name}
                          </button>
                          <span style={{ fontSize: '11px', color: '#484f58' }}>{group.rows.length} 筆</span>
                          {unpaidCount > 0 && (
                            <span style={{ fontSize: '11px', color: '#f85149', background: 'rgba(248,81,73,0.1)', border: '1px solid rgba(248,81,73,0.3)', borderRadius: '10px', padding: '1px 7px' }}>
                              未繳 {unpaidCount} 筆
                            </span>
                          )}
                          {!isExpanded && group.restRows.length > 0 && (
                            <span style={{ fontSize: '11px', color: '#484f58' }}>（展開顯示全部）</span>
                          )}
                        </div>
                      </td>
                    </tr>
                    {displayRows.map(r => {
                      const isSelected = selectedIds.has(r.id);
                      const liveLandlord = liveLandlordByLeaseId(r.masterLeaseId, r.landlordName);
                      const liveProp     = livePropertyByLeaseId(r.masterLeaseId, r.propertyName);
                      return (
                        <tr key={r.id} style={{ ...S.row, opacity: r.status === '已繳' ? 0.55 : 1, background: isSelected ? 'rgba(248,81,73,0.05)' : 'transparent' }}
                          onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#1c2128'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = isSelected ? 'rgba(248,81,73,0.05)' : 'transparent'; }}>
                          <td style={{ ...S.td, textAlign: 'center' }}>
                            <input type="checkbox" checked={isSelected} onChange={() => toggleSelect(r.id)}
                              className="w-4 h-4 cursor-pointer rounded" />
                          </td>
                          <td style={{ ...S.td, cursor: 'pointer' }} title="點選切換繳款狀態" onClick={() => togglePaid(r)}>
                            <div style={{ display: 'inline-flex' }}>{paymentStatusBadge(r.status)}</div>
                          </td>
                          <td style={{ ...S.td, fontWeight: 500, color: '#e6edf3' }}>{liveProp}</td>
                          <td style={S.td}>{liveLandlord}</td>
                          <td style={{ ...S.td, color: '#8b949e' }}>{r.year}/{r.month}</td>
                          <td style={S.td}>{(() => {
                            const liveAmt = liveAmountByLeaseId(r.masterLeaseId, r.amount);
                            return liveAmt ? `$${Number(liveAmt).toLocaleString()}` : '-';
                          })()}</td>
                          <td style={{ ...S.td, color: r.paidDate ? '#3fb950' : '#484f58', fontSize: '12px' }}>{r.paidDate || '—'}</td>
                          <td style={S.td}>{r.paidAmount ? `$${Number(r.paidAmount).toLocaleString()}` : '-'}</td>
                          <td style={{ ...S.td, color: '#8b949e' }}>{r.paymentMethod || '-'}</td>
                          <td style={S.td}>
                            <div className="flex gap-3">
                              <button onClick={() => openEdit(r)} className="text-xs transition-colors" style={{ color: '#58a6ff' }} onMouseEnter={e => e.currentTarget.style.color='#79c0ff'} onMouseLeave={e => e.currentTarget.style.color='#58a6ff'}>編輯</button>
                              <button onClick={() => { if (window.confirm('確定刪除？')) removeRecord(sheetName, r.id); }} className="text-xs transition-colors" style={{ color: '#6e7681' }} onMouseEnter={e => e.currentTarget.style.color='#f85149'} onMouseLeave={e => e.currentTarget.style.color='#6e7681'}>刪除</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {!isExpanded && group.restRows.length > 0 && (
                      <tr style={{ background: '#13191f' }}>
                        <td colSpan={11} style={{ padding: '6px 14px', textAlign: 'center' }}>
                          <button onClick={() => toggleGroup(group.name)}
                            style={{ fontSize: '11px', color: '#f85149', background: 'none', border: '1px solid rgba(248,81,73,0.25)', borderRadius: '12px', padding: '3px 16px', cursor: 'pointer' }}>
                            ＋ 顯示其餘 {group.restRows.length} 筆記錄
                          </button>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            }
          </tbody>
        </table>
        </div>
      </div>

      {/* 一鍵生成 Modal */}
      {modal === 'generate' && (
        <Modal title="⚡ 一鍵生成房東租金每月記錄" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <div>
              <label style={S.label}>選擇主租合約（房東合約）</label>
              <select className="input-field" value={genLeaseId} onChange={e => setGenLeaseId(e.target.value)}>
                <option value="">-- 選擇合約 --</option>
                {activeLeases.map(ml => {
                  const prop  = data.properties.find(p => p.id === ml.propertyId);
                  const lname = liveLandlordName(ml.landlordId, ml.landlordId || '');
                  return (
                    <option key={ml.id} value={ml.id}>
                      {prop?.name || ml.propertyId} — {lname}（{ml.startDate} ~ {ml.endDate}）
                    </option>
                  );
                })}
              </select>
            </div>
            {genLease && (() => {
              const prop     = data.properties.find(p => p.id === genLease.propertyId);
              const lname    = liveLandlordName(genLease.landlordId, genLease.landlordId || '');
              const rent     = Number(genLease.monthlyRent) || 0;
              return (
                <div className="rounded-lg p-4 text-sm space-y-1.5" style={{ background: 'rgba(248,81,73,0.07)', border: '1px solid rgba(248,81,73,0.2)' }}>
                  <p className="font-semibold" style={{ color: '#f85149' }}>主租合約資訊</p>
                  <p style={{ color: '#8b949e' }}>物件：<span style={{ color: '#c9d1d9' }}>{prop?.name || genLease.propertyId}</span></p>
                  <p style={{ color: '#8b949e' }}>大房東：<span style={{ color: '#c9d1d9' }}>{lname}</span></p>
                  <p style={{ color: '#8b949e' }}>期間：<span style={{ color: '#c9d1d9' }}>{genLease.startDate} ～ {genLease.endDate}</span></p>
                  {genLease.paymentDueDay && (
                    <p style={{ color: '#8b949e' }}>繳費日：<span style={{ color: '#c9d1d9' }}>每月 {genLease.paymentDueDay} 日</span></p>
                  )}
                  <div style={{ borderTop: '1px solid rgba(248,81,73,0.15)', paddingTop: '6px', marginTop: '4px' }}>
                    <p style={{ color: '#8b949e' }}>每月應繳：<span style={{ color: '#f85149', fontWeight: 600, fontSize: '15px' }}>${rent.toLocaleString()}</span></p>
                  </div>
                  <p className="text-xs" style={{ color: '#484f58' }}>※ 已存在月份不會重複新增</p>
                </div>
              );
            })()}
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setModal(null)} className="btn-ghost">取消</button>
            <button onClick={generateMonthly} disabled={!genLeaseId || generating} className="btn-success">{generating ? '生成中...' : '確認生成'}</button>
          </div>
        </Modal>
      )}

      {/* 新增/編輯 Modal */}
      {(modal === 'add' || modal === 'edit') && (
        <Modal title={`${modal === 'add' ? '新增' : '編輯'}房東租金記錄`} onClose={() => setModal(null)}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label style={S.label}>物件</label>
              <select className="input-field" value={form.propertyName||''} onChange={e => setForm(f => ({...f, propertyName: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {data.properties.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>大房東</label>
              <select className="input-field" value={form.landlordName||''} onChange={e => setForm(f => ({...f, landlordName: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {(data.landlords || []).map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>年份</label>
              <input type="number" className="input-field" value={form.year||''} onChange={e => setForm(f => ({...f, year: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>月份</label>
              <select className="input-field" value={form.month||''} onChange={e => setForm(f => ({...f, month: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {MONTHS.map(m => <option key={m} value={m}>{m} 月</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>應繳金額</label>
              <input type="number" className="input-field" value={form.amount||''} onChange={e => setForm(f => ({...f, amount: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>繳費截止日</label>
              <input type="date" className="input-field" value={form.dueDate||''} onChange={e => setForm(f => ({...f, dueDate: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>實際繳費日</label>
              <input type="date" className="input-field" value={form.paidDate||''} onChange={e => setForm(f => ({...f, paidDate: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>實繳金額</label>
              <input type="number" className="input-field" value={form.paidAmount||''} onChange={e => setForm(f => ({...f, paidAmount: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>繳費方式</label>
              <select className="input-field" value={form.paymentMethod||''} onChange={e => setForm(f => ({...f, paymentMethod: e.target.value}))}>
                <option value="">-- 選擇 --</option>
                {METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>狀態</label>
              <select className="input-field" value={form.status||'未繳'} onChange={e => setForm(f => ({...f, status: e.target.value}))}>
                {['未繳','已繳','逾期','部分繳納'].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label style={S.label}>備註</label>
              <textarea className="input-field" rows={2} value={form.notes||''} onChange={e => setForm(f => ({...f, notes: e.target.value}))} />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setModal(null)} className="btn-ghost">取消</button>
            <button onClick={save} disabled={saving} className="btn-primary">{saving ? '儲存中...' : '儲存'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ─── 押金 Tab（從合約自動計算，不依賴獨立的押金 Sheet）────────────────────────
function DepositTab() {
  const { data, loadSheet, SHEETS } = useApp();
  const [fProperty, setFProperty] = useState('');
  const [fStatus,   setFStatus]   = useState('');
  const [fSearch,   setFSearch]   = useState('');
  const [sortKey,   setSortKey]   = useState('propertyName');
  const [sortDir,   setSortDir]   = useState('asc');

  useEffect(() => {
    loadSheet(SHEETS.CONTRACTS);
    loadSheet(SHEETS.TENANTS);
  }, []);

  const liveName = (tenantId, fallback) =>
    data.tenants.find(t => t.id === tenantId)?.name || fallback;

  // 依（物件 + 房客）分組，找出每個租約的押金資訊
  const groupMap = {};
  (data.contracts || []).forEach(c => {
    const key = `${c.propertyId || c.propertyName}__${c.tenantId || c.tenantName}`;
    if (!groupMap[key]) groupMap[key] = [];
    groupMap[key].push(c);
  });

  // 計算押金狀態
  const calcDepositStatus = (contracts) => {
    const sorted = [...contracts].sort((a,b) => (a.startDate||'').localeCompare(b.startDate||''));
    const latest = sorted[sorted.length - 1];
    const isEarly = latest.earlyTermination === 'true' || latest.earlyTermination === true;
    if (isEarly) {
      if (latest.depositHandling === '無息返還') return { status: '無息返還', deduction: null };
      if (latest.depositHandling === '扣抵') return { status: '扣抵', deduction: latest.depositDeduction };
      return { status: '待確認', deduction: null };
    }
    const cs = calcContractStatus(latest.endDate, latest.earlyTermination);
    if (cs === '已到期') return { status: '無息返還', deduction: null };
    return { status: '持有押金', deduction: null };
  };

  // 建立展示列表
  const allGroups = Object.values(groupMap).map(contracts => {
    const sorted = [...contracts].sort((a,b) => (a.startDate||'').localeCompare(b.startDate||''));
    const first  = sorted[0];
    const latest = sorted[sorted.length - 1];
    const tenantName = liveName(first.tenantId, first.tenantName);
    const { status: depositStatus, deduction } = calcDepositStatus(contracts);
    const liveCS = calcContractStatus(latest.endDate, latest.earlyTermination);
    return {
      key: `${first.propertyId||first.propertyName}__${first.tenantId||first.tenantName}`,
      propertyName: first.propertyName || '—',
      tenantName,
      depositAmount: first.depositAmount,
      receivedDate:  first.startDate,
      depositStatus,
      deduction,
      contractStatus: liveCS,
      contractCount: contracts.length,
      latestEndDate: latest.endDate,
    };
  });

  const propOptions = [...new Set(allGroups.map(g => g.propertyName).filter(Boolean))].sort();

  const filtered = allGroups.filter(g => {
    if (fProperty && g.propertyName !== fProperty) return false;
    if (fStatus   && g.depositStatus !== fStatus)  return false;
    if (fSearch   && !g.propertyName.includes(fSearch) && !g.tenantName.includes(fSearch)) return false;
    return true;
  });

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ' ↕';

  const sorted = [...filtered].sort((a,b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    switch (sortKey) {
      case 'propertyName':   return dir * (a.propertyName||'').localeCompare(b.propertyName||'');
      case 'tenantName':     return dir * (a.tenantName||'').localeCompare(b.tenantName||'');
      case 'depositAmount':  return dir * (Number(a.depositAmount||0) - Number(b.depositAmount||0));
      case 'receivedDate':   return dir * (a.receivedDate||'').localeCompare(b.receivedDate||'');
      case 'depositStatus':  return dir * (a.depositStatus||'').localeCompare(b.depositStatus||'');
      case 'contractStatus': return dir * (a.contractStatus||'').localeCompare(b.contractStatus||'');
      default: return 0;
    }
  });

  const depositStatusColor = (s) => ({
    '持有押金': '#58a6ff',
    '無息返還': '#3fb950',
    '扣抵':     '#f0883e',
    '待確認':   '#d29922',
  }[s] || '#8b949e');

  const COLS = [
    { label: '物件', key: 'propertyName' },
    { label: '房客', key: 'tenantName' },
    { label: '押金金額', key: 'depositAmount' },
    { label: '收取日（合約起始）', key: 'receivedDate' },
    { label: '押金狀態', key: 'depositStatus' },
    { label: '合約狀態', key: 'contractStatus' },
  ];

  return (
    <div>
      {/* 說明提示 */}
      <div className="mb-4 rounded-lg px-4 py-2 text-xs" style={{ background: 'rgba(56,139,253,0.06)', border: '1px solid rgba(56,139,253,0.15)', color: '#6e7681' }}>
        💡 押金資料自動從合約計算：以同物件同房客的<strong style={{color:'#8b949e'}}>最早合約</strong>為準。續住不重複收押金；提前解約時請在合約管理中設定押金處理方式。
      </div>

      {/* 工具列 */}
      <div className="flex flex-wrap gap-2 mb-5">
        <input placeholder="搜尋物件、房客..." value={fSearch} onChange={e => setFSearch(e.target.value)} className="filter-input w-40" />
        <select value={fProperty} onChange={e => setFProperty(e.target.value)} className="filter-input">
          <option value="">所有物件</option>
          {propOptions.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={fStatus} onChange={e => setFStatus(e.target.value)} className="filter-input">
          <option value="">全部押金狀態</option>
          {['持有押金','無息返還','扣抵','待確認'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="self-center text-xs ml-1" style={{ color: '#484f58' }}>{sorted.length} 筆</span>
      </div>

      <div style={S.tableWrap}>
        <div style={S.tableScroll}>
          <table style={{ width: '100%', minWidth: '800px' }} className="text-sm">
            <thead><tr>
              {COLS.map(col => (
                <th key={col.key} style={{ ...S.th, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                  onClick={() => handleSort(col.key)}>
                  {col.label}<span style={{ opacity: 0.5, fontSize: '0.65rem' }}>{sortIcon(col.key)}</span>
                </th>
              ))}
            </tr></thead>
            <tbody>
              {sorted.length === 0
                ? <tr><td colSpan={6} className="text-center py-10" style={{ color: '#484f58' }}>尚無押金資料（請先在合約管理中建立合約）</td></tr>
                : sorted.map(g => (
                <tr key={g.key} style={S.row}
                  onMouseEnter={e => e.currentTarget.style.background = '#1c2128'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <td style={{ ...S.td, fontWeight: 500, color: '#e6edf3' }}>
                    {g.propertyName}
                    {g.contractCount > 1 && (
                      <span style={{ marginLeft: '6px', fontSize: '10px', color: '#58a6ff', background: 'rgba(88,166,255,0.1)', border: '1px solid rgba(88,166,255,0.25)', borderRadius: '8px', padding: '1px 5px' }}>
                        續{g.contractCount}份
                      </span>
                    )}
                  </td>
                  <td style={S.td}>{g.tenantName}</td>
                  <td style={{ ...S.td, color: '#3fb950', fontWeight: 500 }}>
                    {g.depositAmount ? `$${Number(g.depositAmount).toLocaleString()}` : <span style={{color:'#484f58'}}>—</span>}
                  </td>
                  <td style={{ ...S.td, color: '#8b949e', fontSize: '12px' }}>{g.receivedDate || '—'}</td>
                  <td style={S.td}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '10px', color: depositStatusColor(g.depositStatus), background: `${depositStatusColor(g.depositStatus)}1a`, border: `1px solid ${depositStatusColor(g.depositStatus)}44` }}>
                        {g.depositStatus}
                      </span>
                      {g.depositStatus === '扣抵' && g.deduction && (
                        <span style={{ fontSize: '11px', color: '#f0883e' }}>
                          扣 ${Number(g.deduction).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </td>
                  <td style={S.td}>{contractStatusBadge(g.contractStatus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
const TABS = [
  { key: 'rent',          label: '🧑 房客租金', color: '#388bfd' },
  { key: 'landlord_rent', label: '🏢 房東租金', color: '#f85149' },
  { key: 'deposit',       label: '💰 押金管理',  color: '#3fb950' },
];

export default function Financial() {
  const [tab, setTab] = useState('rent');

  return (
    <div>
      <h2 className="page-title">財務管理</h2>

      {/* Tab 列 */}
      <div className="flex gap-1 mb-6" style={{ borderBottom: '1px solid #21262d' }}>
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className="px-5 py-2.5 text-sm font-medium transition-all -mb-px"
            style={{
              borderBottom: tab === t.key ? `2px solid ${t.color}` : '2px solid transparent',
              color: tab === t.key ? t.color : '#6e7681',
            }}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'rent'          && <PaymentTab sheetKey="RENT_RECORDS" title="租金" />}
      {tab === 'landlord_rent' && <LandlordPaymentTab />}
      {tab === 'deposit'       && <DepositTab />}
    </div>
  );
}

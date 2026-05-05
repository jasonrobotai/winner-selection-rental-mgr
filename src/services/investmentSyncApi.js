/**
 * investmentSyncApi.js
 * 將不動產管理系統的租金記錄同步至盈佳投資管理系統（IMS）的月收入 / 月支出
 */

export const LS_IMS_ID_KEY = 'rms_ims_spreadsheet_id';

export function getImsSpreadsheetId() {
  return localStorage.getItem(LS_IMS_ID_KEY) || '';
}

// ── IMS 欄位定義 ──────────────────────────────────────────────────────────────
const IMS_INCOME_HEADERS  = ['id','categoryId','categoryName','amount','date','notes','createdAt','currency'];
const IMS_EXPENSE_HEADERS = ['id','categoryId','categoryName','amount','date','notes','autoFromLoan','loanId','createdAt','currency'];

function generateId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

/**
 * 確保 IMS 試算表中指定的 sheet tab 存在（若不存在則建立含 header 的 tab）
 */
async function ensureImsSheet(imsId, sheetName, headers) {
  // 先嘗試讀取
  try {
    await window.gapi.client.sheets.spreadsheets.values.get({
      spreadsheetId: imsId,
      range: `${sheetName}!A1:A1`,
    });
    return; // 存在，直接回傳
  } catch (e) {
    const msg = e?.result?.error?.message || e?.message || '';
    if (!msg.includes('Unable to parse range') && !msg.includes('not found')) {
      throw e; // 其他錯誤直接拋出
    }
  }

  // tab 不存在，建立它
  await window.gapi.client.sheets.spreadsheets.batchUpdate({
    spreadsheetId: imsId,
    resource: {
      requests: [{ addSheet: { properties: { title: sheetName } } }],
    },
  });

  // 寫入 header 列
  await window.gapi.client.sheets.spreadsheets.values.update({
    spreadsheetId: imsId,
    range: `${sheetName}!A1`,
    valueInputOption: 'RAW',
    resource: { values: [headers] },
  });
}

/**
 * 讀取 IMS sheet 記錄（用於重複偵測）
 */
async function readImsSheet(imsId, sheetName) {
  try {
    const resp = await window.gapi.client.sheets.spreadsheets.values.get({
      spreadsheetId: imsId,
      range: `${sheetName}!A:ZZ`,
    });
    const values = resp.result.values;
    if (!values || values.length < 2) return [];
    const headers = values[0];
    return values.slice(1)
      .filter(row => row.some(c => c !== ''))
      .map(row => {
        const obj = {};
        headers.forEach((h, i) => { obj[h] = row[i] ?? ''; });
        return obj;
      });
  } catch {
    return [];
  }
}

/**
 * 在 IMS sheet 末端新增一列
 */
async function appendImsRow(imsId, sheetName, headers, record) {
  const row = headers.map(h => record[h] ?? '');
  await window.gapi.client.sheets.spreadsheets.values.append({
    spreadsheetId: imsId,
    range: `${sheetName}!A1`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    resource: { values: [row] },
  });
}

/**
 * 測試與 IMS 試算表的連線（用於設定頁面）
 * @returns {{ ok: boolean, msg: string }}
 */
export async function testImsConnection() {
  const imsId = getImsSpreadsheetId();
  if (!imsId) return { ok: false, msg: '尚未設定 IMS 試算表 ID' };

  try {
    const resp = await window.gapi.client.sheets.spreadsheets.get({
      spreadsheetId: imsId,
      fields: 'properties.title,sheets.properties.title',
    });
    const title  = resp.result.properties?.title || '（無標題）';
    const sheets = (resp.result.sheets || []).map(s => s.properties?.title).join(', ');
    return { ok: true, msg: `✓ 成功連線：${title}（分頁：${sheets || '無'}）` };
  } catch (e) {
    const msg = e?.result?.error?.message || e?.message || String(e);
    if (msg.includes('404') || msg.includes('not found')) {
      return { ok: false, msg: '找不到此試算表，請確認 ID 是否正確' };
    }
    if (msg.includes('403') || msg.includes('permission')) {
      return { ok: false, msg: '權限不足，請確認已使用正確的 Google 帳號登入' };
    }
    return { ok: false, msg: `連線失敗：${msg}` };
  }
}

/**
 * 將 recordId 轉換成簡短同步標籤（取前 8 碼，無連字號）
 * 例：ee86edd0-38f3-... → [rms:ee86edd0]
 */
function makeSyncTag(recordId) {
  return `[rms:${recordId.replace(/-/g, '').slice(0, 8)}]`;
}

/**
 * 重複偵測：同時相容新格式 [rms:8碼] 與舊格式 [RMS:full-uuid]
 */
function isAlreadySynced(rows, recordId) {
  const shortTag  = makeSyncTag(recordId);
  const legacyTag = `[RMS:${recordId}]`;
  return rows.some(r => {
    const n = r.notes || '';
    return n.includes(shortTag) || n.includes(legacyTag);
  });
}

/**
 * 組合備註字串：可讀欄位在前，同步標籤附在最後
 */
function buildNotes(syncTag, parts) {
  const readable = parts.filter(Boolean).join(' ').trim();
  return readable ? `${readable} ${syncTag}` : syncTag;
}

/**
 * 同步房客租金（已繳）→ IMS 月收入
 */
export async function syncRentToIncome(rentRecord) {
  const imsId = getImsSpreadsheetId();
  if (!imsId) throw new Error('IMS 試算表 ID 未設定');

  // 確保 income sheet tab 存在
  await ensureImsSheet(imsId, 'income', IMS_INCOME_HEADERS);

  // 重複偵測（兼容新舊格式）
  const existing = await readImsSheet(imsId, 'income');
  if (isAlreadySynced(existing, rentRecord.id)) {
    return { ok: true, reason: 'ALREADY_SYNCED', msg: '此筆記錄已同步過（盈佳已有對應月收入）' };
  }

  // 金額 = 應繳總額 - 管理費
  const totalAmount = parseFloat(rentRecord.amount) || 0;
  const mgmtFee    = parseFloat(rentRecord.managementFee) || 0;
  const incomeAmt  = Math.max(0, totalAmount - mgmtFee);

  const date = rentRecord.paidDate
    || `${rentRecord.year}-${String(rentRecord.month).padStart(2, '0')}-01`;

  const syncTag = makeSyncTag(rentRecord.id);
  const notes = buildNotes(syncTag, [
    rentRecord.propertyName,
    rentRecord.tenantName,
    rentRecord.paymentMethod ? `(${rentRecord.paymentMethod})` : '',
    rentRecord.notes || '',
  ]);

  const record = {
    id: generateId(), categoryId: '', categoryName: '不動產租金收入',
    amount: String(incomeAmt), date, notes,
    createdAt: new Date().toISOString(), currency: 'TWD',
  };

  await appendImsRow(imsId, 'income', IMS_INCOME_HEADERS, record);
  return { ok: true, msg: `已同步月收入：TWD ${incomeAmt.toLocaleString()}（${date}）` };
}

/**
 * 同步房東租金（已繳）→ IMS 月支出
 */
export async function syncLandlordRentToExpense(landlordRecord) {
  const imsId = getImsSpreadsheetId();
  if (!imsId) throw new Error('IMS 試算表 ID 未設定');

  // 確保 expense sheet tab 存在
  await ensureImsSheet(imsId, 'expense', IMS_EXPENSE_HEADERS);

  // 重複偵測（兼容新舊格式）
  const existing = await readImsSheet(imsId, 'expense');
  if (isAlreadySynced(existing, landlordRecord.id)) {
    return { ok: true, reason: 'ALREADY_SYNCED', msg: '此筆記錄已同步過（盈佳已有對應月支出）' };
  }

  const expenseAmt = parseFloat(landlordRecord.paidAmount || landlordRecord.amount) || 0;
  const date = landlordRecord.paidDate
    || `${landlordRecord.year}-${String(landlordRecord.month).padStart(2, '0')}-01`;

  const syncTag = makeSyncTag(landlordRecord.id);
  const notes = buildNotes(syncTag, [
    landlordRecord.propertyName,
    landlordRecord.landlordName,
    landlordRecord.paymentMethod ? `(${landlordRecord.paymentMethod})` : '',
    landlordRecord.notes || '',
  ]);

  const record = {
    id: generateId(), categoryId: '', categoryName: '房東租金支出',
    amount: String(expenseAmt), date, notes,
    autoFromLoan: 'false', loanId: '',
    createdAt: new Date().toISOString(), currency: 'TWD',
  };

  await appendImsRow(imsId, 'expense', IMS_EXPENSE_HEADERS, record);
  return { ok: true, msg: `已同步月支出：TWD ${expenseAmt.toLocaleString()}（${date}）` };
}

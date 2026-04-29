/**
 * investmentSyncApi.js
 * 將不動產管理系統的租金記錄同步至盈佳投資管理系統（IMS）的月收入 / 月支出
 *
 * 機制：
 *  - IMS 試算表 ID 儲存在 localStorage 的 `rms_ims_spreadsheet_id` 欄位
 *  - 使用已登入的 gapi.client.sheets 直接寫入 IMS 試算表
 *  - 透過 notes 欄位標記 [RMS:recordId] 避免重複同步
 */

export const LS_IMS_ID_KEY = 'rms_ims_spreadsheet_id';

export function getImsSpreadsheetId() {
  return localStorage.getItem(LS_IMS_ID_KEY) || '';
}

// ── IMS 欄位定義（對應 google.js SHEET_HEADERS）─────────────────────────────
const IMS_INCOME_HEADERS  = ['id','categoryId','categoryName','amount','date','notes','createdAt','currency'];
const IMS_EXPENSE_HEADERS = ['id','categoryId','categoryName','amount','date','notes','autoFromLoan','loanId','createdAt','currency'];

function generateId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

/**
 * 讀取 IMS 指定 sheet，取得已有記錄（用來做重複偵測）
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
    resource: { values: [row] },
  });
}

/**
 * 同步房客租金（已繳）→ IMS 月收入
 *
 * @param {object} rentRecord - RENT_RECORDS 的記錄
 *   { id, propertyName, tenantName, amount, managementFee, monthlyRent, motoParkingFee, carParkingFee,
 *     year, month, paidDate, paymentMethod, notes }
 */
export async function syncRentToIncome(rentRecord) {
  const imsId = getImsSpreadsheetId();
  if (!imsId) {
    console.warn('[investmentSyncApi] IMS 試算表 ID 未設定，略過同步');
    return { ok: false, reason: 'IMS_ID_NOT_SET' };
  }

  const syncTag = `[RMS:${rentRecord.id}]`;

  // 重複偵測：檢查 notes 欄位是否已有此 tag
  const existing = await readImsSheet(imsId, 'income');
  if (existing.some(r => (r.notes || '').includes(syncTag))) {
    return { ok: false, reason: 'ALREADY_SYNCED' };
  }

  // 計算金額：應繳總額 - 管理費（租金收入不含管理費）
  const totalAmount = parseFloat(rentRecord.amount) || 0;
  const mgmtFee    = parseFloat(rentRecord.managementFee) || 0;
  const incomeAmt  = Math.max(0, totalAmount - mgmtFee);

  // 日期：使用實際繳費日，若無則用 year/month/01
  const date = rentRecord.paidDate
    || `${rentRecord.year}-${String(rentRecord.month).padStart(2, '0')}-01`;

  const notes = [
    syncTag,
    rentRecord.propertyName,
    rentRecord.tenantName,
    rentRecord.paymentMethod ? `(${rentRecord.paymentMethod})` : '',
    rentRecord.notes || '',
  ].filter(Boolean).join(' ').trim();

  const record = {
    id:           generateId(),
    categoryId:   '',
    categoryName: '不動產租金收入',
    amount:       String(incomeAmt),
    date,
    notes,
    createdAt:    new Date().toISOString(),
    currency:     'TWD',
  };

  await appendImsRow(imsId, 'income', IMS_INCOME_HEADERS, record);
  console.log(`[investmentSyncApi] 已同步房客租金 → IMS 月收入：${incomeAmt} (${date})`);
  return { ok: true };
}

/**
 * 同步房東租金（已繳）→ IMS 月支出
 *
 * @param {object} landlordRecord - LANDLORD_RENT_RECORDS 的記錄
 *   { id, propertyName, landlordName, amount, paidAmount, year, month, paidDate, paymentMethod, notes }
 */
export async function syncLandlordRentToExpense(landlordRecord) {
  const imsId = getImsSpreadsheetId();
  if (!imsId) {
    console.warn('[investmentSyncApi] IMS 試算表 ID 未設定，略過同步');
    return { ok: false, reason: 'IMS_ID_NOT_SET' };
  }

  const syncTag = `[RMS:${landlordRecord.id}]`;

  // 重複偵測
  const existing = await readImsSheet(imsId, 'expense');
  if (existing.some(r => (r.notes || '').includes(syncTag))) {
    return { ok: false, reason: 'ALREADY_SYNCED' };
  }

  // 金額：實繳金額（若無則用應繳）
  const expenseAmt = parseFloat(landlordRecord.paidAmount || landlordRecord.amount) || 0;

  const date = landlordRecord.paidDate
    || `${landlordRecord.year}-${String(landlordRecord.month).padStart(2, '0')}-01`;

  const notes = [
    syncTag,
    landlordRecord.propertyName,
    landlordRecord.landlordName,
    landlordRecord.paymentMethod ? `(${landlordRecord.paymentMethod})` : '',
    landlordRecord.notes || '',
  ].filter(Boolean).join(' ').trim();

  const record = {
    id:           generateId(),
    categoryId:   '',
    categoryName: '房東租金支出',
    amount:       String(expenseAmt),
    date,
    notes,
    autoFromLoan: 'false',
    loanId:       '',
    createdAt:    new Date().toISOString(),
    currency:     'TWD',
  };

  await appendImsRow(imsId, 'expense', IMS_EXPENSE_HEADERS, record);
  console.log(`[investmentSyncApi] 已同步房東租金 → IMS 月支出：${expenseAmt} (${date})`);
  return { ok: true };
}

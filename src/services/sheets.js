import { SPREADSHEET_NAME, SPREADSHEET_NAME_OLD, SHEETS, SHEET_HEADERS, SPREADSHEET_ID as HARDCODED_ID } from '../config/google';

const LS_KEY = 'rms_spreadsheet_id';
let spreadsheetId = null;

export function clearSpreadsheetCache() {
  spreadsheetId = null;
  // NOTE: do NOT remove localStorage here — that would wipe a user-entered ID.
  // localStorage is only cleared explicitly by the user via Settings > CacheManager.
}

export async function getOrCreateSpreadsheet() {
  // 1. 最高優先：build-time 硬編 ID（適用 iOS PWA localStorage 隔離問題）
  if (HARDCODED_ID) {
    spreadsheetId = HARDCODED_ID;
    return spreadsheetId;
  }

  // 2. 記憶體快取
  if (spreadsheetId) return spreadsheetId;

  // 3. localStorage（設定頁面手動輸入 or 上次搜尋結果）
  const stored = localStorage.getItem(LS_KEY);
  if (stored) {
    spreadsheetId = stored;
    return spreadsheetId;
  }

  // 4. 找不到試算表 → 拋出錯誤，讓使用者在設定中手動輸入 ID
  // Drive API 搜尋已移除：在 iOS PWA 中 Drive API 常常靜默返回空結果
  // 或找到之前誤建的空試算表，導致資料顯示為空且不顯示任何錯誤。
  // 正確流程：用 Safari 開啟網頁版登入一次（會自動搜尋並快取 ID 至 localStorage），
  // 或在設定頁面手動貼上試算表 ID。
  console.error('[getOrCreateSpreadsheet] SPREADSHEET_NOT_FOUND – no hardcoded ID, no localStorage entry');
  throw new Error('SPREADSHEET_NOT_FOUND');
}

export async function readSheet(sheetName) {
  const id = await getOrCreateSpreadsheet();
  let resp;
  try {
    resp = await window.gapi.client.sheets.spreadsheets.values.get({
      spreadsheetId: id,
      range: `${sheetName}!A:ZZ`
    });
  } catch (e) {
    // 若 sheet tab 不存在（"Unable to parse range"），自動建立後回傳空陣列
    const msg = e?.result?.error?.message || e?.message || '';
    if (msg.includes('Unable to parse range') || msg.includes('not found')) {
      const headers = SHEET_HEADERS[sheetName];
      if (headers) await ensureSheetTab(sheetName, headers);
      return [];
    }
    throw e;
  }

  const values = resp.result.values;
  if (!values || values.length < 2) return [];

  const headers = values[0];
  return values.slice(1)
    .filter(row => row.some(cell => cell !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] ?? ''; });
      return obj;
    });
}

// 取得 Sheet 實際的第一行 header（以 Sheet 本身為準，不用 SHEET_HEADERS 常數）
async function getActualHeaders(spreadsheetId, sheetName) {
  const resp = await window.gapi.client.sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!1:1`
  });
  const row = resp.result.values?.[0];
  if (row && row.length > 0) return row;
  // Sheet 尚未初始化 → 用 SHEET_HEADERS 作為初始欄位
  return SHEET_HEADERS[sheetName];
}

// 若 data 含有 actualHeaders 沒有的欄位，自動把新欄位追加到 Sheet header row
// 這樣新增欄位後不需要手動修改 Google Sheet
async function ensureMissingColumns(spreadsheetId, sheetName, actualHeaders, dataKeys) {
  const missing = dataKeys.filter(k => k && !actualHeaders.includes(k));
  if (missing.length === 0) return actualHeaders;
  const newHeaders = [...actualHeaders, ...missing];
  await window.gapi.client.sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetName}!A1`,
    valueInputOption: 'RAW',
    resource: { values: [newHeaders] }
  });
  return newHeaders;
}

export async function appendRow(sheetName, data) {
  const id = await getOrCreateSpreadsheet();
  // 用 Sheet 實際 header 決定欄位順序，避免 SHEET_HEADERS 和 Sheet 欄位錯位
  // 若 data 帶有新欄位，自動追加到 Sheet header row（schema migration）
  let headers = await getActualHeaders(id, sheetName);
  headers = await ensureMissingColumns(id, sheetName, headers, Object.keys(data));
  const row = headers.map(h => data[h] ?? '');

  await window.gapi.client.sheets.spreadsheets.values.append({
    spreadsheetId: id,
    range: `${sheetName}!A:A`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    resource: { values: [row] }
  });
}

export async function updateRow(sheetName, rowId, data) {
  const id = await getOrCreateSpreadsheet();
  // 一次讀取整個 sheet（含 header row）避免多餘 API 呼叫
  const resp = await window.gapi.client.sheets.spreadsheets.values.get({
    spreadsheetId: id,
    range: `${sheetName}!A:ZZ`
  });
  const values = resp.result.values;
  if (!values || values.length < 2) throw new Error('Row not found');

  // 用 Sheet 實際 header（第一行）決定欄位順序
  // 若 data 帶有新欄位，自動追加到 Sheet header row（schema migration）
  let headers = values[0];
  headers = await ensureMissingColumns(id, sheetName, headers, Object.keys(data));
  const rows = values.slice(1).filter(row => row.some(cell => cell !== ''));
  const idx = rows.findIndex(row => row[headers.indexOf('id')] === rowId);
  if (idx === -1) throw new Error('Row not found');

  // 把現有行轉為物件，再 merge 新資料
  const existing = {};
  headers.forEach((h, i) => { existing[h] = rows[idx][i] ?? ''; });
  const merged = { ...existing, ...data };

  // 按照 Sheet 實際欄位順序寫回，確保欄位不錯位
  const row = headers.map(h => merged[h] ?? '');
  // 找原始 row index（包含 header 行，所以 +1；再 +1 因為 1-based）
  const allRawRows = values.slice(1);
  const rawIdx = allRawRows.findIndex(row => row[headers.indexOf('id')] === rowId);
  const sheetRow = rawIdx + 2;

  await window.gapi.client.sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${sheetName}!A${sheetRow}`,
    valueInputOption: 'RAW',
    resource: { values: [row] }
  });
}

// 確保 Sheet 分頁存在；若不存在則建立並寫入標題列（適用於後來新增的分頁）
export async function ensureSheetTab(sheetName, headers) {
  try {
    const id = await getOrCreateSpreadsheet();
    const ssResp = await window.gapi.client.sheets.spreadsheets.get({
      spreadsheetId: id,
      fields: 'sheets.properties'
    });
    const exists = ssResp.result.sheets.some(s => s.properties.title === sheetName);
    if (exists) return;

    await window.gapi.client.sheets.spreadsheets.batchUpdate({
      spreadsheetId: id,
      resource: { requests: [{ addSheet: { properties: { title: sheetName } } }] }
    });
    await window.gapi.client.sheets.spreadsheets.values.update({
      spreadsheetId: id,
      range: `${sheetName}!A1`,
      valueInputOption: 'RAW',
      resource: { values: [headers] }
    });
  } catch (e) {
    console.warn(`[ensureSheetTab] ${sheetName} 建立失敗:`, e?.message);
  }
}

export async function deleteRow(sheetName, rowId) {
  const id = await getOrCreateSpreadsheet();

  // Get sheetId
  const ssResp = await window.gapi.client.sheets.spreadsheets.get({
    spreadsheetId: id,
    fields: 'sheets.properties'
  });
  const sheet = ssResp.result.sheets.find(s => s.properties.title === sheetName);
  if (!sheet) throw new Error('Sheet not found');
  const sheetId = sheet.properties.sheetId;

  const all = await readSheet(sheetName);
  const idx = all.findIndex(r => r.id === rowId);
  if (idx === -1) throw new Error('Row not found');
  const sheetRow = idx + 1; // 0-based, +1 for header

  await window.gapi.client.sheets.spreadsheets.batchUpdate({
    spreadsheetId: id,
    resource: {
      requests: [{
        deleteDimension: {
          range: { sheetId, dimension: 'ROWS', startIndex: sheetRow, endIndex: sheetRow + 1 }
        }
      }]
    }
  });
}

import Dexie from 'dexie';
import { v4 as uuid } from 'uuid';

// ─── 建立資料庫 ──────────────────────────────────────────────────────────────
const db = new Dexie('贏家甄選不動產管理系統');

db.version(1).stores({
  properties:        'id',
  contracts:         'id',
  tenants:           'id',
  deposits:          'id',
  rent_records:      'id',
  mgmt_fee_records:  'id',
  maintenance:       'id',
  files:             'id, parentId'   // 合約文件 & 修繕相片/影片
});

export default db;

// ─── 通用 CRUD ───────────────────────────────────────────────────────────────
export async function getAll(tableName) {
  return db[tableName].toArray();
}

export async function putRecord(tableName, record) {
  const row = { ...record, id: record.id || uuid() };
  await db[tableName].put(row);
  return row;
}

export async function patchRecord(tableName, id, updates) {
  await db[tableName].update(id, updates);
}

export async function deleteRecord(tableName, id) {
  await db[tableName].delete(id);
}

// ─── 檔案操作 ─────────────────────────────────────────────────────────────────
export async function saveFile(parentId, file) {
  const buffer = await file.arrayBuffer();
  const blob   = new Blob([buffer], { type: file.type });
  const record = {
    id:        uuid(),
    parentId,
    name:      file.name,
    type:      file.type,
    blob,
    createdAt: new Date().toISOString()
  };
  await db.files.put(record);
  return record;
}

export async function getFiles(parentId) {
  return db.files.where('parentId').equals(parentId).toArray();
}

export async function deleteFile(fileId) {
  await db.files.delete(fileId);
}

export function blobUrl(blob) {
  return URL.createObjectURL(blob);
}

// ─── 匯出 / 匯入 ─────────────────────────────────────────────────────────────
const DATA_TABLES = ['properties','contracts','tenants','deposits','rent_records','mgmt_fee_records','maintenance'];

export async function exportData() {
  const result = {};
  for (const t of DATA_TABLES) {
    result[t] = await db[t].toArray();
  }
  const json   = JSON.stringify(result, null, 2);
  const blob   = new Blob([json], { type: 'application/json' });
  const url    = URL.createObjectURL(blob);
  const a      = document.createElement('a');
  a.href       = url;
  a.download   = `包租代管備份_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importData(file) {
  const text = await file.text();
  const data = JSON.parse(text);
  for (const [tableName, rows] of Object.entries(data)) {
    if (!DATA_TABLES.includes(tableName)) continue;
    await db[tableName].clear();
    if (rows.length) await db[tableName].bulkPut(rows);
  }
}

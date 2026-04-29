const ROOT_FOLDER_NAME  = '贏家甄選不動產管理系統';
// 所有曾用過的舊名稱，系統啟動時若找到會自動更名
const OLD_FOLDER_NAMES  = ['贏家甄選_包租代管_管理系統', '包租代管管理系統', '贏家甄選資產管理系統'];
const LS_ROOT = 'rms_root_folder_id';

export async function getOrCreateRootFolder() {
  const stored = localStorage.getItem(LS_ROOT);
  if (stored) return stored;

  // 搜尋新名稱資料夾
  const resp = await window.gapi.client.drive.files.list({
    q: `name='${ROOT_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id)',
    spaces: 'drive'
  });

  if (resp.result.files?.length > 0) {
    const id = resp.result.files[0].id;
    localStorage.setItem(LS_ROOT, id);
    return id;
  }

  // 依序搜尋所有舊名稱，找到第一個就更名並使用（保留所有既有檔案）
  for (const oldName of OLD_FOLDER_NAMES) {
    const oldResp = await window.gapi.client.drive.files.list({
      q: `name='${oldName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
      fields: 'files(id)',
      spaces: 'drive'
    });
    if (oldResp.result.files?.length > 0) {
      const id = oldResp.result.files[0].id;
      await window.gapi.client.drive.files.update({
        fileId: id,
        resource: { name: ROOT_FOLDER_NAME }
      });
      localStorage.setItem(LS_ROOT, id);
      return id;
    }
  }

  // 新建資料夾
  const create = await window.gapi.client.drive.files.create({
    resource: {
      name: ROOT_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder'
    },
    fields: 'id'
  });

  const id = create.result.id;
  localStorage.setItem(LS_ROOT, id);
  return id;
}

export async function createFolder(name, parentId) {
  const resp = await window.gapi.client.drive.files.create({
    resource: {
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId]
    },
    fields: 'id,name'
  });
  return resp.result;
}

// ─── 私有：搜尋或建立子資料夾 ─────────────────────────────────────────────────
async function findOrCreateFolder(name, parentId) {
  // 移除 Drive 不允許的字元，限制長度
  const safeName = (name || '未知').replace(/[/\\:*?"<>|]/g, '_').slice(0, 100);
  const q = `name='${safeName}' and '${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const list = await window.gapi.client.drive.files.list({ q, fields: 'files(id)', spaces: 'drive' });
  if (list.result.files?.length > 0) return list.result.files[0].id;
  const folder = await createFolder(safeName, parentId);
  return folder.id;
}

// ─── 取得或建立物件層資料夾：{根目錄}/{物件名稱}/ ─────────────────────────────
export async function getOrCreatePropertyFolder(propertyName) {
  const rootId = await getOrCreateRootFolder();
  return findOrCreateFolder(propertyName || '未知物件', rootId);
}

// ─── 取得或建立物件相簿資料夾：{根目錄}/{物件名稱}/相簿/ ──────────────────────
// propertyId 參數保留供向後相容（不再使用）
export async function getOrCreateAlbumFolder(propertyName, _propertyId) {
  const propFolderId = await getOrCreatePropertyFolder(propertyName);
  return findOrCreateFolder('相簿', propFolderId);
}

// ─── 取得或建立維護記錄資料夾：{根目錄}/{物件名稱}/維護記錄/{label}/ ──────────
// recordLabel 建議格式："{日期}_{類別}_{id前6碼}"，確保可讀又不重複
export async function getOrCreateMaintenanceRecordFolder(propertyName, recordLabel) {
  const safeName = (recordLabel || '未知').replace(/[/\\:*?"<>|]/g, '_').slice(0, 100);
  const propFolderId = await getOrCreatePropertyFolder(propertyName || '未知物件');
  const maintFolderId = await findOrCreateFolder('維護記錄', propFolderId);
  return findOrCreateFolder(safeName, maintFolderId);
}

export async function uploadFile(file, folderId) {
  const token = window.gapi.client.getToken()?.access_token;
  const metadata = { name: file.name, parents: [folderId] };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const resp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,thumbnailLink,webViewLink,webContentLink',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form
    }
  );
  return resp.json();
}

export async function listFiles(folderId) {
  const resp = await window.gapi.client.drive.files.list({
    q: `'${folderId}' in parents and trashed=false`,
    fields: 'files(id,name,mimeType,thumbnailLink,webViewLink,webContentLink,size)',
    orderBy: 'createdTime'
  });
  return resp.result.files || [];
}

// 只列出子資料夾（用於 Drive 清理掃描）
export async function listFolders(parentId) {
  const resp = await window.gapi.client.drive.files.list({
    q: `'${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id,name)',
    pageSize: 1000
  });
  return resp.result.files || [];
}

// getOrCreateRootFolder 已在頂部以 export async function 宣告，可直接 import

export async function deleteFile(fileId) {
  await window.gapi.client.drive.files.delete({ fileId });
}

export async function renameFile(fileId, newName) {
  await window.gapi.client.drive.files.update({
    fileId,
    resource: { name: newName }
  });
}

export function getThumbnailUrl(fileId) {
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w400`;
}

// ─── 上傳單張照片（頭像 / 封面），回傳 fileId ─────────────────────────────────
export async function uploadPhoto(file, subFolderName) {
  const rootId = await getOrCreateRootFolder();

  // 找或建立子資料夾 (e.g. "tenants_photos" / "properties_photos")
  const q = `name='${subFolderName}' and '${rootId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const list = await window.gapi.client.drive.files.list({ q, fields: 'files(id)' });
  let folderId;
  if (list.result.files?.length > 0) {
    folderId = list.result.files[0].id;
  } else {
    const f = await createFolder(subFolderName, rootId);
    folderId = f.id;
  }

  const result = await uploadFile(file, folderId);
  return result.id; // fileId
}

// ─── 以 Bearer token 載入圖片，回傳 blob URL（避免 thumbnail 認證問題）────────
const _blobCache = {};
export async function loadDriveImage(fileId) {
  if (_blobCache[fileId]) return _blobCache[fileId];
  const token = window.gapi.client.getToken()?.access_token;
  if (!token) return null;
  try {
    const resp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    _blobCache[fileId] = url;
    return url;
  } catch { return null; }
}

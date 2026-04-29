import { useEffect, useState, useRef } from 'react';
import { v4 as uuid } from 'uuid';
import { useApp } from '../context/AppContext';
import Modal from '../components/Common/Modal';
import { fuzzySearch } from '../services/search';
import { getOrCreateAlbumFolder, uploadFile, listFiles, deleteFile, renameFile, loadDriveImage } from '../services/drive';
import { parseISO, isValid, differenceInDays } from 'date-fns';

const EMPTY = {
  id:'', name:'', address:'', type:'住宅', owner:'',
  motoPlate:'', motoSpot:'', motoParkingFee:'',
  carPlate:'', carSpot:'', carParkingFee:'',
  photoFolderId:'', coverPhotoId:'', notes:''
};
const TYPES = ['住宅','套房','雅房','整層','透天','商業','自住'];

const S = {
  page:    { color: '#e6edf3' },
  muted:   { color: '#6e7681' },
  dim:     { color: '#484f58' },
  blue:    { color: '#58a6ff' },
  th:      { background: '#0d1117', color: '#6e7681', padding: '10px 16px', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, textAlign: 'left', borderBottom: '1px solid #21262d' },
  td:      { padding: '12px 16px', borderBottom: '1px solid #161b22', color: '#c9d1d9', fontSize: '13px', verticalAlign: 'middle' },
  label:   { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input:   { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
  select:  { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
};

function sortItems(items, key, dir) {
  return [...items].sort((a, b) => {
    const av = (a[key] || '').toString();
    const bv = (b[key] || '').toString();
    const cmp = av.localeCompare(bv, 'zh-TW');
    return dir === 'asc' ? cmp : -cmp;
  });
}

// ─── 物件出租狀態 ─────────────────────────────────────────────────────────────
function calcPropStatus(property, contracts) {
  if (property.type === '自住') return { type: 'owner', label: '自住' };
  const propertyId = property.id;
  const cs = (contracts || []).filter(c => c.propertyId === propertyId);
  const active = cs.find(c => c.status === '生效中' || c.status === '即將到期');
  if (active) return { type: 'rented', label: '出租中' };
  if (cs.length === 0) return { type: 'vacant', label: '招租' };
  let latestDate = '';
  for (const c of cs) {
    const d = (c.earlyTermination === 'true' ? c.terminationDate : '') || c.endDate || '';
    if (d > latestDate) latestDate = d;
  }
  if (!latestDate) return { type: 'vacant', label: '招租' };
  const parsed = parseISO(latestDate);
  if (!isValid(parsed)) return { type: 'vacant', label: '招租' };
  const days = differenceInDays(new Date(), parsed);
  return { type: 'vacant', label: days > 0 ? `招租 ${days} 天` : '招租' };
}

// ─── 狀態徽章 ─────────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  if (status.type === 'owner') {
    return (
      <span style={{ display:'inline-flex', alignItems:'center', gap:'4px', padding:'2px 9px', borderRadius:'10px', fontSize:'11px', fontWeight:600, background:'rgba(139,92,246,0.12)', color:'#a78bfa', border:'1px solid rgba(139,92,246,0.3)' }}>
        🏠 自住
      </span>
    );
  }
  if (status.type === 'rented') {
    return (
      <span style={{ display:'inline-flex', alignItems:'center', gap:'4px', padding:'2px 9px', borderRadius:'10px', fontSize:'11px', fontWeight:600, background:'rgba(63,185,80,0.12)', color:'#3fb950', border:'1px solid rgba(63,185,80,0.3)' }}>
        ● 出租中
      </span>
    );
  }
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:'4px', padding:'2px 9px', borderRadius:'10px', fontSize:'11px', fontWeight:600, background:'rgba(210,153,34,0.1)', color:'#e3b341', border:'1px solid rgba(210,153,34,0.3)' }}>
      ◌ {status.label}
    </span>
  );
}

// ─── 物件封面圖（從 Drive 資料夾讀第一張圖）────────────────────────────────
function PropertyCover({ folderId, coverPhotoId, size = 48 }) {
  const [imgUrl, setImgUrl] = useState(null);

  useEffect(() => {
    if (!folderId && !coverPhotoId) return;
    (async () => {
      try {
        if (coverPhotoId) {
          const url = await loadDriveImage(coverPhotoId);
          if (url) { setImgUrl(url); return; }
        }
        if (folderId) {
          const files = await listFiles(folderId);
          const img = files.find(f => f.mimeType?.startsWith('image/'));
          if (img) {
            const url = await loadDriveImage(img.id);
            if (url) setImgUrl(url);
          }
        }
      } catch {}
    })();
  }, [folderId, coverPhotoId]);

  if (imgUrl) {
    return <img src={imgUrl} alt="封面" style={{ width: size, height: size, borderRadius: '8px', objectFit: 'cover', border: '1px solid #30363d', flexShrink: 0 }} />;
  }
  return (
    <div style={{ width: size, height: size, borderRadius: '8px', background: '#21262d', border: '1px solid #30363d', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: size * 0.4, color: '#484f58' }}>
      🏠
    </div>
  );
}

// ─── 物件卡片 ─────────────────────────────────────────────────────────────────
function PropertyCard({ p, status, masterLeases, onEdit, onRemove, onAlbum, dragHandlers, isDragging, isDragOver }) {
  const isRented = status.type === 'rented';
  const isSubLandlord = (masterLeases || []).some(ml => ml.propertyId === p.id);
  const ownerTypeBadge = isSubLandlord ? '二房東' : '房東';
  return (
    <div
      draggable
      {...dragHandlers}
      className="rounded-xl p-5 transition-all"
      style={{
        background: '#161b22',
        border: isDragOver
          ? '2px solid #388bfd'
          : `1px solid ${isRented ? '#21262d' : '#1a1e24'}`,
        opacity: isDragging ? 0.35 : (isRented ? 1 : 0.85),
        cursor: 'grab',
        transform: isDragOver ? 'scale(1.02)' : 'none',
        transition: 'border-color 0.15s, opacity 0.15s, transform 0.15s, box-shadow 0.15s',
        boxShadow: isDragOver ? '0 0 0 3px rgba(56,139,253,0.2)' : 'none',
        userSelect: 'none',
      }}
      onMouseEnter={e => {
        if (!isDragging) {
          e.currentTarget.style.borderColor = isDragOver ? '#388bfd' : (isRented ? '#30363d' : '#21262d');
          e.currentTarget.style.boxShadow = isDragOver ? '0 0 0 3px rgba(56,139,253,0.2)' : '0 4px 20px rgba(0,0,0,0.3)';
          e.currentTarget.style.opacity = '1';
        }
      }}
      onMouseLeave={e => {
        if (!isDragOver) {
          e.currentTarget.style.borderColor = isRented ? '#21262d' : '#1a1e24';
          e.currentTarget.style.boxShadow = 'none';
          e.currentTarget.style.opacity = isDragging ? '0.35' : (isRented ? '1' : '0.85');
        }
      }}>

      {/* 拖拉把手提示 + 頭部 */}
      <div className="flex items-start gap-3 mb-3">
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:2, flexShrink:0 }}>
          <PropertyCover folderId={p.photoFolderId} coverPhotoId={p.coverPhotoId} size={52} />
          <span style={{ fontSize:'10px', color:'#30363d', letterSpacing:'0.05em', marginTop:'2px', userSelect:'none' }}>⠿⠿</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold truncate" style={{ color: '#e6edf3' }}>{p.name}</h3>
              <p className="text-xs mt-0.5 truncate" style={{ color: '#6e7681' }}>{p.address || '地址未填'}</p>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span style={{ fontSize:'11px', background:'rgba(56,139,253,0.12)', color:'#79c0ff', border:'1px solid rgba(56,139,253,0.25)', borderRadius:'4px', padding:'1px 6px' }}>{p.type}</span>
                <span style={{ fontSize:'11px', padding:'1px 6px', borderRadius:'4px', background: isSubLandlord ? 'rgba(248,136,62,0.12)' : 'rgba(88,166,255,0.1)', color: isSubLandlord ? '#f0883e' : '#58a6ff', border: `1px solid ${isSubLandlord ? 'rgba(248,136,62,0.3)' : 'rgba(88,166,255,0.25)'}` }}>業主：{ownerTypeBadge}</span>
                {p.owner && <span style={{ fontSize:'11px', color:'#8b949e' }}>👤 {p.owner}</span>}
              </div>
            </div>
            <button onClick={e => { e.stopPropagation(); onEdit(); }}
              style={{ fontSize:'12px', color:'#58a6ff', background:'none', border:'none', cursor:'pointer', padding:'4px 8px', flexShrink:0 }}>編輯</button>
          </div>
        </div>
      </div>

      {/* 狀態 */}
      <div className="mb-3">
        <StatusBadge status={status} />
      </div>

      {/* 費用 */}
      <div className="space-y-1 mb-3">
        {(p.motoPlate || p.carPlate) && (
          <div className="flex gap-3 flex-wrap">
            {p.motoPlate && <p style={{ fontSize:'12px', color:'#e3b341' }}>🏍 {p.motoPlate}</p>}
            {p.carPlate  && <p style={{ fontSize:'12px', color:'#58a6ff' }}>🚗 {p.carPlate}</p>}
          </div>
        )}
      </div>

      {p.notes && (
        <p className="text-xs rounded p-2 mb-3"
          style={{ background:'#0d1117', color:'#6e7681', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>
          {p.notes}
        </p>
      )}

      {/* 底部操作列 */}
      <div className="flex items-center justify-between pt-3" style={{ borderTop:'1px solid #21262d' }}>
        <button onClick={e => { e.stopPropagation(); onAlbum(); }}
          style={{ fontSize:'12px', color:'#58a6ff', background:'none', border:'none', cursor:'pointer', padding:'2px 0' }}>
          📷 相簿
        </button>
        <button onClick={e => { e.stopPropagation(); onRemove(); }}
          style={{ color:'#f85149', fontSize:'12px', background:'none', border:'none', cursor:'pointer' }}>刪除</button>
      </div>
    </div>
  );
}

// ─── 物件 Drive 相簿 Modal（修復：自動建立資料夾，新增完成按鈕）─────────────
function DriveAlbumModal({ property, onClose, onFolderCreated, onSetCover }) {
  const [currentFolderId, setCurrentFolderId] = useState(property.photoFolderId || '');
  const [folderReady,  setFolderReady]  = useState(!!property.photoFolderId);
  const [files, setFiles]               = useState([]);
  const [loading, setLoading]           = useState(true);
  const [uploading, setUploading]       = useState(false);
  const [imgUrls, setImgUrls]           = useState({});
  const [renamingId, setRenamingId]     = useState(null);
  const [renameVal, setRenameVal]       = useState('');
  const [sortBy, setSortBy]             = useState('createdTime');
  const [sortAsc, setSortAsc]           = useState(true);
  const [selected, setSelected]         = useState(new Set());
  const [localCoverId, setLocalCoverId] = useState(property.coverPhotoId || '');
  const fileRef = useRef();

  // 若尚未建立資料夾，自動建立
  useEffect(() => {
    if (!property.photoFolderId) {
      (async () => {
        setLoading(true);
        try {
          const folderId = await getOrCreateAlbumFolder(property.name, property.id);
          setCurrentFolderId(folderId);
          setFolderReady(true);
          if (onFolderCreated) onFolderCreated(folderId);
        } catch (e) {
          console.error('無法建立相簿資料夾', e);
          setLoading(false);
        }
      })();
    }
  }, []);

  useEffect(() => {
    if (folderReady && currentFolderId) loadDriveFiles();
  }, [sortBy, sortAsc, folderReady]);

  const loadDriveFiles = async () => {
    setLoading(true);
    try {
      const orderBy = `${sortBy}${sortAsc ? '' : ' desc'}`;
      const resp = await window.gapi.client.drive.files.list({
        q: `'${currentFolderId}' in parents and trashed=false`,
        fields: 'files(id,name,mimeType,thumbnailLink,webViewLink,webContentLink,size,createdTime)',
        orderBy
      });
      const list = resp.result.files || [];
      setFiles(list);
      setSelected(new Set());
      const urls = { ...imgUrls };
      for (const f of list) {
        if (f.mimeType?.startsWith('image/') && !urls[f.id]) {
          const url = await loadDriveImage(f.id);
          if (url) urls[f.id] = url;
        }
      }
      setImgUrls(urls);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleUpload = async (e) => {
    const sel = Array.from(e.target.files);
    if (!sel.length) return;
    if (!currentFolderId) { alert('相簿資料夾尚未準備好，請稍候'); return; }
    setUploading(true);
    try {
      for (const f of sel) await uploadFile(f, currentFolderId);
      await loadDriveFiles();
    } finally { setUploading(false); e.target.value = ''; }
  };

  const handleDelete = async (fileId) => {
    if (!confirm('確定從 Google Drive 刪除此照片？')) return;
    await deleteFile(fileId);
    setFiles(prev => prev.filter(f => f.id !== fileId));
  };

  const handleBatchDelete = async () => {
    if (selected.size === 0) return;
    if (!confirm(`確定刪除選取的 ${selected.size} 個檔案？`)) return;
    for (const id of selected) await deleteFile(id);
    setFiles(prev => prev.filter(f => !selected.has(f.id)));
    setSelected(new Set());
  };

  const startRename   = (f) => { setRenamingId(f.id); setRenameVal(f.name); };
  const confirmRename = async (fileId) => {
    if (!renameVal.trim()) return;
    await renameFile(fileId, renameVal.trim());
    setFiles(prev => prev.map(f => f.id === fileId ? { ...f, name: renameVal.trim() } : f));
    setRenamingId(null);
  };

  const moveFile = (index, dir) => {
    const next = [...files];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setFiles(next);
  };

  const toggleSelect = (id) => {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  };

  const openFile = (f) => {
    const url = imgUrls[f.id] || f.webViewLink;
    if (url) window.open(url, '_blank');
  };

  const handleSetCover = async (fileId) => {
    setLocalCoverId(fileId);
    if (onSetCover) await onSetCover(fileId);
  };

  const btnSt = (active) => ({
    padding: '6px 12px', fontSize: '12px', borderRadius: '6px', cursor: 'pointer', border: 'none',
    background: active ? 'rgba(56,139,253,0.2)' : '#21262d',
    color: active ? '#58a6ff' : '#8b949e'
  });

  return (
    <Modal title={`📷 物件相簿 — ${property.name}`} onClose={onClose} size="xl">
      {/* 工具列 */}
      <div className="flex flex-wrap items-center gap-2 mb-4 pb-4" style={{ borderBottom: '1px solid #21262d' }}>
        <input ref={fileRef} type="file" accept="image/*,video/*,.pdf" multiple className="hidden" onChange={handleUpload} />
        <button onClick={() => fileRef.current.click()} disabled={uploading || !folderReady}
          style={{ padding: '7px 14px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', cursor: 'pointer', opacity: (uploading || !folderReady) ? 0.5 : 1 }}>
          {uploading ? '上傳中...' : '+ 上傳照片'}
        </button>
        {selected.size > 0 && (
          <button onClick={handleBatchDelete}
            style={{ padding: '7px 14px', background: 'rgba(248,81,73,0.15)', border: '1px solid rgba(248,81,73,0.3)', borderRadius: '8px', color: '#f85149', fontSize: '13px', cursor: 'pointer' }}>
            🗑 刪除選取 ({selected.size})
          </button>
        )}
        <div className="flex gap-1 ml-auto items-center flex-wrap">
          <span style={{ fontSize: '11px', color: '#6e7681', marginRight: '4px' }}>排序：</span>
          <button onClick={() => setSortBy('createdTime')} style={btnSt(sortBy === 'createdTime')}>上傳時間</button>
          <button onClick={() => setSortBy('name')} style={btnSt(sortBy === 'name')}>名稱</button>
          <button onClick={() => setSortAsc(v => !v)} style={btnSt(false)}>{sortAsc ? '↑ 升冪' : '↓ 降冪'}</button>
          <button onClick={loadDriveFiles} style={btnSt(false)}>↺ 重整</button>
        </div>
        <span style={{ fontSize: '12px', color: '#484f58' }}>{files.length} 個檔案 · Google Drive</span>
      </div>

      {/* 建立資料夾中 */}
      {!folderReady && (
        <div style={{ textAlign: 'center', padding: '48px', color: '#484f58' }}>
          ⏳ 正在建立相簿資料夾，請稍候...
        </div>
      )}

      {/* 圖片列表 */}
      {folderReady && (
        loading ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#484f58' }}>載入中...</div>
        ) : files.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '64px', color: '#484f58' }}>
            <p style={{ fontSize: '36px', marginBottom: '12px' }}>📷</p>
            <p>尚無照片，點擊上方按鈕上傳</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {files.map((f, idx) => {
              const isSel = selected.has(f.id);
              const isRenaming = renamingId === f.id;
              return (
                <div key={f.id} className="rounded-xl overflow-hidden"
                  style={{ background: '#0d1117', border: `1px solid ${isSel ? '#388bfd' : '#21262d'}`, position: 'relative', display: 'flex', flexDirection: 'column' }}>
                  <div className="relative group" style={{ aspectRatio: '1', overflow: 'hidden', cursor: 'pointer' }}
                    onClick={() => !isRenaming && openFile(f)}>
                    {imgUrls[f.id] ? (
                      <img src={imgUrls[f.id]} alt={f.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full" style={{ color: '#6e7681', background: '#161b22' }}>
                        <span style={{ fontSize: '32px' }}>📄</span>
                        <span style={{ fontSize: '11px', padding: '4px 8px', textAlign: 'center', wordBreak: 'break-all' }}>{f.name}</span>
                      </div>
                    )}
                    <button onClick={e => { e.stopPropagation(); toggleSelect(f.id); }}
                      className="absolute top-1.5 left-1.5 rounded-full w-5 h-5 flex items-center justify-center text-xs leading-none opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ background: isSel ? '#388bfd' : 'rgba(0,0,0,0.6)', color: '#fff', border: `2px solid ${isSel ? '#388bfd' : 'rgba(255,255,255,0.5)'}`, cursor: 'pointer' }}>
                      {isSel ? '✓' : ''}
                    </button>
                    <button onClick={e => { e.stopPropagation(); handleDelete(f.id); }}
                      className="absolute top-1.5 right-1.5 rounded-full w-5 h-5 flex items-center justify-center text-xs leading-none opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ background: '#f85149', color: '#fff', border: 'none', cursor: 'pointer' }}>×</button>
                    {imgUrls[f.id] && onSetCover && (
                      <button onClick={e => { e.stopPropagation(); handleSetCover(f.id); }}
                        className="absolute bottom-1.5 left-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="設為封面頭像"
                        style={{ background: localCoverId === f.id ? '#e3b341' : 'rgba(0,0,0,0.72)', color: localCoverId === f.id ? '#0d1117' : '#e3b341', border: `1px solid ${localCoverId === f.id ? '#e3b341' : 'rgba(227,179,65,0.6)'}`, borderRadius: '6px', fontSize: '11px', padding: '2px 6px', cursor: 'pointer', fontWeight: 700, lineHeight: '1.4' }}>
                        {localCoverId === f.id ? '★ 頭像' : '☆ 設頭像'}
                      </button>
                    )}
                  </div>
                  <div style={{ padding: '6px 8px', borderTop: '1px solid #21262d' }}>
                    {isRenaming ? (
                      <div className="flex gap-1">
                        <input value={renameVal} onChange={e => setRenameVal(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') confirmRename(f.id); if (e.key === 'Escape') setRenamingId(null); }}
                          style={{ flex: 1, background: '#0d1117', border: '1px solid #388bfd', borderRadius: '4px', padding: '3px 6px', color: '#e6edf3', fontSize: '11px', outline: 'none' }}
                          autoFocus />
                        <button onClick={() => confirmRename(f.id)}
                          style={{ background: '#388bfd', border: 'none', borderRadius: '4px', color: '#fff', fontSize: '11px', padding: '3px 6px', cursor: 'pointer' }}>✓</button>
                        <button onClick={() => setRenamingId(null)}
                          style={{ background: '#21262d', border: 'none', borderRadius: '4px', color: '#6e7681', fontSize: '11px', padding: '3px 6px', cursor: 'pointer' }}>✕</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <span style={{ fontSize: '11px', color: '#6e7681', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                        <button onClick={() => startRename(f)} title="改名"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: '#484f58', padding: '1px 3px' }}>✎</button>
                      </div>
                    )}
                  </div>
                  <div className="flex" style={{ borderTop: '1px solid #21262d' }}>
                    <button onClick={() => moveFile(idx, -1)} disabled={idx === 0}
                      style={{ flex: 1, background: 'none', border: 'none', color: '#484f58', fontSize: '12px', padding: '4px', cursor: idx === 0 ? 'default' : 'pointer', opacity: idx === 0 ? 0.3 : 1 }}>◀</button>
                    <span style={{ fontSize: '10px', color: '#484f58', lineHeight: '24px' }}>{idx + 1}/{files.length}</span>
                    <button onClick={() => moveFile(idx, 1)} disabled={idx === files.length - 1}
                      style={{ flex: 1, background: 'none', border: 'none', color: '#484f58', fontSize: '12px', padding: '4px', cursor: idx === files.length - 1 ? 'default' : 'pointer', opacity: idx === files.length - 1 ? 0.3 : 1 }}>▶</button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* 完成按鈕 */}
      <div className="flex justify-end mt-5 pt-4" style={{ borderTop: '1px solid #21262d' }}>
        <button onClick={onClose}
          style={{ padding: '8px 28px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 500 }}>
          完成
        </button>
      </div>
    </Modal>
  );
}

// ─── 主頁面 ───────────────────────────────────────────────────────────────────
export default function Properties() {
  const { data, loadSheet, addRecord, editRecord, removeRecord, SHEETS } = useApp();
  const [query, setQuery]             = useState('');
  const [modal, setModal]             = useState(null);
  const [form, setForm]               = useState(EMPTY);
  const [saving, setSaving]           = useState(false);
  const [sortKey, setSortKey]         = useState('name');
  const [sortDir, setSortDir]         = useState('asc');
  const [albumProperty, setAlbumProperty] = useState(null);
  const [viewMode, setViewMode]       = useState('card');

  // ── 拖拉排序狀態 ──────────────────────────────────────────────────────────
  const [dragId,    setDragId]    = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [propOrder, setPropOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem('prop_card_order') || '[]'); } catch { return []; }
  });

  const saveOrder = (ids) => {
    localStorage.setItem('prop_card_order', JSON.stringify(ids));
    setPropOrder(ids);
  };

  // 依照自訂順序排列一組卡片（不影響跨群組）
  const applyOrder = (arr) => {
    if (!propOrder.length) return arr;
    return [...arr].sort((a, b) => {
      const ai = propOrder.indexOf(a.id);
      const bi = propOrder.indexOf(b.id);
      if (ai === -1 && bi === -1) return 0;
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
  };

  const handleDragStart = (id) => (e) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (id) => (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (id !== dragOverId) setDragOverId(id);
  };

  const handleDrop = (targetId, groupIds) => (e) => {
    e.preventDefault();
    if (!dragId || dragId === targetId) { setDragOverId(null); return; }

    // 以這個群組的現有順序作為基礎，交換拖曳項目的位置
    const base = propOrder.length ? propOrder : groupIds;
    // 確保兩個 id 都存在於 base 中
    const allIds = [...new Set([...base, ...groupIds])];
    const fromIdx = allIds.indexOf(dragId);
    const toIdx   = allIds.indexOf(targetId);
    const next = [...allIds];
    next.splice(fromIdx, 1);
    next.splice(toIdx, 0, dragId);
    saveOrder(next);
    setDragId(null);
    setDragOverId(null);
  };

  const handleDragEnd = () => { setDragId(null); setDragOverId(null); };

  useEffect(() => {
    loadSheet(SHEETS.PROPERTIES);
    loadSheet(SHEETS.CONTRACTS);
    loadSheet(SHEETS.MASTER_LEASES);
  }, []);

  const propStatus = (p) => calcPropStatus(p, data.contracts);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const filtered = fuzzySearch(data.properties, query, ['name','address','type','owner','notes']);
  const sorted   = sortItems(filtered, sortKey, sortDir);

  const ownerSorted  = applyOrder(sorted.filter(p => propStatus(p).type === 'owner'));
  const rentedSorted = applyOrder(sorted.filter(p => propStatus(p).type === 'rented'));
  const vacantSorted = applyOrder(sorted.filter(p => propStatus(p).type !== 'rented' && propStatus(p).type !== 'owner'));

  const openAdd  = () => { setForm({ ...EMPTY, id: uuid(), createdAt: new Date().toISOString().slice(0,10) }); setModal('add'); };
  const openEdit = (row) => { setForm(row); setModal('edit'); };

  const save = async () => {
    setSaving(true);
    try {
      let savedForm = { ...form };
      if (!savedForm.photoFolderId && savedForm.name) {
        try {
          const folderId = await getOrCreateAlbumFolder(savedForm.name, savedForm.id);
          savedForm = { ...savedForm, photoFolderId: folderId };
          setForm(savedForm);
        } catch (e) { console.warn('相簿資料夾建立失敗', e); }
      }
      if (modal === 'add') await addRecord(SHEETS.PROPERTIES, savedForm);
      else await editRecord(SHEETS.PROPERTIES, savedForm.id, savedForm);
      setModal(null);
    } finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!confirm('確定要刪除此物件嗎？')) return;
    await removeRecord(SHEETS.PROPERTIES, id);
  };

  const set = (key) => ({ value: form[key] || '', onChange: e => setForm(f => ({...f, [key]: e.target.value})) });

  const thSt = (key) => ({ ...S.th, cursor: 'pointer', userSelect: 'none', color: sortKey === key ? '#58a6ff' : '#6e7681' });

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={S.page}>物件管理</h2>
        <div className="flex gap-2 flex-wrap">
          {viewMode === 'card' && propOrder.length > 0 && (
            <button onClick={() => saveOrder([])}
              style={{ padding: '8px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#6e7681', fontSize: '12px', cursor: 'pointer' }}
              title="清除自訂排序，恢復預設">
              ↺ 重設順序
            </button>
          )}
          <button onClick={() => setViewMode(v => v === 'card' ? 'table' : 'card')}
            style={{ padding: '8px 16px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#8b949e', fontSize: '13px', cursor: 'pointer' }}>
            {viewMode === 'card' ? '≡ 表格' : '⊞ 卡片'}
          </button>
          <button onClick={openAdd}
            style={{ padding: '8px 16px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}
            onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
            + 新增物件
          </button>
        </div>
      </div>

      {/* 搜尋 */}
      <input
        type="text" placeholder="搜尋物件名稱、地址、備註..."
        value={query} onChange={e => setQuery(e.target.value)}
        className="w-full mb-4"
        style={{ ...S.input, padding: '10px 14px', borderRadius: '10px' }}
      />

      {/* ── 卡片模式 ── */}
      {viewMode === 'card' && (
        <div>
          {sorted.length === 0 && (
            <div className="text-center py-16" style={{ color: '#484f58' }}>尚無物件資料，請點擊「新增物件」</div>
          )}

          {rentedSorted.length > 0 && (
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <span style={{ width:10, height:10, borderRadius:'50%', background:'#3fb950', display:'inline-block', flexShrink:0 }} />
                <span style={{ fontSize:'13px', fontWeight:700, color:'#3fb950', letterSpacing:'0.04em' }}>出租中</span>
                <span style={{ fontSize:'12px', color:'#484f58' }}>{rentedSorted.length} 件</span>
                <div style={{ flex:1, height:1, background:'#21262d' }} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {rentedSorted.map(p => (
                  <PropertyCard key={p.id} p={p} status={propStatus(p)} masterLeases={data.master_leases || []}
                    onEdit={() => openEdit(p)} onRemove={() => remove(p.id)} onAlbum={() => setAlbumProperty(p)}
                    isDragging={dragId === p.id} isDragOver={dragOverId === p.id}
                    dragHandlers={{
                      onDragStart: handleDragStart(p.id),
                      onDragOver:  handleDragOver(p.id),
                      onDrop:      handleDrop(p.id, rentedSorted.map(x => x.id)),
                      onDragEnd:   handleDragEnd,
                    }} />
                ))}
              </div>
            </div>
          )}

          {ownerSorted.length > 0 && (
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <span style={{ width:10, height:10, borderRadius:'50%', background:'#a78bfa', display:'inline-block', flexShrink:0 }} />
                <span style={{ fontSize:'13px', fontWeight:700, color:'#a78bfa', letterSpacing:'0.04em' }}>自住中</span>
                <span style={{ fontSize:'12px', color:'#484f58' }}>{ownerSorted.length} 件</span>
                <div style={{ flex:1, height:1, background:'#21262d' }} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {ownerSorted.map(p => (
                  <PropertyCard key={p.id} p={p} status={propStatus(p)} masterLeases={data.master_leases || []}
                    onEdit={() => openEdit(p)} onRemove={() => remove(p.id)} onAlbum={() => setAlbumProperty(p)}
                    isDragging={dragId === p.id} isDragOver={dragOverId === p.id}
                    dragHandlers={{
                      onDragStart: handleDragStart(p.id),
                      onDragOver:  handleDragOver(p.id),
                      onDrop:      handleDrop(p.id, ownerSorted.map(x => x.id)),
                      onDragEnd:   handleDragEnd,
                    }} />
                ))}
              </div>
            </div>
          )}

          {vacantSorted.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <span style={{ width:10, height:10, borderRadius:'50%', background:'#e3b341', display:'inline-block', flexShrink:0 }} />
                <span style={{ fontSize:'13px', fontWeight:700, color:'#e3b341', letterSpacing:'0.04em' }}>招租中</span>
                <span style={{ fontSize:'12px', color:'#484f58' }}>{vacantSorted.length} 件</span>
                <div style={{ flex:1, height:1, background:'#21262d' }} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {vacantSorted.map(p => (
                  <PropertyCard key={p.id} p={p} status={propStatus(p)} masterLeases={data.master_leases || []}
                    onEdit={() => openEdit(p)} onRemove={() => remove(p.id)} onAlbum={() => setAlbumProperty(p)}
                    isDragging={dragId === p.id} isDragOver={dragOverId === p.id}
                    dragHandlers={{
                      onDragStart: handleDragStart(p.id),
                      onDragOver:  handleDragOver(p.id),
                      onDrop:      handleDrop(p.id, vacantSorted.map(x => x.id)),
                      onDragEnd:   handleDragEnd,
                    }} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 表格模式 ── */}
      {viewMode === 'table' && (
        <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #21262d' }}>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ borderCollapse: 'collapse', minWidth: '860px', width: '100%' }}>
            <thead>
              <tr>
                {[['name','物件名稱'],['address','地址'],['type','類型'],['owner','所有權人']].map(([key, label]) => (
                  <th key={key} onClick={() => toggleSort(key)} style={thSt(key)}>{label}{sortIcon(key)}</th>
                ))}
                <th style={S.th}>狀態</th>
                {['機車停車','汽車停車','相簿','備註','操作'].map(h => (
                  <th key={h} style={S.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ ...S.td, textAlign: 'center', padding: '40px', color: '#484f58' }}>
                    尚無物件資料，請新增物件
                  </td>
                </tr>
              ) : sorted.map((p, i) => {
                const st = propStatus(p);  // property object, not id
                return (
                  <tr key={p.id}
                    style={{ background: i % 2 === 0 ? '#161b22' : '#0d1117' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.06)'}
                    onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? '#161b22' : '#0d1117'}>
                    <td style={{ ...S.td, color: '#e6edf3', fontWeight: 600 }}>
                      <div className="flex items-center gap-2">
                        <PropertyCover folderId={p.photoFolderId} coverPhotoId={p.coverPhotoId} size={32} />
                        {p.name}
                      </div>
                    </td>
                    <td style={{ ...S.td, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.address}</td>
                    <td style={S.td}>
                      <span style={{ background: 'rgba(56,139,253,0.12)', color: '#79c0ff', border: '1px solid rgba(56,139,253,0.25)', borderRadius: '4px', padding: '2px 8px', fontSize: '11px' }}>
                        {p.type}
                      </span>
                    </td>
                    <td style={S.td}>{p.owner || <span style={S.dim}>—</span>}</td>
                    <td style={S.td}><StatusBadge status={st} /></td>
                    <td style={S.td}>
                      {p.motoPlate ? (
                        <div style={{ fontSize: '12px' }}>
                          <div style={{ color: '#e3b341' }}>🏍 {p.motoPlate}</div>
                          {p.motoSpot && <div style={S.muted}>位 {p.motoSpot}</div>}
                          {p.motoParkingFee && <div style={{ color: '#3fb950' }}>${Number(p.motoParkingFee).toLocaleString()}/月</div>}
                        </div>
                      ) : <span style={S.dim}>—</span>}
                    </td>
                    <td style={S.td}>
                      {p.carPlate ? (
                        <div style={{ fontSize: '12px' }}>
                          <div style={{ color: '#58a6ff' }}>🚗 {p.carPlate}</div>
                          {p.carSpot && <div style={S.muted}>位 {p.carSpot}</div>}
                          {p.carParkingFee && <div style={{ color: '#3fb950' }}>${Number(p.carParkingFee).toLocaleString()}/月</div>}
                        </div>
                      ) : <span style={S.dim}>—</span>}
                    </td>
                    <td style={S.td}>
                      <button onClick={() => setAlbumProperty(p)}
                        style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>
                        📷 相簿
                      </button>
                    </td>
                    <td style={{ ...S.td, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#484f58' }}>{p.notes || '—'}</td>
                    <td style={S.td}>
                      <div className="flex gap-3">
                        <button onClick={() => openEdit(p)} style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                          onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                          onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>編輯</button>
                        <button onClick={() => remove(p.id)} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                          onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                          onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>刪除</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* ── 新增/編輯 Modal ── */}
      {modal && (
        <Modal title={modal === 'add' ? '新增物件' : '編輯物件'} onClose={() => setModal(null)}>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label style={S.label}>物件名稱 *</label>
              <input style={S.input} {...set('name')} placeholder="例: A棟101室" />
            </div>
            <div className="col-span-2">
              <label style={S.label}>地址 *</label>
              <input style={S.input} {...set('address')} placeholder="完整地址" />
            </div>
            <div>
              <label style={S.label}>類型</label>
              <select style={S.select} value={form.type} onChange={e => setForm(f => ({...f, type: e.target.value}))}>
                {TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>所有權人</label>
              <input style={S.input} {...set('owner')} placeholder="例：王小明" />
            </div>

            {/* 機車停車 */}
            <div className="col-span-2" style={{ borderTop: '1px solid #21262d', paddingTop: '16px', marginTop: '4px' }}>
              <p style={{ fontSize: '11px', fontWeight: 600, color: '#e3b341', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>🏍 機車停車</p>
              <div className="grid grid-cols-3 gap-4">
                <div><label style={S.label}>車牌號碼</label><input style={S.input} {...set('motoPlate')} placeholder="例: ABC-1234" /></div>
                <div><label style={S.label}>停車位號碼</label><input style={S.input} {...set('motoSpot')} placeholder="例: B1-23" /></div>
                <div><label style={S.label}>停車費 (元/月)</label><input style={S.input} type="number" {...set('motoParkingFee')} /></div>
              </div>
            </div>

            {/* 汽車停車 */}
            <div className="col-span-2" style={{ borderTop: '1px solid #21262d', paddingTop: '16px', marginTop: '4px' }}>
              <p style={{ fontSize: '11px', fontWeight: 600, color: '#58a6ff', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>🚗 汽車停車</p>
              <div className="grid grid-cols-3 gap-4">
                <div><label style={S.label}>車牌號碼</label><input style={S.input} {...set('carPlate')} placeholder="例: ABC-1234" /></div>
                <div><label style={S.label}>停車位號碼</label><input style={S.input} {...set('carSpot')} placeholder="例: 1F-05" /></div>
                <div><label style={S.label}>停車費 (元/月)</label><input style={S.input} type="number" {...set('carParkingFee')} /></div>
              </div>
            </div>

            <div className="col-span-2">
              <label style={S.label}>備註</label>
              <textarea style={{ ...S.input, resize: 'vertical' }} rows={3} {...set('notes')} />
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setModal(null)}
              style={{ padding: '8px 16px', fontSize: '13px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '8px', cursor: 'pointer' }}>
              取消
            </button>
            <button onClick={save} disabled={saving || !form.name}
              style={{ padding: '8px 24px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer', opacity: (saving || !form.name) ? 0.5 : 1 }}>
              {saving ? '儲存中...' : '儲存'}
            </button>
          </div>
        </Modal>
      )}

      {/* Drive 相簿 Modal */}
      {albumProperty && (
        <DriveAlbumModal
          property={albumProperty}
          onClose={() => setAlbumProperty(null)}
          onFolderCreated={async (folderId) => {
            const updated = { ...albumProperty, photoFolderId: folderId };
            setAlbumProperty(updated);
            try { await editRecord(SHEETS.PROPERTIES, updated.id, updated); } catch {}
          }}
          onSetCover={async (fileId) => {
            const updated = { ...albumProperty, coverPhotoId: fileId };
            setAlbumProperty(updated);
            try { await editRecord(SHEETS.PROPERTIES, updated.id, updated); } catch {}
          }}
        />
      )}
    </div>
  );
}

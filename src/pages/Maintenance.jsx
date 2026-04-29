import { useEffect, useState, useRef } from 'react';
import { v4 as uuid } from 'uuid';
import { useApp } from '../context/AppContext';
import Vendors from './Vendors';
import Modal from '../components/Common/Modal';
import { maintenanceStatusBadge } from '../components/Common/Badge';
import { fuzzySearch } from '../services/search';
import {
  getOrCreateMaintenanceRecordFolder,
  uploadFile as uploadDriveFile,
  listFiles as listDriveFiles,
  deleteFile as deleteDriveFile,
  loadDriveImage,
} from '../services/drive';

// ─── 分類管理（localStorage）────────────────────────────────────────────────
const DEFAULT_CATEGORIES = ['水電','管線','油漆','門窗','冷氣','廚房','衛浴','網路','家具家電','結構','其他'];

function loadCategories() {
  try {
    const s = localStorage.getItem('maintenance_categories');
    return s ? JSON.parse(s) : DEFAULT_CATEGORIES;
  } catch { return DEFAULT_CATEGORIES; }
}
function saveCategories(cats) {
  localStorage.setItem('maintenance_categories', JSON.stringify(cats));
}

const STATUSES = ['待處理','處理中','已完成','取消'];

const S = {
  page:   { color: '#e6edf3' },
  muted:  { color: '#6e7681' },
  dim:    { color: '#484f58' },
  label:  { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input:  { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
  select: { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
};

const statusColors = {
  '待處理': { bg: 'rgba(210,153,34,0.12)', color: '#e3b341', border: 'rgba(210,153,34,0.3)' },
  '處理中': { bg: 'rgba(56,139,253,0.12)', color: '#58a6ff', border: 'rgba(56,139,253,0.3)' },
  '已完成': { bg: 'rgba(46,160,67,0.12)',  color: '#3fb950', border: 'rgba(46,160,67,0.3)' },
  '取消':   { bg: 'rgba(139,148,158,0.1)', color: '#6e7681', border: '#21262d' },
};

function sortItems(items, key, dir) {
  return [...items].sort((a, b) => {
    const av = (a[key] || '').toString();
    const bv = (b[key] || '').toString();
    const cmp = av.localeCompare(bv, 'zh-TW');
    return dir === 'asc' ? cmp : -cmp;
  });
}

// ─── 相簿 Modal（Google Drive）────────────────────────────────────────────────
function AlbumModal({ record, onClose }) {
  const [folderId, setFolderId]   = useState(null);
  const [files, setFiles]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [uploading, setUploading] = useState(false);
  const [imgUrls, setImgUrls]     = useState({});
  const fileRef = useRef();

  // 初始化：取得或建立 Drive 資料夾
  // 資料夾名稱格式：{日期}_{類別}_{id前6碼}，可讀且不重複
  useEffect(() => {
    (async () => {
      try {
        const folderLabel = [
          record.date || '',
          (record.category || '維護').slice(0, 20),
          record.id.slice(0, 6)
        ].filter(Boolean).join('_');
        const id = await getOrCreateMaintenanceRecordFolder(record.propertyName, folderLabel);
        setFolderId(id);
        await loadFiles(id);
      } catch (e) {
        console.error('無法準備相簿資料夾', e);
        setLoading(false);
      }
    })();
  }, []);

  const loadFiles = async (fid) => {
    setLoading(true);
    try {
      const list = await listDriveFiles(fid || folderId);
      setFiles(list);
      // 非同步載入圖片縮圖
      list.forEach(async (f) => {
        if (f.mimeType?.startsWith('image/')) {
          const url = await loadDriveImage(f.id);
          if (url) setImgUrls(prev => ({ ...prev, [f.id]: url }));
        }
      });
    } finally { setLoading(false); }
  };

  const handleUpload = async (e) => {
    const sel = Array.from(e.target.files);
    if (!sel.length || !folderId) return;
    setUploading(true);
    try {
      for (const f of sel) await uploadDriveFile(f, folderId);
      await loadFiles();
    } finally { setUploading(false); e.target.value = ''; }
  };

  const handleDelete = async (fileId) => {
    if (!confirm('確定刪除此檔案？')) return;
    await deleteDriveFile(fileId);
    setFiles(prev => prev.filter(f => f.id !== fileId));
  };

  const propLabel = record.propertyName || '未指定物件';

  return (
    <Modal title={`相簿 — ${propLabel}（${record.date}）`} onClose={onClose} size="xl">
      {loading && !folderId ? (
        <div style={{ textAlign: 'center', padding: '48px', color: '#484f58' }}>⏳ 正在準備相簿...</div>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-3">
            <input ref={fileRef} type="file" accept="image/*,video/*,.pdf" multiple className="hidden" onChange={handleUpload} />
            <button onClick={() => fileRef.current.click()} disabled={uploading || !folderId}
              style={{ padding: '8px 16px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', cursor: 'pointer', opacity: (uploading || !folderId) ? 0.5 : 1 }}>
              {uploading ? '上傳中...' : '+ 上傳圖片 / 影片'}
            </button>
            <span style={{ fontSize: '13px', color: '#6e7681' }}>{files.length} 個檔案 · Google Drive</span>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '48px', color: '#484f58' }}>載入中...</div>
          ) : files.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px', color: '#484f58' }}>
              <p style={{ fontSize: '36px', marginBottom: '12px' }}>📷</p>
              <p>尚無圖片，點擊上方按鈕上傳</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {files.map(f => (
                <div key={f.id} className="relative group rounded-xl overflow-hidden"
                  style={{ background: '#0d1117', border: '1px solid #21262d', aspectRatio: '1' }}>
                  {f.mimeType?.startsWith('image/') ? (
                    <a href={f.webViewLink} target="_blank" rel="noreferrer" className="w-full h-full block">
                      {imgUrls[f.id]
                        ? <img src={imgUrls[f.id]} alt={f.name} className="w-full h-full object-cover" style={{ opacity: 0.9 }} />
                        : <div className="w-full h-full flex items-center justify-center" style={{ color: '#484f58', fontSize: '32px' }}>🖼</div>
                      }
                    </a>
                  ) : f.mimeType?.startsWith('video/') ? (
                    <a href={f.webViewLink} target="_blank" rel="noreferrer"
                      className="flex flex-col items-center justify-center h-full w-full"
                      style={{ color: '#58a6ff', textDecoration: 'none' }}>
                      <span style={{ fontSize: '32px' }}>▶</span>
                      <span className="text-xs mt-2 px-2 text-center" style={{ color: '#6e7681' }}>{f.name}</span>
                    </a>
                  ) : (
                    <a href={f.webViewLink} target="_blank" rel="noreferrer"
                      className="flex flex-col items-center justify-center h-full w-full"
                      style={{ color: '#6e7681', textDecoration: 'none' }}>
                      <span style={{ fontSize: '32px' }}>📄</span>
                      <span className="text-xs mt-2 px-2 text-center">{f.name}</span>
                    </a>
                  )}
                  <button onClick={() => handleDelete(f.id)}
                    className="absolute top-1.5 right-1.5 rounded-full w-6 h-6 flex items-center justify-center text-sm leading-none opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ background: '#f85149', color: '#fff', border: 'none', cursor: 'pointer' }}>×</button>
                  <p className="absolute bottom-0 left-0 right-0 text-xs px-2 py-1 truncate opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ background: 'rgba(0,0,0,0.7)', color: '#c9d1d9' }}>{f.name}</p>
                </div>
              ))}
            </div>
          )}
        </>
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

// ─── 分類管理 Modal ──────────────────────────────────────────────────────────
function CategoriesModal({ categories, onSave, onClose }) {
  const [cats, setCats]     = useState([...categories]);
  const [newCat, setNewCat] = useState('');
  const [editIdx, setEditIdx] = useState(null);
  const [editVal, setEditVal] = useState('');

  const addCat = () => {
    const v = newCat.trim();
    if (!v || cats.includes(v)) return;
    setCats([...cats, v]);
    setNewCat('');
  };

  const removeCat = (idx) => {
    if (!confirm(`確定刪除分類「${cats[idx]}」？`)) return;
    setCats(prev => prev.filter((_, i) => i !== idx));
  };

  const startEdit = (idx) => { setEditIdx(idx); setEditVal(cats[idx]); };

  const confirmEdit = () => {
    const v = editVal.trim();
    if (!v) { setEditIdx(null); return; }
    setCats(prev => prev.map((c, i) => i === editIdx ? v : c));
    setEditIdx(null);
  };

  return (
    <Modal title="管理分類" onClose={onClose} size="sm">
      <div className="space-y-2 mb-4" style={{ maxHeight: '320px', overflowY: 'auto' }}>
        {cats.map((c, idx) => (
          <div key={idx} className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
            {editIdx === idx ? (
              <>
                <input value={editVal} onChange={e => setEditVal(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditIdx(null); }}
                  style={{ flex:1, background:'#161b22', border:'1px solid #388bfd', borderRadius:'6px', padding:'4px 8px', color:'#e6edf3', fontSize:'13px', outline:'none' }}
                  autoFocus />
                <button onClick={confirmEdit} style={{ color:'#3fb950', background:'none', border:'none', cursor:'pointer', fontSize:'14px' }}>✓</button>
                <button onClick={() => setEditIdx(null)} style={{ color:'#6e7681', background:'none', border:'none', cursor:'pointer', fontSize:'14px' }}>✕</button>
              </>
            ) : (
              <>
                <span style={{ flex:1, fontSize:'13px', color:'#c9d1d9' }}>{c}</span>
                <button onClick={() => startEdit(idx)} style={{ color:'#6e7681', background:'none', border:'none', cursor:'pointer', fontSize:'13px' }}>✎</button>
                <button onClick={() => removeCat(idx)} style={{ color:'#f85149', background:'none', border:'none', cursor:'pointer', fontSize:'16px', lineHeight:1 }}>×</button>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-2 mb-5">
        <input
          value={newCat} onChange={e => setNewCat(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') addCat(); }}
          placeholder="新分類名稱"
          style={{ flex:1, ...S.input }} />
        <button onClick={addCat}
          style={{ padding:'8px 16px', background:'#21262d', border:'1px solid #30363d', borderRadius:'8px', color:'#c9d1d9', fontSize:'13px', cursor:'pointer', whiteSpace:'nowrap' }}>
          + 新增
        </button>
      </div>
      <div className="flex justify-end gap-3">
        <button onClick={onClose}
          style={{ padding:'8px 16px', fontSize:'13px', color:'#6e7681', background:'none', border:'1px solid #30363d', borderRadius:'8px', cursor:'pointer' }}>取消</button>
        <button onClick={() => { onSave(cats); onClose(); }}
          style={{ padding:'8px 24px', fontSize:'13px', color:'#fff', background:'linear-gradient(135deg,#1f6feb,#388bfd)', border:'none', borderRadius:'8px', cursor:'pointer' }}>儲存</button>
      </div>
    </Modal>
  );
}

// ─── 維護記錄 Tab ────────────────────────────────────────────────────────────
function RecordsTab({ categories, onManageCategories }) {
  const { data, loadSheet, addRecord, editRecord, removeRecord, SHEETS } = useApp();
  const [query, setQuery]             = useState('');
  const [modal, setModal]             = useState(null);
  const [form, setForm]               = useState(null);
  const [saving, setSaving]           = useState(false);
  const [albumRecord, setAlbumRecord] = useState(null);
  const [sortKey, setSortKey]         = useState('date');
  const [sortDir, setSortDir]         = useState('desc');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [expandedGroups, setExpandedGroups] = useState(new Set());

  const EMPTY = {
    id:'', propertyId:'', propertyName:'',
    date: new Date().toISOString().slice(0,10),
    category: categories[0] || '其他',
    description:'', amount:'', contractor:'', status:'待處理', notes:''
  };

  useEffect(() => {
    loadSheet(SHEETS.MAINTENANCE);
    loadSheet(SHEETS.PROPERTIES);
  }, []);

  let filtered = fuzzySearch(data.maintenance, query, ['propertyName','category','description','contractor','status','notes','date']);
  if (filterStatus !== 'ALL') filtered = filtered.filter(m => m.status === filterStatus);
  const sorted = sortItems(filtered, sortKey, sortDir);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const openAdd  = () => { setForm({ ...EMPTY, id: uuid() }); setModal('add'); };
  const openEdit = (row) => { setForm(row); setModal('edit'); };

  const handlePropertySelect = (e) => {
    const prop = data.properties.find(p => p.id === e.target.value);
    setForm(f => ({ ...f, propertyId: prop?.id || '', propertyName: prop?.name || '' }));
  };

  const save = async () => {
    setSaving(true);
    try {
      if (modal === 'add') await addRecord(SHEETS.MAINTENANCE, form);
      else await editRecord(SHEETS.MAINTENANCE, form.id, form);
      setModal(null);
    } finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!confirm('確定刪除此維護記錄？')) return;
    await removeRecord(SHEETS.MAINTENANCE, id);
  };

  // ── 依物件分組 ──
  const groupMap = {};
  for (const m of sorted) {
    const key = m.propertyId || m.propertyName || '未指定物件';
    const label = m.propertyName || m.propertyId || '未指定物件';
    if (!groupMap[key]) groupMap[key] = { label, items: [], totalAmount: 0 };
    groupMap[key].items.push(m);
    groupMap[key].totalAmount += Number(m.amount) || 0;
  }
  const groups = Object.entries(groupMap);

  const toggleGroup = (key) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const thSt = (key) => ({
    background: '#0d1117', color: sortKey === key ? '#58a6ff' : '#6e7681',
    padding: '10px 16px', fontSize: '11px', textTransform: 'uppercase',
    letterSpacing: '0.05em', fontWeight: 600, textAlign: 'left',
    borderBottom: '1px solid #21262d', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap'
  });
  const tdSt = { padding: '12px 16px', borderBottom: '1px solid #0d1117', color: '#c9d1d9', fontSize: '13px', verticalAlign: 'middle' };

  return (
    <div>
      {/* 篩選 + 管理分類 */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <input
          type="text" placeholder="搜尋物件、類別、說明、承包商..."
          value={query} onChange={e => setQuery(e.target.value)}
          style={{ ...S.input, flex: 1, minWidth: 200, padding: '9px 14px', borderRadius: '10px' }}
        />
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
          style={{ ...S.select, width: 'auto', padding: '9px 14px', borderRadius: '10px' }}>
          <option value="ALL">全部狀態</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <button onClick={onManageCategories}
          style={{ padding: '9px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '10px', color: '#8b949e', fontSize: '13px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
          ⚙ 管理分類
        </button>
      </div>

      {/* 狀態統計 */}
      <div className="grid grid-cols-4 gap-3 mb-5">
        {STATUSES.map(s => {
          const count = data.maintenance.filter(m => m.status === s).length;
          const sc = statusColors[s] || {};
          return (
            <button key={s} onClick={() => setFilterStatus(filterStatus === s ? 'ALL' : s)}
              className="rounded-lg p-3 text-left transition-all"
              style={{ background: filterStatus === s ? sc.bg : 'rgba(22,27,34,0.8)', border: `1px solid ${filterStatus === s ? sc.border : '#21262d'}`, cursor: 'pointer' }}>
              <p style={{ fontSize: '20px', fontWeight: 700, color: sc.color }}>{count}</p>
              <p style={{ fontSize: '11px', color: '#6e7681', marginTop: '2px' }}>{s}</p>
            </button>
          );
        })}
      </div>

      {/* 分組顯示（依物件） */}
      {groups.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px', color: '#484f58' }}>尚無維護資料</div>
      ) : (
        groups.map(([key, group]) => {
          const isExpanded = expandedGroups.has(key);
          const pendingCount = group.items.filter(m => m.status === '待處理' || m.status === '處理中').length;
          return (
            <div key={key} className="mb-5 rounded-xl overflow-hidden" style={{ border: '1px solid #21262d' }}>
              {/* 群組標頭（累計費用概覽） */}
              <div
                className="flex items-center justify-between flex-wrap gap-2 px-5 py-4 cursor-pointer"
                style={{ background: '#0d1117', borderBottom: isExpanded ? '1px solid #21262d' : 'none' }}
                onClick={() => toggleGroup(key)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-semibold" style={{ color: '#e6edf3', fontSize: '14px' }}>⬡ {group.label}</span>
                  <span style={{ fontSize: '12px', color: '#484f58' }}>{group.items.length} 筆記錄</span>
                  {pendingCount > 0 && (
                    <span style={{ fontSize: '11px', background: 'rgba(240,136,62,0.15)', color: '#f0883e', border: '1px solid rgba(240,136,62,0.3)', borderRadius: '8px', padding: '1px 7px' }}>
                      {pendingCount} 件待處理
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  {group.totalAmount > 0 && (
                    <span style={{ fontSize: '13px', color: '#3fb950', fontWeight: 600 }}>
                      累計 ${group.totalAmount.toLocaleString()}
                    </span>
                  )}
                  <span style={{ color: '#484f58', fontSize: '14px' }}>{isExpanded ? '▲' : '▼'}</span>
                </div>
              </div>

              {/* 記錄表格 */}
              {isExpanded && (
                <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                  <table style={{ borderCollapse: 'collapse', minWidth: '700px', width: '100%' }}>
                    <thead>
                      <tr>
                        {[['date','日期'],['category','類別'],['description','說明'],['amount','費用'],['contractor','承包商']].map(([k, l]) => (
                          <th key={k} style={thSt(k)} onClick={() => toggleSort(k)}>{l}{sortIcon(k)}</th>
                        ))}
                        <th style={{ ...thSt('status'), cursor: 'pointer' }} onClick={() => toggleSort('status')}>狀態{sortIcon('status')}</th>
                        <th style={{ ...thSt(''), cursor: 'default' }}>相簿</th>
                        <th style={{ ...thSt(''), cursor: 'default' }}>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map((m, i) => (
                        <tr key={m.id} style={{ background: i % 2 === 0 ? '#161b22' : '#13191f' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.06)'}
                          onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? '#161b22' : '#13191f'}>
                          <td style={{ ...tdSt, color: '#6e7681' }}>{m.date}</td>
                          <td style={tdSt}>
                            <span style={{ background: 'rgba(56,139,253,0.1)', color: '#79c0ff', border: '1px solid rgba(56,139,253,0.2)', borderRadius: '4px', padding: '2px 8px', fontSize: '11px' }}>
                              {m.category}
                            </span>
                          </td>
                          <td style={{ ...tdSt, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.description}</td>
                          <td style={{ ...tdSt, color: m.amount ? '#3fb950' : '#484f58', fontWeight: m.amount ? 500 : 400 }}>
                            {m.amount ? `$${Number(m.amount).toLocaleString()}` : '—'}
                          </td>
                          <td style={{ ...tdSt, color: '#6e7681' }}>{m.contractor || '—'}</td>
                          <td style={tdSt}>{maintenanceStatusBadge(m.status)}</td>
                          <td style={tdSt}>
                            <button onClick={() => setAlbumRecord(m)}
                              style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>
                              📷 相簿
                            </button>
                          </td>
                          <td style={tdSt}>
                            <div className="flex gap-3">
                              <button onClick={() => openEdit(m)} style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                                onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                                onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>編輯</button>
                              <button onClick={() => remove(m.id)} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                                onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                                onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>刪除</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })
      )}

      {/* 新增/編輯 Modal */}
      {modal && form && (
        <Modal title={modal === 'add' ? '新增維護記錄' : '編輯維護記錄'} onClose={() => setModal(null)}>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label style={S.label}>物件</label>
              <select style={S.select} value={form.propertyId} onChange={handlePropertySelect}>
                <option value="">-- 選擇物件 --</option>
                {data.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>維護日期</label>
              <input type="date" style={S.input} value={form.date} onChange={e => setForm(f => ({...f, date: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>類別</label>
              <select style={S.select} value={form.category} onChange={e => setForm(f => ({...f, category: e.target.value}))}>
                {categories.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label style={S.label}>說明 *</label>
              <textarea style={{ ...S.input, resize: 'vertical' }} rows={2} value={form.description}
                onChange={e => setForm(f => ({...f, description: e.target.value}))} placeholder="維護項目說明" />
            </div>
            <div>
              <label style={S.label}>費用 (元)</label>
              <input type="number" style={S.input} value={form.amount} onChange={e => setForm(f => ({...f, amount: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>承包商 / 師傅</label>
              <input style={S.input} value={form.contractor} onChange={e => setForm(f => ({...f, contractor: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>狀態</label>
              <select style={S.select} value={form.status} onChange={e => setForm(f => ({...f, status: e.target.value}))}>
                {STATUSES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label style={S.label}>備註</label>
              <textarea style={{ ...S.input, resize: 'vertical' }} rows={2} value={form.notes} onChange={e => setForm(f => ({...f, notes: e.target.value}))} />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setModal(null)}
              style={{ padding: '8px 16px', fontSize: '13px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '8px', cursor: 'pointer' }}>取消</button>
            <button onClick={save} disabled={saving || !form.description}
              style={{ padding: '8px 24px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer', opacity: (saving || !form.description) ? 0.5 : 1 }}>
              {saving ? '儲存中...' : '儲存'}
            </button>
          </div>
        </Modal>
      )}

      {albumRecord && (
        <AlbumModal record={albumRecord} onClose={() => setAlbumRecord(null)} />
      )}
    </div>
  );
}

// ─── 主頁面 ───────────────────────────────────────────────────────────────────
export default function Maintenance() {
  const [activeTab, setActiveTab]       = useState('records');
  const [categories, setCategories]     = useState(loadCategories);
  const [showCatModal, setShowCatModal] = useState(false);

  const handleSaveCategories = (cats) => {
    saveCategories(cats);
    setCategories(cats);
  };

  const TABS = [
    { key: 'records', label: '維護記錄' },
    { key: 'vendors', label: '廠商清單' },
  ];

  const tabSt = (key) => ({
    padding: '8px 20px', fontSize: '13px', fontWeight: 500, borderRadius: '8px',
    cursor: 'pointer', border: 'none', transition: 'all 0.15s',
    background: activeTab === key ? 'rgba(56,139,253,0.15)' : 'transparent',
    color: activeTab === key ? '#58a6ff' : '#6e7681',
    boxShadow: activeTab === key ? 'inset 0 -2px 0 #388bfd' : 'none',
  });

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-bold" style={{ color: '#e6edf3' }}>維護管理</h2>
        {activeTab === 'records' && (
          <button onClick={() => { /* openAdd handled inside RecordsTab */ }}
            style={{ display: 'none' }}
          />
        )}
      </div>

      {/* Tab 列 + 新增按鈕 */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex gap-1 p-1 rounded-lg" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key)} style={tabSt(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {activeTab === 'records' && (
          <button id="maintenance-add-btn"
            onClick={() => {
              // Trigger add in RecordsTab via a custom event
              document.dispatchEvent(new CustomEvent('maintenance:add'));
            }}
            style={{ padding: '8px 16px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}
            onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
            + 新增維護
          </button>
        )}
      </div>

      {/* Tab 內容 */}
      {activeTab === 'records' && (
        <RecordsTabWrapper categories={categories} onManageCategories={() => setShowCatModal(true)} />
      )}
      {activeTab === 'vendors' && <Vendors showHeader={false} />}

      {/* 分類管理 Modal */}
      {showCatModal && (
        <CategoriesModal
          categories={categories}
          onSave={handleSaveCategories}
          onClose={() => setShowCatModal(false)}
        />
      )}
    </div>
  );
}

// ─── 維護記錄 Wrapper（由頁頭「新增維護」按鈕透過 custom event 觸發）────────────
const PREVIEW_COUNT = 2; // 每個物件群組預設顯示筆數

function RecordsTabWrapper({ categories, onManageCategories }) {
  const { data, loadSheet, addRecord, editRecord, removeRecord, SHEETS } = useApp();
  const [query, setQuery]             = useState('');
  const [modal, setModal]             = useState(null);
  const [form, setForm]               = useState(null);
  const [saving, setSaving]           = useState(false);
  const [albumRecord, setAlbumRecord] = useState(null);
  const [sortKey, setSortKey]         = useState('date');
  const [sortDir, setSortDir]         = useState('desc');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [expandedGroups, setExpandedGroups] = useState(new Set());
  const [showAllRows, setShowAllRows]   = useState(new Set()); // 各群組「顯示全部」狀態

  const EMPTY = () => ({
    id: uuid(), propertyId:'', propertyName:'',
    date: new Date().toISOString().slice(0,10),
    category: categories[0] || '其他',
    description:'', amount:'', contractor:'', status:'待處理', notes:''
  });

  useEffect(() => {
    loadSheet(SHEETS.MAINTENANCE);
    loadSheet(SHEETS.PROPERTIES);
  }, []);

  // 資料載入後自動展開所有分組
  useEffect(() => {
    if (data.maintenance.length > 0) {
      const allKeys = new Set(data.maintenance.map(m => m.propertyId || m.propertyName || '__none__'));
      setExpandedGroups(prev => {
        const merged = new Set(prev);
        allKeys.forEach(k => merged.add(k));
        return merged;
      });
    }
  }, [data.maintenance.length]);

  useEffect(() => {
    const openAdd = () => { setForm(EMPTY()); setModal('add'); };
    document.addEventListener('maintenance:add', openAdd);
    return () => document.removeEventListener('maintenance:add', openAdd);
  }, [categories]);

  let filtered = fuzzySearch(data.maintenance, query, ['propertyName','category','description','contractor','status','notes','date']);
  if (filterStatus !== 'ALL') filtered = filtered.filter(m => m.status === filterStatus);
  const sorted = sortItems(filtered, sortKey, sortDir);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const openEdit = (row) => { setForm(row); setModal('edit'); };

  const handlePropertySelect = (e) => {
    const prop = data.properties.find(p => p.id === e.target.value);
    setForm(f => ({ ...f, propertyId: prop?.id || '', propertyName: prop?.name || '' }));
  };

  const save = async () => {
    setSaving(true);
    try {
      if (modal === 'add') {
        await addRecord(SHEETS.MAINTENANCE, form);
        // 新增後自動展開該物件的分組
        const groupKey = form.propertyId || form.propertyName || '__none__';
        setExpandedGroups(prev => new Set([...prev, groupKey]));
      } else {
        await editRecord(SHEETS.MAINTENANCE, form.id, form);
      }
      setModal(null);
    } finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!confirm('確定刪除此維護記錄？')) return;
    await removeRecord(SHEETS.MAINTENANCE, id);
  };

  // 依物件分組
  const groupMap = {};
  for (const m of sorted) {
    const key   = m.propertyId || m.propertyName || '__none__';
    const label = m.propertyName || m.propertyId || '未指定物件';
    if (!groupMap[key]) groupMap[key] = { label, items: [], totalAmount: 0, pendingCount: 0 };
    groupMap[key].items.push(m);
    groupMap[key].totalAmount += Number(m.amount) || 0;
    if (m.status === '待處理' || m.status === '處理中') groupMap[key].pendingCount++;
  }
  const groups = Object.entries(groupMap);

  const toggleGroup = (key) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const toggleShowAll = (key) => {
    setShowAllRows(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const thSt = (key) => ({
    background: '#0d1117', color: sortKey === key ? '#58a6ff' : '#6e7681',
    padding: '10px 16px', fontSize: '11px', textTransform: 'uppercase',
    letterSpacing: '0.05em', fontWeight: 600, textAlign: 'left',
    borderBottom: '1px solid #21262d', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap'
  });
  const tdSt = { padding: '12px 16px', borderBottom: '1px solid #0d1117', color: '#c9d1d9', fontSize: '13px', verticalAlign: 'middle' };

  // 篩選結果統計
  const filteredTotal  = sorted.reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const isFiltered     = query.trim() !== '' || filterStatus !== 'ALL';

  return (
    <div>
      {/* 篩選列 */}
      <div className="flex gap-3 mb-3 flex-wrap">
        <input
          type="text" placeholder="搜尋物件、類別、說明、承包商..."
          value={query} onChange={e => setQuery(e.target.value)}
          style={{ ...S.input, flex: 1, minWidth: 200, padding: '9px 14px', borderRadius: '10px' }}
        />
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
          style={{ ...S.select, width: 'auto', padding: '9px 14px', borderRadius: '10px' }}>
          <option value="ALL">全部狀態</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <button onClick={onManageCategories}
          style={{ padding: '9px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '10px', color: '#8b949e', fontSize: '13px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
          ⚙ 管理分類
        </button>
      </div>

      {/* 篩選結果統計列 */}
      <div className="flex items-center gap-4 mb-4 px-4 py-2 rounded-lg flex-wrap"
        style={{ background: isFiltered ? 'rgba(56,139,253,0.06)' : 'transparent', border: isFiltered ? '1px solid rgba(56,139,253,0.18)' : '1px solid transparent', transition: 'all 0.2s', minHeight: '38px' }}>
        <span style={{ fontSize: '12px', color: '#6e7681' }}>
          {isFiltered ? '篩選結果' : '全部記錄'}：
          <span style={{ color: '#c9d1d9', fontWeight: 600, marginLeft: '4px' }}>{sorted.length} 筆</span>
        </span>
        {filteredTotal > 0 && (
          <span style={{ fontSize: '12px', color: '#6e7681' }}>
            費用合計：
            <span style={{ fontSize: '15px', fontWeight: 700, color: '#3fb950', marginLeft: '4px' }}>
              ${filteredTotal.toLocaleString()}
            </span>
          </span>
        )}
        {isFiltered && (
          <button
            onClick={() => { setQuery(''); setFilterStatus('ALL'); }}
            style={{ fontSize: '11px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '6px', padding: '2px 8px', cursor: 'pointer', marginLeft: 'auto' }}>
            清除篩選
          </button>
        )}
      </div>

      {/* 狀態統計 */}
      <div className="grid grid-cols-4 gap-3 mb-5">
        {STATUSES.map(s => {
          const count = data.maintenance.filter(m => m.status === s).length;
          const sc = statusColors[s] || {};
          return (
            <button key={s} onClick={() => setFilterStatus(filterStatus === s ? 'ALL' : s)}
              className="rounded-lg p-3 text-left transition-all"
              style={{ background: filterStatus === s ? sc.bg : 'rgba(22,27,34,0.8)', border: `1px solid ${filterStatus === s ? sc.border : '#21262d'}`, cursor: 'pointer' }}>
              <p style={{ fontSize: '20px', fontWeight: 700, color: sc.color }}>{count}</p>
              <p style={{ fontSize: '11px', color: '#6e7681', marginTop: '2px' }}>{s}</p>
            </button>
          );
        })}
      </div>

      {/* 分組顯示 */}
      {groups.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px', color: '#484f58' }}>
          尚無維護資料，請點擊「新增維護」
        </div>
      ) : (
        groups.map(([key, group]) => {
          const isExpanded = expandedGroups.has(key);
          return (
            <div key={key} className="mb-4 rounded-xl overflow-hidden" style={{ border: '1px solid #21262d' }}>
              {/* 群組標頭 */}
              <div
                className="flex items-center justify-between flex-wrap gap-2 px-5 py-4 cursor-pointer"
                style={{ background: '#0d1117', borderBottom: isExpanded ? '1px solid #21262d' : 'none' }}
                onClick={() => toggleGroup(key)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-semibold" style={{ color: '#e6edf3', fontSize: '14px' }}>⬡ {group.label}</span>
                  <span style={{ fontSize: '12px', color: '#484f58' }}>{group.items.length} 筆記錄</span>
                  {group.pendingCount > 0 && (
                    <span style={{ fontSize: '11px', background: 'rgba(240,136,62,0.15)', color: '#f0883e', border: '1px solid rgba(240,136,62,0.3)', borderRadius: '8px', padding: '1px 7px' }}>
                      {group.pendingCount} 件待處理
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  {group.totalAmount > 0 && (
                    <span style={{ fontSize: '13px', color: '#3fb950', fontWeight: 600 }}>
                      累計 ${group.totalAmount.toLocaleString()}
                    </span>
                  )}
                  <span style={{ color: '#484f58', fontSize: '14px' }}>{isExpanded ? '▲' : '▼'}</span>
                </div>
              </div>

              {/* 記錄表格 */}
              {isExpanded && (() => {
                const allShown     = showAllRows.has(key);
                const visibleItems = allShown ? group.items : group.items.slice(0, PREVIEW_COUNT);
                const hiddenCount  = group.items.length - PREVIEW_COUNT;
                return (
                  <>
                    <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <table style={{ borderCollapse: 'collapse', minWidth: '700px', width: '100%' }}>
                        <thead>
                          <tr>
                            {[['date','日期'],['category','類別'],['description','說明'],['amount','費用'],['contractor','承包商']].map(([k, l]) => (
                              <th key={k} style={thSt(k)} onClick={() => toggleSort(k)}>{l}{sortIcon(k)}</th>
                            ))}
                            <th style={{ ...thSt('status'), cursor: 'pointer' }} onClick={() => toggleSort('status')}>狀態{sortIcon('status')}</th>
                            <th style={{ ...thSt(''), cursor: 'default' }}>相簿</th>
                            <th style={{ ...thSt(''), cursor: 'default' }}>操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleItems.map((m, i) => (
                            <tr key={m.id} style={{ background: i % 2 === 0 ? '#161b22' : '#13191f' }}
                              onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.06)'}
                              onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? '#161b22' : '#13191f'}>
                              <td style={{ ...tdSt, color: '#6e7681' }}>{m.date}</td>
                              <td style={tdSt}>
                                <span style={{ background: 'rgba(56,139,253,0.1)', color: '#79c0ff', border: '1px solid rgba(56,139,253,0.2)', borderRadius: '4px', padding: '2px 8px', fontSize: '11px' }}>
                                  {m.category}
                                </span>
                              </td>
                              <td style={{ ...tdSt, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.description}</td>
                              <td style={{ ...tdSt, color: m.amount ? '#3fb950' : '#484f58', fontWeight: m.amount ? 500 : 400 }}>
                                {m.amount ? `$${Number(m.amount).toLocaleString()}` : '—'}
                              </td>
                              <td style={{ ...tdSt, color: '#6e7681' }}>{m.contractor || '—'}</td>
                              <td style={tdSt}>{maintenanceStatusBadge(m.status)}</td>
                              <td style={tdSt}>
                                <button onClick={() => setAlbumRecord(m)}
                                  style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>
                                  📷 相簿
                                </button>
                              </td>
                              <td style={tdSt}>
                                <div className="flex gap-3">
                                  <button onClick={() => openEdit(m)} style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                                    onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                                    onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>編輯</button>
                                  <button onClick={() => remove(m.id)} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                                    onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                                    onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>刪除</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* 展開 / 收合按鈕 */}
                    {group.items.length > PREVIEW_COUNT && (
                      <div className="flex items-center justify-center py-2"
                        style={{ borderTop: '1px solid #21262d', background: '#0d1117' }}>
                        <button
                          onClick={e => { e.stopPropagation(); toggleShowAll(key); }}
                          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 20px', fontSize: '12px', color: '#58a6ff', background: 'rgba(56,139,253,0.08)', border: '1px solid rgba(56,139,253,0.2)', borderRadius: '20px', cursor: 'pointer', transition: 'all 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.18)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'rgba(56,139,253,0.08)'}>
                          {allShown
                            ? '↑ 收合'
                            : `展開全部 ${group.items.length} 筆（還有 ${hiddenCount} 筆）`
                          }
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          );
        })
      )}

      {/* 新增/編輯 Modal */}
      {modal && form && (
        <Modal title={modal === 'add' ? '新增維護記錄' : '編輯維護記錄'} onClose={() => setModal(null)}>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label style={S.label}>物件</label>
              <select style={S.select} value={form.propertyId} onChange={handlePropertySelect}>
                <option value="">-- 選擇物件 --</option>
                {data.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>維護日期</label>
              <input type="date" style={S.input} value={form.date} onChange={e => setForm(f => ({...f, date: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>類別</label>
              <select style={S.select} value={form.category} onChange={e => setForm(f => ({...f, category: e.target.value}))}>
                {categories.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label style={S.label}>說明 *</label>
              <textarea style={{ ...S.input, resize: 'vertical' }} rows={2} value={form.description}
                onChange={e => setForm(f => ({...f, description: e.target.value}))} placeholder="維護項目說明" />
            </div>
            <div>
              <label style={S.label}>費用 (元)</label>
              <input type="number" style={S.input} value={form.amount} onChange={e => setForm(f => ({...f, amount: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>承包商 / 師傅</label>
              <input style={S.input} value={form.contractor} onChange={e => setForm(f => ({...f, contractor: e.target.value}))} />
            </div>
            <div>
              <label style={S.label}>狀態</label>
              <select style={S.select} value={form.status} onChange={e => setForm(f => ({...f, status: e.target.value}))}>
                {STATUSES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label style={S.label}>備註</label>
              <textarea style={{ ...S.input, resize: 'vertical' }} rows={2} value={form.notes} onChange={e => setForm(f => ({...f, notes: e.target.value}))} />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setModal(null)}
              style={{ padding: '8px 16px', fontSize: '13px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '8px', cursor: 'pointer' }}>取消</button>
            <button onClick={save} disabled={saving || !form.description}
              style={{ padding: '8px 24px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer', opacity: (saving || !form.description) ? 0.5 : 1 }}>
              {saving ? '儲存中...' : '儲存'}
            </button>
          </div>
        </Modal>
      )}

      {albumRecord && (
        <AlbumModal record={albumRecord} onClose={() => setAlbumRecord(null)} />
      )}
    </div>
  );
}

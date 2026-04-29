import { useEffect, useState, useRef } from 'react';
import { v4 as uuid } from 'uuid';
import { useApp } from '../context/AppContext';
import Modal from '../components/Common/Modal';

const S = {
  label:  { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input:  { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
  select: { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
};

const VENDOR_EMPTY = {
  id: '', name: '', mobilePhone: '', officePhone: '', otherPhone: '',
  lineId: '', email: '', address: '', businessCategory: '', avatarBase64: '', notes: ''
};

// ─── 廠商分類管理 Modal ───────────────────────────────────────────────────────
function CategoriesModal({ categories, onSave, onClose }) {
  const [cats, setCats]       = useState([...categories]);
  const [newName, setNew]     = useState('');
  const [editIdx, setEditIdx] = useState(null);
  const [editVal, setEditVal] = useState('');

  const addCat = () => {
    const v = newName.trim();
    if (!v || cats.some(c => c.name === v)) return;
    const maxOrder = cats.reduce((m, c) => Math.max(m, Number(c.order) || 0), 0);
    setCats(prev => [...prev, { id: uuid(), name: v, order: String(maxOrder + 1) }]);
    setNew('');
  };

  const removeCat = (id) => {
    if (!confirm('確定刪除此分類？')) return;
    setCats(prev => prev.filter(c => c.id !== id));
  };

  const startEdit = (idx) => { setEditIdx(idx); setEditVal(cats[idx].name); };

  const confirmEdit = () => {
    const v = editVal.trim();
    if (v) setCats(prev => prev.map((c, i) => i === editIdx ? { ...c, name: v } : c));
    setEditIdx(null);
  };

  return (
    <Modal title="管理廠商分類" onClose={onClose} size="sm">
      <div className="space-y-2 mb-4" style={{ maxHeight: '320px', overflowY: 'auto' }}>
        {cats.length === 0 && (
          <p style={{ textAlign: 'center', color: '#484f58', fontSize: '13px', padding: '16px' }}>尚無分類，請新增</p>
        )}
        {cats.map((c, idx) => (
          <div key={c.id} className="flex items-center gap-2 px-3 py-2 rounded-lg"
            style={{ background: '#0d1117', border: '1px solid #21262d' }}>
            {editIdx === idx ? (
              <>
                <input value={editVal} onChange={e => setEditVal(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditIdx(null); }}
                  style={{ flex:1, background:'#161b22', border:'1px solid #388bfd', borderRadius:'6px', padding:'4px 8px', color:'#e6edf3', fontSize:'13px', outline:'none' }}
                  autoFocus />
                <button onClick={confirmEdit}
                  style={{ color:'#3fb950', background:'none', border:'none', cursor:'pointer', fontSize:'16px', lineHeight:1 }}>✓</button>
                <button onClick={() => setEditIdx(null)}
                  style={{ color:'#6e7681', background:'none', border:'none', cursor:'pointer', fontSize:'14px', lineHeight:1 }}>✕</button>
              </>
            ) : (
              <>
                <span style={{ flex: 1, fontSize: '13px', color: '#c9d1d9' }}>{c.name}</span>
                <button onClick={() => startEdit(idx)}
                  style={{ color:'#6e7681', background:'none', border:'none', cursor:'pointer', fontSize:'13px', lineHeight:1 }}>✎</button>
                <button onClick={() => removeCat(c.id)}
                  style={{ color: '#f85149', background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', lineHeight: 1 }}>×</button>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-2 mb-5">
        <input value={newName} onChange={e => setNew(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') addCat(); }}
          placeholder="新分類名稱"
          style={{ flex: 1, ...S.input }} />
        <button onClick={addCat}
          style={{ padding: '8px 16px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#c9d1d9', fontSize: '13px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
          + 新增
        </button>
      </div>
      <div className="flex justify-end gap-3">
        <button onClick={onClose}
          style={{ padding: '8px 16px', fontSize: '13px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '8px', cursor: 'pointer' }}>取消</button>
        <button onClick={() => onSave(cats)}
          style={{ padding: '8px 24px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>儲存</button>
      </div>
    </Modal>
  );
}

// ─── 廠商新增/編輯 Modal ──────────────────────────────────────────────────────
function VendorModal({ vendor, categories, onSave, onClose }) {
  const isEdit = !!(vendor && vendor.id);
  const [form, setForm] = useState(isEdit ? { ...VENDOR_EMPTY, ...vendor } : { ...VENDOR_EMPTY });
  const [saving, setSaving] = useState(false);
  const avatarRef = useRef();

  const f = key => ({
    value: form[key] || '',
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value }))
  });

  const handleAvatar = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { alert('圖片大小請勿超過 5MB'); e.target.value = ''; return; }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const MAX = 120;
      let w = img.width, h = img.height;
      if (w > h) { if (w > MAX) { h = Math.round(h * MAX / w); w = MAX; } }
      else        { if (h > MAX) { w = Math.round(w * MAX / h); h = MAX; } }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      setForm(p => ({ ...p, avatarBase64: canvas.toDataURL('image/jpeg', 0.75) }));
    };
    img.src = objectUrl;
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try { await onSave(form); }
    finally { setSaving(false); }
  };

  return (
    <Modal title={isEdit ? '編輯廠商' : '新增廠商'} onClose={onClose}>
      <div className="grid grid-cols-2 gap-4">

        {/* 頭像 */}
        <div className="col-span-2 flex items-center gap-4">
          <div style={{ width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', background: '#21262d', border: '1px solid #30363d', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', color: '#6e7681' }}>
            {form.avatarBase64
              ? <img src={form.avatarBase64} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : '🔧'}
          </div>
          <div>
            <input ref={avatarRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatar} />
            <button onClick={() => avatarRef.current.click()}
              style={{ padding: '6px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '6px', color: '#c9d1d9', fontSize: '12px', cursor: 'pointer', display: 'block', marginBottom: '6px' }}>
              上傳頭像
            </button>
            {form.avatarBase64 && (
              <button onClick={() => setForm(p => ({ ...p, avatarBase64: '' }))}
                style={{ padding: '4px 10px', background: 'none', border: '1px solid #30363d', borderRadius: '6px', color: '#f85149', fontSize: '11px', cursor: 'pointer', display: 'block', marginBottom: '4px' }}>
                移除頭像
              </button>
            )}
            <p style={{ fontSize: '11px', color: '#484f58' }}>最大 200KB · JPG/PNG</p>
          </div>
        </div>

        {/* 廠商名稱 */}
        <div className="col-span-2">
          <label style={S.label}>廠商名稱 *</label>
          <input style={S.input} {...f('name')} placeholder="例: 王師傅水電行" />
        </div>

        {/* 營業項目（分類下拉） */}
        <div className="col-span-2">
          <label style={S.label}>營業項目</label>
          <select style={S.select} value={form.businessCategory}
            onChange={e => setForm(p => ({ ...p, businessCategory: e.target.value }))}>
            <option value="">— 選擇分類 —</option>
            {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        </div>

        {/* 手機 */}
        <div>
          <label style={S.label}>手機</label>
          <input style={S.input} type="tel" {...f('mobilePhone')} placeholder="0912-345-678" />
        </div>

        {/* 市話 */}
        <div>
          <label style={S.label}>市話</label>
          <input style={S.input} type="tel" {...f('officePhone')} placeholder="02-1234-5678" />
        </div>

        {/* 其他電話 */}
        <div>
          <label style={S.label}>其他電話</label>
          <input style={S.input} type="tel" {...f('otherPhone')} />
        </div>

        {/* LINE ID */}
        <div>
          <label style={S.label}>LINE ID</label>
          <input style={S.input} {...f('lineId')} />
        </div>

        {/* Email */}
        <div>
          <label style={S.label}>Email</label>
          <input style={S.input} type="email" {...f('email')} />
        </div>

        {/* 地址 */}
        <div>
          <label style={S.label}>地址</label>
          <input style={S.input} {...f('address')} />
        </div>

        {/* 備註 */}
        <div className="col-span-2">
          <label style={S.label}>備註</label>
          <textarea style={{ ...S.input, resize: 'vertical' }} rows={3} {...f('notes')} placeholder="自由填寫..." />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <button onClick={onClose}
          style={{ padding: '8px 16px', fontSize: '13px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '8px', cursor: 'pointer' }}>取消</button>
        <button onClick={handleSubmit} disabled={saving || !form.name.trim()}
          style={{ padding: '8px 24px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer', opacity: (saving || !form.name.trim()) ? 0.5 : 1 }}>
          {saving ? '儲存中...' : '儲存'}
        </button>
      </div>
    </Modal>
  );
}

// ─── 主頁面 ───────────────────────────────────────────────────────────────────
export default function Vendors({ showHeader = true }) {
  const { data, addRecord, editRecord, removeRecord, batchAddRecords, loadSheet, SHEETS } = useApp();

  const [modal, setModal]           = useState(null); // null | 'vendor' | 'categories'
  const [editTarget, setEditTarget] = useState(null);
  const [viewMode, setViewMode]     = useState('card');
  const [query, setQuery]           = useState('');
  const [filterCat, setFilterCat]   = useState('ALL');
  const [dragOrder, setDragOrder]   = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [sheetsLoaded, setSheetsLoaded] = useState(false);
  const seededRef   = useRef(false);
  const migratedRef = useRef(false);
  const csvRef = useRef();

  // 載入兩張 sheet，完成後標記 sheetsLoaded
  useEffect(() => {
    (async () => {
      await loadSheet(SHEETS.VENDORS);
      await loadSheet(SHEETS.VENDOR_CATEGORIES);
      setSheetsLoaded(true);
    })();
  }, []);

  // Reset local drag order when the server data changes
  useEffect(() => { setDragOrder(null); }, [(data.vendors || []).length]);

  const vendors    = data.vendors || [];
  const categories = [...(data.vendor_categories || [])].sort(
    (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)
  );

  // ── localStorage → Google Sheets 一次性遷移 ──────────────────────────────────
  // 舊 VendorTab 用 key 'maintenance_vendors' 存資料，欄位：
  //   { id, name, business, phone, lineId, address, notes }
  // 映射到新欄位後 batch import，完成後刪除舊 key 並寫入已遷移標記。
  useEffect(() => {
    const DONE_KEY = 'vendors_migrated_v1';
    if (!sheetsLoaded || migratedRef.current) return;
    if (vendors.length > 0) return;            // Sheets 已有資料，不覆蓋
    if (localStorage.getItem(DONE_KEY)) return; // 已遷移過

    const raw = localStorage.getItem('maintenance_vendors');
    if (!raw) return;

    let oldData;
    try { oldData = JSON.parse(raw); } catch { return; }
    if (!Array.isArray(oldData) || oldData.length === 0) return;

    migratedRef.current = true;
    const records = oldData.map(v => ({
      ...VENDOR_EMPTY,
      id:               v.id   || uuid(),
      name:             v.name || '',
      mobilePhone:      v.phone    || '',
      businessCategory: v.business || '',
      lineId:           v.lineId   || '',
      address:          v.address  || '',
      notes:            v.notes    || '',
      createdAt:        v.createdAt || new Date().toISOString(),
    }));

    (async () => {
      await batchAddRecords(SHEETS.VENDORS, records);
      localStorage.removeItem('maintenance_vendors');
      localStorage.setItem(DONE_KEY, '1');
    })();
  }, [sheetsLoaded, vendors.length]);

  // ── 自動建立預設分類 ──────────────────────────────────────────────────────────
  // 當兩張 sheet 都載入完畢，且 vendor_categories 為空但 vendors 有 businessCategory
  // 資料時，把所有不重複的 businessCategory 值自動存入 vendor_categories sheet。
  useEffect(() => {
    if (!sheetsLoaded || seededRef.current) return;
    if (categories.length > 0 || vendors.length === 0) return;

    const unique = [...new Set(
      vendors.map(v => (v.businessCategory || v.businessType || '').trim()).filter(Boolean)
    )];
    if (unique.length === 0) return;

    seededRef.current = true;
    batchAddRecords(
      SHEETS.VENDOR_CATEGORIES,
      unique.map((name, i) => ({ id: uuid(), name, order: String(i + 1) }))
    );
  }, [sheetsLoaded, vendors, categories]);

  // Apply drag order then keyword + category filter
  const ordered = dragOrder
    ? dragOrder.map(id => vendors.find(v => v.id === id)).filter(Boolean)
    : vendors;

  const filtered = ordered.filter(v => {
    if (filterCat !== 'ALL' && v.businessCategory !== filterCat) return false;
    if (!query) return true;
    const q = query.toLowerCase();
    return ['name', 'businessCategory', 'mobilePhone', 'officePhone', 'otherPhone',
            'lineId', 'email', 'address', 'notes']
      .some(k => (v[k] || '').toLowerCase().includes(q));
  });

  // ── 分類 CRUD ────────────────────────────────────────────────────────────────
  const handleSaveCategories = async (newCats) => {
    const oldMap = new Map(categories.map(c => [c.id, c]));
    const newIds = new Set(newCats.map(c => c.id));

    // 刪除移除的分類
    for (const c of categories) {
      if (!newIds.has(c.id)) await removeRecord(SHEETS.VENDOR_CATEGORIES, c.id);
    }
    // 新增 or 改名
    for (const c of newCats) {
      if (!oldMap.has(c.id)) {
        await addRecord(SHEETS.VENDOR_CATEGORIES, c);
      } else if (oldMap.get(c.id).name !== c.name) {
        await editRecord(SHEETS.VENDOR_CATEGORIES, c.id, c);
      }
    }
    setModal(null);
  };

  // ── 廠商 CRUD ────────────────────────────────────────────────────────────────
  const openAdd  = ()  => { setEditTarget(null); setModal('vendor'); };
  const openEdit = (v) => { setEditTarget(v);    setModal('vendor'); };

  const handleVendorSave = async (form) => {
    if (editTarget) {
      await editRecord(SHEETS.VENDORS, form.id, form);
    } else {
      await addRecord(SHEETS.VENDORS, { ...form, id: uuid(), createdAt: new Date().toISOString() });
    }
    setModal(null);
    setEditTarget(null);
  };

  const handleRemove = async (id) => {
    if (!confirm('確定刪除此廠商？')) return;
    await removeRecord(SHEETS.VENDORS, id);
  };

  // ── CSV 匯出 ─────────────────────────────────────────────────────────────────
  const handleExport = () => {
    const cols = ['id','name','mobilePhone','officePhone','otherPhone','lineId',
                  'email','address','businessCategory','notes','createdAt'];
    const esc  = v => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = [cols.join(','), ...vendors.map(v => cols.map(c => esc(v[c])).join(','))];
    const blob = new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `vendors_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── CSV 匯入 ─────────────────────────────────────────────────────────────────
  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const text  = ev.target.result.replace(/^﻿/, '');
        const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (lines.length < 2) { alert('CSV 格式錯誤（至少需要標題列和一筆資料）'); return; }

        const hdrs = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim());

        const parseLine = (line) => {
          const vals = [];
          let cur = '', inQ = false, i = 0;
          while (i < line.length) {
            const ch = line[i];
            if (inQ) {
              if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 2; continue; }
              else if (ch === '"') { inQ = false; }
              else { cur += ch; }
            } else {
              if (ch === '"') { inQ = true; }
              else if (ch === ',') { vals.push(cur); cur = ''; }
              else { cur += ch; }
            }
            i++;
          }
          vals.push(cur);
          return vals;
        };

        const records = lines.slice(1).map(line => {
          const vals = parseLine(line);
          const obj  = {};
          hdrs.forEach((h, i) => { obj[h] = vals[i] ?? ''; });
          return {
            ...VENDOR_EMPTY, ...obj,
            id:        obj.id        || uuid(),
            createdAt: obj.createdAt || new Date().toISOString()
          };
        });

        if (!confirm(`確定匯入 ${records.length} 筆廠商資料？`)) return;
        await batchAddRecords(SHEETS.VENDORS, records);
      } catch (err) {
        alert('CSV 解析失敗：' + err.message);
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  // ── 拖曳排序（卡片視圖） ──────────────────────────────────────────────────────
  const onDragStart = (e, id) => {
    setDraggingId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const onDragOver = (e, id) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (id !== dragOverId) setDragOverId(id);
  };

  const onDrop = (e, targetId) => {
    e.preventDefault();
    const srcId = draggingId || e.dataTransfer.getData('text/plain');
    if (!srcId || srcId === targetId) { setDragOverId(null); return; }

    const base   = dragOrder || vendors.map(v => v.id);
    const srcIdx = base.indexOf(srcId);
    const tgtIdx = base.indexOf(targetId);
    if (srcIdx === -1 || tgtIdx === -1) { setDragOverId(null); return; }

    const next = [...base];
    next.splice(srcIdx, 1);
    next.splice(tgtIdx, 0, srcId);
    setDragOrder(next);
    setDraggingId(null);
    setDragOverId(null);
  };

  const onDragEnd = () => { setDraggingId(null); setDragOverId(null); };

  // ── 樣式常數 ─────────────────────────────────────────────────────────────────
  const thSt = {
    background: '#0d1117', color: '#6e7681',
    padding: '10px 16px', fontSize: '11px', fontWeight: 600,
    textAlign: 'left', borderBottom: '1px solid #21262d',
    whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '0.05em'
  };
  const tdSt = {
    padding: '12px 16px', borderBottom: '1px solid #0d1117',
    color: '#c9d1d9', fontSize: '13px', verticalAlign: 'middle'
  };
  const dash = <span style={{ color: '#484f58' }}>—</span>;

  return (
    <div>
      {/* 頁首：h2 僅獨立頁面顯示；按鈕列永遠顯示 */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        {showHeader && <h2 className="text-xl font-bold" style={{ color: '#e6edf3' }}>廠商管理</h2>}
        <div className="flex gap-2 flex-wrap" style={!showHeader ? { marginLeft: 'auto' } : {}}>
          <button onClick={() => setModal('categories')}
            style={{ padding: '8px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#8b949e', fontSize: '13px', cursor: 'pointer' }}>
            ⚙ 管理分類
          </button>
          <input ref={csvRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={handleImport} />
          <button onClick={() => csvRef.current.click()}
            style={{ padding: '8px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#8b949e', fontSize: '13px', cursor: 'pointer' }}>
            ↑ 匯入 CSV
          </button>
          <button onClick={handleExport} disabled={vendors.length === 0}
            style={{ padding: '8px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#8b949e', fontSize: '13px', cursor: 'pointer', opacity: vendors.length === 0 ? 0.5 : 1 }}>
            ↓ 匯出 CSV
          </button>
          <button onClick={openAdd}
            style={{ padding: '8px 16px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}>
            + 新增廠商
          </button>
        </div>
      </div>

      {/* 工具列：搜尋 + 分類篩選 + 視圖切換 */}
      <div className="flex gap-3 mb-4 flex-wrap items-center">
        <input type="text" placeholder="搜尋廠商名稱、電話、地址..."
          value={query} onChange={e => setQuery(e.target.value)}
          style={{ ...S.input, flex: 1, minWidth: 200, padding: '9px 14px', borderRadius: '10px' }} />
        <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
          style={{ ...S.select, width: 'auto', padding: '9px 14px', borderRadius: '10px' }}>
          <option value="ALL">全部分類</option>
          {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <div className="flex gap-1 p-1 rounded-lg" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
          {[['card', '⊞ 卡片'], ['table', '≡ 表格']].map(([mode, label]) => (
            <button key={mode} onClick={() => setViewMode(mode)}
              style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', fontSize: '13px', cursor: 'pointer', transition: 'all 0.15s', background: viewMode === mode ? 'rgba(56,139,253,0.15)' : 'transparent', color: viewMode === mode ? '#58a6ff' : '#6e7681' }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 統計列 */}
      <p style={{ fontSize: '12px', color: '#6e7681', marginBottom: '16px' }}>
        共 {vendors.length} 位廠商
        {filtered.length !== vendors.length && ` · 篩選結果 ${filtered.length} 筆`}
        {viewMode === 'card' && dragOrder && !query && filterCat === 'ALL' && (
          <span style={{ color: '#388bfd', marginLeft: 8 }}>· 拖曳排序中（重新載入後重置）</span>
        )}
      </p>

      {/* 空狀態 */}
      {filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '80px 20px', color: '#484f58' }}>
          <p style={{ fontSize: '36px', marginBottom: '12px' }}>🔧</p>
          <p>{vendors.length === 0 ? '尚無廠商資料，點擊「新增廠商」開始' : '沒有符合篩選條件的廠商'}</p>
        </div>
      )}

      {/* ── 卡片視圖（支援拖曳排序） ──────────────────────────────────────────── */}
      {viewMode === 'card' && filtered.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(v => (
            <div key={v.id}
              draggable
              onDragStart={e => onDragStart(e, v.id)}
              onDragOver={e => onDragOver(e, v.id)}
              onDrop={e => onDrop(e, v.id)}
              onDragEnd={onDragEnd}
              className="rounded-xl p-4"
              style={{
                background: '#161b22',
                border: `1px solid ${dragOverId === v.id ? '#388bfd' : '#21262d'}`,
                boxShadow: dragOverId === v.id ? '0 0 0 2px rgba(56,139,253,0.25)' : 'none',
                opacity: draggingId === v.id ? 0.4 : 1,
                cursor: 'grab',
                transition: 'border-color 0.12s, box-shadow 0.12s, opacity 0.1s',
                userSelect: 'none',
              }}>
              <div className="flex items-start gap-3 mb-3">
                {/* 頭像 */}
                <div style={{ width: 48, height: 48, borderRadius: '50%', overflow: 'hidden', background: '#21262d', border: '1px solid #30363d', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
                  {v.avatarBase64
                    ? <img src={v.avatarBase64} alt={v.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : '🔧'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 className="font-semibold truncate" style={{ color: '#e6edf3', fontSize: '14px' }}>{v.name}</h3>
                  {v.businessCategory && (
                    <span style={{ display: 'inline-block', marginTop: '3px', fontSize: '11px', background: 'rgba(56,139,253,0.1)', color: '#79c0ff', border: '1px solid rgba(56,139,253,0.2)', borderRadius: '4px', padding: '1px 7px' }}>
                      {v.businessCategory}
                    </span>
                  )}
                </div>
                <button onClick={() => openEdit(v)}
                  style={{ fontSize: '12px', color: '#58a6ff', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px', flexShrink: 0 }}>編輯</button>
              </div>

              <div className="space-y-1">
                {v.mobilePhone && <p style={{ fontSize: '13px', color: '#c9d1d9' }}>📱 {v.mobilePhone}</p>}
                {v.officePhone && <p style={{ fontSize: '13px', color: '#c9d1d9' }}>☎ {v.officePhone}</p>}
                {v.otherPhone  && <p style={{ fontSize: '13px', color: '#c9d1d9' }}>📞 {v.otherPhone}</p>}
                {v.lineId      && <p style={{ fontSize: '13px', color: '#c9d1d9' }}>💬 LINE: {v.lineId}</p>}
                {v.email       && <p style={{ fontSize: '12px', color: '#6e7681' }}>✉ {v.email}</p>}
                {v.address     && <p style={{ fontSize: '12px', color: '#6e7681' }}>📍 {v.address}</p>}
                {v.notes && (
                  <p className="text-xs rounded p-2 mt-2"
                    style={{ background: '#0d1117', color: '#6e7681', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {v.notes}
                  </p>
                )}
              </div>

              <div className="flex justify-end mt-3 pt-3" style={{ borderTop: '1px solid #21262d' }}>
                <button onClick={() => handleRemove(v.id)}
                  style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>刪除</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── 表格視圖 ───────────────────────────────────────────────────────────── */}
      {viewMode === 'table' && filtered.length > 0 && (
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', borderRadius: '12px', border: '1px solid #21262d' }}>
          <table style={{ borderCollapse: 'collapse', minWidth: '880px', width: '100%' }}>
            <thead>
              <tr>
                {['頭像','廠商名稱','營業項目','手機','市話','其他電話','LINE','地址','備註','操作'].map(h => (
                  <th key={h} style={thSt}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((v, i) => (
                <tr key={v.id}
                  style={{ background: i % 2 === 0 ? '#161b22' : '#13191f' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.06)'}
                  onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? '#161b22' : '#13191f'}>
                  <td style={{ ...tdSt, width: 52 }}>
                    <div style={{ width: 36, height: 36, borderRadius: '50%', overflow: 'hidden', background: '#21262d', border: '1px solid #30363d', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px' }}>
                      {v.avatarBase64
                        ? <img src={v.avatarBase64} alt={v.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : '🔧'}
                    </div>
                  </td>
                  <td style={{ ...tdSt, fontWeight: 500, color: '#e6edf3' }}>{v.name}</td>
                  <td style={tdSt}>
                    {v.businessCategory
                      ? <span style={{ fontSize: '11px', background: 'rgba(56,139,253,0.1)', color: '#79c0ff', border: '1px solid rgba(56,139,253,0.2)', borderRadius: '4px', padding: '2px 8px' }}>{v.businessCategory}</span>
                      : dash}
                  </td>
                  <td style={tdSt}>{v.mobilePhone || dash}</td>
                  <td style={tdSt}>{v.officePhone || dash}</td>
                  <td style={tdSt}>{v.otherPhone  || dash}</td>
                  <td style={tdSt}>{v.lineId      || dash}</td>
                  <td style={{ ...tdSt, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {v.address || dash}
                  </td>
                  <td style={{ ...tdSt, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#6e7681' }}>
                    {v.notes || dash}
                  </td>
                  <td style={tdSt}>
                    <div className="flex gap-3">
                      <button onClick={() => openEdit(v)}
                        style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                        onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                        onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>編輯</button>
                      <button onClick={() => handleRemove(v.id)}
                        style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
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

      {/* ── Modals ── */}
      {modal === 'vendor' && (
        <VendorModal
          vendor={editTarget}
          categories={categories}
          onSave={handleVendorSave}
          onClose={() => { setModal(null); setEditTarget(null); }}
        />
      )}
      {modal === 'categories' && (
        <CategoriesModal
          categories={categories}
          onSave={handleSaveCategories}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

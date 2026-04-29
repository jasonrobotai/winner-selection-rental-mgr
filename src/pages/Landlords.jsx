import { useEffect, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { useApp } from '../context/AppContext';
import Modal from '../components/Common/Modal';

const EMPTY = { id: '', name: '', phone: '', email: '', bankAccount: '', bankName: '', notes: '', avatarBase64: '' };

const S = {
  label:  { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input:  { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
  muted:  { color: '#6e7681' },
};

export default function Landlords() {
  const { data, loadSheet, addRecord, editRecord, removeRecord, SHEETS } = useApp();
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  useEffect(() => {
    loadSheet(SHEETS.LANDLORDS);
    loadSheet(SHEETS.MASTER_LEASES);
    loadSheet(SHEETS.PROPERTIES);
  }, []);

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleAvatar = e => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { alert('圖片大小請勿超過 5MB'); e.target.value = ''; return; }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      // 縮到最大 120px，確保 base64 低於 Google Sheets 50,000 字元/cell 限制
      const MAX = 120;
      let w = img.width, h = img.height;
      if (w > h) { if (w > MAX) { h = Math.round(h * MAX / w); w = MAX; } }
      else        { if (h > MAX) { w = Math.round(w * MAX / h); h = MAX; } }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      setForm(f => ({ ...f, avatarBase64: canvas.toDataURL('image/jpeg', 0.75) }));
    };
    img.src = objectUrl;
  };

  const openNew = () => { setForm(EMPTY); setModal(true); };
  const openEdit = (r) => { setForm(r); setModal(true); };

  const save = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (form.id) {
        await editRecord(SHEETS.LANDLORDS, form.id, form);
      } else {
        await addRecord(SHEETS.LANDLORDS, { ...form, id: uuid(), createdAt: new Date().toISOString() });
      }
      setModal(false);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    await removeRecord(SHEETS.LANDLORDS, deleteId);
    setDeleteId(null);
  };

  const landlords = data.landlords || [];
  const masterLeases = data.master_leases || [];
  const properties = data.properties || [];

  const getPropertyName = (propertyId) => {
    const p = properties.find(p => p.id === propertyId);
    return p ? p.name : propertyId;
  };

  const getDaysUntilExpiry = (endDate) => {
    if (!endDate) return null;
    const end = new Date(endDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.ceil((end - today) / (1000 * 60 * 60 * 24));
  };

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold" style={{ color: '#e6edf3' }}>🏢 房東管理</h2>
          <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>管理房東資訊</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
          style={{ background: 'rgba(56,139,253,0.15)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.3)' }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.25)'}
          onMouseLeave={e => e.currentTarget.style.background = 'rgba(56,139,253,0.15)'}
        >
          + 新增房東
        </button>
      </div>

      {/* 列表 */}
      {landlords.length === 0 ? (
        <div className="rounded-xl p-10 text-center" style={{ background: '#161b22', border: '1px solid #21262d' }}>
          <p className="text-sm" style={{ color: '#484f58' }}>尚無大房東資料，請先新增</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {landlords.map(l => (
            <div key={l.id} className="rounded-xl p-5 flex flex-col gap-3"
              style={{ background: '#161b22', border: '1px solid #21262d', transition: 'border-color 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.borderColor = '#388bfd44'}
              onMouseLeave={e => e.currentTarget.style.borderColor = '#21262d'}>
              {/* 名稱 */}
              <div className="flex items-start gap-3">
                {l.avatarBase64
                  ? <img src={l.avatarBase64} alt={l.name} style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '2px solid #30363d' }} />
                  : <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#1f6feb', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, flexShrink: 0 }}>
                      {l.name?.[0] || '?'}
                    </div>
                }
                <div>
                  <p className="font-bold text-base" style={{ color: '#e6edf3' }}>{l.name}</p>
                  {l.phone && <p className="text-xs mt-0.5" style={{ color: '#8b949e' }}>📞 {l.phone}</p>}
                  {l.email && <p className="text-xs" style={{ color: '#8b949e' }}>✉ {l.email}</p>}
                </div>
              </div>

              {/* 銀行資訊 */}
              {(l.bankName || l.bankAccount) && (
                <div className="rounded-lg px-3 py-2" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
                  <p className="text-xs" style={{ color: '#6e7681' }}>
                    🏦 {[l.bankName, l.bankAccount].filter(Boolean).join(' — ')}
                  </p>
                </div>
              )}

              {/* 備註 */}
              {l.notes && (
                <p className="text-xs" style={{ color: '#6e7681' }}>{l.notes}</p>
              )}

              {/* 名下物件 */}
              {(() => {
                const leases = masterLeases.filter(ml => ml.landlordId === l.id);
                if (leases.length === 0) return null;
                return (
                  <div style={{ borderTop: '1px solid #21262d', paddingTop: '10px' }}>
                    <p className="text-xs font-medium mb-2" style={{ color: '#8b949e' }}>🏠 名下物件</p>
                    <div className="flex flex-col gap-2">
                      {leases.map(ml => {
                        const days = getDaysUntilExpiry(ml.endDate);
                        const expired = days !== null && days < 0;
                        const urgent = days !== null && days >= 0 && days <= 30;
                        return (
                          <div key={ml.id} className="rounded-lg px-3 py-2" style={{ background: '#0d1117', border: `1px solid ${urgent ? 'rgba(248,81,73,0.3)' : expired ? '#30363d' : '#21262d'}` }}>
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-medium" style={{ color: '#e6edf3' }}>{getPropertyName(ml.propertyId)}</p>
                              <span className="text-xs px-1.5 py-0.5 rounded" style={{
                                background: expired ? 'rgba(110,118,129,0.15)' : 'rgba(56,189,84,0.15)',
                                color: expired ? '#6e7681' : '#3fb950',
                                border: `1px solid ${expired ? 'rgba(110,118,129,0.3)' : 'rgba(56,189,84,0.3)'}`,
                                whiteSpace: 'nowrap'
                              }}>{expired ? '已到期' : '生效中'}</span>
                            </div>
                            <p className="text-xs mt-0.5" style={{ color: '#6e7681' }}>
                              {ml.startDate} ~ {ml.endDate}
                            </p>
                            <div className="flex items-center justify-between mt-0.5">
                              <p className="text-xs" style={{ color: '#8b949e' }}>
                                月租 ${Number(ml.monthlyRent || 0).toLocaleString()}
                              </p>
                              {days !== null && (
                                <p className="text-xs font-medium" style={{ color: urgent ? '#f85149' : expired ? '#6e7681' : '#8b949e' }}>
                                  {expired ? `已過期 ${Math.abs(days)} 天` : days === 0 ? '今日到期' : `剩 ${days} 天`}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* 操作 */}
              <div className="flex gap-2 mt-auto pt-2" style={{ borderTop: '1px solid #21262d' }}>
                <button onClick={() => openEdit(l)}
                  className="flex-1 py-1.5 rounded-lg text-xs transition-colors"
                  style={{ background: 'rgba(56,139,253,0.1)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.2)' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.2)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'rgba(56,139,253,0.1)'}>
                  編輯
                </button>
                <button onClick={() => setDeleteId(l.id)}
                  className="flex-1 py-1.5 rounded-lg text-xs transition-colors"
                  style={{ background: 'rgba(248,81,73,0.08)', color: '#f85149', border: '1px solid rgba(248,81,73,0.2)' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(248,81,73,0.18)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'rgba(248,81,73,0.08)'}>
                  刪除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 新增/編輯 Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title={form.id ? '編輯房東' : '新增房東'}>
        <div className="flex flex-col gap-4">
          {/* 頭像上傳 */}
          <div>
            <label style={S.label}>頭像</label>
            <div className="flex items-center gap-3">
              {form.avatarBase64
                ? <img src={form.avatarBase64} alt="avatar" style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '2px solid #30363d', flexShrink: 0 }} />
                : <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#21262d', border: '2px dashed #30363d', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#484f58', flexShrink: 0 }}>?</div>
              }
              <div>
                <label className="cursor-pointer text-xs px-3 py-1.5 rounded-lg inline-block"
                  style={{ background: 'rgba(56,139,253,0.1)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.25)' }}>
                  選擇圖片
                  <input type="file" accept="image/*" onChange={handleAvatar} style={{ display: 'none' }} />
                </label>
                <p className="text-xs mt-1" style={{ color: '#484f58' }}>限 200KB 以內</p>
              </div>
              {form.avatarBase64 && (
                <button onClick={() => setForm(f => ({ ...f, avatarBase64: '' }))}
                  style={{ fontSize: '11px', color: '#f85149', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  清除
                </button>
              )}
            </div>
          </div>
          <div>
            <label style={S.label}>姓名 *</label>
            <input value={form.name} onChange={set('name')} placeholder="房東姓名" style={S.input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label style={S.label}>電話</label>
              <input value={form.phone} onChange={set('phone')} placeholder="0912-345-678" style={S.input} />
            </div>
            <div>
              <label style={S.label}>Email</label>
              <input value={form.email} onChange={set('email')} placeholder="email@example.com" style={S.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label style={S.label}>銀行名稱</label>
              <input value={form.bankName} onChange={set('bankName')} placeholder="台灣銀行" style={S.input} />
            </div>
            <div>
              <label style={S.label}>帳號</label>
              <input value={form.bankAccount} onChange={set('bankAccount')} placeholder="帳號末五碼" style={S.input} />
            </div>
          </div>
          <div>
            <label style={S.label}>備註</label>
            <textarea value={form.notes} onChange={set('notes')} rows={3}
              placeholder="其他備注..."
              style={{ ...S.input, resize: 'vertical' }} />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={() => setModal(false)}
              className="flex-1 py-2 rounded-lg text-sm transition-colors"
              style={{ background: '#21262d', color: '#8b949e', border: '1px solid #30363d' }}>
              取消
            </button>
            <button onClick={save} disabled={saving || !form.name.trim()}
              className="flex-1 py-2 rounded-lg text-sm font-medium transition-all"
              style={{ background: saving || !form.name.trim() ? '#21262d' : 'rgba(56,139,253,0.2)', color: saving || !form.name.trim() ? '#484f58' : '#58a6ff', border: `1px solid ${saving || !form.name.trim() ? '#30363d' : 'rgba(56,139,253,0.4)'}` }}>
              {saving ? '儲存中...' : '儲存'}
            </button>
          </div>
        </div>
      </Modal>

      {/* 刪除確認 Modal */}
      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="確認刪除">
        <p className="text-sm mb-4" style={{ color: '#8b949e' }}>確定要刪除這位房東嗎？此操作無法復原。</p>
        <div className="flex gap-3">
          <button onClick={() => setDeleteId(null)}
            className="flex-1 py-2 rounded-lg text-sm"
            style={{ background: '#21262d', color: '#8b949e', border: '1px solid #30363d' }}>
            取消
          </button>
          <button onClick={confirmDelete}
            className="flex-1 py-2 rounded-lg text-sm font-medium"
            style={{ background: 'rgba(248,81,73,0.15)', color: '#f85149', border: '1px solid rgba(248,81,73,0.3)' }}>
            確認刪除
          </button>
        </div>
      </Modal>
    </div>
  );
}

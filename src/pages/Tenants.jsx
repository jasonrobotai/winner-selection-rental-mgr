import { useEffect, useState, useRef, useCallback } from 'react';
import { v4 as uuid } from 'uuid';
import { useApp } from '../context/AppContext';
import Modal from '../components/Common/Modal';
import { fuzzySearch } from '../services/search';
import { uploadPhoto, loadDriveImage } from '../services/drive';

const EMPTY = {
  id:'', name:'', idNumber:'', birthday:'', domicileAddress:'',
  phone:'', email:'', lineId:'',
  emergencyName:'', emergencyPhone:'',
  occupation:'', familyMembers:'', preferences:'', photoFileId:'', notes:'', createdAt:''
};

const S = {
  page:   { color: '#e6edf3' },
  muted:  { color: '#6e7681' },
  dim:    { color: '#484f58' },
  label:  { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input:  { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
};

function sortItems(items, key, dir) {
  return [...items].sort((a, b) => {
    const av = (a[key] || '').toString();
    const bv = (b[key] || '').toString();
    const cmp = av.localeCompare(bv, 'zh-TW');
    return dir === 'asc' ? cmp : -cmp;
  });
}

// ─── 頭像元件（Drive 照片 or 可愛預設卡通頭像）───────────────────────────────
function TenantAvatar({ fileId, name, size = 56 }) {
  const [imgUrl, setImgUrl] = useState(null);

  useEffect(() => {
    if (!fileId) return;
    loadDriveImage(fileId).then(url => { if (url) setImgUrl(url); });
  }, [fileId]);

  const baseStyle = { width: size, height: size, borderRadius: '50%', flexShrink: 0, border: '2px solid #30363d', objectFit: 'cover' };

  if (imgUrl) {
    return <img src={imgUrl} alt={name} style={baseStyle} />;
  }

  // DiceBear 可愛卡通頭像（依照姓名自動產生獨特外觀）
  const seed = encodeURIComponent(name || 'default');
  const avatarUrl = `https://api.dicebear.com/8.x/avataaars/svg?seed=${seed}&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`;
  return (
    <img src={avatarUrl} alt={name}
      style={{ ...baseStyle, background: '#21262d', padding: '2px' }} />
  );
}

export default function Tenants() {
  const { data, loadSheet, addRecord, editRecord, removeRecord, SHEETS } = useApp();
  const [query, setQuery]               = useState('');
  const [modal, setModal]               = useState(null);
  const [form, setForm]                 = useState(EMPTY);
  const [saving, setSaving]             = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [detailTenant, setDetailTenant] = useState(null);
  const [viewMode, setViewMode]         = useState('card');
  const [sortKey, setSortKey]           = useState('name');
  const [sortDir, setSortDir]           = useState('asc');
  const avatarRef = useRef();

  useEffect(() => {
    loadSheet(SHEETS.TENANTS);
    loadSheet(SHEETS.CONTRACTS);
  }, []);

  // 生效中 或 即將到期 都算「在租」
  const isActive = (tenantId) =>
    data.contracts.some(c => c.tenantId === tenantId && (c.status === '生效中' || c.status === '即將到期'));

  // 取該房客最新合約的到期日
  const contractEndDate = (tenantId) => {
    const cs = data.contracts
      .filter(c => c.tenantId === tenantId && c.endDate)
      .sort((a, b) => b.endDate.localeCompare(a.endDate));
    return cs[0]?.endDate || '';
  };

  const filtered = fuzzySearch(data.tenants, query,
    ['name','idNumber','phone','email','lineId','occupation','notes','preferences','familyMembers']);

  const sorted = sortItems(filtered, sortKey, sortDir);
  const activeSorted  = sorted.filter(t =>  isActive(t.id));
  const expiredSorted = sorted.filter(t => !isActive(t.id));

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const openAdd    = () => { setForm({ ...EMPTY, id: uuid(), createdAt: new Date().toISOString().slice(0,10) }); setModal('add'); };
  const openEdit   = (row) => { setForm(row); setModal('edit'); };
  const openDetail = (row) => { setDetailTenant(row); setModal('detail'); };

  // 上傳頭像到 Google Drive
  const handleAvatarUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fileId = await uploadPhoto(file, 'tenants_photos');
      setForm(f => ({ ...f, photoFileId: fileId }));
    } catch (err) {
      console.error('頭像上傳失敗', err);
      alert('頭像上傳失敗，請確認 Google Drive 授權');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const f = (key) => ({
    value: form[key] || '',
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value }))
  });

  const save = async () => {
    setSaving(true);
    try {
      if (modal === 'add') await addRecord(SHEETS.TENANTS, form);
      else await editRecord(SHEETS.TENANTS, form.id, form);
      setModal(null);
    } finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!confirm('確定刪除此房客資料？')) return;
    await removeRecord(SHEETS.TENANTS, id);
  };

  const thSt = (key) => ({
    background: '#0d1117', color: sortKey === key ? '#58a6ff' : '#6e7681',
    padding: '10px 16px', fontSize: '11px', textTransform: 'uppercase',
    letterSpacing: '0.05em', fontWeight: 600, textAlign: 'left',
    borderBottom: '1px solid #21262d', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap'
  });

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={S.page}>房客管理</h2>
        <div className="flex gap-2">
          <button onClick={() => setViewMode(v => v === 'card' ? 'table' : 'card')}
            style={{ padding: '8px 16px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#8b949e', fontSize: '13px', cursor: 'pointer' }}>
            {viewMode === 'card' ? '≡ 表格' : '⊞ 卡片'}
          </button>
          <button onClick={openAdd}
            style={{ padding: '8px 16px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}
            onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
            + 新增房客
          </button>
        </div>
      </div>

      {/* 搜尋 */}
      <input
        type="text" placeholder="搜尋姓名、電話、Email、職業、備註..."
        value={query} onChange={e => setQuery(e.target.value)}
        className="w-full mb-4"
        style={{ ...S.input, padding: '10px 14px', borderRadius: '10px' }}
      />

      {/* 卡片模式 */}
      {viewMode === 'card' && (
        <div>
          {sorted.length === 0 && (
            <div className="text-center py-16" style={S.dim}>尚無房客資料</div>
          )}

          {/* ── 在租中 ── */}
          {activeSorted.length > 0 && (
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#3fb950', display: 'inline-block', flexShrink: 0 }} />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#3fb950', letterSpacing: '0.04em' }}>在租中</span>
                <span style={{ fontSize: '12px', color: '#484f58' }}>{activeSorted.length} 位</span>
                <div style={{ flex: 1, height: 1, background: '#21262d' }} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeSorted.map(t => (
                  <TenantCard key={t.id} t={t} active={true} endDate={contractEndDate(t.id)}
                    onDetail={() => openDetail(t)} onEdit={() => openEdit(t)} onRemove={() => remove(t.id)} />
                ))}
              </div>
            </div>
          )}

          {/* ── 租約已到期 ── */}
          {expiredSorted.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#484f58', display: 'inline-block', flexShrink: 0 }} />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.04em' }}>租約已到期 / 無合約</span>
                <span style={{ fontSize: '12px', color: '#484f58' }}>{expiredSorted.length} 位</span>
                <div style={{ flex: 1, height: 1, background: '#21262d' }} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {expiredSorted.map(t => (
                  <TenantCard key={t.id} t={t} active={false} endDate={contractEndDate(t.id)}
                    onDetail={() => openDetail(t)} onEdit={() => openEdit(t)} onRemove={() => remove(t.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 表格模式 */}
      {viewMode === 'table' && (
        <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #21262d' }}>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ borderCollapse: 'collapse', minWidth: '750px', width: '100%' }}>
            <thead>
              <tr>
                {[['name','姓名'],['phone','電話'],['email','Email'],['occupation','職業'],['birthday','出生日期'],['domicileAddress','戶籍地址']].map(([key, label]) => (
                  <th key={key} style={thSt(key)} onClick={() => toggleSort(key)}>{label}{sortIcon(key)}</th>
                ))}
                <th style={{ ...thSt(''), cursor: 'default' }}>合約到期</th>
                <th style={{ ...thSt(''), cursor: 'default' }}>操作</th>
              </tr>
            </thead>

            {/* 在租中 */}
            {activeSorted.length > 0 && (
              <>
                <tbody>
                  <tr>
                    <td colSpan={8} style={{ background: 'rgba(46,160,67,0.07)', borderBottom: '1px solid #21262d', padding: '6px 16px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#3fb950', letterSpacing: '0.06em' }}>● 在租中 ({activeSorted.length})</span>
                    </td>
                  </tr>
                </tbody>
                <tbody>
                  {activeSorted.map((t, i) => {
                    const tdS = { padding: '11px 16px', borderBottom: '1px solid #0d1117', color: '#c9d1d9', fontSize: '13px', verticalAlign: 'middle' };
                    return (
                      <tr key={t.id} style={{ background: i % 2 === 0 ? '#161b22' : '#13191f' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.06)'}
                        onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? '#161b22' : '#13191f'}>
                        <td style={{ ...tdS, fontWeight: 600, color: '#e6edf3' }}>{t.name}</td>
                        <td style={tdS}>{t.phone || '—'}</td>
                        <td style={{ ...tdS, maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.email || '—'}</td>
                        <td style={tdS}>{t.occupation || '—'}</td>
                        <td style={tdS}>{t.birthday || '—'}</td>
                        <td style={{ ...tdS, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.domicileAddress || '—'}</td>
                        <td style={tdS}>
                          <span style={{ color: '#3fb950', fontSize: '12px' }}>{contractEndDate(t.id) || '—'}</span>
                        </td>
                        <td style={tdS}>
                          <div className="flex gap-3">
                            <button onClick={() => openDetail(t)} style={{ color: '#6e7681', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>詳情</button>
                            <button onClick={() => openEdit(t)} style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>編輯</button>
                            <button onClick={() => remove(t.id)} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>刪除</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </>
            )}

            {/* 租約已到期 */}
            {expiredSorted.length > 0 && (
              <>
                <tbody>
                  <tr>
                    <td colSpan={8} style={{ background: 'rgba(139,148,158,0.05)', borderBottom: '1px solid #21262d', borderTop: '2px solid #21262d', padding: '6px 16px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.06em' }}>● 租約已到期 / 無合約 ({expiredSorted.length})</span>
                    </td>
                  </tr>
                </tbody>
                <tbody>
                  {expiredSorted.map((t, i) => {
                    const tdS = { padding: '11px 16px', borderBottom: '1px solid #0d1117', color: '#6e7681', fontSize: '13px', verticalAlign: 'middle' };
                    return (
                      <tr key={t.id} style={{ background: i % 2 === 0 ? '#13191f' : '#111619', opacity: 0.7 }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#1c2128'; e.currentTarget.style.opacity = '1'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = i % 2 === 0 ? '#13191f' : '#111619'; e.currentTarget.style.opacity = '0.7'; }}>
                        <td style={{ ...tdS, fontWeight: 600, color: '#8b949e' }}>{t.name}</td>
                        <td style={tdS}>{t.phone || '—'}</td>
                        <td style={{ ...tdS, maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.email || '—'}</td>
                        <td style={tdS}>{t.occupation || '—'}</td>
                        <td style={tdS}>{t.birthday || '—'}</td>
                        <td style={{ ...tdS, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.domicileAddress || '—'}</td>
                        <td style={tdS}>
                          <span style={{ fontSize: '12px', color: '#484f58' }}>{contractEndDate(t.id) || '—'}</span>
                        </td>
                        <td style={tdS}>
                          <div className="flex gap-3">
                            <button onClick={() => openDetail(t)} style={{ color: '#6e7681', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>詳情</button>
                            <button onClick={() => openEdit(t)} style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>編輯</button>
                            <button onClick={() => remove(t.id)} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>刪除</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </>
            )}

            {sorted.length === 0 && (
              <tbody>
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '40px', color: '#484f58', fontSize: '13px', background: '#161b22' }}>尚無房客資料</td></tr>
              </tbody>
            )}
          </table>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {modal === 'detail' && detailTenant && (
        <Modal title={`${detailTenant.name} — 房客詳情`} onClose={() => setModal(null)} size="md">
          <div className="space-y-4">
            <DSection title="基本資料">
              <DRow label="姓名"    value={detailTenant.name} />
              <DRow label="身份證"  value={detailTenant.idNumber} />
              <DRow label="出生日期" value={detailTenant.birthday} />
              <DRow label="戶籍地址" value={detailTenant.domicileAddress} />
              <DRow label="電話"    value={detailTenant.phone} />
              <DRow label="Email"   value={detailTenant.email} />
              <DRow label="LINE ID" value={detailTenant.lineId} />
            </DSection>
            <DSection title="緊急聯絡人">
              <DRow label="姓名" value={detailTenant.emergencyName} />
              <DRow label="電話" value={detailTenant.emergencyPhone} />
            </DSection>
            <DSection title="個人資訊">
              <DRow label="職業"    value={detailTenant.occupation} />
              <DRow label="家庭成員" value={detailTenant.familyMembers} />
              <DRow label="喜好"    value={detailTenant.preferences} />
            </DSection>
            {detailTenant.notes && (
              <DSection title="備註">
                <p style={{ fontSize: '13px', color: '#c9d1d9', whiteSpace: 'pre-wrap' }}>{detailTenant.notes}</p>
              </DSection>
            )}
          </div>
          <div className="flex justify-end mt-6 gap-3">
            <button onClick={() => openEdit(detailTenant)}
              style={{ padding: '8px 20px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
              編輯
            </button>
            <button onClick={() => setModal(null)}
              style={{ padding: '8px 16px', fontSize: '13px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '8px', cursor: 'pointer' }}>
              關閉
            </button>
          </div>
        </Modal>
      )}

      {/* Add/Edit Modal */}
      {(modal === 'add' || modal === 'edit') && (
        <Modal title={modal === 'add' ? '新增房客' : '編輯房客'} onClose={() => setModal(null)} size="lg">
          {/* 頭像上傳 */}
          <div className="flex items-center gap-4 mb-5 pb-5" style={{ borderBottom: '1px solid #21262d' }}>
            <TenantAvatar fileId={form.photoFileId} name={form.name || '?'} size={72} />
            <div>
              <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
              <button type="button" onClick={() => avatarRef.current.click()} disabled={uploadingPhoto}
                style={{ padding: '7px 14px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#8b949e', fontSize: '12px', cursor: 'pointer', opacity: uploadingPhoto ? 0.5 : 1 }}>
                {uploadingPhoto ? '上傳中...' : form.photoFileId ? '更換頭像' : '上傳頭像'}
              </button>
              <p style={{ fontSize: '11px', color: '#484f58', marginTop: '4px' }}>照片儲存於 Google Drive</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label style={S.label}>姓名 *</label>
              <input style={S.input} {...f('name')} placeholder="房客全名" />
            </div>
            <div>
              <label style={S.label}>身份證字號</label>
              <input style={S.input} {...f('idNumber')} />
            </div>
            <div>
              <label style={S.label}>出生年月日</label>
              <input style={S.input} type="date" {...f('birthday')} />
            </div>
            <div className="col-span-2">
              <label style={S.label}>戶籍地址</label>
              <input style={S.input} {...f('domicileAddress')} placeholder="例: 台北市中正區XX路XX號" />
            </div>
            <div>
              <label style={S.label}>手機號碼</label>
              <input style={S.input} type="tel" {...f('phone')} />
            </div>
            <div>
              <label style={S.label}>Email</label>
              <input style={S.input} type="email" {...f('email')} />
            </div>
            <div>
              <label style={S.label}>LINE ID</label>
              <input style={S.input} {...f('lineId')} />
            </div>
            <div>
              <label style={S.label}>職業</label>
              <input style={S.input} {...f('occupation')} />
            </div>
            <div className="col-span-2" style={{ borderTop: '1px solid #21262d', paddingTop: '16px' }}>
              <p style={{ fontSize: '11px', fontWeight: 600, color: '#6e7681', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>緊急聯絡人</p>
              <div className="grid grid-cols-2 gap-4">
                <div><label style={S.label}>姓名</label><input style={S.input} {...f('emergencyName')} /></div>
                <div><label style={S.label}>電話</label><input style={S.input} type="tel" {...f('emergencyPhone')} /></div>
              </div>
            </div>
            <div className="col-span-2">
              <label style={S.label}>家庭成員</label>
              <input style={S.input} {...f('familyMembers')} placeholder="例: 夫妻2人+小孩1人" />
            </div>
            <div className="col-span-2">
              <label style={S.label}>喜好 / 習慣</label>
              <input style={S.input} {...f('preferences')} placeholder="例: 養貓、喜歡安靜" />
            </div>
            <div className="col-span-2">
              <label style={S.label}>個人備註</label>
              <textarea style={{ ...S.input, resize: 'vertical' }} rows={4} {...f('notes')} placeholder="自由填寫個人觀察與備註..." />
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
    </div>
  );
}

function TenantCard({ t, active, endDate, onDetail, onEdit, onRemove }) {
  return (
    <div className="rounded-xl p-5 transition-all"
      style={{ background: '#161b22', border: `1px solid ${active ? '#21262d' : '#1a1e24'}`, opacity: active ? 1 : 0.6 }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = active ? '#30363d' : '#21262d'; e.currentTarget.style.boxShadow = '0 4px 20px rgba(0,0,0,0.3)'; e.currentTarget.style.opacity = '1'; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = active ? '#21262d' : '#1a1e24'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.opacity = active ? '1' : '0.6'; }}>
      <div className="flex items-start gap-3 mb-3">
        <TenantAvatar fileId={t.photoFileId} name={t.name} size={48} />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-semibold" style={{ color: active ? '#e6edf3' : '#8b949e' }}>{t.name}</h3>
              <p className="text-xs mt-0.5" style={{ color: '#6e7681' }}>{t.occupation || '職業未填'}</p>
              {active && endDate && (
                <p className="text-xs mt-0.5" style={{ color: '#3fb950' }}>合約至 {endDate}</p>
              )}
              {!active && endDate && (
                <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>到期：{endDate}</p>
              )}
              {!active && !endDate && (
                <span className="text-xs rounded px-1.5 py-0.5 mt-1 inline-block"
                  style={{ background: 'rgba(139,148,158,0.1)', color: '#6e7681', border: '1px solid #21262d' }}>
                  無合約
                </span>
              )}
            </div>
            <div className="flex gap-1 shrink-0">
              <button onClick={onDetail}
                style={{ fontSize: '12px', color: '#6e7681', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px', borderRadius: '6px' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#21262d'; e.currentTarget.style.color = '#e6edf3'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#6e7681'; }}>
                詳情
              </button>
              <button onClick={onEdit}
                style={{ fontSize: '12px', color: '#58a6ff', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px' }}>
                編輯
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="space-y-1">
        {t.phone && <p style={{ color: '#6e7681', fontSize: '13px' }}>📞 {t.phone}</p>}
        {t.email && <p style={{ color: '#6e7681', fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>✉ {t.email}</p>}
        {t.lineId && <p style={{ color: '#6e7681', fontSize: '13px' }}>💬 {t.lineId}</p>}
      </div>
      {t.notes && (
        <p className="mt-3 text-xs rounded p-2"
          style={{ background: '#0d1117', color: '#6e7681', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {t.notes}
        </p>
      )}
      <div className="mt-3 pt-3 flex justify-end" style={{ borderTop: '1px solid #21262d' }}>
        <button onClick={onRemove} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}>刪除</button>
      </div>
    </div>
  );
}

function DSection({ title, children }) {
  return (
    <div>
      <p style={{ fontSize: '11px', fontWeight: 600, color: '#6e7681', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>{title}</p>
      <div style={{ background: '#0d1117', borderRadius: '8px', padding: '12px', border: '1px solid #21262d' }} className="space-y-1">
        {children}
      </div>
    </div>
  );
}

function DRow({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex gap-2">
      <span style={{ color: '#6e7681', width: '80px', flexShrink: 0, fontSize: '12px' }}>{label}</span>
      <span style={{ color: '#c9d1d9', fontSize: '13px' }}>{value}</span>
    </div>
  );
}

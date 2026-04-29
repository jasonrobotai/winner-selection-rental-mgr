import { useEffect, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { differenceInDays, parseISO, isValid } from 'date-fns';
import { useApp } from '../context/AppContext';
import Modal from '../components/Common/Modal';

const EMPTY = {
  id: '', propertyId: '', landlordId: '', monthlyRent: '',
  startDate: '', endDate: '', paymentDueDay: '', depositPaid: '',
  status: '生效中', notes: ''
};

const S = {
  label:  { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input:  { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
  select: { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
};

function expiryStyle(days) {
  if (days === null)  return { color: '#6e7681', label: '—' };
  if (days < 0)       return { color: '#6e7681', label: '已到期' };
  if (days <= 30)     return { color: '#f85149', label: `還剩 ${days} 天` };
  if (days <= 60)     return { color: '#e3b341', label: `還剩 ${days} 天` };
  return               { color: '#3fb950', label: `還剩 ${days} 天` };
}

export default function MasterLeases() {
  const { data, loadSheet, addRecord, editRecord, removeRecord, SHEETS } = useApp();
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  useEffect(() => {
    loadSheet(SHEETS.MASTER_LEASES);
    loadSheet(SHEETS.LANDLORDS);
    loadSheet(SHEETS.PROPERTIES);
    loadSheet(SHEETS.CONTRACTS);
  }, []);

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const openNew = () => { setForm(EMPTY); setModal(true); };
  const openEdit = (r) => { setForm(r); setModal(true); };

  const save = async () => {
    if (!form.propertyId || !form.landlordId || !form.monthlyRent) return;
    setSaving(true);
    try {
      if (form.id) {
        await editRecord(SHEETS.MASTER_LEASES, form.id, form);
      } else {
        await addRecord(SHEETS.MASTER_LEASES, { ...form, id: uuid(), createdAt: new Date().toISOString() });
      }
      setModal(false);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    await removeRecord(SHEETS.MASTER_LEASES, deleteId);
    setDeleteId(null);
  };

  const masterLeases  = data.master_leases || [];
  const landlords     = data.landlords || [];
  const properties    = data.properties || [];
  const contracts     = data.contracts || [];

  const now = new Date();

  // 依到期日排序（最近到期在前）
  const sorted = [...masterLeases]
    .map(ml => {
      const d    = ml.endDate ? parseISO(ml.endDate) : null;
      const days = d && isValid(d) ? differenceInDays(d, now) : null;
      return { ...ml, days };
    })
    .sort((a, b) => {
      if (a.days === null && b.days === null) return 0;
      if (a.days === null) return 1;
      if (b.days === null) return -1;
      return a.days - b.days;
    });

  const getLandlordName = id => landlords.find(l => l.id === id)?.name || id || '—';
  const getPropertyName = id => {
    const p = properties.find(p => p.id === id);
    return p?.name || id || '—';
  };

  // 計算此主租合約下的轉租租金
  const getSubRentTotal = (mlId) =>
    contracts
      .filter(c => c.masterLeaseId === mlId && (c.status === '生效中' || c.status === '即將到期'))
      .reduce((sum, c) => sum + (Number(c.rentAmount) || 0), 0);

  const canSave = form.propertyId && form.landlordId && form.monthlyRent;

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold" style={{ color: '#e6edf3' }}>📋 主租合約</h2>
          <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>管理您向大房東承租的主租合約（二房東模式）</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
          style={{ background: 'rgba(56,139,253,0.15)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.3)' }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.25)'}
          onMouseLeave={e => e.currentTarget.style.background = 'rgba(56,139,253,0.15)'}
        >
          + 新增主租合約
        </button>
      </div>

      {/* 列表 */}
      {sorted.length === 0 ? (
        <div className="rounded-xl p-10 text-center" style={{ background: '#161b22', border: '1px solid #21262d' }}>
          <p className="text-sm" style={{ color: '#484f58' }}>尚無主租合約，請先新增</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {sorted.map(ml => {
            const expiry     = expiryStyle(ml.days);
            const isExpiring = ml.days !== null && ml.days >= 0 && ml.days <= 30;
            const subRent    = getSubRentTotal(ml.id);
            const profit     = subRent - (Number(ml.monthlyRent) || 0);

            return (
              <div key={ml.id} className="rounded-xl p-5"
                style={{
                  background: '#161b22',
                  border: `1px solid ${isExpiring ? 'rgba(248,81,73,0.4)' : '#21262d'}`,
                  boxShadow: isExpiring ? '0 0 16px rgba(248,81,73,0.08)' : 'none',
                  transition: 'border-color 0.15s'
                }}
                onMouseEnter={e => { if (!isExpiring) e.currentTarget.style.borderColor = '#388bfd44'; }}
                onMouseLeave={e => { if (!isExpiring) e.currentTarget.style.borderColor = '#21262d'; }}>

                <div className="flex flex-wrap items-start justify-between gap-3">
                  {/* 左側資訊 */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-base" style={{ color: '#e6edf3' }}>
                        {getPropertyName(ml.propertyId)}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full"
                        style={{
                          background: ml.status === '生效中' ? 'rgba(46,160,67,0.12)' : 'rgba(139,148,158,0.12)',
                          color:      ml.status === '生效中' ? '#3fb950' : '#8b949e',
                          border:     `1px solid ${ml.status === '生效中' ? 'rgba(46,160,67,0.3)' : '#30363d'}`
                        }}>
                        {ml.status || '生效中'}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: '#8b949e' }}>🏢 大房東：{getLandlordName(ml.landlordId)}</p>
                    <p className="text-xs" style={{ color: '#6e7681' }}>
                      合約期間：{ml.startDate || '—'} ～ {ml.endDate || '—'}
                      {ml.paymentDueDay ? `　繳費日：每月 ${ml.paymentDueDay} 日` : ''}
                    </p>
                  </div>

                  {/* 右側金額 */}
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-lg font-bold" style={{ color: '#f85149' }}>
                      支出 ${Number(ml.monthlyRent || 0).toLocaleString()}/月
                    </span>
                    {subRent > 0 && (
                      <>
                        <span className="text-sm" style={{ color: '#3fb950' }}>
                          收入 ${subRent.toLocaleString()}/月
                        </span>
                        <span className="text-sm font-semibold" style={{ color: profit >= 0 ? '#58a6ff' : '#f85149' }}>
                          淨利 {profit >= 0 ? '+' : ''}${profit.toLocaleString()}/月
                        </span>
                      </>
                    )}
                    <span className="text-xs font-semibold" style={{ color: expiry.color }}>
                      {isExpiring && '⚠ '}{expiry.label}
                    </span>
                  </div>
                </div>

                {/* 押金 & 備注 */}
                {(ml.depositPaid || ml.notes) && (
                  <div className="mt-3 pt-3 flex flex-wrap gap-4" style={{ borderTop: '1px solid #21262d' }}>
                    {ml.depositPaid && (
                      <p className="text-xs" style={{ color: '#6e7681' }}>
                        💰 已支付押金：${Number(ml.depositPaid).toLocaleString()}
                      </p>
                    )}
                    {ml.notes && (
                      <p className="text-xs" style={{ color: '#6e7681' }}>{ml.notes}</p>
                    )}
                  </div>
                )}

                {/* 操作按鈕 */}
                <div className="flex gap-2 mt-4">
                  <button onClick={() => openEdit(ml)}
                    className="px-3 py-1.5 rounded-lg text-xs transition-colors"
                    style={{ background: 'rgba(56,139,253,0.1)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.2)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.2)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'rgba(56,139,253,0.1)'}>
                    編輯
                  </button>
                  <button onClick={() => setDeleteId(ml.id)}
                    className="px-3 py-1.5 rounded-lg text-xs transition-colors"
                    style={{ background: 'rgba(248,81,73,0.08)', color: '#f85149', border: '1px solid rgba(248,81,73,0.2)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(248,81,73,0.18)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'rgba(248,81,73,0.08)'}>
                    刪除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 新增/編輯 Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title={form.id ? '編輯主租合約' : '新增主租合約'}>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label style={S.label}>物件 *</label>
              <select value={form.propertyId} onChange={set('propertyId')} style={S.select}>
                <option value="">請選擇物件</option>
                {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>大房東 *</label>
              <select value={form.landlordId} onChange={set('landlordId')} style={S.select}>
                <option value="">請選擇大房東</option>
                {landlords.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label style={S.label}>月租金 *</label>
              <input value={form.monthlyRent} onChange={set('monthlyRent')} type="number" placeholder="0" style={S.input} />
            </div>
            <div>
              <label style={S.label}>繳費日（每月幾號）</label>
              <input value={form.paymentDueDay} onChange={set('paymentDueDay')} type="number" min="1" max="31" placeholder="5" style={S.input} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label style={S.label}>合約開始日</label>
              <input value={form.startDate} onChange={set('startDate')} type="date" style={S.input} />
            </div>
            <div>
              <label style={S.label}>合約結束日</label>
              <input value={form.endDate} onChange={set('endDate')} type="date" style={S.input} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label style={S.label}>已支付押金</label>
              <input value={form.depositPaid} onChange={set('depositPaid')} type="number" placeholder="0" style={S.input} />
            </div>
            <div>
              <label style={S.label}>狀態</label>
              <select value={form.status} onChange={set('status')} style={S.select}>
                <option value="生效中">生效中</option>
                <option value="到期">到期</option>
              </select>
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
            <button onClick={save} disabled={saving || !canSave}
              className="flex-1 py-2 rounded-lg text-sm font-medium transition-all"
              style={{
                background: saving || !canSave ? '#21262d' : 'rgba(56,139,253,0.2)',
                color:      saving || !canSave ? '#484f58' : '#58a6ff',
                border:     `1px solid ${saving || !canSave ? '#30363d' : 'rgba(56,139,253,0.4)'}`
              }}>
              {saving ? '儲存中...' : '儲存'}
            </button>
          </div>
        </div>
      </Modal>

      {/* 刪除確認 Modal */}
      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="確認刪除">
        <p className="text-sm mb-4" style={{ color: '#8b949e' }}>確定要刪除此主租合約嗎？此操作無法復原。</p>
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

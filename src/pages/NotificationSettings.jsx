import { useState, useEffect } from 'react';
import { v4 as uuid } from 'uuid';
import { readSheet, appendRow, deleteRow } from '../services/sheets';

const SHEET = 'notification_recipients';
const HEADERS = ['id', 'email', 'lineUserId'];

const S = {
  page:  { color: '#e6edf3' },
  card:  { background: '#161b22', border: '1px solid #21262d', borderRadius: '12px', padding: '24px', marginBottom: '20px' },
  label: { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input: {
    width: '100%', padding: '8px 12px', background: '#0d1117',
    border: '1px solid #30363d', borderRadius: '8px',
    color: '#e6edf3', fontSize: '14px', outline: 'none', boxSizing: 'border-box',
  },
  btn: (variant = 'primary') => {
    if (variant === 'primary') return {
      padding: '8px 18px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)',
      border: 'none', borderRadius: '8px', color: '#fff',
      fontSize: '13px', cursor: 'pointer', fontWeight: 600,
    };
    if (variant === 'danger') return {
      padding: '4px 10px', background: 'rgba(248,81,73,0.1)',
      border: '1px solid rgba(248,81,73,0.3)', borderRadius: '6px',
      color: '#f85149', fontSize: '12px', cursor: 'pointer',
    };
    return {};
  },
};

function EmailRow({ item, onDelete, deleting }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 14px', borderBottom: '1px solid #21262d',
    }}>
      <span style={{ fontSize: '14px', color: '#c9d1d9', fontFamily: 'monospace' }}>{item.email}</span>
      <button
        onClick={() => onDelete(item.id)}
        disabled={deleting === item.id}
        style={{ ...S.btn('danger'), opacity: deleting === item.id ? 0.5 : 1 }}
      >
        {deleting === item.id ? '刪除中...' : '✕ 刪除'}
      </button>
    </div>
  );
}

function LineRow({ item, onDelete, deleting }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 14px', borderBottom: '1px solid #21262d',
    }}>
      <span style={{ fontSize: '14px', color: '#c9d1d9', fontFamily: 'monospace' }}>{item.lineUserId}</span>
      <button
        onClick={() => onDelete(item.id)}
        disabled={deleting === item.id}
        style={{ ...S.btn('danger'), opacity: deleting === item.id ? 0.5 : 1 }}
      >
        {deleting === item.id ? '刪除中...' : '✕ 刪除'}
      </button>
    </div>
  );
}

export default function NotificationSettings() {
  const [recipients, setRecipients] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');

  // Email 狀態
  const [newEmail, setNewEmail]     = useState('');
  const [adding, setAdding]         = useState(false);
  const [addError, setAddError]     = useState('');

  // LINE User ID 狀態
  const [newLineId, setNewLineId]   = useState('');
  const [addingLine, setAddingLine] = useState(false);
  const [addLineError, setAddLineError] = useState('');

  const [deleting, setDeleting]     = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await readSheet(SHEET);
      setRecipients(rows);
    } catch (e) {
      setError('載入失敗：' + e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // ── Email 新增
  const handleAdd = async () => {
    const email = newEmail.trim().toLowerCase();
    setAddError('');
    if (!email) { setAddError('請輸入 email'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setAddError('Email 格式不正確'); return; }
    if (recipients.some(r => r.email === email)) { setAddError('此 email 已存在'); return; }

    setAdding(true);
    try {
      const row = { id: uuid(), email, lineUserId: '' };
      await appendRow(SHEET, row);
      setRecipients(prev => [...prev, row]);
      setNewEmail('');
    } catch (e) {
      setAddError('新增失敗：' + e.message);
    } finally {
      setAdding(false);
    }
  };

  // ── LINE User ID 新增
  const handleAddLine = async () => {
    const lineId = newLineId.trim();
    setAddLineError('');
    if (!lineId) { setAddLineError('請輸入 LINE User ID'); return; }
    if (!lineId.startsWith('U') || lineId.length < 10) {
      setAddLineError('LINE User ID 格式不正確（需以 U 開頭，至少 10 碼）');
      return;
    }
    if (recipients.some(r => r.lineUserId === lineId)) {
      setAddLineError('此 LINE User ID 已存在');
      return;
    }

    setAddingLine(true);
    try {
      const row = { id: uuid(), email: '', lineUserId: lineId };
      await appendRow(SHEET, row);
      setRecipients(prev => [...prev, row]);
      setNewLineId('');
    } catch (e) {
      setAddLineError('新增失敗：' + e.message);
    } finally {
      setAddingLine(false);
    }
  };

  // ── 刪除（email / LINE 共用）
  const handleDelete = async (id) => {
    setDeleting(id);
    try {
      await deleteRow(SHEET, id);
      setRecipients(prev => prev.filter(r => r.id !== id));
    } catch (e) {
      setError('刪除失敗：' + e.message);
    } finally {
      setDeleting(null);
    }
  };

  const emailList = recipients.filter(r => r.email && r.email.includes('@'));
  const lineList  = recipients.filter(r => r.lineUserId && r.lineUserId.startsWith('U'));

  return (
    <div style={{ maxWidth: '720px' }}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={S.page}>通知設定</h2>
      </div>

      {error && (
        <div style={{ padding: '10px 14px', background: 'rgba(248,81,73,0.08)', border: '1px solid rgba(248,81,73,0.25)', borderRadius: '8px', color: '#f85149', fontSize: '13px', marginBottom: '16px' }}>
          {error}
        </div>
      )}

      {/* ── Gmail 新增 ── */}
      <div style={S.card}>
        <div className="flex items-center gap-2 mb-4">
          <span style={{ fontSize: '16px' }}>✉</span>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#e6edf3', margin: 0 }}>新增 Gmail 通知收件人</h3>
        </div>
        <p style={{ fontSize: '12px', color: '#6e7681', marginBottom: '14px' }}>
          新增後，系統產生通知時將寄送至以下 email 清單。
        </p>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
          <div style={{ flex: 1 }}>
            <input
              type="email"
              placeholder="example@email.com"
              value={newEmail}
              onChange={e => { setNewEmail(e.target.value); setAddError(''); }}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              style={{ ...S.input, borderColor: addError ? 'rgba(248,81,73,0.5)' : '#30363d' }}
            />
            {addError && <p style={{ fontSize: '11px', color: '#f85149', marginTop: '4px' }}>{addError}</p>}
          </div>
          <button onClick={handleAdd} disabled={adding}
            style={{ ...S.btn('primary'), opacity: adding ? 0.6 : 1, whiteSpace: 'nowrap' }}>
            {adding ? '新增中...' : '+ 新增'}
          </button>
        </div>
      </div>

      {/* ── Gmail 清單 ── */}
      <div style={S.card}>
        <div className="flex items-center gap-2 mb-4">
          <span style={{ fontSize: '16px' }}>◎</span>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#e6edf3', margin: 0 }}>
            Gmail 收件人清單
            {!loading && (
              <span style={{ fontSize: '12px', fontWeight: 400, color: '#6e7681', marginLeft: '8px' }}>
                共 {emailList.length} 位
              </span>
            )}
          </h3>
        </div>
        {loading ? (
          <p style={{ fontSize: '13px', color: '#484f58', padding: '12px 0' }}>載入中...</p>
        ) : emailList.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: '#484f58', fontSize: '13px', background: '#0d1117', borderRadius: '8px', border: '1px solid #21262d' }}>
            尚無收件人，請在上方新增 email。
          </div>
        ) : (
          <div style={{ border: '1px solid #21262d', borderRadius: '8px', overflow: 'hidden' }}>
            {emailList.map((item, i) => (
              <div key={item.id} style={{ background: i % 2 === 0 ? '#161b22' : '#0d1117' }}>
                <EmailRow item={item} onDelete={handleDelete} deleting={deleting} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── LINE 新增 ── */}
      <div style={S.card}>
        <div className="flex items-center gap-2 mb-4">
          <span style={{ fontSize: '16px' }}>💬</span>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#e6edf3', margin: 0 }}>新增 LINE 通知對象</h3>
        </div>
        <p style={{ fontSize: '12px', color: '#6e7681', marginBottom: '14px' }}>
          填入 LINE User ID（格式：<span style={{ fontFamily: 'monospace', color: '#8b949e' }}>Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx</span>），系統將同步推播至 LINE。
        </p>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
          <div style={{ flex: 1 }}>
            <input
              type="text"
              placeholder="U30b437b90511642acc64286e51e8f3b6"
              value={newLineId}
              onChange={e => { setNewLineId(e.target.value); setAddLineError(''); }}
              onKeyDown={e => e.key === 'Enter' && handleAddLine()}
              style={{ ...S.input, borderColor: addLineError ? 'rgba(248,81,73,0.5)' : '#30363d' }}
            />
            {addLineError && <p style={{ fontSize: '11px', color: '#f85149', marginTop: '4px' }}>{addLineError}</p>}
          </div>
          <button onClick={handleAddLine} disabled={addingLine}
            style={{ ...S.btn('primary'), opacity: addingLine ? 0.6 : 1, whiteSpace: 'nowrap' }}>
            {addingLine ? '新增中...' : '+ 新增'}
          </button>
        </div>
      </div>

      {/* ── LINE 清單 ── */}
      <div style={S.card}>
        <div className="flex items-center gap-2 mb-4">
          <span style={{ fontSize: '16px' }}>◎</span>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#e6edf3', margin: 0 }}>
            LINE 通知清單
            {!loading && (
              <span style={{ fontSize: '12px', fontWeight: 400, color: '#6e7681', marginLeft: '8px' }}>
                共 {lineList.length} 位
              </span>
            )}
          </h3>
        </div>
        {loading ? (
          <p style={{ fontSize: '13px', color: '#484f58', padding: '12px 0' }}>載入中...</p>
        ) : lineList.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: '#484f58', fontSize: '13px', background: '#0d1117', borderRadius: '8px', border: '1px solid #21262d' }}>
            尚無 LINE 通知對象，請在上方新增 LINE User ID。
          </div>
        ) : (
          <div style={{ border: '1px solid #21262d', borderRadius: '8px', overflow: 'hidden' }}>
            {lineList.map((item, i) => (
              <div key={item.id} style={{ background: i % 2 === 0 ? '#161b22' : '#0d1117' }}>
                <LineRow item={item} onDelete={handleDelete} deleting={deleting} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

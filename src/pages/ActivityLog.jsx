import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';

const ACTION_COLORS = {
  CREATE: { label: '新增', bg: 'rgba(46,160,67,0.15)',  color: '#3fb950', border: 'rgba(46,160,67,0.3)'  },
  UPDATE: { label: '修改', bg: 'rgba(56,139,253,0.15)', color: '#58a6ff', border: 'rgba(56,139,253,0.3)' },
  DELETE: { label: '刪除', bg: 'rgba(248,81,73,0.15)',  color: '#f85149', border: 'rgba(248,81,73,0.3)'  },
};

function formatTime(iso) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    return d.toLocaleString('zh-TW', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
  } catch { return iso; }
}

function ChangedFieldsDetail({ raw }) {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    const keys = Object.keys(obj);
    if (keys.length === 0) return null;
    return (
      <div className="mt-3 space-y-1.5">
        {keys.map(key => (
          <div key={key} className="flex flex-wrap gap-1 items-center text-xs">
            <span style={{ color: '#8b949e', fontWeight: 500 }}>{key}：</span>
            <span style={{ color: '#f85149', textDecoration: 'line-through' }}>{String(obj[key].before) || '(空)'}</span>
            <span style={{ color: '#484f58' }}>→</span>
            <span style={{ color: '#3fb950' }}>{String(obj[key].after) || '(空)'}</span>
          </div>
        ))}
      </div>
    );
  } catch {
    return <p style={{ fontSize: '11px', color: '#484f58', marginTop: '4px' }}>{raw}</p>;
  }
}

export default function ActivityLog() {
  const { data, loadSheet, SHEETS } = useApp();
  const [filterAction, setFilterAction] = useState('ALL');
  const [filterTable,  setFilterTable]  = useState('ALL');
  const [search,       setSearch]       = useState('');
  const [expanded,     setExpanded]     = useState(null);
  const [sortDir,      setSortDir]      = useState('desc'); // newest first

  useEffect(() => { loadSheet(SHEETS.ACTIVITY_LOG); }, []);

  const logs = [...(data.activity_log || [])].sort((a, b) => {
    const cmp = (a.timestamp || '').localeCompare(b.timestamp || '');
    return sortDir === 'desc' ? -cmp : cmp;
  });

  const tableOptions = [...new Set(logs.map(l => l.table))].filter(Boolean);

  const filtered = logs.filter(l => {
    if (filterAction !== 'ALL' && l.action !== filterAction) return false;
    if (filterTable  !== 'ALL' && l.table  !== filterTable)  return false;
    if (search && !l.summary?.includes(search) && !l.userEmail?.includes(search)) return false;
    return true;
  });

  const toggleExpand = (id) => setExpanded(prev => prev === id ? null : id);

  const filterBtnStyle = (active) => ({
    padding: '7px 14px', fontSize: '12px', borderRadius: '8px', cursor: 'pointer',
    border: `1px solid ${active ? '#388bfd' : '#30363d'}`,
    background: active ? 'rgba(56,139,253,0.15)' : '#21262d',
    color: active ? '#58a6ff' : '#6e7681',
    transition: 'all 0.15s'
  });

  const inputStyle = {
    background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px',
    padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none'
  };

  const selectStyle = {
    background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px',
    padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none'
  };

  // Stats
  const stats = { CREATE: 0, UPDATE: 0, DELETE: 0 };
  logs.forEach(l => { if (stats[l.action] !== undefined) stats[l.action]++; });

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold" style={{ color: '#e6edf3' }}>操作記錄 LOG</h2>
          <p style={{ fontSize: '12px', color: '#484f58', marginTop: '2px' }}>追蹤所有資料庫的新增、修改、刪除操作</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setSortDir(d => d === 'desc' ? 'asc' : 'desc')}
            style={{ ...filterBtnStyle(false), color: '#8b949e' }}>
            {sortDir === 'desc' ? '↓ 最新優先' : '↑ 最舊優先'}
          </button>
          <button onClick={() => loadSheet(SHEETS.ACTIVITY_LOG)}
            style={{ ...filterBtnStyle(false), color: '#8b949e' }}>
            ↺ 重新整理
          </button>
        </div>
      </div>

      {/* 統計卡片 */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        {Object.entries(ACTION_COLORS).map(([action, sc]) => (
          <div key={action} className="rounded-xl p-4" style={{ background: '#161b22', border: `1px solid ${stats[action] > 0 ? sc.border : '#21262d'}` }}>
            <p style={{ fontSize: '24px', fontWeight: 700, color: sc.color }}>{stats[action]}</p>
            <p style={{ fontSize: '11px', color: '#6e7681', marginTop: '2px' }}>{sc.label}操作</p>
          </div>
        ))}
      </div>

      {/* 篩選列 */}
      <div className="flex flex-wrap gap-3 mb-5 items-center">
        <input
          type="text" placeholder="搜尋摘要、使用者..."
          value={search} onChange={e => setSearch(e.target.value)}
          style={{ ...inputStyle, width: 220 }}
        />
        <div className="flex gap-2">
          {[['ALL','全部'], ['CREATE','新增'], ['UPDATE','修改'], ['DELETE','刪除']].map(([v, label]) => (
            <button key={v} onClick={() => setFilterAction(v)} style={filterBtnStyle(filterAction === v)}>{label}</button>
          ))}
        </div>
        <select value={filterTable} onChange={e => setFilterTable(e.target.value)} style={selectStyle}>
          <option value="ALL">全部資料表</option>
          {tableOptions.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <span style={{ fontSize: '12px', color: '#484f58', marginLeft: 'auto' }}>共 {filtered.length} 筆</span>
      </div>

      {/* Log 列表 */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '64px', color: '#484f58' }}>尚無操作記錄</div>
        ) : filtered.map(log => {
          const sc      = ACTION_COLORS[log.action] || { label: log.action, bg: 'rgba(139,148,158,0.1)', color: '#6e7681', border: '#21262d' };
          const isOpen  = expanded === log.id;
          const hasDetail = log.changedFields && log.changedFields.length > 0;

          return (
            <div key={log.id} className="rounded-xl px-5 py-4 transition-all"
              style={{
                background: '#161b22',
                border: `1px solid ${isOpen ? sc.border : '#21262d'}`,
                boxShadow: isOpen ? `0 0 16px ${sc.color}18` : 'none'
              }}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  {/* 操作類型標籤 */}
                  <span className="shrink-0 inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold"
                    style={{ background: sc.bg, color: sc.color, border: `1px solid ${sc.border}` }}>
                    {sc.label}
                  </span>
                  {/* 摘要 */}
                  <div className="min-w-0">
                    <p style={{ fontSize: '13px', color: '#e6edf3', fontWeight: 500, lineHeight: 1.4 }}>{log.summary}</p>
                    <p style={{ fontSize: '11px', color: '#484f58', marginTop: '3px' }}>
                      {formatTime(log.timestamp)}
                      {log.userEmail && <span style={{ marginLeft: '8px', color: '#6e7681' }}>✉ {log.userEmail}</span>}
                    </p>
                    {isOpen && <ChangedFieldsDetail raw={log.changedFields} />}
                  </div>
                </div>
                {/* 展開按鈕 */}
                {hasDetail && (
                  <button onClick={() => toggleExpand(log.id)}
                    style={{ flexShrink: 0, fontSize: '12px', color: sc.color, background: 'none', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    {isOpen ? '▲ 收起' : '▼ 查看變更'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

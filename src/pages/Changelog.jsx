import { useState } from 'react';
import { CHANGELOG, CURRENT_VERSION } from '../data/changelog.js';

const TYPE_CONFIG = {
  add:     { label: '新增', color: '#3fb950', bg: 'rgba(63,185,80,0.12)',  border: 'rgba(63,185,80,0.3)',  icon: '＋' },
  improve: { label: '優化', color: '#58a6ff', bg: 'rgba(88,166,255,0.12)', border: 'rgba(88,166,255,0.3)', icon: '↑' },
  fix:     { label: '修正', color: '#f0883e', bg: 'rgba(240,136,62,0.12)', border: 'rgba(240,136,62,0.3)', icon: '✓' },
  remove:  { label: '移除', color: '#6e7681', bg: 'rgba(110,118,129,0.1)', border: 'rgba(110,118,129,0.25)', icon: '−' },
};

const S = {
  page:    { color: '#e6edf3' },
  card:    { background: '#161b22', border: '1px solid #21262d', borderRadius: '12px', padding: '20px 24px', marginBottom: '16px' },
  version: { fontSize: '18px', fontWeight: 700, color: '#e6edf3', letterSpacing: '-0.01em' },
  date:    { fontSize: '12px', color: '#484f58', marginLeft: '10px' },
  title:   { fontSize: '13px', fontWeight: 500, color: '#8b949e', marginTop: '2px' },
  divider: { borderTop: '1px solid #21262d', margin: '14px 0' },
  item:    { display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '8px', fontSize: '13px', color: '#c9d1d9', lineHeight: 1.6 },
};

function TypeBadge({ type }) {
  const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.add;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '3px',
      flexShrink: 0, padding: '1px 7px', borderRadius: '10px', fontSize: '11px', fontWeight: 600,
      color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}`,
    }}>
      {cfg.icon} {cfg.label}
    </span>
  );
}

export default function Changelog() {
  const [filterType, setFilterType] = useState('');
  const [searchQ,    setSearchQ]    = useState('');

  const filtered = CHANGELOG.map(v => ({
    ...v,
    items: v.items.filter(item => {
      if (filterType && item.type !== filterType) return false;
      if (searchQ && !item.text.toLowerCase().includes(searchQ.toLowerCase())) return false;
      return true;
    }),
  })).filter(v => v.items.length > 0 || (!filterType && !searchQ));

  const totalItems = CHANGELOG.reduce((s, v) => s + v.items.length, 0);

  return (
    <div>
      {/* 頁首 */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-bold" style={S.page}>版本更新記錄</h2>
          <p className="text-xs mt-1" style={{ color: '#484f58' }}>
            目前版本 <span style={{ color: '#58a6ff', fontWeight: 600 }}>v{CURRENT_VERSION}</span>
            　共 {CHANGELOG.length} 個版本・{totalItems} 項功能變更
          </p>
        </div>
        {/* 篩選列 */}
        <div className="flex flex-wrap gap-2 items-center">
          <input
            placeholder="搜尋功能..."
            value={searchQ}
            onChange={e => setSearchQ(e.target.value)}
            style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '7px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none', width: '160px' }}
          />
          {['', 'add', 'improve', 'fix', 'remove'].map(t => {
            const cfg = t ? TYPE_CONFIG[t] : null;
            const isActive = filterType === t;
            return (
              <button key={t} onClick={() => setFilterType(t)}
                style={{
                  padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 500, cursor: 'pointer', transition: 'all 0.15s',
                  background: isActive ? (cfg ? cfg.bg : 'rgba(88,166,255,0.15)') : '#161b22',
                  border: `1px solid ${isActive ? (cfg ? cfg.border : 'rgba(88,166,255,0.4)') : '#30363d'}`,
                  color: isActive ? (cfg ? cfg.color : '#58a6ff') : '#6e7681',
                }}>
                {t ? `${TYPE_CONFIG[t].icon} ${TYPE_CONFIG[t].label}` : '全部'}
              </button>
            );
          })}
        </div>
      </div>

      {/* 統計 bar */}
      <div className="flex flex-wrap gap-3 mb-6">
        {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
          const count = CHANGELOG.flatMap(v => v.items).filter(i => i.type === type).length;
          return (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 14px', background: '#161b22', border: '1px solid #21262d', borderRadius: '10px' }}>
              <span style={{ fontSize: '18px', fontWeight: 700, color: cfg.color }}>{count}</span>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: cfg.color }}>{cfg.label}</div>
                <div style={{ fontSize: '10px', color: '#484f58' }}>功能項目</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 版本列表 */}
      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: '#484f58', fontSize: '14px' }}>
          沒有符合條件的記錄
        </div>
      ) : (
        filtered.map((v, vi) => (
          <div key={v.version} style={{
            ...S.card,
            borderLeft: vi === 0 ? '3px solid #388bfd' : '3px solid #21262d',
          }}>
            {/* 版本標頭 */}
            <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '6px' }}>
              <span style={S.version}>v{v.version}</span>
              {vi === 0 && (
                <span style={{ fontSize: '10px', fontWeight: 600, padding: '1px 7px', borderRadius: '10px', color: '#388bfd', background: 'rgba(56,139,253,0.15)', border: '1px solid rgba(56,139,253,0.3)' }}>
                  最新版本
                </span>
              )}
              <span style={S.date}>{v.date}</span>
            </div>
            <div style={S.title}>{v.title}</div>
            <div style={S.divider} />

            {/* 功能項目 */}
            {v.items.map((item, ii) => (
              <div key={ii} style={S.item}>
                <TypeBadge type={item.type} />
                <span>{item.text}</span>
              </div>
            ))}

            {/* 版本小計 */}
            <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
                const count = v.items.filter(i => i.type === type).length;
                if (!count) return null;
                return (
                  <span key={type} style={{ fontSize: '11px', color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: '8px', padding: '1px 8px' }}>
                    {cfg.label} {count}
                  </span>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

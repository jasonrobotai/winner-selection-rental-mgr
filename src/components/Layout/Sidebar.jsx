import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CURRENT_VERSION } from '../../data/changelog.js';

const NAV_GROUPS = [
  { type: 'item',  to: '/',           label: '儀表板',   icon: '◈' },
  { type: 'group', label: '基本資料' },
  { type: 'item',  to: '/properties', label: '物件管理',  icon: '⬡' },
  { type: 'item',  to: '/tenants',    label: '房客管理',  icon: '◎' },
  { type: 'item',  to: '/landlords',  label: '房東管理',  icon: '🏢' },
  { type: 'item',  to: '/contracts',  label: '合約管理',  icon: '◻' },
  { type: 'group', label: '財務與維護' },
  { type: 'item',  to: '/financial',  label: '財務管理',  icon: '◆' },
  { type: 'item',  to: '/maintenance',label: '維護管理',  icon: '◉' },
  { type: 'item',  to: '/activity-log', label: '操作記錄', icon: '≡' },
];

const NAV_BOTTOM = [
  { to: '/settings',       label: '系統設定',  icon: '⚙' },
  { to: '/notifications',  label: '通知設定',  icon: '✉' },
  { to: '/changelog',      label: '版本記錄',  icon: '◷' },
];

export default function Sidebar({ open, onClose }) {
  const { user, signOut } = useAuth();

  return (
    <aside
      style={{
        width: '240px',
        background: 'linear-gradient(180deg, #0d1117 0%, #161b22 100%)',
        borderRight: '1px solid #21262d',
        position: 'fixed',
        left: 0,
        top: 0,
        height: '100%',
        zIndex: 30,
        display: 'flex',
        flexDirection: 'column',
        // 手機：open=false 時滑到左側隱藏；桌面透過 media query 強制顯示
        transform: open ? 'translateX(0)' : 'translateX(-100%)',
        transition: 'transform 0.25s ease',
      }}
      // 桌面版：強制顯示（覆蓋 transform）
      className="sidebar-desktop"
    >
      <style>{`
        @media (min-width: 768px) {
          .sidebar-desktop { transform: translateX(0) !important; }
        }
      `}</style>

      {/* Logo 區 */}
      <div style={{ borderBottom: '1px solid #21262d', padding: '0' }}>
        {/* 頂部橘色光暈裝飾條 */}
        <div style={{
          height: '2px',
          background: 'linear-gradient(90deg, transparent, #f26522 30%, #e8431a 60%, transparent)',
        }} />

        <div style={{ padding: '14px 16px 12px' }}>
          <div className="flex items-center justify-between gap-2">
            {/* 透明底 logo，直接放在深色背景上 */}
            <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
              {/* 橘色圖示背後的微光暈 */}
              <div style={{
                position: 'absolute',
                top: '50%', left: '24px',
                transform: 'translateY(-50%)',
                width: '44px', height: '44px',
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(242,101,34,0.18) 0%, transparent 70%)',
                pointerEvents: 'none',
              }} />
              <img
                src="/logo_dark.png"
                alt="贏家甄選"
                style={{ height: '52px', width: '100%', objectFit: 'contain', display: 'block', position: 'relative' }}
              />
            </div>
            <button
              onClick={onClose}
              style={{ color: '#6e7681', background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}
              className="md:hidden"
            >
              ✕
            </button>
          </div>

          {/* 系統名稱標籤 */}
          <div style={{
            marginTop: '8px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, rgba(242,101,34,0.4), transparent)' }} />
            <span style={{ fontSize: '10px', color: '#6e7681', letterSpacing: '0.08em', fontWeight: 600, whiteSpace: 'nowrap' }}>
              不動產管理系統
            </span>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, transparent, rgba(242,101,34,0.4))' }} />
          </div>
        </div>
      </div>

      {/* 導覽 */}
      <nav className="flex-1 py-4 overflow-y-auto">
        {NAV_GROUPS.map((item, idx) => {
          if (item.type === 'group') {
            return (
              <div key={`group-${idx}`} style={{ margin: '10px 16px 4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '10px', color: '#484f58', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{item.label}</span>
                <div style={{ flex: 1, height: '1px', background: '#21262d' }} />
              </div>
            );
          }
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onClose}
              className={({ isActive }) => [
                'flex items-center gap-3 mx-3 px-3 py-2.5 rounded-lg text-sm transition-all mb-0.5',
                isActive ? 'font-semibold' : 'hover:bg-white/5'
              ].join(' ')}
              style={({ isActive }) => isActive
                ? { background: 'rgba(56,139,253,0.15)', color: '#58a6ff', boxShadow: 'inset 2px 0 0 #388bfd' }
                : { color: '#6e7681' }
              }
            >
              <span className="text-base w-5 text-center font-mono">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {/* 分隔線 */}
        <div style={{ margin: '8px 16px', borderTop: '1px solid #21262d' }} />

        {/* 版本記錄 */}
        {NAV_BOTTOM.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onClose}
            className={({ isActive }) => [
              'flex items-center gap-3 mx-3 px-3 py-2.5 rounded-lg text-sm transition-all mb-0.5',
              isActive ? 'font-semibold' : 'hover:bg-white/5'
            ].join(' ')}
            style={({ isActive }) => isActive
              ? { background: 'rgba(56,139,253,0.15)', color: '#58a6ff', boxShadow: 'inset 2px 0 0 #388bfd' }
              : { color: '#6e7681' }
            }
          >
            <span className="text-base w-5 text-center font-mono">{icon}</span>
            <span>{label}</span>
            <span style={{ marginLeft: 'auto', fontSize: '10px', color: '#388bfd', background: 'rgba(56,139,253,0.12)', border: '1px solid rgba(56,139,253,0.25)', borderRadius: '8px', padding: '1px 6px' }}>
              v{CURRENT_VERSION}
            </span>
          </NavLink>
        ))}
      </nav>

      {/* 使用者區 */}
      <div className="px-4 py-4" style={{ borderTop: '1px solid #21262d' }}>
        {user && (
          <div className="flex items-center gap-3 px-2 py-2 mb-2 rounded-lg" style={{ background: '#1c2128' }}>
            {user.picture
              ? <img src={user.picture} alt={user.name} className="w-8 h-8 rounded-full flex-shrink-0" />
              : <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
                  style={{ background: '#1f6feb', color: '#fff' }}>
                  {user.name?.[0] || 'U'}
                </div>
            }
            <div className="min-w-0">
              <p className="text-xs font-medium truncate" style={{ color: '#c9d1d9' }}>{user.name}</p>
              <p className="text-xs truncate" style={{ color: '#484f58' }}>{user.email}</p>
            </div>
          </div>
        )}
        <button
          onClick={signOut}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-colors"
          style={{ color: '#6e7681' }}
          onMouseEnter={e => { e.currentTarget.style.color = '#f85149'; e.currentTarget.style.background = 'rgba(248,81,73,0.1)'; }}
          onMouseLeave={e => { e.currentTarget.style.color = '#6e7681'; e.currentTarget.style.background = 'transparent'; }}
        >
          ⏻ 登出
        </button>
      </div>
    </aside>
  );
}

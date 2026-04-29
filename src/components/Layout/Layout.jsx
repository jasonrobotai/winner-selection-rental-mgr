import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useApp } from '../../context/AppContext';

function ErrorBanner() {
  const { error, clearError } = useApp();
  const navigate = useNavigate();
  if (!error) return null;

  const isNotFound = error === 'SPREADSHEET_NOT_FOUND';

  return (
    <div style={{
      background: isNotFound ? 'rgba(210,90,40,0.12)' : 'rgba(248,81,73,0.1)',
      border: `1px solid ${isNotFound ? 'rgba(210,90,40,0.4)' : 'rgba(248,81,73,0.3)'}`,
      borderRadius: '8px', padding: '12px 16px', margin: '0 0 16px 0',
      display: 'flex', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap'
    }}>
      <span style={{ fontSize: '16px' }}>{isNotFound ? '⚠️' : '❌'}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        {isNotFound ? (
          <>
            <p style={{ fontSize: '13px', fontWeight: 600, color: '#e3b341', margin: '0 0 4px 0' }}>
              找不到試算表
            </p>
            <p style={{ fontSize: '12px', color: '#8b949e', margin: 0 }}>
              Drive API 無法找到資料試算表，且 localStorage 中沒有已儲存的 ID。
              請前往「設定」頁面手動輸入試算表 ID。
            </p>
          </>
        ) : (
          <p style={{ fontSize: '13px', color: '#f85149', margin: 0 }}>{error}</p>
        )}
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        {isNotFound && (
          <button
            onClick={() => { clearError(); navigate('/settings'); }}
            style={{ padding: '5px 12px', background: 'rgba(210,90,40,0.2)', border: '1px solid rgba(210,90,40,0.4)', borderRadius: '6px', color: '#e3b341', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            前往設定
          </button>
        )}
        <button
          onClick={clearError}
          style={{ background: 'none', border: 'none', color: '#6e7681', fontSize: '16px', cursor: 'pointer', padding: '0 4px', lineHeight: 1 }}>
          ×
        </button>
      </div>
    </div>
  );
}

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen" style={{ background: '#0d1117' }}>
      {/* 手機版半透明遮罩 */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 md:hidden"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* 主內容 */}
      <main className="flex-1 overflow-y-auto md:ml-60">

        {/* 手機版頂部 header（漢堡選單） */}
        <div
          className="flex items-center gap-3 px-4 py-3 sticky top-0 z-10 md:hidden"
          style={{ background: '#0d1117', borderBottom: '1px solid #21262d' }}
        >
          <button
            onClick={() => setSidebarOpen(true)}
            style={{ color: '#8b949e', background: 'none', border: 'none', fontSize: '22px', cursor: 'pointer', lineHeight: 1, padding: '0 4px' }}
          >
            ☰
          </button>
          <span className="text-sm font-bold" style={{ color: '#e6edf3' }}>贏家甄選不動產管理系統</span>
        </div>

        {/* 頁面內容：手機 p-4，桌面 p-8 */}
        <div className="p-4 md:p-8 max-w-7xl mx-auto">
          <ErrorBanner />
          {children}
        </div>
      </main>
    </div>
  );
}

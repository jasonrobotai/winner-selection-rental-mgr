import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { signIn, loading } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #0a0e1a 0%, #0d1117 50%, #0a0f1e 100%)' }}>

      <style>{`
        @keyframes orb1 {
          0%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0.5; }
          50%       { transform: translate(-50%, -50%) scale(1.15); opacity: 0.7; }
        }
        @keyframes orb2 {
          0%, 100% { transform: translate(-50%, -50%) scale(1.1); opacity: 0.3; }
          50%       { transform: translate(-50%, -50%) scale(0.9); opacity: 0.5; }
        }
        @keyframes orb3 {
          0%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0.25; }
          60%       { transform: translate(-50%, -50%) scale(1.2); opacity: 0.4; }
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes shimmer {
          0%   { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        .login-card   { animation: fadeUp 0.7s cubic-bezier(0.22,1,0.36,1) both; }
        .shimmer-line { animation: shimmer 3s linear infinite; }
      `}</style>

      {/* 背景：細網格 */}
      <div className="absolute inset-0"
        style={{
          backgroundImage: 'linear-gradient(rgba(56,139,253,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(56,139,253,0.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px'
        }} />

      {/* 光暈 1 — 藍，左上 */}
      <div className="absolute pointer-events-none"
        style={{ top: '20%', left: '25%', width: '600px', height: '600px',
          borderRadius: '50%', filter: 'blur(120px)',
          background: 'radial-gradient(circle, rgba(56,139,253,0.18) 0%, transparent 70%)',
          animation: 'orb1 8s ease-in-out infinite' }} />

      {/* 光暈 2 — 紫，右下 */}
      <div className="absolute pointer-events-none"
        style={{ bottom: '15%', right: '20%', width: '500px', height: '500px',
          borderRadius: '50%', filter: 'blur(100px)',
          background: 'radial-gradient(circle, rgba(139,92,246,0.14) 0%, transparent 70%)',
          animation: 'orb2 10s ease-in-out infinite' }} />

      {/* 光暈 3 — 金，中央偏右 */}
      <div className="absolute pointer-events-none"
        style={{ top: '40%', right: '30%', width: '350px', height: '350px',
          borderRadius: '50%', filter: 'blur(90px)',
          background: 'radial-gradient(circle, rgba(210,153,34,0.10) 0%, transparent 70%)',
          animation: 'orb3 12s ease-in-out infinite' }} />

      {/* 卡片 */}
      <div className="login-card relative w-full mx-4 flex flex-col overflow-hidden"
        style={{
          maxWidth: '400px',
          borderRadius: '24px',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '0 40px 100px rgba(0,0,0,0.8), 0 0 0 1px rgba(56,139,253,0.08), inset 0 1px 0 rgba(255,255,255,0.06)',
          background: 'rgba(15,20,30,0.85)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}>

        {/* 頂部漸層色帶 */}
        <div style={{
          height: '3px',
          background: 'linear-gradient(90deg, transparent, #1f6feb 25%, #388bfd 50%, #8b5cf6 75%, transparent)',
          backgroundSize: '200% auto',
        }} className="shimmer-line" />

        {/* Logo 區域 — 白底卡 */}
        <div className="flex flex-col items-center pt-10 pb-8 px-10"
          style={{
            background: 'linear-gradient(180deg, rgba(255,255,255,0.97) 0%, rgba(245,247,250,0.95) 100%)',
            borderBottom: '1px solid rgba(0,0,0,0.08)',
          }}>
          <img
            src="/logo.png"
            alt="贏家甄選"
            style={{ width: '220px', height: 'auto', objectFit: 'contain', display: 'block' }}
          />
        </div>

        {/* 下半深色區域 */}
        <div className="flex flex-col items-center px-8 pt-8 pb-9">

          {/* 標題文字 */}
          <div className="text-center mb-7">
            <h1 style={{
              fontSize: '18px', fontWeight: 700, letterSpacing: '0.06em',
              color: '#e6edf3', marginBottom: '6px',
            }}>贏家甄選不動產管理系統</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
              <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, transparent, rgba(56,139,253,0.3))' }} />
              <span style={{ fontSize: '11px', color: '#484f58', letterSpacing: '0.12em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                Asset Management
              </span>
              <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, rgba(56,139,253,0.3), transparent)' }} />
            </div>
          </div>

          {/* Google 登入按鈕 */}
          <button
            onClick={signIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 py-3 px-5 rounded-xl text-sm font-medium disabled:opacity-40"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#c9d1d9',
              cursor: loading ? 'default' : 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={e => {
              if (!loading) {
                e.currentTarget.style.background = 'rgba(56,139,253,0.15)';
                e.currentTarget.style.borderColor = 'rgba(56,139,253,0.5)';
                e.currentTarget.style.color = '#79c0ff';
                e.currentTarget.style.boxShadow = '0 0 20px rgba(56,139,253,0.15)';
              }
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
              e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)';
              e.currentTarget.style.color = '#c9d1d9';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            {loading ? '載入中...' : '使用 Google 帳號登入'}
          </button>

          {/* 底部說明 */}
          <p style={{ fontSize: '11px', color: '#30363d', marginTop: '20px', letterSpacing: '0.03em' }}>
            資料安全儲存於您的 Google Drive
          </p>
        </div>
      </div>
    </div>
  );
}

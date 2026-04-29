import { useEffect } from 'react';

export default function Modal({ open = true, title, onClose, children, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  const sizeClass = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' }[size];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)' }} onClick={onClose} />
      <div className={`relative w-full ${sizeClass} max-h-[90vh] flex flex-col rounded-xl`}
        style={{ background: '#161b22', border: '1px solid #30363d', boxShadow: '0 30px 80px rgba(0,0,0,0.7), 0 0 0 1px rgba(56,139,253,0.08)' }}>
        <div className="flex items-center justify-between px-6 py-4 flex-shrink-0"
          style={{ borderBottom: '1px solid #21262d' }}>
          <h2 className="text-base font-semibold" style={{ color: '#e6edf3' }}>{title}</h2>
          <button onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md text-xl leading-none transition-all"
            style={{ color: '#6e7681' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#e6edf3'; e.currentTarget.style.background = '#30363d'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#6e7681'; e.currentTarget.style.background = 'transparent'; }}
          >×</button>
        </div>
        <div className="overflow-y-auto flex-1 px-6 py-5">
          {children}
        </div>
      </div>
    </div>
  );
}

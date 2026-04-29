const VARIANTS = {
  green:  { bg: 'rgba(46,160,67,0.15)',  color: '#3fb950', border: 'rgba(46,160,67,0.3)'  },
  red:    { bg: 'rgba(248,81,73,0.15)',  color: '#f85149', border: 'rgba(248,81,73,0.3)'  },
  yellow: { bg: 'rgba(210,153,34,0.15)', color: '#e3b341', border: 'rgba(210,153,34,0.3)' },
  blue:   { bg: 'rgba(56,139,253,0.15)', color: '#58a6ff', border: 'rgba(56,139,253,0.3)' },
  gray:   { bg: 'rgba(139,148,158,0.1)', color: '#8b949e', border: 'rgba(139,148,158,0.2)'},
  indigo: { bg: 'rgba(88,166,255,0.12)', color: '#79c0ff', border: 'rgba(88,166,255,0.25)'},
};

export default function Badge({ label, variant = 'gray' }) {
  const s = VARIANTS[variant] || VARIANTS.gray;
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium"
      style={{ background: s.bg, color: s.color, border: `1px solid ${s.border}` }}>
      {label}
    </span>
  );
}

export function contractStatusBadge(status) {
  const map = {
    '生效中':  { label: '生效中',  variant: 'green'  },
    '即將到期':{ label: '即將到期',variant: 'yellow' },
    '已到期':  { label: '已到期',  variant: 'red'    },
    '已終止':  { label: '已終止',  variant: 'gray'   },
    '提前解約':{ label: '提前解約',variant: 'indigo' },
  };
  const v = map[status] || { label: status, variant: 'gray' };
  return <Badge {...v} />;
}

export function paymentStatusBadge(status) {
  const map = {
    '已繳':   { label: '已繳',   variant: 'green'  },
    '未繳':   { label: '未繳',   variant: 'red'    },
    '逾期':   { label: '逾期',   variant: 'red'    },
    '部分繳納':{ label: '部分繳', variant: 'yellow' }
  };
  const v = map[status] || { label: status, variant: 'gray' };
  return <Badge {...v} />;
}

export function maintenanceStatusBadge(status) {
  const map = {
    '待處理': { label: '待處理', variant: 'yellow' },
    '處理中': { label: '處理中', variant: 'blue'   },
    '已完成': { label: '已完成', variant: 'green'  },
    '取消':   { label: '取消',   variant: 'gray'   }
  };
  const v = map[status] || { label: status, variant: 'gray' };
  return <Badge {...v} />;
}

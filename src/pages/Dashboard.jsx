import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { differenceInDays, differenceInMonths, parseISO, isValid, format } from 'date-fns';

function StatCard({ title, value, sub, accent, icon, onClick }) {
  return (
    <div onClick={onClick} className="rounded-xl p-5 cursor-pointer transition-all group"
      style={{ background: '#161b22', border: '1px solid #21262d' }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = accent; e.currentTarget.style.boxShadow = `0 0 20px ${accent}22`; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = '#21262d'; e.currentTarget.style.boxShadow = 'none'; }}
    >
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs uppercase tracking-wider" style={{ color: '#6e7681' }}>{title}</p>
        <span className="text-lg" style={{ color: accent }}>{icon}</span>
      </div>
      <p className="text-3xl font-bold mb-1" style={{ color: '#e6edf3' }}>{value}</p>
      {sub && <p className="text-xs" style={{ color: '#6e7681' }}>{sub}</p>}
    </div>
  );
}

function MiniPie({ pct, color }) {
  const r = 9, cx = 12, cy = 12;
  const circ = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(100, pct)) / 100) * circ;
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#21262d" strokeWidth="3" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth="3"
        strokeDasharray={`${filled} ${circ}`}
        strokeLinecap="round"
        transform="rotate(-90 12 12)" />
    </svg>
  );
}

function countdownStyle(days) {
  if (days < 0)   return { color: '#6e7681', barColor: '#30363d',  label: '已到期' };
  if (days <= 7)  return { color: '#f85149', barColor: '#f85149',  label: `還剩 ${days} 天` };
  if (days <= 30) return { color: '#e3b341', barColor: '#e3b341',  label: `還剩 ${days} 天` };
  if (days <= 60) return { color: '#d29922', barColor: '#d29922',  label: `還剩 ${days} 天` };
  return           { color: '#3fb950', barColor: '#238636',         label: `還剩 ${days} 天` };
}

function fmtAmt(n) {
  if (n === 0) return '0';
  if (n >= 10000) return `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}萬`;
  if (n >= 1000)  return `${(n / 1000).toFixed(0)}K`;
  return `${n}`;
}

function BarChart({ data, keys, colors, labels }) {
  const [hovered, setHovered] = useState(null);
  const W = 580, H = 190, pL = 54, pR = 10, pT = 14, pB = 30;
  const cW = W - pL - pR, cH = H - pT - pB;
  const maxVal = Math.max(...data.flatMap(d => keys.map(k => Number(d[k]) || 0)), 1);
  const mag = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil(maxVal / mag) * mag;
  const TICKS = 4;
  const groupW = cW / data.length;
  const bW = Math.min(groupW * 0.26, 14);
  const toY = v => pT + cH - (v / niceMax) * cH;
  const toBH = v => (v / niceMax) * cH;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }}>
      {Array.from({ length: TICKS + 1 }, (_, i) => {
        const v = (niceMax / TICKS) * i, yy = toY(v);
        return (
          <g key={i}>
            <line x1={pL} y1={yy} x2={W - pR} y2={yy} stroke={i === 0 ? '#30363d' : '#21262d'} strokeWidth="1" strokeDasharray={i > 0 ? '4,4' : ''} />
            <text x={pL - 5} y={yy + 3} textAnchor="end" fill="#484f58" fontSize="9">{fmtAmt(v)}</text>
          </g>
        );
      })}
      {data.map((d, gi) => {
        const cx = pL + gi * groupW + groupW / 2;
        const totalBW = keys.length * bW + (keys.length - 1) * 3;
        return (
          <g key={d.label}>
            <rect x={pL + gi * groupW} y={pT} width={groupW} height={cH + 20} fill="transparent"
              onMouseEnter={() => setHovered(gi)} onMouseLeave={() => setHovered(null)} style={{ cursor: 'default' }} />
            {keys.map((k, ki) => {
              const v = Number(d[k]) || 0, bh = toBH(v);
              const bx = cx - totalBW / 2 + ki * (bW + 3);
              return (
                <rect key={k} x={bx} y={toY(v)} width={bW} height={Math.max(bh, v > 0 ? 2 : 0)}
                  fill={colors[ki]} opacity={hovered !== null && hovered !== gi ? 0.3 : 1} rx="2"
                  style={{ transition: 'opacity 0.1s' }} />
              );
            })}
            <text x={cx} y={H - 4} textAnchor="middle" fill={hovered === gi ? '#8b949e' : '#484f58'} fontSize="8.5">{d.label}</text>
          </g>
        );
      })}
      {hovered !== null && (() => {
        const d = data[hovered];
        const cx = pL + hovered * groupW + groupW / 2;
        const tx = Math.min(Math.max(cx, pL + 56), W - pR - 56);
        const bHeight = 18 + keys.length * 14;
        return (
          <g pointerEvents="none">
            <rect x={tx - 55} y={pT + 2} width={110} height={bHeight} fill="#0d1117" stroke="#30363d" strokeWidth="1" rx="5" />
            <text x={tx} y={pT + 14} textAnchor="middle" fill="#8b949e" fontSize="9" fontWeight="600">{d.label}</text>
            {keys.map((k, ki) => (
              <text key={k} x={tx} y={pT + 26 + ki * 14} textAnchor="middle" fill={colors[ki]} fontSize="9">
                {labels[ki]}: ${Number(d[k] || 0).toLocaleString()}
              </text>
            ))}
          </g>
        );
      })()}
    </svg>
  );
}

function DonutChart({ segments, total }) {
  const [hovered, setHovered] = useState(null);
  const cx = 80, cy = 80, r = 56, sw = 20;
  const circ = 2 * Math.PI * r;
  let acc = 0;
  const slices = segments.map(s => {
    const pct = total > 0 ? s.value / total : 0;
    const filled = Math.max(pct * circ - (total > 1 ? 3 : 0), 0);
    const offset = acc * circ;
    acc += pct;
    return { ...s, pct, filled, offset };
  });
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '28px', flexWrap: 'wrap' }}>
      <svg width="160" height="160" viewBox="0 0 160 160" style={{ flexShrink: 0 }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#21262d" strokeWidth={sw} />
        {slices.map((s, i) => (
          <circle key={s.label} cx={cx} cy={cy} r={r} fill="none"
            stroke={s.color} strokeWidth={hovered === i ? sw + 5 : sw}
            strokeDasharray={`${s.filled} ${circ}`} strokeDashoffset={-s.offset}
            transform={`rotate(-90 ${cx} ${cy})`}
            onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}
            style={{ cursor: 'pointer', transition: 'stroke-width 0.15s' }} />
        ))}
        <text x={cx} y={cy - 7} textAnchor="middle" fill="#e6edf3" fontSize="22" fontWeight="700">{total}</text>
        <text x={cx} y={cy + 9} textAnchor="middle" fill="#6e7681" fontSize="10">筆記錄</text>
        {hovered !== null && (
          <text x={cx} y={cy + 24} textAnchor="middle" fill={slices[hovered].color} fontSize="10" fontWeight="500">
            {slices[hovered].label}
          </text>
        )}
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {slices.map((s, i) => (
          <div key={s.label}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer',
              opacity: hovered !== null && hovered !== i ? 0.35 : 1, transition: 'opacity 0.15s' }}
            onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
            <div style={{ width: 12, height: 12, borderRadius: '3px', background: s.color, flexShrink: 0 }} />
            <span style={{ fontSize: '13px', color: '#8b949e', minWidth: '36px' }}>{s.label}</span>
            <span style={{ fontSize: '15px', color: '#e6edf3', fontWeight: 600, minWidth: '28px', textAlign: 'right' }}>{s.value}</span>
            <span style={{ fontSize: '11px', color: '#484f58' }}>({Math.round(s.pct * 100)}%)</span>
          </div>
        ))}
        <div style={{ marginTop: '6px', paddingTop: '8px', borderTop: '1px solid #21262d' }}>
          <p style={{ fontSize: '12px', color: '#484f58' }}>
            收款率：<span style={{ color: '#3fb950', fontWeight: 600 }}>
              {total > 0 ? Math.round(((segments.find(s => s.label === '已繳')?.value || 0) / total) * 100) : 0}%
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

function LineChart({ data }) {
  const [hovered, setHovered] = useState(null);
  const W = 580, H = 190, pL = 54, pR = 10, pT = 14, pB = 30;
  const cW = W - pL - pR, cH = H - pT - pB;
  const maxVal = Math.max(...data.map(d => Number(d.value) || 0), 1);
  const mag = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil(maxVal / mag) * mag;
  const TICKS = 4;
  const toX = i => data.length > 1 ? pL + (i / (data.length - 1)) * cW : pL + cW / 2;
  const toY = v => pT + cH - (v / niceMax) * cH;
  const pts = data.map((d, i) => ({ x: toX(i), y: toY(Number(d.value) || 0) }));
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(pT + cH).toFixed(1)} L${pts[0].x.toFixed(1)},${(pT + cH).toFixed(1)} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id="lGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f26522" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#f26522" stopOpacity="0" />
        </linearGradient>
      </defs>
      {Array.from({ length: TICKS + 1 }, (_, i) => {
        const v = (niceMax / TICKS) * i, yy = toY(v);
        return (
          <g key={i}>
            <line x1={pL} y1={yy} x2={W - pR} y2={yy} stroke={i === 0 ? '#30363d' : '#21262d'} strokeWidth="1" strokeDasharray={i > 0 ? '4,4' : ''} />
            <text x={pL - 5} y={yy + 3} textAnchor="end" fill="#484f58" fontSize="9">{fmtAmt(v)}</text>
          </g>
        );
      })}
      <path d={areaPath} fill="url(#lGrad)" />
      <path d={linePath} fill="none" stroke="#f26522" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => {
        const v = Number(d.value) || 0;
        return (
          <g key={d.label}>
            <line x1={toX(i)} y1={pT} x2={toX(i)} y2={pT + cH} stroke="transparent" strokeWidth="22"
              onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} style={{ cursor: 'default' }} />
            {(v > 0 || hovered === i) && (
              <circle cx={toX(i)} cy={toY(v)} r={hovered === i ? 5 : 3.5}
                fill={hovered === i ? '#f26522' : '#0d1117'} stroke="#f26522" strokeWidth="2"
                pointerEvents="none" style={{ transition: 'r 0.1s' }} />
            )}
            <text x={toX(i)} y={H - 4} textAnchor="middle" fill={hovered === i ? '#8b949e' : '#484f58'} fontSize="8.5">{d.label}</text>
            {hovered === i && v > 0 && (
              <g pointerEvents="none">
                <rect x={toX(i) - 44} y={toY(v) - 26} width={88} height={20} fill="#0d1117" stroke="#30363d" strokeWidth="1" rx="4" />
                <text x={toX(i)} y={toY(v) - 12} textAnchor="middle" fill="#f26522" fontSize="9">${v.toLocaleString()}</text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function Dashboard() {
  const { data, loadSheet, SHEETS } = useApp();
  const navigate = useNavigate();
  const [expandedTenants, setExpandedTenants] = useState({});
  const [chartTab, setChartTab]         = useState('revenue');
  const [filterYear, setFilterYear]     = useState(() => Number(format(new Date(), 'yyyy')));
  const [filterPropId, setFilterPropId] = useState('all');

  useEffect(() => {
    loadSheet(SHEETS.PROPERTIES);
    loadSheet(SHEETS.CONTRACTS);
    loadSheet(SHEETS.TENANTS);
    loadSheet(SHEETS.RENT_RECORDS);
    loadSheet(SHEETS.MGMT_FEE_RECORDS);
    loadSheet(SHEETS.MAINTENANCE);
    loadSheet(SHEETS.MASTER_LEASES);
    loadSheet(SHEETS.LANDLORDS);
  }, []);

  const liveName = (tenantId, fallback) =>
    data.tenants.find(t => t.id === tenantId)?.name || fallback;

  const liveNameByContractId = (contractId, fallback) => {
    const c = data.contracts.find(c => c.id === contractId);
    return liveName(c?.tenantId, fallback);
  };

  // 計算租金記錄的實際金額：月租金 + 管理費 + 機車停車費 + 汽車停車費
  const liveAmountByContractId = (contractId, storedAmount) => {
    const c = data.contracts.find(c => c.id === contractId);
    if (!c) return Number(storedAmount) || 0;
    const total =
      (Number(c.rentAmount)     || 0) +
      (Number(c.managementFee)  || 0) +
      (Number(c.motoParkingFee) || 0) +
      (Number(c.carParkingFee)  || 0);
    return total > 0 ? total : (Number(storedAmount) || 0);
  };

  const now       = new Date();
  const thisYear  = format(now, 'yyyy');
  const thisMonth = format(now, 'MM');

  const activeContracts = (data.contracts || []).filter(c => c.status === '生效中' || c.status === '即將到期');

  // 計算某房客的累計入住時間（跨所有合約）
  const tenantStayMonths = (tenantId) => {
    const cs = (data.contracts || []).filter(c => c.tenantId === tenantId && c.startDate);
    if (cs.length === 0) return 0;
    // 從最早的 startDate 到現在
    const earliest = cs.map(c => parseISO(c.startDate)).filter(isValid).sort((a,b) => a-b)[0];
    if (!earliest) return 0;
    return differenceInMonths(now, earliest);
  };

  // 顯示標籤：滿1年才顯示，不足顯示月數
  const stayLabel = (tenantId) => {
    const months = tenantStayMonths(tenantId);
    if (months < 1) return null;
    if (months < 12) return `已住 ${months} 個月`;
    const years  = Math.floor(months / 12);
    const remain = months % 12;
    return remain > 0 ? `續住 ${years} 年 ${remain} 月` : `續住 ${years} 年`;
  };
  // ── 二房東金流摘要 ──────────────────────────────────────────────────
  const masterLeases = data.master_leases || [];
  const activeMasterLeases = masterLeases.filter(ml => ml.status !== '到期');
  const monthlyExpense = activeMasterLeases.reduce((sum, ml) => sum + (Number(ml.monthlyRent) || 0), 0);
  const monthlyIncome  = activeContracts.reduce((sum, c) => sum + (Number(c.rentAmount) || 0), 0);
  const monthlyProfit  = monthlyIncome - monthlyExpense;

  const unpaidRent      = (data.rent_records || []).filter(r => r.status === '未繳' || r.status === '逾期');
  const pendingMaint    = (data.maintenance || []).filter(m => m.status === '待處理' || m.status === '處理中');

  // 判斷某筆記錄當月截止日是否已到：截止日 = 合約 startDate 的「日」套到當月
  const isDueThisMonth = (r) => {
    const contract = (data.contracts || []).find(c => c.id === r.contractId);
    const start = contract?.startDate ? parseISO(contract.startDate) : null;
    if (!start || !isValid(start)) return true; // 找不到合約就預設已到期
    const dueDay  = start.getDate(); // e.g. 16
    const dueDate = new Date(Number(thisYear), Number(thisMonth) - 1, dueDay);
    return now >= dueDate;
  };

  const overdueThisMonth = [
    ...(data.rent_records || []).filter(r => r.year === thisYear && r.month === thisMonth && (r.status === '未繳' || r.status === '逾期') && isDueThisMonth(r)).map(r => ({ ...r, type: '租金' })),
    ...(data.mgmt_fee_records || []).filter(r => r.year === thisYear && r.month === thisMonth && (r.status === '未繳' || r.status === '逾期') && isDueThisMonth(r)).map(r => ({ ...r, type: '管理費' })),
  ];

  const isActiveByDates = (startDate, endDate) => {
    const start = startDate ? parseISO(startDate) : null;
    const end   = endDate   ? parseISO(endDate)   : null;
    return start && end && isValid(start) && isValid(end) && now >= start && now <= end;
  };

  const activeContractsForOverview = (data.contracts || [])
    .filter(c => c.earlyTermination !== 'true' && c.status !== '提前解約' && (c.contractStatus === '生效中' || (!c.contractStatus && isActiveByDates(c.startDate, c.endDate))))
    .map(c => {
      const start = parseISO(c.startDate);
      const end   = parseISO(c.endDate);
      const days  = isValid(end) ? differenceInDays(end, now) : null;
      const totalDays = (isValid(start) && isValid(end)) ? differenceInDays(end, start) : 0;
      const contractPct = totalDays > 0
        ? Math.round(Math.max(0, Math.min(100, differenceInDays(now, start) / totalDays * 100)))
        : 0;
      return { ...c, days, contractPct };
    })
    .filter(c => c.days !== null)
    .sort((a, b) => a.days - b.days);

  const activeMasterLeasesForOverview = (data.master_leases || [])
    .filter(ml => ml.contractStatus === '生效中' || (!ml.contractStatus && isActiveByDates(ml.startDate, ml.endDate)))
    .map(ml => {
      const start = parseISO(ml.startDate);
      const end   = parseISO(ml.endDate);
      const days  = isValid(end) ? differenceInDays(end, now) : null;
      const totalDays = (isValid(start) && isValid(end)) ? differenceInDays(end, start) : 0;
      const contractPct = totalDays > 0
        ? Math.round(Math.max(0, Math.min(100, differenceInDays(now, start) / totalDays * 100)))
        : 0;
      const propName = (data.properties || []).find(p => p.id === ml.propertyId)?.name || ml.propertyId || '未知物件';
      const landlordName = (data.landlords || []).find(l => l.id === ml.landlordId)?.name || ml.landlordId || '未知房東';
      return { ...ml, days, contractPct, propName, landlordName };
    })
    .filter(ml => ml.days !== null)
    .sort((a, b) => a.days - b.days);

  const recentMaint = [...(data.maintenance || [])].sort((a, b) => b.date?.localeCompare(a.date)).slice(0, 5);

  // ── Chart data ────────────────────────────────────────────────────────────
  const availableYears = [...new Set([
    ...(data.rent_records || []).map(r => Number(r.year)).filter(n => n > 2000),
    ...(data.maintenance  || []).map(m => m.date ? Number(m.date.slice(0, 4)) : 0).filter(n => n > 2000),
    Number(thisYear),
  ])].sort((a, b) => b - a);

  const MONTH_LABELS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const MONTHS_PAD   = ['01','02','03','04','05','06','07','08','09','10','11','12'];
  const chartYearStr = String(filterYear);
  const chartContractIds = filterPropId === 'all'
    ? null
    : new Set((data.contracts || []).filter(c => c.propertyId === filterPropId).map(c => c.id));

  const revenueData = MONTHS_PAD.map((m, i) => {
    const recs = (data.rent_records || []).filter(r =>
      r.year === chartYearStr && r.month === m &&
      (chartContractIds === null || chartContractIds.has(r.contractId))
    );
    const expected  = recs.reduce((s, r) => s + liveAmountByContractId(r.contractId, r.amount), 0);
    const collected = recs.filter(r => r.status === '已繳').reduce((s, r) => s + liveAmountByContractId(r.contractId, r.amount), 0);
    return { label: MONTH_LABELS[i], expected, collected };
  });

  const statusRecs  = (data.rent_records || []).filter(r =>
    r.year === chartYearStr &&
    (chartContractIds === null || chartContractIds.has(r.contractId))
  );
  const statusTotal = statusRecs.length;
  const statusData  = [
    { label: '已繳', value: statusRecs.filter(r => r.status === '已繳').length, color: '#3fb950' },
    { label: '未繳', value: statusRecs.filter(r => r.status === '未繳').length, color: '#e3b341' },
    { label: '逾期', value: statusRecs.filter(r => r.status === '逾期').length, color: '#f85149' },
  ].filter(d => d.value > 0);

  const chartPropName = filterPropId === 'all' ? null : (data.properties || []).find(p => p.id === filterPropId)?.name;
  const maintData = MONTHS_PAD.map((m, i) => {
    const recs = (data.maintenance || []).filter(mnt => {
      if (!mnt.date) return false;
      const [y, mo] = mnt.date.split('-');
      if (y !== chartYearStr || mo !== m) return false;
      if (chartPropName && mnt.propertyName !== chartPropName) return false;
      return true;
    });
    return { label: MONTH_LABELS[i], value: recs.reduce((s, r) => s + (Number(r.cost) || 0), 0) };
  });

  // 物件招租狀態
  const propVacancyLabel = (propertyId) => {
    const cs = (data.contracts || []).filter(c => c.propertyId === propertyId);
    const active = cs.find(c => c.status === '生效中' || c.status === '即將到期');
    if (active) return null;
    if (cs.length === 0) return '招租';
    let latestDate = '';
    for (const c of cs) {
      const d = (c.earlyTermination === 'true' ? c.terminationDate : '') || c.endDate || '';
      if (d > latestDate) latestDate = d;
    }
    if (!latestDate) return '招租';
    const parsed = parseISO(latestDate);
    if (!isValid(parsed)) return '招租';
    const days = differenceInDays(now, parsed);
    return days > 0 ? `招租 ${days} 天` : '招租';
  };

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-xl font-bold" style={{ color: '#e6edf3' }}>儀表板</h2>
          <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>{format(now, 'yyyy 年 MM 月 dd 日')}</p>
        </div>
      </div>

      {/* 統計卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="物件總數"   value={data.properties.length}  icon="⬡" accent="#58a6ff" onClick={() => navigate('/properties')} />
        <StatCard title="生效合約"   value={activeContracts.length}  icon="◻" accent="#3fb950" onClick={() => navigate('/contracts')} sub={`共 ${data.contracts.length} 份合約`} />
        <StatCard title="待收租金"   value={unpaidRent.length}       icon="◆" accent="#e3b341" onClick={() => navigate('/financial')} sub="筆未繳清" />
        <StatCard title="待處理維護" value={pendingMaint.length}     icon="◉" accent="#f85149" onClick={() => navigate('/maintenance')} sub="項待完成" />
      </div>

      {/* 金流摘要（僅在有主租合約時顯示） */}
      {activeMasterLeases.length > 0 && (
        <div className="rounded-xl p-5 mb-6" style={{ background: '#161b22', border: '1px solid #21262d' }}>
          <p className="section-title mb-4">◆ 月金流摘要（二房東）</p>
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg p-3 text-center" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
              <p className="text-xs mb-1" style={{ color: '#6e7681' }}>月收入</p>
              <p className="text-xl font-bold" style={{ color: '#3fb950' }}>${monthlyIncome.toLocaleString()}</p>
              <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>租客合約租金</p>
            </div>
            <div className="rounded-lg p-3 text-center" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
              <p className="text-xs mb-1" style={{ color: '#6e7681' }}>月支出</p>
              <p className="text-xl font-bold" style={{ color: '#f85149' }}>${monthlyExpense.toLocaleString()}</p>
              <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>主租合約租金</p>
            </div>
            <div className="rounded-lg p-3 text-center" style={{ background: '#0d1117', border: `1px solid ${monthlyProfit >= 0 ? 'rgba(56,139,253,0.2)' : 'rgba(248,81,73,0.2)'}` }}>
              <p className="text-xs mb-1" style={{ color: '#6e7681' }}>月淨利</p>
              <p className="text-xl font-bold" style={{ color: monthlyProfit >= 0 ? '#58a6ff' : '#f85149' }}>
                {monthlyProfit >= 0 ? '+' : ''}${monthlyProfit.toLocaleString()}
              </p>
              <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>收入 − 支出</p>
            </div>
          </div>
        </div>
      )}

      {/* 當月積欠警示 */}
      {overdueThisMonth.length > 0 && (
        <div className="rounded-xl p-5 mb-6"
          style={{ background: 'rgba(248,81,73,0.08)', border: '1px solid rgba(248,81,73,0.25)' }}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold" style={{ color: '#f85149' }}>
              ⚠ 當月積欠未繳（{thisYear}/{thisMonth}）
            </h3>
            <button onClick={() => navigate('/financial')} className="text-xs transition-colors"
              style={{ color: '#f85149' }}>前往處理 →</button>
          </div>
          <div className="space-y-2">
            {overdueThisMonth.map(r => (
              <div key={r.id} className="flex justify-between items-center text-sm">
                <span style={{ color: '#c9d1d9' }}>{r.propertyName} <span style={{ color: '#6e7681' }}>— {liveNameByContractId(r.contractId, r.tenantName)}</span></span>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'rgba(248,81,73,0.15)', color: '#f85149' }}>{r.type}</span>
                  <span className="font-medium" style={{ color: '#f85149' }}>${Number(r.amount).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* 合約總覽（生效中） */}
        <div className="rounded-xl p-5 lg:col-span-2" style={{ background: '#161b22', border: '1px solid #21262d' }}>
          <p className="section-title mb-4">◷ 合約總覽（生效中）</p>

          {/* Section A: 房客合約（生效中） */}
          <div className="mb-5">
            <p className="text-xs font-semibold mb-3" style={{ color: '#58a6ff', letterSpacing: '0.05em' }}>
              👤 房客合約（生效中）
            </p>
            {activeContractsForOverview.length === 0
              ? <p className="text-sm" style={{ color: '#484f58' }}>目前無生效中的合約</p>
              : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {activeContractsForOverview.map(c => {
                    const s   = countdownStyle(c.days);
                    const pct = c.days <= 0 ? 0 : Math.min((c.days / 90) * 100, 100);
                    return (
                      <div key={c.id} className="rounded-lg p-3" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <p className="text-sm font-medium" style={{ color: '#c9d1d9' }}>{c.propertyName}</p>
                            <p className="text-xs" style={{ color: '#6e7681' }}>👤 {liveName(c.tenantId, c.tenantName)}</p>
                            {stayLabel(c.tenantId) && (
                              <span className="text-xs font-medium mt-0.5 inline-block px-1.5 py-0.5 rounded"
                                style={{ background: 'rgba(56,139,253,0.12)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.25)' }}>
                                🏠 {stayLabel(c.tenantId)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5" style={{ flexShrink: 0 }}>
                            <MiniPie pct={c.contractPct} color="#388bfd" />
                            <span className="text-xs" style={{ color: '#6e7681' }}>{c.contractPct}%</span>
                            <span className="text-xs font-bold" style={{ color: s.color, whiteSpace: 'nowrap' }}>{s.label}</span>
                          </div>
                        </div>
                        <div className="w-full rounded-full h-1" style={{ background: '#21262d' }}>
                          <div className="h-1 rounded-full transition-all" style={{ width: `${pct}%`, background: s.barColor }} />
                        </div>
                        <p className="text-xs mt-1.5" style={{ color: '#484f58' }}>到期：{c.endDate}</p>
                      </div>
                    );
                  })}
                </div>
              )
            }
          </div>

          <div style={{ borderTop: '1px solid #21262d', marginBottom: '16px' }} />

          {/* Section B: 房東合約（生效中） */}
          <div>
            <p className="text-xs font-semibold mb-3" style={{ color: '#e3b341', letterSpacing: '0.05em' }}>
              🏢 房東合約（生效中）
            </p>
            {activeMasterLeasesForOverview.length === 0
              ? <p className="text-sm" style={{ color: '#484f58' }}>目前無生效中的合約</p>
              : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {activeMasterLeasesForOverview.map(ml => {
                    const s   = countdownStyle(ml.days);
                    const pct = ml.days <= 0 ? 0 : Math.min((ml.days / 90) * 100, 100);
                    return (
                      <div key={ml.id} className="rounded-lg p-3" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <p className="text-sm font-medium" style={{ color: '#c9d1d9' }}>{ml.propName}</p>
                            <p className="text-xs" style={{ color: '#6e7681' }}>🏢 {ml.landlordName}</p>
                          </div>
                          <div className="flex items-center gap-1.5" style={{ flexShrink: 0 }}>
                            <MiniPie pct={ml.contractPct} color="#f26522" />
                            <span className="text-xs" style={{ color: '#6e7681' }}>{ml.contractPct}%</span>
                            <span className="text-xs font-bold" style={{ color: s.color, whiteSpace: 'nowrap' }}>{s.label}</span>
                          </div>
                        </div>
                        <div className="w-full rounded-full h-1" style={{ background: '#21262d' }}>
                          <div className="h-1 rounded-full transition-all" style={{ width: `${pct}%`, background: s.barColor }} />
                        </div>
                        <p className="text-xs mt-1.5" style={{ color: '#484f58' }}>到期：{ml.endDate}</p>
                      </div>
                    );
                  })}
                </div>
              )
            }
          </div>
        </div>

        {/* 待收租金 — 按房客分組，每組最多顯示 2 筆 */}
        {unpaidRent.length > 0 && (() => {
          // 依房客分組，每組內按年月排序（舊到新）
          const groups = {};
          [...unpaidRent]
            .sort((a, b) => `${a.year}${a.month}`.localeCompare(`${b.year}${b.month}`))
            .forEach(r => {
              const key = liveNameByContractId(r.contractId, r.tenantName);
              if (!groups[key]) groups[key] = [];
              groups[key].push(r);
            });
          const tenantKeys = Object.keys(groups);
          return (
            <div className="rounded-xl p-5" style={{ background: '#161b22', border: '1px solid #21262d' }}>
              <div className="flex items-center justify-between mb-3">
                <p className="section-title" style={{ margin: 0 }}>◆ 待收租金清單</p>
                <span className="text-xs" style={{ color: '#484f58' }}>{unpaidRent.length} 筆 / {tenantKeys.length} 位房客</span>
              </div>
              <div className="space-y-3">
                {tenantKeys.map(tenant => {
                  const items = groups[tenant];
                  const isExpanded = expandedTenants[tenant];
                  const shown = isExpanded ? items : items.slice(0, 2);
                  const hidden = items.length - 2;
                  return (
                    <div key={tenant} style={{ borderBottom: '1px solid #21262d', paddingBottom: '10px' }}>
                      {/* 房客標題列 */}
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold" style={{ color: '#8b949e' }}>
                          👤 {tenant}
                          <span style={{ color: '#484f58', fontWeight: 400, marginLeft: '6px' }}>
                            共 {items.length} 筆
                          </span>
                        </span>
                        {items.length > 2 && (
                          <button
                            onClick={() => setExpandedTenants(p => ({ ...p, [tenant]: !p[tenant] }))}
                            style={{ fontSize: '11px', color: '#58a6ff', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                            {isExpanded ? '▲ 收合' : `▼ 還有 ${hidden} 筆`}
                          </button>
                        )}
                      </div>
                      {/* 租金明細 */}
                      {shown.map(r => (
                        <div key={r.id} className="flex justify-between text-sm py-1" style={{ paddingLeft: '12px' }}>
                          <span style={{ color: '#c9d1d9' }}>{r.propertyName}</span>
                          <span style={{ color: '#e3b341' }}>{r.year}/{r.month}　${liveAmountByContractId(r.contractId, r.amount).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
              <button onClick={() => navigate('/financial')} className="text-xs mt-2 transition-colors"
                style={{ color: '#6e7681', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                前往財務管理 →
              </button>
            </div>
          );
        })()}

        {/* 最近修繕 */}
        {recentMaint.length > 0 && (
          <div className="rounded-xl p-5" style={{ background: '#161b22', border: '1px solid #21262d' }}>
            <p className="section-title">◉ 最近維護記錄</p>
            <div className="space-y-2">
              {recentMaint.map(m => (
                <div key={m.id} className="flex justify-between text-sm py-1.5" style={{ borderBottom: '1px solid #21262d' }}>
                  <span style={{ color: '#c9d1d9' }}>{m.propertyName} <span style={{ color: '#6e7681' }}>— {m.category}</span></span>
                  <span style={{ color: '#6e7681' }}>{m.date}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 物件概覽 */}
        <div className="rounded-xl p-5" style={{ background: '#161b22', border: '1px solid #21262d' }}>
          <p className="section-title">⬡ 物件概覽</p>
          {data.properties.length === 0
            ? <p className="text-sm" style={{ color: '#484f58' }}>尚無物件，請先新增物件</p>
            : (
              <div className="space-y-2">
                {data.properties.map(p => {
                  const contract = (data.contracts || []).find(c => c.propertyId === p.id && c.status === '生效中');
                  return (
                    <div key={p.id} className="flex justify-between text-sm py-1.5" style={{ borderBottom: '1px solid #21262d' }}>
                      <span style={{ color: '#c9d1d9' }}>{p.name}</span>
                      <span style={{ color: contract ? '#3fb950' : '#484f58' }}>
                        {contract ? (
                          <span className="flex items-center gap-1.5 flex-wrap justify-end">
                            <span>👤 {liveName(contract.tenantId, contract.tenantName)}</span>
                            {stayLabel(contract.tenantId) && (
                              <span className="text-xs px-1.5 py-0.5 rounded"
                                style={{ background: 'rgba(56,139,253,0.12)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.2)', fontWeight: 500 }}>
                                {stayLabel(contract.tenantId)}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span style={{ fontSize: '12px', color: '#e3b341' }}>
                            ◌ {propVacancyLabel(p.id) || '招租'}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          }
        </div>

      </div>

      {/* ── 數據圖表 ── */}
      <div className="rounded-xl p-5 mt-5" style={{ background: '#161b22', border: '1px solid #21262d' }}>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <p className="section-title" style={{ margin: 0 }}>📊 數據圖表</p>
          <div className="flex flex-wrap items-center gap-2">
            <select value={filterYear} onChange={e => setFilterYear(Number(e.target.value))}
              style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '6px', padding: '4px 10px', color: '#8b949e', fontSize: '12px', outline: 'none' }}>
              {availableYears.map(y => <option key={y} value={y}>{y} 年</option>)}
            </select>
            <select value={filterPropId} onChange={e => setFilterPropId(e.target.value)}
              style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '6px', padding: '4px 10px', color: '#8b949e', fontSize: '12px', outline: 'none' }}>
              <option value="all">全部物件</option>
              {(data.properties || []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 mb-5 p-1 rounded-lg" style={{ background: '#0d1117', display: 'inline-flex' }}>
          {[
            { key: 'revenue', label: '📈 收款趨勢' },
            { key: 'status',  label: '🍩 繳費狀態' },
            { key: 'maint',   label: '🔧 維護費用' },
          ].map(t => (
            <button key={t.key} onClick={() => setChartTab(t.key)}
              style={{
                padding: '5px 14px', borderRadius: '6px', fontSize: '12px',
                border: 'none', cursor: 'pointer',
                background: chartTab === t.key ? '#161b22' : 'transparent',
                color: chartTab === t.key ? '#e6edf3' : '#6e7681',
                fontWeight: chartTab === t.key ? 600 : 400,
                transition: 'all 0.15s',
              }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Revenue bar chart */}
        {chartTab === 'revenue' && (
          <div>
            <div style={{ display: 'flex', gap: '16px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div style={{ width: 10, height: 10, borderRadius: '2px', background: 'rgba(56,139,253,0.6)', flexShrink: 0 }} />
                <span style={{ fontSize: '12px', color: '#6e7681' }}>應收金額</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div style={{ width: 10, height: 10, borderRadius: '2px', background: 'rgba(63,185,80,0.75)', flexShrink: 0 }} />
                <span style={{ fontSize: '12px', color: '#6e7681' }}>已收金額</span>
              </div>
            </div>
            {revenueData.every(d => d.expected === 0 && d.collected === 0)
              ? <p style={{ color: '#484f58', fontSize: '13px', textAlign: 'center', padding: '48px 0' }}>該年度暫無收款記錄</p>
              : <BarChart data={revenueData} keys={['expected', 'collected']} colors={['rgba(56,139,253,0.6)', 'rgba(63,185,80,0.75)']} labels={['應收', '已收']} />
            }
          </div>
        )}

        {/* Status donut chart */}
        {chartTab === 'status' && (
          <div>
            {statusData.length === 0
              ? <p style={{ color: '#484f58', fontSize: '13px', textAlign: 'center', padding: '48px 0' }}>該年度暫無繳費記錄</p>
              : <DonutChart segments={statusData} total={statusTotal} />
            }
          </div>
        )}

        {/* Maintenance line chart */}
        {chartTab === 'maint' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
              <div style={{ width: 10, height: 10, borderRadius: '2px', background: '#f26522', flexShrink: 0 }} />
              <span style={{ fontSize: '12px', color: '#6e7681' }}>維護費用（元）</span>
            </div>
            {maintData.every(d => d.value === 0)
              ? <p style={{ color: '#484f58', fontSize: '13px', textAlign: 'center', padding: '48px 0' }}>該年度暫無維護費用記錄</p>
              : <LineChart data={maintData} />
            }
          </div>
        )}
      </div>
    </div>
  );
}

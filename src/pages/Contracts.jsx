import { useEffect, useState, useRef } from 'react';
import { v4 as uuid } from 'uuid';
import { useApp } from '../context/AppContext';
import Modal from '../components/Common/Modal';
import { contractStatusBadge } from '../components/Common/Badge';
import { fuzzySearch } from '../services/search';
import db, { saveFile, getFiles, blobUrl } from '../services/db';
import { differenceInDays, parseISO, isValid } from 'date-fns';

// ─── 空白表單 ──────────────────────────────────────────────────────────────────
const EMPTY = {
  id:'', propertyId:'', propertyName:'', tenantId:'', tenantName:'',
  startDate:'', endDate:'', rentAmount:'', managementFee:'',
  motoParkingFee:'', carParkingFee:'',
  depositAmount:'', depositMonths:'2',
  contractFileId:'', contractFileUrl:'', contractStatus:'',
  carPlate:'', motoPlate:'',
  status:'生效中', role:'房東',
  annualPayment:'false',
  earlyTermination:'', terminationDate:'',
  depositHandling:'', depositDeduction:'',
  notes:''
};

const ML_EMPTY = {
  id: '', propertyId: '', landlordId: '', monthlyRent: '',
  startDate: '', endDate: '', paymentDueDay: '', depositPaid: '',
  contractStatus: '', contractFileUrl: '',
  carPlate: '', motoPlate: '',
  annualPayment: 'false',
  status: '生效中', notes: ''
};

// ─── 合約狀態計算 ───────────────────────────────────────────────────────────────
function calcAutoStatus(endDate, earlyTermination) {
  if (earlyTermination === 'true' || earlyTermination === true) return '提前解約';
  if (!endDate) return '生效中';
  const d = parseISO(endDate);
  if (!isValid(d)) return '生效中';
  const days = differenceInDays(d, new Date());
  if (days < 0) return '已到期';
  if (days <= 30) return '即將到期';
  return '生效中';
}

function getDisplayStatus(c) {
  if (c.contractStatus && c.contractStatus !== '') return c.contractStatus;
  return calcAutoStatus(c.endDate, c.earlyTermination);
}

function getMlDisplayStatus(ml) {
  if (ml.contractStatus && ml.contractStatus !== '') return ml.contractStatus;
  if (!ml.endDate) return '生效中';
  const d = parseISO(ml.endDate);
  if (!isValid(d)) return '生效中';
  const days = differenceInDays(d, new Date());
  if (days < 0) return '已到期';
  if (days <= 30) return '即將到期';
  return '生效中';
}

const STATUS_STYLES = {
  '生效中':   { bg: 'rgba(46,160,67,0.1)',   color: '#3fb950', border: 'rgba(46,160,67,0.3)' },
  '即將到期': { bg: 'rgba(210,153,34,0.1)',  color: '#e3b341', border: 'rgba(210,153,34,0.3)' },
  '已到期':   { bg: 'rgba(248,81,73,0.1)',   color: '#f85149', border: 'rgba(248,81,73,0.3)' },
  '提前解約': { bg: 'rgba(139,148,158,0.1)', color: '#8b949e', border: '#30363d' },
  '到期解約': { bg: 'rgba(248,81,73,0.1)',   color: '#f85149', border: 'rgba(248,81,73,0.3)' },
  '其他':     { bg: 'rgba(110,118,129,0.1)', color: '#6e7681', border: 'rgba(110,118,129,0.3)' },
};

function StatusBadge({ status }) {
  const st = STATUS_STYLES[status] || STATUS_STYLES['其他'];
  return (
    <span style={{ fontSize: '11px', padding: '3px 9px', borderRadius: '20px', background: st.bg, color: st.color, border: `1px solid ${st.border}`, whiteSpace: 'nowrap', fontWeight: 600 }}>
      {status}
    </span>
  );
}

function sortItems(items, key, dir) {
  return [...items].sort((a, b) => {
    const av = (a[key] || '').toString();
    const bv = (b[key] || '').toString();
    const cmp = av.localeCompare(bv, 'zh-TW');
    return dir === 'asc' ? cmp : -cmp;
  });
}

const S = {
  page:   { color: '#e6edf3' },
  muted:  { color: '#6e7681' },
  label:  { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  input:  { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
  select: { width: '100%', background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '8px 12px', color: '#e6edf3', fontSize: '13px', outline: 'none' },
};

// ─── 房客合約卡片 ───────────────────────────────────────────────────────────────
function ContractCard({ c, tenantName, onEdit, onDelete, onOpenFile }) {
  const status = getDisplayStatus(c);
  const statusSt = STATUS_STYLES[status] || {};
  const endLabel = c.earlyTermination === 'true' ? (c.terminationDate || c.endDate) : c.endDate;
  const extras = (Number(c.managementFee)||0) + (Number(c.motoParkingFee)||0) + (Number(c.carParkingFee)||0);

  return (
    <div className="flex flex-col rounded-2xl overflow-hidden"
      style={{ background: '#161b22', border: '1px solid #21262d', transition: 'border-color 0.15s' }}
      onMouseEnter={e => e.currentTarget.style.borderColor = '#388bfd44'}
      onMouseLeave={e => e.currentTarget.style.borderColor = '#21262d'}>

      <div style={{ height: '4px', background: statusSt.color || '#30363d', opacity: 0.7 }} />

      <div className="flex flex-col gap-3 p-4" style={{ flex: 1 }}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#e6edf3' }}>{c.propertyName || '—'}</div>
            <div style={{ fontSize: '12px', color: '#8b949e', marginTop: '2px' }}>🧑 {tenantName || '—'}</div>
          </div>
          <StatusBadge status={status} />
        </div>

        <div className="flex items-center gap-1 flex-wrap" style={{ fontSize: '12px', color: '#6e7681' }}>
          <span>📅 {c.startDate || '—'}</span>
          <span style={{ color: '#30363d' }}>→</span>
          <span style={{ color: c.earlyTermination === 'true' ? '#79c0ff' : '#6e7681' }}>{endLabel || '—'}</span>
          {c.earlyTermination === 'true' && (
            <span style={{ fontSize: '10px', color: '#f0883e', background: 'rgba(240,136,62,0.1)', border: '1px solid rgba(240,136,62,0.3)', borderRadius: '4px', padding: '1px 5px' }}>提前解約</span>
          )}
        </div>

        <div className="flex items-baseline gap-3 flex-wrap">
          {c.rentAmount ? (
            <div style={{ display:'flex', alignItems:'baseline', gap:'6px', flexWrap:'wrap' }}>
              {c.annualPayment === 'true' ? (
                <>
                  <span style={{ fontSize:'10px', background:'rgba(227,179,65,0.15)', color:'#e3b341', border:'1px solid rgba(227,179,65,0.35)', borderRadius:'4px', padding:'1px 6px', fontWeight:700, letterSpacing:'0.03em' }}>年繳</span>
                  <span style={{ fontSize: '16px', fontWeight: 700, color: '#3fb950' }}>
                    ${(Number(c.rentAmount) * 12).toLocaleString()}
                  </span>
                  <span style={{ fontSize:'11px', color:'#484f58' }}>/ 年</span>
                  <span style={{ fontSize:'11px', color:'#6e7681' }}>(${Number(c.rentAmount).toLocaleString()}/月)</span>
                </>
              ) : (
                <>
                  <span style={{ fontSize: '10px', color: '#484f58' }}>月租</span>
                  <span style={{ fontSize: '16px', fontWeight: 700, color: '#3fb950' }}>
                    ${Number(c.rentAmount).toLocaleString()}
                  </span>
                </>
              )}
            </div>
          ) : null}
          {extras > 0 && (
            <span style={{ fontSize: '12px', color: '#6e7681' }}>+${extras.toLocaleString()} 費用</span>
          )}
          {c.depositAmount ? (
            <span style={{ fontSize: '12px', color: '#8b949e' }}>押 ${Number(c.depositAmount).toLocaleString()}</span>
          ) : null}
        </div>

        {(c.carPlate || c.motoPlate) && (
          <div className="flex gap-3 flex-wrap">
            {c.motoPlate && <span style={{ fontSize: '12px', color: '#e3b341' }}>🏍 {c.motoPlate}</span>}
            {c.carPlate  && <span style={{ fontSize: '12px', color: '#58a6ff' }}>🚗 {c.carPlate}</span>}
          </div>
        )}

        {c.role && <div style={{ fontSize: '11px', color: '#484f58' }}>身份：{c.role}</div>}
        {c.notes && (
          <div style={{ fontSize: '11px', color: '#6e7681', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            📝 {c.notes}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 px-4 py-3" style={{ borderTop: '1px solid #21262d', background: '#0d1117' }}>
        {c.contractFileUrl ? (
          <a href={c.contractFileUrl} target="_blank" rel="noreferrer"
            style={{ padding: '5px 10px', background: 'rgba(88,166,255,0.12)', border: '1px solid rgba(88,166,255,0.3)', borderRadius: '6px', color: '#58a6ff', fontSize: '12px', textDecoration: 'none' }}>
            🔗 合約連結
          </a>
        ) : (
          <button onClick={() => onOpenFile(c)}
            title={c.contractFileId ? '開啟合約文件' : '尚未上傳文件'}
            style={{ padding: '5px 10px', background: c.contractFileId ? 'rgba(88,166,255,0.12)' : 'transparent', border: c.contractFileId ? '1px solid rgba(88,166,255,0.3)' : '1px solid #21262d', borderRadius: '6px', color: c.contractFileId ? '#58a6ff' : '#484f58', fontSize: '12px', cursor: c.contractFileId ? 'pointer' : 'default', opacity: c.contractFileId ? 1 : 0.4 }}>
            📄 合約文件
          </button>
        )}
        <div style={{ flex: 1 }} />
        <button onClick={() => onEdit(c)} style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
          onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
          onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>編輯</button>
        <button onClick={() => onDelete(c.id)} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
          onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
          onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>刪除</button>
      </div>
    </div>
  );
}

// ─── 政府標準契約範本資料 ───────────────────────────────────────────────────────
const CONTRACT_TEMPLATES = [
  {
    title: '住宅租賃定型化契約\n應記載及不得記載事項',
    date: '114-04-18',
    pdf:  'https://pip.moi.gov.tw/Upload/File/Contract/32-(114-04-18)%E4%BD%8F%E5%AE%85%E7%A7%9F%E8%B3%83%E5%AE%9A%E5%9E%8B%E5%8C%96%E5%A5%91%E7%B4%84%E6%87%89%E8%A8%98%E8%BC%89%E5%8F%8A%E4%B8%8D%E5%BE%97%E8%A8%98%E8%BC%89%E4%BA%8B%E9%A0%85.pdf',
    word: 'https://pip.moi.gov.tw/Upload/File/Contract/32-(114-04-18)%E4%BD%8F%E5%AE%85%E7%A7%9F%E8%B3%83%E5%AE%9A%E5%9E%8B%E5%8C%96%E5%A5%91%E7%B4%84%E6%87%89%E8%A8%98%E8%BC%89%E5%8F%8A%E4%B8%8D%E5%BE%97%E8%A8%98%E8%BC%89%E4%BA%8B%E9%A0%85.docx',
    wordLabel: 'DOCX',
  },
  {
    title: '住宅轉租契約書範本',
    date: '113-11-21',
    pdf:  'https://pip.moi.gov.tw/Upload/File/Contract/39-(113-11-21)%E4%BD%8F%E5%AE%85%E8%BD%89%E7%A7%9F%E5%A5%91%E7%B4%84%E6%9B%B8%E7%AF%84%E6%9C%AC.pdf',
    word: 'https://pip.moi.gov.tw/Upload/File/Contract/39-(113-11-21)%E4%BD%8F%E5%AE%85%E8%BD%89%E7%A7%9F%E5%A5%91%E7%B4%84%E6%9B%B8%E7%AF%84%E6%9C%AC.doc',
    wordLabel: 'DOC',
  },
  {
    title: '住宅租賃契約書範本\n(企業或個人出租通用)',
    date: '113-07-08',
    pdf:  'https://pip.moi.gov.tw/Upload/File/Contract/33-(113-07-08)%E4%BD%8F%E5%AE%85%E7%A7%9F%E8%B3%83%E5%A5%91%E7%B4%84%E6%9B%B8%E7%AF%84%E6%9C%AC(%E4%BC%81%E6%A5%AD%E6%88%96%E5%80%8B%E4%BA%BA%E5%87%BA%E7%A7%9F%E9%80%9A%E7%94%A8).pdf',
    word: 'https://pip.moi.gov.tw/Upload/File/Contract/33-(113-07-08)%E4%BD%8F%E5%AE%85%E7%A7%9F%E8%B3%83%E5%A5%91%E7%B4%84%E6%9B%B8%E7%AF%84%E6%9C%AC(%E4%BC%81%E6%A5%AD%E6%88%96%E5%80%8B%E4%BA%BA%E5%87%BA%E7%A7%9F%E9%80%9A%E7%94%A8).docx',
    wordLabel: 'DOCX',
  },
];

// ─── 主頁面 ─────────────────────────────────────────────────────────────────────
export default function Contracts() {
  const { data, loadSheet, addRecord, editRecord, removeRecord, SHEETS } = useApp();

  // ── 全域 UI 狀態 ─────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab]         = useState('tenant');
  const [templatesOpen, setTemplatesOpen] = useState(false);

  // ── 房客合約狀態 ─────────────────────────────────────────────────────────────
  const [query, setQuery]         = useState('');
  const [fProperty, setFProperty] = useState('');
  const [fTenant,   setFTenant]   = useState('');
  const [fStatus,   setFStatus]   = useState('生效中');
  const [modal, setModal]         = useState(null);
  const [form, setForm]           = useState(EMPTY);
  const [saving, setSaving]       = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileInfo, setFileInfo]   = useState(null);
  const [sortKey, setSortKey]     = useState('propertyName');
  const [sortDir, setSortDir]     = useState('asc');
  const [viewMode, setViewMode]   = useState(() => localStorage.getItem('contracts_view') || 'card');
  const fileRef = useRef();

  // ── 房東合約（主租合約）狀態 ─────────────────────────────────────────────────
  const [mlModal,    setMlModal]    = useState(false);
  const [mlForm,     setMlForm]     = useState(ML_EMPTY);
  const [mlSaving,   setMlSaving]   = useState(false);
  const [mlDeleteId, setMlDeleteId] = useState(null);

  useEffect(() => {
    loadSheet(SHEETS.CONTRACTS);
    loadSheet(SHEETS.PROPERTIES);
    loadSheet(SHEETS.TENANTS);
    loadSheet(SHEETS.MASTER_LEASES);
    loadSheet(SHEETS.LANDLORDS);
  }, []);

  // ── 房客合約 helpers ──────────────────────────────────────────────────────────
  const liveTenantName = (c) =>
    data.tenants.find(t => t.id === c.tenantId)?.name || c.tenantName || '';

  const setView = (v) => { setViewMode(v); localStorage.setItem('contracts_view', v); };

  const propOptions   = [...new Set(data.contracts.map(c => c.propertyName).filter(Boolean))].sort();
  const tenantOptions = [...new Set(data.contracts.map(c => liveTenantName(c)).filter(Boolean))].sort();
  const statusOptions = ['生效中', '即將到期', '已到期', '提前解約', '到期解約', '其他'];

  const filtered = fuzzySearch(data.contracts, query,
    ['propertyName','tenantName','status','contractStatus','role','notes','startDate','endDate'])
    .filter(c => {
      if (fProperty && c.propertyName !== fProperty) return false;
      if (fTenant   && liveTenantName(c) !== fTenant) return false;
      if (fStatus   && getDisplayStatus(c) !== fStatus) return false;
      return true;
    });

  const sorted = sortItems(filtered, sortKey, sortDir);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIcon = (key) => sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const openAdd = () => {
    setForm({ ...EMPTY, id: uuid(), createdAt: new Date().toISOString().slice(0,10) });
    setFileInfo(null);
    setModal('add');
  };
  const openEdit = async (row) => {
    setForm(row);
    if (row.contractFileId) {
      const files = await getFiles(row.contractFileId);
      setFileInfo(files[0] ? { name: files[0].name, fileId: files[0].id } : null);
    } else setFileInfo(null);
    setModal('edit');
  };

  const handlePropertySelect = (e) => {
    const prop = data.properties.find(p => p.id === e.target.value);
    setForm(f => ({
      ...f,
      propertyId:      prop?.id             || '',
      propertyName:    prop?.name           || '',
      managementFee:   prop?.managementFee  || f.managementFee,
      motoParkingFee:  prop?.motoParkingFee || f.motoParkingFee,
      carParkingFee:   prop?.carParkingFee  || f.carParkingFee,
    }));
  };

  const handleTenantSelect = (e) => {
    const tenant = data.tenants.find(t => t.id === e.target.value);
    setForm(f => ({ ...f, tenantId: tenant?.id || '', tenantName: tenant?.name || '' }));
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const parentId = form.id;
      if (form.contractFileId) {
        const oldFiles = await getFiles(form.contractFileId);
        for (const f of oldFiles) await db.files.delete(f.id);
      }
      const saved = await saveFile(parentId, file);
      setForm(f => ({ ...f, contractFileId: parentId }));
      setFileInfo({ name: file.name, fileId: saved.id });
    } finally { setUploading(false); }
  };

  const viewFile = async () => {
    if (!fileInfo) return;
    const record = await db.files.get(fileInfo.fileId);
    if (!record) return;
    const url = blobUrl(record.blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const openContractFile = async (contract) => {
    if (contract.contractFileUrl) { window.open(contract.contractFileUrl, '_blank'); return; }
    if (!contract.contractFileId) { alert('此合約尚未上傳文件'); return; }
    const files = await getFiles(contract.contractFileId);
    if (!files[0]) { alert('找不到合約文件（可能已被清除）'); return; }
    const record = await db.files.get(files[0].id);
    if (!record) { alert('找不到合約文件'); return; }
    const url = blobUrl(record.blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const save = async () => {
    setSaving(true);
    try {
      const earlyTerm = form.earlyTermination === true || form.earlyTermination === 'true';
      const computed = {
        ...form,
        earlyTermination: earlyTerm ? 'true' : '',
        terminationDate: earlyTerm ? (form.terminationDate || '') : '',
        status: calcAutoStatus(form.endDate, earlyTerm)
      };
      if (modal === 'add') await addRecord(SHEETS.CONTRACTS, computed);
      else await editRecord(SHEETS.CONTRACTS, form.id, computed);
      setModal(null);
    } finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!confirm('確定刪除此合約？')) return;
    const files = await getFiles(id);
    for (const f of files) await db.files.delete(f.id);
    await removeRecord(SHEETS.CONTRACTS, id);
  };

  // ── 房東合約（主租合約）helpers ───────────────────────────────────────────────
  const masterLeases  = data.master_leases || [];
  const landlords     = data.landlords || [];
  const properties    = data.properties || [];

  const mlSorted = [...masterLeases]
    .map(ml => {
      const d = ml.endDate ? parseISO(ml.endDate) : null;
      const days = d && isValid(d) ? differenceInDays(d, new Date()) : null;
      return { ...ml, days };
    })
    .sort((a, b) => {
      if (a.days === null && b.days === null) return 0;
      if (a.days === null) return 1;
      if (b.days === null) return -1;
      return a.days - b.days;
    });

  const getLandlordName = id => landlords.find(l => l.id === id)?.name || id || '—';
  const getPropertyName = id => properties.find(p => p.id === id)?.name || id || '—';

  const getSubRentTotal = (mlId) =>
    (data.contracts || [])
      .filter(c => c.masterLeaseId === mlId && (c.status === '生效中' || c.status === '即將到期'))
      .reduce((sum, c) => sum + (Number(c.rentAmount) || 0), 0);

  const openMlNew  = () => { setMlForm(ML_EMPTY); setMlModal(true); };
  const openMlEdit = (r)  => { setMlForm(r); setMlModal(true); };

  const mlSet = k => e => setMlForm(f => ({ ...f, [k]: e.target.value }));

  const mlSave = async () => {
    if (!mlForm.propertyId || !mlForm.landlordId || !mlForm.monthlyRent) return;
    setMlSaving(true);
    try {
      if (mlForm.id) {
        await editRecord(SHEETS.MASTER_LEASES, mlForm.id, mlForm);
      } else {
        await addRecord(SHEETS.MASTER_LEASES, { ...mlForm, id: uuid(), createdAt: new Date().toISOString() });
      }
      setMlModal(false);
    } finally { setMlSaving(false); }
  };

  const mlConfirmDelete = async () => {
    if (!mlDeleteId) return;
    await removeRecord(SHEETS.MASTER_LEASES, mlDeleteId);
    setMlDeleteId(null);
  };

  const canMlSave = mlForm.propertyId && mlForm.landlordId && mlForm.monthlyRent;

  // ── 表格樣式 ─────────────────────────────────────────────────────────────────
  const thSt = (key) => ({
    background: '#0d1117', color: sortKey === key ? '#58a6ff' : '#6e7681',
    padding: '10px 16px', fontSize: '11px', textTransform: 'uppercase',
    letterSpacing: '0.05em', fontWeight: 600, textAlign: 'left',
    borderBottom: '1px solid #21262d', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap'
  });
  const tdSt = { padding: '12px 16px', borderBottom: '1px solid #0d1117', color: '#c9d1d9', fontSize: '13px', verticalAlign: 'middle' };

  return (
    <div>
      {/* 頁首 */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h2 className="text-xl font-bold" style={S.page}>合約管理</h2>
      </div>

      {/* ── 政府標準契約範本（可折疊）── */}
      <div className="mb-4 rounded-xl overflow-hidden" style={{ border: '1px solid #21262d' }}>
        <button
          onClick={() => setTemplatesOpen(v => !v)}
          className="w-full flex items-center justify-between px-4 py-3"
          style={{ background: '#161b22', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#c9d1d9' }}>
            📄 政府標準契約範本
            <span style={{ fontSize: '11px', color: '#6e7681', marginLeft: '8px' }}>— 內政部不動產資訊平台</span>
          </span>
          <span style={{ color: '#6e7681', fontSize: '12px', transition: 'transform 0.2s', display: 'inline-block', transform: templatesOpen ? 'rotate(180deg)' : 'none' }}>▼</span>
        </button>
        {templatesOpen && (
          <div className="p-4" style={{ background: '#0d1117', borderTop: '1px solid #21262d' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
              {CONTRACT_TEMPLATES.map((t, i) => (
                <div key={i} style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#e6edf3', lineHeight: '1.4', whiteSpace: 'pre-line', marginBottom: '6px' }}>{t.title}</div>
                  <div style={{ fontSize: '11px', color: '#6e7681', marginBottom: '10px' }}>最新版：{t.date}</div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <a href={t.pdf} target="_blank" rel="noreferrer" download
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', background: '#1c2c3e', border: '1px solid #2d5a8e', borderRadius: '6px', color: '#58a6ff', fontSize: '12px', fontWeight: 500, textDecoration: 'none' }}
                      onMouseEnter={e => e.currentTarget.style.background = '#1f3a52'}
                      onMouseLeave={e => e.currentTarget.style.background = '#1c2c3e'}>
                      ⬇ PDF
                    </a>
                    <a href={t.word} target="_blank" rel="noreferrer" download
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', background: '#1c2c20', border: '1px solid #2d6a3f', borderRadius: '6px', color: '#3fb950', fontSize: '12px', fontWeight: 500, textDecoration: 'none' }}
                      onMouseEnter={e => e.currentTarget.style.background = '#1f3a28'}
                      onMouseLeave={e => e.currentTarget.style.background = '#1c2c20'}>
                      ⬇ {t.wordLabel}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Tab 切換列 ── */}
      <div className="flex gap-1 mb-5 p-1 rounded-xl" style={{ background: '#0d1117', border: '1px solid #21262d' }}>
        {[['tenant','🧑 房客合約管理'],['landlord','🏢 房東合約管理']].map(([tab, label]) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className="flex-1 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              background: activeTab === tab ? 'rgba(56,139,253,0.2)' : 'transparent',
              color:      activeTab === tab ? '#58a6ff' : '#6e7681',
              border:     activeTab === tab ? '1px solid rgba(56,139,253,0.35)' : '1px solid transparent',
              cursor: 'pointer',
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* ════════════════ Tab 1：房客合約管理 ════════════════ */}
      {activeTab === 'tenant' && (
        <div>
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid #30363d', background: '#0d1117' }}>
                {[['table','☰ 表格'],['card','⊞ 卡片']].map(([v, label]) => (
                  <button key={v} onClick={() => setView(v)}
                    style={{ padding: '6px 14px', fontSize: '12px', fontWeight: 500, border: 'none', cursor: 'pointer', transition: 'all 0.15s',
                      background: viewMode === v ? 'rgba(56,139,253,0.2)' : 'transparent',
                      color: viewMode === v ? '#58a6ff' : '#6e7681' }}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button onClick={openAdd}
              style={{ padding: '8px 16px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
              + 新增房客合約
            </button>
          </div>

          {/* 搜尋 + 篩選 */}
          <div className="flex flex-wrap gap-2 mb-4">
            <input
              type="text" placeholder="搜尋物件、房客、狀態、備註..."
              value={query} onChange={e => setQuery(e.target.value)}
              style={{ ...S.input, flex: '1 1 200px', padding: '9px 14px', borderRadius: '10px' }}
            />
            <select value={fProperty} onChange={e => setFProperty(e.target.value)}
              style={{ ...S.select, flex: '0 0 auto', width: 'auto', minWidth: '120px', padding: '9px 12px', borderRadius: '10px' }}>
              <option value="">所有物件</option>
              {propOptions.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <select value={fTenant} onChange={e => setFTenant(e.target.value)}
              style={{ ...S.select, flex: '0 0 auto', width: 'auto', minWidth: '120px', padding: '9px 12px', borderRadius: '10px' }}>
              <option value="">所有房客</option>
              {tenantOptions.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={fStatus} onChange={e => setFStatus(e.target.value)}
              style={{ ...S.select, flex: '0 0 auto', width: 'auto', minWidth: '110px', padding: '9px 12px', borderRadius: '10px' }}>
              <option value="">全部狀態</option>
              {statusOptions.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <span className="self-center text-xs" style={{ color: '#484f58', whiteSpace: 'nowrap' }}>{sorted.length} 筆</span>
          </div>

          {/* 卡片視圖 */}
          {viewMode === 'card' && (
            sorted.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px', color: '#484f58' }}>尚無合約資料</div>
            ) : (
              <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
                {sorted.map(c => (
                  <ContractCard key={c.id} c={c}
                    tenantName={data.tenants.find(t => t.id === c.tenantId)?.name || c.tenantName}
                    onEdit={openEdit}
                    onDelete={remove}
                    onOpenFile={openContractFile}
                  />
                ))}
              </div>
            )
          )}

          {/* 表格視圖 */}
          {viewMode === 'table' && (
            <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #21262d' }}>
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table style={{ borderCollapse: 'collapse', minWidth: '900px', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ ...thSt(''), cursor: 'default', width: '44px', textAlign: 'center' }}>合約</th>
                    {[['propertyName','物件'],['tenantName','房客'],['startDate','起始日'],['endDate','結束日'],['rentAmount','月租金'],['managementFee','管理費'],['motoParkingFee','機車'],['carParkingFee','汽車'],['depositAmount','押金'],['role','角色']].map(([key, label]) => (
                      <th key={key} style={thSt(key)} onClick={() => toggleSort(key)}>{label}{sortIcon(key)}</th>
                    ))}
                    <th style={{ ...thSt(''), cursor: 'pointer' }} onClick={() => toggleSort('contractStatus')}>狀態{sortIcon('contractStatus')}</th>
                    <th style={{ ...thSt(''), cursor: 'default' }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.length === 0 ? (
                    <tr><td colSpan={14} style={{ textAlign: 'center', padding: '40px', color: '#484f58', fontSize: '13px', background: '#161b22' }}>尚無合約資料</td></tr>
                  ) : sorted.map((c, i) => (
                    <tr key={c.id} style={{ background: i % 2 === 0 ? '#161b22' : '#13191f' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.06)'}
                      onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? '#161b22' : '#13191f'}>
                      <td style={{ ...tdSt, textAlign: 'center', padding: '8px' }}>
                        <button onClick={() => openContractFile(c)}
                          title={c.contractFileUrl || c.contractFileId ? '開啟合約文件' : '尚未上傳文件'}
                          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '30px', height: '30px', borderRadius: '6px', fontSize: '16px',
                            background: (c.contractFileUrl || c.contractFileId) ? 'rgba(88,166,255,0.12)' : 'transparent',
                            border: (c.contractFileUrl || c.contractFileId) ? '1px solid rgba(88,166,255,0.3)' : '1px solid transparent',
                            cursor: (c.contractFileUrl || c.contractFileId) ? 'pointer' : 'default',
                            opacity: (c.contractFileUrl || c.contractFileId) ? 1 : 0.25 }}>📄</button>
                      </td>
                      <td style={{ ...tdSt, fontWeight: 600, color: '#e6edf3' }}>{c.propertyName}</td>
                      <td style={tdSt}>{data.tenants.find(t => t.id === c.tenantId)?.name || c.tenantName}</td>
                      <td style={{ ...tdSt, color: '#6e7681' }}>{c.startDate}</td>
                      <td style={{ ...tdSt, color: '#6e7681' }}>
                        {c.earlyTermination === 'true'
                          ? <span style={{ color: '#79c0ff' }}>{c.terminationDate || c.endDate}</span>
                          : c.endDate}
                      </td>
                      <td style={{ ...tdSt, color: '#3fb950', fontWeight: 500 }}>
                        {c.rentAmount ? (
                          <span style={{ display:'flex', alignItems:'center', gap:'4px', flexWrap:'wrap' }}>
                            {c.annualPayment === 'true' && (
                              <span style={{ fontSize:'10px', background:'rgba(227,179,65,0.15)', color:'#e3b341', border:'1px solid rgba(227,179,65,0.35)', borderRadius:'4px', padding:'1px 5px', fontWeight:700 }}>年繳</span>
                            )}
                            ${Number(c.rentAmount).toLocaleString()}
                          </span>
                        ) : <span style={{ color: '#484f58' }}>—</span>}
                      </td>
                      <td style={{ ...tdSt, color: '#8b949e' }}>{c.managementFee ? `$${Number(c.managementFee).toLocaleString()}` : <span style={{ color: '#484f58' }}>—</span>}</td>
                      <td style={{ ...tdSt, color: '#8b949e' }}>{c.motoParkingFee ? `$${Number(c.motoParkingFee).toLocaleString()}` : <span style={{ color: '#484f58' }}>—</span>}</td>
                      <td style={{ ...tdSt, color: '#8b949e' }}>{c.carParkingFee ? `$${Number(c.carParkingFee).toLocaleString()}` : <span style={{ color: '#484f58' }}>—</span>}</td>
                      <td style={tdSt}>{c.depositAmount ? `$${Number(c.depositAmount).toLocaleString()}` : <span style={{ color: '#484f58' }}>—</span>}</td>
                      <td style={tdSt}>{c.role || '—'}</td>
                      <td style={tdSt}><StatusBadge status={getDisplayStatus(c)} /></td>
                      <td style={tdSt}>
                        <div className="flex gap-2 items-center">
                          <button onClick={() => openEdit(c)} style={{ color: '#58a6ff', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                            onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                            onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>編輯</button>
                          <button onClick={() => remove(c.id)} style={{ color: '#f85149', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer' }}
                            onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                            onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}>刪除</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}

          {/* 房客合約 Modal */}
          {modal && (
            <Modal title={modal === 'add' ? '新增房客合約' : '編輯房客合約'} onClose={() => setModal(null)} size="lg">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label style={S.label}>物件</label>
                  <select style={S.select} value={form.propertyId} onChange={handlePropertySelect}>
                    <option value="">-- 選擇物件 --</option>
                    {data.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={S.label}>房客</label>
                  <select style={S.select} value={form.tenantId} onChange={handleTenantSelect}>
                    <option value="">-- 選擇房客 --</option>
                    {data.tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={S.label}>合約起始日</label>
                  <input type="date" style={S.input} value={form.startDate} onChange={e => setForm(f => ({...f, startDate: e.target.value}))} />
                </div>
                <div>
                  <label style={S.label}>合約結束日</label>
                  <input type="date" style={S.input} value={form.endDate} onChange={e => setForm(f => ({...f, endDate: e.target.value}))} />
                </div>
                <div>
                  <label style={S.label}>月租金 (元)</label>
                  <input type="number" style={S.input} value={form.rentAmount} onChange={e => setForm(f => ({...f, rentAmount: e.target.value}))} />
                  {/* 年繳選項 */}
                  <label style={{ display:'flex', alignItems:'center', gap:'8px', marginTop:'8px', cursor:'pointer', userSelect:'none' }}>
                    <input type="checkbox"
                      checked={form.annualPayment === 'true' || form.annualPayment === true}
                      onChange={e => setForm(f => ({ ...f, annualPayment: e.target.checked ? 'true' : 'false' }))}
                      className="w-4 h-4 accent-amber-400 cursor-pointer" />
                    <span style={{ fontSize:'12px', color:'#e3b341', fontWeight:600 }}>年繳租金</span>
                    {(form.annualPayment === 'true' || form.annualPayment === true) && form.rentAmount && (
                      <span style={{ fontSize:'11px', color:'#8b949e' }}>
                        → 一次繳 ${(Number(form.rentAmount) * 12).toLocaleString()} / 年
                      </span>
                    )}
                  </label>
                </div>
                <div>
                  <label style={S.label}>管理費 (元/月)</label>
                  <input type="number" style={S.input} value={form.managementFee||''} onChange={e => setForm(f => ({...f, managementFee: e.target.value}))} placeholder="0" />
                </div>
                <div>
                  <label style={S.label}>機車停車費 (元/月)</label>
                  <input type="number" style={S.input} value={form.motoParkingFee||''} onChange={e => setForm(f => ({...f, motoParkingFee: e.target.value}))} placeholder="0" />
                </div>
                <div>
                  <label style={S.label}>汽車停車費 (元/月)</label>
                  <input type="number" style={S.input} value={form.carParkingFee||''} onChange={e => setForm(f => ({...f, carParkingFee: e.target.value}))} placeholder="0" />
                </div>
                <div>
                  <label style={S.label}>機車車牌</label>
                  <input style={S.input} value={form.motoPlate||''} onChange={e => setForm(f => ({...f, motoPlate: e.target.value}))} placeholder="例：ABC-1234" />
                </div>
                <div>
                  <label style={S.label}>汽車車牌</label>
                  <input style={S.input} value={form.carPlate||''} onChange={e => setForm(f => ({...f, carPlate: e.target.value}))} placeholder="例：ABC-1234" />
                </div>
                <div>
                  <label style={S.label}>押金 (元)</label>
                  <input type="number" style={S.input} value={form.depositAmount} onChange={e => setForm(f => ({...f, depositAmount: e.target.value}))} />
                </div>
                <div>
                  <label style={S.label}>押金月數</label>
                  <select style={S.select} value={form.depositMonths} onChange={e => setForm(f => ({...f, depositMonths: e.target.value}))}>
                    {['1','2','3'].map(m => <option key={m} value={m}>{m} 個月</option>)}
                  </select>
                </div>
                <div>
                  <label style={S.label}>業主角色</label>
                  <select style={S.select} value={form.role} onChange={e => setForm(f => ({...f, role: e.target.value}))}>
                    {['房東','二房東'].map(r => <option key={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label style={S.label}>合約狀態（手動指定）</label>
                  <select style={S.select} value={form.contractStatus||''} onChange={e => setForm(f => ({...f, contractStatus: e.target.value}))}>
                    <option value="">自動判斷</option>
                    <option value="生效中">生效中</option>
                    <option value="提前解約">提前解約</option>
                    <option value="到期解約">到期解約</option>
                    <option value="其他">其他</option>
                  </select>
                </div>
                {/* 提前解約 */}
                <div className="col-span-2" style={{ borderTop: '1px solid #21262d', paddingTop: '14px' }}>
                  <p style={{ fontSize: '11px', fontWeight: 600, color: '#6e7681', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>解約資訊</p>
                  <div className="flex items-center gap-3 mb-3">
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', userSelect: 'none' }}>
                      <input type="checkbox"
                        checked={form.earlyTermination === 'true' || form.earlyTermination === true}
                        onChange={e => setForm(f => ({ ...f, earlyTermination: e.target.checked ? 'true' : '', terminationDate: e.target.checked ? f.terminationDate : '', depositHandling: e.target.checked ? f.depositHandling : '', depositDeduction: e.target.checked ? f.depositDeduction : '' }))}
                        className="w-4 h-4 accent-blue-500 cursor-pointer" />
                      <span style={{ fontSize: '13px', color: '#c9d1d9' }}>提前解約</span>
                    </label>
                  </div>
                  {(form.earlyTermination === 'true' || form.earlyTermination === true) && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label style={S.label}>解約日期</label>
                        <input type="date" style={S.input} value={form.terminationDate||''} onChange={e => setForm(f => ({...f, terminationDate: e.target.value}))} />
                      </div>
                      <div>
                        <label style={S.label}>押金處理方式</label>
                        <select style={S.select} value={form.depositHandling||''} onChange={e => setForm(f => ({...f, depositHandling: e.target.value, depositDeduction: e.target.value !== '扣抵' ? '' : f.depositDeduction}))}>
                          <option value="">— 尚未決定 —</option>
                          <option value="無息返還">無息返還</option>
                          <option value="扣抵">扣抵（部分扣押）</option>
                        </select>
                      </div>
                      {form.depositHandling === '扣抵' && (
                        <div>
                          <label style={S.label}>扣抵金額 (元)</label>
                          <input type="number" style={S.input} value={form.depositDeduction||''} onChange={e => setForm(f => ({...f, depositDeduction: e.target.value}))} placeholder="0" />
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <div className="col-span-2">
                  <label style={S.label}>合約檔案連結（Google Drive 分享連結）</label>
                  <input style={S.input} value={form.contractFileUrl||''} onChange={e => setForm(f => ({...f, contractFileUrl: e.target.value}))} placeholder="https://drive.google.com/..." />
                </div>
                <div className="col-span-2">
                  <label style={S.label}>上傳合約文件 (PDF / 圖片，本機儲存)</label>
                  <div className="flex items-center gap-3">
                    <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={handleFileUpload} />
                    <button type="button" onClick={() => fileRef.current.click()}
                      style={{ padding: '8px 16px', background: '#21262d', border: '1px solid #30363d', borderRadius: '8px', color: '#8b949e', fontSize: '13px', cursor: 'pointer' }}>
                      {uploading ? '上傳中...' : '選擇檔案'}
                    </button>
                    {fileInfo && (
                      <button onClick={viewFile} style={{ color: '#3fb950', fontSize: '13px', background: 'none', border: 'none', cursor: 'pointer' }}>
                        ✓ {fileInfo.name} — 點此開啟
                      </button>
                    )}
                  </div>
                  <p style={{ fontSize: '11px', color: '#484f58', marginTop: '4px' }}>檔案儲存於本機瀏覽器，不會上傳至任何伺服器</p>
                </div>
                <div className="col-span-2">
                  <label style={S.label}>備註</label>
                  <textarea style={{ ...S.input, resize: 'vertical' }} rows={3} value={form.notes} onChange={e => setForm(f => ({...f, notes: e.target.value}))} />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button onClick={() => setModal(null)}
                  style={{ padding: '8px 16px', fontSize: '13px', color: '#6e7681', background: 'none', border: '1px solid #30363d', borderRadius: '8px', cursor: 'pointer' }}>
                  取消
                </button>
                <button onClick={save} disabled={saving}
                  style={{ padding: '8px 24px', fontSize: '13px', color: '#fff', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', cursor: 'pointer', opacity: saving ? 0.5 : 1 }}>
                  {saving ? '儲存中...' : '儲存'}
                </button>
              </div>
            </Modal>
          )}
        </div>
      )}

      {/* ════════════════ Tab 2：房東合約管理 ════════════════ */}
      {activeTab === 'landlord' && (
        <div>
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-xs mt-0.5" style={{ color: '#484f58' }}>管理您向房東承租的主租合約（二房東模式）</p>
            </div>
            <button
              onClick={openMlNew}
              style={{ padding: '8px 16px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
              + 新增房東合約
            </button>
          </div>

          {mlSorted.length === 0 ? (
            <div className="rounded-xl p-10 text-center" style={{ background: '#161b22', border: '1px solid #21262d' }}>
              <p className="text-sm" style={{ color: '#484f58' }}>尚無房東合約，請先新增</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {mlSorted.map(ml => {
                const dispStatus = getMlDisplayStatus(ml);
                const statusSt   = STATUS_STYLES[dispStatus] || STATUS_STYLES['其他'];
                const isExpiring = ml.days !== null && ml.days >= 0 && ml.days <= 30;
                const subRent    = getSubRentTotal(ml.id);
                const profit     = subRent - (Number(ml.monthlyRent) || 0);

                return (
                  <div key={ml.id} className="rounded-xl p-5"
                    style={{ background: '#161b22', border: `1px solid ${isExpiring ? 'rgba(248,81,73,0.4)' : '#21262d'}`, boxShadow: isExpiring ? '0 0 16px rgba(248,81,73,0.08)' : 'none', transition: 'border-color 0.15s' }}
                    onMouseEnter={e => { if (!isExpiring) e.currentTarget.style.borderColor = '#388bfd44'; }}
                    onMouseLeave={e => { if (!isExpiring) e.currentTarget.style.borderColor = '#21262d'; }}>

                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-base" style={{ color: '#e6edf3' }}>{getPropertyName(ml.propertyId)}</span>
                          <span className="text-xs px-2 py-0.5 rounded-full"
                            style={{ background: statusSt.bg, color: statusSt.color, border: `1px solid ${statusSt.border}` }}>
                            {dispStatus}
                          </span>
                        </div>
                        <p className="text-xs" style={{ color: '#8b949e' }}>🏢 房東：{getLandlordName(ml.landlordId)}</p>
                        <p className="text-xs" style={{ color: '#6e7681' }}>
                          合約期間：{ml.startDate || '—'} ～ {ml.endDate || '—'}
                          {ml.paymentDueDay ? `　繳費日：每月 ${ml.paymentDueDay} 日` : ''}
                        </p>
                        {(ml.carPlate || ml.motoPlate) && (
                          <div className="flex gap-3 flex-wrap">
                            {ml.motoPlate && <span style={{ fontSize: '12px', color: '#e3b341' }}>🏍 {ml.motoPlate}</span>}
                            {ml.carPlate  && <span style={{ fontSize: '12px', color: '#58a6ff' }}>🚗 {ml.carPlate}</span>}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        {ml.annualPayment === 'true' ? (
                          <div className="flex flex-col items-end gap-0.5">
                            <div className="flex items-center gap-1.5">
                              <span style={{ fontSize:'10px', background:'rgba(227,179,65,0.15)', color:'#e3b341', border:'1px solid rgba(227,179,65,0.35)', borderRadius:'4px', padding:'1px 6px', fontWeight:700 }}>年繳</span>
                              <span className="text-lg font-bold" style={{ color: '#f85149' }}>
                                支出 ${(Number(ml.monthlyRent || 0) * 12).toLocaleString()}/年
                              </span>
                            </div>
                            <span style={{ fontSize:'11px', color:'#6e7681' }}>(${Number(ml.monthlyRent || 0).toLocaleString()}/月)</span>
                          </div>
                        ) : (
                          <span className="text-lg font-bold" style={{ color: '#f85149' }}>
                            支出 ${Number(ml.monthlyRent || 0).toLocaleString()}/月
                          </span>
                        )}
                        {subRent > 0 && (
                          <>
                            <span className="text-sm" style={{ color: '#3fb950' }}>收入 ${subRent.toLocaleString()}/月</span>
                            <span className="text-sm font-semibold" style={{ color: profit >= 0 ? '#58a6ff' : '#f85149' }}>
                              淨利 {profit >= 0 ? '+' : ''}${profit.toLocaleString()}/月
                            </span>
                          </>
                        )}
                        {ml.days !== null && (
                          <span className="text-xs font-semibold" style={{ color: ml.days < 0 ? '#6e7681' : ml.days <= 30 ? '#f85149' : '#8b949e' }}>
                            {ml.days < 0 ? `已過期 ${Math.abs(ml.days)} 天` : ml.days === 0 ? '今日到期' : `剩 ${ml.days} 天`}
                          </span>
                        )}
                      </div>
                    </div>

                    {(ml.depositPaid || ml.contractFileUrl || ml.notes) && (
                      <div className="mt-3 pt-3 flex flex-wrap gap-4" style={{ borderTop: '1px solid #21262d' }}>
                        {ml.depositPaid && (
                          <p className="text-xs" style={{ color: '#6e7681' }}>💰 已支付押金：${Number(ml.depositPaid).toLocaleString()}</p>
                        )}
                        {ml.contractFileUrl && (
                          <a href={ml.contractFileUrl} target="_blank" rel="noreferrer"
                            style={{ fontSize: '12px', color: '#58a6ff', textDecoration: 'none' }}>🔗 合約連結</a>
                        )}
                        {ml.notes && <p className="text-xs" style={{ color: '#6e7681' }}>{ml.notes}</p>}
                      </div>
                    )}

                    <div className="flex gap-2 mt-4">
                      <button onClick={() => openMlEdit(ml)}
                        className="px-3 py-1.5 rounded-lg text-xs transition-colors"
                        style={{ background: 'rgba(56,139,253,0.1)', color: '#58a6ff', border: '1px solid rgba(56,139,253,0.2)' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(56,139,253,0.2)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'rgba(56,139,253,0.1)'}>
                        編輯
                      </button>
                      <button onClick={() => setMlDeleteId(ml.id)}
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

          {/* 房東合約 新增/編輯 Modal */}
          <Modal open={mlModal} onClose={() => setMlModal(false)} title={mlForm.id ? '編輯房東合約' : '新增房東合約'}>
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={S.label}>物件 *</label>
                  <select value={mlForm.propertyId} onChange={mlSet('propertyId')} style={S.select}>
                    <option value="">請選擇物件</option>
                    {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={S.label}>房東 *</label>
                  <select value={mlForm.landlordId} onChange={mlSet('landlordId')} style={S.select}>
                    <option value="">請選擇房東</option>
                    {landlords.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={S.label}>月租金 *</label>
                  <input value={mlForm.monthlyRent} onChange={mlSet('monthlyRent')} type="number" placeholder="0" style={S.input} />
                  {/* 年繳選項 */}
                  <label style={{ display:'flex', alignItems:'center', gap:'8px', marginTop:'8px', cursor:'pointer', userSelect:'none' }}>
                    <input type="checkbox"
                      checked={mlForm.annualPayment === 'true' || mlForm.annualPayment === true}
                      onChange={e => setMlForm(f => ({ ...f, annualPayment: e.target.checked ? 'true' : 'false' }))}
                      className="w-4 h-4 accent-amber-400 cursor-pointer" />
                    <span style={{ fontSize:'12px', color:'#e3b341', fontWeight:600 }}>年繳租金</span>
                    {(mlForm.annualPayment === 'true' || mlForm.annualPayment === true) && mlForm.monthlyRent && (
                      <span style={{ fontSize:'11px', color:'#8b949e' }}>
                        → 一次繳 ${(Number(mlForm.monthlyRent) * 12).toLocaleString()} / 年
                      </span>
                    )}
                  </label>
                </div>
                <div>
                  <label style={S.label}>繳費日（每月幾號）</label>
                  <input value={mlForm.paymentDueDay} onChange={mlSet('paymentDueDay')} type="number" min="1" max="31" placeholder="5" style={S.input} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={S.label}>合約開始日</label>
                  <input value={mlForm.startDate} onChange={mlSet('startDate')} type="date" style={S.input} />
                </div>
                <div>
                  <label style={S.label}>合約結束日</label>
                  <input value={mlForm.endDate} onChange={mlSet('endDate')} type="date" style={S.input} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={S.label}>機車車牌</label>
                  <input value={mlForm.motoPlate||''} onChange={mlSet('motoPlate')} placeholder="例：ABC-1234" style={S.input} />
                </div>
                <div>
                  <label style={S.label}>汽車車牌</label>
                  <input value={mlForm.carPlate||''} onChange={mlSet('carPlate')} placeholder="例：ABC-1234" style={S.input} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={S.label}>已支付押金</label>
                  <input value={mlForm.depositPaid} onChange={mlSet('depositPaid')} type="number" placeholder="0" style={S.input} />
                </div>
                <div>
                  <label style={S.label}>合約狀態（手動指定）</label>
                  <select value={mlForm.contractStatus||''} onChange={mlSet('contractStatus')} style={S.select}>
                    <option value="">自動判斷</option>
                    <option value="生效中">生效中</option>
                    <option value="提前解約">提前解約</option>
                    <option value="到期解約">到期解約</option>
                    <option value="其他">其他</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={S.label}>合約檔案連結（Google Drive 分享連結）</label>
                <input value={mlForm.contractFileUrl||''} onChange={mlSet('contractFileUrl')} placeholder="https://drive.google.com/..." style={S.input} />
              </div>

              <div>
                <label style={S.label}>備註</label>
                <textarea value={mlForm.notes} onChange={mlSet('notes')} rows={3}
                  placeholder="其他備注..."
                  style={{ ...S.input, resize: 'vertical' }} />
              </div>

              <div className="flex gap-3 pt-2">
                <button onClick={() => setMlModal(false)}
                  className="flex-1 py-2 rounded-lg text-sm transition-colors"
                  style={{ background: '#21262d', color: '#8b949e', border: '1px solid #30363d' }}>
                  取消
                </button>
                <button onClick={mlSave} disabled={mlSaving || !canMlSave}
                  className="flex-1 py-2 rounded-lg text-sm font-medium transition-all"
                  style={{ background: mlSaving || !canMlSave ? '#21262d' : 'rgba(56,139,253,0.2)', color: mlSaving || !canMlSave ? '#484f58' : '#58a6ff', border: `1px solid ${mlSaving || !canMlSave ? '#30363d' : 'rgba(56,139,253,0.4)'}` }}>
                  {mlSaving ? '儲存中...' : '儲存'}
                </button>
              </div>
            </div>
          </Modal>

          {/* 房東合約 刪除確認 Modal */}
          <Modal open={!!mlDeleteId} onClose={() => setMlDeleteId(null)} title="確認刪除">
            <p className="text-sm mb-4" style={{ color: '#8b949e' }}>確定要刪除此房東合約嗎？此操作無法復原。</p>
            <div className="flex gap-3">
              <button onClick={() => setMlDeleteId(null)}
                className="flex-1 py-2 rounded-lg text-sm"
                style={{ background: '#21262d', color: '#8b949e', border: '1px solid #30363d' }}>
                取消
              </button>
              <button onClick={mlConfirmDelete}
                className="flex-1 py-2 rounded-lg text-sm font-medium"
                style={{ background: 'rgba(248,81,73,0.15)', color: '#f85149', border: '1px solid rgba(248,81,73,0.3)' }}>
                確認刪除
              </button>
            </div>
          </Modal>
        </div>
      )}
    </div>
  );
}

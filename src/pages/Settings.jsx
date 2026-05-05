import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { getOrCreateRootFolder, listFolders, renameFile } from '../services/drive';
import { clearSpreadsheetCache } from '../services/sheets';
import { SPREADSHEET_ID as HARDCODED_ID } from '../config/google';
import { LS_IMS_ID_KEY, testImsConnection } from '../services/investmentSyncApi';

// UUID 格式正則
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// 舊版 property_ 前綴格式（如 property_UUID_物件名稱）
const OLD_PREFIX_RE = /^property_[0-9a-f-]{36}_/i;

const S = {
  page:  { color: '#e6edf3' },
  muted: { color: '#6e7681' },
  card:  { background: '#161b22', border: '1px solid #21262d', borderRadius: '12px', padding: '24px', marginBottom: '20px' },
  label: { display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '4px', fontWeight: 500 },
  badge: (color) => ({ fontSize: '11px', padding: '2px 8px', borderRadius: '8px', fontWeight: 600, background: color + '1a', color, border: `1px solid ${color}44` }),
};

function SectionTitle({ icon, title, subtitle }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-1">
        <span style={{ fontSize: '16px' }}>{icon}</span>
        <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#e6edf3', margin: 0 }}>{title}</h3>
      </div>
      {subtitle && <p style={{ fontSize: '12px', color: '#6e7681', marginLeft: '26px' }}>{subtitle}</p>}
    </div>
  );
}

// ─── Drive 資料夾清理 ─────────────────────────────────────────────────────────
function DriveCleanup({ maintenance }) {
  const [scanning,  setScanning]  = useState(false);
  const [issues,    setIssues]    = useState(null); // null = 未掃描
  const [fixing,    setFixing]    = useState(false);
  const [fixedIds,  setFixedIds]  = useState(new Set());
  const [progress,  setProgress]  = useState('');

  const scan = async () => {
    setScanning(true);
    setIssues(null);
    setFixedIds(new Set());
    setProgress('取得根目錄...');
    const found = [];

    try {
      const rootId = await getOrCreateRootFolder();

      // 取得所有第一層（物件名稱）資料夾
      setProgress('掃描物件資料夾...');
      const propFolders = await listFolders(rootId);

      for (const propFolder of propFolders) {
        // 檢查物件資料夾本身名稱是否為 UUID 或舊前綴格式
        if (UUID_RE.test(propFolder.name)) {
          found.push({
            id: propFolder.id, oldName: propFolder.name,
            newName: '（找不到對應物件名稱）',
            path: '根目錄/', type: 'unknown-prop', canFix: false,
          });
        } else if (OLD_PREFIX_RE.test(propFolder.name)) {
          const cleanName = propFolder.name.replace(OLD_PREFIX_RE, '');
          found.push({
            id: propFolder.id, oldName: propFolder.name,
            newName: cleanName,
            path: '根目錄/', type: 'old-prop', canFix: true,
          });
        }

        // 深入掃描：維護記錄子資料夾
        setProgress(`掃描 ${propFolder.name}/維護記錄/...`);
        const subFolders = await listFolders(propFolder.id);
        const maintFolder = subFolders.find(f => f.name === '維護記錄');
        if (maintFolder) {
          const recordFolders = await listFolders(maintFolder.id);
          for (const rf of recordFolders) {
            if (UUID_RE.test(rf.name)) {
              // 嘗試比對維護記錄（用 albumFolderId）
              const record = (maintenance || []).find(r => r.albumFolderId === rf.id);
              let newName = '（找不到對應記錄）';
              let canFix = false;
              if (record) {
                newName = [
                  record.date || '',
                  (record.category || '維護').replace(/[/\\:*?"<>|]/g, '_').slice(0, 20),
                  record.id.slice(0, 6)
                ].filter(Boolean).join('_');
                canFix = true;
              }
              found.push({
                id: rf.id, oldName: rf.name, newName,
                path: `${propFolder.name}/維護記錄/`,
                type: 'maintenance', canFix,
              });
            }
          }
        }

        // 深入掃描：相簿子資料夾
        const albumFolder = subFolders.find(f => f.name === '相簿');
        if (albumFolder) {
          const albumSubs = await listFolders(albumFolder.id);
          for (const af of albumSubs) {
            if (UUID_RE.test(af.name) || OLD_PREFIX_RE.test(af.name)) {
              found.push({
                id: af.id, oldName: af.name, newName: '（舊格式子資料夾）',
                path: `${propFolder.name}/相簿/`,
                type: 'album', canFix: false,
              });
            }
          }
        }
      }

      setIssues(found);
      setProgress('');
    } catch (e) {
      console.error(e);
      setProgress('掃描失敗：' + e.message);
    } finally {
      setScanning(false);
    }
  };

  const fixAll = async () => {
    setFixing(true);
    const toFix = (issues || []).filter(i => i.canFix && !fixedIds.has(i.id));
    for (const issue of toFix) {
      try {
        await renameFile(issue.id, issue.newName);
        setFixedIds(prev => new Set([...prev, issue.id]));
      } catch (e) {
        console.error('更名失敗', issue.oldName, e);
      }
    }
    setFixing(false);
  };

  const fixable = (issues || []).filter(i => i.canFix && !fixedIds.has(i.id));
  const typeLabel = { maintenance: '維護記錄', 'old-prop': '物件資料夾', album: '相簿', 'unknown-prop': '未知物件' };
  const typeColor = { maintenance: '#58a6ff', 'old-prop': '#e3b341', album: '#3fb950', 'unknown-prop': '#f85149' };

  return (
    <div style={S.card}>
      <SectionTitle icon="🗂" title="Drive 資料夾整理"
        subtitle="掃描 Google Drive 中使用亂數 UUID 或舊版格式命名的資料夾，一鍵更名為可讀格式" />

      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={scan}
          disabled={scanning || fixing}
          style={{ padding: '8px 18px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', cursor: 'pointer', opacity: (scanning || fixing) ? 0.5 : 1 }}>
          {scanning ? '掃描中...' : '🔍 開始掃描'}
        </button>

        {fixable.length > 0 && (
          <button
            onClick={fixAll}
            disabled={fixing}
            style={{ padding: '8px 18px', background: 'rgba(63,185,80,0.15)', border: '1px solid rgba(63,185,80,0.3)', borderRadius: '8px', color: '#3fb950', fontSize: '13px', cursor: 'pointer', opacity: fixing ? 0.5 : 1 }}>
            {fixing ? '更名中...' : `✏️ 一鍵更名 (${fixable.length} 個)`}
          </button>
        )}

        {progress && (
          <span style={{ fontSize: '12px', color: '#6e7681' }}>{progress}</span>
        )}
      </div>

      {issues === null && !scanning && (
        <p style={{ fontSize: '13px', color: '#484f58', marginTop: '16px' }}>尚未掃描，點擊「開始掃描」檢查 Google Drive 資料夾結構。</p>
      )}

      {issues !== null && (
        <div style={{ marginTop: '16px' }}>
          {issues.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#3fb950', fontSize: '14px', background: 'rgba(63,185,80,0.06)', borderRadius: '8px', border: '1px solid rgba(63,185,80,0.2)' }}>
              ✅ 掃描完成，所有資料夾名稱均符合規範！
            </div>
          ) : (
            <div>
              <p style={{ fontSize: '12px', color: '#8b949e', marginBottom: '10px' }}>
                找到 {issues.length} 個需要處理的資料夾，其中 {fixable.length} 個可自動更名：
              </p>
              <div style={{ border: '1px solid #21262d', borderRadius: '8px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ background: '#0d1117' }}>
                      <th style={{ padding: '8px 12px', color: '#6e7681', textAlign: 'left', fontWeight: 600 }}>路徑</th>
                      <th style={{ padding: '8px 12px', color: '#6e7681', textAlign: 'left', fontWeight: 600 }}>原名稱</th>
                      <th style={{ padding: '8px 12px', color: '#6e7681', textAlign: 'left', fontWeight: 600 }}>更名為</th>
                      <th style={{ padding: '8px 12px', color: '#6e7681', textAlign: 'left', fontWeight: 600 }}>類型</th>
                      <th style={{ padding: '8px 12px', color: '#6e7681', textAlign: 'left', fontWeight: 600 }}>狀態</th>
                    </tr>
                  </thead>
                  <tbody>
                    {issues.map((issue, i) => {
                      const isDone = fixedIds.has(issue.id);
                      return (
                        <tr key={issue.id} style={{ background: i % 2 === 0 ? '#161b22' : '#0d1117', opacity: isDone ? 0.5 : 1 }}>
                          <td style={{ padding: '8px 12px', color: '#484f58', fontFamily: 'monospace' }}>{issue.path}</td>
                          <td style={{ padding: '8px 12px', color: '#f85149', fontFamily: 'monospace', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{issue.oldName}</td>
                          <td style={{ padding: '8px 12px', color: issue.canFix ? '#3fb950' : '#484f58', fontFamily: 'monospace' }}>{issue.newName}</td>
                          <td style={{ padding: '8px 12px' }}>
                            <span style={S.badge(typeColor[issue.type] || '#6e7681')}>{typeLabel[issue.type] || issue.type}</span>
                          </td>
                          <td style={{ padding: '8px 12px' }}>
                            {isDone
                              ? <span style={S.badge('#3fb950')}>✓ 完成</span>
                              : issue.canFix
                                ? <span style={S.badge('#58a6ff')}>可更名</span>
                                : <span style={S.badge('#6e7681')}>手動處理</span>
                            }
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {issues.some(i => !i.canFix) && (
                <p style={{ fontSize: '11px', color: '#484f58', marginTop: '8px' }}>
                  ⚠ 標示「手動處理」的資料夾因找不到對應資料，請自行至 Google Drive 確認是否需保留或刪除。
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 試算表 ID 設定 ───────────────────────────────────────────────────────────
const LS_KEY = 'rms_spreadsheet_id';

function SpreadsheetIdManager() {
  const currentStored = localStorage.getItem(LS_KEY) || '';
  const [value, setValue] = useState(currentStored);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const save = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setError('請輸入試算表 ID');
      return;
    }
    // Basic sanity check: Google Sheet IDs are 44-char alphanumeric strings
    if (!/^[A-Za-z0-9_-]{10,}$/.test(trimmed)) {
      setError('格式不正確，請貼上 Google Sheets URL 中 /d/ 後方的 ID 字串');
      return;
    }
    localStorage.setItem(LS_KEY, trimmed);
    clearSpreadsheetCache();
    setSaved(true);
    setError('');
    setTimeout(() => { setSaved(false); window.location.reload(); }, 1200);
  };

  const clear = () => {
    if (!window.confirm('確定要清除已儲存的試算表 ID？清除後系統將無法存取資料，需重新輸入 ID。')) return;
    localStorage.removeItem(LS_KEY);
    clearSpreadsheetCache();
    setValue('');
    setSaved(false);
  };

  return (
    <div style={S.card}>
      <SectionTitle icon="📋" title="試算表 ID 設定"
        subtitle="iOS PWA 的 localStorage 與 Safari 完全隔離，首次使用請手動貼上試算表 ID" />

      {HARDCODED_ID ? (
        <div style={{ padding: '12px 16px', background: 'rgba(35,134,54,0.1)', border: '1px solid rgba(35,134,54,0.3)', borderRadius: '8px', fontSize: '13px', color: '#3fb950' }}>
          ✅ 已由開發者在程式碼中設定固定試算表 ID，此欄位無效。
        </div>
      ) : (
        <>
          <div style={{ marginBottom: '12px' }}>
            <label style={S.label}>試算表 ID</label>
            <p style={{ fontSize: '11px', color: '#6e7681', marginBottom: '8px' }}>
              開啟 Google Sheets，複製網址中 <code style={{ background: '#161b22', padding: '1px 4px', borderRadius: '4px' }}>/spreadsheets/d/</code> 後方至 <code style={{ background: '#161b22', padding: '1px 4px', borderRadius: '4px' }}>/edit</code> 前方的字串
            </p>
            <input
              type="text"
              value={value}
              onChange={e => { setValue(e.target.value); setError(''); }}
              placeholder="例：1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
              style={{
                width: '100%', padding: '8px 12px', background: '#0d1117',
                border: `1px solid ${error ? '#f85149' : '#30363d'}`, borderRadius: '6px',
                color: '#e6edf3', fontSize: '13px', fontFamily: 'monospace', boxSizing: 'border-box'
              }}
            />
            {error && <p style={{ fontSize: '11px', color: '#f85149', marginTop: '4px' }}>{error}</p>}
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={save}
              style={{ padding: '8px 18px', background: 'linear-gradient(135deg,#1f6feb,#388bfd)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', cursor: 'pointer' }}>
              💾 儲存並重新載入
            </button>
            {currentStored && (
              <button
                onClick={clear}
                style={{ padding: '8px 14px', background: 'rgba(248,81,73,0.1)', border: '1px solid rgba(248,81,73,0.3)', borderRadius: '8px', color: '#f85149', fontSize: '13px', cursor: 'pointer' }}>
                清除
              </button>
            )}
            {saved && <span style={{ fontSize: '12px', color: '#3fb950' }}>✓ 已儲存，重新載入中...</span>}
          </div>

          {currentStored && (
            <p style={{ fontSize: '11px', color: '#484f58', marginTop: '10px' }}>
              目前已儲存：<code style={{ color: '#58a6ff' }}>{currentStored.slice(0, 20)}…</code>
            </p>
          )}
        </>
      )}
    </div>
  );
}

// ─── IMS 試算表 ID 設定（同步至盈佳投資管理系統）─────────────────────────────
function ImsSyncSettings() {
  const [value, setValue] = useState(localStorage.getItem(LS_IMS_ID_KEY) || '');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null); // { ok, msg }

  const save = () => {
    const trimmed = value.trim();
    if (trimmed && !/^[A-Za-z0-9_-]{10,}$/.test(trimmed)) {
      setError('格式不正確，請貼上 Google Sheets URL 中 /d/ 後方的 ID 字串');
      return;
    }
    if (trimmed) {
      localStorage.setItem(LS_IMS_ID_KEY, trimmed);
    } else {
      localStorage.removeItem(LS_IMS_ID_KEY);
    }
    setSaved(true);
    setError('');
    setTestResult(null);
    setTimeout(() => setSaved(false), 2000);
  };

  const test = async () => {
    // 先暫存目前輸入框的值（可能還沒按儲存）
    const trimmed = value.trim();
    if (trimmed) localStorage.setItem(LS_IMS_ID_KEY, trimmed);
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testImsConnection();
      setTestResult(result);
    } catch (e) {
      setTestResult({ ok: false, msg: e?.message || String(e) });
    } finally {
      setTesting(false);
    }
  };

  const currentStored = localStorage.getItem(LS_IMS_ID_KEY) || '';

  return (
    <div style={S.card}>
      <SectionTitle icon="🔗" title="盈佳投資系統 同步設定"
        subtitle="設定後，將房客租金標記為「已繳」時自動建立月收入；將房東租金標記為「已繳」時自動建立月支出" />

      <div style={{ marginBottom: '12px' }}>
        <label style={S.label}>盈佳投資管理系統 試算表 ID</label>
        <p style={{ fontSize: '11px', color: '#6e7681', marginBottom: '8px' }}>
          開啟盈佳系統的 Google Sheets，複製網址中
          <code style={{ background: '#0d1117', padding: '1px 4px', borderRadius: '4px', margin: '0 3px' }}>/spreadsheets/d/</code>
          後方的 ID 字串。留空則不同步。
        </p>
        <input
          type="text"
          value={value}
          onChange={e => { setValue(e.target.value); setError(''); setTestResult(null); }}
          placeholder="例：1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
          style={{
            width: '100%', padding: '8px 12px', background: '#0d1117',
            border: `1px solid ${error ? '#f85149' : '#30363d'}`, borderRadius: '6px',
            color: '#e6edf3', fontSize: '13px', fontFamily: 'monospace', boxSizing: 'border-box'
          }}
        />
        {error && <p style={{ fontSize: '11px', color: '#f85149', marginTop: '4px' }}>{error}</p>}
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={save}
          style={{ padding: '8px 18px', background: 'linear-gradient(135deg,#1a7f37,#2ea043)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', cursor: 'pointer' }}>
          💾 儲存
        </button>
        <button
          onClick={test}
          disabled={testing || !value.trim()}
          style={{ padding: '8px 18px', background: 'rgba(88,166,255,0.12)', border: '1px solid rgba(88,166,255,0.3)', borderRadius: '8px', color: '#58a6ff', fontSize: '13px', cursor: testing ? 'default' : 'pointer', opacity: (!value.trim() || testing) ? 0.5 : 1 }}>
          {testing ? '連線中...' : '🔌 測試連線'}
        </button>
        {currentStored && (
          <button
            onClick={() => { localStorage.removeItem(LS_IMS_ID_KEY); setValue(''); setTestResult(null); }}
            style={{ padding: '8px 14px', background: 'rgba(248,81,73,0.1)', border: '1px solid rgba(248,81,73,0.3)', borderRadius: '8px', color: '#f85149', fontSize: '13px', cursor: 'pointer' }}>
            清除
          </button>
        )}
        {saved && <span style={{ fontSize: '12px', color: '#3fb950' }}>✓ 已儲存</span>}
      </div>

      {testResult && (
        <div style={{
          marginTop: '10px', padding: '10px 14px', borderRadius: '8px',
          background: testResult.ok ? 'rgba(35,134,54,0.1)' : 'rgba(248,81,73,0.1)',
          border: `1px solid ${testResult.ok ? 'rgba(35,134,54,0.3)' : 'rgba(248,81,73,0.3)'}`,
          color: testResult.ok ? '#3fb950' : '#f85149', fontSize: '12px',
        }}>
          {testResult.msg}
        </div>
      )}

      {currentStored && !testResult && (
        <div style={{ marginTop: '10px', padding: '8px 12px', background: 'rgba(35,134,54,0.08)', border: '1px solid rgba(35,134,54,0.2)', borderRadius: '6px', fontSize: '11px' }}>
          <span style={{ color: '#6e7681' }}>已連結 IMS：</span>
          <code style={{ color: '#3fb950' }}>{currentStored.slice(0, 20)}…</code>
          <span style={{ color: '#6e7681', marginLeft: '8px' }}>同步功能已啟用 ✓</span>
        </div>
      )}
    </div>
  );
}

// ─── 快取管理 ─────────────────────────────────────────────────────────────────
function CacheManager() {
  const [cleared, setCleared] = useState(false);

  const clearCache = () => {
    if (!window.confirm('確定要清除快取？這會同時移除已儲存的試算表 ID，需重新前往「試算表 ID 設定」重新輸入。')) return;
    localStorage.removeItem('rms_root_folder_id');
    localStorage.removeItem('rms_spreadsheet_id');
    clearSpreadsheetCache();
    setCleared(true);
    setTimeout(() => setCleared(false), 3000);
  };

  return (
    <div style={S.card}>
      <SectionTitle icon="🗄" title="快取管理"
        subtitle="若 Google Drive 資料夾或試算表重新命名/移動後系統無法存取，可清除快取讓系統重新搜尋" />
      <div className="flex items-center gap-3">
        <button
          onClick={clearCache}
          style={{ padding: '8px 18px', background: 'rgba(248,81,73,0.12)', border: '1px solid rgba(248,81,73,0.3)', borderRadius: '8px', color: '#f85149', fontSize: '13px', cursor: 'pointer' }}>
          🗑 清除 Drive & 試算表快取
        </button>
        {cleared && <span style={{ fontSize: '12px', color: '#3fb950' }}>✓ 快取已清除，下次操作時將重新搜尋</span>}
      </div>
      <p style={{ fontSize: '11px', color: '#484f58', marginTop: '10px' }}>
        快取清除後，下次存取 Google Sheets 或 Drive 時系統會重新搜尋資料夾，不影響任何資料。
      </p>
    </div>
  );
}

// ─── 主頁面 ───────────────────────────────────────────────────────────────────
export default function Settings() {
  const { data, SHEETS, loadSheet } = useApp();

  // 確保維護記錄已載入（用於比對 albumFolderId）
  const maintenance = data.maintenance || [];

  return (
    <div style={{ maxWidth: '900px' }}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={S.page}>系統設定</h2>
      </div>

      <SpreadsheetIdManager />
      <ImsSyncSettings />
      <DriveCleanup maintenance={maintenance} />
      <CacheManager />
    </div>
  );
}

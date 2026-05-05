// ═══════════════════════════════════════════════════════════════════════════════
// 贏家甄選不動產管理系統 — 通知系統
// Google Apps Script
//
// 版本：v1.7（2026-04-18）
//
// 修改紀錄：
// #001 (2026-04-18) 初版（sendMonthlyReport / LINE / Gmail）
// #002 (2026-04-18) 修正房東合約（master_leases）物件名稱/金額/狀態載入失敗
//                   - 擴充 propertyName / amount / status 欄位 fallback
//                   - 擴充 activeStatuses 中文字串比對
//                   - 房東合約狀態改用 getStr 統一取值
// #003 (2026-04-18) 修正房東繳款狀態永遠顯示未繳
//                   - 房東繳款紀錄改讀 landlord_rent_records（不再共用 rent_records）
//                   - _doSendReport 新增讀取 landlordRentRecords
//                   - buildLandlordItems 改用獨立的 landlordRentRecords 參數
//                   - findRentRecord 擴充 contractId/year/month 欄位 fallback
//                     （支援 masterLeaseId / leaseId / 合約編號 / 年 / 月 等）
//                   - isRecordPaid 擴充狀態關鍵字與付款日欄位 fallback
// #004 (2026-04-18) 支援 landlord_rent_records.status 四種狀態值
//                   已繳 / 未繳 / 部分繳納 / 逾期
//                   - 新增 getRecordStatus() 取原始狀態字串
//                   - item 物件新增 rawStatus 欄位
//                   - LINE / Gmail 顯示忠實呈現資料庫原始狀態
// #005 (2026-04-18) 根據 diagnose 實際 schema 重構房東合約查詢
//                   - 房東合約跨表 JOIN 到 properties（via propertyId）
//                   - _doSendReport 新增讀取 properties 並建立 propertyMap
//                   - buildLandlordItems 接收 propertyMap 作為第 4 參數
//                   - 物件名稱改從 properties.name（+ address 輔助）
//                   - 金額改用 master_leases.monthlyRent，管理費/停車費取自 properties
//                   - 繳款日優先使用 master_leases.paymentDueDay（原本從 startDate 推算）
// #006 (2026-04-18) diagnose() 擴充為全覆蓋版
//                   - 一次列印七張工作表的欄位與第一筆範例
//                   - 新增交叉檢查：master_leases.id 能否配到 landlord_rent_records
//                   - 自動找出兩表的關聯欄位（用來判斷 contractId 欄位名）
// #007 (2026-04-18) 根據 diagnose 結果優化 — landlord_rent_records 自帶展示欄位
//                   發現：landlord_rent_records 已有 propertyName/landlordName/amount
//                   - 物件名稱、房東姓名、金額優先從當月 rent_record 取
//                   - master_leases + properties/landlords 降為 fallback
//                   - 增加找不到當月紀錄時的 debug log（Logger 輸出提示）
// #008 (2026-04-18) notification_recipients 工作表支援 lineUserId 欄位
//                   - 新增 getLineUserIds(ss) 從工作表讀取所有 LINE User ID
//                   - _doSendReport 改為對每個 lineUserId 個別推播
//                   - 無工作表資料時 fallback 至 Script Properties LINE_USER_ID
//                   - 工作表格式：email 欄 + lineUserId 欄（兩欄各自獨立，可只填其一）
//
// 功能：
// 1. 讀取當月所有有效合約繳款狀態，發送 Gmail + LINE 通知
// 2. 房客合約（contracts）+ 房東合約（master_lease）
//
// Script Properties:
// SPREADSHEET_ID             = <試算表 ID>
// LINE_CHANNEL_ACCESS_TOKEN  = <LINE Bot Channel Access Token>
// LINE_USER_ID               = <單一推播 User ID>（選填，工作表有填則優先用工作表）
// GMAIL_RECIPIENT            = <收件信箱>（選填，工作表有填則優先用工作表）
//
// notification_recipients 工作表欄位：
//   email      — Gmail 收件人（留空則跳過）
//   lineUserId — LINE 推播對象（留空則跳過，填 Uxxxxxxxxx 格式）
// ═══════════════════════════════════════════════════════════════════════════════

var SPREADSHEET_NAME = '贏家甄選不動產管理系統';
var LINE_API_URL = 'https://api.line.me/v2/bot/message/push';

// ═══════════════════════════════════════════════════════════════════════════════
// 主入口
// ═══════════════════════════════════════════════════════════════════════════════
function sendMonthlyReport() { _doSendReport(false); }
function testNotification() { _doSendReport(true); }

function _doSendReport(testMode) {
 var ss = getSpreadsheet();
 if (!ss) { Logger.log('找不到試算表：' + SPREADSHEET_NAME); return; }

 var now = new Date(); now.setHours(0, 0, 0, 0);
 var year = now.getFullYear();
 var month = now.getMonth() + 1;

 var rentRecords = getSheetData(ss, 'rent_records');                    // 房客繳款紀錄
 var landlordRentRecords = getSheetData(ss, 'landlord_rent_records');   // 房東繳款紀錄（獨立）
 var contracts = getSheetData(ss, 'contracts');
 var tenants = getSheetData(ss, 'tenants');
 var masterLeases = getSheetData(ss, 'master_leases');
 var landlords = getSheetData(ss, 'landlords');
 var properties = getSheetData(ss, 'properties');                       // 物件資料（物件名稱/管理費/停車費）

 // 建立查找表
 var tenantMap = buildMap(tenants, 'id');
 var landlordMap = buildMap(landlords, 'id');
 var propertyMap = buildMap(properties, 'id');

 // 所有有效房客合約（含繳款狀態）
 var tenantItems = buildTenantItems(contracts, rentRecords, tenantMap, now, year, month);

 // 所有有效房東合約（含繳款狀態）— 使用房東專屬繳款表 + properties 跨表查詢
 var landlordItems = buildLandlordItems(masterLeases, landlordRentRecords, landlordMap, propertyMap, now, year, month);

 Logger.log('房客合約：' + tenantItems.length + ' 筆，房東合約：' + landlordItems.length + ' 筆');

 // LINE
 var props = PropertiesService.getScriptProperties();
 var token = props.getProperty('LINE_CHANNEL_ACCESS_TOKEN') || 'Kygtm/uuCahT0hbA46OKkyPYS/5R9jLXZv0vTOlqC1UGezxCzHyp0u+b3zZ46IU9o5VO20EBslcdLMPFZio9BGShlfh4Nq72+Z+RGdOs/YIaOPXveFFaWfKac2ACl/YM/FOLTKojiQJwC5X6XptqvgdB04t89/1O/w1cDnyilFU=';
 var lineMsg = buildLineMessage(year, month, tenantItems, landlordItems);

 // 優先從 notification_recipients 工作表讀取 lineUserId；無資料則 fallback 至 Script Properties
 var lineUserIds = getLineUserIds(ss);
 if (lineUserIds.length === 0) {
   var fallbackId = props.getProperty('LINE_USER_ID') || 'U30b437b90511642acc64286e51e8f3b6';
   lineUserIds = [fallbackId];
   Logger.log('LINE 名單為空，fallback 至：' + fallbackId);
 }
 lineUserIds.forEach(function(uid) {
   sendLineMessage(token, uid, lineMsg);
 });

 // Gmail
 var recipients = getNotificationRecipients(ss);
 if (recipients.length === 0) {
   recipients = [props.getProperty('GMAIL_RECIPIENT') || Session.getActiveUser().getEmail()];
   Logger.log('通知名單為空，fallback 至：' + recipients[0]);
 }
 var subject = '【贏家甄選】' + year + '年' + month + '月 房租狀況報表';
 var htmlBody = buildEmailBody(year, month, tenantItems, landlordItems);
 recipients.forEach(function(email) {
   GmailApp.sendEmail(email, subject, '', { htmlBody: htmlBody });
   Logger.log('Gmail 已寄出至：' + email);
 });

 Logger.log('通知已寄出');
}


// ═══════════════════════════════════════════════════════════════════════════════
// 建立房客合約清單（所有有效合約）
// ═══════════════════════════════════════════════════════════════════════════════
function buildTenantItems(contracts, rentRecords, tenantMap, today, year, month) {
 var activeStatuses = ['active', '生效中', '有效', 'Active'];
 var skipStatuses = ['提前解約', '到期解約', '終止'];

 return contracts
 .filter(function(c) {
 var s = String(c['status'] || c['contractStatus'] || '').trim();
 return activeStatuses.indexOf(s) > -1 && skipStatuses.indexOf(s) === -1;
 })
 .map(function(c) {
 var contractId = String(c['id'] || '').trim();

 // 取得本月 rent_record
 var rec = findRentRecord(rentRecords, contractId, year, month);
 var paid = isRecordPaid(rec);
 var rawStatus = getRecordStatus(rec);

 // 繳款日：優先 rent_records.dueDate，其次從 startDate 取日
 var dueDay = getDueDay(rec, c);
 var dueDate = new Date(year, month - 1, dueDay); dueDate.setHours(0,0,0,0);
 var daysUntilDue = Math.round((dueDate - today) / 86400000);

 // 合約到期
 var endDate = c['endDate'] ? new Date(c['endDate']) : null;
 var daysToEnd = endDate ? Math.round((endDate - today) / 86400000) : null;

 // 房客姓名
 var tenantId = String(c['tenantId'] || '').trim();
 var personName = String(c['tenantName'] || '').trim();
 if (!personName && tenantId && tenantMap[tenantId]) {
 personName = String(tenantMap[tenantId]['name'] || tenantId);
 }

 // 金額
 var amount = getNum(c, ['rentAmount','rent_amount','月租費']) +
 getNum(c, ['managementFee','management_fee','管理費']) +
 getNum(c, ['motoParkingFee','moto_parking_fee','機車停車費','摩托車停車費']) +
 getNum(c, ['carParkingFee','car_parking_fee','汽車停車費']);

 return {
 propertyName: String(c['propertyName'] || '').trim(),
 personName: personName,
 dueDay: dueDay,
 daysUntilDue: daysUntilDue,
 amount: amount,
 paid: paid,
 rawStatus: rawStatus,
 endDate: endDate,
 daysToEnd: daysToEnd
 };
 });
}


// ═══════════════════════════════════════════════════════════════════════════════
// 建立房東合約清單（所有有效合約）
// ═══════════════════════════════════════════════════════════════════════════════
function buildLandlordItems(masterLeases, rentRecords, landlordMap, propertyMap, today, year, month) {
 var activeStatuses2 = ['active','Active','ACTIVE','生效中','有效','生效','執行中','進行中','在約','使用中'];

 return masterLeases
 .filter(function(m) {
 // 實際 schema 中 master_leases 同時有 status 與 contractStatus 兩欄
 var s = getStr(m, ['status','contractStatus']);
 return activeStatuses2.indexOf(s) > -1;
 })
 .map(function(m) {
 var contractId = String(m['id'] || '').trim();

 // ── 當月繳款紀錄（landlord_rent_records）— 主要資料源
 var rec = findRentRecord(rentRecords, contractId, year, month);
 var paid = isRecordPaid(rec);
 var rawStatus = getRecordStatus(rec);

 if (!rec) {
   Logger.log('[房東合約] ' + contractId + ' 找不到 ' + year + '/' + month + ' 的 landlord_rent_records 紀錄');
 }

 // ── 繳款日：優先 rec.dueDate → master_leases.paymentDueDay → startDate 推算
 var dueDay;
 if (rec && rec['dueDate']) {
   var d = new Date(rec['dueDate']);
   dueDay = !isNaN(d.getTime()) ? d.getDate() : getDueDay(rec, m);
 } else {
   dueDay = getDueDay(rec, m);
 }
 var dueDate = new Date(year, month - 1, dueDay); dueDate.setHours(0,0,0,0);
 var daysUntilDue = Math.round((dueDate - today) / 86400000);

 // ── 合約到期
 var endDateRaw = m['endDate'] || null;
 var endDate = endDateRaw ? new Date(endDateRaw) : null;
 var daysToEnd = endDate && !isNaN(endDate.getTime()) ? Math.round((endDate - today) / 86400000) : null;

 // ── 物件名稱：rec.propertyName（優先） → properties.name（fallback） → address
 var displayName = (rec && String(rec['propertyName'] || '').trim()) || '';
 if (!displayName) {
   var propertyId = String(m['propertyId'] || '').trim();
   var property = (propertyId && propertyMap[propertyId]) ? propertyMap[propertyId] : {};
   displayName = String(property['name'] || property['address'] || '').trim() || '(未指定物件)';
 }

 // ── 房東姓名：rec.landlordName（優先） → landlords.name（fallback）
 var personName = (rec && String(rec['landlordName'] || '').trim()) || '';
 if (!personName) {
   var landlordId = String(m['landlordId'] || '').trim();
   if (landlordId && landlordMap[landlordId]) {
     personName = String(landlordMap[landlordId]['name'] || landlordId);
   }
 }

 // ── 金額：rec.amount（當月應收，優先） → master_leases.monthlyRent（fallback）
 var amount = 0;
 if (rec) amount = Number(rec['amount']) || 0;
 if (!amount) amount = getNum(m, ['monthlyRent','rentAmount','rent_amount']);

 return {
 propertyName: displayName,
 personName: personName,
 dueDay: dueDay,
 daysUntilDue: daysUntilDue,
 amount: amount,
 paid: paid,
 rawStatus: rawStatus,
 endDate: endDate,
 daysToEnd: daysToEnd
 };
 });
}


// ═══════════════════════════════════════════════════════════════════════════════
// LINE 訊息格式（依您的樣本）
// ═══════════════════════════════════════════════════════════════════════════════
function buildLineMessage(year, month, tenantItems, landlordItems) {
 var lines = [];
 lines.push('[' + year + '年' + month + '月] 房租狀況');

 function appendItem(item) {
 lines.push('');
 lines.push(item.propertyName + ' - ' + item.personName);
 lines.push('繳款日: ' + year + '/' + month + '/' + item.dueDay);
 lines.push('金額: NT$' + formatCurrency(item.amount));
 if (item.paid) {
 lines.push('[OK] 已繳款');
 } else if (item.rawStatus === '部分繳納') {
 lines.push('[部分] 部分繳納' + (item.daysUntilDue < 0 ? '（已逾 ' + Math.abs(item.daysUntilDue) + ' 天）' : ''));
 } else if (item.rawStatus === '逾期' || item.daysUntilDue < 0) {
 lines.push('[逾期] 未繳 - 已逾 ' + Math.max(Math.abs(item.daysUntilDue), 1) + ' 天');
 } else if (item.daysUntilDue > 0) {
 lines.push('[!!] 尚未繳 - 還有 ' + item.daysUntilDue + ' 天');
 } else {
 lines.push('[!!] 尚未繳 - 今天到期');
 }
 if (item.endDate && item.daysToEnd !== null) {
 lines.push('合約到期: ' + formatDateDash(item.endDate) + '（剩 ' + item.daysToEnd + ' 天）');
 }
 }

 if (tenantItems.length > 0) {
 lines.push('');
 lines.push('【房客合約】');
 tenantItems.forEach(appendItem);
 }

 if (landlordItems.length > 0) {
 lines.push('');
 lines.push('【房東合約】');
 landlordItems.forEach(appendItem);
 }

 lines.push('');
 lines.push('---');
 lines.push('贏家甄選資產管理系統 自動通知');
 return lines.join('\n');
}


// ═══════════════════════════════════════════════════════════════════════════════
// Gmail 報表（列出所有有效合約狀態，不含到期警示）
// ═══════════════════════════════════════════════════════════════════════════════
function buildEmailBody(year, month, tenantItems, landlordItems) {
 var html = '<div style="font-family:Arial,sans-serif;max-width:900px;">';
 html += '<h2 style="color:#2c3e50;"> 贏家甄選 ' + year + '年' + month + '月 房租狀況</h2>';

 html += '<h3 style="color:#2980b9; border-bottom:2px solid #2980b9; padding-bottom:4px;"> 房客合約</h3>';
 html += tenantItems.length > 0
 ? buildHtmlTable(tenantItems, year, month)
 : '<p style="color:#7f8c8d;">無有效房客合約</p>';

 html += '<h3 style="color:#8e44ad; border-bottom:2px solid #8e44ad; padding-bottom:4px; margin-top:30px;"> 房東合約</h3>';
 html += landlordItems.length > 0
 ? buildHtmlTable(landlordItems, year, month)
 : '<p style="color:#7f8c8d;">無有效房東合約</p>';

 html += '<br><p style="color:#95a5a6;font-size:12px;">此郵件由 Google Apps Script 自動發送。贏家甄選不動產管理系統</p></div>';
 return html;
}

function buildHtmlTable(items, year, month) {
 var html = '<table border="1" cellpadding="9" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px;">';
 html += '<tr style="background:#2c3e50;color:white;text-align:left;">';
 html += '<th>物件名稱</th><th>姓名</th><th>繳款日</th><th>金額</th><th>狀態</th><th>合約到期</th></tr>';

 items.forEach(function(item) {
 var isPartial = item.rawStatus === '部分繳納';
 var isOverdue = item.rawStatus === '逾期' || (!item.paid && item.daysUntilDue < 0);

 var rowColor = item.paid
 ? '#eafaf1'
 : isPartial ? '#fff9e6'
 : isOverdue ? '#fdecea'
 : item.daysUntilDue <= 3 ? '#fef5e7'
 : '#ffffff';

 var statusHtml;
 if (item.paid) {
 statusHtml = '<span style="color:#27ae60;font-weight:bold;"> [OK] 已繳款</span>';
 } else if (isPartial) {
 statusHtml = '<span style="color:#d68910;font-weight:bold;"> [部分] 部分繳納' +
              (item.daysUntilDue < 0 ? '（已逾 ' + Math.abs(item.daysUntilDue) + ' 天）' : '') + '</span>';
 } else if (isOverdue) {
 statusHtml = '<span style="color:#c0392b;font-weight:bold;"> [逾期] 未繳 - 已逾 ' + Math.max(Math.abs(item.daysUntilDue), 1) + ' 天</span>';
 } else if (item.daysUntilDue > 0) {
 statusHtml = '<span style="color:#e67e22;font-weight:bold;"> [!!] 尚未繳 - 還有 ' + item.daysUntilDue + ' 天</span>';
 } else {
 statusHtml = '<span style="color:#e74c3c;font-weight:bold;"> [!!] 今天到期！尚未繳</span>';
 }

 var endStr = (item.endDate && item.daysToEnd !== null)
 ? formatDateDash(item.endDate) + '<br><small>（剩 ' + item.daysToEnd + ' 天）</small>'
 : '-';

 html += '<tr style="background:' + rowColor + ';">';
 html += '<td>' + item.propertyName + '</td>';
 html += '<td>' + item.personName + '</td>';
 html += '<td>' + year + '/' + month + '/' + item.dueDay + '</td>';
 html += '<td>NT$' + formatCurrency(item.amount) + '</td>';
 html += '<td>' + statusHtml + '</td>';
 html += '<td>' + endStr + '</td>';
 html += '</tr>';
 });

 html += '</table>';
 return html;
}


// ═══════════════════════════════════════════════════════════════════════════════
// 工具函式
// ═══════════════════════════════════════════════════════════════════════════════
function buildMap(arr, keyField) {
 var map = {};
 arr.forEach(function(item) {
 var k = String(item[keyField] || '').trim();
 if (k) map[k] = item;
 });
 return map;
}

function findRentRecord(rentRecords, contractId, year, month) {
 return rentRecords.find(function(r) {
   var rid = String(
     r['contractId'] || r['contract_id'] ||
     r['masterLeaseId'] || r['master_lease_id'] ||
     r['leaseId'] || r['lease_id'] ||
     r['合約編號'] || r['合約id'] || r['合約ID'] || ''
   ).trim();
   var ry = parseInt(r['year'] || r['年'] || r['年度']);
   var rm = parseInt(r['month'] || r['月'] || r['月份']);
   return rid === contractId && ry === year && rm === month;
 });
}

function isRecordPaid(rec) {
 if (!rec) return false;
 var s = getRecordStatus(rec);
 var paidKeywords = ['paid','Paid','PAID','已繳','已付','已繳款','已付款','完成','完繳'];
 if (paidKeywords.indexOf(s) > -1) return true;
 return !!(rec['paidDate'] || rec['paid_date'] || rec['繳款日'] || rec['實繳日'] || rec['付款日']);
}

// 取得 rent_record 的原始狀態字串（已繳 / 未繳 / 部分繳納 / 逾期 等）
function getRecordStatus(rec) {
 if (!rec) return '';
 return String(rec['status'] || rec['狀態'] || rec['繳款狀態'] || '').trim();
}

function getDueDay(rec, contract) {
 // 1. 優先使用合約上的 paymentDueDay 欄位（master_leases 有此欄）
 var pd = parseInt(contract['paymentDueDay']);
 if (!isNaN(pd) && pd >= 1 && pd <= 31) return pd;
 // 2. 次之從 startDate 推算（例如 3/16 簽約 → 每月 16 號到期）
 if (contract['startDate']) {
 var s = contract['startDate'] instanceof Date ? contract['startDate'] : new Date(contract['startDate']);
 if (!isNaN(s.getTime())) return s.getDate();
 }
 return 1;
}

function getStr(obj, keys) {
  for (var i = 0; i < keys.length; i++) {
    var v = String(obj[keys[i]] || '').trim();
    if (v) return v;
  }
  return '';
}

function getNum(obj, keys) {
 for (var i = 0; i < keys.length; i++) {
 var v = Number(obj[keys[i]]);
 if (!isNaN(v) && v !== 0) return v;
 }
 return 0;
}

function formatDateDash(dateVal) {
 if (!dateVal) return '';
 var d = (dateVal instanceof Date) ? dateVal : new Date(dateVal);
 if (isNaN(d.getTime())) return String(dateVal);
 return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}

function formatDateYMD(dateVal) {
 if (!dateVal) return '';
 var d = (dateVal instanceof Date) ? dateVal : new Date(dateVal);
 if (isNaN(d.getTime())) return String(dateVal);
 return d.getFullYear() + '/' + String(d.getMonth()+1).padStart(2,'0') + '/' + String(d.getDate()).padStart(2,'0');
}

function formatCurrency(amount) {
 return (Number(amount) || 0).toLocaleString('zh-TW');
}


// ═══════════════════════════════════════════════════════════════════════════════
// 通知收件人清單（讀取 notification_recipients 工作表）
//
// 工作表格式範例：
//   email                   | lineUserId
//   jasonrobotai@gmail.com  | U30b437b90511642acc64286e51e8f3b6
//   other@example.com       | Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
//   (留空)                  | Uyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy  ← 只收 LINE 不收 Gmail
//   other2@example.com      | (留空)                             ← 只收 Gmail 不收 LINE
// ═══════════════════════════════════════════════════════════════════════════════
function getNotificationRecipients(ss) {
 var rows = getSheetData(ss, 'notification_recipients');
 return rows
   .map(function(r) { return String(r['email'] || '').trim(); })
   .filter(function(e) { return e && e.indexOf('@') > -1; });
}

// LINE User ID 清單（讀取 notification_recipients 工作表的 lineUserId 欄）
function getLineUserIds(ss) {
 var rows = getSheetData(ss, 'notification_recipients');
 return rows
   .map(function(r) { return String(r['lineUserId'] || r['line_user_id'] || r['LINE_USER_ID'] || '').trim(); })
   .filter(function(uid) { return uid && uid.indexOf('U') === 0 && uid.length > 10; });
}


// ═══════════════════════════════════════════════════════════════════════════════
// 取得試算表
// ═══════════════════════════════════════════════════════════════════════════════
function getSpreadsheet() {
 var props = PropertiesService.getScriptProperties();
 var ssId = props.getProperty('SPREADSHEET_ID');
 if (ssId) {
 try { return SpreadsheetApp.openById(ssId); } catch(e) { Logger.log('openById 失敗：' + e.message); }
 }
 var files = DriveApp.getFilesByName(SPREADSHEET_NAME);
 if (files.hasNext()) return SpreadsheetApp.open(files.next());
 return null;
}


// ═══════════════════════════════════════════════════════════════════════════════
// 工作表 → 物件陣列
// ═══════════════════════════════════════════════════════════════════════════════
function getSheetData(ss, sheetName) {
 var sheet = ss.getSheetByName(sheetName);
 if (!sheet) { Logger.log('找不到工作表：' + sheetName); return []; }
 var data = sheet.getDataRange().getValues();
 if (data.length < 2) return [];
 var headers = data[0];
 return data.slice(1).map(function(row) {
 var obj = {};
 headers.forEach(function(h, i) { obj[h] = row[i]; });
 return obj;
 });
}


// ═══════════════════════════════════════════════════════════════════════════════
// 發送 LINE
// ═══════════════════════════════════════════════════════════════════════════════
function sendLineMessage(token, userId, message) {
 if (!token || !userId) { Logger.log('LINE 設定不完整，跳過'); return; }
 try {
 var response = UrlFetchApp.fetch(LINE_API_URL, {
 method: 'post', contentType: 'application/json',
 headers: { 'Authorization': 'Bearer ' + token },
 payload: JSON.stringify({ to: userId, messages: [{ type: 'text', text: message }] }),
 muteHttpExceptions: true
 });
 var code = response.getResponseCode();
 Logger.log('LINE 回應 HTTP ' + code + '：' + response.getContentText());
 } catch(e) {
 Logger.log('LINE 例外：' + e.message);
 }
}


// ═══════════════════════════════════════════════════════════════════════════════
// Webhook（取得 LINE User ID）
// ═══════════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════════
// 診斷工具 — 列出各工作表欄位與第一筆範例
// 用途：檢查房東合約相關欄位對應是否正確
// ═══════════════════════════════════════════════════════════════════════════════
function diagnose() {
  var ss = getSpreadsheet();
  if (!ss) { Logger.log('找不到試算表'); return; }

  // 要檢查的工作表清單（依重要性排序）
  var sheetsToCheck = [
    'master_leases',          // 房東合約主檔
    'landlord_rent_records',  // 房東繳款紀錄（付款狀態來源）
    'landlords',              // 房東資料
    'properties',             // 物件資料（name/address 跨表查詢用）
    'contracts',              // 房客合約
    'rent_records',           // 房客繳款紀錄
    'tenants'                 // 房客資料
  ];

  sheetsToCheck.forEach(function(name) {
    var sh = ss.getSheetByName(name);
    if (!sh) {
      Logger.log('[×] 找不到工作表：' + name);
      return;
    }
    var data = getSheetData(ss, name);
    Logger.log('─────────────────────────────────');
    Logger.log('[sheet] ' + name + '（共 ' + data.length + ' 筆）');
    if (data.length === 0) { Logger.log('  (無資料)'); return; }
    Logger.log('  欄位：' + Object.keys(data[0]).join(' | '));
    Logger.log('  第一筆：' + JSON.stringify(data[0]).substring(0, 500));
  });

  // 列出所有工作表名稱（以防清單有遺漏）
  Logger.log('─────────────────────────────────');
  var allSheets = ss.getSheets().map(function(s){ return s.getName(); });
  Logger.log('[全部工作表] ' + allSheets.join(' | '));

  // 關鍵交叉檢查：master_leases 第一筆 → 能否在 landlord_rent_records 找到對應？
  Logger.log('─────────────────────────────────');
  Logger.log('[交叉檢查] master_leases ↔ landlord_rent_records');
  var ml = getSheetData(ss, 'master_leases');
  var lrr = getSheetData(ss, 'landlord_rent_records');
  if (ml.length > 0 && lrr.length > 0) {
    var sampleId = String(ml[0]['id'] || '').trim();
    Logger.log('  master_leases[0].id = ' + sampleId);
    Logger.log('  landlord_rent_records[0] 所有鍵 = ' + Object.keys(lrr[0]).join(' | '));
    // 嘗試找出 landlord_rent_records 中能配到 sampleId 的欄位
    var matchedField = null;
    Object.keys(lrr[0]).forEach(function(k) {
      for (var i = 0; i < lrr.length; i++) {
        if (String(lrr[i][k] || '').trim() === sampleId) {
          matchedField = k;
          Logger.log('  [✓] 配對成功：landlord_rent_records.' + k + ' = ' + sampleId + '（第 ' + (i+1) + ' 筆）');
          break;
        }
      }
      if (matchedField) return;
    });
    if (!matchedField) Logger.log('  [!] 找不到任何欄位值 = ' + sampleId + '（合約ID對不上，需確認關聯欄位名稱）');
  }
}

function doPost(e) {
 try {
 var events = JSON.parse(e.postData.contents).events;
 if (events && events.length > 0) {
 PropertiesService.getScriptProperties().setProperty('LINE_USER_ID', events[0].source.userId);
 }
 return ContentService.createTextOutput('OK');
 } catch(err) { return ContentService.createTextOutput('Error'); }
}                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
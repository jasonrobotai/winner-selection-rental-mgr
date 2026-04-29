// ═══════════════════════════════════════════════════════════════════════════════
// 贏家甄選不動產管理系統 — 通知系統
// Google Apps Script
//
// 功能：
//   1. 讀取當月未繳租金記錄，發送 Gmail + LINE 通知
//   2. 讀取房客合約（contracts），列出 90 天內到期合約（跳過提前解約／到期解約）
//   3. 讀取房東主租合約（master_leases），列出 90 天內到期合約
//
// 設定方式（Apps Script → Project Settings → Script properties）：
//   SPREADSHEET_ID            = <Google Sheets 試算表 ID>（優先使用）
//   LINE_CHANNEL_ACCESS_TOKEN = <LINE Channel Access Token>
//   LINE_USER_ID              = <推播目標 User ID>
//
// 觸發條件建議：每月 1 日或每週一執行 sendMonthlyReport()
// ═══════════════════════════════════════════════════════════════════════════════

// ─── 常數設定 ─────────────────────────────────────────────────────────────────
var SPREADSHEET_NAME     = '贏家甄選不動產管理系統';
var CONTRACT_EXPIRY_DAYS = 90;              // 幾天內到期視為「即將到期」
var LINE_API_URL         = 'https://api.line.me/v2/bot/message/push';

// ─────────────────────────────────────────────────────────────────────────────


// ═══════════════════════════════════════════════════════════════════════════════
// 主入口：發送月報通知（給所有收件人）
// ═══════════════════════════════════════════════════════════════════════════════
function sendMonthlyReport() {
  _doSendReport(false);
}


// ═══════════════════════════════════════════════════════════════════════════════
// 測試函數：只發給第一位收件人，方便驗證格式
// ═══════════════════════════════════════════════════════════════════════════════
function testNotification() {
  _doSendReport(true);
}


// ═══════════════════════════════════════════════════════════════════════════════
// 內部：執行報告邏輯
//   testMode = true  → 只寄給第一位收件人
//   testMode = false → 寄給所有收件人
// ═══════════════════════════════════════════════════════════════════════════════
function _doSendReport(testMode) {
  var ss = getSpreadsheet();
  if (!ss) {
    Logger.log('找不到試算表：' + SPREADSHEET_NAME);
    return;
  }

  var now   = new Date();
  var year  = now.getFullYear();
  var month = now.getMonth() + 1;

  // ── 讀取各工作表資料 ──────────────────────────────────────────────────────
  var rentRecords  = getSheetData(ss, 'rent_records');
  var contracts    = getSheetData(ss, 'contracts');
  var masterLeases = getSheetData(ss, 'master_leases');
  var tenants      = getSheetData(ss, 'tenants');
  var landlords    = getSheetData(ss, 'landlords');
  var properties   = getSheetData(ss, 'properties');

  // ── 處理資料 ──────────────────────────────────────────────────────────────
  var unpaidRent         = getUnpaidRent(rentRecords, contracts, year, month);
  var tenantExpiryList   = getTenantContractsExpiringSoon(contracts, tenants, properties, CONTRACT_EXPIRY_DAYS);
  var landlordExpiryList = getLandlordLeasesExpiringSoon(masterLeases, landlords, properties, CONTRACT_EXPIRY_DAYS);

  // ── 收件人清單（testMode 只取第一位）──────────────────────────────────────
  var allRecipients = getNotificationRecipients(ss);
  var recipients    = testMode ? allRecipients.slice(0, 1) : allRecipients;

  // ── 組合並發送 Gmail ──────────────────────────────────────────────────────
  var subject = '[jasonrobotai] ' + year + '年' + month + '月 房租繳款狀況';
  var body    = buildEmailBody(year, month, unpaidRent, tenantExpiryList, landlordExpiryList);

  if (recipients.length > 0) {
    sendGmailReport(recipients, subject, body);
  } else {
    // 若通知名單為空，寄給腳本擁有者帳號
    var selfEmail = Session.getActiveUser().getEmail();
    sendGmailReport([selfEmail], subject, body);
    Logger.log('通知名單為空，已發送至帳號擁有者：' + selfEmail);
  }

  // ── 組合並發送 LINE ───────────────────────────────────────────────────────
  var props   = PropertiesService.getScriptProperties();
  var token   = props.getProperty('LINE_CHANNEL_ACCESS_TOKEN') || 'YOUR_LINE_TOKEN';
  var userId  = props.getProperty('LINE_USER_ID')              || 'U3a58c95fbf971aadc6eebc0ba98114fd';
  var lineMsg = buildLineMessage(year, month, unpaidRent, tenantExpiryList, landlordExpiryList);
  sendLineMessage(token, userId, lineMsg);
}


// ═══════════════════════════════════════════════════════════════════════════════
// 取得試算表
//   優先從 Script Properties 的 SPREADSHEET_ID 開啟；
//   其次在 Drive 中搜尋名稱為 SPREADSHEET_NAME 的檔案。
// ═══════════════════════════════════════════════════════════════════════════════
function getSpreadsheet() {
  var props = PropertiesService.getScriptProperties();
  var ssId  = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {
      Logger.log('無法用 SPREADSHEET_ID 開啟試算表：' + e.message);
    }
  }
  // Fallback：Drive 名稱搜尋
  var files = DriveApp.getFilesByName(SPREADSHEET_NAME);
  if (files.hasNext()) {
    return SpreadsheetApp.open(files.next());
  }
  return null;
}


// ═══════════════════════════════════════════════════════════════════════════════
// 工具：將工作表轉為物件陣列（第一列為 header，後續列為資料）
//
//   回傳範例：[{ id: '1', name: '台北物件', ... }, ...]
// ═══════════════════════════════════════════════════════════════════════════════
function getSheetData(spreadsheet, sheetName) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    Logger.log('找不到工作表：' + sheetName);
    return [];
  }
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];

  var headers = data[0];
  var rows    = [];
  for (var i = 1; i < data.length; i++) {
    var row = {};
    for (var j = 0; j < headers.length; j++) {
      row[headers[j]] = data[i][j];
    }
    rows.push(row);
  }
  return rows;
}


// ═══════════════════════════════════════════════════════════════════════════════
// 未繳租金
//
//   從 rent_records 篩選指定年月中狀態為「未繳／逾期／未繳款」的記錄，
//   並交叉查詢 contracts 計算正確的停車費：
//     motoParkingFee + carParkingFee（非 parkingFee）
// ═══════════════════════════════════════════════════════════════════════════════
function getUnpaidRent(rentRecords, contracts, year, month) {
  var yearStr  = String(year);
  var monthStr = String(month).padStart(2, '0');

  // 建立 contracts 查找表（key = contractId）
  var contractMap = {};
  contracts.forEach(function(c) {
    var id = String(c['id'] || '').trim();
    if (id) contractMap[id] = c;
  });

  // 篩選未繳記錄
  var unpaid = rentRecords.filter(function(r) {
    var status = String(r['status'] || '').trim();
    var ry     = String(r['year']   || '').trim();
    var rm     = String(r['month']  || '').trim().padStart(2, '0');
    return (status === '未繳' || status === '逾期' || status === '未繳款') &&
           ry === yearStr && rm === monthStr;
  });

  // 豐富化每筆資料
  return unpaid.map(function(r) {
    var contractId = String(r['contractId'] || '').trim();
    var contract   = contractId ? contractMap[contractId] : null;

    // 停車費計算：motoParkingFee + carParkingFee（不使用 parkingFee）
    var motoParkingFee = contract ? Number(contract['motoParkingFee'] || 0) : 0;
    var carParkingFee  = contract ? Number(contract['carParkingFee']  || 0) : 0;
    var totalParking   = motoParkingFee + carParkingFee;

    // 總應繳金額：優先從合約欄位加總（月租金 + 管理費 + 汽機車停車費）；找不到合約才用儲存值
    var totalAmount;
    if (contract) {
      var contractTotal = Number(contract['rentAmount']    || 0) +
                          Number(contract['managementFee'] || 0) +
                          totalParking;
      totalAmount = contractTotal > 0 ? contractTotal : Number(r['amount'] || 0);
    } else {
      totalAmount = Number(r['amount'] || 0);
    }

    // 應繳日：從 dueDate 欄位取出「日」數字
    var dueDay    = '';
    var dueDateRaw = r['dueDate'];
    if (dueDateRaw) {
      var dueDateObj = (dueDateRaw instanceof Date) ? dueDateRaw : new Date(dueDateRaw);
      if (!isNaN(dueDateObj.getTime())) {
        dueDay = String(dueDateObj.getDate());
      }
    }

    return {
      propertyName: String(r['propertyName'] || '').trim(),
      tenantName:   String(r['tenantName']   || '').trim(),
      totalAmount:  totalAmount,
      dueDay:       dueDay,
      status:       String(r['status'] || '').trim()
    };
  });
}


// ═══════════════════════════════════════════════════════════════════════════════
// 房客合約 N 天內到期
//
//   跳過 contractStatus 或 status 為「提前解約」「到期解約」的合約。
//   回傳陣列依剩餘天數升冪排序。
// ═══════════════════════════════════════════════════════════════════════════════
function getTenantContractsExpiringSoon(contracts, tenants, properties, days) {
  var now     = new Date();
  var results = [];

  // 建立查找表
  var tenantMap = {};
  tenants.forEach(function(t) {
    var id = String(t['id'] || '').trim();
    if (id) tenantMap[id] = t;
  });

  var propertyMap = {};
  properties.forEach(function(p) {
    var id = String(p['id'] || '').trim();
    if (id) propertyMap[id] = p;
  });

  contracts.forEach(function(c) {
    // 跳過已解約合約
    var status         = String(c['status']         || '').trim();
    var contractStatus = String(c['contractStatus'] || '').trim();
    if (status === '提前解約' || status === '到期解約') return;
    if (contractStatus === '提前解約' || contractStatus === '到期解約') return;

    // 解析到期日
    var endDateRaw = c['endDate'];
    if (!endDateRaw) return;
    var endDate = (endDateRaw instanceof Date) ? endDateRaw : new Date(endDateRaw);
    if (isNaN(endDate.getTime())) return;

    // 計算剩餘天數（負值代表已過期）
    var daysLeft = Math.round((endDate - now) / (1000 * 60 * 60 * 24));
    if (daysLeft > days) return; // 超過設定天數，略過

    // 取得物件名稱（優先用 contracts.propertyName，其次查 properties）
    var propertyId   = String(c['propertyId']   || '').trim();
    var propertyName = String(c['propertyName'] || '').trim();
    if (!propertyName && propertyId && propertyMap[propertyId]) {
      propertyName = String(propertyMap[propertyId]['name'] || propertyId);
    }
    if (!propertyName) propertyName = propertyId || '未知物件';

    // 取得房客姓名（優先用 contracts.tenantName，其次查 tenants）
    var tenantId   = String(c['tenantId']   || '').trim();
    var tenantName = String(c['tenantName'] || '').trim();
    if (!tenantName && tenantId && tenantMap[tenantId]) {
      tenantName = String(tenantMap[tenantId]['name'] || tenantId);
    }
    if (!tenantName) tenantName = tenantId || '未知房客';

    results.push({
      propertyName: propertyName,
      tenantName:   tenantName,
      daysLeft:     daysLeft,
      endDate:      endDate
    });
  });

  results.sort(function(a, b) { return a.daysLeft - b.daysLeft; });
  return results;
}


// ═══════════════════════════════════════════════════════════════════════════════
// 房東主租合約 N 天內到期
//
//   跳過 contractStatus 或 status 為「到期」的合約。
//   回傳陣列依剩餘天數升冪排序。
// ═══════════════════════════════════════════════════════════════════════════════
function getLandlordLeasesExpiringSoon(masterLeases, landlords, properties, days) {
  var now     = new Date();
  var results = [];

  // 建立查找表
  var landlordMap = {};
  landlords.forEach(function(l) {
    var id = String(l['id'] || '').trim();
    if (id) landlordMap[id] = l;
  });

  var propertyMap = {};
  properties.forEach(function(p) {
    var id = String(p['id'] || '').trim();
    if (id) propertyMap[id] = p;
  });

  masterLeases.forEach(function(ml) {
    // 跳過已到期合約
    var status         = String(ml['status']         || '').trim();
    var contractStatus = String(ml['contractStatus'] || '').trim();
    if (status === '到期' || contractStatus === '到期') return;

    // 解析到期日
    var endDateRaw = ml['endDate'];
    if (!endDateRaw) return;
    var endDate = (endDateRaw instanceof Date) ? endDateRaw : new Date(endDateRaw);
    if (isNaN(endDate.getTime())) return;

    var daysLeft = Math.round((endDate - now) / (1000 * 60 * 60 * 24));
    if (daysLeft > days) return;

    // 取得物件名稱
    var propertyId   = String(ml['propertyId'] || '').trim();
    var propertyName = propertyId;
    if (propertyId && propertyMap[propertyId]) {
      propertyName = String(propertyMap[propertyId]['name'] || propertyId);
    }
    if (!propertyName) propertyName = '未知物件';

    // 取得房東姓名
    var landlordId   = String(ml['landlordId'] || '').trim();
    var landlordName = landlordId || '未知房東';
    if (landlordId && landlordMap[landlordId]) {
      landlordName = String(landlordMap[landlordId]['name'] || landlordName);
    }

    results.push({
      propertyName: propertyName,
      landlordName: landlordName,
      daysLeft:     daysLeft,
      endDate:      endDate
    });
  });

  results.sort(function(a, b) { return a.daysLeft - b.daysLeft; });
  return results;
}


// ═══════════════════════════════════════════════════════════════════════════════
// 通知收件人清單（讀取 notification_recipients 工作表）
// ═══════════════════════════════════════════════════════════════════════════════
function getNotificationRecipients(ss) {
  var rows = getSheetData(ss, 'notification_recipients');
  return rows
    .map(function(r) { return String(r['email'] || '').trim(); })
    .filter(function(e) { return e && e.indexOf('@') > -1; });
}


// ═══════════════════════════════════════════════════════════════════════════════
// 組合 Email 內文
// ═══════════════════════════════════════════════════════════════════════════════
function buildEmailBody(year, month, unpaidRent, tenantExpiryList, landlordExpiryList) {
  var lines = [];

  lines.push('親愛的管理員，');
  lines.push('');
  lines.push('以下是 ' + year + '年' + month + '月 房租繳款狀況：');
  lines.push('');

  // ── 🏠 房租未繳通知 ──────────────────────────────────────────────────────
  lines.push('=== 🏠 房租未繳通知 ===');
  if (unpaidRent.length === 0) {
    lines.push('本月所有租金均已繳清。');
  } else {
    unpaidRent.forEach(function(r, idx) {
      if (idx > 0) lines.push('');  // 各筆之間空一行
      lines.push('物件：' + r.propertyName);
      lines.push('房客：' + r.tenantName);
      lines.push('應繳金額：NT$' + formatCurrency(r.totalAmount) + '（含管理費、停車費）');
      lines.push('應繳日期：每月 ' + (r.dueDay || '—') + ' 日');
      lines.push('狀態：' + r.status);
    });
  }
  lines.push('');

  // ── 📋 房客合約即將到期 ────────────────────────────────────────────────
  lines.push('=== 📋 房客合約即將到期（90 天內）===');
  if (tenantExpiryList.length === 0) {
    lines.push('目前無即將到期的房客合約。');
  } else {
    tenantExpiryList.forEach(function(item) {
      var dayLabel     = item.daysLeft < 0
        ? '已逾期 ' + Math.abs(item.daysLeft) + ' 天'
        : item.daysLeft === 0
          ? '今日到期'
          : '還有 ' + item.daysLeft + ' 天到期';
      var endFormatted = formatDateYMD(item.endDate);
      lines.push('- [' + item.propertyName + '] 房客 ' + item.tenantName +
                 '：' + dayLabel + ' (' + endFormatted + ')');
    });
  }
  lines.push('');

  // ── 🏢 房東合約即將到期 ────────────────────────────────────────────────
  lines.push('=== 🏢 房東合約即將到期（90 天內）===');
  if (landlordExpiryList.length === 0) {
    lines.push('目前無即將到期的房東合約。');
  } else {
    landlordExpiryList.forEach(function(item) {
      var dayLabel     = item.daysLeft < 0
        ? '已逾期 ' + Math.abs(item.daysLeft) + ' 天'
        : item.daysLeft === 0
          ? '今日到期'
          : '還有 ' + item.daysLeft + ' 天到期';
      var endFormatted = formatDateYMD(item.endDate);
      lines.push('- [' + item.propertyName + '] 房東 ' + item.landlordName +
                 '：' + dayLabel + ' (' + endFormatted + ')');
    });
  }
  lines.push('');

  lines.push('--');
  lines.push('此郵件由 Google Apps Script 自動發送，請勿直接回覆。');
  lines.push('贏家甄選不動產管理系統');

  return lines.join('\n');
}


// ═══════════════════════════════════════════════════════════════════════════════
// 組合 LINE 訊息
// ═══════════════════════════════════════════════════════════════════════════════
function buildLineMessage(year, month, unpaidRent, tenantExpiryList, landlordExpiryList) {
  var lines = [];

  lines.push('📊 ' + year + '年' + month + '月 房租狀況');
  lines.push('未繳款：' + unpaidRent.length + '筆');
  lines.push('');
  lines.push('📋 房客合約到期（90天內）：' + tenantExpiryList.length + '筆');
  lines.push('🏢 房東合約到期（90天內）：' + landlordExpiryList.length + '筆');
  lines.push('');
  lines.push('詳情請查收 Email');

  return lines.join('\n');
}


// ═══════════════════════════════════════════════════════════════════════════════
// 發送 Gmail 報告
// ═══════════════════════════════════════════════════════════════════════════════
function sendGmailReport(recipients, subject, body) {
  if (!recipients || recipients.length === 0) return;
  recipients.forEach(function(email) {
    GmailApp.sendEmail(email, subject, body);
    Logger.log('Gmail 已發送至：' + email);
  });
}


// ═══════════════════════════════════════════════════════════════════════════════
// 發送 LINE 推播
// ═══════════════════════════════════════════════════════════════════════════════
function sendLineMessage(token, userId, message) {
  if (!token || token === 'YOUR_LINE_TOKEN') {
    Logger.log('LINE_CHANNEL_ACCESS_TOKEN 未設定，跳過 LINE 通知');
    return;
  }
  if (!userId) {
    Logger.log('LINE_USER_ID 未設定，跳過 LINE 通知');
    return;
  }

  var payload = JSON.stringify({
    to:       userId,
    messages: [{ type: 'text', text: message }]
  });

  var options = {
    method:             'post',
    contentType:        'application/json',
    headers:            { 'Authorization': 'Bearer ' + token },
    payload:            payload,
    muteHttpExceptions: true
  };

  try {
    var response = UrlFetchApp.fetch(LINE_API_URL, options);
    var code     = response.getResponseCode();
    if (code === 200) {
      Logger.log('LINE 通知發送成功');
    } else {
      Logger.log('LINE 通知失敗 HTTP ' + code + '：' + response.getContentText());
    }
  } catch (e) {
    Logger.log('LINE 通知例外：' + e.message);
  }
}


// ═══════════════════════════════════════════════════════════════════════════════
// 工具：將 Date 物件或日期字串格式化為 YYYY/MM/DD
// ═══════════════════════════════════════════════════════════════════════════════
function formatDateYMD(dateVal) {
  if (!dateVal) return '';
  var d = (dateVal instanceof Date) ? dateVal : new Date(dateVal);
  if (isNaN(d.getTime())) return String(dateVal);
  var y  = d.getFullYear();
  var m  = String(d.getMonth() + 1).padStart(2, '0');
  var dd = String(d.getDate()).padStart(2, '0');
  return y + '/' + m + '/' + dd;
}


// ═══════════════════════════════════════════════════════════════════════════════
// 工具：數字格式化（千分位，台灣地區）
// ═══════════════════════════════════════════════════════════════════════════════
function formatCurrency(amount) {
  var n = Number(amount) || 0;
  // GAS 環境支援 toLocaleString，使用 'zh-TW' 格式
  return n.toLocaleString('zh-TW');
}

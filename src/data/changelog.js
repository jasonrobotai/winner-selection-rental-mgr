// ─── 系統版本歷史記錄 ────────────────────────────────────────────────────────
// 每次功能更新請在此新增版本條目
// type: 'add' | 'fix' | 'remove' | 'improve'

export const CHANGELOG = [
  {
    version: '1.19.0',
    date: '2026-04-29',
    title: '儀表板數據圖表（收款趨勢／繳費狀態／維護費用）',
    items: [
      { type: 'add', text: '儀表板新增「數據圖表」區塊，含三種圖表：收款趨勢（月收款雙欄 Bar Chart）、繳費狀態（Donut 圓餅）、維護費用（Line Chart）' },
      { type: 'add', text: '圖表支援篩選條件：年度選單 + 物件選單，即時重算圖表資料' },
      { type: 'add', text: '圖表互動：hover 顯示 tooltip（Bar/Line 顯示金額，Donut hover 高亮並秀中心標籤），純 SVG 實作無額外套件' },
    ],
  },
  {
    version: '1.18.0',
    date: '2026-04-29',
    title: '儀表板合約圓餅進度圖、房東頭像上傳',
    items: [
      { type: 'add', text: '儀表板合約總覽：每筆合約的剩餘天數旁新增小型圓餅圖（inline SVG），顯示合約已完成百分比；房客合約藍色、房東合約橘色' },
      { type: 'add', text: '房東管理：新增頭像上傳功能（Base64，200KB 限制），卡片與編輯表單均顯示頭像，無頭像時以首字母色塊取代' },
      { type: 'improve', text: 'google.js：landlords SHEET_HEADERS 新增 avatarBase64 欄位（ensureMissingColumns 自動補欄）' },
    ],
  },
  {
    version: '1.17.9',
    date: '2026-04-29',
    title: '財務管理房客租金分頁費用明細與雙狀態追蹤',
    items: [
      { type: 'add', text: '房客租金：新增費用明細欄位（月租金、管理費、機車停車費、汽車停車費），一鍵生成時自動從合約帶入各費用，並儲存至 rent_records sheet' },
      { type: 'add', text: '房客租金：繳費狀態拆分為兩個獨立欄位 — 應繳總額繳交狀態（status）+ 管理費繳交狀態（mgmtFeeStatus），可分別點選切換或在編輯表單中調整' },
      { type: 'add', text: '房客租金：每個物件群組新增「顯示 N 筆」下拉（2 / 5 / 10 / 全部，預設 2），可個別設定各群組的預覽筆數，搭配原有展開／收合功能' },
      { type: 'add', text: '批次標記已繳：同時設定 status 與 mgmtFeeStatus 為已繳；編輯 Modal 新增各費用欄位與管理費繳交狀態選項' },
      { type: 'improve', text: 'google.js：rent_records SHEET_HEADERS 新增 monthlyRent、carParkingFee、motoParkingFee、managementFee、mgmtFeeStatus 欄位（ensureMissingColumns 自動補欄，舊記錄不需重新生成）' },
    ],
  },
  {
    version: '1.17.8',
    date: '2026-04-29',
    title: '廠商清單大改版：Google Sheets 儲存、分類管理、CSV 匯出入',
    items: [
      { type: 'improve', text: '廠商清單從 localStorage 遷移至 Google Sheets（vendors / vendor_categories sheet），資料跨裝置同步' },
      { type: 'add', text: '廠商清單：支援卡片 / 表格雙視圖切換，卡片支援 HTML5 拖曳排序（本機暫態）' },
      { type: 'add', text: '廠商清單：分類管理 Modal 支援新增、刪除、行內編輯分類名稱（Enter 確認、Escape 取消）' },
      { type: 'add', text: '廠商清單：自動種子邏輯——vendor_categories 為空且 vendors 有 businessCategory 資料時，自動建立預設分類' },
      { type: 'add', text: '廠商清單：電話欄位拆分為手機、辦公室電話、其他電話三欄；支援頭像圖片上傳（Base64，200KB 限制）' },
      { type: 'add', text: '廠商清單：CSV 匯出（Blob + createObjectURL）與 CSV 匯入（FileReader，欄位自動對應）' },
      { type: 'add', text: '廠商清單：一次性 localStorage 遷移——偵測 maintenance_vendors 舊資料並 batch 匯入 Sheets，遷移後清除舊資料並寫入完成旗標' },
      { type: 'improve', text: '廠商清單移出側邊欄，整合至維護管理頁面的「廠商清單」分頁，Vendors 元件支援 showHeader prop 適應兩種使用場景' },
    ],
  },
  {
    version: '1.17.7',
    date: '2026-04-18',
    title: '通知設定新增 LINE User ID 管理',
    items: [
      { type: 'add', text: 'NotificationSettings：新增「LINE 通知對象」區塊，可直接在系統內新增 / 刪除 LINE User ID，與 Gmail 收件人清單並列管理' },
      { type: 'add', text: 'notification_recipients sheet 新增 lineUserId 欄位，appendRow 自動補欄（ensureMissingColumns），無需手動修改試算表結構' },
      { type: 'improve', text: '通知設定頁面拆分為四個區塊：Gmail 新增、Gmail 清單、LINE 新增、LINE 清單，介面更清楚' },
    ],
  },
  {
    version: '1.17.6',
    date: '2026-04-16',
    title: 'sheets.js readSheet 自動建立不存在的 Sheet 分頁',
    items: [
      { type: 'fix', text: 'sheets.js：readSheet() 新增 try/catch，當 API 回傳「Unable to parse range」或「not found」錯誤時，自動呼叫 ensureSheetTab() 建立缺少的分頁並回傳空陣列，不再拋錯中斷載入' },
    ],
  },
  {
    version: '1.17.5',
    date: '2026-04-16',
    title: '財務管理新增「房東租金」Tab，支援一鍵生成每月繳款清單',
    items: [
      { type: 'add', text: '財務管理：新增「🏢 房東租金」Tab，記錄每月繳給大房東的租金，對應合約管理中的房東合約（主租合約）' },
      { type: 'add', text: '房東租金：⚡ 一鍵生成功能，選擇房東合約後自動依合約期間與每月繳費日（paymentDueDay）批次建立每月繳款記錄，已存在月份不重複新增' },
      { type: 'add', text: '房東租金：支援多選批次標記已繳、依物件分組展開、點擊狀態即時切換已繳/未繳、排序與篩選（物件/大房東/狀態）' },
      { type: 'add', text: '房東租金：金額動態連動主租合約 monthlyRent，合約金額修改後自動反映，不需重新生成記錄' },
      { type: 'add', text: 'AppContext.jsx & google.js：新增 LANDLORD_RENT_RECORDS（landlord_rent_records）sheet，欄位：id、masterLeaseId、propertyName、landlordName、amount、year、month、dueDate、paidDate、paidAmount、status、paymentMethod、notes' },
      { type: 'improve', text: '財務管理 Tab 列加上 emoji 與顏色區分：🧑 房客租金（藍）、🏢 房東租金（紅）、💰 押金管理（綠）' },
    ],
  },
  {
    version: '1.17.4',
    date: '2026-04-14',
    title: '房客合約 & 房東合約新增年繳租金選項',
    items: [
      { type: 'add', text: '房客合約：新增「年繳租金」勾選項，勾選後代表一次繳交一整年租金（月租 × 12），合約卡片與列表顯示「年繳」琥珀色徽章及年度總金額' },
      { type: 'add', text: '房東合約：同步新增「年繳租金」勾選項，卡片顯示「年繳」徽章及年度支出總額（月租 × 12）' },
      { type: 'improve', text: '合約表單：勾選年繳時即時預覽全年費用（→ 一次繳 $XX,XXX / 年）' },
    ],
  },
  {
    version: '1.17.3',
    date: '2026-04-13',
    title: '儀表板合約總覽改為顯示所有生效中合約',
    items: [
      { type: 'improve', text: '儀表板：「合約到期倒數（90 天內）」改版為「合約總覽（生效中）」，移除 90 天篩選限制，改為顯示所有生效中合約' },
      { type: 'improve', text: '房客合約（生效中）：篩選條件為 contractStatus === 生效中，或 contractStatus 空值時今日介於 startDate ~ endDate 之間' },
      { type: 'improve', text: '房東合約（生效中）：同上篩選邏輯套用至 master_leases 資料表' },
      { type: 'improve', text: '兩個群組均依到期日升序排列（最快到期在最上方），進度條與剩餘天數色彩提示維持不變' },
    ],
  },
  {
    version: '1.17.2',
    date: '2026-04-13',
    title: '修正試算表 ID 儲存後立即被清除的嚴重錯誤',
    items: [
      { type: 'fix', text: '修正 clearSpreadsheetCache() 會同時刪除 localStorage 中的試算表 ID，導致每次儲存後立即自我清除、重新載入後找不到試算表的嚴重 Bug' },
      { type: 'fix', text: '試算表 ID 設定「清除」按鈕及快取管理「清除快取」按鈕均新增確認對話框，防止誤觸造成資料無法存取' },
    ],
  },
  {
    version: '1.17.1',
    date: '2026-04-13',
    title: '儀表板合約到期倒數拆分為房客/房東兩區塊、通知系統新增房東合約到期',
    items: [
      { type: 'improve', text: '儀表板：「合約到期倒數」拆分為「房客合約到期倒數」與「房東合約到期倒數」兩個獨立區塊，各自顯示 90 天內到期合約，依剩餘天數升序排列' },
      { type: 'add',     text: '儀表板：房東合約到期倒數顯示物件名稱、房東姓名、剩餘天數與到期日，進度條以 90 天為基準' },
      { type: 'add',     text: 'Apps Script（scripts/notification_system.gs）：新增房東主租合約到期通知區塊，Email 與 LINE 均包含「=== 房東合約即將到期 ===」摘要' },
    ],
  },
  {
    version: '1.17.0',
    date: '2026-04-13',
    title: '合約管理重構、物件管理欄位調整、側邊欄重組',
    items: [
      { type: 'improve', text: '合約管理：拆分為「房客合約管理」與「房東合約管理」兩個 Tab；房東合約（主租合約）整合至合約管理頁面，移除獨立的主租合約側邊欄項目' },
      { type: 'add',     text: '合約管理：兩個 Tab 均新增汽車車牌、機車車牌欄位' },
      { type: 'add',     text: '合約管理：新增合約狀態欄位（可手動指定：生效中、提前解約、到期解約、其他；空白則自動判斷）' },
      { type: 'add',     text: '合約管理：新增合約檔案連結欄位（貼上 Google Drive 分享連結），卡片與列表顯示可點擊連結' },
      { type: 'improve', text: '合約管理：政府標準契約範本改為可折疊區塊（預設收合），置於頁面頂端' },
      { type: 'improve', text: '物件管理：移除月租金、管理費欄位；業主角色（房東/二房東）改為依主租合約自動偵測並顯示 Badge；新增所有權人（文字）欄位' },
      { type: 'improve', text: '「大房東管理」更名為「房東管理」' },
      { type: 'improve', text: '側邊欄重組：新增「基本資料」與「財務與維護」群組標籤，調整項目順序，移除主租合約獨立項目' },
      { type: 'improve', text: 'google.js：更新 SHEET_HEADERS — properties 移除 monthlyRent/managementFee；contracts/master_leases 新增 carPlate、motoPlate、contractStatus、contractFileUrl' },
    ],
  },
  {
    version: '1.16.11',
    date: '2026-04-13',
    title: 'iPhone PWA 錯誤橫幅未顯示修復',
    items: [
      { type: 'fix', text: 'sheets.js：完全移除 Drive API 搜尋邏輯。Drive API 在 iOS PWA 中會靜默返回空結果或找到之前誤建的空試算表，導致資料為空卻不顯示任何錯誤。現在若無硬編 ID 且 localStorage 無記錄，立即拋出 SPREADSHEET_NOT_FOUND 錯誤觸發橙色提示橫幅' },
      { type: 'fix', text: 'AppContext.jsx：loadSheet 錯誤處理改用 setError(prev => ...) functional update，確保 9 個並發載入呼叫中第一個 SPREADSHEET_NOT_FOUND 錯誤不會被後續其他錯誤覆蓋' },
    ],
  },
  {
    version: '1.16.10',
    date: '2026-04-13',
    title: 'iPhone PWA 試算表 ID 隔離問題根本修復',
    items: [
      { type: 'fix', text: 'sheets.js：getOrCreateSpreadsheet() 不再自動建立新空白試算表；找不到試算表時拋出 SPREADSHEET_NOT_FOUND 錯誤，避免每次 PWA 啟動都建立新表格導致資料遺失' },
      { type: 'add', text: 'config/google.js：新增 SPREADSHEET_ID 常數（預設空字串）；填入 ID 後可完全跳過 Drive API 搜尋與 localStorage，直接連結指定試算表，徹底解決 iOS PWA localStorage 隔離問題' },
      { type: 'add', text: '設定頁面：新增「試算表 ID 設定」區塊，讓使用者在 PWA 中手動貼上試算表 ID 並儲存至 localStorage，儲存後自動重新載入資料' },
      { type: 'add', text: 'Layout：新增全域錯誤提示橫幅；找不到試算表時顯示橙色警告並提供「前往設定」快捷鍵，不再靜默失敗' },
    ],
  },
  {
    version: '1.16.9',
    date: '2026-04-13',
    title: '修復 iPhone PWA 登入 Google OAuth 400 錯誤',
    items: [
      { type: 'fix', text: 'google.js：將 OAuth scope 從 drive（受限範圍，需 Google 驗證）改為 drive.file + drive.metadata.readonly 組合。drive.metadata.readonly 屬「敏感範圍」無需 app 驗證，可搜尋 Drive 檔案；drive.file 負責建立/編輯試算表，兩者組合等效於原 drive 功能且不會觸發 400 Malformed Request 錯誤' },
    ],
  },
  {
    version: '1.16.8',
    date: '2026-04-13',
    title: 'PWA 資料空白根本原因修復：Drive 授權範圍',
    items: [
      { type: 'fix', text: 'google.js：將 OAuth scope 從 drive.file 改為 drive，修復 iOS PWA 獨立 localStorage 情境下 drive.files.list 無法找到既有試算表（drive.file 僅能列出同一 auth context 建立的檔案，跨 context 搜尋返回空結果，導致每次啟動 PWA 都建立新空白試算表）' },
      { type: 'fix', text: 'auth.js：修復 handleRedirectCallback() 將 expires_in 以字串型別傳入 gapi.client.setToken()，改為 parseInt() 確保 token 到期時間正確計算' },
    ],
  },
  {
    version: '1.16.7',
    date: '2026-04-13',
    title: 'PWA 登入後資料仍空白深層修復',
    items: [
      { type: 'fix', text: 'auth.js：gapi.client.init 完成後防禦性呼叫 gapi.client.load(sheets/drive)，修復 iOS Safari/PWA 上 discoveryDocs 雖已 resolve 但 gapi.client.sheets 仍為 undefined 的問題（typed API clients 未及時註冊）' },
      { type: 'fix', text: 'AppContext：資料載入改為同時要求 user && apisReady 兩個條件，確保 gapi 完全就緒後才呼叫 readSheet' },
    ],
  },
  {
    version: '1.16.6',
    date: '2026-04-13',
    title: 'PWA 登入後資料空白修復',
    items: [
      { type: 'fix', text: 'AppContext 新增 useEffect 監聽 user 狀態，登入完成（含 PWA redirect 回來後）自動載入所有資料表，修復 redirect flow 後資料全空的問題' },
    ],
  },
  {
    version: '1.16.5',
    date: '2026-04-13',
    title: 'iPhone PWA 桌面圖示登入修復',
    items: [
      { type: 'fix', text: 'iOS PWA standalone 模式改用 OAuth redirect flow（替代 popup），修復從桌面圖示開啟時登入失敗的問題' },
    ],
  },
  {
    version: '1.16.4-fix',
    date: '2026-04-13',
    title: '還原 AuthContext，移除造成 iPhone 登入破壞的 retry 邏輯',
    items: [
      { type: 'fix', text: '移除 getUserInfoWithRetry、visibilitychange 監聽器及 useRef，恢復最簡單的登入流程' },
    ],
  },
  {
    version: '1.16.3-fix',
    date: '2026-04-13',
    title: 'iPhone 登入後立刻被踢出修復',
    items: [
      { type: 'fix', text: 'getUserInfo() 加入最多 3 次重試（加速退避），修復 iPhone Safari 上 OAuth 完成後 getUserInfo 失敗導致 user 未設定、停留在登入頁的問題' },
      { type: 'fix', text: '新增 visibilitychange 監聽器：iOS 從 OAuth in-app browser 返回時，若 token 已取得但 user 仍為 null，自動重試取得用戶資訊' },
    ],
  },
  {
    version: '1.16.2-fix',
    date: '2026-04-13',
    title: 'iPhone Safari 資料空白修復',
    items: [
      { type: 'fix', text: '移除三個頁面（通知設定、大房東管理、主租合約）的 ensureSheetTab 呼叫，避免干擾 gapi session 導致 Safari 資料顯示空白' },
    ],
  },
  {
    version: '1.16.1-fix',
    date: '2026-04-13',
    title: '手機版空白修復',
    items: [
      { type: 'fix', text: '修復手機版資料顯示空白的問題（data.xxx 存取補上 || [] fallback）' },
      { type: 'fix', text: 'ensureSheetTab 加上完整 try/catch，避免 gapi 未就緒時拋出例外' },
    ],
  },
  {
    version: '1.16.0',
    date: '2026-04-07',
    title: '系統設定頁面、Drive 資料夾清理工具',
    items: [
      { type: 'new',     text: '新增「系統設定」頁面（側邊欄 ⚙ 按鈕）' },
      { type: 'new',     text: 'Drive 資料夾整理工具：掃描 Google Drive 中所有 UUID 亂數命名的資料夾，顯示建議更名方案，支援一鍵批量更名' },
      { type: 'new',     text: '快取管理：提供清除 Drive 根目錄及試算表快取的功能，方便在更名/移動資料夾後重新偵測' },
    ],
  },
  {
    version: '1.15.0',
    date: '2026-04-06',
    title: 'Google Drive / 試算表重新命名、資料夾結構優化',
    items: [
      { type: 'improve', text: 'Google Drive 根目錄資料夾自動從「贏家甄選_包租代管_管理系統」更名為「贏家甄選資產管理系統」，下次登入後自動生效' },
      { type: 'improve', text: 'Google Sheets 試算表自動從「包租代管管理系統」更名為「贏家甄選資產管理系統」' },
      { type: 'improve', text: '維護管理相簿 Drive 資料夾從亂數 UUID 改為「日期_類別_id前6碼」格式，易於閱讀辨識' },
    ],
  },
  {
    version: '1.14.0',
    date: '2026-04-06',
    title: '物件自住類型、相簿封面頭像',
    items: [
      { type: 'new',     text: '物件管理：新增「自住」物件類型，自住物件顯示紫色徽章，並在卡片頁獨立歸類於「自住中」群組' },
      { type: 'new',     text: '物件相簿：每張照片可點擊「☆ 設頭像」設為物件封面，封面圖片將顯示在物件卡片與列表縮圖' },
    ],
  },
  {
    version: '1.13.0',
    date: '2026-04-06',
    title: '合約卡片化、維護管理優化',
    items: [
      { type: 'new',     text: '合約管理：新增「⊞ 卡片」視圖，每張卡片顯示物件、房客、日期、租金、狀態，切換偏好自動記憶' },
      { type: 'improve', text: '維護管理：每個物件群組預設只顯示最近 2 筆記錄，超過時出現「展開全部 N 筆」按鈕' },
      { type: 'improve', text: '維護管理：篩選列新增「篩選結果統計」— 顯示目前可見筆數與費用合計，有條件時出現「清除篩選」快捷鈕' },
    ],
  },
  {
    version: '1.12.0',
    date: '2026-04-06',
    title: '維護管理相簿改存 Google Drive',
    items: [
      { type: 'improve', text: '維護管理：相簿由本機瀏覽器（IndexedDB）改為 Google Drive，圖片不再受瀏覽器限制' },
      { type: 'improve', text: '維護管理：相簿資料夾依物件名稱結構化分類：{根目錄}/{物件名稱}/維護記錄/{記錄ID}/' },
      { type: 'improve', text: '維護管理：開啟相簿時自動建立 Drive 資料夾（顯示「⏳ 正在準備相簿...」），無需手動操作' },
    ],
  },
  {
    version: '1.11.0',
    date: '2026-04-06',
    title: '物件卡片化、維護管理全面升級',
    items: [
      { type: 'improve', text: '物件管理：新增「出租中 / 招租 N 天」狀態欄，依最後一份合約到期日自動計算招租天數' },
      { type: 'improve', text: '物件管理：改為卡片 / 表格雙模式，卡片視圖分「出租中」與「招租中」兩個區塊顯示' },
      { type: 'fix',     text: '物件管理：修復相簿無法使用問題——開啟相簿時自動建立 Google Drive 資料夾，不再顯示「請先儲存」警告' },
      { type: 'add',     text: '物件相簿 / 維護相簿：新增「完成」按鈕，上傳後可明確退出相簿視窗' },
      { type: 'improve', text: '儀表板：物件概覽空置物件改顯示「招租 N 天」狀態' },
      { type: 'improve', text: '修繕管理更名為「維護管理」，側邊欄、儀表板同步更新' },
      { type: 'add',     text: '維護管理：分類可手動新增 / 編輯 / 刪除，儲存於本機，不影響現有記錄' },
      { type: 'improve', text: '維護管理：記錄依物件分區塊顯示，每個區塊顯示累計費用總金額與待處理件數' },
      { type: 'add',     text: '維護管理：新增「廠商清單」分頁，支援廠商名稱、營業項目、連絡電話、LINE ID、地址、備註' },
    ],
  },
  {
    version: '1.10.0',
    date: '2026-04-06',
    title: '押金管理重設計',
    items: [
      { type: 'add',     text: '合約管理：提前解約新增押金處理方式（無息返還 / 扣抵＋金額）' },
      { type: 'add',     text: '合約管理：新增 depositHandling、depositDeduction 欄位至 Google Sheet Schema（自動遷移）' },
      { type: 'improve', text: '押金管理：改為從合約自動計算，無需手動新增押金記錄' },
      { type: 'improve', text: '押金管理：依合約狀態自動判斷押金狀態（持有押金 / 無息返還 / 扣抵 / 待確認）' },
      { type: 'add',     text: '押金管理：顯示所有合約（含已到期），標示合約狀態' },
      { type: 'add',     text: '押金管理：支援物件、押金狀態篩選與關鍵字搜尋' },
      { type: 'add',     text: '押金管理：所有欄位表頭可點選排序' },
      { type: 'add',     text: '押金管理：續住多份合約以最早合約押金金額為準，顯示「續N份」badge' },
    ],
  },
  {
    version: '1.9.0',
    date: '2026-04-06',
    title: '財務管理 UI 全面優化',
    items: [
      { type: 'improve', text: '合約管理：合約文件 📄 icon 移至獨立第一欄，視覺更明顯，有文件顯示藍色框 hover 放大' },
      { type: 'remove',  text: '財務管理：移除「管理費管理」分頁（管理費已合併至租金應繳計算）' },
      { type: 'improve', text: '財務管理：繳款狀態 badge 可直接點選切換「已繳 / 未繳」，無需進入編輯視窗' },
      { type: 'improve', text: '財務管理：「繳費日」欄位改名為「確認收款日」，點選切換時自動記錄當下時間' },
      { type: 'improve', text: '財務管理：狀態欄移至最左側（最重要資訊優先顯示）' },
      { type: 'add',     text: '財務管理：Checkbox 欄上方新增「全選」「清除」快速按鈕' },
      { type: 'add',     text: '財務管理：租金記錄依物件名稱分組顯示，每組預覽最接近當月 2 筆，可點展開顯示全部' },
      { type: 'add',     text: '財務管理：未繳筆數以橘色標示於群組標頭' },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-04-05',
    title: 'Google Drive 資料夾整合',
    items: [
      { type: 'improve', text: 'Google Drive 根資料夾改名為「贏家甄選_包租代管_管理系統」，統一各系統檔案路徑' },
      { type: 'add',     text: '自動偵測舊資料夾名稱「包租代管管理系統」並重新命名（保留所有既有檔案）' },
      { type: 'improve', text: '資料夾 ID 不變，localStorage 快取繼續有效，無需重新授權' },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-04-05',
    title: '系統部署腳本整理',
    items: [
      { type: 'remove',  text: '刪除無效的「打包並部署.bat」和「啟動部署視窗.bat」' },
      { type: 'improve', text: '「deploy.bat」改名為「systemBuildAndDeploy.bat」（PowerShell 建置 + Firebase 部署）' },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-04-04',
    title: '合約文件快速開啟 & 儀表板續住顯示',
    items: [
      { type: 'add',     text: '合約管理：每列加入 📄 合約文件 icon，點選直接在瀏覽器新分頁開啟合約文件' },
      { type: 'add',     text: '儀表板：合約到期倒數卡片顯示「續住N年」/ 「已住N個月」藍色 badge' },
      { type: 'add',     text: '儀表板：物件概覽房客名稱旁顯示續住 badge' },
      { type: 'improve', text: '儀表板：計算方式以最早合約起始日為準（跨越多份合約累計）' },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-04-04',
    title: '行動裝置響應式設計',
    items: [
      { type: 'add',     text: '側邊欄：行動裝置預設隱藏，新增漢堡選單 ☰ 按鈕開啟，點選導覽項目自動關閉' },
      { type: 'improve', text: '物件管理 / 房客管理 / 合約管理 / 財務管理 / 修繕管理：表格支援橫向捲動，不再截斷右側欄位' },
      { type: 'fix',     text: '修復行動裝置上編輯按鈕因超出螢幕邊界無法點選的問題' },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-04-03',
    title: '租金應繳金額即時計算',
    items: [
      { type: 'improve', text: '財務管理租金管理：應繳金額改為即時從合約計算（月租金 + 管理費 + 機車停車費 + 汽車停車費）' },
      { type: 'improve', text: '一鍵生成月費：生成金額同樣使用四項費用加總' },
      { type: 'improve', text: '批次標記已繳：實繳金額自動帶入即時計算的應繳總額' },
      { type: 'improve', text: '既有記錄無需重新生成即可反映正確金額' },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-04-03',
    title: '合約管理欄位擴充',
    items: [
      { type: 'add',     text: '合約管理：新增管理費（元/月）欄位' },
      { type: 'add',     text: '合約管理：新增機車停車費、汽車停車費欄位' },
      { type: 'add',     text: '合約管理：新增提前解約 checkbox，勾選後顯示解約日期欄位' },
      { type: 'add',     text: '合約管理：表格顯示管理費 / 機車 / 汽車費用欄' },
      { type: 'add',     text: '合約管理：新增物件 / 房客 / 狀態三個條件篩選下拉' },
      { type: 'add',     text: '合約管理：提前解約狀態 badge（靛藍色「提前解約」）' },
      { type: 'improve', text: '選擇物件時自動帶入各費用欄位預設值' },
      { type: 'add',     text: 'Google Sheet Schema 自動遷移：appendRow / updateRow 自動補齊新增欄位標頭' },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-04-02',
    title: '房客管理分區顯示',
    items: [
      { type: 'improve', text: '房客管理：區分「合約生效中（含即將到期）」與「已到期」兩個區塊' },
      { type: 'add',     text: '卡片模式：各區塊有獨立區塊標題與狀態標示' },
      { type: 'add',     text: '表格模式：以不同色彩標頭列分隔兩個區塊' },
      { type: 'improve', text: '房客狀態依最近一筆合約結束日判斷' },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-04-01',
    title: '財務管理強化',
    items: [
      { type: 'add',     text: '財務管理：所有欄位標頭可點選排序（遞增 ↑ / 遞減 ↓）' },
      { type: 'add',     text: '財務管理：Checkbox 支援全選 / 取消全選（indeterminate 中間態）' },
      { type: 'add',     text: '財務管理：批次選取後顯示「標記已繳」操作列' },
      { type: 'add',     text: '財務管理：篩選條件（物件 / 房客 / 狀態 / 關鍵字）' },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-03-01',
    title: '系統初始版本',
    items: [
      { type: 'add', text: '物件管理：新增 / 編輯 / 刪除物件，支援照片上傳（Google Drive）' },
      { type: 'add', text: '房客管理：新增 / 編輯 / 刪除房客資料，大頭照上傳' },
      { type: 'add', text: '合約管理：建立合約關聯物件與房客，上傳合約文件（本機 IndexedDB）' },
      { type: 'add', text: '財務管理：租金管理、押金管理，一鍵生成每月記錄' },
      { type: 'add', text: '修繕管理：維修記錄新增 / 編輯 / 刪除，相片上傳' },
      { type: 'add', text: '操作記錄：自動記錄新增 / 修改 / 刪除操作' },
      { type: 'add', text: '儀表板：合約到期倒數、物件出租概覽、本月財務摘要' },
      { type: 'add', text: 'Google Sheets API v4 作為資料庫，Google Drive API v3 存放檔案' },
      { type: 'add', text: 'Google OAuth 登入，Firebase Hosting 部署' },
      { type: 'add', text: '暗色鐵灰/銀白介面主題' },
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG[0].version; // 1.17.9

export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

export const DISCOVERY_DOCS = [
  'https://sheets.googleapis.com/$discovery/rest?version=v4',
  'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest'
];

export const SPREADSHEET_NAME     = '贏家甄選不動產管理系統';
export const SPREADSHEET_NAME_OLD = '包租代管管理系統';   // 舊名稱，啟動時自動更名

// 若設定此值，跳過所有 Drive API 搜尋，直接使用此試算表 ID
// Google Sheets URL 中 /spreadsheets/d/[這一段]/edit 即為 ID
// 設為 '' 表示不使用（系統將嘗試 localStorage → Drive API 搜尋）
export const SPREADSHEET_ID = '';

export const SHEETS = {
  PROPERTIES: 'properties',
  CONTRACTS: 'contracts',
  TENANTS: 'tenants',
  DEPOSITS: 'deposits',
  RENT_RECORDS: 'rent_records',
  MGMT_FEE_RECORDS: 'mgmt_fee_records',
  LANDLORD_RENT_RECORDS: 'landlord_rent_records',
  MAINTENANCE: 'maintenance',
  ACTIVITY_LOG: 'activity_log',
  NOTIFICATION_RECIPIENTS: 'notification_recipients',
  LANDLORDS: 'landlords',
  MASTER_LEASES: 'master_leases',
  VENDORS: 'vendors',
  VENDOR_CATEGORIES: 'vendor_categories'
};

export const SHEET_HEADERS = {
  properties: ['id','name','address','type','owner','motoPlate','motoSpot','motoParkingFee','carPlate','carSpot','carParkingFee','photoFolderId','coverPhotoId','notes','createdAt'],
  contracts: ['id','propertyId','propertyName','tenantId','tenantName','startDate','endDate','rentAmount','managementFee','motoParkingFee','carParkingFee','depositAmount','depositMonths','contractFileId','contractFileUrl','contractStatus','carPlate','motoPlate','status','role','annualPayment','earlyTermination','terminationDate','depositHandling','depositDeduction','notes','createdAt'],
  tenants: ['id','name','idNumber','birthday','domicileAddress','phone','email','lineId','emergencyName','emergencyPhone','occupation','familyMembers','preferences','photoFileId','notes','createdAt'],
  deposits: ['id','contractId','propertyName','tenantName','amount','receivedDate','returnedDate','status','notes'],
  rent_records: ['id','contractId','propertyName','tenantName','amount','year','month','dueDate','paidDate','paidAmount','status','paymentMethod','notes','monthlyRent','carParkingFee','motoParkingFee','managementFee','mgmtFeeStatus'],
  mgmt_fee_records: ['id','contractId','propertyName','tenantName','amount','year','month','dueDate','paidDate','paidAmount','status','paymentMethod','notes'],
  maintenance: ['id','propertyId','propertyName','date','category','description','amount','contractor','status','albumFolderId','notes'],
  activity_log: ['id','timestamp','action','table','recordId','summary','changedFields','userEmail'],
  notification_recipients: ['id','email'],
  landlords: ['id','name','phone','email','bankAccount','bankName','notes','avatarBase64'],
  master_leases: ['id','propertyId','landlordId','monthlyRent','startDate','endDate','paymentDueDay','depositPaid','contractStatus','contractFileUrl','carPlate','motoPlate','annualPayment','status','notes'],
  landlord_rent_records: ['id','masterLeaseId','propertyName','landlordName','amount','year','month','dueDate','paidDate','paidAmount','status','paymentMethod','notes'],
  vendors: ['id','name','mobilePhone','officePhone','otherPhone','lineId','email','address','businessCategory','avatarBase64','notes','createdAt'],
  vendor_categories: ['id','name','order']
};

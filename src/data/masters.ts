import { MasterSupplier, MasterMaterial, GateEntryItem, GateEntryHeader, PlantMasterItem, UserRecord, ApproverMasterItem } from '../types';

export const INITIAL_USERS: UserRecord[] = [
  { id: 'usr-1001', username: 'plant1001_operator', password: 'password123', fullName: 'Rajesh Kumar (Plant 1001)', email: 'rajesh.p1001@ntfindia.com', role: 'Plant User', assignedPlant: '1001', active: true },
  { id: 'usr-1002', username: 'plant1002_operator', password: 'password123', fullName: 'Vikram Mehta (Plant 1002)', email: 'vikram.p1002@ntfindia.com', role: 'Plant User', assignedPlant: '1002', active: true },
  { id: 'usr-1005', username: 'plant1005_operator', password: 'password123', fullName: 'Sanjay Verma (Plant 1005)', email: 'sanjay.p1005@ntfindia.com', role: 'Plant User', assignedPlant: '1005', active: true },
  { id: 'usr-1010', username: 'plant1010_operator', password: 'password123', fullName: 'Anil Sharma (Plant 1010)', email: 'anil.p1010@ntfindia.com', role: 'Plant User', assignedPlant: '1010', active: true },
  { id: 'usr-admin', username: 'corporate_admin', password: 'adminpassword', fullName: 'System Administrator (Corporate Admin)', email: 'admin@ntfindia.com', role: 'Corporate Admin', assignedPlant: 'ALL', active: true },
  { id: 'usr-scm', username: 'scm_head', password: 'password123', fullName: 'Jashbir Singh (SCM Head)', email: 'jashbir.scm@ntfindia.com', role: 'Corporate Admin', assignedPlant: 'ALL', active: true },
  { id: 'usr-auditor', username: 'quality_auditor', password: 'password123', fullName: 'Ramesh Kankata (Auditor)', email: 'auditor@ntfindia.com', role: 'Auditor', assignedPlant: 'ALL', active: true }
];

export const INITIAL_PLANTS_AND_APPROVERS: PlantMasterItem[] = [
  { unit: '1001', plantHead: 'Mr. Narendra Kumar', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. Sanjeev Sharma', md: 'Mr. Naman Jain' },
  { unit: '1002', plantHead: 'Mr. Amit Hood', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. Sanjeev Sharma', md: 'Mr. Naman Jain' },
  { unit: '1005', plantHead: 'Mr. Pramod Kumar', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. Sanjeev Sharma', md: 'Mr. Naman Jain' },
  { unit: '1006', plantHead: 'Mr. M P Jain', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. Sanjeev Sharma', md: 'Mr. Naman Jain' },
  { unit: '1008', plantHead: 'Mr. Vivek Srivashtwa', scmHead: 'Mr. Jashbir Singh', coo: 'COO', md: 'Mr. Naman Jain' },
  { unit: '1009', plantHead: 'Mr. Gajendra Singh', scmHead: 'Mr. Jashbir Singh', coo: 'COO', md: 'Mr. Naman Jain' },
  { unit: '1010', plantHead: 'Mr. Narendra Kumar', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. Sanjeev Sharma', md: 'Mr. Naman Jain' },
  { unit: '1012', plantHead: 'Mr. abc', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. Bimal Mishra', md: 'Mr. Naman Jain' },
  { unit: '1091', plantHead: 'Mr. abc', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. Vipul Kaushik', md: 'Mr. Naman Jain' },
  { unit: '1101', plantHead: 'Mr. Ramesh Kankata', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. R K Gairola', md: 'Mr. Naman Jain' },
  { unit: '1102', plantHead: 'Mr. Ramesh Kankata', scmHead: 'Mr. Jashbir Singh', coo: 'Mr. R K Gairola', md: 'Mr. Naman Jain' }
];

export const SAMPLE_APPROVERS: ApproverMasterItem[] = [
  { id: 'appr-01', name: 'Mr. Narendra Kumar', role: 'Plant Head', plantUnit: '1001', email: 'narendra.kumar@ntfindia.com', phone: '+91 98100 11001', active: true },
  { id: 'appr-02', name: 'Mr. Jashbir Singh', role: 'SCM Head', plantUnit: 'ALL', email: 'jashbir.singh@ntfindia.com', phone: '+91 98100 11002', active: true },
  { id: 'appr-03', name: 'Mr. Sanjeev Sharma', role: 'COO', plantUnit: 'ALL', email: 'sanjeev.sharma@ntfindia.com', phone: '+91 98100 11003', active: true },
  { id: 'appr-04', name: 'Mr. Naman Jain', role: 'MD', plantUnit: 'ALL', email: 'naman.jain@ntfindia.com', phone: '+91 98100 11004', active: true },
  { id: 'appr-05', name: 'Mr. Pramod Kumar', role: 'Plant Head', plantUnit: '1005', email: 'pramod.kumar@ntfindia.com', phone: '+91 98100 11005', active: true },
  { id: 'appr-06', name: 'Mr. Amit Hood', role: 'Plant Head', plantUnit: '1002', email: 'amit.hood@ntfindia.com', phone: '+91 98100 11006', active: true },
  { id: 'appr-07', name: 'Mr. Ramesh Kankata', role: 'Quality Head', plantUnit: 'ALL', email: 'ramesh.k@ntfindia.com', phone: '+91 98100 11007', active: true },
  { id: 'appr-08', name: 'Inspector Satish Rawat', role: 'Gate Security Officer', plantUnit: 'ALL', email: 'security@ntfindia.com', phone: '+91 98100 11008', active: true },
  { id: 'appr-09', name: 'Mr. Devendra Yadav', role: 'Stores Incharge', plantUnit: '1001', email: 'devendra.stores@ntfindia.com', phone: '+91 98100 11009', active: true }
];

export const PLANTS = INITIAL_PLANTS_AND_APPROVERS.map(p => p.unit);

export const APPROVED_BY_OPTIONS = [
  'Plant Head',
  'SCM Head',
  'COO Sir',
  'MD Sir',
  'Quality Head',
  'Gate Security Officer'
];

export const UOM_OPTIONS = ['NOS', 'KG', 'MTR', 'PCS', 'SET', 'BOX', 'LTR', 'PKT', 'ROLL', 'BAG', 'SQM'];

export const GST_PERCENT_OPTIONS = [0, 5, 12, 18, 28];

export const SAMPLE_SUPPLIERS: MasterSupplier[] = [
  { id: 'SUP-001', code: '1000000526', name: 'S.B.B. Mouldings Pvt Ltd', city: 'Manesar' },
  { id: 'SUP-002', code: '1000000527', name: 'Precision Auto Components Ltd', city: 'Gurugram' },
  { id: 'SUP-003', code: '1000000528', name: 'National Steel & Alloy Industry', city: 'Faridabad' },
  { id: 'SUP-004', code: '1000000529', name: 'Apex Polymer Solutions Inc', city: 'Noida' },
  { id: 'SUP-005', code: '1000000530', name: 'Om Sai Rubber & Plastics', city: 'Pune' },
  { id: 'SUP-006', code: '1000000531', name: 'Bharat Fasteners & Hardware', city: 'Bhiwadi' },
  { id: 'SUP-007', code: '1000000532', name: 'Kalyani Automotive Engineering', city: 'Chennai' }
];

export const SAMPLE_MATERIALS: MasterMaterial[] = [
  {
    code: 'BOP-10014-1-100050',
    description: 'YTA DOOR VISOR TYPE FRONT LEFT',
    uom: 'NOS',
    defaultUnitPrice: 589.44,
    defaultGstPercent: 18
  },
  {
    code: 'BOP-10014-1-100055',
    description: 'YTA DOOR VISOR TYPE FRONT RIGHT',
    uom: 'NOS',
    defaultUnitPrice: 399.15,
    defaultGstPercent: 18
  },
  {
    code: 'BOP-10014-1-100061',
    description: 'DOOR VISOR ASST SET SS TYPE YED HB',
    uom: 'NOS',
    defaultUnitPrice: 586.05,
    defaultGstPercent: 18
  },
  {
    code: 'MAT-STEEL-SHEET-02',
    description: 'CRCA STEEL SHEET 1.2MM GRADE IS513',
    uom: 'KG',
    defaultUnitPrice: 88.50,
    defaultGstPercent: 18
  },
  {
    code: 'MAT-RUBBER-SEAL-09',
    description: 'EPDM WEATHERSTRIP DOOR SEAL 5M',
    uom: 'MTR',
    defaultUnitPrice: 145.00,
    defaultGstPercent: 12
  },
  {
    code: 'MAT-PP-GRANULES-11',
    description: 'POLYPROPYLENE INJECTION GRADE GRANULES',
    uom: 'KG',
    defaultUnitPrice: 112.00,
    defaultGstPercent: 18
  },
  {
    code: 'MAT-BOX-CORR-01',
    description: 'HEAVY 5-PLY CORRUGATED PACKING BOX',
    uom: 'PCS',
    defaultUnitPrice: 34.50,
    defaultGstPercent: 12
  }
];

export const ENTRY_TYPES = [
  'Delivery Challan (Pending Invoice)',
  'Tax Invoice (Direct)',
  'Without PO / Direct Inward'
];

export const SAP_SAMPLE_ROWS = [
  {
    sapGateEntryNo: '5000291823',
    challanOrInvoiceNo: '1379/2026-27',
    plant: '1005',
    sapPostingDate: '2026-08-14',
    supplierCode: '1000000526',
    supplierName: 'S.B.B. Mouldings Pvt Ltd',
    sapInvoiceAmt: 2101248.42,
    sapTaxableAmt: 1780719.00,
    sapGstAmt: 320529.42,
    sapPoNo: '4500089120',
    sapGrnNo: '5000412891',
    remarks: 'Invoice Received & Cleared against Challan'
  },
  {
    sapGateEntryNo: '5000291824',
    challanOrInvoiceNo: 'CH-2026/8941',
    plant: '1001',
    sapPostingDate: '2026-08-13',
    supplierCode: '1000000527',
    supplierName: 'Precision Auto Components Ltd',
    sapInvoiceAmt: 145200.00,
    sapTaxableAmt: 123050.85,
    sapGstAmt: 22149.15,
    sapPoNo: '4500089145',
    sapGrnNo: '5000412895',
    remarks: 'Matched'
  },
  {
    sapGateEntryNo: '5000291825',
    challanOrInvoiceNo: 'DC-99210-A',
    plant: '1002',
    sapPostingDate: '2026-08-14',
    supplierCode: '1000000528',
    supplierName: 'National Steel & Alloy Industry',
    sapInvoiceAmt: 980000.00,
    sapTaxableAmt: 830508.47,
    sapGstAmt: 149491.53,
    sapPoNo: '4500089188',
    sapGrnNo: '5000412910',
    remarks: 'Discrepancy in freight charges'
  }
];

// Sample Image Preset exact match from spreadsheet image
export const IMAGE_SAMPLE_HEADER: GateEntryHeader = {
  plant: '1005',
  gateEntryNo: 'GE/2026-27/001379',
  gateEntryDate: '2026-08-13',
  supplierInvoiceNo: '1379/2026-27',
  invoiceDate: '2026-08-10',
  supplierCode: '1000000526',
  supplierName: 'S.B.B. Mouldings Pvt Ltd',
  city: 'Manesar',
  vehicleNo: 'HR47E5275',
  approvedBy: 'SCM Head',
  entryType: 'Delivery Challan',
  sapGateEntryNo: '',
  sapStatus: 'Pending SAP Entry'
};

export const IMAGE_SAMPLE_ITEMS: GateEntryItem[] = [
  {
    id: 'item-1',
    materialCode: 'BOP-10014-1-100050',
    materialDescription: 'YTA DOOR VISOR FRONT LEFT',
    uom: 'NOS',
    unitPrice: 589.44,
    invQty: 1200,
    taxableAmt: 707328,
    gstPercent: 18,
    totalGstAmt: 127319.04,
    totalInvoiceAmt: 834647.04
  },
  {
    id: 'item-2',
    materialCode: 'BOP-10014-1-100055',
    materialDescription: 'YTA DOOR VISOR FRONT RIGHT',
    uom: 'NOS',
    unitPrice: 399.15,
    invQty: 340,
    taxableAmt: 135711,
    gstPercent: 18,
    totalGstAmt: 24427.98,
    totalInvoiceAmt: 160138.98
  },
  {
    id: 'item-3',
    materialCode: 'BOP-10014-1-100061',
    materialDescription: 'DOOR VISOR ASST SET SS TYPE YED HB',
    uom: 'NOS',
    unitPrice: 586.05,
    invQty: 1600,
    taxableAmt: 937680,
    gstPercent: 18,
    totalGstAmt: 168782.4,
    totalInvoiceAmt: 1106462.4
  }
];

import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { GateEntryRecord, SAPGateEntryRow, SAPMatchResult, PlantMasterItem } from '../../types';
import { SAP_SAMPLE_ROWS } from '../../data/masters';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Download,
  RefreshCw,
  Search,
  Check,
  ArrowRight,
  Database,
  Link,
  Zap,
  Info,
  Sparkles,
  FileCheck,
  Sliders,
  Filter,
  Play
} from 'lucide-react';

interface Props {
  records: GateEntryRecord[];
  plants: PlantMasterItem[];
  onRefreshRecords: () => void;
  userPlantScope?: string;
  canEdit?: boolean;
}

export const SAPGateEntryUploader: React.FC<Props> = ({
  records,
  plants,
  onRefreshRecords,
  userPlantScope,
  canEdit = true
}) => {
  const isPlantLocked = userPlantScope && userPlantScope !== 'ALL';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<SAPGateEntryRow[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [reconcileSuccessMsg, setReconcileSuccessMsg] = useState<string | null>(null);
  const [matchResults, setMatchResults] = useState<SAPMatchResult[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Manual Single Record Update State
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualRecordId, setManualRecordId] = useState('');
  const [manualSapGateEntryNo, setManualSapGateEntryNo] = useState('');
  const [manualSapDate, setManualSapDate] = useState(new Date().toISOString().split('T')[0]);
  const [manualRemarks, setManualRemarks] = useState('Invoice Received & Reconciled with SAP');
  const [manualError, setManualError] = useState('');

  // Scoped records based on role
  const scopedRecords = isPlantLocked ? records.filter(r => r.plant === userPlantScope) : records;

  // Pending vs Matched records count
  const pendingRecords = scopedRecords.filter(r => !r.sapGateEntryNo || r.sapStatus === 'Pending SAP Entry');
  const reconciledRecords = scopedRecords.filter(r => r.sapGateEntryNo && r.sapStatus !== 'Amount Discrepancy');

  // Parse Excel / CSV file from SAP
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setReconcileSuccessMsg(null);
    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rawJson: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });

        if (!rawJson || rawJson.length === 0) {
          alert('Uploaded sheet is empty.');
          return;
        }

        // Map columns flexibly
        const mappedRows: SAPGateEntryRow[] = rawJson.map((row) => {
          const sapGe =
            row['SAP Gate Entry No'] ||
            row['SAP Gate Entry Number'] ||
            row['SAP_GATE_ENTRY_NO'] ||
            row['Gate Entry No'] ||
            row['Gate Entry Number'] ||
            row['SAP Entry No'] ||
            row['MIGO No'] ||
            row['MIGO Document'] ||
            row['sapGateEntryNo'] ||
            '';

          const docNo =
            row['Supplier Invoice No'] ||
            row['Supplier Invoice/Challan No'] ||
            row['Challan No'] ||
            row['Invoice No'] ||
            row['Ref Doc No'] ||
            row['challanOrInvoiceNo'] ||
            row['SUPPLIER_INVOICE_NO'] ||
            '';

          let postingDate =
            row['Gate Entry Date'] ||
            row['SAP Date'] ||
            row['Posting Date'] ||
            row['Doc Date'] ||
            row['sapPostingDate'] ||
            row['GATE_ENTRY_DATE'] ||
            new Date().toISOString().split('T')[0];

          if (postingDate instanceof Date) {
            postingDate = postingDate.toISOString().split('T')[0];
          }

          const plant =
            String(row['Plant'] || row['Plant Unit'] || row['plant'] || '').trim();

          const supplierCode = String(row['Supplier Code'] || row['Vendor Code'] || row['supplierCode'] || '').trim();
          const supplierName = String(row['Supplier Name'] || row['Vendor Name'] || row['supplierName'] || '').trim();
          const sapInvoiceAmt = Number(row['Invoice Amount'] || row['Grand Total'] || row['Amount'] || row['sapInvoiceAmt'] || 0);
          const sapTaxableAmt = Number(row['Taxable Amount'] || row['Taxable Value'] || row['sapTaxableAmt'] || 0);
          const sapGstAmt = Number(row['GST Amount'] || row['Tax Amount'] || row['sapGstAmt'] || 0);
          const sapPoNo = String(row['PO No'] || row['Purchase Order'] || row['sapPoNo'] || '').trim();
          const remarks = String(row['Remarks'] || row['remarks'] || '').trim();

          return {
            sapGateEntryNo: String(sapGe).trim(),
            challanOrInvoiceNo: String(docNo).trim(),
            plant,
            sapPostingDate: String(postingDate).trim(),
            supplierCode,
            supplierName,
            sapInvoiceAmt,
            sapTaxableAmt,
            sapGstAmt,
            sapPoNo,
            remarks
          };
        }).filter(r => r.sapGateEntryNo || r.challanOrInvoiceNo);

        setParsedRows(mappedRows);
      } catch (err: any) {
        console.error('Error parsing file:', err);
        alert(`Failed to parse file: ${err.message}`);
      }
    };

    reader.readAsBinaryString(file);
    // Reset file input value to allow re-uploading same file name
    e.target.value = '';
  };

  // Load SAP Sample file data
  const handleLoadSampleSAPData = () => {
    setUploadedFileName('SAP_Gate_Entry_Inward_Export_Sample.xlsx');
    setParsedRows(SAP_SAMPLE_ROWS);
    setReconcileSuccessMsg(null);
  };

  // Run the automated reconciliation program to update the gate entries table
  const handleRunReconcileProgram = async () => {
    if (!canEdit) {
      alert('Read-only / Preview mode — database writes are disabled.');
      return;
    }
    if (parsedRows.length === 0) {
      alert('Please upload or load SAP Gate Entry data first.');
      return;
    }

    setIsProcessing(true);
    setReconcileSuccessMsg(null);

    try {
      const res = await fetch('/api/sap/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: parsedRows,
          applyToDatabase: true
        })
      });

      if (!res.ok) {
        throw new Error(`Server returned status ${res.status}`);
      }

      const data = await res.json();
      setMatchResults(data.results || []);

      const exact = data.summary?.exactMatchCount || 0;
      const discrepancy = data.summary?.discrepancyCount || 0;
      const total = data.summary?.totalSapRows || parsedRows.length;

      setReconcileSuccessMsg(
        `Reconciliation Program executed successfully! Processed ${total} SAP rows: ${exact} Gate Entries updated with SAP Gate Entry Number & Date (Invoice Received status). ${discrepancy > 0 ? `${discrepancy} records flagged with amount discrepancies.` : ''}`
      );

      // Refresh parent database records so all UI screens update immediately
      onRefreshRecords();
    } catch (err: any) {
      console.error('Error executing reconcile program:', err);
      alert(`Reconciliation execution error: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Download Excel Template for SAP Gate Entry Data
  const handleDownloadTemplate = () => {
    const templateData = [
      {
        'SAP Gate Entry No': '5000291823',
        'Gate Entry Date': new Date().toISOString().split('T')[0],
        'Supplier Invoice No': '1379/2026-27',
        'Plant': '1005',
        'Supplier Name': 'S.B.B. Mouldings Pvt Ltd',
        'Supplier Code': '1000000526',
        'Invoice Amount': 2101248.42,
        'Remarks': 'Invoice Received & Reconciled against Challan Inward'
      },
      {
        'SAP Gate Entry No': '5000291824',
        'Gate Entry Date': new Date().toISOString().split('T')[0],
        'Supplier Invoice No': 'CH-2026/8941',
        'Plant': '1001',
        'Supplier Name': 'Precision Auto Components Ltd',
        'Supplier Code': '1000000527',
        'Invoice Amount': 145200.00,
        'Remarks': 'Direct Inward Reconciled'
      }
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SAP_Gate_Entry_Upload');
    XLSX.writeFile(wb, 'NTF_SAP_Gate_Entry_Upload_Template.xlsx');
  };

  // Manual Single Record SAP Link
  const handleSaveManualSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setManualError('Read-only / Preview mode — database writes are disabled.');
      return;
    }
    if (!manualRecordId) {
      setManualError('Please select a Gate Entry record');
      return;
    }
    if (!manualSapGateEntryNo.trim()) {
      setManualError('SAP Gate Entry Number is required');
      return;
    }

    try {
      const res = await fetch('/api/sap/link-single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: manualRecordId,
          sapGateEntryNo: manualSapGateEntryNo.trim(),
          sapPostingDate: manualSapDate,
          sapRemarks: manualRemarks.trim()
        })
      });

      if (!res.ok) throw new Error('Failed to update gate entry');

      onRefreshRecords();
      setIsManualModalOpen(false);
      setManualRecordId('');
      setManualSapGateEntryNo('');
      setManualSapDate(new Date().toISOString().split('T')[0]);
      setManualRemarks('Invoice Received & Reconciled with SAP');
      setManualError('');
      alert('Gate Entry record updated with SAP Number & Date successfully!');
    } catch (err: any) {
      setManualError(err.message);
    }
  };

  // Filter matched results
  const filteredResults = matchResults.filter((m) => {
    const matchesFilter =
      filterStatus === 'ALL' ||
      (filterStatus === 'MATCHED' && m.matchStatus === 'MATCHED') ||
      (filterStatus === 'DISCREPANCY' && m.matchStatus === 'DISCREPANCY') ||
      (filterStatus === 'UNMATCHED_SAP' && m.matchStatus === 'UNMATCHED_SAP');

    const matchesSearch =
      !searchTerm ||
      m.sapRow.sapGateEntryNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.sapRow.challanOrInvoiceNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.portalRecord?.gateEntryNo || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.portalRecord?.supplierName || m.sapRow.supplierName || '').toLowerCase().includes(searchTerm.toLowerCase());

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-xl shadow-xs p-5 border border-indigo-800/80">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-blue-500/20 text-blue-300 rounded-xl border border-blue-400/30">
              <Zap className="w-6 h-6 text-blue-300" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                SAP Gate Entry Uploader & Inward Invoice Reconciliation Program
              </h2>
              <p className="text-xs text-indigo-200 mt-0.5">
                Upload SAP Gate Entry registers (Excel / CSV) with SAP Gate Entry No. and Date. Run the automated program to update Gate Entries and mark Invoices as Received.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Template
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setIsManualModalOpen(true)}
              title={!canEdit ? 'Database writes are disabled in read-only/preview mode' : 'Quick Single Entry Update'}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-500/50 disabled:text-slate-300 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Link className="w-3.5 h-3.5" />
              Quick Single Entry Update
            </button>
          </div>
        </div>

        {/* Live Gate Entry Inward Stats Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-indigo-800/80 text-xs">
          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">Total Inward Records</span>
            <span className="text-xl font-black text-white mt-0.5 block">{scopedRecords.length}</span>
          </div>

          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">Reconciled with SAP (Invoice Received)</span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black text-emerald-400">{reconciledRecords.length}</span>
              <span className="text-emerald-300 text-[11px]">
                ({scopedRecords.length > 0 ? ((reconciledRecords.length / scopedRecords.length) * 100).toFixed(0) : 0}%)
              </span>
            </div>
          </div>

          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">Pending in SAP (Challan Inwards)</span>
            <span className="text-xl font-black text-amber-300 mt-0.5 block">{pendingRecords.length}</span>
          </div>

          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">Active Uploaded SAP Rows</span>
            <span className="text-xl font-black text-cyan-300 mt-0.5 block">{parsedRows.length} rows</span>
          </div>
        </div>
      </div>

      {/* Main Upload & Program Execution Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload Card */}
        <div className="lg:col-span-1 bg-white rounded-xl shadow-xs border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-blue-600" />
              Upload SAP Register
            </h3>
            <span className="text-[11px] px-2 py-0.5 bg-blue-50 text-blue-700 font-semibold rounded-full border border-blue-200">
              .XLSX / .CSV
            </span>
          </div>

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".xlsx, .xls, .csv"
            className="hidden"
          />

          {/* Dropzone Area */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-indigo-200 hover:border-indigo-500 bg-indigo-50/40 hover:bg-indigo-50/80 rounded-xl p-5 text-center cursor-pointer transition-all space-y-2 group"
          >
            <div className="w-10 h-10 bg-indigo-100 group-hover:bg-indigo-200 text-indigo-600 rounded-full flex items-center justify-center mx-auto transition-colors">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">
                {uploadedFileName ? uploadedFileName : 'Click to select SAP Excel / CSV file'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Reads SAP Gate Entry No, Gate Entry Date, Supplier Invoice / Challan No & Amounts
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleLoadSampleSAPData}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-slate-200"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Load Sample SAP Inward Data
            </button>

            {/* Run Program Button */}
            <button
              type="button"
              onClick={handleRunReconcileProgram}
              disabled={!canEdit || parsedRows.length === 0 || isProcessing}
              title={!canEdit ? 'Database writes are disabled in read-only/preview mode' : 'Run Reconcile Program & Update Table'}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Play className={`w-4 h-4 ${isProcessing ? 'animate-spin' : ''}`} />
              {!canEdit
                ? 'Reconcile Disabled (Read-Only)'
                : isProcessing
                ? 'Running Reconcile Program...'
                : 'Run Reconcile Program & Update Table'}
            </button>
          </div>

          {/* Success Banner */}
          {reconcileSuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-start gap-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{reconcileSuccessMsg}</span>
            </div>
          )}

          {/* Info note */}
          <div className="bg-slate-50 rounded-lg p-3 text-[11px] text-slate-600 border border-slate-200/80 space-y-1">
            <p className="font-semibold text-slate-800 flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-blue-600" /> How the Program Works:
            </p>
            <p>1. Matches SAP records to Gate Entries by Supplier Invoice No or Challan No.</p>
            <p>2. Automatically populates <strong>SAP Gate Entry No</strong> and <strong>Gate Entry Date</strong> into the database.</p>
            <p>3. Sets the record status to <strong>"Invoice Received & Reconciled with SAP"</strong>.</p>
          </div>
        </div>

        {/* Uploaded Data Preview & Execution Results Grid */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-xs border border-slate-200/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-800">
                {matchResults.length > 0 ? 'Reconciliation Execution Results' : 'Uploaded SAP Data Staging'}
              </h3>
              <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-full">
                {matchResults.length > 0 ? `${matchResults.length} Matched Rows` : `${parsedRows.length} Rows Ready`}
              </span>
            </div>

            {/* Filter and Search */}
            <div className="flex items-center gap-2">
              {matchResults.length > 0 && (
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">All Match Statuses</option>
                  <option value="MATCHED">Matched & Updated</option>
                  <option value="DISCREPANCY">Amount Discrepancy</option>
                  <option value="UNMATCHED_SAP">Unmatched in Portal</option>
                </select>
              )}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search invoice / SAP no..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="text-xs pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 w-40 sm:w-48"
                />
              </div>
            </div>
          </div>

          {/* Staging / Results Table */}
          {matchResults.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Portal Gate Entry</th>
                    <th className="p-2.5">Challan / Invoice No</th>
                    <th className="p-2.5">Supplier</th>
                    <th className="p-2.5 text-emerald-700 font-bold">SAP Gate Entry No</th>
                    <th className="p-2.5 text-emerald-700 font-bold">SAP Date</th>
                    <th className="p-2.5 text-right">Invoice Amt</th>
                    <th className="p-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredResults.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400">
                        No reconciliation records match your search filter.
                      </td>
                    </tr>
                  ) : (
                    filteredResults.map((m, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-2.5 font-mono font-semibold text-slate-900">
                          {m.portalRecord?.gateEntryNo || <span className="text-slate-400 italic">Not in Portal</span>}
                          {m.portalRecord?.plant && (
                            <span className="ml-1 px-1.5 py-0.2 text-[10px] bg-slate-100 text-slate-600 rounded font-normal">
                              P-{m.portalRecord.plant}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-mono font-bold text-slate-800">
                          {m.sapRow.challanOrInvoiceNo}
                        </td>
                        <td className="p-2.5 text-slate-700 truncate max-w-[140px]" title={m.sapRow.supplierName}>
                          {m.sapRow.supplierName || m.portalRecord?.supplierName || '-'}
                        </td>
                        <td className="p-2.5 font-mono font-bold text-emerald-700 bg-emerald-50/50">
                          {m.sapRow.sapGateEntryNo}
                        </td>
                        <td className="p-2.5 font-mono text-slate-600">
                          {m.sapRow.sapPostingDate || '-'}
                        </td>
                        <td className="p-2.5 text-right font-mono font-semibold text-slate-800">
                          {formatCurrency(m.sapRow.sapInvoiceAmt || m.portalRecord?.grandInvoiceAmt || 0)}
                        </td>
                        <td className="p-2.5 text-center">
                          {m.matchStatus === 'MATCHED' && (
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full font-bold text-[10px] inline-flex items-center gap-1">
                              <Check className="w-3 h-3 text-emerald-600" /> Invoice Received
                            </span>
                          )}
                          {m.matchStatus === 'DISCREPANCY' && (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-full font-bold text-[10px] inline-flex items-center gap-1" title={m.matchDetails}>
                              <AlertTriangle className="w-3 h-3 text-amber-600" /> Discrepancy
                            </span>
                          )}
                          {m.matchStatus === 'UNMATCHED_SAP' && (
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-300 rounded-full font-medium text-[10px]">
                              SAP Only
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : parsedRows.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">SAP Gate Entry No</th>
                    <th className="p-2.5">Gate Entry Date</th>
                    <th className="p-2.5">Supplier Invoice / Challan</th>
                    <th className="p-2.5">Plant</th>
                    <th className="p-2.5">Supplier Name</th>
                    <th className="p-2.5 text-right">Invoice Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {parsedRows.slice(0, 8).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80">
                      <td className="p-2.5 font-bold text-blue-700">{row.sapGateEntryNo}</td>
                      <td className="p-2.5 text-slate-600">{row.sapPostingDate}</td>
                      <td className="p-2.5 font-bold text-slate-800">{row.challanOrInvoiceNo}</td>
                      <td className="p-2.5 text-slate-600">{row.plant || 'All'}</td>
                      <td className="p-2.5 font-sans text-slate-700 truncate max-w-[140px]">{row.supplierName || '-'}</td>
                      <td className="p-2.5 text-right font-bold text-slate-900">{formatCurrency(row.sapInvoiceAmt || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsedRows.length > 8 && (
                <div className="p-2 bg-slate-50 text-center text-slate-500 text-[11px] border-t border-slate-200">
                  Showing first 8 of {parsedRows.length} uploaded records. Click "Run Reconcile Program" to reconcile all rows.
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-slate-400 space-y-3">
              <FileSpreadsheet className="w-10 h-10 mx-auto text-slate-300" />
              <div>
                <p className="text-xs font-semibold text-slate-600">No SAP Gate Entry data staged yet</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Upload an Excel/CSV file or click "Load Sample SAP Inward Data" to test.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Single Entry Modal */}
      {isManualModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Link className="w-4 h-4 text-indigo-600" />
                Quick Update SAP Gate Entry No & Date
              </h3>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {manualError && (
              <div className="p-2.5 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">
                {manualError}
              </div>
            )}

            <form onSubmit={handleSaveManualSingle} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Select Gate Entry Record <span className="text-red-500">*</span>
                </label>
                <select
                  value={manualRecordId}
                  onChange={(e) => setManualRecordId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">-- Choose Gate Entry --</option>
                  {scopedRecords.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.gateEntryNo} | {r.supplierInvoiceNo} | {r.supplierName} ({r.plant})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  SAP Gate Entry Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 5000291825"
                  value={manualSapGateEntryNo}
                  onChange={(e) => setManualSapGateEntryNo(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  SAP Gate Entry / Posting Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={manualSapDate}
                  onChange={(e) => setManualSapDate(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reconciliation Remarks
                </label>
                <input
                  type="text"
                  value={manualRemarks}
                  onChange={(e) => setManualRemarks(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canEdit}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold rounded-lg cursor-pointer shadow-xs"
                >
                  Update & Reconcile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

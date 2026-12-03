import React, { useState } from 'react';
import { GateEntryRecord } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { FileSpreadsheet, Download, Printer, Filter, Calendar, Building, ChevronDown, ChevronUp, Search, RefreshCw, AlertTriangle, Edit3 } from 'lucide-react';

interface Props {
  records: GateEntryRecord[];
  plants: string[];
  onRefresh: () => void;
  onPrintRecord: (record: GateEntryRecord) => void;
  onEditDraft?: (record: GateEntryRecord) => void;
  userPlantScope?: string;
  isPreviewOnly?: boolean;
}

export const ReportsTab: React.FC<Props> = ({
  records,
  plants,
  onRefresh,
  onPrintRecord,
  onEditDraft,
  userPlantScope,
  isPreviewOnly = false
}) => {
  const isPlantLocked = userPlantScope && userPlantScope !== 'ALL';
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedPlant, setSelectedPlant] = useState(isPlantLocked ? userPlantScope : 'ALL');
  const [selectedSupplier, setSelectedSupplier] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedSapStatus, setSelectedSapStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  // Quick SAP link inline modal
  const [quickLinkRecord, setQuickLinkRecord] = useState<GateEntryRecord | null>(null);
  const [quickSapNo, setQuickSapNo] = useState('');
  const [quickPostingDate, setQuickPostingDate] = useState(new Date().toISOString().split('T')[0]);
  const [quickRemarks, setQuickRemarks] = useState('');

  // Extract unique supplier names from records
  const suppliersList = Array.from(new Set(records.map(r => r.supplierName).filter(Boolean)));

  // Filter records
  const filteredRecords = records.filter(r => {
    // Date filter
    if (fromDate && r.gateEntryDate < fromDate) return false;
    if (toDate && r.gateEntryDate > toDate) return false;

    // Plant filter
    if (selectedPlant !== 'ALL' && r.plant !== selectedPlant) return false;

    // Supplier filter
    if (selectedSupplier !== 'ALL' && r.supplierName !== selectedSupplier) return false;

    // Status filter
    if (selectedStatus !== 'ALL' && r.status !== selectedStatus) return false;

    // SAP Status filter
    if (selectedSapStatus !== 'ALL') {
      if (selectedSapStatus === 'Pending SAP Entry' && r.sapGateEntryNo) return false;
      if (selectedSapStatus === 'Matched with SAP' && (!r.sapGateEntryNo || r.sapStatus === 'Amount Discrepancy')) return false;
      if (selectedSapStatus === 'Amount Discrepancy' && r.sapStatus !== 'Amount Discrepancy') return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchHeader =
        r.gateEntryNo.toLowerCase().includes(query) ||
        r.supplierInvoiceNo.toLowerCase().includes(query) ||
        r.supplierName.toLowerCase().includes(query) ||
        (r.sapGateEntryNo && r.sapGateEntryNo.toLowerCase().includes(query)) ||
        (r.city && r.city.toLowerCase().includes(query)) ||
        r.vehicleNo.toLowerCase().includes(query);

      const matchItems = r.items?.some(i =>
        i.materialDescription.toLowerCase().includes(query) ||
        i.materialCode.toLowerCase().includes(query)
      );

      if (!matchHeader && !matchItems) return false;
    }

    return true;
  });

  // Calculate Report Totals
  const totalTaxable = filteredRecords.reduce((sum, r) => sum + (r.grandTaxableAmt || 0), 0);
  const totalGst = filteredRecords.reduce((sum, r) => sum + (r.grandGstAmt || 0), 0);
  const totalInvoice = filteredRecords.reduce((sum, r) => sum + (r.grandInvoiceAmt || 0), 0);

  // Quick SAP link save
  const handleQuickLinkSave = async () => {
    if (isPreviewOnly || !quickLinkRecord || !quickSapNo.trim()) return;

    try {
      const res = await fetch('/api/sap/link-single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: quickLinkRecord.id,
          sapGateEntryNo: quickSapNo.trim(),
          sapPostingDate: quickPostingDate,
          sapInvoiceAmt: quickLinkRecord.grandInvoiceAmt,
          sapRemarks: quickRemarks.trim() || 'Linked from reports'
        })
      });

      if (!res.ok) throw new Error('Failed to update SAP number');

      setQuickLinkRecord(null);
      setQuickSapNo('');
      setQuickRemarks('');
      onRefresh();
    } catch (err: any) {
      alert('Error updating SAP No: ' + err.message);
    }
  };

  // CSV Export Function
  const handleExportCSV = () => {
    if (filteredRecords.length === 0) {
      alert('No records available to export.');
      return;
    }

    const headers = [
      'Gate Entry No',
      'Gate Entry Date',
      'Plant',
      'Inward Type',
      'SAP Gate Entry No',
      'SAP Status',
      'SAP Posting Date',
      'Supplier Invoice / Challan No',
      'Invoice Date',
      'Supplier Code',
      'Supplier Name',
      'City',
      'Vehicle No',
      'Approved By',
      'Status',
      'Line Items Count',
      'Material Code(s)',
      'Material Description(s)',
      'Grand Taxable Amt (INR)',
      'Grand GST Amt (INR)',
      'Grand Invoice Amt (INR)',
      'Review Flag',
      'Review Reason'
    ];

    const csvRows = [
      headers.join(','),
      ...filteredRecords.map(r => {
        const materialCodes = (r.items || [])
          .map(i => i.materialCode?.trim())
          .filter(Boolean)
          .join('; ');
        const materialDescriptions = (r.items || [])
          .map(i => i.materialDescription?.trim())
          .filter(Boolean)
          .join('; ');

        return [
          `"${r.gateEntryNo}"`,
          `"${r.gateEntryDate}"`,
          `"${r.plant}"`,
          `"${r.entryType || 'Delivery Challan (Pending Invoice)'}"`,
          `"${r.sapGateEntryNo || 'Pending SAP Entry'}"`,
          `"${r.sapStatus || (r.sapGateEntryNo ? 'Matched with SAP' : 'Pending SAP Entry')}"`,
          `"${r.sapPostingDate || ''}"`,
          `"${r.supplierInvoiceNo}"`,
          `"${r.invoiceDate}"`,
          `"${r.supplierCode || ''}"`,
          `"${r.supplierName.replace(/"/g, '""')}"`,
          `"${r.city || ''}"`,
          `"${r.vehicleNo || ''}"`,
          `"${r.approvedBy || ''}"`,
          `"${r.status || 'Submitted'}"`,
          r.items?.length || 0,
          `"${materialCodes.replace(/"/g, '""')}"`,
          `"${materialDescriptions.replace(/"/g, '""')}"`,
          r.grandTaxableAmt.toFixed(2),
          r.grandGstAmt.toFixed(2),
          r.grandInvoiceAmt.toFixed(2),
          `"${r.needsReview ? 'Review Required' : 'OK'}"`,
          `"${(r.reviewReason || '').replace(/"/g, '""')}"`
        ].join(',');
      })
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `NTF_Gate_Entry_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleResetFilters = () => {
    setFromDate('');
    setToDate('');
    setSelectedPlant(isPlantLocked ? userPlantScope : 'ALL');
    setSelectedSupplier('ALL');
    setSelectedStatus('ALL');
    setSelectedSapStatus('ALL');
    setSearchQuery('');
  };

  return (
    <div className="space-y-6">
      {/* Filters Header Card */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">NTF India Pvt. Ltd. - Material Registers & Audit Reports</h2>
              <p className="text-xs text-slate-500">Filter, check SAP reconciliation status, and export material inward records</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-4 h-4" /> Export CSV / Excel
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="p-2 text-slate-500 hover:text-indigo-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
              <span>Plant Unit</span>
              {isPlantLocked && <span className="text-[10px] font-bold text-amber-800">🔒 Locked</span>}
            </label>
            <select
              value={isPlantLocked ? userPlantScope : selectedPlant}
              disabled={isPlantLocked}
              onChange={(e) => setSelectedPlant(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none bg-white font-mono disabled:bg-amber-50/70 disabled:text-amber-950 disabled:border-amber-300"
            >
              <option value="ALL">All Plants</option>
              {plants.map(p => (
                <option key={p} value={p}>Plant {p}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Supplier</label>
            <select
              value={selectedSupplier}
              onChange={(e) => setSelectedSupplier(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none bg-white max-w-full truncate"
            >
              <option value="ALL">All Suppliers</option>
              {suppliersList.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">SAP Match Status</label>
            <select
              value={selectedSapStatus}
              onChange={(e) => setSelectedSapStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none bg-white font-medium text-blue-900"
            >
              <option value="ALL">All SAP Statuses</option>
              <option value="Pending SAP Entry">Pending SAP Entry (Challan)</option>
              <option value="Matched with SAP">Matched with SAP</option>
              <option value="Amount Discrepancy">Amount Discrepancy</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Entry Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Submitted">Submitted</option>
              <option value="Draft">Draft</option>
            </select>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search Gate Entry No, SAP Gate Entry No, Challan No, Supplier..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
          >
            Reset All Filters
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Total Entries</span>
          <span className="text-2xl font-black text-slate-800 mt-1 block">{filteredRecords.length}</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Total Taxable Value</span>
          <span className="text-xl font-bold font-mono text-slate-800 mt-1 block">{formatCurrency(totalTaxable)}</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Total GST Value</span>
          <span className="text-xl font-bold font-mono text-indigo-600 mt-1 block">{formatCurrency(totalGst)}</span>
        </div>

        <div className="bg-emerald-700 text-white p-4 rounded-xl shadow-xs">
          <span className="text-[11px] font-semibold text-emerald-200 uppercase tracking-wider block">Grand Total Value</span>
          <span className="text-2xl font-black font-mono mt-1 block">{formatCurrency(totalInvoice)}</span>
        </div>
      </div>

      {/* Main Report Table */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5">
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 w-8"></th>
                <th className="py-3 px-3">Gate Entry No & Date</th>
                <th className="py-3 px-3">Plant</th>
                <th className="py-3 px-3">Supplier Invoice / Challan</th>
                <th className="py-3 px-3">Supplier Name & City</th>
                <th className="py-3 px-3 min-w-[200px]">Material Code & Description</th>
                <th className="py-3 px-3">SAP Gate Entry No.</th>
                <th className="py-3 px-3">SAP Status</th>
                <th className="py-3 px-3 text-right">Taxable</th>
                <th className="py-3 px-3 text-right">GST</th>
                <th className="py-3 px-3 text-right">Grand Total</th>
                <th className="py-3 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-slate-500 italic">
                    No gate entry records match the specified report filters.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const isExpanded = expandedRowId === r.id;
                  const isSapMatched = !!r.sapGateEntryNo;
                  const isDiscrepancy = r.sapStatus === 'Amount Discrepancy';

                  return (
                    <React.Fragment key={r.id}>
                      <tr className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setExpandedRowId(isExpanded ? null : r.id)}
                            className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-slate-100"
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <span className="font-bold text-indigo-700 block">{r.gateEntryNo}</span>
                          <span className="text-[10px] text-slate-500">{r.gateEntryDate}</span>
                          {r.status === 'Draft' && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-200 text-slate-700 font-sans">
                              Draft
                            </span>
                          )}
                          {r.needsReview && (
                            <span
                              title={r.reviewReason || 'Duplicate plant, supplier, and challan reference detected'}
                              className="inline-flex items-center gap-1 mt-0.5 ml-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-200 font-sans"
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Review Required
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <span className="px-2 py-0.5 bg-slate-100 border rounded text-[11px] font-semibold text-slate-700">
                            Plant {r.plant}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <span className="font-semibold text-slate-800">{r.supplierInvoiceNo}</span>
                          <span className="block text-[10px] text-slate-400">{r.invoiceDate}</span>
                          <span className="text-[9px] px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded">
                            {r.entryType || 'Challan Inward'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-medium text-slate-800">{r.supplierName}</span>
                          {r.city && (
                            <span className="block text-[10px] text-slate-500 font-sans">City: {r.city}</span>
                          )}
                          {r.vehicleNo && (
                            <span className="block text-[10px] text-slate-400 font-mono">Vehicle: {r.vehicleNo}</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {r.items && r.items.length > 0 ? (
                            <div className="space-y-1 max-w-[240px]">
                              {r.items.slice(0, 2).map((item, idx) => (
                                <div key={item.id || idx} className="text-[11px] leading-tight">
                                  <span className="inline-block font-mono font-bold text-[10px] px-1.5 py-0.2 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded mr-1">
                                    {item.materialCode || 'NO-CODE'}
                                  </span>
                                  <span className="text-slate-700 font-medium break-words">
                                    {item.materialDescription}
                                  </span>
                                </div>
                              ))}
                              {r.items.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRowId(isExpanded ? null : r.id)}
                                  className="text-[10px] font-semibold text-indigo-600 hover:underline"
                                >
                                  +{r.items.length - 2} more material line(s)
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">No materials</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono">
                          {r.sapGateEntryNo ? (
                            <span className="font-bold text-blue-700 block bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                              #{r.sapGateEntryNo}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isPreviewOnly}
                              onClick={() => {
                                setQuickLinkRecord(r);
                                setQuickSapNo('');
                              }}
                              title={isPreviewOnly ? 'Preview only — database not connected' : 'Link SAP Gate Entry Number'}
                              className="text-[11px] text-indigo-600 hover:text-indigo-800 underline font-sans disabled:text-slate-400 disabled:no-underline disabled:cursor-not-allowed"
                            >
                              {isPreviewOnly ? 'Pending (Read-Only)' : '+ Link SAP No.'}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {isSapMatched ? (
                            isDiscrepancy ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                Discrepancy
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Matched with SAP
                              </span>
                            )
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                              Pending SAP Entry
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-700">
                          {formatCurrency(r.grandTaxableAmt)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-indigo-600 font-semibold">
                          {formatCurrency(r.grandGstAmt)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-800">
                          {formatCurrency(r.grandInvoiceAmt)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {r.status === 'Draft' && onEditDraft && (
                              <button
                                type="button"
                                onClick={() => onEditDraft(r)}
                                title="Resume and submit this draft"
                                className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[10px] font-bold flex items-center gap-1 transition-colors"
                              >
                                <Edit3 className="w-3 h-3" />
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onPrintRecord(r)}
                              title="Print official gate pass slip"
                              className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Line Items & SAP Audit Details */}
                      {isExpanded && (
                        <tr className="bg-indigo-50/20">
                          <td colSpan={12} className="p-4 border-y border-indigo-100 space-y-3">
                            {r.needsReview && (
                              <div className="bg-rose-50 p-3 rounded-lg border border-rose-200 flex items-start gap-2 text-xs text-rose-900">
                                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-bold block">Duplicate Reference Flagged for Review</span>
                                  <span className="text-[11px]">{r.reviewReason}</span>
                                </div>
                              </div>
                            )}

                            {/* SAP Audit info card */}
                            <div className="bg-blue-50/70 p-3 rounded-lg border border-blue-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                              <div>
                                <span className="font-bold text-blue-900 block">
                                  SAP Reconciliation Status: {r.sapStatus || (r.sapGateEntryNo ? 'Matched with SAP' : 'Pending SAP Inward')}
                                </span>
                                <span className="text-blue-700 text-[11px]">
                                  {r.sapGateEntryNo
                                    ? `Linked SAP Doc: #${r.sapGateEntryNo} | Posting Date: ${r.sapPostingDate || 'N/A'} | Notes: ${r.sapRemarks || 'Reconciled'}`
                                    : 'Material inwarded on Delivery Challan. Awaiting formal SAP invoice posting.'}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={isPreviewOnly}
                                onClick={() => {
                                  setQuickLinkRecord(r);
                                  setQuickSapNo(r.sapGateEntryNo || '');
                                  setQuickRemarks(r.sapRemarks || '');
                                }}
                                title={isPreviewOnly ? 'Preview only — database not connected' : 'Update SAP Reference'}
                                className="px-3 py-1 bg-white hover:bg-blue-100 text-blue-800 border border-blue-300 font-semibold rounded text-xs shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {r.sapGateEntryNo ? 'Edit SAP Reference' : '+ Link SAP Gate Entry No.'}
                              </button>
                            </div>

                            {/* Line Items Table */}
                            <div className="bg-white p-3 rounded-lg border border-indigo-100 shadow-2xs">
                              <h4 className="text-xs font-bold text-indigo-900 mb-2 uppercase tracking-wider">
                                Material Line Items ({r.items?.length || 0})
                              </h4>
                              <table className="w-full text-left text-xs font-mono border border-slate-200">
                                <thead className="bg-slate-100 text-slate-700 uppercase text-[10px]">
                                  <tr>
                                    <th className="p-2 border-r">Material Code</th>
                                    <th className="p-2 border-r">Description</th>
                                    <th className="p-2 border-r text-center">UoM</th>
                                    <th className="p-2 border-r text-right">Unit Price</th>
                                    <th className="p-2 border-r text-right">Inv Qty</th>
                                    <th className="p-2 border-r text-right">Taxable</th>
                                    <th className="p-2 border-r text-center">GST %</th>
                                    <th className="p-2 border-r text-right">GST Amt</th>
                                    <th className="p-2 text-right">Total Inv</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 text-[11px]">
                                  {r.items?.map((item, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50">
                                      <td className="p-2 border-r font-semibold text-slate-800">{item.materialCode || '-'}</td>
                                      <td className="p-2 border-r font-sans font-medium text-slate-800">{item.materialDescription}</td>
                                      <td className="p-2 border-r text-center font-sans">{item.uom}</td>
                                      <td className="p-2 border-r text-right">₹{formatNumber(item.unitPrice)}</td>
                                      <td className="p-2 border-r text-right font-bold">{formatNumber(item.invQty, 0)}</td>
                                      <td className="p-2 border-r text-right">₹{formatNumber(item.taxableAmt)}</td>
                                      <td className="p-2 border-r text-center">{item.gstPercent}%</td>
                                      <td className="p-2 border-r text-right text-indigo-600">₹{formatNumber(item.totalGstAmt)}</td>
                                      <td className="p-2 text-right font-bold text-emerald-800">₹{formatNumber(item.totalInvoiceAmt)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick SAP Link Modal */}
      {quickLinkRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                Link SAP Gate Entry Number
              </h3>
              <button
                type="button"
                onClick={() => setQuickLinkRecord(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 space-y-1">
                <div><strong>Gate Entry:</strong> {quickLinkRecord.gateEntryNo} (Plant {quickLinkRecord.plant})</div>
                <div><strong>Challan / Inv No:</strong> {quickLinkRecord.supplierInvoiceNo}</div>
                <div><strong>Supplier:</strong> {quickLinkRecord.supplierName}</div>
                <div><strong>Total Amount:</strong> {formatCurrency(quickLinkRecord.grandInvoiceAmt)}</div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  SAP Gate Entry Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 5000291823"
                  value={quickSapNo}
                  onChange={(e) => setQuickSapNo(e.target.value)}
                  className="w-full font-mono text-xs rounded-lg border border-slate-300 p-2.5 bg-slate-50 focus:bg-white"
                  autoFocus
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">SAP Posting Date</label>
                <input
                  type="date"
                  value={quickPostingDate}
                  onChange={(e) => setQuickPostingDate(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-slate-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  placeholder="e.g. Formal invoice processed"
                  value={quickRemarks}
                  onChange={(e) => setQuickRemarks(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-slate-50 focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setQuickLinkRecord(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isPreviewOnly}
                  onClick={handleQuickLinkSave}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold rounded-lg shadow-xs"
                >
                  Save & Link
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

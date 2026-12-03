import React from 'react';
import { GateEntryRecord } from '../types';
import { formatCurrency, formatNumber, numberToWords } from '../utils/formatters';
import { NTFLogo } from './NTFLogo';
import { Printer, X, ShieldCheck } from 'lucide-react';

interface Props {
  record: GateEntryRecord | null;
  onClose: () => void;
}

export const GateEntrySlipModal: React.FC<Props> = ({ record, onClose }) => {
  if (!record) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Modal Top Controls Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 print:hidden">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-800">Official Material Gate Pass Challan</h3>
              <p className="text-xs text-slate-500">System Record ID: {record.gateEntryNo}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4" /> Print Gate Pass Slip
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Slip Content */}
        <div id="printable-gate-slip" className="p-8 overflow-y-auto font-sans text-slate-800 bg-white">
          
          {/* Slip Company Header */}
          <div className="flex flex-wrap items-center justify-between border-b-2 border-slate-900 pb-5 mb-6 gap-4">
            <NTFLogo variant="print" showCompanyName={true} />

            <div className="text-right">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-widest mb-1">
                Plant Unit: <span className="text-indigo-800 font-mono text-sm">{record.plant}</span>
              </div>
              <div className="inline-block border-2 border-slate-900 px-3 py-1 rounded bg-slate-100 text-slate-900 font-mono font-bold text-sm shadow-xs">
                {record.gateEntryNo}
              </div>
              <p className="text-[11px] text-slate-500 font-mono mt-1">
                Entry Date: {record.gateEntryDate} ({record.status || 'Submitted'})
              </p>
            </div>
          </div>

          {record.needsReview && (
            <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
              <strong className="block">Flagged for Review:</strong>
              <span>{record.reviewReason}</span>
            </div>
          )}

          {/* Supplier & Invoice Details Grid */}
          <div className="grid grid-cols-2 gap-6 bg-slate-50 p-4 rounded-lg border border-slate-200 mb-6 text-xs">
            <div className="space-y-1.5">
              <div>
                <span className="text-slate-500 font-medium">Supplier Name:</span>{' '}
                <span className="font-bold text-slate-900">{record.supplierName}</span>
              </div>
              {record.city && (
                <div>
                  <span className="text-slate-500 font-medium">City:</span>{' '}
                  <span className="font-medium text-slate-800">{record.city}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500 font-medium">Supplier Code:</span>{' '}
                <span className="font-mono font-semibold">{record.supplierCode || 'N/A'}</span>
              </div>
              <div>
                <span className="text-slate-500 font-medium">Vehicle No:</span>{' '}
                <span className="font-mono font-bold text-slate-900">{record.vehicleNo || 'N/A'}</span>
              </div>
            </div>

            <div className="space-y-1.5 text-right">
              <div>
                <span className="text-slate-500 font-medium">Supplier Invoice / Challan No:</span>{' '}
                <span className="font-bold text-slate-900 font-mono">{record.supplierInvoiceNo}</span>
              </div>
              <div>
                <span className="text-slate-500 font-medium">Inward Doc Type:</span>{' '}
                <span className="font-semibold text-slate-800">{record.entryType || 'Tax Invoice'}</span>
              </div>
              <div>
                <span className="text-slate-500 font-medium">Doc Date:</span>{' '}
                <span className="font-mono">{record.invoiceDate}</span>
              </div>
              <div>
                <span className="text-slate-500 font-medium">SAP Gate Entry No:</span>{' '}
                <span className={`font-mono font-bold ${record.sapGateEntryNo ? 'text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200' : 'text-slate-500 italic'}`}>
                  {record.sapGateEntryNo || 'Pending SAP Entry'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-medium">Approved By:</span>{' '}
                <span className="font-semibold text-indigo-800">{record.approvedBy || 'Pending Signature'}</span>
              </div>
            </div>
          </div>

          {/* Material Items Table */}
          <div className="mb-6">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Material Specification Lines</h4>
            <table className="w-full text-left text-xs border border-slate-300">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 uppercase text-[10px]">
                <tr>
                  <th className="p-2 border-r border-slate-300">#</th>
                  <th className="p-2 border-r border-slate-300">Material Code</th>
                  <th className="p-2 border-r border-slate-300">Description</th>
                  <th className="p-2 border-r border-slate-300 text-center">UoM</th>
                  <th className="p-2 border-r border-slate-300 text-right">Unit Price</th>
                  <th className="p-2 border-r border-slate-300 text-right">Qty</th>
                  <th className="p-2 border-r border-slate-300 text-right">Taxable (N)</th>
                  <th className="p-2 border-r border-slate-300 text-center">GST %</th>
                  <th className="p-2 border-r border-slate-300 text-right">GST Amt (P)</th>
                  <th className="p-2 text-right">Total Inv. (Q)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                {record.items.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 text-center">{idx + 1}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{item.materialCode || '-'}</td>
                    <td className="p-2 border-r border-slate-200 font-sans font-medium">{item.materialDescription}</td>
                    <td className="p-2 border-r border-slate-200 text-center font-sans">{item.uom}</td>
                    <td className="p-2 border-r border-slate-200 text-right">₹{formatNumber(item.unitPrice)}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-bold">{formatNumber(item.invQty, 0)}</td>
                    <td className="p-2 border-r border-slate-200 text-right">₹{formatNumber(item.taxableAmt)}</td>
                    <td className="p-2 border-r border-slate-200 text-center">{item.gstPercent}%</td>
                    <td className="p-2 border-r border-slate-200 text-right">₹{formatNumber(item.totalGstAmt)}</td>
                    <td className="p-2 text-right font-bold text-slate-900">₹{formatNumber(item.totalInvoiceAmt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Grand Totals Block */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-t-2 border-slate-300 pt-4 mb-10">
            <div className="max-w-md">
              <span className="text-xs font-bold text-slate-700 block mb-1">Amount in Words:</span>
              <p className="text-xs italic text-slate-800 bg-slate-100 p-2.5 rounded border border-slate-200 font-medium">
                {numberToWords(record.grandInvoiceAmt)}
              </p>
            </div>

            <div className="text-right space-y-1.5 font-mono text-xs min-w-[220px]">
              <div className="flex justify-between text-slate-600">
                <span>Grand Taxable Amt:</span>
                <span className="font-semibold">{formatCurrency(record.grandTaxableAmt)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Grand GST Amt:</span>
                <span className="font-semibold">{formatCurrency(record.grandGstAmt)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 border-t border-slate-300 pt-1.5">
                <span>Total Invoice Amt:</span>
                <span className="text-indigo-800">{formatCurrency(record.grandInvoiceAmt)}</span>
              </div>
            </div>
          </div>

          {/* Signatures Footer */}
          <div className="grid grid-cols-3 gap-6 pt-12 border-t border-dashed border-slate-300 text-center text-xs text-slate-600">
            <div>
              <div className="border-b border-slate-400 mb-2 h-8"></div>
              <p className="font-semibold">Security Gate Officer</p>
            </div>
            <div>
              <div className="border-b border-slate-400 mb-2 h-8"></div>
              <p className="font-semibold">Store / Goods Receipt Clerk</p>
            </div>
            <div>
              <div className="border-b border-slate-400 mb-2 h-8 text-indigo-900 font-serif italic flex items-end justify-center pb-1 font-bold">
                {record.approvedBy || 'Approved'}
              </div>
              <p className="font-semibold">Authorized Authority ({record.approvedBy || 'Plant Head'})</p>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

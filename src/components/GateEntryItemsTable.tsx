import React from 'react';
import { GateEntryItem, MasterMaterial } from '../types';
import { UOM_OPTIONS, GST_PERCENT_OPTIONS } from '../data/masters';
import { formatCurrency, formatNumber, numberToWords } from '../utils/formatters';
import { Plus, Trash2, Package, Calculator, Info } from 'lucide-react';

interface Props {
  items: GateEntryItem[];
  materials: MasterMaterial[];
  onItemsChange: (updatedItems: GateEntryItem[]) => void;
  errors: Record<string, string>;
}

export const GateEntryItemsTable: React.FC<Props> = ({
  items,
  materials,
  onItemsChange,
  errors
}) => {
  const updateItem = (index: number, fieldUpdates: Partial<GateEntryItem>) => {
    const updated = [...items];
    const current = { ...updated[index], ...fieldUpdates };

    // Auto calculate math
    const unitPrice = typeof current.unitPrice === 'number' && !isNaN(current.unitPrice) ? current.unitPrice : 0;
    const invQty = typeof current.invQty === 'number' && !isNaN(current.invQty) ? current.invQty : 0;
    const gstPercent = typeof current.gstPercent === 'number' && !isNaN(current.gstPercent) ? current.gstPercent : 0;

    const taxableAmt = Number((unitPrice * invQty).toFixed(2));
    const totalGstAmt = Number((taxableAmt * (gstPercent / 100)).toFixed(2));
    const totalInvoiceAmt = Number((taxableAmt + totalGstAmt).toFixed(2));

    updated[index] = {
      ...current,
      taxableAmt,
      totalGstAmt,
      totalInvoiceAmt
    };

    onItemsChange(updated);
  };

  const handleMaterialCodeSelect = (index: number, code: string) => {
    const mat = materials.find(m => m.code === code);
    if (mat) {
      updateItem(index, {
        materialCode: code,
        materialDescription: mat.description,
        uom: mat.uom,
        unitPrice: mat.defaultUnitPrice,
        gstPercent: mat.defaultGstPercent
      });
    } else {
      updateItem(index, { materialCode: code });
    }
  };

  const addItemRow = () => {
    const newItem: GateEntryItem = {
      id: `item-${Date.now()}-${items.length + 1}`,
      materialCode: '',
      materialDescription: '',
      uom: 'NOS',
      unitPrice: 0,
      invQty: 1,
      taxableAmt: 0,
      gstPercent: 18,
      totalGstAmt: 0,
      totalInvoiceAmt: 0
    };
    onItemsChange([...items, newItem]);
  };

  const removeItemRow = (index: number) => {
    if (items.length === 1) {
      // Don't remove the last remaining item, just clear it
      onItemsChange([{
        id: `item-${Date.now()}-1`,
        materialCode: '',
        materialDescription: '',
        uom: 'NOS',
        unitPrice: 0,
        invQty: 0,
        taxableAmt: 0,
        gstPercent: 18,
        totalGstAmt: 0,
        totalInvoiceAmt: 0
      }]);
      return;
    }
    const updated = items.filter((_, i) => i !== index);
    onItemsChange(updated);
  };

  // Grand Totals across all line items
  const grandTaxableAmt = items.reduce((sum, item) => sum + (item.taxableAmt || 0), 0);
  const grandGstAmt = items.reduce((sum, item) => sum + (item.totalGstAmt || 0), 0);
  const grandInvoiceAmt = items.reduce((sum, item) => sum + (item.totalInvoiceAmt || 0), 0);

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5 mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-800">Material Line Items Specification</h2>
            <p className="text-xs text-slate-500">
              Taxable Amount (L×M = N), GST Amount (N×O = P), and Total Invoice Amount (N+P = Q) are calculated automatically
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={addItemRow}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-lg transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" /> Add Item Line
        </button>
      </div>

      {errors.items && (
        <div className="mb-3 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-center gap-2">
          <Info className="w-4 h-4 flex-shrink-0" />
          <span>{errors.items}</span>
        </div>
      )}

      {/* Table Container */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b border-slate-200 tracking-wider">
            <tr>
              <th className="py-3 px-2 text-center w-10">#</th>
              <th className="py-3 px-3 min-w-[140px]">
                Material Code
                <span className="block text-[9px] font-normal text-slate-400 capitalize">Optional</span>
              </th>
              <th className="py-3 px-3 min-w-[220px]">
                Material Description <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-slate-400 capitalize">Mandatory Field*</span>
              </th>
              <th className="py-3 px-2 min-w-[90px]">
                UoM <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-slate-400 capitalize">Mandatory*</span>
              </th>
              <th className="py-3 px-3 min-w-[110px] text-right">
                Unit Price (L) <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-slate-400 capitalize">Mandatory*</span>
              </th>
              <th className="py-3 px-3 min-w-[100px] text-right">
                Inv. Qty (M) <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-slate-400 capitalize">Mandatory*</span>
              </th>
              <th className="py-3 px-3 min-w-[120px] text-right bg-indigo-50/40">
                Taxable Amt (L×M=N) <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-indigo-600 capitalize">Auto Calculated</span>
              </th>
              <th className="py-3 px-2 min-w-[95px] text-center">
                Total GST % <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-slate-400 capitalize">Mandatory*</span>
              </th>
              <th className="py-3 px-3 min-w-[120px] text-right bg-indigo-50/40">
                Total GST Amt (N×O=P) <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-indigo-600 capitalize">Auto Calculated</span>
              </th>
              <th className="py-3 px-3 min-w-[130px] text-right bg-emerald-50/40">
                Total Inv. Amt (N+P=Q) <span className="text-red-500">*</span>
                <span className="block text-[9px] font-normal text-emerald-700 capitalize">Auto Calculated</span>
              </th>
              <th className="py-3 px-2 text-center w-12">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 bg-white">
            {items.map((item, idx) => (
              <tr key={item.id || idx} className="hover:bg-slate-50/70 transition-colors">
                {/* Index */}
                <td className="py-2.5 px-2 text-center text-slate-400 font-medium">{idx + 1}</td>

                {/* Material Code */}
                <td className="py-2.5 px-2">
                  <input
                    type="text"
                    placeholder="e.g. BOP-10014..."
                    list={`mat-code-list-${idx}`}
                    value={item.materialCode || ''}
                    onChange={(e) => handleMaterialCodeSelect(idx, e.target.value)}
                    className="w-full text-xs font-mono rounded border border-slate-300 px-2 py-1.5 focus:border-indigo-500 focus:outline-none"
                  />
                  <datalist id={`mat-code-list-${idx}`}>
                    {materials.map(m => (
                      <option key={m.code} value={m.code}>{m.description}</option>
                    ))}
                  </datalist>
                </td>

                {/* Material Description (Mandatory) */}
                <td className="py-2.5 px-2">
                  <input
                    type="text"
                    placeholder="Material description..."
                    value={item.materialDescription || ''}
                    onChange={(e) => updateItem(idx, { materialDescription: e.target.value })}
                    className={`w-full text-xs rounded border px-2 py-1.5 focus:border-indigo-500 focus:outline-none ${
                      !item.materialDescription && errors.items ? 'border-red-500 bg-red-50/30' : 'border-slate-300'
                    }`}
                  />
                </td>

                {/* UoM (Mandatory) */}
                <td className="py-2.5 px-2">
                  <select
                    value={item.uom || 'NOS'}
                    onChange={(e) => updateItem(idx, { uom: e.target.value })}
                    className="w-full text-xs rounded border border-slate-300 px-1.5 py-1.5 focus:border-indigo-500 focus:outline-none bg-white"
                  >
                    {UOM_OPTIONS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </td>

                {/* Unit Price (L) */}
                <td className="py-2.5 px-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={item.unitPrice > 0 ? item.unitPrice : ''}
                    onChange={(e) => updateItem(idx, { unitPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full text-xs text-right font-mono rounded border border-slate-300 px-2 py-1.5 focus:border-indigo-500 focus:outline-none"
                  />
                </td>

                {/* Inv. Qty (M) */}
                <td className="py-2.5 px-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    value={item.invQty > 0 ? item.invQty : ''}
                    onChange={(e) => updateItem(idx, { invQty: parseFloat(e.target.value) || 0 })}
                    className="w-full text-xs text-right font-mono rounded border border-slate-300 px-2 py-1.5 focus:border-indigo-500 focus:outline-none"
                  />
                </td>

                {/* Taxable Amt (L x M = N) */}
                <td className="py-2.5 px-2 bg-indigo-50/30 text-right font-mono font-semibold text-slate-800">
                  ₹{formatNumber(item.taxableAmt)}
                </td>

                {/* Total GST % (O) */}
                <td className="py-2.5 px-2 text-center">
                  <select
                    value={item.gstPercent}
                    onChange={(e) => updateItem(idx, { gstPercent: parseFloat(e.target.value) || 0 })}
                    className="w-full text-xs text-center rounded border border-slate-300 px-1 py-1.5 focus:border-indigo-500 focus:outline-none bg-white font-mono"
                  >
                    {GST_PERCENT_OPTIONS.map(g => (
                      <option key={g} value={g}>{g}%</option>
                    ))}
                  </select>
                </td>

                {/* Total GST Amt (N x O = P) */}
                <td className="py-2.5 px-2 bg-indigo-50/30 text-right font-mono font-semibold text-indigo-700">
                  ₹{formatNumber(item.totalGstAmt)}
                </td>

                {/* Total Invoice Amt (N + P = Q) */}
                <td className="py-2.5 px-2 bg-emerald-50/30 text-right font-mono font-bold text-emerald-800">
                  ₹{formatNumber(item.totalInvoiceAmt)}
                </td>

                {/* Delete Button */}
                <td className="py-2.5 px-2 text-center">
                  <button
                    type="button"
                    onClick={() => removeItemRow(idx)}
                    title="Remove item line"
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Summary Totals Footer */}
      <div className="mt-4 pt-4 border-t border-slate-200/80 bg-slate-50/60 p-4 rounded-lg">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-3">
          <div className="p-3 bg-white rounded-lg border border-slate-200">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-1">
              Total Taxable Amt (Σ N)
            </span>
            <span className="text-base font-bold font-mono text-slate-800">
              {formatCurrency(grandTaxableAmt)}
            </span>
          </div>

          <div className="p-3 bg-white rounded-lg border border-indigo-200 bg-indigo-50/20">
            <span className="text-[11px] font-medium text-indigo-600 uppercase tracking-wider block mb-1">
              Total GST Amt (Σ P)
            </span>
            <span className="text-base font-bold font-mono text-indigo-700">
              {formatCurrency(grandGstAmt)}
            </span>
          </div>

          <div className="p-3 bg-emerald-600 text-white rounded-lg shadow-xs">
            <span className="text-[11px] font-medium text-emerald-100 uppercase tracking-wider block mb-1">
              Grand Total Invoice Amt (Σ Q)
            </span>
            <span className="text-xl font-extrabold font-mono text-white">
              {formatCurrency(grandInvoiceAmt)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200">
          <Calculator className="w-4 h-4 text-indigo-600 flex-shrink-0" />
          <span className="font-semibold text-slate-700">Amount in Words:</span>
          <span className="italic font-medium text-slate-800">{numberToWords(grandInvoiceAmt)}</span>
        </div>
      </div>
    </div>
  );
};

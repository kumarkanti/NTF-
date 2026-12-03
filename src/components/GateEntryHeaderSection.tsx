import React from 'react';
import { GateEntryHeader, MasterSupplier, PlantMasterItem, ApproverMasterItem } from '../types';
import { APPROVED_BY_OPTIONS } from '../data/masters';
import { Building2, Calendar, FileText, Truck, UserCheck, Sparkles, MapPin } from 'lucide-react';

interface Props {
  header: GateEntryHeader;
  onChange: (updated: Partial<GateEntryHeader>) => void;
  suppliers: MasterSupplier[];
  plants?: PlantMasterItem[];
  approvers?: ApproverMasterItem[];
  errors: Record<string, string>;
  userPlantScope?: string;
}

export const GateEntryHeaderSection: React.FC<Props> = ({
  header,
  onChange,
  suppliers,
  plants = [],
  approvers = [],
  errors,
  userPlantScope
}) => {
  const isPlantLocked = userPlantScope && userPlantScope !== 'ALL';
  const currentPlantObj = plants.find(p => p.unit === (isPlantLocked ? userPlantScope : header.plant));

  const handleSupplierCodeChange = (code: string) => {
    const found = suppliers.find(s => s.code === code);
    onChange({
      supplierCode: code,
      supplierName: found ? found.name : header.supplierName,
      city: found && found.city ? found.city : header.city
    });
  };

  const handleSupplierNameChange = (name: string) => {
    const found = suppliers.find(s => s.name.toLowerCase() === name.toLowerCase());
    onChange({
      supplierName: name,
      supplierCode: found ? found.code : header.supplierCode,
      city: found && found.city ? found.city : header.city
    });
  };

  const handlePlantChange = (plantUnit: string) => {
    const plantObj = plants.find(p => p.unit === plantUnit);
    let autoApprovedBy = header.approvedBy;
    if (plantObj && !autoApprovedBy) {
      autoApprovedBy = `${plantObj.plantHead} (Plant Head)`;
    }
    onChange({
      plant: plantUnit,
      approvedBy: autoApprovedBy
    });
  };

  // Compile approver options combining Master approvers with standard role options
  const approverOptionsList = Array.from(
    new Set([
      ...approvers.filter(a => a.active !== false).map(a => `${a.name} (${a.role}${a.plantUnit && a.plantUnit !== 'ALL' ? ` - ${a.plantUnit}` : ''})`),
      ...APPROVED_BY_OPTIONS
    ])
  );

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5 mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-800">NTF India Pvt. Ltd. - Gate Entry Header Information</h2>
            <p className="text-xs text-slate-500">Enter general invoice and delivery details for material receipt</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full border border-amber-200/60 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            * Red indicates Mandatory Fields
          </span>
          <span className="text-xs font-medium px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200/60 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-emerald-600" />
            Auto-Generated / Linked
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Plant (Mandatory) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
            <span>
              Plant <span className="text-red-500 font-bold">*</span>
            </span>
            {isPlantLocked && (
              <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-200">
                🔒 Locked to {userPlantScope}
              </span>
            )}
            {!isPlantLocked && header.id && (
              <span className="text-[10px] font-bold text-indigo-800 bg-indigo-100 px-1.5 py-0.5 rounded border border-indigo-200">
                Draft Plant Locked
              </span>
            )}
          </label>
          <select
            value={isPlantLocked ? userPlantScope : header.plant}
            disabled={Boolean(isPlantLocked || header.id)}
            onChange={(e) => handlePlantChange(e.target.value)}
            className={`w-full text-sm font-semibold rounded-lg border px-3 py-2 transition-all ${
              isPlantLocked || header.id
                ? 'bg-amber-50/70 border-amber-300 text-amber-950 font-mono cursor-not-allowed'
                : errors.plant ? 'border-red-500 bg-red-50/30' : 'border-slate-300 bg-slate-50/50 focus:bg-white'
            }`}
          >
            <option value="">-- Select Plant --</option>
            {plants.map(p => (
              <option key={p.unit} value={p.unit}>Plant {p.unit}</option>
            ))}
          </select>
          {errors.plant && <p className="text-[11px] text-red-500 mt-1">{errors.plant}</p>}

          {currentPlantObj && (
            <div className="mt-1.5 p-2 bg-indigo-50/60 rounded-md border border-indigo-100 text-[11px] text-indigo-900 leading-tight">
              <span className="font-semibold block text-indigo-950">Plant {currentPlantObj.unit} Matrix:</span>
              <span>PH: {currentPlantObj.plantHead} | SCM: {currentPlantObj.scmHead}</span>
            </div>
          )}
        </div>

        {/* Gate Entry No. (Auto Generated) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Gate Entry No.
            <span className="ml-1 text-[10px] font-normal text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
              {header.id ? 'Draft Number Assigned' : 'Assigned on Save'}
            </span>
          </label>
          <div className="relative">
            <input
              type="text"
              readOnly
              value={header.gateEntryNo || ''}
              placeholder="Select Plant to preview number"
              className="w-full text-sm font-mono font-medium rounded-lg border border-slate-200 bg-slate-100/80 px-3 py-2 text-slate-600 cursor-not-allowed select-all"
            />
          </div>
        </div>

        {/* Gate Entry Date (Auto filled) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
            <span>Gate Entry Date</span>
            <span className="text-[10px] font-normal text-slate-400">Auto Filled</span>
          </label>
          <div className="relative">
            <input
              type="date"
              value={header.gateEntryDate}
              onChange={(e) => onChange({ gateEntryDate: e.target.value })}
              className="w-full text-sm rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Supplier Invoice No. (Mandatory) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Supplier Invoice No. <span className="text-red-500 font-bold">*</span>
            <span className="ml-1 text-[10px] font-normal text-slate-400">(Mandatory Field)</span>
          </label>
          <input
            type="text"
            placeholder="e.g. 1379/2026-27"
            value={header.supplierInvoiceNo}
            onChange={(e) => onChange({ supplierInvoiceNo: e.target.value })}
            className={`w-full text-sm rounded-lg border px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
              errors.supplierInvoiceNo ? 'border-red-500 bg-red-50/30' : 'border-slate-300'
            }`}
          />
          {errors.supplierInvoiceNo && <p className="text-[11px] text-red-500 mt-1">{errors.supplierInvoiceNo}</p>}
        </div>

        {/* Invoice Date (Mandatory) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Invoice Date <span className="text-red-500 font-bold">*</span>
            <span className="ml-1 text-[10px] font-normal text-slate-400">(Mandatory Field*)</span>
          </label>
          <input
            type="date"
            value={header.invoiceDate}
            onChange={(e) => onChange({ invoiceDate: e.target.value })}
            className={`w-full text-sm rounded-lg border px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
              errors.invoiceDate ? 'border-red-500 bg-red-50/30' : 'border-slate-300'
            }`}
          />
          {errors.invoiceDate && <p className="text-[11px] text-red-500 mt-1">{errors.invoiceDate}</p>}
        </div>

        {/* Supplier Code (Optional) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Supplier Code
            <span className="ml-1 text-[10px] font-normal text-slate-400">(Optional - Auto Matches)</span>
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="e.g. 1000000526"
              list="supplier-codes-list"
              value={header.supplierCode}
              onChange={(e) => handleSupplierCodeChange(e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <datalist id="supplier-codes-list">
              {suppliers.map(s => (
                <option key={s.code} value={s.code}>{s.name} ({s.code}) - {s.city || 'N/A'}</option>
              ))}
            </datalist>
          </div>
        </div>

        {/* Supplier Name (Mandatory) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Supplier Name <span className="text-red-500 font-bold">*</span>
            <span className="ml-1 text-[10px] font-normal text-slate-400">(Mandatory Field*)</span>
          </label>
          <input
            type="text"
            placeholder="e.g. S.B.B. Mouldings Pvt Ltd"
            list="supplier-names-list"
            value={header.supplierName}
            onChange={(e) => handleSupplierNameChange(e.target.value)}
            className={`w-full text-sm rounded-lg border px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
              errors.supplierName ? 'border-red-500 bg-red-50/30' : 'border-slate-300'
            }`}
          />
          <datalist id="supplier-names-list">
            {suppliers.map(s => (
              <option key={s.code} value={s.name}>{s.code} - {s.city || ''}</option>
            ))}
          </datalist>
          {errors.supplierName && <p className="text-[11px] text-red-500 mt-1">{errors.supplierName}</p>}
        </div>

        {/* City (Optional - directly after Supplier Name) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              City
            </span>
            <span className="text-[10px] font-normal text-slate-400">Optional</span>
          </label>
          <input
            type="text"
            placeholder="e.g. Manesar / Gurugram"
            value={header.city || ''}
            onChange={(e) => onChange({ city: e.target.value })}
            className="w-full text-sm rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        {/* Vehicle No. (Optional) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Vehicle No.
            <span className="ml-1 text-[10px] font-normal text-slate-400">(Optional)</span>
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="e.g. HR47E5275"
              value={header.vehicleNo}
              onChange={(e) => onChange({ vehicleNo: e.target.value.toUpperCase() })}
              className="w-full text-sm font-mono uppercase rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Approved By (Optional) */}
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
            <span>Approved By</span>
            <span className="text-[10px] font-normal text-slate-400">Master Linked (Optional)</span>
          </label>
          <select
            value={header.approvedBy}
            onChange={(e) => onChange({ approvedBy: e.target.value })}
            className="w-full text-sm rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">-- Select Authority / Approver --</option>
            {approverOptionsList.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>

        {/* Inward Document Type */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
            <span>Inward Doc Type</span>
            <span className="text-[10px] font-medium text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">Workflow</span>
          </label>
          <select
            value={header.entryType || 'Delivery Challan (Pending Invoice)'}
            onChange={(e) => onChange({ entryType: e.target.value as any })}
            className="w-full text-sm rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 font-medium"
          >
            <option value="Delivery Challan (Pending Invoice)">Delivery Challan (Pending Invoice)</option>
            <option value="Tax Invoice (Direct)">Tax Invoice (Direct Inward)</option>
            <option value="Without PO / Direct Inward">Without PO / Direct Inward</option>
          </select>
        </div>

        {/* SAP Gate Entry No. (Optional / Linked from SAP Uploader) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 text-[10px] font-bold rounded">SAP ERP</span>
              SAP Gate Entry No.
            </span>
            <span className="text-[10px] font-normal text-slate-400">Optional</span>
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="e.g. 5000291823"
              value={header.sapGateEntryNo || ''}
              onChange={(e) => {
                const val = e.target.value.trim();
                onChange({
                  sapGateEntryNo: val,
                  sapStatus: val ? 'Matched with SAP' : 'Pending SAP Entry'
                });
              }}
              className="w-full text-sm font-mono rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          {header.sapGateEntryNo ? (
            <p className="text-[10px] text-emerald-600 font-medium mt-1 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Linked to SAP Doc #{header.sapGateEntryNo}
            </p>
          ) : (
            <p className="text-[10px] text-amber-600 mt-1">
              * Challan inward - match later via SAP Uploader
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { MasterSupplier } from '../../types';
import {
  Users,
  Search,
  Plus,
  UploadCloud,
  Download,
  Trash2,
  Edit2,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  X,
  MapPin,
  Building,
  Hash,
  Sparkles,
  RefreshCw
} from 'lucide-react';

interface Props {
  suppliers: MasterSupplier[];
  onUpdateSuppliers: (suppliers: MasterSupplier[]) => void;
  canEdit?: boolean;
}

export const SupplierMaster: React.FC<Props> = ({
  suppliers,
  onUpdateSuppliers,
  canEdit = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCity, setSelectedCity] = useState('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<MasterSupplier | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    id: '',
    code: '',
    name: '',
    city: ''
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Excel Upload State
  const [uploadPreview, setUploadPreview] = useState<MasterSupplier[]>([]);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filtered Suppliers
  const cities = Array.from(new Set(suppliers.map(s => s.city || 'Unassigned'))).filter(Boolean);

  const filteredSuppliers = suppliers.filter(s => {
    const matchesSearch =
      s.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.city && s.city.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (s.id && s.id.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCity =
      selectedCity === 'ALL' ||
      (selectedCity === 'Unassigned' && !s.city) ||
      s.city === selectedCity;

    return matchesSearch && matchesCity;
  });

  const handleOpenAddModal = (supplier?: MasterSupplier) => {
    if (supplier) {
      setEditingSupplier(supplier);
      setFormData({
        id: supplier.id || `SUP-${supplier.code}`,
        code: supplier.code,
        name: supplier.name,
        city: supplier.city || ''
      });
    } else {
      setEditingSupplier(null);
      setFormData({
        id: `SUP-${Date.now().toString().slice(-6)}`,
        code: '',
        name: '',
        city: ''
      });
    }
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.code.trim()) {
      setFormError('Supplier Code is mandatory');
      return;
    }
    if (!formData.name.trim()) {
      setFormError('Supplier Name is mandatory');
      return;
    }

    const supplierItem: MasterSupplier = {
      id: formData.id.trim() || `SUP-${formData.code.trim()}`,
      code: formData.code.trim(),
      name: formData.name.trim(),
      city: formData.city.trim()
    };

    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(supplierItem)
      });

      if (!res.ok) {
        throw new Error('Failed to save supplier on server');
      }

      // Update local list
      let updated: MasterSupplier[];
      if (editingSupplier) {
        updated = suppliers.map(s => (s.code === editingSupplier.code ? supplierItem : s));
      } else {
        // Remove existing with same code if any, then append
        updated = [...suppliers.filter(s => s.code !== supplierItem.code), supplierItem];
      }
      onUpdateSuppliers(updated);
      setIsAddModalOpen(false);
      setEditingSupplier(null);
      setFormData({ id: '', code: '', name: '', city: '' });
      setFormError(null);
    } catch (err: any) {
      setFormError(err.message || 'Error saving supplier');
    }
  };

  const handleDeleteSupplier = async (code: string) => {
    if (!window.confirm(`Are you sure you want to delete supplier ${code}?`)) {
      return;
    }

    try {
      await fetch(`/api/suppliers/${encodeURIComponent(code)}`, {
        method: 'DELETE'
      });
      const updated = suppliers.filter(s => s.code !== code);
      onUpdateSuppliers(updated);
    } catch (err: any) {
      alert('Error deleting supplier: ' + err.message);
    }
  };

  // Excel File Parsing
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadErrors([]);
    setUploadPreview([]);
    setUploadSuccessMsg(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rawData: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });

        if (rawData.length === 0) {
          setUploadErrors(['The uploaded Excel sheet contains no data rows.']);
          return;
        }

        const parsedSuppliers: MasterSupplier[] = [];
        const errors: string[] = [];

        rawData.forEach((row, idx) => {
          // Normalize column headers
          const keys = Object.keys(row);
          const getVal = (colNames: string[]) => {
            const foundKey = keys.find(k =>
              colNames.some(name => k.toLowerCase().replace(/[^a-z0-9]/g, '') === name.toLowerCase().replace(/[^a-z0-9]/g, ''))
            );
            return foundKey ? String(row[foundKey]).trim() : '';
          };

          const id = getVal(['supplier id', 'supplierid', 'id', 'sup id', 'sr no']);
          const code = getVal(['supplier code', 'suppliercode', 'code', 'vendor code', 'sap code']);
          const name = getVal(['supplier name', 'suppliername', 'name', 'vendor name', 'company name']);
          const city = getVal(['city', 'location', 'plant city', 'address city', 'town']);

          if (!code && !name) {
            // Empty row, skip
            return;
          }

          if (!code) {
            errors.push(`Row ${idx + 2}: Missing Supplier Code`);
            return;
          }
          if (!name) {
            errors.push(`Row ${idx + 2}: Missing Supplier Name for code ${code}`);
            return;
          }

          parsedSuppliers.push({
            id: id || `SUP-${code}`,
            code,
            name,
            city: city || ''
          });
        });

        setUploadPreview(parsedSuppliers);
        setUploadErrors(errors);
      } catch (err: any) {
        setUploadErrors(['Failed to parse Excel file: ' + err.message]);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleConfirmUpload = async () => {
    if (uploadPreview.length === 0) return;
    setIsUploading(true);
    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(uploadPreview)
      });

      if (!res.ok) {
        throw new Error('Failed to bulk upload suppliers to backend');
      }

      // Merge into local list
      const mergedMap = new Map<string, MasterSupplier>();
      suppliers.forEach(s => mergedMap.set(s.code, s));
      uploadPreview.forEach(s => mergedMap.set(s.code, s));

      const updated = Array.from(mergedMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      onUpdateSuppliers(updated);

      setUploadSuccessMsg(`Successfully imported ${uploadPreview.length} suppliers into database!`);
      setTimeout(() => {
        setIsUploadModalOpen(false);
        setUploadPreview([]);
        setUploadSuccessMsg(null);
      }, 1800);
    } catch (err: any) {
      setUploadErrors([err.message || 'Error saving uploaded suppliers']);
    } finally {
      setIsUploading(false);
    }
  };

  // Generate Sample Excel Template
  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Supplier ID': 'SUP-1001',
        'Supplier Code': '1000000526',
        'Supplier Name': 'S.B.B. Mouldings Pvt Ltd',
        'City': 'Manesar'
      },
      {
        'Supplier ID': 'SUP-1002',
        'Supplier Code': '1000000412',
        'Supplier Name': 'Polymer Components India',
        'City': 'Gurugram'
      },
      {
        'Supplier ID': 'SUP-1003',
        'Supplier Code': '1000000789',
        'Supplier Name': 'Apex Fasteners & Hardware Ltd',
        'City': 'Faridabad'
      },
      {
        'Supplier ID': 'SUP-1004',
        'Supplier Code': '1000000914',
        'Supplier Name': 'Premier Electricals & Connectors',
        'City': 'Pune'
      },
      {
        'Supplier ID': 'SUP-1005',
        'Supplier Code': '1000001033',
        'Supplier Name': 'National Industrial Lubricants',
        'City': 'Bhiwadi'
      }
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Supplier_Master');
    XLSX.writeFile(wb, 'NTF_Supplier_Master_Template.xlsx');
  };

  // Export current list to Excel
  const handleExportSuppliers = () => {
    const dataToExport = suppliers.map((s, idx) => ({
      'S.No': idx + 1,
      'Supplier ID': s.id || `SUP-${s.code}`,
      'Supplier Code': s.code,
      'Supplier Name': s.name,
      'City': s.city || 'N/A'
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Suppliers');
    XLSX.writeFile(wb, `NTF_Suppliers_Master_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-700 rounded-lg">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Supplier Master Directory</h2>
              <p className="text-xs text-slate-500">
                Manage registered vendors, supplier codes, names, and plant cities
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSuppliers}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export Excel</span>
          </button>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setUploadPreview([]);
                  setUploadErrors([]);
                  setUploadSuccessMsg(null);
                  setIsUploadModalOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <UploadCloud className="w-4 h-4 text-emerald-600" />
                <span>Upload Excel</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenAddModal()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Supplier</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by code, supplier name, ID, or city..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">City:</span>
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50/50 font-medium text-slate-700 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Cities ({suppliers.length})</option>
              {cities.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-mono">
          Showing <span className="font-bold text-slate-800">{filteredSuppliers.length}</span> of {suppliers.length} Suppliers
        </div>
      </div>

      {/* Suppliers Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4">Supplier ID</th>
                <th className="py-3 px-4">Supplier Code</th>
                <th className="py-3 px-4">Supplier Name</th>
                <th className="py-3 px-4">City</th>
                {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} className="py-10 text-center text-slate-400">
                    <p className="text-sm font-medium">No suppliers match your search filters.</p>
                    <p className="text-xs mt-1">Try clearing filters or uploading an Excel file.</p>
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((s, idx) => (
                  <tr key={s.code} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-500">
                      {s.id || `SUP-${s.code}`}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">
                      {s.code}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {s.name}
                    </td>
                    <td className="py-2.5 px-4">
                      {s.city ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium border border-slate-200">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {s.city}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Not Specified</span>
                      )}
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-4 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => handleOpenAddModal(s)}
                          title="Edit Supplier"
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSupplier(s.code)}
                          title="Delete Supplier"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Supplier Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-fade-in">
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm font-bold">
                  {editingSupplier ? 'Edit Supplier Record' : 'Add New Supplier'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supplier ID
                  <span className="text-slate-400 font-normal ml-1">(Optional/System)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. SUP-1000000526"
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supplier Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 1000000526"
                  value={formData.code}
                  disabled={!!editingSupplier}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm ${
                    editingSupplier ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50/50 focus:bg-white'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20`}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supplier Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. S.B.B. Mouldings Pvt Ltd"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  City
                  <span className="text-slate-400 font-normal ml-1">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Manesar / Gurugram"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  {editingSupplier ? 'Update Supplier' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Uploader Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-emerald-900 via-slate-900 to-slate-900 px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-emerald-500/20 text-emerald-300 rounded-lg border border-emerald-400/30">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Supplier Master Excel Uploader</h3>
                  <p className="text-[11px] text-emerald-200/80">
                    Bulk upload vendors with Supplier ID, Supplier Code, Supplier Name, and City
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
              {/* Template Download Prompt */}
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-emerald-950 text-xs">Need an Excel template?</h4>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    Download the pre-formatted Excel template with required columns: <span className="font-mono font-semibold">Supplier ID</span>, <span className="font-mono font-semibold">Supplier Code</span>, <span className="font-mono font-semibold">Supplier Name</span>, and <span className="font-mono font-semibold">City</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-800 font-semibold border border-emerald-300 rounded-lg shadow-2xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
              </div>

              {/* Upload Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50/60 hover:bg-emerald-50/30 rounded-xl p-6 text-center cursor-pointer transition-all"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="p-3 bg-emerald-100 text-emerald-700 rounded-full">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800">
                      Click to choose or drag & drop Excel file (.xlsx, .xls, .csv)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Supports up to 5,000 supplier records per upload
                    </p>
                  </div>
                </div>
              </div>

              {/* Upload Status / Errors */}
              {uploadErrors.length > 0 && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle className="w-4 h-4 text-red-500" />
                    <span>Errors Encountered During Parsing:</span>
                  </div>
                  <ul className="list-disc list-inside text-[11px] space-y-0.5">
                    {uploadErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {uploadSuccessMsg && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{uploadSuccessMsg}</span>
                </div>
              )}

              {/* Preview Table */}
              {uploadPreview.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 text-xs">
                      Previewing {uploadPreview.length} Suppliers Ready for Import
                    </span>
                    <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-medium border border-emerald-200">
                      ✓ Valid Format
                    </span>
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0">
                        <tr>
                          <th className="p-2 border-b">#</th>
                          <th className="p-2 border-b">Supplier ID</th>
                          <th className="p-2 border-b">Supplier Code</th>
                          <th className="p-2 border-b">Supplier Name</th>
                          <th className="p-2 border-b">City</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {uploadPreview.slice(0, 50).map((p, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="p-2 text-slate-400">{i + 1}</td>
                            <td className="p-2">{p.id}</td>
                            <td className="p-2 font-bold text-indigo-700">{p.code}</td>
                            <td className="p-2 font-sans font-medium text-slate-900">{p.name}</td>
                            <td className="p-2 font-sans">{p.city || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {uploadPreview.length > 50 && (
                    <p className="text-[11px] text-slate-400 italic">
                      + {uploadPreview.length - 50} more records in file
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-xs text-slate-500">
                {uploadPreview.length > 0
                  ? `${uploadPreview.length} records ready to import`
                  : 'Select an Excel file to begin'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={uploadPreview.length === 0 || isUploading}
                  onClick={handleConfirmUpload}
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {isUploading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Importing...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm & Import ({uploadPreview.length})</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

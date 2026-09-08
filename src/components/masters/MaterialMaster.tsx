import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { MasterMaterial } from '../../types';
import {
  Package,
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
  Tag,
  Percent,
  Layers
} from 'lucide-react';

interface Props {
  materials: MasterMaterial[];
  onUpdateMaterials: (materials: MasterMaterial[]) => void;
  canEdit?: boolean;
}

const COMMON_UOMS = ['NOS', 'KG', 'MTR', 'SET', 'PCS', 'LTR', 'PKT', 'ROLL', 'SQM', 'PAIR'];

export const MaterialMaster: React.FC<Props> = ({
  materials,
  onUpdateMaterials,
  canEdit = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUom, setSelectedUom] = useState('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<MasterMaterial | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    code: '',
    description: '',
    uom: 'NOS',
    defaultUnitPrice: 0,
    defaultGstPercent: 18
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Excel Upload State
  const [uploadPreview, setUploadPreview] = useState<MasterMaterial[]>([]);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uomList = Array.from(new Set(materials.map(m => m.uom))).filter(Boolean);

  const filteredMaterials = materials.filter(m => {
    const matchesSearch =
      m.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.description.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesUom = selectedUom === 'ALL' || m.uom === selectedUom;

    return matchesSearch && matchesUom;
  });

  const handleOpenAddModal = (material?: MasterMaterial) => {
    if (material) {
      setEditingMaterial(material);
      setFormData({
        code: material.code,
        description: material.description,
        uom: material.uom,
        defaultUnitPrice: material.defaultUnitPrice !== undefined ? material.defaultUnitPrice : 0,
        defaultGstPercent: material.defaultGstPercent !== undefined ? material.defaultGstPercent : 18
      });
    } else {
      setEditingMaterial(null);
      setFormData({
        code: '',
        description: '',
        uom: 'NOS',
        defaultUnitPrice: 0,
        defaultGstPercent: 18
      });
    }
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.code.trim()) {
      setFormError('Material Code is mandatory');
      return;
    }
    if (!formData.description.trim()) {
      setFormError('Material Description is mandatory');
      return;
    }

    const materialItem: MasterMaterial = {
      code: formData.code.trim(),
      description: formData.description.trim(),
      uom: formData.uom.trim().toUpperCase(),
      defaultUnitPrice: Number(formData.defaultUnitPrice || 0),
      defaultGstPercent: Number(formData.defaultGstPercent || 18)
    };

    try {
      const res = await fetch('/api/materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(materialItem)
      });

      if (!res.ok) {
        throw new Error('Failed to save material to server');
      }

      let updated: MasterMaterial[];
      if (editingMaterial) {
        updated = materials.map(m => (m.code === editingMaterial.code ? materialItem : m));
      } else {
        updated = [...materials.filter(m => m.code !== materialItem.code), materialItem];
      }
      onUpdateMaterials(updated);
      setIsAddModalOpen(false);
      setEditingMaterial(null);
      setFormData({
        code: '',
        description: '',
        uom: 'NOS',
        defaultUnitPrice: 0,
        defaultGstPercent: 18
      });
      setFormError(null);
    } catch (err: any) {
      setFormError(err.message || 'Error saving material');
    }
  };

  const handleDeleteMaterial = async (code: string) => {
    if (!window.confirm(`Are you sure you want to delete material ${code}?`)) {
      return;
    }

    try {
      await fetch(`/api/materials/${encodeURIComponent(code)}`, {
        method: 'DELETE'
      });
      const updated = materials.filter(m => m.code !== code);
      onUpdateMaterials(updated);
    } catch (err: any) {
      alert('Error deleting material: ' + err.message);
    }
  };

  // Excel Parsing for Material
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

        const parsedMaterials: MasterMaterial[] = [];
        const errors: string[] = [];

        rawData.forEach((row, idx) => {
          const keys = Object.keys(row);
          const getVal = (colNames: string[]) => {
            const foundKey = keys.find(k =>
              colNames.some(name => k.toLowerCase().replace(/[^a-z0-9]/g, '') === name.toLowerCase().replace(/[^a-z0-9]/g, ''))
            );
            return foundKey ? String(row[foundKey]).trim() : '';
          };

          const code = getVal(['material code', 'materialcode', 'code', 'item code', 'part number', 'part no']);
          const description = getVal(['material description', 'description', 'materialdesc', 'item description', 'part description', 'name']);
          const uom = getVal(['uom', 'unit of measure', 'unit', 'measuring unit']) || 'NOS';
          const unitPrice = getVal(['default price', 'unit price', 'rate', 'price', 'standard price']);
          const gstPercent = getVal(['gst percent', 'gst %', 'gst', 'tax %', 'tax percent']);

          if (!code && !description) return;

          if (!code) {
            errors.push(`Row ${idx + 2}: Missing Material Code`);
            return;
          }
          if (!description) {
            errors.push(`Row ${idx + 2}: Missing Description for code ${code}`);
            return;
          }

          parsedMaterials.push({
            code,
            description,
            uom: uom.toUpperCase() || 'NOS',
            defaultUnitPrice: unitPrice ? Number(unitPrice) || 0 : 0,
            defaultGstPercent: gstPercent ? Number(gstPercent) || 18 : 18
          });
        });

        setUploadPreview(parsedMaterials);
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
      const res = await fetch('/api/materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(uploadPreview)
      });

      if (!res.ok) {
        throw new Error('Failed to bulk upload materials to backend');
      }

      const mergedMap = new Map<string, MasterMaterial>();
      materials.forEach(m => mergedMap.set(m.code, m));
      uploadPreview.forEach(m => mergedMap.set(m.code, m));

      const updated = Array.from(mergedMap.values()).sort((a, b) => a.code.localeCompare(b.code));
      onUpdateMaterials(updated);

      setUploadSuccessMsg(`Successfully imported ${uploadPreview.length} materials into database!`);
      setTimeout(() => {
        setIsUploadModalOpen(false);
        setUploadPreview([]);
        setUploadSuccessMsg(null);
      }, 1800);
    } catch (err: any) {
      setUploadErrors([err.message || 'Error saving uploaded materials']);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Material Code': 'MAT-NTF-001',
        'Material Description': 'PP Injection Molded Dashboard Trim Bezel',
        'UOM': 'NOS',
        'Default Price': 145.50,
        'GST %': 18
      },
      {
        'Material Code': 'MAT-NTF-002',
        'Material Description': 'EPDM Rubber Acoustic Seal Extrusion 1.2m',
        'UOM': 'MTR',
        'Default Price': 82.00,
        'GST %': 18
      },
      {
        'Material Code': 'MAT-NTF-003',
        'Material Description': 'High Tensile M6 Flange Bolts (Zinc Plated)',
        'UOM': 'KG',
        'Default Price': 230.00,
        'GST %': 18
      },
      {
        'Material Code': 'MAT-NTF-004',
        'Material Description': 'ABS Central Console Armrest Bracket',
        'UOM': 'SET',
        'Default Price': 310.00,
        'GST %': 18
      }
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Material_Master');
    XLSX.writeFile(wb, 'NTF_Material_Master_Template.xlsx');
  };

  const handleExportMaterials = () => {
    const dataToExport = materials.map((m, idx) => ({
      'S.No': idx + 1,
      'Material Code': m.code,
      'Material Description': m.description,
      'UOM': m.uom,
      'Default Price (INR)': m.defaultUnitPrice || 0,
      'Default GST %': m.defaultGstPercent || 18
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Materials');
    XLSX.writeFile(wb, `NTF_Material_Master_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-purple-50 text-purple-700 rounded-lg">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Material Master Catalog</h2>
              <p className="text-xs text-slate-500">
                Manage raw materials, components, descriptions, Unit of Measure (UOM), and tax rates
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportMaterials}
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
                <span>Add Material</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by code or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">UOM:</span>
            <select
              value={selectedUom}
              onChange={(e) => setSelectedUom(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50/50 font-medium text-slate-700 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All UOMs ({materials.length})</option>
              {uomList.map(u => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-mono">
          Showing <span className="font-bold text-slate-800">{filteredMaterials.length}</span> of {materials.length} Materials
        </div>
      </div>

      {/* Materials Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4">Material Code</th>
                <th className="py-3 px-4">Material Description</th>
                <th className="py-3 px-4 text-center">UOM</th>
                <th className="py-3 px-4 text-right">Default Rate (₹)</th>
                <th className="py-3 px-4 text-center">GST %</th>
                {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMaterials.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 7 : 6} className="py-10 text-center text-slate-400">
                    <p className="text-sm font-medium">No materials match your search criteria.</p>
                    <p className="text-xs mt-1">Try clearing filters or adding new items.</p>
                  </td>
                </tr>
              ) : (
                filteredMaterials.map((m, idx) => (
                  <tr key={m.code} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">
                      {m.code}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {m.description}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px] border border-slate-200">
                        {m.uom}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                      ₹{m.defaultUnitPrice !== undefined ? m.defaultUnitPrice.toFixed(2) : '0.00'}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono text-slate-700">
                      {m.defaultGstPercent !== undefined ? `${m.defaultGstPercent}%` : '18%'}
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-4 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => handleOpenAddModal(m)}
                          title="Edit Material"
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(m.code)}
                          title="Delete Material"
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

      {/* Add / Edit Material Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-fade-in">
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm font-bold">
                  {editingMaterial ? 'Edit Material Record' : 'Add New Material'}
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

            <form onSubmit={handleSaveMaterial} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Material Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MAT-NTF-1009"
                  value={formData.code}
                  disabled={!!editingMaterial}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm ${
                    editingMaterial ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50/50 focus:bg-white'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20`}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Material Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. PP Injection Molded Door Handle Housing..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    UOM <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.uom}
                    onChange={(e) => setFormData({ ...formData, uom: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {COMMON_UOMS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Default Rate (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.defaultUnitPrice}
                    onChange={(e) => setFormData({ ...formData, defaultUnitPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    GST %
                  </label>
                  <select
                    value={formData.defaultGstPercent}
                    onChange={(e) => setFormData({ ...formData, defaultGstPercent: parseInt(e.target.value) || 18 })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value={0}>0%</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                    <option value={28}>28%</option>
                  </select>
                </div>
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
                  {editingMaterial ? 'Update Material' : 'Save Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Upload Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]">
            <div className="bg-gradient-to-r from-purple-900 via-slate-900 to-slate-900 px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-purple-500/20 text-purple-300 rounded-lg border border-purple-400/30">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Material Master Excel Uploader</h3>
                  <p className="text-[11px] text-purple-200/80">
                    Bulk upload materials with Material Code, Description, UOM, and Pricing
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

            <div className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
              <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-purple-950 text-xs">Need an Excel template?</h4>
                  <p className="text-[11px] text-purple-800 mt-0.5">
                    Download the pre-formatted Excel template with columns: <span className="font-mono font-semibold">Material Code</span>, <span className="font-mono font-semibold">Material Description</span>, <span className="font-mono font-semibold">UOM</span>, <span className="font-mono font-semibold">Default Price</span>, and <span className="font-mono font-semibold">GST %</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 bg-white hover:bg-purple-100 text-purple-800 font-semibold border border-purple-300 rounded-lg shadow-2xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-purple-500 bg-slate-50/60 hover:bg-purple-50/30 rounded-xl p-6 text-center cursor-pointer transition-all"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="p-3 bg-purple-100 text-purple-700 rounded-full">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800">
                      Click to choose or drag & drop Excel file (.xlsx, .xls, .csv)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Auto-detects headers and validates units of measurement
                    </p>
                  </div>
                </div>
              </div>

              {uploadErrors.length > 0 && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle className="w-4 h-4 text-red-500" />
                    <span>Errors Encountered:</span>
                  </div>
                  <ul className="list-disc list-inside text-[11px]">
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

              {uploadPreview.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 text-xs">
                      Previewing {uploadPreview.length} Materials Ready for Import
                    </span>
                    <span className="text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded font-medium border border-purple-200">
                      ✓ Valid Format
                    </span>
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0">
                        <tr>
                          <th className="p-2 border-b">#</th>
                          <th className="p-2 border-b">Material Code</th>
                          <th className="p-2 border-b">Description</th>
                          <th className="p-2 border-b text-center">UOM</th>
                          <th className="p-2 border-b text-right">Price</th>
                          <th className="p-2 border-b text-center">GST%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {uploadPreview.slice(0, 50).map((p, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="p-2 text-slate-400">{i + 1}</td>
                            <td className="p-2 font-bold text-indigo-700">{p.code}</td>
                            <td className="p-2 font-sans font-medium text-slate-900">{p.description}</td>
                            <td className="p-2 text-center">{p.uom}</td>
                            <td className="p-2 text-right">₹{p.defaultUnitPrice || 0}</td>
                            <td className="p-2 text-center">{p.defaultGstPercent || 18}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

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
                  className="px-5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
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

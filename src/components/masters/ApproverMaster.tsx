import React, { useState } from 'react';
import { ApproverMasterItem, PlantMasterItem } from '../../types';
import {
  UserCheck,
  Search,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  X,
  Building,
  Mail,
  Phone,
  Shield,
  Download
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface Props {
  approvers: ApproverMasterItem[];
  plants: PlantMasterItem[];
  onUpdateApprovers: (approvers: ApproverMasterItem[]) => void;
  canEdit?: boolean;
}

const COMMON_ROLES = [
  'Plant Head',
  'SCM Head',
  'Chief Operating Officer (COO)',
  'Managing Director (MD)',
  'Quality Assurance Head',
  'Stores & Logistics Incharge',
  'Finance & Accounts Controller'
];

export const ApproverMaster: React.FC<Props> = ({
  approvers,
  plants,
  onUpdateApprovers,
  canEdit = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlant, setSelectedPlant] = useState('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingApprover, setEditingApprover] = useState<ApproverMasterItem | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    id: '',
    name: '',
    role: 'Plant Head',
    plantUnit: 'ALL',
    email: '',
    phone: '',
    active: true
  });
  const [formError, setFormError] = useState<string | null>(null);

  const filteredApprovers = approvers.filter(a => {
    const matchesSearch =
      a.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.email && a.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (a.phone && a.phone.includes(searchTerm));

    const matchesPlant = selectedPlant === 'ALL' || a.plantUnit === 'ALL' || a.plantUnit === selectedPlant;

    return matchesSearch && matchesPlant;
  });

  const handleOpenAddModal = (appr?: ApproverMasterItem) => {
    if (appr) {
      setEditingApprover(appr);
      setFormData({
        id: appr.id,
        name: appr.name,
        role: appr.role,
        plantUnit: appr.plantUnit || 'ALL',
        email: appr.email || '',
        phone: appr.phone || '',
        active: appr.active !== undefined ? appr.active : true
      });
    } else {
      setEditingApprover(null);
      setFormData({
        id: `APPR-${Date.now().toString().slice(-5)}`,
        name: '',
        role: 'Plant Head',
        plantUnit: 'ALL',
        email: '',
        phone: '',
        active: true
      });
    }
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleSaveApprover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('Approver Name is mandatory');
      return;
    }
    if (!formData.role.trim()) {
      setFormError('Approver Role/Designation is mandatory');
      return;
    }

    const item: ApproverMasterItem = {
      id: formData.id.trim() || `APPR-${Date.now().toString().slice(-5)}`,
      name: formData.name.trim(),
      role: formData.role.trim(),
      plantUnit: formData.plantUnit.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      active: formData.active
    };

    try {
      const res = await fetch('/api/approvers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item)
      });

      if (!res.ok) {
        throw new Error('Failed to save approver to server');
      }

      let updated: ApproverMasterItem[];
      if (editingApprover) {
        updated = approvers.map(a => (a.id === editingApprover.id ? item : a));
      } else {
        updated = [...approvers.filter(a => a.id !== item.id), item];
      }
      onUpdateApprovers(updated);
      setIsAddModalOpen(false);
      setEditingApprover(null);
      setFormData({
        id: '',
        name: '',
        role: 'Plant Head',
        plantUnit: 'ALL',
        email: '',
        phone: '',
        active: true
      });
      setFormError(null);
    } catch (err: any) {
      setFormError(err.message || 'Error saving approver');
    }
  };

  const handleDeleteApprover = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this approver authority?')) {
      return;
    }

    try {
      await fetch(`/api/approvers/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const updated = approvers.filter(a => a.id !== id);
      onUpdateApprovers(updated);
    } catch (err: any) {
      alert('Error deleting approver: ' + err.message);
    }
  };

  const handleToggleStatus = async (appr: ApproverMasterItem) => {
    const updatedItem = { ...appr, active: !appr.active };
    try {
      await fetch('/api/approvers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedItem)
      });
      const updated = approvers.map(a => (a.id === appr.id ? updatedItem : a));
      onUpdateApprovers(updated);
    } catch (err: any) {
      alert('Error toggling status: ' + err.message);
    }
  };

  const handleExportApprovers = () => {
    const dataToExport = approvers.map((a, idx) => ({
      'S.No': idx + 1,
      'Approver ID': a.id,
      'Name': a.name,
      'Role / Designation': a.role,
      'Plant Scope': a.plantUnit || 'ALL',
      'Email': a.email || 'N/A',
      'Phone': a.phone || 'N/A',
      'Status': a.active ? 'Active' : 'Inactive'
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Approver_Master');
    XLSX.writeFile(wb, `NTF_Approver_Master_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-50 text-blue-700 rounded-lg">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Approver Master Data Entry</h2>
              <p className="text-xs text-slate-500">
                Configure authorized approval authorities for Gate Entry signing across plant locations
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportApprovers}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export Excel</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => handleOpenAddModal()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Approver Authority</span>
            </button>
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
              placeholder="Search by approver name, role, email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Plant Scope:</span>
            <select
              value={selectedPlant}
              onChange={(e) => setSelectedPlant(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50/50 font-medium text-slate-700 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Plants</option>
              {plants.map(p => (
                <option key={p.unit} value={p.unit}>Plant {p.unit}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-mono">
          Showing <span className="font-bold text-slate-800">{filteredApprovers.length}</span> Approvers
        </div>
      </div>

      {/* Approvers Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4">Approver ID</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Role / Designation</th>
                <th className="py-3 px-4">Plant Scope</th>
                <th className="py-3 px-4">Contact Info</th>
                <th className="py-3 px-4 text-center">Status</th>
                {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredApprovers.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} className="py-10 text-center text-slate-400">
                    <p className="text-sm font-medium">No approvers match the current filters.</p>
                  </td>
                </tr>
              ) : (
                filteredApprovers.map((a, idx) => (
                  <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-500">{a.id}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{a.name}</td>
                    <td className="py-2.5 px-4">
                      <span className="font-semibold text-indigo-700">{a.role}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                        {a.plantUnit === 'ALL' ? 'ALL PLANTS' : `Plant ${a.plantUnit}`}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 space-y-0.5 text-[11px]">
                      {a.email && (
                        <div className="flex items-center gap-1 text-slate-600">
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{a.email}</span>
                        </div>
                      )}
                      {a.phone && (
                        <div className="flex items-center gap-1 text-slate-500 font-mono">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{a.phone}</span>
                        </div>
                      )}
                      {!a.email && !a.phone && <span className="text-slate-400">-</span>}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => canEdit && handleToggleStatus(a)}
                        disabled={!canEdit}
                        className={`px-2.5 py-0.5 rounded-full font-semibold text-[10px] uppercase tracking-wider transition-colors ${
                          a.active !== false
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-500 border border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {a.active !== false ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-4 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => handleOpenAddModal(a)}
                          title="Edit Approver"
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteApprover(a.id)}
                          title="Delete Approver"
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

      {/* Add / Edit Approver Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-fade-in">
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm font-bold">
                  {editingApprover ? 'Edit Approver Authority' : 'Add Approver Master Entry'}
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

            <form onSubmit={handleSaveApprover} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Approver ID <span className="text-slate-400 font-normal">(System/Reference)</span>
                </label>
                <input
                  type="text"
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mr. Rajesh Sharma"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Role / Designation <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  list="approver-roles-list"
                  placeholder="e.g. Plant Head / SCM Head"
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <datalist id="approver-roles-list">
                  {COMMON_ROLES.map(r => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Plant Unit Scope
                </label>
                <select
                  value={formData.plantUnit}
                  onChange={(e) => setFormData({ ...formData, plantUnit: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="ALL">All Plant Units (Corporate / Multi-Plant)</option>
                  {plants.map(p => (
                    <option key={p.unit} value={p.unit}>Plant {p.unit}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="r.sharma@ntfindia.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="approver-active-check"
                  checked={formData.active}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                />
                <label htmlFor="approver-active-check" className="font-semibold text-slate-700 cursor-pointer">
                  Active for Gate Entry Approval selection
                </label>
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
                  {editingApprover ? 'Update Approver' : 'Save Approver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { PlantMasterItem, ApproverMasterItem } from '../types';
import { Building2, Plus, Trash2, Edit3, UserCheck, Search, ShieldCheck, CheckCircle2, RefreshCw } from 'lucide-react';

interface Props {
  plants: PlantMasterItem[];
  onRefreshPlants: () => void;
  onSavePlant: (plant: PlantMasterItem) => Promise<void>;
  onDeletePlant: (unit: string) => Promise<void>;
}

export const MasterManagementTab: React.FC<Props> = ({
  plants,
  onRefreshPlants,
  onSavePlant,
  onDeletePlant
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'plants' | 'approvers'>('plants');
  
  // Plant Master Form state
  const [unit, setUnit] = useState('');
  const [plantHead, setPlantHead] = useState('');
  const [scmHead, setScmHead] = useState('Mr. Jashbir Singh');
  const [coo, setCoo] = useState('Mr. Sanjeev Sharma');
  const [md, setMd] = useState('Mr. Naman Jain');
  const [editingUnit, setEditingUnit] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const handleEditClick = (p: PlantMasterItem) => {
    setEditingUnit(p.unit);
    setUnit(p.unit);
    setPlantHead(p.plantHead);
    setScmHead(p.scmHead);
    setCoo(p.coo);
    setMd(p.md);
    setFormError('');
  };

  const handleResetForm = () => {
    setEditingUnit(null);
    setUnit('');
    setPlantHead('');
    setScmHead('Mr. Jashbir Singh');
    setCoo('Mr. Sanjeev Sharma');
    setMd('Mr. Naman Jain');
    setFormError('');
  };

  const handleSubmitPlant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit.trim()) {
      setFormError('Plant Unit Code is required (e.g. 1005)');
      return;
    }
    if (!plantHead.trim()) {
      setFormError('Plant Head Name is required');
      return;
    }

    await onSavePlant({
      unit: unit.trim(),
      plantHead: plantHead.trim(),
      scmHead: scmHead.trim() || 'Mr. Jashbir Singh',
      coo: coo.trim() || 'Mr. Sanjeev Sharma',
      md: md.trim() || 'Mr. Naman Jain'
    });

    handleResetForm();
  };

  const filteredPlants = plants.filter(p =>
    p.unit.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.plantHead.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.scmHead.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.coo.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.md.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Tab Header Controls */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-800">Master Administration & Approvers Matrix</h2>
            <p className="text-xs text-slate-500">Configure plant units, plant heads, SCM heads, COO, and MD approval mappings</p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveSubTab('plants')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              activeSubTab === 'plants'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Plant Master ({plants.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('approvers')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              activeSubTab === 'approvers'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Approver Matrix
          </button>
        </div>
      </div>

      {activeSubTab === 'plants' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Create / Edit Form */}
          <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5 h-fit">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" />
                {editingUnit ? `Edit Plant Unit ${editingUnit}` : 'Create New Plant Unit'}
              </h3>
              {editingUnit && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <form onSubmit={handleSubmitPlant} className="space-y-3">
              {formError && (
                <div className="p-2.5 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unit / Plant Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1001, 1002, 1105..."
                  value={unit}
                  disabled={!!editingUnit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full text-xs font-mono rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Plant Head Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Mr. Narendra Kumar"
                  value={plantHead}
                  onChange={(e) => setPlantHead(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SCM Head Name</label>
                <input
                  type="text"
                  placeholder="e.g. Mr. Jashbir Singh"
                  value={scmHead}
                  onChange={(e) => setScmHead(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">COO Name</label>
                <input
                  type="text"
                  placeholder="e.g. Mr. Sanjeev Sharma"
                  value={coo}
                  onChange={(e) => setCoo(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">MD Name</label>
                <input
                  type="text"
                  placeholder="e.g. Mr. Naman Jain"
                  value={md}
                  onChange={(e) => setMd(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {editingUnit ? 'Update Plant Master' : 'Save Plant Unit'}
                </button>
              </div>
            </form>
          </div>

          {/* Plant List Table */}
          <div className="lg:col-span-2 bg-white rounded-xl shadow-xs border border-slate-200/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="relative w-full max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search plant or authority..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="button"
                onClick={onRefreshPlants}
                className="text-xs text-slate-600 hover:text-indigo-600 flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh List
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Unit</th>
                    <th className="py-2.5 px-3">Plant Head</th>
                    <th className="py-2.5 px-3">SCM Head</th>
                    <th className="py-2.5 px-3">COO</th>
                    <th className="py-2.5 px-3">MD</th>
                    <th className="py-2.5 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredPlants.map((p) => (
                    <tr key={p.unit} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-600">
                        Plant {p.unit}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">{p.plantHead}</td>
                      <td className="py-2.5 px-3 text-slate-600">{p.scmHead}</td>
                      <td className="py-2.5 px-3 text-slate-600">{p.coo}</td>
                      <td className="py-2.5 px-3 text-slate-600">{p.md}</td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditClick(p)}
                            title="Edit Plant"
                            className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Delete Plant Unit ${p.unit}?`)) {
                                onDeletePlant(p.unit);
                              }
                            }}
                            title="Delete Plant"
                            className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: Approver Matrix Matching Exact User Image */}
      {activeSubTab === 'approvers' && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                Authorized Approvers Mapping Matrix
              </h3>
              <p className="text-xs text-slate-500">Unit-wise hierarchy for material inward gate entry authorization</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-800 text-white uppercase text-[11px] font-bold tracking-wider">
                <tr>
                  <th className="py-3 px-4 border-r border-slate-700">Unit</th>
                  <th className="py-3 px-4 border-r border-slate-700 bg-indigo-900/40">Plant Head</th>
                  <th className="py-3 px-4 border-r border-slate-700">SCM Head</th>
                  <th className="py-3 px-4 border-r border-slate-700 bg-slate-900/40">COO</th>
                  <th className="py-3 px-4">MD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800 font-medium">
                {plants.map((p, idx) => (
                  <tr key={p.unit} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700 border-r border-slate-200">
                      {p.unit}
                    </td>
                    <td className="py-3 px-4 border-r border-slate-200 bg-indigo-50/30 text-indigo-950 font-semibold">
                      {p.plantHead}
                    </td>
                    <td className="py-3 px-4 border-r border-slate-200">
                      {p.scmHead}
                    </td>
                    <td className="py-3 px-4 border-r border-slate-200 bg-slate-100/50">
                      {p.coo}
                    </td>
                    <td className="py-3 px-4 text-slate-900 font-semibold">
                      {p.md}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

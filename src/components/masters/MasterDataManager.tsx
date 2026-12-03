import React, { useState } from 'react';
import { MasterSupplier, MasterMaterial, ApproverMasterItem, PlantMasterItem, GateEntryRecord } from '../../types';
import { SupplierMaster } from './SupplierMaster';
import { MaterialMaster } from './MaterialMaster';
import { ApproverMaster } from './ApproverMaster';
import { SAPGateEntryUploader } from './SAPGateEntryUploader';
import { Users, Package, UserCheck, Building2, Database, Layers, UploadCloud, Zap, Download } from 'lucide-react';
import { HostingerDeploymentModal } from '../HostingerDeploymentModal';

interface Props {
  suppliers: MasterSupplier[];
  materials: MasterMaterial[];
  approvers: ApproverMasterItem[];
  plants: PlantMasterItem[];
  records?: GateEntryRecord[];
  onRefreshRecords?: () => void;
  userPlantScope?: string;
  onUpdateSuppliers: (suppliers: MasterSupplier[]) => void;
  onUpdateMaterials: (materials: MasterMaterial[]) => void;
  onUpdateApprovers: (approvers: ApproverMasterItem[]) => void;
  onSavePlant: (plant: PlantMasterItem) => Promise<void>;
  onDeletePlant: (unit: string) => Promise<void>;
  canEdit?: boolean;
  isPreviewOnly?: boolean;
}

export const MasterDataManager: React.FC<Props> = ({
  suppliers,
  materials,
  approvers,
  plants,
  records = [],
  onRefreshRecords = () => {},
  userPlantScope,
  onUpdateSuppliers,
  onUpdateMaterials,
  onUpdateApprovers,
  onSavePlant,
  onDeletePlant,
  canEdit = true,
  isPreviewOnly = false
}) => {
  const [activeTab, setActiveTab] = useState<'suppliers' | 'materials' | 'approvers' | 'plants' | 'sap-uploader'>('sap-uploader');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Plant Master Edit state
  const [plantUnit, setPlantUnit] = useState('');
  const [plantHead, setPlantHead] = useState('');
  const [scmHead, setScmHead] = useState('Mr. Jashbir Singh');
  const [coo, setCoo] = useState('Mr. Sanjeev Sharma');
  const [md, setMd] = useState('Mr. Naman Jain');
  const [editingPlantUnit, setEditingPlantUnit] = useState<string | null>(null);
  const [plantFormError, setPlantFormError] = useState('');

  const handleEditPlant = (p: PlantMasterItem) => {
    setEditingPlantUnit(p.unit);
    setPlantUnit(p.unit);
    setPlantHead(p.plantHead);
    setScmHead(p.scmHead);
    setCoo(p.coo);
    setMd(p.md);
    setPlantFormError('');
  };

  const handleResetPlantForm = () => {
    setEditingPlantUnit(null);
    setPlantUnit('');
    setPlantHead('');
    setScmHead('Mr. Jashbir Singh');
    setCoo('Mr. Sanjeev Sharma');
    setMd('Mr. Naman Jain');
    setPlantFormError('');
  };

  const handleSubmitPlant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plantUnit.trim()) {
      setPlantFormError('Plant Unit Code is required');
      return;
    }
    if (!plantHead.trim()) {
      setPlantFormError('Plant Head Name is required');
      return;
    }

    await onSavePlant({
      unit: plantUnit.trim(),
      plantHead: plantHead.trim(),
      scmHead: scmHead.trim() || 'Mr. Jashbir Singh',
      coo: coo.trim() || 'Mr. Sanjeev Sharma',
      md: md.trim() || 'Mr. Naman Jain'
    });

    handleResetPlantForm();
  };

  return (
    <div className="space-y-5">
      {/* Navigation Sub-Tabs */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto p-1">
          <button
            type="button"
            onClick={() => setActiveTab('suppliers')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'suppliers'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Supplier Master</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'suppliers' ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-200 text-slate-700'}`}>
              {suppliers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('materials')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'materials'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Material Master</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'materials' ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-200 text-slate-700'}`}>
              {materials.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('approvers')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'approvers'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Approver Master</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'approvers' ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-200 text-slate-700'}`}>
              {approvers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('plants')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'plants'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Plant Hierarchy Matrix</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'plants' ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-200 text-slate-700'}`}>
              {plants.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sap-uploader')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'sap-uploader'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <UploadCloud className="w-4 h-4 text-blue-300" />
            <span>SAP Gate Entry Uploader</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${activeTab === 'sap-uploader' ? 'bg-blue-800 text-blue-100' : 'bg-blue-100 text-blue-800'}`}>
              Reconcile
            </span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Download full project source ZIP and PostgreSQL database file for Hostinger Mumbai VPS"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download ZIP & SQL</span>
          </button>

          <div className="px-2 text-[11px] text-slate-500 font-medium hidden lg:flex items-center gap-1.5">
            <Database className={`w-3.5 h-3.5 ${isPreviewOnly ? 'text-amber-500' : 'text-emerald-500'}`} />
            <span>{isPreviewOnly ? 'Preview Mode (Read-Only)' : 'Database Synchronized'}</span>
          </div>
        </div>
      </div>

      {/* Tab Content Panels */}
      {activeTab === 'sap-uploader' && (
        <SAPGateEntryUploader
          records={records}
          plants={plants}
          onRefreshRecords={onRefreshRecords}
          userPlantScope={userPlantScope}
          canEdit={canEdit}
        />
      )}

      {activeTab === 'suppliers' && (
        <SupplierMaster
          suppliers={suppliers}
          onUpdateSuppliers={onUpdateSuppliers}
          canEdit={canEdit}
        />
      )}

      {activeTab === 'materials' && (
        <MaterialMaster
          materials={materials}
          onUpdateMaterials={onUpdateMaterials}
          canEdit={canEdit}
        />
      )}

      {activeTab === 'approvers' && (
        <ApproverMaster
          approvers={approvers}
          plants={plants}
          onUpdateApprovers={onUpdateApprovers}
          canEdit={canEdit}
        />
      )}

      {activeTab === 'plants' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Create / Edit Plant Form */}
          {canEdit && (
            <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5 h-fit">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  {editingPlantUnit ? `Edit Plant Unit ${editingPlantUnit}` : 'Create New Plant Unit'}
                </h3>
                {editingPlantUnit && (
                  <button
                    type="button"
                    onClick={handleResetPlantForm}
                    className="text-xs text-slate-400 hover:text-slate-600"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitPlant} className="space-y-3 text-xs">
                {plantFormError && (
                  <div className="p-2.5 bg-red-50 text-red-700 rounded-lg border border-red-200">
                    {plantFormError}
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit / Plant Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1005"
                    value={plantUnit}
                    disabled={!!editingPlantUnit}
                    onChange={(e) => setPlantUnit(e.target.value)}
                    className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Plant Head Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mr. Rajesh Sharma"
                    value={plantHead}
                    onChange={(e) => setPlantHead(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    SCM Head Name
                  </label>
                  <input
                    type="text"
                    value={scmHead}
                    onChange={(e) => setScmHead(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    COO Name
                  </label>
                  <input
                    type="text"
                    value={coo}
                    onChange={(e) => setCoo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    MD Name
                  </label>
                  <input
                    type="text"
                    value={md}
                    onChange={(e) => setMd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    {editingPlantUnit ? 'Update Plant' : 'Save Plant'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Plant List Cards */}
          <div className={`${canEdit ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-4`}>
            <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-4 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Registered Plant Units & Governance Structure ({plants.length})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plants.map((p) => (
                <div
                  key={p.unit}
                  className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 space-y-3 relative hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-900 font-mono font-bold text-xs rounded-lg">
                        Plant Unit: {p.unit}
                      </span>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditPlant(p)}
                          className="p-1 text-slate-400 hover:text-indigo-600 rounded"
                          title="Edit"
                        >
                          <Users className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePlant(p.unit)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title="Delete"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Plant Head:</span>
                      <span className="font-semibold text-slate-800">{p.plantHead}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">SCM Head:</span>
                      <span className="text-slate-700">{p.scmHead}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Chief Operating Officer:</span>
                      <span className="text-slate-700">{p.coo}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Managing Director:</span>
                      <span className="text-slate-700">{p.md}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Hostinger & ZIP Export Modal */}
      <HostingerDeploymentModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />
    </div>
  );
};

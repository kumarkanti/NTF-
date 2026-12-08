import React, { useState, useEffect, useRef } from 'react';
import {
  GateEntryHeader,
  GateEntryItem,
  GateEntryRecord,
  MasterSupplier,
  MasterMaterial,
  ApproverMasterItem,
  PlantMasterItem,
  UserRecord
} from './types';
import { LoginScreen } from './components/LoginScreen';
import { GateEntryHeaderSection } from './components/GateEntryHeaderSection';
import { GateEntryItemsTable } from './components/GateEntryItemsTable';
import { GateEntrySlipModal } from './components/GateEntrySlipModal';
import { MasterDataManager } from './components/masters/MasterDataManager';
import { ReportsTab } from './components/ReportsTab';
import { DashboardTab } from './components/DashboardTab';
import { UsersManagementTab } from './components/UsersManagementTab';
import { HostingerDeploymentModal } from './components/HostingerDeploymentModal';
import { NTFLogo } from './components/NTFLogo';
import {
  IMAGE_SAMPLE_HEADER,
  IMAGE_SAMPLE_ITEMS,
  INITIAL_PLANTS_AND_APPROVERS,
  SAMPLE_APPROVERS,
  SAMPLE_SUPPLIERS,
  SAMPLE_MATERIALS,
  INITIAL_USERS
} from './data/masters';
import {
  Save,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Printer,
  ShieldAlert,
  Building2,
  LayoutDashboard,
  FileSpreadsheet,
  FileText,
  Users,
  UserCheck,
  Lock,
  LogOut,
  Database,
  ShieldCheck,
  ChevronDown,
  Download
} from 'lucide-react';

function getEntryYearFromDate(dateStr?: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (match) {
    const yr = Number(match[1]);
    if (Number.isInteger(yr) && yr >= 2000 && yr <= 2100) {
      return yr;
    }
  }
  return new Date().getFullYear();
}

function formatPendingGateEntryNo(plantCode: string, gateEntryDate?: string): string {
  const trimmedPlant = (plantCode || '').trim();
  if (!trimmedPlant) return '';
  const yr = getEntryYearFromDate(gateEntryDate);
  return `GE-${trimmedPlant}-${yr}-PENDING`;
}

function createClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}`;
}

export default function App() {
  // Authentication State - Login Screen is first screen
  const [currentUser, setCurrentUser] = useState<UserRecord | null>(null);

  // Navigation State
  const [activeTab, setActiveTab] = useState<'entry' | 'dashboard' | 'reports' | 'masters' | 'users'>('entry');

  // RBAC permissions helper
  const isAdmin = currentUser?.role === 'Corporate Admin' || currentUser?.username === 'admin';
  const canEditMasters = isAdmin || currentUser?.role === 'Plant Manager';
  const userPlantScope = currentUser?.assignedPlant || 'ALL';
  const isPlantLocked = userPlantScope !== 'ALL';

  // Master Data State
  const [suppliers, setSuppliers] = useState<MasterSupplier[]>(SAMPLE_SUPPLIERS);
  const [materials, setMaterials] = useState<MasterMaterial[]>(SAMPLE_MATERIALS);
  const [approvers, setApprovers] = useState<ApproverMasterItem[]>(SAMPLE_APPROVERS);
  const [plants, setPlants] = useState<PlantMasterItem[]>(INITIAL_PLANTS_AND_APPROVERS);
  const [users, setUsers] = useState<UserRecord[]>(INITIAL_USERS);
  const [records, setRecords] = useState<GateEntryRecord[]>([]);

  const todayDate = new Date().toISOString().split('T')[0];

  // Gate Entry Form State
  const [header, setHeader] = useState<GateEntryHeader>({
    plant: '1001',
    gateEntryNo: formatPendingGateEntryNo('1001', todayDate),
    gateEntryDate: todayDate,
    supplierInvoiceNo: '',
    invoiceDate: todayDate,
    supplierCode: '',
    supplierName: '',
    city: '',
    vehicleNo: '',
    approvedBy: 'Mr. Rajesh Sharma (Plant Head)'
  });

  const [items, setItems] = useState<GateEntryItem[]>([
    {
      id: 'item-1',
      materialCode: '',
      materialDescription: '',
      uom: 'NOS',
      unitPrice: 0,
      invQty: 0,
      taxableAmt: 0,
      gstPercent: 18,
      totalGstAmt: 0,
      totalInvoiceAmt: 0
    }
  ]);

  const [selectedForPrint, setSelectedForPrint] = useState<GateEntryRecord | null>(null);
  const [isDeploymentModalOpen, setIsDeploymentModalOpen] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'warning' } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreviewOnly, setIsPreviewOnly] = useState(false);

  const clientRequestIdRef = useRef<string>(createClientRequestId());
  const submitLockRef = useRef<boolean>(false);

  // Sync plant scope only when user ID or assignedPlant actually changes
  useEffect(() => {
    if (currentUser) {
      const activePlant = currentUser.assignedPlant !== 'ALL' ? currentUser.assignedPlant : (header.plant || '1001');
      setHeader(prev => {
        if (prev.id) return prev; // Keep existing draft number & plant when switching unless locked
        return {
          ...prev,
          plant: activePlant,
          gateEntryNo: formatPendingGateEntryNo(activePlant, prev.gateEntryDate)
        };
      });

      // Security check: If non-admin attempts to view Users tab, revert to Entry
      if (!isAdmin && activeTab === 'users') {
        setActiveTab('entry');
      }
    }
  }, [currentUser?.id, currentUser?.assignedPlant]);

  // Fetch Masters, Plants, Users, Health & Records from Backend SQL Database
  const fetchSQLData = async () => {
    try {
      const [healthRes, mastersRes, usersRes, entriesRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/masters'),
        fetch('/api/users'),
        fetch('/api/gate-entries')
      ]);

      if (healthRes.ok) {
        const healthData = await healthRes.json();
        setIsPreviewOnly(Boolean(healthData?.previewOnly));
      } else {
        setIsPreviewOnly(false);
      }

      if (mastersRes.ok) {
        const mastersData = await mastersRes.json();
        if (Array.isArray(mastersData.suppliers) && mastersData.suppliers.length > 0) {
          setSuppliers(mastersData.suppliers);
        }
        if (Array.isArray(mastersData.materials) && mastersData.materials.length > 0) {
          setMaterials(mastersData.materials);
        }
        if (Array.isArray(mastersData.approvers) && mastersData.approvers.length > 0) {
          setApprovers(mastersData.approvers);
        }
        if (Array.isArray(mastersData.plants) && mastersData.plants.length > 0) {
          setPlants(mastersData.plants);
        }
      }

      if (usersRes.ok) {
        const usersData = await usersRes.json();
        if (Array.isArray(usersData) && usersData.length > 0) {
          setUsers(usersData);
          if (currentUser) {
            const updatedActive = usersData.find((u: UserRecord) => u.id === currentUser.id);
            if (updatedActive) setCurrentUser(updatedActive);
          }
        }
      }

      if (entriesRes.ok) {
        const entriesData = await entriesRes.json();
        setRecords(entriesData || []);
      }
    } catch (err) {
      console.error('Database sync info:', err);
    }
  };

  useEffect(() => {
    fetchSQLData();
  }, []);

  const showToast = (text: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 5000);
  };

  const handleHeaderChange = (updated: Partial<GateEntryHeader>) => {
    setHeader(prev => {
      const isEditingDraft = Boolean(prev.id);
      const effectivePlant = isEditingDraft
        ? prev.plant
        : (isPlantLocked ? userPlantScope : (updated.plant ?? prev.plant));
      const nextDate = updated.gateEntryDate ?? prev.gateEntryDate;
      const next = { ...prev, ...updated, plant: effectivePlant };

      if (!isEditingDraft) {
        // Update the plant/year prefix immediately on a new form
        next.gateEntryNo = formatPendingGateEntryNo(effectivePlant, nextDate);
      }
      return next;
    });

    if (formErrors) {
      const newErrors = { ...formErrors };
      Object.keys(updated).forEach(k => delete newErrors[k]);
      setFormErrors(newErrors);
    }
  };

  // Load Image Sample Data
  const handleLoadImageSampleData = () => {
    const samplePlant = isPlantLocked ? userPlantScope : IMAGE_SAMPLE_HEADER.plant;
    const sampleDate = IMAGE_SAMPLE_HEADER.gateEntryDate;
    clientRequestIdRef.current = createClientRequestId();
    setHeader({
      ...IMAGE_SAMPLE_HEADER,
      id: undefined,
      status: undefined,
      city: IMAGE_SAMPLE_HEADER.city || 'Manesar',
      plant: samplePlant,
      gateEntryNo: formatPendingGateEntryNo(samplePlant, sampleDate)
    });
    setItems(IMAGE_SAMPLE_ITEMS);
    setFormErrors({});
    showToast(`Loaded sample Gate Entry data for Plant ${samplePlant}!`, 'success');
  };

  // Load existing Draft into the form for editing/submission (keeps its assigned number)
  const handleEditDraft = (draftRecord: GateEntryRecord) => {
    clientRequestIdRef.current = createClientRequestId();
    setHeader({
      id: draftRecord.id,
      plant: draftRecord.plant,
      gateEntryNo: draftRecord.gateEntryNo,
      gateEntryDate: draftRecord.gateEntryDate,
      supplierInvoiceNo: draftRecord.supplierInvoiceNo,
      invoiceDate: draftRecord.invoiceDate,
      supplierCode: draftRecord.supplierCode || '',
      supplierName: draftRecord.supplierName,
      city: draftRecord.city || '',
      vehicleNo: draftRecord.vehicleNo || '',
      approvedBy: draftRecord.approvedBy || '',
      entryType: draftRecord.entryType,
      sapGateEntryNo: draftRecord.sapGateEntryNo || '',
      sapStatus: draftRecord.sapStatus,
      sapPostingDate: draftRecord.sapPostingDate || '',
      sapInvoiceNo: draftRecord.sapInvoiceNo || '',
      sapInvoiceAmt: draftRecord.sapInvoiceAmt,
      sapRemarks: draftRecord.sapRemarks || '',
      needsReview: draftRecord.needsReview,
      reviewReason: draftRecord.reviewReason,
      status: draftRecord.status
    });
    setItems(
      draftRecord.items && draftRecord.items.length > 0
        ? draftRecord.items
        : [
            {
              id: 'item-1',
              materialCode: '',
              materialDescription: '',
              uom: 'NOS',
              unitPrice: 0,
              invQty: 0,
              taxableAmt: 0,
              gstPercent: 18,
              totalGstAmt: 0,
              totalInvoiceAmt: 0
            }
          ]
    );
    setFormErrors({});
    setActiveTab('entry');
    showToast(`Loaded Draft ${draftRecord.gateEntryNo}. Submit to finalize with the same number.`, 'success');
  };

  // Clear and Reset Form for Next Entry (leaves all editable fields empty)
  const resetGateEntryForm = (clearPlant: boolean = true) => {
    const plant = isPlantLocked
      ? userPlantScope
      : (clearPlant ? '' : (header.plant || ''));
    const resetDate = new Date().toISOString().split('T')[0];
    clientRequestIdRef.current = createClientRequestId();
    setHeader({
      id: undefined,
      plant,
      gateEntryNo: formatPendingGateEntryNo(plant, resetDate),
      gateEntryDate: resetDate,
      supplierInvoiceNo: '',
      invoiceDate: '',
      supplierCode: '',
      supplierName: '',
      city: '',
      vehicleNo: '',
      approvedBy: '',
      entryType: 'Delivery Challan (Pending Invoice)' as any,
      sapGateEntryNo: '',
      sapStatus: undefined,
      sapPostingDate: '',
      sapInvoiceNo: '',
      sapInvoiceAmt: undefined,
      sapRemarks: '',
      needsReview: undefined,
      reviewReason: undefined,
      status: undefined
    });
    setItems([
      {
        id: 'item-1',
        materialCode: '',
        materialDescription: '',
        uom: 'NOS',
        unitPrice: 0,
        invQty: 0,
        taxableAmt: 0,
        gstPercent: 18,
        totalGstAmt: 0,
        totalInvoiceAmt: 0
      }
    ]);
    setFormErrors({});
  };

  // Clear Form button handler
  const handleClearForm = () => {
    resetGateEntryForm(true);
    showToast('Form cleared successfully.', 'success');
  };

  // Form Validation
  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};

    if (!header.plant) errs.plant = 'Plant is required';
    if (!header.supplierInvoiceNo.trim()) errs.supplierInvoiceNo = 'Supplier Invoice No. is mandatory';
    if (!header.invoiceDate) errs.invoiceDate = 'Invoice Date is mandatory';
    if (!header.supplierName.trim()) errs.supplierName = 'Supplier Name is mandatory';

    if (!items || items.length === 0) {
      errs.items = 'At least one material line item is required';
    } else {
      items.forEach((item, idx) => {
        if (!item.materialDescription.trim()) {
          errs.items = `Material Description is mandatory for line item #${idx + 1}`;
        } else if (item.invQty <= 0) {
          errs.items = `Invoice Quantity must be greater than zero for line item #${idx + 1}`;
        } else if (item.unitPrice <= 0) {
          errs.items = `Unit Price must be greater than zero for line item #${idx + 1}`;
        }
      });
    }

    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Save Record
  const handleSaveToSQL = async (status: 'Submitted' | 'Draft' = 'Submitted') => {
    if (isPreviewOnly) {
      showToast('Preview only — database not connected. Database writes are disabled.', 'warning');
      return;
    }

    if (submitLockRef.current) {
      return;
    }

    if (status === 'Submitted' && !validateForm()) {
      showToast('Please complete all mandatory fields highlighted in red.', 'error');
      return;
    }

    if (status === 'Draft') {
      const hasAnyHeaderData = Boolean(
        header.supplierInvoiceNo.trim() ||
        header.supplierName.trim() ||
        header.supplierCode.trim() ||
        header.vehicleNo.trim() ||
        header.city?.trim()
      );
      const hasAnyItemData = items.some(
        item =>
          item.materialCode.trim() !== '' ||
          item.materialDescription.trim() !== '' ||
          item.unitPrice > 0 ||
          item.invQty > 0
      );
      if (!header.plant) {
        setFormErrors({ plant: 'Plant is required' });
        showToast('Please select a Plant and enter gate entry details before saving a draft.', 'error');
        return;
      }
      if (!hasAnyHeaderData && !hasAnyItemData) {
        showToast('Form is empty. Enter gate entry details before saving a draft.', 'error');
        return;
      }
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    const effectivePlant = header.id
      ? header.plant
      : (isPlantLocked ? userPlantScope : header.plant);
    const grandTaxableAmt = items.reduce((sum, item) => sum + (item.taxableAmt || 0), 0);
    const grandGstAmt = items.reduce((sum, item) => sum + (item.totalGstAmt || 0), 0);
    const grandInvoiceAmt = items.reduce((sum, item) => sum + (item.totalInvoiceAmt || 0), 0);
    const idempotencyKey = clientRequestIdRef.current;

    const payload: GateEntryRecord = {
      ...header,
      plant: effectivePlant,
      id: header.id || '',
      status,
      clientRequestId: idempotencyKey,
      items,
      grandTaxableAmt,
      grandGstAmt,
      grandInvoiceAmt
    };

    try {
      const res = await fetch('/api/gate-entries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (res.ok && data.record) {
        const savedRecord: GateEntryRecord = data.record;
        if (savedRecord.needsReview) {
          showToast(
            `Gate Entry ${savedRecord.gateEntryNo} saved and FLAGGED FOR REVIEW: ${savedRecord.reviewReason}`,
            'warning'
          );
        } else if (data.idempotentReplay) {
          showToast(
            `Returned existing Gate Entry ${savedRecord.gateEntryNo} (duplicate request prevented).`,
            'success'
          );
        } else {
          showToast(
            `Gate Entry ${savedRecord.gateEntryNo} (${savedRecord.status}) saved! Form cleared for next entry.`,
            'success'
          );
        }
        fetchSQLData();
        setSelectedForPrint(savedRecord);
        // Clear all fields on the screen after save/submit so clicking Save again cannot submit a duplicate
        resetGateEntryForm(true);
      } else {
        showToast(`Error saving record: ${data.error || 'Unknown error'}`, 'error');
      }
    } catch (err: any) {
      showToast(`Network error: ${err.message}`, 'error');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // User Management Handlers
  const handleSaveUser = async (userData: Partial<UserRecord>) => {
    if (isPreviewOnly) {
      showToast('Preview only — database not connected. Database writes are disabled.', 'warning');
      return;
    }
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
      });
      if (res.ok) {
        showToast(`User ${userData.username} saved successfully!`, 'success');
        fetchSQLData();
      } else {
        const err = await res.json();
        showToast(`Failed saving user: ${err.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (isPreviewOnly) {
      showToast('Preview only — database not connected. Database writes are disabled.', 'warning');
      return;
    }
    try {
      const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('User deleted successfully.', 'success');
        fetchSQLData();
      } else {
        const err = await res.json();
        showToast(`Failed deleting user: ${err.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };

  // Plant Master Handlers
  const handleSavePlant = async (plant: PlantMasterItem) => {
    if (isPreviewOnly) {
      showToast('Preview only — database not connected. Database writes are disabled.', 'warning');
      return;
    }
    try {
      const res = await fetch('/api/plants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(plant)
      });
      if (res.ok) {
        showToast(`Plant Unit ${plant.unit} saved to Master Database!`, 'success');
        fetchSQLData();
      } else {
        const err = await res.json();
        showToast(`Failed saving plant: ${err.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };

  const handleDeletePlant = async (unit: string) => {
    if (isPreviewOnly) {
      showToast('Preview only — database not connected. Database writes are disabled.', 'warning');
      return;
    }
    try {
      const res = await fetch(`/api/plants/${unit}`, { method: 'DELETE' });
      if (res.ok) {
        showToast(`Plant Unit ${unit} deleted from Master Database.`, 'success');
        fetchSQLData();
      } else {
        const err = await res.json();
        showToast(`Failed deleting plant: ${err.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };

  const plantUnitsList = plants.map(p => p.unit);

  const previewBanner = isPreviewOnly ? (
    <div
      role="status"
      data-testid="preview-only-banner"
      className="bg-amber-500 text-slate-950 border-b border-amber-600 px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-2 shadow-xs"
    >
      <ShieldAlert className="w-4 h-4 shrink-0 text-slate-950" />
      <span>Preview only — database not connected</span>
      <span className="font-medium text-slate-900">
        (Showing read-only sample data. Database writes are disabled.)
      </span>
    </div>
  ) : null;

  // If user is not logged in, render Login Screen first
  if (!currentUser) {
    return (
      <LoginScreen
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          showToast(`Welcome, ${user.fullName}!`, 'success');
        }}
        availableUsers={users}
        plants={plants}
        onUserRegistered={fetchSQLData}
        isPreviewOnly={isPreviewOnly}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 antialiased font-sans pb-16">
      {previewBanner}
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-xl text-xs font-semibold flex items-center gap-2 border transition-all max-w-md ${
            toastMessage.type === 'success'
              ? 'bg-slate-900 text-emerald-300 border-emerald-500/40'
              : toastMessage.type === 'warning'
              ? 'bg-slate-900 text-amber-300 border-amber-500/50'
              : 'bg-slate-900 text-red-300 border-red-500/40'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : toastMessage.type === 'warning' ? (
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Top Application Header - Light Blue Theme */}
      <header className="bg-gradient-to-r from-sky-100 via-blue-50 to-sky-100 text-slate-800 border-b border-sky-200/90 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 pt-3 pb-0">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
            {/* Title & Branding */}
            <div className="flex items-center gap-4">
              <NTFLogo variant="header" showCompanyName={true} />
              <div className="hidden md:block h-8 w-px bg-sky-200"></div>
              <div className="hidden md:block">
                <span className="text-[10px] font-bold px-2 py-0.5 bg-sky-200/80 text-sky-900 rounded border border-sky-300/80 uppercase tracking-wider block w-fit mb-0.5">
                  Enterprise GE Portal
                </span>
                <p className="text-[11px] text-slate-600 font-medium">Material Gate Entry & Inward Approval Management</p>
              </div>
            </div>

            {/* Session User Badge & Logout Controls */}
            <div className="flex items-center gap-3 bg-white/95 p-2 rounded-xl border border-sky-200 shadow-xs">
              <div className="flex items-center gap-2 pl-1">
                <div className={`w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center ${
                  isAdmin ? 'bg-purple-600' : 'bg-blue-600'
                }`}>
                  {currentUser.fullName ? currentUser.fullName.charAt(0) : 'U'}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900">{currentUser.fullName}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 font-semibold rounded ${
                      isAdmin ? 'bg-purple-100 text-purple-800 border border-purple-200' : 'bg-sky-100 text-sky-800 border border-sky-200'
                    }`}>
                      {currentUser.role}
                    </span>
                  </div>
                  <span className="text-[10px] text-blue-800 font-mono font-medium block">
                    Scope: {isPlantLocked ? `Plant ${userPlantScope} Only` : 'All Plants (Corporate)'}
                  </span>
                </div>
              </div>

              {/* Admin quick switch selector */}
              {isAdmin && (
                <div className="border-l border-sky-200 pl-2 hidden sm:block">
                  <select
                    value={currentUser.id}
                    onChange={(e) => {
                      const found = users.find(u => u.id === e.target.value);
                      if (found) {
                        setCurrentUser(found);
                        showToast(`Switched active profile to ${found.fullName} (${found.assignedPlant === 'ALL' ? 'All Plants' : `Plant ${found.assignedPlant}`})`, 'success');
                      }
                    }}
                    className="bg-sky-50/80 text-xs font-mono text-slate-800 border border-sky-200 rounded-lg px-2.5 py-1 focus:outline-none focus:border-blue-500"
                    title="Switch user to test role permissions"
                  >
                    {users.some(u => u.active && u.role === 'Corporate Admin') && (
                      <optgroup label="Corporate Admin">
                        {users
                          .filter(u => u.active && u.role === 'Corporate Admin')
                          .map(u => (
                            <option key={u.id} value={u.id}>
                              {u.id === 'usr-admin' ? 'Corporate Admin (Full Access)' : u.fullName}
                            </option>
                          ))}
                      </optgroup>
                    )}
                    {users.some(u => u.active && u.role !== 'Corporate Admin') && (
                      <optgroup label="Plant Users & Auditors">
                        {users
                          .filter(u => u.active && u.role !== 'Corporate Admin')
                          .map(u => (
                            <option key={u.id} value={u.id}>
                              {u.assignedPlant !== 'ALL' ? `Plant ${u.assignedPlant} - ` : ''}
                              {u.fullName} ({u.role})
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              )}

              {/* Hostinger & ZIP Download Button */}
              <div className="border-l border-sky-200 pl-2">
                <button
                  type="button"
                  onClick={() => setIsDeploymentModalOpen(true)}
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  title="Download complete source code ZIP and Hostinger Mumbai VPS setup script"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download App ZIP</span>
                </button>
              </div>

              {/* Logout Button */}
              <div className="border-l border-sky-200 pl-2">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentUser(null);
                    showToast('You have been logged out.', 'success');
                  }}
                  className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Sign out of portal"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            </div>
          </div>

          {/* Navigation Tab Switcher */}
          <nav className="flex items-center gap-1 border-t border-sky-200/80 pt-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('entry')}
              className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'entry'
                  ? 'bg-white text-blue-700 border-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-white/60'
              }`}
            >
              <FileText className="w-4 h-4 text-blue-600" />
              Gate Entry Form
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-white text-blue-700 border-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-white/60'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-emerald-600" />
              Executive Dashboard
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'reports'
                  ? 'bg-white text-blue-700 border-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-white/60'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-600" />
              Reports & Registers
            </button>

            {/* Master Data Management Tab (Supplier, Material, Approver, Plant Matrix) */}
            <button
              type="button"
              onClick={() => setActiveTab('masters')}
              className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'masters'
                  ? 'bg-white text-blue-700 border-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-white/60'
              }`}
            >
              <Database className="w-4 h-4 text-blue-600" />
              Master Data & Uploader
            </button>

            {/* RBAC: Users & Role Permissions tab visible ONLY to Administrative user */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                  activeTab === 'users'
                    ? 'bg-white text-purple-700 border-purple-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-white/60'
                }`}
              >
                <Users className="w-4 h-4 text-purple-600" />
                <span>Users & Role Permissions</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-purple-100 text-purple-800 border border-purple-200 rounded font-semibold">
                  Admin
                </span>
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 mt-6">
        
        {/* TAB 1: Gate Entry Single Screen Form */}
        {activeTab === 'entry' && (
          <div>
            {/* Action Bar Guidance */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Material Gate Entry Inward Form
                    </h3>
                    {isPlantLocked ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-100 text-amber-900 rounded border border-amber-200">
                        🔒 Plant {userPlantScope} Restricted Access
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-900 rounded border border-emerald-200">
                        🌐 Unrestricted Scope (All Plants)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Auto calculations (<code className="text-indigo-700 font-mono">Taxable = Price × Qty</code>, <code className="text-indigo-700 font-mono">GST = Taxable × GST%</code>) update live as items are typed.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadImageSampleData}
                  className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs rounded-lg border border-amber-200 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                  Auto-Fill Sample Data
                </button>

                <button
                  type="button"
                  onClick={handleClearForm}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs rounded-lg border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear Form
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveToSQL('Submitted')}
                  disabled={isSubmitting || isPreviewOnly}
                  title={isPreviewOnly ? 'Preview only — database not connected' : 'Save and submit gate entry'}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {isSubmitting ? 'Saving...' : isPreviewOnly ? 'Writes Disabled (Preview)' : 'Save & Submit Gate Entry'}
                </button>
              </div>
            </div>

            {/* SECTION 1: Gate Entry Header Form with City field */}
            <GateEntryHeaderSection
              header={header}
              onChange={handleHeaderChange}
              suppliers={suppliers}
              plants={plants}
              approvers={approvers}
              errors={formErrors}
              userPlantScope={userPlantScope}
            />

            {/* SECTION 2: Material Line Items Table */}
            <GateEntryItemsTable
              items={items}
              materials={materials}
              onItemsChange={setItems}
              errors={formErrors}
            />

            {/* Bottom Form Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs mb-8">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Authorized Operator Session: <strong className="text-slate-800">{currentUser.fullName}</strong> ({isPlantLocked ? `Plant ${userPlantScope}` : 'Corporate'})
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSaveToSQL('Draft')}
                  disabled={isSubmitting || isPreviewOnly}
                  title={isPreviewOnly ? 'Preview only — database not connected' : 'Save as draft'}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? 'Saving...' : 'Save as Draft'}
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveToSQL('Submitted')}
                  disabled={isSubmitting || isPreviewOnly}
                  title={isPreviewOnly ? 'Preview only — database not connected' : 'Save and submit gate entry'}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  {isSubmitting ? 'Saving...' : isPreviewOnly ? 'Writes Disabled (Preview)' : 'Save & Submit Gate Entry'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Executive Dashboard */}
        {activeTab === 'dashboard' && (
          <DashboardTab
            records={records}
            plants={plants}
            userPlantScope={userPlantScope}
            onNavigateToSAP={() => setActiveTab('masters')}
          />
        )}

        {/* TAB 3: Filterable Reports */}
        {activeTab === 'reports' && (
          <ReportsTab
            records={records}
            plants={plantUnitsList}
            onRefresh={fetchSQLData}
            onPrintRecord={(rec) => setSelectedForPrint(rec)}
            onEditDraft={handleEditDraft}
            userPlantScope={userPlantScope}
            isPreviewOnly={isPreviewOnly}
          />
        )}

        {/* TAB 4: Master Data Catalog & SAP Uploader (Supplier, Material, Approver, Plant Matrix, SAP Gate Entry Uploader) */}
        {activeTab === 'masters' && (
          <MasterDataManager
            suppliers={suppliers}
            materials={materials}
            approvers={approvers}
            plants={plants}
            records={records}
            onRefreshRecords={fetchSQLData}
            userPlantScope={userPlantScope}
            onUpdateSuppliers={(newSuppliers) => {
              setSuppliers(newSuppliers);
              fetchSQLData();
            }}
            onUpdateMaterials={(newMaterials) => {
              setMaterials(newMaterials);
              fetchSQLData();
            }}
            onUpdateApprovers={(newApprovers) => {
              setApprovers(newApprovers);
              fetchSQLData();
            }}
            onSavePlant={handleSavePlant}
            onDeletePlant={handleDeletePlant}
            canEdit={canEditMasters && !isPreviewOnly}
            isPreviewOnly={isPreviewOnly}
          />
        )}

        {/* TAB 5: Users & Roles Permissions (Restricted to Admin Only) */}
        {activeTab === 'users' && isAdmin && (
          <UsersManagementTab
            users={users}
            plants={plants}
            currentUser={currentUser}
            onSwitchUser={(u) => {
              setCurrentUser(u);
              showToast(`Switched active user profile to ${u.fullName} (Plant Scope: ${u.assignedPlant})`, 'success');
            }}
            onRefreshUsers={fetchSQLData}
            onSaveUser={handleSaveUser}
            onDeleteUser={handleDeleteUser}
            isPreviewOnly={isPreviewOnly}
          />
        )}
      </main>

      {/* Printable Slip Modal */}
      <GateEntrySlipModal
        record={selectedForPrint}
        onClose={() => setSelectedForPrint(null)}
      />

      {/* Hostinger Mumbai VPS & ZIP Exporter Modal */}
      <HostingerDeploymentModal
        isOpen={isDeploymentModalOpen}
        onClose={() => setIsDeploymentModalOpen(false)}
      />
    </div>
  );
}

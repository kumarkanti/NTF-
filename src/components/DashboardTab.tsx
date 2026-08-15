import React from 'react';
import { GateEntryRecord, PlantMasterItem } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line
} from 'recharts';
import { LayoutDashboard, TrendingUp, ShieldCheck, Building2, Receipt, ArrowUpRight, Zap, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

interface Props {
  records: GateEntryRecord[];
  plants: PlantMasterItem[];
  userPlantScope?: string;
  onNavigateToSAP?: () => void;
}

export const DashboardTab: React.FC<Props> = ({ records, plants, userPlantScope, onNavigateToSAP }) => {
  const isPlantLocked = userPlantScope && userPlantScope !== 'ALL';
  const scopedRecords = isPlantLocked ? records.filter(r => r.plant === userPlantScope) : records;

  // 1. KPI Calculations
  const totalEntries = scopedRecords.length;
  const grandTaxable = scopedRecords.reduce((sum, r) => sum + (r.grandTaxableAmt || 0), 0);
  const grandGst = scopedRecords.reduce((sum, r) => sum + (r.grandGstAmt || 0), 0);
  const grandTotal = scopedRecords.reduce((sum, r) => sum + (r.grandInvoiceAmt || 0), 0);

  // SAP Metrics
  const sapMatchedRecords = scopedRecords.filter(r => r.sapGateEntryNo && r.sapStatus !== 'Amount Discrepancy');
  const sapDiscrepancyRecords = scopedRecords.filter(r => r.sapStatus === 'Amount Discrepancy');
  const sapPendingRecords = scopedRecords.filter(r => !r.sapGateEntryNo || r.sapStatus === 'Pending SAP Entry');
  const sapPendingAmount = sapPendingRecords.reduce((sum, r) => sum + (r.grandInvoiceAmt || 0), 0);
  const sapMatchedRate = totalEntries > 0 ? ((sapMatchedRecords.length / totalEntries) * 100).toFixed(1) : '0';

  // SAP Match Status Breakdown Chart Data
  const sapChartData = [
    { name: 'Matched with SAP', value: sapMatchedRecords.length, color: '#10b981' },
    { name: 'Pending SAP Entry (Challan)', value: sapPendingRecords.length, color: '#6366f1' },
    { name: 'Amount Discrepancy', value: sapDiscrepancyRecords.length, color: '#f59e0b' }
  ].filter(d => d.value > 0 || totalEntries === 0);

  // 2. Plant-wise Breakdown Chart Data (including SAP Matched vs Pending)
  const plantMap: Record<string, { plant: string; totalInvoice: number; count: number; matchedCount: number; pendingCount: number }> = {};
  scopedRecords.forEach((r) => {
    const key = `Plant ${r.plant}`;
    if (!plantMap[key]) {
      plantMap[key] = { plant: key, totalInvoice: 0, count: 0, matchedCount: 0, pendingCount: 0 };
    }
    plantMap[key].totalInvoice += r.grandInvoiceAmt || 0;
    plantMap[key].count += 1;
    if (r.sapGateEntryNo && r.sapStatus !== 'Amount Discrepancy') {
      plantMap[key].matchedCount += 1;
    } else {
      plantMap[key].pendingCount += 1;
    }
  });
  const plantChartData = Object.values(plantMap);

  // 3. Supplier-wise Top 5
  const supplierMap: Record<string, number> = {};
  scopedRecords.forEach((r) => {
    const name = r.supplierName || 'Unknown Supplier';
    supplierMap[name] = (supplierMap[name] || 0) + (r.grandInvoiceAmt || 0);
  });
  const topSuppliersData = Object.entries(supplierMap)
    .map(([supplier, amount]) => ({ supplier: supplier.length > 18 ? supplier.slice(0, 18) + '...' : supplier, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  // 4. Approver Breakdown
  const approverMap: Record<string, number> = {};
  scopedRecords.forEach((r) => {
    const approver = r.approvedBy || 'Plant Head';
    approverMap[approver] = (approverMap[approver] || 0) + 1;
  });
  const approverChartData = Object.entries(approverMap).map(([name, count]) => ({
    name,
    count
  }));

  // 5. GST Rate Breakdown
  const gstRateMap: Record<string, number> = { '0%': 0, '5%': 0, '12%': 0, '18%': 0, '28%': 0 };
  scopedRecords.forEach((r) => {
    r.items?.forEach((item) => {
      const key = `${item.gstPercent}%`;
      gstRateMap[key] = (gstRateMap[key] || 0) + (item.totalGstAmt || 0);
    });
  });
  const gstChartData = Object.entries(gstRateMap)
    .map(([rate, amount]) => ({ name: rate, value: amount }))
    .filter((d) => d.value > 0 || records.length === 0);

  const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444'];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200/80 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
            <LayoutDashboard className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">NTF India Pvt. Ltd. - Inward Material & SAP Analytics Dashboard</h2>
            <p className="text-xs text-slate-500">Live operational oversight of challan receipts, SAP Gate Entry reconciliation, taxation & plant distributions</p>
          </div>
        </div>

        {isPlantLocked ? (
          <div className="px-3 py-1.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg text-xs font-bold font-mono">
            🔒 Filtered Scope: Plant {userPlantScope}
          </div>
        ) : (
          <div className="px-3 py-1.5 bg-indigo-50 text-indigo-900 border border-indigo-200 rounded-lg text-xs font-bold font-mono">
            🌐 Unrestricted Scope: All Plants
          </div>
        )}
      </div>

      {/* Primary KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Material Inwards</span>
            <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><Receipt className="w-4 h-4" /></span>
          </div>
          <span className="text-3xl font-black text-slate-800">{totalEntries}</span>
          <span className="text-xs text-slate-500 mt-1 block">Gate passes created across all plants</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Taxable Value</span>
            <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><TrendingUp className="w-4 h-4" /></span>
          </div>
          <span className="text-2xl font-black font-mono text-slate-800">{formatCurrency(grandTaxable)}</span>
          <span className="text-xs text-slate-500 mt-1 block">Excluding statutory GST taxes</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total GST Tax Collected</span>
            <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><ArrowUpRight className="w-4 h-4" /></span>
          </div>
          <span className="text-2xl font-black font-mono text-indigo-600">{formatCurrency(grandGst)}</span>
          <span className="text-xs text-slate-500 mt-1 block">Input tax credit eligible</span>
        </div>

        <div className="bg-indigo-900 text-white p-5 rounded-xl shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-indigo-200 uppercase tracking-wider">Grand Invoice Value</span>
            <span className="p-1.5 bg-indigo-800 text-indigo-200 rounded-lg"><Building2 className="w-4 h-4" /></span>
          </div>
          <span className="text-2xl font-black font-mono text-white">{formatCurrency(grandTotal)}</span>
          <span className="text-xs text-indigo-300 mt-1 block">{plants.length} Plant Units Configured</span>
        </div>
      </div>

      {/* SAP ERP Reconciliation Status Highlight Bar */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-5 rounded-xl shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-indigo-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/20 text-blue-300 rounded-lg border border-blue-400/30">
              <Zap className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">SAP Gate Entry Reconciliation Overview</h3>
              <p className="text-xs text-indigo-200">Matching material receipts from initial Challan to final SAP ERP postings</p>
            </div>
          </div>
          {onNavigateToSAP && (
            <button
              type="button"
              onClick={onNavigateToSAP}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              Open SAP Uploader & Reconcile →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4 text-xs">
          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">SAP Matched Rate</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-emerald-400">{sapMatchedRate}%</span>
              <span className="text-emerald-300 text-[11px] font-medium">({sapMatchedRecords.length} entries)</span>
            </div>
          </div>

          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">Pending in SAP (Challan Inwards)</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-amber-300">{sapPendingRecords.length}</span>
              <span className="text-amber-200 text-[11px]">Awaiting formal invoice</span>
            </div>
          </div>

          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">Pending Challan Value</span>
            <span className="text-xl font-bold font-mono text-white mt-1 block">
              {formatCurrency(sapPendingAmount)}
            </span>
          </div>

          <div className="bg-white/10 p-3 rounded-lg border border-white/10">
            <span className="text-indigo-200 block text-[11px]">Value Discrepancies</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-rose-300">{sapDiscrepancyRecords.length}</span>
              <span className="text-rose-200 text-[11px]">Amount mismatches</span>
            </div>
          </div>
        </div>
      </div>

      {/* Visual Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Plant-wise Total Inward Invoice Amount & SAP Status */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-800">Plant-wise Material Inward Value (INR)</h3>
            <p className="text-xs text-slate-500">Comparing gross material gate entries by plant unit</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={plantChartData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="plant" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`} />
                <Tooltip
                  formatter={(val: number) => [`₹${formatNumber(val)}`, 'Invoice Value']}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                />
                <Bar dataKey="totalInvoice" fill="#4f46e5" radius={[4, 4, 0, 0]} name="Total Invoice" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: SAP Gate Entry Reconciliation Status Distribution */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-800">SAP Inward Reconciliation Status</h3>
            <p className="text-xs text-slate-500">Distribution of Challan Receipts vs Matched SAP Gate Entries</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sapChartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={85}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, percent }) => `${name} (${((percent || 0) * 100).toFixed(0)}%)`}
                >
                  {sapChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Top Suppliers by Inward Amount */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-800">Top Suppliers by Gate Entry Value</h3>
            <p className="text-xs text-slate-500">Highest grossing material suppliers this period</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topSuppliersData} layout="vertical" margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`} />
                <YAxis dataKey="supplier" type="category" width={110} tick={{ fontSize: 10 }} />
                <Tooltip
                  formatter={(val: number) => [`₹${formatNumber(val)}`, 'Total Amount']}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                />
                <Bar dataKey="amount" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: GST Slabs Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-800">GST Slab Wise Tax Contribution</h3>
            <p className="text-xs text-slate-500">Total GST tax collected per tax slab percentage</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gstChartData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`} />
                <Tooltip
                  formatter={(val: number) => [`₹${formatNumber(val)}`, 'GST Tax Amount']}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                />
                <Bar dataKey="value" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { UserRecord, PlantMasterItem } from '../types';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Building2,
  Trash2,
  Edit3,
  Search,
  CheckCircle2,
  XCircle,
  Key,
  RefreshCw,
  UserCheck,
  Lock,
  Eye
} from 'lucide-react';

interface Props {
  users: UserRecord[];
  plants: PlantMasterItem[];
  currentUser: UserRecord;
  onSwitchUser: (user: UserRecord) => void;
  onRefreshUsers: () => void;
  onSaveUser: (user: Partial<UserRecord>) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
  isPreviewOnly?: boolean;
}

export const UsersManagementTab: React.FC<Props> = ({
  users,
  plants,
  currentUser,
  onSwitchUser,
  onRefreshUsers,
  onSaveUser,
  onDeleteUser,
  isPreviewOnly = false
}) => {
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'Plant User' | 'Plant Manager' | 'Corporate Admin' | 'Auditor'>('Plant User');
  const [assignedPlant, setAssignedPlant] = useState('1001');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const handleEditClick = (u: UserRecord) => {
    setEditingUser(u);
    setUsername(u.username);
    setFullName(u.fullName);
    setEmail(u.email);
    setRole(u.role);
    setAssignedPlant(u.assignedPlant);
    setActive(u.active);
    setFormError('');
  };

  const handleResetForm = () => {
    setEditingUser(null);
    setUsername('');
    setFullName('');
    setEmail('');
    setRole('Plant User');
    setAssignedPlant('1001');
    setActive(true);
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPreviewOnly) {
      setFormError('Preview only — database not connected. User changes are disabled.');
      return;
    }
    if (!username.trim()) {
      setFormError('Username is required');
      return;
    }
    if (!fullName.trim()) {
      setFormError('Full Name is required');
      return;
    }

    await onSaveUser({
      id: editingUser ? editingUser.id : undefined,
      username: username.trim(),
      fullName: fullName.trim(),
      email: email.trim(),
      role,
      assignedPlant: role === 'Corporate Admin' ? 'ALL' : assignedPlant,
      active
    });

    handleResetForm();
  };

  const filteredUsers = users.filter(u =>
    u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.assignedPlant.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 text-indigo-700 rounded-xl border border-indigo-100">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">User Access Control & Plant Authorization Roles</h2>
            <p className="text-xs text-slate-500">
              Manage plant operators, role privileges, and plant-level security scoping rules (e.g. Plant 1001 restricted access)
            </p>
          </div>
        </div>

        {/* Current Active User Status Indicator */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center">
            {currentUser.fullName.charAt(0)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800">{currentUser.fullName}</span>
              <span className="text-[10px] px-2 py-0.5 bg-indigo-100 text-indigo-800 font-bold rounded">
                {currentUser.role}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-mono">
              Active Scope: <strong className="text-slate-800 font-semibold">{currentUser.assignedPlant === 'ALL' ? 'All Plants (Corporate)' : `Plant ${currentUser.assignedPlant}`}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Create/Edit User Form */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 h-fit">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-indigo-600" />
              {editingUser ? `Edit User: ${editingUser.username}` : 'Provision New User'}
            </h3>
            {editingUser && (
              <button
                type="button"
                onClick={handleResetForm}
                className="text-xs text-slate-400 hover:text-slate-600 underline"
              >
                Cancel
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {formError && (
              <div className="p-2.5 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Username ID <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. plant1001_operator"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full text-xs font-mono rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Rajesh Kumar"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email Address</label>
              <input
                type="email"
                placeholder="e.g. operator@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">System Role</label>
              <select
                value={role}
                onChange={(e) => {
                  const newRole = e.target.value as any;
                  setRole(newRole);
                  if (newRole === 'Corporate Admin') {
                    setAssignedPlant('ALL');
                  }
                }}
                className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none bg-white font-medium"
              >
                <option value="Plant User">Plant User (Data Entry Restricted)</option>
                <option value="Plant Manager">Plant Manager (Approval & Reports)</option>
                <option value="Corporate Admin">Corporate Admin (Unrestricted All Plants)</option>
                <option value="Auditor">Auditor (Read-Only Inspection)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assigned Plant Scope
              </label>
              <select
                value={assignedPlant}
                disabled={role === 'Corporate Admin'}
                onChange={(e) => setAssignedPlant(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none bg-white font-mono disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="ALL">ALL PLANTS (Corporate Level)</option>
                {plants.map(p => (
                  <option key={p.unit} value={p.unit}>Plant {p.unit} ({p.plantHead})</option>
                ))}
              </select>
              {role !== 'Corporate Admin' && (
                <p className="text-[11px] text-amber-700 mt-1">
                  🔒 User will be restricted to entering & viewing gate passes only for Plant {assignedPlant}.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="userActiveCheck"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <label htmlFor="userActiveCheck" className="text-xs font-medium text-slate-700">
                Account Active & Authorized
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isPreviewOnly}
                title={isPreviewOnly ? 'Preview only — database not connected' : 'Save user account'}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isPreviewOnly ? 'Writes Disabled (Preview Only)' : editingUser ? 'Update User Privileges' : 'Create User Account'}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Users List & Switcher */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="relative w-full max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search user, role or plant..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="button"
                onClick={onRefreshUsers}
                className="text-xs text-slate-600 hover:text-indigo-600 flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh Accounts
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">User & Profile</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Plant Scope</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredUsers.map((u) => {
                    const isSelected = currentUser.id === u.id;
                    return (
                      <tr key={u.id} className={`hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-indigo-50/40' : ''}`}>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center">
                              {u.fullName.charAt(0)}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block">{u.fullName}</span>
                              <span className="text-[10px] text-slate-500 font-mono">@{u.username}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-3 font-medium">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            u.role === 'Corporate Admin' ? 'bg-purple-100 text-purple-800' :
                            u.role === 'Plant Manager' ? 'bg-blue-100 text-blue-800' :
                            'bg-slate-100 text-slate-800'
                          }`}>
                            {u.role}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 font-mono">
                          {u.assignedPlant === 'ALL' ? (
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded text-[10px]">
                              ALL PLANTS
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 font-bold rounded text-[10px]">
                              PLANT {u.assignedPlant} ONLY
                            </span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          {u.active ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 text-[10px] font-semibold">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400 text-[10px]">
                              <XCircle className="w-3 h-3" /> Disabled
                            </span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {isSelected ? (
                              <span className="px-2 py-1 bg-indigo-600 text-white rounded text-[10px] font-bold">
                                Current Active
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSwitchUser(u)}
                                title="Switch current session to this user to test plant restrictions"
                                className="px-2 py-1 bg-slate-100 hover:bg-indigo-50 text-indigo-700 font-bold border border-slate-200 rounded text-[10px] transition-colors flex items-center gap-1"
                              >
                                <UserCheck className="w-3 h-3" /> Switch User
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isPreviewOnly}
                              onClick={() => handleEditClick(u)}
                              title={isPreviewOnly ? 'Preview only — database not connected' : 'Edit user settings'}
                              className="p-1 text-slate-500 hover:text-indigo-600 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={isPreviewOnly}
                              onClick={() => {
                                if (confirm(`Delete user account ${u.username}?`)) {
                                  onDeleteUser(u.id);
                                }
                              }}
                              title={isPreviewOnly ? 'Preview only — database not connected' : 'Delete user'}
                              className="p-1 text-slate-400 hover:text-red-600 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Role Privileges Explanatory Matrix */}
          <div className="bg-slate-900 text-slate-100 p-5 rounded-xl border border-slate-800">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400" /> Plant-Level Isolation Scoping Rules
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-800/80 rounded-lg border border-slate-700">
                <span className="font-bold text-amber-300 block mb-1">Plant 1001 Operator Scope:</span>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  When logged in as a Plant 1001 user, the Gate Entry form automatically locks the plant dropdown to <strong>Plant 1001</strong>. All reports, statistics, and queries are filtered strictly to Plant 1001 data.
                </p>
              </div>

              <div className="p-3 bg-slate-800/80 rounded-lg border border-slate-700">
                <span className="font-bold text-purple-300 block mb-1">Corporate Admin Scope:</span>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  Corporate Admins have unrestricted system access across all plant units (1001, 1002, 1005, 1010, etc.) for cross-plant auditing, master administration, and executive oversight.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

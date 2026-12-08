import React, { useState, useEffect } from 'react';
import { NTFLogo } from './NTFLogo';
import { PlantMasterItem, UserRecord } from '../types';
import { INITIAL_USERS } from '../data/masters';
import {
  User,
  KeyRound,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Building2,
  ShieldAlert,
  UserPlus,
  Mail,
  LogIn,
  UserCheck
} from 'lucide-react';

interface Props {
  onLoginSuccess: (user: UserRecord) => void;
  availableUsers: UserRecord[];
  plants: PlantMasterItem[];
  onUserRegistered?: () => Promise<void> | void;
  isPreviewOnly?: boolean;
}

export const LoginScreen: React.FC<Props> = ({
  onLoginSuccess,
  availableUsers,
  plants,
  onUserRegistered,
  isPreviewOnly = false
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Sign-In State
  const [username, setUsername] = useState('corporate_admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration State
  const [regFullName, setRegFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState<UserRecord['role']>('Plant User');
  const [regPlant, setRegPlant] = useState(plants[0]?.unit || '');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [registrationNotice, setRegistrationNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!regPlant && plants.length > 0) {
      setRegPlant(plants[0].unit);
    }
  }, [plants, regPlant]);

  const switchMode = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    setError(null);
    if (mode === 'register') {
      setRegistrationNotice(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError('Please enter your NTF employee username');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed');
        return;
      }

      if (data.user) {
        onLoginSuccess(data.user);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to reach authentication server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPreviewOnly) {
      setError('Preview only — database not connected. Account registration is disabled in preview mode.');
      return;
    }

    const trimmedName = regFullName.trim();
    const trimmedUser = regUsername.trim();
    const trimmedEmail = regEmail.trim();
    const selectedPlant = regPlant.trim();

    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,50}$/.test(trimmedUser)) {
      setError('Username must be 3 to 50 characters using letters, numbers, dots, underscores, or hyphens.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid official email address.');
      return;
    }
    if (regRole !== 'Corporate Admin' && !selectedPlant) {
      setError('Please select your assigned Plant Unit.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setRegistrationNotice(null);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trimmedName,
          username: trimmedUser,
          email: trimmedEmail,
          role: regRole,
          assignedPlant: regRole === 'Corporate Admin' ? 'ALL' : selectedPlant,
          password: regPassword
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed. Please check your details.');
        return;
      }

      if (onUserRegistered) {
        await onUserRegistered();
      }

      if (data.pendingApproval) {
        setRegFullName('');
        setRegUsername('');
        setRegEmail('');
        setRegPassword('');
        setRegConfirmPassword('');
        setRegRole('Plant User');
        setUsername(trimmedUser);
        setPassword('');
        setAuthMode('login');
        setRegistrationNotice(
          data.message ||
            'Account created and awaiting Corporate Admin approval before you can sign in.'
        );
        return;
      }

      if (data.user) {
        onLoginSuccess(data.user);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to reach authentication server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickSelect = (u: UserRecord) => {
    setUsername(u.username);
    if (isPreviewOnly) {
      const sampleMatch = INITIAL_USERS.find(s => s.username === u.username);
      setPassword(sampleMatch?.password || '');
    } else {
      setPassword('');
    }
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 flex flex-col justify-between text-slate-100">
      {isPreviewOnly && (
        <div
          role="status"
          data-testid="preview-only-banner"
          className="w-full bg-amber-500 text-slate-950 border-b border-amber-600 px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-2 shadow-xs relative z-20"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-slate-950" />
          <span>Preview only — database not connected</span>
          <span className="font-medium text-slate-900">
            (Showing read-only sample data. Database writes are disabled.)
          </span>
        </div>
      )}
      <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6">
        {/* Background Decorative Glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-md relative z-10">
          {/* Main Card */}
          <div className="bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
            {/* Header Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-7 text-center border-b border-indigo-900/40 relative">
              <div className="flex justify-center mb-3">
                <div className="bg-white p-2 rounded-xl shadow-md inline-block">
                  <NTFLogo variant="header" showCompanyName={true} />
                </div>
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight">NTF India Pvt. Ltd.</h1>
              <p className="text-xs font-medium text-indigo-200/90 mt-1 uppercase tracking-wider">
                Gate Entry & Materials Management Portal
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="px-6 sm:px-8 pt-6">
              <div
                role="tablist"
                aria-label="Account access mode"
                className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'register'}
                  onClick={() => switchMode('register')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create Account</span>
                </button>
              </div>
            </div>

            {/* Form Content */}
            <div className="p-6 sm:p-8 pt-5">
              {authMode === 'login' ? (
                <>
                  <div className="mb-5">
                    <h2 className="text-lg font-bold text-slate-800">Secure Employee Sign-In</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sign in with your enterprise credentials or select a role profile
                    </p>
                  </div>

                  {registrationNotice && (
                    <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Account Created:</span> {registrationNotice}
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-700">
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Access Error:</span> {error}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                        <span>Username / Employee ID</span>
                        <span className="text-[11px] font-normal text-slate-400">e.g. admin, plant1005</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                          <User className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          required
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Enter NTF username"
                          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                        <span>Password</span>
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          {showPassword ? 'Hide' : 'Show'}
                        </button>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full mt-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold text-sm rounded-lg shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Verifying Credentials...</span>
                        </>
                      ) : (
                        <>
                          <span>Enter Portal</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>

                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      New user? Register for portal access
                    </button>
                  </div>

                  {/* Quick Demo Access Roles */}
                  <div className="mt-5 pt-5 border-t border-slate-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5 text-center">
                      Quick Role Selector (Demo Access)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {availableUsers.map((u) => {
                        const isSelected = username.toLowerCase() === u.username.toLowerCase();
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => handleQuickSelect(u)}
                            className={`text-left p-2.5 rounded-lg border transition-all text-xs flex flex-col justify-between cursor-pointer ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 font-medium ring-1 ring-indigo-500/30'
                                : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100/80 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span className="font-semibold truncate">{u.fullName}</span>
                              {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                            </div>
                            <span className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1">
                              <span
                                className={`inline-block w-1.5 h-1.5 rounded-full ${
                                  u.role === 'Corporate Admin'
                                    ? 'bg-purple-500'
                                    : u.role === 'Plant Manager'
                                    ? 'bg-blue-500'
                                    : 'bg-emerald-500'
                                }`}
                              />
                              {u.role} ({u.assignedPlant})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-400 text-center mt-2.5">
                      Admin users have full access to{' '}
                      <span className="font-semibold text-slate-600">Users & Role Permissions</span> and Master Data.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-4">
                    <h2 className="text-lg font-bold text-slate-800">New User Registration</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Create your employee login to submit and track material gate entries
                    </p>
                  </div>

                  {isPreviewOnly && (
                    <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Preview Mode:</span> Database is not connected, so creating new accounts is disabled.
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-700">
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Registration Error:</span> {error}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                          <User className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          required
                          disabled={isPreviewOnly || isLoading}
                          value={regFullName}
                          onChange={(e) => setRegFullName(e.target.value)}
                          placeholder="e.g. Amit Kumar"
                          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>
                          Username / Employee ID <span className="text-red-500">*</span>
                        </span>
                        <span className="text-[11px] font-normal text-slate-400">3-50 chars</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                          <UserPlus className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          required
                          disabled={isPreviewOnly || isLoading}
                          value={regUsername}
                          onChange={(e) => setRegUsername(e.target.value)}
                          placeholder="e.g. amit.kumar or plant1005_user"
                          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Role <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                          <UserCheck className="w-4 h-4" />
                        </div>
                        <select
                          required
                          disabled={isPreviewOnly || isLoading}
                          value={regRole}
                          onChange={(e) => setRegRole(e.target.value as UserRecord['role'])}
                          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
                        >
                          <option value="Plant User">Plant User (Gate Entry &amp; Tracking)</option>
                          <option value="Plant Manager">Plant Manager (Approvals &amp; Masters)</option>
                          <option value="Auditor">Auditor (Read-Only Inspection)</option>
                          <option value="Corporate Admin">Corporate Admin (Requires Admin Approval)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Official Email
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                            <Mail className="w-4 h-4" />
                          </div>
                          <input
                            type="email"
                            disabled={isPreviewOnly || isLoading}
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="name@ntfindia.com"
                            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Plant Unit <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                            <Building2 className="w-4 h-4" />
                          </div>
                          <select
                            required={regRole !== 'Corporate Admin'}
                            disabled={
                              isPreviewOnly ||
                              isLoading ||
                              regRole === 'Corporate Admin' ||
                              plants.length === 0
                            }
                            value={regRole === 'Corporate Admin' ? 'ALL' : regPlant}
                            onChange={(e) => setRegPlant(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-75"
                          >
                            {regRole === 'Corporate Admin' ? (
                              <option value="ALL">ALL PLANTS (Corporate)</option>
                            ) : plants.length === 0 ? (
                              <option value="">No plants loaded</option>
                            ) : (
                              plants.map((p) => (
                                <option key={p.unit} value={p.unit}>
                                  Plant {p.unit}
                                </option>
                              ))
                            )}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>
                          Password <span className="text-red-500">*</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          {showRegPassword ? 'Hide' : 'Show'}
                        </button>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          disabled={isPreviewOnly || isLoading}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Confirm Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          disabled={isPreviewOnly || isLoading}
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-slate-50/50 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
                        />
                      </div>
                    </div>

                    {regRole === 'Corporate Admin' ? (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        <span className="font-semibold">Admin Approval Required:</span> Corporate Admin requests are created as pending until an existing Corporate Admin activates the account.
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                        Account will be created with <span className="font-semibold text-slate-700">{regRole}</span> access for <span className="font-semibold text-slate-700">Plant {regPlant || '—'}</span>.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isPreviewOnly || isLoading}
                      className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold text-sm rounded-lg shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Creating Account...</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" />
                          <span>Create Account & Enter Portal</span>
                        </>
                      )}
                    </button>
                  </form>

                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      Already have an account? Back to Sign In
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Footer Security Notice */}
          <div className="mt-4 text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Enterprise Role-Based Access Control (RBAC) Active</span>
          </div>
        </div>
      </div>
    </div>
  );
};

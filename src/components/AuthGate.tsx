import React, { useState } from 'react';
import { Shield, Lock, User, KeyRound, ArrowRight, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface AuthGateProps {
  needsCommanderSetup: boolean;
  sessionNotice?: string | null;
  onClearNotice?: () => void;
  onPortalAuthSuccess: (token: string) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  needsCommanderSetup,
  sessionNotice,
  onClearNotice,
  onPortalAuthSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'claim'>(
    needsCommanderSetup ? 'claim' : 'login'
  );
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [claimName, setClaimName] = useState('');
  const [claimRank, setClaimRank] = useState('Commander');
  const [claimServiceNum, setClaimServiceNum] = useState('SG-1001');
  const [claimLoginId, setClaimLoginId] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handlePortalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    onClearNotice?.();
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string }>(
        '/api/auth/member-login',
        null,
        {
          method: 'POST',
          body: JSON.stringify({ loginId, password }),
        }
      );
      onPortalAuthSuccess(data.token);
    } catch (err: any) {
      setError(err.message || 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimCommander = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    onClearNotice?.();
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string }>(
        '/api/auth/claim-admin',
        null,
        {
          method: 'POST',
          body: JSON.stringify({
            name: claimName,
            rank: claimRank,
            serviceNumber: claimServiceNum,
            loginId: claimLoginId,
            password: claimPassword,
            email: claimEmail || undefined,
          }),
        }
      );
      onPortalAuthSuccess(data.token);
    } catch (err: any) {
      setError(err.message || 'Failed to initialize Commander account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen seagull-camo-canvas flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-5xl seagull-camo-surface border border-[#5D6BB4]/35 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-md">
        {/* Left Visual & Identity Panel */}
        <div className="lg:col-span-6 relative bg-[#1D2230] text-white flex flex-col justify-between p-8 lg:p-10 min-h-[340px] overflow-hidden">
          <img
            src="/assets/aistudio/IMG-20261003-WA0036_a5bd9d87.jpg"
            alt="SEAGULL Digital Pixel Camouflage Command Backdrop"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#161924]/92 via-[#2A335C]/65 to-[#161924]/78" />

          <div className="relative z-10 flex items-center gap-3.5">
            <img
              src="/src/assets/images/seagull_crest_emblem_1796138590465.jpg"
              alt="SEAGULL Emblem"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover bg-white p-0.5 border border-[#DCE4F4]/50"
            />
            <div>
              <span className="text-2xl font-bold tracking-tight font-display block leading-none">
                SEAGULL
              </span>
              <span className="text-xs text-[#DCE4F4] mt-1 block">
                Squad Budget &amp; Command Portal
              </span>
            </div>
          </div>

          <div className="relative z-10 mt-10 space-y-5">
            <h1 className="text-2xl lg:text-3xl font-semibold leading-tight text-balance">
              Real-time squad oversight and personnel command.
            </h1>
            <p className="text-sm text-[#DCE4F4] leading-relaxed max-w-md">
              Monitor authorized squad totals, verify receipt documentation, and maintain personnel records and duty schedules.
            </p>
            <div className="pt-4 border-t border-white/20 grid grid-cols-2 gap-4 text-xs text-[#DCE4F4]">
              <div>
                <p className="font-semibold text-white">PostgreSQL Ledger</p>
                <p className="text-[#DCE4F4]/80 mt-0.5">Live receipt &amp; total sync</p>
              </div>
              <div>
                <p className="font-semibold text-white">Role-Based Access</p>
                <p className="text-[#DCE4F4]/80 mt-0.5">Dedicated member credentials</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Form Panel */}
        <div className="lg:col-span-6 p-8 lg:p-10 flex flex-col justify-center seagull-camo-surface">
          <div className="max-w-md w-full mx-auto">
            {needsCommanderSetup && (
              <div className="mb-6 flex items-center gap-1 p-1 bg-[#E5ECFA] border border-[#5D6BB4]/30 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('claim');
                    setError(null);
                  }}
                  className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'claim'
                      ? 'bg-white text-[#262A34] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Initialize Commander
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-[#262A34] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Member Sign In
                </button>
              </div>
            )}

            <h2 className="text-xl font-semibold text-[#262A34]">
              {mode === 'claim'
                ? 'First-Run Commander Setup'
                : 'Sign in to SEAGULL'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {mode === 'claim'
                ? 'Create the initial Commander login credentials to activate the squad portal.'
                : 'Enter your assigned Squad Portal Login ID and Password.'}
            </p>

            {sessionNotice && !error && (
              <div className="mt-4 p-3 rounded-lg bg-[#E9EFFA] border border-[#5D6BB4]/35 text-[#384375] text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#384375]" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {error && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {mode === 'claim' ? (
              <form onSubmit={handleClaimCommander} className="mt-5 space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="w-full px-3 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Rank
                    </label>
                    <input
                      type="text"
                      required
                      value={claimRank}
                      onChange={(e) => setClaimRank(e.target.value)}
                      placeholder="Commander"
                      className="w-full px-3 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Service Number
                    </label>
                    <input
                      type="text"
                      required
                      value={claimServiceNum}
                      onChange={(e) => setClaimServiceNum(e.target.value)}
                      placeholder="SG-1001"
                      className="w-full px-3 py-2 text-sm font-mono bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Portal Login ID
                    </label>
                    <input
                      type="text"
                      required
                      value={claimLoginId}
                      onChange={(e) => setClaimLoginId(e.target.value)}
                      placeholder="cmdr.mercer"
                      className="w-full px-3 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password (min 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={claimPassword}
                    onChange={(e) => setClaimPassword(e.target.value)}
                    placeholder="Create a secure password"
                    className="w-full px-3 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                    placeholder="commander@squad.org"
                    className="w-full px-3 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#384375] hover:bg-[#2A335C] disabled:opacity-60 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  <span>{loading ? 'Initializing Portal...' : 'Claim Commander & Enter'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handlePortalLogin} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Portal Login ID
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      placeholder="e.g. evance.sg"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your portal password"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#384375] hover:bg-[#2A335C] disabled:opacity-60 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{loading ? 'Verifying...' : 'Sign In with Portal ID'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

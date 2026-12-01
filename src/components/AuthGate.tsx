import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Shield, Lock, User, KeyRound, ArrowRight, AlertCircle } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch } from '../lib/api';

interface AuthGateProps {
  needsCommanderSetup: boolean;
  onPortalAuthSuccess: (token: string) => void;
  onFirebaseAuthSuccess: (idToken: string) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  needsCommanderSetup,
  onPortalAuthSuccess,
  onFirebaseAuthSuccess,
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

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      onFirebaseAuthSuccess(idToken);
    } catch (err: any) {
      setError(err.message || 'Google Sign-In failed');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen seagull-camo-canvas flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-5xl seagull-camo-surface border border-blue-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-md">
        {/* Left Visual & Identity Panel */}
        <div className="lg:col-span-6 relative bg-[#071A3C] text-white flex flex-col justify-between p-8 lg:p-10 min-h-[340px] overflow-hidden">
          <img
            src="/assets/aistudio/Screenshot_2026-12-01_220449_898a7c57.png"
            alt="SEAGULL Geometric Blue Command Backdrop"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061530]/95 via-[#09214D]/55 to-[#061530]/75" />

          <div className="relative z-10 flex items-center gap-3.5">
            <img
              src="/src/assets/images/seagull_crest_emblem_1796138590465.jpg"
              alt="SEAGULL Emblem"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover bg-white p-0.5 border border-blue-200/40"
            />
            <div>
              <span className="text-2xl font-bold tracking-tight font-display block leading-none">
                SEAGULL
              </span>
              <span className="text-xs text-blue-200 mt-1 block">
                Squad Budget & Command Portal
              </span>
            </div>
          </div>

          <div className="relative z-10 mt-10 space-y-5">
            <h1 className="text-2xl lg:text-3xl font-semibold leading-tight text-balance">
              Real-time squad budget oversight and personnel command.
            </h1>
            <p className="text-sm text-blue-100/95 leading-relaxed max-w-md">
              Monitor rolling 3-month MVR allocations, review expense requests with receipt verification, and maintain personnel logbooks.
            </p>
            <div className="pt-4 border-t border-white/15 grid grid-cols-2 gap-4 text-xs text-blue-100">
              <div>
                <p className="font-semibold text-white">PostgreSQL Ledger</p>
                <p className="text-blue-200/80 mt-0.5">Live budget & expense sync</p>
              </div>
              <div>
                <p className="font-semibold text-white">Role-Based Access</p>
                <p className="text-blue-200/80 mt-0.5">Dedicated member credentials</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Form Panel */}
        <div className="lg:col-span-6 p-8 lg:p-10 flex flex-col justify-center seagull-camo-surface">
          <div className="max-w-md w-full mx-auto">
            {needsCommanderSetup && (
              <div className="mb-6 flex items-center gap-1 p-1 bg-blue-50 border border-blue-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('claim');
                    setError(null);
                  }}
                  className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'claim'
                      ? 'bg-white text-[#0F294D] shadow-sm'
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
                      ? 'bg-white text-[#0F294D] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Member Sign In
                </button>
              </div>
            )}

            <h2 className="text-xl font-semibold text-slate-900">
              {mode === 'claim'
                ? 'First-Run Commander Setup'
                : 'Sign in to SEAGULL'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'claim'
                ? 'Create the initial Commander login credentials to activate the squad portal, or continue with Google.'
                : 'Enter your assigned Squad Login ID and Password, or authenticate with Google.'}
            </p>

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
                      className="w-full px-3 py-2 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                      className="w-full px-3 py-2 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                      className="w-full px-3 py-2 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email (optional, for Google Sign-In linking)
                  </label>
                  <input
                    type="email"
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                    placeholder="commander@squad.org"
                    className="w-full px-3 py-2 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#1D4ED8] hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#1D4ED8] hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{loading ? 'Verifying...' : 'Sign In with Portal ID'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-2.5 px-4 bg-white hover:bg-blue-50/60 border border-slate-300 text-slate-800 text-sm font-medium rounded-lg flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

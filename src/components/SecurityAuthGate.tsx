import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  signInStaffWithUsernamePassword,
  signInWithGoogleAccount,
  SUPER_ADMIN_EMAIL,
} from '../services/authService';

interface SecurityAuthGateProps {
  checkingAuth: boolean;
  externalError: string | null;
  onClearExternalError: () => void;
}

export const SecurityAuthGate: React.FC<SecurityAuthGateProps> = ({
  checkingAuth,
  externalError,
  onClearExternalError,
}) => {
  const [loginMode, setLoginMode] = useState<'staff' | 'admin'>('staff');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const errorMsg = externalError || localError;

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearExternalError();
    setSubmitting(true);
    try {
      await signInStaffWithUsernamePassword(username, password);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan username dan password.'
      );
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    onClearExternalError();
    setSubmitting(true);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setLocalError('Jendela login Google ditutup sebelum selesai.');
      } else {
        setLocalError(msg || 'Gagal masuk menggunakan akun Google.');
      }
      setSubmitting(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-11 w-full bg-slate-100 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
        <div className="space-y-1.5 border-b border-slate-100 pb-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-800">
            <ShieldCheck className="w-4 h-4" />
            <span>Akses Terenkripsi & Real-Time Firebase</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Masuk ke TriaseMed IGD
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Petugas penginput masuk menggunakan username & password dari Super
            Admin. Super Admin masuk menggunakan akun Google terverifikasi.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setLoginMode('staff');
              setLocalError(null);
              onClearExternalError();
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md transition-colors ${
              loginMode === 'staff'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 text-teal-700" />
            <span>Petugas IGD</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('admin');
              setLocalError(null);
              onClearExternalError();
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md transition-colors ${
              loginMode === 'admin'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 text-teal-700" />
            <span>Super Admin</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg leading-relaxed">
            {errorMsg}
          </div>
        )}

        {loginMode === 'staff' ? (
          <form onSubmit={handleStaffLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Username Petugas
              </label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username dari Super Admin"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password petugas"
                  className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Tampilkan atau sembunyikan password"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {submitting ? 'Memverifikasi Akun...' : 'Masuk Sebagai Petugas'}
              </span>
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Khusus Super Admin (<strong>{SUPER_ADMIN_EMAIL}</strong>) untuk
              mengelola akun username & password petugas penginput dan mengawasi
              seluruh data triase IGD.
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleLogin}
              className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Menghubungkan ke Google & Firebase...'
                  : 'Masuk Super Admin dengan Google'}
              </span>
            </button>
          </div>
        )}

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-600 leading-relaxed">
          Seluruh data triase pasien dienkripsi AES-256-GCM dan tersimpan
          permanen di server Firebase secara real-time lintas perangkat.
        </div>
      </div>
    </div>
  );
};

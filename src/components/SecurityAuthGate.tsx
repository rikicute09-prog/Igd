import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  AuthStatusResponse,
  bootstrapSuperAdmin,
  fetchAuthStatus,
  loginWithUsernamePassword,
} from '../services/authService';
import { AuthSession } from '../types/triage';

interface SecurityAuthGateProps {
  onAuthenticated: (session: AuthSession) => void;
}

export const SecurityAuthGate: React.FC<SecurityAuthGateProps> = ({
  onAuthenticated,
}) => {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('Super Admin IGD');
  const [facilityName, setFacilityName] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchAuthStatus()
      .then((res) => {
        if (mounted) setStatus(res);
      })
      .catch(() => {
        if (mounted) {
          setErrorMsg('Gagal terhubung ke server autentikasi.');
        }
      })
      .finally(() => {
        if (mounted) setLoadingStatus(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (loadingStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  const isBootstrapMode = status && !status.hasSuperAdmin;

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanUser = username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,40}$/.test(cleanUser)) {
      setErrorMsg(
        'Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).'
      );
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await bootstrapSuperAdmin({
        username: cleanUser,
        password,
        fullName: fullName.trim() || 'Super Admin IGD',
        facilityName: facilityName.trim(),
      });
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(session);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat akun Super Admin.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || !password) {
      setErrorMsg('Masukkan username dan password Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await loginWithUsernamePassword(cleanUser, password);
      setPassword('');
      onAuthenticated(session);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Username atau password salah.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 border-b border-slate-100 pb-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-800">
            {isBootstrapMode ? (
              <KeyRound className="w-4 h-4" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>
              {isBootstrapMode
                ? 'Aktivasi Super Admin Pertama Kali'
                : 'Sistem Triase IGD Terenkripsi'}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isBootstrapMode
              ? 'Buat Akun Super Admin IGD'
              : 'Masuk ke TriaseMed IGD'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isBootstrapMode
              ? 'Tetapkan username dan password Super Admin untuk mengelola akses petugas IGD tanpa memerlukan akun Google.'
              : 'Masuk menggunakan username dan password yang diberikan oleh Super Admin IGD.'}
          </p>
        </div>

        <form
          onSubmit={isBootstrapMode ? handleBootstrap : handleLogin}
          className="space-y-4"
        >
          {isBootstrapMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Super Admin
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Kepala IGD"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Rumah Sakit / Faskes
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  placeholder="Contoh: IGD RSUD Harapan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Username
            </label>
            <input
              type="text"
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={
                isBootstrapMode
                  ? 'Contoh: superadmin'
                  : 'Masukkan username petugas...'
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Password {isBootstrapMode ? '(Minimal 8 Karakter)' : ''}
            </label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                autoComplete={
                  isBootstrapMode ? 'new-password' : 'current-password'
                }
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Masukkan password..."
                className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Tampilkan atau sembunyikan password"
              >
                {showPass ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {isBootstrapMode && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ulangi Password Super Admin
              </label>
              <input
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Ketik ulang password..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
            </div>
          )}

          {errorMsg && (
            <div className="p-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
          >
            {isBootstrapMode ? (
              <UserCheck className="w-4 h-4" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? 'Memverifikasi...'
                : isBootstrapMode
                ? 'Aktifkan Super Admin & Masuk'
                : 'Masuk'}
            </span>
          </button>
        </form>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 leading-relaxed">
          Data medis pasien dienkripsi AES-256-GCM saat login dan disimpan tanpa
          cache browser lokal. Hanya akun aktif yang terdaftar di Super Admin
          yang dapat mengakses sistem.
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { LogIn, ShieldCheck } from 'lucide-react';
import {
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
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const errorMsg = externalError || localError;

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
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 border-b border-slate-100 pb-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-800">
            <ShieldCheck className="w-4 h-4" />
            <span>Penyimpanan Cloud Firebase Real-Time</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Masuk ke TriaseMed IGD
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Gunakan akun Google Super Admin ({SUPER_ADMIN_EMAIL}) atau email
            Google petugas IGD yang telah diizinkan oleh Super Admin.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg leading-relaxed">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogleLogin}
          className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
        >
          <LogIn className="w-4 h-4" />
          <span>
            {submitting
              ? 'Menghubungkan ke Google & Firebase...'
              : 'Masuk dengan Akun Google'}
          </span>
        </button>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 leading-relaxed space-y-1">
          <p>
            Seluruh data triase pasien dienkripsi dan disimpan langsung di server
            cloud Firebase secara real-time, sehingga data tetap aman dan utuh
            meski komputer dimatikan atau saat login ulang dari perangkat lain.
          </p>
        </div>
      </div>
    </div>
  );
};

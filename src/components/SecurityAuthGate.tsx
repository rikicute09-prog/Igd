import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { ClinicianProfile } from '../types/triage';
import {
  createKeyVerifier,
  deriveVaultKey,
  generateSaltBase64,
  verifyVaultKey,
} from '../utils/cryptoVault';
import { saveVaultSetupInProfile } from '../services/triageService';

interface SecurityAuthGateProps {
  authReady: boolean;
  user: User | null;
  profile: ClinicianProfile | null;
  loadingProfile: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUnlocked: (key: CryptoKey, updatedProfile?: ClinicianProfile) => void;
}

export const SecurityAuthGate: React.FC<SecurityAuthGateProps> = ({
  authReady,
  user,
  profile,
  loadingProfile,
  onSignIn,
  onSignOut,
  onUnlocked,
}) => {
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!authReady || (user && loadingProfile)) {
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

  // Step 1: Google Sign-In Gate
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-800">
              <ShieldCheck className="w-4 h-4" />
              <span>Sistem Triase IGD Terenkripsi</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              Masuk ke TriaseMed IGD
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Untuk melindungi kerahasiaan rekam medis pasien dan mencegah akses
              tidak sah, seluruh pengkajian wajib melalui autentikasi akun
              Google terverifikasi dan enkripsi perangkat.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs text-slate-700">
            <div className="font-semibold text-slate-900">
              Perlindungan Data Pasien Aktif:
            </div>
            <ul className="space-y-1.5 list-disc list-inside">
              <li>
                Data pasien dienkripsi AES-256-GCM di perangkat sebelum disimpan
                ke database cloud.
              </li>
              <li>
                Tidak ada penyimpanan data pasien polos di cache browser
                (mencegah kebocoran pada komputer bersama IGD).
              </li>
              <li>
                Sinkronisasi real-time khusus untuk akun pemilik terverifikasi
                tanpa akses pintu belakang.
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={onSignIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk dengan Akun Google</span>
          </button>
        </div>
      </div>
    );
  }

  const isFirstSetup = !profile || !profile.encryptionSalt;

  const handleSetupVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (passphrase.length < 8) {
      setErrorMsg('Kata sandi enkripsi minimal 8 karakter.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setErrorMsg('Konfirmasi kata sandi enkripsi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const salt = generateSaltBase64();
      const key = await deriveVaultKey(passphrase, salt);
      const verifier = await createKeyVerifier(key, user.uid);
      const nextFacility = facilityName.trim() || profile?.facilityName || '';

      await saveVaultSetupInProfile({
        uid: user.uid,
        facilityName: nextFacility,
        clinicianName: profile?.clinicianName || user.displayName || '',
        clinicianRole: profile?.clinicianRole || 'Perawat Triase IGD',
        defaultShift: profile?.defaultShift || 'Pagi',
        encryptionSalt: salt,
        keyVerifierIv: verifier.iv,
        keyVerifierCipher: verifier.cipher,
      });

      const updated: ClinicianProfile = {
        uid: user.uid,
        facilityName: nextFacility,
        clinicianName: profile?.clinicianName || user.displayName || '',
        clinicianRole: profile?.clinicianRole || 'Perawat Triase IGD',
        defaultShift: profile?.defaultShift || 'Pagi',
        encryptionSalt: salt,
        keyVerifierIv: verifier.iv,
        keyVerifierCipher: verifier.cipher,
      };
      setPassphrase('');
      setConfirmPassphrase('');
      onUnlocked(key, updated);
    } catch (err) {
      console.error(err);
      setErrorMsg('Gagal mengaktifkan kunci enkripsi. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!profile?.encryptionSalt) return;
    if (!passphrase) {
      setErrorMsg('Masukkan kata sandi enkripsi Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const key = await deriveVaultKey(passphrase, profile.encryptionSalt);
      const ok = await verifyVaultKey(
        key,
        user.uid,
        profile.keyVerifierIv,
        profile.keyVerifierCipher
      );
      if (!ok) {
        setErrorMsg('Kata sandi enkripsi salah. Dekripsi ditolak.');
        return;
      }
      setPassphrase('');
      onUnlocked(key);
    } catch {
      setErrorMsg('Gagal memverifikasi kunci enkripsi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
              {isFirstSetup ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>
                {isFirstSetup
                  ? 'Pengaturan Kunci Enkripsi Awal'
                  : 'Brankas Data Terenkripsi'}
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-1">
              {isFirstSetup
                ? 'Buat Kata Sandi Enkripsi Data Pasien'
                : 'Buka Akses Data Triase IGD'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Masuk sebagai {user.displayName || 'Petugas'} · {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>

        <form
          onSubmit={isFirstSetup ? handleSetupVault : handleUnlockVault}
          className="space-y-4"
        >
          {isFirstSetup && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-950 leading-relaxed">
              Kata sandi enkripsi ini hanya berada di memori perangkat Anda dan
              tidak dikirim atau disimpan ke server. Simpan dengan aman karena
              tidak ada jalur reset atau pintu belakang (backdoor) untuk
              membuka data terenkripsi.
            </div>
          )}

          {isFirstSetup && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Fasilitas Kesehatan / RS (Opsional)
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
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Kata Sandi Enkripsi (Minimal 8 Karakter)
            </label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                autoFocus
                autoComplete={
                  isFirstSetup ? 'new-password' : 'current-password'
                }
                value={passphrase}
                onChange={(e) => {
                  setPassphrase(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Masukkan kata sandi enkripsi..."
                className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Tampilkan atau sembunyikan kata sandi"
              >
                {showPass ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {isFirstSetup && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ulangi Kata Sandi Enkripsi
              </label>
              <input
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassphrase}
                onChange={(e) => {
                  setConfirmPassphrase(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Ketik ulang kata sandi..."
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
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Memproses Kunci Enkripsi...'
              : isFirstSetup
              ? 'Aktifkan Enkripsi & Masuk'
              : 'Buka Data Triase'}
          </button>
        </form>
      </div>
    </div>
  );
};

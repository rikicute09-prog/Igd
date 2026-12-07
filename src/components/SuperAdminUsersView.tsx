import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  createStaffUserAccount,
  listStaffUsers,
  removeStaffUser,
  SUPER_ADMIN_EMAIL,
  toggleStaffUserStatus,
} from '../services/authService';
import { AppUser, StaffUserAccount, UserRole } from '../types/triage';

interface SuperAdminUsersViewProps {
  currentUser: AppUser;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin IGD',
  dokter: 'Dokter Jaga IGD',
  perawat: 'Perawat Triase IGD',
  bidan: 'Bidan PONEK',
  kepala_igd: 'Kepala Shift / Ruangan',
};

export const SuperAdminUsersView: React.FC<SuperAdminUsersViewProps> = ({
  currentUser,
  onNotify,
}) => {
  const [staffList, setStaffList] = useState<StaffUserAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Exclude<UserRole, 'super_admin'>>('perawat');
  const [defaultShift, setDefaultShift] = useState('Pagi');
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listStaffUsers();
      setStaffList(list);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar akun petugas dari Firebase.'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await createStaffUserAccount(currentUser.uid, {
        username,
        password,
        fullName,
        role,
        defaultShift,
      });
      setStaffList((prev) => [
        created,
        ...prev.filter((item) => item.uid !== created.uid),
      ]);
      setUsername('');
      setPassword('');
      setFullName('');
      onNotify(
        'success',
        `Akun petugas "@${created.username}" berhasil dibuat dan diaktifkan.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat akun petugas.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (target: StaffUserAccount) => {
    setBusyUid(target.uid);
    try {
      const updated = await toggleStaffUserStatus(currentUser.uid, target);
      setStaffList((prev) =>
        prev.map((item) => (item.uid === updated.uid ? updated : item))
      );
      onNotify(
        'info',
        updated.isActive
          ? `Akun @${updated.username} diaktifkan kembali.`
          : `Akun @${updated.username} dinonaktifkan.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah status akun.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleDelete = async (targetUid: string, targetUsername: string) => {
    setBusyUid(targetUid);
    try {
      await removeStaffUser(targetUid);
      setStaffList((prev) => prev.filter((item) => item.uid !== targetUid));
      setConfirmDeleteUid(null);
      onNotify('info', `Akses petugas @${targetUsername} telah dicabut.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus akses petugas.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-teal-800">
            Panel Kendali Super Admin
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            Kelola Akun Username & Password Petugas IGD
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Super Admin ({SUPER_ADMIN_EMAIL}) masuk via Google. Petugas penginput
            lainnya cukup masuk menggunakan username dan password yang Anda
            buat dan aktifkan di sini.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 self-start sm:self-auto">
          Petugas Terdaftar: {staffList.length}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserPlus className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Buat Akun Username & Password Petugas
            </h2>
          </div>

          <form onSubmit={handleCreateStaff} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Username Login
              </label>
              <input
                type="text"
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: perawat.igd1 (huruf kecil/angka/titik)"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Password Petugas (Minimal 6 Karakter)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Buat password login petugas"
                  className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Tampilkan password"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap & Gelar
              </label>
              <input
                type="text"
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Ns. Ani Lestari, S.Kep"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Peran Klinis
                </label>
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as Exclude<UserRole, 'super_admin'>)
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                >
                  <option value="perawat">Perawat Triase IGD</option>
                  <option value="dokter">Dokter Jaga IGD</option>
                  <option value="bidan">Bidan PONEK</option>
                  <option value="kepala_igd">Kepala Shift / Ruangan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Shift Default
                </label>
                <select
                  value={defaultShift}
                  onChange={(e) => setDefaultShift(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                >
                  <option value="Pagi">Pagi</option>
                  <option value="Siang / Sore">Siang / Sore</option>
                  <option value="Malam">Malam</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Membuat Akun...' : 'Buat & Aktifkan Akun Petugas'}
            </button>
          </form>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-600 leading-relaxed flex items-start gap-2">
            <KeyRound className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              Pastikan metode masuk <strong>Email/Password</strong> sudah aktif
              di Firebase Console proyek Anda agar petugas dapat langsung login
              dengan username dan password tanpa akun Google.
            </span>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Daftar Petugas Penginput IGD
            </h2>
            <span className="text-xs text-slate-500">
              Akses diverifikasi oleh aturan server Firebase
            </span>
          </div>

          {/* Primary Super Admin Row */}
          <div className="p-4 border-b border-slate-200 bg-teal-50/40 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  {currentUser.fullName}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-medium bg-teal-800 text-white rounded">
                  Super Admin (Google)
                </span>
              </div>
              <p className="text-xs font-mono text-slate-600 mt-0.5 truncate">
                {SUPER_ADMIN_EMAIL}
              </p>
            </div>
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-14 bg-slate-100 rounded-lg animate-pulse"
                />
              ))}
            </div>
          ) : staffList.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Belum ada akun username petugas yang dibuat. Buat akun di panel
              kiri agar dokter/perawat lain dapat masuk cukup dengan username
              dan password.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {staffList.map((staff) => {
                const isDeleting = confirmDeleteUid === staff.uid;
                return (
                  <div key={staff.uid} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {staff.fullName}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 rounded">
                            {ROLE_LABELS[staff.role] || staff.role}
                          </span>
                          {!staff.isActive && (
                            <span className="px-2 py-0.5 text-[11px] font-medium bg-red-100 text-red-800 rounded">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-500 mt-0.5 truncate">
                          @{staff.username} · Shift {staff.defaultShift}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyUid === staff.uid}
                          onClick={() => handleToggle(staff)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-lg ${
                            staff.isActive
                              ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                              : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                          }`}
                        >
                          {staff.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5" />
                              <span>Nonaktifkan</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Aktifkan</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busyUid === staff.uid}
                          onClick={() =>
                            setConfirmDeleteUid(isDeleting ? null : staff.uid)
                          }
                          className="p-1.5 text-red-700 bg-white border border-slate-200 rounded-lg hover:bg-red-50"
                          aria-label="Hapus akun petugas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isDeleting && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-xs">
                        <span className="font-medium text-red-900">
                          Cabut akses petugas @{staff.username}? Rekam medis
                          pasien yang sudah dibuat tetap aman di Firebase.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUid(null)}
                            className="px-2.5 py-1 bg-white border border-slate-300 rounded"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busyUid === staff.uid}
                            onClick={() =>
                              handleDelete(staff.uid, staff.username)
                            }
                            className="px-2.5 py-1 text-white bg-red-600 rounded hover:bg-red-700"
                          >
                            Ya, Cabut Akses
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

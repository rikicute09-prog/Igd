import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  addOrUpdateAuthorizedStaff,
  listAuthorizedStaff,
  removeAuthorizedStaff,
  SUPER_ADMIN_EMAIL,
  toggleAuthorizedStaffStatus,
} from '../services/authService';
import {
  AppUser,
  AuthorizedStaffEntry,
  UserRole,
} from '../types/triage';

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
  const [staffList, setStaffList] = useState<AuthorizedStaffEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Exclude<UserRole, 'super_admin'>>('perawat');
  const [defaultShift, setDefaultShift] = useState('Pagi');
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(
    null
  );
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listAuthorizedStaff();
      setStaffList(list);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar email petugas dari Firebase.'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const saved = await addOrUpdateAuthorizedStaff(currentUser.uid, {
        email,
        fullName,
        role,
        defaultShift,
      });
      setStaffList((prev) => [
        saved,
        ...prev.filter((item) => item.email !== saved.email),
      ]);
      setEmail('');
      setFullName('');
      onNotify(
        'success',
        `Akses Google untuk "${saved.email}" berhasil diaktifkan.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menambahkan akses petugas.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (target: AuthorizedStaffEntry) => {
    setBusyEmail(target.email);
    try {
      const updated = await toggleAuthorizedStaffStatus(
        currentUser.uid,
        target
      );
      setStaffList((prev) =>
        prev.map((item) => (item.email === updated.email ? updated : item))
      );
      onNotify(
        'info',
        updated.isActive
          ? `Akses ${updated.email} diaktifkan.`
          : `Akses ${updated.email} dinonaktifkan.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah status akses.'
      );
    } finally {
      setBusyEmail(null);
    }
  };

  const handleDelete = async (targetEmail: string) => {
    setBusyEmail(targetEmail);
    try {
      await removeAuthorizedStaff(targetEmail);
      setStaffList((prev) =>
        prev.filter((item) => item.email !== targetEmail)
      );
      setConfirmDeleteEmail(null);
      onNotify('info', `Akses untuk ${targetEmail} dihapus.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus akses.'
      );
    } finally {
      setBusyEmail(null);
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
            Kelola Akses Akun Google Petugas IGD
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Super Admin ({SUPER_ADMIN_EMAIL}) selalu memiliki akses penuh.
            Tambahkan email Google rekan dokter, perawat, atau bidan di sini
            bila diperlukan akses multi-perangkat dengan akun terpisah.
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
              Izinkan Email Google Petugas
            </h2>
          </div>

          <form onSubmit={handleAddStaff} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alamat Email Google Petugas
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Contoh: dokter.igd@gmail.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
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
                placeholder="Contoh: dr. Budi Santoso"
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
                  <option value="Siang">Siang</option>
                  <option value="Malam">Malam</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Menyimpan...' : 'Berikan Akses Google Petugas'}
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Daftar Akun Google Diizinkan
            </h2>
            <span className="text-xs text-slate-500">
              Divertifikasi di aturan Firebase Firestore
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
                  Super Admin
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
              Belum ada email petugas tambahan yang didaftarkan. Saat ini akses
              hanya menggunakan akun Google Super Admin.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {staffList.map((staff) => {
                const isDeleting = confirmDeleteEmail === staff.email;
                return (
                  <div key={staff.email} className="p-4 space-y-3">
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
                          {staff.email} · Shift {staff.defaultShift}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyEmail === staff.email}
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
                          disabled={busyEmail === staff.email}
                          onClick={() =>
                            setConfirmDeleteEmail(
                              isDeleting ? null : staff.email
                            )
                          }
                          className="p-1.5 text-red-700 bg-white border border-slate-200 rounded-lg hover:bg-red-50"
                          aria-label="Hapus akses petugas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isDeleting && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-xs">
                        <span className="font-medium text-red-900">
                          Cabut akses Google {staff.email}? Rekam pasien di
                          Firestore tetap aman tersimpan.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEmail(null)}
                            className="px-2.5 py-1 bg-white border border-slate-300 rounded"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busyEmail === staff.email}
                            onClick={() => handleDelete(staff.email)}
                            className="px-2.5 py-1 text-white bg-red-600 rounded hover:bg-red-700"
                          >
                            Ya, Hapus Akses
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

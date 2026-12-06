import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  createManagedUser,
  deleteManagedUser,
  listManagedUsers,
  resetManagedUserPassword,
  toggleManagedUserStatus,
} from '../services/authService';
import { AppUser, UserRole } from '../types/triage';

interface SuperAdminUsersViewProps {
  token: string;
  facilityKey: CryptoKey;
  currentUser: AppUser;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  dokter: 'Dokter Jaga IGD',
  perawat: 'Perawat Triase IGD',
  bidan: 'Bidan PONEK',
  kepala_igd: 'Kepala Shift / Ruangan',
};

export const SuperAdminUsersView: React.FC<SuperAdminUsersViewProps> = ({
  token,
  facilityKey,
  currentUser,
  onNotify,
}) => {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Create user state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Exclude<UserRole, 'super_admin'>>('perawat');
  const [defaultShift, setDefaultShift] = useState('Pagi');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Last created credential snippet for Super Admin handover
  const [lastIssued, setLastIssued] = useState<{
    username: string;
    password: string;
    fullName: string;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  // Inline password reset or delete confirmation
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listManagedUsers(token);
      setUsers(list);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat daftar akun.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,40}$/.test(cleanUsername)) {
      onNotify(
        'error',
        'Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).'
      );
      return;
    }
    if (password.length < 8) {
      onNotify('error', 'Password minimal 8 karakter.');
      return;
    }
    if (!fullName.trim()) {
      onNotify('error', 'Nama lengkap petugas wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createManagedUser(token, facilityKey, {
        username: cleanUsername,
        password,
        fullName: fullName.trim(),
        role,
        facilityName: currentUser.facilityName,
        defaultShift,
      });
      setUsers((prev) => [created, ...prev]);
      setLastIssued({
        username: created.username,
        password,
        fullName: created.fullName,
      });
      setUsername('');
      setPassword('');
      setFullName('');
      setCopiedCred(false);
      onNotify(
        'success',
        `Akun petugas "${created.username}" berhasil dibuat.`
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

  const handleToggleStatus = async (target: AppUser) => {
    setBusyId(target.id);
    try {
      const updated = await toggleManagedUserStatus(
        token,
        target.id,
        !target.isActive
      );
      setUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? updated : u))
      );
      onNotify(
        'info',
        updated.isActive
          ? `Akun ${updated.username} diaktifkan kembali.`
          : `Akun ${updated.username} dinonaktifkan & sesinya diputus.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah status akun.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPasswordVal.length < 8) {
      onNotify('error', 'Password baru minimal 8 karakter.');
      return;
    }

    setBusyId(resetTarget.id);
    try {
      await resetManagedUserPassword(
        token,
        facilityKey,
        resetTarget.id,
        resetTarget.username,
        resetPasswordVal
      );
      setLastIssued({
        username: resetTarget.username,
        password: resetPasswordVal,
        fullName: resetTarget.fullName,
      });
      setCopiedCred(false);
      setResetTarget(null);
      setResetPasswordVal('');
      onNotify(
        'success',
        `Password untuk ${resetTarget.username} berhasil diperbarui.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mereset password.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (target: AppUser) => {
    setBusyId(target.id);
    try {
      await deleteManagedUser(token, target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setConfirmDeleteId(null);
      onNotify('info', `Akun ${target.username} dihapus.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus akun.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const copyCredentialSummary = async () => {
    if (!lastIssued) return;
    const text = `Akses TriaseMed IGD\nNama: ${lastIssued.fullName}\nUsername: ${lastIssued.username}\nPassword: ${lastIssued.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCred(true);
      setTimeout(() => setCopiedCred(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-teal-800">
            Panel Kendali Super Admin
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            Kelola Akun Username & Password Petugas IGD
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Petugas masuk cukup dengan username dan password yang Anda terbitkan
            di sini tanpa perlu akun Google.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 self-start sm:self-auto">
          Total Akun: {users.length}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create New User Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserPlus className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Buat Akun Petugas Baru
            </h2>
          </div>

          <form onSubmit={handleCreateUser} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Username Login
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: perawat_ani atau dr_budi"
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
                placeholder="Contoh: Ns. Ani Wijaya, S.Kep"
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Password Petugas (Minimal 8 Karakter)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tetapkan password untuk petugas..."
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
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Membuat Akun...' : 'Buat & Aktifkan Akun Petugas'}
            </button>
          </form>

          {lastIssued && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-emerald-900">
                  Kredensial Siap Diserahkan
                </span>
                <button
                  type="button"
                  onClick={copyCredentialSummary}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-emerald-300 text-emerald-800 rounded hover:bg-emerald-100"
                >
                  {copiedCred ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
              <div className="font-mono text-emerald-950 space-y-0.5">
                <div>Nama: {lastIssued.fullName}</div>
                <div>Username: {lastIssued.username}</div>
                <div>Password: {lastIssued.password}</div>
              </div>
            </div>
          )}
        </section>

        {/* Users List */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Daftar Akun Terdaftar
            </h2>
            <span className="text-xs text-slate-500">
              Password disimpan ter-hash aman di server
            </span>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-16 bg-slate-100 rounded-lg animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {users.map((u) => {
                const isSelfAdmin = u.role === 'super_admin';
                const isResetting = resetTarget?.id === u.id;
                const isDeleting = confirmDeleteId === u.id;

                return (
                  <div key={u.id} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {u.fullName}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 rounded">
                            {ROLE_LABELS[u.role] || u.role}
                          </span>
                          {!u.isActive && (
                            <span className="px-2 py-0.5 text-[11px] font-medium bg-red-100 text-red-800 rounded">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">
                          @{u.username} · Shift {u.defaultShift}
                        </p>
                      </div>

                      {!isSelfAdmin && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => {
                              setResetTarget(isResetting ? null : u);
                              setResetPasswordVal('');
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Reset Password</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => handleToggleStatus(u)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-lg ${
                              u.isActive
                                ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {u.isActive ? (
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
                            disabled={busyId === u.id}
                            onClick={() => {
                              setConfirmDeleteId(isDeleting ? null : u.id);
                              setResetTarget(null);
                            }}
                            className="p-1.5 text-red-700 bg-white border border-slate-200 rounded-lg hover:bg-red-50"
                            aria-label="Hapus akun"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isResetting && (
                      <form
                        onSubmit={handleResetPassword}
                        className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-2.5"
                      >
                        <div className="flex items-start gap-2 text-[11px] text-amber-950">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                          <span>
                            Menetapkan password baru untuk{' '}
                            <strong>@{u.username}</strong> akan memutus sesi
                            aktifnya dan menyelaraskan ulang kunci enkripsi IGD
                            dengan password baru tersebut.
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={resetPasswordVal}
                            onChange={(e) =>
                              setResetPasswordVal(e.target.value)
                            }
                            placeholder="Password baru (min. 8 karakter)"
                            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-md focus:outline-none focus:border-teal-700"
                          />
                          <button
                            type="button"
                            onClick={() => setResetTarget(null)}
                            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={busyId === u.id}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                          >
                            Simpan Password Baru
                          </button>
                        </div>
                      </form>
                    )}

                    {isDeleting && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-xs">
                        <span className="font-medium text-red-900">
                          Hapus akses akun @{u.username}? Rekam medis pasien tetap tersimpan di arsip IGD.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 bg-white border border-slate-300 rounded"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => handleDeleteUser(u)}
                            className="px-2.5 py-1 text-white bg-red-600 rounded hover:bg-red-700"
                          >
                            Ya, Hapus Akun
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

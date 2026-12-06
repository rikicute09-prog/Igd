import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createEmptyForm,
  evaluateTriageRecommendation,
  getLocalDatetimeString,
} from './data/triageConfig';
import {
  resolveAuthenticatedSession,
  signOutFromFirebase,
  subscribeFirebaseAuthState,
  updateOwnClinicianProfile,
} from './services/authService';
import {
  deleteTriageRecord,
  lockTriageRecord,
  saveNewTriageRecord,
  subscribeTriageRecords,
  updateExistingTriageRecord,
} from './services/triageService';
import {
  AuthSession,
  SavedTriageRecord,
  TriageFormData,
} from './types/triage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SecurityAuthGate } from './components/SecurityAuthGate';
import { TriageHistorySidebar } from './components/TriageHistorySidebar';
import { TriageFormWorkspace } from './components/TriageFormWorkspace';
import { SavedRecordsView } from './components/SavedRecordsView';
import { TriageRecordDetailView } from './components/TriageRecordDetailView';
import { SuperAdminUsersView } from './components/SuperAdminUsersView';
import { ShareAndDocModal } from './components/ShareAndDocModal';

const LEGACY_STORAGE_KEYS = [
  'triasemed_igd_draft_v1',
  'triasemed_igd_draft_v2',
];
const INACTIVITY_LOCK_MS = 15 * 60 * 1000; // 15 minutes auto-lock

const ROLE_DISPLAY: Record<string, string> = {
  super_admin: 'Super Admin IGD',
  dokter: 'Dokter Jaga IGD',
  perawat: 'Perawat Triase IGD',
  bidan: 'Bidan PONEK',
  kepala_igd: 'Kepala Shift IGD',
};

function clearLegacyBrowserDrafts() {
  try {
    for (const k of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}

function formatReadableAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      return `Gagal memverifikasi akses Firebase: ${parsed.error}`;
    }
  } catch {
    // Plain user-facing error message
  }
  return raw || 'Gagal memverifikasi akun Google Anda.';
}

function TriageAppContent() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<
    'form' | 'records' | 'detail' | 'admin'
  >('form');
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [records, setRecords] = useState<SavedTriageRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const [form, setForm] = useState<TriageFormData>(() => createEmptyForm());
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<{
    patientName?: string;
    chiefComplaint?: string;
  }>({});

  const [toast, setToast] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [shareModal, setShareModal] = useState<{
    open: boolean;
    tab: 'whatsapp' | 'pdf';
    targetRecord: TriageFormData | null;
  }>({ open: false, tab: 'whatsapp', targetRecord: null });

  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      setToast({ type, message });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4000);
    },
    []
  );

  useEffect(() => {
    clearLegacyBrowserDrafts();
  }, []);

  const wipeSensitiveSession = useCallback(() => {
    setSession(null);
    setRecords([]);
    setSelectedDetailId(null);
    setForm(createEmptyForm());
    setActiveView('form');
    setShareModal({ open: false, tab: 'whatsapp', targetRecord: null });
    clearLegacyBrowserDrafts();
  }, []);

  // Firebase Auth listener: restores session automatically across reboots/re-logins
  useEffect(() => {
    let cancelled = false;

    const unsubscribe = subscribeFirebaseAuthState(async (fbUser) => {
      if (cancelled) return;

      if (!fbUser) {
        wipeSensitiveSession();
        setCheckingAuth(false);
        return;
      }

      setCheckingAuth(true);
      setAuthError(null);
      try {
        const nextSession = await resolveAuthenticatedSession(fbUser);
        if (cancelled) return;

        setSession(nextSession);
        setForm((prev) => {
          if (prev.id) return prev;
          return createEmptyForm({
            facilityName:
              prev.facilityName || nextSession.user.facilityName || '',
            clinicianName: nextSession.user.fullName,
            clinicianRole:
              ROLE_DISPLAY[nextSession.user.role] || 'Perawat Triase IGD',
            shift: nextSession.user.defaultShift || 'Pagi',
          });
        });
      } catch (err) {
        if (cancelled) return;
        wipeSensitiveSession();
        setAuthError(formatReadableAuthError(err));
      } finally {
        if (!cancelled) {
          setCheckingAuth(false);
        }
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [wipeSensitiveSession]);

  // Real-time Firestore listener gated strictly on active authenticated session
  useEffect(() => {
    if (!session) return;
    setLoadingRecords(true);
    let initialLoaded = false;

    const unsubscribe = subscribeTriageRecords({
      uid: session.user.uid,
      vaultKey: session.vaultKey,
      onRecords: (decryptedRecords) => {
        setRecords(decryptedRecords);
        if (!initialLoaded) {
          initialLoaded = true;
          setLoadingRecords(false);
        }
      },
      onError: (err) => {
        console.error(err);
        setLoadingRecords(false);
        showToast(
          'error',
          'Gagal menyinkronkan data real-time dari server Firebase.'
        );
      },
    });

    return () => {
      unsubscribe();
    };
  }, [session, showToast]);

  // 15-minute inactivity auto-lock for shared ER terminals
  useEffect(() => {
    if (!session) return;
    let timer = window.setTimeout(() => {
      void signOutFromFirebase();
      wipeSensitiveSession();
      showToast(
        'info',
        'Sesi dikunci otomatis setelah 15 menit tidak aktif demi keamanan data pasien.'
      );
    }, INACTIVITY_LOCK_MS);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void signOutFromFirebase();
        wipeSensitiveSession();
        showToast(
          'info',
          'Sesi dikunci otomatis setelah 15 menit tidak aktif demi keamanan data pasien.'
        );
      }, INACTIVITY_LOCK_MS);
    };

    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [session, wipeSensitiveSession, showToast]);

  const evaluation = useMemo(() => evaluateTriageRecommendation(form), [form]);

  const activeDetailRecord = useMemo(
    () =>
      selectedDetailId
        ? records.find((r) => r.id === selectedDetailId) || null
        : null,
    [records, selectedDetailId]
  );

  const formWithRecommendation = useMemo<TriageFormData>(
    () => ({
      ...form,
      recommendedLevel: evaluation.recommendedLevel,
    }),
    [form, evaluation.recommendedLevel]
  );

  const handleSignOut = async () => {
    try {
      await signOutFromFirebase();
    } catch {
      // Proceed to clear local memory even if offline
    }
    wipeSensitiveSession();
    showToast(
      'info',
      'Sesi ditutup. Data pasien tetap tersimpan aman di server Firebase.'
    );
  };

  if (!session) {
    return (
      <>
        <SecurityAuthGate
          checkingAuth={checkingAuth}
          externalError={authError}
          onClearExternalError={() => setAuthError(null)}
        />
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-sm text-xs font-medium ${
              toast.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-slate-900 border-slate-900 text-white'
            }`}
          >
            {toast.message}
          </div>
        )}
      </>
    );
  }

  const validateForm = (): boolean => {
    const errors: { patientName?: string; chiefComplaint?: string } = {};
    if (!form.patientName.trim()) {
      errors.patientName = 'Nama pasien wajib diisi sebelum menyimpan.';
    }
    if (!form.chiefComplaint.trim()) {
      errors.chiefComplaint = 'Keluhan utama wajib diisi sebelum menyimpan.';
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm()) {
      showToast(
        'error',
        'Lengkapi Nama Pasien dan Keluhan Utama terlebih dahulu.'
      );
      return;
    }

    if (form.recordState === 'locked') {
      showToast('error', 'Rekam ini sudah dikunci dan tidak dapat diubah.');
      return;
    }

    setSaving(true);
    try {
      const payloadToSave = { ...formWithRecommendation };
      if (form.id) {
        const updated = await updateExistingTriageRecord(
          payloadToSave,
          session.user.uid,
          session.vaultKey
        );
        setRecords((prev) =>
          [updated, ...prev.filter((r) => r.id !== updated.id)].sort(
            (a, b) => b.updatedAtMs - a.updatedAtMs
          )
        );
        setSelectedDetailId(updated.id);
        setActiveView('detail');
        showToast(
          'success',
          `Perubahan data "${updated.patientName}" tersimpan permanen & tersinkron real-time di Firebase.`
        );
      } else {
        const created = await saveNewTriageRecord(
          payloadToSave,
          session.user.uid,
          session.vaultKey
        );
        setRecords((prev) =>
          [created, ...prev.filter((r) => r.id !== created.id)].sort(
            (a, b) => b.updatedAtMs - a.updatedAtMs
          )
        );
        setForm((prev) => ({ ...prev, id: created.id }));
        setSelectedDetailId(created.id);
        setActiveView('detail');
        showToast(
          'success',
          `Data "${created.patientName}" tersimpan permanen & tersinkron real-time di Firebase.`
        );
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (
        form.facilityName !== session.user.facilityName ||
        (form.clinicianName && form.clinicianName !== session.user.fullName) ||
        form.shift !== session.user.defaultShift
      ) {
        try {
          await updateOwnClinicianProfile(
            session.user.uid,
            session.user.role,
            {
              facilityName: form.facilityName,
              clinicianName: form.clinicianName || session.user.fullName,
              clinicianRole:
                form.clinicianRole ||
                ROLE_DISPLAY[session.user.role] ||
                'Perawat Triase IGD',
              defaultShift: form.shift || session.user.defaultShift || 'Pagi',
            }
          );
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  user: {
                    ...prev.user,
                    facilityName: form.facilityName,
                    fullName: form.clinicianName || prev.user.fullName,
                    defaultShift: form.shift || prev.user.defaultShift,
                  },
                }
              : prev
          );
        } catch (profileErr) {
          console.error('Gagal memperbarui profil petugas:', profileErr);
        }
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal mengenkripsi atau menyimpan data ke Firebase.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleNewForm = () => {
    setValidationErrors({});
    setForm((prev) =>
      createEmptyForm({
        facilityName: prev.facilityName || session.user.facilityName || '',
        clinicianName: prev.clinicianName || session.user.fullName || '',
        clinicianRole:
          prev.clinicianRole ||
          ROLE_DISPLAY[session.user.role] ||
          'Perawat Triase IGD',
        shift: prev.shift || session.user.defaultShift || 'Pagi',
      })
    );
    setActiveView('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewRecord = (rec: SavedTriageRecord) => {
    setSelectedDetailId(rec.id);
    setActiveView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectRecord = (rec: SavedTriageRecord) => {
    if (rec.decryptionError) {
      showToast(
        'error',
        'Rekam ini tidak dapat didekripsi dengan kunci aktif.'
      );
      return;
    }
    if (rec.recordState === 'locked') {
      setSelectedDetailId(rec.id);
      setActiveView('detail');
      showToast(
        'info',
        'Rekam terkunci permanen dan ditampilkan dalam mode baca lengkap.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setValidationErrors({});
    setForm({ ...rec });
    setActiveView('form');
    showToast('info', `Membuka "${rec.patientName}" dalam mode edit.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateRecord = (rec: SavedTriageRecord) => {
    setValidationErrors({});
    setForm({
      ...rec,
      id: '',
      mrn: '',
      patientName: `${rec.patientName} (Salinan)`,
      arrivalTime: getLocalDatetimeString(),
      recordState: 'editable',
    });
    setActiveView('form');
    showToast('info', 'Rekam diduplikasi sebagai pasien baru.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLockRecord = async (recordId: string) => {
    try {
      await lockTriageRecord(recordId, session.user.uid);
      setRecords((prev) =>
        prev.map((r) =>
          r.id === recordId
            ? { ...r, recordState: 'locked', updatedAtMs: Date.now() }
            : r
        )
      );
      if (form.id === recordId) {
        setForm((prev) => ({ ...prev, recordState: 'locked' }));
      }
      showToast('info', 'Rekam medis dikunci permanen di server Firebase.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal mengunci rekam medis.'
      );
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    try {
      await deleteTriageRecord(recordId);
      setRecords((prev) => prev.filter((r) => r.id !== recordId));
      if (selectedDetailId === recordId) {
        setSelectedDetailId(null);
        setActiveView('records');
      }
      if (form.id === recordId) {
        handleNewForm();
      }
      showToast('info', 'Rekam triase dihapus dari arsip Firebase.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus rekam triase.'
      );
    }
  };

  const handleOpenShareModal = (
    target: TriageFormData,
    tab: 'whatsapp' | 'pdf'
  ) => {
    setShareModal({ open: true, tab, targetRecord: target });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar strictly adhering to 3-zone contract */}
      <header className="bg-white border-b border-slate-200 no-print">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('form')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TriaseMed IGD
          </button>

          <nav className="flex items-center gap-5 sm:gap-6 text-sm font-medium text-slate-600 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveView('form')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'form'
                  ? 'text-teal-800 font-semibold underline underline-offset-4'
                  : 'hover:text-slate-900'
              }`}
            >
              Formulir Pengkajian
            </button>
            <button
              type="button"
              onClick={() => setActiveView('records')}
              className={`whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                activeView === 'records' || activeView === 'detail'
                  ? 'text-teal-800 font-semibold underline underline-offset-4'
                  : 'hover:text-slate-900'
              }`}
            >
              Data Triase ({records.length})
            </button>
            {session.user.role === 'super_admin' && (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeView === 'admin'
                    ? 'text-teal-800 font-semibold underline underline-offset-4'
                    : 'hover:text-slate-900'
                }`}
              >
                Kelola Akun
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                handleOpenShareModal(formWithRecommendation, 'whatsapp')
              }
              className="hidden md:inline-block hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Bagikan WA
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="hidden md:inline-block hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Keluar
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() =>
                handleOpenShareModal(formWithRecommendation, 'pdf')
              }
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              Unduh PDF
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeView === 'admin' && session.user.role === 'super_admin' ? (
          <SuperAdminUsersView
            currentUser={session.user}
            onNotify={showToast}
          />
        ) : activeView === 'detail' && activeDetailRecord ? (
          <TriageRecordDetailView
            record={activeDetailRecord}
            onBack={() => setActiveView('records')}
            onEdit={handleSelectRecord}
            onDuplicate={handleDuplicateRecord}
            onShare={handleOpenShareModal}
            onLock={handleLockRecord}
            onDelete={handleDeleteRecord}
          />
        ) : activeView === 'records' ? (
          <SavedRecordsView
            records={records}
            loading={loadingRecords}
            onNewForm={handleNewForm}
            onViewRecord={handleViewRecord}
            onEditRecord={handleSelectRecord}
            onDuplicateRecord={handleDuplicateRecord}
            onShareRecord={handleOpenShareModal}
            onLockRecord={handleLockRecord}
            onDeleteRecord={handleDeleteRecord}
          />
        ) : (
          <div className="flex flex-col lg:flex-row items-start gap-6">
            <TriageHistorySidebar
              user={session.user}
              records={records}
              loading={loadingRecords}
              activeRecordId={form.id}
              onLockSession={handleSignOut}
              onSignOut={handleSignOut}
              onNewForm={handleNewForm}
              onOpenAllRecordsMenu={() => setActiveView('records')}
              onViewRecord={handleViewRecord}
              onSelectRecord={handleSelectRecord}
              onShareRecord={handleOpenShareModal}
            />

            <div className="flex-1 min-w-0 w-full">
              <TriageFormWorkspace
                form={formWithRecommendation}
                evaluation={evaluation}
                isEditingSaved={Boolean(form.id)}
                saving={saving}
                validationErrors={validationErrors}
                onChange={(updater) => {
                  setValidationErrors({});
                  setForm(updater);
                }}
                onSave={handleSave}
                onReset={handleNewForm}
                onOpenShareModal={(tab) =>
                  handleOpenShareModal(formWithRecommendation, tab)
                }
              />
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white mt-8 no-print">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            TriaseMed IGD — Enkripsi AES-256-GCM · Penyimpanan Cloud Firebase
            Real-Time
          </span>
          <span>
            Gunakan sesuai protokol klinis fasilitas kesehatan setempat
          </span>
        </div>
      </footer>

      <ShareAndDocModal
        isOpen={shareModal.open}
        initialTab={shareModal.tab}
        record={shareModal.targetRecord || formWithRecommendation}
        onClose={() => setShareModal((prev) => ({ ...prev, open: false }))}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-sm text-xs font-medium ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-slate-900 border-slate-900 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TriageAppContent />
    </ErrorBoundary>
  );
}

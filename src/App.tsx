import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  createEmptyForm,
  evaluateTriageRecommendation,
  getLocalDatetimeString,
} from './data/triageConfig';
import {
  deleteTriageRecord,
  loadClinicianProfile,
  lockTriageRecord,
  saveClinicianMetadata,
  saveNewTriageRecord,
  subscribeTriageRecords,
  updateExistingTriageRecord,
} from './services/triageService';
import {
  ClinicianProfile,
  SavedTriageRecord,
  TriageFormData,
} from './types/triage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SecurityAuthGate } from './components/SecurityAuthGate';
import { TriageHistorySidebar } from './components/TriageHistorySidebar';
import { TriageFormWorkspace } from './components/TriageFormWorkspace';
import { SavedRecordsView } from './components/SavedRecordsView';
import { ShareAndDocModal } from './components/ShareAndDocModal';

const LEGACY_STORAGE_KEYS = [
  'triasemed_igd_draft_v1',
  'triasemed_igd_draft_v2',
];
const INACTIVITY_LOCK_MS = 15 * 60 * 1000; // 15 minutes auto-lock

function clearLegacyBrowserDrafts() {
  try {
    for (const k of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}

function TriageAppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<ClinicianProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // In-memory only AES-256-GCM CryptoKey (never written to storage)
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);

  const [activeView, setActiveView] = useState<'form' | 'records'>('form');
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

  // Wipe any legacy unencrypted drafts on mount
  useEffect(() => {
    clearLegacyBrowserDrafts();
  }, []);

  // Wipe sensitive in-memory state when locking or signing out
  const wipeSensitiveMemory = useCallback(() => {
    setVaultKey(null);
    setRecords([]);
    setForm(createEmptyForm());
    setShareModal({ open: false, tab: 'whatsapp', targetRecord: null });
    clearLegacyBrowserDrafts();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        wipeSensitiveMemory();
        return;
      }

      setLoadingProfile(true);
      try {
        const loadedProfile = await loadClinicianProfile(nextUser.uid);
        setProfile(loadedProfile);
        if (loadedProfile) {
          setForm((prev) => ({
            ...prev,
            facilityName: prev.facilityName || loadedProfile.facilityName,
            clinicianName:
              prev.clinicianName ||
              loadedProfile.clinicianName ||
              nextUser.displayName ||
              '',
            clinicianRole: prev.clinicianRole || loadedProfile.clinicianRole,
            shift: prev.shift || loadedProfile.defaultShift,
          }));
        } else if (nextUser.displayName) {
          setForm((prev) => ({
            ...prev,
            clinicianName: prev.clinicianName || nextUser.displayName || '',
          }));
        }
      } catch (err) {
        console.error(err);
        showToast('error', 'Gagal memuat profil keamanan akun.');
      } finally {
        setLoadingProfile(false);
      }
    });
    return unsubscribe;
  }, [showToast, wipeSensitiveMemory]);

  // Real-time Firestore onSnapshot listener (gated on authReady, verified user, and unlocked vaultKey)
  useEffect(() => {
    if (!authReady || !user?.uid || !vaultKey) return;
    setLoadingRecords(true);
    let initialLoaded = false;

    const unsubscribe = subscribeTriageRecords(
      user.uid,
      vaultKey,
      (decryptedRecords) => {
        setRecords(decryptedRecords);
        if (!initialLoaded) {
          initialLoaded = true;
          setLoadingRecords(false);
        }
      },
      (error) => {
        console.error(error);
        setLoadingRecords(false);
        showToast('error', 'Koneksi real-time data triase terganggu.');
      }
    );

    return () => {
      unsubscribe();
    };
  }, [authReady, user?.uid, vaultKey, showToast]);

  // Inactivity auto-lock timer to prevent unauthorized access on shared ER terminals
  useEffect(() => {
    if (!vaultKey) return;
    let timer = window.setTimeout(() => {
      wipeSensitiveMemory();
      showToast(
        'info',
        'Sesi dikunci otomatis setelah 15 menit tidak aktif demi keamanan data pasien.'
      );
    }, INACTIVITY_LOCK_MS);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        wipeSensitiveMemory();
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
  }, [vaultKey, wipeSensitiveMemory, showToast]);

  const evaluation = useMemo(() => evaluateTriageRecommendation(form), [form]);

  const formWithRecommendation = useMemo<TriageFormData>(
    () => ({
      ...form,
      recommendedLevel: evaluation.recommendedLevel,
    }),
    [form, evaluation.recommendedLevel]
  );

  const handleSignIn = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      showToast(
        'success',
        `Masuk sebagai ${cred.user.displayName || cred.user.email}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('error', 'Gagal masuk dengan Google. Silakan coba kembali.');
      }
    }
  };

  const handleSignOut = async () => {
    wipeSensitiveMemory();
    await signOut(auth);
    showToast('info', 'Anda telah keluar dan memori data pasien dibersihkan.');
  };

  const handleLockSession = () => {
    wipeSensitiveMemory();
    showToast('info', 'Brankas data pasien dikunci.');
  };

  // Gate entire clinical workspace behind verified login + unlocked AES-256-GCM vault
  if (!authReady || !user || !vaultKey) {
    return (
      <>
        <SecurityAuthGate
          authReady={authReady}
          user={user}
          profile={profile}
          loadingProfile={loadingProfile}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onUnlocked={(key, updatedProfile) => {
            if (updatedProfile) {
              setProfile(updatedProfile);
              setForm((prev) => ({
                ...prev,
                facilityName:
                  prev.facilityName || updatedProfile.facilityName,
                clinicianName:
                  prev.clinicianName || updatedProfile.clinicianName,
                clinicianRole:
                  prev.clinicianRole || updatedProfile.clinicianRole,
                shift: prev.shift || updatedProfile.defaultShift,
              }));
            }
            setVaultKey(key);
            showToast('success', 'Brankas enkripsi dibuka. Sinkronisasi real-time aktif.');
          }}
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
          user.uid,
          vaultKey
        );
        showToast(
          'success',
          `Perubahan data "${updated.patientName}" dienkripsi & disimpan real-time.`
        );
      } else {
        const created = await saveNewTriageRecord(
          payloadToSave,
          user.uid,
          vaultKey
        );
        setForm((prev) => ({ ...prev, id: created.id }));
        showToast(
          'success',
          `Data "${created.patientName}" dienkripsi & tersimpan real-time.`
        );
      }

      await saveClinicianMetadata({
        uid: user.uid,
        facilityName: form.facilityName,
        clinicianName: form.clinicianName,
        clinicianRole: form.clinicianRole,
        defaultShift: form.shift,
      });
    } catch (err) {
      console.error(err);
      showToast(
        'error',
        'Gagal mengenkripsi atau menyimpan data ke database.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleNewForm = () => {
    setValidationErrors({});
    setForm((prev) =>
      createEmptyForm({
        facilityName: prev.facilityName || profile?.facilityName || '',
        clinicianName:
          prev.clinicianName ||
          profile?.clinicianName ||
          user.displayName ||
          '',
        clinicianRole:
          prev.clinicianRole || profile?.clinicianRole || 'Perawat Triase IGD',
        shift: prev.shift || profile?.defaultShift || 'Pagi',
      })
    );
    setActiveView('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectRecord = (rec: SavedTriageRecord) => {
    if (rec.decryptionError) {
      showToast('error', 'Rekam ini tidak dapat didekripsi dengan kunci aktif.');
      return;
    }
    if (rec.recordState === 'locked') {
      showToast('info', 'Rekam terkunci. Anda dapat membagikan atau mengunduh PDF dari Menu Data.');
      setActiveView('records');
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
    await lockTriageRecord(recordId);
    if (form.id === recordId) {
      setForm((prev) => ({ ...prev, recordState: 'locked' }));
    }
    showToast('info', 'Rekam medis dikunci permanen.');
  };

  const handleDeleteRecord = async (recordId: string) => {
    await deleteTriageRecord(recordId);
    if (form.id === recordId) {
      handleNewForm();
    }
    showToast('info', 'Rekam triase dihapus dari arsip.');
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
                activeView === 'records'
                  ? 'text-teal-800 font-semibold underline underline-offset-4'
                  : 'hover:text-slate-900'
              }`}
            >
              Data Triase ({records.length})
            </button>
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
              onClick={handleLockSession}
              className="hidden md:inline-block hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Kunci Sesi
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
        {activeView === 'records' ? (
          <SavedRecordsView
            records={records}
            loading={loadingRecords}
            onNewForm={handleNewForm}
            onEditRecord={handleSelectRecord}
            onDuplicateRecord={handleDuplicateRecord}
            onShareRecord={handleOpenShareModal}
            onLockRecord={handleLockRecord}
            onDeleteRecord={handleDeleteRecord}
          />
        ) : (
          <div className="flex flex-col lg:flex-row items-start gap-6">
            <TriageHistorySidebar
              user={user}
              records={records}
              loading={loadingRecords}
              activeRecordId={form.id}
              onLockSession={handleLockSession}
              onSignOut={handleSignOut}
              onNewForm={handleNewForm}
              onOpenAllRecordsMenu={() => setActiveView('records')}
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
            TriaseMed IGD — Enkripsi Ujung-ke-Ujung AES-256-GCM · Sinkronisasi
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

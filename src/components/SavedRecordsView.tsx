import React, { useMemo, useState } from 'react';
import {
  CopyPlus,
  Download,
  Eye,
  FilePlus2,
  Lock,
  MessageCircle,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AGE_GROUPS,
  ASSESSMENT_MODES,
  CASE_CATEGORIES,
  TRIAGE_LEVELS,
} from '../data/triageConfig';
import {
  AssessmentMode,
  SavedTriageRecord,
  TriageFormData,
  TriageLevel,
} from '../types/triage';

interface SavedRecordsViewProps {
  records: SavedTriageRecord[];
  loading: boolean;
  onNewForm: () => void;
  onViewRecord: (record: SavedTriageRecord) => void;
  onEditRecord: (record: SavedTriageRecord) => void;
  onDuplicateRecord: (record: SavedTriageRecord) => void;
  onShareRecord: (record: TriageFormData, tab: 'whatsapp' | 'pdf') => void;
  onLockRecord: (recordId: string) => Promise<void>;
  onDeleteRecord: (recordId: string) => Promise<void>;
}

export const SavedRecordsView: React.FC<SavedRecordsViewProps> = ({
  records,
  loading,
  onNewForm,
  onViewRecord,
  onEditRecord,
  onDuplicateRecord,
  onShareRecord,
  onLockRecord,
  onDeleteRecord,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | TriageLevel>('all');
  const [modeFilter, setModeFilter] = useState<'all' | AssessmentMode>('all');
  const [confirmAction, setConfirmAction] = useState<{
    id: string;
    type: 'delete' | 'lock';
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (levelFilter !== 'all' && rec.triageLevel !== levelFilter) return false;
      if (modeFilter !== 'all' && rec.assessmentMode !== modeFilter)
        return false;
      if (!q) return true;
      return (
        rec.patientName.toLowerCase().includes(q) ||
        rec.mrn.toLowerCase().includes(q) ||
        rec.chiefComplaint.toLowerCase().includes(q) ||
        rec.caseSubType.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, levelFilter, modeFilter]);

  const urgentCount = useMemo(
    () =>
      records.filter(
        (r) => r.triageLevel === 'merah' || r.triageLevel === 'oranye'
      ).length,
    [records]
  );

  const handleExecuteAction = async (
    id: string,
    type: 'delete' | 'lock'
  ) => {
    setBusyId(id);
    try {
      if (type === 'delete') {
        await onDeleteRecord(id);
      } else {
        await onLockRecord(id);
      }
      setConfirmAction(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Real-time Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Sinkronisasi Real-Time Lintas Perangkat</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {records.length} pasien tersimpan
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-red-700 font-medium">
              {urgentCount} P1/P2 Kritis
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            Data Triase Pasien Tersimpan
          </h1>
        </div>

        <button
          type="button"
          onClick={onNewForm}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>Input Pasien Baru</span>
        </button>
      </section>

      {/* Search & Filters */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pasien, No. RM, keluhan utama, atau diagnosa..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700"
            />
          </div>

          <select
            value={modeFilter}
            onChange={(e) =>
              setModeFilter(e.target.value as 'all' | AssessmentMode)
            }
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
          >
            <option value="all">Semua Kelompok Pengkajian</option>
            {ASSESSMENT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLevelFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              levelFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Semua Prioritas ({records.length})
          </button>
          {TRIAGE_LEVELS.map((lvl) => {
            const count = records.filter((r) => r.triageLevel === lvl.id).length;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setLevelFilter(lvl.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  levelFilter === lvl.id
                    ? `${lvl.badgeBg} ${lvl.badgeText}`
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                P{lvl.priorityNumber} · {lvl.categoryName} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Records List */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-24 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              {records.length === 0
                ? 'Belum ada data triase pasien tersimpan'
                : 'Tidak ada data yang sesuai filter pencarian'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {records.length === 0
                ? 'Semua data yang Anda input pada Formulir Pengkajian akan muncul secara real-time di sini dalam keadaan terenkripsi.'
                : 'Ubah kata kunci pencarian atau pilih kategori prioritas lainnya.'}
            </p>
            {records.length === 0 && (
              <button
                type="button"
                onClick={onNewForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Mulai Pengkajian Baru</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredRecords.map((rec) => {
              const lvlSpec =
                TRIAGE_LEVELS.find((l) => l.id === rec.triageLevel) ||
                TRIAGE_LEVELS[3];
              const ageSpec =
                AGE_GROUPS.find((a) => a.id === rec.ageGroup) || AGE_GROUPS[3];
              const caseSpec =
                CASE_CATEGORIES.find((c) => c.id === rec.caseCategory) ||
                CASE_CATEGORIES[6];
              const gcsTotal = rec.gcsE + rec.gcsV + rec.gcsM;
              const isLocked = rec.recordState === 'locked';
              const isConfirming = confirmAction?.id === rec.id;

              return (
                <div
                  key={rec.id}
                  className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded ${lvlSpec.badgeBg} ${lvlSpec.badgeText}`}
                        >
                          P{lvlSpec.priorityNumber} · {lvlSpec.categoryName}
                        </span>
                        <span className="text-xs font-mono text-slate-600 tabular-nums">
                          {rec.mrn || 'Tanpa No. RM'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs text-slate-600">
                          {ageSpec.label} (
                          {rec.ageDisplay || `${rec.ageYears} thn`})
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs text-slate-600">
                          {caseSpec.label}
                        </span>
                        {isLocked && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                              <Lock className="w-3 h-3" />
                              <span>Terkunci</span>
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onViewRecord(rec)}
                        className="text-left group block"
                      >
                        <h3 className="text-base font-semibold text-slate-900 group-hover:text-teal-800 transition-colors">
                          {rec.patientName}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({rec.patientGender})
                          </span>
                        </h3>
                      </button>

                      <p className="text-sm text-slate-700">
                        {rec.chiefComplaint}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-600 pt-0.5">
                        <span>
                          GCS {gcsTotal} ({rec.disabilityAvpu})
                        </span>
                        <span>
                          TD {rec.vitals.bpSystolic || '-'}/
                          {rec.vitals.bpDiastolic || '-'}
                        </span>
                        <span>HR {rec.vitals.heartRate || '-'}</span>
                        <span>RR {rec.vitals.respiratoryRate || '-'}</span>
                        <span>SpO2 {rec.vitals.spo2 || '-'}%</span>
                        <span>Suhu {rec.vitals.temperature || '-'}°C</span>
                        <span>Zona: {rec.placementZone}</span>
                      </div>
                    </div>

                    {/* Direct Row Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!rec.decryptionError && (
                        <>
                          <button
                            type="button"
                            onClick={() => onViewRecord(rec)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat Lengkap</span>
                          </button>

                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => onEditRecord(rec)}
                            title={
                              isLocked
                                ? 'Rekam terkunci dan tidak dapat diedit'
                                : 'Edit data pasien'
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onShareRecord(rec, 'whatsapp')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Share WA</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onShareRecord(rec, 'pdf')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF / Doc</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDuplicateRecord(rec)}
                            title="Duplikasi sebagai pasien baru"
                            className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                            aria-label="Duplikasi rekam"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>

                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({ id: rec.id, type: 'lock' })
                              }
                              title="Kunci permanen agar tidak bisa diubah lagi"
                              className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                              aria-label="Kunci rekam"
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({ id: rec.id, type: 'delete' })
                        }
                        title="Hapus data"
                        className="p-1.5 text-red-700 bg-white border border-slate-200 rounded-lg hover:bg-red-50 transition-colors"
                        aria-label="Hapus data"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Metadata & Confirmations */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-mono tabular-nums">
                      Diperbarui:{' '}
                      {new Date(rec.updatedAtMs).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · Pengkaji: {rec.clinicianName || '-'}
                    </span>

                    {isConfirming && confirmAction && (
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-red-700">
                          {confirmAction.type === 'delete'
                            ? 'Hapus permanen rekam pasien ini?'
                            : 'Kunci permanen (tidak dapat diedit lagi)?'}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => setConfirmAction(null)}
                          className="px-2.5 py-1 bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-100"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() =>
                            handleExecuteAction(rec.id, confirmAction.type)
                          }
                          className={`px-2.5 py-1 text-white rounded ${
                            confirmAction.type === 'delete'
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-slate-900 hover:bg-slate-800'
                          }`}
                        >
                          {busyId === rec.id
                            ? 'Memproses...'
                            : confirmAction.type === 'delete'
                            ? 'Ya, Hapus'
                            : 'Ya, Kunci'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CopyPlus,
  Download,
  Lock,
  MessageCircle,
  Pencil,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  calculatePediatricIap,
  getLmsSeries,
  GrowthMetric,
  valueAtZScore,
} from '../data/growthReference';
import {
  AGE_GROUPS,
  ASSESSMENT_MODES,
  CASE_CATEGORIES,
  evaluateTriageRecommendation,
  TRIAGE_LEVELS,
  VitalStatus,
} from '../data/triageConfig';
import { SavedTriageRecord, TriageFormData } from '../types/triage';
import { LETTERHEAD_IMAGE_PATH } from '../utils/exportAndShare';

interface TriageRecordDetailViewProps {
  record: SavedTriageRecord;
  onBack: () => void;
  onEdit: (record: SavedTriageRecord) => void;
  onDuplicate: (record: SavedTriageRecord) => void;
  onShare: (record: TriageFormData, tab: 'whatsapp' | 'pdf') => void;
  onLock: (recordId: string) => Promise<void>;
  onDelete: (recordId: string) => Promise<void>;
}

function parsePositiveNum(val: string): number | null {
  if (!val || !val.trim()) return null;
  const n = Number(val.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatZ(z: number | null): string {
  if (z === null) return '-';
  return `${z > 0 ? '+' : ''}${z.toFixed(2)} SD`;
}

function zValueClass(z: number | null): string {
  if (z === null) return 'text-slate-600';
  if (z < -3 || z > 3) return 'text-red-700 font-semibold';
  if (z < -2 || z > 2) return 'text-amber-800 font-semibold';
  return 'text-emerald-800 font-semibold';
}

function vitalCardBorder(status: VitalStatus): string {
  if (status === 'critical') return 'border-red-300 bg-red-50/70 text-red-950';
  if (status === 'warning')
    return 'border-amber-300 bg-amber-50/60 text-amber-950';
  return 'border-slate-200 bg-slate-50/60 text-slate-900';
}

function formatDatetimeDisplay(raw: string): string {
  if (!raw) return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function displayText(val: string | undefined | null, fallback = '-'): string {
  if (!val || !val.trim()) return fallback;
  return val;
}

const FieldRow: React.FC<{
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}> = ({ label, value, mono = false }) => (
  <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-4">
    <span className="text-xs text-slate-500 shrink-0 sm:w-48">{label}</span>
    <span
      className={`text-xs text-slate-900 sm:text-right break-words whitespace-pre-wrap ${
        mono ? 'font-mono tabular-nums' : 'font-medium'
      }`}
    >
      {value}
    </span>
  </div>
);

export const TriageRecordDetailView: React.FC<TriageRecordDetailViewProps> = ({
  record,
  onBack,
  onEdit,
  onDuplicate,
  onShare,
  onLock,
  onDelete,
}) => {
  const [confirmAction, setConfirmAction] = useState<'lock' | 'delete' | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  // Interactive WHO growth chart metric state for pediatric records
  const [metric, setMetric] = useState<GrowthMetric>('weight');
  const [chartWindow, setChartWindow] = useState<'0_60' | '0_216'>(
    record.ageMonths <= 60 ? '0_60' : '0_216'
  );

  const isLocked = record.recordState === 'locked';
  const evaluation = useMemo(
    () => evaluateTriageRecommendation(record),
    [record]
  );

  const levelSpec =
    TRIAGE_LEVELS.find((l) => l.id === record.triageLevel) || TRIAGE_LEVELS[3];
  const recommendedSpec =
    TRIAGE_LEVELS.find((l) => l.id === record.recommendedLevel) ||
    TRIAGE_LEVELS[3];
  const ageSpec =
    AGE_GROUPS.find((a) => a.id === record.ageGroup) || AGE_GROUPS[3];
  const modeSpec =
    ASSESSMENT_MODES.find((m) => m.id === record.assessmentMode) ||
    ASSESSMENT_MODES[1];
  const caseSpec =
    CASE_CATEGORIES.find((c) => c.id === record.caseCategory) ||
    CASE_CATEGORIES[6];

  const showPediatricModule = record.assessmentMode === 'pediatri_0_18';
  const showObstetricModule =
    record.assessmentMode === 'kebidanan' || record.caseCategory === 'obgyn';
  const showRedObservationModule =
    record.triageLevel === 'merah' ||
    (record.redObservation?.entries?.length ?? 0) > 0;
  const redObs = record.redObservation;

  const gcsTotal = record.gcsE + record.gcsV + record.gcsM;

  // Pediatric IAP computation for full read-only chart + calculations
  const weightKg = parsePositiveNum(record.weightKg);
  const heightCm = parsePositiveNum(record.heightCm);
  const tempC = parsePositiveNum(record.vitals.temperature);

  const pedCalc = useMemo(() => {
    if (!showPediatricModule) return null;
    return calculatePediatricIap({
      ageMonths: record.ageMonths,
      gender: record.patientGender,
      weightKg,
      heightCm,
      temperatureC: tempC,
    });
  }, [
    showPediatricModule,
    record.ageMonths,
    record.patientGender,
    weightKg,
    heightCm,
    tempC,
  ]);

  const effectiveWindow = record.ageMonths > 60 ? '0_216' : chartWindow;
  const maxMonth = effectiveWindow === '0_60' ? 60 : 216;

  const series = useMemo(() => {
    if (!showPediatricModule) return [];
    return getLmsSeries(metric, record.patientGender).filter(
      (p) => p.month <= maxMonth
    );
  }, [showPediatricModule, metric, record.patientGender, maxMonth]);

  const patientYValue = useMemo(() => {
    if (!pedCalc) return null;
    if (metric === 'weight') return weightKg;
    if (metric === 'height') return heightCm;
    return pedCalc.bmi;
  }, [pedCalc, metric, weightKg, heightCm]);

  const svgW = 620;
  const svgH = 250;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yBounds = useMemo(() => {
    if (series.length === 0) return { minY: 0, maxY: 10 };
    const vals: number[] = [];
    for (const pt of series) {
      vals.push(valueAtZScore(-3, pt));
      vals.push(valueAtZScore(2.5, pt));
    }
    if (patientYValue !== null) {
      vals.push(patientYValue);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const minY = Math.max(0, Math.floor(rawMin * 0.9));
    const maxY = Math.ceil(rawMax * 1.06);
    return { minY, maxY: maxY > minY ? maxY : minY + 10 };
  }, [series, patientYValue]);

  const toX = (month: number) =>
    padL + (Math.max(0, Math.min(maxMonth, month)) / maxMonth) * plotW;

  const toY = (val: number) =>
    padT +
    plotH -
    ((val - yBounds.minY) / (yBounds.maxY - yBounds.minY || 1)) * plotH;

  const buildCurvePath = (z: number) =>
    series
      .map((pt, idx) => {
        const x = toX(pt.month).toFixed(1);
        const y = toY(valueAtZScore(z, pt)).toFixed(1);
        return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ');

  const xTicks =
    maxMonth === 60
      ? [0, 12, 24, 36, 48, 60]
      : [0, 24, 60, 96, 144, 180, 216];

  const yTickCount = 5;
  const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => {
    const val =
      yBounds.minY + ((yBounds.maxY - yBounds.minY) * i) / yTickCount;
    return Math.round(val * 10) / 10;
  });

  const metricUnit =
    metric === 'weight' ? 'kg' : metric === 'height' ? 'cm' : 'kg/m²';
  const metricTitle =
    metric === 'weight'
      ? 'Berat Badan / Umur (BB/U)'
      : metric === 'height'
      ? 'Tinggi atau Panjang Badan / Umur (TB/U)'
      : 'IMT / Umur (IMT/U)';

  const ob = record.obstetricData;
  const djjNum = Number(ob.fetalHeartRate);
  const djjAbnormal =
    ob.fetalHeartRate.trim() !== '' &&
    Number.isFinite(djjNum) &&
    (djjNum < 110 || djjNum > 160);

  const handleConfirmExecute = async () => {
    if (!confirmAction) return;
    setBusy(true);
    try {
      if (confirmAction === 'lock') {
        await onLock(record.id);
      } else {
        await onDelete(record.id);
      }
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Priority Summary Banner */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="no-print px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Data Triase</span>
          </button>

          {!record.decryptionError && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isLocked}
                onClick={() => onEdit(record)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isLocked ? 'Terkunci' : 'Edit Formulir'}</span>
              </button>

              <button
                type="button"
                onClick={() => onShare(record, 'whatsapp')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Share WA</span>
              </button>

              <button
                type="button"
                onClick={() => onShare(record, 'pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PDF / Doc</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak</span>
              </button>

              <button
                type="button"
                onClick={() => onDuplicate(record)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                <span>Duplikasi</span>
              </button>

              {!isLocked && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction(confirmAction === 'lock' ? null : 'lock')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Kunci</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setConfirmAction(confirmAction === 'delete' ? null : 'delete')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-200 rounded-lg hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          )}
        </div>

        {confirmAction && (
          <div className="px-5 py-3 bg-red-50/70 border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-red-900">
              {confirmAction === 'delete'
                ? 'Hapus permanen rekam pengkajian triase pasien ini?'
                : 'Kunci permanen rekam ini? Setelah dikunci, data tidak dapat diubah lagi.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1 bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmExecute}
                className={`px-3 py-1 text-white rounded-md ${
                  confirmAction === 'delete'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {busy
                  ? 'Memproses...'
                  : confirmAction === 'delete'
                  ? 'Ya, Hapus Permanen'
                  : 'Ya, Kunci Rekam'}
              </button>
            </div>
          </div>
        )}

        {/* Official Hospital Letterhead Banner */}
        <div className="px-5 py-3 bg-white border-b-2 border-teal-700">
          <img
            src={LETTERHEAD_IMAGE_PATH}
            alt="Kop Resmi Kemenkes RSP Goenawan Partowidigdo Cisarua Bogor"
            className="w-full max-w-3xl h-auto mx-auto object-contain"
          />
        </div>

        <div className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-1 text-xs font-bold rounded ${levelSpec.badgeBg} ${levelSpec.badgeText}`}
              >
                {levelSpec.label}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                Target Respon: {levelSpec.responseTarget}
              </span>
              {isLocked ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-800 rounded">
                  <Lock className="w-3 h-3" />
                  <span>Terkunci Permanen</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-800 rounded">
                  Aktif / Dapat Diedit
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {record.patientName}
            </h1>
            <p className="text-xs text-slate-600">
              No. RM:{' '}
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {displayText(record.mrn, 'Belum Tercatat')}
              </span>{' '}
              · {record.patientGender} · {modeSpec.label} · {ageSpec.label} (
              {displayText(record.ageDisplay, `${record.ageYears} tahun`)})
            </p>
          </div>

          <div className="text-xs text-slate-600 md:text-right space-y-1 font-mono tabular-nums shrink-0">
            <div>
              Zona:{' '}
              <span className="font-sans font-semibold text-slate-900">
                {displayText(record.placementZone)}
              </span>
            </div>
            <div>
              Masuk IGD: {formatDatetimeDisplay(record.arrivalTime)}
            </div>
            <div>
              Diperbarui:{' '}
              {new Date(record.updatedAtMs).toLocaleString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          </div>
        </div>
      </section>

      {record.decryptionError ? (
        <section className="bg-red-50 border border-red-200 rounded-xl p-5 text-sm text-red-900">
          {record.chiefComplaint}
        </section>
      ) : (
        <>
          {/* Section 01 & 02: Identity + Anamnesis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* 01. Identitas & Antropometri Dasar */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  01. Identitas, Antropometri & Kedatangan
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                <FieldRow label="Nama Lengkap Pasien" value={record.patientName} />
                <FieldRow
                  label="Nomor Rekam Medis"
                  value={displayText(record.mrn)}
                  mono
                />
                <FieldRow label="Jenis Kelamin" value={record.patientGender} />
                <FieldRow label="Kelompok Pengkajian" value={modeSpec.label} />
                <FieldRow
                  label="Kategori & Usia"
                  value={`${ageSpec.label} (${ageSpec.rangeText}) · ${displayText(
                    record.ageDisplay,
                    `${record.ageYears} thn`
                  )}`}
                />
                <FieldRow
                  label="Berat Badan"
                  value={record.weightKg ? `${record.weightKg} kg` : '-'}
                  mono
                />
                <FieldRow
                  label="Tinggi / Panjang Badan"
                  value={record.heightCm ? `${record.heightCm} cm` : '-'}
                  mono
                />
                {record.headCircumferenceCm && (
                  <FieldRow
                    label="Lingkar Kepala"
                    value={`${record.headCircumferenceCm} cm`}
                    mono
                  />
                )}
                <FieldRow
                  label="Cara Kedatangan"
                  value={displayText(record.arrivalMode)}
                />
                <FieldRow
                  label="Waktu Tiba di IGD"
                  value={formatDatetimeDisplay(record.arrivalTime)}
                  mono
                />
                <FieldRow
                  label="Nama Faskes / RS"
                  value={displayText(record.facilityName)}
                />
              </div>
            </section>

            {/* 02. Anamnesis & Fokus Kasus */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  02. Anamnesis & Fokus Kasus Klinis
                </h2>
                <span className="text-xs font-medium text-teal-800">
                  {caseSpec.label}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                <FieldRow label="Kategori Kasus" value={caseSpec.label} />
                <FieldRow
                  label="Sub-Kasus / Diagnosa Awal"
                  value={displayText(record.caseSubType)}
                />
                <FieldRow
                  label="Keluhan Utama"
                  value={displayText(record.chiefComplaint)}
                />
                <FieldRow
                  label="Riwayat Penyakit Sekarang"
                  value={displayText(record.historyPresentIllness)}
                />
                <FieldRow
                  label={caseSpec.fieldLabels.mechanismOrOnset}
                  value={displayText(record.caseSpecific.mechanismOrOnset)}
                />
                <FieldRow
                  label={caseSpec.fieldLabels.clinicalSigns}
                  value={displayText(record.caseSpecific.clinicalSigns)}
                />
                <FieldRow
                  label={caseSpec.fieldLabels.immobilizationOrSupport}
                  value={displayText(
                    record.caseSpecific.immobilizationOrSupport
                  )}
                />
                {record.caseSpecific.obstetricInfo && (
                  <FieldRow
                    label="Info Obstetri Tambahan"
                    value={record.caseSpecific.obstetricInfo}
                  />
                )}
                <FieldRow
                  label="Riwayat Alergi"
                  value={displayText(record.allergies, 'Tidak ada tercatat')}
                />
                <FieldRow
                  label="Riwayat Penyakit Dahulu"
                  value={displayText(
                    record.pastMedicalHistory,
                    'Tidak ada tercatat'
                  )}
                />
                <FieldRow
                  label="Obat yang Dikonsumsi"
                  value={displayText(record.medications, 'Tidak ada tercatat')}
                />
                <FieldRow
                  label="Makan / Minum Terakhir"
                  value={displayText(record.lastMeal)}
                />
              </div>
            </section>
          </div>

          {/* Section 03: ABCDE & Vital Signs */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                03. Pengkajian Primer (ABCDE), Kesadaran & Tanda Vital
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                Rujukan Vital {ageSpec.label} · Skala Nyeri:{' '}
                {ageSpec.painScaleName}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              {/* ABCDE Table */}
              <div className="lg:col-span-6 divide-y divide-slate-100">
                <FieldRow label="A · Jalan Napas (Airway)" value={record.airway} />
                <FieldRow
                  label="B · Pernapasan (Breathing)"
                  value={record.breathing}
                />
                <FieldRow
                  label="C · Sirkulasi (Circulation)"
                  value={record.circulation}
                />
                <FieldRow
                  label="D · Kesadaran (AVPU & GCS)"
                  value={`AVPU: ${record.disabilityAvpu} · GCS ${gcsTotal} (E${record.gcsE} V${record.gcsV} M${record.gcsM})`}
                  mono
                />
                <FieldRow
                  label="Status Pupil"
                  value={displayText(record.pupilStatus)}
                />
                <FieldRow
                  label="E · Eksposur & Temuan Fisik"
                  value={displayText(record.exposureNotes)}
                />
              </div>

              {/* Vital Signs Grid */}
              <div className="lg:col-span-6 p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Pengukuran Tanda Vital
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div
                    className={`border rounded-lg p-3 ${vitalCardBorder(
                      evaluation.vitalStatuses.bpSystolic
                    )}`}
                  >
                    <p className="text-[11px] text-slate-500">Tekanan Darah</p>
                    <p className="text-sm font-mono font-semibold tabular-nums mt-0.5">
                      {record.vitals.bpSystolic || '-'}/
                      {record.vitals.bpDiastolic || '-'} mmHg
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Ref: {ageSpec.vitalsRef.sbpLabel}
                    </p>
                  </div>

                  <div
                    className={`border rounded-lg p-3 ${vitalCardBorder(
                      evaluation.vitalStatuses.heartRate
                    )}`}
                  >
                    <p className="text-[11px] text-slate-500">Nadi (HR)</p>
                    <p className="text-sm font-mono font-semibold tabular-nums mt-0.5">
                      {record.vitals.heartRate || '-'} x/mnt
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Ref: {ageSpec.vitalsRef.hrLabel}
                    </p>
                  </div>

                  <div
                    className={`border rounded-lg p-3 ${vitalCardBorder(
                      evaluation.vitalStatuses.respiratoryRate
                    )}`}
                  >
                    <p className="text-[11px] text-slate-500">
                      Frekuensi Napas (RR)
                    </p>
                    <p className="text-sm font-mono font-semibold tabular-nums mt-0.5">
                      {record.vitals.respiratoryRate || '-'} x/mnt
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Ref: {ageSpec.vitalsRef.rrLabel}
                    </p>
                  </div>

                  <div
                    className={`border rounded-lg p-3 ${vitalCardBorder(
                      evaluation.vitalStatuses.spo2
                    )}`}
                  >
                    <p className="text-[11px] text-slate-500">Saturasi (SpO2)</p>
                    <p className="text-sm font-mono font-semibold tabular-nums mt-0.5">
                      {record.vitals.spo2 || '-'}%
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Ref: ≥ {ageSpec.vitalsRef.spo2Min}%
                    </p>
                  </div>

                  <div
                    className={`border rounded-lg p-3 ${vitalCardBorder(
                      evaluation.vitalStatuses.temperature
                    )}`}
                  >
                    <p className="text-[11px] text-slate-500">Suhu Tubuh</p>
                    <p className="text-sm font-mono font-semibold tabular-nums mt-0.5">
                      {record.vitals.temperature || '-'} °C
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Ref: {ageSpec.vitalsRef.tempLabel}
                    </p>
                  </div>

                  <div className="border border-slate-200 bg-slate-50/60 rounded-lg p-3">
                    <p className="text-[11px] text-slate-500">GDS & Nyeri</p>
                    <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                      {record.vitals.bloodGlucose
                        ? `${record.vitals.bloodGlucose} mg/dL`
                        : '-'}
                    </p>
                    <p className="text-[10px] font-mono text-slate-600 mt-0.5">
                      Skor Nyeri: {record.vitals.painScore || '0'}/10
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 04 (Conditional): Pediatric 0-18 IAP & WHO Chart */}
          {showPediatricModule && pedCalc && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    04. Pengkajian Anak & Remaja (0–18 Tahun): Perhitungan IAP & Grafik WHO
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {pedCalc.referenceStandard} · Usia:{' '}
                    {Math.floor(record.ageMonths / 12)} thn{' '}
                    {record.ageMonths % 12} bln ({record.ageMonths} bulan)
                  </p>
                </div>
                <span className="text-xs font-medium text-teal-800">
                  {pedCalc.nutritionStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  <div className="px-3.5 py-2.5 bg-slate-50 font-semibold text-slate-900">
                    Hasil Antropometri & Dosis Cairan / Resusitasi IAP
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-600">Z-Score BB/U</span>
                    <span
                      className={`font-mono tabular-nums ${zValueClass(
                        pedCalc.zWeightForAge
                      )}`}
                    >
                      {formatZ(pedCalc.zWeightForAge)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-600">Z-Score TB atau PB/U</span>
                    <span
                      className={`font-mono tabular-nums ${zValueClass(
                        pedCalc.zHeightForAge
                      )}`}
                    >
                      {formatZ(pedCalc.zHeightForAge)} ({pedCalc.heightStatus})
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-600">IMT & Z-Score IMT/U</span>
                    <span
                      className={`font-mono tabular-nums ${zValueClass(
                        pedCalc.zBmiForAge
                      )}`}
                    >
                      {pedCalc.bmi !== null ? `${pedCalc.bmi} kg/m²` : '-'} ·{' '}
                      {formatZ(pedCalc.zBmiForAge)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-600">Berat Badan Ideal</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {pedCalc.idealWeightKg} kg
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-600">
                      Cairan Rumatan (Holliday-Segar)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-teal-800">
                      {pedCalc.fluidMaintenanceMlDay !== null
                        ? `${pedCalc.fluidMaintenanceMlDay} ml/24j (${Math.round(
                            pedCalc.fluidMaintenanceMlDay / 24
                          )} ml/jam)`
                        : '-'}
                    </span>
                  </div>
                  {pedCalc.fluidFeverAdjustedMlDay !== null &&
                    pedCalc.fluidFeverAdjustedMlDay !==
                      pedCalc.fluidMaintenanceMlDay && (
                      <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-amber-50/60">
                        <span className="text-amber-900">
                          Koreksi Cairan Demam (Suhu {tempC}°C)
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-amber-900">
                          {pedCalc.fluidFeverAdjustedMlDay} ml/24j
                        </span>
                      </div>
                    )}
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-600">
                      Bolus Resusitasi (10–20 ml/kg)
                    </span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {pedCalc.bolus10Ml !== null && pedCalc.bolus20Ml !== null
                        ? `${pedCalc.bolus10Ml} – ${pedCalc.bolus20Ml} ml`
                        : '-'}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-600">
                      BSA Mosteller & Estimasi ETT
                    </span>
                    <span className="font-mono tabular-nums text-slate-900">
                      BSA {pedCalc.bsaMosteller ?? '-'} m² · ETT{' '}
                      {pedCalc.ettUncuffedMm} mm (Cuff {pedCalc.ettCuffedMm})
                    </span>
                  </div>
                  {record.pediatricIap.iapNotes && (
                    <div className="px-3.5 py-2.5 space-y-0.5 bg-slate-50/50">
                      <span className="block text-[11px] text-slate-500">
                        Catatan Khusus Pediatri / IAP
                      </span>
                      <span className="block text-slate-900">
                        {record.pediatricIap.iapNotes}
                      </span>
                    </div>
                  )}
                </div>

                {/* Read-only WHO Growth Curve SVG */}
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                      {(
                        [
                          { id: 'weight', label: 'BB/U' },
                          { id: 'height', label: 'TB/U' },
                          { id: 'bmi', label: 'IMT/U' },
                        ] as { id: GrowthMetric; label: string }[]
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setMetric(tab.id)}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                            metric === tab.id
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {record.ageMonths <= 60 && (
                      <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setChartWindow('0_60')}
                          className={`px-2 py-1 text-[11px] font-medium rounded-md ${
                            effectiveWindow === '0_60'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600'
                          }`}
                        >
                          0–5 Thn
                        </button>
                        <button
                          type="button"
                          onClick={() => setChartWindow('0_216')}
                          className={`px-2 py-1 text-[11px] font-medium rounded-md ${
                            effectiveWindow === '0_216'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600'
                          }`}
                        >
                          0–18 Thn
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] font-medium text-slate-700">
                    Kurva {metricTitle} ({record.patientGender})
                  </div>

                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full h-auto min-w-[340px]"
                      role="img"
                      aria-label={`Grafik Pertumbuhan ${metricTitle}`}
                    >
                      {yTicks.map((val, idx) => {
                        const y = toY(val);
                        return (
                          <g key={`y-${idx}`}>
                            <line
                              x1={padL}
                              y1={y}
                              x2={svgW - padR}
                              y2={y}
                              stroke="#E2E8F0"
                              strokeWidth="1"
                            />
                            <text
                              x={padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              fontSize="9.5"
                              fill="#64748B"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {xTicks.map((mo) => {
                        const x = toX(mo);
                        return (
                          <g key={`x-${mo}`}>
                            <line
                              x1={x}
                              y1={padT}
                              x2={x}
                              y2={svgH - padB}
                              stroke="#F1F5F9"
                              strokeWidth="1"
                            />
                            <text
                              x={x}
                              y={svgH - padB + 14}
                              textAnchor="middle"
                              fontSize="9.5"
                              fill="#64748B"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {maxMonth === 60
                                ? `${mo}b`
                                : `${Math.round(mo / 12)}t`}
                            </text>
                          </g>
                        );
                      })}

                      <line
                        x1={padL}
                        y1={padT}
                        x2={padL}
                        y2={svgH - padB}
                        stroke="#94A3B8"
                        strokeWidth="1"
                      />
                      <line
                        x1={padL}
                        y1={svgH - padB}
                        x2={svgW - padR}
                        y2={svgH - padB}
                        stroke="#94A3B8"
                        strokeWidth="1"
                      />

                      <path
                        d={buildCurvePath(2)}
                        fill="none"
                        stroke="#D97706"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                      />
                      <path
                        d={buildCurvePath(0)}
                        fill="none"
                        stroke="#16A34A"
                        strokeWidth="2"
                      />
                      <path
                        d={buildCurvePath(-2)}
                        fill="none"
                        stroke="#D97706"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                      />
                      <path
                        d={buildCurvePath(-3)}
                        fill="none"
                        stroke="#DC2626"
                        strokeWidth="1.5"
                        strokeDasharray="2 2"
                      />

                      {patientYValue !== null && (
                        <g>
                          <line
                            x1={toX(record.ageMonths)}
                            y1={padT}
                            x2={toX(record.ageMonths)}
                            y2={svgH - padB}
                            stroke="#0F766E"
                            strokeWidth="1"
                            strokeDasharray="3 3"
                            opacity="0.55"
                          />
                          <circle
                            cx={toX(record.ageMonths)}
                            cy={toY(patientYValue)}
                            r="5"
                            fill="#0F766E"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <text
                            x={Math.min(
                              svgW - 70,
                              toX(record.ageMonths) + 8
                            )}
                            y={Math.max(
                              padT + 12,
                              toY(patientYValue) - 6
                            )}
                            fontSize="10"
                            fontWeight="600"
                            fill="#0F172A"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {patientYValue} {metricUnit}
                          </text>
                        </g>
                      )}
                    </svg>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-emerald-600 inline-block" />{' '}
                      Median (0 SD)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-amber-600 inline-block" />{' '}
                      +2 / -2 SD
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-red-600 inline-block" /> -3
                      SD
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-teal-700 inline-block" />{' '}
                      Posisi Pasien
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Section 05 (Conditional): Kebidanan / PONEK */}
          {showObstetricModule && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  05. Pengkajian Khusus Kebidanan & Maternal (PONEK)
                </h2>
                <span className="text-xs font-mono tabular-nums text-teal-800">
                  G{ob.gravida || '-'} P{ob.para || '-'} A{ob.abortus || '-'}
                  {ob.gestationalWeeks ? ` · UK ${ob.gestationalWeeks}` : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                <div className="divide-y divide-slate-100">
                  <FieldRow
                    label="Status Obstetri (GPA)"
                    value={`G${ob.gravida || '-'} P${ob.para || '-'} A${
                      ob.abortus || '-'
                    }`}
                    mono
                  />
                  <FieldRow
                    label="HPHT & Usia Kehamilan"
                    value={`${displayText(ob.hpht)} · UK ${displayText(
                      ob.gestationalWeeks
                    )}`}
                    mono
                  />
                  <FieldRow
                    label="Denyut Jantung Janin (DJJ)"
                    value={
                      <span
                        className={
                          djjAbnormal
                            ? 'text-red-700 font-semibold'
                            : 'text-slate-900'
                        }
                      >
                        {ob.fetalHeartRate
                          ? `${ob.fetalHeartRate} dpm${
                              djjAbnormal ? ' (Abnormal)' : ''
                            }`
                          : '-'}
                      </span>
                    }
                    mono
                  />
                  <FieldRow
                    label="Tinggi Fundus Uteri (TFU)"
                    value={ob.tfuCm ? `${ob.tfuCm} cm` : '-'}
                    mono
                  />
                  <FieldRow
                    label="Presentasi Janin"
                    value={displayText(ob.fetalPresentation)}
                  />
                </div>

                <div className="divide-y divide-slate-100">
                  <FieldRow
                    label="Kontraksi / His"
                    value={displayText(ob.contractions)}
                  />
                  <FieldRow
                    label="Perdarahan Pervaginam"
                    value={displayText(ob.bleeding)}
                  />
                  <FieldRow
                    label="Air Ketuban"
                    value={displayText(ob.amnioticFluid)}
                  />
                  <FieldRow
                    label="Pembukaan Serviks (VT)"
                    value={displayText(ob.cervixDilation)}
                  />
                  <FieldRow
                    label="Tanda Bahaya Maternal"
                    value={
                      ob.dangerSigns.length > 0
                        ? ob.dangerSigns.join(', ')
                        : 'Tidak ada tanda bahaya tercatat'
                    }
                  />
                  {ob.maternalNotes && (
                    <FieldRow
                      label="Catatan Obstetri / PONEK"
                      value={ob.maternalNotes}
                    />
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Section 06: Triage Decision, Interventions & Clinician Sign-off */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                {showPediatricModule || showObstetricModule ? '06.' : '04.'}{' '}
                Keputusan Triase Akhir, Tindakan Awal & Petugas Pengkaji
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              <div className="divide-y divide-slate-100">
                <FieldRow
                  label="Keputusan Prioritas Akhir"
                  value={levelSpec.label}
                />
                <FieldRow
                  label="Rekomendasi Kalkulasi Klinis"
                  value={recommendedSpec.label}
                />
                <FieldRow
                  label="Faktor Penentu Klinis"
                  value={evaluation.reasons.join(' · ')}
                />
                {record.overrideReason && (
                  <FieldRow
                    label="Alasan Penyesuaian Prioritas"
                    value={record.overrideReason}
                  />
                )}
                <FieldRow
                  label="Zona Penempatan IGD"
                  value={displayText(record.placementZone)}
                />
              </div>

              <div className="divide-y divide-slate-100">
                <FieldRow
                  label="Tindakan Awal IGD"
                  value={
                    record.interventions.length > 0
                      ? record.interventions.join(', ')
                      : 'Belum ada tindakan tercentang'
                  }
                />
                <FieldRow
                  label="Catatan Tindakan / Terapi"
                  value={displayText(record.interventionNotes)}
                />
                <FieldRow
                  label="Petugas Pengkaji"
                  value={`${displayText(record.clinicianName)} (${displayText(
                    record.clinicianRole
                  )})`}
                />
                <FieldRow
                  label="Shift Dinas"
                  value={displayText(record.shift)}
                />
                <FieldRow
                  label="Waktu Simpan Pertama"
                  value={new Date(record.createdAtMs).toLocaleString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  mono
                />
              </div>
            </div>
          </section>

          {/* Conditional Red Triage Observation Sheet */}
          {showRedObservationModule && redObs && (
            <section className="bg-white border-2 border-red-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-red-50/70 border-b border-red-200 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-red-950">
                  Lembar Observasi Triase Merah (Ruang Resusitasi & Pemantauan Serial)
                </h2>
                <span className="text-xs font-mono tabular-nums font-medium text-red-800">
                  {redObs.entries.length} Catatan Observasi · {redObs.monitoringInterval}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
                <div className="divide-y divide-slate-100">
                  <FieldRow
                    label="Interval Pemantauan"
                    value={displayText(redObs.monitoringInterval)}
                  />
                  <FieldRow
                    label="Dukungan Jalan Napas & O2"
                    value={displayText(redObs.airwaySupport)}
                  />
                  <FieldRow
                    label="Akses Vaskular / Infus"
                    value={displayText(redObs.ivAccess)}
                  />
                </div>
                <div className="divide-y divide-slate-100">
                  <FieldRow
                    label="DPJP / Tim Resusitasi"
                    value={displayText(redObs.resuscitationTeam)}
                  />
                  <FieldRow
                    label="Rencana Disposisi"
                    value={displayText(redObs.dispositionTarget)}
                  />
                </div>
              </div>

              {redObs.entries.length === 0 ? (
                <div className="p-5 text-xs text-slate-500 text-center">
                  Belum ada catatan observasi serial yang ditambahkan pada
                  lembar Triase Merah ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          Jam
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          Kesadaran / GCS
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          TD (mmHg)
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          Nadi
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          RR
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          SpO2
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          Suhu
                        </th>
                        <th className="px-3 py-2.5 font-semibold">
                          Pupil & Perfusi
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          Urine
                        </th>
                        <th className="px-3 py-2.5 font-semibold">
                          Terapi / Tindakan Resusitasi
                        </th>
                        <th className="px-3 py-2.5 font-semibold">
                          Respon / Catatan
                        </th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          Petugas
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {redObs.entries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-mono tabular-nums font-semibold text-red-800 whitespace-nowrap">
                            {displayText(entry.observedAt)}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {displayText(entry.consciousnessGcs)}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {displayText(entry.bp)}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {entry.hr ? `${entry.hr} x/m` : '-'}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {entry.rr ? `${entry.rr} x/m` : '-'}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {entry.spo2 ? `${entry.spo2}%` : '-'}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {entry.temp ? `${entry.temp}°C` : '-'}
                          </td>
                          <td className="px-3 py-2 min-w-[140px]">
                            {displayText(entry.pupilAndPerfusion)}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {entry.urineOutputMl
                              ? `${entry.urineOutputMl} ml`
                              : '-'}
                          </td>
                          <td className="px-3 py-2 min-w-[180px]">
                            {displayText(entry.therapyGiven)}
                          </td>
                          <td className="px-3 py-2 min-w-[160px]">
                            {displayText(entry.notes)}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {displayText(entry.evaluator)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};

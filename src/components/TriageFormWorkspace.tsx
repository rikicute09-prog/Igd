import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  MessageCircle,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  AGE_GROUPS,
  AIRWAY_OPTIONS,
  ASSESSMENT_MODES,
  BREATHING_OPTIONS,
  CIRCULATION_OPTIONS,
  deriveAgeGroupFromMonths,
  INTERVENTION_OPTIONS,
  PLACEMENT_ZONES,
  TRIAGE_LEVELS,
  TriageEvaluationResult,
  VitalStatus,
} from '../data/triageConfig';
import {
  AssessmentMode,
  AvpuLevel,
  FIELD_LIMITS,
  TriageFormData,
  TriageLevel,
} from '../types/triage';
import { ObstetricAssessmentPanel } from './ObstetricAssessmentPanel';
import { PediatricIapWhoPanel } from './PediatricIapWhoPanel';
import { RedTriageObservationPanel } from './RedTriageObservationPanel';

interface TriageFormWorkspaceProps {
  form: TriageFormData;
  evaluation: TriageEvaluationResult;
  isEditingSaved: boolean;
  saving: boolean;
  validationErrors: { patientName?: string; chiefComplaint?: string };
  onChange: (updater: (prev: TriageFormData) => TriageFormData) => void;
  onSave: () => void;
  onReset: () => void;
  onOpenShareModal: (tab: 'whatsapp' | 'pdf') => void;
}

function vitalInputClass(status: VitalStatus): string {
  if (status === 'critical') {
    return 'border-red-400 bg-red-50/60 text-red-900 focus:border-red-600 focus:ring-red-500/20';
  }
  if (status === 'warning') {
    return 'border-amber-400 bg-amber-50/50 text-amber-950 focus:border-amber-600 focus:ring-amber-500/20';
  }
  return 'border-slate-300 bg-white text-slate-900 focus:border-teal-700 focus:ring-teal-600/20';
}

function vitalStatusLabel(status: VitalStatus): string | null {
  if (status === 'critical') return 'Kritis';
  if (status === 'warning') return 'Waspada';
  return null;
}

export const TriageFormWorkspace: React.FC<TriageFormWorkspaceProps> = ({
  form,
  evaluation,
  isEditingSaved,
  saving,
  validationErrors,
  onChange,
  onSave,
  onReset,
  onOpenShareModal,
}) => {
  const [showOptionalModules, setShowOptionalModules] = useState(false);

  const activeAgeSpec = useMemo(
    () => AGE_GROUPS.find((a) => a.id === form.ageGroup) || AGE_GROUPS[3],
    [form.ageGroup]
  );

  const recommendedSpec = useMemo(
    () =>
      TRIAGE_LEVELS.find((l) => l.id === evaluation.recommendedLevel) ||
      TRIAGE_LEVELS[3],
    [evaluation.recommendedLevel]
  );

  const selectedLevelSpec = useMemo(
    () =>
      TRIAGE_LEVELS.find((l) => l.id === form.triageLevel) || TRIAGE_LEVELS[3],
    [form.triageLevel]
  );

  const showRedObservationModule =
    form.triageLevel === 'merah' ||
    (form.redObservation?.entries?.length ?? 0) > 0;

  const setField = <K extends keyof TriageFormData>(
    key: K,
    value: TriageFormData[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
  };

  const setVital = (
    key: keyof TriageFormData['vitals'],
    value: string
  ) => {
    onChange((prev) => ({
      ...prev,
      vitals: { ...prev.vitals, [key]: value },
    }));
  };

  const handleAgeYearsChange = (raw: string) => {
    const yrs = Math.max(0, Math.min(130, Number(raw) || 0));
    const nextMonths = Math.round(yrs * 12);
    const nextMode: AssessmentMode =
      form.assessmentMode === 'kebidanan'
        ? 'kebidanan'
        : yrs <= 18
        ? 'pediatri_0_18'
        : yrs >= 60
        ? 'geriatri'
        : 'dewasa';
    onChange((prev) => ({
      ...prev,
      ageYears: yrs,
      ageMonths: nextMonths,
      ageDisplay: raw.trim() ? `${yrs} tahun` : '',
      assessmentMode: nextMode,
      ageGroup: deriveAgeGroupFromMonths(nextMonths, nextMode),
    }));
  };

  const handleSelectMode = (mode: AssessmentMode) => {
    onChange((prev) => {
      if (mode === 'pediatri_0_18') {
        const clampedMo = Math.min(216, Math.max(0, prev.ageMonths || 12));
        return {
          ...prev,
          assessmentMode: mode,
          ageMonths: clampedMo,
          ageYears: Number((clampedMo / 12).toFixed(2)),
          ageGroup: deriveAgeGroupFromMonths(clampedMo, mode),
          caseCategory:
            prev.caseCategory === 'obgyn' ? 'pediatri' : prev.caseCategory,
        };
      }
      if (mode === 'kebidanan') {
        return {
          ...prev,
          assessmentMode: mode,
          patientGender: 'Perempuan',
          ageGroup: 'dewasa',
          caseCategory: 'obgyn',
          placementZone: 'Ruang PONEK / Kebidanan',
        };
      }
      if (mode === 'geriatri') {
        const yrs = prev.ageYears >= 60 ? prev.ageYears : 65;
        return {
          ...prev,
          assessmentMode: mode,
          ageGroup: 'geriatri',
          ageYears: yrs,
          ageMonths: yrs * 12,
        };
      }
      const yrs =
        prev.ageYears >= 19 && prev.ageYears <= 59 ? prev.ageYears : 30;
      return {
        ...prev,
        assessmentMode: 'dewasa',
        ageGroup: 'dewasa',
        ageYears: yrs,
        ageMonths: yrs * 12,
      };
    });
  };

  const handleSelectTriageLevel = (lvl: TriageLevel) => {
    const spec = TRIAGE_LEVELS.find((t) => t.id === lvl);
    onChange((prev) => ({
      ...prev,
      triageLevel: lvl,
      placementZone:
        form.assessmentMode === 'kebidanan' && lvl !== 'merah'
          ? 'Ruang PONEK / Kebidanan'
          : spec
          ? spec.defaultZone
          : prev.placementZone,
    }));
  };

  const toggleIntervention = (item: string) => {
    onChange((prev) => {
      const exists = prev.interventions.includes(item);
      const next = exists
        ? prev.interventions.filter((x) => x !== item)
        : [...prev.interventions, item].slice(0, 20);
      return { ...prev, interventions: next };
    });
  };

  return (
    <div className="space-y-4">
      {/* Compact Form Header Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>
              {isEditingSaved
                ? 'Mode Edit Data Tersimpan'
                : 'Pengkajian Triase IGD Ringkas'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{selectedLevelSpec.categoryName}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            Form Triase Pasien IGD
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Bersihkan</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenShareModal('whatsapp')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Share WA</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenShareModal('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Cetak / PDF</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? 'Menyimpan...'
                : isEditingSaved
                ? 'Simpan Perubahan'
                : 'Simpan Data'}
            </span>
          </button>
        </div>
      </section>

      {/* 1. Nama, Umur, Berat Badan, TB */}
      <section
        id="formulir-triase"
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            01. Identitas & Pengukuran Fisik
          </h2>
          <span className="text-xs text-slate-500">
            Nama, Umur, Berat Badan & Tinggi Badan
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Pasien <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.patientName}
              value={form.patientName}
              onChange={(e) => setField('patientName', e.target.value)}
              placeholder="Nama lengkap pasien"
              className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                validationErrors.patientName
                  ? 'border-red-400 bg-red-50/40 focus:ring-red-500/20'
                  : 'border-slate-300 bg-white focus:border-teal-700 focus:ring-teal-600/20'
              }`}
            />
            {validationErrors.patientName && (
              <p className="text-xs text-red-600 mt-1">
                {validationErrors.patientName}
              </p>
            )}
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Umur (Tahun)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={130}
                value={form.ageYears || ''}
                onChange={(e) => handleAgeYearsChange(e.target.value)}
                placeholder="Mis: 35"
                className="w-24 px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              <input
                type="text"
                maxLength={FIELD_LIMITS.ageDisplay}
                value={form.ageDisplay}
                onChange={(e) => setField('ageDisplay', e.target.value)}
                placeholder="Atau bln / hr"
                className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Berat Badan (kg)
            </label>
            <input
              type="text"
              inputMode="decimal"
              maxLength={FIELD_LIMITS.weightKg}
              value={form.weightKg}
              onChange={(e) => setField('weightKg', e.target.value)}
              placeholder="Mis: 60"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tinggi Badan / TB (cm)
            </label>
            <input
              type="text"
              inputMode="decimal"
              maxLength={FIELD_LIMITS.heightCm}
              value={form.heightCm}
              onChange={(e) => setField('heightCm', e.target.value)}
              placeholder="Mis: 165"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        {/* Compact Secondary Identity Row (No. RM, Jenis Kelamin, Waktu Datang) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              No. Rekam Medis (Opsional)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.mrn}
              value={form.mrn}
              onChange={(e) => setField('mrn', e.target.value)}
              placeholder="No. RM pasien"
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Jenis Kelamin
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['Laki-laki', 'Perempuan'] as const).map((jk) => (
                <button
                  key={jk}
                  type="button"
                  onClick={() => setField('patientGender', jk)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                    form.patientGender === jk
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {jk}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Waktu Datang IGD
            </label>
            <input
              type="datetime-local"
              value={form.arrivalTime}
              onChange={(e) => setField('arrivalTime', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>
      </section>

      {/* 2. TTV (Tanda-Tanda Vital) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            02. Tanda-Tanda Vital (TTV)
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Acuan: {activeAgeSpec.label} ({activeAgeSpec.rangeText})
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Tekanan Darah (mmHg)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.bpSystolic) && (
                <span className="text-[11px] font-semibold text-red-700">
                  {vitalStatusLabel(evaluation.vitalStatuses.bpSystolic)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={FIELD_LIMITS.vitalField}
                value={form.vitals.bpSystolic}
                onChange={(e) => setVital('bpSystolic', e.target.value)}
                placeholder="Sistol (120)"
                className={`w-full px-2.5 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none focus:ring-2 ${vitalInputClass(
                  evaluation.vitalStatuses.bpSystolic
                )}`}
              />
              <span className="text-slate-400 font-semibold">/</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={FIELD_LIMITS.vitalField}
                value={form.vitals.bpDiastolic}
                onChange={(e) => setVital('bpDiastolic', e.target.value)}
                placeholder="Diastol (80)"
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <p className="text-[10px] text-slate-500 font-mono mt-1">
              {activeAgeSpec.vitalsRef.sbpLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Nadi (x/mnt)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.heartRate) && (
                <span className="text-[11px] font-semibold text-amber-800">
                  {vitalStatusLabel(evaluation.vitalStatuses.heartRate)}
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={FIELD_LIMITS.vitalField}
              value={form.vitals.heartRate}
              onChange={(e) => setVital('heartRate', e.target.value)}
              placeholder="80"
              className={`w-full px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none focus:ring-2 ${vitalInputClass(
                evaluation.vitalStatuses.heartRate
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-1">
              {activeAgeSpec.vitalsRef.hrLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Napas / RR (x/mnt)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.respiratoryRate) && (
                <span className="text-[11px] font-semibold text-amber-800">
                  {vitalStatusLabel(evaluation.vitalStatuses.respiratoryRate)}
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={FIELD_LIMITS.vitalField}
              value={form.vitals.respiratoryRate}
              onChange={(e) => setVital('respiratoryRate', e.target.value)}
              placeholder="20"
              className={`w-full px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none focus:ring-2 ${vitalInputClass(
                evaluation.vitalStatuses.respiratoryRate
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-1">
              {activeAgeSpec.vitalsRef.rrLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Suhu (°C)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.temperature) && (
                <span className="text-[11px] font-semibold text-amber-800">
                  {vitalStatusLabel(evaluation.vitalStatuses.temperature)}
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="decimal"
              maxLength={FIELD_LIMITS.vitalField}
              value={form.vitals.temperature}
              onChange={(e) => setVital('temperature', e.target.value)}
              placeholder="36.5"
              className={`w-full px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none focus:ring-2 ${vitalInputClass(
                evaluation.vitalStatuses.temperature
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-1">
              {activeAgeSpec.vitalsRef.tempLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                SpO2 (%)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.spo2) && (
                <span className="text-[11px] font-semibold text-red-700">
                  {vitalStatusLabel(evaluation.vitalStatuses.spo2)}
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={FIELD_LIMITS.vitalField}
              value={form.vitals.spo2}
              onChange={(e) => setVital('spo2', e.target.value)}
              placeholder="98"
              className={`w-full px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none focus:ring-2 ${vitalInputClass(
                evaluation.vitalStatuses.spo2
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-1">
              ≥ {activeAgeSpec.vitalsRef.spo2Min}%
            </p>
          </div>
        </div>
      </section>

      {/* 3. Keluhan, Riwayat Penyakit, Alergi, Obat, Rencana Pengobatan */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            03. Keluhan, Riwayat Medis & Rencana Pengobatan
          </h2>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Keluhan Utama <span className="text-red-600">*</span>
          </label>
          <textarea
            rows={2}
            maxLength={FIELD_LIMITS.chiefComplaint}
            value={form.chiefComplaint}
            onChange={(e) => setField('chiefComplaint', e.target.value)}
            placeholder="Keluhan utama yang dirasakan pasien saat datang ke IGD..."
            className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
              validationErrors.chiefComplaint
                ? 'border-red-400 bg-red-50/40 focus:ring-red-500/20'
                : 'border-slate-300 bg-white focus:border-teal-700 focus:ring-teal-600/20'
            }`}
          />
          {validationErrors.chiefComplaint && (
            <p className="text-xs text-red-600 mt-1">
              {validationErrors.chiefComplaint}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Riwayat Penyakit
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.pastMedicalHistory}
              value={form.pastMedicalHistory}
              onChange={(e) => setField('pastMedicalHistory', e.target.value)}
              placeholder="Mis: Hipertensi, DM, Asma, atau Tidak ada"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Alergi
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.allergies}
              value={form.allergies}
              onChange={(e) => setField('allergies', e.target.value)}
              placeholder="Mis: Tidak ada / Alergi antibiotik"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Obat yang Dikonsumsi
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.medications}
              value={form.medications}
              onChange={(e) => setField('medications', e.target.value)}
              placeholder="Mis: Amlodipin 5mg / Tidak ada"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Rencana Pengobatan / Terapi
          </label>
          <textarea
            rows={3}
            maxLength={FIELD_LIMITS.interventionNotes}
            value={form.interventionNotes}
            onChange={(e) => setField('interventionNotes', e.target.value)}
            placeholder="Tuliskan rencana terapi, obat yang diberikan, cairan, pemeriksaan penunjang, atau instruksi dokter..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
          />
        </div>
      </section>

      {/* 4. Prioritas Triase & Simpan */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            04. Kategori Prioritas Triase & Petugas
          </h2>
          <span className="text-xs text-slate-500">
            Pilih P1 Merah untuk membuka Lembar Observasi Resusitasi
          </span>
        </div>

        {/* Auto recommendation bar */}
        <div
          className={`p-3 rounded-lg border ${recommendedSpec.borderClass} ${recommendedSpec.surfaceClass} flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2`}
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Rekomendasi Sistem: {recommendedSpec.label}</span>
            </div>
            <p className="text-xs opacity-90">
              {evaluation.reasons.join(' · ')}
            </p>
          </div>
          {form.triageLevel !== evaluation.recommendedLevel && (
            <button
              type="button"
              onClick={() =>
                handleSelectTriageLevel(evaluation.recommendedLevel)
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg shrink-0 whitespace-nowrap ${recommendedSpec.badgeBg} ${recommendedSpec.badgeText}`}
            >
              Terapkan P{recommendedSpec.priorityNumber}
            </button>
          )}
        </div>

        {/* 5 Priority Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {TRIAGE_LEVELS.map((lvl) => {
            const active = form.triageLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => handleSelectTriageLevel(lvl.id)}
                className={`p-2.5 text-left rounded-lg border transition-colors ${
                  active
                    ? `${lvl.badgeBg} ${lvl.badgeText} border-transparent ring-2 ring-slate-900/20`
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold">
                    P{lvl.priorityNumber} · {lvl.categoryName}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </div>
                <div
                  className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                    active ? 'opacity-95' : 'text-slate-500'
                  }`}
                >
                  {lvl.responseTarget}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Zona Penempatan
            </label>
            <select
              value={form.placementZone}
              onChange={(e) => setField('placementZone', e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              {PLACEMENT_ZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Petugas Pengkaji
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.clinicianName}
              value={form.clinicianName}
              onChange={(e) => setField('clinicianName', e.target.value)}
              placeholder="Nama Dokter / Perawat / Bidan"
              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Shift Dinas
            </label>
            <select
              value={form.shift}
              onChange={(e) => setField('shift', e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              <option value="Pagi">Pagi (07.00 – 14.00)</option>
              <option value="Siang / Sore">Siang / Sore (14.00 – 21.00)</option>
              <option value="Malam">Malam (21.00 – 07.00)</option>
            </select>
          </div>
        </div>

        {/* Footer Save & Export Buttons */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowOptionalModules((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-teal-800 transition-colors"
          >
            {showOptionalModules ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Sembunyikan Pengkajian Tambahan (ABCDE / Anak / Kebidanan)</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>+ Pengkajian Tambahan Opsional (ABCDE / Anak 0–18 Thn / Kebidanan)</span>
              </>
            )}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenShareModal('whatsapp')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Share WA</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenShareModal('pdf')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Unduh PDF / Doc</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? 'Menyimpan...'
                  : isEditingSaved
                  ? 'Simpan Perubahan'
                  : 'Simpan Data'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Conditional Red Triage Resuscitation Observation Sheet */}
      {showRedObservationModule && (
        <RedTriageObservationPanel form={form} onChange={onChange} />
      )}

      {/* Optional Advanced Assessment Modules (Collapsed by Default) */}
      {showOptionalModules && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Pengkajian Lanjutan Opsional (ABCDE, Mode & Tindakan)
              </h2>
            </div>

            {/* Mode selector */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {ASSESSMENT_MODES.map((m) => {
                const active = form.assessmentMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMode(m.id)}
                    className={`p-2.5 text-left rounded-lg border transition-colors ${
                      active
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">
                      {m.label}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 truncate ${
                        active ? 'text-teal-100' : 'text-slate-500'
                      }`}
                    >
                      {m.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* ABCDE */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Airway
                </label>
                <select
                  value={form.airway}
                  onChange={(e) => setField('airway', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {AIRWAY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Breathing
                </label>
                <select
                  value={form.breathing}
                  onChange={(e) => setField('breathing', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {BREATHING_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Circulation
                </label>
                <select
                  value={form.circulation}
                  onChange={(e) => setField('circulation', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {CIRCULATION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* AVPU & GCS */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Kesadaran (AVPU)
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {(['A', 'V', 'P', 'U'] as AvpuLevel[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setField('disabilityAvpu', id)}
                      className={`py-1.5 text-xs font-bold rounded border ${
                        form.disabilityAvpu === id
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  GCS Eye
                </label>
                <select
                  value={form.gcsE}
                  onChange={(e) => setField('gcsE', Number(e.target.value))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                >
                  {[4, 3, 2, 1].map((v) => (
                    <option key={v} value={v}>
                      E{v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  GCS Verbal
                </label>
                <select
                  value={form.gcsV}
                  onChange={(e) => setField('gcsV', Number(e.target.value))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                >
                  {[5, 4, 3, 2, 1].map((v) => (
                    <option key={v} value={v}>
                      V{v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  GCS Motor
                </label>
                <select
                  value={form.gcsM}
                  onChange={(e) => setField('gcsM', Number(e.target.value))}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                >
                  {[6, 5, 4, 3, 2, 1].map((v) => (
                    <option key={v} value={v}>
                      M{v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick intervention checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5">
              {INTERVENTION_OPTIONS.map((item) => {
                const checked = form.interventions.includes(item);
                return (
                  <label
                    key={item}
                    className={`flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-teal-50 border-teal-300 text-teal-950 font-medium'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIntervention(item)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    <span className="line-clamp-1">{item}</span>
                  </label>
                );
              })}
            </div>
          </section>

          {form.assessmentMode === 'pediatri_0_18' && (
            <PediatricIapWhoPanel form={form} onChange={onChange} />
          )}

          {(form.assessmentMode === 'kebidanan' ||
            form.caseCategory === 'obgyn') && (
            <ObstetricAssessmentPanel form={form} onChange={onChange} />
          )}
        </div>
      )}
    </div>
  );
};

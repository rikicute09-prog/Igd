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
  ARRIVAL_MODES,
  ASSESSMENT_MODES,
  BREATHING_OPTIONS,
  CASE_CATEGORIES,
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
  const [showExtendedAnamnesis, setShowExtendedAnamnesis] = useState(false);

  const activeAgeSpec = useMemo(
    () => AGE_GROUPS.find((a) => a.id === form.ageGroup) || AGE_GROUPS[3],
    [form.ageGroup]
  );

  const activeCaseSpec = useMemo(
    () =>
      CASE_CATEGORIES.find((c) => c.id === form.caseCategory) ||
      CASE_CATEGORIES[6],
    [form.caseCategory]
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

  const gcsTotal = form.gcsE + form.gcsV + form.gcsM;
  const showPediatricModule = form.assessmentMode === 'pediatri_0_18';
  const showObstetricModule =
    form.assessmentMode === 'kebidanan' || form.caseCategory === 'obgyn';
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

  const setCaseSpecific = (
    key: keyof TriageFormData['caseSpecific'],
    value: string
  ) => {
    onChange((prev) => ({
      ...prev,
      caseSpecific: { ...prev.caseSpecific, [key]: value },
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
          caseCategory: prev.caseCategory === 'obgyn' ? 'pediatri' : prev.caseCategory,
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

  const handleSelectCaseCategory = (catId: TriageFormData['caseCategory']) => {
    const spec = CASE_CATEGORIES.find((c) => c.id === catId);
    onChange((prev) => ({
      ...prev,
      caseCategory: catId,
      caseSubType: spec?.subTypes[0] || '',
      ...(catId === 'obgyn' ? { patientGender: 'Perempuan' } : {}),
    }));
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

  return (
    <div className="space-y-4">
      {/* Compact Header Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>
              {isEditingSaved
                ? 'Mode Edit Data Tersimpan'
                : 'Pengkajian Triase Baru'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeAgeSpec.label}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCaseSpec.label}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            Form Pengkajian Triase IGD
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
            <span>Unduh PDF</span>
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

      {/* 01. Identitas & Mode Pengkajian Ringkas */}
      <section
        id="formulir-triase"
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-semibold text-slate-900">
            01. Mode Pengkajian & Identitas Pasien
          </h2>
          <span className="text-xs text-slate-500">
            Pilih mode usia/kebidanan untuk membuka perhitungan khusus
          </span>
        </div>

        {/* 4 Compact Assessment Modes */}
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
                <div className="text-xs font-semibold truncate">{m.label}</div>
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

        {/* Compact Identity Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Nama Pasien <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.patientName}
              value={form.patientName}
              onChange={(e) => setField('patientName', e.target.value)}
              placeholder="Nama lengkap pasien"
              className={`w-full px-3 py-1.5 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                validationErrors.patientName
                  ? 'border-red-400 bg-red-50/40 focus:ring-red-500/20'
                  : 'border-slate-300 bg-white focus:border-teal-700 focus:ring-teal-600/20'
              }`}
            />
            {validationErrors.patientName && (
              <p className="text-[11px] text-red-600 mt-1">
                {validationErrors.patientName}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              No. RM
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.mrn}
              value={form.mrn}
              onChange={(e) => setField('mrn', e.target.value)}
              placeholder="No. Rekam Medis"
              className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Jenis Kelamin
            </label>
            <div className="grid grid-cols-2 gap-1">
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
                  {jk === 'Laki-laki' ? 'Laki-laki' : 'Perempuan'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Usia (Tahun)
            </label>
            <input
              type="number"
              min={0}
              max={130}
              value={form.ageYears || ''}
              onChange={(e) => {
                const yrs = Math.max(0, Math.min(130, Number(e.target.value) || 0));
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
                  ageDisplay: yrs > 0 ? `${yrs} tahun` : prev.ageDisplay,
                  assessmentMode: nextMode,
                  ageGroup: deriveAgeGroupFromMonths(nextMonths, nextMode),
                }));
              }}
              placeholder="0–18 / Thn"
              className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              BB (kg) / TB (cm)
            </label>
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="decimal"
                maxLength={FIELD_LIMITS.weightKg}
                value={form.weightKg}
                onChange={(e) => setField('weightKg', e.target.value)}
                placeholder="BB"
                className="w-full px-2 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              <input
                type="text"
                inputMode="decimal"
                maxLength={FIELD_LIMITS.heightCm}
                value={form.heightCm}
                onChange={(e) => setField('heightCm', e.target.value)}
                placeholder="TB"
                className="w-full px-2 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Keterangan Usia & Cara Datang
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                maxLength={FIELD_LIMITS.ageDisplay}
                value={form.ageDisplay}
                onChange={(e) => setField('ageDisplay', e.target.value)}
                placeholder="Mis: 7 hr / 8 bln / 28 thn"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              <select
                value={form.arrivalMode}
                onChange={(e) => setField('arrivalMode', e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {ARRIVAL_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Waktu Datang IGD
            </label>
            <input
              type="datetime-local"
              value={form.arrivalTime}
              onChange={(e) => setField('arrivalTime', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Nama Faskes / RS (Kop PDF & WA)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.facilityName}
              value={form.facilityName}
              onChange={(e) => setField('facilityName', e.target.value)}
              placeholder="Nama Rumah Sakit / Klinik / Puskesmas"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>
      </section>

      {/* 02. Kasus Klinis & Keluhan Utama Ringkas */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-semibold text-slate-900">
            02. Kasus Klinis & Keluhan Utama
          </h2>
          <button
            type="button"
            onClick={() => setShowExtendedAnamnesis((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:underline"
          >
            {showExtendedAnamnesis ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Sembunyikan Detail Anamnesis</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>+ Detail Anamnesis (SAMPLE & Kasus Spesifik)</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {CASE_CATEGORIES.map((cat) => {
            const active = form.caseCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCaseCategory(cat.id)}
                className={`px-2.5 py-2 text-left text-xs font-medium rounded-lg border transition-colors ${
                  active
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="line-clamp-1">{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Sub-Kasus / Diagnosa Awal
            </label>
            <select
              value={
                activeCaseSpec.subTypes.includes(form.caseSubType)
                  ? form.caseSubType
                  : ''
              }
              onChange={(e) => setField('caseSubType', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 mb-1.5"
            >
              <option value="">-- Pilih atau ketik manual --</option>
              {activeCaseSpec.subTypes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={FIELD_LIMITS.caseSubType}
              value={form.caseSubType}
              onChange={(e) => setField('caseSubType', e.target.value)}
              placeholder="Sub-kasus spesifik..."
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Keluhan Utama & Kronologi Singkat <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.chiefComplaint}
              value={form.chiefComplaint}
              onChange={(e) => setField('chiefComplaint', e.target.value)}
              placeholder="Tuliskan keluhan utama saat tiba di IGD..."
              className={`w-full px-3 py-1.5 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                validationErrors.chiefComplaint
                  ? 'border-red-400 bg-red-50/40 focus:ring-red-500/20'
                  : 'border-slate-300 bg-white focus:border-teal-700 focus:ring-teal-600/20'
              }`}
            />
            {validationErrors.chiefComplaint && (
              <p className="text-[11px] text-red-600 mt-1">
                {validationErrors.chiefComplaint}
              </p>
            )}
          </div>
        </div>

        {/* Compact Alergi / RPD quick row always accessible */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Riwayat Alergi
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.allergies}
              value={form.allergies}
              onChange={(e) => setField('allergies', e.target.value)}
              placeholder="Tidak ada / nama obat"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Riwayat Penyakit Dahulu (RPD)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.pastMedicalHistory}
              value={form.pastMedicalHistory}
              onChange={(e) => setField('pastMedicalHistory', e.target.value)}
              placeholder="HT, DM, asma, dll."
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Obat yang Dikonsumsi
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.medications}
              value={form.medications}
              onChange={(e) => setField('medications', e.target.value)}
              placeholder="Obat rutin / terakhir diminum"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        {showExtendedAnamnesis && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Riwayat Penyakit Sekarang (RPS) Lengkap
              </label>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.historyPresentIllness}
                value={form.historyPresentIllness}
                onChange={(e) =>
                  setField('historyPresentIllness', e.target.value)
                }
                placeholder="Kronologi keluhan lengkap..."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {activeCaseSpec.fieldLabels.mechanismOrOnset}
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.mechanismOrOnset}
                value={form.caseSpecific.mechanismOrOnset}
                onChange={(e) =>
                  setCaseSpecific('mechanismOrOnset', e.target.value)
                }
                placeholder={activeCaseSpec.fieldLabels.mechanismPlaceholder}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {activeCaseSpec.fieldLabels.clinicalSigns}
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.clinicalSigns}
                value={form.caseSpecific.clinicalSigns}
                onChange={(e) =>
                  setCaseSpecific('clinicalSigns', e.target.value)
                }
                placeholder={
                  activeCaseSpec.fieldLabels.clinicalSignsPlaceholder
                }
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {activeCaseSpec.fieldLabels.immobilizationOrSupport}
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.immobilizationOrSupport}
                value={form.caseSpecific.immobilizationOrSupport}
                onChange={(e) =>
                  setCaseSpecific('immobilizationOrSupport', e.target.value)
                }
                placeholder={
                  activeCaseSpec.fieldLabels.immobilizationPlaceholder
                }
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Makan / Minum Terakhir
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.lastMeal}
                value={form.lastMeal}
                onChange={(e) => setField('lastMeal', e.target.value)}
                placeholder="Jam / jenis makanan terakhir"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>
        )}
      </section>

      {/* 03. Pengkajian Primer ABCDE & Tanda Vital (Compact Combined Card) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-semibold text-slate-900">
            03. Pengkajian Primer (ABCDE) & Tanda Vital
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            Acuan Vital: {activeAgeSpec.label} ({activeAgeSpec.rangeText}) · GCS{' '}
            {gcsTotal}
          </span>
        </div>

        {/* ABC */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              A — Airway
            </label>
            <select
              value={form.airway}
              onChange={(e) => setField('airway', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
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
              B — Breathing
            </label>
            <select
              value={form.breathing}
              onChange={(e) => setField('breathing', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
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
              C — Circulation
            </label>
            <select
              value={form.circulation}
              onChange={(e) => setField('circulation', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              {CIRCULATION_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* D & E compact */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              D — AVPU
            </label>
            <div className="grid grid-cols-4 gap-1">
              {(['A', 'V', 'P', 'U'] as AvpuLevel[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setField('disabilityAvpu', id)}
                  className={`py-1.5 text-xs font-bold rounded border transition-colors ${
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

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              GCS (E · V · M) — Total {gcsTotal}/15
            </label>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={form.gcsE}
                onChange={(e) => setField('gcsE', Number(e.target.value))}
                className="px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              >
                {[4, 3, 2, 1].map((v) => (
                  <option key={v} value={v}>
                    Eye: E{v}
                  </option>
                ))}
              </select>
              <select
                value={form.gcsV}
                onChange={(e) => setField('gcsV', Number(e.target.value))}
                className="px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              >
                {[5, 4, 3, 2, 1].map((v) => (
                  <option key={v} value={v}>
                    Verbal: V{v}
                  </option>
                ))}
              </select>
              <select
                value={form.gcsM}
                onChange={(e) => setField('gcsM', Number(e.target.value))}
                className="px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              >
                {[6, 5, 4, 3, 2, 1].map((v) => (
                  <option key={v} value={v}>
                    Motor: M{v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Pupil & E — Exposure
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.exposureNotes}
              value={form.exposureNotes}
              onChange={(e) => setField('exposureNotes', e.target.value)}
              placeholder="Jejas, luka, ruam, edema..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        {/* Vital Signs Compact Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="col-span-2 sm:col-span-2 lg:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-700">
                TD (mmHg)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.bpSystolic) && (
                <span className="text-[10px] font-semibold text-red-700">
                  {vitalStatusLabel(evaluation.vitalStatuses.bpSystolic)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                maxLength={FIELD_LIMITS.vitalField}
                value={form.vitals.bpSystolic}
                onChange={(e) => setVital('bpSystolic', e.target.value)}
                placeholder="Sistol"
                className={`w-full px-2 py-1.5 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${vitalInputClass(
                  evaluation.vitalStatuses.bpSystolic
                )}`}
              />
              <span className="text-slate-400">/</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={FIELD_LIMITS.vitalField}
                value={form.vitals.bpDiastolic}
                onChange={(e) => setVital('bpDiastolic', e.target.value)}
                placeholder="Diastol"
                className="w-full px-2 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              {activeAgeSpec.vitalsRef.sbpLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-700">
                Nadi (/mnt)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.heartRate) && (
                <span className="text-[10px] font-semibold text-amber-800">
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
              placeholder="HR"
              className={`w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${vitalInputClass(
                evaluation.vitalStatuses.heartRate
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              {activeAgeSpec.vitalsRef.hrLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-700">
                RR (/mnt)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.respiratoryRate) && (
                <span className="text-[10px] font-semibold text-amber-800">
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
              placeholder="RR"
              className={`w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${vitalInputClass(
                evaluation.vitalStatuses.respiratoryRate
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              {activeAgeSpec.vitalsRef.rrLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-700">
                Suhu (°C)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.temperature) && (
                <span className="text-[10px] font-semibold text-amber-800">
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
              className={`w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${vitalInputClass(
                evaluation.vitalStatuses.temperature
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              {activeAgeSpec.vitalsRef.tempLabel}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-700">
                SpO2 (%)
              </label>
              {vitalStatusLabel(evaluation.vitalStatuses.spo2) && (
                <span className="text-[10px] font-semibold text-red-700">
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
              className={`w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${vitalInputClass(
                evaluation.vitalStatuses.spo2
              )}`}
            />
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              ≥ {activeAgeSpec.vitalsRef.spo2Min}%
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              GDS & Nyeri
            </label>
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                maxLength={FIELD_LIMITS.vitalField}
                value={form.vitals.bloodGlucose}
                onChange={(e) => setVital('bloodGlucose', e.target.value)}
                placeholder="GDS"
                className="w-full px-2 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              <select
                value={form.vitals.painScore || '0'}
                onChange={(e) => setVital('painScore', e.target.value)}
                title={activeAgeSpec.painScaleName}
                className="px-1.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              >
                {Array.from({ length: 11 }, (_, idx) => String(idx)).map(
                  (s) => (
                    <option key={s} value={s}>
                      Ny:{s}
                    </option>
                  )
                )}
              </select>
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">
              Skor Nyeri 0–10
            </p>
          </div>
        </div>
      </section>

      {/* Conditional 0-18y IAP & WHO Growth Chart */}
      {showPediatricModule && (
        <PediatricIapWhoPanel form={form} onChange={onChange} />
      )}

      {/* Conditional Obstetric Assessment Module */}
      {showObstetricModule && (
        <ObstetricAssessmentPanel form={form} onChange={onChange} />
      )}

      {/* 04 / 05. Keputusan Triase, Tindakan & Petugas */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Keputusan Triase, Tindakan Awal & Pengesahan
          </h2>
        </div>

        {/* Smart Recommendation Box */}
        <div
          className={`p-3.5 rounded-lg border ${recommendedSpec.borderClass} ${recommendedSpec.surfaceClass} flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2`}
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
        <p className="text-xs text-slate-500">{selectedLevelSpec.description}</p>

        {form.triageLevel !== evaluation.recommendedLevel && (
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Alasan Penyesuaian Kategori (Opsional)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.overrideReason}
              value={form.overrideReason}
              onChange={(e) => setField('overrideReason', e.target.value)}
              placeholder="Alasan klinis perubahan kategori..."
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Zona Penempatan
            </label>
            <select
              value={form.placementZone}
              onChange={(e) => setField('placementZone', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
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
              Catatan Tindakan / Instruksi Tambahan
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.interventionNotes}
              value={form.interventionNotes}
              onChange={(e) => setField('interventionNotes', e.target.value)}
              placeholder="Instruksi dokter jaga, lab cito, dll."
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        {/* Compact Action Checkboxes */}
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

        {/* Clinician & Save Footer */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Nama Petugas Pengkaji
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.clinicianName}
              value={form.clinicianName}
              onChange={(e) => setField('clinicianName', e.target.value)}
              placeholder="Nama Perawat / Bidan / Dokter"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Profesi / Jabatan
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.clinicianRole}
              value={form.clinicianRole}
              onChange={(e) => setField('clinicianRole', e.target.value)}
              placeholder="Perawat Triase / Bidan / Dokter"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Shift Dinas
            </label>
            <select
              value={form.shift}
              onChange={(e) => setField('shift', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              <option value="Pagi">Pagi (07.00 – 14.00)</option>
              <option value="Siang / Sore">Siang / Sore (14.00 – 21.00)</option>
              <option value="Malam">Malam (21.00 – 07.00)</option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenShareModal('whatsapp')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Kirim via WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenShareModal('pdf')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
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
                : 'Simpan ke Arsip'}
            </span>
          </button>
        </div>
      </section>

      {/* Conditional Red Triage Resuscitation Observation Sheet */}
      {showRedObservationModule && (
        <RedTriageObservationPanel form={form} onChange={onChange} />
      )}

      {/* Compact Reference Table */}
      <section
        id="panduan-prioritas"
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
      >
        <h2 className="text-sm font-semibold text-slate-900">
          Referensi Cepat Nilai Normal Tanda Vital Menurut Usia
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="py-2 pr-4 font-semibold">Kelompok Umur</th>
                <th className="py-2 pr-4 font-semibold">Nadi</th>
                <th className="py-2 pr-4 font-semibold">RR</th>
                <th className="py-2 pr-4 font-semibold">Sistolik</th>
                <th className="py-2 font-semibold">Suhu & SpO2</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-800">
              {AGE_GROUPS.map((ag) => (
                <tr key={ag.id}>
                  <td className="py-2 pr-4 font-sans font-medium text-slate-900">
                    {ag.label} ({ag.rangeText})
                  </td>
                  <td className="py-2 pr-4">{ag.vitalsRef.hrLabel}</td>
                  <td className="py-2 pr-4">{ag.vitalsRef.rrLabel}</td>
                  <td className="py-2 pr-4">{ag.vitalsRef.sbpLabel}</td>
                  <td className="py-2">
                    {ag.vitalsRef.tempLabel} · ≥{ag.vitalsRef.spo2Min}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  calculatePediatricIap,
  getLmsSeries,
  GrowthMetric,
  valueAtZScore,
} from '../data/growthReference';
import { FIELD_LIMITS, TriageFormData } from '../types/triage';

interface PediatricIapWhoPanelProps {
  form: TriageFormData;
  onChange: (updater: (prev: TriageFormData) => TriageFormData) => void;
}

function parseNum(val: string): number | null {
  if (!val || !val.trim()) return null;
  const n = Number(val.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatZ(z: number | null): string {
  if (z === null) return '-';
  return `${z > 0 ? '+' : ''}${z.toFixed(2)} SD`;
}

function zBadgeClass(z: number | null): string {
  if (z === null) return 'text-slate-600';
  if (z < -3 || z > 3) return 'text-red-700 font-semibold';
  if (z < -2 || z > 2) return 'text-amber-800 font-semibold';
  return 'text-emerald-800 font-semibold';
}

export const PediatricIapWhoPanel: React.FC<PediatricIapWhoPanelProps> = ({
  form,
  onChange,
}) => {
  const [metric, setMetric] = useState<GrowthMetric>('weight');
  const [chartWindow, setChartWindow] = useState<'0_60' | '0_216'>(
    form.ageMonths <= 60 ? '0_60' : '0_216'
  );

  const weightKg = parseNum(form.weightKg);
  const heightCm = parseNum(form.heightCm);
  const tempC = parseNum(form.vitals.temperature);

  const calc = useMemo(
    () =>
      calculatePediatricIap({
        ageMonths: form.ageMonths,
        gender: form.patientGender,
        weightKg,
        heightCm,
        temperatureC: tempC,
      }),
    [form.ageMonths, form.patientGender, weightKg, heightCm, tempC]
  );

  // Sync calculated values into form.pediatricIap without causing infinite render loops
  const syncIapToForm = (nextNotes?: string) => {
    onChange((prev) => ({
      ...prev,
      pediatricIap: {
        bmiValue: calc.bmi !== null ? String(calc.bmi) : '',
        zWeightForAge:
          calc.zWeightForAge !== null ? String(calc.zWeightForAge) : '',
        zHeightForAge:
          calc.zHeightForAge !== null ? String(calc.zHeightForAge) : '',
        zBmiForAge: calc.zBmiForAge !== null ? String(calc.zBmiForAge) : '',
        nutritionStatus: calc.nutritionStatus,
        idealWeightKg: String(calc.idealWeightKg),
        fluidMaintenanceMlDay:
          calc.fluidMaintenanceMlDay !== null
            ? `${calc.fluidMaintenanceMlDay} ml/hari`
            : '',
        iapNotes: nextNotes ?? prev.pediatricIap.iapNotes,
      },
    }));
  };

  // Chart data preparation
  const effectiveWindow =
    form.ageMonths > 60 ? '0_216' : chartWindow;
  const maxMonth = effectiveWindow === '0_60' ? 60 : 216;
  const series = useMemo(
    () =>
      getLmsSeries(metric, form.patientGender).filter(
        (p) => p.month <= maxMonth
      ),
    [metric, form.patientGender, maxMonth]
  );

  const patientYValue = useMemo(() => {
    if (metric === 'weight') return weightKg;
    if (metric === 'height') return heightCm;
    return calc.bmi;
  }, [metric, weightKg, heightCm, calc.bmi]);

  // SVG dimensions
  const svgW = 620;
  const svgH = 260;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yBounds = useMemo(() => {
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

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Pengkajian Anak & Remaja (0–18 Tahun): Perhitungan IAP & Grafik WHO
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {calc.referenceStandard} · Jenis Kelamin: {form.patientGender} ·
            Usia: {Math.floor(form.ageMonths / 12)} thn {form.ageMonths % 12}{' '}
            bln ({form.ageMonths} bulan)
          </p>
        </div>
        <span className="text-xs font-medium text-teal-800 whitespace-nowrap self-start">
          Terhitung otomatis & masuk ke PDF/WA
        </span>
      </div>

      {/* Quick Anthropometry Inputs (synced directly with main form) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Usia (Tahun)
          </label>
          <input
            type="number"
            min={0}
            max={18}
            value={Math.floor(form.ageMonths / 12)}
            onChange={(e) => {
              const yrs = Math.max(0, Math.min(18, Number(e.target.value) || 0));
              const remMo = yrs === 18 ? 0 : form.ageMonths % 12;
              const totalMo = yrs * 12 + remMo;
              onChange((prev) => ({
                ...prev,
                ageMonths: totalMo,
                ageYears: Number((totalMo / 12).toFixed(2)),
                ageDisplay: `${yrs} thn ${remMo} bln`,
                ageGroup:
                  totalMo < 1 ? 'neonatus' : totalMo <= 12 ? 'bayi' : 'anak',
              }));
            }}
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Tambahan Bulan
          </label>
          <input
            type="number"
            min={0}
            max={11}
            value={form.ageMonths % 12}
            onChange={(e) => {
              const yrs = Math.floor(form.ageMonths / 12);
              const mo = Math.max(0, Math.min(11, Number(e.target.value) || 0));
              const totalMo = Math.min(216, yrs * 12 + mo);
              onChange((prev) => ({
                ...prev,
                ageMonths: totalMo,
                ageYears: Number((totalMo / 12).toFixed(2)),
                ageDisplay:
                  yrs === 0 ? `${mo} bulan` : `${yrs} thn ${mo} bln`,
                ageGroup:
                  totalMo < 1 ? 'neonatus' : totalMo <= 12 ? 'bayi' : 'anak',
              }));
            }}
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Berat Badan (kg)
          </label>
          <input
            type="text"
            inputMode="decimal"
            maxLength={FIELD_LIMITS.weightKg}
            value={form.weightKg}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, weightKg: e.target.value }))
            }
            placeholder="Mis: 12.5"
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            PB / Tinggi Badan (cm)
          </label>
          <input
            type="text"
            inputMode="decimal"
            maxLength={FIELD_LIMITS.heightCm}
            value={form.heightCm}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, heightCm: e.target.value }))
            }
            placeholder="Mis: 88"
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Lingkar Kepala (cm)
          </label>
          <input
            type="text"
            inputMode="decimal"
            maxLength={FIELD_LIMITS.headCircumferenceCm}
            value={form.headCircumferenceCm}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                headCircumferenceCm: e.target.value,
              }))
            }
            placeholder="Opsional (<2 thn)"
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>
      </div>

      {/* Calculated IAP & WHO Output Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Perhitungan Antropometri & IAP Terbaru */}
        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
          <div className="px-3.5 py-2.5 bg-slate-50 font-semibold text-slate-900">
            Hasil Perhitungan IAP & Antropometri WHO (0–18 Tahun)
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">Z-Score BB/U</span>
            <span className={`font-mono tabular-nums ${zBadgeClass(calc.zWeightForAge)}`}>
              {formatZ(calc.zWeightForAge)}
            </span>
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">Z-Score TB atau PB/U</span>
            <span className={`font-mono tabular-nums ${zBadgeClass(calc.zHeightForAge)}`}>
              {formatZ(calc.zHeightForAge)} ({calc.heightStatus})
            </span>
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">IMT & Z-Score IMT/U</span>
            <span className={`font-mono tabular-nums ${zBadgeClass(calc.zBmiForAge)}`}>
              {calc.bmi !== null ? `${calc.bmi} kg/m²` : '-'} ·{' '}
              {formatZ(calc.zBmiForAge)}
            </span>
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">Interpretasi Status Gizi</span>
            <span className="font-semibold text-slate-900 text-right">
              {calc.nutritionStatus}
            </span>
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">Berat Badan Ideal (Median Usia)</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {calc.idealWeightKg} kg
            </span>
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">Cairan Rumatan (Holliday-Segar)</span>
            <span className="font-mono tabular-nums font-semibold text-teal-800">
              {calc.fluidMaintenanceMlDay !== null
                ? `${calc.fluidMaintenanceMlDay} ml/24j (${Math.round(
                    calc.fluidMaintenanceMlDay / 24
                  )} ml/jam)`
                : '-'}
            </span>
          </div>
          {calc.fluidFeverAdjustedMlDay !== null &&
            calc.fluidFeverAdjustedMlDay !== calc.fluidMaintenanceMlDay && (
              <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-amber-50/60">
                <span className="text-amber-900">
                  Koreksi Cairan Demam (Suhu {tempC}°C)
                </span>
                <span className="font-mono tabular-nums font-semibold text-amber-900">
                  {calc.fluidFeverAdjustedMlDay} ml/24j
                </span>
              </div>
            )}
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">Bolus Resusitasi IGD (10–20 ml/kg)</span>
            <span className="font-mono tabular-nums text-slate-900">
              {calc.bolus10Ml !== null && calc.bolus20Ml !== null
                ? `${calc.bolus10Ml} – ${calc.bolus20Ml} ml`
                : '-'}
            </span>
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-600">BSA (Mosteller) & Estimasi ETT</span>
            <span className="font-mono tabular-nums text-slate-900">
              BSA {calc.bsaMosteller ?? '-'} m² · ETT {calc.ettUncuffedMm} mm
              (Cuff {calc.ettCuffedMm})
            </span>
          </div>
        </div>

        {/* Right: Grafik Pertumbuhan WHO / IAP */}
        <div className="border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between space-y-3">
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

            {form.ageMonths <= 60 && (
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
            Kurva {metricTitle} ({form.patientGender})
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto min-w-[360px]"
              role="img"
              aria-label={`Grafik Pertumbuhan ${metricTitle}`}
            >
              {/* Grid lines */}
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
                      {maxMonth === 60 ? `${mo}b` : `${Math.round(mo / 12)}t`}
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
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

              {/* Z-score curves */}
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

              {/* Patient Plot Point */}
              {patientYValue !== null && (
                <g>
                  <line
                    x1={toX(form.ageMonths)}
                    y1={padT}
                    x2={toX(form.ageMonths)}
                    y2={svgH - padB}
                    stroke="#0F766E"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.55"
                  />
                  <circle
                    cx={toX(form.ageMonths)}
                    cy={toY(patientYValue)}
                    r="5"
                    fill="#0F766E"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <text
                    x={Math.min(svgW - 70, toX(form.ageMonths) + 8)}
                    y={Math.max(padT + 12, toY(patientYValue) - 6)}
                    fontSize="10"
                    fontWeight="600"
                    fill="#0F172A"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {patientYValue} {metricUnit}
                  </text>
                </g>
              )}

              {/* Axis Unit Label */}
              <text
                x={padL + 4}
                y={padT + 10}
                fontSize="9"
                fill="#475569"
              >
                {metricUnit}
              </text>
              <text
                x={svgW - padR}
                y={svgH - 4}
                textAnchor="end"
                fontSize="9"
                fill="#475569"
              >
                {maxMonth === 60 ? 'Usia (Bulan)' : 'Usia (Tahun)'}
              </text>
            </svg>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-600 inline-block" /> Median
              (0 SD)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-amber-600 inline-block" /> +2 / -2
              SD
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-red-600 inline-block" /> -3 SD
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-700 inline-block" />{' '}
              Posisi Pasien
            </span>
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Catatan Khusus Pediatri / Nutrisi / IAP (Opsional)
        </label>
        <input
          type="text"
          maxLength={FIELD_LIMITS.iapNotes}
          value={form.pediatricIap.iapNotes}
          onChange={(e) => {
            const val = e.target.value;
            syncIapToForm(val);
          }}
          placeholder="Catatan perkembangan, riwayat imunisasi, atau instruksi dosis obat berbasis BB..."
          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
        />
      </div>
    </section>
  );
};

import React from 'react';
import { OBSTETRIC_DANGER_SIGNS } from '../data/triageConfig';
import { FIELD_LIMITS, ObstetricData, TriageFormData } from '../types/triage';

interface ObstetricAssessmentPanelProps {
  form: TriageFormData;
  onChange: (updater: (prev: TriageFormData) => TriageFormData) => void;
}

function estimateFromHpht(hphtStr: string): {
  weeksText: string;
  eddText: string;
} | null {
  if (!hphtStr) return null;
  const hpht = new Date(hphtStr);
  if (Number.isNaN(hpht.getTime())) return null;
  const now = new Date();
  const diffDays = Math.floor(
    (now.getTime() - hpht.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0 || diffDays > 320) return null;
  const weeks = Math.floor(diffDays / 7);
  const remDays = diffDays % 7;
  const edd = new Date(hpht.getTime() + 280 * 24 * 60 * 60 * 1000);
  const eddText = edd.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return {
    weeksText: `${weeks} mg ${remDays} hr`,
    eddText,
  };
}

export const ObstetricAssessmentPanel: React.FC<
  ObstetricAssessmentPanelProps
> = ({ form, onChange }) => {
  const ob = form.obstetricData;

  const updateOb = <K extends keyof ObstetricData>(
    key: K,
    value: ObstetricData[K]
  ) => {
    onChange((prev) => ({
      ...prev,
      obstetricData: { ...prev.obstetricData, [key]: value },
    }));
  };

  const toggleDangerSign = (sign: string) => {
    onChange((prev) => {
      const exists = prev.obstetricData.dangerSigns.includes(sign);
      const next = exists
        ? prev.obstetricData.dangerSigns.filter((s) => s !== sign)
        : [...prev.obstetricData.dangerSigns, sign].slice(0, 15);
      return {
        ...prev,
        obstetricData: { ...prev.obstetricData, dangerSigns: next },
      };
    });
  };

  const hphtEstimate = estimateFromHpht(ob.hpht);
  const djjNum = Number(ob.fetalHeartRate);
  const djjAbnormal =
    ob.fetalHeartRate.trim() !== '' &&
    Number.isFinite(djjNum) &&
    (djjNum < 110 || djjNum > 160);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Pengkajian Khusus Kebidanan & Maternal (IGD / PONEK)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Penilaian terfokus status obstetri (GPA), usia kehamilan, kesejahteraan
            janin (DJJ), kontraksi, dan tanda bahaya maternal.
          </p>
        </div>
        {hphtEstimate && (
          <div className="text-xs font-mono tabular-nums text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg">
            UK: {hphtEstimate.weeksText} · HPL: {hphtEstimate.eddText}
          </div>
        )}
      </div>

      {/* GPA, HPHT, Usia Kehamilan, TFU, DJJ */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Gravida (G)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={FIELD_LIMITS.obShort}
            value={ob.gravida}
            onChange={(e) => updateOb('gravida', e.target.value)}
            placeholder="Mis: 2"
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Para (P)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={FIELD_LIMITS.obShort}
            value={ob.para}
            onChange={(e) => updateOb('para', e.target.value)}
            placeholder="Mis: 1"
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Abortus (A)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={FIELD_LIMITS.obShort}
            value={ob.abortus}
            onChange={(e) => updateOb('abortus', e.target.value)}
            placeholder="Mis: 0"
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            HPHT (Opsional)
          </label>
          <input
            type="date"
            value={ob.hpht}
            onChange={(e) => {
              const val = e.target.value;
              const est = estimateFromHpht(val);
              onChange((prev) => ({
                ...prev,
                obstetricData: {
                  ...prev.obstetricData,
                  hpht: val,
                  gestationalWeeks: est
                    ? est.weeksText
                    : prev.obstetricData.gestationalWeeks,
                },
              }));
            }}
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Usia Kehamilan
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.obMed}
            value={ob.gestationalWeeks}
            onChange={(e) => updateOb('gestationalWeeks', e.target.value)}
            placeholder="Mis: 36 minggu"
            className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-medium text-slate-700">
              DJJ (x/menit)
            </label>
            {djjAbnormal && (
              <span className="text-[10px] font-semibold text-red-700">
                Gawat Janin
              </span>
            )}
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={FIELD_LIMITS.obMed}
            value={ob.fetalHeartRate}
            onChange={(e) => updateOb('fetalHeartRate', e.target.value)}
            placeholder="110–160"
            className={`w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${
              djjAbnormal
                ? 'border-red-400 bg-red-50 text-red-900'
                : 'border-slate-300 bg-white focus:border-teal-700'
            }`}
          />
        </div>
      </div>

      {/* Pemeriksaan Obstetri */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            TFU (cm)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={FIELD_LIMITS.vitalField}
            value={ob.tfuCm}
            onChange={(e) => updateOb('tfuCm', e.target.value)}
            placeholder="Mis: 32"
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Presentasi Janin
          </label>
          <select
            value={ob.fetalPresentation}
            onChange={(e) => updateOb('fetalPresentation', e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          >
            <option value="Belum Diperiksa">Belum Diperiksa</option>
            <option value="Presentasi Kepala">Presentasi Kepala</option>
            <option value="Sungsang">Sungsang</option>
            <option value="Lintang">Lintang</option>
            <option value="Kehamilan Muda / N/A">Kehamilan Muda / N/A</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            His / Kontraksi Uterus
          </label>
          <select
            value={ob.contractions}
            onChange={(e) => updateOb('contractions', e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          >
            <option value="Tidak Ada">Tidak Ada</option>
            <option value="Jarang (< 2x / 10 menit)">
              Jarang (&lt; 2x / 10 mnt)
            </option>
            <option value="Sedang (2–3x / 10 menit)">
              Sedang (2–3x / 10 mnt)
            </option>
            <option value="Adekuat / Kuat (≥ 4x / 10 menit)">
              Adekuat (≥ 4x / 10 mnt)
            </option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Perdarahan Pervaginam
          </label>
          <select
            value={ob.bleeding}
            onChange={(e) => updateOb('bleeding', e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          >
            <option value="Tidak Ada">Tidak Ada</option>
            <option value="Spotting / Flek Ringan">Spotting / Flek Ringan</option>
            <option value="Perdarahan Sedang">Perdarahan Sedang</option>
            <option value="Perdarahan Masif / Aktif">
              Perdarahan Masif / Aktif
            </option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Ketuban & Pembukaan (VT)
          </label>
          <select
            value={ob.amnioticFluid}
            onChange={(e) => updateOb('amnioticFluid', e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 mb-1.5"
          >
            <option value="Utuh / Tidak Keluar">Ketuban Utuh</option>
            <option value="Pecah — Jernih">Pecah — Jernih</option>
            <option value="Pecah — Keruh / Mekonium">
              Pecah — Keruh / Mekonium
            </option>
            <option value="Pecah — Bercampur Darah">
              Pecah — Bercampur Darah
            </option>
          </select>
          <input
            type="text"
            maxLength={FIELD_LIMITS.obCervix}
            value={ob.cervixDilation}
            onChange={(e) => updateOb('cervixDilation', e.target.value)}
            placeholder="VT: mis. Pembukaan 4 cm / Tidak VT"
            className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>
      </div>

      {/* Tanda Bahaya Kebidanan */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-2">
          Tanda Bahaya & Kondisi Kegawatdaruratan Kebidanan
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {OBSTETRIC_DANGER_SIGNS.map((sign) => {
            const checked = ob.dangerSigns.includes(sign);
            return (
              <label
                key={sign}
                className={`flex items-center gap-2 px-2.5 py-2 text-xs rounded-lg border cursor-pointer transition-colors ${
                  checked
                    ? 'bg-red-50 border-red-300 text-red-950 font-medium'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDangerSign(sign)}
                  className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <span>{sign}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Catatan Tambahan Kebidanan / Edema / Refleks Patella / Riwayat SC
        </label>
        <input
          type="text"
          maxLength={FIELD_LIMITS.obNotes}
          value={ob.maternalNotes}
          onChange={(e) => updateOb('maternalNotes', e.target.value)}
          placeholder="Contoh: Edema tungkai (+/+), refleks patella (+/+), riwayat SC 1x..."
          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
        />
      </div>
    </section>
  );
};

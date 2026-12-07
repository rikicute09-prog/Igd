import React from 'react';
import {
  Activity,
  Clock,
  CopyPlus,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  RED_AIRWAY_SUPPORTS,
  RED_DISPOSITION_OPTIONS,
  RED_IV_ACCESS_OPTIONS,
  RED_MONITORING_INTERVALS,
} from '../data/triageConfig';
import {
  FIELD_LIMITS,
  RedObservationEntry,
  RedTriageObservation,
  TriageFormData,
} from '../types/triage';

interface RedTriageObservationPanelProps {
  form: TriageFormData;
  onChange: (updater: (prev: TriageFormData) => TriageFormData) => void;
}

function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function createEntryId(): string {
  return `obs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const RedTriageObservationPanel: React.FC<
  RedTriageObservationPanelProps
> = ({ form, onChange }) => {
  const obs = form.redObservation;

  const updateObsMeta = <K extends keyof RedTriageObservation>(
    key: K,
    value: RedTriageObservation[K]
  ) => {
    onChange((prev) => ({
      ...prev,
      redObservation: {
        ...prev.redObservation,
        [key]: value,
      },
    }));
  };

  const addObservationRow = (copyVitals: boolean) => {
    onChange((prev) => {
      const currentEntries = prev.redObservation.entries || [];
      if (currentEntries.length >= 30) return prev;

      const latest =
        currentEntries.length > 0
          ? currentEntries[currentEntries.length - 1]
          : null;

      const initialBp =
        prev.vitals.bpSystolic || prev.vitals.bpDiastolic
          ? `${prev.vitals.bpSystolic || '-'}/${prev.vitals.bpDiastolic || '-'}`
          : '';
      const gcsTotal = prev.gcsE + prev.gcsV + prev.gcsM;

      const nextEntry: RedObservationEntry = copyVitals
        ? {
            id: createEntryId(),
            observedAt: getCurrentTimeHHMM(),
            consciousnessGcs: latest
              ? latest.consciousnessGcs
              : `AVPU ${prev.disabilityAvpu} · GCS ${gcsTotal}`,
            bp: latest ? latest.bp : initialBp,
            hr: latest ? latest.hr : prev.vitals.heartRate,
            rr: latest ? latest.rr : prev.vitals.respiratoryRate,
            spo2: latest ? latest.spo2 : prev.vitals.spo2,
            temp: latest ? latest.temp : prev.vitals.temperature,
            pupilAndPerfusion: latest
              ? latest.pupilAndPerfusion
              : prev.pupilStatus,
            urineOutputMl: '',
            therapyGiven: '',
            evaluator: prev.clinicianName || latest?.evaluator || '',
            notes: '',
          }
        : {
            id: createEntryId(),
            observedAt: getCurrentTimeHHMM(),
            consciousnessGcs: '',
            bp: '',
            hr: '',
            rr: '',
            spo2: '',
            temp: '',
            pupilAndPerfusion: '',
            urineOutputMl: '',
            therapyGiven: '',
            evaluator: prev.clinicianName || '',
            notes: '',
          };

      return {
        ...prev,
        redObservation: {
          ...prev.redObservation,
          entries: [...currentEntries, nextEntry],
        },
      };
    });
  };

  const updateEntry = <K extends keyof RedObservationEntry>(
    entryId: string,
    key: K,
    value: RedObservationEntry[K]
  ) => {
    onChange((prev) => ({
      ...prev,
      redObservation: {
        ...prev.redObservation,
        entries: prev.redObservation.entries.map((item) =>
          item.id === entryId ? { ...item, [key]: value } : item
        ),
      },
    }));
  };

  const removeEntry = (entryId: string) => {
    onChange((prev) => ({
      ...prev,
      redObservation: {
        ...prev.redObservation,
        entries: prev.redObservation.entries.filter(
          (item) => item.id !== entryId
        ),
      },
    }));
  };

  return (
    <section
      id="lembar-observasi-merah"
      className="bg-white border-2 border-red-200 rounded-xl p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-red-100 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-red-600 shrink-0" />
            <h2 className="text-base font-semibold text-red-950">
              Lembar Observasi Triase Merah (Ruang Resusitasi)
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Pemantauan serial ketat tanda vital, jalan napas, perfusi, diuresis,
            serta terapi resusitasi pasien prioritas P1 Merah.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 text-xs font-semibold font-mono tabular-nums bg-red-50 text-red-800 border border-red-200 rounded-lg">
            {obs.entries.length} Catatan Observasi
          </span>
        </div>
      </div>

      {/* Resuscitation Support & Disposition Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-red-50/40 border border-red-100 rounded-lg p-3.5">
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Interval Pemantauan
          </label>
          <select
            value={obs.monitoringInterval}
            onChange={(e) => updateObsMeta('monitoringInterval', e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
          >
            {RED_MONITORING_INTERVALS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Dukungan Jalan Napas & O2
          </label>
          <select
            value={obs.airwaySupport}
            onChange={(e) => updateObsMeta('airwaySupport', e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
          >
            {RED_AIRWAY_SUPPORTS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Akses Vaskular / Infus
          </label>
          <select
            value={obs.ivAccess}
            onChange={(e) => updateObsMeta('ivAccess', e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
          >
            {RED_IV_ACCESS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            DPJP / Tim Resusitasi
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.clinicianName}
            value={obs.resuscitationTeam}
            onChange={(e) => updateObsMeta('resuscitationTeam', e.target.value)}
            placeholder="Dokter jaga / tim code blue"
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Rencana Disposisi / Tindak Lanjut
          </label>
          <select
            value={obs.dispositionTarget}
            onChange={(e) => updateObsMeta('dispositionTarget', e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
          >
            {RED_DISPOSITION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Add Observation Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-800">
          Catatan Observasi Serial (Tanda Vital, Terapi & Respon Pasien)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={obs.entries.length >= 30}
            onClick={() => addObservationRow(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
          >
            <CopyPlus className="w-3.5 h-3.5" />
            <span>+ Tambah Baris (Salin Vital)</span>
          </button>
          <button
            type="button"
            disabled={obs.entries.length >= 30}
            onClick={() => addObservationRow(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Baris Kosong</span>
          </button>
        </div>
      </div>

      {/* Serial Observation Rows */}
      {obs.entries.length === 0 ? (
        <div className="border border-dashed border-red-200 bg-red-50/20 rounded-lg p-5 text-center space-y-2">
          <p className="text-xs font-medium text-slate-700">
            Belum ada catatan observasi serial pada lembar Triase Merah ini.
          </p>
          <p className="text-[11px] text-slate-500">
            Klik tombol di atas untuk mencatat pemantauan berkala (jam, TD,
            nadi, RR, SpO2, GCS, terapi resusitasi, serta respon pasien).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {obs.entries.map((entry, idx) => (
            <div
              key={entry.id}
              className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/60 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-[11px] font-bold font-mono bg-red-600 text-white rounded">
                    Obs #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.obsShort}
                      value={entry.observedAt}
                      onChange={(e) =>
                        updateEntry(entry.id, 'observedAt', e.target.value)
                      }
                      placeholder="JJ:MM"
                      className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateEntry(
                          entry.id,
                          'observedAt',
                          getCurrentTimeHHMM()
                        )
                      }
                      className="text-[11px] text-red-700 hover:underline px-1"
                    >
                      Jam skrg
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.clinicianName}
                    value={entry.evaluator}
                    onChange={(e) =>
                      updateEntry(entry.id, 'evaluator', e.target.value)
                    }
                    placeholder="Petugas pencatat"
                    className="w-36 px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.id)}
                    className="p-1.5 text-red-700 hover:bg-red-100 rounded transition-colors"
                    aria-label={`Hapus observasi ${idx + 1}`}
                    title="Hapus baris observasi"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Vitals & Neuro Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                <div className="col-span-2">
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Kesadaran / GCS
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsMed}
                    value={entry.consciousnessGcs}
                    onChange={(e) =>
                      updateEntry(entry.id, 'consciousnessGcs', e.target.value)
                    }
                    placeholder="AVPU / GCS"
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    TD (mmHg)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsShort}
                    value={entry.bp}
                    onChange={(e) =>
                      updateEntry(entry.id, 'bp', e.target.value)
                    }
                    placeholder="110/70"
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Nadi (/mnt)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsShort}
                    value={entry.hr}
                    onChange={(e) =>
                      updateEntry(entry.id, 'hr', e.target.value)
                    }
                    placeholder="HR"
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    RR (/mnt)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsShort}
                    value={entry.rr}
                    onChange={(e) =>
                      updateEntry(entry.id, 'rr', e.target.value)
                    }
                    placeholder="RR"
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    SpO2 (%)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsShort}
                    value={entry.spo2}
                    onChange={(e) =>
                      updateEntry(entry.id, 'spo2', e.target.value)
                    }
                    placeholder="%"
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Suhu (°C)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsShort}
                    value={entry.temp}
                    onChange={(e) =>
                      updateEntry(entry.id, 'temp', e.target.value)
                    }
                    placeholder="°C"
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Urine (ml)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsShort}
                    value={entry.urineOutputMl}
                    onChange={(e) =>
                      updateEntry(entry.id, 'urineOutputMl', e.target.value)
                    }
                    placeholder="ml"
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              {/* Perfusion, Therapy & Notes */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Pupil & Perfusi / Akral / CRT
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsMed}
                    value={entry.pupilAndPerfusion}
                    onChange={(e) =>
                      updateEntry(entry.id, 'pupilAndPerfusion', e.target.value)
                    }
                    placeholder="Pupil, akral, CRT, irama EKG..."
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Terapi / Obat / Cairan / Tindakan Resusitasi
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsTherapy}
                    value={entry.therapyGiven}
                    onChange={(e) =>
                      updateEntry(entry.id, 'therapyGiven', e.target.value)
                    }
                    placeholder="Cairan bolus, obat emergensi, RJP, DC shock..."
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Evaluasi / Respon Klinis
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.obsNotes}
                    value={entry.notes}
                    onChange={(e) =>
                      updateEntry(entry.id, 'notes', e.target.value)
                    }
                    placeholder="Respon terhadap resusitasi..."
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

import { calculatePediatricIap } from '../data/growthReference';
import { createEmptyForm } from '../data/triageConfig';
import {
  FIELD_LIMITS,
  SavedTriageRecord,
  TriageFormData,
} from '../types/triage';
import { decryptJsonPayload, encryptJsonPayload } from '../utils/cryptoVault';

const ENCRYPTION_VERSION = 'aes-gcm-256-v1';

interface ServerEncryptedRecord {
  id: string;
  ownerId: string;
  encryptionVersion: string;
  iv: string;
  encryptedPayload: string;
  triageLevel: TriageFormData['triageLevel'];
  assessmentMode: TriageFormData['assessmentMode'];
  caseCategory: TriageFormData['caseCategory'];
  recordState: 'editable' | 'locked';
  createdAtMs: number;
  updatedAtMs: number;
}

function clampStr(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  return String(val).slice(0, maxLen);
}

function parsePositiveNum(val: string): number | null {
  if (!val || !val.trim()) return null;
  const n = Number(val.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function sanitizeSensitivePayload(form: TriageFormData): TriageFormData {
  const ageMonths = Number.isFinite(form.ageMonths)
    ? Math.max(0, Math.min(1800, Math.round(form.ageMonths)))
    : 0;

  let pediatricIap = form.pediatricIap;
  if (form.assessmentMode === 'pediatri_0_18' || ageMonths <= 216) {
    const calc = calculatePediatricIap({
      ageMonths,
      gender: form.patientGender,
      weightKg: parsePositiveNum(form.weightKg),
      heightCm: parsePositiveNum(form.heightCm),
      temperatureC: parsePositiveNum(form.vitals.temperature),
    });
    pediatricIap = {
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
      iapNotes: form.pediatricIap.iapNotes || '',
    };
  }

  return {
    id: form.id,
    facilityName: clampStr(form.facilityName, FIELD_LIMITS.facilityName),
    mrn: clampStr(form.mrn, FIELD_LIMITS.mrn),
    patientName: clampStr(form.patientName.trim(), FIELD_LIMITS.patientName),
    patientGender: form.patientGender,
    assessmentMode: form.assessmentMode,
    ageGroup: form.ageGroup,
    ageDisplay: clampStr(form.ageDisplay, FIELD_LIMITS.ageDisplay),
    ageYears: Number.isFinite(form.ageYears)
      ? Math.max(0, Math.min(150, form.ageYears))
      : 0,
    ageMonths,
    weightKg: clampStr(form.weightKg, FIELD_LIMITS.weightKg),
    heightCm: clampStr(form.heightCm, FIELD_LIMITS.heightCm),
    headCircumferenceCm: clampStr(
      form.headCircumferenceCm,
      FIELD_LIMITS.headCircumferenceCm
    ),
    arrivalMode: clampStr(form.arrivalMode, FIELD_LIMITS.arrivalMode),
    arrivalTime: clampStr(form.arrivalTime, FIELD_LIMITS.arrivalTime),
    caseCategory: form.caseCategory,
    caseSubType: clampStr(form.caseSubType, FIELD_LIMITS.caseSubType),
    chiefComplaint: clampStr(
      form.chiefComplaint.trim(),
      FIELD_LIMITS.chiefComplaint
    ),
    historyPresentIllness: clampStr(
      form.historyPresentIllness,
      FIELD_LIMITS.historyPresentIllness
    ),
    allergies: clampStr(form.allergies, FIELD_LIMITS.allergies),
    medications: clampStr(form.medications, FIELD_LIMITS.medications),
    pastMedicalHistory: clampStr(
      form.pastMedicalHistory,
      FIELD_LIMITS.pastMedicalHistory
    ),
    lastMeal: clampStr(form.lastMeal, FIELD_LIMITS.lastMeal),
    airway: clampStr(form.airway, FIELD_LIMITS.airway),
    breathing: clampStr(form.breathing, FIELD_LIMITS.breathing),
    circulation: clampStr(form.circulation, FIELD_LIMITS.circulation),
    disabilityAvpu: form.disabilityAvpu,
    gcsE: Math.max(1, Math.min(4, Math.round(form.gcsE))),
    gcsV: Math.max(1, Math.min(5, Math.round(form.gcsV))),
    gcsM: Math.max(1, Math.min(6, Math.round(form.gcsM))),
    pupilStatus: clampStr(form.pupilStatus, FIELD_LIMITS.pupilStatus),
    exposureNotes: clampStr(form.exposureNotes, FIELD_LIMITS.exposureNotes),
    vitals: {
      bpSystolic: clampStr(form.vitals.bpSystolic, FIELD_LIMITS.vitalField),
      bpDiastolic: clampStr(form.vitals.bpDiastolic, FIELD_LIMITS.vitalField),
      heartRate: clampStr(form.vitals.heartRate, FIELD_LIMITS.vitalField),
      respiratoryRate: clampStr(
        form.vitals.respiratoryRate,
        FIELD_LIMITS.vitalField
      ),
      temperature: clampStr(form.vitals.temperature, FIELD_LIMITS.vitalField),
      spo2: clampStr(form.vitals.spo2, FIELD_LIMITS.vitalField),
      bloodGlucose: clampStr(form.vitals.bloodGlucose, FIELD_LIMITS.vitalField),
      painScore: clampStr(form.vitals.painScore, FIELD_LIMITS.vitalField),
    },
    caseSpecific: {
      mechanismOrOnset: clampStr(
        form.caseSpecific.mechanismOrOnset,
        FIELD_LIMITS.mechanismOrOnset
      ),
      clinicalSigns: clampStr(
        form.caseSpecific.clinicalSigns,
        FIELD_LIMITS.clinicalSigns
      ),
      obstetricInfo: clampStr(
        form.caseSpecific.obstetricInfo,
        FIELD_LIMITS.obstetricInfo
      ),
      immobilizationOrSupport: clampStr(
        form.caseSpecific.immobilizationOrSupport,
        FIELD_LIMITS.immobilizationOrSupport
      ),
    },
    pediatricIap: {
      bmiValue: clampStr(pediatricIap.bmiValue, FIELD_LIMITS.iapShort),
      zWeightForAge: clampStr(
        pediatricIap.zWeightForAge,
        FIELD_LIMITS.iapShort
      ),
      zHeightForAge: clampStr(
        pediatricIap.zHeightForAge,
        FIELD_LIMITS.iapShort
      ),
      zBmiForAge: clampStr(pediatricIap.zBmiForAge, FIELD_LIMITS.iapShort),
      nutritionStatus: clampStr(
        pediatricIap.nutritionStatus,
        FIELD_LIMITS.iapStatus
      ),
      idealWeightKg: clampStr(
        pediatricIap.idealWeightKg,
        FIELD_LIMITS.iapShort
      ),
      fluidMaintenanceMlDay: clampStr(
        pediatricIap.fluidMaintenanceMlDay,
        FIELD_LIMITS.iapFluid
      ),
      iapNotes: clampStr(pediatricIap.iapNotes, FIELD_LIMITS.iapNotes),
    },
    obstetricData: {
      gravida: clampStr(form.obstetricData.gravida, FIELD_LIMITS.obShort),
      para: clampStr(form.obstetricData.para, FIELD_LIMITS.obShort),
      abortus: clampStr(form.obstetricData.abortus, FIELD_LIMITS.obShort),
      hpht: clampStr(form.obstetricData.hpht, FIELD_LIMITS.obMed),
      gestationalWeeks: clampStr(
        form.obstetricData.gestationalWeeks,
        FIELD_LIMITS.obMed
      ),
      fetalHeartRate: clampStr(
        form.obstetricData.fetalHeartRate,
        FIELD_LIMITS.obMed
      ),
      tfuCm: clampStr(form.obstetricData.tfuCm, FIELD_LIMITS.vitalField),
      fetalPresentation: clampStr(
        form.obstetricData.fetalPresentation,
        FIELD_LIMITS.obText
      ),
      contractions: clampStr(
        form.obstetricData.contractions,
        FIELD_LIMITS.obText
      ),
      bleeding: clampStr(form.obstetricData.bleeding, FIELD_LIMITS.obText),
      amnioticFluid: clampStr(
        form.obstetricData.amnioticFluid,
        FIELD_LIMITS.obText
      ),
      cervixDilation: clampStr(
        form.obstetricData.cervixDilation,
        FIELD_LIMITS.obCervix
      ),
      dangerSigns: (form.obstetricData.dangerSigns || [])
        .filter((s) => s && s.trim().length > 0)
        .slice(0, 15)
        .map((s) => clampStr(s.trim(), FIELD_LIMITS.interventionItem)),
      maternalNotes: clampStr(
        form.obstetricData.maternalNotes,
        FIELD_LIMITS.obNotes
      ),
    },
    triageLevel: form.triageLevel,
    recommendedLevel: form.recommendedLevel,
    overrideReason: clampStr(form.overrideReason, FIELD_LIMITS.overrideReason),
    placementZone: clampStr(form.placementZone, FIELD_LIMITS.placementZone),
    interventions: form.interventions
      .filter((item) => item && item.trim().length > 0)
      .slice(0, 20)
      .map((item) => clampStr(item.trim(), FIELD_LIMITS.interventionItem)),
    interventionNotes: clampStr(
      form.interventionNotes,
      FIELD_LIMITS.interventionNotes
    ),
    clinicianName: clampStr(form.clinicianName, FIELD_LIMITS.clinicianName),
    clinicianRole: clampStr(form.clinicianRole, FIELD_LIMITS.clinicianRole),
    shift: clampStr(form.shift, FIELD_LIMITS.shift),
    recordState: form.recordState === 'locked' ? 'locked' : 'editable',
  };
}

function generateRecordId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
    ''
  );
  return `tr_${Date.now()}_${hex}`;
}

async function decryptServerRecord(
  raw: ServerEncryptedRecord,
  vaultKey: CryptoKey
): Promise<SavedTriageRecord> {
  const base = createEmptyForm();

  if (
    raw.encryptionVersion === ENCRYPTION_VERSION &&
    typeof raw.iv === 'string' &&
    typeof raw.encryptedPayload === 'string'
  ) {
    let decrypted: TriageFormData | null = null;

    // Primary shared-facility AAD bound to record ID
    try {
      decrypted = await decryptJsonPayload<TriageFormData>(
        vaultKey,
        `record:${raw.id}`,
        raw.iv,
        raw.encryptedPayload
      );
    } catch {
      // Fallback for legacy owner-bound records
      try {
        decrypted = await decryptJsonPayload<TriageFormData>(
          vaultKey,
          `${raw.ownerId}:${raw.id}`,
          raw.iv,
          raw.encryptedPayload
        );
      } catch {
        decrypted = null;
      }
    }

    if (decrypted) {
      return {
        ...base,
        ...decrypted,
        vitals: { ...base.vitals, ...(decrypted.vitals || {}) },
        caseSpecific: {
          ...base.caseSpecific,
          ...(decrypted.caseSpecific || {}),
        },
        pediatricIap: {
          ...base.pediatricIap,
          ...(decrypted.pediatricIap || {}),
        },
        obstetricData: {
          ...base.obstetricData,
          ...(decrypted.obstetricData || {}),
        },
        id: raw.id,
        ownerId: raw.ownerId,
        recordState: raw.recordState === 'locked' ? 'locked' : 'editable',
        createdAtMs: raw.createdAtMs,
        updatedAtMs: raw.updatedAtMs,
      };
    }

    return {
      ...base,
      id: raw.id,
      ownerId: raw.ownerId,
      patientName: 'Data Terenkripsi (Kunci Berbeda)',
      chiefComplaint:
        'Rekam ini dienkripsi dengan kunci lain. Minta Super Admin mereset/menyelaraskan kunci akun bila perlu.',
      triageLevel: raw.triageLevel || 'hijau',
      assessmentMode: raw.assessmentMode || 'dewasa',
      caseCategory: raw.caseCategory || 'infeksi',
      recordState: raw.recordState === 'locked' ? 'locked' : 'editable',
      createdAtMs: raw.createdAtMs,
      updatedAtMs: raw.updatedAtMs,
      decryptionError: true,
    };
  }

  return {
    ...base,
    id: raw.id,
    ownerId: raw.ownerId,
    patientName: 'Format Enkripsi Tidak Dikenali',
    chiefComplaint: 'Versi enkripsi tidak kompatibel.',
    createdAtMs: raw.createdAtMs,
    updatedAtMs: raw.updatedAtMs,
    decryptionError: true,
  };
}

/**
 * Real-time facility-wide SSE listener + instant visibility/focus/online resync
 * so every active device sees the exact same triage records in real time.
 */
export function subscribeTriageRecords(params: {
  token: string;
  vaultKey: CryptoKey;
  onRecords: (records: SavedTriageRecord[]) => void;
  onSessionRevoked: () => void;
  onError: (err: unknown) => void;
}): () => void {
  let active = true;
  let controller: AbortController | null = null;
  let retryTimer: number | null = null;

  const decryptAndEmit = async (encryptedList: ServerEncryptedRecord[]) => {
    const decrypted = await Promise.all(
      encryptedList.map((item) => decryptServerRecord(item, params.vaultKey))
    );
    if (!active) return;
    decrypted.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    params.onRecords(decrypted);
  };

  const fetchSnapshotNow = async () => {
    if (!active) return;
    try {
      const res = await fetch('/api/triage', {
        headers: { Authorization: `Bearer ${params.token}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        active = false;
        params.onSessionRevoked();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { records?: ServerEncryptedRecord[] };
      if (Array.isArray(data.records)) {
        await decryptAndEmit(data.records);
      }
    } catch {
      // SSE retry handles transient network issues
    }
  };

  const processEventBlock = async (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (!dataLines.length) return;
    const rawData = dataLines.join('\n');

    if (eventName === 'revoked') {
      active = false;
      params.onSessionRevoked();
      return;
    }

    if (eventName === 'records') {
      const encryptedList = JSON.parse(rawData) as ServerEncryptedRecord[];
      await decryptAndEmit(encryptedList);
    }
  };

  const connect = async () => {
    if (!active) return;
    controller = new AbortController();

    try {
      const response = await fetch('/api/triage/stream', {
        headers: {
          Authorization: `Bearer ${params.token}`,
          Accept: 'text/event-stream',
        },
        cache: 'no-store',
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        active = false;
        params.onSessionRevoked();
        return;
      }

      if (!response.ok || !response.body) {
        throw new Error(`Stream connection failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (active) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          await processEventBlock(block);
        }
      }
    } catch (err) {
      if (!active) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      params.onError(err);
    }

    if (active) {
      retryTimer = window.setTimeout(() => {
        void fetchSnapshotNow();
        void connect();
      }, 1500);
    }
  };

  const handleWakeSync = () => {
    if (document.visibilityState === 'visible') {
      void fetchSnapshotNow();
    }
  };

  const handleOnline = () => {
    void fetchSnapshotNow();
  };

  window.addEventListener('visibilitychange', handleWakeSync);
  window.addEventListener('focus', handleOnline);
  window.addEventListener('online', handleOnline);

  void fetchSnapshotNow();
  void connect();

  return () => {
    active = false;
    window.removeEventListener('visibilitychange', handleWakeSync);
    window.removeEventListener('focus', handleOnline);
    window.removeEventListener('online', handleOnline);
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    controller?.abort();
  };
}

export async function saveNewTriageRecord(
  form: TriageFormData,
  ownerId: string,
  vaultKey: CryptoKey,
  token: string
): Promise<SavedTriageRecord> {
  const recordId = generateRecordId();
  const cleanData = sanitizeSensitivePayload({ ...form, id: recordId });
  const aad = `record:${recordId}`;
  const { iv, encryptedPayload } = await encryptJsonPayload(
    vaultKey,
    aad,
    cleanData
  );

  const res = await fetch('/api/triage', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      id: recordId,
      encryptionVersion: ENCRYPTION_VERSION,
      iv,
      encryptedPayload,
      triageLevel: cleanData.triageLevel,
      assessmentMode: cleanData.assessmentMode,
      caseCategory: cleanData.caseCategory,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    record?: ServerEncryptedRecord;
    error?: string;
  };
  if (!res.ok || !data.record) {
    throw new Error(data.error || 'Gagal menyimpan data triase.');
  }

  return {
    ...cleanData,
    ownerId,
    createdAtMs: data.record.createdAtMs,
    updatedAtMs: data.record.updatedAtMs,
  };
}

export async function updateExistingTriageRecord(
  form: TriageFormData,
  ownerId: string,
  vaultKey: CryptoKey,
  token: string
): Promise<SavedTriageRecord> {
  if (!form.id) {
    return saveNewTriageRecord(form, ownerId, vaultKey, token);
  }
  const cleanData = sanitizeSensitivePayload(form);
  const aad = `record:${form.id}`;
  const { iv, encryptedPayload } = await encryptJsonPayload(
    vaultKey,
    aad,
    cleanData
  );

  const res = await fetch(`/api/triage/${encodeURIComponent(form.id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      id: form.id,
      encryptionVersion: ENCRYPTION_VERSION,
      iv,
      encryptedPayload,
      triageLevel: cleanData.triageLevel,
      assessmentMode: cleanData.assessmentMode,
      caseCategory: cleanData.caseCategory,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    record?: ServerEncryptedRecord;
    error?: string;
  };
  if (!res.ok || !data.record) {
    throw new Error(data.error || 'Gagal memperbarui data triase.');
  }

  return {
    ...cleanData,
    ownerId,
    createdAtMs: data.record.createdAtMs,
    updatedAtMs: data.record.updatedAtMs,
  };
}

export async function lockTriageRecord(
  recordId: string,
  token: string
): Promise<void> {
  const res = await fetch(
    `/api/triage/${encodeURIComponent(recordId)}/lock`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal mengunci rekam.');
  }
}

export async function deleteTriageRecord(
  recordId: string,
  token: string
): Promise<void> {
  const res = await fetch(`/api/triage/${encodeURIComponent(recordId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal menghapus rekam.');
  }
}

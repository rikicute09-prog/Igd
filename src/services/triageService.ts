import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { calculatePediatricIap } from '../data/growthReference';
import { createEmptyForm } from '../data/triageConfig';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FIELD_LIMITS,
  SavedTriageRecord,
  TriageFormData,
} from '../types/triage';
import { decryptJsonPayload, encryptJsonPayload } from '../utils/cryptoVault';
import { FACILITY_ID } from './authService';

const ENCRYPTION_VERSION = 'aes-gcm-256-v1';

interface FirestoreEncryptedRecord {
  id: string;
  facilityId: string;
  ownerId: string;
  lastEditedByUid?: string;
  encryptionVersion: string;
  iv: string;
  encryptedPayload: string;
  triageLevel: TriageFormData['triageLevel'];
  assessmentMode: TriageFormData['assessmentMode'];
  caseCategory: TriageFormData['caseCategory'];
  recordState: 'editable' | 'locked';
  createdAt?: unknown;
  updatedAt?: unknown;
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

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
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
    redObservation: {
      monitoringInterval: clampStr(
        form.redObservation?.monitoringInterval || 'Setiap 15 menit',
        FIELD_LIMITS.obsMed
      ),
      airwaySupport: clampStr(
        form.redObservation?.airwaySupport || '',
        FIELD_LIMITS.obsMed
      ),
      ivAccess: clampStr(
        form.redObservation?.ivAccess || '',
        FIELD_LIMITS.obsMed
      ),
      resuscitationTeam: clampStr(
        form.redObservation?.resuscitationTeam || '',
        FIELD_LIMITS.clinicianName
      ),
      dispositionTarget: clampStr(
        form.redObservation?.dispositionTarget || '',
        FIELD_LIMITS.obsMed
      ),
      entries: (form.redObservation?.entries || []).slice(0, 30).map((entry) => ({
        id: clampStr(entry.id || generateRecordId(), 64),
        observedAt: clampStr(entry.observedAt, FIELD_LIMITS.obsShort),
        consciousnessGcs: clampStr(entry.consciousnessGcs, FIELD_LIMITS.obsMed),
        bp: clampStr(entry.bp, FIELD_LIMITS.obsShort),
        hr: clampStr(entry.hr, FIELD_LIMITS.obsShort),
        rr: clampStr(entry.rr, FIELD_LIMITS.obsShort),
        spo2: clampStr(entry.spo2, FIELD_LIMITS.obsShort),
        temp: clampStr(entry.temp, FIELD_LIMITS.obsShort),
        pupilAndPerfusion: clampStr(
          entry.pupilAndPerfusion,
          FIELD_LIMITS.obsMed
        ),
        urineOutputMl: clampStr(entry.urineOutputMl, FIELD_LIMITS.obsShort),
        therapyGiven: clampStr(entry.therapyGiven, FIELD_LIMITS.obsTherapy),
        evaluator: clampStr(entry.evaluator, FIELD_LIMITS.clinicianName),
        notes: clampStr(entry.notes, FIELD_LIMITS.obsNotes),
      })),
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

async function decryptFirestoreRecord(
  raw: FirestoreEncryptedRecord,
  vaultKey: CryptoKey
): Promise<SavedTriageRecord> {
  const base = createEmptyForm();
  const createdAtMs = timestampToMs(raw.createdAt);
  const updatedAtMs = timestampToMs(raw.updatedAt);

  if (
    raw.encryptionVersion === ENCRYPTION_VERSION &&
    typeof raw.iv === 'string' &&
    typeof raw.encryptedPayload === 'string'
  ) {
    let decrypted: TriageFormData | null = null;

    try {
      decrypted = await decryptJsonPayload<TriageFormData>(
        vaultKey,
        `record:${raw.id}`,
        raw.iv,
        raw.encryptedPayload
      );
    } catch {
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
        redObservation: {
          ...base.redObservation,
          ...(decrypted.redObservation || {}),
          entries: Array.isArray(decrypted.redObservation?.entries)
            ? decrypted.redObservation.entries
            : [],
        },
        id: raw.id,
        ownerId: raw.ownerId,
        recordState: raw.recordState === 'locked' ? 'locked' : 'editable',
        createdAtMs,
        updatedAtMs,
      };
    }

    return {
      ...base,
      id: raw.id,
      ownerId: raw.ownerId,
      patientName: 'Data Terenkripsi (Kunci Berbeda)',
      chiefComplaint:
        'Rekam ini dienkripsi dengan kunci lain dan tidak dapat didekripsi oleh kunci fasilitas aktif.',
      triageLevel: raw.triageLevel || 'hijau',
      assessmentMode: raw.assessmentMode || 'dewasa',
      caseCategory: raw.caseCategory || 'infeksi',
      recordState: raw.recordState === 'locked' ? 'locked' : 'editable',
      createdAtMs,
      updatedAtMs,
      decryptionError: true,
    };
  }

  return {
    ...base,
    id: raw.id,
    ownerId: raw.ownerId,
    patientName: 'Format Enkripsi Tidak Dikenali',
    chiefComplaint: 'Versi enkripsi tidak kompatibel.',
    createdAtMs,
    updatedAtMs,
    decryptionError: true,
  };
}

/**
 * Real-time Firestore listener on /facilities/igd_main/triageRecords.
 * Automatically syncs across all signed-in devices & persists permanently in cloud.
 */
export function subscribeTriageRecords(params: {
  uid: string;
  vaultKey: CryptoKey;
  onRecords: (records: SavedTriageRecord[]) => void;
  onError: (err: unknown) => void;
}): () => void {
  if (!params.uid) {
    return () => {};
  }

  let active = true;
  const collectionPath = `facilities/${FACILITY_ID}/triageRecords`;
  const liveQuery = query(
    collection(db, 'facilities', FACILITY_ID, 'triageRecords'),
    where('facilityId', '==', FACILITY_ID),
    limit(200)
  );

  const unsubscribe = onSnapshot(
    liveQuery,
    async (snapshot) => {
      if (!active) return;
      try {
        const rawList: FirestoreEncryptedRecord[] = snapshot.docs.map((d) => {
          const data = d.data() as Partial<FirestoreEncryptedRecord>;
          return {
            id: String(data.id || d.id),
            facilityId: String(data.facilityId || FACILITY_ID),
            ownerId: String(data.ownerId || ''),
            lastEditedByUid: data.lastEditedByUid
              ? String(data.lastEditedByUid)
              : undefined,
            encryptionVersion: String(
              data.encryptionVersion || ENCRYPTION_VERSION
            ),
            iv: String(data.iv || ''),
            encryptedPayload: String(data.encryptedPayload || ''),
            triageLevel:
              (data.triageLevel as TriageFormData['triageLevel']) || 'hijau',
            assessmentMode:
              (data.assessmentMode as TriageFormData['assessmentMode']) ||
              'dewasa',
            caseCategory:
              (data.caseCategory as TriageFormData['caseCategory']) ||
              'infeksi',
            recordState: data.recordState === 'locked' ? 'locked' : 'editable',
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });

        const decrypted = await Promise.all(
          rawList.map((item) => decryptFirestoreRecord(item, params.vaultKey))
        );
        if (!active) return;
        decrypted.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        params.onRecords(decrypted);
      } catch (err) {
        if (active) {
          params.onError(err);
        }
      }
    },
    (error) => {
      if (active) {
        params.onError(error);
      }
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }
  );

  return () => {
    active = false;
    unsubscribe();
  };
}

export async function saveNewTriageRecord(
  form: TriageFormData,
  uid: string,
  vaultKey: CryptoKey
): Promise<SavedTriageRecord> {
  const recordId = generateRecordId();
  const cleanData = sanitizeSensitivePayload({ ...form, id: recordId });
  const aad = `record:${recordId}`;
  const { iv, encryptedPayload } = await encryptJsonPayload(
    vaultKey,
    aad,
    cleanData
  );

  const docPath = `facilities/${FACILITY_ID}/triageRecords/${recordId}`;
  try {
    await setDoc(doc(db, 'facilities', FACILITY_ID, 'triageRecords', recordId), {
      id: recordId,
      facilityId: FACILITY_ID,
      ownerId: uid,
      lastEditedByUid: uid,
      encryptionVersion: ENCRYPTION_VERSION,
      iv,
      encryptedPayload,
      triageLevel: cleanData.triageLevel,
      assessmentMode: cleanData.assessmentMode,
      caseCategory: cleanData.caseCategory,
      recordState: 'editable',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  const now = Date.now();
  return {
    ...cleanData,
    ownerId: uid,
    recordState: 'editable',
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function updateExistingTriageRecord(
  form: TriageFormData,
  uid: string,
  vaultKey: CryptoKey
): Promise<SavedTriageRecord> {
  if (!form.id) {
    return saveNewTriageRecord(form, uid, vaultKey);
  }
  const cleanData = sanitizeSensitivePayload(form);
  const aad = `record:${form.id}`;
  const { iv, encryptedPayload } = await encryptJsonPayload(
    vaultKey,
    aad,
    cleanData
  );

  const docPath = `facilities/${FACILITY_ID}/triageRecords/${form.id}`;
  try {
    await updateDoc(doc(db, 'facilities', FACILITY_ID, 'triageRecords', form.id), {
      lastEditedByUid: uid,
      iv,
      encryptedPayload,
      triageLevel: cleanData.triageLevel,
      assessmentMode: cleanData.assessmentMode,
      caseCategory: cleanData.caseCategory,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }

  const now = Date.now();
  return {
    ...cleanData,
    ownerId: uid,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function lockTriageRecord(
  recordId: string,
  uid: string
): Promise<void> {
  const docPath = `facilities/${FACILITY_ID}/triageRecords/${recordId}`;
  try {
    await updateDoc(doc(db, 'facilities', FACILITY_ID, 'triageRecords', recordId), {
      lastEditedByUid: uid,
      recordState: 'locked',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteTriageRecord(recordId: string): Promise<void> {
  const docPath = `facilities/${FACILITY_ID}/triageRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, 'facilities', FACILITY_ID, 'triageRecords', recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

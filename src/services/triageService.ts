import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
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
  ClinicianProfile,
  FIELD_LIMITS,
  SavedTriageRecord,
  TriageFormData,
} from '../types/triage';
import {
  decryptJsonPayload,
  encryptJsonPayload,
} from '../utils/cryptoVault';

const COLLECTION_RECORDS = 'triageRecords';
const COLLECTION_USERS = 'users';
const ENCRYPTION_VERSION = 'aes-gcm-256-v1';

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

async function decryptDocSnapshot(
  rawData: Record<string, unknown>,
  docId: string,
  ownerId: string,
  vaultKey: CryptoKey
): Promise<SavedTriageRecord> {
  const base = createEmptyForm();
  const createdAtMs =
    rawData.createdAt instanceof Timestamp
      ? rawData.createdAt.toMillis()
      : Date.now();
  const updatedAtMs =
    rawData.updatedAt instanceof Timestamp
      ? rawData.updatedAt.toMillis()
      : Date.now();

  if (
    rawData.encryptionVersion === ENCRYPTION_VERSION &&
    typeof rawData.iv === 'string' &&
    typeof rawData.encryptedPayload === 'string'
  ) {
    try {
      const aad = `${ownerId}:${docId}`;
      const decrypted = await decryptJsonPayload<TriageFormData>(
        vaultKey,
        aad,
        rawData.iv,
        rawData.encryptedPayload
      );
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
        id: docId,
        ownerId,
        recordState:
          rawData.recordState === 'locked' ? 'locked' : 'editable',
        createdAtMs,
        updatedAtMs,
      };
    } catch {
      return {
        ...base,
        id: docId,
        ownerId,
        patientName: 'Data Terenkripsi (Gagal Dekripsi)',
        chiefComplaint:
          'Rekam ini tidak cocok dengan kunci enkripsi aktif.',
        triageLevel:
          (rawData.triageLevel as TriageFormData['triageLevel']) || 'hijau',
        assessmentMode:
          (rawData.assessmentMode as TriageFormData['assessmentMode']) ||
          'dewasa',
        caseCategory:
          (rawData.caseCategory as TriageFormData['caseCategory']) || 'infeksi',
        recordState:
          rawData.recordState === 'locked' ? 'locked' : 'editable',
        createdAtMs,
        updatedAtMs,
        decryptionError: true,
      };
    }
  }

  return {
    ...base,
    id: docId,
    ownerId,
    patientName: 'Format Data Lama',
    chiefComplaint: 'Dokumen tidak menggunakan skema enkripsi v1.',
    createdAtMs,
    updatedAtMs,
    decryptionError: true,
  };
}

/**
 * Real-time Firestore listener (onSnapshot) with automatic AES-256-GCM decryption in memory.
 */
export function subscribeTriageRecords(
  ownerId: string,
  vaultKey: CryptoKey,
  onRecords: (records: SavedTriageRecord[]) => void,
  onError: (err: unknown) => void
): () => void {
  let active = true;
  let fallbackUnsubscribe: (() => void) | null = null;

  const primaryQ = query(
    collection(db, COLLECTION_RECORDS),
    where('ownerId', '==', ownerId),
    orderBy('updatedAt', 'desc'),
    limit(50)
  );

  const handleSnap = async (
    docs: { id: string; data: () => Record<string, unknown> }[]
  ) => {
    const decrypted = await Promise.all(
      docs.map((d) => decryptDocSnapshot(d.data(), d.id, ownerId, vaultKey))
    );
    if (!active) return;
    decrypted.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onRecords(decrypted);
  };

  const primaryUnsub = onSnapshot(
    primaryQ,
    (snapshot) => {
      void handleSnap(snapshot.docs);
    },
    (error) => {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('index')) {
        const fallbackQ = query(
          collection(db, COLLECTION_RECORDS),
          where('ownerId', '==', ownerId),
          limit(50)
        );
        fallbackUnsubscribe = onSnapshot(
          fallbackQ,
          (snap) => {
            void handleSnap(snap.docs);
          },
          (fallbackErr) => {
            onError(fallbackErr);
            handleFirestoreError(
              fallbackErr,
              OperationType.LIST,
              COLLECTION_RECORDS
            );
          }
        );
        return;
      }
      onError(error);
      handleFirestoreError(error, OperationType.LIST, COLLECTION_RECORDS);
    }
  );

  return () => {
    active = false;
    primaryUnsub();
    if (fallbackUnsubscribe) fallbackUnsubscribe();
  };
}

export async function saveNewTriageRecord(
  form: TriageFormData,
  ownerId: string,
  vaultKey: CryptoKey
): Promise<SavedTriageRecord> {
  const recordId = generateRecordId();
  const cleanData = sanitizeSensitivePayload({ ...form, id: recordId });
  const aad = `${ownerId}:${recordId}`;
  const { iv, encryptedPayload } = await encryptJsonPayload(
    vaultKey,
    aad,
    cleanData
  );

  const path = `${COLLECTION_RECORDS}/${recordId}`;
  try {
    await setDoc(doc(db, COLLECTION_RECORDS, recordId), {
      id: recordId,
      ownerId,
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
    const now = Date.now();
    return {
      ...cleanData,
      ownerId,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExistingTriageRecord(
  form: TriageFormData,
  ownerId: string,
  vaultKey: CryptoKey
): Promise<SavedTriageRecord> {
  if (!form.id) {
    return saveNewTriageRecord(form, ownerId, vaultKey);
  }
  const cleanData = sanitizeSensitivePayload(form);
  const aad = `${ownerId}:${form.id}`;
  const { iv, encryptedPayload } = await encryptJsonPayload(
    vaultKey,
    aad,
    cleanData
  );
  const path = `${COLLECTION_RECORDS}/${form.id}`;

  try {
    await updateDoc(doc(db, COLLECTION_RECORDS, form.id), {
      iv,
      encryptedPayload,
      triageLevel: cleanData.triageLevel,
      assessmentMode: cleanData.assessmentMode,
      caseCategory: cleanData.caseCategory,
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      ...cleanData,
      ownerId,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lockTriageRecord(recordId: string): Promise<void> {
  const path = `${COLLECTION_RECORDS}/${recordId}`;
  try {
    await updateDoc(doc(db, COLLECTION_RECORDS, recordId), {
      recordState: 'locked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTriageRecord(recordId: string): Promise<void> {
  const path = `${COLLECTION_RECORDS}/${recordId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_RECORDS, recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadClinicianProfile(
  uid: string
): Promise<ClinicianProfile | null> {
  const path = `${COLLECTION_USERS}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTION_USERS, uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || uid),
      facilityName: String(data.facilityName || ''),
      clinicianName: String(data.clinicianName || ''),
      clinicianRole: String(data.clinicianRole || ''),
      defaultShift: String(data.defaultShift || 'Pagi'),
      encryptionSalt: String(data.encryptionSalt || ''),
      keyVerifierIv: String(data.keyVerifierIv || ''),
      keyVerifierCipher: String(data.keyVerifierCipher || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveVaultSetupInProfile(params: {
  uid: string;
  facilityName: string;
  clinicianName: string;
  clinicianRole: string;
  defaultShift: string;
  encryptionSalt: string;
  keyVerifierIv: string;
  keyVerifierCipher: string;
}): Promise<void> {
  const path = `${COLLECTION_USERS}/${params.uid}`;
  try {
    const existing = await getDoc(doc(db, COLLECTION_USERS, params.uid));
    if (!existing.exists()) {
      await setDoc(doc(db, COLLECTION_USERS, params.uid), {
        uid: params.uid,
        facilityName: clampStr(params.facilityName, FIELD_LIMITS.facilityName),
        clinicianName: clampStr(
          params.clinicianName,
          FIELD_LIMITS.clinicianName
        ),
        clinicianRole: clampStr(
          params.clinicianRole,
          FIELD_LIMITS.clinicianRole
        ),
        defaultShift: clampStr(params.defaultShift, FIELD_LIMITS.shift),
        encryptionSalt: params.encryptionSalt,
        keyVerifierIv: params.keyVerifierIv,
        keyVerifierCipher: params.keyVerifierCipher,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, COLLECTION_USERS, params.uid), {
        encryptionSalt: params.encryptionSalt,
        keyVerifierIv: params.keyVerifierIv,
        keyVerifierCipher: params.keyVerifierCipher,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveClinicianMetadata(profile: {
  uid: string;
  facilityName: string;
  clinicianName: string;
  clinicianRole: string;
  defaultShift: string;
}): Promise<void> {
  const path = `${COLLECTION_USERS}/${profile.uid}`;
  try {
    await updateDoc(doc(db, COLLECTION_USERS, profile.uid), {
      facilityName: clampStr(profile.facilityName, FIELD_LIMITS.facilityName),
      clinicianName: clampStr(
        profile.clinicianName,
        FIELD_LIMITS.clinicianName
      ),
      clinicianRole: clampStr(
        profile.clinicianRole,
        FIELD_LIMITS.clinicianRole
      ),
      defaultShift: clampStr(profile.defaultShift, FIELD_LIMITS.shift),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

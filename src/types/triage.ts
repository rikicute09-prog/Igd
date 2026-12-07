export type AgeGroup = 'neonatus' | 'bayi' | 'anak' | 'dewasa' | 'geriatri';

export type AssessmentMode =
  | 'pediatri_0_18'
  | 'dewasa'
  | 'geriatri'
  | 'kebidanan';

export type CaseCategory =
  | 'trauma'
  | 'kardiovaskular'
  | 'respirasi'
  | 'neurologi'
  | 'pediatri'
  | 'obgyn'
  | 'infeksi'
  | 'keracunan_psikiatri';

export type TriageLevel = 'merah' | 'oranye' | 'kuning' | 'hijau' | 'biru';

export type AvpuLevel = 'A' | 'V' | 'P' | 'U';

export type RecordState = 'editable' | 'locked';

export interface TriageVitals {
  bpSystolic: string;
  bpDiastolic: string;
  heartRate: string;
  respiratoryRate: string;
  temperature: string;
  spo2: string;
  bloodGlucose: string;
  painScore: string;
}

export interface CaseSpecificData {
  mechanismOrOnset: string;
  clinicalSigns: string;
  obstetricInfo: string;
  immobilizationOrSupport: string;
}

export interface PediatricIapData {
  bmiValue: string;
  zWeightForAge: string;
  zHeightForAge: string;
  zBmiForAge: string;
  nutritionStatus: string;
  idealWeightKg: string;
  fluidMaintenanceMlDay: string;
  iapNotes: string;
}

export interface ObstetricData {
  gravida: string;
  para: string;
  abortus: string;
  hpht: string;
  gestationalWeeks: string;
  fetalHeartRate: string;
  tfuCm: string;
  fetalPresentation: string;
  contractions: string;
  bleeding: string;
  amnioticFluid: string;
  cervixDilation: string;
  dangerSigns: string[];
  maternalNotes: string;
}

export interface RedObservationEntry {
  id: string;
  observedAt: string;
  consciousnessGcs: string;
  bp: string;
  hr: string;
  rr: string;
  spo2: string;
  temp: string;
  pupilAndPerfusion: string;
  urineOutputMl: string;
  therapyGiven: string;
  evaluator: string;
  notes: string;
}

export interface RedTriageObservation {
  monitoringInterval: string;
  airwaySupport: string;
  ivAccess: string;
  resuscitationTeam: string;
  dispositionTarget: string;
  entries: RedObservationEntry[];
}

export interface TriageFormData {
  id: string;
  facilityName: string;
  mrn: string;
  patientName: string;
  patientGender: 'Laki-laki' | 'Perempuan';
  assessmentMode: AssessmentMode;
  ageGroup: AgeGroup;
  ageDisplay: string;
  ageYears: number;
  ageMonths: number;
  weightKg: string;
  heightCm: string;
  headCircumferenceCm: string;
  arrivalMode: string;
  arrivalTime: string;
  caseCategory: CaseCategory;
  caseSubType: string;
  chiefComplaint: string;
  historyPresentIllness: string;
  allergies: string;
  medications: string;
  pastMedicalHistory: string;
  lastMeal: string;
  airway: string;
  breathing: string;
  circulation: string;
  disabilityAvpu: AvpuLevel;
  gcsE: number;
  gcsV: number;
  gcsM: number;
  pupilStatus: string;
  exposureNotes: string;
  vitals: TriageVitals;
  caseSpecific: CaseSpecificData;
  pediatricIap: PediatricIapData;
  obstetricData: ObstetricData;
  redObservation: RedTriageObservation;
  triageLevel: TriageLevel;
  recommendedLevel: TriageLevel;
  overrideReason: string;
  placementZone: string;
  interventions: string[];
  interventionNotes: string;
  clinicianName: string;
  clinicianRole: string;
  shift: string;
  recordState: RecordState;
}

export interface SavedTriageRecord extends TriageFormData {
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
  decryptionError?: boolean;
}

export type UserRole =
  | 'super_admin'
  | 'dokter'
  | 'perawat'
  | 'bidan'
  | 'kepala_igd';

export interface AppUser {
  uid: string;
  username?: string;
  email: string;
  fullName: string;
  role: UserRole;
  facilityName: string;
  defaultShift: string;
  isActive: boolean;
}

export interface StaffUserAccount {
  uid: string;
  username: string;
  email: string;
  fullName: string;
  role: Exclude<UserRole, 'super_admin'>;
  defaultShift: string;
  isActive: boolean;
  addedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AuthorizedStaffEntry {
  email: string;
  fullName: string;
  role: Exclude<UserRole, 'super_admin'>;
  defaultShift: string;
  isActive: boolean;
  addedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AuthSession {
  user: AppUser;
  vaultKey: CryptoKey;
}

/**
 * Length constraints synchronized verbatim with firebase-blueprint.json & firestore.rules
 */
export const FIELD_LIMITS = {
  facilityName: 150,
  mrn: 50,
  patientName: 120,
  ageDisplay: 60,
  weightKg: 20,
  heightCm: 20,
  headCircumferenceCm: 20,
  arrivalMode: 80,
  arrivalTime: 40,
  caseSubType: 120,
  chiefComplaint: 500,
  historyPresentIllness: 1500,
  allergies: 300,
  medications: 400,
  pastMedicalHistory: 500,
  lastMeal: 150,
  airway: 100,
  breathing: 100,
  circulation: 100,
  pupilStatus: 100,
  exposureNotes: 400,
  vitalField: 20,
  mechanismOrOnset: 250,
  clinicalSigns: 400,
  obstetricInfo: 200,
  immobilizationOrSupport: 200,
  iapShort: 30,
  iapStatus: 120,
  iapFluid: 40,
  iapNotes: 400,
  obShort: 10,
  obMed: 30,
  obText: 80,
  obCervix: 60,
  obNotes: 500,
  overrideReason: 300,
  placementZone: 100,
  interventionItem: 100,
  interventionNotes: 800,
  clinicianName: 120,
  clinicianRole: 80,
  shift: 40,
  obsShort: 30,
  obsMed: 100,
  obsTherapy: 250,
  obsNotes: 300,
} as const;

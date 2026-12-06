import { calculatePediatricIap } from './growthReference';
import {
  AgeGroup,
  AssessmentMode,
  CaseCategory,
  TriageFormData,
  TriageLevel,
} from '../types/triage';

export interface AgeGroupSpec {
  id: AgeGroup;
  label: string;
  shortLabel: string;
  rangeText: string;
  defaultAgeYears: number;
  painScaleName: string;
  clinicalNote: string;
  vitalsRef: {
    hr: [number, number];
    rr: [number, number];
    sbp: [number, number];
    temp: [number, number];
    spo2Min: number;
    hrLabel: string;
    rrLabel: string;
    sbpLabel: string;
    tempLabel: string;
  };
}

export const AGE_GROUPS: AgeGroupSpec[] = [
  {
    id: 'neonatus',
    label: 'Neonatus',
    shortLabel: '0–28 Hari',
    rangeText: '0 – 28 hari',
    defaultAgeYears: 0,
    painScaleName: 'NIPS / FLACC (0–10)',
    clinicalNote:
      'Perhatikan termoregulasi, refleks isap, napas cuping hidung, dan retraksi subkostal.',
    vitalsRef: {
      hr: [100, 160],
      rr: [30, 60],
      sbp: [60, 85],
      temp: [36.5, 37.5],
      spo2Min: 95,
      hrLabel: '100–160 x/mnt',
      rrLabel: '30–60 x/mnt',
      sbpLabel: '60–85 mmHg',
      tempLabel: '36.5–37.5 °C',
    },
  },
  {
    id: 'bayi',
    label: 'Bayi',
    shortLabel: '1–12 Bln',
    rangeText: '1 – 12 bulan',
    defaultAgeYears: 0.5,
    painScaleName: 'FLACC Scale (0–10)',
    clinicalNote:
      'Evaluasi ubun-ubun besar, turgor kulit, CRT, serta usaha napas.',
    vitalsRef: {
      hr: [100, 160],
      rr: [30, 53],
      sbp: [72, 104],
      temp: [36.5, 37.5],
      spo2Min: 95,
      hrLabel: '100–160 x/mnt',
      rrLabel: '30–53 x/mnt',
      sbpLabel: '72–104 mmHg',
      tempLabel: '36.5–37.5 °C',
    },
  },
  {
    id: 'anak',
    label: 'Anak & Remaja',
    shortLabel: '1–18 Thn',
    rangeText: '1 – 18 tahun',
    defaultAgeYears: 6,
    painScaleName: 'Wong-Baker / NRS (0–10)',
    clinicalNote:
      'Gunakan Pediatric Assessment Triangle (PAT), pantau antropometri WHO/IAP & dosis berbasis BB.',
    vitalsRef: {
      hr: [70, 120],
      rr: [18, 30],
      sbp: [85, 118],
      temp: [36.4, 37.5],
      spo2Min: 95,
      hrLabel: '70–120 x/mnt',
      rrLabel: '18–30 x/mnt',
      sbpLabel: '85–118 mmHg',
      tempLabel: '36.4–37.5 °C',
    },
  },
  {
    id: 'dewasa',
    label: 'Dewasa',
    shortLabel: '19–59 Thn',
    rangeText: '19 – 59 tahun',
    defaultAgeYears: 30,
    painScaleName: 'NRS (0–10)',
    clinicalNote:
      'Evaluasi ABCDE penuh, nyeri akut, alergi, dan riwayat obat rutin.',
    vitalsRef: {
      hr: [60, 100],
      rr: [12, 20],
      sbp: [90, 139],
      temp: [36.2, 37.5],
      spo2Min: 95,
      hrLabel: '60–100 x/mnt',
      rrLabel: '12–20 x/mnt',
      sbpLabel: '90–139 mmHg',
      tempLabel: '36.2–37.5 °C',
    },
  },
  {
    id: 'geriatri',
    label: 'Geriatri / Lansia',
    shortLabel: '≥ 60 Thn',
    rangeText: '≥ 60 tahun',
    defaultAgeYears: 65,
    painScaleName: 'NRS / PAINAD (0–10)',
    clinicalNote:
      'Waspadai gejala atipikal (delirium, lemas tanpa demam), polifarmasi, & risiko jatuh.',
    vitalsRef: {
      hr: [60, 100],
      rr: [12, 22],
      sbp: [95, 145],
      temp: [36.0, 37.5],
      spo2Min: 94,
      hrLabel: '60–100 x/mnt',
      rrLabel: '12–22 x/mnt',
      sbpLabel: '95–145 mmHg',
      tempLabel: '36.0–37.5 °C',
    },
  },
];

export const ASSESSMENT_MODES: {
  id: AssessmentMode;
  label: string;
  subtitle: string;
}[] = [
  {
    id: 'pediatri_0_18',
    label: 'Anak & Remaja (0–18 Thn)',
    subtitle: 'Perhitungan IAP Terbaru & Grafik WHO',
  },
  {
    id: 'dewasa',
    label: 'Dewasa (19–59 Thn)',
    subtitle: 'Triase Umum & Kegawatdaruratan',
  },
  {
    id: 'geriatri',
    label: 'Geriatri (≥ 60 Thn)',
    subtitle: 'Evaluasi Lansia & Komorbid',
  },
  {
    id: 'kebidanan',
    label: 'Khusus Kebidanan (PONEK)',
    subtitle: 'GPA, HPHT, DJJ, Kontraksi & Maternal',
  },
];

export interface CaseCategorySpec {
  id: CaseCategory;
  label: string;
  subTypes: string[];
  fieldLabels: {
    mechanismOrOnset: string;
    mechanismPlaceholder: string;
    clinicalSigns: string;
    clinicalSignsPlaceholder: string;
    obstetricInfo: string;
    obstetricPlaceholder: string;
    immobilizationOrSupport: string;
    immobilizationPlaceholder: string;
  };
}

export const CASE_CATEGORIES: CaseCategorySpec[] = [
  {
    id: 'trauma',
    label: 'Trauma & Bedah',
    subTypes: [
      'Kecelakaan Lalu Lintas (KLL)',
      'Cedera Kepala',
      'Fraktur / Dislokasi',
      'Luka Bakar (Combustio)',
      'Luka Robek / Perdarahan',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Mekanisme Cedera & Waktu',
      mechanismPlaceholder: 'Mekanisme trauma & waktu kejadian...',
      clinicalSigns: 'Lokasi Jejas & Perdarahan',
      clinicalSignsPlaceholder: 'Lokasi luka, deformitas, perdarahan...',
      obstetricInfo: 'Status Tetanus / Kontaminasi',
      obstetricPlaceholder: 'Kondisi luka & riwayat imunisasi TT...',
      immobilizationOrSupport: 'Imobilisasi & Kontrol Perdarahan',
      immobilizationPlaceholder: 'C-collar, bidai, balut tekan...',
    },
  },
  {
    id: 'kardiovaskular',
    label: 'Kardiovaskular',
    subTypes: [
      'Nyeri Dada Akut / Suspek ACS',
      'Hipertensi Emergensi',
      'Gagal Jantung Akut',
      'Aritmia / Palpitasi',
      'Syok Kardiogenik',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Onset & Durasi Nyeri Dada',
      mechanismPlaceholder: 'Onset, durasi, karakter nyeri...',
      clinicalSigns: 'Penjalaran & Gejala Penyerta',
      clinicalSignsPlaceholder: 'Penjalaran nyeri, diaforesis, sesak...',
      obstetricInfo: 'Faktor Risiko Kardiovaskular',
      obstetricPlaceholder: 'HT, DM, riwayat PJK...',
      immobilizationOrSupport: 'EKG 12-Lead & Akses IV',
      immobilizationPlaceholder: 'Hasil EKG awal / pemasangan monitor...',
    },
  },
  {
    id: 'respirasi',
    label: 'Respirasi',
    subTypes: [
      'Asma Akut',
      'PPOK Eksaserbasi',
      'Pneumonia / Distres Napas',
      'Aspirasi / Benda Asing',
      'Gagal Napas Akut',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Onset Sesak & Pencetus',
      mechanismPlaceholder: 'Durasi sesak & pencetus...',
      clinicalSigns: 'Suara Napas & Retraksi',
      clinicalSignsPlaceholder: 'Wheezing, ronkhi, retraksi dinding dada...',
      obstetricInfo: 'Riwayat Penyakit Paru',
      obstetricPlaceholder: 'Riwayat asma / PPOK / TB...',
      immobilizationOrSupport: 'Posisi & Terapi Oksigen',
      immobilizationPlaceholder: 'Posisi & alat oksigen terpasang...',
    },
  },
  {
    id: 'neurologi',
    label: 'Neurologi',
    subTypes: [
      'Suspek Stroke Akut',
      'Kejang / Status Epileptikus',
      'Penurunan Kesadaran',
      'Nyeri Kepala Akut Berat',
      'Vertigo Sentral / Sinkop',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Onset / Last Known Well',
      mechanismPlaceholder: 'Jam pasti terakhir tampak normal...',
      clinicalSigns: 'Skor FAST & Defisit Fokal',
      clinicalSignsPlaceholder: 'Wajah mencong, kelemahan anggota gerak, pelo...',
      obstetricInfo: 'Riwayat Kejang / Antikoagulan',
      obstetricPlaceholder: 'Obat pengencer darah / riwayat kejang...',
      immobilizationOrSupport: 'Proteksi Jalan Napas & Head-Up',
      immobilizationPlaceholder: 'Head-up 30°, suction, pengaman...',
    },
  },
  {
    id: 'pediatri',
    label: 'Pediatri (0–18 Thn)',
    subTypes: [
      'Kejang Demam',
      'Diare Akut & Dehidrasi',
      'Sesak Napas Anak / Bronkiolitis',
      'Demam Tinggi / Suspek Sepsis',
      'Muntah / Intoleransi Cairan',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Durasi Sakit & Frekuensi',
      mechanismPlaceholder: 'Lama demam, frekuensi diare/kejang...',
      clinicalSigns: 'Penilaian PAT & Status Hidrasi',
      clinicalSignsPlaceholder: 'Appearance, work of breathing, turgor, CRT...',
      obstetricInfo: 'Asupan Minum & Diuresis',
      obstetricPlaceholder: 'Asupan ASI/minum, BAK terakhir...',
      immobilizationOrSupport: 'Tindakan Awal Berbasis BB',
      immobilizationPlaceholder: 'Kompres, akses cairan, antipiretik...',
    },
  },
  {
    id: 'obgyn',
    label: 'Kebidanan / Obgyn',
    subTypes: [
      'Preeklampsia Berat / Eklampsia',
      'Perdarahan Antepartum / Postpartum',
      'Inpartu / Partus Imminens',
      'Ketuban Pecah Dini (KPD)',
      'Nyeri Abdomen / Suspek KET',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Keluhan Utama Obstetri / Ginekologi',
      mechanismPlaceholder: 'Onset kontraksi, perdarahan, atau nyeri...',
      clinicalSigns: 'Temuan Abdomen & Jalan Lahir',
      clinicalSignsPlaceholder: 'Nyeri tekan, edema, perdarahan pervaginam...',
      obstetricInfo: 'Kesejahteraan Janin',
      obstetricPlaceholder: 'Gerak janin & kondisi ibu...',
      immobilizationOrSupport: 'Posisi & Rujukan PONEK',
      immobilizationPlaceholder: 'Miring kiri, jalur IV, siap PONEK...',
    },
  },
  {
    id: 'infeksi',
    label: 'Infeksi & Penyakit Dalam',
    subTypes: [
      'Suspek Sepsis',
      'Demam Berdarah (DBD / DSS)',
      'Krisis Hiperglikemia / Hipoglikemia',
      'Nyeri Abdomen Akut',
      'Perdarahan Saluran Cerna',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Onset Demam / Keluhan',
      mechanismPlaceholder: 'Hari demam, pola keluhan...',
      clinicalSigns: 'Tanda Infeksi / Perfusi',
      clinicalSignsPlaceholder: 'Petekie, nyeri tekan, tanda syok...',
      obstetricInfo: 'Komorbid & Riwayat Paparan',
      obstetricPlaceholder: 'DM, penyakit ginjal, kontak infeksi...',
      immobilizationOrSupport: 'Kewaspadaan & Isolasi',
      immobilizationPlaceholder: 'Kebutuhan isolasi atau lab cito...',
    },
  },
  {
    id: 'keracunan_psikiatri',
    label: 'Keracunan & Psikiatri',
    subTypes: [
      'Syok Anafilaksis / Alergi Berat',
      'Intoksikasi Obat / Zat / Gigitan',
      'Gaduh Gelisah / Psikosis Akut',
      'Risiko Menyakiti Diri',
    ],
    fieldLabels: {
      mechanismOrOnset: 'Agen Paparan & Waktu',
      mechanismPlaceholder: 'Jenis zat/obat/alergen & perkiraan waktu...',
      clinicalSigns: 'Manifestasi Klinis / Perilaku',
      clinicalSignsPlaceholder: 'Urtikaria, sesak, agitasi...',
      obstetricInfo: 'Riwayat Alergi / Psikiatri',
      obstetricPlaceholder: 'Alergi terdahulu atau riwayat terapi...',
      immobilizationOrSupport: 'Keamanan & Dekontaminasi',
      immobilizationPlaceholder: 'Ruang aman, observasi, antidotum...',
    },
  },
];

export interface TriageLevelSpec {
  id: TriageLevel;
  priorityNumber: number;
  label: string;
  categoryName: string;
  responseTarget: string;
  defaultZone: string;
  description: string;
  badgeBg: string;
  badgeText: string;
  borderClass: string;
  surfaceClass: string;
  pdfRgb: [number, number, number];
}

export const TRIAGE_LEVELS: TriageLevelSpec[] = [
  {
    id: 'merah',
    priorityNumber: 1,
    label: 'MERAH — Prioritas 1 (Resusitasi)',
    categoryName: 'Resusitasi',
    responseTarget: 'Segera (0 mnt)',
    defaultZone: 'Ruang Resusitasi / Zona Merah',
    description:
      'Mengancam nyawa langsung (gangguan A/B/C berat, syok, GCS ≤ 8, kejang aktif, eklampsia, perdarahan masif, gawat janin).',
    badgeBg: 'bg-red-600',
    badgeText: 'text-white',
    borderClass: 'border-red-300',
    surfaceClass: 'bg-red-50 text-red-900',
    pdfRgb: [220, 38, 38],
  },
  {
    id: 'oranye',
    priorityNumber: 2,
    label: 'ORANYE — Prioritas 2 (Emergensi)',
    categoryName: 'Emergensi',
    responseTarget: '≤ 10 menit',
    defaultZone: 'Zona Merah / Observasi Ketat',
    description:
      'Potensi mengancam nyawa/organ (nyeri dada tipikal, stroke akut, sesak sedang-berat, PEB, nyeri hebat 8–10).',
    badgeBg: 'bg-orange-600',
    badgeText: 'text-white',
    borderClass: 'border-orange-300',
    surfaceClass: 'bg-orange-50 text-orange-900',
    pdfRgb: [234, 88, 12],
  },
  {
    id: 'kuning',
    priorityNumber: 3,
    label: 'KUNING — Prioritas 3 (Urgensi)',
    categoryName: 'Urgensi',
    responseTarget: '≤ 30 menit',
    defaultZone: 'Zona Kuning (Bedah / Non-Bedah)',
    description:
      'Kondisi akut stabil memerlukan evaluasi segera (nyeri sedang, demam tinggi stabil, inpartu/KPD stabil).',
    badgeBg: 'bg-amber-500',
    badgeText: 'text-slate-950',
    borderClass: 'border-amber-300',
    surfaceClass: 'bg-amber-50 text-amber-950',
    pdfRgb: [217, 119, 6],
  },
  {
    id: 'hijau',
    priorityNumber: 4,
    label: 'HIJAU — Prioritas 4 (Semi-Urgensi)',
    categoryName: 'Semi-Urgensi',
    responseTarget: '≤ 60 menit',
    defaultZone: 'Zona Hijau / Fast Track IGD',
    description:
      'Kondisi ringan dengan tanda vital stabil tanpa risiko perburukan cepat.',
    badgeBg: 'bg-emerald-600',
    badgeText: 'text-white',
    borderClass: 'border-emerald-300',
    surfaceClass: 'bg-emerald-50 text-emerald-950',
    pdfRgb: [22, 163, 74],
  },
  {
    id: 'biru',
    priorityNumber: 5,
    label: 'BIRU — Prioritas 5 (Non-Urgensi)',
    categoryName: 'Non-Urgensi',
    responseTarget: '≤ 120 menit',
    defaultZone: 'Poliklinik / Edukasi Rawat Jalan',
    description:
      'Keluhan kronis stabil atau kontrol tanpa kegawatdaruratan akut.',
    badgeBg: 'bg-blue-600',
    badgeText: 'text-white',
    borderClass: 'border-blue-300',
    surfaceClass: 'bg-blue-50 text-blue-950',
    pdfRgb: [37, 99, 235],
  },
];

export const OBSTETRIC_DANGER_SIGNS = [
  'Perdarahan Pervaginam Aktif',
  'Kejang (Eklampsia)',
  'Sakit Kepala Hebat / Pandangan Kabur (PEB)',
  'Ketuban Pecah Dini (KPD)',
  'Gerakan Janin Berkurang / Tidak Terasa',
  'Kontraksi Kuat / Inpartu Kala I–II',
  'Nyeri Abdomen Akut / Suspek KET',
  'Demam / Cairan Berbau Busuk',
];

export const AIRWAY_OPTIONS = [
  'Paten / Bebas',
  'Ancaman Jalan Napas (Gargling / Snoring / Stridor)',
  'Obstruksi Parsial',
  'Obstruksi Total / Benda Asing',
  'Terpasang OPA / NPA / ETT',
];

export const BREATHING_OPTIONS = [
  'Spontan Adekuat',
  'Takipnea / Usaha Napas Meningkat',
  'Retraksi Dinding Dada / Wheezing / Ronkhi',
  'Sesak Berat / Sianosis',
  'Bradipnea / Hipoventilasi / Apnea',
];

export const CIRCULATION_OPTIONS = [
  'Nadi Kuat Teratur, Akral Hangat (CRT < 2 dtk)',
  'Takikardia / Nadi Cepat',
  'Bradikardia',
  'Nadi Lemah, Akral Dingin (CRT > 2 dtk)',
  'Perdarahan Aktif / Tanda Syok',
];

export const PLACEMENT_ZONES = [
  'Ruang Resusitasi / Zona Merah',
  'Zona Merah / Observasi Ketat',
  'Zona Kuning — Non-Bedah',
  'Zona Kuning — Bedah / Trauma',
  'Zona Hijau / Fast Track IGD',
  'Ruang PONEK / Kebidanan',
  'Ruang Isolasi IGD',
  'Ruang Dekontaminasi / Psikiatri Aman',
];

export const INTERVENTION_OPTIONS = [
  'Terapi Oksigen (Kanul / Sungkup / NRM)',
  'Akses IV & Resusitasi Cairan',
  'Monitoring EKG 12-Lead',
  'C-Spine / Imobilisasi Bidai',
  'Kontrol Perdarahan / Balut Tekan',
  'Nebulisasi Bronkodilator',
  'Cek GDS Stik Segera',
  'Posisi Miring Kiri / Protokol PONEK',
  'Antipiretik / Analgetik',
  'Konsul DPJP / Spesialis Segera',
];

export const ARRIVAL_MODES = [
  'Datang Sendiri / Keluarga',
  'Ambulans RS / Puskesmas',
  'Ambulans PSC 119 / Polisi',
  'Rujukan FKTP / Klinik',
];

export function getLocalDatetimeString(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function deriveAgeGroupFromMonths(
  ageMonths: number,
  mode: AssessmentMode
): AgeGroup {
  if (mode === 'geriatri' || ageMonths >= 720) return 'geriatri';
  if (mode === 'dewasa' || mode === 'kebidanan' || ageMonths > 216) {
    return ageMonths >= 720 ? 'geriatri' : 'dewasa';
  }
  if (ageMonths < 1) return 'neonatus';
  if (ageMonths <= 12) return 'bayi';
  return 'anak';
}

export function createEmptyForm(
  overrides?: Partial<TriageFormData>
): TriageFormData {
  return {
    id: '',
    facilityName: overrides?.facilityName ?? '',
    mrn: '',
    patientName: '',
    patientGender: 'Laki-laki',
    assessmentMode: 'dewasa',
    ageGroup: 'dewasa',
    ageDisplay: '',
    ageYears: 0,
    ageMonths: 0,
    weightKg: '',
    heightCm: '',
    headCircumferenceCm: '',
    arrivalMode: 'Datang Sendiri / Keluarga',
    arrivalTime: getLocalDatetimeString(),
    caseCategory: 'infeksi',
    caseSubType: '',
    chiefComplaint: '',
    historyPresentIllness: '',
    allergies: '',
    medications: '',
    pastMedicalHistory: '',
    lastMeal: '',
    airway: 'Paten / Bebas',
    breathing: 'Spontan Adekuat',
    circulation: 'Nadi Kuat Teratur, Akral Hangat (CRT < 2 dtk)',
    disabilityAvpu: 'A',
    gcsE: 4,
    gcsV: 5,
    gcsM: 6,
    pupilStatus: 'Isokor 3mm/3mm, Refleks Cahaya (+/+)',
    exposureNotes: '',
    vitals: {
      bpSystolic: '',
      bpDiastolic: '',
      heartRate: '',
      respiratoryRate: '',
      temperature: '',
      spo2: '',
      bloodGlucose: '',
      painScore: '0',
    },
    caseSpecific: {
      mechanismOrOnset: '',
      clinicalSigns: '',
      obstetricInfo: '',
      immobilizationOrSupport: '',
    },
    pediatricIap: {
      bmiValue: '',
      zWeightForAge: '',
      zHeightForAge: '',
      zBmiForAge: '',
      nutritionStatus: '',
      idealWeightKg: '',
      fluidMaintenanceMlDay: '',
      iapNotes: '',
    },
    obstetricData: {
      gravida: '',
      para: '',
      abortus: '',
      hpht: '',
      gestationalWeeks: '',
      fetalHeartRate: '',
      tfuCm: '',
      fetalPresentation: 'Belum Diperiksa',
      contractions: 'Tidak Ada',
      bleeding: 'Tidak Ada',
      amnioticFluid: 'Utuh / Tidak Keluar',
      cervixDilation: '',
      dangerSigns: [],
      maternalNotes: '',
    },
    triageLevel: 'hijau',
    recommendedLevel: 'hijau',
    overrideReason: '',
    placementZone: 'Zona Hijau / Fast Track IGD',
    interventions: [],
    interventionNotes: '',
    clinicianName: overrides?.clinicianName ?? '',
    clinicianRole: overrides?.clinicianRole ?? 'Perawat Triase IGD',
    shift: overrides?.shift ?? 'Pagi',
    recordState: 'editable',
    ...overrides,
  };
}

export type VitalStatus = 'normal' | 'warning' | 'critical';

export interface TriageEvaluationResult {
  recommendedLevel: TriageLevel;
  reasons: string[];
  vitalStatuses: {
    bpSystolic: VitalStatus;
    heartRate: VitalStatus;
    respiratoryRate: VitalStatus;
    temperature: VitalStatus;
    spo2: VitalStatus;
  };
}

function parseNumeric(val: string): number | null {
  if (!val || !val.trim()) return null;
  const cleaned = val.replace(',', '.').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function evaluateTriageRecommendation(
  form: TriageFormData
): TriageEvaluationResult {
  const ageSpec =
    AGE_GROUPS.find((a) => a.id === form.ageGroup) || AGE_GROUPS[3];
  const ref = ageSpec.vitalsRef;

  const reasons: string[] = [];
  let maxSeverity = 4;
  const elevate = (level: number, reason: string) => {
    if (level < maxSeverity) maxSeverity = level;
    reasons.push(reason);
  };

  if (
    form.airway.includes('Obstruksi Total') ||
    form.airway.includes('Ancaman') ||
    form.airway.includes('Obstruksi Parsial')
  ) {
    elevate(1, `Gangguan Airway: ${form.airway}`);
  }

  if (
    form.breathing.includes('Sesak Berat') ||
    form.breathing.includes('Apnea')
  ) {
    elevate(1, `Gangguan Breathing berat: ${form.breathing}`);
  } else if (
    form.breathing.includes('Takipnea') ||
    form.breathing.includes('Retraksi')
  ) {
    elevate(2, `Peningkatan usaha napas: ${form.breathing}`);
  }

  if (
    form.circulation.includes('Lemah') ||
    form.circulation.includes('Perdarahan Aktif')
  ) {
    elevate(1, `Gangguan sirkulasi/perfusi: ${form.circulation}`);
  } else if (
    form.circulation.includes('Takikardia') ||
    form.circulation.includes('Bradikardia')
  ) {
    elevate(2, `Perubahan irama/nadi: ${form.circulation}`);
  }

  const gcsTotal = form.gcsE + form.gcsV + form.gcsM;
  if (gcsTotal <= 8 || form.disabilityAvpu === 'U' || form.disabilityAvpu === 'P') {
    elevate(1, `Penurunan kesadaran berat (GCS ${gcsTotal}, AVPU: ${form.disabilityAvpu})`);
  } else if (gcsTotal <= 13 || form.disabilityAvpu === 'V') {
    elevate(2, `Penurunan kesadaran sedang (GCS ${gcsTotal}, AVPU: ${form.disabilityAvpu})`);
  }

  const vitalStatuses: TriageEvaluationResult['vitalStatuses'] = {
    bpSystolic: 'normal',
    heartRate: 'normal',
    respiratoryRate: 'normal',
    temperature: 'normal',
    spo2: 'normal',
  };

  const spo2 = parseNumeric(form.vitals.spo2);
  if (spo2 !== null) {
    if (spo2 < 90) {
      vitalStatuses.spo2 = 'critical';
      elevate(1, `Hipoksemia berat (SpO2 ${spo2}%)`);
    } else if (spo2 < ref.spo2Min) {
      vitalStatuses.spo2 = 'warning';
      elevate(2, `Desaturasi oksigen (SpO2 ${spo2}% < ${ref.spo2Min}%)`);
    }
  }

  const sbp = parseNumeric(form.vitals.bpSystolic);
  const dbp = parseNumeric(form.vitals.bpDiastolic);
  if (sbp !== null) {
    if (sbp < ref.sbp[0] - 10) {
      vitalStatuses.bpSystolic = 'critical';
      elevate(1, `Hipotensi signifikan (${sbp} mmHg)`);
    } else if (sbp < ref.sbp[0]) {
      vitalStatuses.bpSystolic = 'warning';
      elevate(2, `TD di bawah rentang normal usia (${sbp} mmHg)`);
    } else if (sbp >= 180) {
      vitalStatuses.bpSystolic = 'critical';
      elevate(2, `Hipertensi berat (${sbp} mmHg)`);
    } else if (sbp > ref.sbp[1]) {
      vitalStatuses.bpSystolic = 'warning';
      elevate(3, `Tekanan darah meningkat (${sbp} mmHg)`);
    }
  }

  const hr = parseNumeric(form.vitals.heartRate);
  if (hr !== null) {
    if (hr > ref.hr[1] + 25 || hr < ref.hr[0] - 15) {
      vitalStatuses.heartRate = 'critical';
      elevate(1, `Nadi ekstrem untuk usia (${hr} x/mnt)`);
    } else if (hr > ref.hr[1] || hr < ref.hr[0]) {
      vitalStatuses.heartRate = 'warning';
      elevate(3, `Nadi di luar rentang normal (${hr} x/mnt)`);
    }
  }

  const rr = parseNumeric(form.vitals.respiratoryRate);
  if (rr !== null) {
    if (rr > ref.rr[1] + 12 || rr < ref.rr[0] - 4) {
      vitalStatuses.respiratoryRate = 'critical';
      elevate(1, `Frekuensi napas kritis untuk usia (${rr} x/mnt)`);
    } else if (rr > ref.rr[1] || rr < ref.rr[0]) {
      vitalStatuses.respiratoryRate = 'warning';
      elevate(2, `Frekuensi napas abnormal untuk usia (${rr} x/mnt)`);
    }
  }

  const temp = parseNumeric(form.vitals.temperature);
  if (temp !== null) {
    if (temp >= 39.5 || temp < 35.5) {
      vitalStatuses.temperature = 'critical';
      elevate(2, `Suhu ekstrem (${temp} °C)`);
    } else if (temp >= 38.0 || temp < ref.temp[0]) {
      vitalStatuses.temperature = 'warning';
      elevate(3, `Demam / hipotermia ringan (${temp} °C)`);
    }
  }

  const pain = parseNumeric(form.vitals.painScore);
  if (pain !== null) {
    if (pain >= 8) {
      elevate(2, `Nyeri hebat (Skor ${pain}/10)`);
    } else if (pain >= 4) {
      elevate(3, `Nyeri sedang (Skor ${pain}/10)`);
    }
  }

  // Pediatric 0-18y checks
  if (form.ageGroup === 'neonatus' && temp !== null && temp >= 38.0) {
    elevate(2, 'Demam pada neonatus memerlukan evaluasi emergensi segera');
  }
  if (form.assessmentMode === 'pediatri_0_18') {
    const pedCalc = calculatePediatricIap({
      ageMonths: form.ageMonths,
      gender: form.patientGender,
      weightKg: parseNumeric(form.weightKg),
      heightCm: parseNumeric(form.heightCm),
      temperatureC: temp,
    });
    if (
      (pedCalc.zBmiForAge !== null && pedCalc.zBmiForAge < -3) ||
      (pedCalc.zWeightForAge !== null && pedCalc.zWeightForAge < -3)
    ) {
      elevate(2, 'Status gizi buruk berat (Z-Score < -3 SD) memerlukan kewaspadaan dini');
    }
  }

  // Obstetric / Maternal checks
  if (form.assessmentMode === 'kebidanan' || form.caseCategory === 'obgyn') {
    const ob = form.obstetricData;
    const djj = parseNumeric(ob.fetalHeartRate);
    if (djj !== null && (djj < 110 || djj > 160)) {
      elevate(1, `Gawat janin: DJJ ${djj} x/mnt (normal 110–160 x/mnt)`);
    }
    if (ob.bleeding.includes('Masif')) {
      elevate(1, 'Perdarahan obstetri masif / aktif');
    } else if (ob.bleeding.includes('Sedang')) {
      elevate(2, 'Perdarahan pervaginam sedang');
    }
    if (ob.dangerSigns.includes('Kejang (Eklampsia)')) {
      elevate(1, 'Eklampsia / kejang pada kehamilan');
    }
    if (
      ob.dangerSigns.includes('Sakit Kepala Hebat / Pandangan Kabur (PEB)') ||
      (sbp !== null && sbp >= 160) ||
      (dbp !== null && dbp >= 110)
    ) {
      elevate(2, 'Suspek Preeklampsia Berat (PEB) — evaluasi PONEK segera');
    }
    if (
      ob.dangerSigns.includes('Ketuban Pecah Dini (KPD)') ||
      ob.dangerSigns.includes('Kontraksi Kuat / Inpartu Kala I–II') ||
      ob.dangerSigns.includes('Gerakan Janin Berkurang / Tidak Terasa')
    ) {
      elevate(2, 'Tanda bahaya / persalinan aktif kebidanan');
    }
  }

  const levelMap: Record<number, TriageLevel> = {
    1: 'merah',
    2: 'oranye',
    3: 'kuning',
    4: 'hijau',
    5: 'biru',
  };

  if (reasons.length === 0) {
    reasons.push('ABCDE dan tanda vital dalam batas normal.');
  }

  return {
    recommendedLevel: levelMap[maxSeverity] || 'hijau',
    reasons,
    vitalStatuses,
  };
}

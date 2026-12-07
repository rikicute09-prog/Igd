import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { calculatePediatricIap } from '../data/growthReference';
import {
  AGE_GROUPS,
  CASE_CATEGORIES,
  TRIAGE_LEVELS,
} from '../data/triageConfig';
import { TriageFormData } from '../types/triage';

export const LETTERHEAD_IMAGE_PATH =
  '/assets/aistudio/IMG_20261207_142341_dd180415.jpg';

interface LoadedLetterhead {
  dataUrl: string;
  width: number;
  height: number;
}

async function loadLetterheadDataUrl(): Promise<LoadedLetterhead | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(null);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.95),
          width: w,
          height: h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = LETTERHEAD_IMAGE_PATH;
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatArrivalTime(raw: string): string {
  if (!raw) return '-';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTriageSpec(level: TriageFormData['triageLevel']) {
  return TRIAGE_LEVELS.find((t) => t.id === level) || TRIAGE_LEVELS[3];
}

export function getAgeSpec(ageGroup: TriageFormData['ageGroup']) {
  return AGE_GROUPS.find((a) => a.id === ageGroup) || AGE_GROUPS[3];
}

export function getCaseSpec(caseCategory: TriageFormData['caseCategory']) {
  return (
    CASE_CATEGORIES.find((c) => c.id === caseCategory) || CASE_CATEGORIES[6]
  );
}

function parseNum(val: string): number | null {
  if (!val || !val.trim()) return null;
  const n = Number(val.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function getPediatricComputed(record: TriageFormData) {
  return calculatePediatricIap({
    ageMonths: record.ageMonths,
    gender: record.patientGender,
    weightKg: parseNum(record.weightKg),
    heightCm: parseNum(record.heightCm),
    temperatureC: parseNum(record.vitals.temperature),
  });
}

export function formatWhatsAppMessage(record: TriageFormData): string {
  const triageSpec = getTriageSpec(record.triageLevel);
  const ageSpec = getAgeSpec(record.ageGroup);
  const caseSpec = getCaseSpec(record.caseCategory);
  const gcsTotal = record.gcsE + record.gcsV + record.gcsM;
  const bp =
    record.vitals.bpSystolic || record.vitals.bpDiastolic
      ? `${record.vitals.bpSystolic || '-'}/${record.vitals.bpDiastolic || '-'} mmHg`
      : '-';

  const isPediatric = record.assessmentMode === 'pediatri_0_18';
  const isObstetric =
    record.assessmentMode === 'kebidanan' || record.caseCategory === 'obgyn';

  const lines = [
    `*LAPORAN TRIASE IGD — ${triageSpec.label.toUpperCase()}*`,
    `Faskes: ${record.facilityName || '-'}`,
    `Waktu Datang: ${formatArrivalTime(record.arrivalTime)} (${record.arrivalMode})`,
    '',
    '*1. IDENTITAS & KASUS*',
    `Nama / No. RM: ${record.patientName || '-'} (${record.mrn || 'Tanpa RM'})`,
    `JK / Usia: ${record.patientGender} · ${ageSpec.label} (${record.ageDisplay || `${record.ageYears} thn`})`,
    `BB / TB: ${record.weightKg ? `${record.weightKg} kg` : '-'} / ${record.heightCm ? `${record.heightCm} cm` : '-'}`,
    `Kasus Klinis: ${caseSpec.label}${record.caseSubType ? ` — ${record.caseSubType}` : ''}`,
    `Keluhan Utama: ${record.chiefComplaint || '-'}`,
    '',
    '*2. PENGKAJIAN PRIMER (ABCDE) & TANDA VITAL*',
    `• Airway: ${record.airway}`,
    `• Breathing: ${record.breathing}`,
    `• Circulation: ${record.circulation}`,
    `• Disability: AVPU ${record.disabilityAvpu} | GCS ${gcsTotal} (E${record.gcsE} V${record.gcsV} M${record.gcsM})`,
    `• TD: ${bp} | Nadi: ${record.vitals.heartRate || '-'} x/mnt | RR: ${record.vitals.respiratoryRate || '-'} x/mnt`,
    `• Suhu: ${record.vitals.temperature || '-'} °C | SpO2: ${record.vitals.spo2 || '-'}% | GDS: ${record.vitals.bloodGlucose || '-'} mg/dL | Nyeri: ${record.vitals.painScore || '0'}/10`,
  ];

  if (isPediatric) {
    const ped = getPediatricComputed(record);
    lines.push(
      '',
      '*3. PENGKAJIAN ANAK 0–18 THN (IAP & WHO)*',
      `• Z-Score WHO/IAP: BB/U ${ped.zWeightForAge ?? '-'} SD | TB/U ${ped.zHeightForAge ?? '-'} SD | IMT/U ${ped.zBmiForAge ?? '-'} SD`,
      `• Status Gizi: ${ped.nutritionStatus}`,
      `• Cairan Rumatan: ${ped.fluidMaintenanceMlDay ? `${ped.fluidMaintenanceMlDay} ml/24j` : '-'} | Bolus 10–20 ml/kg: ${ped.bolus10Ml ?? '-'}-${ped.bolus20Ml ?? '-'} ml`
    );
  }

  if (isObstetric) {
    const ob = record.obstetricData;
    lines.push(
      '',
      '*3. PENGKAJIAN KHUSUS KEBIDANAN*',
      `• Status Obstetri: G${ob.gravida || '-'} P${ob.para || '-'} A${ob.abortus || '-'} | UK: ${ob.gestationalWeeks || '-'}`,
      `• DJJ: ${ob.fetalHeartRate || '-'} x/mnt | TFU: ${ob.tfuCm || '-'} cm | Presentasi: ${ob.fetalPresentation}`,
      `• His: ${ob.contractions} | Perdarahan: ${ob.bleeding} | Ketuban: ${ob.amnioticFluid}`,
      ...(ob.dangerSigns.length > 0
        ? [`• Tanda Bahaya: ${ob.dangerSigns.join(', ')}`]
        : [])
    );
  }

  if (
    record.redObservation &&
    (record.triageLevel === 'merah' ||
      (record.redObservation.entries?.length ?? 0) > 0)
  ) {
    const obs = record.redObservation;
    lines.push(
      '',
      '*LEMBAR OBSERVASI TRIASE MERAH (RESUSITASI)*',
      `• Interval: ${obs.monitoringInterval} | Jalan Napas: ${obs.airwaySupport} | Akses IV: ${obs.ivAccess}`,
      ...(obs.resuscitationTeam
        ? [`• Tim/DPJP Resusitasi: ${obs.resuscitationTeam}`]
        : []),
      `• Rencana Disposisi: ${obs.dispositionTarget || '-'}`
    );
    if (obs.entries.length > 0) {
      obs.entries.forEach((e, i) => {
        lines.push(
          `  ${i + 1}. [${e.observedAt || '-'}] Kesadaran: ${e.consciousnessGcs || '-'} | TD: ${e.bp || '-'} | N: ${e.hr || '-'} | RR: ${e.rr || '-'} | SpO2: ${e.spo2 || '-'}% | Terapi: ${e.therapyGiven || '-'}${e.notes ? ` | Ket: ${e.notes}` : ''}`
        );
      });
    }
  }

  lines.push(
    '',
    '*KEPUTUSAN & TINDAKAN AWAL*',
    `• Target Respon: ${triageSpec.responseTarget}`,
    `• Penempatan: ${record.placementZone || '-'}`,
    `• Tindakan: ${record.interventions.length > 0 ? record.interventions.join(', ') : '-'}`,
    ...(record.interventionNotes ? [`• Catatan: ${record.interventionNotes}`] : []),
    '',
    `Petugas Triase: ${record.clinicianName || '-'} (${record.clinicianRole || 'Petugas IGD'} · Shift ${record.shift})`
  );

  return lines.join('\n');
}

export function normalizeIndonesianPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeIndonesianPhone(phone);
  const encoded = encodeURIComponent(message);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function formatMedicalDocumentText(record: TriageFormData): string {
  const triageSpec = getTriageSpec(record.triageLevel);
  const ageSpec = getAgeSpec(record.ageGroup);
  const caseSpec = getCaseSpec(record.caseCategory);
  const gcsTotal = record.gcsE + record.gcsV + record.gcsM;
  const bp =
    record.vitals.bpSystolic || record.vitals.bpDiastolic
      ? `${record.vitals.bpSystolic || '-'}/${record.vitals.bpDiastolic || '-'} mmHg`
      : '-';

  const isPediatric = record.assessmentMode === 'pediatri_0_18';
  const isObstetric =
    record.assessmentMode === 'kebidanan' || record.caseCategory === 'obgyn';

  const sections = [
    `REKAM MEDIS PENGKAJIAN TRIASE IGD`,
    `Fasilitas Kesehatan : ${record.facilityName || '-'}`,
    `Tanggal / Jam Datang: ${formatArrivalTime(record.arrivalTime)} (${record.arrivalMode})`,
    `No. Rekam Medis     : ${record.mrn || '-'}`,
    `Nama Pasien         : ${record.patientName || '-'} (${record.patientGender})`,
    `Usia / BB / TB      : ${ageSpec.label} (${record.ageDisplay || `${record.ageYears} thn`}) / ${record.weightKg ? `${record.weightKg} kg` : '-'} / ${record.heightCm ? `${record.heightCm} cm` : '-'}`,
    ``,
    `S (SUBJECTIVE / ANAMNESIS)`,
    `- Kategori Kasus : ${caseSpec.label}${record.caseSubType ? ` — ${record.caseSubType}` : ''}`,
    `- Keluhan Utama  : ${record.chiefComplaint || '-'}`,
    `- Riwayat Penyakit Sekarang: ${record.historyPresentIllness || '-'}`,
    `- Alergi / Obat / RPD      : ${record.allergies || '-'} / ${record.medications || '-'} / ${record.pastMedicalHistory || '-'}`,
    ``,
    `O (OBJECTIVE / ABCDE & TANDA VITAL)`,
    `- Airway     : ${record.airway}`,
    `- Breathing  : ${record.breathing}`,
    `- Circulation: ${record.circulation}`,
    `- Disability : AVPU ${record.disabilityAvpu}, GCS ${gcsTotal} (E${record.gcsE} V${record.gcsV} M${record.gcsM}), Pupil: ${record.pupilStatus || '-'}`,
    `- Exposure   : ${record.exposureNotes || '-'}`,
    `- Tanda Vital: TD ${bp}, Nadi ${record.vitals.heartRate || '-'} x/mnt, RR ${record.vitals.respiratoryRate || '-'} x/mnt, Suhu ${record.vitals.temperature || '-'} °C, SpO2 ${record.vitals.spo2 || '-'}%, GDS ${record.vitals.bloodGlucose || '-'} mg/dL, Nyeri ${record.vitals.painScore || '0'}/10`,
  ];

  if (isPediatric) {
    const ped = getPediatricComputed(record);
    sections.push(
      ``,
      `PENGKAJIAN PEDIATRI 0–18 TAHUN (IAP & GRAFIK WHO)`,
      `- Referensi     : ${ped.referenceStandard}`,
      `- Z-Score BB/U  : ${ped.zWeightForAge ?? '-'} SD | TB/U: ${ped.zHeightForAge ?? '-'} SD | IMT/U: ${ped.zBmiForAge ?? '-'} SD`,
      `- Status Gizi   : ${ped.nutritionStatus}`,
      `- Cairan Rumatan: ${ped.fluidMaintenanceMlDay ? `${ped.fluidMaintenanceMlDay} ml/24 jam` : '-'} | Bolus 10-20 ml/kg: ${ped.bolus10Ml ?? '-'}-${ped.bolus20Ml ?? '-'} ml`,
      `- BBI / BSA / ETT: ${ped.idealWeightKg} kg / ${ped.bsaMosteller ?? '-'} m2 / ETT ${ped.ettUncuffedMm} mm`
    );
  }

  if (isObstetric) {
    const ob = record.obstetricData;
    sections.push(
      ``,
      `PENGKAJIAN KHUSUS KEBIDANAN (PONEK)`,
      `- Status Obstetri : G${ob.gravida || '-'} P${ob.para || '-'} A${ob.abortus || '-'} | HPHT: ${ob.hpht || '-'} | UK: ${ob.gestationalWeeks || '-'}`,
      `- DJJ / TFU       : ${ob.fetalHeartRate || '-'} x/mnt / ${ob.tfuCm || '-'} cm | Presentasi: ${ob.fetalPresentation}`,
      `- His / Perdarahan: ${ob.contractions} / ${ob.bleeding}`,
      `- Ketuban / VT    : ${ob.amnioticFluid} / ${ob.cervixDilation || '-'}`,
      `- Tanda Bahaya    : ${ob.dangerSigns.length > 0 ? ob.dangerSigns.join(', ') : '-'}`,
      `- Catatan Maternal: ${ob.maternalNotes || '-'}`
    );
  }

  if (
    record.redObservation &&
    (record.triageLevel === 'merah' ||
      (record.redObservation.entries?.length ?? 0) > 0)
  ) {
    const obs = record.redObservation;
    sections.push(
      ``,
      `LEMBAR OBSERVASI TRIASE MERAH (RUANG RESUSITASI)`,
      `- Interval / Jalan Napas : ${obs.monitoringInterval} / ${obs.airwaySupport}`,
      `- Akses Vaskular / Tim  : ${obs.ivAccess} / ${obs.resuscitationTeam || '-'}`,
      `- Rencana Disposisi     : ${obs.dispositionTarget || '-'}`
    );
    if (obs.entries.length > 0) {
      obs.entries.forEach((e, idx) => {
        sections.push(
          `  #${idx + 1} [${e.observedAt || '-'}] GCS/Kesadaran: ${e.consciousnessGcs || '-'} | TD: ${e.bp || '-'} | HR: ${e.hr || '-'} | RR: ${e.rr || '-'} | SpO2: ${e.spo2 || '-'}% | Suhu: ${e.temp || '-'} C | Urine: ${e.urineOutputMl || '-'} ml | Perfusi: ${e.pupilAndPerfusion || '-'} | Terapi: ${e.therapyGiven || '-'} | Respon: ${e.notes || '-'} (${e.evaluator || '-'})`
        );
      });
    } else {
      sections.push(`  - Belum ada baris observasi serial tercatat.`);
    }
  }

  sections.push(
    ``,
    `A (ASSESSMENT / KATEGORI TRIASE)`,
    `- Prioritas Triase : ${triageSpec.label}`,
    `- Target Respon    : ${triageSpec.responseTarget}`,
    `- Zona Penempatan  : ${record.placementZone || '-'}`,
    ``,
    `P (PLAN / TINDAKAN AWAL IGD)`,
    `- Tindakan Awal : ${record.interventions.length > 0 ? record.interventions.join('; ') : '-'}`,
    `- Catatan Tambahan: ${record.interventionNotes || '-'}`,
    ``,
    `Petugas Pengkaji: ${record.clinicianName || '-'} — ${record.clinicianRole || '-'} (Shift ${record.shift})`
  );

  return sections.join('\n');
}

function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const internal = doc as unknown as { lastAutoTable?: { finalY: number } };
  return internal.lastAutoTable?.finalY ?? fallback;
}

export async function exportTriagePdf(
  record: TriageFormData,
  customAddendum?: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const triageSpec = getTriageSpec(record.triageLevel);
  const ageSpec = getAgeSpec(record.ageGroup);
  const caseSpec = getCaseSpec(record.caseCategory);
  const gcsTotal = record.gcsE + record.gcsV + record.gcsM;
  const pageWidth = doc.internal.pageSize.getWidth();
  const kop = await loadLetterheadDataUrl();

  let bannerY = 27;

  if (kop) {
    const imgW = pageWidth - 24;
    const imgH = Math.min(34, (kop.height / kop.width) * imgW);
    doc.addImage(kop.dataUrl, 'JPEG', 12, 6, imgW, imgH);
    const lineY = 6 + imgH + 2;
    doc.setDrawColor(15, 118, 110);
    doc.setLineWidth(0.6);
    doc.line(12, lineY, pageWidth - 12, lineY);

    const titleY = lineY + 6;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('LEMBAR PENGKAJIAN TRIASE IGD', 14, titleY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `No. RM: ${record.mrn || '-'}  |  Datang: ${formatArrivalTime(record.arrivalTime)}`,
      pageWidth - 14,
      titleY,
      { align: 'right' }
    );
    bannerY = titleY + 4;
  } else {
    // Fallback Header bar when letterhead fails to load
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('LEMBAR PENGKAJIAN TRIASE IGD', 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `${record.facilityName || 'Instalasi Gawat Darurat'} · Dokumentasi Medis Terstruktur`,
      14,
      16
    );
    doc.text(`No. RM: ${record.mrn || '-'}`, pageWidth - 14, 10, {
      align: 'right',
    });
    doc.text(
      `Datang: ${formatArrivalTime(record.arrivalTime)}`,
      pageWidth - 14,
      16,
      { align: 'right' }
    );
  }

  // Triage priority banner
  const [r, g, b] = triageSpec.pdfRgb;
  doc.setFillColor(r, g, b);
  doc.roundedRect(14, bannerY, pageWidth - 28, 11, 1.5, 1.5, 'F');
  doc.setTextColor(
    record.triageLevel === 'kuning' ? 15 : 255,
    record.triageLevel === 'kuning' ? 23 : 255,
    record.triageLevel === 'kuning' ? 42 : 255
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(triageSpec.label, 18, bannerY + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Respon: ${triageSpec.responseTarget}  |  Zona: ${record.placementZone || '-'}`,
    pageWidth - 18,
    bannerY + 7,
    { align: 'right' }
  );

  // Table 1: Identitas & Kasus
  autoTable(doc, {
    startY: bannerY + 15,
    theme: 'grid',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2 },
    head: [['1. IDENTITAS PASIEN & KASUS KLINIS', '']],
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
    body: [
      ['Nama Pasien / JK', `${record.patientName || '-'} (${record.patientGender})`],
      [
        'Usia / Antropometri',
        `${ageSpec.label} (${record.ageDisplay || `${record.ageYears} thn`}) · BB: ${record.weightKg ? `${record.weightKg} kg` : '-'} · TB/PB: ${record.heightCm ? `${record.heightCm} cm` : '-'}`,
      ],
      ['Cara Datang', record.arrivalMode || '-'],
      [
        'Kasus Klinis',
        `${caseSpec.label}${record.caseSubType ? ` — ${record.caseSubType}` : ''}`,
      ],
      ['Keluhan Utama', record.chiefComplaint || '-'],
      [
        'Anamnesis Ringkas',
        `RPS: ${record.historyPresentIllness || '-'} | Alergi: ${record.allergies || '-'} | RPD: ${record.pastMedicalHistory || '-'}`,
      ],
    ],
  });

  // Table 2: ABCDE & Vital Signs
  const bpText =
    record.vitals.bpSystolic || record.vitals.bpDiastolic
      ? `${record.vitals.bpSystolic || '-'}/${record.vitals.bpDiastolic || '-'} mmHg`
      : '-';

  autoTable(doc, {
    startY: getLastAutoTableY(doc, 88) + 4,
    theme: 'grid',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2 },
    head: [['2. PENGKAJIAN PRIMER (ABCDE) & TANDA VITAL', 'HASIL', 'REFERENSI']],
    body: [
      ['Airway / Breathing', `${record.airway} | ${record.breathing}`, 'Jalan napas paten'],
      ['Circulation', record.circulation, 'Nadi kuat, CRT < 2 dtk'],
      [
        'Disability & Pupil',
        `AVPU ${record.disabilityAvpu} · GCS ${gcsTotal} (E${record.gcsE}V${record.gcsV}M${record.gcsM}) · ${record.pupilStatus || '-'}`,
        'GCS 15, Isokor',
      ],
      ['Exposure', record.exposureNotes || '-', '-'],
      ['Tekanan Darah', bpText, ageSpec.vitalsRef.sbpLabel],
      ['Nadi / RR', `${record.vitals.heartRate || '-'} x/mnt  |  ${record.vitals.respiratoryRate || '-'} x/mnt`, `${ageSpec.vitalsRef.hrLabel} | ${ageSpec.vitalsRef.rrLabel}`],
      ['Suhu / SpO2 / GDS / Nyeri', `${record.vitals.temperature || '-'} °C | ${record.vitals.spo2 || '-'}% | GDS ${record.vitals.bloodGlucose || '-'} | Nyeri ${record.vitals.painScore || '0'}/10`, `${ageSpec.vitalsRef.tempLabel} | ≥${ageSpec.vitalsRef.spo2Min}%`],
    ],
  });

  // Conditional Table: Pediatric 0-18y IAP & WHO
  if (record.assessmentMode === 'pediatri_0_18') {
    const ped = getPediatricComputed(record);
    autoTable(doc, {
      startY: getLastAutoTableY(doc, 140) + 4,
      theme: 'grid',
      headStyles: {
        fillColor: [240, 253, 250],
        textColor: [15, 118, 110],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2 },
      head: [['3. PENGKAJIAN ANAK 0–18 TAHUN (IAP & GRAFIK PERTUMBUHAN WHO)', '']],
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold', fillColor: [248, 250, 252] },
        1: { cellWidth: 'auto' },
      },
      body: [
        ['Standar Acuan', `${ped.referenceStandard} (${record.ageMonths} bulan)`],
        [
          'Z-Score WHO / IAP',
          `BB/U: ${ped.zWeightForAge ?? '-'} SD  |  TB/U: ${ped.zHeightForAge ?? '-'} SD  |  IMT/U: ${ped.zBmiForAge ?? '-'} SD (IMT ${ped.bmi ?? '-'} kg/m²)`,
        ],
        ['Status Gizi & Perawakan', `${ped.nutritionStatus} · ${ped.heightStatus}`],
        [
          'Cairan Rumatan (Holliday-Segar)',
          ped.fluidMaintenanceMlDay
            ? `${ped.fluidMaintenanceMlDay} ml/24 jam (${Math.round(ped.fluidMaintenanceMlDay / 24)} ml/jam)${
                ped.fluidFeverAdjustedMlDay &&
                ped.fluidFeverAdjustedMlDay !== ped.fluidMaintenanceMlDay
                  ? ` · Koreksi demam: ${ped.fluidFeverAdjustedMlDay} ml/24 jam`
                  : ''
              }`
            : '-',
        ],
        [
          'Resusitasi & Jalan Napas',
          `Bolus 10–20 ml/kg: ${ped.bolus10Ml ?? '-'}–${ped.bolus20Ml ?? '-'} ml  |  BBI: ${ped.idealWeightKg} kg  |  BSA: ${ped.bsaMosteller ?? '-'} m²  |  ETT: ${ped.ettUncuffedMm} mm`,
        ],
      ],
    });
  }

  // Conditional Table: Obstetric PONEK
  if (record.assessmentMode === 'kebidanan' || record.caseCategory === 'obgyn') {
    const ob = record.obstetricData;
    autoTable(doc, {
      startY: getLastAutoTableY(doc, 140) + 4,
      theme: 'grid',
      headStyles: {
        fillColor: [254, 242, 242],
        textColor: [153, 27, 27],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2 },
      head: [['PENGKAJIAN KHUSUS KEBIDANAN & MATERNAL (PONEK)', '']],
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold', fillColor: [248, 250, 252] },
        1: { cellWidth: 'auto' },
      },
      body: [
        [
          'Status Obstetri & UK',
          `G${ob.gravida || '-'} P${ob.para || '-'} A${ob.abortus || '-'}  ·  HPHT: ${ob.hpht || '-'}  ·  Usia Kehamilan: ${ob.gestationalWeeks || '-'}`,
        ],
        [
          'Janin (DJJ / TFU / Letak)',
          `DJJ: ${ob.fetalHeartRate || '-'} x/mnt  ·  TFU: ${ob.tfuCm || '-'} cm  ·  Presentasi: ${ob.fetalPresentation}`,
        ],
        [
          'Kontraksi, Perdarahan & Ketuban',
          `His: ${ob.contractions}  ·  Perdarahan: ${ob.bleeding}  ·  Ketuban: ${ob.amnioticFluid}  ·  VT: ${ob.cervixDilation || '-'}`,
        ],
        [
          'Tanda Bahaya Kebidanan',
          ob.dangerSigns.length > 0 ? ob.dangerSigns.join(', ') : 'Tidak ada',
        ],
        ['Catatan Kebidanan', ob.maternalNotes || '-'],
      ],
    });
  }

  // Final Table: Tindakan & Petugas
  const interventionBody: [string, string][] = [
    [
      'Tindakan Awal IGD',
      record.interventions.length > 0 ? record.interventions.join('; ') : '-',
    ],
    ['Catatan Klinis / Instruksi', record.interventionNotes || '-'],
  ];
  if (customAddendum && customAddendum.trim()) {
    interventionBody.push(['Ringkasan Tambahan (Diedit)', customAddendum.trim()]);
  }
  interventionBody.push([
    'Petugas Pengkaji',
    `${record.clinicianName || '-'} (${record.clinicianRole || 'Petugas IGD'} · Shift ${record.shift})`,
  ]);

  autoTable(doc, {
    startY: getLastAutoTableY(doc, 190) + 4,
    theme: 'grid',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2 },
    head: [['KEPUTUSAN TINDAKAN & PENGESAHAN', '']],
    columnStyles: {
      0: { cellWidth: 54, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
    body: interventionBody,
  });

  // Conditional Table: Lembar Observasi Triase Merah
  if (
    record.redObservation &&
    (record.triageLevel === 'merah' ||
      (record.redObservation.entries?.length ?? 0) > 0)
  ) {
    const obs = record.redObservation;
    autoTable(doc, {
      startY: getLastAutoTableY(doc, 220) + 4,
      theme: 'grid',
      headStyles: {
        fillColor: [254, 226, 226],
        textColor: [153, 27, 27],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      bodyStyles: { fontSize: 8, textColor: [30, 41, 59], cellPadding: 2 },
      head: [['LEMBAR OBSERVASI TRIASE MERAH (RUANG RESUSITASI)', '']],
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold', fillColor: [254, 242, 242] },
        1: { cellWidth: 'auto' },
      },
      body: [
        [
          'Dukungan & Akses',
          `Interval: ${obs.monitoringInterval}  ·  Jalan Napas: ${obs.airwaySupport}  ·  Akses IV: ${obs.ivAccess}`,
        ],
        [
          'Tim Resusitasi & Disposisi',
          `DPJP/Tim: ${obs.resuscitationTeam || '-'}  ·  Disposisi: ${obs.dispositionTarget || '-'}`,
        ],
      ],
    });

    if (obs.entries.length > 0) {
      autoTable(doc, {
        startY: getLastAutoTableY(doc, 240) + 2,
        theme: 'grid',
        headStyles: {
          fillColor: [220, 38, 38],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 7.5,
        },
        bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59], cellPadding: 1.8 },
        head: [
          [
            'Jam',
            'Kesadaran / GCS',
            'TD / Nadi / RR / SpO2 / Suhu',
            'Perfusi & Urine',
            'Terapi / Respon Klinis',
            'Petugas',
          ],
        ],
        body: obs.entries.map((e) => [
          e.observedAt || '-',
          e.consciousnessGcs || '-',
          `TD: ${e.bp || '-'} | N: ${e.hr || '-'} | RR: ${e.rr || '-'} | SpO2: ${e.spo2 || '-'}% | S: ${e.temp || '-'}°C`,
          `${e.pupilAndPerfusion || '-'} | Urine: ${e.urineOutputMl ? `${e.urineOutputMl} ml` : '-'}`,
          `Terapi: ${e.therapyGiven || '-'}${e.notes ? `\nRespon: ${e.notes}` : ''}`,
          e.evaluator || '-',
        ]),
      });
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageH = doc.internal.pageSize.getHeight();
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Dicetak melalui TriaseMed IGD · ${new Date().toLocaleString('id-ID')}`,
      14,
      pageH - 8
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - 14, pageH - 8, {
      align: 'right',
    });
  }

  const safeName = (record.patientName || 'Pasien')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 30);
  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`Triase_IGD_${safeName}_${dateStamp}.pdf`);
}

export async function exportEditableWordDoc(
  record: TriageFormData,
  editedText: string
): Promise<void> {
  const kop = await loadLetterheadDataUrl();
  const escaped = escapeHtml(editedText).replace(/\n/g, '<br/>');
  const safeTitleName = escapeHtml(record.patientName || 'Pasien');

  const kopBlock = kop
    ? `<div style="margin-bottom:12px;border-bottom:2px solid #0f766e;padding-bottom:8px;"><img src="${kop.dataUrl}" alt="Kop Resmi Rumah Sakit" style="width:100%;max-width:720px;height:auto;display:block;" /></div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><title>Dokumentasi Triase IGD - ${safeTitleName}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#111;margin:24px;} h1{font-size:14pt;margin:8px 0;}</style>
</head>
<body>
${kopBlock}
<h1>DOKUMENTASI MEDIS PENGKAJIAN TRIASE IGD</h1>
<div>${escaped}</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (record.patientName || 'Pasien')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 30);
  link.href = url;
  link.download = `Rekam_Triase_IGD_${safeName}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

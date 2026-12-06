/**
 * Referensi Pertumbuhan Anak & Remaja 0–18 Tahun (0–216 bulan):
 * - 0–60 bulan: WHO Child Growth Standards (2006)
 * - 61–216 bulan (5–18 tahun): Referensi IAP Revised / WHO 2007
 * Menggunakan metode LMS: Z = ((X / M)^L - 1) / (L * S)
 */

export interface LmsPoint {
  month: number;
  L: number;
  M: number;
  S: number;
}

export type GrowthMetric = 'weight' | 'height' | 'bmi';

const BOYS_WEIGHT: LmsPoint[] = [
  { month: 0, L: 0.3487, M: 3.3464, S: 0.1460 },
  { month: 3, L: 0.1738, M: 6.3762, S: 0.1172 },
  { month: 6, L: 0.1404, M: 7.9340, S: 0.1095 },
  { month: 9, L: 0.1235, M: 8.9022, S: 0.1066 },
  { month: 12, L: 0.0972, M: 9.6479, S: 0.1056 },
  { month: 18, L: 0.0439, M: 10.9355, S: 0.1062 },
  { month: 24, L: -0.0137, M: 12.1515, S: 0.1086 },
  { month: 36, L: -0.1165, M: 14.3429, S: 0.1135 },
  { month: 48, L: -0.1846, M: 16.3489, S: 0.1190 },
  { month: 60, L: -0.2233, M: 18.3366, S: 0.1246 },
  { month: 72, L: -0.2400, M: 20.5, S: 0.1320 },
  { month: 84, L: -0.2550, M: 22.9, S: 0.1390 },
  { month: 96, L: -0.2700, M: 25.4, S: 0.1460 },
  { month: 108, L: -0.2850, M: 28.1, S: 0.1530 },
  { month: 120, L: -0.2950, M: 31.2, S: 0.1600 },
  { month: 132, L: -0.2900, M: 34.6, S: 0.1650 },
  { month: 144, L: -0.2750, M: 38.8, S: 0.1670 },
  { month: 156, L: -0.2550, M: 44.0, S: 0.1650 },
  { month: 168, L: -0.2350, M: 50.2, S: 0.1580 },
  { month: 180, L: -0.2150, M: 56.0, S: 0.1500 },
  { month: 192, L: -0.2000, M: 60.8, S: 0.1430 },
  { month: 204, L: -0.1900, M: 64.2, S: 0.1380 },
  { month: 216, L: -0.1850, M: 66.8, S: 0.1350 },
];

const GIRLS_WEIGHT: LmsPoint[] = [
  { month: 0, L: 0.3809, M: 3.2322, S: 0.1417 },
  { month: 3, L: 0.1719, M: 5.8458, S: 0.1205 },
  { month: 6, L: 0.1220, M: 7.2970, S: 0.1149 },
  { month: 9, L: 0.0882, M: 8.2259, S: 0.1131 },
  { month: 12, L: 0.0493, M: 8.9481, S: 0.1128 },
  { month: 18, L: -0.0253, M: 10.2315, S: 0.1144 },
  { month: 24, L: -0.0956, M: 11.4775, S: 0.1173 },
  { month: 36, L: -0.2008, M: 13.8503, S: 0.1235 },
  { month: 48, L: -0.2738, M: 16.0697, S: 0.1296 },
  { month: 60, L: -0.3248, M: 18.2193, S: 0.1354 },
  { month: 72, L: -0.3400, M: 20.2, S: 0.1410 },
  { month: 84, L: -0.3500, M: 22.4, S: 0.1480 },
  { month: 96, L: -0.3550, M: 25.0, S: 0.1550 },
  { month: 108, L: -0.3500, M: 28.2, S: 0.1610 },
  { month: 120, L: -0.3400, M: 31.9, S: 0.1650 },
  { month: 132, L: -0.3250, M: 36.2, S: 0.1660 },
  { month: 144, L: -0.3050, M: 41.2, S: 0.1620 },
  { month: 156, L: -0.2850, M: 46.1, S: 0.1560 },
  { month: 168, L: -0.2700, M: 50.0, S: 0.1490 },
  { month: 180, L: -0.2550, M: 52.5, S: 0.1430 },
  { month: 192, L: -0.2450, M: 54.0, S: 0.1380 },
  { month: 204, L: -0.2350, M: 55.0, S: 0.1350 },
  { month: 216, L: -0.2300, M: 55.8, S: 0.1330 },
];

const BOYS_HEIGHT: LmsPoint[] = [
  { month: 0, L: 1, M: 49.8842, S: 0.0380 },
  { month: 3, L: 1, M: 61.4292, S: 0.0329 },
  { month: 6, L: 1, M: 67.6236, S: 0.0317 },
  { month: 9, L: 1, M: 71.9687, S: 0.0315 },
  { month: 12, L: 1, M: 75.7488, S: 0.0317 },
  { month: 18, L: 1, M: 82.2587, S: 0.0328 },
  { month: 24, L: 1, M: 87.8161, S: 0.0342 },
  { month: 36, L: 1, M: 96.0835, S: 0.0372 },
  { month: 48, L: 1, M: 103.3273, S: 0.0400 },
  { month: 60, L: 1, M: 110.0, S: 0.0422 },
  { month: 72, L: 1, M: 116.0, S: 0.0432 },
  { month: 84, L: 1, M: 121.7, S: 0.0442 },
  { month: 96, L: 1, M: 127.3, S: 0.0450 },
  { month: 108, L: 1, M: 132.6, S: 0.0458 },
  { month: 120, L: 1, M: 137.8, S: 0.0466 },
  { month: 132, L: 1, M: 143.1, S: 0.0475 },
  { month: 144, L: 1, M: 149.1, S: 0.0485 },
  { month: 156, L: 1, M: 156.0, S: 0.0480 },
  { month: 168, L: 1, M: 163.2, S: 0.0460 },
  { month: 180, L: 1, M: 169.0, S: 0.0435 },
  { month: 192, L: 1, M: 172.9, S: 0.0415 },
  { month: 204, L: 1, M: 175.2, S: 0.0405 },
  { month: 216, L: 1, M: 176.1, S: 0.0400 },
];

const GIRLS_HEIGHT: LmsPoint[] = [
  { month: 0, L: 1, M: 49.1477, S: 0.0379 },
  { month: 3, L: 1, M: 59.8029, S: 0.0346 },
  { month: 6, L: 1, M: 65.7311, S: 0.0342 },
  { month: 9, L: 1, M: 70.1435, S: 0.0343 },
  { month: 12, L: 1, M: 74.0150, S: 0.0347 },
  { month: 18, L: 1, M: 80.7079, S: 0.0358 },
  { month: 24, L: 1, M: 86.4153, S: 0.0370 },
  { month: 36, L: 1, M: 95.0515, S: 0.0394 },
  { month: 48, L: 1, M: 102.7312, S: 0.0416 },
  { month: 60, L: 1, M: 109.4, S: 0.0433 },
  { month: 72, L: 1, M: 115.1, S: 0.0442 },
  { month: 84, L: 1, M: 120.8, S: 0.0450 },
  { month: 96, L: 1, M: 126.6, S: 0.0458 },
  { month: 108, L: 1, M: 132.5, S: 0.0466 },
  { month: 120, L: 1, M: 138.6, S: 0.0472 },
  { month: 132, L: 1, M: 145.0, S: 0.0468 },
  { month: 144, L: 1, M: 151.2, S: 0.0452 },
  { month: 156, L: 1, M: 156.4, S: 0.0432 },
  { month: 168, L: 1, M: 159.8, S: 0.0416 },
  { month: 180, L: 1, M: 161.7, S: 0.0408 },
  { month: 192, L: 1, M: 162.5, S: 0.0402 },
  { month: 204, L: 1, M: 162.9, S: 0.0400 },
  { month: 216, L: 1, M: 163.1, S: 0.0398 },
];

const BOYS_BMI: LmsPoint[] = [
  { month: 0, L: -0.0631, M: 13.4069, S: 0.0956 },
  { month: 3, L: -0.2512, M: 16.8744, S: 0.0853 },
  { month: 6, L: -0.2738, M: 17.3389, S: 0.0825 },
  { month: 9, L: -0.2720, M: 17.1101, S: 0.0808 },
  { month: 12, L: -0.2793, M: 16.7629, S: 0.0800 },
  { month: 18, L: -0.3249, M: 16.1200, S: 0.0796 },
  { month: 24, L: -0.3886, M: 15.7924, S: 0.0802 },
  { month: 36, L: -0.5250, M: 15.5529, S: 0.0822 },
  { month: 48, L: -0.6485, M: 15.3679, S: 0.0849 },
  { month: 60, L: -0.7387, M: 15.2642, S: 0.0884 },
  { month: 72, L: -0.8200, M: 15.3, S: 0.0920 },
  { month: 84, L: -0.9000, M: 15.5, S: 0.0960 },
  { month: 96, L: -0.9500, M: 15.7, S: 0.1010 },
  { month: 108, L: -0.9600, M: 16.0, S: 0.1060 },
  { month: 120, L: -0.9300, M: 16.4, S: 0.1110 },
  { month: 132, L: -0.8800, M: 16.9, S: 0.1150 },
  { month: 144, L: -0.8100, M: 17.5, S: 0.1170 },
  { month: 156, L: -0.7300, M: 18.2, S: 0.1170 },
  { month: 168, L: -0.6500, M: 19.0, S: 0.1150 },
  { month: 180, L: -0.5700, M: 19.8, S: 0.1130 },
  { month: 192, L: -0.5000, M: 20.5, S: 0.1100 },
  { month: 204, L: -0.4400, M: 21.1, S: 0.1080 },
  { month: 216, L: -0.3900, M: 21.7, S: 0.1060 },
];

const GIRLS_BMI: LmsPoint[] = [
  { month: 0, L: -0.0631, M: 13.3046, S: 0.0956 },
  { month: 3, L: -0.1753, M: 16.3646, S: 0.0894 },
  { month: 6, L: -0.1819, M: 16.8790, S: 0.0873 },
  { month: 9, L: -0.1795, M: 16.7061, S: 0.0861 },
  { month: 12, L: -0.1947, M: 16.4106, S: 0.0856 },
  { month: 18, L: -0.2529, M: 15.8390, S: 0.0860 },
  { month: 24, L: -0.3249, M: 15.5680, S: 0.0871 },
  { month: 36, L: -0.4718, M: 15.3948, S: 0.0902 },
  { month: 48, L: -0.5947, M: 15.2913, S: 0.0940 },
  { month: 60, L: -0.6844, M: 15.2602, S: 0.0983 },
  { month: 72, L: -0.7500, M: 15.3, S: 0.1020 },
  { month: 84, L: -0.8000, M: 15.5, S: 0.1070 },
  { month: 96, L: -0.8300, M: 15.7, S: 0.1120 },
  { month: 108, L: -0.8200, M: 16.1, S: 0.1160 },
  { month: 120, L: -0.7800, M: 16.6, S: 0.1190 },
  { month: 132, L: -0.7200, M: 17.2, S: 0.1210 },
  { month: 144, L: -0.6500, M: 18.0, S: 0.1210 },
  { month: 156, L: -0.5800, M: 18.8, S: 0.1190 },
  { month: 168, L: -0.5200, M: 19.6, S: 0.1160 },
  { month: 180, L: -0.4700, M: 20.2, S: 0.1130 },
  { month: 192, L: -0.4300, M: 20.7, S: 0.1110 },
  { month: 204, L: -0.4000, M: 21.0, S: 0.1090 },
  { month: 216, L: -0.3800, M: 21.3, S: 0.1080 },
];

export function getLmsSeries(
  metric: GrowthMetric,
  gender: 'Laki-laki' | 'Perempuan'
): LmsPoint[] {
  if (metric === 'weight') {
    return gender === 'Laki-laki' ? BOYS_WEIGHT : GIRLS_WEIGHT;
  }
  if (metric === 'height') {
    return gender === 'Laki-laki' ? BOYS_HEIGHT : GIRLS_HEIGHT;
  }
  return gender === 'Laki-laki' ? BOYS_BMI : GIRLS_BMI;
}

export function interpolateLms(series: LmsPoint[], ageMonths: number): LmsPoint {
  const clamped = Math.max(0, Math.min(216, ageMonths));
  for (let i = 0; i < series.length - 1; i++) {
    const a = series[i];
    const b = series[i + 1];
    if (clamped >= a.month && clamped <= b.month) {
      const t = (clamped - a.month) / (b.month - a.month || 1);
      return {
        month: clamped,
        L: a.L + (b.L - a.L) * t,
        M: a.M + (b.M - a.M) * t,
        S: a.S + (b.S - a.S) * t,
      };
    }
  }
  return series[series.length - 1];
}

export function calculateZScore(value: number, lms: LmsPoint): number {
  if (value <= 0 || lms.M <= 0 || lms.S <= 0) return 0;
  if (Math.abs(lms.L) < 0.0001) {
    return Math.log(value / lms.M) / lms.S;
  }
  return (Math.pow(value / lms.M, lms.L) - 1) / (lms.L * lms.S);
}

export function valueAtZScore(z: number, lms: LmsPoint): number {
  if (Math.abs(lms.L) < 0.0001) {
    return lms.M * Math.exp(lms.S * z);
  }
  const base = 1 + lms.L * lms.S * z;
  if (base <= 0) return 0;
  return lms.M * Math.pow(base, 1 / lms.L);
}

export interface PediatricCalculationResult {
  ageMonths: number;
  bmi: number | null;
  zWeightForAge: number | null;
  zHeightForAge: number | null;
  zBmiForAge: number | null;
  idealWeightKg: number;
  fluidMaintenanceMlDay: number | null;
  fluidFeverAdjustedMlDay: number | null;
  bolus20Ml: number | null;
  bolus10Ml: number | null;
  bsaMosteller: number | null;
  ettUncuffedMm: string;
  ettCuffedMm: string;
  nutritionStatus: string;
  heightStatus: string;
  referenceStandard: string;
}

export function calculatePediatricIap(params: {
  ageMonths: number;
  gender: 'Laki-laki' | 'Perempuan';
  weightKg: number | null;
  heightCm: number | null;
  temperatureC: number | null;
}): PediatricCalculationResult {
  const ageMonths = Math.max(0, Math.min(216, params.ageMonths));
  const ageYears = ageMonths / 12;

  const wLms = interpolateLms(getLmsSeries('weight', params.gender), ageMonths);
  const hLms = interpolateLms(getLmsSeries('height', params.gender), ageMonths);
  const bLms = interpolateLms(getLmsSeries('bmi', params.gender), ageMonths);

  const idealWeightKg = Number(wLms.M.toFixed(1));

  const zWeightForAge =
    params.weightKg && params.weightKg > 0
      ? Number(calculateZScore(params.weightKg, wLms).toFixed(2))
      : null;

  const zHeightForAge =
    params.heightCm && params.heightCm > 0
      ? Number(calculateZScore(params.heightCm, hLms).toFixed(2))
      : null;

  const bmi =
    params.weightKg &&
    params.weightKg > 0 &&
    params.heightCm &&
    params.heightCm > 0
      ? Number(
          (params.weightKg / Math.pow(params.heightCm / 100, 2)).toFixed(1)
        )
      : null;

  const zBmiForAge =
    bmi !== null ? Number(calculateZScore(bmi, bLms).toFixed(2)) : null;

  // Holliday-Segar maintenance fluid (ml/day)
  let fluidMaintenanceMlDay: number | null = null;
  if (params.weightKg && params.weightKg > 0) {
    const w = params.weightKg;
    if (w <= 10) {
      fluidMaintenanceMlDay = Math.round(w * 100);
    } else if (w <= 20) {
      fluidMaintenanceMlDay = Math.round(1000 + (w - 10) * 50);
    } else {
      fluidMaintenanceMlDay = Math.round(1500 + (w - 20) * 20);
    }
  }

  let fluidFeverAdjustedMlDay = fluidMaintenanceMlDay;
  if (
    fluidMaintenanceMlDay !== null &&
    params.temperatureC !== null &&
    params.temperatureC > 37.5
  ) {
    const extraFactor = 1 + 0.12 * (params.temperatureC - 37.5);
    fluidFeverAdjustedMlDay = Math.round(fluidMaintenanceMlDay * extraFactor);
  }

  const bolus10Ml =
    params.weightKg && params.weightKg > 0
      ? Math.round(params.weightKg * 10)
      : null;
  const bolus20Ml =
    params.weightKg && params.weightKg > 0
      ? Math.round(params.weightKg * 20)
      : null;

  const bsaMosteller =
    params.weightKg &&
    params.weightKg > 0 &&
    params.heightCm &&
    params.heightCm > 0
      ? Number(
          Math.sqrt((params.heightCm * params.weightKg) / 3600).toFixed(2)
        )
      : null;

  // ETT sizing (age > 1 yr: (age/4)+4 uncuffed, +3.5 cuffed; <1 yr: 3.0-3.5)
  let ettUncuffedMm = '3.0–3.5';
  let ettCuffedMm = '3.0';
  if (ageMonths >= 12) {
    const uncuffed = Math.min(8.0, Math.round((ageYears / 4 + 4) * 2) / 2);
    const cuffed = Math.min(7.5, Math.round((ageYears / 4 + 3.5) * 2) / 2);
    ettUncuffedMm = uncuffed.toFixed(1);
    ettCuffedMm = cuffed.toFixed(1);
  } else if (ageMonths >= 1) {
    ettUncuffedMm = '3.5–4.0';
    ettCuffedMm = '3.0–3.5';
  }

  // Interpret nutrition status using Z-score IMT/U or BB/U
  let nutritionStatus = 'Lengkapi BB & TB untuk status gizi';
  const refZ = zBmiForAge !== null ? zBmiForAge : zWeightForAge;
  if (refZ !== null) {
    if (refZ < -3) {
      nutritionStatus = 'Gizi Buruk / Sangat Kurus (Z < -3 SD)';
    } else if (refZ < -2) {
      nutritionStatus = 'Gizi Kurang / Kurus (-3 SD s/d < -2 SD)';
    } else if (refZ <= 1) {
      nutritionStatus = 'Gizi Baik / Normal (-2 SD s/d +1 SD)';
    } else if (refZ <= 2) {
      nutritionStatus = 'Berisiko Gizi Lebih (+1 SD s/d +2 SD)';
    } else if (refZ <= 3) {
      nutritionStatus = 'Gizi Lebih / Overweight (+2 SD s/d +3 SD)';
    } else {
      nutritionStatus = 'Obesitas (Z > +3 SD)';
    }
  }

  let heightStatus = '-';
  if (zHeightForAge !== null) {
    if (zHeightForAge < -3) heightStatus = 'Sangat Pendek (Severely Stunted)';
    else if (zHeightForAge < -2) heightStatus = 'Pendek (Stunted)';
    else if (zHeightForAge <= 3) heightStatus = 'Tinggi Badan Normal';
    else heightStatus = 'Tinggi (> +3 SD)';
  }

  const referenceStandard =
    ageMonths <= 60
      ? 'WHO Child Growth Standards (0–5 Tahun)'
      : 'WHO 2007 & IAP Revised Reference (5–18 Tahun)';

  return {
    ageMonths,
    bmi,
    zWeightForAge,
    zHeightForAge,
    zBmiForAge,
    idealWeightKg,
    fluidMaintenanceMlDay,
    fluidFeverAdjustedMlDay,
    bolus20Ml,
    bolus10Ml,
    bsaMosteller,
    ettUncuffedMm,
    ettCuffedMm,
    nutritionStatus,
    heightStatus,
    referenceStandard,
  };
}

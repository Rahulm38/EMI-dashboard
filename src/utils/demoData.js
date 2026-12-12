import { addDays, DAY_MS, istDayStartMs, istToday } from '../emi/ist.js';

export const makeRng = (seed = 42089) => {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const weightedPick = (rng, values, weights) => {
  const total = weights.reduce((sum, value) => sum + value, 0);
  let roll = rng() * total;
  for (let i = 0; i < values.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return values[i];
  }
  return values[values.length - 1];
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const roundTo = (value, step) => Math.round(value / step) * step;
const pad = (value, size = 4) => String(value).padStart(size, '0');

const calculateEmi = (principal, annualRate, tenure) => {
  const monthlyRate = annualRate / 1200;
  if (!monthlyRate) return principal / tenure;
  const factor = Math.pow(1 + monthlyRate, tenure);
  return (principal * monthlyRate * factor) / (factor - 1);
};

// A rolling sample of closed IST days with billing-cycle, weekday and campaign variation.
const buildDaySlots = (now, rng) => {
  const firstDay = addDays(istToday(now), -120);
  return Array.from({ length: 120 }, (_, offset) => {
    const day = addDays(firstDay, offset);
    const calendar = new Date(day);
    const dayOfMonth = calendar.getUTCDate();
    const weekday = [0.86, 1.12, 1.02, 0.98, 1.00, 1.08, 0.91][calendar.getUTCDay()];
    const billingCycle = dayOfMonth <= 7 ? 1.28 : dayOfMonth >= 25 ? 1.12 : 0.96;
    const campaign = (offset >= 39 && offset <= 42) || (offset >= 93 && offset <= 95) ? 1.55 : 1;
    return {
      epoch: istDayStartMs(day),
      weight: weekday * billingCycle * campaign * (0.82 + offset / 300) * (0.77 + rng() * 0.46),
    };
  });
};

const HOUR_VALUES = Array.from({ length: 24 }, (_, h) => h);
const HOUR_WEIGHTS = [
  14, 9, 6, 5, 7, 15, 32, 68, 118, 165, 210, 235,
  245, 225, 205, 195, 215, 240, 260, 275, 255, 210, 145, 62,
];

const buildTimestamp = (rng, daySlots, minEpoch = -Infinity) => {
  const eligible = daySlots.filter(slot => slot.epoch + DAY_MS > minEpoch);
  if (!eligible.length) return null;
  const chosen = weightedPick(rng, eligible, eligible.map(slot => slot.weight));
  const hour = weightedPick(rng, HOUR_VALUES, HOUR_WEIGHTS);
  const offset = hour * 3600000 + Math.floor(rng() * 3600) * 1000;
  return new Date(Math.max(chosen.epoch + offset, minEpoch));
};

const buildConvertedAmount = (rng, osType, boostMultiplier = 1) => {
  const isIos = osType === 'iOS';
  const band = weightedPick(
    rng,
    [
      [3500, 10000],
      [10000, 25000],
      [25000, 50000],
      [50000, 100000],
      [100000, 150000],
      [150000, 250000],
      [250000, 650000],
    ],
    isIos
      ? [14, 26, 28, 19, 7, 4, 2]
      : [24, 34, 24, 12, 3.5, 1.5, 1]
  );

  const [min, max] = band;
  const raw = min >= 250000
    ? min + Math.min(max - min, -Math.log(1 - rng()) * 85000)
    : min + Math.pow(rng(), 1.15) * (max - min);

  return Number(roundTo(clamp(raw * boostMultiplier, 3000, 750000), rng() < 0.13 ? 100 : 0.01).toFixed(2));
};

// Realistic ticket-correlated tenure selection
const buildTenure = (rng, amount) => {
  if (amount < 15000) return weightedPick(rng, [6, 12, 24], [68, 28, 4]);
  if (amount < 40000) return weightedPick(rng, [6, 12, 24, 36], [34, 44, 18, 4]);
  if (amount < 100000) return weightedPick(rng, [6, 12, 24, 36, 48], [14, 34, 34, 13, 5]);
  return weightedPick(rng, [12, 24, 36, 48], [12, 32, 34, 22]);
};

// Realistic Indian credit-card EMI interest rate slabs correlated with tenure
const buildInterestRate = (rng, tenure) => {
  if (tenure <= 6) return weightedPick(rng, [12, 14, 15, 16, 18], [18, 26, 24, 20, 12]);
  if (tenure <= 12) return weightedPick(rng, [14, 15, 16, 18, 21], [12, 22, 26, 28, 12]);
  if (tenure <= 24) return weightedPick(rng, [15, 16, 18, 21, 24], [8, 18, 34, 28, 12]);
  return weightedPick(rng, [16, 18, 21, 24], [10, 32, 36, 22]);
};

// Illustrative fee schedules, including waivers, minimums and caps.
const buildProcessingFee = (rng, amount) => {
  if (rng() < 0.065) return 0;
  const rate = weightedPick(rng, [0.006, 0.009, 0.012, 0.015], [18, 41, 31, 10]);
  return Math.round(clamp(amount * rate, 149, 999));
};

export const generateDemoCsv = (now = Date.now()) => {
  const rng = makeRng();
  const daySlots = buildDaySlots(now, rng);
  const uniqueUsers = 4180;
  const repeatCount = 925;
  const rows = [];
  const firstPlanByUser = new Map();

  for (let i = 0; i < uniqueUsers; i += 1) {
    const userId = `demo_user_${pad(i + 1, 5)}`;
    const osType = rng() < 0.68 ? 'Android' : 'iOS';
    const cardId = `demo_card_${pad(i + 1, 5)}_1`;
    const amount = buildConvertedAmount(rng, osType);
    const tenure = buildTenure(rng, amount);
    const interestRate = buildInterestRate(rng, tenure);
    const emi = Number(calculateEmi(amount, interestRate, tenure).toFixed(2));
    const totalPayable = Number((emi * tenure).toFixed(2));
    const totalInterest = Number((totalPayable - amount).toFixed(2));
    const processingFee = buildProcessingFee(rng, amount);
    const ts = buildTimestamp(rng, daySlots);

    firstPlanByUser.set(i, { userId, osType, ts: ts.getTime() });

    rows.push({
      user_id: userId,
      os_type: osType,
      card_id: cardId,
      plan_id: `demo_plan_${pad(rows.length + 1, 6)}`,
      converted_amount: amount,
      interest_rate: interestRate,
      referral_flag: rng() < 0.045 ? 'Yes' : 'No',
      tenure,
      processing_fee: processingFee,
      emi_amount_per_month: emi,
      principal_amount: amount,
      total_interest_amount: totalInterest,
      total_payable_amount: totalPayable,
      conversion_status: 'Y',
      timestamp: ts.toISOString(),
    });
  }

  for (let r = 0; r < repeatCount; r += 1) {
    const userIdx = Math.floor(rng() * uniqueUsers);
    const prev = firstPlanByUser.get(userIdx);
    const usesSecondCard = rng() < 0.16;
    const cardId = `demo_card_${pad(userIdx + 1, 5)}_${usesSecondCard ? 2 : 1}`;
    const gap = weightedPick(rng, [0.1, 1, 5, 14, 30], [15, 18, 29, 25, 13]);
    const minReturnEpoch = prev.ts + Math.round(gap * DAY_MS);
    const ts = buildTimestamp(rng, daySlots, minReturnEpoch);
    if (!ts) continue;
    firstPlanByUser.set(userIdx, { ...prev, ts: ts.getTime() });
    const amount = buildConvertedAmount(rng, prev.osType, 1.18);
    const tenure = buildTenure(rng, amount);
    const interestRate = buildInterestRate(rng, tenure);
    const emi = Number(calculateEmi(amount, interestRate, tenure).toFixed(2));
    const totalPayable = Number((emi * tenure).toFixed(2));
    const totalInterest = Number((totalPayable - amount).toFixed(2));
    const processingFee = buildProcessingFee(rng, amount);

    rows.push({
      user_id: prev.userId,
      os_type: prev.osType,
      card_id: cardId,
      plan_id: `demo_plan_${pad(rows.length + 1, 6)}`,
      converted_amount: amount,
      interest_rate: interestRate,
      referral_flag: rng() < 0.045 ? 'Yes' : 'No',
      tenure,
      processing_fee: processingFee,
      emi_amount_per_month: emi,
      principal_amount: amount,
      total_interest_amount: totalInterest,
      total_payable_amount: totalPayable,
      conversion_status: 'Y',
      timestamp: ts.toISOString(),
    });
  }

  const headers = [
    'user_id',
    'os_type',
    'card_id',
    'plan_id',
    'converted_amount',
    'interest_rate',
    'referral_flag',
    'tenure',
    'processing_fee',
    'emi_amount_per_month',
    'principal_amount',
    'total_interest_amount',
    'total_payable_amount',
    'conversion_status',
    'timestamp',
  ];

  return [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => row[header]).join(',')),
  ].join('\n');
};

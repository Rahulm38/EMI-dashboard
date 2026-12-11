const makeRng = (seed = 42089) => {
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

// Build a realistic 90-day daily demand distribution (Sep 1 – Nov 29, 2026)
// with organic growth, payday surges (1st–7th), and weekend peaks.
const buildDaySlots = () => {
  const start = new Date('2026-09-01T00:00:00+05:30');
  const slots = [];
  for (let offset = 0; offset < 90; offset += 1) {
    const d = new Date(start.getTime() + offset * 86400000);
    const dayOfMonth = d.getDate();
    const dayOfWeek = d.getDay();
    const growthFactor = 0.82 + (offset / 89) * 0.42;
    const paydayBoost = dayOfMonth <= 7 ? 1.28 : dayOfMonth >= 26 ? 0.92 : 1.0;
    const weekdayFactor = [1.08, 0.94, 0.96, 1.0, 1.06, 1.18, 1.22][dayOfWeek];
    // Festive mid-October spike (Diwali shopping window)
    const festiveBoost = offset >= 42 && offset <= 52 ? 1.38 : 1.0;
    slots.push({
      date: d,
      weight: growthFactor * paydayBoost * weekdayFactor * festiveBoost,
    });
  }
  return slots;
};

const HOUR_VALUES = Array.from({ length: 24 }, (_, h) => h);
const HOUR_WEIGHTS = [
  14, 9, 6, 5, 7, 15, 32, 68, 118, 165, 210, 235,
  245, 225, 205, 195, 215, 240, 260, 275, 255, 210, 145, 62,
];

const buildTimestamp = (rng, daySlots, dayWeights, minEpoch = 0) => {
  let chosen = weightedPick(rng, daySlots, dayWeights);
  if (minEpoch > 0) {
    const minDate = new Date(minEpoch);
    const laterSlots = daySlots.filter((s) => s.date.getTime() >= minDate.getTime());
    if (laterSlots.length > 0) {
      chosen = weightedPick(rng, laterSlots, laterSlots.map((s) => s.weight));
    }
  }
  const hour = weightedPick(rng, HOUR_VALUES, HOUR_WEIGHTS);
  const minute = Math.floor(rng() * 60);
  const second = Math.floor(rng() * 60);
  const ts = new Date(chosen.date.getTime());
  ts.setHours(hour, minute, second, 0);
  return ts;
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

  return roundTo(clamp(raw * boostMultiplier, 3000, 750000), 100);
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

// Realistic tiered processing fee by ticket bracket
const buildProcessingFee = (rng, amount) => {
  if (amount < 15000) return weightedPick(rng, [199, 299], [78, 22]);
  if (amount < 35000) return weightedPick(rng, [299, 499], [42, 58]);
  if (amount < 75000) return weightedPick(rng, [499, 699, 899], [20, 56, 24]);
  return weightedPick(rng, [699, 899, 999], [12, 32, 56]);
};

export const generateDemoCsv = () => {
  const rng = makeRng();
  const daySlots = buildDaySlots();
  const dayWeights = daySlots.map((s) => s.weight);

  const uniqueUsers = 3100;
  const repeatCount = 500;
  const rows = [];
  const firstPlanByUser = new Map();

  for (let i = 0; i < uniqueUsers; i += 1) {
    const userId = `demo_user_${pad(i + 1, 5)}`;
    const osType = rng() < 0.68 ? 'Android' : 'iOS';
    const cardId = `demo_card_${pad(i + 1, 5)}_1`;
    const amount = buildConvertedAmount(rng, osType);
    const tenure = buildTenure(rng, amount);
    const interestRate = buildInterestRate(rng, tenure);
    const emi = roundTo(calculateEmi(amount, interestRate, tenure), 1);
    const totalPayable = roundTo(emi * tenure, 1);
    const totalInterest = roundTo(Math.max(0, totalPayable - amount), 1);
    const processingFee = buildProcessingFee(rng, amount);
    const ts = buildTimestamp(rng, daySlots, dayWeights);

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
    const minReturnEpoch = prev.ts + (10 + Math.floor(rng() * 25)) * 86400000;
    const ts = buildTimestamp(rng, daySlots, dayWeights, minReturnEpoch);
    const amount = buildConvertedAmount(rng, prev.osType, 1.18);
    const tenure = buildTenure(rng, amount);
    const interestRate = buildInterestRate(rng, tenure);
    const emi = roundTo(calculateEmi(amount, interestRate, tenure), 1);
    const totalPayable = roundTo(emi * tenure, 1);
    const totalInterest = roundTo(Math.max(0, totalPayable - amount), 1);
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

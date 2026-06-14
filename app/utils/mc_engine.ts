/**
 * ALBEDO High-Performance Monte Carlo Financial Simulator
 * Monthly 36-Month Engine with Structural Correlations, Variable Formulas,
 * Variance Attribution, and Date of Ruin distribution.
 */

export interface SimConfig {
  N_SIMS: number;
  oss_yr1_target: number;
  
  // Pricing Parameters
  B2C_PRICE_INR: number;
  B2C_PRICE_USD_GLOBAL: number;
  GLOBAL_FRAC_LOW: number;
  GLOBAL_FRAC_HIGH: number;
  
  // Conversion & Churn
  CONV_MEAN: number;
  CONV_STD: number;
  CHURN_MEAN: number;
  CHURN_STD: number;
  
  // Monetization Lag (months)
  LAG_MIN: number;
  LAG_MODE: number;
  LAG_MAX: number;
  
  // Costs (Annual, INR)
  SERVER_CAPEX_YR1: number;
  SERVER_ELECTRICITY: number;
  SERVER_INTERNET: number;
  CUSTOMER_SUPPORT: number;
  ENGINEERING_BASE: number;
  SOFTWARE_AI_SUBS: number;
  MARKETING_BASE: number;
  
  // Infrastructure Scaling
  INFRA_SCALE_EXP: number;
  INFRA_BASE_USERS: number;
  
  // Hires
  ENG_ADD_YR2_MU: number;
  ENG_ADD_YR2_SIG: number;
  ENG_ADD_YR3_MU: number;
  ENG_ADD_YR3_SIG: number;
  
  // Marketing Multipliers (ranges)
  MKTG_MULT_YR1_MIN: number;
  MKTG_MULT_YR1_MAX: number;
  MKTG_MULT_YR2_MIN: number;
  MKTG_MULT_YR2_MAX: number;
  MKTG_MULT_YR3_MIN: number;
  MKTG_MULT_YR3_MAX: number;
  
  // Currency & Runway
  USD_INR_SPOT: number;
  USD_INR_VOL: number;
  RUNWAY_LOW: number;
  RUNWAY_HIGH: number;
  
  // SOM target parameters
  SOM_YR3_MIN_USD: number;
  SOM_YR3_MAX_USD: number;

  // Strategic Option Inputs
  include_b2b: boolean;
  b2b_deal_acv_usd: number;
  b2b_deal_prob: number;
  enable_funding_trigger: boolean;
  funding_trigger_threshold_inr: number;
  funding_amount_inr: number;

  // ══════════════ NEW ADVANCED FP&A ASSUMPTIONS ══════════════
  corr_price_conv: number; // Price-Conversion Correlation (Negative, e.g. -0.35)
  corr_conv_churn: number; // Conversion-Churn Correlation (Positive, e.g. 0.25)
  REVENUE_MODEL: "linear_saas" | "usage_api";
  INFRA_MODEL: "exponential" | "tiered_steps";
}

// Seeded PRNG
export function mulberry32(a: number) {
  return function() {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Box-Muller normal draw
export function randomNormal(mean: number, std: number, rnd: () => number = Math.random): number {
  let u = 0, v = 0;
  while (u === 0) u = rnd();
  while (v === 0) v = rnd();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return z * std + mean;
}

// Triangular distribution
export function randomTriangular(min: number, mode: number, max: number, rnd: () => number = Math.random): number {
  const u = rnd();
  const c = (mode - min) / (max - min);
  if (u < c) {
    return min + Math.sqrt(u * (max - min) * (mode - min));
  } else {
    return max - Math.sqrt((1.0 - u) * (max - min) * (max - mode));
  }
}

// Gamma distribution
export function randomGamma(a: number, b: number, rnd: () => number = Math.random): number {
  if (a < 1.0) {
    const u = rnd();
    return randomGamma(a + 1.0, b, rnd) * Math.pow(u, 1.0 / a);
  }
  const d = a - 1.0 / 3.0;
  const c = 1.0 / Math.sqrt(9.0 * d);
  while (true) {
    const z = randomNormal(0, 1, rnd);
    const v = 1.0 + c * z;
    if (v <= 0) continue;
    const v3 = v * v * v;
    const u = rnd();
    if (u < 1.0 - 0.0331 * z * z * z * z) {
      return d * v3 * b;
    }
    if (Math.log(u) < 0.5 * z * z + d * (1.0 - v3 + Math.log(v3))) {
      return d * v3 * b;
    }
  }
}

// Beta params helper
function betaParams(mean: number, std: number): [number, number] {
  const variance = std * std;
  const maxVar = mean * (1.0 - mean);
  const safeVar = Math.min(variance, maxVar - 1e-5);
  const k = mean * (1.0 - mean) / safeVar - 1.0;
  return [Math.max(mean * k, 0.5), Math.max((1.0 - mean) * k, 0.5)];
}

// Beta distribution
export function randomBeta(mean: number, std: number, rnd: () => number = Math.random): number {
  const [alpha, beta] = betaParams(mean, std);
  const y1 = randomGamma(alpha, 1.0, rnd);
  const y2 = randomGamma(beta, 1.0, rnd);
  if (y1 + y2 === 0) return mean;
  return y1 / (y1 + y2);
}

// Pearson & Spearman sensitivity analysis helpers
function getRanks(arr: Float64Array): Float64Array {
  const n = arr.length;
  const indices = new Int32Array(n);
  for (let i = 0; i < n; i++) indices[i] = i;
  indices.sort((a, b) => arr[a] - arr[b]);

  const ranks = new Float64Array(n);
  let i = 0;
  while (i < n) {
    let j = i + 1;
    while (j < n && arr[indices[j]] === arr[indices[i]]) {
      j++;
    }
    const rank = (i + j - 1) / 2 + 1;
    for (let k = i; k < j; k++) {
      ranks[indices[k]] = rank;
    }
    i = j;
  }
  return ranks;
}

function pearson(x: Float64Array, y: Float64Array): number {
  const n = x.length;
  let sumX = 0, sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += x[i];
    sumY += y[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return 0;
  return num / Math.sqrt(denX * denY);
}

export function computeSensitivity(
  inputs: Record<string, Float64Array>,
  target: Float64Array
): { Variable: string; Spearman_rho: number }[] {
  const targetRanks = getRanks(target);
  const results: { Variable: string; Spearman_rho: number }[] = [];

  for (const [name, arr] of Object.entries(inputs)) {
    const inputRanks = getRanks(arr);
    const rho = pearson(inputRanks, targetRanks);
    results.push({ Variable: name, Spearman_rho: rho });
  }
  return results.sort((a, b) => Math.abs(b.Spearman_rho) - Math.abs(a.Spearman_rho));
}

// ════════════════════════════════════════════════════════════════════
//  CORE 36-MONTH SIMULATION RESULTS INTERFACE
// ════════════════════════════════════════════════════════════════════
export interface UnitEconomics {
  ltv:          { p10: number; p50: number; p90: number };
  cac:          { p10: number; p50: number; p90: number };
  ltvCacRatio:  { p10: number; p50: number; p90: number };
  paybackMonths:{ p10: number; p50: number; p90: number };
  grossMarginPct:{ p10: number; p50: number; p90: number };
  burnMultipleP50: number[]; // size 36
}

export interface SimulationResults {
  revenue: Float64Array[];      // size 36
  ebitda: Float64Array[];       // size 36
  payingUsers: Float64Array[];  // size 36
  ossUsers: Float64Array[];     // size 36
  cash: Float64Array[];         // size 36
  rev3Usd: Float64Array;        // Y3 Revenue (Month 35) in USD
  ruin: Float64Array;
  fundingInjected: Float64Array;
  percentiles: {
    revenue: { p10: number[]; p50: number[]; p90: number[] };
    ebitda: { p10: number[]; p50: number[]; p90: number[] };
    payingUsers: { p10: number[]; p50: number[]; p90: number[] };
    cash: { p10: number[]; p50: number[]; p90: number[] };
  };
  ruinProbability: number;
  somFloorProbability: number;
  somCeilingProbability: number;
  sensitivity: { Variable: string; Spearman_rho: number }[];
  spaghettiEbitda: number[][]; // 50 paths of size 36
  greeks: { Variable: string; Delta: number; Elasticity: number; RuinDelta: number }[];
  ruinMonthDistribution: number[]; // size 36, counts of ruin per month
  varianceAttribution: { Variable: string; Share: number }[];
  unitEconomics: UnitEconomics;
}

/** Run 36-Month Monte Carlo simulation with dynamic models, correlations, and ledger outputs. */
export function runSimulation(cfg: SimConfig, skipGreeks = false, seed = 42, fixedParam?: string): SimulationResults {
  const N = cfg.N_SIMS;
  const rnd = mulberry32(seed);

  // Output Buffers (36 monthly indices: 0 to 35)
  const revenue: Float64Array[] = Array.from({ length: 36 }, () => new Float64Array(N));
  const ebitda: Float64Array[] = Array.from({ length: 36 }, () => new Float64Array(N));
  const payingUsers: Float64Array[] = Array.from({ length: 36 }, () => new Float64Array(N));
  const ossUsers: Float64Array[] = Array.from({ length: 36 }, () => new Float64Array(N));
  const cash: Float64Array[] = Array.from({ length: 36 }, () => new Float64Array(N));

  const rev3Usd = new Float64Array(N);
  const ruin = new Float64Array(N);
  const fundingInjected = new Float64Array(N);

  // Sensitivity tracers (linked to Month 35 EBITDA)
  const sensG2 = new Float64Array(N);
  const sensG3 = new Float64Array(N);
  const sensConv = new Float64Array(N);
  const sensChurn = new Float64Array(N);
  const sensLag = new Float64Array(N);
  const sensMm3 = new Float64Array(N);
  const sensHires = new Float64Array(N);
  const sensUsdInr = new Float64Array(N);

  const headCost = cfg.ENGINEERING_BASE / 10.0;

  // Unit economics tracking (sampled at Month 23 for stable mid-run values)
  const gmArr      = new Float64Array(N);
  const ltvArr     = new Float64Array(N);
  const cacArr     = new Float64Array(N);
  const ltvCacArr  = new Float64Array(N);
  const paybackArr = new Float64Array(N);

  // Date of Ruin Frequency Array
  const ruinMonthDistribution = new Array(36).fill(0);

  // Spaghetti trace indices (up to 50 paths)
  const spaghettiEbitda: number[][] = [];

  for (let j = 0; j < N; j++) {
    // 1. Parameter draws with correlations & override checks
    let globalPriceUSD = cfg.B2C_PRICE_USD_GLOBAL;
    
    // Joint Price & Conversion correlation: higher price reduces conversion mean (structural elasticity)
    let convMeanPath = cfg.CONV_MEAN;
    if (fixedParam !== "CONV_MEAN" && fixedParam !== "B2C_PRICE_USD_GLOBAL") {
      const priceRatio = globalPriceUSD / 200.0; // 200 is base USD price
      convMeanPath = cfg.CONV_MEAN * Math.pow(priceRatio, cfg.corr_price_conv || -0.35);
    }
    
    // Draw conversion rate (Beta)
    let conv = (fixedParam === "CONV_MEAN") 
      ? cfg.CONV_MEAN 
      : Math.min(0.30, Math.max(0.003, randomBeta(convMeanPath, cfg.CONV_STD, rnd)));

    // Joint Conversion & Churn correlation: higher conversion brings lower-intent users, increasing churn
    let churnMeanPath = cfg.CHURN_MEAN;
    if (fixedParam !== "CHURN_MEAN" && fixedParam !== "CONV_MEAN") {
      const convRatio = conv / cfg.CONV_MEAN;
      churnMeanPath = cfg.CHURN_MEAN * Math.pow(convRatio, cfg.corr_conv_churn || 0.25);
    }

    // Draw churn rate (Beta)
    let churn = (fixedParam === "CHURN_MEAN") 
      ? cfg.CHURN_MEAN 
      : Math.min(0.60, Math.max(0.01, randomBeta(churnMeanPath, cfg.CHURN_STD, rnd)));

    // Draw lag (Triangular)
    const lag = (fixedParam === "LAG_MODE")
      ? cfg.LAG_MODE
      : randomTriangular(cfg.LAG_MIN, cfg.LAG_MODE, cfg.LAG_MAX, rnd);

    const priceShock = rnd() * 0.40 + 0.80; // Uniform B2C domestic price fluctuation
    const globalFrac = rnd() * (cfg.GLOBAL_FRAC_HIGH - cfg.GLOBAL_FRAC_LOW) + cfg.GLOBAL_FRAC_LOW;

    // Draw engineer hiring growth
    const de2 = (fixedParam === "ENGINEERING_BASE")
      ? cfg.ENG_ADD_YR2_MU
      : Math.min(10, Math.max(0, Math.round(randomNormal(cfg.ENG_ADD_YR2_MU, cfg.ENG_ADD_YR2_SIG, rnd))));
    const de3 = (fixedParam === "ENGINEERING_BASE")
      ? cfg.ENG_ADD_YR3_MU
      : Math.min(12, Math.max(0, Math.round(randomNormal(cfg.ENG_ADD_YR3_MU, cfg.ENG_ADD_YR3_SIG, rnd))));

    // Draw marketing scaling multipliers
    const mm1 = rnd() * (cfg.MKTG_MULT_YR1_MAX - cfg.MKTG_MULT_YR1_MIN) + cfg.MKTG_MULT_YR1_MIN;
    const mm2 = rnd() * (cfg.MKTG_MULT_YR2_MAX - cfg.MKTG_MULT_YR2_MIN) + cfg.MKTG_MULT_YR2_MIN;
    const mm3 = rnd() * (cfg.MKTG_MULT_YR3_MAX - cfg.MKTG_MULT_YR3_MIN) + cfg.MKTG_MULT_YR3_MIN;

    const runwayInit = rnd() * (cfg.RUNWAY_HIGH - cfg.RUNWAY_LOW) + cfg.RUNWAY_LOW;

    // Draw random growth multipliers
    const g2 = Math.min(15.0, Math.max(0.5, Math.exp(randomNormal(Math.log(2.5), 0.45, rnd))));
    const g3 = Math.min(12.0, Math.max(0.3, Math.exp(randomNormal(Math.log(2.0), 0.50, rnd))));

    // Save tracers for month 35 ebitda sensitivity
    sensG2[j] = g2;
    sensG3[j] = g3;
    sensConv[j] = conv;
    sensChurn[j] = churn;
    sensLag[j] = lag;
    sensMm3[j] = mm3;
    sensHires[j] = de2 + de3;

    // 2. Compute 36 monthly ledger steps
    let currentCash = runwayInit;
    let hasRuin = false;
    let hasFundingInjected = false;
    let pathRuinMonth = -1;

    // We start with baseline values and grow them monthly
    const o1 = cfg.oss_yr1_target;
    const o2 = o1 * g2;
    const o3 = o2 * g3;

    // Initialize USD/INR random walk
    let currentUsdInr = cfg.USD_INR_SPOT;
    sensUsdInr[j] = currentUsdInr; // initial record for sensitivity

    // Active B2B deals count
    let activeB2B = 0;

    for (let m = 0; m < 36; m++) {
      // Monthly USD/INR Random Walk (Wiener process monthly step)
      const monthlyVol = cfg.USD_INR_VOL * Math.sqrt(1 / 12);
      currentUsdInr = currentUsdInr * Math.exp(randomNormal(0, monthlyVol, rnd));

      // Blended monthly price per user in INR
      const blendedPrice = 
        globalFrac * globalPriceUSD * currentUsdInr +
        (1.0 - globalFrac) * cfg.B2C_PRICE_INR * priceShock;

      // OSS active user curve (linear interpolation between years)
      let ossMAU = o1;
      if (m < 12) {
        ossMAU = o1 * (0.5 + 0.5 * m / 11); // Year 1 grow
      } else if (m < 24) {
        ossMAU = o1 + (o2 - o1) * (m - 11) / 12; // Year 2 grow
      } else {
        ossMAU = o2 + (o3 - o2) * (m - 23) / 12; // Year 3 grow
      }
      ossUsers[m][j] = ossMAU;

      // Month conversions (Delayed by lag months)
      const lagInt = Math.max(0, Math.round(lag));
      const monthlyOssGrowth = m === 0 ? ossMAU : Math.max(0, ossMAU - ossUsers[m-1][j]);
      
      let newPaying = 0;
      if (m >= lagInt) {
        // Fetch OSS additions from 'lag' months ago
        const pastOssGrowth = lagInt === 0 ? monthlyOssGrowth : (m - lagInt === 0 ? ossUsers[0][j] : Math.max(0, ossUsers[m - lagInt][j] - ossUsers[m - lagInt - 1][j]));
        newPaying = pastOssGrowth * conv;
      }
      
      const prevPaying = m === 0 ? 0 : payingUsers[m-1][j];
      payingUsers[m][j] = prevPaying * (1.0 - churn / 12.0) + newPaying;

      // ── REVENUE FORMULA MODEL DRIVERS ──
      let rev_b2c = payingUsers[m][j] * (blendedPrice / 12.0);
      if (cfg.REVENUE_MODEL === "usage_api") {
        // Usage billing has lognormal variance skew (heavy usage variance)
        const usageShock = Math.exp(randomNormal(-0.15, 0.55, rnd));
        rev_b2c = rev_b2c * usageShock;
      }

      let rev_b2b = 0;
      if (cfg.include_b2b) {
        // Stochastic monthly deals closing
        const b2b_prob_monthly = cfg.b2b_deal_prob / 12.0;
        if (m >= 12 && rnd() < b2b_prob_monthly) {
          activeB2B++; // closed enterprise contract
        }
        // Active deals churn at company rate
        if (m > 0 && activeB2B > 0 && rnd() < (churn / 12.0)) {
          activeB2B--;
        }
        rev_b2b = activeB2B * (cfg.b2b_deal_acv_usd * currentUsdInr / 12.0);
      }

      revenue[m][j] = rev_b2c + rev_b2b;

      // ── COST FORMULA MODEL DRIVERS ──
      // Hires added monthly
      let engineersCount = 10;
      if (m >= 12 && m < 24) {
        engineersCount = 10 + Math.min(de2, Math.floor((m - 11) * de2 / 12));
      } else if (m >= 24) {
        engineersCount = 10 + de2 + Math.min(de3, Math.floor((m - 23) * de3 / 12));
      }

      // Infrastructure Scaling (Exponential scaling vs steps)
      let infraCost = 0;
      if (cfg.INFRA_MODEL === "tiered_steps") {
        // Step steps: ₹1,00,000 capex per 10k OSS users
        infraCost = (cfg.SERVER_ELECTRICITY + cfg.SERVER_INTERNET) / 12.0 +
          Math.floor(ossMAU / 10000.0) * 100000.0 / 12.0;
      } else {
        infraCost = (cfg.SERVER_ELECTRICITY + cfg.SERVER_INTERNET) / 12.0 *
          Math.pow(ossMAU / cfg.INFRA_BASE_USERS, cfg.INFRA_SCALE_EXP);
      }

      const supportCost = (cfg.CUSTOMER_SUPPORT / 12.0) * Math.max(1.0, payingUsers[m][j] / 1000.0);
      const payroll = engineersCount * (headCost / 12.0);

      // Marketing Multipliers
      let marketingCost = cfg.MARKETING_BASE / 12.0;
      if (m < 12) marketingCost *= mm1;
      else if (m < 24) marketingCost *= mm2;
      else marketingCost *= mm3;

      const baseCapex = (m === 0) ? cfg.SERVER_CAPEX_YR1 : 0.0;
      const softwareSubs = cfg.SOFTWARE_AI_SUBS / 12.0;

      const monthlyCosts = baseCapex + payroll + infraCost + supportCost + softwareSubs + marketingCost;

      ebitda[m][j] = revenue[m][j] - monthlyCosts;

      // ── UNIT ECONOMICS SNAPSHOT (Month 23 = Year-2 end, stable enough) ──
      if (m === 23 && payingUsers[m][j] > 0 && revenue[m][j] > 0) {
        const directCost = infraCost + supportCost;
        const gm = Math.max(0, Math.min(0.99, (revenue[m][j] - directCost) / revenue[m][j]));
        const monthlyARPU = revenue[m][j] / payingUsers[m][j];
        const monthlyChurnRate = churn / 12;
        const ltvVal = monthlyChurnRate > 0
          ? (monthlyARPU * gm) / monthlyChurnRate
          : monthlyARPU * gm * 120;
        const cacVal = newPaying > 0 ? marketingCost / newPaying : 0;
        gmArr[j]      = gm;
        ltvArr[j]     = ltvVal;
        cacArr[j]     = cacVal;
        ltvCacArr[j]  = cacVal > 0 ? ltvVal / cacVal : 0;
        paybackArr[j] = (monthlyARPU * gm > 0 && cacVal > 0)
          ? cacVal / (monthlyARPU * gm)
          : 0;
      }

      // cash ledger balance
      currentCash += ebitda[m][j];

      // funding rounds triggers
      if (cfg.enable_funding_trigger && !hasFundingInjected && currentCash < cfg.funding_trigger_threshold_inr) {
        currentCash += cfg.funding_amount_inr;
        hasFundingInjected = true;
        fundingInjected[j] = 1.0;
      }

      cash[m][j] = currentCash;

      if (currentCash < 0.0 && !hasRuin) {
        hasRuin = true;
        pathRuinMonth = m;
        ruin[j] = 1.0;
      }
    }

    if (hasRuin && pathRuinMonth !== -1) {
      ruinMonthDistribution[pathRuinMonth]++;
    }

    // Save Y3 end USD revenue (month 35)
    rev3Usd[j] = revenue[35][j] / currentUsdInr;

    // Collect first 50 paths for spaghetti lines
    if (j < 50) {
      const ebitdaPath = new Array(36);
      for (let m = 0; m < 36; m++) {
        ebitdaPath[m] = ebitda[m][j];
      }
      spaghettiEbitda.push(ebitdaPath);
    }
  }

  // ════════════════════════════════════════════════════════════════════
  //  PERCENTILE STATS
  // ════════════════════════════════════════════════════════════════════
  const p10Rev = new Array(36);
  const p50Rev = new Array(36);
  const p90Rev = new Array(36);

  const p10Ebit = new Array(36);
  const p50Ebit = new Array(36);
  const p90Ebit = new Array(36);

  const p10Pay = new Array(36);
  const p50Pay = new Array(36);
  const p90Pay = new Array(36);

  const p10Cash = new Array(36);
  const p50Cash = new Array(36);
  const p90Cash = new Array(36);

  for (let m = 0; m < 36; m++) {
    const sortedRev = new Float64Array(revenue[m]).sort();
    p10Rev[m] = sortedRev[Math.floor(N * 0.10)];
    p50Rev[m] = sortedRev[Math.floor(N * 0.50)];
    p90Rev[m] = sortedRev[Math.floor(N * 0.90)];

    const sortedEbit = new Float64Array(ebitda[m]).sort();
    p10Ebit[m] = sortedEbit[Math.floor(N * 0.10)];
    p50Ebit[m] = sortedEbit[Math.floor(N * 0.50)];
    p90Ebit[m] = sortedEbit[Math.floor(N * 0.90)];

    const sortedPay = new Float64Array(payingUsers[m]).sort();
    p10Pay[m] = sortedPay[Math.floor(N * 0.10)];
    p50Pay[m] = sortedPay[Math.floor(N * 0.50)];
    p90Pay[m] = sortedPay[Math.floor(N * 0.90)];

    const sortedCash = new Float64Array(cash[m]).sort();
    p10Cash[m] = sortedCash[Math.floor(N * 0.10)];
    p50Cash[m] = sortedCash[Math.floor(N * 0.50)];
    p90Cash[m] = sortedCash[Math.floor(N * 0.90)];
  }

  // ── UNIT ECONOMICS PERCENTILES ──
  function percOf(arr: Float64Array) {
    const s = new Float64Array(arr).sort();
    const n = s.length;
    return {
      p10: s[Math.floor(n * 0.10)],
      p50: s[Math.floor(n * 0.50)],
      p90: s[Math.floor(n * 0.90)],
    };
  }

  // Burn multiple: net monthly burn / net new MRR (derived from P50 percentile arrays)
  const burnMultipleP50: number[] = new Array(36).fill(0);
  for (let m = 1; m < 36; m++) {
    const netBurn = Math.max(0, -p50Ebit[m]);
    const newMRR  = Math.max(0, p50Rev[m] - p50Rev[m - 1]);
    burnMultipleP50[m] = newMRR > 100 ? netBurn / newMRR : 0;
  }

  const unitEconomics: UnitEconomics = {
    ltv:           percOf(ltvArr),
    cac:           percOf(cacArr),
    ltvCacRatio:   percOf(ltvCacArr),
    paybackMonths: percOf(paybackArr),
    grossMarginPct: {
      p10: percOf(gmArr).p10 * 100,
      p50: percOf(gmArr).p50 * 100,
      p90: percOf(gmArr).p90 * 100,
    },
    burnMultipleP50,
  };

  // ruin probability
  let ruinCount = 0;
  for (let j = 0; j < N; j++) {
    if (ruin[j] === 1.0) ruinCount++;
  }
  const ruinProbability = ruinCount / N;

  // SOM Floor/Ceiling check (at Month 35)
  let somFloorCount = 0;
  let somCeilingCount = 0;
  for (let j = 0; j < N; j++) {
    if (rev3Usd[j] >= cfg.SOM_YR3_MIN_USD) somFloorCount++;
    if (rev3Usd[j] >= cfg.SOM_YR3_MAX_USD) somCeilingCount++;
  }

  // Sensitivity analysis on Month 35 EBITDA
  const sensitivityInputs = {
    "OSS Growth Yr2": sensG2,
    "OSS Growth Yr3": sensG3,
    "Conversion Rate": sensConv,
    "Annual Churn": sensChurn,
    "Monetization Lag": sensLag,
    "Mktg Multiplier Y3": sensMm3,
    "Eng Headcount Growth": sensHires,
    "USD/INR Exchange Rate": sensUsdInr
  };
  const sensitivity = computeSensitivity(sensitivityInputs, ebitda[35]);

  // ════════════════════════════════════════════════════════════════════
  //  FINITE-DIFFERENCE GREEKS CALCULATION
  // ════════════════════════════════════════════════════════════════════
  const greeks: { Variable: string; Delta: number; Elasticity: number; RuinDelta: number }[] = [];
  if (!skipGreeks && !fixedParam) {
    const parametersToPerturb: { key: keyof SimConfig; name: string; step: number; isRelative: boolean }[] = [
      { key: "B2C_PRICE_USD_GLOBAL", name: "Global Price (USD)", step: 0.02, isRelative: true },
      { key: "CONV_MEAN", name: "Conversion Rate", step: 0.05, isRelative: true },
      { key: "CHURN_MEAN", name: "Annual Churn", step: 0.05, isRelative: true },
      { key: "LAG_MODE", name: "Monetization Lag", step: 1, isRelative: false },
      { key: "oss_yr1_target", name: "OSS Y1 Target Users", step: 0.05, isRelative: true },
      { key: "ENGINEERING_BASE", name: "Engineering Payroll", step: 0.05, isRelative: true }
    ];

    const baseMedianEbitda = p50Ebit[35]; // Month 35 (Y3 End)
    const baseRuin = ruinProbability;

    for (const { key, name, step, isRelative } of parametersToPerturb) {
      const originalVal = cfg[key] as number;
      let perturbedVal: number;
      let dx: number;
      let percentDx: number;
      
      if (isRelative) {
        perturbedVal = originalVal * (1.0 + step);
        dx = perturbedVal - originalVal;
        percentDx = step;
      } else {
        perturbedVal = originalVal + step;
        dx = step;
        percentDx = originalVal !== 0 ? step / originalVal : 0.01;
      }

      if (dx === 0) continue;

      const perturbedCfg = { ...cfg, [key]: perturbedVal, N_SIMS: 2500 };
      const perturbedResults = runSimulation(perturbedCfg, true, seed);

      const newMedianEbitda = perturbedResults.percentiles.ebitda.p50[35];
      const newRuin = perturbedResults.ruinProbability;

      const dEbitda = newMedianEbitda - baseMedianEbitda;
      const dRuin = newRuin - baseRuin;

      const delta = dEbitda / dx;
      const relativeChangeEbitda = baseMedianEbitda !== 0 ? dEbitda / baseMedianEbitda : 0;
      const elasticity = percentDx !== 0 ? relativeChangeEbitda / percentDx : 0;
      const ruinDelta = percentDx !== 0 ? (dRuin / percentDx) * 0.01 : 0;

      greeks.push({
        Variable: name,
        Delta: delta,
        Elasticity: elasticity,
        RuinDelta: ruinDelta
      });
    }
  }

  // ════════════════════════════════════════════════════════════════════
  //  GLOBAL VARIANCE ATTRIBUTION ENGINE (ANOVA DECOMPOSITION)
  // ════════════════════════════════════════════════════════════════════
  const varianceAttribution: { Variable: string; Share: number }[] = [];
  if (!skipGreeks && !fixedParam) {
    const varianceVars: { key: string; name: string }[] = [
      { key: "CONV_MEAN", name: "Conversion Rate" },
      { key: "CHURN_MEAN", name: "Annual Churn" },
      { key: "B2C_PRICE_USD_GLOBAL", name: "Pricing Drivers" },
      { key: "LAG_MODE", name: "Monetization Lag" },
      { key: "oss_yr1_target", name: "OSS Growth Target" },
      { key: "ENGINEERING_BASE", name: "Payroll / Cost Structure" }
    ];

    // Compute base variance for Month 35 EBITDA
    const baseEbitda35 = ebitda[35];
    let sumVal = 0;
    for (let i = 0; i < N; i++) sumVal += baseEbitda35[i];
    const meanEbitda = sumVal / N;
    let varBaseSum = 0;
    for (let i = 0; i < N; i++) {
      const diff = baseEbitda35[i] - meanEbitda;
      varBaseSum += diff * diff;
    }
    const varBase = varBaseSum / (N - 1) || 1.0;

    const varianceReductions: { name: string; reduction: number }[] = [];
    let totalReductions = 0;

    for (const { key, name } of varianceVars) {
      // Run simulation freezing this parameter to its mean value
      const restrictedResults = runSimulation(cfg, true, seed, key);
      
      // Calculate variance under frozen condition
      const reEbitda35 = restrictedResults.ebitda[35];
      let sumRe = 0;
      for (let i = 0; i < N; i++) sumRe += reEbitda35[i];
      const meanRe = sumRe / N;
      let varReSum = 0;
      for (let i = 0; i < N; i++) {
        const diff = reEbitda35[i] - meanRe;
        varReSum += diff * diff;
      }
      const varRe = varReSum / (N - 1) || 0.0;

      // Variance reduction is the direct share explained by that driver
      const reduction = Math.max(0, varBase - varRe);
      varianceReductions.push({ name, reduction });
      totalReductions += reduction;
    }

    varianceReductions.forEach(({ name, reduction }) => {
      const share = totalReductions > 0 ? (reduction / totalReductions) : (1.0 / varianceVars.length);
      varianceAttribution.push({ Variable: name, Share: share });
    });
    
    // Sort highest attribution first
    varianceAttribution.sort((a, b) => b.Share - a.Share);
  }

  return {
    revenue,
    ebitda,
    payingUsers,
    ossUsers,
    cash,
    rev3Usd,
    ruin,
    fundingInjected,
    percentiles: {
      revenue: { p10: p10Rev, p50: p50Rev, p90: p90Rev },
      ebitda: { p10: p10Ebit, p50: p50Ebit, p90: p90Ebit },
      payingUsers: { p10: p10Pay, p50: p50Pay, p90: p90Pay },
      cash: { p10: p10Cash, p50: p50Cash, p90: p90Cash }
    },
    ruinProbability,
    somFloorProbability: somFloorCount / N,
    somCeilingProbability: somCeilingCount / N,
    sensitivity,
    spaghettiEbitda,
    greeks,
    ruinMonthDistribution,
    varianceAttribution,
    unitEconomics,
  };
}

// ════════════════════════════════════════════════════════════════════
//  GRID SWEEP (2D RISK HEATMAP DATA)
// ════════════════════════════════════════════════════════════════════
export interface SweepRequest {
  cfg: SimConfig;
  xParam: "CONV_MEAN" | "CHURN_MEAN" | "B2C_PRICE_USD_GLOBAL" | "oss_yr1_target";
  xRange: [number, number];
  yParam: "CONV_MEAN" | "CHURN_MEAN" | "B2C_PRICE_USD_GLOBAL" | "oss_yr1_target";
  yRange: [number, number];
  metric: "ruin" | "ebitda";
}

export interface SweepResult {
  xValues: number[];
  yValues: number[];
  matrix: number[][];
}

export function runGridSweep(req: SweepRequest): SweepResult {
  const { cfg, xParam, xRange, yParam, yRange, metric } = req;
  const gridSteps = 10;
  
  const xValues: number[] = [];
  const yValues: number[] = [];
  
  for (let i = 0; i < gridSteps; i++) {
    xValues.push(xRange[0] + (i / (gridSteps - 1)) * (xRange[1] - xRange[0]));
    yValues.push(yRange[0] + (i / (gridSteps - 1)) * (yRange[1] - yRange[0]));
  }
  
  const matrix: number[][] = [];
  
  for (let yIdx = 0; yIdx < gridSteps; yIdx++) {
    const row: number[] = [];
    for (let xIdx = 0; xIdx < gridSteps; xIdx++) {
      const testCfg = {
        ...cfg,
        [xParam]: xValues[xIdx],
        [yParam]: yValues[yIdx],
        N_SIMS: 1500
      };
      
      const results = runSimulation(testCfg, true);
      if (metric === "ruin") {
        row.push(results.ruinProbability);
      } else {
        row.push(results.percentiles.ebitda.p50[35]); // Month 35 median EBITDA
      }
    }
    matrix.push(row);
  }
  
  return { xValues, yValues, matrix };
}

// ════════════════════════════════════════════════════════════════════
//  NUMERICAL OPTIMIZATION (AUTO-SOLVER)
// ════════════════════════════════════════════════════════════════════
export interface SolverRequest {
  cfg: SimConfig;
  targetMetric: "ruin" | "ebitda";
  targetValue: number;
  solveParam: "B2C_PRICE_USD_GLOBAL" | "CONV_MEAN" | "CHURN_MEAN" | "oss_yr1_target" | "MARKETING_BASE";
}

export interface SolverResult {
  solvedValue: number;
  steps: { paramValue: number; metricValue: number }[];
  success: boolean;
}

export function runAutoSolver(req: SolverRequest): SolverResult {
  const { cfg, targetMetric, targetValue, solveParam } = req;
  
  let low = 0;
  let high = 0;
  if (solveParam === "B2C_PRICE_USD_GLOBAL") { low = 50; high = 600; }
  else if (solveParam === "CONV_MEAN") { low = 0.005; high = 0.20; }
  else if (solveParam === "CHURN_MEAN") { low = 0.01; high = 0.35; }
  else if (solveParam === "oss_yr1_target") { low = 5000; high = 100000; }
  else if (solveParam === "MARKETING_BASE") { low = 20000; high = 2000000; }
  
  const steps: { paramValue: number; metricValue: number }[] = [];
  const maxIterations = 10;
  let solvedValue = low;
  let success = false;
  
  for (let i = 0; i < maxIterations; i++) {
    const mid = (low + high) / 2;
    const testCfg = { ...cfg, [solveParam]: mid, N_SIMS: 4000 };
    const results = runSimulation(testCfg, true);
    
    let metricValue = 0;
    if (targetMetric === "ruin") {
      metricValue = results.ruinProbability;
    } else {
      metricValue = results.percentiles.ebitda.p50[35]; // Month 35
    }
    
    steps.push({ paramValue: mid, metricValue });
    
    const err = Math.abs(metricValue - targetValue) / (targetValue || 1);
    if (err < 0.03) {
      solvedValue = mid;
      success = true;
      break;
    }
    
    let isPositiveRelationship = true;
    if (targetMetric === "ruin") {
      if (solveParam === "CHURN_MEAN" || solveParam === "MARKETING_BASE") {
        isPositiveRelationship = true;
      } else {
        isPositiveRelationship = false;
      }
    } else {
      if (solveParam === "CHURN_MEAN" || solveParam === "MARKETING_BASE") {
        isPositiveRelationship = false;
      } else {
        isPositiveRelationship = true;
      }
    }
    
    if (isPositiveRelationship) {
      if (metricValue < targetValue) {
        low = mid;
      } else {
        high = mid;
      }
    } else {
      if (metricValue < targetValue) {
        high = mid;
      } else {
        low = mid;
      }
    }
    
    solvedValue = mid;
  }
  
  if (!success && steps.length > 0) {
    steps.sort((a, b) => Math.abs(a.metricValue - targetValue) - Math.abs(b.metricValue - targetValue));
    solvedValue = steps[0].paramValue;
    success = Math.abs(steps[0].metricValue - targetValue) / (targetValue || 1) < 0.08;
  }

  // Final high-resolution verification pass at full N_SIMS
  if (solvedValue !== low) {
    const verifyCfg = { ...cfg, [solveParam]: solvedValue, N_SIMS: cfg.N_SIMS };
    const verifyResults = runSimulation(verifyCfg, true);
    const verifyMetric = targetMetric === "ruin"
      ? verifyResults.ruinProbability
      : verifyResults.percentiles.ebitda.p50[35];
    steps.push({ paramValue: solvedValue, metricValue: verifyMetric });
    success = Math.abs(verifyMetric - targetValue) / (targetValue || 1) < 0.06;
  }

  return { solvedValue, steps, success };
}

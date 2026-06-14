"use client";

import React, { useState, useEffect, useRef } from "react";
import { runSimulation, SimConfig, SimulationResults } from "./utils/mc_engine";
import { 
  DistributionChart, 
  ConfidenceBandChart, 
  TornadoChart, 
  RiskHeatmap, 
  DateOfRuinChart, 
  VarianceAttributionChart 
} from "./components/CanvasCharts";

// ════════════════════════════════════════════════════════════════════
//  STRATEGY DATA WITH INTEGRATED SIMULATOR MODIFIERS
// ════════════════════════════════════════════════════════════════════
interface StrategyCard {
  id: string;
  title: string;
  category: "Market Size" | "Moats & Defense" | "GTM & Platform" | "Commercial Plays";
  summary: string;
  details: string;
  impactLabel: string;
  modifier: Partial<SimConfig>;
}

interface Snapshot {
  id: string;
  name: string;
  cfg: SimConfig;
  results: {
    percentiles: {
      ebitda: {
        p10: number[];
        p50: number[];
        p90: number[];
      }
    };
    ruinProbability: number;
    somFloorProbability: number;
  };
}

const STRATEGIES: StrategyCard[] = [
  {
    id: "tam",
    title: "TAM (Total Addressable)",
    category: "Market Size",
    summary: "Monetized adjacent layer: frontend cloud + PaaS.",
    details: "Global market size is ₹1,26,000–2,52,000 Cr ($15–30B) by 2027, growing at 20–25% CAGR. Comps: Vercel ($200M+ ARR), Cloudflare. India accounts for <2% of paid dev-infra spend. Growth lies in global managed deployments, not the OSS runtime itself.",
    impactLabel: "Model Spot FX & High Target growth limits.",
    modifier: { GLOBAL_FRAC_HIGH: 0.70 }
  },
  {
    id: "sam",
    title: "SAM (Serviceable Addressable)",
    category: "Market Size",
    summary: "Teams shipping SSR React/TS web apps with latency concerns.",
    details: "Narrowed to performance-sensitive buyers who already pay for hosting (e.g., Vercel, Netlify) and require low server cold-starts, sub-ms TTFB, and Core Web Vitals optimization. SAM is estimated at ₹25,200–50,400 Cr ($3–6B) globally.",
    impactLabel: "Increases Conversion Mean to 5.0% by filtering target list.",
    modifier: { CONV_MEAN: 0.05, CONV_STD: 0.012 }
  },
  {
    id: "som",
    title: "SOM (Serviceable Obtainable)",
    category: "Market Size",
    summary: "Targeting ₹16.8–84.0 Cr ($2–10M) ARR in 3 years.",
    details: "Capture rate is fractions of a percent of SAM. Monetization lags OSS adoption by 12–24 months. Focuses on converting developer mindshare into enterprise cloud contracts.",
    impactLabel: "Optimizes target Year 1 OSS users to 30k.",
    modifier: { oss_yr1_target: 30000, LAG_MODE: 15 }
  },
  {
    id: "beachhead",
    title: "Beachhead Market",
    category: "Market Size",
    summary: "D2C Next.js devs in India & Global facing server cost pain.",
    details: "D2C brands care about conversion rates ('100ms = 1% revenue'). Next.js server cost fatigue makes them receptive. Indian D2C brands are highly cost-sensitive, making 'same React, lower server bill' a sharp wedge.",
    impactLabel: "Boosts Conversion Mean to 6.0% and cuts Churn Mean to 6.5%.",
    modifier: { CONV_MEAN: 0.06, CHURN_MEAN: 0.065 }
  },
  {
    id: "nfx",
    title: "Network Effects",
    category: "Moats & Defense",
    summary: "Ecosystem flywheel + Talent density + Protocol standard.",
    details: "Frameworks have indirect network effects: more devs → more libraries/templates → lower adoption friction. ALBEDO's unique angle is the protocol network effect of a binary-opcode wire implementable in any server language (Go, Python).",
    impactLabel: "Reduces Monetization Lag (Mode to 13 months, Max to 18).",
    modifier: { LAG_MODE: 13, LAG_MAX: 18 }
  },
  {
    id: "switching",
    title: "Switching Costs",
    category: "Moats & Defense",
    summary: "Low switching-in friction; High runtime-binding retention.",
    details: "Use the Port-Diff module to keep switching-in costs near-zero (port code in 15 mins). Switch-out is high: once teams rely on server-authoritative state, binary DevTools, and tier-budget governance, migration requires a full re-architecture.",
    impactLabel: "Cuts Churn Mean to 5.0% and Churn Std Dev to 1.5%.",
    modifier: { CHURN_MEAN: 0.05, CHURN_STD: 0.015 }
  },
  {
    id: "advantage",
    title: "Competitive Advantage",
    category: "Moats & Defense",
    summary: "Tier-compiled hydration + Rust rendering path + sub-ms TTFB.",
    details: "No mainstream JS framework does compile-time hydration tiering (A/B/C) with a Rust native runtime. The binary wire allows a performance and DevTools surface (View Wire) that competitors cannot replicate.",
    impactLabel: "Strengthens pricing leverage: B2C global price to ₹21,000 ($250).",
    modifier: { B2C_PRICE_USD_GLOBAL: 250, GLOBAL_FRAC_LOW: 0.20 }
  },
  {
    id: "barriers",
    title: "Barriers to Entry",
    category: "Moats & Defense",
    summary: "Multi-year compiler engineering vs. incumbent distribution moat.",
    details: "Defensive barriers are high (hard to copy Rust tier compiler). Offensive barriers are brutal (Next.js ecosystem gravity, enterprise trust). Overcome this by focusing strictly on the high-performance commerce wedge.",
    impactLabel: "Tightens Churn Std and increases conversion std tolerance.",
    modifier: { CHURN_STD: 0.02, CONV_STD: 0.01 }
  },
  {
    id: "timing",
    title: "Market Timing",
    category: "GTM & Platform",
    summary: "Next.js fatigue meets Rust credibility and server-authoritative trend.",
    details: "React server complexity fatigue is peaking. Edge rendering and Core Web Vitals are now board-level metrics. Rust is trusted in web tooling. The window to launch is open now before incumbents co-opt compile-time tiering.",
    impactLabel: "Reduces monetization lag (Max lag capped to 20 months).",
    modifier: { LAG_MAX: 20, LAG_MIN: 10 }
  },
  {
    id: "category",
    title: "Category Creation",
    category: "GTM & Platform",
    summary: "Tier-compiled, server-authoritative web rendering.",
    details: "Own a new vocabulary. Force competitors to justify their component hydration overhead. Position as 'cheaper, faster Next.js' first to drive initial adoption, then establish the 'Tiers' category.",
    impactLabel: "Increases Global price to ₹18,480 ($220) and conversion mean to 5.0%.",
    modifier: { B2C_PRICE_USD_GLOBAL: 220, CONV_MEAN: 0.05 }
  },
  {
    id: "saas_type",
    title: "Vertical & Horizontal SaaS",
    category: "GTM & Platform",
    summary: "Horizontal framework product, highly verticalized GTM wedge.",
    details: "Stay horizontal as an engine (web frameworks serve all), but target a specific vertical (e.g. D2C storefronts) for early case studies. Dominating commerce references facilitates expansion to internal dashboards.",
    impactLabel: "Increases Global conversion mean to 4.5%.",
    modifier: { CONV_MEAN: 0.045 }
  },
  {
    id: "platform",
    title: "Platform Model",
    category: "GTM & Platform",
    summary: "Ecosystem expansion from framework to cloud and marketplace.",
    details: "Sequencing is key: adoption → managed PaaS cloud → DevTools observability → plugin ecosystem. Treat the binary wire protocol as the platform's TCP/IP standard.",
    impactLabel: "B2C Global price to ₹19,320 ($230), Y2 and Y3 engineer hires stabilized.",
    modifier: { B2C_PRICE_USD_GLOBAL: 230, ENG_ADD_YR2_MU: 2, ENG_ADD_YR3_MU: 3 }
  },
  {
    id: "marketplace",
    title: "Marketplaces",
    category: "Commercial Plays",
    summary: "Take-rate templates and component plugins.",
    details: "A two-sided templates marketplace should emerge in Year 2/3. Leverages developer contributions to expand product utility without payroll overhead. Secondary monetization channel.",
    impactLabel: "Adds B2B contract simulation capability.",
    modifier: { include_b2b: true, b2b_deal_prob: 0.5 }
  },
  {
    id: "aggregators",
    title: "Aggregators",
    category: "Commercial Plays",
    summary: "Aggregating compute between developer app layers.",
    details: "Own the deployment standard to sit between developers and raw edge compute. In the long-run, the managed PaaS aggregates workloads, driving down unit infrastructure costs.",
    impactLabel: "Reduces infrastructure scaling exponent to 0.60.",
    modifier: { INFRA_SCALE_EXP: 0.60 }
  },
  {
    id: "red_ocean",
    title: "Red Ocean Strategy",
    category: "Commercial Plays",
    summary: "Avoid competing on generic framework features.",
    details: "Directly fighting Next.js or Nuxt on broad feature parity is a losing play. Entrenched players own developer attention. Steer clear of head-on feature wars.",
    impactLabel: "Simulates conservative pricing pressure (INR tier to ₹10k).",
    modifier: { B2C_PRICE_INR: 10000 }
  },
  {
    id: "blue_ocean",
    title: "Blue Ocean Strategy",
    category: "Commercial Plays",
    summary: "Creating uncontested space on performance/cost ratios.",
    details: "Redefine buying criteria from DX features to 'server costs + hydration tiers'. The Business Impact Calculator acts as a blue ocean tool, moving buyers to an axis where incumbents lose.",
    impactLabel: "Increases global fraction (up to 70%) and price to ₹20,160 ($240).",
    modifier: { GLOBAL_FRAC_LOW: 0.25, GLOBAL_FRAC_HIGH: 0.70, B2C_PRICE_USD_GLOBAL: 240 }
  }
];

// ════════════════════════════════════════════════════════════════════
//  BENCHMARK RANGES FOR SLIDER ANNOTATIONS
// ════════════════════════════════════════════════════════════════════
const BENCHMARKS: Record<string, { typical: [number, number]; aggressive: [number, number]; label: string }> = {
  CONV_MEAN:           { typical: [0.02, 0.05], aggressive: [0.05, 0.08], label: "2–5% typical | 5–8% aggressive" },
  CHURN_MEAN:          { typical: [0.05, 0.12], aggressive: [0.12, 0.20], label: "5–12% typical | >12% high" },
  B2C_PRICE_USD_GLOBAL:{ typical: [150, 300],   aggressive: [300, 450],   label: "$150–300 typical | $300+ premium" },
  LAG_MODE:            { typical: [3, 9],        aggressive: [9, 18],      label: "3–9 mo typical | 9–18 mo enterprise" },
};

const DEFAULT_CFG_VALUES = {
  oss_yr1_target: 20000, B2C_PRICE_INR: 12000, B2C_PRICE_USD_GLOBAL: 200,
  GLOBAL_FRAC_LOW: 0.10, GLOBAL_FRAC_HIGH: 0.60, CONV_MEAN: 0.04, CONV_STD: 0.015,
  CHURN_MEAN: 0.08, CHURN_STD: 0.025, LAG_MIN: 0, LAG_MODE: 3, LAG_MAX: 8,
  INFRA_SCALE_EXP: 0.65, ENG_ADD_YR2_MU: 3, ENG_ADD_YR3_MU: 4,
  include_b2b: false, b2b_deal_prob: 0.35, enable_funding_trigger: false,
  SOM_YR3_MIN_USD: 2000000, corr_price_conv: -0.35, corr_conv_churn: 0.25,
  REVENUE_MODEL: "linear_saas" as const, INFRA_MODEL: "exponential" as const,
  ENGINEERING_BASE: 2400000, MARKETING_BASE: 240000,
};

// ════════════════════════════════════════════════════════════════════
//  INSIGHT ENGINE
// ════════════════════════════════════════════════════════════════════
function generateInsights(results: SimulationResults, cfg: SimConfig): string[] {
  const insights: string[] = [];

  // 1. Cash cliff / ruin timing
  if (results.ruinProbability > 0.02) {
    const peak = results.ruinMonthDistribution.indexOf(
      Math.max(...results.ruinMonthDistribution)
    );
    if (peak > 0) {
      insights.push(
        `Cash cliff peaks at Month ${peak}. Initiate the next funding round by Month ${Math.max(1, peak - 6)} to maintain 6-month buffer.`
      );
    }
  }

  // 2. Dominant variance driver
  if (results.varianceAttribution?.length > 0) {
    const top = results.varianceAttribution[0];
    insights.push(
      `${top.Variable} explains ${(top.Share * 100).toFixed(0)}% of EBITDA variance — stabilising it reduces financial risk more than any other lever.`
    );
  }

  // 3. LTV/CAC health
  const ratio = results.unitEconomics?.ltvCacRatio?.p50 ?? 0;
  if (ratio > 0) {
    if (ratio < 3) {
      insights.push(`Median LTV/CAC of ${ratio.toFixed(1)}× is below the 3× viability floor. Reduce CAC via organic GTM or improve gross retention.`);
    } else if (ratio < 10) {
      insights.push(`Median LTV/CAC of ${ratio.toFixed(1)}× is healthy. Above 10× signals room to invest more aggressively in growth.`);
    } else {
      insights.push(`Median LTV/CAC of ${ratio.toFixed(0)}× is exceptional — typical of high-velocity PLG adoption. Safe to increase marketing spend.`);
    }
  }

  // 4. Payback / SOM
  const payback = results.unitEconomics?.paybackMonths?.p50 ?? 0;
  if (payback > 18) {
    insights.push(`Median CAC payback of ${payback.toFixed(0)} months exceeds the 18-month SaaS benchmark. Prioritise conversion lag reduction or price increase.`);
  } else if (results.somFloorProbability < 0.5) {
    insights.push(
      `P(ARR ≥ $${(cfg.SOM_YR3_MIN_USD / 1e6).toFixed(1)}M) = ${(results.somFloorProbability * 100).toFixed(0)}%. Use the Auto-Solver on Conversion Rate to close this gap.`
    );
  }

  return insights.slice(0, 4);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<"quant" | "strategy">("quant");
  const [chartTab, setChartTab] = useState<"timeline" | "density" | "sensitivity" | "heatmap" | "ruin_month" | "variance_attr">("timeline");
  const [selectedStrategy, setSelectedStrategy] = useState<StrategyCard | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [bandMode, setBandMode] = useState<"ebitda" | "cash">("ebitda");
  const [historicalActuals, setHistoricalActuals] = useState<number[]>([
    -12000000, -11200000, -10500000, -9800000, -8900000, -8000000,
    -7000000, -6200000, -5000000, -3800000, -2500000, -1200000,
  ]);
  const [actualsExpanded, setActualsExpanded] = useState(false);
  const [strategyDiff, setStrategyDiff] = useState<Record<string, { from: any; to: any }> | null>(null);
  const [copyLinkFeedback, setCopyLinkFeedback] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    // Hydrate config from URL on first load
    try {
      const params = new URLSearchParams(window.location.search);
      const encoded = params.get("s");
      if (encoded) {
        const decoded = JSON.parse(atob(encoded));
        setCfg((prev) => ({ ...prev, ...decoded }));
      }
    } catch (_) { /* malformed URL — ignore */ }
  }, []);

  // ════════════════════════════════════════════════════════════════════
  //  QUANT SIMULATOR CONFIG STATE (UPGRADED FOR FP&A FEATURES)
  // ════════════════════════════════════════════════════════════════════
  const [cfg, setCfg] = useState<SimConfig>({
    N_SIMS: 10000,
    oss_yr1_target: 20000,
    B2C_PRICE_INR: 12000,
    B2C_PRICE_USD_GLOBAL: 200,
    GLOBAL_FRAC_LOW: 0.10,
    GLOBAL_FRAC_HIGH: 0.60,
    CONV_MEAN: 0.04,
    CONV_STD: 0.015,
    CHURN_MEAN: 0.08,
    CHURN_STD: 0.025,
    LAG_MIN: 0,
    LAG_MODE: 3,
    LAG_MAX: 8,
    SERVER_CAPEX_YR1: 300000,
    SERVER_ELECTRICITY: 120000,
    SERVER_INTERNET: 60000,
    CUSTOMER_SUPPORT: 100000,
    ENGINEERING_BASE: 2400000,
    SOFTWARE_AI_SUBS: 180000,
    MARKETING_BASE: 240000,
    INFRA_SCALE_EXP: 0.65,
    INFRA_BASE_USERS: 10000,
    ENG_ADD_YR2_MU: 3,
    ENG_ADD_YR2_SIG: 1.0,
    ENG_ADD_YR3_MU: 4,
    ENG_ADD_YR3_SIG: 1.5,
    MKTG_MULT_YR1_MIN: 1.0,
    MKTG_MULT_YR1_MAX: 2.5,
    MKTG_MULT_YR2_MIN: 1.5,
    MKTG_MULT_YR2_MAX: 4.0,
    MKTG_MULT_YR3_MIN: 2.0,
    MKTG_MULT_YR3_MAX: 6.0,
    USD_INR_SPOT: 84.0,
    USD_INR_VOL: 0.08,
    RUNWAY_LOW: 1000000,
    RUNWAY_HIGH: 5000000,
    SOM_YR3_MIN_USD: 2000000,
    SOM_YR3_MAX_USD: 10000000,
    include_b2b: false,
    b2b_deal_acv_usd: 80000,
    b2b_deal_prob: 0.35,
    enable_funding_trigger: false,
    funding_trigger_threshold_inr: 500000,
    funding_amount_inr: 25000000,
    
    // Correlations & structural equations
    corr_price_conv: -0.35,
    corr_conv_churn: 0.25,
    REVENUE_MODEL: "linear_saas",
    INFRA_MODEL: "exponential",
  });

  const [appliedStrategies, setAppliedStrategies] = useState<string[]>([]);

  // ════════════════════════════════════════════════════════════════════
  //  WEB WORKER & STATE HANDLERS
  // ════════════════════════════════════════════════════════════════════
  const [results, setResults] = useState<SimulationResults>(() => runSimulation(cfg));
  const [isLoading, setIsLoading] = useState(false);

  // Heatmap sweep parameters
  const [sweepXParam, setSweepXParam] = useState<"CONV_MEAN" | "CHURN_MEAN" | "B2C_PRICE_USD_GLOBAL" | "oss_yr1_target">("CONV_MEAN");
  const [sweepYParam, setSweepYParam] = useState<"CHURN_MEAN" | "CONV_MEAN" | "B2C_PRICE_USD_GLOBAL" | "oss_yr1_target">("CHURN_MEAN");
  const [sweepMetric, setSweepMetric] = useState<"ruin" | "ebitda">("ruin");
  const [sweepResults, setSweepResults] = useState<any>(null);
  const [isSweepLoading, setIsSweepLoading] = useState(false);

  // Auto-Solver parameters
  const [solveParam, setSolveParam] = useState<"B2C_PRICE_USD_GLOBAL" | "CONV_MEAN" | "CHURN_MEAN" | "oss_yr1_target">("CONV_MEAN");
  const [solveTargetMetric, setSolveTargetMetric] = useState<"ruin" | "ebitda">("ruin");
  const [solveTargetValue, setSolveTargetValue] = useState<number>(0.05);
  const [solveResults, setSolveResults] = useState<any>(null);
  const [isSolveLoading, setIsSolveLoading] = useState(false);
  const solveParamRef = useRef<string>("CONV_MEAN");

  // A/B Scenario Snapshots
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [compareSnapshotId, setCompareSnapshotId] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);

  // Load snapshots from local storage on client load
  useEffect(() => {
    const saved = localStorage.getItem("albedo_snapshots");
    if (saved) {
      try {
        setSnapshots(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to load snapshots", e);
      }
    }
  }, []);

  // Initialize Worker
  useEffect(() => {
    const worker = new Worker(new URL('./utils/mc_engine.worker.ts', import.meta.url));
    workerRef.current = worker;

    worker.onmessage = (event) => {
      const { type, results: data, error } = event.data;
      if (type === "SIMULATION_SUCCESS") {
        setResults(data);
        setIsLoading(false);
      } else if (type === "SWEEP_SUCCESS") {
        setSweepResults(data);
        setIsSweepLoading(false);
      } else if (type === "SOLVE_SUCCESS") {
        setSolveResults(data);
        setIsSolveLoading(false);
        if (data && data.success) {
          const solvedKey = solveParamRef.current as keyof SimConfig;
          setCfg(prev => ({
            ...prev,
            [solvedKey]: data.solvedValue
          }));
        }
      } else if (type === "ERROR") {
        console.error("Worker error:", error);
        setIsLoading(false);
        setIsSweepLoading(false);
        setIsSolveLoading(false);
      }
    };

    worker.postMessage({ type: "RUN_SIMULATION", payload: cfg });

    return () => {
      worker.terminate();
    };
  }, []);

  // Debounced simulation trigger + URL state serialization
  const simDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!workerRef.current) return;
    if (simDebounceRef.current) clearTimeout(simDebounceRef.current);
    simDebounceRef.current = setTimeout(() => {
      setIsLoading(true);
      workerRef.current?.postMessage({ type: "RUN_SIMULATION", payload: cfg });
      // Write config to URL so any state is shareable
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("s", btoa(JSON.stringify(cfg)));
        window.history.replaceState(null, "", url.toString());
      } catch (_) { /* ignore */ }
    }, 180);
  }, [cfg]);

  // Parameter ranges helper for sweeps
  const getSweepRange = (param: string): [number, number] => {
    if (param === "CONV_MEAN") return [0.01, 0.12];
    if (param === "CHURN_MEAN") return [0.02, 0.22];
    if (param === "B2C_PRICE_USD_GLOBAL") return [100, 500];
    if (param === "oss_yr1_target") return [5000, 60000];
    return [0, 1];
  };

  // Trigger grid sweep for risk heatmap
  useEffect(() => {
    if (!workerRef.current) return;
    if (chartTab !== "heatmap") return;
    setIsSweepLoading(true);
    workerRef.current.postMessage({
      type: "RUN_SWEEP",
      payload: {
        cfg,
        xParam: sweepXParam,
        xRange: getSweepRange(sweepXParam),
        yParam: sweepYParam,
        yRange: getSweepRange(sweepYParam),
        metric: sweepMetric
      }
    });
  }, [cfg, chartTab, sweepXParam, sweepYParam, sweepMetric]);

  const handleRunSolver = () => {
    if (!workerRef.current) return;
    setIsSolveLoading(true);
    solveParamRef.current = solveParam;
    workerRef.current.postMessage({
      type: "RUN_SOLVE",
      payload: {
        cfg,
        targetMetric: solveTargetMetric,
        targetValue: solveTargetValue,
        solveParam
      }
    });
  };

  const handleSaveSnapshot = (name: string) => {
    if (!results) return;
    const newSnapshot: Snapshot = {
      id: Math.random().toString(36).substring(2, 9),
      name: name || `Snapshot ${snapshots.length + 1}`,
      cfg: { ...cfg },
      results: {
        percentiles: {
          ebitda: {
            p10: [...results.percentiles.ebitda.p10],
            p50: [...results.percentiles.ebitda.p50],
            p90: [...results.percentiles.ebitda.p90]
          }
        },
        ruinProbability: results.ruinProbability,
        somFloorProbability: results.somFloorProbability
      }
    };
    const updated = [...snapshots, newSnapshot];
    setSnapshots(updated);
    localStorage.setItem("albedo_snapshots", JSON.stringify(updated));
  };

  const handleDeleteSnapshot = (id: string) => {
    const updated = snapshots.filter(s => s.id !== id);
    setSnapshots(updated);
    localStorage.setItem("albedo_snapshots", JSON.stringify(updated));
    if (compareSnapshotId === id) {
      setCompareSnapshotId(null);
    }
  };

  const handleDragSOM = (newSomUSD: number) => {
    setCfg(prev => ({
      ...prev,
      SOM_YR3_MIN_USD: newSomUSD
    }));
  };

  const handleDragMedianPrice = (newPriceUSD: number) => {
    setCfg(prev => ({
      ...prev,
      B2C_PRICE_USD_GLOBAL: newPriceUSD
    }));
  };

  const handleApplyStrategy = (strat: StrategyCard) => {
    setCfg((prev) => {
      const diff: Record<string, { from: any; to: any }> = {};
      for (const [k, v] of Object.entries(strat.modifier)) {
        const existing = (prev as any)[k];
        if (existing !== v) diff[k] = { from: existing, to: v };
      }
      setStrategyDiff(diff);
      return { ...prev, ...strat.modifier };
    });
    if (!appliedStrategies.includes(strat.id)) {
      setAppliedStrategies((prev) => [...prev, strat.id]);
    }
  };

  const handleStrategyClick = (strat: StrategyCard) => {
    setSelectedStrategy(strat);
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleResetModifiers = () => {
    setCfg((prev) => ({
      ...prev,
      oss_yr1_target: 20000,
      B2C_PRICE_INR: 12000,
      B2C_PRICE_USD_GLOBAL: 200,
      GLOBAL_FRAC_LOW: 0.10,
      GLOBAL_FRAC_HIGH: 0.60,
      CONV_MEAN: 0.04,
      CONV_STD: 0.015,
      CHURN_MEAN: 0.08,
      CHURN_STD: 0.025,
      LAG_MIN: 0,
      LAG_MODE: 3,
      LAG_MAX: 8,
      INFRA_SCALE_EXP: 0.65,
      ENG_ADD_YR2_MU: 3,
      ENG_ADD_YR3_MU: 4,
      include_b2b: false,
      b2b_deal_prob: 0.35,
      enable_funding_trigger: false,
      SOM_YR3_MIN_USD: 2000000,
      corr_price_conv: -0.35,
      corr_conv_churn: 0.25,
      REVENUE_MODEL: "linear_saas",
      INFRA_MODEL: "exponential",
    }));
    setAppliedStrategies([]);
  };

  const handleExportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "ALBEDO QUANT Forecast - 36-Month Monte Carlo Simulation Run\r\n";
    csvContent += `Generated At,${new Date().toISOString().split('T')[0]}\r\n`;
    csvContent += `Simulations,${cfg.N_SIMS}\r\n\r\n`;

    csvContent += "INPUT PARAMETERS\r\n";
    csvContent += `OSS Y1 Target Users,${cfg.oss_yr1_target}\r\n`;
    csvContent += `B2C Price (INR),${cfg.B2C_PRICE_INR}\r\n`;
    csvContent += `B2C Price Global (USD),${cfg.B2C_PRICE_USD_GLOBAL}\r\n`;
    csvContent += `Global Fraction Range,${cfg.GLOBAL_FRAC_LOW} to ${cfg.GLOBAL_FRAC_HIGH}\r\n`;
    csvContent += `Conversion Rate Mean,${cfg.CONV_MEAN}\r\n`;
    csvContent += `Churn Rate Mean,${cfg.CHURN_MEAN}\r\n`;
    csvContent += `Monetization Lag (Mode),${cfg.LAG_MODE} months\r\n`;
    csvContent += `USD/INR Spot,${cfg.USD_INR_SPOT}\r\n`;
    csvContent += `Runway Range (INR),${cfg.RUNWAY_LOW} to ${cfg.RUNWAY_HIGH}\r\n\r\n`;

    csvContent += "NUMERICAL CONFIDENCE MATRIX (M35 Year 3 End)\r\n";
    csvContent += "Metric,Confidence,Month 11 (Y1),Month 23 (Y2),Month 35 (Y3)\r\n";
    
    const rev = results.percentiles.revenue;
    const ebit = results.percentiles.ebitda;
    const pay = results.percentiles.payingUsers;

    csvContent += `Revenue (INR),P90,${rev.p90[11]},${rev.p90[23]},${rev.p90[35]}\r\n`;
    csvContent += `Revenue (INR),P50,${rev.p50[11]},${rev.p50[23]},${rev.p50[35]}\r\n`;
    csvContent += `Revenue (INR),P10,${rev.p10[11]},${rev.p10[23]},${rev.p10[35]}\r\n`;
    
    csvContent += `EBITDA (INR),P90,${ebit.p90[11]},${ebit.p90[23]},${ebit.p90[35]}\r\n`;
    csvContent += `EBITDA (INR),P50,${ebit.p50[11]},${ebit.p50[23]},${ebit.p50[35]}\r\n`;
    csvContent += `EBITDA (INR),P10,${ebit.p10[11]},${ebit.p10[23]},${ebit.p10[35]}\r\n`;

    csvContent += `Paying Users,P90,${pay.p90[11]},${pay.p90[23]},${pay.p90[35]}\r\n`;
    csvContent += `Paying Users,P50,${pay.p50[11]},${pay.p50[23]},${pay.p50[35]}\r\n`;
    csvContent += `Paying Users,P10,${pay.p10[11]},${pay.p10[23]},${pay.p10[35]}\r\n\r\n`;

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `ALBEDO_Monthly_Forecast_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const cr = (v: number) => `₹${(v / 1e7).toFixed(2)} Cr`;

  if (!isMounted) {
    return (
      <div className="min-h-screen bg-[#030303] text-zinc-100 flex flex-col font-sans select-none">
        <header className="border-b border-white/5 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50 bg-[#030303]/80">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center bg-white/5 shadow-inner">
              <span className="text-white font-mono text-sm font-bold tracking-widest">A</span>
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-[0.25em] text-white">ALBEDO</h1>
              <p className="text-[10px] text-zinc-500 font-mono tracking-wider">DOM COMPILER & EDGE PaaS CORE</p>
            </div>
          </div>
        </header>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#030303] text-zinc-100 liquid-grid flex flex-col font-sans select-none liquid-bg-flow">
      {/* ────────────────────────────────────────────────────────────────
          TOP SYSTEM NAVIGATION BAR
          ──────────────────────────────────────────────────────────────── */}
      <header className="border-b border-white/5 backdrop-blur-md px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4 sticky top-0 z-50 bg-[#030303]/80">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center bg-white/5 shadow-inner">
            <span className="text-white font-mono text-sm font-bold tracking-widest">A</span>
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-[0.25em] text-white">ALBEDO</h1>
            <p className="text-[10px] text-zinc-500 font-mono tracking-wider">DOM COMPILER & EDGE PaaS CORE</p>
          </div>
        </div>

        {/* Console / Strategic toggle view switches */}
        <div className="flex bg-zinc-950/60 p-1 border border-white/5 rounded-full backdrop-blur-xl">
          <button
            onClick={() => setActiveTab("quant")}
            className={`px-3 sm:px-5 py-1.5 text-[10px] sm:text-xs font-mono tracking-widest rounded-full transition-all duration-300 ${
              activeTab === "quant"
                ? "bg-white text-black font-semibold shadow-[0_0_12px_rgba(255,255,255,0.4)]"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            QUANT LAB
          </button>
          <button
            onClick={() => setActiveTab("strategy")}
            className={`px-3 sm:px-5 py-1.5 text-[10px] sm:text-xs font-mono tracking-widest rounded-full transition-all duration-300 ${
              activeTab === "strategy"
                ? "bg-white text-black font-semibold shadow-[0_0_12px_rgba(255,255,255,0.4)]"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            STRATEGIC NEXUS
          </button>
        </div>

        {/* Real-time stats + actions */}
        <div className="hidden lg:flex items-center gap-4 text-[11px] font-mono text-zinc-500">
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${isLoading ? "bg-amber-400 animate-ping" : "bg-emerald-500 animate-pulse"}`}></span>
            <span>{isLoading ? "RUNNING ASYNC PLOTS..." : "SIMULATION LOAD: 10,000 PATHS"}</span>
          </div>
          <div>SPOT: ₹{cfg.USD_INR_SPOT.toFixed(0)}/$</div>
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href).then(() => {
                setCopyLinkFeedback(true);
                setTimeout(() => setCopyLinkFeedback(false), 2000);
              });
            }}
            className="border border-white/10 hover:border-white/25 rounded px-2.5 py-1 text-[9px] hover:text-white transition-all"
          >
            {copyLinkFeedback ? "✓ COPIED" : "COPY LINK"}
          </button>
          <button
            onClick={() => window.print()}
            className="border border-white/10 hover:border-white/25 rounded px-2.5 py-1 text-[9px] hover:text-white transition-all"
          >
            PRINT / PDF
          </button>
        </div>
      </header>

      {/* ────────────────────────────────────────────────────────────────
          QUANT LAB: FORECASTING AND FORENSIC MODELLING
          ──────────────────────────────────────────────────────────────── */}
      {activeTab === "quant" && (
        <main className="flex-1 grid grid-cols-1 xl:grid-cols-4 gap-6 p-6 max-w-[1700px] w-full mx-auto relative font-sans">
          {/* LEFT PARAMETER CONSOLE DRAWERS */}
          <div className={`
            fixed inset-y-0 left-0 z-50 w-full max-w-[340px] bg-[#030303]/95 backdrop-blur-xl p-6 border-r border-white/10 overflow-y-auto transition-transform duration-300 xl:relative xl:inset-auto xl:z-0 xl:bg-transparent xl:backdrop-blur-none xl:p-0 xl:overflow-y-visible xl:translate-x-0 xl:max-w-none xl:border-r-0 xl:col-span-1 flex flex-col gap-5
            ${isSidebarOpen ? "translate-x-0" : "-translate-x-full xl:translate-x-0"}
          `}>
            {/* Mobile Sidebar Header */}
            <div className="flex items-center justify-between xl:hidden border-b border-white/5 pb-3">
              <span className="text-xs font-mono font-bold text-white tracking-widest">PARAMETERS</span>
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="text-zinc-400 hover:text-white text-[10px] font-mono border border-white/10 hover:border-white/20 rounded px-2.5 py-1"
              >
                CLOSE
              </button>
            </div>

            <div className="liquid-glass rounded-2xl p-5 border border-white/5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold font-mono tracking-widest text-zinc-400">CONTROL CONSOLE</h3>
                {appliedStrategies.length > 0 && (
                  <button
                    onClick={handleResetModifiers}
                    className="text-[10px] font-mono text-zinc-500 hover:text-white border border-white/10 hover:border-white/20 rounded px-2 py-0.5 transition"
                  >
                    RESET MODS
                  </button>
                )}
              </div>

              {/* Collapsible Section: Model Drivers & Correlations */}
              <div className="space-y-4 mb-6">
                <div className="border-b border-white/5 pb-2">
                  <h4 className="text-[10px] font-mono text-white tracking-widest uppercase">Model Drivers & Correlations</h4>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="flex justify-between text-[10px] mb-1 font-mono">
                      <span className="text-zinc-400">Revenue Equation Mode</span>
                      <span className="text-white font-bold uppercase">{cfg.REVENUE_MODEL.replace("_", " ")}</span>
                    </label>
                    <select
                      value={cfg.REVENUE_MODEL}
                      onChange={(e) => setCfg({ ...cfg, REVENUE_MODEL: e.target.value as any })}
                      className="w-full bg-zinc-950 border border-white/10 text-white rounded px-2 py-1 text-[11px] font-mono"
                    >
                      <option value="linear_saas">Linear SaaS (Subscription)</option>
                      <option value="usage_api">Usage API (Lognormal Variance)</option>
                    </select>
                  </div>

                  <div>
                    <label className="flex justify-between text-[10px] mb-1 font-mono">
                      <span className="text-zinc-400">Infrastructure Cost Model</span>
                      <span className="text-white font-bold uppercase">{cfg.INFRA_MODEL.replace("_", " ")}</span>
                    </label>
                    <select
                      value={cfg.INFRA_MODEL}
                      onChange={(e) => setCfg({ ...cfg, INFRA_MODEL: e.target.value as any })}
                      className="w-full bg-zinc-950 border border-white/10 text-white rounded px-2 py-1 text-[11px] font-mono"
                    >
                      <option value="exponential">Exponential Scaling</option>
                      <option value="tiered_steps">Tiered Steps (₹1L capex per 10k users)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] mb-1 font-mono">
                      <span className="text-zinc-400">Price-Conversion Elasticity</span>
                      <span className="text-white font-bold">{(cfg.corr_price_conv).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="-0.80"
                      max="0.00"
                      step="0.05"
                      value={cfg.corr_price_conv}
                      onChange={(e) => setCfg({ ...cfg, corr_price_conv: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] mb-1 font-mono">
                      <span className="text-zinc-400">Conversion-Churn Correlation</span>
                      <span className="text-white font-bold">{(cfg.corr_conv_churn).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0.00"
                      max="0.80"
                      step="0.05"
                      value={cfg.corr_conv_churn}
                      onChange={(e) => setCfg({ ...cfg, corr_conv_churn: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Collapsible Section: Market & Growth */}
              <div className="space-y-4 mb-6">
                <div className="border-b border-white/5 pb-2">
                  <h4 className="text-[10px] font-mono text-white tracking-widest uppercase">Growth & Conversion</h4>
                </div>
                
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">OSS Y1 Target Users</span>
                      <span className="text-white font-bold">{(cfg.oss_yr1_target).toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min="5000"
                      max="80000"
                      step="1000"
                      value={cfg.oss_yr1_target}
                      onChange={(e) => setCfg({ ...cfg, oss_yr1_target: parseInt(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">OSS → Paid Conversion</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-white font-bold">{(cfg.CONV_MEAN * 100).toFixed(1)}%</span>
                        {cfg.CONV_MEAN !== DEFAULT_CFG_VALUES.CONV_MEAN && (
                          <button onClick={() => setCfg(p => ({ ...p, CONV_MEAN: DEFAULT_CFG_VALUES.CONV_MEAN }))} className="text-zinc-600 hover:text-zinc-300 text-[10px]" title="Reset">↺</button>
                        )}
                      </div>
                    </div>
                    <input type="range" min="0.01" max="0.12" step="0.005" value={cfg.CONV_MEAN}
                      onChange={(e) => setCfg({ ...cfg, CONV_MEAN: parseFloat(e.target.value) })} className="w-full" />
                    <div className="text-[8px] font-mono text-zinc-600 mt-0.5">{BENCHMARKS.CONV_MEAN.label}</div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">Annual Churn Rate</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-white font-bold">{(cfg.CHURN_MEAN * 100).toFixed(1)}%</span>
                        {cfg.CHURN_MEAN !== DEFAULT_CFG_VALUES.CHURN_MEAN && (
                          <button onClick={() => setCfg(p => ({ ...p, CHURN_MEAN: DEFAULT_CFG_VALUES.CHURN_MEAN }))} className="text-zinc-600 hover:text-zinc-300 text-[10px]" title="Reset">↺</button>
                        )}
                      </div>
                    </div>
                    <input type="range" min="0.02" max="0.25" step="0.005" value={cfg.CHURN_MEAN}
                      onChange={(e) => setCfg({ ...cfg, CHURN_MEAN: parseFloat(e.target.value) })} className="w-full" />
                    <div className="text-[8px] font-mono text-zinc-600 mt-0.5">{BENCHMARKS.CHURN_MEAN.label}</div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">Monetization Lag (Mode)</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-white font-bold">{cfg.LAG_MODE} Months</span>
                        {cfg.LAG_MODE !== DEFAULT_CFG_VALUES.LAG_MODE && (
                          <button onClick={() => setCfg(p => ({ ...p, LAG_MODE: DEFAULT_CFG_VALUES.LAG_MODE, LAG_MIN: 0, LAG_MAX: 8 }))} className="text-zinc-600 hover:text-zinc-300 text-[10px]" title="Reset">↺</button>
                        )}
                      </div>
                    </div>
                    <input type="range" min="0" max="24" step="1" value={cfg.LAG_MODE}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setCfg({ ...cfg, LAG_MODE: val, LAG_MIN: Math.max(0, val - 3), LAG_MAX: val + 5 });
                      }} className="w-full" />
                    <div className="text-[8px] font-mono text-zinc-600 mt-0.5">{BENCHMARKS.LAG_MODE.label}</div>
                  </div>
                </div>
              </div>

              {/* Collapsible Section: Pricing & Global Share */}
              <div className="space-y-4 mb-6">
                <div className="border-b border-white/5 pb-2">
                  <h4 className="text-[10px] font-mono text-white tracking-widest uppercase">Pricing Models</h4>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">Global Pricing (USD/Yr)</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-white font-bold">${cfg.B2C_PRICE_USD_GLOBAL}</span>
                        {cfg.B2C_PRICE_USD_GLOBAL !== DEFAULT_CFG_VALUES.B2C_PRICE_USD_GLOBAL && (
                          <button onClick={() => setCfg(p => ({ ...p, B2C_PRICE_USD_GLOBAL: DEFAULT_CFG_VALUES.B2C_PRICE_USD_GLOBAL }))} className="text-zinc-600 hover:text-zinc-300 text-[10px]" title="Reset">↺</button>
                        )}
                      </div>
                    </div>
                    <input type="range" min="100" max="500" step="10" value={cfg.B2C_PRICE_USD_GLOBAL}
                      onChange={(e) => setCfg({ ...cfg, B2C_PRICE_USD_GLOBAL: parseInt(e.target.value) })} className="w-full" />
                    <div className="text-[8px] font-mono text-zinc-600 mt-0.5">{BENCHMARKS.B2C_PRICE_USD_GLOBAL.label}</div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">Domestic Pricing (INR/Yr)</span>
                      <span className="text-white font-bold">₹{(cfg.B2C_PRICE_INR).toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min="5000"
                      max="30000"
                      step="1000"
                      value={cfg.B2C_PRICE_INR}
                      onChange={(e) => setCfg({ ...cfg, B2C_PRICE_INR: parseInt(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">Global Mix Ceiling</span>
                      <span className="text-white font-bold">{(cfg.GLOBAL_FRAC_HIGH * 100).toFixed(0)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.20"
                      max="0.85"
                      step="0.05"
                      value={cfg.GLOBAL_FRAC_HIGH}
                      onChange={(e) => setCfg({ ...cfg, GLOBAL_FRAC_HIGH: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Collapsible Section: Operating Costs */}
              <div className="space-y-4 mb-6">
                <div className="border-b border-white/5 pb-2">
                  <h4 className="text-[10px] font-mono text-white tracking-widest uppercase">Operating Costs (INR)</h4>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">Engineering Base Cost</span>
                      <span className="text-white font-bold">₹{(cfg.ENGINEERING_BASE).toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min="500000"
                      max="10000000"
                      step="100000"
                      value={cfg.ENGINEERING_BASE}
                      onChange={(e) => setCfg({ ...cfg, ENGINEERING_BASE: parseInt(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1 font-mono">
                      <span className="text-zinc-400">Marketing Base Cost</span>
                      <span className="text-white font-bold">₹{(cfg.MARKETING_BASE).toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min="50000"
                      max="1500000"
                      step="10000"
                      value={cfg.MARKETING_BASE}
                      onChange={(e) => setCfg({ ...cfg, MARKETING_BASE: parseInt(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Collapsible Section: Runway & Strategic Risk */}
              <div className="space-y-4 mb-6">
                <div className="border-b border-white/5 pb-2">
                  <h4 className="text-[10px] font-mono text-white tracking-widest uppercase">Overrides & Strategic Risk</h4>
                </div>

                <div className="space-y-4">
                  {/* B2B */}
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-zinc-200 font-mono">Simulate B2B Contracts</div>
                      <div className="text-[9px] text-zinc-500 font-mono">Stochastic B2B revenue deals</div>
                    </div>
                    <input
                      type="checkbox"
                      className="custom-checkbox"
                      checked={cfg.include_b2b}
                      onChange={(e) => setCfg({ ...cfg, include_b2b: e.target.checked })}
                    />
                  </div>

                  {cfg.include_b2b && (
                    <div className="p-3 bg-white/5 rounded-lg border border-white/5 space-y-3 animate-elastic">
                      <div>
                        <div className="flex justify-between text-[10px] mb-1 font-mono">
                          <span className="text-zinc-400">B2B Deal ACV (USD)</span>
                          <span className="text-white font-bold">${cfg.b2b_deal_acv_usd.toLocaleString()}</span>
                        </div>
                        <input
                          type="range"
                          min="30000"
                          max="150000"
                          step="5000"
                          value={cfg.b2b_deal_acv_usd}
                          onChange={(e) => setCfg({ ...cfg, b2b_deal_acv_usd: parseInt(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                    </div>
                  )}

                  {/* Funding Rounds */}
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-zinc-200 font-mono">Trigger Seed Injection</div>
                      <div className="text-[9px] text-zinc-500 font-mono">Inject cash when below threshold</div>
                    </div>
                    <input
                      type="checkbox"
                      className="custom-checkbox"
                      checked={cfg.enable_funding_trigger}
                      onChange={(e) => setCfg({ ...cfg, enable_funding_trigger: e.target.checked })}
                    />
                  </div>

                  {cfg.enable_funding_trigger && (
                    <div className="p-3 bg-white/5 rounded-lg border border-white/5 space-y-3 animate-elastic">
                      <div>
                        <div className="flex justify-between text-[10px] mb-1 font-mono">
                          <span className="text-zinc-400">Injection Size</span>
                          <span className="text-white font-bold">₹{(cfg.funding_amount_inr / 1e7).toFixed(2)} Cr</span>
                        </div>
                        <input
                          type="range"
                          min="10000000"
                          max="50000000"
                          step="2500000"
                          value={cfg.funding_amount_inr}
                          onChange={(e) => setCfg({ ...cfg, funding_amount_inr: parseInt(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Collapsible Section: Scenario Snapshots Ledger */}
              <div className="space-y-4 mb-6 border-t border-white/5 pt-4">
                <div className="border-b border-white/5 pb-2">
                  <h4 className="text-[10px] font-mono text-white tracking-widest uppercase flex items-center justify-between">
                    <span>Scenario Snapshots</span>
                    <span className="text-[8px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded font-mono">COMPARE</span>
                  </h4>
                </div>

                <div className="space-y-3 text-xs font-mono">
                  <div className="flex gap-2">
                    <input
                      id="snapshot-name-input"
                      type="text"
                      placeholder="Snapshot Name..."
                      className="flex-1 bg-zinc-950 border border-white/10 text-white rounded px-2.5 py-1.5 text-xs"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const input = e.currentTarget;
                          handleSaveSnapshot(input.value);
                          input.value = "";
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        const input = document.getElementById("snapshot-name-input") as HTMLInputElement;
                        if (input) {
                          handleSaveSnapshot(input.value);
                          input.value = "";
                        }
                      }}
                      className="px-3 bg-white text-black text-xs font-bold rounded hover:bg-zinc-200 transition"
                    >
                      SAVE
                    </button>
                  </div>

                  {snapshots.length > 0 ? (
                    <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
                      {snapshots.map((snap) => (
                        <div key={snap.id} className="p-2 bg-white/5 border border-white/5 rounded-lg flex items-center justify-between gap-2">
                          <div className="truncate flex-1">
                            <div className="text-[10px] text-white font-bold truncate">{snap.name}</div>
                            <div className="text-[8px] text-zinc-500 font-mono">
                              Ruin: {(snap.results.ruinProbability * 100).toFixed(1)}% | Y3: ₹{(snap.results.percentiles.ebitda.p50[35] / 1e7).toFixed(1)}Cr
                            </div>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              onClick={() => {
                                if (compareSnapshotId === snap.id) {
                                  setCompareSnapshotId(null);
                                } else {
                                  setCompareSnapshotId(snap.id);
                                }
                              }}
                              className={`px-2 py-0.5 text-[8.5px] rounded border transition ${
                                compareSnapshotId === snap.id
                                  ? "bg-amber-500/20 text-amber-400 border-amber-500/30 font-bold"
                                  : "border-white/10 text-zinc-400 hover:text-white"
                              }`}
                            >
                              {compareSnapshotId === snap.id ? "ACTIVE" : "COMPARE"}
                            </button>
                            <button
                              onClick={() => handleDeleteSnapshot(snap.id)}
                              className="text-zinc-500 hover:text-red-400 text-xs px-1"
                              title="Delete Snapshot"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-zinc-600 text-[9px] text-center py-2">
                      No snapshots saved yet.
                    </div>
                  )}
                </div>
              </div>

              {/* Historical Actuals Input */}
              <div className="space-y-3 border-t border-white/5 pt-4">
                <button
                  onClick={() => setActualsExpanded(v => !v)}
                  className="w-full flex items-center justify-between text-[10px] font-mono text-zinc-400 hover:text-white transition"
                >
                  <span className="tracking-widest uppercase">Historical Actuals (12M EBITDA)</span>
                  <span>{actualsExpanded ? "▲" : "▼"}</span>
                </button>
                {actualsExpanded && (
                  <div className="space-y-2">
                    <p className="text-[8px] font-mono text-zinc-600">Enter monthly EBITDA in ₹ Cr (negative = loss). Updates the solid actuals line on the chart.</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {historicalActuals.map((val, idx) => (
                        <div key={idx}>
                          <label className="text-[7.5px] font-mono text-zinc-600 block mb-0.5">M{idx - 11}</label>
                          <input
                            type="number"
                            step="0.1"
                            value={parseFloat((val / 1e7).toFixed(2))}
                            onChange={(e) => {
                              const newActuals = [...historicalActuals];
                              newActuals[idx] = parseFloat(e.target.value) * 1e7;
                              setHistoricalActuals(newActuals);
                            }}
                            className="w-full bg-zinc-950 border border-white/10 text-white rounded px-1.5 py-1 text-[9px] font-mono"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => setHistoricalActuals([
                        -12000000, -11200000, -10500000, -9800000, -8900000, -8000000,
                        -7000000, -6200000, -5000000, -3800000, -2500000, -1200000,
                      ])}
                      className="text-[9px] font-mono text-zinc-600 hover:text-zinc-300 border border-white/5 rounded px-2 py-0.5 transition"
                    >
                      RESET TO DEMO
                    </button>
                  </div>
                )}
              </div>

              {/* Collapsible Section: Auto-Solver Console */}
              <div className="space-y-4 border-t border-white/5 pt-4">
                <div className="border-b border-white/5 pb-2">
                  <h4 className="text-[10px] font-mono text-white tracking-widest uppercase flex items-center justify-between">
                    <span>Auto-Solver Engine</span>
                    <span className="text-[8px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono font-bold">SOLVE</span>
                  </h4>
                </div>

                <div className="space-y-3 text-xs font-mono">
                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1">Target Constraint</label>
                    <select
                      value={solveTargetMetric}
                      onChange={(e) => {
                        const val = e.target.value as "ruin" | "ebitda";
                        setSolveTargetMetric(val);
                        setSolveTargetValue(val === "ruin" ? 0.05 : 150000000);
                      }}
                      className="w-full bg-zinc-950 border border-white/10 text-white rounded px-2.5 py-1.5"
                    >
                      <option value="ruin">Limit Ruin Probability</option>
                      <option value="ebitda">Target Y3 EBITDA (Month 35)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1">Target Value</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step={solveTargetMetric === "ruin" ? "0.01" : "5000000"}
                        value={solveTargetValue}
                        onChange={(e) => setSolveTargetValue(parseFloat(e.target.value))}
                        className="flex-1 bg-zinc-950 border border-white/10 text-white rounded px-2.5 py-1 font-mono text-xs"
                      />
                      <span className="text-[10px] text-zinc-500 flex items-center shrink-0">
                        {solveTargetMetric === "ruin" ? `(${(solveTargetValue * 100).toFixed(0)}%)` : `(₹${(solveTargetValue / 1e7).toFixed(1)}Cr)`}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1">Parameter to Optimize</label>
                    <select
                      value={solveParam}
                      onChange={(e) => setSolveParam(e.target.value as any)}
                      className="w-full bg-zinc-950 border border-white/10 text-white rounded px-2.5 py-1.5"
                    >
                      <option value="CONV_MEAN">Conversion Rate</option>
                      <option value="B2C_PRICE_USD_GLOBAL">Global Price (USD)</option>
                      <option value="CHURN_MEAN">Annual Churn</option>
                      <option value="oss_yr1_target">OSS Y1 Target Users</option>
                    </select>
                  </div>

                  <button
                    onClick={handleRunSolver}
                    disabled={isSolveLoading}
                    className="w-full py-2.5 rounded-lg text-xs font-semibold bg-white text-black hover:bg-zinc-200 transition duration-300 flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(255,255,255,0.15)] disabled:opacity-50"
                  >
                    {isSolveLoading ? (
                      <>
                        <div className="w-3.5 h-3.5 rounded-full border border-black/30 border-t-black animate-spin"></div>
                        <span>SOLVING...</span>
                      </>
                    ) : (
                      "RUN OPTIMIZER"
                    )}
                  </button>

                  {solveResults && (
                    <div className="p-3 bg-white/5 border border-white/5 rounded-lg text-[10px] space-y-1.5 animate-elastic">
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Status:</span>
                        <span className={solveResults.success ? "text-emerald-400 font-bold" : "text-amber-400 font-bold"}>
                          {solveResults.success ? "CONVERGED" : "BOUND_EXCEEDED"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Solved Value:</span>
                        <span className="text-white font-bold">
                          {solveParam === "CONV_MEAN" || solveParam === "CHURN_MEAN"
                            ? `${(solveResults.solvedValue * 100).toFixed(2)}%`
                            : solveParam === "B2C_PRICE_USD_GLOBAL"
                            ? `$${solveResults.solvedValue.toFixed(0)}`
                            : solveResults.solvedValue.toLocaleString()}
                        </span>
                      </div>
                      
                      <div className="border-t border-white/5 pt-1.5 mt-1.5">
                        <div className="text-[9px] text-zinc-500 uppercase mb-1">Convergence Trace:</div>
                        <div className="max-h-[80px] overflow-y-auto space-y-1 pr-1 font-mono text-[8.5px]">
                          {solveResults.steps.map((step: any, idx: number) => (
                            <div key={idx} className="flex justify-between text-zinc-400 border-b border-white/5 pb-0.5">
                              <span>Step {idx + 1}: {solveParam.includes("MEAN") ? `${(step.paramValue * 100).toFixed(1)}%` : solveParam.includes("PRICE") ? `$${step.paramValue.toFixed(0)}` : step.paramValue.toLocaleString()}</span>
                              <span>→ {solveTargetMetric === "ruin" ? `${(step.metricValue * 100).toFixed(1)}% ruin` : `₹${(step.metricValue / 1e7).toFixed(1)}Cr`}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT VIEWPORT: GLOWING KPIS & GRAPH MODULES */}
          <div className="xl:col-span-3 flex flex-col gap-6">
            {/* GLOWING KPI METRIC ROW */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              {/* Card 1: EBITDA ARR Month 35 */}
              <div className="liquid-glass rounded-2xl p-5 relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full filter blur-xl group-hover:bg-white/10 transition-all"></div>
                <h4 className="text-[9px] font-mono tracking-widest text-zinc-400 mb-2">MEDIAN M35 EBITDA</h4>
                <div className="text-2xl font-extrabold tracking-tight text-white mb-1 font-mono">
                  {cr(results.percentiles.ebitda.p50[35])}
                </div>
                <div className="text-[9px] font-mono text-zinc-500">
                  P10: {cr(results.percentiles.ebitda.p10[35])} | P90: {cr(results.percentiles.ebitda.p90[35])}
                </div>
              </div>

              {/* Card 2: Ruin Probability */}
              <div className="liquid-glass rounded-2xl p-5 relative overflow-hidden group">
                <div className={`absolute top-0 right-0 w-24 h-24 ${results.ruinProbability > 0.3 ? "bg-red-500/5" : "bg-white/5"} rounded-full filter blur-xl transition-all`}></div>
                <h4 className="text-[9px] font-mono tracking-widest text-zinc-400 mb-2">PROBABILITY OF RUIN</h4>
                <div className={`text-2xl font-extrabold tracking-tight mb-1 font-mono ${results.ruinProbability > 0.25 ? "text-red-400 animate-pulse" : "text-white"}`}>
                  {(results.ruinProbability * 100).toFixed(1)}%
                </div>
                <div className="text-[9px] font-mono text-zinc-500 uppercase">
                  {results.ruinProbability > 0.25 ? "CAUTION: HIGH DEPLETION RISK" : "STABLE RUNWAY PROFILE"}
                </div>
              </div>

              {/* Card 3: SOM Attainment */}
              <div className="liquid-glass rounded-2xl p-5 relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full filter blur-xl transition-all"></div>
                <h4 className="text-[9px] font-mono tracking-widest text-zinc-400 mb-2">P(M35 ARR ≥ SOM)</h4>
                <div className="text-2xl font-extrabold tracking-tight text-white mb-1 font-mono">
                  {(results.somFloorProbability * 100).toFixed(1)}%
                </div>
                <div className="text-[9px] font-mono text-zinc-500">
                  Floor: ${cfg.SOM_YR3_MIN_USD / 1e6}M | Ceiling: {(results.somCeilingProbability * 100).toFixed(1)}%
                </div>
              </div>

              {/* Card 4: Unit Economics */}
              <div className="liquid-glass rounded-2xl p-5 relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full filter blur-xl transition-all"></div>
                <h4 className="text-[9px] font-mono tracking-widest text-zinc-400 mb-2">UNIT ECONOMICS (Y2)</h4>
                {results.unitEconomics ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-mono text-zinc-500">LTV / CAC</span>
                      <span className={`text-sm font-extrabold font-mono ${
                        results.unitEconomics.ltvCacRatio.p50 >= 10 ? "text-emerald-400"
                        : results.unitEconomics.ltvCacRatio.p50 >= 3 ? "text-white"
                        : "text-red-400"
                      }`}>
                        {results.unitEconomics.ltvCacRatio.p50 > 999
                          ? ">999×"
                          : `${results.unitEconomics.ltvCacRatio.p50.toFixed(1)}×`}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-mono text-zinc-500">Payback</span>
                      <span className={`text-sm font-bold font-mono ${
                        results.unitEconomics.paybackMonths.p50 <= 12 ? "text-emerald-400"
                        : results.unitEconomics.paybackMonths.p50 <= 18 ? "text-white"
                        : "text-amber-400"
                      }`}>
                        {results.unitEconomics.paybackMonths.p50 > 120
                          ? ">120 mo"
                          : `${results.unitEconomics.paybackMonths.p50.toFixed(0)} mo`}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-mono text-zinc-500">Gross Margin</span>
                      <span className="text-sm font-bold font-mono text-white">
                        {results.unitEconomics.grossMarginPct.p50.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-[9px] text-zinc-500 font-mono">Computing...</div>
                )}
              </div>
            </div>

            {/* INSIGHT CALLOUTS */}
            {(() => {
              const insights = generateInsights(results, cfg);
              if (insights.length === 0) return null;
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {insights.map((insight, idx) => (
                    <div key={idx} className="flex items-start gap-3 px-4 py-3 bg-white/3 border border-white/5 rounded-xl">
                      <span className="text-[10px] font-mono text-zinc-600 mt-0.5 shrink-0">#{idx + 1}</span>
                      <p className="text-[10px] font-mono text-zinc-300 leading-relaxed">{insight}</p>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* MAIN CHART PANEL */}
            <div className="liquid-glass rounded-2xl p-6 flex flex-col flex-1 border border-white/5">
              <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between border-b border-white/5 pb-4 mb-4 gap-3">
                <div className="flex items-center gap-3">
                  <h3 className="text-xs font-bold font-mono tracking-widest text-zinc-400">FINANCIAL GRAPH MODULE</h3>
                  {chartTab === "timeline" && (
                    <div className="flex bg-zinc-950/60 border border-white/5 rounded p-0.5 gap-0.5">
                      <button
                        onClick={() => setBandMode("ebitda")}
                        className={`px-2.5 py-1 text-[9px] font-mono rounded transition-all ${bandMode === "ebitda" ? "bg-white/10 text-white font-semibold" : "text-zinc-500 hover:text-zinc-300"}`}
                      >EBITDA</button>
                      <button
                        onClick={() => setBandMode("cash")}
                        className={`px-2.5 py-1 text-[9px] font-mono rounded transition-all ${bandMode === "cash" ? "bg-white/10 text-white font-semibold" : "text-zinc-500 hover:text-zinc-300"}`}
                      >CASH BAL</button>
                    </div>
                  )}
                </div>

                {/* Chart Tab Switcher */}
                <div className="flex flex-wrap bg-zinc-950/40 border border-white/5 rounded-lg p-0.5 gap-0.5">
                  {[
                    { id: "timeline", label: "Confidence Bands" },
                    { id: "density", label: "Density Curve" },
                    { id: "sensitivity", label: "Spearman Sensitivity" },
                    { id: "heatmap", label: "2D Risk Heatmap" },
                    { id: "ruin_month", label: "Ruin Month Timeline" },
                    { id: "variance_attr", label: "Variance Attribution" }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setChartTab(tab.id as any)}
                      className={`px-3 py-1 text-[11px] font-mono rounded transition-all duration-200 ${
                        chartTab === tab.id ? "bg-white/10 text-white font-semibold" : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Heatmap Parameter Selection Ribbon */}
              {chartTab === "heatmap" && (
                <div className="flex flex-wrap items-center gap-4 p-3 bg-white/5 border border-white/5 rounded-xl mb-4 text-xs font-mono animate-elastic">
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500">X-Axis Variable:</span>
                    <select
                      value={sweepXParam}
                      onChange={(e) => setSweepXParam(e.target.value as any)}
                      className="bg-zinc-950 border border-white/10 text-white rounded px-2.5 py-1 text-xs"
                    >
                      <option value="CONV_MEAN">Conversion Rate</option>
                      <option value="CHURN_MEAN">Annual Churn</option>
                      <option value="B2C_PRICE_USD_GLOBAL">Global Price</option>
                      <option value="oss_yr1_target">OSS Y1 Target</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500">Y-Axis Variable:</span>
                    <select
                      value={sweepYParam}
                      onChange={(e) => setSweepYParam(e.target.value as any)}
                      className="bg-zinc-950 border border-white/10 text-white rounded px-2.5 py-1 text-xs"
                    >
                      <option value="CHURN_MEAN">Annual Churn</option>
                      <option value="CONV_MEAN">Conversion Rate</option>
                      <option value="B2C_PRICE_USD_GLOBAL">Global Price</option>
                      <option value="oss_yr1_target">OSS Y1 Target</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 sm:ml-auto">
                    <span className="text-zinc-500">Grid Output:</span>
                    <select
                      value={sweepMetric}
                      onChange={(e) => setSweepMetric(e.target.value as any)}
                      className="bg-zinc-950 border border-white/15 text-white font-bold rounded px-2.5 py-1 text-xs text-silver-chrome"
                    >
                      <option value="ruin">Ruin Probability</option>
                      <option value="ebitda">Median M35 EBITDA</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Chart Render Canvas Container */}
              <div className="relative w-full flex-1 min-h-[300px]">
                {isLoading && (
                  <div className="absolute top-3 right-3 bg-[#030303]/80 border border-white/10 px-2.5 py-1 rounded flex items-center gap-2 z-10 animate-pulse">
                    <div className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></div>
                    <span className="text-[9px] font-mono text-zinc-400 tracking-wider">ASYNC RE-RUNNING...</span>
                  </div>
                )}
                
                {chartTab === "heatmap" && isSweepLoading && (
                  <div className="absolute inset-0 bg-[#030303]/60 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-2xl">
                    <div className="w-8 h-8 rounded-full border-2 border-white/10 border-t-white animate-spin mb-2"></div>
                    <span className="text-[9px] font-mono text-zinc-500 tracking-widest">GRID RUNNING...</span>
                  </div>
                )}

                {chartTab === "timeline" && (
                  <ConfidenceBandChart
                    p10={results.percentiles.ebitda.p10}
                    p50={results.percentiles.ebitda.p50}
                    p90={results.percentiles.ebitda.p90}
                    cashP10={results.percentiles.cash.p10}
                    cashP50={results.percentiles.cash.p50}
                    cashP90={results.percentiles.cash.p90}
                    showCash={bandMode === "cash"}
                    title={bandMode === "cash"
                      ? "Cash Balance Confidence Bands (INR) | P10/P50/P90 Runway Trajectory"
                      : "EBITDA Monthly Confidence Bands (INR) | Connected 12M Historical Actuals"}
                    appliedStrategies={appliedStrategies}
                    spaghettiEbitda={results.spaghettiEbitda}
                    actualsEbitda={historicalActuals}
                    compareP50={(() => {
                      const snap = snapshots.find(s => s.id === compareSnapshotId);
                      return snap ? snap.results.percentiles.ebitda.p50 : undefined;
                    })()}
                    somTargetUSD={cfg.SOM_YR3_MIN_USD}
                    usdInr={cfg.USD_INR_SPOT}
                    onDragSOM={handleDragSOM}
                    onDragMedianPrice={handleDragMedianPrice}
                  />
                )}
                {chartTab === "density" && (
                  <DistributionChart
                    data={results.ebitda[35]}
                    p10={results.percentiles.ebitda.p10[35]}
                    p50={results.percentiles.ebitda.p50[35]}
                    p90={results.percentiles.ebitda.p90[35]}
                    title="Month 35 EBITDA Kernel Density Distribution (INR)"
                    appliedStrategies={appliedStrategies}
                  />
                )}
                {chartTab === "sensitivity" && (
                  <TornadoChart
                    data={results.sensitivity}
                    title="Spearman Correlation Analysis (Target: Month 35 EBITDA)"
                    appliedStrategies={appliedStrategies}
                  />
                )}
                {chartTab === "heatmap" && sweepResults && (
                  <RiskHeatmap
                    xValues={sweepResults.xValues}
                    yValues={sweepResults.yValues}
                    matrix={sweepResults.matrix}
                    xLabel={sweepXParam === "CONV_MEAN" ? "Conversion Rate" : sweepXParam === "CHURN_MEAN" ? "Annual Churn" : sweepXParam === "B2C_PRICE_USD_GLOBAL" ? "Global Price (USD)" : "OSS Y1 Target"}
                    yLabel={sweepYParam === "CONV_MEAN" ? "Conversion Rate" : sweepYParam === "CHURN_MEAN" ? "Annual Churn" : sweepYParam === "B2C_PRICE_USD_GLOBAL" ? "Global Price (USD)" : "OSS Y1 Target"}
                    metric={sweepMetric}
                    title={`2D Parametric Sweep Matrix (Outcome: ${sweepMetric === "ruin" ? "Ruin Probability" : "M35 EBITDA"})`}
                  />
                )}
                {chartTab === "ruin_month" && results.ruinMonthDistribution && (
                  <DateOfRuinChart
                    data={results.ruinMonthDistribution}
                    title="Timing of Cash Exhaustion (Month of Ruin Probability Density)"
                  />
                )}
                {chartTab === "variance_attr" && results.varianceAttribution && (
                  <VarianceAttributionChart
                    data={results.varianceAttribution}
                    title="ANOVA Variance Decomposition Attribution (Target: Month 35 EBITDA Variance)"
                  />
                )}
              </div>
            </div>

            {/* TABULAR ANALYSIS DUAL VIEW */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Column: NUMERICAL CONFIDENCE MATRIX */}
              <div className="liquid-glass rounded-2xl p-6 border border-white/5 overflow-x-auto">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-3">
                  <h3 className="text-xs font-bold font-mono tracking-widest text-zinc-400">NUMERICAL CONFIDENCE MATRIX</h3>
                  <button
                    onClick={handleExportCSV}
                    className="px-4 py-1.5 text-[10px] font-mono tracking-widest border border-white/10 hover:border-white/30 hover:bg-white/5 text-zinc-300 hover:text-white rounded-lg transition-all duration-300"
                  >
                    EXPORT CSV
                  </button>
                </div>
                <table className="w-full text-left text-xs font-mono whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-white/5 text-zinc-500">
                      <th className="pb-3 font-semibold">METRIC PROJECTION</th>
                      <th className="pb-3 text-right font-semibold">CONFIDENCE</th>
                      <th className="pb-3 text-right font-semibold">MONTH 11 (Y1)</th>
                      <th className="pb-3 text-right font-semibold">MONTH 23 (Y2)</th>
                      <th className="pb-3 text-right font-semibold font-bold text-white">MONTH 35 (Y3)</th>
                      {compareSnapshotId && (
                        <th className="pb-3 text-right font-semibold font-bold text-amber-400 border-l border-white/5 pl-3">COMPARE M35</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {/* Revenue */}
                    <tr>
                      <td className="py-3 font-semibold text-zinc-300">Monthly Revenue (INR)</td>
                      <td className="py-3 text-right text-zinc-500">P90 (Optimistic)</td>
                      <td className="py-3 text-right text-emerald-400">{cr(results.percentiles.revenue.p90[11])}</td>
                      <td className="py-3 text-right text-emerald-400">{cr(results.percentiles.revenue.p90[23])}</td>
                      <td className="py-3 text-right font-bold text-emerald-400">{cr(results.percentiles.revenue.p90[35])}</td>
                      {compareSnapshotId && <td className="py-3 text-right text-zinc-500 border-l border-white/5 pl-3">-</td>}
                    </tr>
                    <tr>
                      <td></td>
                      <td className="py-3 text-right text-zinc-500">P50 (Median)</td>
                      <td className="py-3 text-right">{cr(results.percentiles.revenue.p50[11])}</td>
                      <td className="py-3 text-right">{cr(results.percentiles.revenue.p50[23])}</td>
                      <td className="py-3 text-right font-bold text-zinc-200">{cr(results.percentiles.revenue.p50[35])}</td>
                      {compareSnapshotId && <td className="py-3 text-right text-zinc-500 border-l border-white/5 pl-3">-</td>}
                    </tr>
                    <tr className="border-b border-white/5">
                      <td></td>
                      <td className="py-3 text-right text-zinc-500">P10 (Pessimistic)</td>
                      <td className="py-3 text-right text-red-400">{cr(results.percentiles.revenue.p10[11])}</td>
                      <td className="py-3 text-right text-red-400">{cr(results.percentiles.revenue.p10[23])}</td>
                      <td className="py-3 text-right font-bold text-red-400">{cr(results.percentiles.revenue.p10[35])}</td>
                      {compareSnapshotId && <td className="py-3 text-right text-zinc-500 border-l border-white/5 pl-3">-</td>}
                    </tr>

                    {/* EBITDA */}
                    <tr>
                      <td className="py-3 font-semibold text-zinc-300">Monthly EBITDA (INR)</td>
                      <td className="py-3 text-right text-zinc-500">P90</td>
                      <td className="py-3 text-right text-emerald-400">{cr(results.percentiles.ebitda.p90[11])}</td>
                      <td className="py-3 text-right text-emerald-400">{cr(results.percentiles.ebitda.p90[23])}</td>
                      <td className="py-3 text-right font-bold text-emerald-400">{cr(results.percentiles.ebitda.p90[35])}</td>
                      {compareSnapshotId && (
                        <td className="py-3 text-right font-bold text-emerald-400 border-l border-white/5 pl-3">
                          {(() => {
                            const snap = snapshots.find(s => s.id === compareSnapshotId);
                            return snap ? cr(snap.results.percentiles.ebitda.p90[35]) : "-";
                          })()}
                        </td>
                      )}
                    </tr>
                    <tr>
                      <td></td>
                      <td className="py-3 text-right text-zinc-500">P50</td>
                      <td className="py-3 text-right">{cr(results.percentiles.ebitda.p50[11])}</td>
                      <td className="py-3 text-right">{cr(results.percentiles.ebitda.p50[23])}</td>
                      <td className="py-3 text-right font-bold text-zinc-200">{cr(results.percentiles.ebitda.p50[35])}</td>
                      {compareSnapshotId && (
                        <td className="py-3 text-right font-bold text-zinc-200 border-l border-white/5 pl-3">
                          {(() => {
                            const snap = snapshots.find(s => s.id === compareSnapshotId);
                            return snap ? cr(snap.results.percentiles.ebitda.p50[35]) : "-";
                          })()}
                        </td>
                      )}
                    </tr>
                    <tr className="border-b border-white/5">
                      <td></td>
                      <td className="py-3 text-right text-zinc-500">P10</td>
                      <td className="py-3 text-right text-red-400">{cr(results.percentiles.ebitda.p10[11])}</td>
                      <td className="py-3 text-right text-red-400">{cr(results.percentiles.ebitda.p10[23])}</td>
                      <td className="py-3 text-right font-bold text-red-400">{cr(results.percentiles.ebitda.p10[35])}</td>
                      {compareSnapshotId && (
                        <td className="py-3 text-right font-bold text-red-400 border-l border-white/5 pl-3">
                          {(() => {
                            const snap = snapshots.find(s => s.id === compareSnapshotId);
                            return snap ? cr(snap.results.percentiles.ebitda.p10[35]) : "-";
                          })()}
                        </td>
                      )}
                    </tr>

                    {/* Paying Users */}
                    <tr>
                      <td className="py-3 font-semibold text-zinc-300">Paying SaaS Customers</td>
                      <td className="py-3 text-right text-zinc-500">P90</td>
                      <td className="py-3 text-right">{Math.round(results.percentiles.payingUsers.p90[11]).toLocaleString()}</td>
                      <td className="py-3 text-right">{Math.round(results.percentiles.payingUsers.p90[23]).toLocaleString()}</td>
                      <td className="py-3 text-right font-bold text-zinc-200">{Math.round(results.percentiles.payingUsers.p90[35]).toLocaleString()}</td>
                      {compareSnapshotId && <td className="py-3 text-right text-zinc-500 border-l border-white/5 pl-3">-</td>}
                    </tr>
                    <tr>
                      <td></td>
                      <td className="py-3 text-right text-zinc-500">P50</td>
                      <td className="py-3 text-right">{Math.round(results.percentiles.payingUsers.p50[11]).toLocaleString()}</td>
                      <td className="py-3 text-right">{Math.round(results.percentiles.payingUsers.p50[23]).toLocaleString()}</td>
                      <td className="py-3 text-right font-bold text-zinc-200">{Math.round(results.percentiles.payingUsers.p50[35]).toLocaleString()}</td>
                      {compareSnapshotId && <td className="py-3 text-right text-zinc-500 border-l border-white/5 pl-3">-</td>}
                    </tr>
                    <tr>
                      <td></td>
                      <td className="py-3 text-right text-zinc-500">P10</td>
                      <td className="py-3 text-right">{Math.round(results.percentiles.payingUsers.p10[11]).toLocaleString()}</td>
                      <td className="py-3 text-right">{Math.round(results.percentiles.payingUsers.p10[23]).toLocaleString()}</td>
                      <td className="py-3 text-right font-bold text-zinc-200">{Math.round(results.percentiles.payingUsers.p10[35]).toLocaleString()}</td>
                      {compareSnapshotId && <td className="py-3 text-right text-zinc-500 border-l border-white/5 pl-3">-</td>}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Right Column: SENSITIVITY GREEKS LEDGER */}
              <div className="liquid-glass rounded-2xl p-6 border border-white/5 overflow-x-auto flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-bold font-mono tracking-widest text-zinc-400 flex items-center gap-2">
                    <span>SENSITIVITY "GREEKS" LEDGER</span>
                    <span 
                      className="text-[9px] bg-white/5 border border-white/10 px-1.5 py-0.5 rounded cursor-help font-bold text-zinc-400 font-mono"
                      title="Delta (Δ): Change in EBITDA per unit input change.&#10;Elasticity (ε): % EBITDA change per 1% relative input change.&#10;Ruin Sensitivity: Ruin Probability shift per 1% relative input increase."
                    >
                      INFO
                    </span>
                  </h3>
                  <span className="text-[9px] font-mono text-zinc-500">TARGET: M35 EBITDA</span>
                </div>
                <table className="w-full text-left text-xs font-mono whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-white/5 text-zinc-500">
                      <th className="pb-3 font-semibold">PARAMETER INPUT</th>
                      <th className="pb-3 text-right font-semibold">DELTA (Δ)</th>
                      <th className="pb-3 text-right font-semibold">ELASTICITY (ε)</th>
                      <th className="pb-3 text-right font-semibold">RUIN SENSITIVITY</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {results.greeks && results.greeks.length > 0 ? (
                      results.greeks.map((greek) => {
                        const isPos = greek.Delta >= 0;
                        const isRuinImprove = greek.RuinDelta < 0;
                        return (
                          <tr key={greek.Variable} className="hover:bg-white/5 transition-all duration-200">
                            <td className="py-3 font-semibold text-zinc-300">{greek.Variable}</td>
                            <td className={`py-3 text-right font-bold ${isPos ? "text-emerald-400" : "text-red-400"}`}>
                              {isPos ? "+" : ""}
                              {Math.abs(greek.Delta) > 1e4 
                                ? `₹${(greek.Delta / 1e7).toFixed(2)} Cr` 
                                : `₹${greek.Delta.toFixed(0)}`}
                            </td>
                            <td className={`py-3 text-right ${isPos ? "text-emerald-500" : "text-red-500"}`}>
                              {isPos ? "+" : ""}
                              {greek.Elasticity.toFixed(2)}
                            </td>
                            <td className={`py-3 text-right ${greek.RuinDelta === 0 ? "text-zinc-500" : isRuinImprove ? "text-emerald-400" : "text-red-400"}`}>
                              {greek.RuinDelta > 0 ? "+" : ""}
                              {(greek.RuinDelta * 100).toFixed(2)}%
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-zinc-500 text-[10px]">
                          Re-calculating sensitivity derivatives...
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ────────────────────────────────────────────────────────────────
          STRATEGIC NEXUS: FLUID HELIX PIPELINE
          ──────────────────────────────────────────────────────────────── */}
      {activeTab === "strategy" && (
        <main className="flex-1 max-w-[1400px] w-full mx-auto p-6 flex flex-col-reverse lg:flex-row gap-8">
          
          {/* Strategy Map */}
          <div className="flex-1 flex flex-col gap-6">
            <div className="border-b border-white/5 pb-2">
              <h2 className="text-sm font-bold tracking-widest font-mono text-zinc-400">FLUID EXECUTIVE PIECES</h2>
              <p className="text-[10px] text-zinc-500 font-mono">Select a strategic dimension to analyze execution details and run scenario modifiers.</p>
            </div>

            {/* Market Sizing Group */}
            <div className="space-y-3">
              <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Market Size & Beachhead Strategy</span>
              <div className="flex flex-wrap gap-3">
                {STRATEGIES.filter(s => s.category === "Market Size").map((strat) => (
                  <button
                    key={strat.id}
                    onClick={() => handleStrategyClick(strat)}
                    className={`px-4 py-3 rounded-xl border text-left font-sans transition-all duration-300 flex-1 min-w-[200px] group ${
                      selectedStrategy?.id === strat.id
                        ? "bg-white text-black border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                        : "bg-zinc-950/40 border-white/5 hover:border-white/25 hover:bg-zinc-900/40 text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold tracking-wide uppercase font-mono">{strat.title}</span>
                      {appliedStrategies.includes(strat.id) && (
                        <span className={`w-1.5 h-1.5 rounded-full ${selectedStrategy?.id === strat.id ? "bg-black" : "bg-white"} animate-pulse`}></span>
                      )}
                    </div>
                    <p className={`text-[10px] leading-relaxed ${selectedStrategy?.id === strat.id ? "text-zinc-700" : "text-zinc-500"}`}>
                      {strat.summary}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Defensive Moats Group */}
            <div className="space-y-3">
              <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Moats & Defense Structures</span>
              <div className="flex flex-wrap gap-3">
                {STRATEGIES.filter(s => s.category === "Moats & Defense").map((strat) => (
                  <button
                    key={strat.id}
                    onClick={() => handleStrategyClick(strat)}
                    className={`px-4 py-3 rounded-xl border text-left font-sans transition-all duration-300 flex-1 min-w-[200px] group ${
                      selectedStrategy?.id === strat.id
                        ? "bg-white text-black border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                        : "bg-zinc-950/40 border-white/5 hover:border-white/25 hover:bg-zinc-900/40 text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold tracking-wide uppercase font-mono">{strat.title}</span>
                      {appliedStrategies.includes(strat.id) && (
                        <span className={`w-1.5 h-1.5 rounded-full ${selectedStrategy?.id === strat.id ? "bg-black" : "bg-white"} animate-pulse`}></span>
                      )}
                    </div>
                    <p className={`text-[10px] leading-relaxed ${selectedStrategy?.id === strat.id ? "text-zinc-700" : "text-zinc-500"}`}>
                      {strat.summary}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Timing & GTM Group */}
            <div className="space-y-3">
              <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Timing & GTM Frameworks</span>
              <div className="flex flex-wrap gap-3">
                {STRATEGIES.filter(s => s.category === "GTM & Platform").map((strat) => (
                  <button
                    key={strat.id}
                    onClick={() => handleStrategyClick(strat)}
                    className={`px-4 py-3 rounded-xl border text-left font-sans transition-all duration-300 flex-1 min-w-[200px] group ${
                      selectedStrategy?.id === strat.id
                        ? "bg-white text-black border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                        : "bg-zinc-950/40 border-white/5 hover:border-white/25 hover:bg-zinc-900/40 text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold tracking-wide uppercase font-mono">{strat.title}</span>
                      {appliedStrategies.includes(strat.id) && (
                        <span className={`w-1.5 h-1.5 rounded-full ${selectedStrategy?.id === strat.id ? "bg-black" : "bg-white"} animate-pulse`}></span>
                      )}
                    </div>
                    <p className={`text-[10px] leading-relaxed ${selectedStrategy?.id === strat.id ? "text-zinc-700" : "text-zinc-500"}`}>
                      {strat.summary}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Commercial plays */}
            <div className="space-y-3">
              <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Commercial Mechanics & Oceans</span>
              <div className="flex flex-wrap gap-3">
                {STRATEGIES.filter(s => s.category === "Commercial Plays").map((strat) => (
                  <button
                    key={strat.id}
                    onClick={() => handleStrategyClick(strat)}
                    className={`px-4 py-3 rounded-xl border text-left font-sans transition-all duration-300 flex-1 min-w-[200px] group ${
                      selectedStrategy?.id === strat.id
                        ? "bg-white text-black border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                        : "bg-zinc-950/40 border-white/5 hover:border-white/25 hover:bg-zinc-900/40 text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold tracking-wide uppercase font-mono">{strat.title}</span>
                      {appliedStrategies.includes(strat.id) && (
                        <span className={`w-1.5 h-1.5 rounded-full ${selectedStrategy?.id === strat.id ? "bg-black" : "bg-white"} animate-pulse`}></span>
                      )}
                    </div>
                    <p className={`text-[10px] leading-relaxed ${selectedStrategy?.id === strat.id ? "text-zinc-700" : "text-zinc-500"}`}>
                      {strat.summary}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Detailed Strategy Inspector Card Panel */}
          <div className="w-full md:w-[380px] shrink-0">
            {selectedStrategy ? (
              <div className="liquid-glass rounded-2xl p-6 border border-white/10 sticky top-28 space-y-6 animate-elastic">
                <div>
                  <span className="text-[9px] font-mono text-zinc-400 uppercase tracking-widest bg-white/5 border border-white/10 rounded px-2 py-0.5">{selectedStrategy.category}</span>
                  <h3 className="text-xl font-bold tracking-tight text-white mt-3 text-silver-chrome">{selectedStrategy.title}</h3>
                </div>

                <div className="space-y-2">
                  <h4 className="text-[10px] font-mono tracking-wider text-zinc-500 uppercase">Analysis Paper Snapshot</h4>
                  <p className="text-xs text-zinc-300 leading-relaxed font-sans">{selectedStrategy.details}</p>
                </div>

                <div className="p-4 bg-white/5 border border-white/5 rounded-xl space-y-3">
                  <h4 className="text-[10px] font-mono tracking-wider text-zinc-400 uppercase">Stochastic Engine Modifier</h4>
                  <p className="text-xs text-zinc-400 leading-normal">{selectedStrategy.impactLabel}</p>

                  {/* Parameter diff table */}
                  <div className="space-y-1 pt-1 border-t border-white/5">
                    <div className="text-[8px] font-mono text-zinc-600 uppercase tracking-widest mb-1">Parameter Changes</div>
                    {Object.entries(selectedStrategy.modifier).map(([key, newVal]) => {
                      const currentVal = (cfg as any)[key];
                      const isPercent = key.includes("MEAN") || key.includes("FRAC") || key.includes("STD");
                      const isBool = typeof newVal === "boolean";
                      const fmt = (v: any) => {
                        if (isBool) return String(v);
                        if (isPercent && typeof v === "number") return `${(v * 100).toFixed(1)}%`;
                        if (typeof v === "number") return v.toLocaleString();
                        return String(v);
                      };
                      const willChange = currentVal !== newVal;
                      return (
                        <div key={key} className="flex items-center justify-between text-[8.5px] font-mono">
                          <span className="text-zinc-600 truncate max-w-[120px]">{key}</span>
                          <span className={willChange ? "text-amber-400" : "text-zinc-600"}>
                            {fmt(currentVal)} → {fmt(newVal)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    onClick={() => handleApplyStrategy(selectedStrategy)}
                    disabled={appliedStrategies.includes(selectedStrategy.id)}
                    className={`w-full py-2.5 rounded-lg text-xs font-semibold font-mono tracking-wider transition-all duration-300 ${
                      appliedStrategies.includes(selectedStrategy.id)
                        ? "bg-zinc-800 text-zinc-500 cursor-not-allowed border border-white/5"
                        : "bg-white text-black hover:bg-zinc-200 shadow-[0_0_15px_rgba(255,255,255,0.15)]"
                    }`}
                  >
                    {appliedStrategies.includes(selectedStrategy.id) ? "STRATEGY INJECTED" : "APPLY TO SIMULATOR"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="liquid-glass rounded-2xl p-6 border border-white/5 sticky top-28 h-[300px] flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-mono text-zinc-500 tracking-widest">INSPECTION HUB</span>
                <p className="text-xs text-zinc-400 mt-2 max-w-[200px]">Select a strategic framework module to explore the business theory and run live overrides.</p>
              </div>
            )}
          </div>
        </main>
      )}

      {/* Mobile Floating Parameters Button */}
      {activeTab === "quant" && (
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="xl:hidden fixed bottom-6 right-6 z-40 bg-white text-black px-4 py-3 rounded-full shadow-[0_4px_20px_rgba(255,255,255,0.3)] hover:scale-105 active:scale-95 transition-all flex items-center gap-2 border border-zinc-200"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 3m0-3a2 2 0 110 3m-3.793.793a2 2 0 012.793 2.793m-2.793-2.793a2 2 0 012.793-2.793M6 12h.01M6 12a2 2 0 100-4M6 12a2 2 0 110-4m5 1h.01M16 12a2 2 0 100 4m0-4a2 2 0 110 4m-3.793.793a2 2 0 012.793 2.793m-2.793-2.793a2 2 0 012.793-2.793" />
          </svg>
          <span className="text-[10px] font-mono font-bold tracking-wider">PARAMETERS</span>
        </button>
      )}

      {/* Mobile Sidebar overlay */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="xl:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity"
        />
      )}
    </div>
  );
}

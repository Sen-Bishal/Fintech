"use client";

import React, { useRef, useEffect, useState } from "react";

// Format functions
const formatCr = (val: number) => {
  const isNeg = val < 0;
  const absVal = Math.abs(val);
  const crVal = absVal / 1e7;
  return `${isNeg ? "-" : ""}₹${crVal.toFixed(2)} Cr`;
};

const formatUSD = (val: number) => {
  return `$${(val / 1e6).toFixed(2)}M`;
};

// Helper for formatting shorthand text values on axes
const formatShortVal = (val: number, isUsd: boolean) => {
  if (isUsd) {
    return `$${(val / 1e6).toFixed(1)}M`;
  } else {
    return `₹${(val / 1e7).toFixed(1)}Cr`;
  }
};

const STRATEGY_SHORT_LABELS: Record<string, string> = {
  tam: "TAM EXPANDED",
  sam: "SAM OPTIMIZED",
  som: "SOM FOCUS",
  beachhead: "BEACHHEAD WEDGE",
  nfx: "NETWORK FLYWHEEL",
  switching: "RETENTION MOAT",
  advantage: "COMPETITIVE EDGE",
  barriers: "BARRIER HEIGHTENED",
  timing: "TIMING WINDOW",
  category: "CATEGORY MOAT",
  saas_type: "VERTICAL GTM",
  platform: "PLATFORM ROADMAP",
  marketplace: "MARKETPLACE ON",
  aggregators: "PLATFORM SCALE",
  red_ocean: "RED OCEAN SPLIT",
  blue_ocean: "BLUE OCEAN MOVEMENT"
};

// ════════════════════════════════════════════════════════════════════
//  1. DISTRIBUTION CHART (KDE / SMOOTH HISTOGRAM AREA)
// ════════════════════════════════════════════════════════════════════
interface DistributionChartProps {
  data: Float64Array;
  p10: number;
  p50: number;
  p90: number;
  title: string;
  isUsd?: boolean;
  appliedStrategies?: string[];
}

export const DistributionChart: React.FC<DistributionChartProps> = ({
  data,
  p10,
  p50,
  p90,
  title,
  isUsd = false,
  appliedStrategies = [],
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let animationFrameId: number;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(() => {
          setDimensions({
            width: entries[0].contentRect.width,
            height: entries[0].contentRect.height
          });
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    ctx.fillStyle = "#030303";
    ctx.fillRect(0, 0, width, height);

    if (!data || data.length === 0) return;

    const sorted = [...data].sort((a, b) => a - b);
    const plotMin = sorted[Math.floor(data.length * 0.01)];
    const plotMax = sorted[Math.floor(data.length * 0.99)];
    const range = plotMax - plotMin;

    if (range <= 0) return;

    const binCount = 80;
    const bins = new Float64Array(binCount);
    const binSize = range / binCount;

    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      if (v >= plotMin && v <= plotMax) {
        const binIdx = Math.min(binCount - 1, Math.floor((v - plotMin) / binSize));
        bins[binIdx]++;
      }
    }

    const smoothed = new Float64Array(binCount);
    for (let i = 0; i < binCount; i++) {
      let sum = 0;
      let weightSum = 0;
      const kernel = [1, 4, 6, 4, 1];
      const kOffset = 2;
      for (let k = 0; k < kernel.length; k++) {
        const idx = i + k - kOffset;
        if (idx >= 0 && idx < binCount) {
          sum += bins[idx] * kernel[k];
          weightSum += kernel[k];
        }
      }
      smoothed[i] = sum / weightSum;
    }

    let maxFreq = 0;
    for (let i = 0; i < binCount; i++) {
      if (smoothed[i] > maxFreq) maxFreq = smoothed[i];
    }

    const paddingLeft = 30;
    const paddingRight = 30;
    const paddingTop = 40;
    const paddingBottom = 40;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const getX = (idx: number) => paddingLeft + (idx / (binCount - 1)) * chartWidth;
    const getY = (freq: number) => paddingTop + chartHeight - (freq / maxFreq) * chartHeight;

    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(paddingLeft, paddingTop + chartHeight);
    ctx.lineTo(paddingLeft + chartWidth, paddingTop + chartHeight);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(getX(0), getY(0));
    for (let i = 0; i < binCount; i++) {
      ctx.lineTo(getX(i), getY(smoothed[i]));
    }
    ctx.lineTo(getX(binCount - 1), paddingTop + chartHeight);
    ctx.closePath();

    const fillGrad = ctx.createLinearGradient(0, paddingTop, 0, paddingTop + chartHeight);
    fillGrad.addColorStop(0, "rgba(240, 240, 243, 0.25)");
    fillGrad.addColorStop(0.5, "rgba(160, 160, 165, 0.1)");
    fillGrad.addColorStop(1, "rgba(255, 255, 255, 0.01)");
    ctx.fillStyle = fillGrad;
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(getX(0), getY(0));
    for (let i = 0; i < binCount; i++) {
      ctx.lineTo(getX(i), getY(smoothed[i]));
    }
    ctx.stroke();

    const valToX = (val: number) => {
      const ratio = (val - plotMin) / range;
      return paddingLeft + Math.min(1, Math.max(0, ratio)) * chartWidth;
    };

    const drawPercentileLine = (val: number, label: string, color: string, isDashed: boolean) => {
      const lineX = valToX(val);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      if (isDashed) {
        ctx.setLineDash([4, 4]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(lineX, paddingTop - 5);
      ctx.lineTo(lineX, paddingTop + chartHeight);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = color;
      ctx.font = "10px var(--font-mono), monospace";
      ctx.textAlign = "center";
      const formatted = isUsd ? formatUSD(val) : formatCr(val);
      ctx.fillText(`${label}: ${formatted}`, lineX, paddingTop - 12);
    };

    drawPercentileLine(p10, "P10", "rgba(255, 100, 100, 0.65)", true);
    drawPercentileLine(p50, "Median", "rgba(255, 255, 255, 0.95)", false);
    drawPercentileLine(p90, "P90", "rgba(100, 255, 100, 0.65)", true);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px var(--font-sans), sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, paddingLeft, paddingTop - 25);

    ctx.fillStyle = "#71717a";
    ctx.font = "9px var(--font-mono), monospace";
    ctx.textAlign = "right";
    ctx.fillText(isUsd ? formatUSD(plotMax) : formatCr(plotMax), width - paddingRight, paddingTop + chartHeight + 15);

    if (appliedStrategies.length > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(10, 10, 12, 0.85)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const boxW = 130;
      const boxH = appliedStrategies.length * 15 + 10;
      const boxX = width - paddingRight - boxW;
      const boxY = paddingTop;
      (ctx as any).roundRect?.(boxX, boxY, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = "bold 7.5px var(--font-mono), monospace";
      ctx.textAlign = "left";
      appliedStrategies.forEach((id, idx) => {
        const label = STRATEGY_SHORT_LABELS[id] || id.toUpperCase();
        ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
        ctx.fillText("●", boxX + 10, boxY + idx * 15 + 16);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, boxX + 20, boxY + idx * 15 + 16);
      });
      ctx.restore();
    }
  }, [data, p10, p50, p90, title, isUsd, appliedStrategies, dimensions]);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col items-center justify-center">
      <canvas ref={canvasRef} className="w-full h-full min-h-[220px] block" />
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════
//  2. CONFIDENCE BAND CHART (36-MONTH MONTHLY LEDGER & HISTORICAL ACTUALS)
// ════════════════════════════════════════════════════════════════════
interface ConfidenceBandChartProps {
  p10: number[]; // size 36
  p50: number[]; // size 36
  p90: number[]; // size 36
  title: string;
  isUsd?: boolean;
  appliedStrategies?: string[];
  spaghettiEbitda?: number[][]; // 50 arrays of size 36
  compareP50?: number[];
  somTargetUSD?: number;
  usdInr?: number;
  onDragSOM?: (newSomValUSD: number) => void;
  onDragMedianPrice?: (newPriceUSD: number) => void;
  actualsEbitda?: number[]; // size 12
  // Cash balance mode
  cashP10?: number[];
  cashP50?: number[];
  cashP90?: number[];
  showCash?: boolean;
}

export const ConfidenceBandChart: React.FC<ConfidenceBandChartProps> = ({
  p10: p10Ebitda,
  p50: p50Ebitda,
  p90: p90Ebitda,
  title,
  isUsd = false,
  appliedStrategies = [],
  spaghettiEbitda = [],
  compareP50,
  somTargetUSD = 2000000,
  usdInr = 84.0,
  onDragSOM,
  onDragMedianPrice,
  actualsEbitda,
  cashP10,
  cashP50,
  cashP90,
  showCash = false,
}) => {
  // Use cash or ebitda data depending on mode
  const p10 = showCash && cashP10 ? cashP10 : p10Ebitda;
  const p50 = showCash && cashP50 ? cashP50 : p50Ebitda;
  const p90 = showCash && cashP90 ? cashP90 : p90Ebitda;
  // Suppress spaghetti lines in cash mode (no spaghetti cash paths available)
  const activeSpaghetti = showCash ? [] : spaghettiEbitda;
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [hoverState, setHoverState] = useState<"none" | "som" | "median">("none");
  const dragRef = useRef<"none" | "som" | "median">("none");

  // Realistic default 12 months historical actuals
  const actuals = actualsEbitda || [
    -12000000, -11200000, -10500000, -9800000, -8900000, -8000000,
    -7000000, -6200000, -5000000, -3800000, -2500000, -1200000
  ]; // INR

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let animationFrameId: number;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(() => {
          setDimensions({
            width: entries[0].contentRect.width,
            height: entries[0].contentRect.height
          });
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  const getMinMaxY = () => {
    const allVals = [...p10, ...p50, ...p90, ...actuals];
    if (compareP50) allVals.push(...compareP50);
    let minY = Math.min(...allVals);
    let maxY = Math.max(...allVals);
    const yRange = maxY - minY;
    minY = minY - (yRange * 0.12 || 1000000);
    maxY = maxY + (yRange * 0.12 || 1000000);
    return { minY, maxY };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const paddingLeft = 55;
    const paddingRight = 60;
    const paddingTop = 45;
    const paddingBottom = 40;
    const chartWidth = rect.width - paddingLeft - paddingRight;
    const chartHeight = rect.height - paddingTop - paddingBottom;

    const { minY, maxY } = getMinMaxY();

    const getYCoord = (val: number) => {
      const ratio = (val - minY) / (maxY - minY);
      return paddingTop + chartHeight - ratio * chartHeight;
    };

    const getXCoord = (index: number) => {
      // Index 0 to 11 is historical, index 11 to 47 is projection (total 48 points)
      return paddingLeft + (index / 47) * chartWidth;
    };

    const currentSomVal = somTargetUSD * usdInr;
    const somY = getYCoord(currentSomVal);
    const y3MedianX = getXCoord(47); // Month 35 is step index 47
    const y3MedianY = getYCoord(p50[35]);

    if (dragRef.current === "som") {
      const ratio = 1.0 - (mouseY - paddingTop) / chartHeight;
      const val = minY + ratio * (maxY - minY);
      const valUSD = val / usdInr;
      const clampedValUSD = Math.max(500000, Math.min(25000000, valUSD));
      onDragSOM?.(clampedValUSD);
      canvas.style.cursor = "ns-resize";
    } else if (dragRef.current === "median") {
      const ratio = 1.0 - (mouseY - paddingTop) / chartHeight;
      const newPrice = Math.round(100 + ratio * 400);
      const clampedPrice = Math.max(100, Math.min(500, newPrice));
      onDragMedianPrice?.(clampedPrice);
      canvas.style.cursor = "ns-resize";
    } else {
      const isNearSom = Math.abs(mouseY - somY) < 6 && mouseX >= paddingLeft && mouseX <= paddingLeft + chartWidth;
      const isNearMedian = Math.abs(mouseX - y3MedianX) < 10 && Math.abs(mouseY - y3MedianY) < 10;

      if (isNearMedian) {
        setHoverState("median");
        canvas.style.cursor = "ns-resize";
      } else if (isNearSom) {
        setHoverState("som");
        canvas.style.cursor = "ns-resize";
      } else {
        setHoverState("none");
        canvas.style.cursor = "default";
      }
    }
  };

  const handleMouseDown = () => {
    if (hoverState === "som") {
      dragRef.current = "som";
    } else if (hoverState === "median") {
      dragRef.current = "median";
    }
  };

  const handleMouseUp = () => {
    dragRef.current = "none";
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    ctx.fillStyle = "#030303";
    ctx.fillRect(0, 0, width, height);

    const paddingLeft = 55;
    const paddingRight = 60;
    const paddingTop = 45;
    const paddingBottom = 40;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const { minY, maxY } = getMinMaxY();

    const getYCoord = (val: number) => {
      const ratio = (val - minY) / (maxY - minY);
      return paddingTop + chartHeight - ratio * chartHeight;
    };

    const getXCoord = (index: number) => {
      // 0 to 11 is actuals (Month -12 to -1), 11 to 47 is forecast (Month 0 to 35)
      return paddingLeft + (index / 47) * chartWidth;
    };

    // Draw Grid Lines
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    ctx.fillStyle = "#52525b";
    ctx.font = "9px var(--font-mono), monospace";

    const gridLinesCount = 4;
    for (let i = 0; i <= gridLinesCount; i++) {
      const gridVal = minY + (i / gridLinesCount) * (maxY - minY);
      const yCoord = getYCoord(gridVal);
      
      ctx.beginPath();
      ctx.moveTo(paddingLeft, yCoord);
      ctx.lineTo(paddingLeft + chartWidth, yCoord);
      ctx.stroke();

      const formatted = isUsd ? formatUSD(gridVal) : formatCr(gridVal);
      ctx.fillText(formatted, paddingLeft - 8, yCoord + 3);
    }

    // Horizontal Split Line (Actuals vs Forecast boundary)
    const splitX = getXCoord(11); // Month 0 start
    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX, paddingTop);
    ctx.lineTo(splitX, paddingTop + chartHeight);
    ctx.stroke();

    // Text label for actuals split
    ctx.save();
    ctx.fillStyle = "#a1a1aa";
    ctx.font = "8px var(--font-mono), monospace";
    ctx.textAlign = "center";
    ctx.fillText("M0 Forecast Start", splitX, paddingTop - 8);
    ctx.restore();

    // Timeline Labels
    const timelineTicks = [
      { step: 0, label: "Month -12" },
      { step: 11, label: "Month 0" },
      { step: 23, label: "Month 12" },
      { step: 35, label: "Month 24" },
      { step: 47, label: "Month 36" }
    ];

    timelineTicks.forEach(({ step, label }) => {
      const x = getXCoord(step);
      ctx.beginPath();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.moveTo(x, paddingTop);
      ctx.lineTo(x, paddingTop + chartHeight);
      ctx.stroke();

      ctx.fillStyle = "#8e8e93";
      ctx.textAlign = "center";
      ctx.font = "8.5px var(--font-mono), monospace";
      ctx.fillText(label, x, paddingTop + chartHeight + 16);
    });

    // ── DRAW SPAGHETTI PATHS (FAN OUT FROM MONTH 0) ──
    if (activeSpaghetti && activeSpaghetti.length > 0) {
      ctx.save();
      ctx.lineWidth = 0.45;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
      activeSpaghetti.forEach((path) => {
        ctx.beginPath();
        ctx.moveTo(getXCoord(11), getYCoord(actuals[11])); // origin
        for (let m = 0; m < 36; m++) {
          ctx.lineTo(getXCoord(12 + m), getYCoord(path[m]));
        }
        ctx.stroke();
      });
      ctx.restore();
    }

    // ── DRAW HISTORICAL ACTUALS LINE (SOLID WHITE) ──
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(getXCoord(0), getYCoord(actuals[0]));
    for (let h = 1; h < 12; h++) {
      ctx.lineTo(getXCoord(h), getYCoord(actuals[h]));
    }
    ctx.stroke();

    // Actuals dots
    ctx.fillStyle = "#ffffff";
    for (let h = 0; h < 12; h += 3) {
      ctx.beginPath();
      ctx.arc(getXCoord(h), getYCoord(actuals[h]), 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();

    // ── DRAW CONFIDENCE SHADED BAND (P10 - P90) ──
    ctx.beginPath();
    ctx.moveTo(getXCoord(11), getYCoord(actuals[11])); // origin point
    for (let m = 0; m < 36; m++) {
      ctx.lineTo(getXCoord(12 + m), getYCoord(p90[m]));
    }
    // Loop back on p10 curve
    for (let m = 35; m >= 0; m--) {
      ctx.lineTo(getXCoord(12 + m), getYCoord(p10[m]));
    }
    ctx.lineTo(getXCoord(11), getYCoord(actuals[11])); // close shape
    ctx.closePath();

    const bandGrad = ctx.createLinearGradient(splitX, 0, splitX + chartWidth * 0.75, 0);
    bandGrad.addColorStop(0, "rgba(255, 255, 255, 0.03)");
    bandGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.07)");
    bandGrad.addColorStop(1, "rgba(255, 255, 255, 0.12)");
    ctx.fillStyle = bandGrad;
    ctx.fill();

    // P90 boundary
    ctx.strokeStyle = "rgba(100, 255, 100, 0.35)";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(getXCoord(11), getYCoord(actuals[11]));
    for (let m = 0; m < 36; m++) {
      ctx.lineTo(getXCoord(12 + m), getYCoord(p90[m]));
    }
    ctx.stroke();

    // P10 boundary
    ctx.strokeStyle = "rgba(255, 100, 100, 0.35)";
    ctx.beginPath();
    ctx.moveTo(getXCoord(11), getYCoord(actuals[11]));
    for (let m = 0; m < 36; m++) {
      ctx.lineTo(getXCoord(12 + m), getYCoord(p10[m]));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // ── DRAW COMPARISON OVERLAY ──
    if (compareP50) {
      ctx.save();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(getXCoord(11), getYCoord(actuals[11]));
      for (let m = 0; m < 36; m++) {
        ctx.lineTo(getXCoord(12 + m), getYCoord(compareP50[m]));
      }
      ctx.stroke();
      ctx.restore();
    }

    // ── DRAW P50 MEDIAN CURVE ──
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = "rgba(255, 255, 255, 0.4)";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(getXCoord(11), getYCoord(actuals[11]));
    for (let m = 0; m < 36; m++) {
      ctx.lineTo(getXCoord(12 + m), getYCoord(p50[m]));
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Projection Year milestones dots
    const projectDots = [11, 23, 35, 47]; // Months 0, 12, 24, 35
    projectDots.forEach((idx) => {
      const isY3End = idx === 47;
      const val = isY3End ? p50[35] : (idx === 11 ? actuals[11] : p50[idx - 12]);
      const x = getXCoord(idx);
      const y = getYCoord(val);

      if (isY3End && (hoverState === "median" || dragRef.current === "median")) {
        ctx.save();
        ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, 2 * Math.PI);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = (isY3End && (hoverState === "median" || dragRef.current === "median")) ? "#f59e0b" : "#ffffff";
      ctx.beginPath();
      ctx.arc(x, y, isY3End ? 5.5 : 4, 0, 2 * Math.PI);
      ctx.fill();

      ctx.fillStyle = "#030303";
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, 2 * Math.PI);
      ctx.fill();

      // Text labels for projection milestones
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 8.5px var(--font-mono), monospace";
      ctx.textAlign = isY3End ? "right" : "center";
      const xOff = isY3End ? -8 : 0;
      const yOff = -8;
      ctx.fillText(isUsd ? formatUSD(val) : formatCr(val), x + xOff, y + yOff);

      if (isY3End) {
        ctx.fillStyle = "rgba(100, 255, 100, 0.8)";
        ctx.textAlign = "left";
        ctx.fillText(`P90: ${isUsd ? formatUSD(p90[35]) : formatCr(p90[35])}`, x + 8, getYCoord(p90[35]) + 3);

        ctx.fillStyle = "rgba(255, 100, 100, 0.8)";
        ctx.textAlign = "left";
        ctx.fillText(`P10: ${isUsd ? formatUSD(p10[35]) : formatCr(p10[35])}`, x + 8, getYCoord(p10[35]) + 3);

        ctx.fillStyle = (hoverState === "median" || dragRef.current === "median") ? "#f59e0b" : "rgba(255, 255, 255, 0.35)";
        ctx.font = "7.5px var(--font-sans), sans-serif";
        ctx.textAlign = "right";
        ctx.fillText("(Drag to adjust price)", x - 8, y + 14);
      }
    });

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px var(--font-sans), sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, paddingLeft, paddingTop - 22);

    // SOM Target line
    const currentSomVal = somTargetUSD * usdInr;
    const somY = getYCoord(currentSomVal);
    if (somY >= paddingTop && somY <= paddingTop + chartHeight) {
      ctx.save();
      const isSomActive = hoverState === "som" || dragRef.current === "som";
      ctx.strokeStyle = isSomActive ? "#f59e0b" : "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = isSomActive ? 2 : 1;
      ctx.setLineDash(isSomActive ? [] : [5, 3]);
      ctx.beginPath();
      ctx.moveTo(paddingLeft, somY);
      ctx.lineTo(paddingLeft + chartWidth, somY);
      ctx.stroke();

      ctx.fillStyle = isSomActive ? "#f59e0b" : "rgba(255, 255, 255, 0.5)";
      ctx.font = "bold 8.5px var(--font-mono), monospace";
      ctx.textAlign = "left";
      ctx.fillText(`SOM Floor Target: ${formatShortVal(currentSomVal, isUsd)} (Drag to adjust)`, paddingLeft + 10, somY - 6);
      ctx.restore();
    }
  }, [p10, p50, p90, title, isUsd, appliedStrategies, activeSpaghetti, compareP50, somTargetUSD, usdInr, hoverState, dimensions, showCash]);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col items-center justify-center">
      <canvas 
        ref={canvasRef} 
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className="w-full h-full min-h-[220px] block select-none" 
      />
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════
//  3. SENSITIVITY TORNADO CHART (SPEARMAN RANK CORRELATION)
// ════════════════════════════════════════════════════════════════════
interface TornadoChartProps {
  data: { Variable: string; Spearman_rho: number }[];
  title: string;
  appliedStrategies?: string[];
}

export const TornadoChart: React.FC<TornadoChartProps> = ({
  data,
  title,
  appliedStrategies = [],
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let animationFrameId: number;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(() => {
          setDimensions({
            width: entries[0].contentRect.width,
            height: entries[0].contentRect.height
          });
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    ctx.fillStyle = "#030303";
    ctx.fillRect(0, 0, width, height);

    if (!data || data.length === 0) return;

    const paddingLeft = 145;
    const paddingRight = 45;
    const paddingTop = 40;
    const paddingBottom = 20;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const barCount = data.length;
    const rowHeight = chartHeight / barCount;
    const barGapRatio = 0.35;

    const getXCoord = (rho: number) => {
      const center = paddingLeft + chartWidth / 2;
      return center + (rho * (chartWidth / 2));
    };

    const zeroX = getXCoord(0);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    ctx.textAlign = "center";
    ctx.fillStyle = "#52525b";
    ctx.font = "8px var(--font-mono), monospace";

    const steps = [-1.0, -0.5, 0.0, 0.5, 1.0];
    steps.forEach((step) => {
      const gx = getXCoord(step);
      ctx.beginPath();
      ctx.moveTo(gx, paddingTop);
      ctx.lineTo(gx, paddingTop + chartHeight);
      ctx.stroke();

      ctx.fillText(step.toFixed(1), gx, paddingTop - 6);
    });

    data.forEach((row, i) => {
      const rho = row.Spearman_rho;
      const barY = paddingTop + i * rowHeight + (rowHeight * barGapRatio) / 2;
      const barH = rowHeight * (1 - barGapRatio);

      const targetX = getXCoord(rho);
      const barW = targetX - zeroX;

      ctx.beginPath();
      const radius = 2;
      (ctx as any).roundRect?.(
        barW >= 0 ? zeroX : targetX, 
        barY, 
        Math.abs(barW), 
        barH, 
        radius
      );

      const grad = ctx.createLinearGradient(
        barW >= 0 ? zeroX : targetX, 
        0, 
        barW >= 0 ? targetX : zeroX, 
        0
      );

      if (rho >= 0) {
        grad.addColorStop(0, "rgba(255, 255, 255, 0.05)");
        grad.addColorStop(1, "rgba(255, 255, 255, 0.75)");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
      } else {
        grad.addColorStop(0, "rgba(255, 255, 255, 0.03)");
        grad.addColorStop(1, "rgba(161, 161, 170, 0.25)");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "rgba(161, 161, 170, 0.15)";
      }
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = "#d4d4d8";
      ctx.font = "9.5px var(--font-sans), sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(row.Variable, paddingLeft - 12, barY + barH / 2 + 3);

      let badge = "";
      if (row.Variable === "Annual Churn" && (appliedStrategies.includes("switching") || appliedStrategies.includes("barriers"))) {
        badge = "MOAT";
      } else if (row.Variable === "Conversion Rate" && (appliedStrategies.includes("beachhead") || appliedStrategies.includes("sam") || appliedStrategies.includes("category"))) {
        badge = "GTM";
      } else if (row.Variable === "Monetization Lag" && (appliedStrategies.includes("nfx") || appliedStrategies.includes("timing"))) {
        badge = "NFX";
      }

      if (badge) {
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
        ctx.lineWidth = 0.5;
        const labelW = ctx.measureText(row.Variable).width;
        ctx.beginPath();
        (ctx as any).roundRect?.(paddingLeft - 12 - labelW - 32, barY + 1, 26, barH - 2, 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 6.5px var(--font-mono), monospace";
        ctx.textAlign = "center";
        ctx.fillText(badge, paddingLeft - 12 - labelW - 19, barY + barH / 2 + 2.5);
        ctx.restore();
      }

      ctx.fillStyle = rho >= 0 ? "#ffffff" : "#a1a1aa";
      ctx.font = "bold 9px var(--font-mono), monospace";
      ctx.textAlign = rho >= 0 ? "left" : "right";
      const valOffset = rho >= 0 ? 6 : -6;
      ctx.fillText(
        (rho >= 0 ? "+" : "") + rho.toFixed(3), 
        targetX + valOffset, 
        barY + barH / 2 + 3
      );
    });

    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(zeroX, paddingTop);
    ctx.lineTo(zeroX, paddingTop + chartHeight);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px var(--font-sans), sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, 10, paddingTop - 22);

  }, [data, title, appliedStrategies, dimensions]);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col items-center justify-center">
      <canvas ref={canvasRef} className="w-full h-full min-h-[220px] block" />
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════
//  4. 2D RISK HEATMAP CHART
// ════════════════════════════════════════════════════════════════════
interface RiskHeatmapProps {
  xValues: number[];
  yValues: number[];
  matrix: number[][];
  xLabel: string;
  yLabel: string;
  metric: "ruin" | "ebitda";
  title: string;
}

export const RiskHeatmap: React.FC<RiskHeatmapProps> = ({
  xValues,
  yValues,
  matrix,
  xLabel,
  yLabel,
  metric,
  title,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let animationFrameId: number;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(() => {
          setDimensions({
            width: entries[0].contentRect.width,
            height: entries[0].contentRect.height
          });
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const paddingLeft = 70;
    const paddingTop = 45;
    const paddingRight = 30;
    const paddingBottom = 50;

    const chartWidth = rect.width - paddingLeft - paddingRight;
    const chartHeight = rect.height - paddingTop - paddingBottom;

    const cellW = chartWidth / 10;
    const cellH = chartHeight / 10;

    const xIdx = Math.floor((mouseX - paddingLeft) / cellW);
    const yIdx = Math.floor((mouseY - paddingTop) / cellH);

    if (xIdx >= 0 && xIdx < 10 && yIdx >= 0 && yIdx < 10) {
      setHoverCell({ x: xIdx, y: yIdx });
      setMousePos({ x: mouseX, y: mouseY });
    } else {
      setHoverCell(null);
    }
  };

  const handleMouseLeave = () => {
    setHoverCell(null);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    ctx.fillStyle = "#030303";
    ctx.fillRect(0, 0, width, height);

    if (!matrix || matrix.length === 0) return;

    const paddingLeft = 70;
    const paddingRight = 30;
    const paddingTop = 45;
    const paddingBottom = 50;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const cellW = chartWidth / 10;
    const cellH = chartHeight / 10;

    let minVal = Infinity;
    let maxVal = -Infinity;
    if (metric === "ebitda") {
      matrix.forEach(row => {
        row.forEach(v => {
          if (v < minVal) minVal = v;
          if (v > maxVal) maxVal = v;
        });
      });
      if (minVal === maxVal) maxVal = minVal + 1;
    }

    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        const val = matrix[y][x];
        const cellX = paddingLeft + x * cellW;
        const cellY = paddingTop + y * cellH;

        if (metric === "ruin") {
          const r = Math.round(40 + val * 199);
          const g = Math.round(40 - val * 10);
          const b = Math.round(45 - val * 20);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.85)`;
        } else {
          const norm = (val - minVal) / (maxVal - minVal);
          if (val < 0) {
            const r = Math.round(40 + (1 - norm) * 150);
            ctx.fillStyle = `rgba(${r}, 40, 45, 0.85)`;
          } else {
            const g = Math.round(40 + norm * 160);
            ctx.fillStyle = `rgba(40, ${g}, 70, 0.85)`;
          }
        }

        ctx.fillRect(cellX, cellY, cellW - 1, cellH - 1);
      }
    }

    if (hoverCell) {
      const cellX = paddingLeft + hoverCell.x * cellW;
      const cellY = paddingTop + hoverCell.y * cellH;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cellX - 0.5, cellY - 0.5, cellW, cellH);
    }

    ctx.fillStyle = "#8e8e93";
    ctx.font = "8px var(--font-mono), monospace";
    ctx.textAlign = "center";
    for (let x = 0; x < 10; x += 2) {
      const xCoord = paddingLeft + x * cellW + cellW / 2;
      const val = xValues[x];
      const valStr = xLabel.toLowerCase().includes("rate") || xLabel.toLowerCase().includes("churn") 
        ? `${(val * 100).toFixed(1)}%` 
        : val.toFixed(0);
      ctx.fillText(valStr, xCoord, paddingTop + chartHeight + 14);
    }

    ctx.fillStyle = "#a1a1aa";
    ctx.font = "bold 9px var(--font-sans), sans-serif";
    ctx.fillText(xLabel, paddingLeft + chartWidth / 2, paddingTop + chartHeight + 28);

    ctx.fillStyle = "#8e8e93";
    ctx.font = "8px var(--font-mono), monospace";
    ctx.textAlign = "right";
    for (let y = 0; y < 10; y += 2) {
      const yCoord = paddingTop + y * cellH + cellH / 2 + 3;
      const val = yValues[y];
      const valStr = yLabel.toLowerCase().includes("rate") || yLabel.toLowerCase().includes("churn") 
        ? `${(val * 100).toFixed(1)}%` 
        : val.toFixed(0);
      ctx.fillText(valStr, paddingLeft - 8, yCoord);
    }

    ctx.save();
    ctx.fillStyle = "#a1a1aa";
    ctx.font = "bold 9px var(--font-sans), sans-serif";
    ctx.translate(14, paddingTop + chartHeight / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px var(--font-sans), sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, 10, paddingTop - 22);

    ctx.font = "8px var(--font-mono), monospace";
    ctx.textAlign = "right";
    if (metric === "ruin") {
      ctx.fillStyle = "#f87171";
      ctx.fillText("High Ruin (100%)", width - paddingRight, paddingTop - 22);
      ctx.fillStyle = "#71717a";
      ctx.fillText("Safe (0%) | ", width - paddingRight - 85, paddingTop - 22);
    } else {
      ctx.fillStyle = "#34d399";
      ctx.fillText("Max EBITDA", width - paddingRight, paddingTop - 22);
      ctx.fillStyle = "#f87171";
      ctx.fillText("Min EBITDA | ", width - paddingRight - 65, paddingTop - 22);
    }

    if (hoverCell) {
      const xVal = xValues[hoverCell.x];
      const yVal = yValues[hoverCell.y];
      const cellVal = matrix[hoverCell.y][hoverCell.x];

      const fmtVal = (val: number, label: string) => {
        return label.toLowerCase().includes("rate") || label.toLowerCase().includes("churn") 
          ? `${(val * 100).toFixed(2)}%` 
          : label.toLowerCase().includes("price") ? `$${val.toFixed(0)}` : val.toLocaleString();
      };

      const outcomeStr = metric === "ruin"
        ? `Ruin Prob: ${(cellVal * 100).toFixed(1)}%`
        : `Median EBITDA: ${formatCr(cellVal)}`;

      const lines = [
        `${xLabel}: ${fmtVal(xVal, xLabel)}`,
        `${yLabel}: ${fmtVal(yVal, yLabel)}`,
        outcomeStr
      ];

      ctx.save();
      ctx.font = "9px var(--font-mono), monospace";
      let maxW = 0;
      lines.forEach(line => {
        const w = ctx.measureText(line).width;
        if (w > maxW) maxW = w;
      });

      const boxW = maxW + 16;
      const boxH = lines.length * 14 + 10;
      
      let boxX = mousePos.x + 10;
      let boxY = mousePos.y + 10;
      if (boxX + boxW > width) boxX = mousePos.x - boxW - 10;
      if (boxY + boxH > height) boxY = mousePos.y - boxH - 10;

      ctx.fillStyle = "rgba(10, 10, 12, 0.92)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      (ctx as any).roundRect?.(boxX, boxY, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      lines.forEach((line, idx) => {
        if (idx === 2) {
          ctx.fillStyle = metric === "ruin" && cellVal > 0.25 ? "#f87171" : "#34d399";
          ctx.font = "bold 9px var(--font-mono), monospace";
        } else {
          ctx.fillStyle = "#e4e4e7";
          ctx.font = "9px var(--font-mono), monospace";
        }
        ctx.fillText(line, boxX + 8, boxY + idx * 14 + 16);
      });
      ctx.restore();
    }
  }, [matrix, xValues, yValues, xLabel, yLabel, metric, title, hoverCell, mousePos, dimensions]);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col items-center justify-center">
      <canvas 
        ref={canvasRef} 
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="w-full h-full min-h-[220px] block cursor-crosshair select-none" 
      />
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════
//  5. DATE OF RUIN DISTRIBUTION (HISTOGRAM)
// ════════════════════════════════════════════════════════════════════
interface DateOfRuinChartProps {
  data: number[]; // size 36
  title: string;
}

export const DateOfRuinChart: React.FC<DateOfRuinChartProps> = ({ data, title }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [hoverBar, setHoverBar] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let animationFrameId: number;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(() => {
          setDimensions({
            width: entries[0].contentRect.width,
            height: entries[0].contentRect.height
          });
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const paddingLeft = 50;
    const paddingRight = 30;
    const paddingTop = 45;
    const paddingBottom = 40;

    const chartWidth = rect.width - paddingLeft - paddingRight;
    const barW = chartWidth / 36;

    const idx = Math.floor((mouseX - paddingLeft) / barW);
    if (idx >= 0 && idx < 36 && mouseY >= paddingTop && mouseY <= rect.height - paddingBottom) {
      setHoverBar(idx);
      setMousePos({ x: mouseX, y: mouseY });
    } else {
      setHoverBar(null);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    ctx.fillStyle = "#030303";
    ctx.fillRect(0, 0, width, height);

    const paddingLeft = 50;
    const paddingRight = 30;
    const paddingTop = 45;
    const paddingBottom = 40;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const barW = chartWidth / 36;
    const maxFreq = Math.max(...data, 1);

    // Draw grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(paddingLeft, paddingTop + chartHeight);
    ctx.lineTo(paddingLeft + chartWidth, paddingTop + chartHeight);
    ctx.stroke();

    // Draw bars
    for (let m = 0; m < 36; m++) {
      const freq = data[m];
      const h = (freq / maxFreq) * chartHeight;
      const x = paddingLeft + m * barW;
      const y = paddingTop + chartHeight - h;

      if (freq === 0) continue;

      ctx.beginPath();
      // Rounded top
      const radius = Math.min(2, barW / 2);
      (ctx as any).roundRect?.(x + 0.5, y, barW - 1, h, [radius, radius, 0, 0]);

      const isHovered = hoverBar === m;
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      
      if (isHovered) {
        grad.addColorStop(0, "#f59e0b"); // glowing gold/orange on hover
        grad.addColorStop(1, "rgba(245, 158, 11, 0.2)");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "#ffffff";
      } else {
        grad.addColorStop(0, "rgba(239, 68, 68, 0.75)"); // glowing copper red
        grad.addColorStop(1, "rgba(239, 68, 68, 0.05)");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "rgba(239, 68, 68, 0.4)";
      }

      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // X-axis ticks (every 6 months)
    ctx.fillStyle = "#8e8e93";
    ctx.font = "8px var(--font-mono), monospace";
    ctx.textAlign = "center";
    for (let m = 0; m < 36; m += 6) {
      const x = paddingLeft + m * barW + barW / 2;
      ctx.fillText(`M${m}`, x, paddingTop + chartHeight + 14);
    }
    ctx.fillText("M35", paddingLeft + 35 * barW + barW / 2, paddingTop + chartHeight + 14);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px var(--font-sans), sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, paddingLeft, paddingTop - 22);

    // Y Axis description
    ctx.save();
    ctx.fillStyle = "#a1a1aa";
    ctx.font = "9px var(--font-sans), sans-serif";
    ctx.translate(14, paddingTop + chartHeight / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillText("Ruin Frequency Count", 0, 0);
    ctx.restore();

    // Draw Tooltip
    if (hoverBar !== null) {
      const freq = data[hoverBar];
      const pct = (freq / data.reduce((a, b) => a + b, 0) * 100 || 0).toFixed(1);

      const lines = [
        `Month: ${hoverBar}`,
        `Depletions: ${freq}`,
        `Ruin Probability Share: ${pct}%`
      ];

      ctx.save();
      ctx.font = "9px var(--font-mono), monospace";
      let maxW = 0;
      lines.forEach(line => {
        const w = ctx.measureText(line).width;
        if (w > maxW) maxW = w;
      });

      const boxW = maxW + 16;
      const boxH = lines.length * 14 + 10;
      
      let boxX = mousePos.x + 10;
      let boxY = mousePos.y + 10;
      if (boxX + boxW > width) boxX = mousePos.x - boxW - 10;
      if (boxY + boxH > height) boxY = mousePos.y - boxH - 10;

      ctx.fillStyle = "rgba(10, 10, 12, 0.92)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      (ctx as any).roundRect?.(boxX, boxY, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      lines.forEach((line, idx) => {
        if (idx === 2) {
          ctx.fillStyle = "#f87171";
          ctx.font = "bold 9px var(--font-mono), monospace";
        } else {
          ctx.fillStyle = "#e4e4e7";
        }
        ctx.fillText(line, boxX + 8, boxY + idx * 14 + 16);
      });
      ctx.restore();
    }
  }, [data, title, hoverBar, mousePos, dimensions]);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col items-center justify-center">
      <canvas 
        ref={canvasRef} 
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverBar(null)}
        className="w-full h-full min-h-[220px] block select-none" 
      />
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════
//  6. GLOBAL VARIANCE ATTRIBUTION CHART
// ════════════════════════════════════════════════════════════════════
interface VarianceAttributionChartProps {
  data: { Variable: string; Share: number }[];
  title: string;
}

export const VarianceAttributionChart: React.FC<VarianceAttributionChartProps> = ({ data, title }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let animationFrameId: number;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(() => {
          setDimensions({
            width: entries[0].contentRect.width,
            height: entries[0].contentRect.height
          });
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    ctx.fillStyle = "#030303";
    ctx.fillRect(0, 0, width, height);

    if (!data || data.length === 0) return;

    const paddingLeft = 145;
    const paddingRight = 45;
    const paddingTop = 40;
    const paddingBottom = 20;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const barCount = data.length;
    const rowHeight = chartHeight / barCount;
    const barGapRatio = 0.40;

    // Draw vertical scale ticks (0%, 25%, 50%, 75%, 100%)
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#52525b";
    ctx.font = "8px var(--font-mono), monospace";
    ctx.textAlign = "center";

    const ticks = [0.0, 0.25, 0.5, 0.75, 1.0];
    ticks.forEach(tick => {
      const x = paddingLeft + tick * chartWidth;
      ctx.beginPath();
      ctx.moveTo(x, paddingTop);
      ctx.lineTo(x, paddingTop + chartHeight);
      ctx.stroke();

      ctx.fillText(`${(tick * 100).toFixed(0)}%`, x, paddingTop - 6);
    });

    // Draw bars
    data.forEach((row, i) => {
      const share = row.Share;
      const barY = paddingTop + i * rowHeight + (rowHeight * barGapRatio) / 2;
      const barH = rowHeight * (1 - barGapRatio);
      const barW = share * chartWidth;

      ctx.beginPath();
      const radius = 2;
      (ctx as any).roundRect?.(paddingLeft, barY, barW, barH, radius);

      const grad = ctx.createLinearGradient(paddingLeft, 0, paddingLeft + barW, 0);
      grad.addColorStop(0, "rgba(52, 211, 153, 0.08)"); // glowing emerald/silver
      grad.addColorStop(1, "rgba(52, 211, 153, 0.8)");
      ctx.fillStyle = grad;
      ctx.strokeStyle = "rgba(52, 211, 153, 0.4)";
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Label variable name
      ctx.fillStyle = "#d4d4d8";
      ctx.font = "9.5px var(--font-sans), sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(row.Variable, paddingLeft - 12, barY + barH / 2 + 3.5);

      // Label share value
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 9px var(--font-mono), monospace";
      ctx.textAlign = "left";
      ctx.fillText(`${(share * 100).toFixed(1)}%`, paddingLeft + barW + 6, barY + barH / 2 + 3.5);
    });

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px var(--font-sans), sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, 10, paddingTop - 22);

  }, [data, title, dimensions]);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col items-center justify-center">
      <canvas ref={canvasRef} className="w-full h-full min-h-[220px] block" />
    </div>
  );
};

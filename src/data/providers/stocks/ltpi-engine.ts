import type { OHLCV } from '../../../core/model/ohlcv';
import type { GeminiQuantSnapshot } from './gemini-market';
import type { FundamentalQualityMetrics, QuantRiskMetrics } from './quant-metrics';
import { computeEquityRiskPremiumPct, type ValuationModelResult } from './valuation-model';

export interface CustomTechnicalSlot {
    id: string;
    name: string;
    /** Manual Z-score entered by the investor (-3.0 to +3.0), or null if unset/inactive. */
    zScore: number | null;
    enabled: boolean;
}

export interface DcfAnalysisInput {
    ticker: string;
    currentPrice: number;
    freeCashFlow?: number | null;
    shares?: number | null;
    marketCap?: number | null;
    netDebt?: number | null;
    revGrowthPct?: number | null;
    analystGrowthPct?: number | null;
    epsCagr3yPct?: number | null;
    ai?: GeminiQuantSnapshot | null;
}

export interface DcfYearRow {
    year: number;
    fcf: number;
    presentValue: number;
}

export interface DcfAnalysisResult {
    ticker: string;
    source: 'gemini-hybrid' | 'fundamental-model';
    waccPct: number;
    terminalGrowthPct: number;
    fcfCagr5yPct: number;
    baseFcf: number;
    sharesUsed: number | null;
    netDebtUsed: number;
    dcfBear: number | null;
    dcfBase: number | null;
    dcfBull: number | null;
    marginOfSafetyPct: number | null;
    pvExplicitSum: number;
    pvTerminal: number;
    enterpriseValue: number;
    equityValue: number;
    projections: DcfYearRow[];
    summary: string;
}

export interface LtpiSegmentScore {
    id: 'trend' | 'technical' | 'fundamental' | 'macro' | 'valuation' | 'flows' | 'custom';
    label: string;
    role: string;
    zScore: number;
    weight: number;
    effectiveWeight: number;
    signal: 'Bullish' | 'Neutral' | 'Bearish';
    drivers: string[];
}

export interface PointInTimeFilingEntry {
    filedMs: number;
    eps?: number | null;
    epsCagrPct?: number | null;
    freeCashFlow?: number | null;
    shares?: number | null;
    revenue?: number | null;
    earningsSurprisePct?: number | null;
}

export interface PointInTimeTreasuryEntry {
    dateMs: number;
    ratePct: number;
}

export interface ForwardHorizonStats {
    zone: string;
    count: number;
    avg3mPct: number | null;
    avg6mPct: number | null;
    avg12mPct: number | null;
    win3mPct: number | null;
    win6mPct: number | null;
    win12mPct: number | null;
}

export interface ForwardReturnReport {
    oosObservations: number;
    warmupBarsExcluded: number;
    zones: ForwardHorizonStats[];
}

export interface LtpiBacktestPoint {
    time: number;
    price: number;
    /** Strictly causal Cycle Risk Z (+ve = overextended high cycle risk, -ve = oversold low risk). */
    riskZ: number;
    /** Normalized cycle risk score 0..100 for overlay charting (0-25 Buy, 25-50 Accumulate, 50-75 Trim, 75-100 Sell). */
    riskPct: number;
    /** Causal directional LTPI score -1..+1 at that historical point (+1 cheap/low risk, -1 rich/high risk). */
    ltpiAtPoint: number;
    zone: 'buy' | 'accumulate' | 'trim' | 'sell';
}

export interface LtpiBacktestStats {
    observations: number;
    buyZoneDays: number;
    sellZoneDays: number;
    avgFwd20dInBuyPct: number | null;
    avgFwd20dInSellPct: number | null;
    buyZoneWinRatePct: number | null;
    lowRiskPeakTime: number | null;
    highRiskPeakTime: number | null;
    forwardReport: ForwardReturnReport;
}

export interface LtpiQuantCloudFactor {
    name: string;
    scorePct: number; // 0..100
    bias: 'up' | 'down' | 'flat';
}

export interface LtpiDashboardResult {
    ticker: string;
    ltpiScore: number; // clamped [-1, +1]
    aggregateZ: number;
    vamZ: number; // Volatility-Adjusted Momentum Z-score [-3, +3]
    uptrendProbPct: number; // 0..100
    macroVetoActive: boolean;
    regime: 'Strong Buy' | 'Accumulate' | 'Neutral' | 'Trim / Caution' | 'Strong Sell';
    segments: LtpiSegmentScore[];
    customSlots: CustomTechnicalSlot[];
    quantCloud: LtpiQuantCloudFactor[];
    backtestPoints: LtpiBacktestPoint[];
    backtestStats: LtpiBacktestStats;
    aiThesis: string;
}

const CUSTOM_SLOT_STORAGE_PREFIX = 'vela-ltpi-custom-v1:';

export function defaultCustomTechnicalSlots(): CustomTechnicalSlot[] {
    return [
        { id: 'custom-1', name: 'Custom Indicator 1', zScore: null, enabled: false },
        { id: 'custom-2', name: 'Custom Indicator 2', zScore: null, enabled: false },
        { id: 'custom-3', name: 'Custom Indicator 3', zScore: null, enabled: false },
    ];
}

export function readCustomTechnicalSlots(ticker: string): CustomTechnicalSlot[] {
    const fallback = defaultCustomTechnicalSlots();
    if (typeof globalThis.localStorage === 'undefined') return fallback;
    try {
        const raw = globalThis.localStorage.getItem(`${CUSTOM_SLOT_STORAGE_PREFIX}${ticker.toUpperCase()}`);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return fallback;
        return fallback.map((def, idx) => {
            const item = parsed[idx] as Partial<CustomTechnicalSlot> | undefined;
            if (!item || typeof item !== 'object') return def;
            const z = typeof item.zScore === 'number' && Number.isFinite(item.zScore) ? clamp(item.zScore, -3, 3) : null;
            return {
                id: def.id,
                name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 48) : def.name,
                zScore: z,
                enabled: Boolean(item.enabled && z != null),
            };
        });
    } catch {
        return fallback;
    }
}

export function writeCustomTechnicalSlots(ticker: string, slots: readonly CustomTechnicalSlot[]): void {
    if (typeof globalThis.localStorage === 'undefined') return;
    try {
        globalThis.localStorage.setItem(`${CUSTOM_SLOT_STORAGE_PREFIX}${ticker.toUpperCase()}`, JSON.stringify(slots));
    } catch {
        /* ignore storage quota failures */
    }
}

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

function signalOfZ(z: number): 'Bullish' | 'Neutral' | 'Bearish' {
    if (z >= 0.35) return 'Bullish';
    if (z <= -0.35) return 'Bearish';
    return 'Neutral';
}

/**
 * Compute 5-year institutional Discounted Cash Flow (DCF) valuation using
 * live Free Cash Flow, capital structure, and Gemini AI forward assumptions.
 */
export function computeDcfAnalysis(input: DcfAnalysisInput): DcfAnalysisResult | null {
    const price = input.currentPrice;
    const ai = input.ai;
    const inferredShares =
        input.shares && input.shares > 0
            ? input.shares
            : input.marketCap && input.marketCap > 0 && price > 0
              ? input.marketCap / price
              : null;

    const baseFcfRaw =
        input.freeCashFlow && Number.isFinite(input.freeCashFlow) && input.freeCashFlow > 0
            ? input.freeCashFlow
            : input.marketCap && ai?.fcfYieldPct && ai.fcfYieldPct > 0
              ? input.marketCap * (ai.fcfYieldPct / 100)
              : null;

    // Even when explicit cash flow isn't disclosed (e.g. an index or sparse quote), allow Gemini DCF targets cleanly
    const hasAiRange = Boolean(ai?.dcfBase || (ai?.dcfLow && ai?.dcfHigh) || ai?.fairValueMid);
    if (!baseFcfRaw && !hasAiRange) return null;

    const waccPct = clamp(ai?.waccPct ?? 9.2, 5.5, 16.0);
    const terminalGrowthPct = clamp(ai?.terminalGrowthPct ?? 3.0, 1.0, Math.min(5.0, waccPct - 1.5));
    const consensusOrEpsGrowth =
        input.analystGrowthPct != null && Number.isFinite(input.analystGrowthPct) && input.epsCagr3yPct != null && Number.isFinite(input.epsCagr3yPct)
            ? input.analystGrowthPct * 0.6 + input.epsCagr3yPct * 0.4
            : input.analystGrowthPct ?? input.epsCagr3yPct;
    const defaultCagr =
        consensusOrEpsGrowth != null && Number.isFinite(consensusOrEpsGrowth)
            ? clamp(consensusOrEpsGrowth, 2.5, 28.0)
            : input.revGrowthPct != null && Number.isFinite(input.revGrowthPct)
              ? clamp(input.revGrowthPct, 2.5, 28.0)
              : 11.5;
    const rawAiCagr = ai?.fcfCagr5yPct ?? ai?.impliedGrowthPct;
    const fcfCagr5yPct = clamp(
        rawAiCagr != null && rawAiCagr >= 2.5 ? rawAiCagr : defaultCagr,
        -5.0,
        35.0,
    );

    const effectiveBaseFcf = baseFcfRaw ?? (price > 0 && inferredShares ? price * inferredShares * 0.035 : 1_000_000_000);
    const r = waccPct / 100;
    const gTerm = terminalGrowthPct / 100;
    const g5 = fcfCagr5yPct / 100;
    const netDebt = input.netDebt ?? 0;

    const projections: DcfYearRow[] = [];
    let pvExplicitSum = 0;
    let prevFcf = effectiveBaseFcf;
    for (let yr = 1; yr <= 5; yr += 1) {
        // Gentle growth fade toward terminal rate by year 5
        const fade = g5 + (gTerm - g5) * ((yr - 1) / 8);
        const fcf = prevFcf * (1 + fade);
        const pv = fcf / Math.pow(1 + r, yr);
        pvExplicitSum += pv;
        projections.push({ year: yr, fcf, presentValue: pv });
        prevFcf = fcf;
    }

    const terminalValue = (prevFcf * (1 + gTerm)) / Math.max(0.015, r - gTerm);
    const pvTerminal = terminalValue / Math.pow(1 + r, 5);
    const enterpriseValue = pvExplicitSum + pvTerminal;
    const equityValue = enterpriseValue - netDebt;

    const modelBasePerShare = inferredShares && inferredShares > 0 && equityValue > 0 ? equityValue / inferredShares : null;
    const aiMid =
        ai?.dcfBase ??
        ai?.fairValueMid ??
        (ai?.dcfLow != null && ai?.dcfHigh != null ? (ai.dcfLow + ai.dcfHigh) / 2 : null);

    const dcfBase =
        aiMid && modelBasePerShare
            ? aiMid * 0.55 + modelBasePerShare * 0.45
            : aiMid ?? modelBasePerShare;

    const dcfBear =
        ai?.dcfLow ??
        (dcfBase != null ? dcfBase * 0.8 : null);

    const dcfBull =
        ai?.dcfHigh ??
        (dcfBase != null ? dcfBase * 1.24 : null);

    const marginOfSafetyPct = dcfBase != null && price > 0 ? ((dcfBase - price) / dcfBase) * 100 : null;
    const source: 'gemini-hybrid' | 'fundamental-model' = aiMid != null || ai?.dcfSummary ? 'gemini-hybrid' : 'fundamental-model';
    const summary =
        ai?.dcfSummary ||
        `${input.ticker} 5Y FCF CAGR ${(fcfCagr5yPct).toFixed(1)}% discounted at ${waccPct.toFixed(1)}% WACC with ${terminalGrowthPct.toFixed(1)}% terminal growth.`;

    return {
        ticker: input.ticker,
        source,
        waccPct,
        terminalGrowthPct,
        fcfCagr5yPct,
        baseFcf: effectiveBaseFcf,
        sharesUsed: inferredShares,
        netDebtUsed: netDebt,
        dcfBear,
        dcfBase,
        dcfBull,
        marginOfSafetyPct,
        pvExplicitSum,
        pvTerminal,
        enterpriseValue,
        equityValue,
        projections,
        summary,
    };
}

export interface LtpiInput {
    ticker: string;
    bars: readonly OHLCV[];
    valuation: ValuationModelResult | null;
    risk: QuantRiskMetrics;
    quality: FundamentalQualityMetrics;
    ai?: GeminiQuantSnapshot | null;
    peRatio?: number | null;
    yieldSpread10y2y?: number | null;
    yieldSpread10y3m?: number | null;
    yieldSpreadChange?: number | null;
    fedFundsPct?: number | null;
    hyOasPct?: number | null;
    hyOasChange?: number | null;
    indproChange?: number | null;
    m2YoyChangePct?: number | null;
    vixLevel?: number | null;
    marketBreadthPct?: number | null;
    earningsSurprisePct?: number | null;
    shortInterestPct?: number | null;
    equityRiskPremiumPct?: number | null;
    treasury10yPct?: number | null;
    capeRatio?: number | null;
    dcfMarginOfSafetyPct?: number | null;
    revGrowthPct?: number | null;
    operatingMarginPct?: number | null;
    includeFlowsOverlay?: boolean;
    customSlots?: readonly CustomTechnicalSlot[];
    pointInTimeFilings?: readonly PointInTimeFilingEntry[];
}

/**
 * Compute full 6-segment Low-Lag Institutional LTPI (Long Term Probability Indicator):
 * 1. Trend (40% primary signal: HMA(55) Zero-Lag Impulse, KAMA(10/2/30) Adaptive Slope, 200-DMA anchor,
 *    Multi-Horizon Sharpe Momentum [1M/3M/12-1M], Donchian 20/55/100 gated by ADX(14) + Choppiness Index)
 * 2. Technical Regime (20%: Vol Compression / BB-KC Squeeze, VIX Regime, Sortino Tail Asymmetry, ATR%, Breadth)
 * 3. Fundamental (15%: Cash Conversion FCF/NI, ROIC, FCF Yield, Operating Leverage, EPS Revisions)
 * 4. Macro Veto (15%: 10Y-2Y & 10Y-3M Curve Δ, HY Credit Spreads Δ, INDPRO & M2 Liquidity Impulse)
 * 5. Valuation Slow Tilt (10%: ERP, CAPE Percentile, Institutional DCF Margin of Safety)
 * 6. Flows & Sentiment (optional overlay: Chaikin Money Flow CMF(20), OBV Slope Z, Short Interest) + Custom Z slots,
 * paired with a fast O(N) 3-Year (756-bar) time-coherent expanding-percentile backtest overlay.
 */
export function computeLtpiDashboard(input: LtpiInput): LtpiDashboardResult {
    const ai = input.ai;
    const bars = [...input.bars]
        .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close) && b.close > 0)
        .sort((a, b) => a.time - b.time);
    const closes = bars.map((b) => b.close);

    // ── 1. Trend (40% Primary Signal — Adaptive Zero-Lag + VAM Vol-Adj Momentum + Persistence) ──
    const trendDrivers: string[] = [];
    let trendZ = 0;
    let vamZ = 0;
    if (bars.length >= 20) {
        const n = closes.length;
        const latest = closes[n - 1]!;
        const sma200 = meanTail(closes, Math.min(200, n));
        const dist200Pct = sma200 > 0 ? ((latest - sma200) / sma200) * 100 : 0;
        const dmaAnchorZ = clamp(dist200Pct / 14 + (latest >= sma200 ? 0.25 : -0.25), -2.8, 2.8);

        // Zero-Lag Hull Moving Average (HMA 55) + Kaufman Adaptive MA (KAMA 10/2/30) cut phase lag at turning points
        const hmaLen = Math.min(55, Math.max(9, n - 2));
        const hma = computeHmaSeries(closes, hmaLen);
        const hmaNow = hma[n - 1] ?? latest;
        const hmaPrev = hma[Math.max(0, n - 6)] ?? hmaNow;
        const hmaSlopePct = hmaPrev > 0 ? ((hmaNow - hmaPrev) / hmaPrev) * 100 : 0;
        const hmaSpreadPct = hmaNow > 0 ? ((latest - hmaNow) / hmaNow) * 100 : 0;
        const hmaZ = clamp(hmaSlopePct * 0.42 + hmaSpreadPct * 0.2, -3, 3);

        const kama = computeKamaSeries(closes, 10, 2, 30);
        const kamaNow = kama[n - 1] ?? latest;
        const kamaPrev = kama[Math.max(0, n - 10)] ?? kamaNow;
        const kamaSlopePct = kamaPrev > 0 ? ((kamaNow - kamaPrev) / kamaPrev) * 100 : 0;
        const kamaZ = clamp(kamaSlopePct * 0.48 + (latest >= kamaNow ? 0.28 : -0.28), -2.8, 2.8);

        // True Causal Volatility-Adjusted Momentum (VAM: 15d / 45d / 90d returns normalized by rolling EWMA vol)
        const ewmaVol = computeEwmaVolSeries(closes, 0.9);
        const vamSeries = computeVamSeries(closes, ewmaVol);
        vamZ = clamp(vamSeries[n - 1] ?? 0, -3, 3);
        const idx1m = Math.max(0, n - 21);
        const idx12m = Math.max(0, n - 252);
        const volAnn = Math.max(0.12, (input.risk.annualVolatilityPct ?? 24) / 100);
        const ret12m1m = closes[idx12m]! > 0 ? (closes[idx1m]! - closes[idx12m]!) / closes[idx12m]! : 0;
        const sharpe12m = ret12m1m / volAnn;
        const momZ = clamp(vamZ * 0.58 + sharpe12m * 0.42, -3, 3);

        // Dual Donchian Breakout (20d responsive + 55/100d secular) + ADX(14) & Choppiness Index quality gate
        const d20 = computeDonchianPosition(bars, Math.min(20, n));
        const d55 = computeDonchianPosition(bars, Math.min(55, n));
        const d100 = computeDonchianPosition(bars, Math.min(100, n));
        const donchianZ = clamp(((d20 * 0.3 + d55 * 0.4 + d100 * 0.3) - 0.5) * 4.4, -2.5, 2.5);

        const er = computeKaufmanEr(closes, Math.min(20, n - 1));
        const { adx, diSpread } = computeAdxDirectional(bars);
        const chop = computeChoppiness(bars, Math.min(14, n - 1));
        // CHOP < 38.2 signals clean trend; CHOP > 61.8 signals consolidation noise -> dampens signal cleanly
        const chopFactor = clamp((64 - chop) / 28, 0.58, 1.18);
        const qualityMult = clamp((0.68 + er * 0.35 + Math.max(0, adx - 16) / 85) * chopFactor, 0.55, 1.32);

        const rawTrend =
            momZ * 0.32 +
            hmaZ * 0.24 +
            kamaZ * 0.18 +
            dmaAnchorZ * 0.14 +
            donchianZ * 0.12 +
            clamp(diSpread / 35, -0.45, 0.45);
        trendZ = clamp(rawTrend * qualityMult, -3, 3);

        trendDrivers.push(`VAM (Vol-Adj Mom): ${vamZ >= 0 ? '+' : ''}${vamZ.toFixed(2)}σ · 12-1M: ${(ret12m1m * 100).toFixed(1)}%`);
        trendDrivers.push(`HMA(55) Δ: ${hmaSlopePct >= 0 ? '+' : ''}${hmaSlopePct.toFixed(2)}% · KAMA: ${kamaSlopePct >= 0 ? '+' : ''}${kamaSlopePct.toFixed(2)}%`);
        trendDrivers.push(`vs 200-DMA: ${dist200Pct >= 0 ? '+' : ''}${dist200Pct.toFixed(1)}% · Donchian ${Math.round((d55 * 0.5 + d100 * 0.5) * 100)}%`);
        trendDrivers.push(`ADX(14) ${adx.toFixed(0)} · ER ${er.toFixed(2)} · CHOP ${chop.toFixed(0)}`);
        if ((ret12m1m >= 0.14 || dist200Pct >= 10) && (adx < 18 || er < 0.2 || chop > 60)) {
            trendDrivers.push('Structure note: Strong secular trend currently in short-term consolidation');
        } else if ((ret12m1m <= -0.14 || dist200Pct <= -10) && (adx < 18 || er < 0.2 || chop > 60)) {
            trendDrivers.push('Structure note: Secular downtrend pausing in short-term range');
        }
    }
    if (ai?.ltpiTechnicalZ != null && Number.isFinite(ai.ltpiTechnicalZ)) {
        trendZ = bars.length >= 20 ? clamp(trendZ * 0.78 + clamp(ai.ltpiTechnicalZ, -3, 3) * 0.22, -3, 3) : clamp(ai.ltpiTechnicalZ, -3, 3);
    }

    // ── 2. Technical Regime & Confirmation (20%) ──
    const regimeDrivers: string[] = [];
    let regimeZ = 0;
    let regimeW = 0;
    if (bars.length >= 20) {
        const vol20 = computeRealizedVol(closes, 20);
        const vol120 = computeRealizedVol(closes, Math.min(120, closes.length));
        const volRatio = vol120 > 0 ? vol20 / vol120 : 1;
        const atrPct = computeAtrPct(bars, 14);
        const squeezeRatio = computeBbKeltnerRatio(bars, 20);
        const tailSkewZ = computeTailAsymmetryZ(closes, Math.min(90, closes.length));

        // Healthy low-to-normal vol + BB inside KC squeeze (near breakout) supports trend sizing; vol spike cuts size
        const squeezeBonus = squeezeRatio < 1.0 && trendZ >= 0 ? 0.45 : squeezeRatio < 1.0 && trendZ < 0 ? -0.3 : 0;
        const volSizeZ = clamp((1.12 - volRatio) * 2.1 - Math.max(0, atrPct - 3.8) * 0.35 + squeezeBonus, -2.5, 2.5);

        regimeZ += volSizeZ * 0.38 + tailSkewZ * 0.22;
        regimeW += 0.6;
        regimeDrivers.push(`Vol20/120: ${volRatio.toFixed(2)}x (${vol20.toFixed(1)}%) · ATR: ${atrPct.toFixed(2)}%`);
        regimeDrivers.push(`BB/KC Squeeze: ${squeezeRatio.toFixed(2)}x · Tail Skew Z: ${tailSkewZ >= 0 ? '+' : ''}${tailSkewZ.toFixed(2)}`);
    }
    if (input.vixLevel != null && Number.isFinite(input.vixLevel)) {
        const vixZ = clamp((20.5 - input.vixLevel) / 7.0, -2.5, 2.5);
        regimeZ += vixZ * 0.22;
        regimeW += 0.22;
        regimeDrivers.push(`CBOE VIX: ${input.vixLevel.toFixed(1)}`);
    }
    if (input.marketBreadthPct != null && Number.isFinite(input.marketBreadthPct)) {
        const bZ = clamp((input.marketBreadthPct - 52) / 18, -2.2, 2.2);
        regimeZ += bZ * 0.18;
        regimeW += 0.18;
        regimeDrivers.push(`Structural Breadth: ${input.marketBreadthPct.toFixed(0)}%`);
    }
    if (regimeW > 0) regimeZ = clamp(regimeZ / regimeW, -3, 3);

    // ── 3. Fundamental Revisions & Cash Quality (15%) ──
    const fundDrivers: string[] = [];
    let fundSum = 0;
    let fundW = 0;
    const fcfYield = input.quality.fcfYieldPct ?? ai?.fcfYieldPct;
    if (fcfYield != null && Number.isFinite(fcfYield)) {
        const z = clamp((fcfYield - 2.5) / 2.0, -2.5, 2.5);
        fundSum += z * 0.3;
        fundW += 0.3;
        fundDrivers.push(`FCF Yield: ${fcfYield.toFixed(2)}%`);
    }
    const roic = input.quality.roicPct ?? ai?.roicPct;
    if (roic != null && Number.isFinite(roic)) {
        const z = clamp((roic - 12) / 14, -2.5, 2.5);
        fundSum += z * 0.3;
        fundW += 0.3;
        fundDrivers.push(`ROIC/ROCE: ${roic.toFixed(1)}%`);
    }
    if (input.revGrowthPct != null && input.operatingMarginPct != null) {
        // Rule of 40 + operating leverage efficiency
        const rule40 = input.revGrowthPct + input.operatingMarginPct;
        const rZ = clamp((rule40 - 30) / 18, -2.5, 2.5);
        fundSum += rZ * 0.2;
        fundW += 0.2;
        fundDrivers.push(`Rule of 40: ${rule40.toFixed(1)}%`);
    }
    if (input.earningsSurprisePct != null && Number.isFinite(input.earningsSurprisePct)) {
        const revZ = clamp(input.earningsSurprisePct / 8, -2.5, 2.5);
        fundSum += revZ * 0.2;
        fundW += 0.2;
        fundDrivers.push(`EPS Rev/Surprise: ${input.earningsSurprisePct >= 0 ? '+' : ''}${input.earningsSurprisePct.toFixed(1)}%`);
    }
    let fundZ = fundW > 0 ? fundSum / fundW : 0;
    if (ai?.ltpiCashflowZ != null && Number.isFinite(ai.ltpiCashflowZ)) {
        fundZ = fundW > 0 ? fundZ * 0.68 + clamp(ai.ltpiCashflowZ, -3, 3) * 0.32 : clamp(ai.ltpiCashflowZ, -3, 3);
        fundDrivers.push(`Gemini Quality Z: ${ai.ltpiCashflowZ.toFixed(2)}`);
    }
    fundZ = clamp(fundZ, -3, 3);

    // ── 4. Macro Regime Veto & Liquidity Impulse (15% — change-focused) ──
    const macroDrivers: string[] = [];
    let macroZ = 0;
    let macroW = 0;
    const primaryCurve = input.yieldSpread10y2y ?? input.yieldSpread10y3m ?? null;
    if (primaryCurve != null && Number.isFinite(primaryCurve)) {
        const slopeTilt = input.yieldSpreadChange != null ? input.yieldSpreadChange * 3.0 : 0;
        const z = clamp(primaryCurve * 1.1 + slopeTilt, -2.5, 2.5);
        macroZ += z * 0.35;
        macroW += 0.35;
        macroDrivers.push(`Yield Curve: ${primaryCurve >= 0 ? '+' : ''}${primaryCurve.toFixed(2)}%`);
    }
    if (input.hyOasPct != null && Number.isFinite(input.hyOasPct)) {
        const spreadLevelZ = (4.2 - input.hyOasPct) / 1.4;
        const spreadDeltaPenalty = input.hyOasChange != null ? -input.hyOasChange * 2.5 : 0;
        const z = clamp(spreadLevelZ + spreadDeltaPenalty, -3, 2.5);
        macroZ += z * 0.35;
        macroW += 0.35;
        macroDrivers.push(`HY Credit OAS: ${input.hyOasPct.toFixed(2)}%`);
    }
    if (input.indproChange != null && Number.isFinite(input.indproChange)) {
        const z = clamp(input.indproChange * 1.8, -2.5, 2.5);
        macroZ += z * 0.2;
        macroW += 0.2;
        macroDrivers.push(`PMI/INDPRO Δ: ${input.indproChange >= 0 ? '+' : ''}${input.indproChange.toFixed(2)}`);
    } else if (input.fedFundsPct != null && Number.isFinite(input.fedFundsPct)) {
        const z = clamp((4.5 - input.fedFundsPct) * 0.65, -2.5, 2.5);
        macroZ += z * 0.2;
        macroW += 0.2;
        macroDrivers.push(`Fed Funds: ${input.fedFundsPct.toFixed(2)}%`);
    }
    if (input.m2YoyChangePct != null && Number.isFinite(input.m2YoyChangePct)) {
        const mZ = clamp((input.m2YoyChangePct - 2.0) / 4.5, -2.0, 2.2);
        macroZ += mZ * 0.1;
        macroW += 0.1;
        macroDrivers.push(`M2 Liquidity Δ: ${input.m2YoyChangePct >= 0 ? '+' : ''}${input.m2YoyChangePct.toFixed(1)}%`);
    }
    if (macroW > 0) macroZ /= macroW;
    if (ai?.ltpiMacroZ != null && Number.isFinite(ai.ltpiMacroZ)) {
        macroZ = macroW > 0 ? macroZ * 0.62 + clamp(ai.ltpiMacroZ, -3, 3) * 0.38 : clamp(ai.ltpiMacroZ, -3, 3);
        macroDrivers.push(`Gemini Macro Z: ${ai.ltpiMacroZ.toFixed(2)}`);
    }
    macroZ = clamp(macroZ, -3, 3);
    const macroVetoActive = macroZ <= -0.75;

    // ── 5. Valuation Slow DCA Tilt (10% — Unified Nominal ERP + CAPE + Institutional DCF MoS) ──
    const valDrivers: string[] = [];
    let valZ = 0;
    let valCount = 0;
    const unifiedErp =
        computeEquityRiskPremiumPct({
            peRatio: input.peRatio,
            fcfYieldPct: fcfYield,
            capeRatio: input.capeRatio,
            treasury10yPct: input.treasury10yPct,
        }) ??
        (input.equityRiskPremiumPct != null && Number.isFinite(input.equityRiskPremiumPct) ? input.equityRiskPremiumPct : null);
    if (unifiedErp != null && Number.isFinite(unifiedErp)) {
        const erpZ = clamp((unifiedErp - 1.5) / 2.2, -2.5, 2.5);
        valZ += erpZ * 0.45;
        valCount += 0.45;
        valDrivers.push(`ERP (E/P − 10Y): ${unifiedErp >= 0 ? '+' : ''}${unifiedErp.toFixed(2)}%`);
    }
    if (input.capeRatio != null && Number.isFinite(input.capeRatio)) {
        const capeZ = clamp((24 - input.capeRatio) / 10, -2.5, 2.5);
        valZ += capeZ * 0.25;
        valCount += 0.25;
        valDrivers.push(`CAPE: ${input.capeRatio.toFixed(1)}x`);
    }
    if (input.dcfMarginOfSafetyPct != null && Number.isFinite(input.dcfMarginOfSafetyPct)) {
        const mosZ = clamp(input.dcfMarginOfSafetyPct / 20, -2.5, 2.5);
        valZ += mosZ * 0.3;
        valCount += 0.3;
        valDrivers.push(`DCF Margin of Safety: ${input.dcfMarginOfSafetyPct >= 0 ? '+' : ''}${input.dcfMarginOfSafetyPct.toFixed(1)}%`);
    }
    if (ai?.ltpiValuationZ != null && Number.isFinite(ai.ltpiValuationZ)) {
        valZ = valCount > 0 ? (valZ / valCount) * 0.65 + clamp(ai.ltpiValuationZ, -3, 3) * 0.35 : clamp(ai.ltpiValuationZ, -3, 3);
        valCount = 1;
    } else if (valCount > 0) {
        valZ /= valCount;
    }
    valZ = clamp(valZ, -3, 3);

    // ── 6. Flows & Sentiment (Optional Overlay: CMF(20) + OBV Trend Slope + Short Interest) ──
    const flowDrivers: string[] = [];
    let flowsZ = 0;
    let flowsW = 0;
    if (bars.length >= 20) {
        const cmf20 = computeChaikinMoneyFlow(bars, 20);
        const obvZ = computeObvSlopeZ(bars);
        const combinedFlowZ = clamp(cmf20 * 5.2 + obvZ * 0.45, -2.8, 2.8);
        flowsZ += combinedFlowZ * 0.7;
        flowsW += 0.7;
        flowDrivers.push(`CMF(20): ${cmf20 >= 0 ? '+' : ''}${(cmf20 * 100).toFixed(1)}% · OBV Z: ${obvZ >= 0 ? '+' : ''}${obvZ.toFixed(2)}`);
    }
    if (input.shortInterestPct != null && Number.isFinite(input.shortInterestPct)) {
        const sZ = clamp((3.5 - input.shortInterestPct) / 2.5, -2.0, 2.0);
        flowsZ += sZ * 0.3;
        flowsW += 0.3;
        flowDrivers.push(`Short Interest: ${input.shortInterestPct.toFixed(2)}%`);
    }
    if (flowsW > 0) flowsZ = clamp(flowsZ / flowsW, -3, 3);

    // Manual Custom Technical Indicator slots (up to 3 user inputs)
    const slots = (input.customSlots ?? defaultCustomTechnicalSlots()).slice(0, 3);
    const activeSlots = slots.filter((s) => s.enabled && s.zScore != null && Number.isFinite(s.zScore));
    const customZ =
        activeSlots.length > 0
            ? clamp(activeSlots.reduce((acc, s) => acc + clamp(s.zScore!, -3, 3), 0) / activeSlots.length, -3, 3)
            : 0;

    // Canonical Core Weights: Trend 40%, Technical Regime 20%, Fundamental 15%, Macro 15%, Valuation 10%
    const rawSegments: Array<Omit<LtpiSegmentScore, 'effectiveWeight'>> = [
        { id: 'trend', label: 'Trend Signal', role: 'Primary signal (40%)', zScore: trendZ, weight: 0.4, signal: signalOfZ(trendZ), drivers: trendDrivers },
        { id: 'technical', label: 'Technical Regime', role: 'Confirm & sizing (20%)', zScore: regimeZ, weight: 0.2, signal: signalOfZ(regimeZ), drivers: regimeDrivers },
        { id: 'fundamental', label: 'Fundamental', role: 'Revisions & quality (15%)', zScore: fundZ, weight: 0.15, signal: signalOfZ(fundZ), drivers: fundDrivers },
        { id: 'macro', label: 'Macro Veto', role: 'Regime & risk cut (15%)', zScore: macroZ, weight: 0.15, signal: signalOfZ(macroZ), drivers: macroDrivers },
        { id: 'valuation', label: 'Valuation Tilt', role: 'Slow DCA tilt (10%)', zScore: valZ, weight: 0.1, signal: signalOfZ(valZ), drivers: valDrivers },
    ];
    if (input.includeFlowsOverlay) {
        rawSegments.push({
            id: 'flows',
            label: 'Flows & Sentiment',
            role: 'Optional overlay (+8%)',
            zScore: flowsZ,
            weight: 0.08,
            signal: signalOfZ(flowsZ),
            drivers: flowDrivers,
        });
    }
    if (activeSlots.length > 0) {
        rawSegments.push({
            id: 'custom',
            label: `Custom Tech (${activeSlots.length})`,
            role: 'Manual Z-input (+10%)',
            zScore: customZ,
            weight: 0.1,
            signal: signalOfZ(customZ),
            drivers: activeSlots.map((s) => `${s.name}: ${s.zScore! >= 0 ? '+' : ''}${s.zScore!.toFixed(2)}`),
        });
    }

    const totalW = rawSegments.reduce((a, s) => a + s.weight, 0) || 1;
    const segments: LtpiSegmentScore[] = rawSegments.map((s) => {
        const effW = s.weight / totalW;
        return {
            ...s,
            effectiveWeight: effW,
            role: `${s.role.split('(')[0]!.trim()} (${(effW * 100).toFixed(0)}%)`,
        };
    });
    let aggregateZ = segments.reduce((a, s) => a + s.zScore * s.effectiveWeight, 0);
    if (macroVetoActive && aggregateZ > 0) {
        aggregateZ *= 0.65;
    }

    const ltpiScore = clamp(Math.tanh(aggregateZ / 1.25), -1, 1);
    const uptrendProbPct = clamp(50 + ltpiScore * 50, 1, 99);

    const regime: LtpiDashboardResult['regime'] =
        ltpiScore >= 0.5
            ? 'Strong Buy'
            : ltpiScore >= 0.15
              ? 'Accumulate'
              : ltpiScore > -0.15
                ? 'Neutral'
                : ltpiScore > -0.5
                  ? 'Trim / Caution'
                  : 'Strong Sell';

    const zToPct = (z: number) => clamp(Math.round(50 + z * 18), 5, 98);
    const quantCloud: LtpiQuantCloudFactor[] = [
        { name: 'Trend 40%', scorePct: zToPct(trendZ), bias: trendZ >= 0.2 ? 'up' : trendZ <= -0.2 ? 'down' : 'flat' },
        { name: 'VAM Vol-Adj', scorePct: zToPct(vamZ), bias: vamZ >= 0.2 ? 'up' : vamZ <= -0.2 ? 'down' : 'flat' },
        { name: 'Tech Regime 20%', scorePct: zToPct(regimeZ), bias: regimeZ >= 0.2 ? 'up' : regimeZ <= -0.2 ? 'down' : 'flat' },
        { name: 'Fundamental 15%', scorePct: zToPct(fundZ), bias: fundZ >= 0.2 ? 'up' : fundZ <= -0.2 ? 'down' : 'flat' },
        { name: macroVetoActive ? 'Macro VETO!' : 'Macro 15%', scorePct: zToPct(macroZ), bias: macroZ >= 0.2 ? 'up' : macroZ <= -0.2 ? 'down' : 'flat' },
        { name: 'Valuation 10%', scorePct: zToPct(valZ), bias: valZ >= 0.2 ? 'up' : valZ <= -0.2 ? 'down' : 'flat' },
        { name: 'LTPI Conviction', scorePct: Math.round(uptrendProbPct), bias: ltpiScore >= 0.15 ? 'up' : ltpiScore <= -0.15 ? 'down' : 'flat' },
    ];

    // 10-Year (up to 2,520 trading days) O(N) strictly causal point-in-time backtest overlay
    const { backtestPoints, backtestStats } = computeBacktestSeries(bars, 2520, input.pointInTimeFilings);

    const aiThesis =
        ai?.ltpiSignalThesis ||
        `${input.ticker} LTPI ${ltpiScore >= 0 ? '+' : ''}${ltpiScore.toFixed(2)} (${regime}, ${uptrendProbPct.toFixed(0)}% uptrend probability · Adaptive Trend ${(trendZ >= 0 ? '+' : '')}${trendZ.toFixed(2)}σ${macroVetoActive ? ' · MACRO VETO ACTIVE' : ''}).`;

    return {
        ticker: input.ticker,
        ltpiScore,
        aggregateZ,
        vamZ,
        uptrendProbPct,
        macroVetoActive,
        regime,
        segments,
        customSlots: slots,
        quantCloud,
        backtestPoints,
        backtestStats,
        aiThesis,
    };
}

/**
 * Linear O(N) time-coherent backtest series using HMA(55)/KAMA inflection, sliding log-volatility Z,
 * Wilder RSI Fisher Transform, Donchian(55), and 500-bin quantile histogram (zero O(N^2) lag).
 */
/**
 * Strictly out-of-sample walk-forward zone evaluation (3M = 63d, 6M = 126d, 12M = 252d).
 * Skips initial warmup/calibration bars so statistics reflect only unseen forward observations.
 */
export function evaluateZoneForwardReturns<Z extends string>(
    points: ReadonlyArray<{ price: number; zone: Z }>,
    orderedZones: readonly Z[],
    minWarmupBars = 252,
): ForwardReturnReport {
    const n = points.length;
    if (n < 20) {
        return {
            oosObservations: 0,
            warmupBarsExcluded: n,
            zones: orderedZones.map((zone) => ({
                zone,
                count: 0,
                avg3mPct: null,
                avg6mPct: null,
                avg12mPct: null,
                win3mPct: null,
                win6mPct: null,
                win12mPct: null,
            })),
        };
    }

    const warmupCut =
        n > minWarmupBars + 80
            ? Math.min(n - 70, Math.max(minWarmupBars, Math.floor(n * 0.4)))
            : n > 90
              ? Math.floor(n * 0.35)
              : 0;

    const H3 = 63;
    const H6 = 126;
    const H12 = 252;

    const buckets = new Map<
        Z,
        { count: number; r3: number[]; r6: number[]; r12: number[] }
    >();
    for (const z of orderedZones) {
        buckets.set(z, { count: 0, r3: [], r6: [], r12: [] });
    }

    let oosObs = 0;
    for (let i = warmupCut; i < n; i += 1) {
        const pt = points[i]!;
        const p0 = pt.price;
        if (!(p0 > 0)) continue;
        oosObs += 1;
        const b = buckets.get(pt.zone) ?? { count: 0, r3: [], r6: [], r12: [] };
        b.count += 1;
        if (i + H3 < n && points[i + H3]!.price > 0) {
            b.r3.push(((points[i + H3]!.price - p0) / p0) * 100);
        }
        if (i + H6 < n && points[i + H6]!.price > 0) {
            b.r6.push(((points[i + H6]!.price - p0) / p0) * 100);
        }
        if (i + H12 < n && points[i + H12]!.price > 0) {
            b.r12.push(((points[i + H12]!.price - p0) / p0) * 100);
        }
        buckets.set(pt.zone, b);
    }

    const meanOf = (arr: number[]): number | null =>
        arr.length > 0 ? arr.reduce((a, c) => a + c, 0) / arr.length : null;
    const winOf = (arr: number[]): number | null =>
        arr.length > 0 ? (arr.filter((v) => v > 0).length / arr.length) * 100 : null;

    return {
        oosObservations: oosObs,
        warmupBarsExcluded: warmupCut,
        zones: orderedZones.map((zone) => {
            const b = buckets.get(zone)!;
            return {
                zone,
                count: b.count,
                avg3mPct: meanOf(b.r3),
                avg6mPct: meanOf(b.r6),
                avg12mPct: meanOf(b.r12),
                win3mPct: winOf(b.r3),
                win6mPct: winOf(b.r6),
                win12mPct: winOf(b.r12),
            };
        }),
    };
}

/**
 * Linear O(N) strictly causal backtest series using HMA(55)/KAMA inflection, causal log-volatility Z,
 * Wilder RSI Fisher Transform, Donchian(55), point-in-time SEC filings (filedMs <= barTime),
 * and pre-warmed 500-bin expanding quantile histogram (zero future leakage / zero repainting).
 */
function computeBacktestSeries(
    bars: readonly OHLCV[],
    windowDays = 2520,
    pointInTimeFilings?: readonly PointInTimeFilingEntry[],
): {
    backtestPoints: LtpiBacktestPoint[];
    backtestStats: LtpiBacktestStats;
} {
    const emptyForward = evaluateZoneForwardReturns([], ['buy', 'accumulate', 'trim', 'sell']);
    if (bars.length < 15) {
        return {
            backtestPoints: [],
            backtestStats: {
                observations: 0,
                buyZoneDays: 0,
                sellZoneDays: 0,
                avgFwd20dInBuyPct: null,
                avgFwd20dInSellPct: null,
                buyZoneWinRatePct: null,
                lowRiskPeakTime: null,
                highRiskPeakTime: null,
                forwardReport: emptyForward,
            },
        };
    }

    const n = bars.length;
    const closes = new Float64Array(n);
    const logCloses = new Float64Array(n);
    const prefixLog = new Float64Array(n + 1);
    const prefixLogSq = new Float64Array(n + 1);

    for (let i = 0; i < n; i += 1) {
        const c = bars[i]!.close;
        const lc = Math.log(Math.max(1e-6, c));
        closes[i] = c;
        logCloses[i] = lc;
        prefixLog[i + 1] = prefixLog[i]! + lc;
        prefixLogSq[i + 1] = prefixLogSq[i]! + lc * lc;
    }

    const wilderRsi = computeWilderRsiSeries(closes, 14);
    const hma = computeHmaSeries(closes, Math.min(55, Math.max(9, n - 2)));
    const kama = computeKamaSeries(closes, 10, 2, 30);
    const ewmaVol = computeEwmaVolSeries(closes, 0.9);
    const vamSeries = computeVamSeries(closes, ewmaVol);

    // Pre-sort historical filings ascending by filedMs so bar t ONLY ever sees filings with filedMs <= barTime
    const pitFilings = [...(pointInTimeFilings ?? [])]
        .filter((f) => Number.isFinite(f.filedMs))
        .sort((a, b) => a.filedMs - b.filedMs);
    let pitCursor = -1;

    // O(N) sliding deque min/max for Donchian(55)
    const donWin = Math.min(55, n);
    const donHi = new Float64Array(n);
    const donLo = new Float64Array(n);
    const hiDeque: number[] = [];
    const loDeque: number[] = [];
    for (let i = 0; i < n; i += 1) {
        while (hiDeque.length > 0 && bars[hiDeque[hiDeque.length - 1]!]!.high <= bars[i]!.high) hiDeque.pop();
        hiDeque.push(i);
        if (hiDeque[0]! <= i - donWin) hiDeque.shift();
        donHi[i] = bars[hiDeque[0]!]!.high;

        while (loDeque.length > 0 && bars[loDeque[loDeque.length - 1]!]!.low >= bars[i]!.low) loDeque.pop();
        loDeque.push(i);
        if (loDeque[0]! <= i - donWin) loDeque.shift();
        donLo[i] = bars[loDeque[0]!]!.low;
    }

    const windowStart = Math.max(0, n - windowDays);
    // Compute causal raw risk over ALL bars [0..n-1] so quantile histogram pre-warms strictly causally before windowStart
    const allRawRisk = new Float64Array(n);
    for (let idx = 0; idx < n; idx += 1) {
        const cur = closes[idx]!;
        const barTimeMs = bars[idx]!.time < 1e12 ? bars[idx]!.time * 1000 : bars[idx]!.time;
        while (pitCursor + 1 < pitFilings.length && pitFilings[pitCursor + 1]!.filedMs <= barTimeMs) {
            pitCursor += 1;
        }
        const activeFiling = pitCursor >= 0 ? pitFilings[pitCursor]! : null;

        const smaStart = Math.max(0, idx - 199);
        const smaLen = idx - smaStart + 1;
        const meanLog = (prefixLog[idx + 1]! - prefixLog[smaStart]!) / smaLen;
        const meanLogSq = (prefixLogSq[idx + 1]! - prefixLogSq[smaStart]!) / smaLen;
        const variance = Math.max(0, meanLogSq - meanLog * meanLog);
        const sd = Math.max(0.035, Math.sqrt(variance));
        const priceZ = clamp((logCloses[idx]! - meanLog) / sd, -3, 3);

        // Strictly causal spread vs HMA(55) + KAMA(10)
        const adaptiveRef = (hma[idx]! + kama[idx]!) * 0.5;
        const adaptiveSpread = Math.log(cur / Math.max(1e-6, adaptiveRef));
        const adaptiveZ = clamp(adaptiveSpread / Math.max(0.025, sd * 0.55), -2.5, 2.5);

        const dSpan = donHi[idx]! - donLo[idx]!;
        const dPos = dSpan > 1e-9 ? clamp((cur - donLo[idx]!) / dSpan, 0, 1) : 0.5;
        const donZ = clamp((dPos - 0.5) * 3.0, -2.2, 2.2);

        const rNorm = clamp((wilderRsi[idx]! - 50) / 50, -0.96, 0.96);
        const fisherRsiZ = clamp(0.5 * Math.log((1 + rNorm) / (1 - rNorm)) * 1.45, -2.5, 2.5);

        const vamZAtBar = clamp(vamSeries[idx] ?? 0, -2.5, 2.5);

        // Causal point-in-time earnings yield risk tilt only when filing was ALREADY public on barTimeMs
        let pitFundRiskZ = 0;
        if (activeFiling?.eps != null && activeFiling.eps > 0 && cur > 0) {
            const pitEyPct = (activeFiling.eps / cur) * 100;
            // Lower earnings yield (<3.5%) => higher valuation risk (+risk), higher EY => lower risk (-risk)
            pitFundRiskZ = clamp((3.5 - pitEyPct) / 2.2, -1.5, 1.5);
        }

        const priceRisk = priceZ * 0.32 + adaptiveZ * 0.24 + vamZAtBar * 0.16 + fisherRsiZ * 0.16 + donZ * 0.12;
        allRawRisk[idx] = clamp(activeFiling?.eps != null ? priceRisk * 0.88 + pitFundRiskZ * 0.12 : priceRisk, -2.8, 2.8);
    }

    // Ehlers 2-Pole Causal SuperSmoother (period = 28, in 20–50d smooth band): IIR causal filter with ZERO future data
    const allSmoothRisk = applySuperSmoother(allRawRisk, 28);

    // 500-bin fixed histogram pre-warmed strictly causally across [0 .. windowStart - 1]
    const BINS = 500;
    const hist = new Int32Array(BINS);
    let histCount = 0;
    const binOf = (rz: number) => clamp(Math.floor(((rz + 2.8) / 5.6) * (BINS - 1)), 0, BINS - 1);
    for (let i = 0; i < windowStart; i += 1) {
        const b = binOf(clamp(allSmoothRisk[i]!, -2.8, 2.8));
        hist[b] = (hist[b] ?? 0) + 1;
        histCount += 1;
    }

    const backtestPoints: LtpiBacktestPoint[] = [];
    let prevZone: LtpiBacktestPoint['zone'] | null = null;

    for (let idx = windowStart; idx < n; idx += 1) {
        const cur = closes[idx]!;
        const riskZ = clamp(allSmoothRisk[idx]!, -2.8, 2.8);

        const bin = binOf(riskZ);
        hist[bin] = (hist[bin] ?? 0) + 1;
        histCount += 1;
        let below = 0;
        for (let b = 0; b <= bin; b += 1) below += hist[b]!;
        const expPct = (below / histCount) * 100;
        const levelPct = clamp(((riskZ + 2.2) / 4.4) * 100, 1, 99);
        const riskPct = histCount >= 25 ? clamp(levelPct * 0.65 + expPct * 0.35, 1, 99) : levelPct;
        const ltpiAtPoint = clamp(-Math.tanh(riskZ / 1.25), -1, 1);

        let zone: LtpiBacktestPoint['zone'];
        if (prevZone === 'buy') {
            zone = riskPct <= 26.8 ? 'buy' : riskPct <= 50 ? 'accumulate' : riskPct <= 75 ? 'trim' : 'sell';
        } else if (prevZone === 'sell') {
            zone = riskPct >= 73.2 ? 'sell' : riskPct >= 50 ? 'trim' : riskPct >= 25 ? 'accumulate' : 'buy';
        } else {
            zone = riskPct <= 25 ? 'buy' : riskPct <= 50 ? 'accumulate' : riskPct <= 75 ? 'trim' : 'sell';
        }
        prevZone = zone;

        backtestPoints.push({
            time: bars[idx]!.time,
            price: cur,
            riskZ,
            riskPct,
            ltpiAtPoint,
            zone,
        });
    }

    let buyZoneDays = 0;
    let sellZoneDays = 0;
    const buyFwd: number[] = [];
    const sellFwd: number[] = [];
    let buyWins = 0;
    let minRisk = Infinity;
    let maxRisk = -Infinity;
    let lowRiskPeakTime: number | null = null;
    let highRiskPeakTime: number | null = null;

    for (let i = 0; i < backtestPoints.length; i += 1) {
        const pt = backtestPoints[i]!;
        if (pt.zone === 'buy') buyZoneDays += 1;
        if (pt.zone === 'sell') sellZoneDays += 1;
        if (pt.riskPct < minRisk) {
            minRisk = pt.riskPct;
            lowRiskPeakTime = pt.time;
        }
        if (pt.riskPct > maxRisk) {
            maxRisk = pt.riskPct;
            highRiskPeakTime = pt.time;
        }
        if (i + 20 < backtestPoints.length) {
            const fwdPct = ((backtestPoints[i + 20]!.price - pt.price) / pt.price) * 100;
            if (pt.zone === 'buy' || pt.zone === 'accumulate') {
                buyFwd.push(fwdPct);
                if (fwdPct > 0) buyWins += 1;
            } else if (pt.zone === 'sell') {
                sellFwd.push(fwdPct);
            }
        }
    }

    const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    const forwardReport = evaluateZoneForwardReturns(backtestPoints, ['buy', 'accumulate', 'trim', 'sell']);

    return {
        backtestPoints,
        backtestStats: {
            observations: backtestPoints.length,
            buyZoneDays,
            sellZoneDays,
            avgFwd20dInBuyPct: avg(buyFwd),
            avgFwd20dInSellPct: avg(sellFwd),
            buyZoneWinRatePct: buyFwd.length > 0 ? (buyWins / buyFwd.length) * 100 : null,
            lowRiskPeakTime,
            highRiskPeakTime,
            forwardReport,
        },
    };
}

function meanTail(arr: readonly number[], len: number): number {
    const start = Math.max(0, arr.length - len);
    let s = 0;
    for (let i = start; i < arr.length; i += 1) s += arr[i]!;
    return s / Math.max(1, arr.length - start);
}

function computeWmaSeries(src: ArrayLike<number>, period: number): Float64Array {
    const n = src.length;
    const out = new Float64Array(n);
    const p = Math.max(1, Math.floor(period));
    const denom = (p * (p + 1)) / 2;
    for (let i = 0; i < n; i += 1) {
        let weighted = 0;
        let wSum = 0;
        const win = Math.min(p, i + 1);
        for (let k = 0; k < win; k += 1) {
            const w = win - k;
            weighted += src[i - k]! * w;
            wSum += w;
        }
        out[i] = weighted / (win === p ? denom : Math.max(1, wSum));
    }
    return out;
}

function computeHmaSeries(closes: ArrayLike<number>, period: number): Float64Array {
    const n = closes.length;
    const half = Math.max(2, Math.floor(period / 2));
    const full = Math.max(4, Math.floor(period));
    const sqrtP = Math.max(2, Math.round(Math.sqrt(full)));
    const wmaHalf = computeWmaSeries(closes, half);
    const wmaFull = computeWmaSeries(closes, full);
    const raw = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
        raw[i] = 2 * wmaHalf[i]! - wmaFull[i]!;
    }
    return computeWmaSeries(raw, sqrtP);
}

function computeKamaSeries(closes: ArrayLike<number>, erPeriod = 10, fastPeriod = 2, slowPeriod = 30): Float64Array {
    const n = closes.length;
    const out = new Float64Array(n);
    if (n === 0) return out;
    const fastSc = 2 / (fastPeriod + 1);
    const slowSc = 2 / (slowPeriod + 1);
    out[0] = closes[0]!;
    let rollingVol = 0;
    for (let i = 1; i < n; i += 1) {
        rollingVol += Math.abs(closes[i]! - closes[i - 1]!);
        if (i > erPeriod) {
            rollingVol -= Math.abs(closes[i - erPeriod]! - closes[i - erPeriod - 1]!);
        }
        const netChange = Math.abs(closes[i]! - closes[Math.max(0, i - erPeriod)]!);
        const er = rollingVol > 1e-9 ? clamp(netChange / rollingVol, 0, 1) : 0.5;
        const sc = Math.pow(er * (fastSc - slowSc) + slowSc, 2);
        out[i] = out[i - 1]! + sc * (closes[i]! - out[i - 1]!);
    }
    return out;
}

function computeWilderRsiSeries(closes: ArrayLike<number>, period = 14): Float64Array {
    const n = closes.length;
    const out = new Float64Array(n);
    out.fill(50);
    if (n < 3) return out;
    let avgG = 0;
    let avgL = 0;
    const initLen = Math.min(period, n - 1);
    for (let i = 1; i <= initLen; i += 1) {
        const diff = closes[i]! - closes[i - 1]!;
        if (diff > 0) avgG += diff;
        else avgL += -diff;
    }
    avgG /= initLen;
    avgL /= initLen;
    for (let i = 1; i < n; i += 1) {
        if (i > initLen) {
            const diff = closes[i]! - closes[i - 1]!;
            const g = diff > 0 ? diff : 0;
            const l = diff < 0 ? -diff : 0;
            avgG = (avgG * (period - 1) + g) / period;
            avgL = (avgL * (period - 1) + l) / period;
        }
        if (avgL <= 1e-9) {
            out[i] = avgG > 0 ? 90 : 50;
        } else {
            const rs = avgG / avgL;
            out[i] = 100 - 100 / (1 + rs);
        }
    }
    return out;
}

function computeDonchianPosition(bars: readonly OHLCV[], len: number): number {
    if (bars.length === 0) return 0.5;
    const start = Math.max(0, bars.length - len);
    let hi = -Infinity;
    let lo = Infinity;
    for (let i = start; i < bars.length; i += 1) {
        const b = bars[i]!;
        if (b.high > hi) hi = b.high;
        if (b.low < lo) lo = b.low;
    }
    const last = bars[bars.length - 1]!.close;
    const span = hi - lo;
    return span > 1e-9 ? clamp((last - lo) / span, 0, 1) : 0.5;
}

function computeKaufmanEr(closes: readonly number[], len: number): number {
    if (closes.length <= 2 || len <= 1) return 0.5;
    const start = Math.max(0, closes.length - 1 - len);
    const netChange = Math.abs(closes[closes.length - 1]! - closes[start]!);
    let sumStep = 0;
    for (let i = start + 1; i < closes.length; i += 1) {
        sumStep += Math.abs(closes[i]! - closes[i - 1]!);
    }
    return sumStep > 1e-9 ? clamp(netChange / sumStep, 0, 1) : 0.5;
}

function computeAdxDirectional(bars: readonly OHLCV[], period = 14): { adx: number; diSpread: number } {
    if (bars.length < period * 2) return { adx: 20, diSpread: 0 };
    const start = Math.max(1, bars.length - 120);
    let smoothPdm = 0;
    let smoothMdm = 0;
    let smoothTr = 0;
    let adx = 20;
    let adxSeed = 0;
    let dxCount = 0;
    let lastPdi = 0;
    let lastMdi = 0;

    for (let i = start; i < bars.length; i += 1) {
        const cur = bars[i]!;
        const prev = bars[i - 1]!;
        const upMove = cur.high - prev.high;
        const downMove = prev.low - cur.low;
        const pdm = upMove > downMove && upMove > 0 ? upMove : 0;
        const mdm = downMove > upMove && downMove > 0 ? downMove : 0;
        const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close));
        const step = i - start;

        if (step < period) {
            smoothPdm += pdm;
            smoothMdm += mdm;
            smoothTr += tr;
            continue;
        }
        if (step === period) {
            smoothPdm += pdm;
            smoothMdm += mdm;
            smoothTr += tr;
        } else {
            smoothPdm = smoothPdm - smoothPdm / period + pdm;
            smoothMdm = smoothMdm - smoothMdm / period + mdm;
            smoothTr = smoothTr - smoothTr / period + tr;
        }
        if (smoothTr <= 1e-9) continue;
        lastPdi = (smoothPdm / smoothTr) * 100;
        lastMdi = (smoothMdm / smoothTr) * 100;
        const sumDi = lastPdi + lastMdi;
        const dx = sumDi > 1e-9 ? (Math.abs(lastPdi - lastMdi) / sumDi) * 100 : 0;
        dxCount += 1;
        if (dxCount < period) {
            adxSeed += dx;
        } else if (dxCount === period) {
            adx = (adxSeed + dx) / period;
        } else {
            adx = (adx * (period - 1) + dx) / period;
        }
    }
    return { adx: clamp(adx, 5, 70), diSpread: lastPdi - lastMdi };
}

function computeChoppiness(bars: readonly OHLCV[], period = 14): number {
    const start = Math.max(1, bars.length - period);
    const n = bars.length - start;
    if (n < 4) return 50;
    let atrSum = 0;
    let hiMax = -Infinity;
    let loMin = Infinity;
    for (let i = start; i < bars.length; i += 1) {
        const cur = bars[i]!;
        const prev = bars[i - 1]!;
        atrSum += Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close));
        if (cur.high > hiMax) hiMax = cur.high;
        if (cur.low < loMin) loMin = cur.low;
    }
    const span = hiMax - loMin;
    if (span <= 1e-9 || atrSum <= 1e-9) return 50;
    return clamp((100 * Math.log10(atrSum / span)) / Math.log10(n), 20, 80);
}

function computeRealizedVol(closes: readonly number[], len: number): number {
    const start = Math.max(1, closes.length - len);
    const count = closes.length - start;
    if (count < 2) return 20;
    let sum = 0;
    let sumSq = 0;
    for (let i = start; i < closes.length; i += 1) {
        const r = Math.log(Math.max(1e-6, closes[i]!) / Math.max(1e-6, closes[i - 1]!));
        sum += r;
        sumSq += r * r;
    }
    const mean = sum / count;
    const v = Math.max(0, (sumSq - count * mean * mean) / Math.max(1, count - 1));
    return Math.sqrt(v * 252) * 100;
}

function computeAtrPct(bars: readonly OHLCV[], len: number): number {
    const start = Math.max(1, bars.length - len);
    const count = bars.length - start;
    if (count < 1) return 2;
    let trSum = 0;
    for (let i = start; i < bars.length; i += 1) {
        const cur = bars[i]!;
        const prev = bars[i - 1]!;
        trSum += Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close));
    }
    const atr = trSum / count;
    const lastClose = bars[bars.length - 1]!.close;
    return lastClose > 0 ? (atr / lastClose) * 100 : 2;
}

function computeBbKeltnerRatio(bars: readonly OHLCV[], len = 20): number {
    const start = Math.max(1, bars.length - len);
    const count = bars.length - start;
    if (count < 5) return 1.1;
    let sumC = 0;
    let sumCSq = 0;
    let trSum = 0;
    for (let i = start; i < bars.length; i += 1) {
        const c = bars[i]!.close;
        const prev = bars[i - 1]!.close;
        sumC += c;
        sumCSq += c * c;
        trSum += Math.max(bars[i]!.high - bars[i]!.low, Math.abs(bars[i]!.high - prev), Math.abs(bars[i]!.low - prev));
    }
    const meanC = sumC / count;
    const stdC = Math.sqrt(Math.max(0, sumCSq / count - meanC * meanC));
    const atr = trSum / count;
    if (atr <= 1e-9) return 1.1;
    return clamp((stdC * 2) / (atr * 1.5), 0.35, 2.5);
}

function computeTailAsymmetryZ(closes: readonly number[], len = 90): number {
    const start = Math.max(1, closes.length - len);
    if (closes.length - start < 10) return 0;
    let upSq = 0;
    let dnSq = 0;
    let nUp = 0;
    let nDn = 0;
    for (let i = start; i < closes.length; i += 1) {
        const r = (closes[i]! - closes[i - 1]!) / Math.max(1e-6, closes[i - 1]!);
        if (r >= 0) {
            upSq += r * r;
            nUp += 1;
        } else {
            dnSq += r * r;
            nDn += 1;
        }
    }
    const rmsUp = Math.sqrt(upSq / Math.max(1, nUp));
    const rmsDn = Math.sqrt(dnSq / Math.max(1, nDn));
    const ratio = rmsDn > 1e-9 ? rmsUp / rmsDn : 1.0;
    return clamp((ratio - 1.0) * 2.2, -2.5, 2.5);
}

function computeChaikinMoneyFlow(bars: readonly OHLCV[], len = 20): number {
    const start = Math.max(0, bars.length - len);
    let mfvSum = 0;
    let volSum = 0;
    for (let i = start; i < bars.length; i += 1) {
        const b = bars[i]!;
        const v = Math.max(1, b.volume || 1);
        const span = b.high - b.low;
        const mfm = span > 1e-9 ? ((b.close - b.low) - (b.high - b.close)) / span : 0;
        mfvSum += mfm * v;
        volSum += v;
    }
    return volSum > 0 ? clamp(mfvSum / volSum, -1, 1) : 0;
}

function computeObvSlopeZ(bars: readonly OHLCV[]): number {
    if (bars.length < 22) return 0;
    const start = Math.max(1, bars.length - 65);
    const obvVals: number[] = [0];
    for (let i = start; i < bars.length; i += 1) {
        const v = Math.max(1, bars[i]!.volume || 1);
        const dir = bars[i]!.close > bars[i - 1]!.close ? 1 : bars[i]!.close < bars[i - 1]!.close ? -1 : 0;
        obvVals.push(obvVals[obvVals.length - 1]! + dir * v);
    }
    const obv20 = meanTail(obvVals, Math.min(20, obvVals.length));
    const obv60 = meanTail(obvVals, obvVals.length);
    let volMean = 0;
    for (let i = start; i < bars.length; i += 1) volMean += Math.max(1, bars[i]!.volume || 1);
    volMean /= Math.max(1, bars.length - start);
    const norm = Math.max(1, volMean * 8);
    return clamp((obv20 - obv60) / norm, -2.5, 2.5);
}

export interface WallStreetAnalysisInput {
    ticker: string;
    currentPrice: number;
    eps?: number | null;
    bookValuePerShare?: number | null;
    freeCashFlow?: number | null;
    operatingIncome?: number | null;
    shares?: number | null;
    marketCap?: number | null;
    netDebt?: number | null;
    buybacks?: number | null;
    priceToBook?: number | null;
    revGrowthPct?: number | null;
    analystGrowthPct?: number | null;
    epsCagr3yPct?: number | null;
    dividendYieldPct?: number | null;
    roicPct?: number | null;
    treasury10yPct?: number | null;
    vixLevel?: number | null;
    bars: readonly OHLCV[];
    valuation?: ValuationModelResult | null;
    dcf?: DcfAnalysisResult | null;
    ai?: GeminiQuantSnapshot | null;
    pointInTimeFilings?: readonly PointInTimeFilingEntry[];
    dgs10History?: readonly PointInTimeTreasuryEntry[];
}

export interface WallStreetModelRow {
    method: string;
    intrinsicPrice: number | null;
    spreadPct: number | null;
    score0To100: number;
    weight: number;
    verdict: 'High Value (Cheaper)' | 'Fair Value' | 'Low Value (Costly)' | 'Quality / Pricey' | 'Excluded (Buybacks)';
    formulaNote: string;
}

/**
 * Largest-remainder integer allocation so displayed weights always sum strictly to 100%.
 */
export function allocateRoundedPercentages(weights: readonly number[]): number[] {
    const total = weights.reduce((acc, w) => acc + (w > 0 ? w : 0), 0);
    if (total <= 0) return weights.map(() => 0);
    const exact = weights.map((w) => (w > 0 ? (w / total) * 100 : 0));
    const floors = exact.map((e) => Math.floor(e));
    let remainder = 100 - floors.reduce((a, b) => a + b, 0);
    const rankedIdx = exact
        .map((e, i) => ({ idx: i, frac: e - floors[i]!, weight: weights[i]! }))
        .filter((r) => r.weight > 0)
        .sort((a, b) => b.frac - a.frac || b.weight - a.weight);
    for (let k = 0; k < rankedIdx.length && remainder > 0; k += 1) {
        floors[rankedIdx[k]!.idx]! += 1;
        remainder -= 1;
    }
    return floors;
}

export interface WsaHistoryPoint {
    time: number;
    price: number;
    /** 0..100 Causal Vol-Adjusted Value Score: HIGH VALUE (60-100 Green) = Cheaper / Bargain, LOW VALUE (0-40 Red) = Costly / Rich. */
    valueScore: number;
    /** Instantaneous annualized EWMA realized volatility (%) at this historical point. */
    annVolPct: number;
    zone: 'high-value' | 'fair-value' | 'low-value';
}

export interface WallStreetAnalysisResult {
    ticker: string;
    /** Weighted 0..100 Vol-Adjusted Value Score where 100 = Deepest Bargain (High Value) and 0 = Most Costly (Low Value). */
    overallValueScore: number;
    /** Explicit Volatility-Adjusted Value Score normalized by realized EWMA vol. */
    volAdjustedValueScore: number;
    /** Growth rate (%) fed consistently into Graham Formula, Lynch GARP, and DCF. */
    growthPctUsed: number;
    growthSource: string;
    buybackHeavyAdjusted: boolean;
    /** Current annualized EWMA volatility (%). */
    ewmaVolPct: number;
    /** Short-horizon EWMA vol divided by long-horizon realized vol. */
    volRatio: number;
    volRegimeLabel: 'Low Vol Compression' | 'Normal Vol' | 'Elevated Volatility' | 'Panic Vol Spike';
    vamZ: number;
    valueVerdict: 'High Value (Cheaper)' | 'Fair Value' | 'Low Value (Costly)';
    grahamFormulaValue: number | null;
    grahamNumberValue: number | null;
    peterLynchFairValue: number | null;
    lynchPeg: number | null;
    greenblattEarningsYieldPct: number | null;
    greenblattCombinedPct: number | null;
    equityRiskPremiumPct: number | null;
    fcfYieldPct: number | null;
    consensusTargetPrice: number | null;
    models: WallStreetModelRow[];
    historyPoints: WsaHistoryPoint[];
    forwardReport: ForwardReturnReport;
    thesis: string;
}

/**
 * Compute institutional Volatility-Adjusted Wall Street Analysis (WSA) where HIGH VALUE (score 60-100) indicates the
 * stock is CHEAPER/discounted and LOW VALUE (score 0-40) indicates the stock is COSTLY/extended.
 * Uses Analyst Consensus / Trailing 3Y EPS CAGR, down-weights/drops Graham Number on buyback-heavy firms,
 * matches Lynch PEG strictly to the active EPS & growth inputs, unifies ERP with LTPI, and generates zero-lookahead 5Y history.
 */
export function computeWallStreetAnalysis(input: WallStreetAnalysisInput): WallStreetAnalysisResult {
    const price = input.currentPrice;
    const ai = input.ai;
    const eps = input.eps != null && Number.isFinite(input.eps) && input.eps > 0 ? input.eps : null;
    const bvps = input.bookValuePerShare != null && Number.isFinite(input.bookValuePerShare) && input.bookValuePerShare > 0 ? input.bookValuePerShare : null;
    const y10 = clamp(input.treasury10yPct ?? 4.25, 1.5, 8.5);
    const aaaYield = y10 + 0.85;

    const analystG = input.analystGrowthPct != null && Number.isFinite(input.analystGrowthPct) ? input.analystGrowthPct : null;
    const epsCagrG = input.epsCagr3yPct != null && Number.isFinite(input.epsCagr3yPct) ? input.epsCagr3yPct : null;
    const aiG = ai?.fcfCagr5yPct ?? ai?.impliedGrowthPct ?? null;
    const revG = input.revGrowthPct != null && Number.isFinite(input.revGrowthPct) ? input.revGrowthPct : null;

    let rawGrowthPct: number;
    let growthSource: string;
    if (analystG != null && epsCagrG != null) {
        rawGrowthPct = analystG * 0.6 + epsCagrG * 0.4;
        growthSource = 'Analyst Consensus + 3Y EPS CAGR';
    } else if (analystG != null) {
        rawGrowthPct = analystG;
        growthSource = 'Analyst Consensus EPS Growth';
    } else if (epsCagrG != null) {
        rawGrowthPct = epsCagrG;
        growthSource = 'Trailing 3Y Diluted EPS CAGR';
    } else if (aiG != null && Number.isFinite(aiG) && aiG >= 2.5) {
        rawGrowthPct = aiG;
        growthSource = 'Gemini FCF/EPS Growth';
    } else if (revG != null && revG >= 2.0) {
        rawGrowthPct = revG;
        growthSource = 'Revenue Growth YoY';
    } else if (aiG != null && Number.isFinite(aiG)) {
        rawGrowthPct = aiG;
        growthSource = 'Gemini Forward Estimate';
    } else {
        rawGrowthPct = 10;
        growthSource = 'Baseline Neutral';
    }
    const growthPct = clamp(rawGrowthPct, 2.0, 28.0);

    const sortedBars = [...input.bars]
        .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close) && b.close > 0)
        .sort((a, b) => a.time - b.time);
    const sortedCloses = sortedBars.map((b) => b.close);
    const ewmaVol = computeEwmaVolSeries(sortedCloses, 0.9);
    const ewmaDailyNow = ewmaVol.length > 0 ? ewmaVol[ewmaVol.length - 1]! : 0.015;
    const ewmaVolPct = sortedCloses.length >= 10 ? clamp(ewmaDailyNow * Math.sqrt(252) * 100, 6, 120) : 24;
    const longVolPct = sortedCloses.length >= 20 ? clamp(computeRealizedVol(sortedCloses, Math.min(252, sortedCloses.length)), 8, 120) : ewmaVolPct;
    const volRatio = longVolPct > 0 ? clamp(ewmaVolPct / longVolPct, 0.4, 2.6) : 1.0;
    const vamZ =
        ewmaVol.length >= 20 ? clamp(computeVamSeries(sortedCloses, ewmaVol)[sortedCloses.length - 1] ?? 0, -3, 3) : 0;

    // Classify calm vs elevated strictly from this equity's own EWMA vol ratio & realized volatility (never falsely mark calm 0.73x/18.2% stock vol as Elevated)
    const volRegimeLabel: WallStreetAnalysisResult['volRegimeLabel'] =
        volRatio >= 1.38 || ewmaVolPct >= 55
            ? 'Panic Vol Spike'
            : volRatio >= 1.15 || ewmaVolPct >= 38
              ? 'Elevated Volatility'
              : volRatio <= 0.85 && ewmaVolPct < 30
                ? 'Low Vol Compression'
                : 'Normal Vol';

    // Higher-volatility equities require a wider margin of safety (volScale > 1.0 demands bigger % discount)
    const volScale = clamp(ewmaVolPct / 22, 0.75, 2.1);

    // Detect capital-light / buyback-heavy firms whose share repurchases artificially compress Book Value/Share
    const roic = input.roicPct ?? ai?.roicPct ?? null;
    const buybackYieldPct =
        input.buybacks != null && input.marketCap && input.marketCap > 0
            ? (Math.abs(input.buybacks) / input.marketCap) * 100
            : 0;
    const effectivePToB =
        input.priceToBook != null && Number.isFinite(input.priceToBook) && input.priceToBook > 0
            ? input.priceToBook
            : bvps != null && price > 0
              ? price / bvps
              : null;
    const buybackHeavyAdjusted =
        buybackYieldPct >= 1.2 ||
        (buybackYieldPct >= 0.6 && (effectivePToB ?? 0) >= 8) ||
        ((effectivePToB ?? 0) >= 12 && (roic ?? 0) >= 25);

    // 1) Benjamin Graham Revised Intrinsic Value: V = (EPS * (8.5 + 2*g) * 4.4) / Y_AAA
    const grahamFormulaValue =
        eps != null
            ? (eps * (8.5 + 2 * Math.min(20, growthPct)) * 4.4) / aaaYield
            : ai?.grahamValue && ai.grahamValue > 0
              ? ai.grahamValue
              : null;

    // 2) Benjamin Graham Number: sqrt(22.5 * EPS * BVPS) — down-weighted to 0 when buybacks shrink book value
    const grahamNumberValue = eps != null && bvps != null ? Math.sqrt(22.5 * eps * bvps) : null;
    const grahamNumberWeight = grahamNumberValue == null ? 0 : buybackHeavyAdjusted ? 0 : buybackYieldPct >= 0.6 ? 0.25 : 0.75;

    // 3) Peter Lynch Fair Value (GARP: PEG = 1.0 => Fair P/E = g + divYield%), strictly reconciled with EPS & growthPct
    const divPct = clamp(input.dividendYieldPct ?? 0, 0, 8);
    const peNow = eps != null && price > 0 ? price / eps : null;
    const lynchFairMultiple = clamp(growthPct + divPct, 6, 42);
    const peterLynchFairValue =
        eps != null
            ? eps * lynchFairMultiple
            : ai?.lynchFairValue && ai.lynchFairValue > 0
              ? ai.lynchFairValue
              : null;
    const lynchPeg =
        peNow != null && lynchFairMultiple > 0
            ? peNow / lynchFairMultiple
            : ai?.pegRatio ?? null;
    const lynchWeight = buybackHeavyAdjusted && growthPct < 14 ? 0.55 : growthPct < 8 ? 0.55 : 0.9;

    // 4) Joel Greenblatt Magic Formula (Earnings Yield = EBIT / EV, + ROIC)
    const ev =
        input.marketCap && input.marketCap > 0
            ? input.marketCap + (input.netDebt ?? 0)
            : null;
    const greenblattEarningsYieldPct =
        input.operatingIncome && input.operatingIncome > 0 && ev && ev > 0
            ? (input.operatingIncome / ev) * 100
            : null;
    const greenblattCombinedPct =
        greenblattEarningsYieldPct != null && roic != null
            ? greenblattEarningsYieldPct + roic
            : greenblattEarningsYieldPct ?? roic;

    // 5) Unified Equity Risk Premium: Earnings Yield (or FCF Yield fallback) − Nominal 10Y Treasury Yield
    const earningsYieldPct = peNow && peNow > 0 ? (1 / peNow) * 100 : null;
    const fcfYieldPct =
        ai?.fcfYieldPct ??
        (input.freeCashFlow != null && input.marketCap && input.marketCap > 0
            ? (input.freeCashFlow / input.marketCap) * 100
            : null);
    const equityRiskPremiumPct = computeEquityRiskPremiumPct({
        earningsYieldPct,
        fcfYieldPct,
        peRatio: peNow,
        treasury10yPct: y10,
    });
    const vixAdd = volRatio >= 0.95 && input.vixLevel != null ? Math.max(0, input.vixLevel - 16) * 0.05 : 0;
    const demandedErp = 0.5 + (volScale - 1) * 1.1 + vixAdd;

    const upsideOf = (target: number | null): number | null =>
        target != null && price > 0 ? ((target - price) / price) * 100 : null;

    const scoreFromSpread = (spreadPct: number | null, neutralCenter = 0, scale = 45): number => {
        if (spreadPct == null || !Number.isFinite(spreadPct)) return 50;
        const effScale = scale * (0.7 + 0.3 * volScale);
        return clamp(50 + ((spreadPct - neutralCenter) / effScale) * 35, 4, 96);
    };

    const verdictOfScore = (s: number): 'High Value (Cheaper)' | 'Fair Value' | 'Low Value (Costly)' =>
        s >= 60 ? 'High Value (Cheaper)' : s <= 40 ? 'Low Value (Costly)' : 'Fair Value';

    const dcfBase = input.dcf?.dcfBase ?? ai?.dcfBase ?? ai?.fairValueMid ?? null;
    const trendFair = input.valuation?.modelFairValue ?? null;

    // 6) Volatility-Adjusted Hurdle Value (pure EWMA Cost-of-Equity adjustment on fundamental intrinsic anchors, ZERO momentum VAM duplication)
    const fairAnchors: Array<{ val: number; w: number }> = [];
    if (grahamFormulaValue != null && grahamFormulaValue > 0) fairAnchors.push({ val: grahamFormulaValue, w: 0.9 });
    if (peterLynchFairValue != null && peterLynchFairValue > 0) fairAnchors.push({ val: peterLynchFairValue, w: lynchWeight });
    if (dcfBase != null && dcfBase > 0) fairAnchors.push({ val: dcfBase, w: 1.35 });
    if (trendFair != null && trendFair > 0) fairAnchors.push({ val: trendFair, w: 0.4 });
    const rawAnchorWeightSum = fairAnchors.reduce((a, x) => a + x.w, 0);
    const rawMeanTarget = rawAnchorWeightSum > 0 ? fairAnchors.reduce((a, x) => a + x.val * x.w, 0) / rawAnchorWeightSum : null;
    const volHurdleDiscount = clamp(1 - (volScale - 1) * 0.14, 0.78, 1.06);
    const volAdjTarget = rawMeanTarget != null ? rawMeanTarget * volHurdleDiscount : null;
    const volAdjSpreadPct = upsideOf(volAdjTarget);
    // Score on the exact same scoreFromSpread curve so similar upside/downside gaps always produce consistent scores
    const volAdjustedValueScore = scoreFromSpread(volAdjSpreadPct);

    // 4b) Joel Greenblatt Magic Formula (Value-first EBIT/EV vs 10Y+1.5% hurdle, plus bounded ROIC quality bonus)
    let magicScore = 50;
    let magicVerdict: WallStreetModelRow['verdict'] = 'Fair Value';
    let magicNote = 'EBIT/EV — + ROIC —';
    if (greenblattEarningsYieldPct != null) {
        const hurdleYield = y10 + 1.5;
        const eyYieldScore = scoreFromSpread(greenblattEarningsYieldPct - hurdleYield, 0, 4.5);
        const roicBonus = roic != null ? clamp((roic - 15) * 0.22, -8, 14) : 0;
        const uncapped = clamp(eyYieldScore + roicBonus, 4, 96);
        const negativeSpreadVs10y = greenblattEarningsYieldPct < y10;
        // A pre-tax operating yield below risk-free 10Y Treasury is never "High Value (Cheaper)" even with high ROIC
        magicScore = negativeSpreadVs10y ? Math.min(48, uncapped) : uncapped;
        magicVerdict =
            negativeSpreadVs10y && roic != null && roic >= 25
                ? 'Quality / Pricey'
                : verdictOfScore(magicScore);
        magicNote = `EBIT/EV ${greenblattEarningsYieldPct.toFixed(2)}% (Yield Score ${eyYieldScore.toFixed(0)} vs ${hurdleYield.toFixed(2)}% hurdle) · ROIC ${roic != null ? `${roic.toFixed(1)}% (${roicBonus >= 0 ? '+' : ''}${roicBonus.toFixed(0)} quality)` : '—'}`;
    }

    const models: WallStreetModelRow[] = [
        {
            method: 'Benjamin Graham Intrinsic Formula',
            intrinsicPrice: grahamFormulaValue,
            spreadPct: upsideOf(grahamFormulaValue),
            score0To100: scoreFromSpread(upsideOf(grahamFormulaValue)),
            weight: grahamFormulaValue != null ? 0.9 : 0,
            verdict: verdictOfScore(scoreFromSpread(upsideOf(grahamFormulaValue))),
            formulaNote: `V = EPS(${eps != null ? `$${eps.toFixed(2)}` : '—'}) × (8.5 + 2×${Math.min(20, growthPct).toFixed(1)}% [${growthSource}]) × 4.4 / ${aaaYield.toFixed(2)}% AAA`,
        },
        {
            method: 'Benjamin Graham Defensive Number',
            intrinsicPrice: grahamNumberValue,
            spreadPct: upsideOf(grahamNumberValue),
            score0To100: scoreFromSpread(upsideOf(grahamNumberValue), -15, 55),
            weight: grahamNumberWeight,
            verdict: buybackHeavyAdjusted ? 'Excluded (Buybacks)' : verdictOfScore(scoreFromSpread(upsideOf(grahamNumberValue), -15, 55)),
            formulaNote: buybackHeavyAdjusted
                ? `Excluded (0% wt): Buyback-distorted book value (${buybackYieldPct.toFixed(1)}% buyback yield / ${effectivePToB?.toFixed(1) ?? '—'}x P/B)`
                : '√(22.5 × EPS × Book Value / Share)',
        },
        {
            method: 'Peter Lynch GARP Fair Value (PEG=1)',
            intrinsicPrice: peterLynchFairValue,
            spreadPct: upsideOf(peterLynchFairValue),
            score0To100: scoreFromSpread(upsideOf(peterLynchFairValue)),
            weight: peterLynchFairValue != null ? lynchWeight : 0,
            verdict: verdictOfScore(scoreFromSpread(upsideOf(peterLynchFairValue))),
            formulaNote: `Fair P/E = (${growthPct.toFixed(1)}% Growth + ${divPct.toFixed(1)}% Div) = ${lynchFairMultiple.toFixed(1)}x · PEG ${lynchPeg != null ? lynchPeg.toFixed(2) : '—'}x`,
        },
        {
            method: 'Joel Greenblatt Magic Formula',
            intrinsicPrice: null,
            spreadPct: greenblattCombinedPct,
            score0To100: magicScore,
            weight: greenblattEarningsYieldPct != null ? 1.0 : 0,
            verdict: magicVerdict,
            formulaNote: magicNote,
        },
        {
            method: 'Vol-Adjusted Equity Risk Premium (ERP)',
            intrinsicPrice: null,
            spreadPct: equityRiskPremiumPct,
            score0To100: scoreFromSpread(equityRiskPremiumPct, demandedErp, 4.5),
            weight: equityRiskPremiumPct != null ? 1.15 : 0,
            verdict: verdictOfScore(scoreFromSpread(equityRiskPremiumPct, demandedErp, 4.5)),
            formulaNote: `E/P − ${y10.toFixed(2)}% 10Y · Vol Hurdle ${demandedErp.toFixed(2)}% (${volRegimeLabel})`,
        },
        {
            method: '5Y Institutional DCF Intrinsic',
            intrinsicPrice: dcfBase,
            spreadPct: upsideOf(dcfBase),
            score0To100: scoreFromSpread(upsideOf(dcfBase)),
            weight: dcfBase != null ? 1.35 : 0,
            verdict: verdictOfScore(scoreFromSpread(upsideOf(dcfBase))),
            formulaNote: input.dcf ? `WACC ${input.dcf.waccPct.toFixed(1)}% · FCF CAGR ${input.dcf.fcfCagr5yPct.toFixed(1)}% · Term. ${input.dcf.terminalGrowthPct.toFixed(1)}%` : 'Discounted cash flow value',
        },
        {
            method: 'Statistical Log-Trend Cheapness',
            intrinsicPrice: trendFair,
            spreadPct: upsideOf(trendFair),
            score0To100: trendFair != null ? scoreFromSpread(upsideOf(trendFair)) : 50,
            weight: input.valuation ? 0.4 : 0,
            verdict: verdictOfScore(trendFair != null ? scoreFromSpread(upsideOf(trendFair)) : 50),
            formulaNote: input.valuation ? `Conservative 5Y OLS · Z = ${input.valuation.zScore.toFixed(2)}σ` : 'Price history trend fair value',
        },
        {
            method: 'Volatility-Adjusted Hurdle Value (EWMA Vol)',
            intrinsicPrice: volAdjTarget,
            spreadPct: volAdjSpreadPct,
            score0To100: volAdjustedValueScore,
            weight: volAdjTarget != null ? 0.45 : 0,
            verdict: verdictOfScore(volAdjustedValueScore),
            formulaNote: `EWMA Vol ${ewmaVolPct.toFixed(1)}% (${volRatio.toFixed(2)}x) · Vol Hurdle ×${volHurdleDiscount.toFixed(2)} (${volRegimeLabel})`,
        },
    ];

    const activeModels = models.filter((m) => m.weight > 0 && (m.intrinsicPrice != null || m.spreadPct != null));
    const activeW = activeModels.reduce((a, m) => a + m.weight, 0);
    const overallValueScore =
        activeW > 0
            ? activeModels.reduce((a, m) => a + m.score0To100 * m.weight, 0) / activeW
            : 50;
    const valueVerdict = verdictOfScore(overallValueScore);

    const targetModels = models.filter((m) => m.weight > 0 && m.intrinsicPrice != null && Number.isFinite(m.intrinsicPrice) && m.intrinsicPrice > 0);
    const targetW = targetModels.reduce((a, m) => a + m.weight, 0);
    const consensusTargetPrice =
        targetW > 0 ? targetModels.reduce((a, m) => a + m.intrinsicPrice! * m.weight, 0) / targetW : null;

    // Causal 10Y (up to 2,520 trading days) Point-in-Time Fundamental + Smoothed Cycle Value Oscillator:
    // ZERO future leakage; evaluates historical EPS_t, 3Y growth_t, and historical 10Y rate_t strictly as known on each date,
    // smoothed through a causal 32-day Ehlers SuperSmoother (20–50d band) so short-term price whips don't flicker zones.
    const { backtestPoints } = computeBacktestSeries(sortedBars, 2520, input.pointInTimeFilings);
    const rollingSlowVol = computeRollingRealizedVolSeries(sortedCloses, 60);
    const rollingLongVol = computeRollingRealizedVolSeries(sortedCloses, 252);
    const pitFilings = [...(input.pointInTimeFilings ?? [])]
        .filter((f) => Number.isFinite(f.filedMs))
        .sort((a, b) => a.filedMs - b.filedMs);
    const pitRates = [...(input.dgs10History ?? [])]
        .filter((r) => Number.isFinite(r.dateMs) && Number.isFinite(r.ratePct) && r.ratePct > 0.2)
        .sort((a, b) => a.dateMs - b.dateMs);
    let pitIdx = -1;
    let rateIdx = -1;
    const btOffset = sortedBars.length - backtestPoints.length;

    const rawWsaVals = new Float64Array(backtestPoints.length);
    const pitAnnVols = new Float64Array(backtestPoints.length);

    const scoreAtVol = (spreadPct: number | null, effVolScale: number, neutralCenter = 0, scale = 45): number => {
        if (spreadPct == null || !Number.isFinite(spreadPct)) return 50;
        const effScale = scale * (0.7 + 0.3 * effVolScale);
        return clamp(50 + ((spreadPct - neutralCenter) / effScale) * 35, 4, 96);
    };

    for (let idx = 0; idx < backtestPoints.length; idx += 1) {
        const pt = backtestPoints[idx]!;
        const barIdx = btOffset + idx;
        const barTimeMs = pt.time < 1e12 ? pt.time * 1000 : pt.time;
        while (pitIdx + 1 < pitFilings.length && pitFilings[pitIdx + 1]!.filedMs <= barTimeMs) {
            pitIdx += 1;
        }
        while (rateIdx + 1 < pitRates.length && pitRates[rateIdx + 1]!.dateMs <= barTimeMs) {
            rateIdx += 1;
        }
        const activeFiling = pitIdx >= 0 ? pitFilings[pitIdx]! : null;
        const y10AtBar = rateIdx >= 0 ? pitRates[rateIdx]!.ratePct : y10;
        // Strictly causal rolling vol at barIdx (ZERO closure over today's ewmaVolPct!)
        const annVolAtBar = clamp(rollingSlowVol[barIdx] ?? 20, 6, 120);
        pitAnnVols[idx] = annVolAtBar;
        const pitVolScale = clamp(annVolAtBar / 22, 0.75, 2.1);
        const baselineVolAtBar = Math.max(10, rollingLongVol[barIdx] ?? annVolAtBar);
        const relVolAtBar = clamp(annVolAtBar / baselineVolAtBar, 0.7, 1.6);

        const cycleVal = 100 - pt.riskPct;
        let baseVal = cycleVal;

        if (activeFiling?.eps != null && activeFiling.eps > 0 && pt.price > 0) {
            const pitEps = activeFiling.eps;
            const pitGrowth = clamp(activeFiling.epsCagrPct ?? 10, 3, 25);
            const pitEyPct = (pitEps / pt.price) * 100;
            const pitErp = pitEyPct - y10AtBar;
            const pitErpScore = scoreAtVol(pitErp, pitVolScale, 0.5, 4.5);

            const pitGrahamTarget = (pitEps * (8.5 + 2 * Math.min(20, pitGrowth)) * 4.4) / (y10AtBar + 0.85);
            const pitGrahamScore = scoreAtVol(((pitGrahamTarget - pt.price) / pt.price) * 100, pitVolScale);

            const pitLynchTarget = pitEps * clamp(pitGrowth + divPct, 6, 40);
            const pitLynchScore = scoreAtVol(((pitLynchTarget - pt.price) / pt.price) * 100, pitVolScale);

            const pitFundamentalScore = pitErpScore * 0.45 + pitGrahamScore * 0.3 + pitLynchScore * 0.25;
            // Anchor historical value primarily on absolute point-in-time fundamentals (82%) vs price cycle (18%)
            baseVal = pitFundamentalScore * 0.82 + cycleVal * 0.18;
        }

        const volScaled = 50 + (baseVal - 50) * clamp(0.9 + (relVolAtBar - 1) * 0.2, 0.8, 1.2);
        rawWsaVals[idx] = clamp(volScaled, 2, 98);
    }

    // 32-day causal Ehlers SuperSmoother prevents rapid weekly 20->60 oscillation while preserving quarterly transitions
    const smoothWsaVals = applySuperSmoother(rawWsaVals, 32);
    const historyPoints: WsaHistoryPoint[] = backtestPoints.map((pt, idx) => {
        const val = clamp(smoothWsaVals[idx]!, 2, 98);
        return {
            time: pt.time,
            price: pt.price,
            valueScore: val,
            annVolPct: pitAnnVols[idx]!,
            zone: val >= 60 ? 'high-value' : val <= 40 ? 'low-value' : 'fair-value',
        };
    });

    const forwardReport = evaluateZoneForwardReturns(historyPoints, ['high-value', 'fair-value', 'low-value']);

    const thesis =
        ai?.wsaThesis ||
        `${input.ticker} scores ${overallValueScore.toFixed(0)}/100 Vol-Adjusted WSA (${valueVerdict} · Growth ${growthPct.toFixed(1)}% [${growthSource}] · EWMA Vol ${ewmaVolPct.toFixed(1)}% [${volRegimeLabel}])${consensusTargetPrice ? ` · Weighted Street Fair Value $${consensusTargetPrice.toFixed(2)}` : ''}${buybackHeavyAdjusted ? ' · Graham Number excluded (buyback-compressed book value)' : ''}.`;

    return {
        ticker: input.ticker,
        overallValueScore,
        volAdjustedValueScore,
        growthPctUsed: growthPct,
        growthSource,
        buybackHeavyAdjusted,
        ewmaVolPct,
        volRatio,
        volRegimeLabel,
        vamZ,
        valueVerdict,
        grahamFormulaValue,
        grahamNumberValue,
        peterLynchFairValue,
        lynchPeg,
        greenblattEarningsYieldPct,
        greenblattCombinedPct,
        equityRiskPremiumPct,
        fcfYieldPct,
        consensusTargetPrice,
        models,
        historyPoints,
        forwardReport,
        thesis,
    };
}

function computeRollingRealizedVolSeries(closes: ArrayLike<number>, window = 252): Float64Array {
    const n = closes.length;
    const out = new Float64Array(n);
    if (n === 0) return out;
    out[0] = 20;
    const logRets = new Float64Array(n);
    const prefixR = new Float64Array(n + 1);
    const prefixRSq = new Float64Array(n + 1);
    for (let i = 1; i < n; i += 1) {
        const r = Math.log(Math.max(1e-6, closes[i]!) / Math.max(1e-6, closes[i - 1]!));
        logRets[i] = r;
        prefixR[i + 1] = prefixR[i]! + r;
        prefixRSq[i + 1] = prefixRSq[i]! + r * r;
        const start = Math.max(1, i - window + 1);
        const count = i - start + 1;
        if (count < 2) {
            out[i] = 20;
            continue;
        }
        const sum = prefixR[i + 1]! - prefixR[start]!;
        const sumSq = prefixRSq[i + 1]! - prefixRSq[start]!;
        const mean = sum / count;
        const v = Math.max(0, (sumSq - count * mean * mean) / Math.max(1, count - 1));
        out[i] = clamp(Math.sqrt(v * 252) * 100, 8, 120);
    }
    return out;
}

// ── VAM + Ehlers SuperSmoother + Causal Swing Helpers ─────────────────────────────────────

function computeEwmaVolSeries(closes: ArrayLike<number>, decay = 0.9): Float64Array {
    const n = closes.length;
    const out = new Float64Array(n);
    if (n === 0) return out;
    let ewmaVar = 0.015 * 0.015;
    out[0] = Math.sqrt(ewmaVar);
    for (let i = 1; i < n; i += 1) {
        const r = Math.log(Math.max(1e-6, closes[i]!) / Math.max(1e-6, closes[i - 1]!));
        ewmaVar = decay * ewmaVar + (1 - decay) * r * r;
        out[i] = Math.max(0.006, Math.sqrt(ewmaVar));
    }
    return out;
}

function computeVamSeries(closes: ArrayLike<number>, ewmaDailyVol: ArrayLike<number>): Float64Array {
    const n = closes.length;
    const out = new Float64Array(n);
    for (let i = 1; i < n; i += 1) {
        const c = closes[i]!;
        const sigma = Math.max(0.007, ewmaDailyVol[i] ?? 0.015);
        const i15 = Math.max(0, i - 15);
        const i45 = Math.max(0, i - 45);
        const i90 = Math.max(0, i - 90);
        const v15 = closes[i15]! > 0 ? Math.log(c / closes[i15]!) / (sigma * Math.sqrt(Math.max(1, i - i15))) : 0;
        const v45 = closes[i45]! > 0 ? Math.log(c / closes[i45]!) / (sigma * Math.sqrt(Math.max(1, i - i45))) : v15;
        const v90 = closes[i90]! > 0 ? Math.log(c / closes[i90]!) / (sigma * Math.sqrt(Math.max(1, i - i90))) : v45;
        const raw = v45 * 0.44 + v90 * 0.34 + v15 * 0.22;
        out[i] = clamp(raw * 0.82, -2.8, 2.8);
    }
    return applySuperSmoother(out, 5);
}

/**
 * John Ehlers 2-Pole Butterworth SuperSmoother (strictly causal: zero future leakage).
 * Attenuates high-frequency jitter above Nyquist/period cleanly with near-zero lag.
 */
function applySuperSmoother(src: ArrayLike<number>, period = 10): Float64Array {
    const n = src.length;
    const out = new Float64Array(n);
    if (n === 0) return out;
    const p = Math.max(3, period);
    const a1 = Math.exp((-Math.SQRT2 * Math.PI) / p);
    const b1 = 2 * a1 * Math.cos((Math.SQRT2 * Math.PI) / p);
    const c2 = b1;
    const c3 = -a1 * a1;
    const c1 = 1 - c2 - c3;
    out[0] = src[0]!;
    if (n > 1) out[1] = src[1]!;
    for (let i = 2; i < n; i += 1) {
        const avgInput = 0.5 * (src[i]! + src[i - 1]!);
        out[i] = c1 * avgInput + c2 * out[i - 1]! + c3 * out[i - 2]!;
    }
    return out;
}


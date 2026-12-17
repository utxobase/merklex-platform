import type { OHLCV } from '../../../core/model/ohlcv';

export type ValuationRegime = 'Deep Value' | 'Undervalued' | 'Fair Value' | 'Premium' | 'Overvalued';

export interface ValuationPoint {
    time: number;
    price: number;
    fairValue: number;
    lower1s: number;
    lower2s: number;
    upper1s: number;
    upper2s: number;
    zScore: number;
    spreadPct: number;
}

export interface ValuationModelResult {
    ticker: string;
    observations: number;
    currentPrice: number;
    modelFairValue: number;
    indicatorFairValue: number | null;
    hybridFairValue: number;
    aiFairLow: number | null;
    aiFairHigh: number | null;
    upsidePct: number;
    spreadPct: number;
    zScore: number;
    percentile: number;
    annualTrendPct: number;
    rSquared: number;
    bandWidthPct: number;
    sma200: number | null;
    sma200DiffPct: number | null;
    regime: ValuationRegime;
    points: ValuationPoint[];
}

export type ValuationIndicatorId =
    | 'all'
    | 'buffett'
    | 'cape'
    | 'erp'
    | 'tobin_q'
    | 'equity_alloc'
    | 'div_yield'
    | 'margin_debt'
    | 'cap_profits'
    | 'cap_m2';

export const VALUATION_INDICATOR_LABELS: Readonly<Record<ValuationIndicatorId, string>> = {
    all: 'Composite (All 9)',
    buffett: 'Buffett',
    cape: 'CAPE',
    erp: 'ERP (ECY)',
    tobin_q: 'Tobin Q',
    equity_alloc: 'Equity alloc',
    div_yield: 'Div yield',
    margin_debt: 'Margin debt',
    cap_profits: 'Cap / profits',
    cap_m2: 'Cap / M2',
};

export interface ValuationIndicatorMetric {
    id: Exclude<ValuationIndicatorId, 'all'>;
    label: string;
    valueDisplay: string;
    benchmarkDisplay: string;
    /** Negative = cheaper / undervalued; Positive = costly / overvalued relative to historical norm. */
    stretchZ: number;
    impliedFairValue: number | null;
    signal: 'Low / Cheap' | 'Fair' | 'High / Costly';
    formulaNote: string;
}

export interface ValuationIndicatorInput {
    ticker: string;
    currentPrice: number;
    marketCap?: number | null;
    revenue?: number | null;
    netIncome?: number | null;
    totalAssets?: number | null;
    totalDebt?: number | null;
    totalEquity?: number | null;
    peRatio?: number | null;
    fcfYieldPct?: number | null;
    dividendYieldPct?: number | null;
    buybacks?: number | null;
    treasury10yPct?: number | null;
    gdpBillions?: number | null;
    m2Billions?: number | null;
    corpProfitsBillions?: number | null;
    totalEquitiesCapMillions?: number | null;
    nonfinEquitiesCapMillions?: number | null;
    /** Optional Gemini AI overrides when live macro/company history is partial. */
    aiBuffettPct?: number | null;
    aiCape?: number | null;
    aiTobinQ?: number | null;
    aiEquityAllocPct?: number | null;
    aiMarginDebtPct?: number | null;
    aiCapM2?: number | null;
}

export interface ValuationIndicatorBundle {
    ticker: string;
    metrics: ValuationIndicatorMetric[];
    compositeFairValue: number | null;
    compositeStretchZ: number;
    byId: Readonly<Record<Exclude<ValuationIndicatorId, 'all'>, ValuationIndicatorMetric>>;
}

export interface ValuationModelOptions {
    ticker: string;
    currentPrice?: number;
    aiIntrinsicRange?: string;
    aiFairMid?: number;
    /** Active 9-indicator implied fair value used to anchor the Valuation Graph curve & bands. */
    indicatorFairValue?: number | null;
    maxPoints?: number;
}

/** Parse Gemini fair-value range strings such as `"$140 - $168"` or `"$350.50"`. */
export function parseIntrinsicRange(raw: string | undefined): { low: number; high: number; mid: number } | null {
    if (!raw || typeof raw !== 'string') return null;
    const nums = [...raw.matchAll(/\$?\s*(\d{1,6}(?:,\d{3})*(?:\.\d+)?)/g)]
        .map((m) => Number(m[1]!.replace(/,/g, '')))
        .filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length === 0) return null;
    const low = Math.min(...nums);
    const high = Math.max(...nums);
    return { low, high, mid: (low + high) / 2 };
}

/**
 * Shared Equity Risk Premium (ERP) formula used consistently across Valuation, LTPI, and WSA:
 * ERP (%) = Base Equity Yield (Trailing Earnings Yield = 100/PE, or FCF Yield fallback) − Nominal 10Y Treasury Yield.
 */
export function computeEquityRiskPremiumPct(opts: {
    earningsYieldPct?: number | null;
    fcfYieldPct?: number | null;
    peRatio?: number | null;
    capeRatio?: number | null;
    treasury10yPct?: number | null;
}): number | null {
    const y10 = opts.treasury10yPct != null && Number.isFinite(opts.treasury10yPct) ? opts.treasury10yPct : null;
    if (y10 == null) return null;
    const ey =
        opts.earningsYieldPct != null && Number.isFinite(opts.earningsYieldPct) && opts.earningsYieldPct > 0
            ? opts.earningsYieldPct
            : opts.peRatio != null && Number.isFinite(opts.peRatio) && opts.peRatio > 0
              ? 100 / opts.peRatio
              : null;
    const fy = opts.fcfYieldPct != null && Number.isFinite(opts.fcfYieldPct) && opts.fcfYieldPct > 0 ? opts.fcfYieldPct : null;
    const cy = opts.capeRatio != null && Number.isFinite(opts.capeRatio) && opts.capeRatio > 0 ? 100 / opts.capeRatio : null;
    const baseYield = ey ?? fy ?? cy;
    if (baseYield == null || !Number.isFinite(baseYield)) return null;
    return baseYield - y10;
}

/**
 * Compute log-linear regression fair value curve and +/- 1sigma / 2sigma valuation bands
 * from historical OHLCV bars and live current price, optionally blended with Gemini AI DCF/fair value.
 */
export function computeValuationModel(
    rawBars: readonly OHLCV[],
    opts: ValuationModelOptions,
): ValuationModelResult | null {
    const cleaned = [...rawBars]
        .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close) && b.close > 0)
        .sort((a, b) => a.time - b.time);

    if (cleaned.length < 5) return null;

    // Incorporate live spot quote cleanly onto the latest point or as a trailing point
    const lastBar = cleaned[cleaned.length - 1]!;
    const livePrice = typeof opts.currentPrice === 'number' && Number.isFinite(opts.currentPrice) && opts.currentPrice > 0
        ? opts.currentPrice
        : lastBar.close;

    const series = cleaned.map((b, idx) =>
        idx === cleaned.length - 1 ? { ...b, close: livePrice } : b,
    );
    const n = series.length;

    // Fit ln(price_i) = a + b * i
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;
    const ys = new Array<number>(n);

    for (let i = 0; i < n; i += 1) {
        const y = Math.log(series[i]!.close);
        ys[i] = y;
        sumX += i;
        sumY += y;
        sumXX += i * i;
        sumXY += i * y;
    }

    const denom = n * sumXX - sumX * sumX;
    const slope = Math.abs(denom) > 1e-12 ? (n * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / n;

    // Residual standard deviation & R^2
    const residuals = new Array<number>(n);
    let ssRes = 0;
    let ssTot = 0;
    const meanY = sumY / n;
    for (let i = 0; i < n; i += 1) {
        const fit = intercept + slope * i;
        const r = ys[i]! - fit;
        residuals[i] = r;
        ssRes += r * r;
        const dy = ys[i]! - meanY;
        ssTot += dy * dy;
    }

    const sigma = Math.max(0.015, Math.sqrt(ssRes / Math.max(1, n - 2)));
    const rSquared = ssTot > 1e-12 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;

    // Center the log-linear OLS regression & +-1sigma / +-2sigma channels strictly on residual fit (zero anchor distortion)
    const allPts: ValuationPoint[] = series.map((b, i) => {
        const logFair = intercept + slope * i;
        const fairValue = Math.exp(logFair);
        const spreadPct = fairValue > 0 ? ((b.close - fairValue) / fairValue) * 100 : 0;
        return {
            time: b.time,
            price: b.close,
            fairValue,
            lower1s: fairValue * Math.exp(-sigma),
            lower2s: fairValue * Math.exp(-2 * sigma),
            upper1s: fairValue * Math.exp(sigma),
            upper2s: fairValue * Math.exp(2 * sigma),
            zScore: (ys[i]! - logFair) / sigma,
            spreadPct,
        };
    });

    const latestPt = allPts[n - 1]!;
    const modelFairValue = latestPt.fairValue;
    const indicatorFairValue =
        typeof opts.indicatorFairValue === 'number' &&
        Number.isFinite(opts.indicatorFairValue) &&
        opts.indicatorFairValue > 0
            ? opts.indicatorFairValue
            : null;
    const anchoredBase = indicatorFairValue != null ? modelFairValue * 0.45 + indicatorFairValue * 0.55 : modelFairValue;
    const aiRange = parseIntrinsicRange(opts.aiIntrinsicRange);
    const aiMid = opts.aiFairMid ?? aiRange?.mid;
    const hybridFairValue = aiMid && Number.isFinite(aiMid) && aiMid > 0
        ? anchoredBase * 0.5 + aiMid * 0.5
        : anchoredBase;

    const upsidePct = ((hybridFairValue - livePrice) / livePrice) * 100;
    const spreadPct = latestPt.spreadPct;
    const zScore = latestPt.zScore;

    let belowCount = 0;
    for (const p of allPts) {
        if (p.zScore <= zScore) belowCount += 1;
    }
    const percentile = (belowCount / n) * 100;

    const regime: ValuationRegime =
        zScore <= -1.25
            ? 'Deep Value'
            : zScore <= -0.35
              ? 'Undervalued'
              : zScore < 0.35
                ? 'Fair Value'
                : zScore < 1.25
                  ? 'Premium'
                  : 'Overvalued';

    // 200-SMA
    let sma200: number | null = null;
    let sma200DiffPct: number | null = null;
    if (n >= 50) {
        const win = series.slice(-Math.min(200, n));
        sma200 = win.reduce((s, b) => s + b.close, 0) / win.length;
        sma200DiffPct = ((livePrice - sma200) / sma200) * 100;
    }

    const maxPts = Math.max(20, opts.maxPoints ?? 220);
    let points = allPts;
    if (allPts.length > maxPts) {
        const step = (allPts.length - 1) / (maxPts - 1);
        const sampled: ValuationPoint[] = [];
        for (let k = 0; k < maxPts; k += 1) {
            sampled.push(allPts[Math.round(k * step)]!);
        }
        points = sampled;
    }

    return {
        ticker: opts.ticker.toUpperCase(),
        observations: n,
        currentPrice: livePrice,
        modelFairValue,
        indicatorFairValue,
        hybridFairValue,
        aiFairLow: aiRange?.low ?? null,
        aiFairHigh: aiRange?.high ?? null,
        upsidePct,
        spreadPct,
        zScore,
        percentile,
        annualTrendPct: (Math.exp(slope * 252) - 1) * 100,
        rSquared,
        bandWidthPct: (Math.exp(sigma) - 1) * 100,
        sma200,
        sma200DiffPct,
        regime,
        points,
    };
}

/**
 * Compute all 9 classic macro & fundamental valuation indicators
 * (Buffett, CAPE, ERP (ECY), Tobin Q, Equity alloc, Div yield, Margin debt, Cap / profits, Cap / M2)
 * and derive implied fair-value anchors for driving the Stock Valuation Graph.
 */
export function computeValuationIndicators(input: ValuationIndicatorInput): ValuationIndicatorBundle {
    const price = input.currentPrice > 0 ? input.currentPrice : 100;
    const clampZ = (v: number) => Math.max(-3, Math.min(3, v));
    const sigOf = (z: number): 'Low / Cheap' | 'Fair' | 'High / Costly' =>
        z <= -0.35 ? 'Low / Cheap' : z >= 0.35 ? 'High / Costly' : 'Fair';

    const gdpB = input.gdpBillions && input.gdpBillions > 0 ? input.gdpBillions : 31_000;
    const m2B = input.m2Billions && input.m2Billions > 0 ? input.m2Billions : 22_200;
    const profB = input.corpProfitsBillions && input.corpProfitsBillions > 0 ? input.corpProfitsBillions : 3_900;
    const totalMcapB =
        input.totalEquitiesCapMillions && input.totalEquitiesCapMillions > 0
            ? input.totalEquitiesCapMillions / 1000
            : gdpB * 2.05;
    const nonfinB =
        input.nonfinEquitiesCapMillions && input.nonfinEquitiesCapMillions > 0
            ? input.nonfinEquitiesCapMillions / 1000
            : totalMcapB * 0.68;

    // 1. Buffett Indicator (Total US Market Cap / GDP %; also blended with stock Price/Sales if equity-specific)
    const macroBuffettPct = input.aiBuffettPct && input.aiBuffettPct > 0 ? input.aiBuffettPct : (totalMcapB / gdpB) * 100;
    const stockPs =
        input.marketCap && input.revenue && input.revenue > 0
            ? input.marketCap / input.revenue
            : null;
    const buffettFairRatio = 120; // Long-term historical mean (%)
    const buffettEffPct = stockPs != null ? macroBuffettPct * 0.55 + Math.min(450, stockPs * 26) * 0.45 : macroBuffettPct;
    const buffettZ = clampZ((buffettEffPct - buffettFairRatio) / 45);
    const buffettFair = price * Math.max(0.45, Math.min(1.65, buffettFairRatio / Math.max(40, buffettEffPct)));

    // 2. Shiller CAPE (trailing/cyclically adjusted P/E vs historical norm ~21x)
    const pe = input.peRatio && input.peRatio > 0 ? input.peRatio : null;
    const capeVal = input.aiCape && input.aiCape > 0 ? input.aiCape : pe != null ? pe * 1.08 : (totalMcapB / profB) * 1.15;
    const capeBench = 21.0;
    const capeZ = clampZ((capeVal - capeBench) / 9.5);
    const capeFair = price * Math.max(0.4, Math.min(1.8, capeBench / Math.max(6, capeVal)));

    // 3. Equity Risk Premium (ERP = Nominal Earnings/FCF Yield − Nominal 10Y UST Yield, unified across Valuation/LTPI/WSA)
    const y10 = input.treasury10yPct ?? 4.25;
    const ecyPct =
        computeEquityRiskPremiumPct({
            peRatio: pe,
            fcfYieldPct: input.fcfYieldPct,
            capeRatio: capeVal,
            treasury10yPct: y10,
        }) ?? 100 / Math.max(5, capeVal) - y10;
    const ecyBench = 1.5;
    // Lower ERP => stock is costlier (+stretchZ), higher ERP => cheaper (-stretchZ)
    const erpZ = clampZ((ecyBench - ecyPct) / 2.2);
    const erpTargetEcy = ecyBench;
    const erpImpliedCape = 100 / Math.max(2.0, erpTargetEcy + y10);
    const erpFair = price * Math.max(0.45, Math.min(1.75, erpImpliedCape / Math.max(6, pe ?? capeVal)));

    // 4. Tobin Q (Market Value / Replacement Cost Assets)
    const stockQ =
        input.marketCap && input.totalAssets && input.totalAssets > 0
            ? (input.marketCap + (input.totalDebt ?? 0)) / input.totalAssets
            : null;
    const tobinQVal = input.aiTobinQ && input.aiTobinQ > 0 ? input.aiTobinQ : stockQ ?? Math.max(0.8, nonfinB / (gdpB * 1.35));
    const tobinBench = stockQ != null ? 2.2 : 1.15;
    const tobinZ = clampZ((tobinQVal - tobinBench) / (tobinBench * 0.65));
    const tobinFair = price * Math.max(0.45, Math.min(1.65, tobinBench / Math.max(0.4, tobinQVal)));

    // 5. Equity Allocation % (Household/Institutional Equity Share)
    const inferredEqAlloc = clampZ((macroBuffettPct - 120) / 50) * 8 + 44;
    const eqAllocVal = input.aiEquityAllocPct && input.aiEquityAllocPct > 0 ? input.aiEquityAllocPct : Math.max(25, Math.min(72, inferredEqAlloc));
    const eqAllocBench = 44.0;
    const eqAllocZ = clampZ((eqAllocVal - eqAllocBench) / 8.5);
    const eqAllocFair = price * Math.max(0.55, Math.min(1.5, eqAllocBench / Math.max(20, eqAllocVal)));

    // 6. Dividend (+ Buyback) Yield %
    const rawDiv = input.dividendYieldPct ?? 0;
    const buybackY =
        input.buybacks && input.marketCap && input.marketCap > 0
            ? (input.buybacks / input.marketCap) * 100
            : 0;
    const totalYieldVal = Math.max(0.1, rawDiv + buybackY * 0.5 || 1.35);
    const divBench = 2.4;
    // Higher yield => cheaper (-stretchZ), lower yield => costlier (+stretchZ)
    const divZ = clampZ((divBench - totalYieldVal) / 1.4);
    const divFair = price * Math.max(0.55, Math.min(1.6, totalYieldVal / divBench));

    // 7. Margin Debt (% of Market Cap / Leverage Heat)
    const marginVal = input.aiMarginDebtPct && input.aiMarginDebtPct > 0 ? input.aiMarginDebtPct : Math.max(1.2, Math.min(3.8, (totalMcapB / m2B) * 0.45));
    const marginBench = 1.9;
    const marginZ = clampZ((marginVal - marginBench) / 0.65);
    const marginFair = price * Math.max(0.6, Math.min(1.45, marginBench / Math.max(0.8, marginVal)));

    // 8. Market Cap / Profits
    const stockCapProf =
        input.marketCap && input.netIncome && input.netIncome > 0
            ? input.marketCap / input.netIncome
            : null;
    const capProfVal = stockCapProf ?? totalMcapB / profB;
    const capProfBench = 20.0;
    const capProfZ = clampZ((capProfVal - capProfBench) / 9.0);
    const capProfFair = price * Math.max(0.4, Math.min(1.75, capProfBench / Math.max(5, capProfVal)));

    // 9. Market Cap / M2 Money Supply
    const capM2Val = input.aiCapM2 && input.aiCapM2 > 0 ? input.aiCapM2 : totalMcapB / m2B;
    const capM2Bench = 3.4;
    const capM2Z = clampZ((capM2Val - capM2Bench) / 1.1);
    const capM2Fair = price * Math.max(0.5, Math.min(1.6, capM2Bench / Math.max(1.0, capM2Val)));

    const metrics: ValuationIndicatorMetric[] = [
        {
            id: 'buffett',
            label: VALUATION_INDICATOR_LABELS.buffett,
            valueDisplay: `${macroBuffettPct.toFixed(1)}%`,
            benchmarkDisplay: `${buffettFairRatio}%`,
            stretchZ: buffettZ,
            impliedFairValue: buffettFair,
            signal: sigOf(buffettZ),
            formulaNote: `Total Equities MV ($${totalMcapB.toFixed(1)}T) / US GDP ($${gdpB.toFixed(0)}B)`,
        },
        {
            id: 'cape',
            label: VALUATION_INDICATOR_LABELS.cape,
            valueDisplay: `${capeVal.toFixed(1)}x`,
            benchmarkDisplay: `${capeBench.toFixed(1)}x`,
            stretchZ: capeZ,
            impliedFairValue: capeFair,
            signal: sigOf(capeZ),
            formulaNote: pe != null ? `Cyclically adjusted multiple vs ${capeBench}x norm` : 'Macro equities / profits CAPE proxy',
        },
        {
            id: 'erp',
            label: VALUATION_INDICATOR_LABELS.erp,
            valueDisplay: `${ecyPct >= 0 ? '+' : ''}${ecyPct.toFixed(2)}%`,
            benchmarkDisplay: `+${ecyBench.toFixed(1)}%`,
            stretchZ: erpZ,
            impliedFairValue: erpFair,
            signal: sigOf(erpZ),
            formulaNote: `Base Yield (${pe != null ? `E/P ${(100 / pe).toFixed(2)}%` : `100/CAPE ${(100 / Math.max(5, capeVal)).toFixed(2)}%`}) − 10Y UST (${y10.toFixed(2)}%)`,
        },
        {
            id: 'tobin_q',
            label: VALUATION_INDICATOR_LABELS.tobin_q,
            valueDisplay: `${tobinQVal.toFixed(2)}x`,
            benchmarkDisplay: `${tobinBench.toFixed(2)}x`,
            stretchZ: tobinZ,
            impliedFairValue: tobinFair,
            signal: sigOf(tobinZ),
            formulaNote: stockQ != null ? '(Market Cap + Debt) / Total Assets' : 'Nonfin. Corporate Equities / GDP Base',
        },
        {
            id: 'equity_alloc',
            label: VALUATION_INDICATOR_LABELS.equity_alloc,
            valueDisplay: `${eqAllocVal.toFixed(1)}%`,
            benchmarkDisplay: `${eqAllocBench.toFixed(1)}%`,
            stretchZ: eqAllocZ,
            impliedFairValue: eqAllocFair,
            signal: sigOf(eqAllocZ),
            formulaNote: 'Household & Institutional Equity Portfolio Allocation %',
        },
        {
            id: 'div_yield',
            label: VALUATION_INDICATOR_LABELS.div_yield,
            valueDisplay: `${totalYieldVal.toFixed(2)}%`,
            benchmarkDisplay: `${divBench.toFixed(1)}%`,
            stretchZ: divZ,
            impliedFairValue: divFair,
            signal: sigOf(divZ),
            formulaNote: 'Cash Dividend + Buyback Shareholder Yield',
        },
        {
            id: 'margin_debt',
            label: VALUATION_INDICATOR_LABELS.margin_debt,
            valueDisplay: `${marginVal.toFixed(2)}%`,
            benchmarkDisplay: `${marginBench.toFixed(1)}%`,
            stretchZ: marginZ,
            impliedFairValue: marginFair,
            signal: sigOf(marginZ),
            formulaNote: 'Leverage Margin Debt % of Total Market Cap',
        },
        {
            id: 'cap_profits',
            label: VALUATION_INDICATOR_LABELS.cap_profits,
            valueDisplay: `${capProfVal.toFixed(1)}x`,
            benchmarkDisplay: `${capProfBench.toFixed(1)}x`,
            stretchZ: capProfZ,
            impliedFairValue: capProfFair,
            signal: sigOf(capProfZ),
            formulaNote: stockCapProf != null ? 'Equity Market Cap / Annual Net Income' : 'Total Equities / US Corporate Profits (CP)',
        },
        {
            id: 'cap_m2',
            label: VALUATION_INDICATOR_LABELS.cap_m2,
            valueDisplay: `${capM2Val.toFixed(2)}x`,
            benchmarkDisplay: `${capM2Bench.toFixed(1)}x`,
            stretchZ: capM2Z,
            impliedFairValue: capM2Fair,
            signal: sigOf(capM2Z),
            formulaNote: `Equities Cap ($${totalMcapB.toFixed(1)}T) / US M2 ($${(m2B / 1000).toFixed(2)}T)`,
        },
    ];

    const byId = Object.fromEntries(metrics.map((m) => [m.id, m])) as Record<
        Exclude<ValuationIndicatorId, 'all'>,
        ValuationIndicatorMetric
    >;
    const fairVals = metrics.map((m) => m.impliedFairValue).filter((v): v is number => v != null && Number.isFinite(v));
    const compositeFairValue = fairVals.length > 0 ? fairVals.reduce((a, v) => a + v, 0) / fairVals.length : null;
    const compositeStretchZ = metrics.reduce((a, m) => a + m.stretchZ, 0) / metrics.length;

    return {
        ticker: input.ticker.toUpperCase(),
        metrics,
        compositeFairValue,
        compositeStretchZ,
        byId,
    };
}

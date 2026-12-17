import type { OHLCV } from '../../../core/model/ohlcv';

export interface QuantRiskMetrics {
    observations: number;
    riskFreePct: number;
    cagrPct: number | null;
    annualVolatilityPct: number | null;
    downsideDeviationPct: number | null;
    sharpeRatio: number | null;
    sortinoRatio: number | null;
    omegaRatio: number | null;
    martinRatio: number | null;
    calmarRatio: number | null;
    ulcerIndexPct: number | null;
    maxDrawdownPct: number | null;
    maxDrawdownDays: number | null;
    var95Pct: number | null;
    cvar95Pct: number | null;
    winRatePct: number | null;
    profitFactor: number | null;
    skewness: number | null;
    kurtosis: number | null;
    horizonReturns: Array<{ label: string; returnPct: number | null }>;
}

export interface FundamentalInvestingInput {
    revenue?: number;
    priorRevenue?: number;
    grossProfit?: number;
    operatingIncome?: number;
    netIncome?: number;
    priorNetIncome?: number;
    operatingCashFlow?: number;
    freeCashFlow?: number;
    totalAssets?: number;
    priorAssets?: number;
    totalDebt?: number;
    priorDebt?: number;
    totalEquity?: number;
    cash?: number;
    shares?: number;
    priorShares?: number;
    buybacks?: number;
    marketCapNum?: number;
}

export interface FundamentalQualityMetrics {
    roicPct: number | null;
    fcfYieldPct: number | null;
    evToRevenue: number | null;
    evToEbit: number | null;
    priceToBook: number | null;
    priceToSales: number | null;
    netDebt: number | null;
    piotroskiFScore: number | null;
    altmanZApprox: number | null;
}

const TRADING_DAYS_PER_YEAR = 252;

/**
 * Compute institutional risk-adjusted return metrics (Sharpe, Sortino, Omega, Martin, Calmar,
 * Ulcer Index, Max Drawdown, VaR/CVaR, Skew, Kurtosis) from ascending daily OHLCV bars.
 */
export function computeQuantRiskMetrics(
    rawBars: readonly OHLCV[],
    riskFreeRatePct = 4.3,
): QuantRiskMetrics {
    const empty: QuantRiskMetrics = {
        observations: 0,
        riskFreePct: riskFreeRatePct,
        cagrPct: null,
        annualVolatilityPct: null,
        downsideDeviationPct: null,
        sharpeRatio: null,
        sortinoRatio: null,
        omegaRatio: null,
        martinRatio: null,
        calmarRatio: null,
        ulcerIndexPct: null,
        maxDrawdownPct: null,
        maxDrawdownDays: null,
        var95Pct: null,
        cvar95Pct: null,
        winRatePct: null,
        profitFactor: null,
        skewness: null,
        kurtosis: null,
        horizonReturns: [],
    };
    const bars = [...rawBars].filter((b) => Number.isFinite(b.close) && b.close > 0).sort((a, b) => a.time - b.time);
    if (bars.length < 3) return empty;

    const returns: number[] = [];
    for (let i = 1; i < bars.length; i += 1) {
        returns.push((bars[i]!.close - bars[i - 1]!.close) / bars[i - 1]!.close);
    }
    const n = returns.length;
    const rfDaily = (riskFreeRatePct / 100) / TRADING_DAYS_PER_YEAR;
    const meanDaily = returns.reduce((s, r) => s + r, 0) / n;

    // Exact geometric CAGR over N trading-day transitions
    const firstClose = bars[0]!.close;
    const lastClose = bars[bars.length - 1]!.close;
    const totalMult = lastClose / firstClose;
    const cagrDec = totalMult > 0 ? Math.pow(totalMult, TRADING_DAYS_PER_YEAR / n) - 1 : -1;
    const cagrPct = cagrDec * 100;

    // Sample standard deviation of daily returns
    const variance = returns.reduce((s, r) => s + (r - meanDaily) ** 2, 0) / Math.max(1, n - 1);
    const dailyStd = Math.sqrt(variance);
    const annualVolDec = dailyStd * Math.sqrt(TRADING_DAYS_PER_YEAR);
    const annualVolatilityPct = annualVolDec * 100;

    // Sharpe Ratio
    const sharpeRatio = dailyStd > 1e-12 ? ((meanDaily - rfDaily) / dailyStd) * Math.sqrt(TRADING_DAYS_PER_YEAR) : null;

    // Sortino Ratio (MAR = daily risk-free rate)
    const downSq = returns.reduce((s, r) => {
        const diff = r - rfDaily;
        return diff < 0 ? s + diff * diff : s;
    }, 0);
    const dailyDownDev = Math.sqrt(downSq / n);
    const downsideDeviationPct = dailyDownDev * Math.sqrt(TRADING_DAYS_PER_YEAR) * 100;
    const sortinoRatio =
        dailyDownDev > 1e-12 ? ((meanDaily - rfDaily) / dailyDownDev) * Math.sqrt(TRADING_DAYS_PER_YEAR) : null;

    // Omega Ratio at MAR = rfDaily
    let upsideSum = 0;
    let downsideSum = 0;
    for (const r of returns) {
        const excess = r - rfDaily;
        if (excess > 0) upsideSum += excess;
        else downsideSum += -excess;
    }
    const omegaRatio = downsideSum > 1e-12 ? upsideSum / downsideSum : upsideSum > 0 ? 10 : null;

    // Drawdown, Max Drawdown %, Longest Drawdown Duration, and Ulcer Index -> Martin & Calmar Ratios
    let peak = bars[0]!.close;
    let peakTime = bars[0]!.time;
    let maxDd = 0;
    let maxDdDays = 0;
    let sumSqDdPct = 0;

    for (const b of bars) {
        if (b.close >= peak) {
            peak = b.close;
            peakTime = b.time;
        }
        const dd = (b.close - peak) / peak; // <= 0
        if (dd < maxDd) maxDd = dd;
        const daysBelowPeak = Math.max(0, Math.round((b.time - peakTime) / 86_400_000));
        if (daysBelowPeak > maxDdDays) maxDdDays = daysBelowPeak;
        const ddPct = Math.abs(dd) * 100;
        sumSqDdPct += ddPct * ddPct;
    }

    const ulcerIndexPct = Math.sqrt(sumSqDdPct / bars.length);
    const maxDrawdownPct = maxDd * 100;
    const excessCagrPct = cagrPct - riskFreeRatePct;
    const martinRatio = ulcerIndexPct > 1e-6 ? excessCagrPct / ulcerIndexPct : null;
    const calmarRatio = Math.abs(maxDrawdownPct) > 1e-6 ? cagrPct / Math.abs(maxDrawdownPct) : null;

    // Historical daily VaR (95%) & CVaR / Expected Shortfall (95%)
    const sortedR = [...returns].sort((a, b) => a - b);
    const varIdx = Math.max(0, Math.min(n - 1, Math.floor(0.05 * n)));
    const var95Dec = sortedR[varIdx]!;
    const tail = sortedR.slice(0, varIdx + 1);
    const cvar95Dec = tail.reduce((s, v) => s + v, 0) / tail.length;

    // Win rate & profit factor
    let wins = 0;
    let posSum = 0;
    let negAbsSum = 0;
    for (const r of returns) {
        if (r > 0) {
            wins += 1;
            posSum += r;
        } else if (r < 0) {
            negAbsSum += -r;
        }
    }
    const winRatePct = (wins / n) * 100;
    const profitFactor = negAbsSum > 1e-12 ? posSum / negAbsSum : posSum > 0 ? 10 : null;

    // Higher moments: skewness and excess kurtosis
    let skewness: number | null = null;
    let kurtosis: number | null = null;
    if (dailyStd > 1e-12 && n >= 10) {
        const m3 = returns.reduce((s, r) => s + ((r - meanDaily) / dailyStd) ** 3, 0) / n;
        const m4 = returns.reduce((s, r) => s + ((r - meanDaily) / dailyStd) ** 4, 0) / n;
        skewness = m3;
        kurtosis = m4 - 3;
    }

    // Horizon returns
    const retBack = (daysAgo: number): number | null => {
        if (bars.length <= daysAgo) return null;
        const ref = bars[bars.length - 1 - daysAgo]!.close;
        return ref > 0 ? ((lastClose - ref) / ref) * 100 : null;
    };
    const currYear = new Date(bars[bars.length - 1]!.time).getUTCFullYear();
    const ytdBar = bars.find((b) => new Date(b.time).getUTCFullYear() === currYear);
    const ytdRet = ytdBar && ytdBar.close > 0 ? ((lastClose - ytdBar.close) / ytdBar.close) * 100 : null;

    const horizonReturns: Array<{ label: string; returnPct: number | null }> = [
        { label: '1W', returnPct: retBack(5) },
        { label: '1M', returnPct: retBack(21) },
        { label: '3M', returnPct: retBack(63) },
        { label: '6M', returnPct: retBack(126) },
        { label: 'YTD', returnPct: ytdRet },
        { label: '1Y', returnPct: retBack(252) },
    ];

    return {
        observations: n,
        riskFreePct: riskFreeRatePct,
        cagrPct,
        annualVolatilityPct,
        downsideDeviationPct,
        sharpeRatio,
        sortinoRatio,
        omegaRatio,
        martinRatio,
        calmarRatio,
        ulcerIndexPct,
        maxDrawdownPct,
        maxDrawdownDays: maxDdDays,
        var95Pct: var95Dec * 100,
        cvar95Pct: cvar95Dec * 100,
        winRatePct,
        profitFactor,
        skewness,
        kurtosis,
        horizonReturns,
    };
}

/**
 * Derive institutional quality & valuation metrics from SEC XBRL statement rows and quote market cap.
 */
export function computeFundamentalQualityMetrics(input: FundamentalInvestingInput): FundamentalQualityMetrics {
    const cash = input.cash ?? 0;
    const debt = input.totalDebt ?? 0;
    const netDebt = input.totalDebt !== undefined || input.cash !== undefined ? debt - cash : null;
    const equity = input.totalEquity;
    const mcap = input.marketCapNum;
    const ev = mcap !== undefined ? mcap + debt - cash : null;

    // ROIC ≈ EBIT * (1 - 0.21) / (Total Debt + Total Equity - Cash)
    let roicPct: number | null = null;
    if (input.operatingIncome !== undefined && equity !== undefined) {
        const investedCap = equity + debt - cash;
        if (investedCap > 0) {
            roicPct = ((input.operatingIncome * 0.79) / investedCap) * 100;
        }
    }

    const fcfYieldPct = mcap && mcap > 0 && input.freeCashFlow !== undefined ? (input.freeCashFlow / mcap) * 100 : null;
    const evToRevenue = ev !== null && input.revenue && input.revenue > 0 ? ev / input.revenue : null;
    const evToEbit = ev !== null && input.operatingIncome && input.operatingIncome > 0 ? ev / input.operatingIncome : null;
    const priceToBook = mcap && equity && equity > 0 ? mcap / equity : null;
    const priceToSales = mcap && input.revenue && input.revenue > 0 ? mcap / input.revenue : null;

    // Partial/Full Piotroski F-Score signals (0-9) when annual statement fields are available
    let fScore: number | null = null;
    if (input.netIncome !== undefined && input.totalAssets && input.totalAssets > 0) {
        let pts = 0;
        const roa = input.netIncome / input.totalAssets;
        if (input.netIncome > 0) pts += 1; // F1: Positive Net Income
        if ((input.operatingCashFlow ?? 0) > 0) pts += 1; // F2: Positive Operating Cash Flow
        if (input.priorNetIncome !== undefined && input.priorAssets && input.priorAssets > 0) {
            if (roa > input.priorNetIncome / input.priorAssets) pts += 1; // F3: Improving ROA
        }
        if ((input.operatingCashFlow ?? 0) > input.netIncome) pts += 1; // F4: Accruals quality
        if (input.priorDebt !== undefined && input.totalDebt !== undefined && input.priorAssets) {
            if (input.totalDebt / input.totalAssets <= input.priorDebt / input.priorAssets) pts += 1; // F5: De-leveraging
        } else if ((input.totalDebt ?? 0) === 0) {
            pts += 1;
        }
        if (input.priorShares !== undefined && input.shares !== undefined && input.shares <= input.priorShares) {
            pts += 1; // F7: No dilution
        } else if ((input.buybacks ?? 0) > 0) {
            pts += 1;
        }
        if (input.grossProfit !== undefined && input.revenue && input.revenue > 0 && input.priorRevenue && input.priorRevenue > 0) {
            if (input.grossProfit / input.revenue >= 0.25) pts += 1; // F8 proxy when prior GP absent
            if (input.revenue / input.totalAssets >= input.priorRevenue / (input.priorAssets ?? input.totalAssets)) pts += 1; // F9: Asset turnover
        }
        // F6 liquidity proxy if cash covers sizable assets
        if (cash > input.totalAssets * 0.08) pts += 1;
        fScore = Math.min(9, pts);
    }

    // Simplified Altman Z-Score proxy for public corporates (Safe > 2.99, Grey 1.81-2.99, Distress < 1.81)
    let altmanZApprox: number | null = null;
    if (input.totalAssets && input.totalAssets > 0 && equity !== undefined) {
        const liabilities = Math.max(1, input.totalAssets - equity);
        const wcRatio = (cash * 0.6) / input.totalAssets;
        const reRatio = Math.max(0, equity * 0.7) / input.totalAssets;
        const ebitRatio = (input.operatingIncome ?? 0) / input.totalAssets;
        const mcapRatio = (mcap ?? equity * 2) / liabilities;
        const salesRatio = (input.revenue ?? 0) / input.totalAssets;
        altmanZApprox = 1.2 * wcRatio + 1.4 * reRatio + 3.3 * ebitRatio + 0.6 * mcapRatio + 1.0 * salesRatio;
    }

    return {
        roicPct,
        fcfYieldPct,
        evToRevenue,
        evToEbit,
        priceToBook,
        priceToSales,
        netDebt,
        piotroskiFScore: fScore,
        altmanZApprox,
    };
}

/** Parse shorthand market cap strings (`"$3.52T"`, `"412.5B"`, `"3,520,000,000,000"`) into USD dollars. */
export function parseMarketCapString(raw: unknown): number | undefined {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw !== 'string') return undefined;
    const s = raw.trim().toUpperCase().replace(/[$,\s]/g, '');
    if (!s) return undefined;
    const mult = s.endsWith('T') ? 1e12 : s.endsWith('B') ? 1e9 : s.endsWith('M') ? 1e6 : s.endsWith('K') ? 1e3 : 1;
    const num = Number(mult > 1 ? s.slice(0, -1) : s);
    return Number.isFinite(num) && num > 0 ? num * mult : undefined;
}

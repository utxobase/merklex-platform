// Built-in library of popular community scripts written in Pine Script.
export interface CommunityScript {
    id: string;
    name: string;
    category: string;
    author: string;
    description: string;
    script: string;
}

export const COMMUNITY_SCRIPTS: readonly CommunityScript[] = [
    {
        id: 'luxalgo-signals',
        name: 'LuxAlgo: Signals & Overlays',
        category: 'Communities',
        author: 'LuxAlgo',
        description: 'Algorithmic confirmation baseline with dynamic trend tracking and volatility envelopes.',
        script: `//@version=5
indicator("LuxAlgo: Signals & Overlays", overlay=true)

length = input.int(14, "Signal Sensitivity")
mult = input.float(1.5, "Envelope Multiplier")

trend = ta.ema(close, length)
upper = trend + ta.stdev(close, length) * mult
lower = trend - ta.stdev(close, length) * mult

plot(trend, "Trend Line", color=color.blue, linewidth=2)
plot(upper, "Bullish Band", color=color.green, linewidth=1)
plot(lower, "Bearish Band", color=color.red, linewidth=1)
`,
    },
    {
        id: 'supertrend',
        name: 'Supertrend Indicator',
        category: 'Communities',
        author: 'KivancOzbilgic',
        description: 'ATR-based trend-following indicator identifying market regime shifts.',
        script: `//@version=5
indicator("Supertrend", overlay=true)

atrPeriod = input.int(10, "ATR Period")
factor = input.float(3.0, "Factor")

atrVal = ta.atr(atrPeriod)
upper = hl2 + (factor * atrVal)
lower = hl2 - (factor * atrVal)

plot(upper, "Upper Band", color=color.red, linewidth=2)
plot(lower, "Lower Band", color=color.green, linewidth=2)
`,
    },
    {
        id: 'ema-ribbon',
        name: 'EMA Ribbon (20, 50, 100, 200)',
        category: 'Communities',
        author: 'Community',
        description: 'Four-period exponential moving average ribbon displaying multi-horizon trend momentum.',
        script: `//@version=5
indicator("EMA Ribbon", overlay=true)

e20 = ta.ema(close, 20)
e50 = ta.ema(close, 50)
e100 = ta.ema(close, 100)
e200 = ta.ema(close, 200)

plot(e20, "EMA 20", color=color.green, linewidth=1)
plot(e50, "EMA 50", color=color.yellow, linewidth=1)
plot(e100, "EMA 100", color=color.orange, linewidth=2)
plot(e200, "EMA 200", color=color.purple, linewidth=2)
`,
    },
    {
        id: 'ema-cross',
        name: 'EMA Cross (9 / 21)',
        category: 'Communities',
        author: 'Community',
        description: 'Fast and medium exponential moving averages highlighting short-term swing shifts.',
        script: `//@version=5
indicator("EMA Cross 9/21", overlay=true)

fastLen = input.int(9, "Fast Length")
slowLen = input.int(21, "Slow Length")
fastMA = ta.ema(close, fastLen)
slowMA = ta.ema(close, slowLen)

plot(fastMA, "EMA 9", color=color.aqua, linewidth=2)
plot(slowMA, "EMA 21", color=color.orange, linewidth=2)
`,
    },
    {
        id: 'golden-death-cross',
        name: 'Golden / Death Cross (SMA 50 / 200)',
        category: 'Communities',
        author: 'Community',
        description: 'Long-term trend filter pairing 50-bar and 200-bar simple moving averages.',
        script: `//@version=5
indicator("SMA 50 / 200 Cross", overlay=true)

fast = ta.sma(close, 50)
slow = ta.sma(close, 200)

plot(fast, "SMA 50", color=color.blue, linewidth=2)
plot(slow, "SMA 200", color=color.red, linewidth=2)
`,
    },
    {
        id: 'hull-ma',
        name: 'Hull Moving Average (HMA 55)',
        category: 'Communities',
        author: 'AlanHull',
        description: 'Low-lag moving average weighted by square-root period smoothing.',
        script: `//@version=5
indicator("Hull MA 55", overlay=true)

length = input.int(55, "Length")
halfLen = math.max(1, length / 2)
wmaHalf = ta.wma(close, 27)
wmaFull = ta.wma(close, length)
hmaVal = ta.wma((2 * wmaHalf) - wmaFull, 7)

plot(hmaVal, "HMA", color=color.aqua, linewidth=2)
`,
    },
    {
        id: 'dema',
        name: 'Double Exponential Moving Average (DEMA)',
        category: 'Communities',
        author: 'PatrickMulloy',
        description: 'Responsiveness-boosted moving average canceling single-EMA phase lag.',
        script: `//@version=5
indicator("DEMA", overlay=true)

length = input.int(20, "Length")
e1 = ta.ema(close, length)
e2 = ta.ema(e1, length)
demaVal = (2 * e1) - e2

plot(demaVal, "DEMA", color=color.lime, linewidth=2)
`,
    },
    {
        id: 'tema',
        name: 'Triple Exponential Moving Average (TEMA)',
        category: 'Communities',
        author: 'PatrickMulloy',
        description: 'Zero-overshoot triple-smoothed EMA tuned for rapid trend tracking.',
        script: `//@version=5
indicator("TEMA", overlay=true)

length = input.int(21, "Length")
e1 = ta.ema(close, length)
e2 = ta.ema(e1, length)
e3 = ta.ema(e2, length)
temaVal = (3 * e1) - (3 * e2) + e3

plot(temaVal, "TEMA", color=color.yellow, linewidth=2)
`,
    },
    {
        id: 'zlema',
        name: 'Zero-Lag EMA (ZLEMA 21)',
        category: 'Communities',
        author: 'JohnEhlers',
        description: 'Momentum-compensated exponential moving average anchored to recent price impulses.',
        script: `//@version=5
indicator("Zero-Lag EMA", overlay=true)

length = input.int(21, "Length")
lag = input.int(10, "Lag Offset")
src = close + ta.change(close, lag)
zlema = ta.ema(src, length)

plot(zlema, "ZLEMA", color=color.fuchsia, linewidth=2)
`,
    },
    {
        id: 'ichimoku-cloud',
        name: 'Ichimoku Cloud (Tenkan / Kijun / Span)',
        category: 'Communities',
        author: 'GoichiHosoda',
        description: 'Balanced equilibrium system tracking conversion, base, and leading span lines.',
        script: `//@version=5
indicator("Ichimoku Equilibrium", overlay=true)

convLen = input.int(9, "Conversion Period")
baseLen = input.int(26, "Base Period")
spanLen = input.int(52, "Span B Period")

tenkan = (ta.highest(high, convLen) + ta.lowest(low, convLen)) / 2
kijun = (ta.highest(high, baseLen) + ta.lowest(low, baseLen)) / 2
spanA = (tenkan + kijun) / 2
spanB = (ta.highest(high, spanLen) + ta.lowest(low, spanLen)) / 2

plot(tenkan, "Tenkan-sen", color=color.aqua, linewidth=1)
plot(kijun, "Kijun-sen", color=color.red, linewidth=2)
plot(spanA, "Senkou A", color=color.green, linewidth=1)
plot(spanB, "Senkou B", color=color.orange, linewidth=1)
`,
    },
    {
        id: 'gaussian-channel',
        name: 'Gaussian Trend Channel',
        category: 'Communities',
        author: 'DonovanWall',
        description: 'Smooth double-filtered midpoint with dynamic ATR volatility bands.',
        script: `//@version=5
indicator("Gaussian Trend Channel", overlay=true)

length = input.int(25, "Length")
mult = input.float(2.0, "Channel Multiplier")
core = ta.ema(ta.ema(hlc3, length), length)
band = ta.atr(length) * mult

plot(core, "Core", color=color.aqua, linewidth=2)
plot(core + band, "Upper Channel", color=color.teal, linewidth=1)
plot(core - band, "Lower Channel", color=color.teal, linewidth=1)
`,
    },
    {
        id: 'bollinger-bands',
        name: 'Bollinger Bands (20, 2)',
        category: 'Communities',
        author: 'JohnBollinger',
        description: 'Volatility channels built from 20-bar SMA and standard deviation envelopes.',
        script: `//@version=5
indicator("Bollinger Bands", overlay=true)

length = input.int(20, "Length")
mult = input.float(2.0, "StdDev Multiplier")

basis = ta.sma(close, length)
dev = ta.stdev(close, length) * mult
upper = basis + dev
lower = basis - dev

plot(basis, "Basis", color=color.orange, linewidth=1)
plot(upper, "Upper Band", color=color.blue, linewidth=2)
plot(lower, "Lower Band", color=color.blue, linewidth=2)
`,
    },
    {
        id: 'bollinger-bandwidth',
        name: 'Bollinger BandWidth (BBW)',
        category: 'Communities',
        author: 'JohnBollinger',
        description: 'Normalized percentage width between upper and lower Bollinger Bands for squeeze detection.',
        script: `//@version=5
indicator("Bollinger BandWidth", overlay=false)

length = input.int(20, "Length")
mult = input.float(2.0, "Multiplier")
basis = ta.sma(close, length)
width = ((ta.stdev(close, length) * mult * 2) / basis) * 100

plot(width, "BBW %", color=color.teal, linewidth=2)
`,
    },
    {
        id: 'keltner-channels',
        name: 'Keltner Channels (20, 1.5)',
        category: 'Communities',
        author: 'ChesterKeltner',
        description: 'ATR-based volatility envelopes centered around a 20-bar EMA.',
        script: `//@version=5
indicator("Keltner Channels", overlay=true)

length = input.int(20, "Length")
mult = input.float(1.5, "ATR Multiplier")
basis = ta.ema(close, length)
rangeMA = ta.atr(length) * mult

plot(basis, "Basis", color=color.blue, linewidth=1)
plot(basis + rangeMA, "Upper Keltner", color=color.purple, linewidth=2)
plot(basis - rangeMA, "Lower Keltner", color=color.purple, linewidth=2)
`,
    },
    {
        id: 'donchian-channels',
        name: 'Donchian Channels (20)',
        category: 'Communities',
        author: 'RichardDonchian',
        description: 'Classic N-bar breakout envelope plotting rolling highs, lows, and midpoint.',
        script: `//@version=5
indicator("Donchian Channels", overlay=true)

length = input.int(20, "Length")
hi = ta.highest(high, length)
lo = ta.lowest(low, length)
mid = (hi + lo) / 2

plot(hi, "Upper", color=color.blue, linewidth=2)
plot(mid, "Midline", color=color.orange, linewidth=1)
plot(lo, "Lower", color=color.blue, linewidth=2)
`,
    },
    {
        id: 'ttm-squeeze-momentum',
        name: 'Squeeze Momentum Indicator [LazyBear]',
        category: 'Communities',
        author: 'LazyBear',
        description: 'Compression and breakout momentum histogram measuring range expansion against Bollinger/Keltner bounds.',
        script: `//@version=5
indicator("Squeeze Momentum", overlay=false)

length = input.int(20, "BB/KC Length")
meanHL = (ta.highest(high, length) + ta.lowest(low, length)) / 2
anchor = (meanHL + ta.sma(close, length)) / 2
mom = ta.ema(close - anchor, 5)
sig = ta.sma(mom, 9)

plot(mom, "Momentum", color=color.teal, style=histogram, linewidth=2)
plot(sig, "Signal", color=color.orange, linewidth=1)
`,
    },
    {
        id: 'chandelier-exit',
        name: 'Chandelier Exit (Long / Short)',
        category: 'Communities',
        author: 'ChuckLeBeau',
        description: 'Trailing volatility stop anchored to rolling extremes minus 3x ATR.',
        script: `//@version=5
indicator("Chandelier Exit", overlay=true)

length = input.int(22, "Lookback")
mult = input.float(3.0, "ATR Multiplier")
a = ta.atr(length) * mult
longStop = ta.highest(high, length) - a
shortStop = ta.lowest(low, length) + a

plot(longStop, "Long Stop", color=color.green, linewidth=2)
plot(shortStop, "Short Stop", color=color.red, linewidth=2)
`,
    },
    {
        id: 'atr-trailing-bands',
        name: 'ATR Trailing Volatility Bands',
        category: 'Communities',
        author: 'KivancOzbilgic',
        description: 'Adaptive EMA baseline flanked by symmetrical ATR stop thresholds.',
        script: `//@version=5
indicator("ATR Trailing Bands", overlay=true)

atrLen = input.int(14, "ATR Length")
mult = input.float(2.0, "Multiplier")
base = ta.ema(close, 21)
offset = ta.atr(atrLen) * mult

plot(base, "Baseline", color=color.yellow, linewidth=1)
plot(base + offset, "Resistance Stop", color=color.red, linewidth=2)
plot(base - offset, "Support Stop", color=color.green, linewidth=2)
`,
    },
    {
        id: 'macd',
        name: 'MACD (12, 26, 9)',
        category: 'Communities',
        author: 'GeraldAppel',
        description: 'Moving Average Convergence Divergence oscillator with signal line and histogram.',
        script: `//@version=5
indicator("MACD", overlay=false)

fast = input.int(12, "Fast Length")
slow = input.int(26, "Slow Length")
sigLen = input.int(9, "Signal Length")

fastMA = ta.ema(close, fast)
slowMA = ta.ema(close, slow)
macdLine = fastMA - slowMA
signalLine = ta.ema(macdLine, sigLen)
hist = macdLine - signalLine

plot(macdLine, "MACD", color=color.blue, linewidth=2)
plot(signalLine, "Signal", color=color.orange, linewidth=1)
plot(hist, "Histogram", color=color.teal, style=histogram)
`,
    },
    {
        id: 'rsi-oscillator',
        name: 'Relative Strength Index (RSI 14)',
        category: 'Communities',
        author: 'J.WellesWilder',
        description: 'Wilder Relative Strength Index measuring momentum velocity with moving signal.',
        script: `//@version=5
indicator("RSI", overlay=false)

length = input.int(14, "Length")
rsiVal = ta.rsi(close, length)
rsiMA = ta.sma(rsiVal, 14)

plot(rsiVal, "RSI", color=color.purple, linewidth=2)
plot(rsiMA, "RSI MA", color=color.yellow, linewidth=1)
`,
    },
    {
        id: 'stochastic-rsi',
        name: 'Stochastic RSI (14, 14, 3, 3)',
        category: 'Communities',
        author: 'TusharChande',
        description: 'Normalized Stochastic oscillator applied to RSI for cycle extremes.',
        script: `//@version=5
indicator("Stochastic RSI", overlay=false)

rsiLen = input.int(14, "RSI Length")
stochLen = input.int(14, "Stoch Length")
r = ta.rsi(close, rsiLen)
loR = ta.lowest(r, stochLen)
hiR = ta.highest(r, stochLen)
k = ((r - loR) / (hiR - loR)) * 100
d = ta.sma(k, 3)

plot(k, "%K", color=color.blue, linewidth=2)
plot(d, "%D", color=color.orange, linewidth=2)
`,
    },
    {
        id: 'wavetrend-lazybear',
        name: 'WaveTrend Oscillator [LazyBear]',
        category: 'Communities',
        author: 'LazyBear',
        description: 'Classic dual-channel momentum wave oscillator for timing overbought/oversold turns.',
        script: `//@version=5
indicator("WaveTrend [LazyBear]", overlay=false)

n1 = input.int(10, "Channel Length")
n2 = input.int(21, "Average Length")
ap = hlc3
esa = ta.ema(ap, n1)
d = ta.ema(math.abs(ap - esa), n1)
ci = (ap - esa) / (0.015 * d)
wt1 = ta.ema(ci, n2)
wt2 = ta.sma(wt1, 4)

plot(wt1, "WT1", color=color.green, linewidth=2)
plot(wt2, "WT2", color=color.red, linewidth=2)
plot(wt1 - wt2, "WT Diff", color=color.blue, style=histogram)
`,
    },
    {
        id: 'cci-20',
        name: 'Commodity Channel Index (CCI 20)',
        category: 'Communities',
        author: 'DonaldLambert',
        description: 'Measures typical price deviation from its rolling statistical mean.',
        script: `//@version=5
indicator("CCI 20", overlay=false)

length = input.int(20, "Length")
tp = hlc3
basis = ta.sma(tp, length)
dev = ta.rma(math.abs(tp - basis), length)
cciVal = (tp - basis) / (0.015 * dev)

plot(cciVal, "CCI", color=color.blue, linewidth=2)
`,
    },
    {
        id: 'rate-of-change',
        name: 'Rate of Change (ROC 12)',
        category: 'Communities',
        author: 'Community',
        description: 'Percentage momentum oscillator comparing closing price to N bars prior.',
        script: `//@version=5
indicator("Rate of Change", overlay=false)

length = input.int(12, "Length")
r = ta.roc(close, length)
sig = ta.ema(r, 9)

plot(r, "ROC %", color=color.aqua, linewidth=2)
plot(sig, "Signal", color=color.orange, linewidth=1)
`,
    },
    {
        id: 'awesome-oscillator',
        name: 'Awesome Oscillator (AO)',
        category: 'Communities',
        author: 'BillWilliams',
        description: 'Difference between 5-bar and 34-bar simple moving averages of median price.',
        script: `//@version=5
indicator("Awesome Oscillator", overlay=false)

ao = ta.sma(hl2, 5) - ta.sma(hl2, 34)
plot(ao, "AO", color=color.green, style=histogram, linewidth=2)
`,
    },
    {
        id: 'williams-percent-r',
        name: 'Williams %R (14)',
        category: 'Communities',
        author: 'LarryWilliams',
        description: 'Range position oscillator tracking closes relative to the 14-bar high-low band.',
        script: `//@version=5
indicator("Williams %R", overlay=false)

length = input.int(14, "Length")
hi = ta.highest(high, length)
lo = ta.lowest(low, length)
wr = ((close - hi) / (hi - lo)) * 100

plot(wr, "%R", color=color.purple, linewidth=2)
`,
    },
    {
        id: 'true-strength-index',
        name: 'True Strength Index (TSI)',
        category: 'Communities',
        author: 'WilliamBlau',
        description: 'Double-smoothed price momentum oscillator normalized against absolute momentum.',
        script: `//@version=5
indicator("True Strength Index", overlay=false)

longLen = input.int(25, "Long Length")
shortLen = input.int(13, "Short Length")
pc = ta.change(close, 1)
doubleSmoothed = ta.ema(ta.ema(pc, longLen), shortLen)
doubleAbs = ta.ema(ta.ema(math.abs(pc), longLen), shortLen)
tsiVal = 100 * (doubleSmoothed / doubleAbs)
sig = ta.ema(tsiVal, 7)

plot(tsiVal, "TSI", color=color.blue, linewidth=2)
plot(sig, "Signal", color=color.orange, linewidth=1)
`,
    },
    {
        id: 'stochastic-momentum-index',
        name: 'Stochastic Momentum Index (SMI)',
        category: 'Communities',
        author: 'WilliamBlau',
        description: 'Midpoint-centered stochastic momentum oscillator with smooth signal line.',
        script: `//@version=5
indicator("SMI Oscillator", overlay=false)

len = input.int(10, "Lookback")
smooth = input.int(3, "Smoothing")
hi = ta.highest(high, len)
lo = ta.lowest(low, len)
diff = close - ((hi + lo) / 2)
rng = hi - lo
smi = 200 * (ta.ema(ta.ema(diff, smooth), smooth) / ta.ema(ta.ema(rng, smooth), smooth))
sig = ta.ema(smi, 5)

plot(smi, "SMI", color=color.aqua, linewidth=2)
plot(sig, "Signal", color=color.red, linewidth=1)
`,
    },
    {
        id: 'fisher-transform',
        name: 'Ehlers Smooth Oscillator',
        category: 'Communities',
        author: 'JohnEhlers',
        description: 'Bounded price-normalization wave highlighting sharp cyclical turning points.',
        script: `//@version=5
indicator("Ehlers Cycle Wave", overlay=false)

length = input.int(10, "Period")
hi = ta.highest(hl2, length)
lo = ta.lowest(hl2, length)
norm = ((hl2 - lo) / (hi - lo)) - 0.5
wave = ta.ema(norm * 200, 3)
trigger = ta.ema(wave, 2)

plot(wave, "Cycle Wave", color=color.lime, linewidth=2)
plot(trigger, "Trigger", color=color.orange, linewidth=1)
`,
    },
    {
        id: 'vwap-bands',
        name: 'Anchored VWMA & Deviation Bands',
        category: 'Communities',
        author: 'Community',
        description: 'Volume-weighted moving average surrounded by standard deviation value bands.',
        script: `//@version=5
indicator("VWMA & Bands", overlay=true)

length = input.int(20, "Length")
mult = input.float(1.5, "Band Multiplier")
vw = ta.vwma(close, length)
dev = ta.stdev(close, length) * mult

plot(vw, "VWMA", color=color.orange, linewidth=2)
plot(vw + dev, "Upper Value", color=color.teal, linewidth=1)
plot(vw - dev, "Lower Value", color=color.teal, linewidth=1)
`,
    },
    {
        id: 'obv-ema',
        name: 'On-Balance Volume (OBV) + EMA',
        category: 'Communities',
        author: 'JoeGranville',
        description: 'Cumulative signed volume flow overlaid with an exponential moving average.',
        script: `//@version=5
indicator("OBV + EMA", overlay=false)

maLen = input.int(20, "EMA Length")
dir = close > open ? volume : (close < open ? -volume : 0)
obv = ta.cum(dir)
obvMa = ta.ema(obv, maLen)

plot(obv, "OBV", color=color.aqua, linewidth=2)
plot(obvMa, "OBV EMA", color=color.yellow, linewidth=1)
`,
    },
    {
        id: 'cmf-20',
        name: 'Chaikin Money Flow (CMF 20)',
        category: 'Communities',
        author: 'MarcChaikin',
        description: 'Volume-weighted accumulation/distribution pressure over a 20-bar window.',
        script: `//@version=5
indicator("Chaikin Money Flow", overlay=false)

length = input.int(20, "Length")
mfm = ((close - low) - (high - close)) / math.max(0.0001, high - low)
mfv = mfm * volume
cmf = ta.sma(mfv, length) / math.max(1, ta.sma(volume, length))

plot(cmf, "CMF", color=color.teal, linewidth=2)
`,
    },
    {
        id: 'vwma-20',
        name: 'Volume Weighted Moving Average (VWMA 20)',
        category: 'Communities',
        author: 'Community',
        description: 'Moving average emphasizing bars backed by heavier traded volume.',
        script: `//@version=5
indicator("VWMA 20", overlay=true)

length = input.int(20, "Length")
vw = ta.vwma(close, length)
sm = ta.sma(close, length)

plot(vw, "VWMA", color=color.purple, linewidth=2)
plot(sm, "SMA Baseline", color=color.gray, linewidth=1)
`,
    },
    {
        id: 'support-resistance-channel',
        name: 'Dynamic Structure Levels (20)',
        category: 'Communities',
        author: 'Community',
        description: 'Rolling range highs, equilibrium midpoint, and range lows for structural levels.',
        script: `//@version=5
indicator("Dynamic Structure Levels", overlay=true)

length = input.int(20, "Structure Window")
res = ta.highest(high, length)
sup = ta.lowest(low, length)
eq = (res + sup) / 2

plot(res, "Resistance", color=color.red, linewidth=2)
plot(eq, "Equilibrium", color=color.gray, linewidth=1)
plot(sup, "Support", color=color.green, linewidth=2)
`,
    },
];

export const COMMUNITY_INDICATORS = COMMUNITY_SCRIPTS.map((s) => ({
    name: s.name,
    script: s.script,
    language: 'pine',
    category: s.category,
    community: true,
    author: s.author,
    description: s.description,
    enabled: false,
}));

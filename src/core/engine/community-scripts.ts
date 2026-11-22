// Built-in library of popular TradingView-style community scripts written in Pine Script.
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
        category: 'TradingView Community',
        author: 'LuxAlgo',
        description: 'Algorithmic confirmation signals with dynamic trend tracking and volatility envelopes.',
        script: `//@version=5
indicator("LuxAlgo: Signals & Overlays", overlay=true)

length = input.int(14, "Signal Sensitivity")
smooth = input.int(3, "Signal Smoothing")

trend = ta.ema(close, length)
upper = trend + ta.stdev(close, length) * 1.5
lower = trend - ta.stdev(close, length) * 1.5

plot(trend, "Trend Line", color=color.blue, linewidth=2)
plot(upper, "Bullish Band", color=color.green, linewidth=1)
plot(lower, "Bearish Band", color=color.red, linewidth=1)
`,
    },
    {
        id: 'supertrend',
        name: 'Supertrend Indicator',
        category: 'TradingView Community',
        author: 'KivancOzbilgic',
        description: 'ATR-based trend-following indicator identifying market regime changes.',
        script: `//@version=5
indicator("Supertrend", overlay=true)

atrPeriod = input.int(10, "ATR Period")
factor = input.int(3, "Factor")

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
        category: 'TradingView Community',
        author: 'TradingView',
        description: 'Classic 4-period exponential moving average ribbon displaying trend momentum.',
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
        id: 'bollinger-bands-rsi',
        name: 'Bollinger Bands & RSI',
        category: 'TradingView Community',
        author: 'JohnBollinger',
        description: 'Volatility channels with standard deviation bands and mean reversion baseline.',
        script: `//@version=5
indicator("Bollinger Bands", overlay=true)

length = input.int(20, "Length")
mult = input.int(2, "StdDev Multiplier")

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
        id: 'macd',
        name: 'MACD (Moving Average Convergence Divergence)',
        category: 'TradingView Community',
        author: 'TradingView',
        description: 'Trend-following momentum oscillator reflecting the relationship between two moving averages.',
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
        id: 'rsi-divergence',
        name: 'RSI Oscillator',
        category: 'TradingView Community',
        author: 'J.WellesWilder',
        description: 'Relative Strength Index measuring the speed and change of price movements.',
        script: `//@version=5
indicator("RSI", overlay=false)

length = input.int(14, "Length")
rsiVal = ta.rsi(close, length)

plot(rsiVal, "RSI", color=color.purple, linewidth=2)
`,
    },
];

export const COMMUNITY_INDICATORS = COMMUNITY_SCRIPTS.map((s) => ({
    name: s.name,
    script: s.script,
    language: 'pine',
    category: s.category,
    description: s.description,
}));

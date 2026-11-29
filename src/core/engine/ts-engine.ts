// TypeScript / JavaScript Indicator Engine — executes TypeScript or JS indicator
// scripts against Vela's `ScriptingEngine` port. Designed as a Pine-friendly TS blend:
// users can paste Pine-converted TypeScript (using `indicator()`, `input.int/float/bool/string()`,
// `ta.sma/ema/rsi/macd/atr/stdev/highest/lowest/crossover/crossunder()`, `plot()`,
// `color.*`, and built-in series `open/high/low/close/volume/hl2/hlc3/ohlc4/time/bar_index`)
// or write standard TypeScript/JS over `bars`.
import type {
    ScriptingEngine,
    PreparedScript,
    ExecutionRequest,
    ExecutionHandlers,
    ExecutionSession,
    EngineContextSnapshot,
    ContextSelect,
    InputSchema,
    InputValue,
    IndicatorModel,
    LineLikeKind,
    LineLikeSeries,
    OHLCV,
} from '../../plugin';
import { stableSeriesId, ACCENT, CATEGORICAL } from '../../plugin';

const PINE_COLORS: Record<string, string> = {
    blue: '#2962ff', // palette-exempt: standard chart color
    navy: '#1848cc', // palette-exempt: standard chart color
    teal: '#00897b', // palette-exempt: standard chart color
    green: '#089981', // palette-exempt: standard chart color
    olive: '#43a047', // palette-exempt: standard chart color
    lime: '#00e676', // palette-exempt: standard chart color
    yellow: '#fbc02d', // palette-exempt: standard chart color
    orange: '#ff9800', // palette-exempt: standard chart color
    red: '#f23645', // palette-exempt: standard chart color
    maroon: '#880e4f', // palette-exempt: standard chart color
    fuchsia: '#e040fb', // palette-exempt: standard chart color
    purple: '#9c27b0', // palette-exempt: standard chart color
    aqua: '#00bcd4', // palette-exempt: standard chart color
    white: '#ffffff',
    gray: '#787b86', // palette-exempt: standard chart color
    black: '#131722', // palette-exempt: standard chart color
};

/**
 * Strip common TypeScript syntax (type annotations, interfaces, type aliases, `as` casts,
 * `export` modifiers) so the script can be evaluated directly as JavaScript without
 * external compiler dependencies.
 */
export function transpileTsToJs(source: string): string {
    let out = source
        .replace(/^\s*(?:export\s+)?interface\s+[A-Za-z_$][\w$]*[^{]*\{[^}]*\}\s*;?/gm, '')
        .replace(/^\s*(?:export\s+)?type\s+[A-Za-z_$][\w$]*(?:\s*<[^>]*>)?\s*=\s*[^;]+;/gm, '');

    out = out.replace(/^\s*export\s+(?=(?:const|let|var|function|async)\b)/gm, '');
    out = out.replace(/\s+as\s+(?:const|[A-Za-z_$][\w$.<>[\]|&\s]*(?=[,;)\]}\n]))/g, '');
    out = out.replace(
        /(\b(?:const|let|var)\s+[A-Za-z_$][\w$]*)\s*:\s*[A-Za-z_$][\w$.<>[\]|&\s]*(?=\s*(?:=|;|,|\n))/g,
        '$1',
    );
    out = out.replace(
        /(function\s+[A-Za-z_$][\w$]*\s*\([^)]*\)|(?:\([^)]*\)))\s*:\s*[A-Za-z_$][\w$.<>[\]|&\s]*(?=\s*(?:\{|=>))/g,
        '$1',
    );
    out = out.replace(
        /([(,]\s*[A-Za-z_$][\w$]*\??)\s*:\s*[A-Za-z_$][\w$.<>[\]|&\s]*(?=\s*[,)=])/g,
        '$1',
    );
    return out;
}

// ── TA helpers (Pine-compatible series math) ──────────────────────────────────

function sma(src: number[], len: number): number[] {
    const n = Math.max(1, Math.floor(len));
    const out = new Array<number>(src.length).fill(NaN);
    let sum = 0;
    let valid = 0;
    for (let i = 0; i < src.length; i++) {
        const v = src[i]!;
        if (Number.isFinite(v)) { sum += v; valid++; }
        if (i >= n) {
            const old = src[i - n]!;
            if (Number.isFinite(old)) { sum -= old; valid--; }
        }
        if (i >= n - 1 && valid === n) out[i] = sum / n;
    }
    return out;
}

function ema(src: number[], len: number): number[] {
    const n = Math.max(1, Math.floor(len));
    const k = 2 / (n + 1);
    const out = new Array<number>(src.length).fill(NaN);
    let prev = NaN;
    for (let i = 0; i < src.length; i++) {
        const v = src[i]!;
        if (!Number.isFinite(v)) continue;
        prev = Number.isFinite(prev) ? v * k + prev * (1 - k) : v;
        out[i] = prev;
    }
    return out;
}

function rma(src: number[], len: number): number[] {
    const n = Math.max(1, Math.floor(len));
    const alpha = 1 / n;
    const out = new Array<number>(src.length).fill(NaN);
    let prev = NaN;
    for (let i = 0; i < src.length; i++) {
        const v = src[i]!;
        if (!Number.isFinite(v)) continue;
        prev = Number.isFinite(prev) ? alpha * v + (1 - alpha) * prev : v;
        out[i] = prev;
    }
    return out;
}

function rsi(src: number[], len: number): number[] {
    const n = Math.max(1, Math.floor(len));
    const gains = new Array<number>(src.length).fill(0);
    const losses = new Array<number>(src.length).fill(0);
    for (let i = 1; i < src.length; i++) {
        const d = src[i]! - src[i - 1]!;
        gains[i] = d > 0 ? d : 0;
        losses[i] = d < 0 ? -d : 0;
    }
    const avgG = rma(gains, n);
    const avgL = rma(losses, n);
    return src.map((_, i) => {
        if (i < n) return NaN;
        const l = avgL[i]!;
        if (l === 0) return 100;
        const rs = avgG[i]! / l;
        return 100 - 100 / (1 + rs);
    });
}

function stdev(src: number[], len: number): number[] {
    const n = Math.max(1, Math.floor(len));
    const mean = sma(src, n);
    return src.map((_, i) => {
        const m = mean[i]!;
        if (!Number.isFinite(m) || i < n - 1) return NaN;
        let sq = 0;
        for (let j = i - n + 1; j <= i; j++) {
            const d = src[j]! - m;
            sq += d * d;
        }
        return Math.sqrt(sq / n);
    });
}

function highest(src: number[], len: number): number[] {
    const n = Math.max(1, Math.floor(len));
    return src.map((_, i) => {
        if (i < n - 1) return NaN;
        let m = -Infinity;
        for (let j = i - n + 1; j <= i; j++) if (src[j]! > m) m = src[j]!;
        return m;
    });
}

function lowest(src: number[], len: number): number[] {
    const n = Math.max(1, Math.floor(len));
    return src.map((_, i) => {
        if (i < n - 1) return NaN;
        let m = Infinity;
        for (let j = i - n + 1; j <= i; j++) if (src[j]! < m) m = src[j]!;
        return m;
    });
}

function atr(bars: readonly OHLCV[], len: number): number[] {
    const tr = bars.map((b, i) => {
        if (i === 0) return b.high - b.low;
        const pc = bars[i - 1]!.close;
        return Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
    });
    return rma(tr, len);
}

function macd(src: number[], fast = 12, slow = 26, sig = 9): [number[], number[], number[]] {
    const f = ema(src, fast);
    const s = ema(src, slow);
    const line = src.map((_, i) => f[i]! - s[i]!);
    const signal = ema(line, sig);
    const hist = src.map((_, i) => line[i]! - signal[i]!);
    return [line, signal, hist];
}

function bb(src: number[], len = 20, mult = 2): [number[], number[], number[]] {
    const basis = sma(src, len);
    const dev = stdev(src, len);
    const upper = basis.map((m, i) => m + mult * dev[i]!);
    const lower = basis.map((m, i) => m - mult * dev[i]!);
    return [basis, upper, lower];
}

function crossover(a: number[], b: number[] | number): boolean[] {
    return a.map((v, i) => {
        if (i === 0) return false;
        const bCur = typeof b === 'number' ? b : b[i]!;
        const bPrev = typeof b === 'number' ? b : b[i - 1]!;
        return a[i - 1]! <= bPrev && v > bCur;
    });
}

function crossunder(a: number[], b: number[] | number): boolean[] {
    return a.map((v, i) => {
        if (i === 0) return false;
        const bCur = typeof b === 'number' ? b : b[i]!;
        const bPrev = typeof b === 'number' ? b : b[i - 1]!;
        return a[i - 1]! >= bPrev && v < bCur;
    });
}

function change(src: number[], len = 1): number[] {
    const n = Math.max(1, Math.floor(len));
    return src.map((v, i) => (i >= n ? v - src[i - n]! : NaN));
}

function compileAndRun(
    jsCode: string,
    instanceId: string,
    bars: readonly OHLCV[],
    inputOverrides: Record<string, InputValue>,
): { title: string; overlay: boolean; inputs: InputSchema[]; series: LineLikeSeries[] } {
    let title = 'TypeScript Indicator';
    let overlay = true;
    const inputs: InputSchema[] = [];
    const seenInputs = new Set<string>();
    const series: LineLikeSeries[] = [];

    const open = bars.map((b) => b.open);
    const high = bars.map((b) => b.high);
    const low = bars.map((b) => b.low);
    const close = bars.map((b) => b.close);
    const volume = bars.map((b) => b.volume ?? 0);
    const time = bars.map((b) => b.time);
    const hl2 = bars.map((b) => (b.high + b.low) / 2);
    const hlc3 = bars.map((b) => (b.high + b.low + b.close) / 3);
    const ohlc4 = bars.map((b) => (b.open + b.high + b.low + b.close) / 4);
    const bar_index = bars.map((_, i) => i);

    const indicator = (name: string, opts?: { overlay?: boolean; shorttitle?: string }): void => {
        title = name || title;
        if (opts && typeof opts.overlay === 'boolean') overlay = opts.overlay;
    };

    const registerInput = <T extends InputValue>(
        key: string,
        type: InputSchema['type'],
        defval: T,
        label?: string,
        extra?: Partial<InputSchema>,
    ): T => {
        if (!seenInputs.has(key)) {
            seenInputs.add(key);
            inputs.push({ key, title: label ?? key, type, defval, ...extra } as InputSchema);
        }
        return (key in inputOverrides ? inputOverrides[key] : defval) as T;
    };

    let autoInputIdx = 0;
    const nextKey = (label?: string): string => {
        autoInputIdx += 1;
        return label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '_') : `in_${autoInputIdx}`;
    };

    const input = {
        int: (defval: number, label?: string, opts?: { min?: number; max?: number; step?: number }) =>
            registerInput(nextKey(label), 'int', defval, label, opts),
        float: (defval: number, label?: string, opts?: { min?: number; max?: number; step?: number }) =>
            registerInput(nextKey(label), 'float', defval, label, opts),
        bool: (defval: boolean, label?: string) =>
            registerInput(nextKey(label), 'bool', defval, label),
        string: (defval: string, label?: string, opts?: { options?: string[] }) =>
            registerInput(nextKey(label), 'string', defval, label, opts),
    };

    const plot = (
        values: number[] | number,
        opts?: string | { title?: string; color?: string; width?: number; linewidth?: number; style?: LineLikeKind },
    ): void => {
        const ordinal = series.length;
        const cfg = typeof opts === 'string' ? { title: opts } : (opts ?? {});
        const plotTitle = cfg.title ?? `Plot ${ordinal + 1}`;
        const color = cfg.color ?? (ordinal === 0 ? ACCENT : CATEGORICAL[ordinal % CATEGORICAL.length]!);
        const width = cfg.width ?? cfg.linewidth ?? 2;
        const kind: LineLikeKind = cfg.style ?? 'line';
        const arr = typeof values === 'number' ? new Array<number>(bars.length).fill(values) : values;
        const points = bars.map((b, i) => ({
            time: b.time,
            value: Number.isFinite(arr[i]!) ? arr[i]! : null,
        }));
        series.push({
            id: stableSeriesId({ instanceId, kind, title: plotTitle, ordinal }),
            title: plotTitle,
            paneId: '',
            kind,
            points,
            style: { color, width, lineStyle: 'solid' },
        });
    };

    const hline = (price: number, label?: string, color?: string): void => {
        plot(price, { title: label ?? `Level ${price}`, color: color ?? PINE_COLORS.gray!, width: 1 });
    };

    const color = {
        ...PINE_COLORS,
        new: (hex: string, _transp?: number) => hex,
    };

    const ta = {
        sma,
        ema,
        rma,
        rsi,
        stdev,
        highest,
        lowest,
        atr: (len: number) => atr(bars, len),
        macd,
        bb,
        crossover,
        crossunder,
        change,
    };

    const math = {
        abs: (x: number[] | number) => (typeof x === 'number' ? Math.abs(x) : x.map((v) => Math.abs(v))),
        max: Math.max,
        min: Math.min,
        round: Math.round,
        floor: Math.floor,
        ceil: Math.ceil,
        sqrt: Math.sqrt,
        pow: Math.pow,
        log: Math.log,
        sign: Math.sign,
    };

    const fn = new Function(
        'bars', 'open', 'high', 'low', 'close', 'volume', 'time',
        'hl2', 'hlc3', 'ohlc4', 'bar_index',
        'indicator', 'input', 'plot', 'hline', 'ta', 'math', 'color', 'na',
        jsCode,
    );
    fn(
        bars, open, high, low, close, volume, time,
        hl2, hlc3, ohlc4, bar_index,
        indicator, input, plot, hline, ta, math, color, NaN,
    );

    return { title, overlay, inputs, series };
}

interface PreparedTsProgram {
    js: string;
    inputs: InputSchema[];
    title: string;
    overlay: boolean;
}

/**
 * TypeScript / JavaScript indicator engine implementing Vela's `ScriptingEngine` port.
 */
export class TsScriptEngine implements ScriptingEngine {
    readonly language = 'ts';
    readonly capabilities = { streaming: false, visibleRange: false, inputs: true };

    async prepare(source: string, instanceId: string): Promise<PreparedScript> {
        const js = transpileTsToJs(source);
        const dummy: OHLCV[] = [
            { time: 1, open: 100, high: 101, low: 99, close: 100, volume: 1 },
            { time: 2, open: 100, high: 102, low: 99, close: 101, volume: 1 },
        ];
        const res = compileAndRun(js, instanceId, dummy, {});
        const token: PreparedTsProgram = { js, inputs: res.inputs, title: res.title, overlay: res.overlay };
        return {
            language: this.language,
            inputs: res.inputs,
            meta: { title: res.title, overlay: res.overlay },
            reactsToViewport: false,
            token,
        };
    }

    execute(req: ExecutionRequest, handlers: ExecutionHandlers): ExecutionSession {
        const program = req.prepared.token as PreparedTsProgram;
        const instanceId = req.prepared.meta.title;
        const values: Record<string, InputValue> = {
            ...Object.fromEntries(program.inputs.map((i) => [i.key, i.defval])),
            ...req.inputs,
        };
        let snapshot: EngineContextSnapshot | null = null;
        let stopped = false;

        const run = (): void => {
            if (stopped) return;
            const bars = req.getBars?.() ?? req.bars;
            try {
                const res = compileAndRun(program.js, instanceId, bars, values);
                const model: IndicatorModel = {
                    id: instanceId,
                    title: res.title,
                    overlay: res.overlay,
                    paneHint: res.overlay ? 'price' : 'new',
                    series: res.series,
                    fills: [],
                    backgrounds: [],
                    priceLines: [],
                    inputs: program.inputs,
                    inputValues: values,
                };
                snapshot = {
                    language: this.language,
                    phase: 'idle',
                    barIndex: bars.length - 1,
                    meta: { title: res.title, overlay: res.overlay },
                    plots: Object.fromEntries(res.series.map((s) => [s.title, s.points.map((p) => ({ time: p.time, value: p.value }))])),
                    variables: { ...values },
                    warnings: [],
                };
                handlers.onModel(model);
                handlers.onDone?.();
            } catch (err) {
                handlers.onError?.(err instanceof Error ? err : new Error(String(err)));
            }
        };

        run();

        return {
            getContext: (select?: ContextSelect) => {
                if (!snapshot || !select) return Promise.resolve(snapshot);
                const picked = Object.fromEntries(select.map((k) => [k, snapshot![k]]));
                return Promise.resolve({ ...snapshot, ...picked });
            },
            stop: () => {
                stopped = true;
            },
            update: (next) => {
                Object.assign(values, next);
                run();
            },
            setVisibleRange: () => {},
            notifyBars: (reason) => {
                if (reason !== 'backfill') run();
            },
        };
    }
}

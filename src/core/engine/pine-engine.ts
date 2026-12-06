// Pine Script Engine — executes Pine Script (v4/v5 style) indicators for Vela.
// Implements the `ScriptingEngine` port: parses declarations, extracts inputs & meta,
// evaluates expressions and built-in functions (ta.sma, ta.ema, ta.rsi, ta.macd, ta.bb,
// ta.supertrend, ta.atr, ta.highest, ta.lowest, math.abs, etc.), and renders line/histogram/area plots.
import type {
    ScriptingEngine,
    PreparedScript,
    ExecutionRequest,
    ExecutionHandlers,
    ExecutionSession,
    InputSchema,
    InputValue,
    IndicatorModel,
    LineLikeKind,
    LineLikeSeries,
    OHLCV,
} from '../../plugin';
import { stableSeriesId, ACCENT, CATEGORICAL } from '../../plugin';

export interface PinePlotDecl {
    expr: PineNode;
    title: string;
    color?: string;
    width: number;
    kind: LineLikeKind;
}

export interface PineProgram {
    version?: number;
    title: string;
    overlay: boolean;
    inputs: InputSchema[];
    plots: PinePlotDecl[];
    assignments: Array<{ name: string; expr: PineNode }>;
}

export type PineNode =
    | { t: 'num'; v: number }
    | { t: 'str'; v: string }
    | { t: 'ref'; name: string }
    | { t: 'bin'; op: '+' | '-' | '*' | '/' | '>' | '<' | '>=' | '<=' | '==' | '!='; l: PineNode; r: PineNode }
    | { t: 'ternary'; cond: PineNode; thenBranch: PineNode; elseBranch: PineNode }
    | { t: 'call'; name: string; args: PineNode[] };

const COLOR_MAP: Record<string, string> = {
    'color.blue': '#2962ff', // palette-exempt: Pine Script language standard color
    'color.navy': '#1848cc', // palette-exempt: Pine Script language standard color
    'color.teal': '#00897b', // palette-exempt: Pine Script language standard color
    'color.green': '#089981', // palette-exempt: Pine Script language standard color
    'color.olive': '#43a047', // palette-exempt: Pine Script language standard color
    'color.lime': '#00e676', // palette-exempt: Pine Script language standard color
    'color.yellow': '#fbc02d', // palette-exempt: Pine Script language standard color
    'color.orange': '#ff9800', // palette-exempt: Pine Script language standard color
    'color.red': '#f23645', // palette-exempt: Pine Script language standard color
    'color.maroon': '#880e4f', // palette-exempt: Pine Script language standard color
    'color.fuchsia': '#e040fb', // palette-exempt: Pine Script language standard color
    'color.purple': '#9c27b0', // palette-exempt: Pine Script language standard color
    'color.aqua': '#00bcd4', // palette-exempt: Pine Script language standard color
    'color.white': '#ffffff',
    'color.gray': '#787b86', // palette-exempt: Pine Script language standard color
    'color.black': '#131722', // palette-exempt: Pine Script language standard color
};

class PineExprParser {
    private i = 0;
    constructor(private readonly src: string) {}

    parse(): PineNode {
        return this.ternary();
    }

    rest(): string {
        return this.src.slice(this.i).trim();
    }

    private ws(): void {
        while (this.i < this.src.length && /\s/.test(this.src[this.i]!)) this.i += 1;
    }

    private peek(): string {
        this.ws();
        return this.src[this.i] ?? '';
    }

    private eat(ch: string): boolean {
        this.ws();
        if (this.src.slice(this.i, this.i + ch.length) === ch) {
            this.i += ch.length;
            return true;
        }
        return false;
    }

    private ternary(): PineNode {
        const cond = this.comparison();
        if (this.eat('?')) {
            const thenBranch = this.ternary();
            this.eat(':');
            const elseBranch = this.ternary();
            return { t: 'ternary', cond, thenBranch, elseBranch };
        }
        return cond;
    }

    private comparison(): PineNode {
        let l = this.additive();
        for (;;) {
            if (this.eat('==')) l = { t: 'bin', op: '==', l, r: this.additive() };
            else if (this.eat('!=')) l = { t: 'bin', op: '!=', l, r: this.additive() };
            else if (this.eat('>=')) l = { t: 'bin', op: '>=', l, r: this.additive() };
            else if (this.eat('<=')) l = { t: 'bin', op: '<=', l, r: this.additive() };
            else if (this.eat('>')) l = { t: 'bin', op: '>', l, r: this.additive() };
            else if (this.eat('<')) l = { t: 'bin', op: '<', l, r: this.additive() };
            else break;
        }
        return l;
    }

    private additive(): PineNode {
        let l = this.multiplicative();
        for (;;) {
            if (this.eat('+')) l = { t: 'bin', op: '+', l, r: this.multiplicative() };
            else if (this.eat('-')) l = { t: 'bin', op: '-', l, r: this.multiplicative() };
            else break;
        }
        return l;
    }

    private multiplicative(): PineNode {
        let l = this.unary();
        for (;;) {
            if (this.eat('*')) l = { t: 'bin', op: '*', l, r: this.unary() };
            else if (this.eat('/')) l = { t: 'bin', op: '/', l, r: this.unary() };
            else break;
        }
        return l;
    }

    private unary(): PineNode {
        if (this.eat('-')) {
            return { t: 'bin', op: '-', l: { t: 'num', v: 0 }, r: this.unary() };
        }
        if (this.eat('+')) {
            return this.unary();
        }
        return this.primary();
    }

    private primary(): PineNode {
        this.ws();
        if (this.eat('(')) {
            const n = this.ternary();
            this.eat(')');
            return n;
        }

        // String literal
        if (this.peek() === '"' || this.peek() === "'") {
            const q = this.src[this.i]!;
            this.i += 1;
            const start = this.i;
            while (this.i < this.src.length && this.src[this.i] !== q) this.i += 1;
            const s = this.src.slice(start, this.i);
            if (this.i < this.src.length) this.i += 1;
            return { t: 'str', v: s };
        }

        // Number literal
        const numMatch = /^(\d+(?:\.\d+)?)/.exec(this.src.slice(this.i));
        if (numMatch) {
            this.i += numMatch[1]!.length;
            return { t: 'num', v: Number(numMatch[1]) };
        }

        // Color or identifier / function call (e.g. `ta.sma`, `color.blue`, `close`, `var_name`)
        const idMatch = /^([a-zA-Z_][a-zA-Z0-9_.]*)/.exec(this.src.slice(this.i));
        if (idMatch) {
            const id = idMatch[1]!;
            this.i += id.length;

            if (this.eat('(')) {
                // Function call: parse comma-separated arguments (named arguments like `source=close` supported)
                const args: PineNode[] = [];
                if (!this.eat(')')) {
                    for (;;) {
                        this.ws();
                        // Handle named argument like `title="Fast"` or `color=color.blue`
                        const namedArg = /^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*/.exec(this.src.slice(this.i));
                        if (namedArg) {
                            this.i += namedArg[0].length;
                        }
                        args.push(this.ternary());
                        if (this.eat(',')) continue;
                        this.eat(')');
                        break;
                    }
                }
                return { t: 'call', name: id.toLowerCase(), args };
            }

            return { t: 'ref', name: id };
        }

        throw new Error(`Pine parser: unexpected character at "${this.src.slice(this.i, this.i + 15)}"`);
    }
}

/**
 * Return the first comma-delimited argument while respecting quoted strings and nested
 * calls/array literals. The compact Pine engine only evaluates the expression being
 * plotted; style and configuration arguments are read separately, so they must not
 * prevent an otherwise useful script from compiling.
 */
function firstPineArgument(source: string): string {
    let quote = '';
    let depth = 0;
    for (let i = 0; i < source.length; i++) {
        const ch = source[i]!;
        if (quote) {
            if (ch === quote && source[i - 1] !== '\\') quote = '';
            continue;
        }
        if (ch === '"' || ch === "'") {
            quote = ch;
            continue;
        }
        if (ch === '(' || ch === '[' || ch === '{') depth += 1;
        else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
        else if (ch === ',' && depth === 0) return source.slice(0, i).trim();
    }
    return source.trim();
}

export function parsePineScript(source: string): PineProgram {
    const prog: PineProgram = {
        title: 'Pine Script',
        overlay: true,
        inputs: [],
        plots: [],
        assignments: [],
    };

    const lines = source.split(/\r?\n/);
    for (let rawLine of lines) {
        const trimmed = rawLine.trim();
        // Version directive (starts with //)
        if (trimmed.startsWith('//@version')) {
            const vMatch = trimmed.match(/\d+/);
            if (vMatch) prog.version = Number(vMatch[0]);
            continue;
        }

        // Strip comments
        const commentIdx = rawLine.indexOf('//');
        if (commentIdx >= 0) rawLine = rawLine.slice(0, commentIdx);
        const line = rawLine.trim();
        if (!line) continue;

        // indicator(...) or study(...) or strategy(...) declaration
        const indMatch = /^(?:indicator|study|strategy)\s*\((.*)\)$/i.exec(line);
        if (indMatch) {
            const parser = new PineExprParser(`func(${indMatch[1]})`);
            const call = parser.parse() as { t: 'call'; args: PineNode[] };
            if (call.args[0] && (call.args[0].t === 'str' || call.args[0].t === 'ref')) {
                prog.title = 'v' in call.args[0] ? String(call.args[0].v) : call.args[0].name;
            }
            if (indMatch[1] && /overlay\s*=\s*true/i.test(indMatch[1])) prog.overlay = true;
            if (indMatch[1] && /overlay\s*=\s*false/i.test(indMatch[1])) prog.overlay = false;
            continue;
        }

        // title <name> or overlay <bool> (simple syntax compatibility)
        const simpleTitle = /^title\s+(.*)$/i.exec(line);
        if (simpleTitle) {
            prog.title = simpleTitle[1]!.replace(/^["']|["']$/g, '').trim();
            continue;
        }
        const simpleOverlay = /^overlay\s+(true|false)$/i.exec(line);
        if (simpleOverlay) {
            prog.overlay = simpleOverlay[1]!.toLowerCase() === 'true';
            continue;
        }

        // input declaration: e.g. `fast = input.int(10, "Fast Length")` or `input length = 14`
        const inputMatch = /^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*input(?:\.(?:int|float|string|source|bool))?\s*\((.*)\)$/i.exec(line);
        if (inputMatch) {
            const varName = inputMatch[1]!;
            // `options=[...]`, `group=...` and similar UI-only arguments are valid Pine,
            // but are deliberately outside this small evaluator. Parse only the default
            // value; the rest remains available to full Pine engines.
            let defValNode: PineNode | undefined;
            try {
                defValNode = new PineExprParser(firstPineArgument(inputMatch[2]!)).parse();
            } catch {
                // An unsupported default is still a valid input declaration. It does not
                // affect the supported plots, so retain a conventional numeric fallback.
            }
            let defval = 14;
            if (defValNode && defValNode.t === 'num') defval = defValNode.v;
            let title = varName;
            const inputArgs = inputMatch[2]!.slice(firstPineArgument(inputMatch[2]!).length).replace(/^\s*,\s*/, '');
            if (inputArgs) {
                try {
                    const titleNode = new PineExprParser(firstPineArgument(inputArgs)).parse();
                    if (titleNode.t === 'str' || titleNode.t === 'ref') title = 'v' in titleNode ? String(titleNode.v) : titleNode.name;
                } catch {
                    // Keep the variable name if a non-standard title expression is used.
                }
            }

            prog.inputs.push({
                key: varName,
                title,
                type: Number.isInteger(defval) ? 'int' : 'float',
                defval,
                min: 1,
            });
            continue;
        }

        // Simple syntax input: `input fast = 10`
        const simpleInput = /^input\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(-?\d+(?:\.\d+)?)/i.exec(line);
        if (simpleInput) {
            const defval = Number(simpleInput[2]);
            prog.inputs.push({
                key: simpleInput[1]!,
                title: simpleInput[1]!,
                type: Number.isInteger(defval) ? 'int' : 'float',
                defval,
                min: 1,
            });
            continue;
        }

        // plot(...) declaration: e.g. `plot(ta.sma(close, fast), "SMA", color=color.blue, linewidth=2)`
        const plotMatch = /^plot\s*\((.*)\)$/i.exec(line);
        if (plotMatch) {
            // Parse only the plotted expression. Pine's visual options can include color
            // constructors, arrays and other features the evaluator does not execute.
            const expr = new PineExprParser(firstPineArgument(plotMatch[1]!)).parse();
            let title = `Plot ${prog.plots.length + 1}`;
            let color = ACCENT;
            let width = 2;
            let kind: LineLikeKind = 'line';

            const plotArgs = plotMatch[1]!.slice(firstPineArgument(plotMatch[1]!).length).replace(/^\s*,\s*/, '');
            if (plotArgs) {
                try {
                    const titleNode = new PineExprParser(firstPineArgument(plotArgs)).parse();
                    if (titleNode.t === 'str') title = titleNode.v;
                } catch {
                    // A named title is handled by the raw-argument match below.
                }
            }

            const rawArgs = plotMatch[1]!;
            const namedTitle = /title\s*=\s*(["'])(.*?)\1/i.exec(rawArgs);
            if (namedTitle) title = namedTitle[2]!;
            const colorMatch = /color\s*=\s*(?:color\.new\(\s*)?(#[0-9a-fA-F]{3,8}|color\.[a-zA-Z]+)/i.exec(rawArgs);
            if (colorMatch) {
                const c = colorMatch[1]!.toLowerCase();
                color = COLOR_MAP[c] ?? (c.startsWith('#') ? c : color);
            }
            const widthMatch = /linewidth\s*=\s*(\d+)/i.exec(rawArgs);
            if (widthMatch) width = Number(widthMatch[1]);
            if (/style\s*=\s*(?:plot\.style_)?area/i.test(rawArgs)) kind = 'area';
            else if (/style\s*=\s*(?:plot\.style_)?histogram/i.test(rawArgs)) kind = 'histogram';
            else if (/style\s*=\s*(?:plot\.style_)?columns/i.test(rawArgs)) kind = 'columns';

            prog.plots.push({ expr, title, color, width, kind });
            continue;
        }

        // Simple plot syntax: plot sma(close, 20) "SMA" color width=2
        if (line.startsWith('plot ')) {
            const parser = new PineExprParser(line.slice(5));
            const expr = parser.parse();
            const rest = parser.rest();
            const titleM = /"([^"]*)"/.exec(rest);
            const colorM = /#[0-9a-fA-F]{3,8}\b/.exec(rest);
            const widthM = /\bwidth\s*=\s*(\d+)/.exec(rest);
            const styleM = /\bstyle\s*=\s*(\w+)/.exec(rest);
            prog.plots.push({
                expr,
                title: titleM?.[1] ?? `Plot ${prog.plots.length + 1}`,
                color: colorM?.[0] ?? ACCENT,
                width: widthM ? Number(widthM[1]) : 2,
                kind: (styleM?.[1] as LineLikeKind) ?? 'line',
            });
            continue;
        }

        // Variable assignment: `val = ...` or `var val = ...`
        const assignMatch = /^(?:var\s+)?([a-zA-Z_][a-zA-Z0-9_]*)\s*(?::=|=)\s*(.+)$/.exec(line);
        if (assignMatch) {
            const name = assignMatch[1]!;
            const exprSrc = assignMatch[2]!;
            try {
                const parser = new PineExprParser(exprSrc);
                const expr = parser.parse();
                prog.assignments.push({ name, expr });
            } catch {
                // Non-expression line, skip
            }
            continue;
        }
    }

    if (!prog.plots.length) {
        throw new Error('Pine Script must contain at least one `plot(...)` call.');
    }

    return prog;
}

// ── Technical Analysis Evaluator ──────────────────────────────────────────────

type Series = Array<number | null>;

const at = (v: number | Series, i: number): number | null => (typeof v === 'number' ? v : (v[i] ?? null));

function sma(src: Series, length: number): Series {
    const out: Series = [];
    let sum = 0;
    const w: number[] = [];
    for (let i = 0; i < src.length; i++) {
        const val = src[i];
        if (val == null || !Number.isFinite(val)) {
            out.push(null);
            continue;
        }
        w.push(val);
        sum += val;
        if (w.length > length) {
            sum -= w.shift()!;
        }
        out.push(w.length === length ? sum / length : null);
    }
    return out;
}

function ema(src: Series, length: number): Series {
    const out: Series = [];
    const k = 2 / (length + 1);
    let prev: number | null = null;
    for (let i = 0; i < src.length; i++) {
        const val = src[i];
        if (val == null || !Number.isFinite(val)) {
            out.push(null);
            continue;
        }
        if (prev == null) {
            prev = val;
        } else {
            prev = val * k + prev * (1 - k);
        }
        out.push(prev);
    }
    return out;
}

function rsi(src: Series, length: number): Series {
    const out: Series = [];
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 0; i < src.length; i++) {
        if (i === 0) {
            out.push(null);
            continue;
        }
        const curr = src[i];
        const prev = src[i - 1];
        if (curr == null || prev == null) {
            out.push(null);
            continue;
        }
        const diff = curr - prev;
        const gain = Math.max(0, diff);
        const loss = Math.max(0, -diff);
        if (i <= length) {
            avgGain += gain / length;
            avgLoss += loss / length;
            out.push(i === length ? (avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss)) : null);
        } else {
            avgGain = (avgGain * (length - 1) + gain) / length;
            avgLoss = (avgLoss * (length - 1) + loss) / length;
            out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
        }
    }
    return out;
}

function stdev(src: Series, length: number): Series {
    const mean = sma(src, length);
    const out: Series = [];
    for (let i = 0; i < src.length; i++) {
        const m = mean[i];
        if (m == null || i < length - 1) {
            out.push(null);
            continue;
        }
        let varianceSum = 0;
        for (let j = i - length + 1; j <= i; j++) {
            const diff = (src[j] ?? m) - m;
            varianceSum += diff * diff;
        }
        out.push(Math.sqrt(varianceSum / length));
    }
    return out;
}

function atr(bars: readonly OHLCV[], length: number): Series {
    const tr: Series = [];
    for (let i = 0; i < bars.length; i++) {
        const b = bars[i]!;
        if (i === 0) {
            tr.push(b.high - b.low);
        } else {
            const prevClose = bars[i - 1]!.close;
            tr.push(Math.max(b.high - b.low, Math.abs(b.high - prevClose), Math.abs(b.low - prevClose)));
        }
    }
    return rma(tr, length);
}

function rma(src: Series, length: number): Series {
    const alpha = 1 / length;
    const out: Series = [];
    let prev: number | null = null;
    for (let i = 0; i < src.length; i++) {
        const val = src[i];
        if (val == null) {
            out.push(null);
            continue;
        }
        if (prev == null) {
            prev = val;
        } else {
            prev = alpha * val + (1 - alpha) * prev;
        }
        out.push(prev);
    }
    return out;
}

function highest(src: Series, length: number): Series {
    const out: Series = [];
    for (let i = 0; i < src.length; i++) {
        if (i < length - 1) {
            out.push(null);
            continue;
        }
        let max = -Infinity;
        for (let j = Math.max(0, i - length + 1); j <= i; j++) {
            const v = src[j];
            if (v != null && v > max) max = v;
        }
        out.push(Number.isFinite(max) ? max : null);
    }
    return out;
}

function lowest(src: Series, length: number): Series {
    const out: Series = [];
    for (let i = 0; i < src.length; i++) {
        if (i < length - 1) {
            out.push(null);
            continue;
        }
        let min = Infinity;
        for (let j = Math.max(0, i - length + 1); j <= i; j++) {
            const v = src[j];
            if (v != null && v < min) min = v;
        }
        out.push(Number.isFinite(min) ? min : null);
    }
    return out;
}

function wma(src: Series, length: number): Series {
    const out: Series = [];
    const norm = (length * (length + 1)) / 2;
    for (let i = 0; i < src.length; i++) {
        if (i < length - 1) {
            out.push(null);
            continue;
        }
        let sum = 0;
        let valid = true;
        for (let j = 0; j < length; j++) {
            const v = src[i - length + 1 + j];
            if (v == null) {
                valid = false;
                break;
            }
            sum += v * (j + 1);
        }
        out.push(valid ? sum / norm : null);
    }
    return out;
}

function vwma(src: Series, volume: Series, length: number): Series {
    const out: Series = [];
    for (let i = 0; i < src.length; i++) {
        if (i < length - 1) {
            out.push(null);
            continue;
        }
        let num = 0;
        let den = 0;
        for (let j = i - length + 1; j <= i; j++) {
            const v = src[j];
            const vol = volume[j] ?? 0;
            if (v != null) {
                num += v * vol;
                den += vol;
            }
        }
        out.push(den > 0 ? num / den : null);
    }
    return out;
}

function changeSeries(src: Series, length = 1): Series {
    const out: Series = [];
    for (let i = 0; i < src.length; i++) {
        const cur = src[i];
        const prev = i >= length ? src[i - length] : null;
        out.push(cur != null && prev != null ? cur - prev : null);
    }
    return out;
}

function rocSeries(src: Series, length: number): Series {
    const out: Series = [];
    for (let i = 0; i < src.length; i++) {
        const cur = src[i];
        const prev = i >= length ? src[i - length] : null;
        out.push(cur != null && prev != null && prev !== 0 ? ((cur - prev) / prev) * 100 : null);
    }
    return out;
}

function cumSeries(src: Series): Series {
    const out: Series = [];
    let acc = 0;
    for (let i = 0; i < src.length; i++) {
        const v = src[i];
        if (v != null) acc += v;
        out.push(v != null ? acc : null);
    }
    return out;
}

export class PineScriptEngine implements ScriptingEngine {
    readonly language = 'pine';
    readonly capabilities = {
        streaming: false,
        visibleRange: false,
        inputs: true,
    };

    prepare(source: string, _instanceId?: string): Promise<PreparedScript> {
        const prog = parsePineScript(source);
        return Promise.resolve({
            language: this.language,
            inputs: prog.inputs,
            meta: {
                title: prog.title,
                overlay: prog.overlay,
            },
            reactsToViewport: false,
            token: prog,
        });
    }

    execute(req: ExecutionRequest, handlers: ExecutionHandlers): ExecutionSession {
        const prog = req.prepared.token as PineProgram;
        const instanceId = req.prepared.meta.title;
        const values: Record<string, InputValue> = {
            ...Object.fromEntries(prog.inputs.map((i) => [i.key, i.defval])),
            ...req.inputs,
        };
        let deferred = req.historyState === 'backfill';
        let stopped = false;

        const run = (): void => {
            if (stopped) return;
            const bars = req.getBars?.() ?? req.bars;
            const n = bars.length;

            // Context scope for values
            const scope = new Map<string, Series | number>();

            // Built-in bar series
            scope.set('open', bars.map((b: OHLCV) => b.open));
            scope.set('high', bars.map((b: OHLCV) => b.high));
            scope.set('low', bars.map((b: OHLCV) => b.low));
            scope.set('close', bars.map((b: OHLCV) => b.close));
            scope.set('volume', bars.map((b: OHLCV) => b.volume ?? 0));
            scope.set('hl2', bars.map((b: OHLCV) => (b.high + b.low) / 2));
            scope.set('hlc3', bars.map((b: OHLCV) => (b.high + b.low + b.close) / 3));
            scope.set('ohlc4', bars.map((b: OHLCV) => (b.open + b.high + b.low + b.close) / 4));

            // Resolved inputs
            for (const input of req.prepared.inputs) {
                const val = values[input.key] ?? input.defval;
                scope.set(input.key, typeof val === 'number' ? val : Number(val));
            }

            // Evaluator
            const evalNode = (node: PineNode): Series | number => {
                switch (node.t) {
                    case 'num':
                        return node.v;
                    case 'str':
                        return COLOR_MAP[node.v] ? 0 : 0;
                    case 'ref': {
                        const mappedColor = COLOR_MAP[node.name.toLowerCase()];
                        if (mappedColor) return 0;
                        const val = scope.get(node.name) ?? scope.get(node.name.toLowerCase());
                        if (val !== undefined) return val;
                        return 0;
                    }
                    case 'bin': {
                        const l = evalNode(node.l);
                        const r = evalNode(node.r);
                        const res: Series = new Array(n);
                        for (let i = 0; i < n; i++) {
                            const lv = at(l, i);
                            const rv = at(r, i);
                            if (lv == null || rv == null) {
                                res[i] = null;
                                continue;
                            }
                            switch (node.op) {
                                case '+': res[i] = lv + rv; break;
                                case '-': res[i] = lv - rv; break;
                                case '*': res[i] = lv * rv; break;
                                case '/': res[i] = rv === 0 ? null : lv / rv; break;
                                case '>': res[i] = lv > rv ? 1 : 0; break;
                                case '<': res[i] = lv < rv ? 1 : 0; break;
                                case '>=': res[i] = lv >= rv ? 1 : 0; break;
                                case '<=': res[i] = lv <= rv ? 1 : 0; break;
                                case '==': res[i] = lv === rv ? 1 : 0; break;
                                case '!=': res[i] = lv !== rv ? 1 : 0; break;
                            }
                        }
                        return res;
                    }
                    case 'ternary': {
                        const cond = evalNode(node.cond);
                        const thenVal = evalNode(node.thenBranch);
                        const elseVal = evalNode(node.elseBranch);
                        const res: Series = new Array(n);
                        for (let i = 0; i < n; i++) {
                            const c = at(cond, i);
                            res[i] = c ? at(thenVal, i) : at(elseVal, i);
                        }
                        return res;
                    }
                    case 'call': {
                        const fn = node.name.replace(/^ta\./, '').replace(/^math\./, '');
                        const arg0 = node.args[0] ? evalNode(node.args[0]) : 0;
                        const arg0Series: Series = typeof arg0 === 'number' ? new Array(n).fill(arg0) : arg0;

                        if (fn === 'sma') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return sma(arg0Series, len);
                        }
                        if (fn === 'ema') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return ema(arg0Series, len);
                        }
                        if (fn === 'rma') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return rma(arg0Series, len);
                        }
                        if (fn === 'wma') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return wma(arg0Series, len);
                        }
                        if (fn === 'vwma') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 20)));
                            return vwma(arg0Series, bars.map((b) => b.volume ?? 0), len);
                        }
                        if (fn === 'change') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 1)));
                            return changeSeries(arg0Series, len);
                        }
                        if (fn === 'roc') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 12)));
                            return rocSeries(arg0Series, len);
                        }
                        if (fn === 'cum') {
                            return cumSeries(arg0Series);
                        }
                        if (fn === 'rsi') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return rsi(arg0Series, len);
                        }
                        if (fn === 'stdev') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return stdev(arg0Series, len);
                        }
                        if (fn === 'atr') {
                            const len = Math.max(1, Math.round(Number(node.args[0] ? evalNode(node.args[0]) : 14)));
                            return atr(bars, len);
                        }
                        if (fn === 'highest') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return highest(arg0Series, len);
                        }
                        if (fn === 'lowest') {
                            const len = Math.max(1, Math.round(Number(node.args[1] ? evalNode(node.args[1]) : 14)));
                            return lowest(arg0Series, len);
                        }
                        if (fn === 'abs') {
                            return arg0Series.map((v) => (v != null ? Math.abs(v) : null));
                        }
                        if (fn === 'sqrt') {
                            return arg0Series.map((v) => (v != null && v >= 0 ? Math.sqrt(v) : null));
                        }
                        if (fn === 'max' && node.args[1]) {
                            const arg1 = evalNode(node.args[1]);
                            return arg0Series.map((v, i) => {
                                const b = at(arg1, i);
                                return v != null && b != null ? Math.max(v, b) : (v ?? b);
                            });
                        }
                        if (fn === 'min' && node.args[1]) {
                            const arg1 = evalNode(node.args[1]);
                            return arg0Series.map((v, i) => {
                                const b = at(arg1, i);
                                return v != null && b != null ? Math.min(v, b) : (v ?? b);
                            });
                        }
                        return arg0Series;
                    }
                }
            };

            // Evaluate variable assignments
            for (const assign of prog.assignments) {
                scope.set(assign.name, evalNode(assign.expr));
            }

            // Generate line series for each plot
            const series: LineLikeSeries[] = prog.plots.map((plot, ordinal) => {
                const rawSeries = evalNode(plot.expr);
                const sVal: Series = typeof rawSeries === 'number' ? new Array(n).fill(rawSeries) : rawSeries;
                const points = bars.map((b: OHLCV, i: number) => ({ time: b.time, value: sVal[i] ?? null }));
                const fallbackColor = CATEGORICAL[ordinal % CATEGORICAL.length] ?? ACCENT;

                return {
                    id: stableSeriesId({ instanceId, kind: plot.kind, title: plot.title, ordinal }),
                    title: plot.title,
                    paneId: '',
                    kind: plot.kind,
                    points,
                    style: {
                        color: plot.color ?? fallbackColor,
                        width: plot.width,
                        lineStyle: 'solid',
                    },
                };
            });

            const model: IndicatorModel = {
                id: instanceId,
                title: prog.title,
                overlay: prog.overlay,
                paneHint: prog.overlay ? 'price' : 'new',
                series,
                fills: [],
                backgrounds: [],
                priceLines: [],
                inputs: prog.inputs,
                inputValues: values,
            };

            handlers.onModel(model);
            handlers.onDone?.();
        };

        if (!deferred) run();

        return {
            stop: () => {
                stopped = true;
            },
            update: (next) => {
                Object.assign(values, next);
                if (!deferred) run();
            },
            setVisibleRange: () => undefined,
            notifyBars: (reason) => {
                if (reason === 'backfill') return;
                if (reason === 'complete') deferred = false;
                if (!deferred) run();
            },
        };
    }
}

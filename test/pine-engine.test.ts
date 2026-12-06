import { describe, it, expect, vi } from 'vitest';
import { parsePineScript, PineScriptEngine } from '../src/core/engine/pine-engine';
import { COMMUNITY_SCRIPTS } from '../src/core/engine/community-scripts';
import type { ExecutionHandlers, ExecutionRequest } from '../src/core/ports/ScriptingEngine';

describe('Pine Script Engine', () => {
    it('keeps supported plots when UI-only Pine arguments use arrays and color constructors', () => {
        const prog = parsePineScript(`//@version=6
indicator('Mixed support', overlay=true)
style = input.string('Solid', 'Line Style', options=['Solid', 'Dashed', 'Dotted'])
length = input.int(20, 'Length', group='Settings')
ema = ta.ema(close, length)
plot(ema, title='EMA', color=color.new(#009f8c, 0), linewidth=2)
`);

        expect(prog.inputs).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'style' }), expect.objectContaining({ key: 'length', defval: 20 })]));
        expect(prog.plots).toEqual([expect.objectContaining({ title: 'EMA', color: '#009f8c', width: 2 })]);
    });

    it('parses //@version=5 and indicator declarations', () => {
        const source = `//@version=5
indicator("My Script", overlay=true)
len = input.int(14, "Length")
src = input.source(close, "Source")
val = ta.sma(src, len)
plot(val, "SMA", color=color.blue, linewidth=2)
`;
        const prog = parsePineScript(source);
        expect(prog.version).toBe(5);
        expect(prog.title).toBe('My Script');
        expect(prog.overlay).toBe(true);
        expect(prog.inputs).toHaveLength(2);
        expect(prog.inputs[0]?.key).toBe('len');
        expect(prog.inputs[0]?.type).toBe('int');
        expect(prog.inputs[0]?.defval).toBe(14);
        expect(prog.plots).toHaveLength(1);
        expect(prog.plots[0]?.title).toBe('SMA');
    });

    it('parses and executes all community scripts without throwing', async () => {
        expect(COMMUNITY_SCRIPTS.length).toBeGreaterThanOrEqual(30);
        const engine = new PineScriptEngine();
        const bars = Array.from({ length: 220 }, (_, i) => ({
            time: 1_700_000_000_000 + i * 3_600_000,
            open: 100 + Math.sin(i / 5) * 4,
            high: 105 + Math.sin(i / 5) * 4,
            low: 95 + Math.sin(i / 5) * 4,
            close: 102 + Math.cos(i / 6) * 4,
            volume: 1000 + (i % 7) * 150,
        }));
        for (const cs of COMMUNITY_SCRIPTS) {
            const prog = parsePineScript(cs.script);
            expect(prog.title).toBeDefined();
            expect(prog.plots.length).toBeGreaterThan(0);

            const prep = await engine.prepare(cs.script);
            const onModel = vi.fn();
            const onError = vi.fn();
            const session = engine.execute(
                { prepared: prep, market: { symbol: 'BTCUSDT', timeframe: '60' }, bars, mode: 'static' },
                { onModel, onError },
            );
            session.stop();
            expect(onError).not.toHaveBeenCalled();
            expect(onModel).toHaveBeenCalledTimes(1);
            const model = onModel.mock.calls[0]![0];
            expect(model.series.length).toBeGreaterThan(0);
            expect(model.series[0].points.some((p: { value: number | null }) => p.value != null)).toBe(true);
        }
    });

    it('executes a script through PineScriptEngine and sends plots', async () => {
        const engine = new PineScriptEngine();
        expect(engine.language).toBe('pine');

        const script = `//@version=5
indicator("Test SMA", overlay=true)
length = input.int(3, "Length")
ma = ta.sma(close, length)
plot(ma, "SMA")
`;
        const prep = await engine.prepare(script);
        expect(prep.meta.title).toBe('Test SMA');

        const onModel = vi.fn();
        const onDone = vi.fn();
        const handlers: ExecutionHandlers = {
            onModel,
            onDone,
            onError: vi.fn(),
        };

        const req: ExecutionRequest = {
            prepared: prep,
            market: { symbol: 'BTCUSDT', timeframe: '60' },
            bars: [
                { time: 1000, open: 10, high: 15, low: 8, close: 10, volume: 100 },
                { time: 2000, open: 10, high: 18, low: 9, close: 20, volume: 150 },
                { time: 3000, open: 20, high: 35, low: 18, close: 30, volume: 200 },
                { time: 4000, open: 30, high: 45, low: 25, close: 40, volume: 250 },
            ],
            mode: 'static',
        };

        const session = engine.execute(req, handlers);
        expect(session).toBeDefined();

        expect(onModel).toHaveBeenCalled();
        expect(onDone).toHaveBeenCalled();

        const model = onModel.mock.calls[0]![0];
        expect(model.title).toBe('Test SMA');
        expect(model.series.length).toBe(1);

        // 3rd bar (time 3000): SMA of [10, 20, 30] = 20
        // 4th bar (time 4000): SMA of [20, 30, 40] = 30
        const points = model.series[0].points;
        expect(points[2].value).toBeCloseTo(20, 2);
        expect(points[3].value).toBeCloseTo(30, 2);
    });
});

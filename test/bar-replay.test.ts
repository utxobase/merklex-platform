// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { BarReplayBar } from '../src/widget/bar-replay';
import { resetMedusaAnimationState } from '../src/renderers/native/chrome/MedusaStartupOverlay';
import { WorkspaceReplay } from '../src/workspace/WorkspaceReplay';
import { Vela } from '../src/index';
import type { IChartRenderer, RendererCapabilities, IndicatorRenderHandle } from '../src/core/ports/IChartRenderer';
import type { OHLCV } from '../src/core/model/ohlcv';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };

function createHost(): HTMLElement {
    const el = document.createElement('div');
    document.body.appendChild(el);
    return el;
}

function createFakeChart(): Vela & { _simulateClick(time: number): void } {
    const clickSubs: Array<(e: { time: number | null }) => void> = [];
    return {
        replay: {
            start: vi.fn().mockResolvedValue(undefined),
            step: vi.fn().mockReturnValue(true),
            stepUpdate: vi.fn().mockReturnValue(true),
            play: vi.fn(),
            pause: vi.fn(),
            stop: vi.fn(),
            state: { active: false, playing: false, cursorTime: null, remaining: 0, nextTime: null, intervalMs: 1000 },
            bounds: { first: 1000, last: 10000 },
        },
        renderer: {
            onClick: vi.fn().mockImplementation((cb: (e: { time: number | null }) => void) => {
                clickSubs.push(cb);
                return () => {
                    const idx = clickSubs.indexOf(cb);
                    if (idx >= 0) clickSubs.splice(idx, 1);
                };
            }),
        },
        market: { timeframe: '60' },
        on: vi.fn().mockReturnValue(() => undefined),
        ready: vi.fn().mockResolvedValue(undefined),
        // Helper to simulate click on chart
        _simulateClick(time: number) {
            for (const cb of [...clickSubs]) cb({ time });
        },
    } as unknown as Vela & { _simulateClick(time: number): void };
}

describe('BarReplayBar', () => {
    let host: HTMLElement;

    afterEach(() => {
        host?.remove();
        resetMedusaAnimationState();
        vi.restoreAllMocks();
    });

    it('mounts hidden and opens/closes on demand', async () => {
        host = createHost();
        const chart = createFakeChart();
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });

        const onActive = vi.fn();
        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart }] }, onActive);

        expect(bar.el.hidden).toBe(true);

        await bar.open();
        expect(bar.el.hidden).toBe(false);
        expect(onActive).toHaveBeenCalledWith(true);

        bar.close();
        expect(bar.el.hidden).toBe(true);
        expect(onActive).toHaveBeenCalledWith(false);

        bar.destroy();
        replay.destroy();
    });

    it('toggles playback and steps replay forward', async () => {
        host = createHost();
        const chart = createFakeChart();
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });

        const playSpy = vi.spyOn(replay, 'play');
        const pauseSpy = vi.spyOn(replay, 'pause');
        const stepSpy = vi.spyOn(replay, 'step');

        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart }] });
        await bar.open();

        const stepBtn = bar.el.querySelector('.vela-bar-replay-btn[aria-label="Step forward (1 bar)"]') as HTMLButtonElement;
        expect(stepBtn).toBeTruthy();
        stepBtn.click();
        expect(stepSpy).toHaveBeenCalled();

        const playBtn = bar.el.querySelector('.vela-bar-replay-btn[aria-label="Play"]') as HTMLButtonElement;
        expect(playBtn).toBeTruthy();
        playBtn.click();
        expect(playSpy).toHaveBeenCalledWith(1000);

        // Simulate state playing
        vi.spyOn(replay, 'state', 'get').mockReturnValue({
            active: true,
            playing: true,
            cursorTime: 5000,
            remaining: 10,
            nextTime: 6000,
            intervalMs: 1000,
        });
        bar.syncState();

        const pauseBtn = bar.el.querySelector('.vela-bar-replay-btn[aria-label="Pause"]') as HTMLButtonElement;
        expect(pauseBtn).toBeTruthy();
        pauseBtn.click();
        expect(pauseSpy).toHaveBeenCalled();

        bar.destroy();
        replay.destroy();
    });

    it('interactive jump mode listens to chart clicks and starts replay at clicked bar', async () => {
        host = createHost();
        const chart = createFakeChart();
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });

        const startSpy = vi.spyOn(replay, 'start').mockResolvedValue(undefined);

        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart }] });
        await bar.open();

        // Enter jump mode
        bar.togglePick();
        const jumpBtn = bar.el.querySelector('.vela-bar-replay-btn[aria-label="Jump to bar (click on chart)"]') as HTMLButtonElement;
        expect(jumpBtn.dataset.active).toBe('1');

        // Simulate user clicking on bar at timestamp 3600000
        chart._simulateClick(3600000);

        expect(startSpy).toHaveBeenCalledWith({ from: 3600000, cell: 'c1' });
        expect(jumpBtn.dataset.active).toBeUndefined();

        bar.destroy();
        replay.destroy();
    });

    it('shows grayscale future mask right of vertical cutline during jump picker', async () => {
        host = createHost();
        host.getBoundingClientRect = () => ({ left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0, toJSON: () => ({}) });
        const chart = createFakeChart();
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });

        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart, host }] });
        await bar.open();
        bar.togglePick();

        const cutLine = host.querySelector<HTMLElement>('.vela-bar-replay-cutline')!;
        const futureMask = host.querySelector<HTMLElement>('.vela-bar-replay-futuremask')!;
        expect(cutLine).not.toBeNull();
        expect(futureMask).not.toBeNull();

        const move = new Event('pointermove') as PointerEvent;
        Object.defineProperty(move, 'clientX', { value: 160 });
        host.dispatchEvent(move);
        expect(cutLine.style.display).toBe('block');
        expect(cutLine.style.insetInlineStart).toBe('160px');
        expect(futureMask.style.display).toBe('block');
        expect(futureMask.style.insetInlineStart).toBe('160px');

        host.dispatchEvent(new Event('pointerleave'));
        expect(cutLine.style.display).toBe('none');
        expect(futureMask.style.display).toBe('none');

        bar.togglePick();
        expect(host.querySelector('.vela-bar-replay-futuremask')).toBeNull();

        bar.destroy();
        replay.destroy();
    });

    it('shows replay loading overlay on late-created cells during timeframe switch until replay:start', async () => {
        host = createHost();
        const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
        const chart = createFakeChart();
        (chart as unknown as { on: (ev: string, cb: (...args: unknown[]) => void) => () => void }).on = (ev, cb) => {
            const list = handlers.get(ev) ?? [];
            list.push(cb);
            handlers.set(ev, list);
            return () => undefined;
        };
        let cellCreatedCb: ((e: { kind: 'created' | 'destroyed' | 'active'; id: string }) => void) | null = null;
        let currentCells: Array<{ id: string; chart: Vela }> = [];
        const replay = new WorkspaceReplay({
            cells: () => currentCells,
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });

        const bar = new BarReplayBar(host, {
            replay,
            cells: () => currentCells,
            onCells: (cb) => {
                cellCreatedCb = cb;
                return () => undefined;
            },
        });

        // Simulate cell created AFTER BarReplayBar constructor (like VelaWorkspace boot)
        currentCells = [{ id: 'c1', chart }];
        cellCreatedCb!({ kind: 'created', id: 'c1' });
        await bar.open();

        vi.spyOn(replay, 'state', 'get').mockReturnValue({
            active: true,
            playing: false,
            cursorTime: 5000,
            remaining: 10,
            nextTime: 6000,
            intervalMs: 1000,
        });

        const loadingEl = host.querySelector<HTMLElement>('.vela-bar-replay-loading')!;
        expect(loadingEl.hidden).toBe(true);
        expect(loadingEl.querySelector('.vela-bar-replay-logo')).not.toBeNull();
        expect(loadingEl.querySelector('.vela-bar-replay-spinner')).toBeNull();
        expect(loadingEl.querySelector('.vela-medusa-badge')).toBeNull();
        expect(host.dataset.velaReplayLoading).toBeUndefined();

        // Timeframe switch starts loading -> Medusa cube-dissolve overlay shows without overlapping chart loader
        for (const cb of handlers.get('load:start') ?? []) cb();
        expect(loadingEl.hidden).toBe(false);
        expect(host.dataset.velaReplayLoading).toBe('1');
        expect(loadingEl.querySelector('.vela-medusa-badge')).not.toBeNull();
        expect(loadingEl.querySelectorAll('.vela-medusa-cube')).toHaveLength(36);

        // Initial present-time bars finish loading -> overlay STAYS shown until replay:start
        for (const cb of handlers.get('load:end') ?? []) cb();
        expect(loadingEl.hidden).toBe(false);
        expect(loadingEl.querySelector('.vela-medusa-badge')).not.toBeNull();

        // Carried replay rewinds to cursor -> overlay hides and disposes the Medusa badge
        for (const cb of handlers.get('replay:start') ?? []) cb();
        expect(loadingEl.hidden).toBe(true);
        expect(host.dataset.velaReplayLoading).toBeUndefined();
        expect(loadingEl.querySelector('.vela-medusa-badge')).toBeNull();

        // Second replay timeframe shift alternates cleanly to the smooth stroke-drawing Medusa reveal
        for (const cb of handlers.get('load:start') ?? []) cb();
        expect(loadingEl.hidden).toBe(false);
        expect(loadingEl.querySelector('.vela-medusa-badge')).toBeNull();
        expect(loadingEl.querySelector('.vela-medusa-draw-stage')).not.toBeNull();
        expect(loadingEl.querySelectorAll('.vela-medusa-draw-maskpath')).toHaveLength(11);

        for (const cb of handlers.get('replay:start') ?? []) cb();
        expect(loadingEl.hidden).toBe(true);
        expect(loadingEl.querySelector('.vela-medusa-draw-stage')).toBeNull();

        // Third replay timeframe shift alternates to the contour outline + wavy fill loader
        for (const cb of handlers.get('load:start') ?? []) cb();
        expect(loadingEl.hidden).toBe(false);
        expect(loadingEl.querySelector('.vela-medusa-outline-stage')).not.toBeNull();
        expect(loadingEl.querySelector('.vela-medusa-badge')).toBeNull();
        expect(loadingEl.querySelector('.vela-medusa-draw-stage')).toBeNull();

        for (const cb of handlers.get('replay:start') ?? []) cb();
        expect(loadingEl.hidden).toBe(true);
        expect(loadingEl.querySelector('.vela-medusa-outline-stage')).toBeNull();

        bar.destroy();
        replay.destroy();
    });

    it('docks fixed to the bottom bar strip without a drag handle when dockHost is provided', async () => {
        host = createHost();
        const dockHost = document.createElement('div');
        dockHost.className = 'vela-ws-strips';
        host.appendChild(dockHost);
        const chart = createFakeChart();
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });

        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart }], dockHost });
        await bar.open();

        expect(bar.el.parentElement).toBe(dockHost);
        expect(bar.el.querySelector('.vela-bar-replay-handle')).toBeNull();

        bar.destroy();
        replay.destroy();
    });

    it('opens the Select starting point popover and Select date calendar modal to start replay', async () => {
        host = createHost();
        const chart = createFakeChart();
        const firstTs = Date.UTC(2026, 10, 1, 0, 0, 0);
        const lastTs = Date.UTC(2026, 10, 27, 0, 0, 0);
        (chart.replay as { bounds: { first: number; last: number } }).bounds = { first: firstTs, last: lastTs };
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });
        const startSpy = vi.spyOn(replay, 'start').mockResolvedValue(undefined);

        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart }] });
        await bar.open();

        // Replay controls sit inside the centered container; "Select bar" is directly on the bar
        expect(bar.el.querySelector('.vela-br-center')).not.toBeNull();
        const selectBarBtn = bar.el.querySelector<HTMLButtonElement>('.vela-br-select-btn')!;
        expect(selectBarBtn.textContent).toBe('Select bar');
        selectBarBtn.click();
        expect(selectBarBtn.dataset.active).toBe('1');
        expect(host.querySelector('.vela-br-modal-backdrop')).toBeNull();
        selectBarBtn.click(); // exit pick mode cleanly before opening menu

        // Caret toggles "Select starting point" popover with Bar, Date..., First available date, Random bar
        const caret = bar.el.querySelector<HTMLButtonElement>('.vela-br-caret-btn')!;
        caret.click();
        const menu = bar.el.querySelector<HTMLElement>('.vela-br-start-menu')!;
        expect(menu.hidden).toBe(false);
        const items = [...menu.querySelectorAll<HTMLButtonElement>('.vela-br-start-item')];
        expect(items.map((el) => el.textContent)).toEqual(['Bar', 'Date…', 'First available date', 'Random bar']);

        // Clicking "Date..." opens the calendar modal
        items[1]!.click();
        expect(menu.hidden).toBe(true);
        const modal = host.querySelector<HTMLElement>('.vela-br-modal-backdrop')!;
        expect(modal.hidden).toBe(false);

        // Clicking "Select the first available day" sets date to earliest available bound
        modal.querySelector<HTMLButtonElement>('.vela-br-first-btn')!.click();
        expect(modal.querySelector<HTMLInputElement>('.vela-br-field input')!.value).toBe('2026-11-01');

        // Confirming "Select" invokes replay.start at the chosen UTC date
        startSpy.mockClear();
        modal.querySelector<HTMLButtonElement>('.vela-br-confirm-btn')!.click();
        expect(modal.hidden).toBe(true);
        expect(startSpy).toHaveBeenCalledWith({ from: Date.UTC(2026, 10, 1, 0, 0, 0) });

        // Old replay features remain present: step-back button, timeline scrub slider, and remaining counter
        const stepBackBtn = bar.el.querySelector<HTMLButtonElement>('.vela-bar-replay-btn[aria-label="Step backward (1 bar)"]')!;
        expect(stepBackBtn).not.toBeNull();
        const stepBackSpy = vi.spyOn(replay, 'stepBack').mockReturnValue(true);
        stepBackBtn.click();
        expect(stepBackSpy).toHaveBeenCalledTimes(1);

        const slider = bar.el.querySelector<HTMLInputElement>('.vela-bar-replay-slider')!;
        expect(slider).not.toBeNull();
        slider.value = '50';
        slider.dispatchEvent(new Event('change'));
        expect(startSpy).toHaveBeenCalledTimes(2);

        bar.destroy();
        replay.destroy();
    });

    it('pause and resume buttons work reliably in BarReplayBar after toggling timeframes while replay is active', async () => {
        host = createHost();
        const HOUR = 3_600_000;
        const Q = 900_000;
        const T0 = Date.UTC(2026, 0, 1);
        const makeBars = (stepMs: number, count: number): OHLCV[] =>
            Array.from({ length: count }, (_, i) => ({ time: T0 + i * stepMs, open: 100 + i, high: 102 + i, low: 99 + i, close: 101 + i, volume: 10 }));

        const feed = {
            load: vi.fn(async (cfg: { timeframe?: string }) => (cfg.timeframe === '15' ? makeBars(Q, 400) : makeBars(HOUR, 100))),
            loadRange: vi.fn(async (cfg: { timeframe?: string }) => (cfg.timeframe === '15' ? makeBars(Q, 400) : makeBars(HOUR, 100))),
            subscribe: () => () => undefined,
        };
        const fakeRenderer: IChartRenderer = {
            capabilities: {
                panes: true, paneManagement: false, fills: 'primitive', bgcolor: 'primitive', hline: 'native',
                markers: true, barcolor: 'approximated', perPointColor: true, drawings: true, userDrawings: false, tables: true, inputsUI: true,
            },
            name: 'fake',
            features: [],
            applyFeature() {},
            readFeature() { return undefined; },
            mount() {},
            setTheme() {},
            resize() {},
            destroy() {},
            setBars() {},
            updateBar() {},
            setNativeData() {},
            ensurePane() {},
            removePane() {},
            mountIndicator(m): IndicatorRenderHandle { return { id: m.id }; },
            updateIndicator() {},
            removeIndicator() {},
            setIndicatorInputs() {},
            setIndicatorVisible() {},
            onInputChange() { return () => undefined; },
            onRemoveIndicator() { return () => undefined; },
            onCrosshairMove() { return () => undefined; },
            onClick() { return () => undefined; },
            getVisibleRange() { return null; },
            setVisibleRange() {},
            onViewportChange() { return () => undefined; },
        };

        const chart = new Vela(document.createElement('div'), { symbol: 'BTCUSDT', timeframe: '60', bars: 100, live: true, volume: false }, { renderer: fakeRenderer, dataFeed: feed });
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });
        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart, host }] });
        await chart.ready();
        await bar.open();

        const btn = (): HTMLButtonElement => bar.el.querySelectorAll<HTMLButtonElement>('.vela-bar-replay-btn')[2]!;
        const loadingOverlay = host.querySelector<HTMLElement>('.vela-bar-replay-loading')!;

        // Play on 1h -> Pause icon shows
        btn().click();
        expect(replay.state.playing).toBe(true);
        expect(btn().getAttribute('aria-label')).toBe('Pause');

        // Toggle timeframe 1h -> 15m while playing
        await chart.setMarket({ timeframe: '15' });
        await new Promise((r) => setTimeout(r, 0));

        expect(loadingOverlay.hidden).toBe(true);
        expect(bar.el.querySelector('.vela-br-tf')?.textContent).toBe('15m');
        expect(replay.state.playing).toBe(true);
        expect(btn().getAttribute('aria-label')).toBe('Pause');

        // Pause on 15m -> must stop chart playback and switch button to Play
        btn().click();
        expect(replay.state.playing).toBe(false);
        expect(chart.replay.state.playing).toBe(false);
        expect(btn().getAttribute('aria-label')).toBe('Play');

        // Toggle back 15m -> 1h while paused -> then click Play/Resume -> Pause
        await chart.setMarket({ timeframe: '60' });
        await new Promise((r) => setTimeout(r, 0));

        expect(bar.el.querySelector('.vela-br-tf')?.textContent).toBe('1h');
        expect(replay.state.playing).toBe(false);
        expect(btn().getAttribute('aria-label')).toBe('Play');

        btn().click();
        expect(replay.state.playing).toBe(true);
        expect(chart.replay.state.playing).toBe(true);
        expect(btn().getAttribute('aria-label')).toBe('Pause');

        btn().click();
        expect(replay.state.playing).toBe(false);
        expect(chart.replay.state.playing).toBe(false);
        expect(btn().getAttribute('aria-label')).toBe('Play');

        bar.destroy();
        replay.destroy();
        chart.destroy();
    });
});

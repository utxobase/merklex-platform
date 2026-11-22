// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { BarReplayBar } from '../src/widget/bar-replay';
import { WorkspaceReplay } from '../src/workspace/WorkspaceReplay';
import type { Vela } from '../src/Vela';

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
});

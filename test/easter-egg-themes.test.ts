// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { BLOOMBERG_THEME, LIGHT_THEME, RETRO_THEME, resolveTheme, themeIdOf } from '../src/core/theme';
import { ZOOM_EASE_DEFAULT_MS, PAN_INERTIA_DEFAULT_MS, resolveAnimations } from '../src/core/options';
import { NativeRenderer } from '../src/renderers/native/NativeRenderer';
import { TOPBAR_BUILTIN_IDS, TOPBAR_DEFAULT_RIGHT } from '../src/widget/topbar-composition';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    document.body.replaceChildren();
});

const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 40));

async function pickMenuItem(row: HTMLElement): Promise<void> {
    const ev = typeof PointerEvent !== 'undefined'
        ? new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 10, clientY: 10 })
        : new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 });
    row.dispatchEvent(ev);
    await settled();
    row.click();
    await settled();
}

describe('Retro & Bloomberg easter egg themes', () => {
    it('registers easterEgg in TOPBAR_BUILTIN_IDS and resolves retro & bloomberg themes', () => {
        expect(TOPBAR_BUILTIN_IDS).toContain('easterEgg');
        expect(TOPBAR_DEFAULT_RIGHT).toContain('easterEgg');
        expect(resolveTheme('retro')).toBe(RETRO_THEME);
        expect(resolveTheme('bloomberg')).toBe(BLOOMBERG_THEME);
        expect(themeIdOf(RETRO_THEME)).toBe('retro');
        expect(themeIdOf(BLOOMBERG_THEME)).toBe('bloomberg');
    });

    it('switches the entire platform between 1980s Retro, Bloomberg Terminal, and Normal via topbar easter egg', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            theme: 'light',
            sidebar: true,
        });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const eggBtn = host.querySelector<HTMLButtonElement>('.vela-widget-easter-egg')!;
        expect(eggBtn).not.toBeNull();
        expect(eggBtn.dataset.mode).toBe('normal');
        expect(eggBtn.hasAttribute('data-active')).toBe(false);

        const seenThemes: Array<{ background: string; upColor: string; textColor: string; gridColor: string; terminalStyle?: string }> = [];
        ws.active.chart.on('theme:changed', (t) => seenThemes.push(t));

        // Open easter egg dropdown menu
        eggBtn.click();
        await settled();
        const items1 = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')];
        const retroRow = items1.find((el) => el.textContent?.includes('1980s Retro'))!;
        const bloombergRow = items1.find((el) => el.textContent?.includes('Bloomberg Terminal'))!;
        const normalRow = items1.find((el) => el.textContent?.trim() === 'Normal')!;
        expect(retroRow).toBeDefined();
        expect(bloombergRow).toBeDefined();
        expect(normalRow).toBeDefined();

        // Activate 1980s Retro across chart, CRT scanlines overlay, tokens, and right sidebar
        await pickMenuItem(retroRow);
        expect(ws.active.chart.themeId).toBe('retro');
        expect(seenThemes[seenThemes.length - 1]?.background).toBe('#040b06');
        expect(seenThemes[seenThemes.length - 1]?.upColor).toBe('#38ff6c');
        expect(root.dataset.velaTerminalStyle).toBe('retro');
        expect(root.querySelector('.vela-retro-crt-overlay')).not.toBeNull();
        expect(eggBtn.dataset.mode).toBe('retro');
        expect(eggBtn.dataset.active).toBe('1');
        expect(root.querySelector<HTMLElement>('.vela-sidebar')!.style.getPropertyValue('--_sidebar-icon-even')).toBe('#38ff6c');
        const retroSvg = root.querySelector<HTMLElement>('.vela-widget-easter-egg .vela-icon')!;
        expect(retroSvg.dataset.velaAppliedIconMode).toBe('retro');
        expect(retroSvg.innerHTML).toContain('shape-rendering="crispEdges"');

        // Switch to Bloomberg Terminal
        eggBtn.click();
        await settled();
        const items2 = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')];
        await pickMenuItem(items2.find((el) => el.textContent?.includes('Bloomberg Terminal'))!);
        expect(ws.active.chart.themeId).toBe('bloomberg');
        expect(seenThemes[seenThemes.length - 1]?.textColor).toBe('#ffb000');
        expect(seenThemes[seenThemes.length - 1]?.upColor).toBe('#00e676');
        expect(seenThemes[seenThemes.length - 1]?.gridColor).toBe('#52380c');
        expect(seenThemes[seenThemes.length - 1]?.terminalStyle).toBe('bloomberg');
        expect(seenThemes[seenThemes.length - 1]?.background).toBe('#000000');
        expect(root.dataset.velaTerminalStyle).toBe('bloomberg');
        expect(root.querySelector('.vela-retro-crt-overlay')).toBeNull();
        expect(eggBtn.dataset.mode).toBe('bloomberg');
        expect(eggBtn.dataset.active).toBe('1');
        expect(root.querySelector<HTMLElement>('.vela-widget-easter-egg .vela-icon')!.dataset.velaAppliedIconMode).toBe('bloomberg');
        expect(root.querySelector<HTMLElement>('.vela-widget-easter-egg .vela-icon')!.innerHTML).toContain('stroke-linejoin="miter"');
        // Statusline, Indicator picker, Coins watchlist, and Symbol screener all get institutional Bloomberg CSS rules
        const terminalCss = host.ownerDocument.getElementById('vela-terminal-modes')?.textContent ?? '';
        expect(terminalCss).toContain("[data-vela-terminal-style='bloomberg'] .vela-ip-body");
        expect(terminalCss).toContain("[data-vela-terminal-style='bloomberg'] .vela-wl-cols");
        expect(terminalCss).toContain("[data-vela-terminal-style='bloomberg'] .vela-sp-body-card");
        expect(terminalCss).toContain("[data-vela-terminal-style='bloomberg'] .vela-statusline");
        expect(ws.active.chart.renderer.get('terminalStyle')).toBe('bloomberg');
        expect(ws.active.chart.renderer.get('upColor')).toBe('#00e676');
        expect(ws.active.chart.renderer.get('downColor')).toBe('#ff3b30');

        // Switch back to Normal -> restores the previously active Light theme cleanly
        eggBtn.click();
        await settled();
        const items3 = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')];
        await pickMenuItem(items3.find((el) => el.textContent?.trim() === 'Normal')!);
        expect(ws.active.chart.themeId).toBe('light');
        expect(seenThemes[seenThemes.length - 1]?.background).toBe(LIGHT_THEME.background);
        expect(root.dataset.velaTerminalStyle).toBeUndefined();
        expect(eggBtn.dataset.mode).toBe('normal');
        expect(eggBtn.hasAttribute('data-active')).toBe(false);
        expect(root.querySelector<HTMLElement>('.vela-widget-easter-egg .vela-icon')!.dataset.velaAppliedIconMode).toBeUndefined();
    }, 15_000);

    it('shifts NativeRenderer animation physics & intro style on Bloomberg/Retro and restores Normal timings cleanly', () => {
        const container = document.createElement('div');
        document.body.append(container);
        const renderer = new NativeRenderer({
            currentPriceLine: true,
            logScale: false,
            nativeBackend: 'canvas2d',
            glow: 0,
            upColor: '#00c853',
            downColor: '#ef5350',
            priceStyle: 'candles',
            ...resolveAnimations(true),
        });
        disposers.push(() => renderer.destroy());
        renderer.mount(container, LIGHT_THEME);

        const bars = Array.from({ length: 40 }, (_, i) => ({
            time: (i + 1) * 60_000,
            open: 100 + i,
            high: 102 + i,
            low: 99 + i,
            close: 101 + i,
            volume: 10,
        }));
        renderer.setBars(bars);

        const anyR = renderer as unknown as {
            scene: { terminalScanProgress: number | null };
            introRaf: number | null;
        };

        expect(renderer.readFeature('animZoom')).toBe(ZOOM_EASE_DEFAULT_MS);
        expect(renderer.readFeature('animPan')).toBe(PAN_INERTIA_DEFAULT_MS);
        expect(renderer.readFeature('intro')).toBe('settle');

        // Enter Bloomberg Terminal mode: crisp hardware timings + 'bloomberg' intro + telemetry scan beam started
        renderer.setTheme(BLOOMBERG_THEME);
        expect(renderer.readFeature('animZoom')).toBe(18);
        expect(renderer.readFeature('animPan')).toBe(0);
        expect(renderer.readFeature('animScroll')).toBe(45);
        expect(renderer.readFeature('animAutoscale')).toBe(0);
        expect(renderer.readFeature('animLiveBar')).toBe(40);
        expect(renderer.readFeature('intro')).toBe('bloomberg');
        expect(anyR.scene.terminalScanProgress).toBeGreaterThan(0);
        expect(anyR.introRaf).not.toBeNull();

        // Switch to 1980s Retro mode: CRT zero-glide stepped physics + 'retro' intro + CRT sweep beam started
        renderer.setTheme(RETRO_THEME);
        expect(renderer.readFeature('animZoom')).toBe(0);
        expect(renderer.readFeature('animPan')).toBe(0);
        expect(renderer.readFeature('animScroll')).toBe(60);
        expect(renderer.readFeature('animAutoscale')).toBe(0);
        expect(renderer.readFeature('animLiveBar')).toBe(0);
        expect(renderer.readFeature('intro')).toBe('retro');
        expect(anyR.scene.terminalScanProgress).toBeGreaterThan(0);
        expect(anyR.introRaf).not.toBeNull();

        // Return to Normal light theme: original animation profile restored and in-flight scan beam cancelled cleanly
        renderer.setTheme(LIGHT_THEME);
        expect(renderer.readFeature('animZoom')).toBe(ZOOM_EASE_DEFAULT_MS);
        expect(renderer.readFeature('animPan')).toBe(PAN_INERTIA_DEFAULT_MS);
        expect(renderer.readFeature('intro')).toBe('settle');
        expect(anyR.scene.terminalScanProgress).toBeNull();
        expect(anyR.introRaf).toBeNull();
    });
});

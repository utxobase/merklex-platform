// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerSidePanel } from '../src/widget/contributions';
import { registerPineEditorPanel } from '../src/widget/pine-editor-panel';
import { DEFAULT_SIDEBAR_EVEN_COLOR, DEFAULT_SIDEBAR_ODD_COLOR } from '../src/widget/sidebar';
import { encodeState, decodeState } from '../src/workspace/persist';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const SAMPLE_BARS = Array.from({ length: 30 }, (_, i) => ({
    time: 1_700_000_000_000 + i * 3_600_000,
    open: 100 + i,
    high: 105 + i,
    low: 95 + i,
    close: 102 + i,
    volume: 1000,
}));

const live: Array<{ destroy: () => void }> = [];
afterEach(() => {
    for (const d of live.splice(0)) d.destroy();
    document.body.replaceChildren();
});

function mountWorkspace(opts: Record<string, unknown> = {}): { host: HTMLElement; ws: VelaWorkspace } {
    const host = document.createElement('div');
    document.body.append(host);
    const ws = new VelaWorkspace(host, {
        layout: '1',
        layoutMode: 'desktop',
        sidebar: true,
        persist: false,
        volume: false,
        data: SAMPLE_BARS,
        ...opts,
    } as never);
    live.push(ws);
    return { host, ws };
}

describe('legend {} Pine Editor button, stacked row spacing, and alternating sidebar icon colors', () => {
    it('shows the {} source-code button ONLY on indicators with Pine Script source and opens Pine Editor bound to that indicator', async () => {
        const { host, ws } = mountWorkspace();
        const cell = ws.cell('c1')!;

        // 1. Add a built-in native overlay indicator (no Pine source) -> NO {} button
        cell.addNative('parabolic-sar');
        // 2. Add a custom Pine Script indicator -> HAS {} button
        const script = '//@version=5\nindicator("Custom Ribbon", overlay=true)\nplot(ta.sma(close, 5))';
        const customHandle = cell.addExternalIndicator({
            name: 'Custom Ribbon',
            script,
            language: 'pine',
        })!;
        expect(customHandle).not.toBeNull();
        await cell.chart.ready();
        await new Promise((r) => setTimeout(r, 40));

        // Stacked indicator legend container has positive vertical row spacing
        const paneLegend = host.querySelector<HTMLElement>('[data-vela-pane="price"]')!;
        expect(paneLegend).not.toBeNull();
        expect(paneLegend.style.gap).toBe('4px');

        const rows = [...paneLegend.querySelectorAll<HTMLElement>(':scope > div')];
        expect(rows).toHaveLength(2);
        const nativeRow = rows.find((r) => r.textContent?.includes('SAR'))!;
        const customRow = rows.find((r) => r.textContent?.includes('Custom Ribbon'))!;

        expect(nativeRow.querySelector('[data-legend-action="pine-source"]')).toBeNull();
        const sourceBtn = customRow.querySelector<HTMLButtonElement>('[data-legend-action="pine-source"]')!;
        expect(sourceBtn).not.toBeNull();

        // Clicking {} opens Pine Editor with the custom indicator script loaded and bound for in-place updates
        sourceBtn.click();
        const editorEl = host.querySelector<HTMLElement>('.vela-pine-editor')!;
        expect(editorEl).not.toBeNull();
        expect(editorEl.hidden).toBe(false);
        const textarea = editorEl.querySelector<HTMLTextAreaElement>('textarea')!;
        expect(textarea.value).toBe(script);
        const addBtn = editorEl.querySelector<HTMLButtonElement>('.vela-pe-btn-accent')!;
        expect(addBtn.textContent).toContain('Update on chart');
    });

    it('opens the script in the registered Pine Editor side panel when sidebar panel is active', async () => {
        const unregister = registerPineEditorPanel();
        live.push({ destroy: unregister });
        const { host, ws } = mountWorkspace();
        ws.refreshActions();

        const script = '//@version=5\nindicator("Panel Bound", overlay=true)\nplot(close)';
        ws.cell('c1')!.addExternalIndicator({ name: 'Panel Bound', script, language: 'pine' });
        await ws.cell('c1')!.chart.ready();
        await new Promise((r) => setTimeout(r, 40));

        const btn = host.querySelector<HTMLButtonElement>('[data-legend-action="pine-source"]')!;
        expect(btn).not.toBeNull();
        btn.click();

        const panelHost = host.querySelector<HTMLElement>('.vela-pe-panel-host')!;
        expect(panelHost).not.toBeNull();
        const editorEl = panelHost.querySelector<HTMLElement>('.vela-pine-editor')!;
        expect(editorEl.hidden).toBe(false);
        expect(editorEl.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe(script);
    });

    it('colors right-sidebar icons alternating odd (orange) and even (white) and allows changing them in Chart Settings with persistence', () => {
        const u1 = registerSidePanel({
            id: 'extraA',
            title: 'Extra A',
            icon: 'star',
            order: 35,
            mount: () => ({ destroy() {} }),
        });
        const u2 = registerSidePanel({
            id: 'extraB',
            title: 'Extra B',
            icon: 'bell',
            order: 45,
            mount: () => ({ destroy() {} }),
        });
        live.push({ destroy: u1 }, { destroy: u2 });

        const { host, ws } = mountWorkspace();
        ws.refreshActions();

        const sidebar = host.querySelector<HTMLElement>('.vela-sidebar')!;
        const btns = [...sidebar.querySelectorAll<HTMLButtonElement>('.vela-sidebar-btn')];
        expect(btns.length).toBeGreaterThanOrEqual(4);
        btns.forEach((b, i) => {
            expect(b.dataset.sidebarParity).toBe(i % 2 === 0 ? 'odd' : 'even');
        });
        expect(sidebar.style.getPropertyValue('--_sidebar-icon-odd')).toBe(DEFAULT_SIDEBAR_ODD_COLOR);
        expect(sidebar.style.getPropertyValue('--_sidebar-icon-even')).toBe(DEFAULT_SIDEBAR_EVEN_COLOR);

        // Open Chart Settings via the active chart's renderer and edit Right toolbar colors
        ws.cell('c1')!.chart.renderer.openSettings();
        const tabs = [...host.querySelectorAll<HTMLButtonElement>('.vela-sd-tab')];
        const rtTab = tabs.find((t) => t.textContent === 'Right toolbar')!;
        expect(rtTab).not.toBeNull();
        rtTab.click();

        const visiblePane = [...host.querySelectorAll<HTMLElement>('.vela-sd-pane > div')].find((p) => p.style.display !== 'none')!;
        const rtTriggers = [...visiblePane.querySelectorAll<HTMLButtonElement>('.vela-color-field')];
        expect(rtTriggers).toHaveLength(2);

        // Pick a swatch from the odd icon color picker popover
        rtTriggers[0]!.click();
        const pop1 = document.querySelector<HTMLElement>('.vela-color-field-pop:last-of-type')!;
        expect(pop1).not.toBeNull();
        const greenSwatch = pop1.querySelector<HTMLButtonElement>('button[data-c]')!;
        const chosenOdd = greenSwatch.dataset.c!;
        greenSwatch.click();

        // Pick a different swatch from the even icon color picker popover
        rtTriggers[1]!.click();
        const pops = [...document.querySelectorAll<HTMLElement>('.vela-color-field-pop')];
        const pop2 = pops[pops.length - 1]!;
        const evenSwatches = [...pop2.querySelectorAll<HTMLButtonElement>('button[data-c]')];
        const chosenEvenBtn = evenSwatches[evenSwatches.length - 1]!;
        const chosenEven = chosenEvenBtn.dataset.c!;
        chosenEvenBtn.click();

        expect(sidebar.style.getPropertyValue('--_sidebar-icon-odd')).toBe(chosenOdd);
        expect(sidebar.style.getPropertyValue('--_sidebar-icon-even')).toBe(chosenEven);

        const encoded = encodeState(ws.getState());
        expect(encoded).toBeTypeOf('string');
        const decoded = decodeState(encoded);
        expect(decoded?.sidebarColors).toEqual({ odd: chosenOdd, even: chosenEven });
    });

    it('spaces the symbol status line cleanly above the top indicator legend without overlap', () => {
        const { host, ws } = mountWorkspace();
        const statusline = host.querySelector<HTMLElement>('.vela-statusline')!;
        const cellHost = ws.cell('c1')!.host;
        expect(statusline).not.toBeNull();
        expect(cellHost.classList.contains('vela-has-statusline')).toBe(true);

        // Single-line and stacked fallback shifts clear the 24-28px status line height cleanly
        const css = [...document.head.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
        expect(css).toContain('translateY(var(--_sl-shift, 32px))');
        expect(css).toContain('translateY(var(--_sl-shift, 54px))');

        // Dynamic measurement: when the statusline reports 28px height, --_sl-shift updates to 34px (28 + 6px gap)
        Object.defineProperty(statusline, 'getBoundingClientRect', {
            configurable: true,
            value: () => ({ top: 8, bottom: 36, left: 10, right: 260, width: 250, height: 28 }),
        });
        ws.cell('c1')!.setSymbol('ETHUSDT');
        expect(cellHost.style.getPropertyValue('--_sl-shift')).toBe('34px');
    });
});

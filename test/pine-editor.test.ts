// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { PineEditor } from '../src/widget/pine-editor';
import { IndicatorPicker } from '../src/widget/indicator-picker';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { installCanvasStandIn } from './support/canvas-stand-in';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

function createHost(): HTMLElement {
    const el = document.createElement('div');
    document.body.appendChild(el);
    return el;
}

describe('PineEditor Component', () => {
    let host: HTMLElement;

    afterEach(() => {
        host?.remove();
    });

    it('creates pine editor and toggles visibility', () => {
        host = createHost();
        const addIndicator = vi.fn();
        const editor = new PineEditor({ host, addIndicator });

        expect(editor.isOpen).toBe(false);
        expect(editor.el.hidden).toBe(true);

        editor.open();
        expect(editor.isOpen).toBe(true);
        expect(editor.el.hidden).toBe(false);

        editor.close();
        expect(editor.isOpen).toBe(false);
        expect(editor.el.hidden).toBe(true);

        editor.toggle();
        expect(editor.isOpen).toBe(true);

        editor.destroy();
    });

    it('loads script and adds to chart', () => {
        host = createHost();
        const addIndicator = vi.fn();
        const editor = new PineEditor({ host, addIndicator });

        editor.loadScript('My Super SMA', `//@version=5
indicator("My Super SMA", overlay=true)
plot(close)
`);

        editor.addToChart();
        expect(addIndicator).toHaveBeenCalledWith({
            name: 'My Super SMA',
            script: expect.stringContaining('My Super SMA'),
            language: 'pine',
        });

        editor.destroy();
    });

    it('passes Pine v6 source through to the registered compiler without a legacy pre-parse', () => {
        host = createHost();
        const addIndicator = vi.fn();
        const editor = new PineEditor({ host, addIndicator });

        editor.loadScript('Advanced Pine', `//@version=6
indicator("Advanced Pine", overlay=true)
style = input.string("Solid", options=["Solid", "Dashed"])
plot(ta.ema(close, 20), color=color.new(#009f8c, 0))`);
        editor.addToChart();

        expect(addIndicator).toHaveBeenCalledWith(expect.objectContaining({ name: 'Advanced Pine', language: 'pine' }));
        editor.destroy();
    });

    it('handles maximize toggle and callbacks', () => {
        host = createHost();
        const onMaximize = vi.fn();
        const onClose = vi.fn();
        const editor = new PineEditor({
            host,
            addIndicator: vi.fn(),
            onMaximize,
            onClose,
        });

        editor.open();
        editor.toggleMaximize();
        expect(onMaximize).toHaveBeenCalledWith(true);
        expect(editor.el.getAttribute('data-maximized')).toBe('1');

        editor.toggleMaximize();
        expect(onMaximize).toHaveBeenCalledWith(false);
        expect(editor.el.hasAttribute('data-maximized')).toBe(false);

        editor.close();
        expect(onClose).toHaveBeenCalled();

        editor.destroy();
    });

    it('updates live indicator in place on chart via Save and Update on chart without adding duplicates', async () => {
        host = createHost();
        const addIndicator = vi.fn().mockReturnValue({ id: 'ind-1' });
        const updateIndicator = vi.fn().mockResolvedValue({ ok: true, error: null });
        let live = true;
        const editor = new PineEditor({
            host,
            addIndicator,
            updateIndicator,
            hasIndicator: (id) => live && id === 'ind-1',
        });
        editor.open();

        editor.newScript();
        const textarea = editor.el.querySelector<HTMLTextAreaElement>('.vela-pe-textarea')!;
        const nameInput = editor.el.querySelector<HTMLInputElement>('.vela-pe-name-input')!;
        const addBtn = editor.el.querySelector<HTMLButtonElement>('.vela-pe-btn-accent')!;
        const saveBtn = editor.el.querySelector<HTMLButtonElement>('.vela-pe-save-btn')!;
        const addCopyBtn = editor.el.querySelector<HTMLButtonElement>('.vela-pe-add-copy-btn')!;
        const statePill = editor.el.querySelector<HTMLElement>('.vela-pe-state-pill')!;

        // Auto-extracts indicator title when pasting into a new script
        textarea.value = `//@version=5\nindicator("Lookalike Bands", overlay=true)\nplot(ta.sma(close, 10))`;
        textarea.dispatchEvent(new Event('input'));
        expect(nameInput.value).toBe('Lookalike Bands');
        expect(statePill.textContent).toBe('Unsaved');

        // Adding binds the live handle and flips CTA to "Update on chart"
        addBtn.click();
        expect(addIndicator).toHaveBeenCalledTimes(1);
        expect(addBtn.textContent).toContain('Update on chart');
        expect(addCopyBtn.hidden).toBe(false);
        expect(saveBtn.textContent).toContain('Save & Update');

        // Edit and click Save -> saves to My Scripts AND updates existing chart indicator in place
        textarea.value = `//@version=5\nindicator("Lookalike Bands", overlay=true)\nplot(ta.sma(close, 20))`;
        textarea.dispatchEvent(new Event('input'));
        saveBtn.click();
        await Promise.resolve();
        expect(updateIndicator).toHaveBeenCalledWith('ind-1', {
            name: 'Lookalike Bands',
            script: expect.stringContaining('ta.sma(close, 20)'),
            language: 'pine',
        });
        expect(addIndicator).toHaveBeenCalledTimes(1);
        expect(statePill.textContent).toBe('Saved');

        // Edit again and click "Update on chart" -> updates in place without duplicating
        textarea.value = `//@version=5\nindicator("Lookalike Bands", overlay=true)\nplot(ta.sma(close, 50))`;
        textarea.dispatchEvent(new Event('input'));
        expect(statePill.textContent).toBe('Modified');
        addBtn.click();
        await Promise.resolve();
        expect(updateIndicator).toHaveBeenCalledTimes(2);
        expect(addIndicator).toHaveBeenCalledTimes(1);

        // Removing the live indicator from chart switches CTA back to "Add to chart"
        live = false;
        editor.notifyIndicatorRemoved('ind-1');
        expect(addBtn.textContent).toContain('Add to chart');
        expect(addCopyBtn.hidden).toBe(true);

        editor.destroy();
    });

    it('imports .txt files containing Pine Script code and exports current script as .txt', async () => {
        host = createHost();
        const onExport = vi.fn();
        const addIndicator = vi.fn();
        const editor = new PineEditor({ host, addIndicator, onExport });
        editor.open();

        const importBtn = editor.el.querySelector<HTMLButtonElement>('.vela-pe-import-btn')!;
        const fileInput = editor.el.querySelector<HTMLInputElement>('.vela-pe-file-input')!;
        const exportBtn = editor.el.querySelector<HTMLButtonElement>('.vela-pe-export-btn')!;
        expect(importBtn).not.toBeNull();
        expect(fileInput.accept).toContain('.txt');
        expect(exportBtn).not.toBeNull();

        // Capture anchor download triggered by export
        const downloads: Array<{ filename: string; href: string }> = [];
        const anchorClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
            downloads.push({ filename: this.download, href: this.href });
        };

        try {
            // 1. Import a .txt file with indicator("Custom Momentum")
            const pineTxt = '//@version=5\nindicator("Custom Momentum", overlay=false)\nplot(ta.rsi(close, 14))\n';
            const res = await editor.importTextFile({
                name: 'momentum_strategy.txt',
                text: async () => pineTxt,
            });
            expect(res).toEqual({ name: 'Custom Momentum', source: pineTxt });
            expect(editor.getState().name).toBe('Custom Momentum');
            expect(editor.getState().source).toBe(pineTxt);
            expect(editor.getState().status).toContain('Imported "Custom Momentum"');

            // 2. Import a .txt file without indicator() call -> uses sanitized filename
            const plainTxt = '//@version=5\nplot(close)\n';
            await editor.importTextFile({
                name: 'my_custom_signal.txt',
                text: async () => plainTxt,
            });
            expect(editor.getState().name).toBe('my_custom_signal');
            expect(editor.getState().source).toBe(plainTxt);

            // 3. Reject empty file cleanly
            const emptyRes = await editor.importTextFile({ name: 'empty.txt', text: async () => '   \n' });
            expect(emptyRes).toBeNull();
            expect(editor.el.querySelector<HTMLElement>('.vela-pe-status')!.dataset.status).toBe('error');

            // 4. Export current script as .txt
            await editor.importTextFile({ name: 'signal.txt', text: async () => pineTxt });
            const exported = editor.exportScript();
            expect(exported).toEqual({ filename: 'Custom Momentum.txt', content: pineTxt });
            expect(onExport).toHaveBeenCalledWith('Custom Momentum.txt', pineTxt);
            expect(downloads[0]?.filename).toBe('Custom Momentum.txt');
        } finally {
            HTMLAnchorElement.prototype.click = anchorClick;
            editor.destroy();
        }
    });

    it('exports existing Pine indicators from IndicatorPicker and chart legend', async () => {
        const restoreCanvas = installCanvasStandIn();
        const downloads: Array<{ filename: string; href: string }> = [];
        const anchorClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
            downloads.push({ filename: this.download, href: this.href });
        };

        host = createHost();
        const sampleScript = '//@version=5\nindicator("Sample Trend")\nplot(ta.ema(close, 12))';

        try {
            // IndicatorPicker detail pane shows Export button for rows with Pine source
            const onExport = vi.fn();
            const picker = new IndicatorPicker({
                host,
                library: () => [
                    {
                        name: 'Sample Trend',
                        language: 'pine',
                        community: true,
                        source: sampleScript,
                    },
                ],
                onChart: () => [],
                onAdd: () => {},
                onRemove: () => {},
                onExport,
            });
            Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
            picker.open();
            await new Promise((r) => setTimeout(r, 20));
            const expBtn = host.ownerDocument.querySelector<HTMLButtonElement>('.vela-ip-dexport');
            expect(expBtn).not.toBeNull();
            expBtn!.click();
            expect(onExport).toHaveBeenCalledWith(expect.objectContaining({ name: 'Sample Trend', source: sampleScript }));
            picker.destroy();

            // Chart legend built-in actions expose 'pine-export' and download .txt on run
            const ws = new VelaWorkspace(host, {
                layout: '1',
                layoutMode: 'desktop',
                symbol: 'mock:BTCUSDT',
                volume: false,
                providers: { mock: () => ({ getBars: async () => [] }) },
            });
            await ws.cells()[0]!.chart.ready();
            const actions = (ws as unknown as {
                legendBuiltinActionsForCell: (id: string) => Array<{
                    id: string;
                    when?: (ind: { id: string; title: string; source?: string; language?: string }) => boolean;
                    run: (ctx: unknown, ind: { id: string; title: string; source?: string; language?: string }) => void;
                }>;
            }).legendBuiltinActionsForCell('c1');
            const exportLegend = actions.find((a) => a.id === 'pine-export')!;
            expect(exportLegend).toBeDefined();
            const ind = { id: 'ind-1', title: 'Sample Trend', source: sampleScript, language: 'pine' };
            expect(exportLegend.when?.(ind)).toBe(true);
            exportLegend.run({}, ind);
            expect(downloads[0]?.filename).toBe('Sample Trend.txt');
            ws.destroy();
        } finally {
            HTMLAnchorElement.prototype.click = anchorClick;
            restoreCanvas();
        }
    }, 15_000);
});

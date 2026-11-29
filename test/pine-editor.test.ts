// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { PineEditor } from '../src/widget/pine-editor';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };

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
});

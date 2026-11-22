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
});

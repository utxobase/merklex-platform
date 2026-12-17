// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    DEFAULT_QUOTE_MARQUEE_TEXT,
    getQuoteMarqueeSettings,
    mountQuoteMarquee,
    QUOTE_MARQUEE_STORAGE_KEY,
    setQuoteMarqueeSettings,
    type QuoteMarqueeHandle,
} from '../src/widget/quote-marquee';
import { SettingsDialog } from '../src/renderers/native/chrome/SettingsDialog';
import { NativeRenderer } from '../src/renderers/native/NativeRenderer';
import { DARK_THEME } from '../src/core/theme';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
HTMLElement.prototype.scrollIntoView ??= () => {};

describe('quote marquee & canvas settings customization', () => {
    let host: HTMLDivElement;
    let marquee: QuoteMarqueeHandle | null = null;
    let dialog: SettingsDialog | null = null;
    let store: Record<string, string> = {};

    beforeEach(() => {
        store = {};
        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            value: {
                getItem: (k: string) => (k in store ? store[k]! : null),
                setItem: (k: string, v: string) => {
                    store[k] = String(v);
                },
                removeItem: (k: string) => {
                    delete store[k];
                },
                clear: () => {
                    store = {};
                },
            },
        });
        host = document.createElement('div');
        document.body.appendChild(host);
    });

    afterEach(() => {
        marquee?.destroy();
        marquee = null;
        dialog?.destroy();
        dialog = null;
        document.body.innerHTML = '';
        store = {};
    });

    it('renders right-to-left sliding quote marquee and reacts live to quote edits & toggles', () => {
        marquee = mountQuoteMarquee(host, document, { variant: 'hero' });
        const el = marquee.getElement();

        expect(el.hidden).toBe(false);
        expect(el.textContent).toContain(DEFAULT_QUOTE_MARQUEE_TEXT);
        expect(el.querySelectorAll('.vela-qm-group')).toHaveLength(2);
        const styleText = document.getElementById('vela-quote-marquee-style')?.textContent ?? '';
        expect(styleText).toContain('translate3d(-50%, 0, 0)');

        setQuoteMarqueeSettings({ quote: 'HUNT ALPHA NOT NOISE' });
        expect(el.textContent).toContain('HUNT ALPHA NOT NOISE');
        expect(el.hidden).toBe(false);

        setQuoteMarqueeSettings({ enabled: false });
        expect(el.hidden).toBe(true);

        setQuoteMarqueeSettings({ enabled: true });
        expect(el.hidden).toBe(false);
    });

    it('allows customizing the marquee quote and visibility through Canvas settings host text rows', () => {
        marquee = mountQuoteMarquee(host, document, { variant: 'workspace' });
        const dlgHost = document.createElement('div');
        document.body.appendChild(dlgHost);

        dialog = new SettingsDialog(dlgHost, DARK_THEME);
        dialog.setHostSections([
            {
                title: 'Quote marquee',
                id: 'quote-marquee',
                placement: 'canvas',
                rows: [
                    {
                        kind: 'toggle',
                        label: 'Show quote marquee',
                        id: 'enabled',
                        get: () => getQuoteMarqueeSettings().enabled,
                        set: (v) => setQuoteMarqueeSettings({ enabled: v }),
                    },
                    {
                        kind: 'text',
                        label: 'Custom quote',
                        placeholder: 'Enter scrolling quote…',
                        id: 'quote',
                        get: () => getQuoteMarqueeSettings().quote,
                        set: (v) => setQuoteMarqueeSettings({ quote: v }),
                    },
                ],
            },
        ]);

        dialog.open(new NativeRenderer().getConfig(), () => undefined, undefined, undefined, 'Canvas');
        const inputs = [...dlgHost.querySelectorAll<HTMLInputElement>('input')];
        const quoteInput = inputs.find((inp) => inp.value === DEFAULT_QUOTE_MARQUEE_TEXT);
        expect(quoteInput).toBeTruthy();

        quoteInput!.value = 'STAY SHARP STAY LIQUID';
        quoteInput!.dispatchEvent(new Event('input', { bubbles: true }));
        quoteInput!.dispatchEvent(new Event('change', { bubbles: true }));

        expect(getQuoteMarqueeSettings().quote).toBe('STAY SHARP STAY LIQUID');
        expect(JSON.parse(store[QUOTE_MARQUEE_STORAGE_KEY]!).quote).toBe('STAY SHARP STAY LIQUID');
        expect(marquee.getElement().textContent).toContain('STAY SHARP STAY LIQUID');
    });
});

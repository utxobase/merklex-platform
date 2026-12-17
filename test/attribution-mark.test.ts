import { describe, expect, it } from 'vitest';
import { attributionMarkColor, createAttributionMark, createCustomMark } from '../src/renderers/native/chrome/AttributionMark';
import { VELA_LETTERS_SVG, VELA_MARK_SVG } from '../src/renderers/native/chrome/vela-logos';

/** The DOM subset the mark builders touch — tests run in a plain node environment. */
function stubDocument(): Document {
    const makeEl = (): Record<string, unknown> => {
        const attributes: Record<string, string> = {};
        const listeners: Record<string, Array<(e: unknown) => void>> = {};
        return {
            className: '',
            id: '',
            textContent: '',
            innerHTML: '',
            style: { setProperty: () => undefined },
            dataset: {},
            attributes,
            listeners,
            setAttribute(name: string, val: string) {
                attributes[name] = val;
            },
            getAttribute(name: string) {
                return attributes[name] ?? null;
            },
            addEventListener(type: string, fn: (e: unknown) => void) {
                (listeners[type] ??= []).push(fn);
            },
            children: [] as unknown[],
            append(...nodes: unknown[]) {
                (this.children as unknown[]).push(...nodes);
            },
            appendChild: () => undefined,
        };
    };
    return {
        getElementById: () => null,
        createElement: () => makeEl(),
        head: { appendChild: () => undefined },
    } as unknown as Document;
}

describe('attributionMarkColor', () => {
    it('is white on dark chart backgrounds', () => {
        expect(attributionMarkColor('#151619')).toBe('#ffffff');
        expect(attributionMarkColor('#000000')).toBe('#ffffff');
        expect(attributionMarkColor('rgb(30, 32, 38)')).toBe('#ffffff');
    });

    it('is black on light chart backgrounds', () => {
        expect(attributionMarkColor('#ffffff')).toBe('#000000');
        expect(attributionMarkColor('#f8fafc')).toBe('#000000');
        expect(attributionMarkColor('#fff')).toBe('#000000');
        expect(attributionMarkColor('rgb(240, 240, 240)')).toBe('#000000');
    });

    it('switches with no mid-tone in between as the background brightens', () => {
        const ramp = ['#101010', '#404040', '#606060', '#a0a0a0', '#d0d0d0', '#ffffff'];
        const inks = ramp.map((bg) => attributionMarkColor(bg));
        expect(new Set(inks)).toEqual(new Set(['#ffffff', '#000000']));
        expect(inks[0]).toBe('#ffffff');
        expect(inks[inks.length - 1]).toBe('#000000');
        // one crossover only — never white → gray → black
        const flips = inks.filter((ink, i) => i > 0 && ink !== inks[i - 1]).length;
        expect(flips).toBe(1);
    });
});

describe('attribution mark screenshot opt-in', () => {
    // The PNG export rasterizes only overlays tagged `data-vela-screenshot`; a mark
    // that loses the tag silently vanishes from every exported chart.
    it('the built-in mark opts into the PNG export', () => {
        const mark = createAttributionMark(stubDocument(), '#151619');
        expect(mark.dataset.velaScreenshot).toBe('1');
    });

    it('a host-supplied custom mark opts in the same way', () => {
        const mark = createCustomMark(stubDocument(), 'ACME', '#151619');
        expect(mark.dataset.velaScreenshot).toBe('1');
    });
});

describe('the built-in mark is Merklex\'s', () => {
    it('shows the M mark beside the wordmark and triggers the 6s easter egg instead of opening merklex.io', () => {
        let activated = 0;
        const mark = createAttributionMark(stubDocument(), '#151619', null, () => {
            activated += 1;
        }) as unknown as {
            href?: string;
            target?: string;
            title: string;
            attributes: Record<string, string>;
            listeners: Record<string, Array<(e: unknown) => void>>;
            children: Array<{ className: string; innerHTML: string }>;
        };
        const [symbol, letters] = mark.children;
        expect(symbol?.className).toBe('vela-attr-symbol');
        expect(symbol?.innerHTML).toBe(VELA_MARK_SVG);
        expect(letters?.className).toBe('vela-attr-wordmark');
        expect(letters?.innerHTML).toBe(VELA_LETTERS_SVG);
        expect(mark.href).toBeUndefined();
        expect(mark.target).toBeUndefined();
        expect(mark.attributes.role).toBe('button');
        expect(mark.attributes.tabindex).toBe('0');
        expect(mark.title).toBe('Charting by Merklex');

        let prevented = 0;
        let stopped = 0;
        const clickHandlers = mark.listeners.click ?? [];
        expect(clickHandlers.length).toBeGreaterThan(0);
        for (const fn of clickHandlers) {
            fn({ preventDefault: () => { prevented += 1; }, stopPropagation: () => { stopped += 1; } });
        }
        expect(activated).toBe(1);
        expect(prevented).toBe(1);
        expect(stopped).toBe(1);

        for (const fn of mark.listeners.keydown ?? []) {
            fn({ key: 'Enter', preventDefault: () => { prevented += 1; }, stopPropagation: () => { stopped += 1; } });
        }
        expect(activated).toBe(2);
    });

    it('both halves are inline SVGs that paint via currentColor, on one shared height and baseline', () => {
        for (const svg of [VELA_MARK_SVG, VELA_LETTERS_SVG]) {
            expect(svg).toContain('<svg');
            expect(svg).toContain('currentColor');
            expect(svg).not.toContain('data:image/png');
        }
        // Same viewBox y-range: drawn at one CSS height, the letters land on the M's baseline.
        const yRange = (svg: string) => svg.match(/viewBox="[\d.]+ (-?[\d.]+) [\d.]+ ([\d.]+)"/)?.slice(1);
        expect(yRange(VELA_MARK_SVG)).toEqual(['0', '24']);
        expect(yRange(VELA_LETTERS_SVG)).toEqual(yRange(VELA_MARK_SVG));
    });

    it('renders the Medusa with snakes emblem alongside the Merklex wordmark', () => {
        expect(VELA_MARK_SVG).toContain('fill-rule="evenodd"');
        expect(VELA_MARK_SVG).toContain('#ef1823');
        expect(VELA_LETTERS_SVG).toContain('>Merklex<');
    });

    it('injects responsive attribution icon sizing for laptop, iPad tablet, and mobile viewports', () => {
        let injectedCss = '';
        const doc = {
            getElementById: () => null,
            createElement: () => {
                const el = stubDocument().createElement('a') as unknown as Record<string, unknown>;
                Object.defineProperty(el, 'textContent', {
                    get: () => injectedCss,
                    set: (v: string) => {
                        injectedCss = v;
                    },
                });
                return el;
            },
            head: { appendChild: () => undefined },
        } as unknown as Document;

        createAttributionMark(doc, '#151619');
        expect(injectedCss).toContain('height: 28px;');
        expect(injectedCss).toContain('@media (width <= 1024px)');
        expect(injectedCss).toContain('height: 24px;');
        expect(injectedCss).toContain('@media (width <= 640px)');
        expect(injectedCss).toContain('height: 19px;');
    });
});

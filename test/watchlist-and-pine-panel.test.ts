// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerWatchlistPanel } from '../src/widget/watchlist';
import { registerPineEditorPanel } from '../src/widget/pine-editor-panel';
import { PineEditor, highlightCode } from '../src/widget/pine-editor';
import { clearMyScripts, listMyScripts } from '../src/widget/my-scripts';
import { TsScriptEngine, transpileTsToJs } from '../src/core/engine/ts-engine';
import { PineEngine } from '@luxalgo/vela-pinets';
import type { IndicatorModel, LineLikeSeries, OHLCV } from '../src/plugin';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    clearMyScripts();
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') localStorage.clear();
    document.body.replaceChildren();
});

function mountWorkspace(): { ws: VelaWorkspace; root: HTMLElement } {
    disposers.push(registerWatchlistPanel(), registerPineEditorPanel());
    const host = document.createElement('div');
    document.body.append(host);
    const ws = new VelaWorkspace(host, {
        layout: '1',
        layoutMode: 'desktop',
        sidebar: true,
        pineEditor: false,
    });
    disposers.push(() => ws.destroy());
    return { ws, root: host.querySelector<HTMLElement>('.vela-workspace')! };
}

const sidebarBtn = (root: HTMLElement, id: string): HTMLButtonElement =>
    root.querySelector<HTMLButtonElement>(`.vela-sidebar-btn[data-id="${id}"]`)!;

describe('Watchlist & Pine Editor right-side panels', () => {
    it('toggles between watchlist and pine editor from the right vertical sidebar', () => {
        const { root } = mountWorkspace();
        const wlBtn = sidebarBtn(root, 'watchlist');
        const peBtn = sidebarBtn(root, 'pineEditor');
        expect(wlBtn).not.toBeNull();
        expect(peBtn).not.toBeNull();

        // Open watchlist
        wlBtn.click();
        expect(wlBtn.dataset.active).toBe('1');
        expect(peBtn.dataset.active).toBe('');
        const wlPanel = root.querySelector<HTMLElement>('.vela-panel-watchlist');
        expect(wlPanel).not.toBeNull();
        expect(wlPanel!.hidden).toBe(false);

        // Toggle to Pine Editor — closes watchlist (dock exclusivity)
        peBtn.click();
        expect(peBtn.dataset.active).toBe('1');
        expect(wlBtn.dataset.active).toBe('');
        expect(wlPanel!.hidden).toBe(true);
        const pePanel = root.querySelector<HTMLElement>('.vela-panel-pineEditor');
        expect(pePanel).not.toBeNull();
        expect(pePanel!.hidden).toBe(false);

        // Close Pine Editor via sidebar toggle button
        peBtn.click();
        expect(peBtn.dataset.active).toBe('');
        expect(pePanel!.hidden).toBe(true);
    });

    it('adds, favorites, filters, removes tickers, and switches chart symbol', () => {
        const { ws, root } = mountWorkspace();
        sidebarBtn(root, 'watchlist').click();

        const panel = root.querySelector<HTMLElement>('.vela-panel-watchlist')!;
        const search = panel.querySelector<HTMLInputElement>('.vela-wl-search')!;
        const addBtn = panel.querySelector<HTMLButtonElement>('.vela-wl-add-btn')!;

        // Add custom ticker
        search.value = 'PEPEUSDT';
        addBtn.click();
        const tickers = [...panel.querySelectorAll('.vela-wl-ticker')].map((el) => el.textContent);
        expect(tickers).toContain('PEPEUSDT');

        // Star PEPEUSDT as favorite
        const pepeRow = [...panel.querySelectorAll('.vela-wl-row')].find(
            (r) => r.querySelector('.vela-wl-ticker')?.textContent === 'PEPEUSDT',
        )!;
        const starBtn = pepeRow.querySelector<HTMLButtonElement>('.vela-wl-star')!;
        expect(starBtn.dataset.fav).toBe('0');
        starBtn.click();

        // Switch to Favorites tab — only PEPEUSDT should show
        const favTab = panel.querySelectorAll<HTMLButtonElement>('.vela-wl-tab')[1]!;
        favTab.click();
        const favTickers = [...panel.querySelectorAll('.vela-wl-ticker')].map((el) => el.textContent);
        expect(favTickers).toEqual(['PEPEUSDT']);

        // Adding a ticker while on Favorites tab marks it as favorite automatically
        search.value = 'LINKUSDT';
        addBtn.click();
        const favTickersAfter = [...panel.querySelectorAll('.vela-wl-ticker')].map((el) => el.textContent);
        expect(favTickersAfter).toEqual(['PEPEUSDT', 'LINKUSDT']);

        // Remove LINKUSDT
        const linkRow = [...panel.querySelectorAll('.vela-wl-row')].find(
            (r) => r.querySelector('.vela-wl-ticker')?.textContent === 'LINKUSDT',
        )!;
        linkRow.querySelector<HTMLButtonElement>('.vela-wl-remove')!.click();
        expect([...panel.querySelectorAll('.vela-wl-ticker')].map((el) => el.textContent)).toEqual(['PEPEUSDT']);

        // Clicking row switches active chart symbol
        const activeRow = panel.querySelector<HTMLElement>('.vela-wl-row')!;
        activeRow.click();
        expect(ws.context().symbol).toContain('PEPEUSDT');
    });

    it('groups default tickers into Crypto, Stocks, Metals sections and supports adding/deleting sections from toolbar', () => {
        const { root } = mountWorkspace();
        sidebarBtn(root, 'watchlist').click();

        const panel = root.querySelector<HTMLElement>('.vela-panel-watchlist')!;
        const sectionNames = (): string[] =>
            [...panel.querySelectorAll('.vela-wl-section-toggle')].map((el) => el.textContent?.replace(/\s*\(\d+\)$/, '') ?? '');

        expect(sectionNames()).toEqual(['Crypto', 'Stocks', 'Metals']);

        // Add Section button in the watchlist toolbar opens inline bar and adds a new section
        const addSecBtn = panel.querySelector<HTMLButtonElement>('.vela-wl-add-sec-btn')!;
        expect(addSecBtn).not.toBeNull();
        const secBar = panel.querySelector<HTMLElement>('.vela-wl-sec-bar')!;
        expect(secBar.hidden).toBe(true);
        addSecBtn.click();
        expect(secBar.hidden).toBe(false);

        const secInput = panel.querySelector<HTMLInputElement>('.vela-wl-sec-input')!;
        const secConfirm = panel.querySelector<HTMLButtonElement>('.vela-wl-sec-confirm')!;
        secInput.value = 'Forex';
        secConfirm.click();
        expect(secBar.hidden).toBe(true);
        expect(sectionNames()).toEqual(['Crypto', 'Stocks', 'Metals', 'Forex']);

        // New section becomes the active target, so adding EURUSD places it under Forex
        const search = panel.querySelector<HTMLInputElement>('.vela-wl-search')!;
        const addBtn = panel.querySelector<HTMLButtonElement>('.vela-wl-add-btn')!;
        search.value = 'EURUSD';
        addBtn.click();
        const forexHdr = panel.querySelector<HTMLElement>('.vela-wl-section-hdr[data-active-section="1"]')!;
        expect(forexHdr.textContent).toContain('Forex (1)');

        // Collapse Stocks section hides its tickers until expanded again
        const stocksToggle = [...panel.querySelectorAll<HTMLButtonElement>('.vela-wl-section-toggle')].find((b) =>
            b.textContent?.startsWith('Stocks'),
        )!;
        expect([...panel.querySelectorAll('.vela-wl-ticker')].map((el) => el.textContent)).toContain('AAPL');
        stocksToggle.click();
        expect([...panel.querySelectorAll('.vela-wl-ticker')].map((el) => el.textContent)).not.toContain('AAPL');

        // Delete the custom Forex section
        forexHdr.querySelector<HTMLButtonElement>('.vela-wl-section-del')!.click();
        expect(sectionNames()).toEqual(['Crypto', 'Stocks', 'Metals']);
    });

    it('displays 24H % change next to each ticker price and sorts by 24H %', async () => {
        disposers.push(registerWatchlistPanel());
        const barsByTicker: Record<string, OHLCV[]> = {
            BTCUSDT: [
                { time: 1_700_000_000_000, open: 100, high: 105, low: 95, close: 100, volume: 10 },
                { time: 1_700_086_400_000, open: 100, high: 112, low: 99, close: 110, volume: 12 }, // +10.00%
            ],
            ETHUSDT: [
                { time: 1_700_000_000_000, open: 100, high: 105, low: 95, close: 100, volume: 10 },
                { time: 1_700_086_400_000, open: 100, high: 101, low: 78, close: 80, volume: 12 }, // -20.00%
            ],
            SOLUSDT: [
                { time: 1_700_000_000_000, open: 100, high: 105, low: 95, close: 100, volume: 10 },
                { time: 1_700_086_400_000, open: 100, high: 126, low: 99, close: 125, volume: 12 }, // +25.00%
            ],
        };
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            providers: {
                mock: () => ({
                    getBars: async (ticker: string) => barsByTicker[ticker] ?? [],
                }),
            },
            sidebar: true,
            pineEditor: false,
            volume: false,
        });
        disposers.push(() => ws.destroy());
        await ws.cells()[0]!.chart.ready();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        sidebarBtn(root, 'watchlist').click();
        await new Promise((r) => setTimeout(r, 80));

        const panel = root.querySelector<HTMLElement>('.vela-panel-watchlist')!;
        // Price, 24H Vol and 24H % sit side-by-side inside .vela-wl-row (direct children)
        const btcRow = [...panel.querySelectorAll('.vela-wl-row')].find((r) => r.querySelector('.vela-wl-ticker')?.textContent === 'BTCUSDT')!;
        expect(btcRow.querySelector('.vela-wl-price')?.textContent).toBe('110.0000');
        expect(btcRow.querySelector('.vela-wl-vol')?.textContent).toBe('$1.3k');
        expect(btcRow.querySelector('.vela-wl-change')?.textContent).toBe('+10.00%');
        expect(btcRow.querySelector('.vela-wl-price-col')).toBeNull();

        // Sort header labeled "24H %" sorts descending first (SOLUSDT +25%, BTCUSDT +10%, ... ETHUSDT -20%)
        const chgCol = panel.querySelector<HTMLButtonElement>('.vela-wl-col-chg')!;
        expect(chgCol.textContent).toBe('24H %');
        chgCol.click();
        const cryptoTickers = () => {
            const rows: string[] = [];
            let el = panel.querySelector('.vela-wl-section-hdr[data-section-id="crypto"]')?.nextElementSibling;
            while (el && el.classList.contains('vela-wl-row')) {
                const sym = el.querySelector('.vela-wl-ticker')?.textContent;
                if (sym) rows.push(sym);
                el = el.nextElementSibling;
            }
            return rows;
        };
        expect(cryptoTickers()[0]).toBe('SOLUSDT');
        expect(cryptoTickers()[1]).toBe('BTCUSDT');
        // Second click sorts ascending (-20% first)
        chgCol.click();
        expect(cryptoTickers()[0]).toBe('ETHUSDT');
    });

    it('supports dragging and rearranging both tickers and sections with persistence', () => {
        const { root } = mountWorkspace();
        sidebarBtn(root, 'watchlist').click();

        const panel = root.querySelector<HTMLElement>('.vela-panel-watchlist')!;
        const dragEv = (type: string, clientY = 0) =>
            Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientY });

        const cryptoRows = () => {
            const list: HTMLElement[] = [];
            let el = panel.querySelector('.vela-wl-section-hdr[data-section-id="crypto"]')?.nextElementSibling;
            while (el && el.classList.contains('vela-wl-row')) {
                list.push(el as HTMLElement);
                el = el.nextElementSibling;
            }
            return list;
        };

        // 1. Reorder tickers within Crypto: drag SOLUSDT (index 2) before BTCUSDT (index 0)
        const initialRows = cryptoRows();
        const btcRow = initialRows[0]!;
        const solRow = initialRows[2]!;
        expect(btcRow.dataset.ticker).toBe('BTCUSDT');
        expect(solRow.dataset.ticker).toBe('SOLUSDT');
        btcRow.getBoundingClientRect = () => ({ top: 100, bottom: 144, height: 44, left: 0, right: 300, width: 300, x: 0, y: 100, toJSON: () => ({}) });

        solRow.dispatchEvent(dragEv('dragstart', 200));
        btcRow.dispatchEvent(dragEv('dragover', 105));
        expect(btcRow.dataset.dropPos).toBe('before');
        btcRow.dispatchEvent(dragEv('drop', 105));
        solRow.dispatchEvent(dragEv('dragend', 105));

        expect(cryptoRows().slice(0, 2).map((r) => r.dataset.ticker)).toEqual(['SOLUSDT', 'BTCUSDT']);

        // 2. Move SOLUSDT across sections into Stocks by dropping onto the Stocks section header
        const stocksHdr = panel.querySelector<HTMLElement>('.vela-wl-section-hdr[data-section-id="stocks"]')!;
        cryptoRows()[0]!.dispatchEvent(dragEv('dragstart', 110));
        stocksHdr.dispatchEvent(dragEv('dragover', 300));
        expect(stocksHdr.dataset.dropInto).toBe('1');
        stocksHdr.dispatchEvent(dragEv('drop', 300));
        expect(panel.querySelector('.vela-wl-section-hdr[data-section-id="stocks"]')?.textContent).toContain('Stocks (7)');
        expect(panel.querySelector('.vela-wl-section-hdr[data-section-id="crypto"]')?.textContent).toContain('Crypto (7)');

        // 3. Reorder sections: drag Metals before Crypto
        const sectionOrder = () =>
            [...panel.querySelectorAll<HTMLElement>('.vela-wl-section-hdr')].map((h) => h.dataset.sectionId);
        expect(sectionOrder()).toEqual(['crypto', 'stocks', 'metals']);

        const cryptoHdr = panel.querySelector<HTMLElement>('.vela-wl-section-hdr[data-section-id="crypto"]')!;
        const metalsHdr = panel.querySelector<HTMLElement>('.vela-wl-section-hdr[data-section-id="metals"]')!;
        cryptoHdr.getBoundingClientRect = () => ({ top: 80, bottom: 108, height: 28, left: 0, right: 300, width: 300, x: 0, y: 80, toJSON: () => ({}) });

        metalsHdr.dispatchEvent(dragEv('dragstart', 400));
        cryptoHdr.dispatchEvent(dragEv('dragover', 84));
        expect(cryptoHdr.dataset.dropPos).toBe('before');
        cryptoHdr.dispatchEvent(dragEv('drop', 84));
        metalsHdr.dispatchEvent(dragEv('dragend', 84));

        expect(sectionOrder()).toEqual(['metals', 'crypto', 'stocks']);
        const stockTickers = [...panel.querySelectorAll<HTMLElement>('.vela-wl-row[data-section-id="stocks"]')].map(
            (r) => r.dataset.ticker,
        );
        expect(stockTickers).toContain('SOLUSDT');
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            const saved = JSON.parse(localStorage.getItem('vela-watchlist') ?? '{}') as {
                sections?: Array<{ id: string; tickers: string[] }>;
            };
            expect(saved.sections?.map((s) => s.id)).toEqual(['metals', 'crypto', 'stocks']);
            expect(saved.sections?.find((s) => s.id === 'stocks')?.tickers).toContain('SOLUSDT');
        }
    });

    it('opens Pine Editor inside the right panel and closes via its close button', () => {
        const { root } = mountWorkspace();
        const peBtn = sidebarBtn(root, 'pineEditor');
        peBtn.click();

        const pePanel = root.querySelector<HTMLElement>('.vela-panel-pineEditor')!;
        expect(pePanel.hidden).toBe(false);
        expect(pePanel.querySelector('.vela-pe-textarea')).not.toBeNull();

        // Close button inside PineEditor header closes the side panel
        const closeBtn = pePanel.querySelectorAll<HTMLButtonElement>('.vela-pe-actions .vela-pe-btn');
        closeBtn[closeBtn.length - 1]!.click();
        expect(pePanel.hidden).toBe(true);
        expect(peBtn.dataset.active).toBe('');
    });

    it('highlights code tokens and shows Pine-only language badge (no TS toggle)', () => {
        const html = highlightCode('// comment\nlen = input.int(14, "Len")\nplot(ta.ema(close, len), color=color.blue)');
        expect(html).toContain('vela-pe-tok-comment');
        expect(html).toContain('vela-pe-tok-builtin');
        expect(html).toContain('vela-pe-tok-number');
        expect(html).toContain('vela-pe-tok-string');

        const host = document.createElement('div');
        document.body.append(host);
        const added: Array<{ name: string; script: string; language: string }> = [];
        const editor = new PineEditor({ host, addIndicator: (e) => added.push(e) });
        editor.open();
        expect(editor.currentLanguage).toBe('pine');
        expect(editor.el.querySelectorAll('.vela-pe-lang-btn')).toHaveLength(0);
        expect(editor.el.querySelector('.vela-pe-lang-pill')?.textContent).toBe('Pine');

        editor.addToChart();
        expect(added[0]?.language).toBe('pine');
        editor.destroy();
    });
});

describe('TsScriptEngine', () => {
    it('strips TypeScript annotations and executes Pine-blend indicators', async () => {
        const js = transpileTsToJs(`
            interface Cfg { len: number; }
            const len: number = input.int(3, 'Len');
            const fast = ta.ema(close, len as number);
            plot(fast, { title: 'EMA', color: color.blue, width: 2 });
        `);
        expect(js).not.toContain('interface Cfg');
        expect(js).not.toContain(': number');
        expect(js).not.toContain('as number');

        const engine = new TsScriptEngine();
        const src = `
            indicator('TS Test', { overlay: true });
            const len: number = input.int(3, 'Length');
            const avg = ta.sma(close, len);
            plot(avg, { title: 'SMA', color: color.green, width: 2 });
        `;
        const prep = await engine.prepare(src, 'ts-test-1');
        expect(prep.meta?.title).toBe('TS Test');
        expect(prep.inputs.length).toBe(1);

        const bars: OHLCV[] = [
            { time: 1, open: 10, high: 11, low: 9, close: 10 },
            { time: 2, open: 10, high: 12, low: 10, close: 12 },
            { time: 3, open: 12, high: 15, low: 11, close: 14 },
        ];
        const model = await new Promise<IndicatorModel>((resolve, reject) => {
            engine.execute(
                { prepared: prep, bars, inputs: {}, market: { symbol: 'BTCUSDT', timeframe: '60' }, mode: 'static' },
                { onModel: resolve, onError: reject },
            );
        });
        const first = model.series[0] as LineLikeSeries;
        expect(first.points[2]?.value).toBe(12);
    });
});

describe('PineEditorPanel with PineEngine (u.t.x.o script)', () => {
    it('compiles and runs the u.t.x.o v6 script and surfaces errors on invalid scripts', async () => {
        disposers.push(registerPineEditorPanel());
        const host = document.createElement('div');
        document.body.append(host);
        const bars: OHLCV[] = Array.from({ length: 250 }, (_, i) => ({
            time: 1700000000000 + i * 3600_000,
            open: 100 + Math.sin(i / 10) * 5,
            high: 103 + Math.sin(i / 10) * 5,
            low: 97 + Math.sin(i / 10) * 5,
            close: 101 + Math.sin(i / 10) * 5,
            volume: 1000,
        }));
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            pineEditor: false,
            data: bars,
            engines: { pine: () => new PineEngine() },
            defaultLanguage: 'pine',
            volume: false,
        });
        disposers.push(() => ws.destroy());

        const chart = ws.cells()[0]!.chart;
        await chart.ready();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="pineEditor"]')!.click();
        const pePanel = root.querySelector<HTMLElement>('.vela-panel-pineEditor')!;
        const textarea = pePanel.querySelector<HTMLTextAreaElement>('.vela-pe-textarea')!;
        const addBtn = pePanel.querySelector<HTMLButtonElement>('.vela-pe-btn-accent')!;
        const statusEl = pePanel.querySelector<HTMLElement>('.vela-pe-status')!;

        // 1. Valid u.t.x.o v6 script
        textarea.value = `//@version=6
indicator('u.t.x.o', 'u.t.x.o', true, max_lines_count = 500, max_labels_count = 500)
bsl_color = input.color(color.teal, 'Liquidity Colors', inline = 'COLOR')
ssl_color = input.color(color.red, '', inline = 'COLOR')
ps = input.int(25, 'Liquidity Strength')
exag = input.int(5, 'Channel Growth', 1, 10)
del_untouched = input.bool(true, 'Delete After (Bars)')
del_after = input.int(1000, '', 0)
hide_channel = input.bool(false, 'Hide Expanding Channels')
line_style = input.string('Solid', 'Line Style', options = ['Solid', 'Dashed', 'Dotted'])
line_width = input.int(1, '')
atr = ta.atr(100) / 1000
var style = switch line_style
    'Solid' => line.style_solid
    'Dashed' => line.style_dashed
    'Dotted' => line.style_dotted
type liq
    array<float> price
    array<int> idx
    array<line> diag
    array<line> hrz
var BSL = liq.new(array.new_float(), array.new_int(), array.new_line(), array.new_line())
var SSL = liq.new(array.new_float(), array.new_int(), array.new_line(), array.new_line())
method add_liq(liq L, float P, int I, bool BULL) =>
    L.price.unshift(P)
    L.idx.unshift(I)
    col = BULL ? bsl_color : ssl_color
    L.hrz.unshift(line.new(I, P, bar_index, P, color = col, style = style, width = line_width))
    if not hide_channel
        y2 = P + (BULL ? 1 : -1) * (bar_index - I) * atr * exag
        L.diag.unshift(line.new(I, P, bar_index, y2, color = col, style = style, width = line_width))
        linefill.new(L.diag.get(0), L.hrz.get(0), color.new(col, 70))
method del_liq(liq L, int i, bool B) =>
    line D = na
    L.price.remove(i)
    L.idx.remove(i)
    if not hide_channel
        D := L.diag.remove(i)
        D
    H = L.hrz.remove(i)
    if del_untouched ? B : false
        if not hide_channel
            D.delete()
        H.delete()
method update_liq(liq L, bool BULL) =>
    if L.price.size() > 0
        for i = L.price.size() - 1 to 0 by 1
            L.hrz.get(i).set_x2(bar_index)
            I = L.idx.get(i)
            P = L.price.get(i)
            if not hide_channel
                y2 = P + (BULL ? 1 : -1) * (bar_index - I) * atr * exag
                L.diag.get(i).set_xy2(bar_index, y2)
            old = bar_index - I >= del_after
            if old or (BULL ? high > P : low < P)
                L.del_liq(i, old)
piv_hi = not na(ta.pivothigh(ps, ps))
piv_lo = not na(ta.pivotlow(ps, ps))
if piv_hi
    BSL.add_liq(high[ps], bar_index[ps], true)
if piv_lo
    SSL.add_liq(low[ps], bar_index[ps], false)
BSL.update_liq(true)
SSL.update_liq(false)
ema12 = ta.ema(close, input.int(12, '12 EMA'))
ema21 = ta.ema(close, input.int(21, '21 EMA'))
ema50 = ta.ema(close, input.int(50, '50 EMA'))
ema100 = ta.ema(close, input.int(100, '100 EMA'))
ema200 = ta.ema(close, input.int(200, '200 EMA'))
plot(ema12, color = color.new(#009f8c, 0), linewidth = 1, title = '12 EMA')
plot(ema21, color = color.rgb(181, 24, 24, 17), linewidth = 1, title = '21 EMA')
plot(ema50, color = color.new(#df7f2a, 0), linewidth = 1, title = '50 EMA')
plot(ema100, color = color.new(#ffffff, 0), linewidth = 1, title = '100 EMA')
plot(ema200, color = color.new(#02676e, 0), linewidth = 1, title = '200 EMA')
ema100_touch = low <= ema100 and high >= ema100
plotshape(ema100_touch and close[1] > ema100[1], title = '100 EMA Bull', style = shape.triangleup, location = location.belowbar, color = color.teal, size = size.tiny)
plotshape(ema100_touch and close[1] < ema100[1], title = '100 EMA Bear', style = shape.triangledown, location = location.abovebar, color = color.red, size = size.tiny)
var int dailySession = na
if dayofweek != dayofweek[1]
    dailySession := bar_index
if bar_index == dailySession
    line.new(bar_index, low, bar_index, high, extend = extend.both, color = color.new(#545050, 0), width = 1, style = line.style_dashed)
    label.new(bar_index, high, "Daily Open", style = label.style_label_down, color = color.new(#000000, 0), textcolor = color.white, size = size.tiny)
nyTime = timestamp("America/New_York", year, month, dayofmonth, 9, 30)
isNewYorkOpen = time >= nyTime and time[1] < nyTime
isWeekday = dayofweek >= dayofweek.monday and dayofweek <= dayofweek.friday
if isNewYorkOpen and isWeekday
    line.new(bar_index, low, bar_index, high, extend = extend.both, color = color.new(#5e5b5b, 0), width = 1, style = line.style_dashed)
    label.new(bar_index, high, "New York Open", style = label.style_label_down, color = color.new(#000000, 0), textcolor = color.white, size = size.tiny)
bgcolor(isNewYorkOpen and isWeekday ? color.new(#000000, 85) : na)`;
        textarea.dispatchEvent(new Event('input'));
        addBtn.click();

        await new Promise((r) => setTimeout(r, 400));
        expect(statusEl.dataset.status).toBe('success');
        expect(statusEl.textContent).toContain('Running');
        expect(chart.indicators().length).toBe(1);

        // 2. Invalid syntax/indentation surfaces error in footer
        textarea.value = `//@version=6\nindicator('Broken')\n  x = 1\n    y = 2`;
        textarea.dispatchEvent(new Event('input'));
        addBtn.click();

        await new Promise((r) => setTimeout(r, 300));
        expect(statusEl.dataset.status).toBe('error');
    });

    it('saves and saves-as custom scripts into My Scripts in IndicatorPicker', async () => {
        disposers.push(registerPineEditorPanel());
        const host = document.createElement('div');
        document.body.append(host);
        const bars: OHLCV[] = Array.from({ length: 50 }, (_, i) => ({
            time: 1700000000000 + i * 3600_000,
            open: 100 + i,
            high: 102 + i,
            low: 98 + i,
            close: 101 + i,
            volume: 1000,
        }));
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            pineEditor: false,
            data: bars,
            engines: { pine: () => new PineEngine(), ts: () => new TsScriptEngine() },
            defaultLanguage: 'pine',
            volume: false,
        });
        disposers.push(() => ws.destroy());

        const chart = ws.cells()[0]!.chart;
        await chart.ready();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="pineEditor"]')!.click();
        const pePanel = root.querySelector<HTMLElement>('.vela-panel-pineEditor')!;
        const nameInput = pePanel.querySelector<HTMLInputElement>('.vela-pe-name-input')!;
        const textarea = pePanel.querySelector<HTMLTextAreaElement>('.vela-pe-textarea')!;
        const saveBtn = pePanel.querySelector<HTMLButtonElement>('.vela-pe-save-btn')!;
        const saveAsBtn = pePanel.querySelector<HTMLButtonElement>('.vela-pe-saveas-btn')!;
        const saveAsBar = pePanel.querySelector<HTMLElement>('.vela-pe-saveas')!;
        const saveAsInput = pePanel.querySelector<HTMLInputElement>('.vela-pe-saveas-input')!;
        const saveAsConfirm = pePanel.querySelector<HTMLButtonElement>('.vela-pe-saveas-confirm')!;

        // Save primary script
        nameInput.value = 'Custom Alpha';
        textarea.value = `//@version=5\nindicator("Custom Alpha", overlay=true)\nplot(ta.sma(close, 5), title="SMA5")`;
        textarea.dispatchEvent(new Event('input'));
        saveBtn.click();
        expect(listMyScripts().map((s) => s.name)).toEqual(['Custom Alpha']);

        // Save As copy via inline Save As bar
        saveAsBtn.click();
        expect(saveAsBar.hidden).toBe(false);
        saveAsInput.value = 'Custom Alpha V2';
        saveAsConfirm.click();
        expect(saveAsBar.hidden).toBe(true);
        expect(listMyScripts().map((s) => s.name)).toContain('Custom Alpha V2');

        // Open Indicators picker and verify "My Scripts" section shows both and clicking adds to chart
        const indBtn = root.querySelector<HTMLButtonElement>('.vela-widget-indicators')!;
        indBtn.click();
        await new Promise((r) => setTimeout(r, 20));
        const groups = [...root.querySelectorAll('.vela-ip-group')].map((el) => el.textContent);
        expect(groups).toContain('My Scripts');
        const rows = [...root.querySelectorAll<HTMLElement>('.vela-ip-row')];
        const alphaRow = rows.find((r) => r.querySelector('.vela-ip-name')?.textContent === 'Custom Alpha')!;
        expect(alphaRow).toBeDefined();
        alphaRow.click();

        await new Promise((r) => setTimeout(r, 300));
        expect(chart.indicators().length).toBe(1);

        // Delete Custom Alpha V2 from My Scripts via trash icon in picker
        const v2Row = [...root.querySelectorAll<HTMLElement>('.vela-ip-row')].find(
            (r) => r.querySelector('.vela-ip-name')?.textContent === 'Custom Alpha V2',
        )!;
        v2Row.querySelector<HTMLButtonElement>('.vela-ip-trash')!.click();
        expect(listMyScripts().map((s) => s.name)).toEqual(['Custom Alpha']);

        // Close Indicators picker dialog before interacting with the Pine Editor panel
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await new Promise((r) => setTimeout(r, 50));

        // New Script button opens a blank Pine Script page (no TS mode toggle)
        expect(pePanel.querySelector('.vela-pe-templates-btn')).toBeNull();
        expect(pePanel.querySelector('.vela-pe-lang-btn')).toBeNull();
        const newBtn = pePanel.querySelector<HTMLButtonElement>('.vela-pe-new-btn')!;
        newBtn.click();
        expect(textarea.value).toBe('');
        expect(nameInput.value).toBe('Untitled Script');

        // Pasting a lookalike script with a new name or identical indicator() saves separately without overwriting Custom Alpha
        textarea.value = `//@version=5\nindicator("Custom Alpha", overlay=true)\nplot(ta.ema(close, 9), title="EMA9")`;
        textarea.dispatchEvent(new Event('input'));
        expect(nameInput.value).toBe('Custom Alpha');
        saveBtn.click();
        expect(listMyScripts().map((s) => s.name)).toContain('Custom Alpha (2)');

        // Blank out editor via New Script, then pull up "Custom Alpha" from the Pine Editor toolbar's My Scripts menu
        newBtn.click();
        expect(textarea.value).toBe('');

        const myScriptsBtn = pePanel.querySelector<HTMLButtonElement>('.vela-pe-open-btn')!;
        expect(myScriptsBtn).not.toBeNull();
        myScriptsBtn.click();
        await new Promise((r) => setTimeout(r, 50));

        // Menu must portal inside .vela-ui (not document.body outside theme variables) and carry opaque menu styling
        const openMenu = root.querySelector<HTMLElement>('[data-slot~="dropdown-menu-content"][data-vela-pe-menu="1"]')!;
        expect(openMenu).not.toBeNull();
        expect(openMenu.closest('.vela-ui')).toBe(root);

        const menuItems = [...openMenu.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')];
        const alphaMenuItem = menuItems.find((el) => el.textContent === 'Custom AlphaPine') ?? menuItems.find((el) => el.textContent?.includes('Custom AlphaPine'))!;
        expect(alphaMenuItem).toBeDefined();
        const pointerMove = typeof PointerEvent !== 'undefined'
            ? new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 10, clientY: 10 })
            : new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 });
        alphaMenuItem.dispatchEvent(pointerMove);
        await new Promise((r) => setTimeout(r, 50));
        alphaMenuItem.click();
        await new Promise((r) => setTimeout(r, 50));

        expect(nameInput.value).toBe('Custom Alpha');
        expect(textarea.value).toContain('indicator("Custom Alpha"');
        expect(pePanel.querySelector('.vela-pe-lang-pill')?.textContent).toBe('Pine');

        // Line-number gutter renders one number per line with white-space: pre and synced line-height
        const gutter = pePanel.querySelector<HTMLElement>('.vela-pe-gutter')!;
        const peStyles = document.getElementById('vela-widget-pine-editor')?.textContent ?? '';
        expect(peStyles).toMatch(/\.vela-pe-gutter\s*\{[^}]*white-space:\s*pre;/);
        expect(peStyles).toMatch(/\.vela-pe-gutter\s*\{[^}]*line-height:\s*20px;/);
        expect(gutter.textContent).toBe('1\n2\n3');
        expect(gutter.style.minWidth).toBe('42px');

        // 100+ lines widens the gutter so multi-digit line numbers never clip
        textarea.value = Array.from({ length: 120 }, (_, i) => `// line ${i + 1}`).join('\n');
        textarea.dispatchEvent(new Event('input'));
        expect(gutter.textContent?.split('\n')).toHaveLength(120);
        expect(gutter.style.minWidth).toBe('45px');

        // Editing and clicking Save updates the pulled-up script in place instead of creating a duplicate
        textarea.value = `//@version=5\nindicator("Custom Alpha", overlay=true)\nplot(ta.sma(close, 10), title="SMA10")`;
        textarea.dispatchEvent(new Event('input'));
        saveBtn.click();
        expect(listMyScripts().filter((s) => s.name === 'Custom Alpha')).toHaveLength(1);
        expect(listMyScripts().find((s) => s.name === 'Custom Alpha')?.script).toContain('SMA10');

        // Re-running and updating from PineEditorPanel updates the live chart indicator in place (zero duplicate instances)
        const addBtn = pePanel.querySelector<HTMLButtonElement>('.vela-pe-btn-accent')!;
        addBtn.click();
        await new Promise((r) => setTimeout(r, 250));
        expect(chart.indicators()).toHaveLength(2);
        const editedHandle = chart.indicators()[1]!;
        expect(editedHandle.source).toContain('SMA10');
        expect(addBtn.textContent).toContain('Update on chart');

        textarea.value = `//@version=5\nindicator("Custom Alpha Updated", overlay=true)\nplot(ta.sma(close, 20), title="SMA20")`;
        textarea.dispatchEvent(new Event('input'));
        saveBtn.click();
        await new Promise((r) => setTimeout(r, 250));

        expect(chart.indicators()).toHaveLength(2); // still 1 edited instance + 1 prior picker instance
        expect(editedHandle.source).toContain('SMA20');
        expect(ws.cells()[0]!.instances[1]!.entry.script).toContain('SMA20');
    });

    it('saves chart changes, theme, and loaded custom/native indicators via topbar Save button and restores them', async () => {
        disposers.push(registerPineEditorPanel());
        const store = new Map<string, string>();
        const storage = {
            get: (k: string) => store.get(k) ?? null,
            set: (k: string, v: string) => { store.set(k, v); },
            delete: (k: string) => { store.delete(k); },
        };
        const bars: OHLCV[] = Array.from({ length: 40 }, (_, i) => ({
            time: 1700000000000 + i * 3600_000,
            open: 100 + i,
            high: 102 + i,
            low: 98 + i,
            close: 101 + i,
            volume: 1000,
        }));

        const providerFactory = () => ({
            getBars: async () => bars,
        });

        // Session 1: customize theme, add a custom Pine script indicator, and click topbar Save
        const host1 = document.createElement('div');
        document.body.append(host1);
        const ws1 = new VelaWorkspace(host1, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            providers: { mock: providerFactory },
            persist: 'test-save-chart',
            storage,
            sidebar: true,
            pineEditor: false,
            engines: { pine: () => new PineEngine() },
            defaultLanguage: 'pine',
            volume: false,
        });
        await ws1.cells()[0]!.chart.ready();

        ws1.setTheme('black');
        ws1.context().addIndicator({
            name: 'Saved Custom SMA',
            script: `//@version=5\nindicator("Saved Custom SMA", overlay=true)\nplot(ta.sma(close, 5), title="SMA5")`,
            language: 'pine',
        });
        await new Promise((r) => setTimeout(r, 300));
        expect(ws1.cells()[0]!.chart.indicators()).toHaveLength(1);

        const saveBtn = host1.querySelector<HTMLButtonElement>('.vela-widget-save')!;
        expect(saveBtn).not.toBeNull();
        saveBtn.click();
        expect(store.has('test-save-chart')).toBe(true);
        ws1.destroy();

        // Session 2: reload workspace from storage and verify theme + custom indicator restored
        const host2 = document.createElement('div');
        document.body.append(host2);
        const ws2 = new VelaWorkspace(host2, {
            layout: '1',
            layoutMode: 'desktop',
            providers: { mock: providerFactory },
            persist: 'test-save-chart',
            storage,
            sidebar: true,
            pineEditor: false,
            engines: { pine: () => new PineEngine() },
            defaultLanguage: 'pine',
            volume: false,
        });
        disposers.push(() => ws2.destroy());
        await ws2.cells()[0]!.chart.ready();

        expect(host2.querySelector<HTMLButtonElement>('.vela-widget-theme')?.dataset.theme).toBe('black');
        expect(ws2.cells()[0]!.instances).toHaveLength(1);
        expect(ws2.cells()[0]!.instances[0]!.entry.name).toBe('Saved Custom SMA');
        expect(ws2.cells()[0]!.instances[0]!.entry.language).toBe('pine');
        expect(ws2.cells()[0]!.instances[0]!.entry.script).toContain('Saved Custom SMA');
        expect(ws2.cells()[0]!.chart.indicators()).toHaveLength(1);
    });
});

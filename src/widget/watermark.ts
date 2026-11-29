// Symbol watermark — subtle bottom-left stacked mark inside the price pane
// (uppercase asset name eyebrow over bold ticker + inline timeframe), with a smaller
// "Replay" line when replaying past bars.
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { Translator } from '../core/i18n/types';
import { injectChromeStyles } from '../ui/chromeStyles';
import { iconEl } from '@luxalgo/vela-ui/icons';
import { timeframeLabel } from './timeframe';
import { parseSymbol } from '../data/ProviderRegistry';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';

export type WatermarkPosition = 'bottom-left' | 'center' | 'top-left' | 'top-right' | 'bottom-right';
export type WatermarkSize = 'sm' | 'md' | 'lg';

const WATERMARK_SCALE: Record<WatermarkSize, number> = { sm: 0.72, md: 1, lg: 1.35 };
export const DEFAULT_WATERMARK_POSITION: WatermarkPosition = 'bottom-left';
export const DEFAULT_WATERMARK_OPACITY = 0.08;
export const DEFAULT_WATERMARK_SIZE: WatermarkSize = 'md';

/** The watermark's largest type size — a lone full-size chart renders at this cap. */
const MAX_FONT_PX = 36;
/** Floor for tiny cells — the mark is an 8%-opacity background, small is fine. */
const MIN_FONT_PX = 12;
/** Share of the chart width the text may occupy (breathing room at both edges). */
const FILL = 0.9;

const BASE_NAMES: Record<string, string> = {
    BTC: 'BITCOIN',
    ETH: 'ETHEREUM',
    SOL: 'SOLANA',
    BNB: 'BNB',
    XRP: 'XRP',
    DOGE: 'DOGECOIN',
    ADA: 'CARDANO',
    AVAX: 'AVALANCHE',
    SUI: 'SUI',
    LINK: 'CHAINLINK',
    LTC: 'LITECOIN',
    HYPE: 'HYPERLIQUID',
    XAU: 'GOLD',
    XAG: 'SILVER',
    PAXG: 'PAX GOLD',
};

function resolveAssetKicker(ticker: string, explicitDescription?: string): string {
    const desc = explicitDescription?.trim();
    if (desc) return desc.toUpperCase();
    const base = ticker.replace(/(USDT|USDC|FDUSD|USD|PERP)$/i, '').toUpperCase();
    return BASE_NAMES[base] ?? '';
}

const STYLE_ID = 'vela-widget-watermark';
const CSS = css`@layer vela.chrome {

.vela-watermark {
    position: absolute;
    /* Insets follow the renderer-published gutters AND the price-pane vertical
     * bounds (mount container), anchoring to the bottom-left corner of the price pane
     * while clearing the bottom-left attribution badge. */
    top: var(--vela-price-pane-top, 0px);
    bottom: var(--vela-price-pane-bottom, 0px);
    inset-inline-start: var(--vela-toolbar-gutter, 0px);
    inset-inline-end: var(--vela-scale-gutter, 0px);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-end;
    padding: 10px 14px 12px 46px;
    box-sizing: border-box;
    overflow: hidden;
    pointer-events: none;
    z-index: 1;
    color: ${t.fg};
    opacity: 0.08;
    font-size: ${MAX_FONT_PX}px;
    font-weight: 700;
    user-select: none;
    white-space: nowrap;
}
.vela-watermark-block {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
}
.vela-watermark[data-position='center'] {
    align-items: center;
    justify-content: center;
    padding: 12px 16px;
}
.vela-watermark[data-position='center'] .vela-watermark-block {
    align-items: center;
}
.vela-watermark[data-position='top-left'] {
    align-items: flex-start;
    justify-content: flex-start;
    padding: 46px 14px 12px 18px;
}
.vela-watermark[data-position='top-right'] {
    align-items: flex-end;
    justify-content: flex-start;
    padding: 46px 18px 12px 14px;
}
.vela-watermark[data-position='top-right'] .vela-watermark-block,
.vela-watermark[data-position='bottom-right'] .vela-watermark-block {
    align-items: flex-end;
}
.vela-watermark[data-position='bottom-right'] {
    align-items: flex-end;
    justify-content: flex-end;
    padding: 10px 18px 12px 14px;
}
.vela-watermark-kicker {
    font-size: 0.36em;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    line-height: 1.2;
    margin-bottom: 0.14em;
    opacity: 0.8;
}
.vela-watermark-row {
    display: inline-flex;
    align-items: baseline;
    gap: 0.22em;
    line-height: 0.94;
}
.vela-watermark-sym {
    font-size: 1.32em;
    font-weight: 800;
    letter-spacing: -0.02em;
}
.vela-watermark-tf {
    font-size: 0.56em;
    font-weight: 700;
    letter-spacing: 0.01em;
    opacity: 0.9;
}
.vela-watermark-replay {
    display: inline-flex;
    align-items: center;
    gap: 0.25em;
    margin-top: 0.18em;
    font-size: 0.55em;
}
.vela-watermark [hidden] { display: none !important; }

}`;

/**
 * The font size that fits `textPxAtMax` (the text's width measured AT the cap) into
 * `availPx` of chart width — PURE. Text width scales linearly with font size, so one
 * measurement at the cap decides the whole fit; the size is bounded to
 * [{@link MIN_FONT_PX}, {@link MAX_FONT_PX}]. The chart's OWN width is what bounds the
 * mark — a viewport-relative size overflows small cells in a multi-chart grid.
 */
export function watermarkFontPx(availPx: number, textPxAtMax: number, maxFontPx = MAX_FONT_PX): number {
    if (textPxAtMax <= 0) return maxFontPx;
    return Math.max(MIN_FONT_PX, Math.min(maxFontPx, Math.floor((maxFontPx * availPx * FILL) / textPxAtMax)));
}

const TEXT = {
    replay: msg('widget.watermark.replay', 'Replay'),
    mark: msg('widget.watermark.mark', '{symbol} · {timeframe}'),
};

export class Watermark {
    readonly el: HTMLElement;
    private readonly text: HTMLElement;
    private readonly kickerEl: HTMLElement;
    private readonly rowEl: HTMLElement;
    private readonly symEl: HTMLElement;
    private readonly tfEl: HTMLElement;
    private readonly replayLine: HTMLElement;
    private readonly resizeObserver: ResizeObserver | null = null;
    /** The host's visibility preference (the persisted watermark toggle). */
    private shown = true;
    /** The host's preference for the replay line (its own persisted toggle). */
    private replayShown = true;
    /** The chart is replaying past bars. */
    private replaying = false;
    /** A bar load is in flight with nothing painted — the loading affordance owns the
     *  canvas, so the mark stays out of its way. Starts true: the FIRST `load:start`
     *  fires during chart construction, before any subscriber can see it. */
    private loading = true;
    private readonly replayText: Text;
    private symbol = '';
    private timeframe = '';
    private description: string | undefined;
    private position: WatermarkPosition = DEFAULT_WATERMARK_POSITION;
    private opacity = DEFAULT_WATERMARK_OPACITY;
    private size: WatermarkSize = DEFAULT_WATERMARK_SIZE;

    /** `i18n` reads the chart's translator (absent: English). */
    constructor(
        host: HTMLElement,
        symbol: string,
        timeframe: string,
        private readonly i18n: () => Translator | null | undefined = () => null,
    ) {
        const doc = host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS, doc);
        this.el = doc.createElement('div');
        this.el.className = 'vela-watermark';
        // Opt into the renderer's PNG export, beneath the canvases — on screen the mark
        // sits behind the candles.
        this.el.dataset.velaScreenshot = 'under';

        this.text = doc.createElement('div');
        this.text.className = 'vela-watermark-block';
        this.kickerEl = doc.createElement('span');
        this.kickerEl.className = 'vela-watermark-kicker';
        this.rowEl = doc.createElement('div');
        this.rowEl.className = 'vela-watermark-row';
        this.symEl = doc.createElement('span');
        this.symEl.className = 'vela-watermark-sym';
        this.tfEl = doc.createElement('span');
        this.tfEl.className = 'vela-watermark-tf';
        this.rowEl.append(this.symEl, this.tfEl);
        this.text.append(this.kickerEl, this.rowEl);

        this.replayLine = doc.createElement('span');
        this.replayLine.className = 'vela-watermark-replay';
        this.replayText = doc.createTextNode(textOf(this.i18n(), TEXT.replay));
        this.replayLine.append(iconEl('replay', doc), this.replayText);
        this.el.append(this.text, this.replayLine);
        host.appendChild(this.el);

        // The el tracks the price pane (CSS insets on the host), so observing it
        // refits on splitter drags and pane-layout changes.
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => this.fit());
            this.resizeObserver.observe(this.el);
        }
        this.update(symbol, timeframe);
        this.sync();
    }

    setVisible(visible: boolean): void {
        this.shown = visible;
        this.sync();
    }

    setPosition(position: WatermarkPosition): void {
        this.position = position;
        this.el.dataset.position = position;
    }

    setOpacity(opacity: number): void {
        this.opacity = Math.max(0.03, Math.min(0.6, opacity));
        this.el.style.opacity = String(this.opacity);
    }

    setSize(size: WatermarkSize): void {
        this.size = size;
        this.fit();
    }

    /** Show/hide the replay line (the host's toggle); it only ever shows while replaying. */
    setReplayVisible(visible: boolean): void {
        this.replayShown = visible;
        this.sync();
    }

    /** The chart entered or left a bar replay. */
    setReplaying(replaying: boolean): void {
        this.replaying = replaying;
        this.sync();
    }

    /** Loading and the watermark never share the canvas — hidden while a load is up. */
    setLoading(loading: boolean): void {
        this.loading = loading;
        this.sync();
    }

    private sync(): void {
        const replay = this.replayShown && this.replaying;
        this.text.hidden = !this.shown;
        this.replayLine.hidden = !replay;
        this.el.style.display = (this.shown || replay) && !this.loading ? '' : 'none';
    }

    update(symbol: string, timeframe: string, description?: string): void {
        this.symbol = symbol;
        this.timeframe = timeframe;
        if (description !== undefined) this.description = description;
        const i18n = this.i18n();
        if (!symbol) {
            this.kickerEl.textContent = '';
            this.kickerEl.hidden = true;
            this.symEl.textContent = '';
            this.tfEl.textContent = '';
            return;
        }
        // Bare ticker — the venue prefix is routing identity, not something to watermark.
        const ticker = parseSymbol(symbol).ticker;
        const tfText = timeframeLabel(timeframe, i18n);
        const kicker = resolveAssetKicker(ticker, description ?? this.description);
        this.kickerEl.textContent = kicker;
        this.kickerEl.hidden = !kicker;
        this.symEl.textContent = ticker;
        this.tfEl.textContent = ` ${tfText}`;
        this.el.setAttribute('aria-label', textOf(i18n, TEXT.mark, { symbol: ticker, timeframe: tfText }));
        this.fit();
    }

    /** Re-read the mark and the replay line in the chart's language. */
    relocalize(): void {
        this.replayText.data = textOf(this.i18n(), TEXT.replay);
        this.update(this.symbol, this.timeframe, this.description);
    }

    /** Measure the row at the cap and shrink it to fit the price pane's available width. */
    private fit(): void {
        const avail = Math.max(0, this.el.clientWidth - 60);
        const capPx = Math.round(MAX_FONT_PX * WATERMARK_SCALE[this.size]);
        if (avail <= 0 || !this.symEl.textContent) {
            this.el.style.fontSize = `${capPx}px`;
            return;
        }
        this.el.style.fontSize = `${capPx}px`;
        const px = watermarkFontPx(avail, this.rowEl.getBoundingClientRect().width, capPx);
        if (px !== capPx) this.el.style.fontSize = `${px}px`;
    }

    destroy(): void {
        this.resizeObserver?.disconnect();
        this.el.remove();
    }
}

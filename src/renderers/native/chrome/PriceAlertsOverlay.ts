// Price Alerts Overlay — renders on the native chart's plot element:
//   1. A `+` quick-add button on the price-scale seam tracking the cursor's Y price.
//   2. Canvas pick mode (dotted preview line following the cursor; click to set an alert).
//   3. Active alert dotted horizontal lines across the price pane, each with a
//      "Price Alert" label pill, a delete button, a price-scale chip, and vertical drag
//      to move the alert price smoothly.
import { msg } from '../../../core/i18n/message';
import { textOf } from '../../../core/i18n/text';
import type { Translator } from '../../../core/i18n/types';
import type { PriceAlertView } from '../../../core/ports/IChartRenderer';
import type { VelaTheme } from '../../../core/options';
import type { CoordinateSystem } from '../core/CoordinateSystem';
import type { SceneGraph } from '../core/SceneGraph';
import { formatAxisValue } from './ticks';
import { percentScaleFor } from './ChromeRenderer';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';

if (!iconMarkup('sound-on')) {
    registerIcon('sound-on', svg16('<path d="M2.5 6.2H5l3.3-2.8v9.2L5 9.8H2.5z"/><path d="M10.8 5.5a3.5 3.5 0 0 1 0 5"/><path d="M12.6 3.7a6 6 0 0 1 0 8.6"/>'));
}
if (!iconMarkup('sound-off')) {
    registerIcon('sound-off', svg16('<path d="M2.5 6.2H5l3.3-2.8v9.2L5 9.8H2.5z"/><path d="m10.5 6 3.5 4M14 6l-3.5 4"/>'));
}

const STYLE_ID = 'vela-price-alerts-overlay';

const TEXT = {
    priceAlert: msg('chart.priceAlert.label', 'Price Alert'),
    addAtPrice: msg('chart.priceAlert.addAtPrice', 'Add price alert'),
    deleteAlert: msg('chart.priceAlert.delete', 'Delete alert'),
    soundOn: msg('chart.priceAlert.soundOn', 'Alert sound on (click to mute)'),
    soundOff: msg('chart.priceAlert.soundOff', 'Alert sound off (click to unmute)'),
    pickHint: msg('chart.priceAlert.pickHint', 'Click to set Price Alert'),
};

function ensureStyles(doc: Document): void {
    if (doc.getElementById(STYLE_ID)) return;
    const st = doc.createElement('style');
    st.id = STYLE_ID;
    st.textContent = css`@layer vela.chrome {

.vela-pa-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
}
.vela-pa-plus {
    all: unset;
    box-sizing: border-box;
    position: absolute;
    width: 20px;
    height: 20px;
    border-radius: ${t.radius.sm};
    background: transparent;
    color: ${t.accent};
    align-items: center;
    justify-content: center;
    cursor: pointer;
    pointer-events: auto;
    font-size: 17px;
    font-weight: 700;
    line-height: 1;
    transition:
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-pa-plus:where(:not([hidden])) { display: inline-flex; }
.vela-pa-plus:hover { color: ${t.accent.bright}; transform: scale(1.12); }

.vela-pa-row {
    position: absolute;
    left: 0;
    height: 13px;
    margin-top: -6px;
    pointer-events: auto;
    cursor: ns-resize;
    align-items: center;
    user-select: none;
    touch-action: none;
}
.vela-pa-row:where(:not([hidden])) { display: flex; }
.vela-pa-line {
    width: 100%;
    height: 0;
    border-top: 2px dotted ${t.accent};
    pointer-events: none;
}
.vela-pa-row[data-triggered='1'] .vela-pa-line {
    border-top-color: ${t.up};
}
.vela-pa-pill {
    position: absolute;
    inset-inline-end: 8px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 20px;
    padding: 0 6px 0 8px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.accent};
    color: ${t.fg.bright};
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: ${t.shadow.dialog};
    cursor: ns-resize;
}
.vela-pa-row[data-triggered='1'] .vela-pa-pill {
    border-color: ${t.up};
}
.vela-pa-sound, .vela-pa-del {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 15px;
    height: 15px;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-pa-sound[data-sound='1'] { color: ${t.accent}; }
.vela-pa-sound[data-sound='0'] { opacity: 0.55; }
.vela-pa-sound:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-pa-sound .vela-icon, .vela-pa-del .vela-icon { width: 11px; height: 11px; }
.vela-pa-del:hover { background: ${t.hover}; color: ${t.down}; }

.vela-pa-chip {
    position: absolute;
    align-items: center;
    height: 18px;
    padding: 0 6px;
    margin-top: -9px;
    border-radius: ${t.radius.sm};
    background: ${t.accent};
    color: ${t.fg.onFill};
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    pointer-events: none;
}
.vela-pa-chip:where(:not([hidden])) { display: inline-flex; }
.vela-pa-chip[data-triggered='1'] {
    background: ${t.up};
}

.vela-pa-preview {
    position: absolute;
    left: 0;
    height: 2px;
    border-top: 2px dotted ${t.accent};
    pointer-events: none;
    align-items: center;
}
.vela-pa-preview:where(:not([hidden])) { display: flex; }
.vela-pa-preview-pill {
    position: absolute;
    inset-inline-end: 8px;
    top: -11px;
    padding: 2px 8px;
    border-radius: ${t.radius.sm};
    background: ${t.accent};
    color: ${t.fg.onFill};
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
}

}`;
    doc.head.appendChild(st);
}

export interface PriceAlertsOverlayDeps {
    i18n?(): Translator | null;
    onAdd(price: number): void;
    onMove(id: string, price: number): void;
    onDelete(id: string): void;
    onSoundToggle?(id: string, sound: boolean): void;
    onPickChange?(picking: boolean): void;
}

interface RowHandles {
    alert: PriceAlertView;
    rowEl: HTMLDivElement;
    pillTextEl: HTMLSpanElement;
    soundBtn: HTMLButtonElement;
    chipEl: HTMLDivElement;
}

export class PriceAlertsOverlay {
    private readonly layer: HTMLDivElement;
    private readonly plusBtn: HTMLButtonElement;
    private readonly previewEl: HTMLDivElement;
    private readonly previewPill: HTMLSpanElement;
    private readonly rows = new Map<string, RowHandles>();
    private alerts: readonly PriceAlertView[] = [];
    private scene: SceneGraph | null = null;
    private coords: CoordinateSystem | null = null;
    private rightAxisW = 60;
    private hoverY: number | null = null;
    private hoverPrice: number | null = null;
    private nearPriceScale = false;
    private loading = false;
    private picking = false;
    private draggingId: string | null = null;
    private dragPrice: number | null = null;
    private readonly doc: Document;

    constructor(
        private readonly plot: HTMLElement,
        private theme: VelaTheme,
        private readonly deps: PriceAlertsOverlayDeps,
    ) {
        this.doc = plot.ownerDocument;
        ensureStyles(this.doc);

        this.layer = this.doc.createElement('div');
        this.layer.className = 'vela-pa-layer';
        this.layer.style.zIndex = '6';

        this.plusBtn = this.doc.createElement('button');
        this.plusBtn.type = 'button';
        this.plusBtn.className = 'vela-pa-plus';
        this.plusBtn.textContent = '+';
        this.plusBtn.hidden = true;
        this.plusBtn.title = this.t(TEXT.addAtPrice);
        this.plusBtn.setAttribute('aria-label', this.t(TEXT.addAtPrice));
        this.plusBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        this.plusBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.hoverPrice != null && Number.isFinite(this.hoverPrice)) {
                this.deps.onAdd(this.hoverPrice);
            }
        });

        this.previewEl = this.doc.createElement('div');
        this.previewEl.className = 'vela-pa-preview';
        this.previewEl.hidden = true;
        this.previewPill = this.doc.createElement('span');
        this.previewPill.className = 'vela-pa-preview-pill';
        this.previewEl.appendChild(this.previewPill);

        this.layer.append(this.previewEl, this.plusBtn);
        this.plot.appendChild(this.layer);

        this.plot.addEventListener('pointermove', this.onPlotMove);
        this.plot.addEventListener('pointerleave', this.onPlotLeave);
        this.plot.addEventListener('pointercancel', this.onPlotLeave);
    }

    setLoading(loading: boolean): void {
        if (this.loading === loading) return;
        this.loading = loading;
        if (loading) this.clearHover();
        this.reposition();
    }

    get isPicking(): boolean {
        return this.picking;
    }

    setPicking(on: boolean): void {
        if (this.picking === on) return;
        this.picking = on;
        this.plot.style.cursor = on ? 'crosshair' : '';
        if (!on) this.previewEl.hidden = true;
        this.deps.onPickChange?.(on);
        this.reposition();
    }

    /** Handle a plot click while in pick mode; returns true when consumed. */
    handlePickClick(y: number): boolean {
        if (!this.picking) return false;
        const price = this.yToPrice(y);
        this.setPicking(false);
        if (price != null && Number.isFinite(price)) {
            this.deps.onAdd(price);
        }
        return true;
    }

    setTheme(theme: VelaTheme): void {
        this.theme = theme;
        this.reposition();
    }

    setAlerts(alerts: readonly PriceAlertView[]): void {
        this.alerts = [...alerts];
        const nextIds = new Set(alerts.map((a) => a.id));
        for (const [id, handle] of this.rows) {
            if (!nextIds.has(id)) {
                handle.rowEl.remove();
                handle.chipEl.remove();
                this.rows.delete(id);
            }
        }
        for (const alert of alerts) {
            const existing = this.rows.get(alert.id);
            if (existing) {
                existing.alert = alert;
                this.syncSoundButton(existing.soundBtn, alert.sound !== false);
            } else {
                this.rows.set(alert.id, this.createRow(alert));
            }
        }
        this.reposition();
    }

    render(scene: SceneGraph, coords: CoordinateSystem, rightAxisW: number): void {
        this.scene = scene;
        this.coords = coords;
        this.rightAxisW = rightAxisW;
        this.reposition();
    }

    relabel(): void {
        this.plusBtn.title = this.t(TEXT.addAtPrice);
        this.plusBtn.setAttribute('aria-label', this.t(TEXT.addAtPrice));
        for (const h of this.rows.values()) {
            const soundOn = h.alert.sound !== false;
            const sndTip = this.t(soundOn ? TEXT.soundOn : TEXT.soundOff);
            h.soundBtn.title = sndTip;
            h.soundBtn.setAttribute('aria-label', sndTip);
            const del = h.rowEl.querySelector<HTMLButtonElement>('.vela-pa-del');
            if (del) {
                del.title = this.t(TEXT.deleteAlert);
                del.setAttribute('aria-label', this.t(TEXT.deleteAlert));
            }
        }
        this.reposition();
    }

    destroy(): void {
        this.plot.removeEventListener('pointermove', this.onPlotMove);
        this.plot.removeEventListener('pointerleave', this.onPlotLeave);
        this.plot.removeEventListener('pointercancel', this.onPlotLeave);
        this.layer.remove();
        this.rows.clear();
    }

    private clearHover(): void {
        this.hoverY = null;
        this.hoverPrice = null;
        this.nearPriceScale = false;
    }

    private t(m: typeof TEXT[keyof typeof TEXT]): string {
        return textOf(this.deps.i18n?.() ?? null, m);
    }

    private pricePane() {
        return this.scene?.panes.get('price') ?? null;
    }

    private formatPrice(price: number): string {
        const pane = this.pricePane();
        const scene = this.scene;
        if (!pane || !scene) return price.toFixed(2);
        return formatAxisValue(
            pane.scale,
            pane.bounds.height,
            price,
            percentScaleFor(scene, pane),
            scene.priceMintick,
            pane.axisFormat,
            scene.format,
            'crosshair',
        );
    }

    private yToPrice(y: number): number | null {
        const pane = this.pricePane();
        const coords = this.coords;
        if (!pane || !coords || pane.bounds.height <= 0) return null;
        if (y < pane.bounds.top || y > pane.bounds.top + pane.bounds.height) return null;
        return coords.yToPrice(y, pane.scale, pane.bounds);
    }

    private syncSoundButton(soundBtn: HTMLButtonElement, soundOn: boolean): void {
        const next = soundOn ? '1' : '0';
        if (soundBtn.dataset.sound === next) return;
        soundBtn.dataset.sound = next;
        soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
        const tip = this.t(soundOn ? TEXT.soundOn : TEXT.soundOff);
        soundBtn.title = tip;
        soundBtn.setAttribute('aria-label', tip);
        soundBtn.replaceChildren(iconEl(soundOn ? 'sound-on' : 'sound-off', this.doc));
    }

    private createRow(alert: PriceAlertView): RowHandles {
        const rowEl = this.doc.createElement('div');
        rowEl.className = 'vela-pa-row';
        rowEl.dataset.alertId = alert.id;

        const lineEl = this.doc.createElement('div');
        lineEl.className = 'vela-pa-line';

        const pill = this.doc.createElement('div');
        pill.className = 'vela-pa-pill';

        const pillTextEl = this.doc.createElement('span');
        const soundBtn = this.doc.createElement('button');
        soundBtn.type = 'button';
        soundBtn.className = 'vela-pa-sound';
        this.syncSoundButton(soundBtn, alert.sound !== false);
        soundBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        soundBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const cur = this.rows.get(alert.id)?.alert ?? alert;
            const next = cur.sound === false;
            cur.sound = next;
            this.syncSoundButton(soundBtn, next);
            this.deps.onSoundToggle?.(alert.id, next);
        });

        const delBtn = this.doc.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'vela-pa-del';
        delBtn.title = this.t(TEXT.deleteAlert);
        delBtn.setAttribute('aria-label', this.t(TEXT.deleteAlert));
        delBtn.appendChild(iconEl('close', this.doc));
        delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.deps.onDelete(alert.id);
        });

        pill.append(pillTextEl, soundBtn, delBtn);
        rowEl.append(lineEl, pill);

        const chipEl = this.doc.createElement('div');
        chipEl.className = 'vela-pa-chip';

        // Vertical drag to reposition alert price
        let pointerId: number | null = null;
        const onMove = (e: PointerEvent): void => {
            if (pointerId === null || e.pointerId !== pointerId) return;
            const pane = this.pricePane();
            const coords = this.coords;
            if (!pane || !coords) return;
            const rect = this.plot.getBoundingClientRect();
            const rawY = e.clientY - rect.top;
            const clampedY = Math.max(pane.bounds.top, Math.min(pane.bounds.top + pane.bounds.height, rawY));
            const nextPrice = coords.yToPrice(clampedY, pane.scale, pane.bounds);
            if (!Number.isFinite(nextPrice)) return;
            this.dragPrice = nextPrice;
            this.reposition();
            e.preventDefault();
        };
        const onUp = (e: PointerEvent): void => {
            if (pointerId === null || e.pointerId !== pointerId) return;
            pointerId = null;
            try { rowEl.releasePointerCapture(e.pointerId); } catch { /* noop */ }
            rowEl.removeEventListener('pointermove', onMove);
            rowEl.removeEventListener('pointerup', onUp);
            rowEl.removeEventListener('pointercancel', onUp);
            const committed = this.dragPrice;
            const id = this.draggingId;
            this.draggingId = null;
            this.dragPrice = null;
            if (id && committed != null && Number.isFinite(committed)) {
                this.deps.onMove(id, committed);
            }
            this.reposition();
        };

        rowEl.addEventListener('pointerdown', (e: PointerEvent) => {
            if (e.button !== 0) return;
            if ((e.target as HTMLElement).closest('.vela-pa-del, .vela-pa-sound')) return;
            e.stopPropagation();
            e.preventDefault();
            pointerId = e.pointerId;
            this.draggingId = alert.id;
            this.dragPrice = alert.price;
            try { rowEl.setPointerCapture(e.pointerId); } catch { /* noop */ }
            rowEl.addEventListener('pointermove', onMove);
            rowEl.addEventListener('pointerup', onUp);
            rowEl.addEventListener('pointercancel', onUp);
        });

        this.layer.append(rowEl, chipEl);
        return { alert, rowEl, pillTextEl, soundBtn, chipEl };
    }

    private reposition(): void {
        const pane = this.pricePane();
        const coords = this.coords;
        if (this.loading || !pane || !coords || pane.bounds.height <= 0 || coords.width <= 0 || coords.barCount === 0) {
            this.plusBtn.hidden = true;
            this.previewEl.hidden = true;
            for (const h of this.rows.values()) {
                h.rowEl.hidden = true;
                h.chipEl.hidden = true;
            }
            return;
        }

        const dataW = coords.width;
        const topMin = pane.bounds.top;
        const topMax = pane.bounds.top + pane.bounds.height;

        // Position active alert lines
        for (const h of this.rows.values()) {
            const activePrice = this.draggingId === h.alert.id && this.dragPrice != null ? this.dragPrice : h.alert.price;
            const y = coords.priceToY(activePrice, pane.scale, pane.bounds);
            if (!Number.isFinite(y) || y < topMin || y > topMax) {
                h.rowEl.hidden = true;
                h.chipEl.hidden = true;
                continue;
            }
            const formatted = this.formatPrice(activePrice);
            h.rowEl.hidden = false;
            h.rowEl.style.top = `${Math.round(y)}px`;
            h.rowEl.style.width = `${dataW}px`;
            h.rowEl.dataset.triggered = h.alert.triggered ? '1' : '0';
            h.pillTextEl.textContent = `${h.alert.label ?? this.t(TEXT.priceAlert)} · ${formatted}`;
            this.syncSoundButton(h.soundBtn, h.alert.sound !== false);

            h.chipEl.hidden = false;
            h.chipEl.dataset.triggered = h.alert.triggered ? '1' : '0';
            h.chipEl.style.top = `${Math.round(y)}px`;
            h.chipEl.style.left = `${dataW + 2}px`;
            h.chipEl.textContent = formatted;
        }

        // Price-scale `+` button (shown only near or on the price scale) and pick preview
        if (this.hoverY != null && this.hoverY >= topMin && this.hoverY <= topMax && this.hoverPrice != null) {
            const y = Math.round(this.hoverY);
            const formatted = this.formatPrice(this.hoverPrice);
            this.plusBtn.hidden = this.picking || !this.nearPriceScale;
            this.plusBtn.style.top = `${y - 10}px`;
            this.plusBtn.style.left = `${Math.max(0, dataW - 10)}px`;
            this.plusBtn.title = `${this.t(TEXT.addAtPrice)} (${formatted})`;

            if (this.picking) {
                this.previewEl.hidden = false;
                this.previewEl.style.top = `${y}px`;
                this.previewEl.style.width = `${dataW}px`;
                this.previewPill.textContent = `${this.t(TEXT.pickHint)} · ${formatted}`;
            } else {
                this.previewEl.hidden = true;
            }
        } else {
            this.plusBtn.hidden = true;
            this.previewEl.hidden = true;
        }
    }

    private readonly onPlotMove = (e: PointerEvent): void => {
        if (this.draggingId) return;
        if (this.loading) {
            this.clearHover();
            this.reposition();
            return;
        }
        const coords = this.coords;
        const pane = this.pricePane();
        if (!coords || !pane || coords.barCount === 0) {
            this.clearHover();
            this.reposition();
            return;
        }
        const rect = this.plot.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const target = e.target as Node | null;
        const onPlus = target === this.plusBtn || (target instanceof Element && this.plusBtn.contains(target));
        const onLoadingOverlay = target instanceof Element && target.closest('.vela-bar-replay-loading, .vela-loading') !== null;
        if (
            onLoadingOverlay ||
            x < 0 ||
            x > coords.width + this.rightAxisW ||
            y < pane.bounds.top ||
            y > pane.bounds.top + pane.bounds.height
        ) {
            this.clearHover();
        } else {
            const zoneW = Math.min(40, Math.round(coords.width * 0.25));
            const nearThreshold = Math.max(0, coords.width - zoneW);
            this.hoverY = y;
            this.hoverPrice = coords.yToPrice(y, pane.scale, pane.bounds);
            this.nearPriceScale = this.picking || onPlus || x >= nearThreshold;
        }
        this.reposition();
    };

    private readonly onPlotLeave = (): void => {
        if (this.draggingId) return;
        this.clearHover();
        this.reposition();
    };
}

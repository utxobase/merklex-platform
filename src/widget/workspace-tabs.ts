// Browser-style workspace tabs — a tab bar across the top of the shell where each tab
// owns an independent chart/grid state snapshot, `+` opens a new tab (with quick controls
// to keep the same ticker, pick a different ticker, or choose a grid layout), double-clicking
// renames inline, and tabs persist cleanly via `ext['vela.tabs']`.
import { createButton } from '@luxalgo/vela-ui/button';
import { css } from '@luxalgo/vela-ui/css';
import { iconEl } from '@luxalgo/vela-ui/icons';
import { Popover } from '@luxalgo/vela-ui/popover';
import { t } from '@luxalgo/vela-ui/t';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import { parseSymbol } from '../data/ProviderRegistry';
import { sanitizeState, type WorkspaceState } from '../state/document';
import { injectChromeStyles } from '../ui/chromeStyles';
import { attachDockMagnify, type DockMagnifyHandle } from '../ui/dockMagnify';
import { ensureLayout, layoutShape } from '../workspace/layouts';
import { listWatchlistFavoriteTickers, WATCHLIST_CHANGE_EVENT } from './watchlist';

const STYLE_ID = 'vela-workspace-tabs';

const CSS = css`@layer vela.chrome {

.vela-ws-tabs {
    display: flex;
    align-items: flex-end;
    gap: 6px;
    height: 36px;
    padding: 4px 10px 0;
    background: ${t.surface.sunken};
    border-bottom: 1px solid ${t.border.soft};
    overflow: hidden;
    flex: none;
    user-select: none;
}
[data-layout='mobile'] .vela-ws-tabs { display: none; }
.vela-wt-list {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 68%;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
}
.vela-wt-list::-webkit-scrollbar { display: none; }
.vela-wt-tab {
    box-sizing: border-box;
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    min-width: 108px;
    max-width: 210px;
    padding: 0 7px 0 11px;
    border-radius: ${t.radius.md} ${t.radius.md} 0 0;
    border: 1px solid transparent;
    border-bottom: none;
    background: transparent;
    color: ${t.fg.muted};
    font-family: ${t.font};
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    flex: 0 1 auto;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease};
}
.vela-wt-tab:hover {
    background: ${t.hover};
    color: ${t.fg};
}
.vela-wt-tab[data-active='1'] {
    height: 31px;
    margin-bottom: -1px;
    background: ${t.bg};
    color: ${t.fg.bright};
    font-weight: 600;
    border-color: ${t.border.soft};
}
.vela-wt-title {
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: start;
}
.vela-wt-rename {
    all: unset;
    box-sizing: border-box;
    width: 112px;
    height: 22px;
    padding: 0 5px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.accent};
    color: ${t.fg.bright};
    font-size: 12px;
}
.vela-wt-badge {
    flex: none;
    padding: 1px 5px;
    border-radius: ${t.radius.sm};
    background: ${t.hover.strong};
    color: ${t.fg.muted};
    font-size: 10px;
    font-weight: 600;
    line-height: 1.3;
}
.vela-wt-close {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    flex: none;
    cursor: pointer;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-wt-close:hover { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-wt-close:active { transform: scale(0.9); }
.vela-wt-close .vela-icon, .vela-wt-close svg { width: 10px; height: 10px; }
.vela-wt-add {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin-bottom: 2px;
    border-radius: ${t.radius.md};
    color: ${t.fg.muted};
    flex: none;
    cursor: pointer;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-wt-add:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wt-add:active { transform: scale(0.92); }
.vela-wt-add:focus-visible, .vela-wt-tab:focus-visible { outline: 2px solid ${t.focus}; outline-offset: -2px; }
.vela-wt-add .vela-icon, .vela-wt-add svg { width: 14px; height: 14px; }

.vela-wt-marquee {
    position: relative;
    flex: 1 1 100px;
    min-width: 0;
    height: 34px;
    margin-bottom: 1px;
    margin-inline-start: 4px;
    display: flex;
    align-items: center;
    overflow: hidden;
    border-inline-start: 1px solid ${t.border.soft};
    padding-inline-start: 8px;
}
.vela-wt-marquee[data-compact='1'] {
    padding-inline-start: 4px;
}
.vela-wt-marquee-track {
    display: flex;
    align-items: center;
    width: max-content;
    animation-name: vela-wt-marquee-scroll;
    animation-duration: var(--_vela-marquee-dur);
    animation-timing-function: linear;
    animation-iteration-count: infinite;
    will-change: transform;
}
.vela-wt-marquee:hover .vela-wt-marquee-track {
    animation-play-state: paused;
}
@keyframes vela-wt-marquee-scroll {
    from { transform: translateX(0); }
    to { transform: translateX(-50%); }
}
.vela-wt-marquee-group {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-inline-end: 14px;
}
.vela-wt-marquee-chip {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 22px;
    padding: 0 7px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.border};
    color: ${t.fg};
    font-family: ${t.font};
    font-size: ${t.fontSize.sm};
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    cursor: pointer;
    flex: none;
    transition:
        background ${t.dur.fast} ${t.ease},
        border-color ${t.dur.fast} ${t.ease};
}
.vela-wt-marquee-chip:hover { background: ${t.hover}; border-color: ${t.border.strong}; }
.vela-wt-mc-sym { font-weight: 700; color: ${t.fg.bright}; }
.vela-wt-mc-price { color: ${t.fg}; }
.vela-wt-mc-pct { font-weight: 600; }
.vela-wt-mc-pct[data-dir='up'] { color: ${t.up}; }
.vela-wt-mc-pct[data-dir='down'] { color: ${t.down}; }
.vela-wt-marquee-empty {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 22px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    font-size: ${t.fontSize.sm};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
}
.vela-wt-marquee-empty:hover { color: ${t.fg.bright}; background: ${t.hover}; }
.vela-wt-marquee-empty .vela-icon { font-size: 12px; width: 12px; height: 12px; flex: none; }

.vela-wt-popover {
    width: 292px;
    max-width: calc(100vw - 24px);
    padding: 14px 16px 16px;
    background: ${t.surface.elev};
    border: 1px solid ${t.border.strong};
    border-radius: ${t.radius.lg};
    box-shadow: ${t.shadow.dialog};
    color: ${t.fg};
    font-family: ${t.font};
    font-size: ${t.fontSize.md};
}
.vela-wt-pop-hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
}
.vela-wt-pop-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: ${t.fg.bright};
}
.vela-wt-pop-section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 10px;
}
.vela-wt-pop-label {
    font-size: 11.5px;
    font-weight: 600;
    color: ${t.fg.muted};
}
.vela-wt-pop-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.vela-wt-pop-actions .vela-btn {
    width: 100%;
    justify-content: flex-start;
}
.vela-wt-layouts {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
}
.vela-wt-layout-btn {
    all: unset;
    box-sizing: border-box;
    height: 30px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: ${t.surface.overlay};
    color: ${t.fg};
    font-size: 12px;
    font-weight: 600;
    text-align: center;
    cursor: pointer;
    transition:
        background ${t.dur.fast} ${t.ease},
        border-color ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-wt-layout-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; border-color: ${t.border.strong}; }
.vela-wt-layout-btn:active { transform: scale(0.95); }
.vela-wt-layout-btn[data-active='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    border-color: ${t.selected.bg};
}

}`;

const TEXT = {
    tablistLabel: msg('workspace.tabs.label', 'Workspace tabs'),
    newTab: msg('workspace.tabs.newTab', 'New layout tab'),
    closeTab: msg('workspace.tabs.closeTab', 'Close {title}'),
    setupTitle: msg('workspace.tabs.setupTitle', 'New tab layout'),
    setupTickerLabel: msg('workspace.tabs.tickerLabel', 'Ticker'),
    sameTicker: msg('workspace.tabs.sameTicker', 'Same ticker ({symbol})'),
    differentTicker: msg('workspace.tabs.differentTicker', 'Choose different ticker…'),
    setupLayoutLabel: msg('workspace.tabs.layoutLabel', 'Grid layout'),
    close: msg('workspace.tabs.close', 'Close'),
    fallbackTitle: msg('workspace.tabs.fallbackTitle', 'Untitled layout'),
    marqueeEmpty: msg('workspace.tabs.marqueeEmpty', 'Star favorites in Watchlist for live ticker'),
    marqueeLabel: msg('workspace.tabs.marqueeLabel', 'Favorited coins ticker'),
};

export interface WorkspaceTabEntry {
    id: string;
    customTitle?: string;
    state: WorkspaceState;
}

export interface PersistedTabsDocument {
    activeTabId: string;
    tabs: WorkspaceTabEntry[];
}

export interface WorkspaceTabsOptions {
    host: HTMLElement;
    monoLayout: boolean;
    i18n?: Translator;
    captureState: () => WorkspaceState;
    applyState: (state: WorkspaceState) => void;
    activeSymbol: () => string;
    onPickDifferentTicker: () => void;
    onApplyLayout: (rows: number, cols: number) => void;
    onTabsChange?: () => void;
    /** Optional quote fetcher powering the favorited crypto marquee beside `+`. */
    fetchQuote?: (ticker: string) => Promise<{ price: number; changePct: number } | null>;
    /** Optional callback when a marquee coin pill is clicked to switch charts. */
    onSelectTicker?: (ticker: string) => void;
    /** Optional callback when the empty marquee hint is clicked to open Watchlist. */
    onOpenWatchlist?: () => void;
}

function layoutBadgeText(layoutId: string, monoLayout: boolean): string | undefined {
    if (monoLayout || layoutId === '1') return undefined;
    const def = ensureLayout(layoutId);
    const shape = def ? layoutShape(def) : null;
    if (shape) return `${shape.rows}×${shape.cols}`;
    return layoutId;
}

function defaultLabelForState(state: WorkspaceState, i18n?: Translator): string {
    const activeCell = (state.activeCellId ? state.charts.find((c) => c.id === state.activeCellId) : undefined) ?? state.charts[0];
    const sym = activeCell?.symbol;
    if (sym) {
        const ticker = parseSymbol(sym).ticker || sym;
        return ticker;
    }
    return textOf(i18n ?? null, TEXT.fallbackTitle);
}

function cloneState(state: WorkspaceState): WorkspaceState {
    return JSON.parse(JSON.stringify(state)) as WorkspaceState;
}

function buildFreshTabState(base: WorkspaceState, activeSymbol: string, rows = 1, cols = 1): WorkspaceState {
    const activeCell = (base.activeCellId ? base.charts.find((c) => c.id === base.activeCellId) : undefined) ?? base.charts[0];
    const symbol = activeSymbol || activeCell?.symbol || 'BTCUSDT';
    const timeframe = activeCell?.timeframe ?? '60';
    const count = Math.max(1, rows * cols);
    const layoutId = count === 1 ? '1' : `g${rows}x${cols}`;
    const charts = Array.from({ length: count }, (_, idx) => ({
        id: `c${idx + 1}`,
        symbol,
        timeframe,
        priceStyle: 'candles',
    }));
    const theme = typeof base.ext?.['vela.theme'] === 'string' ? { 'vela.theme': base.ext['vela.theme'] } : undefined;
    return {
        version: 1,
        layout: layoutId,
        activeCellId: 'c1',
        timezone: base.timezone,
        ...(base.favorites ? { favorites: [...base.favorites] } : {}),
        ...(base.timeframeFavorites ? { timeframeFavorites: [...base.timeframeFavorites] } : {}),
        ...(base.priceStyleFavorites ? { priceStyleFavorites: [...base.priceStyleFavorites] } : {}),
        charts,
        ...(theme ? { ext: theme } : {}),
    };
}

export class WorkspaceTabs {
    readonly el: HTMLElement;
    private readonly doc: Document;
    private readonly listEl: HTMLElement;
    private readonly addBtn: HTMLButtonElement;
    private readonly marqueeEl: HTMLElement;
    private readonly marqueeQuotes = new Map<string, { price: number; changePct: number }>();
    private marqueeTickers: string[] = [];
    private marqueeRo: ResizeObserver | null = null;
    private marqueePollTimer: ReturnType<typeof setInterval> | null = null;
    private readonly marqueeDockMag: DockMagnifyHandle;
    private readonly onWatchlistEvent = (): void => {
        this.refreshMarqueeTickers(true);
    };
    private readonly onStorageEvent = (e: StorageEvent): void => {
        if (e.key === null || e.key === 'vela-watchlist') this.refreshMarqueeTickers(true);
    };
    private i18n?: Translator;
    private tabs: WorkspaceTabEntry[] = [];
    private activeTabId = 'tab-1';
    private seq = 1;
    private editingTabId: string | null = null;
    private setupPopover: Popover | null = null;
    private activeSetupLayout = '1';

    constructor(private readonly opts: WorkspaceTabsOptions) {
        this.doc = opts.host.ownerDocument;
        this.i18n = opts.i18n;
        injectChromeStyles(STYLE_ID, CSS, this.doc);

        this.el = this.doc.createElement('div');
        this.el.className = 'vela-ws-tabs';
        this.el.setAttribute('role', 'tablist');
        this.el.setAttribute('aria-label', this.t(TEXT.tablistLabel));

        this.listEl = this.doc.createElement('div');
        this.listEl.className = 'vela-wt-list';

        this.addBtn = this.doc.createElement('button');
        this.addBtn.type = 'button';
        this.addBtn.className = 'vela-wt-add';
        this.addBtn.title = this.t(TEXT.newTab);
        this.addBtn.setAttribute('aria-label', this.t(TEXT.newTab));
        this.addBtn.appendChild(iconEl('plus', this.doc));
        this.addBtn.addEventListener('click', () => this.openNewTab());

        this.marqueeEl = this.doc.createElement('div');
        this.marqueeEl.className = 'vela-wt-marquee';
        this.marqueeEl.setAttribute('role', 'region');
        this.marqueeEl.setAttribute('aria-label', this.t(TEXT.marqueeLabel));
        this.marqueeDockMag = attachDockMagnify(this.marqueeEl, {
            axis: 'x',
            items: () => [...this.marqueeEl.querySelectorAll<HTMLElement>('.vela-wt-marquee-chip')],
            intensity: 0.72,
            origin: 'center center',
            nudgePx: -2,
            nudgeAxis: 'y',
        });

        this.el.append(this.listEl, this.addBtn, this.marqueeEl);
        opts.host.appendChild(this.el);

        const win = this.doc.defaultView;
        win?.addEventListener(WATCHLIST_CHANGE_EVENT, this.onWatchlistEvent);
        win?.addEventListener('storage', this.onStorageEvent);
        if (typeof ResizeObserver !== 'undefined') {
            this.marqueeRo = new ResizeObserver(() => this.syncMarqueeSize());
            this.marqueeRo.observe(this.el);
            this.marqueeRo.observe(this.marqueeEl);
        }
        this.refreshMarqueeTickers(true);
        if (opts.fetchQuote) {
            this.marqueePollTimer = setInterval(() => void this.fetchMarqueeQuotes(), 10_000);
        }
    }

    init(initialState: WorkspaceState, persisted?: unknown): void {
        if (this.restore(persisted, initialState)) return;
        this.seq = 1;
        this.activeTabId = 'tab-1';
        this.tabs = [{ id: 'tab-1', state: cloneState(initialState) }];
        this.render();
    }

    /** Refresh active tab label/badge after symbol, cell, or layout changes without full dehydration. */
    syncActiveSummary(layoutId: string, activeCellId: string | undefined, symbol: string | undefined): void {
        const active = this.tabs.find((t) => t.id === this.activeTabId);
        if (!active) return;
        active.state.layout = layoutId;
        if (activeCellId) active.state.activeCellId = activeCellId;
        if (symbol) {
            const target = (activeCellId ? active.state.charts.find((c) => c.id === activeCellId) : undefined) ?? active.state.charts[0];
            if (target) target.symbol = symbol;
            else active.state.charts.push({ id: activeCellId ?? 'c1', symbol });
        }
        this.activeSetupLayout = layoutId;
        this.render();
    }

    /** Refresh active tab full snapshot after external applyState. */
    syncActive(snapshot: WorkspaceState): void {
        const active = this.tabs.find((t) => t.id === this.activeTabId);
        if (!active) return;
        active.state = cloneState(snapshot);
        this.activeSetupLayout = snapshot.layout;
        this.render();
    }

    /** True when saving tabs in `ext['vela.tabs']` adds non-default state (multiple tabs or custom title). */
    hasCustomDocument(): boolean {
        return this.tabs.length > 1 || this.tabs.some((t) => Boolean(t.customTitle));
    }

    serialize(): PersistedTabsDocument {
        const snapshot = this.opts.captureState();
        return {
            activeTabId: this.activeTabId,
            tabs: this.tabs.map((tab) => ({
                id: tab.id,
                ...(tab.customTitle ? { customTitle: tab.customTitle } : {}),
                state: cloneState(tab.id === this.activeTabId ? snapshot : tab.state),
            })),
        };
    }

    restore(raw: unknown, fallbackActiveState?: WorkspaceState): boolean {
        if (!raw || typeof raw !== 'object') return false;
        const doc = raw as { activeTabId?: unknown; tabs?: unknown[] };
        if (!Array.isArray(doc.tabs) || doc.tabs.length === 0) return false;
        const valid: WorkspaceTabEntry[] = [];
        for (const row of doc.tabs) {
            if (!row || typeof row !== 'object') continue;
            const r = row as Record<string, unknown>;
            const id = typeof r.id === 'string' && r.id ? r.id : null;
            const st = sanitizeState(r.state);
            if (!id || !st) continue;
            valid.push({
                id,
                ...(typeof r.customTitle === 'string' && r.customTitle.trim() ? { customTitle: r.customTitle.trim() } : {}),
                state: st,
            });
            const m = /^tab-(\d+)$/.exec(id);
            if (m) this.seq = Math.max(this.seq, Number(m[1]));
        }
        if (valid.length === 0) return false;
        this.tabs = valid;
        const candidateId = typeof doc.activeTabId === 'string' ? doc.activeTabId : '';
        this.activeTabId = valid.some((t) => t.id === candidateId) ? candidateId : valid[0]!.id;
        if (fallbackActiveState) {
            const active = this.tabs.find((t) => t.id === this.activeTabId);
            if (active) active.state = cloneState(fallbackActiveState);
        }
        this.render();
        return true;
    }

    /** Create & activate a new tab cleanly with optional same/different ticker setup popover. */
    openNewTab(config: { rows?: number; cols?: number; showSetup?: boolean } = {}): WorkspaceTabEntry {
        this.captureCurrent();
        const current = this.tabs.find((t) => t.id === this.activeTabId);
        const rows = config.rows ?? 1;
        const cols = config.cols ?? 1;
        const nextState = buildFreshTabState(current?.state ?? this.opts.captureState(), this.opts.activeSymbol(), rows, cols);
        this.seq += 1;
        const id = `tab-${this.seq}`;
        const entry: WorkspaceTabEntry = { id, state: nextState };
        this.tabs.push(entry);
        this.activeTabId = id;
        this.activeSetupLayout = nextState.layout;
        this.opts.applyState(cloneState(nextState));
        this.render();
        this.opts.onTabsChange?.();
        if (config.showSetup !== false) this.openSetupPopover();
        return entry;
    }

    selectTab(id: string): void {
        if (id === this.activeTabId) return;
        const target = this.tabs.find((t) => t.id === id);
        if (!target) return;
        this.closeSetupPopover();
        this.captureCurrent();
        this.activeTabId = id;
        this.activeSetupLayout = target.state.layout;
        this.opts.applyState(cloneState(target.state));
        this.render();
        this.opts.onTabsChange?.();
    }

    closeTab(id: string): void {
        if (this.tabs.length <= 1) return;
        const idx = this.tabs.findIndex((t) => t.id === id);
        if (idx === -1) return;
        this.closeSetupPopover();
        if (id === this.activeTabId) {
            const next = this.tabs[idx > 0 ? idx - 1 : idx + 1]!;
            this.tabs.splice(idx, 1);
            this.activeTabId = next.id;
            this.activeSetupLayout = next.state.layout;
            this.opts.applyState(cloneState(next.state));
        } else {
            this.tabs.splice(idx, 1);
        }
        this.render();
        this.opts.onTabsChange?.();
    }

    closeSetupPopover(): void {
        this.setupPopover?.destroy();
        this.setupPopover = null;
    }

    relabel(i18n?: Translator): void {
        if (i18n) this.i18n = i18n;
        this.el.setAttribute('aria-label', this.t(TEXT.tablistLabel));
        this.addBtn.title = this.t(TEXT.newTab);
        this.addBtn.setAttribute('aria-label', this.t(TEXT.newTab));
        this.marqueeEl.setAttribute('aria-label', this.t(TEXT.marqueeLabel));
        this.render();
        this.renderMarquee();
    }

    destroy(): void {
        this.marqueeDockMag.destroy();
        const win = this.doc.defaultView;
        win?.removeEventListener(WATCHLIST_CHANGE_EVENT, this.onWatchlistEvent);
        win?.removeEventListener('storage', this.onStorageEvent);
        this.marqueeRo?.disconnect();
        this.marqueeRo = null;
        if (this.marqueePollTimer) {
            clearInterval(this.marqueePollTimer);
            this.marqueePollTimer = null;
        }
        this.closeSetupPopover();
        this.el.remove();
    }

    private t(text: MessageLike, values?: MessageArgs): string {
        return textOf(this.i18n ?? null, text, values);
    }

    private captureCurrent(): void {
        const active = this.tabs.find((t) => t.id === this.activeTabId);
        if (active) active.state = cloneState(this.opts.captureState());
    }

    private openSetupPopover(): void {
        this.closeSetupPopover();
        this.setupPopover = new Popover({
            trigger: this.addBtn,
            host: this.opts.host,
            side: 'bottom',
            align: 'start',
            sideOffset: 6,
            className: 'vela-wt-popover',
            content: (body) => this.renderSetupBody(body),
            onClose: () => {
                this.setupPopover = null;
            },
        });
        this.setupPopover.show();
    }

    private renderSetupBody(body: HTMLElement): void {
        body.replaceChildren();
        const hdr = this.doc.createElement('div');
        hdr.className = 'vela-wt-pop-hdr';
        const title = this.doc.createElement('h4');
        title.className = 'vela-wt-pop-title';
        title.textContent = this.t(TEXT.setupTitle);
        const closeBtn = createButton({
            variant: 'ghost',
            size: 'icon-xs',
            icon: 'close',
            label: this.t(TEXT.close),
            onClick: () => this.closeSetupPopover(),
        });
        hdr.append(title, closeBtn.el);
        body.appendChild(hdr);

        const tickerSection = this.doc.createElement('div');
        tickerSection.className = 'vela-wt-pop-section';
        const tickerLbl = this.doc.createElement('div');
        tickerLbl.className = 'vela-wt-pop-label';
        tickerLbl.textContent = this.t(TEXT.setupTickerLabel);
        const tickerActions = this.doc.createElement('div');
        tickerActions.className = 'vela-wt-pop-actions';

        const activeTicker = parseSymbol(this.opts.activeSymbol()).ticker || this.opts.activeSymbol();
        const sameBtn = createButton({
            variant: 'secondary',
            size: 'sm',
            text: this.t(TEXT.sameTicker, { symbol: activeTicker }),
            className: 'vela-wt-same-btn',
            onClick: () => this.closeSetupPopover(),
        });
        const diffBtn = createButton({
            variant: 'outline',
            size: 'sm',
            icon: 'search',
            text: this.t(TEXT.differentTicker),
            className: 'vela-wt-diff-btn',
            onClick: () => {
                this.closeSetupPopover();
                this.opts.onPickDifferentTicker();
            },
        });
        tickerActions.append(sameBtn.el, diffBtn.el);
        tickerSection.append(tickerLbl, tickerActions);
        body.appendChild(tickerSection);

        if (!this.opts.monoLayout) {
            const layoutSection = this.doc.createElement('div');
            layoutSection.className = 'vela-wt-pop-section';
            const layoutLbl = this.doc.createElement('div');
            layoutLbl.className = 'vela-wt-pop-label';
            layoutLbl.textContent = this.t(TEXT.setupLayoutLabel);

            const grid = this.doc.createElement('div');
            grid.className = 'vela-wt-layouts';
            const presets: Array<{ label: string; rows: number; cols: number; matchId: string }> = [
                { label: '1×1', rows: 1, cols: 1, matchId: '1' },
                { label: '1×2', rows: 1, cols: 2, matchId: 'g1x2' },
                { label: '2×1', rows: 2, cols: 1, matchId: 'g2x1' },
                { label: '2×2', rows: 2, cols: 2, matchId: 'g2x2' },
            ];
            for (const p of presets) {
                const btn = this.doc.createElement('button');
                btn.type = 'button';
                btn.className = 'vela-wt-layout-btn';
                btn.dataset.layoutGrid = `${p.rows}x${p.cols}`;
                btn.dataset.active = this.activeSetupLayout === p.matchId ? '1' : '0';
                btn.textContent = p.label;
                btn.addEventListener('click', () => {
                    this.activeSetupLayout = p.matchId;
                    this.opts.onApplyLayout(p.rows, p.cols);
                    for (const child of grid.querySelectorAll<HTMLElement>('.vela-wt-layout-btn')) {
                        child.dataset.active = child === btn ? '1' : '0';
                    }
                });
                grid.appendChild(btn);
            }
            layoutSection.append(layoutLbl, grid);
            body.appendChild(layoutSection);
        }
    }

    private render(): void {
        this.listEl.replaceChildren();
        const showClose = this.tabs.length > 1;
        for (const tab of this.tabs) {
            const isActive = tab.id === this.activeTabId;
            const title = tab.customTitle ?? defaultLabelForState(tab.state, this.i18n);
            const badge = layoutBadgeText(tab.state.layout, this.opts.monoLayout);

            const el = this.doc.createElement('div');
            el.className = 'vela-wt-tab';
            el.setAttribute('role', 'tab');
            el.tabIndex = isActive ? 0 : -1;
            el.setAttribute('aria-selected', isActive ? 'true' : 'false');
            el.dataset.tabId = tab.id;
            el.dataset.active = isActive ? '1' : '0';
            el.addEventListener('click', () => this.selectTab(tab.id));

            if (this.editingTabId === tab.id) {
                const input = this.doc.createElement('input');
                input.type = 'text';
                input.className = 'vela-wt-rename';
                input.value = tab.customTitle ?? title;
                const commit = (save: boolean): void => {
                    if (save) {
                        const next = input.value.trim();
                        if (next) tab.customTitle = next;
                        else delete tab.customTitle;
                        this.opts.onTabsChange?.();
                    }
                    this.editingTabId = null;
                    this.render();
                };
                input.addEventListener('click', (e) => e.stopPropagation());
                input.addEventListener('blur', () => commit(true));
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        commit(true);
                    } else if (e.key === 'Escape') {
                        e.preventDefault();
                        commit(false);
                    }
                });
                el.appendChild(input);
                queueMicrotask(() => {
                    input.focus();
                    input.select();
                });
            } else {
                const titleEl = this.doc.createElement('span');
                titleEl.className = 'vela-wt-title';
                titleEl.textContent = title;
                titleEl.addEventListener('dblclick', (e) => {
                    e.stopPropagation();
                    this.editingTabId = tab.id;
                    this.render();
                });
                el.appendChild(titleEl);
            }

            if (badge) {
                const badgeEl = this.doc.createElement('span');
                badgeEl.className = 'vela-wt-badge';
                badgeEl.textContent = badge;
                el.appendChild(badgeEl);
            }

            if (showClose) {
                const close = this.doc.createElement('button');
                close.type = 'button';
                close.className = 'vela-wt-close';
                close.setAttribute('aria-label', this.t(TEXT.closeTab, { title }));
                close.appendChild(iconEl('close', this.doc));
                close.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.closeTab(tab.id);
                });
                el.appendChild(close);
            }

            this.listEl.appendChild(el);
        }
        this.syncMarqueeSize();
    }

    /** Refresh favorited ticker list from Watchlist storage and optionally fetch fresh quotes. */
    refreshMarqueeTickers(fetchNow = false): void {
        this.marqueeTickers = listWatchlistFavoriteTickers();
        this.renderMarquee();
        if (fetchNow) void this.fetchMarqueeQuotes();
    }

    private syncMarqueeSize(): void {
        const w = this.marqueeEl.getBoundingClientRect?.().width ?? 0;
        if (w > 0 && w < 140) this.marqueeEl.dataset.compact = '1';
        else delete this.marqueeEl.dataset.compact;
    }

    private async fetchMarqueeQuotes(): Promise<void> {
        if (!this.opts.fetchQuote || this.marqueeTickers.length === 0) return;
        let changed = false;
        await Promise.all(
            this.marqueeTickers.map(async (ticker) => {
                try {
                    const q = await this.opts.fetchQuote!(ticker);
                    if (q) {
                        this.marqueeQuotes.set(ticker, q);
                        changed = true;
                    }
                } catch {
                    /* ignore unavailable quote */
                }
            }),
        );
        if (changed) this.renderMarquee();
    }

    private renderMarquee(): void {
        this.marqueeEl.replaceChildren();
        if (this.marqueeTickers.length === 0) {
            const hint = this.doc.createElement('button');
            hint.type = 'button';
            hint.className = 'vela-wt-marquee-empty';
            hint.append(iconEl('star-outline', this.doc), this.doc.createTextNode(this.t(TEXT.marqueeEmpty)));
            hint.addEventListener('click', () => this.opts.onOpenWatchlist?.());
            this.marqueeEl.appendChild(hint);
            return;
        }

        const track = this.doc.createElement('div');
        track.className = 'vela-wt-marquee-track';
        const durSec = Math.max(14, Math.min(48, this.marqueeTickers.length * 4.5));
        track.style.setProperty('--_vela-marquee-dur', `${durSec}s`);

        const buildGroup = (clone: boolean): HTMLElement => {
            const group = this.doc.createElement('div');
            group.className = 'vela-wt-marquee-group';
            if (clone) group.setAttribute('aria-hidden', 'true');
            for (const ticker of this.marqueeTickers) {
                const chip = this.doc.createElement('button');
                chip.type = 'button';
                chip.className = 'vela-wt-marquee-chip';
                chip.dataset.ticker = ticker;
                if (clone) chip.tabIndex = -1;

                const parsed = parseSymbol(ticker).ticker || ticker;
                const display = parsed.endsWith('USDT') && parsed.length > 4 ? parsed.slice(0, -4) : parsed;
                const symEl = this.doc.createElement('span');
                symEl.className = 'vela-wt-mc-sym';
                symEl.textContent = display;
                chip.appendChild(symEl);

                const quote = this.marqueeQuotes.get(ticker);
                const priceEl = this.doc.createElement('span');
                priceEl.className = 'vela-wt-mc-price';
                priceEl.textContent = quote ? formatMarqueePrice(quote.price) : '—';
                chip.appendChild(priceEl);

                if (quote) {
                    const pctEl = this.doc.createElement('span');
                    pctEl.className = 'vela-wt-mc-pct';
                    const up = quote.changePct >= 0;
                    pctEl.dataset.dir = up ? 'up' : 'down';
                    pctEl.textContent = `${up ? '+' : ''}${quote.changePct.toFixed(2)}%`;
                    chip.appendChild(pctEl);
                }
                chip.addEventListener('click', () => this.opts.onSelectTicker?.(ticker));
                group.appendChild(chip);
            }
            return group;
        };

        track.append(buildGroup(false), buildGroup(true));
        this.marqueeEl.appendChild(track);
        this.marqueeDockMag.sync();
    }
}

function formatMarqueePrice(n: number): string {
    if (n >= 1000) return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (n >= 1) return `$${n.toFixed(3)}`;
    return `$${n.toPrecision(4)}`;
}

// Watchlist — a docked side panel listing the user's tickers and favorites with live
// price data, 24h change, symbol icons, sortable columns, and click-to-switch. Symbols
// are sourced from the workspace's registered data providers; tickers and favorites are
// persisted in localStorage.
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageLike } from '../core/i18n/types';
import type { Vela } from '../Vela';
import type { SymbolDescriptor } from '../core/ports/DataProvider';
import { registerIcon, iconEl } from '@luxalgo/vela-ui/icons';
import { injectChromeStyles } from '../ui/chromeStyles';
import { attachDockMagnify, type DockMagnifyHandle } from '../ui/dockMagnify';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';
import { tickerIconEl, baseOf } from './symbol-icon';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type WidgetContext } from './contributions';

registerIcon('watchlist', '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 3h12M2 6.5h12M2 10h12M2 13.5h12"/><circle cx="13" cy="3" r="1.2" fill="currentColor" stroke="none"/></svg>');
registerIcon('star-filled', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" stroke="none"><path d="M8 1.5l1.76 3.57 3.94.57-2.85 2.78.67 3.93L8 10.63l-3.52 1.85.67-3.93L2.3 5.77l3.94-.57z"/></svg>');
registerIcon('star-outline', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M8 1.5l1.76 3.57 3.94.57-2.85 2.78.67 3.93L8 10.63l-3.52 1.85.67-3.93L2.3 5.77l3.94-.57z"/></svg>');
registerIcon('plus', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 3v10M3 8h10"/></svg>');
registerIcon('refresh', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65"/><path d="M13.5 2.5v3h-3"/></svg>');
registerIcon('wl-grip', '<svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" stroke="none"><circle cx="3" cy="4" r="1.1"/><circle cx="7" cy="4" r="1.1"/><circle cx="3" cy="8" r="1.1"/><circle cx="7" cy="8" r="1.1"/><circle cx="3" cy="12" r="1.1"/><circle cx="7" cy="12" r="1.1"/></svg>');

const STYLE_ID = 'vela-widget-watchlist';

const CSS_TEXT = css`@layer vela.chrome {

.vela-wl { display: flex; flex-direction: column; height: 100%; background: ${t.bg}; }
.vela-wl-search-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-bottom: 1px solid ${t.border};
}
.vela-wl-search-box {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
}
.vela-wl-search {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    height: 28px;
    padding: 0 24px 0 9px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border};
    font-size: 12px;
    color: ${t.fg.bright};
}
.vela-wl-search:focus { border-color: ${t.accent}; }
.vela-wl-search::placeholder { color: ${t.fg.muted}; }
.vela-wl-clear {
    all: unset;
    position: absolute;
    inset-inline-end: 4px;
    width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-wl-clear[hidden] { display: none; }
.vela-wl-clear:hover { color: ${t.fg.bright}; background: ${t.hover}; }
.vela-wl-clear .vela-icon { width: 11px; height: 11px; }
.vela-wl-add-btn {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.border};
    cursor: pointer;
    color: ${t.fg};
    flex: none;
}
.vela-wl-add-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; border-color: ${t.border.strong}; }
.vela-wl-tabs {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 10px;
    border-bottom: 1px solid ${t.border};
    background: ${t.surface};
}
.vela-wl-tab {
    all: unset;
    box-sizing: border-box;
    height: 24px;
    padding: 0 10px;
    border-radius: ${t.radius.sm};
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    color: ${t.fg.muted};
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
.vela-wl-tab:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wl-tab[data-active='1'] { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wl-tabs-spacer { flex: 1; }
.vela-wl-refresh {
    all: unset;
    box-sizing: border-box;
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-wl-refresh:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wl-refresh .vela-icon { width: 13px; height: 13px; }
.vela-wl-add-sec-btn {
    all: unset;
    box-sizing: border-box;
    height: 24px;
    padding: 0 7px;
    border-radius: ${t.radius.sm};
    font-size: 11px;
    font-weight: 600;
    color: ${t.fg.muted};
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
.vela-wl-add-sec-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wl-add-sec-btn .vela-icon { width: 13px; height: 13px; }
.vela-wl-sec-bar:where(:not([hidden])) {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-bottom: 1px solid ${t.border};
    background: ${t.surface.elev};
}
.vela-wl-sec-input {
    all: unset;
    box-sizing: border-box;
    flex: 1;
    min-width: 0;
    height: 26px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border};
    font-size: 12px;
    color: ${t.fg.bright};
}
.vela-wl-sec-input:focus { border-color: ${t.accent}; }
.vela-wl-sec-confirm {
    all: unset;
    box-sizing: border-box;
    height: 26px;
    padding: 0 10px;
    border-radius: ${t.radius.sm};
    background: ${t.accent};
    color: ${t.fg.onFill};
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
}
.vela-wl-sec-cancel {
    all: unset;
    box-sizing: border-box;
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-wl-sec-cancel:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wl-section-hdr {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 5px 10px;
    background: ${t.surface};
    border-bottom: 1px solid ${t.border.soft};
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: ${t.fg.muted};
    user-select: none;
}
.vela-wl-section-hdr[data-active-section='1'] {
    color: ${t.fg.bright};
    box-shadow: inset 2px 0 0 ${t.accent};
}
.vela-wl-section-hdr[data-dragging='1'],
.vela-wl-row[data-dragging='1'] {
    opacity: 0.45;
}
.vela-wl-section-hdr[data-drop-pos='before'],
.vela-wl-row[data-drop-pos='before'] {
    box-shadow: inset 0 2px 0 ${t.accent};
}
.vela-wl-section-hdr[data-drop-pos='after'],
.vela-wl-row[data-drop-pos='after'] {
    box-shadow: inset 0 -2px 0 ${t.accent};
}
.vela-wl-section-hdr[data-drop-into='1'] {
    background: color-mix(in srgb, ${t.accent} 14%, ${t.surface});
    box-shadow: inset 0 0 0 1px ${t.accent};
}
.vela-wl-grip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 10px;
    flex: none;
    color: ${t.fg.muted};
    cursor: grab;
    opacity: 0.28;
    transition: opacity 80ms ease, color 80ms ease;
}
.vela-wl-section-hdr:hover .vela-wl-grip,
.vela-wl-row:hover .vela-wl-grip {
    opacity: 0.85;
}
.vela-wl-grip:active { cursor: grabbing; }
.vela-wl-grip .vela-icon, .vela-wl-grip svg { width: 9px; height: 14px; }
.vela-wl-section-toggle {
    all: unset;
    box-sizing: border-box;
    flex: 1;
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-wl-section-toggle:hover { color: ${t.fg.bright}; }
.vela-wl-section-toggle .vela-icon { width: 12px; height: 12px; }
.vela-wl-section-act {
    all: unset;
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
    flex: none;
}
.vela-wl-section-act:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wl-section-act .vela-icon { width: 11px; height: 11px; }
.vela-wl-cols {
    display: flex;
    align-items: center;
    gap: 0;
    padding: 6px 12px;
    border-bottom: 1px solid ${t.border.soft};
    font-size: 10.5px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: ${t.fg.muted};
    user-select: none;
}
.vela-wl-col-btn {
    all: unset;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    transition: color ${t.dur.fast} ${t.ease};
}
.vela-wl-col-btn:hover { color: ${t.fg.bright}; }
.vela-wl-col-btn[data-sort] { color: ${t.fg.bright}; }
.vela-wl-col-sym { flex: 1; min-width: 0; padding-inline-start: 2px; }
.vela-wl-col-sym .vela-icon, .vela-wl-col-sym svg { width: 12px; height: 12px; opacity: 0.85; }
.vela-wl-col-last { text-align: right; width: 72px; flex: none; justify-content: flex-end; padding-inline-end: 8px; }
.vela-wl-col-vol { text-align: right; width: 68px; flex: none; justify-content: flex-end; padding-inline-end: 8px; }
.vela-wl-col-chg { text-align: right; width: 66px; flex: none; justify-content: flex-end; }
.vela-wl-list {
    flex: 1;
    overflow-y: auto;
    scrollbar-width: thin;
}
.vela-wl-row {
    position: relative;
    display: flex;
    align-items: stretch;
    gap: 0;
    min-height: 44px;
    padding: 0 0 0 10px;
    overflow: visible;
    cursor: pointer;
    transition: background 80ms ease;
}
.vela-wl-row:hover { background: ${t.hover}; }
.vela-wl-row[data-active='1'] {
    background: color-mix(in srgb, ${t.accent} 10%, transparent);
    box-shadow: inset 2px 0 0 ${t.accent};
}
.vela-wl-symcell {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 6px 8px 6px 0;
}
.vela-wl-symcell[data-dock-mag='1'] { position: relative; }
.vela-wl-star {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 15px;
    height: 15px;
    cursor: pointer;
    color: ${t.fg.muted};
    flex: none;
    opacity: 0.35;
    transition: opacity 80ms ease, color 80ms ease;
}
.vela-wl-row:hover .vela-wl-star,
.vela-wl-star[data-fav='1'] { opacity: 1; }
.vela-wl-star:hover { color: ${t.accent}; }
.vela-wl-star[data-fav='1'] { color: ${t.accent}; }
.vela-wl-star .vela-icon { width: 12px; height: 12px; }
.vela-wl-icon {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 9.5px;
    font-weight: 700;
    color: ${t.fg.onFill};
    overflow: hidden;
}
.vela-wl-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.vela-wl-ticker {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.2;
    color: ${t.fg.bright};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vela-wl-desc {
    font-size: 11px;
    line-height: 1.2;
    color: ${t.fg.muted};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vela-wl-price {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    align-self: center;
    text-align: right;
    flex: none;
    min-width: 72px;
    padding: 3px 8px 3px 6px;
    font-size: 12.5px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: ${t.fg.bright};
    box-sizing: border-box;
}
.vela-wl-price[data-pill='1'] {
    background: ${t.surface.elev};
    border-radius: ${t.radius.sm};
    margin-inline-end: 6px;
    min-width: 66px;
    padding: 3px 6px;
}
.vela-wl-vol {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    flex: none;
    width: 68px;
    padding: 0 8px;
    font-size: 12.5px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: ${t.fg};
    box-sizing: border-box;
    border-inline-start: 1px solid ${t.border.faint};
}
.vela-wl-vol[data-heat='4'] {
    background: color-mix(in srgb, ${t.down} 24%, ${t.bg});
    color: ${t.fg.bright};
}
.vela-wl-vol[data-heat='3'] {
    background: color-mix(in srgb, ${t.down} 15%, ${t.bg});
    color: ${t.fg.bright};
}
.vela-wl-vol[data-heat='2'] {
    background: color-mix(in srgb, ${t.down} 9%, ${t.bg});
}
.vela-wl-vol[data-heat='1'] {
    background: color-mix(in srgb, ${t.down} 4%, ${t.bg});
}
.vela-wl-change {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    flex: none;
    width: 66px;
    padding: 0 10px 0 6px;
    font-size: 12.5px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    text-align: right;
    box-sizing: border-box;
    border-inline-start: 1px solid ${t.border.faint};
}
.vela-wl-change[data-dir='up'] {
    color: ${t.up};
    background: color-mix(in srgb, ${t.up} 9%, ${t.bg});
}
.vela-wl-change[data-dir='up'][data-heat='3'] {
    background: color-mix(in srgb, ${t.up} 16%, ${t.bg});
}
.vela-wl-change[data-dir='up'][data-heat='4'] {
    background: color-mix(in srgb, ${t.up} 24%, ${t.bg});
}
.vela-wl-change[data-dir='down'] {
    color: ${t.down};
    background: color-mix(in srgb, ${t.down} 10%, ${t.bg});
}
.vela-wl-change[data-dir='down'][data-heat='3'] {
    background: color-mix(in srgb, ${t.down} 17%, ${t.bg});
}
.vela-wl-change[data-dir='down'][data-heat='4'] {
    background: color-mix(in srgb, ${t.down} 25%, ${t.bg});
}
.vela-wl-change[data-dir='flat'] { color: ${t.fg.muted}; }
.vela-wl-remove {
    all: unset;
    box-sizing: border-box;
    position: absolute;
    inset-inline-end: 4px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: ${t.surface.elev};
    border: 1px solid ${t.border};
    cursor: pointer;
    color: ${t.fg.muted};
    opacity: 0;
    pointer-events: none;
    transition: opacity 80ms ease, background 80ms ease, color 80ms ease;
}
.vela-wl-row:hover .vela-wl-remove,
.vela-wl-remove:focus-visible {
    opacity: 1;
    pointer-events: auto;
}
.vela-wl-remove:hover { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-wl-remove .vela-icon { width: 11px; height: 11px; }
.vela-wl-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 36px 16px;
    color: ${t.fg.muted};
    font-size: 12px;
    text-align: center;
}
/* Search suggestions dropdown */
.vela-wl-suggestions {
    max-height: 210px;
    overflow-y: auto;
    border-bottom: 1px solid ${t.border};
    background: ${t.surface.elev};
}
.vela-wl-sug-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    cursor: pointer;
    font-size: 12px;
    color: ${t.fg};
    border-bottom: 1px solid ${t.border.soft};
}
.vela-wl-sug-row:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-wl-sug-ticker { font-weight: 600; color: ${t.fg.bright}; }
.vela-wl-sug-desc { color: ${t.fg.muted}; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vela-wl-sug-fav {
    all: unset;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
    flex: none;
}
.vela-wl-sug-fav:hover { color: ${t.accent}; background: ${t.surface}; }
.vela-wl-sug-fav .vela-icon { width: 12px; height: 12px; }

}`;

const TEXT = {
    title: msg('widget.watchlist.title', 'Watchlist'),
    search: msg('widget.watchlist.search', 'Add or search ticker…'),
    all: msg('widget.watchlist.all', 'All'),
    favorites: msg('widget.watchlist.favorites', 'Favorites'),
    empty: msg('widget.watchlist.empty', 'Add symbols to your watchlist'),
    emptyFav: msg('widget.watchlist.emptyFav', 'Star a symbol to add it to favorites'),
    add: msg('widget.watchlist.add', 'Add symbol'),
    remove: msg('widget.watchlist.remove', 'Remove symbol'),
    favorite: msg('widget.watchlist.favorite', 'Toggle favorite'),
    refresh: msg('widget.watchlist.refresh', 'Refresh quotes'),
    colSymbol: msg('widget.watchlist.colSymbol', 'Symbol'),
    colLast: msg('widget.watchlist.colLast', 'Price'),
    colVol: msg('widget.watchlist.colVol', '24H Vol'),
    colChange: msg('widget.watchlist.colChange', '24H %'),
    addSection: msg('widget.watchlist.addSection', 'Add section'),
    sectionBtn: msg('widget.watchlist.sectionBtn', 'Section'),
    sectionPlaceholder: msg('widget.watchlist.sectionPlaceholder', 'Section name (e.g. Forex)…'),
    sectionConfirm: msg('widget.watchlist.sectionConfirm', 'Add'),
    removeSection: msg('widget.watchlist.removeSection', 'Delete section'),
    addToSection: msg('widget.watchlist.addToSection', 'Add ticker to section'),
    secCrypto: msg('widget.watchlist.secCrypto', 'Crypto'),
    secStocks: msg('widget.watchlist.secStocks', 'Stocks'),
    secMetals: msg('widget.watchlist.secMetals', 'Metals'),
};

export interface WatchlistSection {
    id: string;
    name: string;
    collapsed?: boolean;
    tickers: string[];
}

const DEFAULT_SECTIONS: readonly { id: string; label: MessageLike; tickers: readonly string[] }[] = [
    { id: 'crypto', label: TEXT.secCrypto, tickers: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT'] },
    { id: 'stocks', label: TEXT.secStocks, tickers: ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'GOOGL'] },
    { id: 'metals', label: TEXT.secMetals, tickers: ['PAXGUSDT', 'XAUUSDT', 'XAGUSDT'] },
];

interface TickerQuote {
    price: number;
    prevClose: number;
    change: number;
    changePct: number;
    volumeUsd: number;
}

type SortKey = 'none' | 'symbol' | 'price' | 'volume' | 'change';
type SortDir = 'asc' | 'desc';

export const WATCHLIST_TITLE = TEXT.title;
export const WATCHLIST_CHANGE_EVENT = 'vela:watchlist-changed';
const WATCHLIST_STORAGE_KEY = 'vela-watchlist';
const LEGACY_FAVORITES_KEY = 'vela-symbol-favorites-v1';

interface StoredWatchlistState {
    sections: WatchlistSection[];
    favorites: string[];
    activeSectionId: string;
}

function defaultEnglishSections(): WatchlistSection[] {
    return DEFAULT_SECTIONS.map((s) => ({
        id: s.id,
        name: s.id === 'crypto' ? 'Crypto' : s.id === 'stocks' ? 'Stocks' : 'Metals',
        tickers: [...s.tickers],
    }));
}

function readLegacyFavorites(): string[] {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return [];
        const raw = localStorage.getItem(LEGACY_FAVORITES_KEY);
        if (!raw) return [];
        const arr = JSON.parse(raw);
        return Array.isArray(arr)
            ? [...new Set(arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().toUpperCase()))]
            : [];
    } catch {
        return [];
    }
}

export function readWatchlistStore(): StoredWatchlistState {
    const legacyFavs = readLegacyFavorites();
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
            return { sections: defaultEnglishSections(), favorites: legacyFavs, activeSectionId: 'crypto' };
        }
        const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
        if (!raw) {
            return { sections: defaultEnglishSections(), favorites: legacyFavs, activeSectionId: 'crypto' };
        }
        const parsed = JSON.parse(raw) as {
            sections?: WatchlistSection[];
            tickers?: string[];
            favorites?: unknown;
            activeSectionId?: string;
        };
        let sections: WatchlistSection[] = defaultEnglishSections();
        if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
            const valid = parsed.sections.filter(
                (s) => s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.tickers),
            );
            if (valid.length > 0) sections = valid.map((s) => ({ ...s, tickers: [...s.tickers] }));
        } else if (Array.isArray(parsed.tickers)) {
            sections[0]!.tickers = [...new Set(parsed.tickers)];
        }
        const favorites = Array.isArray(parsed.favorites)
            ? [...new Set(parsed.favorites.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim().toUpperCase()))]
            : legacyFavs;
        const activeSectionId =
            typeof parsed.activeSectionId === 'string' && sections.some((s) => s.id === parsed.activeSectionId)
                ? parsed.activeSectionId
                : (sections[0]?.id ?? 'crypto');
        return { sections, favorites, activeSectionId };
    } catch {
        return { sections: defaultEnglishSections(), favorites: legacyFavs, activeSectionId: 'crypto' };
    }
}

export function writeWatchlistStore(state: StoredWatchlistState, doc?: Document): void {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(state));
            localStorage.setItem(LEGACY_FAVORITES_KEY, JSON.stringify(state.favorites));
        }
        const win = doc?.defaultView ?? (typeof window !== 'undefined' ? window : null);
        if (win && typeof win.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
            win.dispatchEvent(new CustomEvent(WATCHLIST_CHANGE_EVENT, { detail: { favorites: state.favorites } }));
        }
    } catch {
        /* ignore storage / event errors */
    }
}

/** Return the ordered list of favorited watchlist tickers stored in localStorage. */
export function listWatchlistFavoriteTickers(): string[] {
    return readWatchlistStore().favorites;
}

/** Return the flat list of unique uppercase tickers currently saved in Watchlist sections. */
export function listWatchlistTickers(): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const sec of readWatchlistStore().sections) {
        for (const t of sec.tickers) {
            const upper = t.trim().toUpperCase();
            if (!upper || seen.has(upper)) continue;
            seen.add(upper);
            out.push(upper);
        }
    }
    return out;
}

/** Add or remove a ticker from the active Watchlist section (returns whether it is now in the watchlist). */
export function toggleWatchlistTicker(rawTicker: string, doc?: Document): boolean {
    const upper = rawTicker.trim().toUpperCase();
    if (!upper) return false;
    const state = readWatchlistStore();
    const present = state.sections.some((sec) => sec.tickers.some((t) => t.trim().toUpperCase() === upper));
    if (present) {
        for (const sec of state.sections) {
            sec.tickers = sec.tickers.filter((t) => t.trim().toUpperCase() !== upper);
        }
        writeWatchlistStore(state, doc);
        return false;
    }
    const target = state.sections.find((s) => s.id === state.activeSectionId) ?? state.sections[0];
    if (target) {
        target.tickers.push(upper);
        target.collapsed = false;
    }
    writeWatchlistStore(state, doc);
    return true;
}

/** Set or toggle a ticker's favorite state in unified ordered Watchlist storage (syncs marquee order). */
export function setWatchlistFavorite(rawTicker: string, favorite: boolean, doc?: Document): boolean {
    const upper = rawTicker.trim().toUpperCase();
    if (!upper) return false;
    const state = readWatchlistStore();
    const exists = state.favorites.includes(upper);
    if (favorite && !exists) state.favorites.push(upper);
    else if (!favorite && exists) state.favorites = state.favorites.filter((t) => t !== upper);
    writeWatchlistStore(state, doc);
    return favorite;
}

/** Register the watchlist as a contributed side panel. */
export function registerWatchlistPanel(): () => void {
    const desc: SidePanelDescriptor = {
        id: 'watchlist',
        title: TEXT.title,
        icon: 'watchlist',
        order: 5,
        width: 360,
        resizable: true,
        minWidth: 290,
        maxWidth: 560,
        mount(ctx: WidgetContext, body: HTMLElement): SidePanelHandle {
            const wl = new Watchlist(ctx, body);
            return {
                onChart(chart: Vela) { wl.onChart(chart); },
                onOpen() { wl.onOpen(); },
                destroy() { wl.destroy(); },
            };
        },
    };
    return registerSidePanel(desc);
}

class Watchlist {
    private chart: Vela | null = null;
    private readonly listEl: HTMLElement;
    private readonly suggestionsEl: HTMLElement;
    private readonly searchInput: HTMLInputElement;
    private readonly clearBtn: HTMLButtonElement;
    private readonly tabAll: HTMLButtonElement;
    private readonly tabFav: HTMLButtonElement;
    private readonly addSecBar: HTMLElement;
    private readonly addSecInput: HTMLInputElement;
    private readonly colButtons = new Map<'symbol' | 'price' | 'volume' | 'change', HTMLButtonElement>();
    private sections: WatchlistSection[] = [];
    private activeSectionId = 'crypto';
    private favorites = new Set<string>();
    private quotes = new Map<string, TickerQuote>();
    private allSymbols: SymbolDescriptor[] = [];
    private showFavsOnly = false;
    private sortKey: SortKey = 'none';
    private sortDir: SortDir = 'desc';
    private pollTimer: ReturnType<typeof setInterval> | null = null;
    private dragItem:
        | { kind: 'ticker'; ticker: string; sectionId: string }
        | { kind: 'section'; sectionId: string }
        | null = null;
    private saving = false;
    private readonly onExternalChange: () => void;
    private readonly dockMag: DockMagnifyHandle;
    private readonly doc: Document;

    private get tickers(): string[] {
        return this.sections.flatMap((s) => s.tickers);
    }

    constructor(private readonly ctx: WidgetContext, body: HTMLElement) {
        this.doc = body.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS_TEXT, this.doc);

        body.style.padding = '0';
        body.style.overflow = 'hidden';
        body.style.display = 'flex';
        body.style.flexDirection = 'column';
        body.style.height = '100%';

        const wrap = this.doc.createElement('div');
        wrap.className = 'vela-wl';

        // Search bar
        const searchWrap = this.doc.createElement('div');
        searchWrap.className = 'vela-wl-search-wrap';
        const searchBox = this.doc.createElement('div');
        searchBox.className = 'vela-wl-search-box';
        this.searchInput = this.doc.createElement('input');
        this.searchInput.type = 'text';
        this.searchInput.className = 'vela-wl-search';
        this.searchInput.placeholder = this.t(TEXT.search);
        this.searchInput.addEventListener('click', () => {
            this.openCoinsPicker(this.searchInput.value.trim());
        });
        this.searchInput.addEventListener('input', (e) => {
            if (e.isTrusted && typeof this.ctx.openSymbolSearch === 'function') {
                const q = this.searchInput.value;
                this.clearSearch();
                this.openCoinsPicker(q);
                return;
            }
            this.onSearch();
        });
        this.searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.addFromSearch();
            else if (e.key === 'Escape') this.clearSearch();
        });
        this.clearBtn = this.doc.createElement('button');
        this.clearBtn.type = 'button';
        this.clearBtn.className = 'vela-wl-clear';
        this.clearBtn.hidden = true;
        this.clearBtn.appendChild(iconEl('close', this.doc));
        this.clearBtn.addEventListener('click', () => this.clearSearch());
        searchBox.append(this.searchInput, this.clearBtn);

        const addBtn = this.doc.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'vela-wl-add-btn';
        addBtn.title = this.t(TEXT.add);
        addBtn.setAttribute('aria-label', this.t(TEXT.add));
        addBtn.appendChild(iconEl('plus', this.doc));
        addBtn.addEventListener('click', () => {
            if (this.searchInput.value.trim().length > 0) this.addFromSearch();
            else this.openCoinsPicker('');
        });
        searchWrap.append(searchBox, addBtn);

        // Tabs + Add Section + Refresh toolbar
        const tabs = this.doc.createElement('div');
        tabs.className = 'vela-wl-tabs';
        this.tabAll = this.doc.createElement('button');
        this.tabAll.type = 'button';
        this.tabAll.className = 'vela-wl-tab';
        this.tabAll.dataset.active = '1';
        this.tabAll.addEventListener('click', () => this.setTab(false));

        this.tabFav = this.doc.createElement('button');
        this.tabFav.type = 'button';
        this.tabFav.className = 'vela-wl-tab';
        this.tabFav.addEventListener('click', () => this.setTab(true));

        const spacer = this.doc.createElement('span');
        spacer.className = 'vela-wl-tabs-spacer';

        const addSecBtn = this.doc.createElement('button');
        addSecBtn.type = 'button';
        addSecBtn.className = 'vela-wl-add-sec-btn';
        addSecBtn.title = this.t(TEXT.addSection);
        addSecBtn.setAttribute('aria-label', this.t(TEXT.addSection));
        addSecBtn.append(iconEl('folder-plus', this.doc), this.doc.createTextNode(this.t(TEXT.sectionBtn)));
        addSecBtn.addEventListener('click', () => this.toggleAddSectionBar());

        const refreshBtn = this.doc.createElement('button');
        refreshBtn.type = 'button';
        refreshBtn.className = 'vela-wl-refresh';
        refreshBtn.title = this.t(TEXT.refresh);
        refreshBtn.setAttribute('aria-label', this.t(TEXT.refresh));
        refreshBtn.appendChild(iconEl('refresh', this.doc));
        refreshBtn.addEventListener('click', () => void this.fetchQuotes());

        tabs.append(this.tabAll, this.tabFav, spacer, addSecBtn, refreshBtn);

        // Inline Add Section prompt bar
        this.addSecBar = this.doc.createElement('div');
        this.addSecBar.className = 'vela-wl-sec-bar';
        this.addSecBar.hidden = true;
        this.addSecInput = this.doc.createElement('input');
        this.addSecInput.type = 'text';
        this.addSecInput.className = 'vela-wl-sec-input';
        this.addSecInput.placeholder = this.t(TEXT.sectionPlaceholder);
        this.addSecInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.commitAddSection();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                this.closeAddSectionBar();
            }
        });
        const secConfirmBtn = this.doc.createElement('button');
        secConfirmBtn.type = 'button';
        secConfirmBtn.className = 'vela-wl-sec-confirm';
        secConfirmBtn.textContent = this.t(TEXT.sectionConfirm);
        secConfirmBtn.addEventListener('click', () => this.commitAddSection());
        const secCancelBtn = this.doc.createElement('button');
        secCancelBtn.type = 'button';
        secCancelBtn.className = 'vela-wl-sec-cancel';
        secCancelBtn.appendChild(iconEl('close', this.doc));
        secCancelBtn.addEventListener('click', () => this.closeAddSectionBar());
        this.addSecBar.append(this.addSecInput, secConfirmBtn, secCancelBtn);

        // Sortable column header
        const cols = this.doc.createElement('div');
        cols.className = 'vela-wl-cols';
        const makeCol = (key: 'symbol' | 'price' | 'volume' | 'change', cls: string, label: MessageLike): HTMLButtonElement => {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = `vela-wl-col-btn ${cls}`;
            if (key === 'symbol') btn.append(iconEl('search', this.doc), this.doc.createTextNode(this.t(label)));
            else btn.textContent = this.t(label);
            btn.addEventListener('click', () => this.toggleSort(key));
            this.colButtons.set(key, btn);
            return btn;
        };
        cols.append(
            makeCol('symbol', 'vela-wl-col-sym', TEXT.colSymbol),
            makeCol('price', 'vela-wl-col-last', TEXT.colLast),
            makeCol('volume', 'vela-wl-col-vol', TEXT.colVol),
            makeCol('change', 'vela-wl-col-chg', TEXT.colChange),
        );

        // Suggestions
        this.suggestionsEl = this.doc.createElement('div');
        this.suggestionsEl.className = 'vela-wl-suggestions';
        this.suggestionsEl.hidden = true;

        // Symbol list
        this.listEl = this.doc.createElement('div');
        this.listEl.className = 'vela-wl-list';

        wrap.append(searchWrap, tabs, this.addSecBar, this.suggestionsEl, cols, this.listEl);
        body.appendChild(wrap);

        this.loadState();
        if (this.sections.length === 0) {
            this.sections = this.defaultSections();
        }
        if (!this.sections.some((s) => s.id === this.activeSectionId)) {
            this.activeSectionId = this.sections[0]!.id;
        }

        this.onExternalChange = () => {
            if (this.saving) return;
            const prevSet = new Set(this.tickers);
            this.loadState();
            for (const ticker of this.tickers) {
                if (!prevSet.has(ticker)) void this.fetchQuoteSingle(ticker);
            }
            for (const fav of this.favorites) {
                if (!this.quotes.has(fav)) void this.fetchQuoteSingle(fav);
            }
            this.render();
        };
        this.doc.defaultView?.addEventListener(WATCHLIST_CHANGE_EVENT, this.onExternalChange);
        this.dockMag = attachDockMagnify(this.listEl, {
            axis: 'y',
            items: () => [...this.listEl.querySelectorAll<HTMLElement>('.vela-wl-row')],
            targetOf: (row) => row.querySelector<HTMLElement>('.vela-wl-symcell') ?? row,
            intensity: 0.72,
            origin: 'left center',
            nudgePx: 6,
            nudgeAxis: 'x',
        });

        this.render();
    }

    private openCoinsPicker(query = ''): void {
        if (typeof this.ctx.openSymbolSearch === 'function') {
            this.ctx.openSymbolSearch(query);
        }
    }

    private defaultSections(): WatchlistSection[] {
        return DEFAULT_SECTIONS.map((s) => ({ id: s.id, name: this.t(s.label), tickers: [...s.tickers] }));
    }

    onChart(chart: Vela): void {
        this.chart = chart;
        this.allSymbols = chart.data.symbols();
        void this.fetchQuotes();
        this.render();
    }

    onOpen(): void {
        void this.fetchQuotes();
        this.startPolling();
    }

    destroy(): void {
        this.dockMag.destroy();
        this.stopPolling();
        this.doc.defaultView?.removeEventListener(WATCHLIST_CHANGE_EVENT, this.onExternalChange);
    }

    private t(m: MessageLike): string {
        return textOf(this.ctx.i18n, m);
    }

    private setTab(favsOnly: boolean): void {
        this.showFavsOnly = favsOnly;
        this.tabAll.dataset.active = favsOnly ? '' : '1';
        this.tabFav.dataset.active = favsOnly ? '1' : '';
        this.render();
    }

    private toggleAddSectionBar(): void {
        this.addSecBar.hidden = !this.addSecBar.hidden;
        if (!this.addSecBar.hidden) {
            this.addSecInput.value = '';
            this.addSecInput.focus();
        }
    }

    private closeAddSectionBar(): void {
        this.addSecBar.hidden = true;
        this.addSecInput.value = '';
    }

    private commitAddSection(): void {
        const name = this.addSecInput.value.trim();
        if (!name) return;
        const id = `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        this.sections.push({ id, name, collapsed: false, tickers: [] });
        this.activeSectionId = id;
        this.closeAddSectionBar();
        this.saveState();
        this.render();
    }

    private removeSection(id: string): void {
        if (this.sections.length <= 1) return;
        const idx = this.sections.findIndex((s) => s.id === id);
        if (idx < 0) return;
        const [removed] = this.sections.splice(idx, 1);
        for (const ticker of removed!.tickers) {
            if (!this.tickers.includes(ticker)) {
                this.favorites.delete(ticker);
                this.quotes.delete(ticker);
            }
        }
        if (this.activeSectionId === id) {
            this.activeSectionId = this.sections[0]!.id;
        }
        this.saveState();
        this.render();
    }

    private toggleSectionCollapse(id: string): void {
        const sec = this.sections.find((s) => s.id === id);
        if (!sec) return;
        sec.collapsed = !sec.collapsed;
        this.activeSectionId = id;
        this.saveState();
        this.render();
    }

    private toggleSort(key: 'symbol' | 'price' | 'volume' | 'change'): void {
        if (this.sortKey !== key) {
            this.sortKey = key;
            this.sortDir = key === 'symbol' ? 'asc' : 'desc';
        } else if (this.sortDir === 'desc') {
            this.sortDir = 'asc';
        } else {
            this.sortKey = 'none';
        }
        const labelMap: Record<'symbol' | 'price' | 'volume' | 'change', MessageLike> = {
            symbol: TEXT.colSymbol,
            price: TEXT.colLast,
            volume: TEXT.colVol,
            change: TEXT.colChange,
        };
        for (const [k, btn] of this.colButtons) {
            const label = labelMap[k];
            const arrow = this.sortKey === k ? (this.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
            if (this.sortKey === k) btn.dataset.sort = this.sortDir;
            else delete btn.dataset.sort;
            if (k === 'symbol') btn.replaceChildren(iconEl('search', this.doc), this.doc.createTextNode(`${this.t(label)}${arrow}`));
            else btn.textContent = `${this.t(label)}${arrow}`;
        }
        this.render();
    }

    private clearSearch(): void {
        this.searchInput.value = '';
        this.clearBtn.hidden = true;
        this.suggestionsEl.hidden = true;
        this.suggestionsEl.replaceChildren();
    }

    private onSearch(): void {
        const q = this.searchInput.value.trim().toUpperCase();
        this.clearBtn.hidden = q.length === 0;
        if (q.length < 1) {
            this.suggestionsEl.hidden = true;
            this.suggestionsEl.replaceChildren();
            return;
        }
        const existing = new Set(this.tickers);
        const matches = this.allSymbols
            .filter((s) => s.ticker.toUpperCase().includes(q) || (s.description ?? '').toUpperCase().includes(q))
            .filter((s) => !existing.has(s.ticker))
            .slice(0, 8);

        this.suggestionsEl.replaceChildren();
        if (matches.length === 0) {
            this.suggestionsEl.hidden = true;
            return;
        }
        this.suggestionsEl.hidden = false;
        for (const sym of matches) {
            const row = this.doc.createElement('div');
            row.className = 'vela-wl-sug-row';
            const ticker = this.doc.createElement('span');
            ticker.className = 'vela-wl-sug-ticker';
            ticker.textContent = sym.ticker;
            const desc = this.doc.createElement('span');
            desc.className = 'vela-wl-sug-desc';
            desc.textContent = sym.description ?? '';
            const favBtn = this.doc.createElement('button');
            favBtn.type = 'button';
            favBtn.className = 'vela-wl-sug-fav';
            favBtn.title = this.t(TEXT.favorite);
            favBtn.appendChild(iconEl('star-outline', this.doc));
            favBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.addTicker(sym.ticker, true);
                this.clearSearch();
            });
            row.append(ticker, desc, favBtn);
            row.addEventListener('click', () => {
                this.addTicker(sym.ticker);
                this.clearSearch();
            });
            this.suggestionsEl.appendChild(row);
        }
    }

    private addFromSearch(): void {
        const q = this.searchInput.value.trim().toUpperCase();
        if (!q) return;
        this.addTicker(q);
        this.clearSearch();
    }

    private addTicker(ticker: string, favorite = false, sectionId?: string): void {
        const upper = ticker.trim().toUpperCase();
        if (!upper) return;
        const target =
            (sectionId ? this.sections.find((s) => s.id === sectionId) : this.sections.find((s) => s.id === this.activeSectionId))
            ?? this.sections[0];
        if (!target) return;
        const exists = this.tickers.includes(upper);
        if (!exists) {
            target.tickers.push(upper);
            target.collapsed = false;
        }
        if (favorite || this.showFavsOnly) this.favorites.add(upper);
        if (exists && !favorite && !this.showFavsOnly) return;
        this.saveState();
        void this.fetchQuoteSingle(upper);
        this.render();
    }

    private removeTicker(ticker: string): void {
        for (const sec of this.sections) {
            sec.tickers = sec.tickers.filter((t) => t !== ticker);
        }
        this.favorites.delete(ticker);
        this.quotes.delete(ticker);
        this.saveState();
        this.render();
    }

    private toggleFavorite(ticker: string): void {
        if (this.favorites.has(ticker)) this.favorites.delete(ticker);
        else this.favorites.add(ticker);
        this.saveState();
        this.render();
    }

    private clearSort(): void {
        if (this.sortKey === 'none') return;
        this.sortKey = 'none';
        const labelMap: Record<'symbol' | 'price' | 'volume' | 'change', MessageLike> = {
            symbol: TEXT.colSymbol,
            price: TEXT.colLast,
            volume: TEXT.colVol,
            change: TEXT.colChange,
        };
        for (const [k, btn] of this.colButtons) {
            delete btn.dataset.sort;
            const label = labelMap[k];
            if (k === 'symbol') btn.replaceChildren(iconEl('search', this.doc), this.doc.createTextNode(this.t(label)));
            else btn.textContent = this.t(label);
        }
    }

    private dropPosition(el: HTMLElement, clientY: number): 'before' | 'after' {
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0 || clientY <= 0) return 'after';
        return clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    }

    private clearDropIndicators(): void {
        for (const el of this.listEl.querySelectorAll<HTMLElement>('[data-drop-pos], [data-drop-into], [data-dragging]')) {
            delete el.dataset.dropPos;
            delete el.dataset.dropInto;
            delete el.dataset.dragging;
        }
    }

    private reorderSection(fromId: string, toId: string, pos: 'before' | 'after'): void {
        if (fromId === toId) return;
        const fromIdx = this.sections.findIndex((s) => s.id === fromId);
        const toIdx = this.sections.findIndex((s) => s.id === toId);
        if (fromIdx < 0 || toIdx < 0) return;
        const [moved] = this.sections.splice(fromIdx, 1);
        const targetIdx = this.sections.findIndex((s) => s.id === toId);
        const insertAt = pos === 'after' ? targetIdx + 1 : targetIdx;
        this.sections.splice(Math.max(0, insertAt), 0, moved!);
        this.saveState();
        this.render();
    }

    private moveTicker(
        ticker: string,
        fromSectionId: string,
        targetSectionId: string,
        targetTicker?: string,
        pos: 'before' | 'after' = 'before',
    ): void {
        const src = this.sections.find((s) => s.id === fromSectionId);
        const dst = this.sections.find((s) => s.id === targetSectionId);
        if (!src || !dst) return;
        const srcIdx = src.tickers.indexOf(ticker);
        if (srcIdx < 0) return;
        if (src === dst && targetTicker === ticker) return;

        src.tickers.splice(srcIdx, 1);
        dst.collapsed = false;
        if (targetTicker) {
            const targetIdx = dst.tickers.indexOf(targetTicker);
            if (targetIdx >= 0) {
                dst.tickers.splice(pos === 'after' ? targetIdx + 1 : targetIdx, 0, ticker);
            } else {
                dst.tickers.push(ticker);
            }
        } else {
            dst.tickers.push(ticker);
        }
        if (this.favorites.has(ticker)) {
            this.syncFavoritesOrderFromSections();
        }
        this.clearSort();
        this.saveState();
        this.render();
    }

    private syncFavoritesOrderFromSections(): void {
        const seenInSec = new Set<string>();
        const orderedInSec: string[] = [];
        for (const sec of this.sections) {
            for (const tk of sec.tickers) {
                const upper = tk.trim().toUpperCase();
                if (this.favorites.has(upper) && !seenInSec.has(upper)) {
                    seenInSec.add(upper);
                    orderedInSec.push(upper);
                }
            }
        }
        const standalone = [...this.favorites].filter((f) => !seenInSec.has(f));
        this.favorites = new Set([...orderedInSec, ...standalone]);
    }

    private reorderFavorite(fromTicker: string, targetTicker: string, pos: 'before' | 'after'): void {
        const list = [...this.favorites];
        const fromIdx = list.indexOf(fromTicker);
        if (fromIdx < 0 || fromTicker === targetTicker) return;
        list.splice(fromIdx, 1);
        const toIdx = list.indexOf(targetTicker);
        if (toIdx >= 0) {
            list.splice(pos === 'after' ? toIdx + 1 : toIdx, 0, fromTicker);
        } else {
            list.push(fromTicker);
        }
        this.favorites = new Set(list);
        this.clearSort();
        this.saveState();
        this.render();
    }

    private switchSymbol(ticker: string): void {
        this.ctx.setSymbol(ticker);
        this.render();
    }

    private sortedList(raw: string[]): string[] {
        if (this.sortKey === 'none') return raw;
        const dir = this.sortDir === 'asc' ? 1 : -1;
        return [...raw].sort((a, b) => {
            if (this.sortKey === 'symbol') return a.localeCompare(b) * dir;
            const qa = this.quotes.get(a);
            const qb = this.quotes.get(b);
            const va = this.sortKey === 'price' ? qa?.price : this.sortKey === 'volume' ? qa?.volumeUsd : qa?.changePct;
            const vb = this.sortKey === 'price' ? qb?.price : this.sortKey === 'volume' ? qb?.volumeUsd : qb?.changePct;
            if (va === undefined && vb === undefined) return 0;
            if (va === undefined) return 1;
            if (vb === undefined) return -1;
            return (va - vb) * dir;
        });
    }

    private render(): void {
        const allTickers = this.tickers;
        this.tabAll.textContent = `${this.t(TEXT.all)} (${allTickers.length})`;
        const favList = [...this.favorites];
        this.tabFav.textContent = `${this.t(TEXT.favorites)} (${favList.length})`;

        this.listEl.replaceChildren();
        const currentSymbol = this.ctx.symbol?.toUpperCase() ?? '';

        if (this.showFavsOnly) {
            if (favList.length === 0) {
                const empty = this.doc.createElement('div');
                empty.className = 'vela-wl-empty';
                empty.textContent = this.t(TEXT.emptyFav);
                this.listEl.appendChild(empty);
                return;
            }
            for (const ticker of this.sortedList(favList)) {
                this.listEl.appendChild(this.renderTickerRow(ticker, currentSymbol, '__favorites__'));
            }
            this.dockMag.sync();
            return;
        }
        if (this.sections.length === 0) {
            const empty = this.doc.createElement('div');
            empty.className = 'vela-wl-empty';
            empty.textContent = this.t(TEXT.empty);
            this.listEl.appendChild(empty);
            this.dockMag.sync();
            return;
        }

        for (const sec of this.sections) {
            const raw = sec.tickers;

            const hdr = this.doc.createElement('div');
            hdr.className = 'vela-wl-section-hdr';
            hdr.dataset.sectionId = sec.id;
            if (sec.id === this.activeSectionId) hdr.dataset.activeSection = '1';
            hdr.draggable = true;

            hdr.addEventListener('dragstart', (e) => {
                this.dragItem = { kind: 'section', sectionId: sec.id };
                hdr.dataset.dragging = '1';
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `section:${sec.id}`);
                }
            });
            hdr.addEventListener('dragend', () => {
                this.dragItem = null;
                this.clearDropIndicators();
            });
            hdr.addEventListener('dragover', (e) => {
                if (!this.dragItem) return;
                if (this.dragItem.kind === 'section' && this.dragItem.sectionId === sec.id) return;
                e.preventDefault();
                if (this.dragItem.kind === 'section') {
                    hdr.dataset.dropPos = this.dropPosition(hdr, e.clientY);
                    delete hdr.dataset.dropInto;
                } else {
                    hdr.dataset.dropInto = '1';
                    delete hdr.dataset.dropPos;
                }
            });
            hdr.addEventListener('dragleave', (e) => {
                const related = e.relatedTarget as Node | null;
                if (related && hdr.contains(related)) return;
                delete hdr.dataset.dropPos;
                delete hdr.dataset.dropInto;
            });
            hdr.addEventListener('drop', (e) => {
                if (!this.dragItem) return;
                e.preventDefault();
                const drag = this.dragItem;
                const pos = this.dropPosition(hdr, e.clientY);
                this.dragItem = null;
                this.clearDropIndicators();
                if (drag.kind === 'section') {
                    this.reorderSection(drag.sectionId, sec.id, pos);
                } else {
                    this.moveTicker(drag.ticker, drag.sectionId, sec.id);
                }
            });

            const secGrip = this.doc.createElement('span');
            secGrip.className = 'vela-wl-grip';
            secGrip.appendChild(iconEl('wl-grip', this.doc));

            const toggleBtn = this.doc.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'vela-wl-section-toggle';
            toggleBtn.append(
                iconEl(sec.collapsed ? 'chevron-right' : 'chevron-down', this.doc),
                this.doc.createTextNode(`${sec.name} (${raw.length})`),
            );
            toggleBtn.addEventListener('click', () => this.toggleSectionCollapse(sec.id));

            const addTickerBtn = this.doc.createElement('button');
            addTickerBtn.type = 'button';
            addTickerBtn.className = 'vela-wl-section-act vela-wl-section-add';
            addTickerBtn.title = this.t(TEXT.addToSection);
            addTickerBtn.setAttribute('aria-label', `${this.t(TEXT.addToSection)}: ${sec.name}`);
            addTickerBtn.appendChild(iconEl('plus', this.doc));
            addTickerBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.activeSectionId = sec.id;
                sec.collapsed = false;
                this.saveState();
                this.render();
                this.openCoinsPicker('');
            });

            hdr.append(secGrip, toggleBtn, addTickerBtn);

            if (this.sections.length > 1) {
                const delBtn = this.doc.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'vela-wl-section-act vela-wl-section-del';
                delBtn.title = this.t(TEXT.removeSection);
                delBtn.setAttribute('aria-label', `${this.t(TEXT.removeSection)}: ${sec.name}`);
                delBtn.appendChild(iconEl('close', this.doc));
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.removeSection(sec.id);
                });
                hdr.appendChild(delBtn);
            }

            this.listEl.appendChild(hdr);
            if (!sec.collapsed) {
                for (const ticker of this.sortedList(raw)) {
                    this.listEl.appendChild(this.renderTickerRow(ticker, currentSymbol, sec.id));
                }
            }
        }
        this.dockMag.sync();
    }

    private renderTickerRow(ticker: string, currentSymbol: string, sectionId: string): HTMLElement {
        const row = this.doc.createElement('div');
        row.className = 'vela-wl-row';
        row.dataset.ticker = ticker;
        row.dataset.sectionId = sectionId;
        const isActive = ticker.toUpperCase() === currentSymbol;
        if (isActive) row.dataset.active = '1';
        row.draggable = true;

        row.addEventListener('dragstart', (e) => {
            this.dragItem = { kind: 'ticker', ticker, sectionId };
            row.dataset.dragging = '1';
            if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', `ticker:${ticker}`);
            }
        });
        row.addEventListener('dragend', () => {
            this.dragItem = null;
            this.clearDropIndicators();
        });
        row.addEventListener('dragover', (e) => {
            if (!this.dragItem || this.dragItem.kind !== 'ticker') return;
            if (this.dragItem.ticker === ticker && this.dragItem.sectionId === sectionId) return;
            e.preventDefault();
            row.dataset.dropPos = this.dropPosition(row, e.clientY);
        });
        row.addEventListener('dragleave', (e) => {
            const related = e.relatedTarget as Node | null;
            if (related && row.contains(related)) return;
            delete row.dataset.dropPos;
        });
        row.addEventListener('drop', (e) => {
            if (!this.dragItem || this.dragItem.kind !== 'ticker') return;
            e.preventDefault();
            const drag = this.dragItem;
            const pos = this.dropPosition(row, e.clientY);
            this.dragItem = null;
            this.clearDropIndicators();
            if (sectionId === '__favorites__' || drag.sectionId === '__favorites__') {
                this.reorderFavorite(drag.ticker, ticker, pos);
            } else {
                this.moveTicker(drag.ticker, drag.sectionId, sectionId, ticker, pos);
            }
        });

        const symCell = this.doc.createElement('div');
        symCell.className = 'vela-wl-symcell';

        const grip = this.doc.createElement('span');
        grip.className = 'vela-wl-grip';
        grip.appendChild(iconEl('wl-grip', this.doc));

        // Star button
        const star = this.doc.createElement('button');
        star.type = 'button';
        star.className = 'vela-wl-star';
        const isFav = this.favorites.has(ticker);
        star.dataset.fav = isFav ? '1' : '0';
        star.title = this.t(TEXT.favorite);
        star.setAttribute('aria-label', `${this.t(TEXT.favorite)} ${ticker}`);
        star.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        star.appendChild(iconEl(isFav ? 'star-filled' : 'star-outline', this.doc));
        star.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleFavorite(ticker);
        });

        // Symbol badge icon
        const iconUrl = this.chart?.data.symbolIcon(ticker);
        const badge = tickerIconEl(this.doc, baseOf({ ticker }), ticker, 'vela-wl-icon', iconUrl);

        // Ticker info
        const info = this.doc.createElement('div');
        info.className = 'vela-wl-info';
        const tickerEl = this.doc.createElement('div');
        tickerEl.className = 'vela-wl-ticker';
        tickerEl.textContent = ticker;
        const descEl = this.doc.createElement('div');
        descEl.className = 'vela-wl-desc';
        const sym = this.allSymbols.find((s) => s.ticker.toUpperCase() === ticker.toUpperCase());
        descEl.textContent = sym?.description ?? '';
        info.append(tickerEl, descEl);
        symCell.append(grip, star, badge, info);

        // Price, 24H Vol & 24H % heatmap cells side-by-side
        const q = this.quotes.get(ticker);
        const priceEl = this.doc.createElement('div');
        priceEl.className = 'vela-wl-price';
        if (isActive) priceEl.dataset.pill = '1';
        priceEl.textContent = q ? formatPrice(q.price) : '—';

        const volEl = this.doc.createElement('div');
        volEl.className = 'vela-wl-vol';
        if (q && q.volumeUsd > 0) {
            volEl.textContent = formatVolume(q.volumeUsd);
            volEl.dataset.heat = String(volumeHeat(q.volumeUsd));
        } else {
            volEl.textContent = '—';
        }

        const changeEl = this.doc.createElement('div');
        changeEl.className = 'vela-wl-change';
        if (q) {
            const dir = q.change > 0 ? 'up' : q.change < 0 ? 'down' : 'flat';
            changeEl.dataset.dir = dir;
            changeEl.dataset.heat = String(changeHeat(q.changePct));
            const sign = q.change > 0 ? '+' : '';
            changeEl.textContent = `${sign}${q.changePct.toFixed(2)}%`;
        } else {
            changeEl.dataset.dir = 'flat';
            changeEl.textContent = '—';
        }

        // Remove button
        const removeBtn = this.doc.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'vela-wl-remove';
        removeBtn.title = this.t(TEXT.remove);
        removeBtn.setAttribute('aria-label', `${this.t(TEXT.remove)} ${ticker}`);
        removeBtn.appendChild(iconEl('close', this.doc));
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.removeTicker(ticker);
        });

        row.append(symCell, priceEl, volEl, changeEl, removeBtn);
        row.addEventListener('click', () => this.switchSymbol(ticker));
        return row;
    }

    private async fetchQuotes(): Promise<void> {
        if (!this.chart) return;
        await this.chart.data.ready();
        if (!this.chart) return;
        for (const ticker of this.tickers) void this.fetchQuoteSingle(ticker);
    }

    private async fetchQuoteSingle(ticker: string): Promise<void> {
        if (!this.chart) return;
        try {
            const chart = this.chart;
            let bars: readonly { open: number; close: number; volume?: number }[] = [];
            const resolved = chart.data.resolve(ticker);
            if (resolved) {
                const provider = chart.data.providerInstance(resolved.provider);
                if (!provider) return;
                bars = await provider.getBars(resolved.ticker, 'D', { limit: 2 });
            } else if (!ticker.includes(':')) {
                for (const info of chart.data.providers()) {
                    const provider = chart.data.providerInstance(info.name);
                    if (!provider) continue;
                    try {
                        const candidate = await provider.getBars(ticker, 'D', { limit: 2 });
                        if (candidate.length > 0) {
                            bars = candidate;
                            break;
                        }
                    } catch {
                        // Try the next registered provider.
                    }
                }
            }
            if (bars.length === 0) return;
            const latest = bars[bars.length - 1]!;
            const prevClose = bars.length >= 2 ? bars[bars.length - 2]!.close : latest.open;
            const change = latest.close - prevClose;
            const changePct = prevClose !== 0 ? (change / prevClose) * 100 : 0;
            const volumeUsd = Math.max(0, (latest.volume ?? 0) * latest.close);
            this.quotes.set(ticker, { price: latest.close, prevClose, change, changePct, volumeUsd });
            this.render();
        } catch {
            // Provider may not serve this ticker at this resolution — degrade silently.
        }
    }

    private startPolling(): void {
        this.stopPolling();
        this.pollTimer = setInterval(() => void this.fetchQuotes(), 10_000);
    }

    private stopPolling(): void {
        if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
    }

    private saveState(): void {
        this.saving = true;
        try {
            writeWatchlistStore(
                {
                    sections: this.sections,
                    favorites: [...this.favorites],
                    activeSectionId: this.activeSectionId,
                },
                this.doc,
            );
        } finally {
            this.saving = false;
        }
    }

    private loadState(): void {
        try {
            const raw = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
                ? localStorage.getItem(WATCHLIST_STORAGE_KEY)
                : null;
            if (!raw) {
                const legacy = readLegacyFavorites();
                if (legacy.length > 0) this.favorites = new Set(legacy);
                return;
            }
            const state = readWatchlistStore();
            this.sections = state.sections;
            this.activeSectionId = state.activeSectionId;
            this.favorites = new Set(state.favorites);
        } catch { /* noop */ }
    }
}

function formatPrice(n: number): string {
    if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (n >= 1) return n.toFixed(4);
    return n.toPrecision(4);
}

function formatVolume(usd: number): string {
    if (usd >= 1e9) return `$${(usd / 1e9).toFixed(2)}b`;
    if (usd >= 1e6) return `$${usd >= 1e8 ? (usd / 1e6).toFixed(0) : (usd / 1e6).toFixed(1)}m`;
    if (usd >= 1e3) return `$${(usd / 1e3).toFixed(1)}k`;
    return `$${usd.toFixed(0)}`;
}

function volumeHeat(usd: number): number {
    if (usd >= 3e9) return 4;
    if (usd >= 5e8) return 3;
    if (usd >= 8e7) return 2;
    return 1;
}

function changeHeat(pct: number): number {
    const abs = Math.abs(pct);
    if (abs >= 5) return 4;
    if (abs >= 2) return 3;
    return 2;
}

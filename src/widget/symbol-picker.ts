// Symbol picker — command-palette search dialog over the providers' eager symbol
// indexes (`chart.data.symbols()`): top search bar with active ticker pill, asset-class
// pill strip, left Browse & Exchanges rail, center Assets list with sparklines, and right
// venue detail pane.
import type { SymbolDescriptor } from '../core/ports/DataProvider';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageDescriptor, Translator } from '../core/i18n/types';
import { Dialog } from '@luxalgo/vela-ui/dialog';
import { createTabs, type TabsHandle } from '@luxalgo/vela-ui/tabs';
import { injectChromeStyles } from '../ui/chromeStyles';
import { attachDockMagnify, type DockMagnifyHandle } from '../ui/dockMagnify';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { parseSymbol } from '../data/ProviderRegistry';
import { tickerIconEl, baseOf } from './symbol-icon';
import { symbolRanking } from './contributions';
import { isGroupRow, groupKeyOf, groupMembers, defaultMemberOf } from '../data/symbol-groups';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';
import {
    listWatchlistFavoriteTickers,
    listWatchlistTickers,
    setWatchlistFavorite,
    toggleWatchlistTicker,
    WATCHLIST_CHANGE_EVENT,
} from './watchlist';

if (!iconMarkup('sp-check')) {
    registerIcon('sp-check', svg16('<path d="M3.2 8.4 6.5 11.7 13 4.8"/>'));
}

function readFavoriteSet(): Set<string> {
    return new Set(listWatchlistFavoriteTickers());
}

/** First occurrence wins, keyed by venue+ticker — a ranking hook may inject an entry
 *  that also exists later in the pool; the injected one keeps position AND data. */
function dedupeSymbols(list: readonly SymbolDescriptor[]): SymbolDescriptor[] {
    const seen = new Set<string>();
    const out: SymbolDescriptor[] = [];
    for (const s of list) {
        const key = `${(s.prefix ?? s.provider ?? '').toLowerCase()}:${s.ticker.toUpperCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(s);
    }
    return out;
}

/**
 * Fold GROUPED listings (futures roots): walking top-down, drop a MEMBER row whose
 * group's own row already appeared ABOVE it — the group stands for its members, which
 * stay reachable through its expander. A member that matched WITHOUT its group (the
 * query hit `ES2` but not `ES`) keeps its own row: it matched more specifically than
 * the fold. Order-respecting on purpose — decisions for a row never depend on rows
 * BELOW it, so growing the list (infinite scroll) appends without reshuffling.
 * Pure — unit-tested.
 */
export function foldGroups(list: readonly SymbolDescriptor[]): SymbolDescriptor[] {
    const groupsAbove = new Set<string>();
    const out: SymbolDescriptor[] = [];
    for (const s of list) {
        if (isGroupRow(s)) {
            groupsAbove.add(groupKeyOf(s));
            out.push(s);
        } else if (s.group == null || !groupsAbove.has(groupKeyOf(s))) out.push(s);
    }
    return out;
}

/** The pinned head of the empty-query list (majors first, like the reference picker). */
export const TOP_TICKERS = [
    'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'SUIUSDT', 'PEPEUSDT', 'NEARUSDT',
    'BTC-USD', 'ETH-USD', 'SOL-USD',
    'AAPL', 'TSLA', 'NVDA', 'MSFT', 'AMZN', 'GOOGL', 'META', 'SPY', 'QQQ',
    'EURUSD', 'GBPUSD', 'USDJPY', 'GOLD',
];

/** Deterministic avatar hue from a ticker (self-contained — no external icon service). */
export function avatarColor(ticker: string): string {
    let h = 0;
    for (let i = 0; i < ticker.length; i++) h = (h * 31 + ticker.charCodeAt(i)) % 360;
    return `hsl(${h}, 42%, 38%)`;
}

/**
 * Split a query into an optional venue SCOPE and a search TERM. A leading token — before a `:`
 * or a space — naming a venue present in the list (exactly, or as a unique prefix) scopes the
 * search to it: `binance:BTC`, `binance BTC` and `bina BTC` all read as Binance's BTC…; a token
 * that is no venue (`BTC USD`) leaves the whole query as the term.
 */
function parseQuery(raw: string, venues: readonly string[]): { scope: string | null; term: string } {
    const m = raw.match(/^\s*([^\s:]+)\s*[:\s]\s*(.*)$/);
    if (m) {
        const tok = m[1]!.toLowerCase();
        const scope = venues.includes(tok) ? tok : onlyOne(venues.filter((v) => v.startsWith(tok)));
        if (scope) return { scope, term: m[2]!.trim() };
    }
    return { scope: null, term: raw.trim() };
}

function onlyOne<T>(matches: readonly T[]): T | null {
    return matches.length === 1 ? matches[0]! : null;
}

/** The row's venue label — the LISTING prefix the data declares, else the provider name. */
const venueOf = (s: SymbolDescriptor): string | undefined => s.prefix ?? s.provider;

export function filterSymbols(list: readonly SymbolDescriptor[], query: string, limit = 100, top: readonly string[] | false = TOP_TICKERS): SymbolDescriptor[] {
    const venues = [...new Set(list.flatMap((s) => [venueOf(s)?.toLowerCase(), s.provider?.toLowerCase()]).filter((p): p is string => !!p))];
    const { scope, term } = parseQuery(query, venues);
    const pool = scope ? list.filter((s) => venueOf(s)?.toLowerCase() === scope || s.provider?.toLowerCase() === scope) : list;
    const q = term.toUpperCase();
    if (!q) {
        if (scope) return [...pool].sort((a, b) => a.ticker.localeCompare(b.ticker)).slice(0, limit);
        if (top === false) return pool.slice(0, limit);
        const byTicker = new Map(pool.map((s) => [s.ticker.toUpperCase(), s]));
        const pinned = top.map((tk) => byTicker.get(tk)).filter((s): s is SymbolDescriptor => s !== undefined);
        const rest = pool.filter((s) => !top.includes(s.ticker.toUpperCase()));
        return [...pinned, ...rest].slice(0, limit);
    }
    const qLower = term.toLowerCase();
    const prefix: SymbolDescriptor[] = [];
    const substr: SymbolDescriptor[] = [];
    const desc: SymbolDescriptor[] = [];
    const venue: SymbolDescriptor[] = [];
    for (const s of pool) {
        const tk = s.ticker.toUpperCase();
        if (tk.startsWith(q)) prefix.push(s);
        else if (tk.includes(q)) substr.push(s);
        else if ((s.description ?? '').toUpperCase().includes(q)) desc.push(s);
        else if (!scope && (venueOf(s)?.toLowerCase().includes(qLower) || s.provider?.toLowerCase().includes(qLower))) venue.push(s);
        if (prefix.length >= limit) break;
    }
    return [...prefix, ...substr, ...desc, ...venue].slice(0, limit);
}

/** Deterministic mini sparkline SVG path from ticker seed so asset rows carry clean chart lines without external requests. */
function sparklineSvg(doc: Document, seed: string): { el: SVGSVGElement; positive: boolean } {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    const pts: number[] = [];
    let y = 11;
    for (let i = 0; i < 14; i++) {
        h ^= h << 13;
        h ^= h >>> 17;
        h ^= h << 5;
        const delta = ((h >>> 0) % 9) - 4;
        y = Math.max(2, Math.min(20, y + delta));
        pts.push(y);
    }
    const positive = pts[pts.length - 1]! <= pts[0]!;
    const step = 64 / (pts.length - 1);
    const d = pts.map((py, idx) => `${idx === 0 ? 'M' : 'L'}${(idx * step).toFixed(1)} ${py.toFixed(1)}`).join(' ');
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 64 22');
    svg.setAttribute('class', 'vela-sp-spark');
    svg.dataset.dir = positive ? 'up' : 'down';
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.45');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    return { el: svg, positive };
}

const STYLE_ID = 'vela-widget-symbolpicker';
const CSS = css`@layer vela.chrome {

.vela-sp-dialog[data-slot='dialog-content'] {
    width: min(94vw, 900px);
    max-width: min(94vw, 900px);
    max-height: min(84vh, 660px);
    background: transparent;
    border: none;
    box-shadow: none;
    border-radius: 0;
    overflow: visible;
}
.vela-sp-dialog [data-slot='dialog-header'] {
    display: none;
}
.vela-sp-dialog [data-slot='dialog-body'][data-flush] {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 0;
    background: transparent;
    overflow: visible;
}
[data-layout='mobile'] .vela-sp-dialog[data-slot='dialog-content'] {
    width: 100%;
    max-width: 100%;
    max-height: 100%;
    background: ${t.bg};
}
[data-layout='mobile'] .vela-sp-dialog [data-slot='dialog-body'][data-flush] {
    gap: 8px;
    padding: 8px;
    overflow: hidden;
}
.vela-sp-head {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px 10px;
    border: 1px solid ${t.border.strong};
    border-radius: ${t.radius.lg};
    background: color-mix(in srgb, ${t.surface} 88%, ${t.surface.elev});
    backdrop-filter: blur(22px) saturate(1.25);
    box-shadow: ${t.shadow.dialog};
}
.vela-sp-body-card {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid ${t.border.strong};
    border-radius: ${t.radius.lg};
    background: color-mix(in srgb, ${t.surface} 92%, ${t.surface.elev});
    backdrop-filter: blur(22px) saturate(1.2);
    box-shadow: ${t.shadow.dialog};
}
.vela-sp-searchrow {
    display: flex;
    align-items: center;
    gap: 9px;
    height: 44px;
    padding: 0 10px 0 14px;
    background: ${t.surface.sunken};
    border: 1px solid ${t.border};
    border-radius: ${t.radius.md};
    transition:
        border-color ${t.dur.fast} ${t.ease},
        background ${t.dur.fast} ${t.ease};
}
.vela-sp-searchrow:focus-within {
    border-color: ${t.accent};
    outline: 2px solid color-mix(in srgb, ${t.accent} 24%, transparent);
}
.vela-sp-searchrow .vela-icon { color: ${t.fg.muted}; flex: none; transition: color ${t.dur.fast} ${t.ease}; }
.vela-sp-searchrow:focus-within > .vela-icon { color: ${t.accent}; }
.vela-sp-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 6px 0 8px;
    border-radius: ${t.radius.md};
    background: ${t.surface.elev};
    border: 1px solid ${t.border.soft};
    color: ${t.fg.bright};
    font-size: 12px;
    font-weight: 600;
    flex: none;
}
.vela-sp-chip[hidden] { display: none; }
.vela-sp-chip-av {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 9px;
    font-weight: 700;
    color: ${t.fg.onFill};
}
.vela-sp-chip-clear {
    all: unset;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-sp-chip-clear:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-sp-chip-clear svg { width: 10px; height: 10px; }
.vela-sp-input {
    flex: 1 1 auto;
    min-width: 0;
    background: transparent;
    color: ${t.fg.bright};
    border: none;
    font-size: 14px;
    outline: none;
    text-transform: uppercase;
}
.vela-sp-input::placeholder { text-transform: none; color: ${t.fg.muted}; }
.vela-sp-kbd {
    flex: none;
    display: inline-flex;
    align-items: center;
    padding: 2px 6px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.border.soft};
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 600;
}
.vela-sp-close {
    all: unset;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
    flex: none;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-sp-close:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-sp-tabs-wrap {
    display: flex;
    justify-content: center;
}
.vela-sp-tabs {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 5px 8px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
    overflow-x: auto;
    max-width: 100%;
    scrollbar-width: none;
}
.vela-sp-tabs::-webkit-scrollbar { display: none; }
.vela-sp-tabs [data-slot='tabs-list'] {
    gap: 3px;
    background: transparent;
    padding: 0;
}
.vela-sp-tabs [data-slot='tabs-trigger'] {
    height: 28px;
    padding: 0 11px;
    border-radius: ${t.radius.sm};
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
}
.vela-sp-tabs [data-slot='tabs-trigger'][data-dock-mag='1'] { transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}; }
.vela-sp-tabs [data-slot='tabs-trigger'][data-selected] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
}
.vela-sp-workspace {
    display: flex;
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
}
.vela-sp-rail {
    width: 172px;
    flex: none;
    border-inline-end: 1px solid ${t.border.soft};
    padding: 10px 8px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
    background: ${t.surface.sunken};
}
.vela-sp-rail-sec { display: flex; flex-direction: column; gap: 2px; }
.vela-sp-rail-hdr {
    padding: 0 8px 4px;
    font-size: 11px;
    font-weight: 600;
    color: ${t.fg.muted};
}
.vela-sp-rail-btn {
    all: unset;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    height: 30px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    color: ${t.fg};
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-sp-rail-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-sp-rail-btn[data-active='1'] {
    background: color-mix(in srgb, ${t.accent} 16%, ${t.surface.elev});
    color: ${t.fg.bright};
    font-weight: 600;
}
.vela-sp-rail-btn-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vela-sp-rail-check { color: ${t.accent}; flex: none; }
.vela-sp-rail-check svg { width: 12px; height: 12px; }

.vela-sp-center {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    min-height: 0;
}
.vela-sp-colhdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px 6px;
    font-size: 13px;
    font-weight: 600;
    color: ${t.fg.bright};
    flex: none;
}
.vela-sp-favfilter {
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
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-sp-favfilter:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-sp-favfilter[data-active='1'] { color: ${t.accent}; background: ${t.hover.strong}; }
.vela-sp-favfilter svg { width: 13px; height: 13px; }
.vela-sp-list {
    flex: 1 1 auto;
    min-height: 0;
    padding: 0 8px 8px;
    max-height: 430px;
    overflow: auto;
}
.vela-sp-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: ${t.radius.md};
    cursor: pointer;
    transition:
        background ${t.dur.fast} ${t.ease},
        border-color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
    animation: vela-sp-row-in ${t.dur.med} ${t.ease} both;
    animation-delay: calc(min(var(--_i, 0), 12) * ${t.dur.fast} * 0.12);
}
@keyframes vela-sp-row-in {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
}
.vela-sp-row:hover, .vela-sp-row[data-highlighted] {
    background: color-mix(in srgb, ${t.hover.strong} 78%, transparent);
    border-color: ${t.border.soft};
}
.vela-sp-row[data-highlighted] {
    border-inline-start: 3px solid ${t.accent};
}
.vela-sp-row:active { transform: scale(0.99); }
.vela-sp-star {
    all: unset;
    box-sizing: border-box;
    width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    color: ${t.fg.faint};
    flex: none;
    cursor: pointer;
}
.vela-sp-star:hover { color: ${t.fg.bright}; }
.vela-sp-star[data-fav='1'] { color: ${t.accent}; }
.vela-sp-star svg { width: 12px; height: 12px; }
.vela-sp-wl-add {
    all: unset;
    box-sizing: border-box;
    width: 22px;
    height: 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.elev};
    color: ${t.fg.muted};
    flex: none;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-sp-wl-add:hover { background: ${t.hover}; color: ${t.fg.bright}; border-color: ${t.border.strong}; }
.vela-sp-wl-add[data-added='1'] { background: color-mix(in srgb, ${t.accent} 16%, ${t.surface.elev}); color: ${t.accent}; border-color: ${t.accent}; }
.vela-sp-wl-add svg { width: 12px; height: 12px; }
.vela-sp-avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: ${t.fg.onFill};
    font-size: ${t.fontSize.md};
    font-weight: 700;
}
.vela-sp-coin { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; }
.vela-sp-coin[data-dock-mag='1'] { position: relative; }
.vela-sp-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.vela-sp-ticker { font-weight: 700; color: ${t.fg.bright}; font-size: 13.5px; text-transform: uppercase; }
.vela-sp-desc { color: ${t.fg.muted}; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vela-sp-spark { width: 64px; height: 22px; flex: none; opacity: 0.9; }
.vela-sp-spark[data-dir='up'] { color: ${t.up}; }
.vela-sp-spark[data-dir='down'] { color: ${t.down}; }
.vela-sp-badge {
    flex: none;
    padding: 2px 9px;
    border-radius: 999px;
    background: ${t.surface.elev};
    border: 1px solid ${t.border};
    color: ${t.fg.muted};
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
}
/* Provider brand marks — fixed by the venue, deliberately outside the theme palette. */
.vela-sp-badge[data-p='binance'] { color: #f0b90b; } /* palette-exempt: venue brand mark */
.vela-sp-badge[data-p='hyperliquid'] { color: #50d2c1; } /* palette-exempt: venue brand mark */
.vela-sp-empty { padding: ${t.space[3]}; color: ${t.fg.muted}; text-align: center; }
.vela-sp-expander {
    all: unset;
    box-sizing: border-box;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: ${t.radius.sm};
    cursor: pointer;
    color: ${t.fg.muted};
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-sp-expander:hover { background: ${t.surface.elev}; color: ${t.fg}; }
.vela-sp-expander:active { transform: scale(0.92); }
.vela-sp-row[data-member] { padding-inline-start: 34px; }

.vela-sp-detail {
    width: 256px;
    flex: none;
    border-inline-start: 1px solid ${t.border.soft};
    padding: 12px 12px 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
    background: ${t.surface.sunken};
}
.vela-sp-detail-hdr {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.vela-sp-detail-title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
}
.vela-sp-detail-sym { font-size: 14px; font-weight: 700; color: ${t.fg.bright}; }
.vela-sp-detail-count { font-size: 11px; color: ${t.fg.muted}; }
.vela-sp-detail-sub { font-size: 11.5px; color: ${t.fg.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vela-sp-detail-sec { font-size: 11px; font-weight: 600; color: ${t.fg.muted}; margin-top: 2px; }
.vela-sp-venues { display: flex; flex-direction: column; gap: 4px; }
.vela-sp-venue-row {
    all: unset;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 7px 8px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease};
}
.vela-sp-venue-row:hover { background: ${t.hover}; }
.vela-sp-venue-meta { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; }
.vela-sp-venue-sym { font-size: 12.5px; font-weight: 600; color: ${t.fg.bright}; }
.vela-sp-venue-name { font-size: 11px; color: ${t.fg.muted}; text-transform: uppercase; }

.vela-sp-footer {
    flex: none;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 7px 14px;
    border-top: 1px solid ${t.border.soft};
    background: ${t.surface.sunken};
    color: ${t.fg.muted};
    font-size: 11px;
}
.vela-sp-hint { display: inline-flex; align-items: center; gap: 5px; }
.vela-sp-keycap {
    padding: 1px 5px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.border.soft};
    color: ${t.fg};
    font-size: 10px;
    font-weight: 600;
}

[data-layout='mobile'] .vela-sp-rail,
[data-layout='mobile'] .vela-sp-detail,
[data-layout='mobile'] .vela-sp-kbd,
[data-layout='mobile'] .vela-sp-spark,
[data-layout='mobile'] .vela-sp-footer { display: none; }
[data-layout='mobile'] .vela-sp-tabs { justify-content: flex-start; }
[data-layout='mobile'] .vela-sp-list { max-height: none; }

}`;

export interface SymbolPickerOptions {
    /** Called with the CHOSEN symbol — `EXCHANGE:`-prefixed when the row named a venue. */
    onSelect: (symbol: string) => void;
    onOpenChange?: (open: boolean) => void;
    host?: HTMLElement;
    /** Active chart symbol shown as a removable pill inside the search box. */
    activeSymbol?: () => string | undefined;
    /** The row's icon URL — routed to the descriptor's OWNING provider. */
    iconFor?: (d: SymbolDescriptor) => string | undefined;
    /** The shell's translator. Absent: English. */
    i18n?: Translator;
}

const TEXT = {
    title: msg('widget.symbolPicker.title', 'Symbol Search'),
    search: msg('widget.symbolPicker.search', 'Search markets, or filter by exchange…'),
    noMatch: msg('widget.symbolPicker.noMatch', 'No symbols match.'),
    empty: msg('widget.symbolPicker.empty', 'No symbols available yet.'),
    showContracts: msg('widget.symbolPicker.showContracts', 'Show contracts'),
    browseHeading: msg('widget.symbolPicker.browse', 'Browse'),
    exchangesHeading: msg('widget.symbolPicker.exchanges', 'Exchanges'),
    allExchanges: msg('widget.symbolPicker.allExchanges', 'All exchanges'),
    assetsHeading: msg('widget.symbolPicker.assets', 'Assets'),
    tradesHeading: msg('widget.symbolPicker.trades', 'Trades'),
    venuesCount: msg('widget.symbolPicker.venuesCount', '{count} venues'),
    shortcutHint: msg('widget.symbolPicker.shortcutHint', '⌘K from anywhere'),
    favoritesOnly: msg('widget.symbolPicker.favoritesOnly', 'Show favorites only'),
    favoriteSymbol: msg('widget.symbolPicker.favoriteSymbol', 'Toggle favorite'),
    addToWatchlist: msg('widget.symbolPicker.addToWatchlist', 'Add to watchlist'),
    removeFromWatchlist: msg('widget.symbolPicker.removeFromWatchlist', 'Remove from watchlist'),
    navHint: msg('widget.symbolPicker.navHint', 'Navigate'),
    openHint: msg('widget.symbolPicker.openHint', 'Open'),
    closeHint: msg('widget.symbolPicker.closeHint', 'Close'),
    escKey: msg('widget.symbolPicker.escKey', 'Esc'),
    clearChip: msg('widget.symbolPicker.clearChip', 'Clear symbol context'),
};

type SymbolTab = 'all' | 'stocks' | 'etfs' | 'crypto' | 'futures' | 'forex' | 'commodities';

const TABS: ReadonlyArray<{ id: SymbolTab; label: MessageDescriptor }> = [
    { id: 'all', label: msg('widget.symbolPicker.tab.all', 'All') },
    { id: 'stocks', label: msg('widget.symbolPicker.tab.stocks', 'Stocks') },
    { id: 'etfs', label: msg('widget.symbolPicker.tab.etfs', 'ETFs') },
    { id: 'crypto', label: msg('widget.symbolPicker.tab.crypto', 'Crypto') },
    { id: 'futures', label: msg('widget.symbolPicker.tab.futures', 'Futures') },
    { id: 'forex', label: msg('widget.symbolPicker.tab.forex', 'Forex') },
    { id: 'commodities', label: msg('widget.symbolPicker.tab.commodities', 'Commodities') },
];

const TAB_TYPES: Readonly<Record<Exclude<SymbolTab, 'all'>, readonly string[]>> = {
    crypto: ['crypto'],
    stocks: ['stock'],
    etfs: ['etf'],
    futures: ['futures', 'root'],
    forex: ['forex'],
    commodities: ['commodity'],
};

const PAGE = 100;

export class SymbolPicker {
    private readonly dialog: Dialog;
    private readonly doc: Document;
    private readonly input: HTMLInputElement;
    private readonly chipEl: HTMLElement;
    private readonly chipAvEl: HTMLElement;
    private readonly chipTextEl: HTMLElement;
    private readonly chipClearBtn: HTMLButtonElement;
    private readonly closeBtn: HTMLButtonElement;
    private readonly list: HTMLElement;
    private readonly browseRail: HTMLElement;
    private readonly exchangesRail: HTMLElement;
    private readonly detailEl: HTMLElement;
    private readonly favFilterBtn: HTMLButtonElement;
    private readonly kbdHintEl: HTMLElement;
    private readonly browseHeaderEl: HTMLElement;
    private readonly exchangesHeaderEl: HTMLElement;
    private readonly assetsHeaderEl: HTMLElement;
    private readonly footerEl: HTMLElement;
    private source: () => readonly SymbolDescriptor[] = () => [];
    private rows: SymbolDescriptor[] = [];
    private highlighted = 0;
    private seed = '';
    private activeTab: SymbolTab = 'all';
    private activeVenue: string | null = null;
    private favoritesOnly = false;
    private showChip = true;
    private favorites = readFavoriteSet();
    private watchlistTickers = new Set(listWatchlistTickers());
    private syncingWatchlist = false;
    private readonly onWatchlistSync: () => void;
    private tabs!: TabsHandle;
    private visible = PAGE;
    private exhausted = false;
    private readonly expanded = new Set<string>();
    private ranked: { key: string; result: SymbolDescriptor[] } | null = null;
    private ranking = false;
    private shown = false;
    private pickOverride: ((symbol: string) => void) | null = null;
    private readonly dockMag: DockMagnifyHandle;
    private readonly railDockMag: DockMagnifyHandle;
    private readonly tabsDockMag: DockMagnifyHandle;
    private readonly headDockMag: DockMagnifyHandle;

    constructor(private readonly opts: SymbolPickerOptions) {
        this.doc = (opts.host ?? document.body).ownerDocument;
        const doc = this.doc;
        injectChromeStyles(STYLE_ID, CSS, doc);

        this.chipEl = doc.createElement('span');
        this.chipEl.className = 'vela-sp-chip';
        this.chipEl.hidden = true;
        this.chipAvEl = doc.createElement('span');
        this.chipAvEl.className = 'vela-sp-chip-av';
        this.chipTextEl = doc.createElement('span');
        this.chipClearBtn = doc.createElement('button');
        this.chipClearBtn.type = 'button';
        this.chipClearBtn.className = 'vela-sp-chip-clear';
        this.chipClearBtn.setAttribute('aria-label', this.t(TEXT.clearChip));
        this.chipClearBtn.appendChild(iconEl('close', doc));
        this.chipClearBtn.addEventListener('click', () => {
            this.showChip = false;
            this.chipEl.hidden = true;
            this.input.focus();
        });
        this.chipEl.append(this.chipAvEl, this.chipTextEl, this.chipClearBtn);

        this.input = doc.createElement('input');
        this.input.className = 'vela-sp-input';
        this.input.placeholder = this.t(TEXT.search);
        this.input.setAttribute('spellcheck', 'false');

        this.kbdHintEl = doc.createElement('span');
        this.kbdHintEl.className = 'vela-sp-kbd';
        this.kbdHintEl.textContent = this.t(TEXT.shortcutHint);

        this.closeBtn = doc.createElement('button');
        this.closeBtn.type = 'button';
        this.closeBtn.className = 'vela-sp-close';
        this.closeBtn.setAttribute('aria-label', this.t(TEXT.closeHint));
        this.closeBtn.appendChild(iconEl('close', doc));
        this.closeBtn.addEventListener('click', () => this.close());

        const searchIcon = iconEl('search', doc);
        searchIcon.classList.add('vela-sp-search-icon');
        const searchRow = doc.createElement('div');
        searchRow.className = 'vela-sp-searchrow';
        searchRow.append(searchIcon, this.chipEl, this.input, this.kbdHintEl, this.closeBtn);

        this.tabs = createTabs({
            variant: 'filled',
            className: 'vela-sp-tabs',
            items: TABS.map((tab) => ({ value: tab.id, label: textOf(opts.i18n, tab.label) })),
            defaultValue: this.activeTab,
            onValueChange: (id) => this.selectTab(id as SymbolTab),
        });
        const tabsWrap = doc.createElement('div');
        tabsWrap.className = 'vela-sp-tabs-wrap';
        tabsWrap.appendChild(this.tabs.el);

        const head = doc.createElement('div');
        head.className = 'vela-sp-head';
        head.append(searchRow, tabsWrap);

        // Left Browse + Exchanges rail
        const rail = doc.createElement('div');
        rail.className = 'vela-sp-rail';
        this.browseHeaderEl = doc.createElement('div');
        this.browseHeaderEl.className = 'vela-sp-rail-hdr';
        this.browseHeaderEl.textContent = this.t(TEXT.browseHeading);
        this.browseRail = doc.createElement('div');
        this.browseRail.className = 'vela-sp-rail-sec';
        this.exchangesHeaderEl = doc.createElement('div');
        this.exchangesHeaderEl.className = 'vela-sp-rail-hdr';
        this.exchangesHeaderEl.textContent = this.t(TEXT.exchangesHeading);
        this.exchangesRail = doc.createElement('div');
        this.exchangesRail.className = 'vela-sp-rail-sec';
        rail.append(this.browseRail, this.exchangesRail);

        // Center Assets column
        const center = doc.createElement('div');
        center.className = 'vela-sp-center';
        const colHdr = doc.createElement('div');
        colHdr.className = 'vela-sp-colhdr';
        this.assetsHeaderEl = doc.createElement('span');
        this.assetsHeaderEl.textContent = this.t(TEXT.assetsHeading);
        this.favFilterBtn = doc.createElement('button');
        this.favFilterBtn.type = 'button';
        this.favFilterBtn.className = 'vela-sp-favfilter';
        this.favFilterBtn.title = this.t(TEXT.favoritesOnly);
        this.favFilterBtn.setAttribute('aria-label', this.t(TEXT.favoritesOnly));
        this.favFilterBtn.appendChild(iconEl('star', doc));
        this.favFilterBtn.addEventListener('click', () => {
            this.favoritesOnly = !this.favoritesOnly;
            this.favFilterBtn.dataset.active = this.favoritesOnly ? '1' : '0';
            this.refresh();
        });
        colHdr.append(this.assetsHeaderEl, this.favFilterBtn);

        this.list = doc.createElement('div');
        this.list.className = 'vela-sp-list';
        this.list.addEventListener('scroll', () => {
            if (this.exhausted) return;
            if (this.list.scrollTop + this.list.clientHeight < this.list.scrollHeight - 200) return;
            this.visible += PAGE;
            this.grow();
        });
        center.append(colHdr, this.list);

        // Right Venues detail pane
        this.detailEl = doc.createElement('div');
        this.detailEl.className = 'vela-sp-detail';

        const workspace = doc.createElement('div');
        workspace.className = 'vela-sp-workspace';
        workspace.append(rail, center, this.detailEl);

        this.footerEl = doc.createElement('div');
        this.footerEl.className = 'vela-sp-footer';
        this.renderFooter();

        const bodyCard = doc.createElement('div');
        bodyCard.className = 'vela-sp-body-card';
        bodyCard.append(workspace, this.footerEl);

        this.dialog = new Dialog({
            title: textOf(opts.i18n, TEXT.title),
            ...(opts.i18n ? { i18n: opts.i18n } : {}),
            host: opts.host,
            className: 'vela-sp-dialog',
            closeOnInteractOutside: true,
            flush: true,
            content: (body) => body.append(head, bodyCard),
            onOpenChange: (open) => {
                this.shown = open;
                if (open) {
                    this.showChip = true;
                    this.favorites = readFavoriteSet();
                    this.watchlistTickers = new Set(listWatchlistTickers());
                    this.relabel();
                    this.syncActiveChip();
                    this.input.value = this.seed.toUpperCase();
                    this.seed = '';
                    this.refresh();
                    setTimeout(() => {
                        this.input.focus();
                        this.input.setSelectionRange(this.input.value.length, this.input.value.length);
                    }, 0);
                } else {
                    this.input.blur();
                    this.pickOverride = null;
                }
                opts.onOpenChange?.(open);
            },
        });

        this.input.addEventListener('input', () => {
            const next = this.input.value.toUpperCase();
            if (this.input.value !== next) {
                const start = this.input.selectionStart;
                const end = this.input.selectionEnd;
                this.input.value = next;
                if (start != null && end != null) this.input.setSelectionRange(start, end);
            }
            this.refresh();
        });
        this.input.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') this.moveHighlight(1);
            else if (e.key === 'ArrowUp') this.moveHighlight(-1);
            else if (e.key === 'Enter') {
                const pick = this.rows[this.highlighted];
                if (pick) this.pick(pick);
                return;
            } else return;
            e.preventDefault();
        });
        this.list.addEventListener('click', (e) => {
            const target = e.target as HTMLElement;
            const star = target.closest<HTMLButtonElement>('.vela-sp-star');
            if (star) {
                e.stopPropagation();
                const row = star.closest<HTMLElement>('.vela-sp-row');
                const key = row?.dataset.ticker?.toUpperCase();
                if (key) this.toggleFavorite(key);
                return;
            }
            const addWl = target.closest<HTMLButtonElement>('.vela-sp-wl-add');
            if (addWl) {
                e.stopPropagation();
                const row = addWl.closest<HTMLElement>('.vela-sp-row');
                const key = row?.dataset.ticker?.toUpperCase();
                if (key) this.toggleWatchlist(key);
                return;
            }
            const row = target.closest<HTMLElement>('.vela-sp-row');
            if (!row) return;
            const s = this.rows[Number(row.dataset.i)];
            if (!s) return;
            if (target.closest('.vela-sp-expander')) this.toggleExpand(s);
            else this.pick(s);
        });
        this.list.addEventListener('pointermove', (e) => {
            const row = (e.target as HTMLElement).closest<HTMLElement>('.vela-sp-row');
            if (!row) return;
            const idx = Number(row.dataset.i);
            if (!Number.isFinite(idx) || idx === this.highlighted) return;
            this.highlighted = idx;
            this.renderHighlight(false);
        });
        this.onWatchlistSync = () => {
            if (this.syncingWatchlist) return;
            this.favorites = readFavoriteSet();
            this.watchlistTickers = new Set(listWatchlistTickers());
            if (this.shown) this.refresh();
        };
        this.doc.defaultView?.addEventListener(WATCHLIST_CHANGE_EVENT, this.onWatchlistSync);
        this.dockMag = attachDockMagnify(this.list, {
            axis: 'y',
            items: () => [...this.list.querySelectorAll<HTMLElement>('.vela-sp-row')],
            targetOf: (row) => row.querySelector<HTMLElement>('.vela-sp-coin') ?? row.querySelector<HTMLElement>('.vela-sp-main') ?? row,
            intensity: 0.65,
            origin: 'left center',
            nudgePx: 6,
            nudgeAxis: 'x',
        });
        this.railDockMag = attachDockMagnify(rail, {
            axis: 'y',
            items: () => [...rail.querySelectorAll<HTMLElement>('.vela-sp-rail-btn')],
            targetOf: (btn) => btn.querySelector<HTMLElement>('.vela-sp-rail-btn-label') ?? btn,
            intensity: 0.65,
            origin: 'left center',
            nudgePx: 5,
            nudgeAxis: 'x',
        });
        this.tabsDockMag = attachDockMagnify(tabsWrap, {
            axis: 'x',
            items: () => [...tabsWrap.querySelectorAll<HTMLElement>("[data-slot='tabs-trigger']")],
            intensity: 0.56,
            origin: 'center center',
            nudgePx: 0,
        });
        this.headDockMag = attachDockMagnify(searchRow, {
            axis: 'x',
            items: () =>
                [...searchRow.querySelectorAll<HTMLElement>('.vela-sp-search-icon, .vela-sp-chip, .vela-sp-close')].filter(
                    (el) => !el.hidden && !el.closest('[hidden]'),
                ),
            intensity: 0.72,
            origin: 'center center',
            nudgePx: 0,
        });
    }

    /** Wire where symbols come from (re-called on every widget rebuild). */
    setSource(source: () => readonly SymbolDescriptor[]): void {
        this.source = source;
    }

    open(initialQuery = '', opts?: { onSelect?: (symbol: string) => void }): void {
        this.seed = initialQuery;
        this.pickOverride = opts?.onSelect ?? null;
        this.dialog.show();
    }

    get isPicking(): boolean {
        return this.pickOverride !== null;
    }

    get isOpen(): boolean {
        return this.dialog.open;
    }

    type(text: string): void {
        if (!this.isOpen) {
            this.open(text);
            return;
        }
        this.input.value = (this.input.value + text).toUpperCase();
        this.refresh();
    }

    close(): void {
        this.dialog.hide();
    }

    destroy(): void {
        this.dockMag.destroy();
        this.railDockMag.destroy();
        this.tabsDockMag.destroy();
        this.headDockMag.destroy();
        this.doc.defaultView?.removeEventListener(WATCHLIST_CHANGE_EVENT, this.onWatchlistSync);
        this.dialog.destroy();
    }

    private t(desc: MessageDescriptor, values?: MessageArgs): string {
        return textOf(this.opts.i18n, desc, values);
    }

    private syncActiveChip(): void {
        const raw = this.opts.activeSymbol?.()?.trim();
        if (!raw || !this.showChip) {
            this.chipEl.hidden = true;
            return;
        }
        const parsed = parseSymbol(raw);
        const ticker = (parsed.ticker || raw).toUpperCase();
        this.chipEl.hidden = false;
        this.chipAvEl.textContent = ticker.slice(0, 1) || '?';
        this.chipAvEl.style.background = avatarColor(ticker);
        this.chipTextEl.textContent = ticker;
    }

    private selectTab(tab: SymbolTab): void {
        if (this.activeTab === tab) return;
        this.activeTab = tab;
        this.tabs.setValue(tab);
        this.refresh();
    }

    private toggleFavorite(tickerKey: string): void {
        const nextFav = !this.favorites.has(tickerKey);
        this.syncingWatchlist = true;
        try {
            setWatchlistFavorite(tickerKey, nextFav, this.doc);
            this.favorites = readFavoriteSet();
        } finally {
            this.syncingWatchlist = false;
        }
        this.refresh();
    }

    private toggleWatchlist(tickerKey: string): void {
        this.syncingWatchlist = true;
        try {
            toggleWatchlistTicker(tickerKey, this.doc);
            this.watchlistTickers = new Set(listWatchlistTickers());
        } finally {
            this.syncingWatchlist = false;
        }
        this.refresh();
    }

    private pick(s: SymbolDescriptor): void {
        const target = isGroupRow(s) ? (defaultMemberOf(this.pool(), s) ?? s) : s;
        const handler = this.pickOverride ?? this.opts.onSelect;
        this.pickOverride = null;
        this.select(target.ticker, target.prefix ?? target.provider, handler);
    }

    private toggleExpand(s: SymbolDescriptor): void {
        const key = groupKeyOf(s);
        if (!this.expanded.delete(key)) this.expanded.add(key);
        const scrollTop = this.list.scrollTop;
        const focus = this.rows[this.highlighted];
        this.rows = this.computeRows();
        this.list.replaceChildren();
        this.rows.forEach((r, i) => this.list.appendChild(this.rowEl(r, i)));
        const at = focus ? this.rows.indexOf(focus) : -1;
        this.highlighted = at >= 0 ? at : Math.min(this.highlighted, Math.max(0, this.rows.length - 1));
        this.renderHighlight();
        this.list.scrollTop = scrollTop;
    }

    private select(ticker: string, venue: string | undefined, onSelect: (symbol: string) => void): void {
        this.close();
        onSelect(venue ? `${venue}:${ticker}` : ticker);
    }

    private moveHighlight(delta: number): void {
        if (!this.rows.length) return;
        this.highlighted = Math.min(this.rows.length - 1, Math.max(0, this.highlighted + delta));
        this.renderHighlight();
    }

    private renderHighlight(scroll = true): void {
        [...this.list.children].forEach((el, i) => {
            if (i === this.highlighted) {
                (el as HTMLElement).dataset.highlighted = '1';
                if (scroll) (el as HTMLElement).scrollIntoView?.({ block: 'nearest' });
            } else delete (el as HTMLElement).dataset.highlighted;
        });
        this.renderDetailPane();
    }

    private renderFooter(): void {
        this.footerEl.replaceChildren();
        const addHint = (key: string, label: MessageDescriptor): void => {
            const span = this.doc.createElement('span');
            span.className = 'vela-sp-hint';
            const kbd = this.doc.createElement('span');
            kbd.className = 'vela-sp-keycap';
            kbd.textContent = key;
            const txt = this.doc.createElement('span');
            txt.textContent = this.t(label);
            span.append(kbd, txt);
            this.footerEl.appendChild(span);
        };
        addHint('↑↓', TEXT.navHint);
        addHint('↵', TEXT.openHint);
        addHint(this.t(TEXT.escKey), TEXT.closeHint);
    }

    private renderRails(): void {
        this.browseRail.replaceChildren(this.browseHeaderEl);
        for (const tab of TABS) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-sp-rail-btn';
            btn.dataset.browseTab = tab.id;
            btn.dataset.active = this.activeTab === tab.id ? '1' : '0';
            const lbl = this.doc.createElement('span');
            lbl.className = 'vela-sp-rail-btn-label';
            lbl.textContent = this.t(tab.label);
            btn.appendChild(lbl);
            if (this.activeTab === tab.id) {
                const chk = this.doc.createElement('span');
                chk.className = 'vela-sp-rail-check';
                chk.appendChild(iconEl('check', this.doc));
                btn.appendChild(chk);
            }
            btn.addEventListener('click', () => this.selectTab(tab.id));
            this.browseRail.appendChild(btn);
        }

        const venues = [...new Set(this.pool().map((s) => (venueOf(s) ?? '').toUpperCase()).filter(Boolean))].sort();
        this.exchangesRail.replaceChildren(this.exchangesHeaderEl);
        const addVenueBtn = (venue: string | null, label: string): void => {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-sp-rail-btn';
            btn.dataset.venueFilter = venue ?? 'all';
            btn.dataset.active = this.activeVenue === venue ? '1' : '0';
            const lbl = this.doc.createElement('span');
            lbl.className = 'vela-sp-rail-btn-label';
            lbl.textContent = label;
            btn.appendChild(lbl);
            if (this.activeVenue === venue) {
                const chk = this.doc.createElement('span');
                chk.className = 'vela-sp-rail-check';
                chk.appendChild(iconEl('check', this.doc));
                btn.appendChild(chk);
            }
            btn.addEventListener('click', () => {
                this.activeVenue = this.activeVenue === venue ? null : venue;
                this.refresh();
            });
            this.exchangesRail.appendChild(btn);
        };
        addVenueBtn(null, this.t(TEXT.allExchanges));
        for (const v of venues.slice(0, 12)) addVenueBtn(v, v);
        this.railDockMag.sync();
    }

    private renderDetailPane(): void {
        this.detailEl.replaceChildren();
        const current = this.rows[this.highlighted];
        if (!current) return;
        const tickerUpper = current.ticker.toUpperCase();
        const venues = this.pool().filter((s) => s.ticker.toUpperCase() === tickerUpper);
        const list = venues.length ? venues : [current];

        const hdr = this.doc.createElement('div');
        hdr.className = 'vela-sp-detail-hdr';
        const titleRow = this.doc.createElement('div');
        titleRow.className = 'vela-sp-detail-title';
        const symEl = this.doc.createElement('span');
        symEl.className = 'vela-sp-detail-sym';
        symEl.textContent = current.ticker;
        const countEl = this.doc.createElement('span');
        countEl.className = 'vela-sp-detail-count';
        countEl.textContent = this.t(TEXT.venuesCount, { count: list.length });
        titleRow.append(symEl, countEl);

        const sub = this.doc.createElement('div');
        sub.className = 'vela-sp-detail-sub';
        sub.textContent = current.description ?? (current.type ?? '');
        hdr.append(titleRow, sub);

        const sec = this.doc.createElement('div');
        sec.className = 'vela-sp-detail-sec';
        sec.textContent = this.t(TEXT.tradesHeading);

        const venueList = this.doc.createElement('div');
        venueList.className = 'vela-sp-venues';
        for (const item of list.slice(0, 10)) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-sp-venue-row';
            const av = tickerIconEl(this.doc, baseOf(item), item.ticker, 'vela-sp-avatar', this.opts.iconFor?.(item));
            const meta = this.doc.createElement('span');
            meta.className = 'vela-sp-venue-meta';
            const vSym = this.doc.createElement('span');
            vSym.className = 'vela-sp-venue-sym';
            vSym.textContent = item.ticker;
            const vName = this.doc.createElement('span');
            vName.className = 'vela-sp-venue-name';
            vName.textContent = venueOf(item) ?? item.type ?? 'SPOT';
            meta.append(vSym, vName);
            btn.append(av, meta);
            btn.addEventListener('click', () => this.pick(item));
            venueList.appendChild(btn);
        }

        this.detailEl.append(hdr, sec, venueList);
    }

    private pool(): readonly SymbolDescriptor[] {
        const raw = this.source();
        const hook = symbolRanking();
        if (!hook) return raw;
        const key = `${raw.length}:${raw[0]?.ticker ?? ''}:${raw[raw.length - 1]?.ticker ?? ''}`;
        if (this.ranked?.key !== key && !this.ranking) {
            this.ranking = true;
            Promise.resolve([...raw])
                .then((copy) => hook(copy))
                .then((out) => {
                    this.ranked = { key, result: dedupeSymbols(out) };
                })
                .catch((err) => {
                    console.warn('[vela] symbol ranking failed — pool order kept:', err);
                    this.ranked = { key, result: [...raw] };
                })
                .finally(() => {
                    this.ranking = false;
                    if (this.shown) this.refresh();
                });
        }
        return this.ranked?.result ?? raw;
    }

    /** The dialog's fixed text in the shell's language, re-read on every open. */
    relabel(): void {
        const i18n = this.opts.i18n;
        this.dialog.titleEl.textContent = textOf(i18n, TEXT.title);
        this.dialog.setI18n(i18n ?? null);
        this.input.placeholder = textOf(i18n, TEXT.search);
        this.tabs.setItems(TABS.map((tab) => ({ value: tab.id, label: textOf(i18n, tab.label) })));
        this.browseHeaderEl.textContent = this.t(TEXT.browseHeading);
        this.exchangesHeaderEl.textContent = this.t(TEXT.exchangesHeading);
        this.assetsHeaderEl.textContent = this.t(TEXT.assetsHeading);
        this.kbdHintEl.textContent = this.t(TEXT.shortcutHint);
        this.favFilterBtn.title = this.t(TEXT.favoritesOnly);
        this.favFilterBtn.setAttribute('aria-label', this.t(TEXT.favoritesOnly));
        this.chipClearBtn.setAttribute('aria-label', this.t(TEXT.clearChip));
        this.closeBtn.setAttribute('aria-label', this.t(TEXT.closeHint));
        this.renderFooter();
        this.tabsDockMag.sync();
        this.headDockMag.sync();
    }

    private computeRows(): SymbolDescriptor[] {
        const all = this.pool();
        const tab = this.activeTab;
        let pool = tab === 'all' ? all : all.filter((s) => TAB_TYPES[tab].includes((s.type ?? '').toLowerCase()) || (tab === 'crypto' && (s.type ?? '').toLowerCase() === 'futures'));
        if (this.activeVenue) {
            const v = this.activeVenue.toLowerCase();
            pool = pool.filter((s) => (venueOf(s) ?? '').toLowerCase() === v);
        }
        if (this.favoritesOnly) {
            pool = pool.filter((s) => this.favorites.has(s.ticker.toUpperCase()));
        }
        const filtered = filterSymbols(pool, this.input.value, this.visible, symbolRanking() ? false : TOP_TICKERS);
        this.exhausted = filtered.length < this.visible;
        const folded = foldGroups(filtered);
        if (!this.expanded.size) return folded;
        const keyOf = (s: SymbolDescriptor): string => `${(s.prefix ?? s.provider ?? '').toLowerCase()}:${s.ticker.toUpperCase()}`;
        const present = new Set(folded.map(keyOf));
        const out: SymbolDescriptor[] = [];
        for (const s of folded) {
            out.push(s);
            if (!isGroupRow(s) || !this.expanded.has(groupKeyOf(s))) continue;
            for (const m of groupMembers(all, s)) {
                if (present.has(keyOf(m))) continue;
                present.add(keyOf(m));
                out.push(m);
            }
        }
        return out;
    }

    private refresh(): void {
        const doc = this.list.ownerDocument;
        this.visible = PAGE;
        this.rows = this.computeRows();
        this.highlighted = 0;
        this.renderRails();
        this.list.replaceChildren();
        if (!this.rows.length) {
            const empty = doc.createElement('div');
            empty.className = 'vela-sp-empty';
            empty.textContent = textOf(this.opts.i18n, this.input.value ? TEXT.noMatch : TEXT.empty);
            this.list.appendChild(empty);
            this.renderDetailPane();
            return;
        }
        this.rows.forEach((s, i) => this.list.appendChild(this.rowEl(s, i)));
        this.renderHighlight();
        this.dockMag.sync();
    }

    private grow(): void {
        const already = this.rows.length;
        this.rows = this.computeRows();
        this.rows.slice(already).forEach((s, j) => this.list.appendChild(this.rowEl(s, already + j, j)));
        this.dockMag.sync();
    }

    private rowEl(s: SymbolDescriptor, i: number, stagger = i): HTMLElement {
        const doc = this.list.ownerDocument;
        const row = doc.createElement('div');
        row.className = 'vela-sp-row';
        row.dataset.i = String(i);
        row.style.setProperty('--_i', String(stagger));
        row.dataset.ticker = s.ticker;
        const venue = s.prefix ?? s.provider;
        if (venue) row.dataset.venue = venue;

        const favKey = s.ticker.toUpperCase();
        const isFav = this.favorites.has(favKey);
        const star = doc.createElement('button');
        star.type = 'button';
        star.className = 'vela-sp-star';
        star.dataset.fav = isFav ? '1' : '0';
        star.setAttribute('aria-label', this.t(TEXT.favoriteSymbol));
        star.appendChild(iconEl(isFav ? 'star-filled' : 'star', doc));

        const av = tickerIconEl(doc, baseOf(s), s.ticker, 'vela-sp-avatar', this.opts.iconFor?.(s));
        const coin = doc.createElement('span');
        coin.className = 'vela-sp-coin';
        const main = doc.createElement('span');
        main.className = 'vela-sp-main';
        const tickerEl = doc.createElement('span');
        tickerEl.className = 'vela-sp-ticker';
        tickerEl.textContent = s.ticker;
        const descEl = doc.createElement('span');
        descEl.className = 'vela-sp-desc';
        const typeSuffix = s.type ? ` · ${s.type}` : '';
        descEl.textContent = s.description ? `${s.description}${typeSuffix}` : (s.type ?? '');
        main.append(tickerEl, descEl);
        coin.append(av, main);

        const spark = sparklineSvg(doc, `${venue ?? ''}:${s.ticker}`);
        const inWl = this.watchlistTickers.has(favKey);
        const addBtn = doc.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'vela-sp-wl-add';
        addBtn.dataset.added = inWl ? '1' : '0';
        const addLabel = this.t(inWl ? TEXT.removeFromWatchlist : TEXT.addToWatchlist);
        addBtn.title = addLabel;
        addBtn.setAttribute('aria-label', addLabel);
        addBtn.setAttribute('aria-pressed', inWl ? 'true' : 'false');
        addBtn.appendChild(iconEl(inWl ? 'sp-check' : 'plus', doc));

        row.append(star, coin, spark.el);

        if (isGroupRow(s)) {
            row.dataset.group = '1';
            const expander = doc.createElement('button');
            expander.className = 'vela-sp-expander';
            expander.setAttribute('aria-label', this.t(TEXT.showContracts));
            expander.appendChild(iconEl(this.expanded.has(groupKeyOf(s)) ? 'chevron-down' : 'chevron-right', doc));
            row.appendChild(expander);
        } else if (s.group != null && this.expanded.has(groupKeyOf(s))) row.dataset.member = '1';
        if (venue) {
            const badge = doc.createElement('span');
            badge.className = 'vela-sp-badge';
            badge.dataset.p = s.provider ?? venue;
            badge.textContent = venue;
            row.appendChild(badge);
        }
        row.appendChild(addBtn);
        return row;
    }
}

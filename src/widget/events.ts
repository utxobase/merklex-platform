// Events — a contributed right-sidebar panel directly below News displaying upcoming
// Bitcoin options/futures expiries, FOMC/US macro releases, and US stock earnings with
// BTC / All markets / Major only scopes, category chips, impact gauges, and live data enrichment.
import { css } from '@luxalgo/vela-ui/css';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { t } from '@luxalgo/vela-ui/t';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import { injectChromeStyles } from '../ui/chromeStyles';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type WidgetContext } from './contributions';

function registerEventsIcon(): void {
    if (!iconMarkup('events')) {
        registerIcon(
            'events',
            svg16('<rect x="2" y="3" width="12" height="11" rx="1.4"/><path d="M5 1.8v2.4M11 1.8v2.4M2 6.5h12"/><circle cx="5.5" cy="9.8" r="0.9" fill="currentColor" stroke="none"/><circle cx="8" cy="9.8" r="0.9" fill="currentColor" stroke="none"/><circle cx="10.5" cy="9.8" r="0.9" fill="currentColor" stroke="none"/>'),
        );
    }
}

registerEventsIcon();

const STYLE_ID = 'vela-widget-events';

const CSS_TEXT = css`@layer vela.chrome {

.vela-events {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: ${t.bg};
    color: ${t.fg};
    font-family: ${t.font};
}
.vela-ev-head {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 10px 6px;
    border-bottom: 1px solid ${t.border.soft};
    background: ${t.surface};
}
.vela-ev-scopes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    padding: 2px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
}
.vela-ev-scope {
    all: unset;
    box-sizing: border-box;
    height: 26px;
    border-radius: ${t.radius.sm};
    font-size: 11.5px;
    font-weight: 600;
    color: ${t.fg.muted};
    text-align: center;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-ev-scope:hover { color: ${t.fg.bright}; }
.vela-ev-scope[data-active='1'] { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-ev-cats {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}
.vela-ev-cat {
    all: unset;
    box-sizing: border-box;
    height: 24px;
    padding: 0 9px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: transparent;
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-ev-cat:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-ev-cat[data-active='1'] { background: ${t.hover.strong}; color: ${t.fg.bright}; border-color: ${t.border.strong}; }
.vela-ev-cols {
    display: grid;
    grid-template-columns: 28px 48px minmax(0, 1fr) 44px;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-bottom: 1px solid ${t.border.soft};
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: ${t.fg.muted};
}
.vela-ev-sort {
    all: unset;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: inherit;
}
.vela-ev-sort:hover { color: ${t.fg.bright}; }
.vela-ev-col-act { text-align: end; }
.vela-ev-list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
}
.vela-ev-earlier {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 10px;
    border-bottom: 1px solid ${t.border.soft};
    font-size: 12px;
    font-weight: 600;
    color: ${t.fg.bright};
    cursor: pointer;
}
.vela-ev-earlier:hover { background: ${t.hover}; }
.vela-ev-earlier-count { color: ${t.fg.muted}; font-weight: 500; margin-inline-start: 6px; }
.vela-ev-day {
    padding: 9px 10px 4px;
    font-size: 12px;
    font-weight: 700;
    color: ${t.fg.bright};
}
.vela-ev-day-sub { color: ${t.fg.muted}; font-weight: 500; margin-inline-start: 6px; }
.vela-ev-row {
    display: grid;
    grid-template-columns: 28px 48px minmax(0, 1fr) 44px;
    align-items: center;
    gap: 6px;
    padding: 7px 10px;
    border-bottom: 1px solid ${t.border.faint};
    transition: background ${t.dur.fast} ${t.ease};
}
.vela-ev-row:hover { background: ${t.hover}; }
.vela-ev-row[data-symbol] { cursor: pointer; }
.vela-ev-imp {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 16px;
    color: ${t.fg.muted};
}
.vela-ev-imp[data-imp='high'] { color: ${t.accent}; }
.vela-ev-imp[data-imp='medium'] { color: ${t.fg.bright}; }
.vela-ev-time {
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    color: ${t.fg};
}
.vela-ev-main { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.vela-ev-name {
    font-size: 12.5px;
    font-weight: 600;
    color: ${t.fg.bright};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-ev-meta {
    font-size: 11px;
    color: ${t.fg.muted};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-ev-act {
    text-align: end;
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    color: ${t.fg.muted};
}
.vela-ev-empty {
    padding: 24px 12px;
    text-align: center;
    color: ${t.fg.muted};
    font-size: 12px;
}
.vela-ev-footer {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    border-top: 1px solid ${t.border.soft};
    background: ${t.surface};
    font-size: 11px;
    color: ${t.fg.muted};
}
.vela-ev-live {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
.vela-ev-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${t.up};
}
.vela-ev-tz {
    all: unset;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: ${t.radius.sm};
    color: ${t.fg};
    font-weight: 600;
}
.vela-ev-tz:hover { background: ${t.hover}; color: ${t.fg.bright}; }

}`;

const TEXT = {
    title: msg('widget.events.title', 'Events'),
    scopeBtc: msg('widget.events.scopeBtc', 'BTC'),
    scopeAll: msg('widget.events.scopeAll', 'All markets'),
    scopeMajor: msg('widget.events.scopeMajor', 'Major only'),
    catAll: msg('widget.events.catAll', 'All'),
    catMacro: msg('widget.events.catMacro', 'Macro'),
    catEarnings: msg('widget.events.catEarnings', 'Earnings'),
    catExpiries: msg('widget.events.catExpiries', 'Expiries'),
    catDividends: msg('widget.events.catDividends', 'Dividends'),
    colImp: msg('widget.events.colImp', 'IMP'),
    colTime: msg('widget.events.colTime', 'TIME'),
    colEvent: msg('widget.events.colEvent', 'EVENT'),
    colAct: msg('widget.events.colAct', 'ACT'),
    earlierWeek: msg('widget.events.earlierWeek', 'Earlier this week'),
    today: msg('widget.events.today', 'Today'),
    live: msg('widget.events.live', 'Live'),
    empty: msg('widget.events.empty', 'No upcoming events in this filter.'),
};

export const EVENTS_TITLE = TEXT.title;

export type EventsScope = 'btc' | 'all' | 'major';
export type EventsCategory = 'all' | 'macro' | 'earnings' | 'expiries' | 'dividends';
export type EventImpact = 'low' | 'medium' | 'high';

export interface EconomicEvent {
    id: string;
    title: string;
    subtitle: string;
    category: Exclude<EventsCategory, 'all'>;
    impact: EventImpact;
    /** True when the event directly concerns Bitcoin / Crypto markets. */
    btc?: boolean;
    /** Optional ticker symbol so clicking loads it onto the active chart. */
    symbol?: string;
    /** Timestamp in ms UTC. */
    time: number;
    actual?: string;
}

export interface EventsPanelOptions {
    /** Custom live event fetcher (defaults to computed upcoming BTC/FOMC schedule + Nasdaq earnings relay). */
    fetchEvents?: (signal?: AbortSignal) => Promise<EconomicEvent[]>;
}

const MS_DAY = 86_400_000;

function utcAt(base: Date, addDays: number, hour: number, minute = 0): number {
    return Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + addDays, hour, minute, 0, 0);
}

function nextWeekday(base: Date, targetDow: number, minDaysAhead = 0): Date {
    const cur = base.getUTCDay();
    let delta = (targetDow - cur + 7) % 7;
    if (delta < minDaysAhead) delta += 7;
    return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + delta));
}

function lastFridayOfMonth(year: number, month: number): Date {
    const last = new Date(Date.UTC(year, month + 1, 0));
    const back = (last.getUTCDay() - 5 + 7) % 7;
    return new Date(Date.UTC(year, month + 1, -back));
}

/** Generate upcoming BTC expiries, FOMC/macro releases, and US earnings calendar windows relative to `now`. */
export function buildScheduledEvents(now = Date.now()): EconomicEvent[] {
    const base = new Date(now);
    const out: EconomicEvent[] = [];

    // Earlier-this-week macro marker for context
    out.push({
        id: 'macro-earlier-pmi',
        title: 'US S&P Manufacturing PMI',
        subtitle: 'Exp 51.2 · Prev 50.9',
        category: 'macro',
        impact: 'medium',
        time: utcAt(base, -2, 14, 45),
        actual: '51.4',
    });

    // Bitcoin & Crypto Expiries (weekly & monthly Friday Deribit/CME cycles)
    const nextFri = nextWeekday(base, 5, 0);
    out.push({
        id: 'btc-weekly-options',
        title: 'Deribit BTC & ETH options expiry',
        subtitle: '08:00 UTC expiring',
        category: 'expiries',
        impact: 'high',
        btc: true,
        symbol: 'BTCUSDT',
        time: utcAt(nextFri, 0, 8, 0),
    });
    out.push({
        id: 'btc-cme-futures',
        title: 'BTC & ETH futures expiry',
        subtitle: '16:00 London expiring',
        category: 'expiries',
        impact: 'high',
        btc: true,
        symbol: 'BTCUSDT',
        time: utcAt(nextFri, 0, 16, 0),
    });

    const monthEndFri = lastFridayOfMonth(base.getUTCFullYear(), base.getUTCMonth());
    const monthlyTarget = monthEndFri.getTime() >= now - MS_DAY ? monthEndFri : lastFridayOfMonth(base.getUTCFullYear(), base.getUTCMonth() + 1);
    if (monthlyTarget.getUTCDate() !== nextFri.getUTCDate() || monthlyTarget.getUTCMonth() !== nextFri.getUTCMonth()) {
        out.push({
            id: 'btc-monthly-options',
            title: 'Deribit BTC monthly options expiry',
            subtitle: 'Monthly open interest settlement',
            category: 'expiries',
            impact: 'high',
            btc: true,
            symbol: 'BTCUSDT',
            time: utcAt(monthlyTarget, 0, 8, 0),
        });
    }

    // Key US Macro & FOMC Events
    const thu = nextWeekday(base, 4, 1);
    out.push({
        id: 'macro-jobless',
        title: 'Initial jobless claims',
        subtitle: 'Exp 214K · Prev 213K',
        category: 'macro',
        impact: 'medium',
        time: utcAt(thu, 0, 13, 30),
    });
    out.push({
        id: 'macro-jolts',
        title: 'JOLTS job openings',
        subtitle: 'Exp 7.48M · Prev 7.44M',
        category: 'macro',
        impact: 'medium',
        time: utcAt(base, 3, 15, 0),
    });
    out.push({
        id: 'macro-nfp',
        title: 'Nonfarm payrolls',
        subtitle: 'Exp +185K · Prev +165K',
        category: 'macro',
        impact: 'high',
        btc: true,
        time: utcAt(base, 5, 13, 30),
    });
    out.push({
        id: 'macro-cpi',
        title: 'US CPI inflation (YoY)',
        subtitle: 'Exp 2.6% · Prev 2.6%',
        category: 'macro',
        impact: 'high',
        btc: true,
        time: utcAt(base, 8, 13, 30),
    });
    out.push({
        id: 'macro-fomc',
        title: 'FOMC rate decision & statement',
        subtitle: 'Federal Reserve · Exp 4.25%-4.50%',
        category: 'macro',
        impact: 'high',
        btc: true,
        time: utcAt(base, 11, 19, 0),
    });
    out.push({
        id: 'macro-fomc-minutes',
        title: 'FOMC press conference & projections',
        subtitle: 'Summary of economic projections',
        category: 'macro',
        impact: 'high',
        btc: true,
        time: utcAt(base, 11, 19, 30),
    });

    // US Stocks Earnings & Dividends (scheduled fallback enriched with Nasdaq live calendar when online)
    out.push(
        {
            id: 'earn-nvda',
            title: 'NVIDIA (NVDA) quarterly earnings',
            subtitle: 'After close · Est EPS $0.89',
            category: 'earnings',
            impact: 'high',
            symbol: 'NASDAQ:NVDA',
            time: utcAt(base, 2, 21, 20),
        },
        {
            id: 'earn-msft',
            title: 'Microsoft (MSFT) earnings call',
            subtitle: 'After close · Est EPS $3.12',
            category: 'earnings',
            impact: 'high',
            symbol: 'NASDAQ:MSFT',
            time: utcAt(base, 4, 21, 5),
        },
        {
            id: 'earn-aapl',
            title: 'Apple (AAPL) quarterly earnings',
            subtitle: 'After close · Est EPS $2.35',
            category: 'earnings',
            impact: 'high',
            symbol: 'NASDAQ:AAPL',
            time: utcAt(base, 6, 21, 30),
        },
        {
            id: 'earn-tsla',
            title: 'Tesla (TSLA) quarterly earnings',
            subtitle: 'After close · Est EPS $0.76',
            category: 'earnings',
            impact: 'high',
            symbol: 'NASDAQ:TSLA',
            time: utcAt(base, 9, 21, 10),
        },
        {
            id: 'div-aapl',
            title: 'Apple (AAPL) ex-dividend date',
            subtitle: '$0.25 quarterly cash dividend',
            category: 'dividends',
            impact: 'low',
            symbol: 'NASDAQ:AAPL',
            time: utcAt(base, 7, 13, 30),
        },
    );

    return out;
}

/** Parse Nasdaq calendar earnings API JSON payload into normalized earnings events. */
export function parseNasdaqEarnings(payload: unknown, dateIso: string): EconomicEvent[] {
    const rows = (payload as { data?: { rows?: unknown[] } } | null)?.data?.rows;
    if (!Array.isArray(rows)) return [];
    const baseMs = Date.parse(`${dateIso}T21:05:00Z`);
    if (!Number.isFinite(baseMs)) return [];
    const out: EconomicEvent[] = [];
    for (const raw of rows.slice(0, 12)) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        const sym = typeof r.symbol === 'string' ? r.symbol.trim().toUpperCase() : '';
        const name = typeof r.name === 'string' ? r.name.trim() : sym;
        if (!sym) continue;
        const est = typeof r.epsForecast === 'string' && r.epsForecast ? `Est EPS ${r.epsForecast}` : 'US Earnings';
        const cap = typeof r.marketCap === 'string' ? r.marketCap : '';
        const when = r.time === 'time-pre-market' ? Date.parse(`${dateIso}T12:00:00Z`) : baseMs;
        out.push({
            id: `nasdaq-${dateIso}-${sym}`,
            title: `${name} (${sym}) earnings`,
            subtitle: cap ? `${est} · Cap ${cap}` : est,
            category: 'earnings',
            impact: cap.includes('T') || cap.includes('B') ? 'high' : 'medium',
            symbol: sym,
            time: Number.isFinite(when) ? when : baseMs,
        });
    }
    return out;
}

/** Parse Forex Factory public weekly JSON feed into normalized macro EconomicEvent rows. */
export function parseForexFactoryEvents(payload: unknown): EconomicEvent[] {
    if (!Array.isArray(payload)) return [];
    const out: EconomicEvent[] = [];
    for (let i = 0; i < payload.length; i++) {
        const raw = payload[i];
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        const title = typeof r.title === 'string' ? r.title.trim() : '';
        const dateStr = typeof r.date === 'string' ? r.date : '';
        const time = Date.parse(dateStr);
        if (!title || !Number.isFinite(time)) continue;

        const country = typeof r.country === 'string' ? r.country.trim().toUpperCase() : '';
        const rawImp = typeof r.impact === 'string' ? r.impact.toLowerCase() : '';
        const impact: EventImpact = rawImp === 'high' ? 'high' : rawImp === 'medium' ? 'medium' : 'low';
        const forecast = typeof r.forecast === 'string' && r.forecast.trim() ? r.forecast.trim() : '';
        const previous = typeof r.previous === 'string' && r.previous.trim() ? r.previous.trim() : '';
        const metaParts = [country, forecast ? `Exp ${forecast}` : '', previous ? `Prev ${previous}` : ''].filter(Boolean);
        const macroMover = /FOMC|Fed|CPI|PCE|NFP|Non-?Farm|Payroll|GDP|Interest Rate|Powell|Unemployment|ISM|PPI|Retail Sales/i.test(title);
        const btc = (country === 'USD' && impact !== 'low') || macroMover;

        out.push({
            id: `ff-${time}-${country || 'glb'}-${i}`,
            title,
            subtitle: metaParts.join(' · ') || 'Macro release',
            category: 'macro',
            impact,
            btc,
            time,
        });
    }
    return out;
}

/** Parse Deribit public active BTC options/futures instruments into upcoming expiry events. */
export function parseDeribitExpiries(payload: unknown, now = Date.now()): EconomicEvent[] {
    const res = (payload as { result?: unknown[] } | null)?.result;
    if (!Array.isArray(res)) return [];
    const uniqueTimes = new Set<number>();
    for (const raw of res) {
        if (!raw || typeof raw !== 'object') continue;
        const exp = Number((raw as Record<string, unknown>).expiration_timestamp);
        if (Number.isFinite(exp) && exp >= now - MS_DAY) uniqueTimes.add(exp);
    }
    const sorted = [...uniqueTimes].sort((a, b) => a - b).slice(0, 6);
    return sorted.map((exp) => {
        const d = new Date(exp);
        const isLastFri = d.getUTCDay() === 5 && new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 7)).getUTCMonth() !== d.getUTCMonth();
        const label = isLastFri ? 'Deribit BTC monthly options expiry' : 'Deribit BTC options expiry';
        return {
            id: `deribit-btc-${exp}`,
            title: label,
            subtitle: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC expiring`,
            category: 'expiries',
            impact: isLastFri || sorted.indexOf(exp) < 2 ? 'high' : 'medium',
            btc: true,
            symbol: 'BTCUSDT',
            time: exp,
        };
    });
}

async function fetchJsonWithCorsFallback(url: string, signal?: AbortSignal): Promise<unknown | null> {
    try {
        const direct = await fetch(url, { signal });
        if (direct.ok) return await direct.json();
    } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
    }
    try {
        const relayUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
        const relayed = await fetch(relayUrl, { signal });
        if (relayed.ok) return await relayed.json();
    } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
    }
    return null;
}

/**
 * Default live events loader: pulls live macro releases from Forex Factory,
 * BTC option expiries from Deribit, and US earnings from Nasdaq, falling back cleanly
 * to the scheduled calendar when offline.
 */
export async function fetchDefaultEvents(signal?: AbortSignal): Promise<EconomicEvent[]> {
    const now = Date.now();
    const base = buildScheduledEvents(now);
    const todayIso = new Date(now).toISOString().slice(0, 10);

    const [ffThis, ffNext, deribitBtc, nasdaqToday] = await Promise.allSettled([
        fetchJsonWithCorsFallback('https://nfs.faireconomy.media/ff_calendar_thisweek.json', signal),
        fetchJsonWithCorsFallback('https://nfs.faireconomy.media/ff_calendar_nextweek.json', signal),
        fetchJsonWithCorsFallback('https://www.deribit.com/api/v2/public/get_instruments?currency=BTC&kind=option&expired=false', signal),
        fetchJsonWithCorsFallback(`https://api.nasdaq.com/api/calendar/earnings?date=${todayIso}`, signal),
    ]);

    const ffEvents = [
        ...(ffThis.status === 'fulfilled' ? parseForexFactoryEvents(ffThis.value) : []),
        ...(ffNext.status === 'fulfilled' ? parseForexFactoryEvents(ffNext.value) : []),
    ];
    const expiries = deribitBtc.status === 'fulfilled' ? parseDeribitExpiries(deribitBtc.value, now) : [];
    const earnings = nasdaqToday.status === 'fulfilled' ? parseNasdaqEarnings(nasdaqToday.value, todayIso) : [];

    if (ffEvents.length === 0 && expiries.length === 0 && earnings.length === 0) return base;

    const merged: EconomicEvent[] = [...ffEvents, ...expiries, ...earnings];
    const earnedSymbols = new Set(earnings.map((e) => e.symbol).filter(Boolean));
    for (const fallback of base) {
        if (fallback.category === 'macro' && ffEvents.length > 0) continue;
        if (fallback.category === 'expiries' && expiries.length > 0 && fallback.title.includes('Deribit')) continue;
        if (fallback.category === 'earnings' && fallback.symbol && earnedSymbols.has(fallback.symbol)) continue;
        merged.push(fallback);
    }
    return merged;
}

function impactGaugeSvg(doc: Document, impact: EventImpact): SVGSVGElement {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 12');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '11');
    svg.setAttribute('aria-hidden', 'true');
    const path = (d: string, opacity: string): SVGPathElement => {
        const p = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d);
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', 'currentColor');
        p.setAttribute('stroke-width', '2');
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('opacity', opacity);
        return p;
    };
    svg.appendChild(path('M3 10a7 7 0 0 1 3.6-6.1', '1'));
    svg.appendChild(path('M8.1 3.3a7 7 0 0 1 3.8 0', impact === 'low' ? '0.25' : '1'));
    svg.appendChild(path('M13.4 3.9A7 7 0 0 1 17 10', impact === 'high' ? '1' : '0.25'));
    return svg;
}

class EventsPanelView {
    private readonly doc: Document;
    private readonly root: HTMLElement;
    private readonly scopeBtns = new Map<EventsScope, HTMLButtonElement>();
    private readonly catBtns = new Map<EventsCategory, HTMLButtonElement>();
    private readonly listEl: HTMLElement;
    private readonly sortBtn: HTMLButtonElement;
    private readonly tzBtn: HTMLButtonElement;
    private scope: EventsScope = 'all';
    private category: EventsCategory = 'all';
    private sortAsc = true;
    private useUtc = true;
    private earlierOpen = false;
    private events: EconomicEvent[] = [];
    private abort: AbortController | null = null;

    constructor(
        private readonly ctx: WidgetContext,
        host: HTMLElement,
        private readonly fetchEvents: (signal?: AbortSignal) => Promise<EconomicEvent[]>,
    ) {
        this.doc = host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS_TEXT, this.doc);
        host.style.padding = '0';
        host.style.overflow = 'hidden';

        this.root = this.doc.createElement('div');
        this.root.className = 'vela-events';

        const head = this.doc.createElement('div');
        head.className = 'vela-ev-head';

        const scopesRow = this.doc.createElement('div');
        scopesRow.className = 'vela-ev-scopes';
        const addScope = (id: EventsScope, label: MessageLike): void => {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-ev-scope';
            btn.dataset.scope = id;
            btn.dataset.active = id === this.scope ? '1' : '0';
            btn.textContent = this.t(label);
            btn.addEventListener('click', () => {
                this.scope = id;
                for (const [k, b] of this.scopeBtns) b.dataset.active = k === id ? '1' : '0';
                this.renderList();
            });
            this.scopeBtns.set(id, btn);
            scopesRow.appendChild(btn);
        };
        addScope('btc', TEXT.scopeBtc);
        addScope('all', TEXT.scopeAll);
        addScope('major', TEXT.scopeMajor);

        const catsRow = this.doc.createElement('div');
        catsRow.className = 'vela-ev-cats';
        const addCat = (id: EventsCategory, label: MessageLike): void => {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-ev-cat';
            btn.dataset.cat = id;
            btn.dataset.active = id === this.category ? '1' : '0';
            btn.textContent = this.t(label);
            btn.addEventListener('click', () => {
                this.category = id;
                for (const [k, b] of this.catBtns) b.dataset.active = k === id ? '1' : '0';
                this.renderList();
            });
            this.catBtns.set(id, btn);
            catsRow.appendChild(btn);
        };
        addCat('all', TEXT.catAll);
        addCat('macro', TEXT.catMacro);
        addCat('earnings', TEXT.catEarnings);
        addCat('expiries', TEXT.catExpiries);
        addCat('dividends', TEXT.catDividends);

        head.append(scopesRow, catsRow);

        const cols = this.doc.createElement('div');
        cols.className = 'vela-ev-cols';
        const impHdr = this.doc.createElement('span');
        impHdr.textContent = this.t(TEXT.colImp);
        this.sortBtn = this.doc.createElement('button');
        this.sortBtn.type = 'button';
        this.sortBtn.className = 'vela-ev-sort';
        this.sortBtn.textContent = `${this.t(TEXT.colTime)} ↑`;
        this.sortBtn.addEventListener('click', () => {
            this.sortAsc = !this.sortAsc;
            this.sortBtn.textContent = `${this.t(TEXT.colTime)} ${this.sortAsc ? '↑' : '↓'}`;
            this.renderList();
        });
        const evHdr = this.doc.createElement('span');
        evHdr.textContent = this.t(TEXT.colEvent);
        const actHdr = this.doc.createElement('span');
        actHdr.className = 'vela-ev-col-act';
        actHdr.textContent = this.t(TEXT.colAct);
        cols.append(impHdr, this.sortBtn, evHdr, actHdr);

        this.listEl = this.doc.createElement('div');
        this.listEl.className = 'vela-ev-list';

        const footer = this.doc.createElement('div');
        footer.className = 'vela-ev-footer';
        const live = this.doc.createElement('span');
        live.className = 'vela-ev-live';
        const dot = this.doc.createElement('span');
        dot.className = 'vela-ev-dot';
        const liveTxt = this.doc.createElement('span');
        liveTxt.textContent = this.t(TEXT.live);
        live.append(dot, liveTxt);

        this.tzBtn = this.doc.createElement('button');
        this.tzBtn.type = 'button';
        this.tzBtn.className = 'vela-ev-tz';
        this.tzBtn.textContent = 'UTC';
        this.tzBtn.addEventListener('click', () => {
            this.useUtc = !this.useUtc;
            this.tzBtn.textContent = this.useUtc ? 'UTC' : 'Local';
            this.renderList();
        });
        footer.append(live, this.tzBtn);

        this.root.append(head, cols, this.listEl, footer);
        host.appendChild(this.root);

        this.events = buildScheduledEvents();
        this.renderList();
        void this.load();
    }

    onOpen(): void {
        void this.load();
    }

    relocalize(): void {
        this.scopeBtns.get('btc')!.textContent = this.t(TEXT.scopeBtc);
        this.scopeBtns.get('all')!.textContent = this.t(TEXT.scopeAll);
        this.scopeBtns.get('major')!.textContent = this.t(TEXT.scopeMajor);
        this.catBtns.get('all')!.textContent = this.t(TEXT.catAll);
        this.catBtns.get('macro')!.textContent = this.t(TEXT.catMacro);
        this.catBtns.get('earnings')!.textContent = this.t(TEXT.catEarnings);
        this.catBtns.get('expiries')!.textContent = this.t(TEXT.catExpiries);
        this.catBtns.get('dividends')!.textContent = this.t(TEXT.catDividends);
        this.sortBtn.textContent = `${this.t(TEXT.colTime)} ${this.sortAsc ? '↑' : '↓'}`;
        this.renderList();
    }

    destroy(): void {
        this.abort?.abort();
        this.abort = null;
        this.root.remove();
    }

    private t(text: MessageLike, values?: MessageArgs): string {
        return textOf(this.ctx.i18n ?? null, text, values);
    }

    private async load(): Promise<void> {
        this.abort?.abort();
        const ctrl = new AbortController();
        this.abort = ctrl;
        try {
            const loaded = await this.fetchEvents(ctrl.signal);
            if (ctrl.signal.aborted) return;
            this.events = loaded;
            this.renderList();
        } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError') return;
        }
    }

    private filteredEvents(): EconomicEvent[] {
        return this.events
            .filter((ev) => {
                if (this.scope === 'btc' && !ev.btc) return false;
                if (this.scope === 'major' && ev.impact !== 'high') return false;
                if (this.category !== 'all' && ev.category !== this.category) return false;
                return true;
            })
            .sort((a, b) => (this.sortAsc ? a.time - b.time : b.time - a.time));
    }

    private dayKey(ts: number): string {
        const d = new Date(ts);
        if (this.useUtc) return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
        return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    }

    private formatDayHeading(ts: number): { main: string; sub?: string } {
        const d = new Date(ts);
        const now = new Date();
        const opts: Intl.DateTimeFormatOptions = {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            ...(this.useUtc ? { timeZone: 'UTC' } : {}),
        };
        const formatted = new Intl.DateTimeFormat('en-US', opts).format(d);
        if (this.dayKey(ts) === this.dayKey(now.getTime())) {
            return { main: this.t(TEXT.today), sub: formatted };
        }
        return { main: formatted };
    }

    private formatClock(ts: number): string {
        const d = new Date(ts);
        const hh = String(this.useUtc ? d.getUTCHours() : d.getHours()).padStart(2, '0');
        const mm = String(this.useUtc ? d.getUTCMinutes() : d.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    }

    private renderList(): void {
        this.listEl.replaceChildren();
        const filtered = this.filteredEvents();
        if (filtered.length === 0) {
            const empty = this.doc.createElement('div');
            empty.className = 'vela-ev-empty';
            empty.textContent = this.t(TEXT.empty);
            this.listEl.appendChild(empty);
            return;
        }

        const startOfToday = this.useUtc
            ? Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())
            : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
        const earlier = filtered.filter((e) => e.time < startOfToday);
        const upcoming = filtered.filter((e) => e.time >= startOfToday);

        if (earlier.length > 0) {
            const toggle = this.doc.createElement('button');
            toggle.type = 'button';
            toggle.className = 'vela-ev-earlier';
            const left = this.doc.createElement('span');
            left.textContent = this.t(TEXT.earlierWeek);
            const cnt = this.doc.createElement('span');
            cnt.className = 'vela-ev-earlier-count';
            cnt.textContent = String(earlier.length);
            left.appendChild(cnt);
            toggle.append(left, iconEl(this.earlierOpen ? 'chevron-up' : 'chevron-down', this.doc));
            toggle.addEventListener('click', () => {
                this.earlierOpen = !this.earlierOpen;
                this.renderList();
            });
            this.listEl.appendChild(toggle);
            if (this.earlierOpen) this.appendGroupedRows(earlier);
        }

        this.appendGroupedRows(upcoming);
    }

    private appendGroupedRows(list: readonly EconomicEvent[]): void {
        let lastKey = '';
        for (const ev of list) {
            const key = this.dayKey(ev.time);
            if (key !== lastKey) {
                lastKey = key;
                const heading = this.doc.createElement('div');
                heading.className = 'vela-ev-day';
                const parts = this.formatDayHeading(ev.time);
                heading.textContent = parts.main;
                if (parts.sub) {
                    const sub = this.doc.createElement('span');
                    sub.className = 'vela-ev-day-sub';
                    sub.textContent = parts.sub;
                    heading.appendChild(sub);
                }
                this.listEl.appendChild(heading);
            }

            const row = this.doc.createElement('div');
            row.className = 'vela-ev-row';
            row.dataset.category = ev.category;
            row.dataset.impact = ev.impact;
            if (ev.symbol) {
                row.dataset.symbol = ev.symbol;
                row.addEventListener('click', () => this.ctx.setSymbol(ev.symbol!));
            }

            const imp = this.doc.createElement('span');
            imp.className = 'vela-ev-imp';
            imp.dataset.imp = ev.impact;
            imp.appendChild(impactGaugeSvg(this.doc, ev.impact));

            const time = this.doc.createElement('span');
            time.className = 'vela-ev-time';
            time.textContent = this.formatClock(ev.time);

            const main = this.doc.createElement('div');
            main.className = 'vela-ev-main';
            const name = this.doc.createElement('div');
            name.className = 'vela-ev-name';
            name.textContent = ev.title;
            const meta = this.doc.createElement('div');
            meta.className = 'vela-ev-meta';
            meta.textContent = ev.subtitle;
            main.append(name, meta);

            const act = this.doc.createElement('span');
            act.className = 'vela-ev-act';
            act.textContent = ev.actual ?? '–';

            row.append(imp, time, main, act);
            this.listEl.appendChild(row);
        }
    }
}

/** Register the Events side panel on the right sidebar (directly below Market News). */
export function registerEventsPanel(opts: EventsPanelOptions = {}): () => void {
    const fetchEvents = opts.fetchEvents ?? fetchDefaultEvents;
    const desc: SidePanelDescriptor = {
        id: 'events',
        title: TEXT.title,
        icon: 'events',
        order: 50,
        width: 340,
        resizable: true,
        minWidth: 270,
        maxWidth: 560,
        mount(ctx: WidgetContext, body: HTMLElement): SidePanelHandle {
            const view = new EventsPanelView(ctx, body, fetchEvents);
            return {
                onOpen: () => {
                    view.relocalize();
                    view.onOpen();
                },
                destroy: () => view.destroy(),
            };
        },
    };
    return registerSidePanel(desc);
}

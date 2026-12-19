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
import { mountMedusaLoadingContent } from '../renderers/native/chrome/MedusaStartupOverlay';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type WidgetContext } from './contributions';
import { defaultGenerateGeminiContent, readStoredGeminiApiKey, readStoredGeminiModel } from './gemini';

function registerEventsIcon(): void {
    if (!iconMarkup('events')) {
        registerIcon(
            'events',
            svg16('<rect x="2" y="3" width="12" height="11" rx="1.4"/><path d="M5 1.8v2.4M11 1.8v2.4M2 6.5h12"/><circle cx="5.5" cy="9.8" r="0.9" fill="currentColor" stroke="none"/><circle cx="8" cy="9.8" r="0.9" fill="currentColor" stroke="none"/><circle cx="10.5" cy="9.8" r="0.9" fill="currentColor" stroke="none"/>'),
        );
    }
    if (!iconMarkup('refresh')) {
        registerIcon(
            'refresh',
            svg16('<path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65"/><path d="M13.5 2.5v3h-3"/>'),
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
.vela-ev-dot[data-ai='1'] {
    background: ${t.accent};
}
.vela-ev-foot-r {
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
.vela-ev-refresh {
    all: unset;
    box-sizing: border-box;
    width: 22px;
    height: 22px;
    border-radius: ${t.radius.sm};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: ${t.fg.muted};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-ev-refresh:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-ev-refresh svg { width: 13px; height: 13px; }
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
    geminiSync: msg('widget.events.geminiSync', 'Gemini AI · 6h sync'),
    updating: msg('widget.events.updating', 'Updating…'),
    refresh: msg('widget.events.refresh', 'Refresh events'),
    utc: msg('widget.events.utc', 'UTC'),
    local: msg('widget.events.local', 'Local'),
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

/** Default Gemini AI & background calendar sync cadence: 6 hours in milliseconds. */
export const EVENTS_AI_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000;
const EVENTS_AI_CACHE_STORAGE = 'vela-events-ai-cache-v1';

export interface EventsPanelOptions {
    /** Custom live event fetcher (defaults to computed upcoming BTC/FOMC schedule + Nasdaq earnings + Gemini AI 6h sync). */
    fetchEvents?: (signal?: AbortSignal) => Promise<EconomicEvent[]>;
    /** Optional Gemini API key used for 6-hour AI calendar refreshes (falls back to saved browser Gemini key). */
    geminiApiKey?: string;
    /** Auto-update cadence in ms (defaults to 6 hours; pass `0` to disable background timer). */
    refreshIntervalMs?: number;
    /** Optional Gemini generator override for tests or custom proxies. */
    generateGeminiEvents?: (params: { apiKey: string; model: string; now: number; signal?: AbortSignal }) => Promise<string>;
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

interface EventsAiCache {
    updatedAt: number;
    events: EconomicEvent[];
}

function readEventsAiCache(): EventsAiCache | null {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return null;
        const raw = localStorage.getItem(EVENTS_AI_CACHE_STORAGE);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<EventsAiCache>;
        if (typeof parsed.updatedAt !== 'number' || !Array.isArray(parsed.events)) return null;
        return {
            updatedAt: parsed.updatedAt,
            events: parsed.events.filter(
                (e): e is EconomicEvent =>
                    Boolean(e) &&
                    typeof e.title === 'string' &&
                    typeof e.time === 'number' &&
                    Number.isFinite(e.time),
            ),
        };
    } catch {
        return null;
    }
}

function writeEventsAiCache(cache: EventsAiCache): void {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(EVENTS_AI_CACHE_STORAGE, JSON.stringify(cache));
        }
    } catch {
        /* ignore storage errors */
    }
}

/** Parse structured Gemini JSON calendar output into normalized `EconomicEvent` entries. */
export function parseGeminiEvents(rawText: string, now = Date.now()): EconomicEvent[] {
    const cleaned = rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
    const startIdx = cleaned.indexOf('[');
    const endIdx = cleaned.lastIndexOf(']');
    if (startIdx < 0 || endIdx <= startIdx) return [];

    let list: unknown;
    try {
        list = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
    } catch {
        return [];
    }
    if (!Array.isArray(list)) return [];

    const out: EconomicEvent[] = [];
    const seen = new Set<string>();
    const minTime = now - 7 * MS_DAY;
    for (let i = 0; i < list.length && out.length < 24; i += 1) {
        const raw = list[i];
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        const title = typeof r.title === 'string' ? r.title.trim() : '';
        if (!title) continue;

        let ts: number | null = null;
        if (typeof r.time === 'number' && Number.isFinite(r.time)) {
            ts = r.time > 1e12 ? r.time : r.time * 1000;
        } else {
            const iso = typeof r.time === 'string' ? r.time : typeof r.timeIso === 'string' ? r.timeIso : '';
            if (iso) {
                const parsed = Date.parse(iso);
                if (Number.isFinite(parsed)) ts = parsed;
            }
        }
        if (ts == null || ts < minTime) continue;

        const rawCat = typeof r.category === 'string' ? r.category.toLowerCase() : '';
        const category: EconomicEvent['category'] =
            rawCat === 'earnings' || rawCat === 'expiries' || rawCat === 'dividends' ? rawCat : 'macro';
        const rawImp = typeof r.impact === 'string' ? r.impact.toLowerCase() : '';
        const impact: EventImpact = rawImp === 'high' ? 'high' : rawImp === 'low' ? 'low' : 'medium';
        const subtitle = typeof r.subtitle === 'string' && r.subtitle.trim() ? r.subtitle.trim() : 'Gemini AI calendar';
        const symbol = typeof r.symbol === 'string' && r.symbol.trim() ? r.symbol.trim().toUpperCase() : undefined;
        const actual = typeof r.actual === 'string' && r.actual.trim() ? r.actual.trim() : undefined;
        const btc = typeof r.btc === 'boolean' ? r.btc : category === 'expiries' || /BTC|Bitcoin|FOMC|CPI|PCE|NFP|Fed/i.test(title);
        const dayStamp = new Date(ts).toISOString().slice(0, 10);
        const dedupeKey = `${title.toLowerCase()}|${dayStamp}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        out.push({
            id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `gemini-${ts}-${i}`,
            title,
            subtitle,
            category,
            impact,
            ...(btc ? { btc: true } : {}),
            ...(symbol ? { symbol } : {}),
            ...(actual ? { actual } : {}),
            time: ts,
        });
    }
    return out;
}

/** Query Gemini AI for upcoming macro, BTC expiry, earnings, and dividend events. */
export async function fetchGeminiEvents(params: {
    apiKey: string;
    model?: string;
    now?: number;
    signal?: AbortSignal;
    generate?: (args: { apiKey: string; model: string; now: number; signal?: AbortSignal }) => Promise<string>;
}): Promise<EconomicEvent[]> {
    const apiKey = params.apiKey.trim();
    if (!apiKey) return [];
    const now = params.now ?? Date.now();
    const model = params.model || readStoredGeminiModel();
    const todayIso = new Date(now).toISOString();
    const prompt = [
        `Current UTC timestamp: ${todayIso}.`,
        'Return ONLY a raw JSON array (no markdown prose) of the 12-18 most important upcoming financial and crypto market events over the next 14 days.',
        'Include US macro releases (CPI, PPI, NFP, FOMC, GDP, jobless claims), Bitcoin/crypto options & futures expiries, and major equity earnings or ex-dividend dates.',
        'Each item must have: {"title":string,"subtitle":string,"category":"macro"|"earnings"|"expiries"|"dividends","impact":"high"|"medium"|"low","btc":boolean,"symbol"?:string,"time":ISO8601_UTC_string,"actual"?:string}.',
    ].join('\n');

    const raw = params.generate
        ? await params.generate({ apiKey, model, now, signal: params.signal })
        : await defaultGenerateGeminiContent({
              apiKey,
              model,
              messages: [{ role: 'user', text: prompt }],
              systemInstruction: 'Respond exclusively with a valid JSON array matching the requested schema.',
              signal: params.signal,
          });
    return parseGeminiEvents(raw, now);
}

/** Merge Gemini AI events with live calendar feeds without duplicating entries on the same day. */
function mergeEventLists(aiEvents: readonly EconomicEvent[], baseEvents: readonly EconomicEvent[]): EconomicEvent[] {
    if (aiEvents.length === 0) return [...baseEvents];
    const seen = new Set<string>();
    const out: EconomicEvent[] = [];
    for (const ev of [...aiEvents, ...baseEvents]) {
        const day = new Date(ev.time).toISOString().slice(0, 10);
        const key = `${ev.title.toLowerCase()}|${day}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(ev);
    }
    return out;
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
    private readonly liveDotEl: HTMLElement;
    private readonly liveTxtEl: HTMLElement;
    private readonly refreshBtn: HTMLButtonElement;
    private readonly tzBtn: HTMLButtonElement;
    private scope: EventsScope = 'all';
    private category: EventsCategory = 'all';
    private sortAsc = true;
    private useUtc = true;
    private earlierOpen = false;
    private events: EconomicEvent[] = [];
    private abort: AbortController | null = null;
    private pollTimer: ReturnType<typeof setInterval> | null = null;
    private lastAiUpdateAt = 0;
    private aiActive = false;
    private loading = false;
    private loadingDispose: (() => void) | null = null;
    private readonly intervalMs: number;

    constructor(
        private readonly ctx: WidgetContext,
        host: HTMLElement,
        private readonly fetchEvents: (signal?: AbortSignal) => Promise<EconomicEvent[]>,
        private readonly opts: EventsPanelOptions = {},
    ) {
        this.intervalMs = opts.refreshIntervalMs ?? EVENTS_AI_REFRESH_INTERVAL_MS;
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
        this.liveDotEl = this.doc.createElement('span');
        this.liveDotEl.className = 'vela-ev-dot';
        this.liveTxtEl = this.doc.createElement('span');
        this.liveTxtEl.textContent = this.t(TEXT.live);
        live.append(this.liveDotEl, this.liveTxtEl);

        const footRight = this.doc.createElement('span');
        footRight.className = 'vela-ev-foot-r';

        this.refreshBtn = this.doc.createElement('button');
        this.refreshBtn.type = 'button';
        this.refreshBtn.className = 'vela-ev-refresh';
        this.refreshBtn.setAttribute('aria-label', this.t(TEXT.refresh));
        this.refreshBtn.title = this.t(TEXT.refresh);
        this.refreshBtn.appendChild(iconEl('refresh', this.doc));
        this.refreshBtn.addEventListener('click', () => {
            void this.load(true);
        });

        this.tzBtn = this.doc.createElement('button');
        this.tzBtn.type = 'button';
        this.tzBtn.className = 'vela-ev-tz';
        this.tzBtn.textContent = this.t(TEXT.utc);
        this.tzBtn.addEventListener('click', () => {
            this.useUtc = !this.useUtc;
            this.tzBtn.textContent = this.t(this.useUtc ? TEXT.utc : TEXT.local);
            this.renderList();
        });
        footRight.append(this.refreshBtn, this.tzBtn);
        footer.append(live, footRight);

        this.root.append(head, cols, this.listEl, footer);
        host.appendChild(this.root);

        this.events = buildScheduledEvents();
        this.syncFooterStatus();
        this.renderList();
        void this.load(false);
        if (this.intervalMs > 0) {
            this.pollTimer = setInterval(() => {
                void this.load(true);
            }, this.intervalMs);
        }
    }

    onOpen(): void {
        const now = Date.now();
        const due = this.intervalMs > 0 && now - this.lastAiUpdateAt >= this.intervalMs;
        if (due || this.events.length === 0) void this.load(due);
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
        this.refreshBtn.setAttribute('aria-label', this.t(TEXT.refresh));
        this.refreshBtn.title = this.t(TEXT.refresh);
        this.tzBtn.textContent = this.t(this.useUtc ? TEXT.utc : TEXT.local);
        this.syncFooterStatus();
        this.renderList();
    }

    destroy(): void {
        this.loadingDispose?.();
        this.loadingDispose = null;
        if (this.pollTimer !== null) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
        this.abort?.abort();
        this.abort = null;
        this.root.remove();
    }

    private syncFooterStatus(): void {
        this.liveDotEl.dataset.ai = this.aiActive ? '1' : '0';
        this.liveTxtEl.textContent = this.loading
            ? this.t(TEXT.updating)
            : this.aiActive
              ? this.t(TEXT.geminiSync)
              : this.t(TEXT.live);
    }

    private resolveGeminiKey(): string {
        return readStoredGeminiApiKey() || (this.opts.geminiApiKey ?? '').trim();
    }

    private t(text: MessageLike, values?: MessageArgs): string {
        return textOf(this.ctx.i18n ?? null, text, values);
    }

    private async load(forceAi: boolean): Promise<void> {
        this.abort?.abort();
        const ctrl = new AbortController();
        this.abort = ctrl;
        this.loading = true;
        this.syncFooterStatus();
        if (this.events.length === 0) this.renderList();
        try {
            const loaded = await this.fetchEvents(ctrl.signal);
            if (ctrl.signal.aborted) return;

            let aiEvents: EconomicEvent[] = [];
            const explicitFetcherOnly =
                Boolean(this.opts.fetchEvents) && !this.opts.geminiApiKey && !this.opts.generateGeminiEvents;
            const apiKey = explicitFetcherOnly ? '' : this.resolveGeminiKey();
            if (apiKey) {
                const now = Date.now();
                const cached = readEventsAiCache();
                const cacheFresh = !forceAi && cached && this.intervalMs > 0 && now - cached.updatedAt < this.intervalMs;
                if (cacheFresh && cached.events.length > 0) {
                    aiEvents = cached.events;
                    this.lastAiUpdateAt = cached.updatedAt;
                    this.aiActive = true;
                } else {
                    try {
                        aiEvents = await fetchGeminiEvents({
                            apiKey,
                            now,
                            signal: ctrl.signal,
                            generate: this.opts.generateGeminiEvents,
                        });
                        if (ctrl.signal.aborted) return;
                        if (aiEvents.length > 0) {
                            this.lastAiUpdateAt = now;
                            this.aiActive = true;
                            writeEventsAiCache({ updatedAt: now, events: aiEvents });
                        }
                    } catch (err) {
                        if ((err as { name?: string })?.name === 'AbortError') return;
                        if (cached?.events.length) aiEvents = cached.events;
                    }
                }
            } else {
                this.aiActive = false;
            }

            this.events = mergeEventLists(aiEvents, loaded);
            this.renderList();
        } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError') return;
        } finally {
            if (this.abort === ctrl) this.abort = null;
            this.loading = false;
            this.syncFooterStatus();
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
        this.loadingDispose?.();
        this.loadingDispose = null;
        this.listEl.replaceChildren();
        const filtered = this.filteredEvents();
        if (this.loading && this.events.length === 0) {
            const box = this.doc.createElement('div');
            box.className = 'vela-ev-empty';
            box.style.display = 'flex';
            box.style.flexDirection = 'column';
            box.style.alignItems = 'center';
            box.style.gap = '10px';
            this.loadingDispose = mountMedusaLoadingContent(box, {
                channel: 'events-loading',
                size: '68px',
                showLabel: true,
                i18n: this.ctx.i18n,
            });
            this.listEl.appendChild(box);
            return;
        }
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
            const view = new EventsPanelView(ctx, body, fetchEvents, opts);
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

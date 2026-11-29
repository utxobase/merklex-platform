import type { MarketDataFeed, BarRange, SymbolInfo } from '../core/ports/MarketDataFeed';
import type { DataProvider, ProviderInfo, ProviderCapabilities, SymbolDescriptor } from '../core/ports/DataProvider';
import type { MarketConfig } from '../core/options';
import type { OHLCV } from '../core/model/ohlcv';

import type { Unsubscribe } from '../core/util/types';
import { ProviderRegistry, parseSymbol, type Resolved } from './ProviderRegistry';
import { CachingDataFeed } from './CachingDataFeed';
import { BarStore, sharedBarStore } from './BarStore';
import { matchSeriesAdapter, type SeriesAdapter, type SeriesAdapterContext } from './series-adapters';
import { DataUnavailableError, dataUnavailableMessage, isDataUnavailableError } from '../core/data-unavailable';


/** (Reserved) cadence of a shared secondary-data poll fallback. */
/** Retry cadence while a subscription's symbol is still unresolvable (index settling). */
const RESOLVE_RETRY_MS = 500;

/**
 * The default `MarketDataFeed`: a router over a registry of named `DataProvider`s.
 * It parses every symbol (`name:SYMBOL` / bare `SYMBOL`), resolves a provider,
 * rewrites the config to that provider's **canonical** identity, and delegates to
 * an internal {@link CachingDataFeed} — so `BTCUSDT` and `BINANCE:BTCUSDT` collapse
 * to one cache entry. Offline `data` bypasses the registry entirely.
 *
 * Providers are registered at runtime via `chart.data.registerProvider(...)`. Until
 * one that resolves the chart symbol is registered, `load` **parks** (its promise
 * stays pending) rather than fetching — so registration drives the first load.
 */
export class MultiProviderFeed implements MarketDataFeed {
    private readonly registry = new ProviderRegistry();
    private readonly cache: CachingDataFeed;
    /** The chart symbol's resolved provider — the default for bare secondary symbols. */
    private primaryProvider: string | null = null;
    /** Sync-accessible symbol metadata, warmed by load()/symbolInfoFor (the engine reads it synchronously). */
    private readonly symInfoCache = new Map<string, { info: SymbolInfo; at: number }>();
    /** Requests in flight, keyed like the cache — every concurrent asker shares one round trip. */
    private readonly symInfoInflight = new Map<string, Promise<SymbolInfo | undefined>>();

    constructor(store: BarStore = sharedBarStore) {
        this.cache = new CachingDataFeed(
            new RegistryFetchFeed(this.registry, (resolved) => this.fetchSymbolInfo(resolved)),
            store,
        );
    }

    // ── Registry surface (driven by chart.data / DataControl) ──────────────

    registerProvider(name: string, provider: DataProvider): Promise<void> {
        return this.registry.register(name, provider);
    }

    unregisterProvider(name: string): void {
        this.registry.unregister(name);
    }

    providers(): ProviderInfo[] {
        return this.registry.names().map((n) => this.registry.infoOf(n));
    }

    resolveSymbol(raw: string): Resolved | null {
        const cross = syntheticCross(raw);
        if (cross) return { provider: 'synthetic', ticker: cross.ticker };
        return this.registry.resolve(raw, { default: this.primaryProvider });
    }

    /**
     * The DISPLAY prefix for `raw` — the descriptor's LISTING prefix when the data
     * declares one (`NASDAQ` for AAPL), else the resolved provider name. Null while
     * nothing resolves the symbol.
     */
    displayPrefix(raw: string): string | null {
        const resolved = this.resolveSymbol(raw);
        return resolved ? this.registry.displayPrefixOf(resolved) : null;
    }

    /** The canonical `PREFIX:TICKER` form of `raw`, or null while unresolvable. */
    canonicalSymbol(raw: string): string | null {
        const resolved = this.resolveSymbol(raw);
        return resolved ? this.registry.canonicalSymbol(resolved) : null;
    }

    /** The registered provider INSTANCE under `name` (undefined if unknown). */
    providerInstance(name: string): DataProvider | undefined {
        return this.registry.get(name);
    }

    /** The icon URL for a DESCRIPTOR — its owning provider's `resolveSymbolIcon` (picker rows). */
    symbolIconOf(d: SymbolDescriptor): string | undefined {
        return this.registry.symbolIconOf(d);
    }

    /** The icon URL for a raw SYMBOL string — resolve, then route (statusline, object tree). */
    symbolIcon(raw: string): string | undefined {
        return this.registry.symbolIcon(this.resolveSymbol(raw));
    }

    symbols(name?: string): SymbolDescriptor[] {
        const listed = this.registry.symbolsOf(name);
        if (name?.toLowerCase() === 'synthetic') return this.registry.symbolsOf().length > 0 ? [...SYNTHETIC_CROSSES] : [];
        if (name === undefined && listed.length > 0) return [...SYNTHETIC_CROSSES, ...listed];
        return listed;
    }

    /** Told when a symbol stays unservable by everything registered (the load is parked). */
    onUnresolved(cb: (info: { symbol: string; providers: string[] }) => void): Unsubscribe {
        return this.registry.onUnresolved(cb);
    }

    /** Abandon parked waits — a destroyed chart must not keep listeners on the registry. */
    destroy(): void {
        this.registry.cancelWaits();
    }

    /** Resolves when every registered provider's eager index has settled. */
    ready(): Promise<void> {
        return this.registry.indexReady();
    }

    /** Async per-symbol metadata (the facade's `chart.data.symbolInfo`); also warms the sync cache. */
    async symbolInfoFor(raw: string): Promise<SymbolInfo | undefined> {
        const resolved = this.registry.resolve(raw, { default: this.primaryProvider });
        if (!resolved) return undefined;
        return this.fetchSymbolInfo(resolved);
    }

    /**
     * One round trip per symbol, shared. A market switch probes this metadata from five
     * places at once (the bar load's prefetch, the renderer's tick size, the market-status
     * badge, the session shading, the session toggle) — without the in-flight map each
     * would open its own request for the same answer, and the last one to land decided how
     * late the chrome settled.
     *
     * Cached for {@link SYMBOL_INFO_TTL_MS}: this metadata is stable within a session
     * (tick size, session vocabulary, listing prefix), but not immutable — a continuous
     * futures row rolls its current contract — so the entry expires rather than pinning the
     * session's first answer forever. A failed probe is NOT remembered: the next asker retries.
     */
    private fetchSymbolInfo(resolved: Resolved): Promise<SymbolInfo | undefined> {
        const key = symKey(resolved);
        const hit = this.symInfoCache.get(key);
        if (hit && Date.now() - hit.at < SYMBOL_INFO_TTL_MS) return Promise.resolve(hit.info);
        const inflight = this.symInfoInflight.get(key);
        if (inflight) return inflight;
        const getSymbolInfo = this.registry.get(resolved.provider)?.getSymbolInfo;
        if (!getSymbolInfo) return Promise.resolve(undefined);
        const p = Promise.resolve(getSymbolInfo.call(this.registry.get(resolved.provider), resolved.ticker))
            .then((info) => {
                if (info) this.symInfoCache.set(key, { info, at: Date.now() });
                return info;
            })
            .finally(() => {
                this.symInfoInflight.delete(key);
            });
        this.symInfoInflight.set(key, p);
        return p;
    }

    /**
     * Per-symbol capabilities, resolved through the owning provider's `capabilitiesFor`
     * refinement (an instrument may support more than its provider-wide baseline), falling back to the
     * provider-wide `info()` capabilities. Null when nothing resolves the symbol.
     */
    capabilitiesFor(raw: string): ProviderCapabilities | null {
        const resolved = this.registry.resolve(raw, { default: this.primaryProvider });
        if (!resolved) return null;
        const provider = this.registry.get(resolved.provider);
        if (!provider) return null;
        return provider.capabilitiesFor?.(resolved.ticker) ?? this.registry.infoOf(resolved.provider).capabilities;
    }

    // ── MarketDataFeed ─────────────────────────────────────────────────────

    async load(cfg: MarketConfig): Promise<OHLCV[]> {
        if (cfg.data && cfg.data.length > 0) return cfg.data;
        if (syntheticCross(cfg.symbol ?? '')) return this.loadSyntheticCross(cfg);
        const resolved = await this.registry.whenResolvable(rawSymbol(cfg), { default: this.primaryProvider });
        // The chart's provider FOLLOWS its market: after a switch to another venue, bare
        // secondary symbols and the metadata/capability probes must default to the venue now on
        // screen — latching the first one made every later probe answer for the wrong venue.
        this.primaryProvider = resolved.provider;
        // Warm symbol metadata for the engine. Fire-and-forget: one small request that
        // typically lands before the (heavier, paginated) bar load finishes.
        this.prefetchSymbolInfo(resolved);
        return this.cache.load(canonical(cfg, resolved));
    }

    /** Progressive twin of {@link load} — same resolution, the cache streams the batches. */
    async loadProgressive(cfg: MarketConfig, onBatch: (bars: OHLCV[]) => void, opts?: { signal?: AbortSignal }): Promise<OHLCV[] | null> {
        if (cfg.data && cfg.data.length > 0) return cfg.data;
        if (syntheticCross(cfg.symbol ?? '')) {
            const bars = await this.loadSyntheticCross(cfg);
            if (!opts?.signal?.aborted) onBatch(bars);
            return bars;
        }
        const resolved = await this.registry.whenResolvable(rawSymbol(cfg), { default: this.primaryProvider });
        this.primaryProvider = resolved.provider;
        this.prefetchSymbolInfo(resolved);
        return this.cache.loadProgressive(canonical(cfg, resolved), onBatch, opts);
    }

    /**
     * Synchronous per-symbol metadata for engines (Pine `syminfo.*`), served from the cache
     * warmed by load(). Undefined until the prefetch lands (the engine then synthesizes a
     * fallback) and real thereafter — the MarketDataFeed port is synchronous by contract.
     */
    symbolInfo(cfg: MarketConfig): SymbolInfo | undefined {
        if (cfg.data && cfg.data.length > 0) return undefined;
        const resolved = this.registry.resolve(rawSymbol(cfg), { default: this.primaryProvider });
        // Whatever its age: this is the SYNC door (Pine `syminfo.*`, the price scale's tick
        // size), and the last known answer always beats none while a refresh is in flight.
        return resolved ? this.symInfoCache.get(symKey(resolved))?.info : undefined;
    }

    private prefetchSymbolInfo(resolved: Resolved): void {
        void this.fetchSymbolInfo(resolved).catch(() => {});
    }

    async loadRange(cfg: MarketConfig, range: BarRange): Promise<OHLCV[]> {
        if (cfg.data && cfg.data.length > 0) return this.cache.loadRange(cfg, range);
        if (syntheticCross(cfg.symbol ?? '')) return this.loadSyntheticCross(cfg, range);
        // Secondary series (request.security): resolve its OWN prefix, with the chart
        // provider as the bare default. Unresolvable ⇒ empty (the engine degrades).
        const resolved = this.registry.resolve(rawSymbol(cfg), { default: this.primaryProvider });
        if (!resolved) return [];
        return this.cache.loadRange(canonical(cfg, resolved), range);
    }

    /** Offline `data` has no source of ticks: the caller's bars are shown exactly as given,
     *  and live updates need a registered provider that implements `subscribe`. */
    subscribe(cfg: MarketConfig, onBar: (bar: OHLCV) => void): Unsubscribe {
        if (cfg.data && cfg.data.length > 0) return () => {};
        if (syntheticCross(cfg.symbol ?? '')) return this.subscribeSyntheticCross(cfg, onBar);
        const resolved = this.registry.resolve(rawSymbol(cfg), { default: this.primaryProvider });
        if (!resolved) return () => {};
        return this.cache.subscribe(canonical(cfg, resolved), onBar);
    }

    /** Build BASE/QUOTE from the two matching USDT markets already served by a venue. */
    private async loadSyntheticCross(cfg: MarketConfig, range?: BarRange): Promise<OHLCV[]> {
        const cross = syntheticCross(cfg.symbol ?? '');
        if (!cross) return [];
        const requestedProvider = (parseSymbol(cfg.symbol ?? '').provider ?? '').toLowerCase();
        const provider =
            (requestedProvider === 'synthetic' ? '' : requestedProvider) ||
            this.primaryProvider ||
            this.registry.resolve(`${cross.base}USDT`)?.provider ||
            this.registry.resolve(`${cross.quote}USDT`)?.provider;
        if (!provider) return [];
        const source = (asset: string): MarketConfig => ({ ...cfg, symbol: `${provider}:${asset}USDT` });
        const read = (market: MarketConfig): Promise<OHLCV[]> => (range ? this.cache.loadRange(market, range) : this.cache.load(market));
        const [base, quote] = await Promise.all([read(source(cross.base)), read(source(cross.quote))]);
        return divideBars(base, quote);
    }

    /** Update a derived cross whenever either constituent market updates. */
    private subscribeSyntheticCross(cfg: MarketConfig, onBar: (bar: OHLCV) => void): Unsubscribe {
        let closed = false;
        let queued = false;
        const refresh = (): void => {
            if (closed || queued) return;
            queued = true;
            void this.loadSyntheticCross({ ...cfg, bars: 2 }).then((bars) => {
                queued = false;
                const latest = bars[bars.length - 1];
                if (!closed && latest) onBar(latest);
            });
        };
        const cross = syntheticCross(cfg.symbol ?? '');
        if (!cross) return () => {};
        const requestedProvider = (parseSymbol(cfg.symbol ?? '').provider ?? '').toLowerCase();
        const provider = (requestedProvider === 'synthetic' ? '' : requestedProvider) || this.primaryProvider;
        if (!provider) return () => {};
        const base = this.cache.subscribe({ ...cfg, symbol: `${provider}:${cross.base}USDT` }, refresh);
        const quote = this.cache.subscribe({ ...cfg, symbol: `${provider}:${cross.quote}USDT` }, refresh);
        return () => {
            closed = true;
            base();
            quote();
        };
    }
}

type SyntheticCross = { ticker: string; base: string; quote: string };

const SYNTHETIC_CROSSES: readonly SymbolDescriptor[] = [
    { ticker: 'BTCETH', description: 'BTC / ETH', type: 'crypto', provider: 'synthetic', prefix: 'synthetic' },
    { ticker: 'ETHBTC', description: 'ETH / BTC', type: 'crypto', provider: 'synthetic', prefix: 'synthetic' },
    { ticker: 'SOLBTC', description: 'SOL / BTC', type: 'crypto', provider: 'synthetic', prefix: 'synthetic' },
    { ticker: 'SOLETH', description: 'SOL / ETH', type: 'crypto', provider: 'synthetic', prefix: 'synthetic' },
];

function syntheticCross(raw: string): SyntheticCross | null {
    const ticker = parseSymbol(raw).ticker.trim().toUpperCase();
    const found = SYNTHETIC_CROSSES.find((cross) => cross.ticker === ticker);
    return found ? { ticker: found.ticker, base: found.ticker.slice(0, -3), quote: found.ticker.slice(-3) } : null;
}

/** Align timestamps, then calculate a conservative OHLC ratio (high/base-low and low/base-high). */
function divideBars(base: readonly OHLCV[], quote: readonly OHLCV[]): OHLCV[] {
    const denominator = new Map(quote.map((bar) => [bar.time, bar]));
    const out: OHLCV[] = [];
    for (const a of base) {
        const b = denominator.get(a.time);
        if (!b || b.open <= 0 || b.high <= 0 || b.low <= 0 || b.close <= 0) continue;
        out.push({ time: a.time, open: a.open / b.open, high: a.high / b.low, low: a.low / b.high, close: a.close / b.close, volume: a.volume });
    }
    return out;
}

/**
 * The raw symbol string the registry parses. Only an EXPLICIT `provider:` prefix written
 * into the symbol survives — that one is a hard requirement (the caller named a venue, so
 * the load parks until it registers). The `provider` OPTION is merely the DEFAULT and
 * travels separately, as `opts.default`: welding it in as a prefix made an unregistered
 * default POISON every symbol — the chart could then never resolve anything, not even
 * after the user switched to a symbol a registered provider serves.
 */
function rawSymbol(cfg: MarketConfig): string {
    return cfg.symbol ?? '';
}

/** Rewrite the config to the canonical PREFIXED symbol (`provider:TICKER`) — the one
 *  symbol grammar carries the resolved identity through the cache and the inner feed. */
function canonical(cfg: MarketConfig, resolved: Resolved): MarketConfig {
    return { ...cfg, symbol: `${resolved.provider}:${resolved.ticker}` };
}

/** Cache key for resolved symbol metadata. */
/** Cache key of a resolved symbol. The TICKER is case-folded because `resolve` keeps the
 *  CALLER's spelling (`btcusdt` and `BTCUSDT` both resolve, unchanged) while the registry
 *  indexes them as one symbol — without the fold each spelling would fetch its own copy. */
function symKey(resolved: Resolved): string {
    return `${resolved.provider}|${resolved.ticker.trim().toUpperCase()}`;
}

/** How long a symbol-metadata answer stays fresh (see {@link MultiProviderFeed.fetchSymbolInfo}). */
const SYMBOL_INFO_TTL_MS = 10 * 60_000;

/**
 * Call a provider's getBars defensively: a throwing provider yields an empty result + a
 * warning, never a rejected load. Keeps the initial fetch as fault-tolerant as the live
 * poll (which already swallows transient errors) — a bad symbol or network blip empties
 * the chart instead of rejecting the parked load. The one exception is a PERMANENT refusal
 * (a `DataUnavailableError`): it rejects, so the chart can stop asking and a script's
 * secondary fetch can report it — read as empty, the series would be retried forever.
 */
async function safeBars(provider: DataProvider, ticker: string, tf: string, range: BarRange): Promise<OHLCV[]> {
    try {
        return await provider.getBars(ticker, tf, range);
    } catch (e) {
        if (isDataUnavailableError(e)) throw refusalOf(e, ticker, tf);
        console.warn(`[vela] data fetch failed for ${ticker} ${tf} — ${e instanceof Error ? e.message : String(e)}`);
        return [];
    }
}

/**
 * A provider's refusal with the refused series filled in where it left them out, so the
 * message a script ends up showing names what was asked. A message of the provider's own
 * is kept as written.
 */
function refusalOf(e: DataUnavailableError, ticker: string, tf: string): DataUnavailableError {
    if (e.symbol !== undefined && e.timeframe !== undefined) return e;
    const details = { reason: e.reason, symbol: e.symbol ?? ticker, timeframe: e.timeframe ?? tf, finest: e.finest, default: e.default };
    return new DataUnavailableError(details, e.message === dataUnavailableMessage(e) ? undefined : e.message);
}

async function safeAdapterBars(adapter: SeriesAdapter, ctx: SeriesAdapterContext, range: BarRange): Promise<OHLCV[]> {
    try {
        return await adapter.getBars(ctx, range);
    } catch (e) {
        if (isDataUnavailableError(e)) throw refusalOf(e, ctx.ticker, ctx.timeframe);
        console.warn(`[vela] series adapter "${adapter.id}" fetch failed for ${ctx.ticker} ${ctx.timeframe} — ${e instanceof Error ? e.message : String(e)}`);
        return [];
    }
}

/**
 * The cache's inner feed: given a CANONICAL config (provider name + ticker already
 * resolved), look the provider up and call its neutral `getBars` / `subscribe` — or a
 * matching registered {@link SeriesAdapter}. Live ticks use `subscribe` if present, else
 * a generic 3s poll.
 */
class RegistryFetchFeed implements MarketDataFeed {
    constructor(
        private readonly registry: ProviderRegistry,
        private readonly readSymbolInfo: (resolved: Resolved) => Promise<SymbolInfo | undefined>,
    ) {}

    private adapterContext(name: string, provider: DataProvider, ticker: string, timeframe: string, session?: string): SeriesAdapterContext {
        return {
            providerName: name,
            provider,
            ticker,
            timeframe,
            ...(session !== undefined ? { session } : {}),
            symbolInfo: () => this.readSymbolInfo({ provider: name, ticker }),
        };
    }

    load(cfg: MarketConfig): Promise<OHLCV[]> {
        const { provider: name, ticker } = parseSymbol(cfg.symbol ?? '');
        const provider = this.registry.get(name ?? '');
        if (!provider) return Promise.resolve([]);
        const tf = cfg.timeframe ?? '60';
        const range: BarRange = { limit: cfg.bars ?? 500, session: cfg.session };
        const adapter = matchSeriesAdapter(tf, provider, name ?? '');
        if (adapter) return safeAdapterBars(adapter, this.adapterContext(name ?? '', provider, ticker, tf, cfg.session), range);
        return safeBars(provider, ticker, tf, range);
    }

    async loadProgressive(cfg: MarketConfig, onBatch: (bars: OHLCV[]) => void, opts?: { signal?: AbortSignal }): Promise<OHLCV[] | null> {
        const { provider: name, ticker } = parseSymbol(cfg.symbol ?? '');
        const provider = this.registry.get(name ?? '');
        if (!provider) return [];
        const tf = cfg.timeframe ?? '60';
        // Series adapters own their own bar construction through `load` — never bypass them.
        if (matchSeriesAdapter(tf, provider, name ?? '')) return null;
        if (!provider.getBarsProgressive) return null; // incapable — the caller keeps its own paths
        try {
            return await provider.getBarsProgressive(ticker, tf, { limit: cfg.bars ?? 500, session: cfg.session }, onBatch, opts);
        } catch (e) {
            // Same fault posture as `safeBars`: a throwing provider empties the chart,
            // never rejects the load — batches already painted stay painted. A permanent
            // refusal rejects, as there.
            if (isDataUnavailableError(e)) throw refusalOf(e, ticker, tf);
            console.warn(`[vela] progressive fetch failed for ${ticker} ${tf} — ${e instanceof Error ? e.message : String(e)}`);
            return [];
        }
    }

    loadRange(cfg: MarketConfig, range: BarRange): Promise<OHLCV[]> {
        const { provider: name, ticker } = parseSymbol(cfg.symbol ?? '');
        const provider = this.registry.get(name ?? '');
        if (!provider) return Promise.resolve([]);
        const tf = cfg.timeframe ?? '60';
        const mergedRange: BarRange = { ...range, session: cfg.session };
        const adapter = matchSeriesAdapter(tf, provider, name ?? '');
        if (adapter) return safeAdapterBars(adapter, this.adapterContext(name ?? '', provider, ticker, tf, cfg.session), mergedRange);
        return safeBars(provider, ticker, tf, mergedRange);
    }

    subscribe(cfg: MarketConfig, onBar: (bar: OHLCV) => void): Unsubscribe {
        const { provider: name, ticker } = parseSymbol(cfg.symbol ?? '');
        const provider = this.registry.get(name ?? '');
        if (!provider) return () => {};
        const tf = cfg.timeframe ?? '60';
        const adapter = matchSeriesAdapter(tf, provider, name ?? '');
        if (adapter) {
            const ctx = this.adapterContext(name ?? '', provider, ticker, tf, cfg.session);
            if (adapter.subscribe) return adapter.subscribe(ctx, onBar);
            return this.poll(() => adapter.getBars(ctx, { limit: 2, session: cfg.session }), onBar);
        }
        if (provider.subscribe) return provider.subscribe(ticker, tf, onBar, cfg.session ? { session: cfg.session } : undefined);
        return this.poll(() => provider.getBars(ticker, tf, { limit: 2, session: cfg.session }), onBar);
    }

    private poll(fetchLatest: () => Promise<OHLCV[]>, onBar: (bar: OHLCV) => void): Unsubscribe {
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const poll = async (): Promise<void> => {
            if (stopped) return;
            try {
                // Last two bars: the (possibly just-closed) previous bar and the forming
                // one. onBar dedupes by time/seq, so the older one is harmless.
                const bars = await fetchLatest();
                // Re-check AFTER the await: an unsubscribe during the fetch (a market
                // switch) must not push the OLD market's bars into the new series — on the
                // same timeframe the forming bar shares its open time, so a stale bar would
                // silently REPLACE the new market's forming candle.
                if (stopped) return;
                for (const b of bars) onBar(b);
            } catch (e) {
                // A permanent refusal ends the poll: asking again every few seconds can
                // only be refused again. Anything else is transient — keep polling.
                if (isDataUnavailableError(e)) {
                    console.warn(`[vela] live updates stopped — ${e.message}`);
                    stopped = true;
                    return;
                }
            }
            if (!stopped) timer = setTimeout(() => void poll(), 3000);
        };
        timer = setTimeout(() => void poll(), 3000);
        return () => {
            stopped = true;
            if (timer) clearTimeout(timer);
        };
    }
}

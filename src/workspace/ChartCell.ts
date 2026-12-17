// One workspace CELL — a stable IDENTITY (its declared name, or `c<N>` for a slot no
// entry declared) holding a full Vela chart plus its per-cell overlays and per-cell
// state: statusline, watermark, context menu, its own undo timeline, and its indicator
// ledger (shared manifest, per-cell instances). The identity never derives from content:
// symbol/timeframe/style are mutable state, switched IN PLACE via `chart.setMarket` (the
// chart instance survives every market change and only dies with the cell itself, on a
// layout change — its state then round-trips through the workspace pool, so shrinking
// 4 → 2 → 4 restores the third and fourth exactly, indicators and drawings included).
import { Vela } from '../Vela';
import { normalizeSession, type MarketSession, type NativeBackend, type VelaOptions, type VelaTheme } from '../core/options';
import type { OHLCV } from '../core/model/ohlcv';
import type { VisibleRangePreset } from '../core/visible-range';
import type { VisibleRange } from '../core/ports/IChartRenderer';
import type { DrawingsOption } from '../core/drawings';
import type { MarketDataFeed, SymbolInfo } from '../core/ports/MarketDataFeed';
import { isTickTimeframe } from '../data/timeframe';
import { matchSeriesAdapter } from '../data/series-adapters';
import type { ScriptingEngine } from '../core/ports/ScriptingEngine';
import type { CodeUpdateResult, IndicatorHandle } from '../core/IndicatorHandle';
import type { VelaEventMap } from '../core/events/types';
import { Statusline, statuslineInkOf, type StatuslinePart } from '../widget/statusline';
import { getDockMagnifySettings, setDockMagnifySettings } from '../ui/dockMagnify';
import { getToolbarDragEnabled, setToolbarDragEnabled } from '../ui/dragReorder';
import { getEasterBunnyEnabled, setEasterBunnyEnabled } from '../ui/easterBunnyPrefs';
import { getQuoteMarqueeSettings, setQuoteMarqueeSettings } from '../widget/quote-marquee';
import { MarketStatusTracker } from '../widget/market-status';
import { SessionShadingTracker, parseSessionSpec } from '../widget/session-shading';
import { chartTimeframeOf, timeframeLabel, timeframeMs } from '../widget/timeframe';
import {
    DEFAULT_WATERMARK_OPACITY,
    DEFAULT_WATERMARK_POSITION,
    DEFAULT_WATERMARK_SIZE,
    Watermark,
    type WatermarkPosition,
    type WatermarkSize,
} from '../widget/watermark';
import { CellControls } from '../widget/cell-controls';
import { ChartContextMenu } from '../widget/context-menu';
import { WidgetHistory } from '../widget/history';
import type { RangePreset } from '../widget/bottombar';
import { indicatorLedger, ledgerEntryName, ledgerNativeType, type LedgerManifestEntry, type LedgerNativeEntry, type ResolvedIndicator } from '../widget/indicators';
import { inputDeltas, type InputValue, type SymbolPickerFn } from '../core/model/inputs';
import {
    legendActionsProviderFor,
    legendCalloutsProviderFor,
    drawingActionsProviderFor,
    resolveEngines,
    statePersistenceHandlers,
    type CellStateContext,
    type ExternalIndicatorEntry,
    type LegendActionDescriptor,
    type WidgetContext,
} from '../widget/contributions';
import { prefixedSymbol, type CellState } from '../state/document';
import { parseSymbol } from '../data/ProviderRegistry';
import { isExchangeTimezone, normalizeTimezone, resolveTimezone, timezoneMenuRows } from '../core/timezones';
import { applyPlotOverlayTokens } from '../ui';
import type { LocalizationOptions, MessageLike, Translator } from '../core/i18n/types';
import { msg } from '../core/i18n/message';
import { sourceText, textOf } from '../core/i18n/text';
import { nativeIndicatorEntry } from '../core/native-indicators/NativeIndicator';
import { priceStyleApplies } from '../chart-types/applicability';
import { priceStyleIds } from '../renderers/native/core/chartConfig';
import { STATUSLINE_PART_LABELS } from '../widget/statusline-model';
import {
    addPriceAlert,
    deletePriceAlert,
    isPriceAlertSoundEnabled,
    listPriceAlerts,
    markPriceAlertTriggered,
    onPriceAlertsChange,
    playPriceAlertSound,
    updatePriceAlertPrice,
    updatePriceAlertSound,
} from '../widget/price-alerts';

/** The cell's settings rows (the chart settings dialog renders them in the chart's language). */
const TEXT = {
    regularHours: msg('workspace.settings.regularHours', 'Regular hours (RTH)'),
    extendedHours: msg('workspace.settings.extendedHours', 'Extended hours (ETH)'),
    extendedColor: msg('workspace.settings.extendedColor', 'Extended hours'),
    premarketColor: msg('workspace.settings.premarketColor', 'Pre-market'),
    postmarketColor: msg('workspace.settings.postmarketColor', 'Post-market'),
    tradingSession: msg('workspace.settings.tradingSession', 'Trading session'),
    session: msg('workspace.settings.session', 'Session'),
    advanced: msg('workspace.settings.advanced', 'Advanced'),
    barsToFetch: msg('workspace.settings.barsToFetch', 'Bars to fetch'),
    timeZone: msg('workspace.settings.timeZone', 'Time zone'),
    timeZoneRow: msg('workspace.settings.timeZoneRow', 'Time zone'),
    watermark: msg('workspace.settings.watermark', 'Watermark'),
    symbolWatermark: msg('workspace.settings.symbolWatermark', 'Symbol watermark'),
    watermarkPosition: msg('workspace.settings.watermarkPosition', 'Watermark position'),
    posBottomLeft: msg('workspace.settings.watermarkBottomLeft', 'Bottom left'),
    posCenter: msg('workspace.settings.watermarkCenter', 'Center'),
    posTopLeft: msg('workspace.settings.watermarkTopLeft', 'Top left'),
    posTopRight: msg('workspace.settings.watermarkTopRight', 'Top right'),
    posBottomRight: msg('workspace.settings.watermarkBottomRight', 'Bottom right'),
    watermarkOpacity: msg('workspace.settings.watermarkOpacity', 'Watermark opacity'),
    watermarkSize: msg('workspace.settings.watermarkSize', 'Watermark size'),
    sizeSmall: msg('workspace.settings.watermarkSizeSmall', 'Small'),
    sizeMedium: msg('workspace.settings.watermarkSizeMedium', 'Medium'),
    sizeLarge: msg('workspace.settings.watermarkSizeLarge', 'Large'),
    replayWatermark: msg('workspace.settings.replayWatermark', 'Replay watermark'),
    statusLine: msg('workspace.settings.statusLine', 'Status line'),
    statusLineParts: msg('workspace.settings.statusLineParts', 'Status line'),
    indicators: msg('workspace.settings.indicators', 'Indicators'),
    indicatorTitles: msg('workspace.settings.indicatorTitles', 'Titles'),
    indicatorValues: msg('workspace.settings.indicatorValues', 'Values'),
    rightToolbar: msg('workspace.settings.rightToolbar', 'Right toolbar'),
    sidebarIcons: msg('workspace.settings.sidebarIcons', 'Icon colors'),
    sidebarOddColor: msg('workspace.settings.sidebarOddColor', 'Odd icon color'),
    sidebarEvenColor: msg('workspace.settings.sidebarEvenColor', 'Even icon color'),
    dockMagnification: msg('workspace.settings.dockMagnification', 'Dock magnification'),
    dockMagnifyEnable: msg('workspace.settings.dockMagnifyEnable', 'Hover magnification'),
    dockMagnifyPeak: msg('workspace.settings.dockMagnifyPeak', 'Magnification'),
    dockMagnifySize: msg('workspace.settings.dockMagnifySize', 'Spread size'),
    dockMagnifySmoothness: msg('workspace.settings.dockMagnifySmoothness', 'Smoothness'),
    toolbars: msg('workspace.settings.toolbars', 'Toolbars'),
    movableToolbarIcons: msg('workspace.settings.movableToolbarIcons', 'Movable toolbar icons'),
    easterEggs: msg('workspace.settings.easterEggs', 'Easter eggs'),
    easterBunny: msg('workspace.settings.easterBunny', 'Easter Bunny'),
    quoteMarquee: msg('workspace.settings.quoteMarquee', 'Quote marquee'),
    quoteMarqueeEnable: msg('workspace.settings.quoteMarqueeEnable', 'Show quote marquee'),
    quoteMarqueeText: msg('workspace.settings.quoteMarqueeText', 'Custom quote'),
    quoteMarqueePlaceholder: msg('workspace.settings.quoteMarqueePlaceholder', 'Enter scrolling quote…'),
    unitPx: msg('workspace.settings.unitPx', 'px'),
    builtIn: msg('workspace.indicators.builtIn', 'Built-in'),
    unavailableFallback: msg('workspace.data.unavailableFallback', '{symbol} is not available at {timeframe}. Showing {shown} instead.'),
    unavailable: msg('workspace.data.unavailable', '{symbol} is not available at {timeframe}.'),
    priceAlertTitle: msg('workspace.priceAlert.title', 'Price Alert'),
    priceAlertCrossed: msg('workspace.priceAlert.crossed', 'Crossed {price}'),
};

/** The seed/mutable market state of one cell (all optional — an empty cell parks).
 *  The SAME vocabulary as the widget's chart options: the workspace's top-level chart
 *  options provide every cell's default ({@link seedDefaults}), `cells` overrides per
 *  cell. `data`/`visibleRange` are boot-only (they seed the first load, never persist). */
export interface CellSeed {
    /** Bare ticker (provider resolved by declaration order) or `EXCHANGE:`-prefixed. */
    symbol?: string;
    timeframe?: string;
    priceStyle?: string;
    bars?: number;
    /** Trading session to show (markets that have one; `regular` is the default). */
    session?: string;
    /** Offline bars for this cell — replaces the provider (boot-only). */
    data?: OHLCV[];
    /** Initial visible window (boot-only). */
    visibleRange?: VisibleRangePreset | VisibleRange;
}

/** A destroyed cell's state, kept by the workspace pool so its slot restores later —
 *  the per-cell entry of the SHARED state document (`src/state/document.ts`). */
export type PooledCellState = CellState;

/** What a cell BOOTS from: a pooled state (restored slot) or an options seed — plus
 *  the boot-only extras a pooled state never carries (offline bars, initial window). */
export type CellBoot = Omit<PooledCellState, 'visibleRange'> & Pick<CellSeed, 'data' | 'visibleRange'>;

/** The per-cell SEED the workspace's top-level chart options provide — same words as
 *  the widget; `cells[id]` spreads over this. */
export function seedDefaults(opts: Pick<VelaOptions, 'symbol' | 'timeframe' | 'bars' | 'priceStyle' | 'session' | 'data' | 'visibleRange'>): CellSeed {
    return {
        symbol: opts.symbol,
        timeframe: opts.timeframe,
        bars: opts.bars,
        priceStyle: opts.priceStyle,
        session: opts.session,
        data: opts.data,
        visibleRange: opts.visibleRange,
    };
}

/** Chart options the workspace forwards VERBATIM to every cell's chart — the widget
 *  vocabulary minus what the grid manages itself: `height` (the grid sizes cells),
 *  `nativeBackend` (the WebGL budget policy, explicit value resolved upstream), the
 *  market/view seeds (those flow through {@link CellSeed}), and `drawings`' toolbar
 *  sub-key (see {@link cellDrawings}). */
export type CellChartDefaults = Pick<
    VelaOptions,
    'renderer' | 'defaultLanguage' | 'currentPriceLine' | 'logScale' | 'animations' | 'glow' | 'upColor' | 'downColor' | 'drawings' | 'settings' | 'priceAxis' | 'freePan'
>;

/** The {@link CellChartDefaults} pick of a workspace's options (pure, for the build). */
export function cellChartDefaults(opts: CellChartDefaults): CellChartDefaults {
    const { renderer, defaultLanguage, currentPriceLine, logScale, animations, glow, upColor, downColor, drawings, settings, priceAxis, freePan } = opts;
    return { renderer, defaultLanguage, currentPriceLine, logScale, animations, glow, upColor, downColor, drawings, settings, priceAxis, freePan };
}

/** The cell form of the shell's `drawings` option: everything passes through EXCEPT the
 *  toolbar — ONE shared bar serves the grid (per-cell bars would cost a 44px gutter
 *  each). An explicit `false` stays an opt-out (the headless `chart.drawings` API only). */
export function cellDrawings(opt: DrawingsOption | undefined): DrawingsOption {
    if (opt === false) return false;
    if (opt === true || opt == null) return { toolbar: false };
    return { ...opt, toolbar: false };
}

/** A cell's own look prefs as one bundle — the Status line tab's segment toggles (null
 *  when the shell runs without status lines) and indicator legend titles/values, plus
 *  the Symbol tab's watermark toggles. What the workspace's STYLE link mirrors across
 *  same-group cells, next to the renderer config. */
export interface CellStatusPrefs {
    parts: Record<StatuslinePart, boolean> | null;
    indicatorTitles: boolean;
    indicatorValues: boolean;
    watermark: boolean;
    watermarkPosition: WatermarkPosition;
    watermarkOpacity: number;
    watermarkSize: WatermarkSize;
    replayWatermark: boolean;
}

/** One entry of the shared indicator picker's native catalog, per cell. */
export interface CellNativeInfo {
    type: string;
    title: string;
    supported: boolean;
    present: boolean;
    beta?: boolean;
}

/** What every cell shares from the workspace. */
export interface CellDeps {
    /** THE shared market-data feed (one registry, one cache, for every cell). */
    feed: MarketDataFeed;
    /** Scripting-engine factories — instantiated PER CELL (a worker engine per cell). */
    engines: Record<string, () => ScriptingEngine>;
    /** The workspace's top-level chart options every cell's chart starts from. */
    chartDefaults: CellChartDefaults;
    /** The workspace's CURRENT localization — a cell built after a `setLocale` starts in it
     *  (absent = the chart defaults: English). */
    localization?(): LocalizationOptions;
    theme: VelaTheme;
    live: boolean;
    volume: boolean;
    statusline: boolean;
    watermark: boolean;
    /** Geometry backend for cells under the current layout (the WebGL budget policy). */
    nativeBackend: NativeBackend;
    /** Where the renderer mounts its MODAL dialogs (chart/indicator settings) — the
     *  workspace root, so dialogs center over the whole grid instead of one cell. */
    dialogHost: HTMLElement;
    /** Default symbol picker wired onto every cell's renderer for `input.symbol` controls
     *  (a host attachment can still override it via `chart.renderer.setSymbolPicker`). */
    symbolPicker?: SymbolPickerFn;
    /** The workspace-global display-timezone CHOICE — an IANA zone, or the exchange
     *  rule, which each cell resolves to its own market's zone ({@link ChartCell.applyTimezone}). */
    timezone(): string;
    /** Switch the workspace-global display timezone (a cell's time-axis menu). */
    setTimezone(zone: string): void;
    /** The live widget-context builder (per-cell context menus project contributed actions). */
    context(): WidgetContext;
    /** Workspace-provided built-in legend actions (e.g. open source code in Pine Editor). */
    legendBuiltinActions?(cellId: string): readonly LegendActionDescriptor[];
    /** Shared workspace right-sidebar alternating icon colors. */
    sidebarColors?: {
        get: () => { odd: string; even: string };
        set: (patch: { odd?: string; even?: string }) => void;
    };
    /** The shared manifest can no longer change instance sets: it resolved, or the
     *  workspace has no `indicators` option so nothing will ever resolve. Gates the
     *  ledger's pending fallback in `dehydrate` — once settled, a live empty set means
     *  "the user removed everything" and persists so. */
    manifestSettled(): boolean;
    /** Report a pointer-down/focus in this cell (the workspace sets it active). */
    activate(id: string): void;
    /** Whether the grid holds more than one cell — gates the cluster's maximize
     *  button and its drag handle (a lone chart has neither use). */
    multiCell(): boolean;
    /** Is this cell the one the workspace currently maximizes over the grid? */
    isMaximized(id: string): boolean;
    /** Maximize this cell over the whole grid, or restore the grid when it already is. */
    toggleMaximize(id: string): void;
    /** Drag-handle hit-test: the OTHER live cell under a viewport point (never `id`). */
    cellDragTarget(id: string, x: number, y: number): string | null;
    /** Live drop-target highlight while a grip drag is underway (null clears). */
    previewDropTarget(id: string | null): void;
    /** Commit a grip drag: the two cells trade slots in the grid. */
    dropCell(id: string, targetId: string): void;
    /** The cell's market changed in place (chrome/retention refresh upstream). */
    onMarketChanged(id: string): void;
    /** The cell's price style changed in place (topbar icon/menu refresh upstream). */
    onPriceStyleChanged(id: string): void;
    /** What the cell can draw changed with its symbol's facts — the drawn style, the greyed
     *  styles — while the chosen style did not: refresh the style chrome, nothing to save. */
    onPriceStyleShown?(id: string): void;
    /** The workspace's configured timeframe presets, for per-symbol availability checks. */
    timeframes?(): readonly string[];
    /** Per-symbol timeframe availability changed — refresh the timeframe chrome, nothing to save. */
    onTimeframesShown?(id: string): void;
    /** The cell's indicator ledger changed (count/picker refresh upstream). */
    onIndicatorsChanged(id: string): void;
    /** User/API indicator list or code changed on this cell (sync link mirrors upstream). */
    onIndicatorSyncChanged?(id: string): void;
    /** A Status line tab or watermark pref changed on this cell (the style link mirrors upstream). */
    onStatusPrefsChanged(id: string): void;
    /** Persistable per-cell state changed outside the market/indicator channels
     *  (bars budget, watermark/titles toggles) — the workspace debounces a save. */
    onStateDirty(): void;
    /** The shell's toast surface (unresolved-symbol notices land there). */
    toast(message: string, kind: 'info' | 'success' | 'error', durationMs?: number): void;
    /** Report a triggered price alert to the workspace alert log and toast surface. */
    onPriceAlertTriggered?(id: string, alert: { title: string; message: string; time: number }): void;
}

/** One live manifest/external instance and, when it deviates from declaration
 *  defaults, the values it was restored with or dropped holding. */
interface CellInstance {
    entry: ResolvedIndicator;
    handle: IndicatorHandle | null;
    /** The id the indicator runs under on the chart — recorded on the first add (host-
     *  supplied or minted) so an undo/redo resurrection re-adds it under the SAME id:
     *  whatever a host keyed on it (a document, an editor tab) keeps pointing at it. */
    id?: string;
    external?: boolean;
    /** True when added from Pine Editor / My Scripts without an external plugin id, so ChartCell persists it automatically. */
    customPersist?: boolean;
    values?: { inputs?: Record<string, InputValue>; props?: Record<string, InputValue> };
}

const CUSTOM_INDICATORS_EXT_KEY = 'vela.customIndicators';

export interface PersistedCustomIndicator {
    name: string;
    script: string;
    language?: string;
    inputs?: Record<string, InputValue>;
    props?: Record<string, InputValue>;
    hidden?: boolean;
}

/** Normalized per-cell indicator snapshot mirrored across cells when `sync.indicators` is active. */
export interface IndicatorSyncSnapshot {
    natives: LedgerNativeEntry[];
    manifest: LedgerManifestEntry[];
    custom: PersistedCustomIndicator[];
}

/** A native handle's ledger entry: the bare type, or type + input deltas + hidden flag. */
function nativeLedgerEntry(handle: IndicatorHandle): LedgerNativeEntry {
    const inputs = inputDeltas(handle.inputs, handle.inputValues());
    const hidden = !handle.visible;
    return inputs || hidden ? { type: handle.nativeType!, ...(inputs ? { inputs } : {}), ...(hidden ? { hidden: true } : {}) } : handle.nativeType!;
}

/** The handle's current input/prop DELTAS against declaration defaults (see `inputDeltas`). */
function instanceDeltas(handle: IndicatorHandle | null): { inputs?: Record<string, InputValue>; props?: Record<string, InputValue> } | undefined {
    if (!handle) return undefined;
    const inputs = inputDeltas(handle.inputs, handle.inputValues());
    const props = inputDeltas(handle.props, handle.propValues());
    return inputs || props ? { ...(inputs ? { inputs } : {}), ...(props ? { props } : {}) } : undefined;
}

/** The names the indicator picker's search matches for a native type besides its shown
 *  title: the title in English, and the short title (`RSI`) in `i18n`'s language and in
 *  English. */
/** A saved status-line parts bag as typed entries; parts it leaves out keep their default. */
function statuslinePartEntries(parts: CellState['statuslineParts']): Array<[StatuslinePart, boolean]> {
    return Object.entries(parts ?? {}).filter((e): e is [StatuslinePart, boolean] => typeof e[1] === 'boolean');
}

function nativeAliases(type: string, i18n: Translator | undefined): { aliases?: string[] } {
    const entry = nativeIndicatorEntry(type);
    if (!entry) return {};
    const names = [sourceText(entry.title)];
    if (entry.shortTitle !== undefined) names.push(textOf(i18n, entry.shortTitle), sourceText(entry.shortTitle));
    return { aliases: [...new Set(names)] };
}

export class ChartCell {
    /** The grid item this cell renders into (owned; removed on destroy). */
    readonly host: HTMLElement;
    /** This cell's unified app+drawings undo timeline (the shared Ctrl+Z routes here). */
    readonly history = new WidgetHistory(() => this.inner);
    /** Live manifest-indicator instances on this cell (the SAME entry may repeat).
     *  `external` marks instances added through the public seam (`ctx.addIndicator`)
     *  rather than the shell manifest — they share the undo/redo and picker plumbing
     *  but stay OUT of the persisted ledger (their names would never resolve against
     *  the manifest); persisting them is their plugin's job (`registerStatePersistence`). */
    readonly instances: CellInstance[] = [];
    /** The native-indicator catalog with this cell's live supported/present flags. */
    nativeCatalog: CellNativeInfo[] = [];
    /** Last crosshair position in this cell (the alt+H/alt+V shortcuts anchor here). */
    lastCrossTime: number | null = null;
    lastCrossPrice: number | null = null;
    /** The bottombar range chip this cell is framed on (null = none). */
    activeRangeId: string | null = null;
    /** Latched verdict of {@link sessionAvailable} (async metadata, sticky per symbol). */
    private sessionAvailableFlag = false;
    /** The symbol of the most recent metadata probe — an older one landing late is dropped. */
    private metadataProbeSymbol: string | null = null;
    /** Latched: the symbol's extended tape wraps midnight (an overnight roll market) —
     *  one extended-hours shading phase instead of the pre/post split. */
    private sessionOvernightFlag = false;
    /** Latched: the symbol's own trading zone (`SymbolInfo.timezone`) — what the exchange
     *  rule resolves to on this cell. Undefined until metadata lands or when none is declared. */
    private exchangeZone: string | undefined;
    /** Timeframe presets the active symbol's source cannot serve (greyed in pickers). */
    private unavailableTfs: string[] = [];

    private inner: Vela | null;
    /** The live app theme — seeded from deps, updated on `theme:changed` (the base the
     *  plot-overlay tokens re-derive from). */
    private appTheme: VelaTheme;
    private readonly statusline: Statusline | null;
    /** Keeps this cell's market badge on the symbol's real calendar (see {@link MarketStatusTracker}). */
    private readonly marketStatus: MarketStatusTracker | null;
    /** Keeps the session shading on the symbol's real calendar (see {@link SessionShadingTracker}). */
    private readonly sessionShading = new SessionShadingTracker((zones) => this.inner?.renderer.set('sessionZones', zones));
    private readonly watermark: Watermark | null;
    /** Bottom-center hover cluster, pinned to the price plot: drag handle, zoom in/out, maximize/restore, reset view. */
    private readonly cellControls: CellControls;
    private readonly priceAlertUnsubs: Array<() => void> = [];
    private lastAlertBarPrice: number | null = null;
    private lastAlertBarTime: number | null = null;
    private readonly contextMenu: ChartContextMenu;
    private readonly offMarket: () => void;
    /** The cell's durable market state — the seed vocabulary plus the venue mirror the
     *  persisted document carries (`provider` = the symbol's parsed prefix). */
    private state: CellSeed & Pick<CellState, 'provider'>;
    private manifest: readonly ResolvedIndicator[] = [];
    /** A restored ledger's manifest entry NAMES, waiting for the manifest to resolve
     *  (a pool/persisted cell can be built before the shared manifest has loaded). */
    private pendingManifestNames: LedgerManifestEntry[] | null = null;
    /** The volume auto-add rides the cell's first candles (`load:end`); until then the
     *  registry can't show it and the dehydrated ledger reports the INTENT instead. After
     *  them the chart itself reports an add still waiting for the symbol's facts. */
    private volumeMayBePending = true;
    /** Volume intent: the seed's ledger, else the workspace `volume` option — a
     *  rehydrated ledger overwrites it (see {@link applyIndicatorLedger}). */
    private volumeIntent: boolean;
    /** True when synced/restored state removed `volume` before initial load settled, so auto-volume is suppressed on arrival. */
    private suppressAutoVolume = false;
    /** Ids added by workspace indicator sync whose asynchronous `indicator:added` event must not re-propagate. */
    private readonly syncedAddedIds = new Set<string>();
    /** True while `applyIndicatorSyncSnapshot` converges this cell. */
    private applyingIndicatorSync = false;
    /** Sync mirror of the chart's native instances (id + type) — the removal handler
     *  looks the removed id up here to learn which type an undo must re-add. */
    private presentNatives: Array<{ id: string; type: string }> = [];
    private rangeBars = 0;
    private pendingRange: RangePreset | null = null;
    /** Last symbol we toasted "no provider serves this" for — once per symbol (the
     *  core re-reports on every provider-index settle). */
    private unresolvedToasted: string | null = null;
    /** The timeframe the chart RUNS for a symbol whose source refused the requested one
     *  (`data:unavailable`). The requested timeframe stays in `state.timeframe` — what the
     *  cell persists and the timeframe link shares — and returns on the next symbol, or
     *  ends with an explicit timeframe choice. Null while the chart runs what was asked. */
    private fallback: { symbol: string; timeframe: string } | null = null;
    /** The cell's third-party state bag (`ext` of the persisted per-chart state) —
     *  seeded from the boot/restored document, refreshed by handler `serialize` calls at
     *  dehydrate time. Entries with no registered handler this session ride along
     *  verbatim, so a document never loses a plugin's state in the plugin's absence. */
    private extState: Record<string, unknown> = {};
    private watermarkOn: boolean;
    private watermarkPosition: WatermarkPosition = DEFAULT_WATERMARK_POSITION;
    private watermarkOpacity: number = DEFAULT_WATERMARK_OPACITY;
    private watermarkSize: WatermarkSize = DEFAULT_WATERMARK_SIZE;
    private replayWatermarkOn: boolean;
    /** Indicator titles (this cell's in-chart legend rows) shown. */
    private indicatorTitlesOn = true;
    /** Plot values beside this cell's legend titles shown. */
    private indicatorValuesOn = true;
    /** Last known visible time window `{ from, to }`, so charts reopen where the user left off. */
    private lastVisibleRange?: { from: number; to: number };
    private destroyed = false;

    constructor(
        readonly id: string,
        gridHost: HTMLElement,
        seed: CellBoot,
        private readonly deps: CellDeps,
    ) {
        this.appTheme = deps.theme;
        // The canonical symbol form: pre-prefix pooled/persisted states carried the venue
        // in `provider` beside a bare symbol — weld them back together once, at boot.
        const symbol = prefixedSymbol(seed);
        this.state = {
            symbol,
            provider: parseSymbol(symbol ?? '').provider ?? undefined,
            timeframe: seed.timeframe,
            priceStyle: seed.priceStyle,
            bars: seed.bars,
            session: normalizeSession(seed.session),
        };
        if (seed.visibleRange && typeof seed.visibleRange === 'object' && Number.isFinite(seed.visibleRange.from) && Number.isFinite(seed.visibleRange.to) && seed.visibleRange.to > seed.visibleRange.from) {
            this.lastVisibleRange = { from: seed.visibleRange.from, to: seed.visibleRange.to };
        }
        const doc = gridHost.ownerDocument;
        this.host = doc.createElement('div');
        this.host.className = 'vela-cell';
        this.host.dataset.cellId = id;
        this.host.style.cssText = 'position:relative;overflow:hidden;';
        // Capture-phase: a press anywhere in the cell (canvas, legend, dialogs) activates it
        // before any inner handler consumes the event.
        this.host.addEventListener('pointerdown', () => this.deps.activate(id), true);
        this.host.addEventListener('focusin', () => this.deps.activate(id));
        gridHost.appendChild(this.host);

        this.inner = new Vela(
            this.host,
            {
                ...deps.chartDefaults,
                ...deps.localization?.(),
                symbol,
                timeframe: seed.timeframe,
                bars: seed.bars,
                priceStyle: seed.priceStyle,
                session: normalizeSession(seed.session),
                data: seed.data,
                visibleRange: seed.visibleRange,
                theme: deps.theme,
                live: deps.live,
                lazyHistory: true,
                // A RESTORED ledger is authoritative for the auto-added volume too: a
                // slot persisted without it must come back without it (fresh slots
                // keep the workspace default).
                volume: seed.indicators ? (seed.indicators.natives as LedgerNativeEntry[]).some((e) => ledgerNativeType(e) === 'volume') : deps.volume,
                nativeBackend: deps.nativeBackend,
                // The user's drawings option minus its toolbar: one SHARED bar serves
                // the whole workspace (per-cell bars would cost a 44px gutter each).
                drawings: cellDrawings(deps.chartDefaults.drawings),
                // The renderer's own Time zone row edits a resolved IANA zone; the cell
                // contributes the workspace picker instead (`time-zone`, with the
                // exchange rule — see pushSettingsSections).
                settings: { ...deps.chartDefaults.settings, hidden: [...(deps.chartDefaults.settings?.hidden ?? []), 'symbol.timezone'] },
            },
            { dataFeed: deps.feed },
        );
        for (const [language, make] of Object.entries(resolveEngines(deps.engines))) this.inner.registerEngine(language, make());
        // ONE attribution mark per WORKSPACE, not per cell: each cell disables its own
        // in-chart mark; the workspace mounts the single grid-level mark that satisfies
        // the NOTICE's equivalent-visible-attribution requirement.
        this.inner.renderer.set('attribution', false);
        // Modal dialogs (chart settings, indicator settings) escape the cell's
        // overflow clip and center over the whole grid.
        this.inner.renderer.set('dialogHost', deps.dialogHost);
        if (deps.symbolPicker) this.inner.renderer.setSymbolPicker(deps.symbolPicker);
        // Contributed legend-row actions — the row resolves on THIS cell's chart; the
        // context follows the workspace rule (built fresh per click, active-cell bound).
        this.inner.renderer.setLegendActions(legendActionsProviderFor(this.inner, () => deps.context(), deps.legendBuiltinActions?.(this.id)));
        this.inner.renderer.setLegendCallouts(legendCalloutsProviderFor(this.inner, () => deps.context()));
        this.inner.renderer.setDrawingActions(drawingActionsProviderFor(this.inner, () => deps.context()));
        // The cell owns ONE unified undo timeline (drawings + indicator ops), driven by
        // the workspace keymap. The drawings layer must not self-serve Ctrl+Z/Y or the
        // two histories desync (its preempt would pop the core drawing stack while the
        // keymap pops an unrelated cell entry).
        if (this.inner.renderer.supports('historyChords')) this.inner.renderer.set('historyChords', false);
        this.history.onChart(this.inner);
        // A config document can carry a time zone too (a template import, a headless
        // applyConfig) — mirror it back so the workspace bottom bar, the other cells and
        // the persisted state never disagree with this cell's axis. `renderer.set` is a
        // feature write, not an applyConfig, so adopting the value cannot loop. The
        // comparison is against the RESOLVED zone: under the exchange rule the renderer
        // legitimately holds the market's zone, and that must not read as a user edit
        // (which would demote the rule to that fixed zone).
        this.inner.renderer.onConfigChanged(() => {
            const zone = this.inner?.renderer.get('timezone');
            if (typeof zone === 'string' && normalizeTimezone(zone) !== normalizeTimezone(this.displayTimezone)) {
                this.deps.setTimezone(normalizeTimezone(zone));
            }
            // A document can carry the price style too (a template import): the renderer
            // is already showing it, so adopt it and re-project the chrome (topbar icon,
            // persisted state) — the `setPriceStyle` path never ran for it.
            const style = this.requestedPriceStyle;
            if (style !== (this.state.priceStyle ?? 'candles')) {
                this.state.priceStyle = style;
                this.deps.onPriceStyleChanged(this.id);
            }
            this.syncStatuslineColors(); // a settings edit may have recolored the active style
            this.syncPlotOverlayTokens(); // a background edit may have flipped the plot's luminance
            this.deps.onStateDirty();
        });
        // A live theme swap re-bases this cell's overlay tokens too (the workspace already
        // re-skins the shared chrome).
        this.inner.on('theme:changed', (t) => {
            this.appTheme = t;
            this.syncPlotOverlayTokens();
            this.syncStatuslineColors();
        });
        this.syncPlotOverlayTokens();
        // Pool restore: cosmetics + drawings round-trip (both validate untrusted input).
        if (seed.rendererConfig != null) this.inner.renderer.applyConfig(seed.rendererConfig);
        if (seed.drawings != null) this.inner.drawings.fromJSON(seed.drawings);
        // A restored ledger: natives re-add immediately (registry truth from here on);
        // manifest entries wait for setManifest (the shared manifest may still be
        // resolving) and stay reported by `dehydrate` until then, so an early snapshot
        // (persist flush racing the resolution) never wipes them.
        if (seed.indicators) {
            for (const entry of seed.indicators.natives as LedgerNativeEntry[]) {
                const handle = this.inner.addNativeIndicator(ledgerNativeType(entry));
                this.applyNativeLedgerEntry(handle, entry);
            }
            this.pendingManifestNames = [...seed.indicators.manifest] as LedgerManifestEntry[];
        }
        this.volumeIntent = seed.indicators ? seed.indicators.natives.some((e) => ledgerNativeType(e as LedgerNativeEntry) === 'volume') : deps.volume;
        // Third-party state rides in verbatim; the workspace triggers the handlers'
        // `restore` AFTER wiring the cell (restorePersistedExt) — a restore that adds
        // indicators must not call back into a workspace that doesn't know the cell yet.
        this.extState = { ...(seed.ext ?? {}) };
        // The volume auto-add rides the cell's first candles — from `load:end` on, the
        // registry (plus the chart's own pending read) is the whole truth and the
        // dehydrated ledger stops reporting intent.
        this.inner.on('load:end', () => {
            this.volumeMayBePending = false;
        });
        // A symbol nothing serves parks the load forever — say so instead of showing a
        // blank cell. Once per symbol: the core re-reports on every index settle.
        this.inner.on('data:unresolved', ({ symbol, providers }) => {
            if (this.unresolvedToasted === symbol) return;
            this.unresolvedToasted = symbol;
            const list = providers.length > 0 ? providers.join(', ') : 'none';
            this.deps.toast(`No registered provider serves "${symbol}" (registered: ${list})`, 'error', 6000);
        });
        // A source that refuses the requested timeframe for good: show the one it suggests.
        this.inner.on('data:unavailable', (e) => this.onDataUnavailable(e));
        // The symbol's facts landed (or a switch reset them): the chart already draws the
        // fallback of a style they rule out — re-project the style chrome (shown style,
        // greyed entries, status-line ink). The requested style is untouched.
        this.inner.on('symbol:facts', () => {
            this.syncStatuslineColors();
            this.deps.onPriceStyleShown?.(this.id);
        });
        // The loading affordance and the watermark never share the canvas.
        this.inner.on('load:start', ({ symbol }) => {
            this.watermark?.setLoading(true);
            // Probe the new symbol's metadata HERE rather than waiting for `market:changed`
            // (which fires only once the new bars are painted): the session toggle and the
            // exchange zone then settle while the bars load instead of a beat after them.
            // The committed pass below re-runs idempotently and remains the backstop.
            this.refreshSymbolMetadata(symbol);
        });
        this.inner.on('load:end', () => {
            this.watermark?.setLoading(false);
            this.refreshSessionShading(); // the first painted bars now define the exact range
        });
        this.inner.on('viewport:changed', (range) => {
            this.lastVisibleRange = { from: range.from, to: range.to };
            this.sessionShading.updateRange(range);
        });
        this.applyTimezone();

        this.indicatorTitlesOn = seed.indicatorTitles ?? true;
        if (!this.indicatorTitlesOn) this.inner.renderer.set('indicatorTitles', false);
        this.indicatorValuesOn = seed.indicatorValues ?? true;
        if (!this.indicatorValuesOn) this.inner.renderer.set('indicatorValues', false);
        this.watermarkOn = seed.watermark ?? deps.watermark;
        this.watermarkPosition = seed.watermarkPosition ?? DEFAULT_WATERMARK_POSITION;
        this.watermarkOpacity = seed.watermarkOpacity ?? DEFAULT_WATERMARK_OPACITY;
        this.watermarkSize = seed.watermarkSize ?? DEFAULT_WATERMARK_SIZE;
        this.replayWatermarkOn = seed.replayWatermark ?? true;
        this.watermark = deps.watermark ? new Watermark(this.host, symbol ?? '', seed.timeframe ?? '60', () => this.inner?.i18n) : null;
        if (!this.watermarkOn) this.watermark?.setVisible(false);
        if (this.watermarkPosition !== DEFAULT_WATERMARK_POSITION) this.watermark?.setPosition(this.watermarkPosition);
        if (this.watermarkOpacity !== DEFAULT_WATERMARK_OPACITY) this.watermark?.setOpacity(this.watermarkOpacity);
        if (this.watermarkSize !== DEFAULT_WATERMARK_SIZE) this.watermark?.setSize(this.watermarkSize);
        if (!this.replayWatermarkOn) this.watermark?.setReplayVisible(false);
        this.inner.on('replay:start', () => this.watermark?.setReplaying(true));
        this.inner.on('replay:end', () => this.watermark?.setReplaying(false));
        this.statusline = deps.statusline ? new Statusline(this.host, symbol ?? '', (sym) => this.inner?.data.symbolIcon(sym)) : null;
        this.statusline?.setMeta(seed.timeframe ?? '60', this.state.provider ?? '');
        for (const [part, visible] of statuslinePartEntries(seed.statuslineParts)) this.statusline?.setPartVisible(part, visible);
        this.statusline?.onChart(this.inner);
        // The status line's right-click menu: part toggles route through the cell so the
        // style link mirrors them; the chart toggle is the object tree's same eye seam.
        this.statusline?.attachMenu({
            setPart: (part, visible) => this.setStatuslinePart(part, visible),
            chartVisible: () => this.inner?.renderer.get('candleVisible') !== false,
            setChartVisible: (visible) => this.inner?.renderer.set('candleVisible', visible),
        });
        this.marketStatus = this.statusline ? new MarketStatusTracker((s) => this.statusline?.setMarketStatus(s)) : null;
        // The venue chip above is provisional (persisted/typed prefix): once the shared
        // feed's indexes settle, re-derive it from the DATA — a cell restored as
        // `edgx:AAPL` must come back up reading NASDAQ. The avatar re-resolves too: the
        // provider's icon resolver may only answer once its index is in.
        void this.inner.data.ready().then(() => {
            if (this.inner && this.state.symbol) {
                this.statusline?.setSymbol(this.state.symbol);
                this.statusline?.setMeta(this.timeframe, this.inner.data.displayPrefix(this.state.symbol) ?? this.state.provider ?? '');
            }
            this.refreshSymbolMetadata();
            if (this.inner && this.state.symbol) this.marketStatus?.track(this.inner.data, this.state.symbol);
        });
        this.syncStatuslineColors();
        this.cellControls = new CellControls(this.host, {
            chart: () => this.inner,
            reset: () => this.resetView(),
            multiCell: () => deps.multiCell(),
            isMaximized: () => deps.isMaximized(id),
            toggleMaximize: () => deps.toggleMaximize(id),
            dragTargetAt: (x, y) => deps.cellDragTarget(id, x, y),
            previewDrop: (target) => deps.previewDropTarget(target),
            dropOn: (target) => deps.dropCell(id, target),
        });
        this.contextMenu = new ChartContextMenu(this.host, {
            resetView: () => this.resetView(),
            timezone: () => this.deps.timezone(),
            setTimezone: (zone) => this.deps.setTimezone(zone),
            // Right-clicking activates the cell first (capture-phase pointerdown), so the
            // context the actions receive is this cell's — the active one.
            getContext: () => this.deps.context(),
            onAddPriceAlert: (price) => {
                if (!this.symbol) return;
                addPriceAlert(this.symbol, price);
            },
            onPickPriceAlert: () => this.inner?.renderer.setPriceAlertPicking?.(true),
        });
        this.contextMenu.onChart(this.inner);
        this.inner.renderer.onCrosshairMove((e) => {
            this.lastCrossTime = e.time;
            this.lastCrossPrice = e.price;
        });
        if (this.inner.renderer.onPriceAlertAdd) {
            this.priceAlertUnsubs.push(
                this.inner.renderer.onPriceAlertAdd((price) => {
                    if (this.symbol) addPriceAlert(this.symbol, price);
                }),
            );
        }
        if (this.inner.renderer.onPriceAlertMove) {
            this.priceAlertUnsubs.push(
                this.inner.renderer.onPriceAlertMove((id, price) => {
                    updatePriceAlertPrice(id, price);
                }),
            );
        }
        if (this.inner.renderer.onPriceAlertDelete) {
            this.priceAlertUnsubs.push(
                this.inner.renderer.onPriceAlertDelete((id) => {
                    deletePriceAlert(id);
                }),
            );
        }
        if (this.inner.renderer.onPriceAlertSoundToggle) {
            this.priceAlertUnsubs.push(
                this.inner.renderer.onPriceAlertSoundToggle((id, sound) => {
                    updatePriceAlertSound(id, sound);
                }),
            );
        }
        this.priceAlertUnsubs.push(onPriceAlertsChange(() => this.syncPriceAlerts()));
        this.priceAlertUnsubs.push(this.inner.on('bar', (bar) => this.checkPriceAlertCrossings(bar)));
        this.syncPriceAlerts();
        this.inner.on('indicator:added', ({ id }) => {
            if (this.suppressAutoVolume) {
                const added = this.inner?.indicators().find((h) => h.id === id);
                if (added?.nativeType === 'volume') {
                    this.suppressAutoVolume = false;
                    this.syncedAddedIds.delete(id);
                    this.history.silently(() => added.remove());
                    this.syncPresentNatives();
                    this.refreshNativeCatalog();
                    return;
                }
            }
            this.syncPresentNatives();
            this.refreshNativeCatalog();
        });
        this.inner.on('indicator:inputs', () => this.deps.onStateDirty());
        // A legend-eye toggle is a persistable choice like an input edit — without this
        // a hidden indicator came back visible on reload (nothing marked the doc dirty).
        this.inner.on('indicator:visibility', () => this.deps.onStateDirty());
        this.inner.on('indicator:removed', ({ id }) => {
            if (this.destroyed) return;
            // Out-of-band removals (legend ✕, object tree, middle-click, handle.remove())
            // must drop the matching manifest-instance ledger entry too — a stale entry
            // kept the name in the persisted document and resurrected the indicator on
            // reload — AND enter the undo timeline like a picker removal would. The picker
            // path splices/records first (so these lookups no-op there), and replays run
            // muted, so an undo/redo never re-records itself.
            const idx = this.instances.findIndex((it) => it.handle?.id === id);
            if (idx >= 0) {
                const snapshot = this.instances[idx]!;
                this.instances.splice(idx, 1);
                this.history.push({
                    undo: () => {
                        snapshot.handle = this.addToChart(snapshot.entry, snapshot.values);
                        this.instances.push(snapshot);
                        this.deps.onIndicatorsChanged(this.id);
                    },
                    redo: () => this.dropInstance(snapshot),
                });
            } else {
                // A native indicator left the registry — the sync mirror still knows its
                // type, which is what an undo must re-add. This is the SINGLE recording
                // site for native removals (picker, legend ✕, object tree). The redo
                // removes the instance the undo created, never "the one of that type" —
                // a multi-instance type may have siblings on the chart.
                const gone = this.presentNatives.find((n) => n.id === id);
                if (gone) {
                    const { type } = gone;
                    let revived: IndicatorHandle | null = null;
                    this.history.push({
                        undo: () => {
                            revived = this.inner?.addNativeIndicator(type) ?? null;
                            this.refreshNativeCatalog();
                        },
                        redo: () => {
                            revived?.remove();
                            revived = null;
                            this.refreshNativeCatalog();
                        },
                    });
                }
            }
            this.syncPresentNatives();
            this.refreshNativeCatalog();
        });
        this.syncPresentNatives();
        this.refreshNativeCatalog();

        // HOST settings sections — the same set the widget contributes, per cell
        // (the shared topbar gear opens the ACTIVE cell's dialog).
        this.pushSettingsSections();

        // The committed bookkeeping seam: every market change — cell setters, sync links,
        // or host code calling chart.setMarket directly — lands here and updates the cell
        // state + overlays, then notifies the workspace (chrome projection, retention).
        // The cell setters ALSO project optimistically before the load (see projectMarket);
        // this pass re-runs idempotently and adds the data-dependent bookkeeping.
        this.offMarket = this.inner.on('market:changed', ({ symbol, timeframe }) => {
            this.projectMarket(symbol, timeframe);
            this.refreshNativeCatalog(); // per-symbol support flags may differ
            this.refreshSymbolMetadata(); // the new symbol may (not) have sessions, and its own zone
            if (this.inner) this.marketStatus?.track(this.inner.data, symbol); // …and its own market clock
            this.deps.onMarketChanged(this.id);
        });
    }

    /**
     * Project a market identity into the cell state and its display overlays (watermark,
     * statusline), WITHOUT the data-dependent bookkeeping. Runs twice per user pick: once
     * optimistically from the cell setters — the labels reflect the pick immediately, not
     * after the bars load — and again from `market:changed` (the committed pass, and the
     * only pass for host `chart.setMarket` calls). Idempotent, so the double run converges.
     */
    private projectMarket(symbol: string, timeframe: string): void {
        // Any market other than the fallback's ends it — a host switching the chart directly
        // included: the timeframe the chart then runs is the cell's own.
        if (this.fallback && (this.fallback.symbol !== symbol || this.fallback.timeframe !== timeframe)) this.fallback = null;
        this.state.symbol = symbol;
        this.state.provider = parseSymbol(symbol).provider ?? undefined;
        if (!this.fallback) this.state.timeframe = timeframe;
        this.state.session = normalizeSession(this.inner?.market.session);
        const descMatch = this.inner?.data.symbols().find((s) => s.ticker.toUpperCase() === parseSymbol(symbol).ticker.toUpperCase())?.description;
        this.watermark?.update(symbol, timeframe, descMatch);
        this.statusline?.setSymbol(symbol);
        this.statusline?.setMeta(timeframe, this.inner?.data.displayPrefix(symbol) ?? this.state.provider ?? '');
        if (this.inner) this.statusline?.onChart(this.inner); // drop the old market's resting OHLC
        this.lastAlertBarPrice = null;
        this.lastAlertBarTime = null;
        this.syncPriceAlerts();
    }

    /**
     * Does this cell's market HAVE sessions (RTH/ETH meaningful)? Derived from the
     * symbol's own metadata (`syminfo.session !== '24x7'`), asynchronously — the
     * workspace re-projects the shared bottombar when the verdict lands or changes.
     */
    get sessionAvailable(): boolean {
        return this.sessionAvailableFlag;
    }

    /** This cell's shown session (`regular` when unset — the provider default). */
    get session(): MarketSession {
        return normalizeSession(this.state.session) ?? 'regular';
    }

    /** Switch this cell's shown session in place (a reload — RTH and ETH are different bars). */
    setSession(session: MarketSession): void {
        if (session === this.session) return;
        this.state.session = session;
        this.deps.onStateDirty();
        void this.inner?.setMarket({ session });
    }

    /**
     * The symbol's own trading zone, once its metadata has landed — what the exchange
     * rule resolves to on this cell (the workspace labels the shared bottom bar with the
     * ACTIVE cell's). Undefined = unknown or undeclared (the rule then renders UTC).
     */
    get exchangeTimezone(): string | undefined {
        return this.exchangeZone;
    }

    /** The IANA zone this cell's axis renders in: the workspace choice, resolved. */
    get displayTimezone(): string {
        return resolveTimezone(this.deps.timezone(), this.exchangeZone);
    }

    /**
     * Push the resolved zone to the renderer — on the workspace choice changing, and on
     * this cell's market zone changing under the exchange rule. Skips the write when the
     * renderer already holds it (its config default is the bare `'UTC'` alias).
     */
    applyTimezone(): void {
        const chart = this.inner;
        if (!chart) return;
        const zone = this.displayTimezone;
        const current = chart.renderer.get('timezone');
        // A renderer without the feature reads `undefined` — treat it as the default so a
        // UTC workspace never issues a write it would only warn about.
        const held = typeof current === 'string' && current ? current : 'UTC';
        if (normalizeTimezone(held) === normalizeTimezone(zone)) return;
        chart.renderer.set('timezone', zone);
    }

    /** Re-read the symbol's metadata: session posture (RTH/ETH toggle, shading) and its
     *  trading zone (the exchange rule). Async — the workspace re-projects when a verdict lands. */
    private refreshSymbolMetadata(symbol = this.state.symbol, retry = true): void {
        const chart = this.inner;
        if (!chart || !symbol) return;
        this.metadataProbeSymbol = symbol; // last ask wins — a slow probe must not overwrite a newer verdict
        void chart.data.symbolInfo(symbol).then((si) => {
            if (this.inner !== chart || this.metadataProbeSymbol !== symbol) return;
            if (si === undefined && retry) {
                // Nothing resolved the symbol yet: the EARLY pass can precede the provider
                // indexes (the bar load itself awaits them, which is why the committed pass
                // never saw this). Ask again once they settle, then give up — the
                // `market:changed` pass is the backstop.
                void chart.data.ready().then(() => {
                    if (this.inner === chart && this.metadataProbeSymbol === symbol) this.refreshSymbolMetadata(symbol, false);
                });
                return;
            }
            // The cell's own state may not carry this symbol yet — host code calling
            // `chart.setMarket` directly projects it only at `market:changed`, and the
            // overlays below (shading, settings) read the cell state. That pass follows.
            if (this.state.symbol !== symbol) return;
            if (typeof si?.description === 'string' && si.description.trim()) {
                this.watermark?.update(symbol, this.state.timeframe ?? '60', si.description);
            }
            const available = typeof si?.session === 'string' && si.session !== '' && si.session !== '24x7';
            const overnight = parseSessionSpec(si)?.overnight === true;
            const zone = typeof si?.timezone === 'string' && si.timezone !== '' ? si.timezone : undefined;
            const zoneChanged = zone !== this.exchangeZone;
            if (zoneChanged) {
                this.exchangeZone = zone;
                this.applyTimezone(); // a no-op unless the workspace follows the exchange
            }
            if (available !== this.sessionAvailableFlag || overnight !== this.sessionOvernightFlag || zoneChanged) {
                this.sessionAvailableFlag = available;
                this.sessionOvernightFlag = overnight;
                this.deps.onMarketChanged(this.id); // re-project the shared bottombar toggle + zone label
                this.pushSettingsSections(); // the Trading session group follows the symbol
            }
            this.refreshSessionShading();
            void this.refreshTimeframeAvailability(chart, symbol, si);
        });
    }

    /** Compute which workspace timeframe presets are unavailable for `(symbol, si)` and notify
     *  the shell if the set changed. Checks registered series adapters first, then symbol metadata. */
    private async refreshTimeframeAvailability(chart: Vela, symbol: string, si: SymbolInfo | undefined): Promise<void> {
        const list = this.deps.timeframes?.();
        if (!list || list.length === 0) return;
        const resolved = chart.data.resolve(symbol);
        const provider = resolved ? chart.data.providerInstance(resolved.provider) : undefined;
        const providerInfo = provider?.info?.();
        const providerHasTicks = providerInfo?.supportedTimeframes?.some((t) => isTickTimeframe(t)) === true;
        const siList = si?.timeframes?.list?.map((t) => chartTimeframeOf(t)).filter((t): t is string => t !== null);
        const siFinestMs = si?.timeframes?.finest !== undefined ? timeframeMs(si.timeframes.finest) : NaN;
        const siHasTicks = si?.timeframes?.ticks === true || si?.['has_ticks'] === true;

        const next: string[] = [];
        for (const tf of list) {
            const adapter = resolved && provider ? matchSeriesAdapter(tf, provider, resolved.provider) : undefined;
            if (adapter?.supports && resolved && provider) {
                let ok = true;
                try {
                    ok = await adapter.supports(
                        {
                            providerName: resolved.provider,
                            provider,
                            ticker: resolved.ticker,
                            session: this.session,
                            symbolInfo: async () => si,
                        },
                        tf,
                    );
                } catch {
                    ok = false;
                }
                if (this.inner !== chart || this.metadataProbeSymbol !== symbol) return;
                if (!ok) next.push(tf);
                continue;
            }
            if (isTickTimeframe(tf)) {
                const inList = siList?.includes(chartTimeframeOf(tf) ?? tf) === true;
                if (si !== undefined && !siHasTicks && !inList && !providerHasTicks) next.push(tf);
                continue;
            }
            if (siList) {
                const canon = chartTimeframeOf(tf) ?? tf;
                if (!siList.includes(canon)) next.push(tf);
            } else if (Number.isFinite(siFinestMs)) {
                const tfMs = timeframeMs(tf);
                if (Number.isFinite(tfMs) && tfMs < siFinestMs) next.push(tf);
            }
        }
        if (this.inner !== chart || this.metadataProbeSymbol !== symbol) return;
        const same = next.length === this.unavailableTfs.length && next.every((v, i) => v === this.unavailableTfs[i]);
        if (same) return;
        this.unavailableTfs = next;
        this.deps.onTimeframesShown?.(this.id);
    }

    /** (Re)derive the pre/post-market shading bands for this cell's market. The bands
     *  expand locally from the symbol's session vocabulary, so they paint as soon as
     *  metadata is known and follow any pan depth without provider round trips. */
    private refreshSessionShading(): void {
        const chart = this.inner;
        const symbol = this.state.symbol;
        if (!chart || !symbol) return;
        const now = Date.now();
        const requestedSpan = Math.max(this.state.bars ?? 1000, this.rangeBars) * timeframeMs(this.timeframe);
        const fallbackSpan = Number.isFinite(requestedSpan) ? Math.max(3 * 86_400_000, requestedSpan) : 3 * 86_400_000;
        const range = chart.getVisibleRange() ?? { from: now - fallbackSpan, to: now };
        this.sessionShading.track(chart.data, symbol, { session: this.session, timeframe: this.timeframe, range });
    }

    /** The session-shade colors live in the renderer CONFIG (persisted with it, edited
     *  live by the dialog swatch) — the cell only proxies them into its settings rows. */
    private sessionShadeColor(key: 'premarketColor' | 'postmarketColor' | 'extendedColor'): string {
        const cfg = this.inner?.renderer.getConfig() as { sessions?: Record<string, unknown> } | null | undefined;
        const v = cfg?.sessions?.[key];
        return typeof v === 'string' ? v : '';
    }

    private setSessionShadeColor(key: 'premarketColor' | 'postmarketColor' | 'extendedColor', color: string): void {
        this.inner?.renderer.applyConfig({ sessions: { [key]: color } });
        this.deps.onStateDirty(); // the colors persist with the renderer config document
    }

    /**
     * (Re)contribute this cell's settings-dialog sections: status line parts, the
     * per-cell fetch depth, the watermark toggle, and — only while the cell's symbol
     * HAS sessions — the Trading session group (RTH/ETH switch + the session shading
     * colors: pre/post-market on day-split tapes, one extended-hours swatch on
     * overnight roll markets) inside the Symbol tab. Bars/watermark/titles are
     * persistable cell state; a depth-only reload is silent, so mark dirty here.
     * Re-run whenever a gate changes (the dialog reads the sections on open).
     */
    private pushSettingsSections(): void {
        const chart = this.inner;
        if (!chart) return;
        const shadeRows = this.sessionOvernightFlag
            ? [
                  {
                      kind: 'color' as const,
                      label: TEXT.extendedColor,
                      id: 'extended-color',
                      get: () => this.sessionShadeColor('extendedColor'),
                      set: (v: string) => this.setSessionShadeColor('extendedColor', v),
                  },
              ]
            : [
                  {
                      kind: 'color' as const,
                      label: TEXT.premarketColor,
                      id: 'premarket-color',
                      get: () => this.sessionShadeColor('premarketColor'),
                      set: (v: string) => this.setSessionShadeColor('premarketColor', v),
                  },
                  {
                      kind: 'color' as const,
                      label: TEXT.postmarketColor,
                      id: 'postmarket-color',
                      get: () => this.sessionShadeColor('postmarketColor'),
                      set: (v: string) => this.setSessionShadeColor('postmarketColor', v),
                  },
              ];
        // The `id` fields are the sections' stable visibility ids (`settings.hidden`,
        // docs/user/options.md) — same reserved ids as the widget's sections.
        const sessionSection = {
            title: TEXT.tradingSession,
            id: 'trading-session',
            placement: 'symbol' as const,
            rows: [
                {
                    kind: 'select' as const,
                    label: TEXT.session,
                    id: 'session',
                    options: [
                        ['regular', TEXT.regularHours],
                        ['extended', TEXT.extendedHours],
                    ] as const,
                    get: () => (this.session === 'extended' ? 'extended' : 'regular'),
                    set: (v: string) => this.setSession(v === 'extended' ? 'extended' : 'regular'),
                },
                ...shadeRows,
            ],
        };
        const advanced = {
            title: TEXT.advanced,
            id: 'advanced',
            placement: 'end' as const,
            rows: [
                {
                    kind: 'select' as const,
                    label: TEXT.barsToFetch,
                    id: 'bars',
                    options: ['500', '1000', '2000', '5000', '10000', '20000', '50000', '60000', '80000', '100000'],
                    get: () => String(this.state.bars ?? 1000),
                    set: (v: string) => {
                        this.state.bars = Number(v);
                        this.deps.onStateDirty();
                        void this.inner?.setMarket({ bars: Math.max(this.state.bars, this.rangeBars) });
                    },
                },
            ],
        };
        // Replaces the renderer's Time zone group (hidden at construction): the same rows
        // as the bottom bar — UTC, the exchange rule, the catalog — writing the workspace
        // CHOICE, so picking Exchange never reaches the renderer as a zone.
        const timezoneSection = {
            title: TEXT.timeZone,
            id: 'time-zone',
            placement: 'symbol' as const,
            rows: [
                {
                    kind: 'select' as const,
                    label: TEXT.timeZoneRow,
                    id: 'zone',
                    options: timezoneMenuRows(this.deps.timezone(), chart.i18n).map((r) => [r.value, r.label] as const),
                    get: () => {
                        const choice = this.deps.timezone();
                        return isExchangeTimezone(choice) ? choice : normalizeTimezone(choice);
                    },
                    set: (v: string) => this.deps.setTimezone(v),
                },
            ],
        };
        const watermarkSection = {
            title: TEXT.watermark,
            id: 'watermark',
            placement: 'symbol' as const,
            rows: [
                {
                    kind: 'toggle' as const,
                    label: TEXT.symbolWatermark,
                    id: 'visible',
                    get: () => this.watermarkOn,
                    set: (v: boolean) => this.setWatermarkVisible(v),
                },
                {
                    kind: 'select' as const,
                    label: TEXT.watermarkPosition,
                    id: 'position',
                    options: [
                        ['bottom-left', TEXT.posBottomLeft],
                        ['center', TEXT.posCenter],
                        ['top-left', TEXT.posTopLeft],
                        ['top-right', TEXT.posTopRight],
                        ['bottom-right', TEXT.posBottomRight],
                    ] as const,
                    get: () => this.watermarkPosition,
                    set: (v: string) => this.setWatermarkPosition(v as WatermarkPosition),
                },
                {
                    kind: 'select' as const,
                    label: TEXT.watermarkOpacity,
                    id: 'opacity',
                    options: [
                        ['0.05', '5%'],
                        ['0.08', '8%'],
                        ['0.12', '12%'],
                        ['0.18', '18%'],
                        ['0.25', '25%'],
                        ['0.35', '35%'],
                    ] as const,
                    get: () => String(this.watermarkOpacity),
                    set: (v: string) => {
                        const parsed = Number(v);
                        if (Number.isFinite(parsed)) this.setWatermarkOpacity(parsed);
                    },
                },
                {
                    kind: 'select' as const,
                    label: TEXT.watermarkSize,
                    id: 'size',
                    options: [
                        ['sm', TEXT.sizeSmall],
                        ['md', TEXT.sizeMedium],
                        ['lg', TEXT.sizeLarge],
                    ] as const,
                    get: () => this.watermarkSize,
                    set: (v: string) => this.setWatermarkSize(v as WatermarkSize),
                },
                {
                    kind: 'toggle' as const,
                    label: TEXT.replayWatermark,
                    id: 'replay',
                    get: () => this.replayWatermarkOn,
                    set: (v: boolean) => this.setReplayWatermarkVisible(v),
                },
            ],
        };
        const sections: Array<{ title: MessageLike; rows: readonly unknown[]; placement?: 'after-symbol' | 'end' | 'symbol' | 'canvas'; id?: string }> = [];
        if (this.statusline) {
            const sl = this.statusline;
            sections.push({
                title: TEXT.statusLine,
                id: 'status-line',
                rows: [
                    { kind: 'heading', label: TEXT.statusLineParts, id: 'parts' },
                    {
                        kind: 'toggle',
                        label: STATUSLINE_PART_LABELS.name,
                        id: 'name',
                        get: () => sl.partVisible('name'),
                        set: (v: boolean) => this.setStatuslinePart('name', v),
                    },
                    {
                        kind: 'toggle',
                        label: STATUSLINE_PART_LABELS.market,
                        id: 'market',
                        get: () => sl.partVisible('market'),
                        set: (v: boolean) => this.setStatuslinePart('market', v),
                    },
                    {
                        kind: 'toggle',
                        label: STATUSLINE_PART_LABELS.ohlc,
                        id: 'ohlc',
                        get: () => sl.partVisible('ohlc'),
                        set: (v: boolean) => this.setStatuslinePart('ohlc', v),
                    },
                    {
                        kind: 'toggle',
                        label: STATUSLINE_PART_LABELS.change,
                        id: 'change',
                        get: () => sl.partVisible('change'),
                        set: (v: boolean) => this.setStatuslinePart('change', v),
                    },
                    { kind: 'heading', label: TEXT.indicators, id: 'indicators' },
                    {
                        kind: 'toggle',
                        label: TEXT.indicatorTitles,
                        id: 'indicator-titles',
                        get: () => this.indicatorTitlesOn,
                        set: (v: boolean) => this.setIndicatorTitlesVisible(v),
                    },
                    {
                        kind: 'toggle',
                        label: TEXT.indicatorValues,
                        id: 'indicator-values',
                        get: () => this.indicatorValuesOn,
                        set: (v: boolean) => this.setIndicatorValuesVisible(v),
                    },
                ],
            });
        }
        sections.push(advanced, timezoneSection);
        if (this.sessionAvailableFlag) sections.push(sessionSection);
        sections.push(watermarkSection);
        if (this.deps.sidebarColors) {
            const sc = this.deps.sidebarColors;
            sections.push({
                title: TEXT.rightToolbar,
                id: 'right-toolbar',
                placement: 'after-symbol',
                rows: [
                    { kind: 'heading', label: TEXT.sidebarIcons, id: 'icon-colors' },
                    {
                        kind: 'color',
                        label: TEXT.sidebarOddColor,
                        id: 'odd-color',
                        get: () => sc.get().odd,
                        set: (v: string) => sc.set({ odd: v }),
                    },
                    {
                        kind: 'color',
                        label: TEXT.sidebarEvenColor,
                        id: 'even-color',
                        get: () => sc.get().even,
                        set: (v: string) => sc.set({ even: v }),
                    },
                ],
            });
        }
        sections.push({
            title: TEXT.dockMagnification,
            id: 'dock-magnification',
            placement: 'canvas',
            rows: [
                {
                    kind: 'toggle',
                    label: TEXT.dockMagnifyEnable,
                    id: 'enabled',
                    get: () => getDockMagnifySettings().enabled,
                    set: (v: boolean) => setDockMagnifySettings({ enabled: v }),
                },
                {
                    kind: 'slider',
                    label: TEXT.dockMagnifyPeak,
                    id: 'magnification',
                    min: 100,
                    max: 200,
                    step: 5,
                    unit: '%',
                    get: () => getDockMagnifySettings().magnification,
                    set: (v: number) => setDockMagnifySettings({ magnification: v }),
                },
                {
                    kind: 'slider',
                    label: TEXT.dockMagnifySize,
                    id: 'size',
                    min: 50,
                    max: 220,
                    step: 5,
                    unit: TEXT.unitPx,
                    get: () => getDockMagnifySettings().size,
                    set: (v: number) => setDockMagnifySettings({ size: v }),
                },
                {
                    kind: 'slider',
                    label: TEXT.dockMagnifySmoothness,
                    id: 'smoothness',
                    min: 10,
                    max: 100,
                    step: 2,
                    unit: '%',
                    get: () => getDockMagnifySettings().smoothness,
                    set: (v: number) => setDockMagnifySettings({ smoothness: v }),
                },
            ],
        });
        sections.push({
            title: TEXT.toolbars,
            id: 'toolbars',
            placement: 'canvas',
            rows: [
                {
                    kind: 'toggle',
                    label: TEXT.movableToolbarIcons,
                    id: 'movable-icons',
                    get: () => getToolbarDragEnabled(),
                    set: (v: boolean) => setToolbarDragEnabled(v),
                },
            ],
        });
        sections.push({
            title: TEXT.easterEggs,
            id: 'easter-eggs',
            placement: 'canvas',
            rows: [
                {
                    kind: 'toggle',
                    label: TEXT.easterBunny,
                    id: 'easter-bunny',
                    get: () => getEasterBunnyEnabled(),
                    set: (v: boolean) => setEasterBunnyEnabled(v),
                },
            ],
        });
        sections.push({
            title: TEXT.quoteMarquee,
            id: 'quote-marquee',
            placement: 'canvas',
            rows: [
                {
                    kind: 'toggle',
                    label: TEXT.quoteMarqueeEnable,
                    id: 'enabled',
                    get: () => getQuoteMarqueeSettings().enabled,
                    set: (v: boolean) => setQuoteMarqueeSettings({ enabled: v }),
                },
                {
                    kind: 'text',
                    label: TEXT.quoteMarqueeText,
                    placeholder: TEXT.quoteMarqueePlaceholder,
                    id: 'quote',
                    get: () => getQuoteMarqueeSettings().quote,
                    set: (v: string) => setQuoteMarqueeSettings({ quote: v }),
                },
            ],
        });
        chart.renderer.setSettingsSections(sections);
    }

    /** Show/hide this cell's symbol watermark (persisted per cell). */
    setWatermarkVisible(visible: boolean): void {
        this.watermarkOn = visible;
        this.watermark?.setVisible(visible);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** Reposition this cell's symbol watermark inside the price pane (persisted per cell). */
    setWatermarkPosition(position: WatermarkPosition): void {
        this.watermarkPosition = position;
        this.watermark?.setPosition(position);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** Set this cell's symbol watermark opacity (persisted per cell). */
    setWatermarkOpacity(opacity: number): void {
        this.watermarkOpacity = opacity;
        this.watermark?.setOpacity(opacity);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** Set this cell's symbol watermark size preset (persisted per cell). */
    setWatermarkSize(size: WatermarkSize): void {
        this.watermarkSize = size;
        this.watermark?.setSize(size);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** Show/hide the "Replay" line under this cell's watermark while it replays (persisted per cell). */
    setReplayWatermarkVisible(visible: boolean): void {
        this.replayWatermarkOn = visible;
        this.watermark?.setReplayVisible(visible);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** Show/hide this cell's indicator titles — the in-chart legend rows (persisted per cell). */
    setIndicatorTitlesVisible(visible: boolean): void {
        this.indicatorTitlesOn = visible;
        this.inner?.renderer.set('indicatorTitles', visible);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** Show/hide the plot values beside this cell's legend titles (persisted per cell). */
    setIndicatorValuesVisible(visible: boolean): void {
        this.indicatorValuesOn = visible;
        this.inner?.renderer.set('indicatorValues', visible);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** Show/hide one status-line segment (the settings dialog's Status line tab). */
    private setStatuslinePart(part: StatuslinePart, visible: boolean): void {
        this.statusline?.setPartVisible(part, visible);
        this.deps.onStateDirty();
        this.deps.onStatusPrefsChanged(this.id);
    }

    /** This cell's Status line tab and watermark prefs as one bundle (see {@link CellStatusPrefs}). */
    statusPrefs(): CellStatusPrefs {
        const sl = this.statusline;
        return {
            parts: sl
                ? { logo: sl.partVisible('logo'), name: sl.partVisible('name'), market: sl.partVisible('market'), ohlc: sl.partVisible('ohlc'), change: sl.partVisible('change') }
                : null,
            indicatorTitles: this.indicatorTitlesOn,
            indicatorValues: this.indicatorValuesOn,
            watermark: this.watermarkOn,
            watermarkPosition: this.watermarkPosition,
            watermarkOpacity: this.watermarkOpacity,
            watermarkSize: this.watermarkSize,
            replayWatermark: this.replayWatermarkOn,
        };
    }

    /** Converge this cell's Status line tab and watermark prefs to `prefs` — the
     *  follower half of the workspace's style link. Idempotent: matching values change
     *  nothing, so a propagated echo dies on its own. */
    applyStatusPrefs(prefs: CellStatusPrefs): void {
        if (prefs.parts && this.statusline) {
            for (const part of Object.keys(prefs.parts) as StatuslinePart[]) {
                if (this.statusline.partVisible(part) !== prefs.parts[part]) this.statusline.setPartVisible(part, prefs.parts[part]);
            }
        }
        if (prefs.indicatorTitles !== this.indicatorTitlesOn) this.setIndicatorTitlesVisible(prefs.indicatorTitles);
        if (prefs.indicatorValues !== this.indicatorValuesOn) this.setIndicatorValuesVisible(prefs.indicatorValues);
        if (prefs.watermark !== this.watermarkOn) this.setWatermarkVisible(prefs.watermark);
        if (prefs.watermarkPosition !== this.watermarkPosition) this.setWatermarkPosition(prefs.watermarkPosition);
        if (prefs.watermarkOpacity !== this.watermarkOpacity) this.setWatermarkOpacity(prefs.watermarkOpacity);
        if (prefs.watermarkSize !== this.watermarkSize) this.setWatermarkSize(prefs.watermarkSize);
        if (prefs.replayWatermark !== this.replayWatermarkOn) this.setReplayWatermarkVisible(prefs.replayWatermark);
    }

    /** The LIVE chart of this cell — never cache it across a layout change (the cell's
     *  identity is what endures; the chart dies with the cell). */
    get chart(): Vela {
        if (!this.inner) throw new Error(`[vela] cell "${this.id}" is destroyed`);
        return this.inner;
    }

    /** Re-read the cell's own chrome (status line, watermark, view controls, settings rows,
     *  native indicator names) in the chart's language, after `chart.setLocale`. */
    relocalize(): void {
        if (!this.inner) return;
        this.statusline?.relocalize();
        this.watermark?.relocalize();
        this.cellControls.refresh();
        this.pushSettingsSections();
        this.refreshNativeCatalog();
    }

    get symbol(): string {
        return this.state.symbol ?? '';
    }

    /** Latest live price shown on this cell's chart status line, or null when unloaded. */
    currentPrice(): number | null {
        return this.statusline?.currentPrice() ?? null;
    }

    /** The timeframe the chart shows — the requested one, or the fallback while the symbol's
     *  source refuses it (what the topbar shows). */
    get timeframe(): string {
        return this.fallback?.timeframe ?? this.state.timeframe ?? '60';
    }

    /** The timeframe the user asked for — what the cell persists and the timeframe link
     *  shares. Differs from {@link timeframe} while the symbol's source refuses it. */
    get requestedTimeframe(): string {
        return this.state.timeframe ?? '60';
    }

    /** The price style the chart draws — the requested one, or its close-based fallback while
     *  the symbol's data cannot draw it (what the topbar shows). */
    get priceStyle(): string {
        const shown = this.inner?.renderer.get('shownPriceStyle');
        return typeof shown === 'string' ? shown : this.requestedPriceStyle;
    }

    /** The price style the user chose — what the cell persists. Differs from
     *  {@link priceStyle} while the symbol's data cannot draw it (`SymbolInfo.ohlc: false`
     *  rules out candles, bars and Heikin Ashi); it comes back on the next symbol that can. */
    get requestedPriceStyle(): string {
        const live = this.inner?.renderer.get('priceStyle');
        return typeof live === 'string' ? live : (this.state.priceStyle ?? 'candles');
    }

    /** The timeframe presets the cell's current symbol cannot serve (greyed in pickers). */
    unavailableTimeframes(): readonly string[] {
        return this.unavailableTfs;
    }

    /** The style ids the symbol's data cannot draw — greyed in the style pickers. Empty while
     *  the symbol's facts are unknown. */
    unavailablePriceStyles(): string[] {
        const facts = this.inner?.symbolFacts() ?? null;
        return facts ? priceStyleIds().filter((id) => !priceStyleApplies(id, facts)) : [];
    }

    /** Manifest instances + native instances — the topbar indicator count. */
    get indicatorCount(): number {
        return this.instances.length + (this.inner ? this.nativeHandles().length : this.presentNatives.length);
    }

    /** Switch this cell's market in place (the chart instance survives). The projection
     *  is OPTIMISTIC — labels and chrome show the pick before the bars load; it follows
     *  the setMarket call so the statusline reads the already-blanked chart. */
    setSymbol(symbol: string): void {
        if (!this.inner || symbol === this.symbol) return;
        this.unresolvedToasted = null; // a re-picked symbol gets a fresh verdict
        // A fallback belongs to the symbol that refused: the next one is asked for the
        // requested timeframe again.
        const fellBack = this.fallback !== null;
        this.fallback = null;
        this.lastVisibleRange = undefined;
        const timeframe = this.timeframe;
        void this.inner.setMarket(fellBack ? { symbol, timeframe } : { symbol });
        this.projectMarket(symbol, timeframe);
        this.deps.onMarketChanged(this.id);
    }

    /** An explicit timeframe choice — it becomes the requested one, also while a fallback
     *  runs: picking the fallback keeps it shown, anything else asks the chart for it. */
    setTimeframe(timeframe: string): void {
        if (!this.inner || (!this.fallback && timeframe === this.timeframe)) return;
        const shown = this.timeframe;
        this.fallback = null;
        if (timeframe === shown) {
            this.projectMarket(this.symbol, timeframe);
            this.deps.onMarketChanged(this.id);
            return;
        }
        // Leaving range mode: drop the chip AND its fetch budget (back to the cell's own bars).
        this.activeRangeId = null;
        this.rangeBars = 0;
        this.lastVisibleRange = undefined;
        void this.inner.setMarket({ timeframe, bars: this.state.bars });
        this.projectMarket(this.symbol, timeframe);
        this.deps.onMarketChanged(this.id);
    }

    /**
     * The source refused the chart's timeframe for this symbol for good: switch to the one it
     * suggests (`default`, else `finest`) and say so, keeping the requested timeframe as the
     * cell's own. A refusal of the fallback itself, or one with nothing better to offer, is
     * only reported — the cell never chains switches.
     */
    private onDataUnavailable(e: VelaEventMap['data:unavailable']): void {
        const chart = this.inner;
        if (!chart || this.destroyed) return;
        const market = chart.market;
        if (e.symbol !== (market.symbol ?? 'TEST') || e.timeframe !== (market.timeframe ?? '60')) return; // superseded
        const i18n = chart.i18n;
        const symbol = parseSymbol(e.symbol).ticker || e.symbol;
        const asked = timeframeLabel(e.timeframe, i18n);
        const to = chartTimeframeOf(e.default) ?? chartTimeframeOf(e.finest);
        const again = this.fallback !== null && this.fallback.symbol === e.symbol && this.fallback.timeframe === e.timeframe;
        if (to === null || again || to === e.timeframe || timeframeMs(to) === timeframeMs(e.timeframe)) {
            this.deps.toast(textOf(i18n, TEXT.unavailable, { symbol, timeframe: asked }), 'error', 6000);
            return;
        }
        this.fallback = { symbol: e.symbol, timeframe: to };
        // The range chip's timeframe is not what shows any more: leave range mode.
        this.activeRangeId = null;
        this.rangeBars = 0;
        this.pendingRange = null;
        void chart.setMarket({ timeframe: to, bars: this.state.bars });
        this.projectMarket(e.symbol, to);
        this.deps.onMarketChanged(this.id);
        this.deps.toast(textOf(i18n, TEXT.unavailableFallback, { symbol, timeframe: asked, shown: timeframeLabel(to, i18n) }), 'info', 5000);
    }

    /** Applied live (renderer feature) — no reload. */
    setPriceStyle(style: string): void {
        this.state.priceStyle = style;
        this.inner?.renderer.set('priceStyle', style);
        this.syncStatuslineColors(); // the OHLC ink follows the newly active style's colors
        this.deps.onPriceStyleChanged(this.id);
    }

    /** OHLC/change ink in the status line follows the ACTIVE price style's configured
     *  colors and direction rule (candle bodies by close-vs-open, baseline by position
     *  against the live baseline price, …) instead of the fixed theme tokens. */
    private syncStatuslineColors(): void {
        if (!this.statusline || !this.inner) return;
        this.statusline.setDirectionColors(...statuslineInkOf(this.inner.renderer, this.priceStyle));
    }

    /** Multi-cell grids keep the status line on one row and hide what doesn't fit —
     *  the workspace flips this with the layout (see Statusline.setFitMode). */
    setStatuslineFit(on: boolean): void {
        this.statusline?.setFitMode(on);
    }

    /** The workspace shell keeps the app theme; the cell host's tokens re-derive from
     *  the LIVE plot surface for overlay ink (statusline, watermark). Menus portal to
     *  `.vela-ui` and keep the app-theme surface (see {@link applyPlotOverlayTokens}). */
    private syncPlotOverlayTokens(): void {
        applyPlotOverlayTokens(this.host, this.appTheme, this.inner?.renderer.getConfig() ?? null);
    }

    /**
     * Frame a bottombar range chip: switch to its timeframe, fetch the depth its window
     * needs, and keep it framed (re-asserted once the deeper history is painted).
     */
    applyRange(preset: RangePreset): void {
        if (!this.inner || this.destroyed) return;
        const shown = this.timeframe;
        // A chip names its timeframe explicitly: a running fallback ends, the chip's timeframe
        // is the requested one from here on.
        const endsFallback = this.fallback !== null;
        if (endsFallback) {
            this.fallback = null;
            this.state.timeframe = preset.tf;
        }
        this.activeRangeId = preset.id;
        const tfChanged = preset.tf !== shown;
        const deeper = preset.bars > Math.max(this.state.bars ?? 500, this.rangeBars);
        this.rangeBars = preset.bars;
        if (tfChanged || deeper) {
            this.pendingRange = preset;
            void this.inner
                .setMarket({ timeframe: preset.tf, bars: Math.max(this.state.bars ?? 500, this.rangeBars), visibleRange: preset.preset })
                .then(() => {
                    if (!this.destroyed && this.pendingRange === preset) {
                        this.inner?.setVisibleRangePreset(preset.preset, { animate: true });
                        this.pendingRange = null;
                    }
                });
        } else {
            this.inner.setVisibleRangePreset(preset.preset, { animate: true });
        }
        if (endsFallback) this.deps.onMarketChanged(this.id); // the requested timeframe changed
    }

    /** Reset this cell's view: re-enable auto scale and frame the full history —
     *  the same action the chart context menu offers. */
    resetView(): void {
        this.inner?.renderer.set('autoScale', true);
        this.inner?.setVisibleRangePreset('ALL', { animate: true });
    }

    /** Rebuild the view-controls cluster (the maximize gate or state changed). */
    refreshControls(): void {
        this.cellControls.refresh();
    }

    /** Mobile flips the per-cell cluster off (the shell's mobile bar replaces it). */
    setControlsSuspended(on: boolean): void {
        this.cellControls.setSuspended(on);
    }

    /** Make this cell the active one and put keyboard focus on its chart surface. */
    focus(): void {
        this.deps.activate(this.id);
        this.inner?.renderer.focus();
    }

    /** Raster of this cell's chart (same pixels as the PNG download), or null. */
    screenshotCanvas(): HTMLCanvasElement | null {
        return this.inner?.renderer.screenshotCanvas() ?? null;
    }

    /** Download this cell's chart as a PNG (named after its market). */
    downloadScreenshot(): void {
        const url = this.inner?.renderer.screenshot();
        if (!url) return;
        const a = this.host.ownerDocument.createElement('a');
        a.href = url;
        a.download = `${this.symbol || 'chart'}-${this.timeframe}.png`;
        a.click();
    }

    // ── indicator ledger (shared manifest, per-cell instances) ──
    /**
     * Hand the cell the workspace's resolved manifest. A RESTORED ledger (pool or
     * persisted state) re-adds its recorded entries by name — held until the manifest
     * actually carries them. Otherwise `seedEnabled` auto-adds the manifest's `enabled`
     * entries (fresh cells only).
     */
    setManifest(list: readonly ResolvedIndicator[], seedEnabled: boolean): void {
        this.manifest = list;
        if (this.pendingManifestNames) {
            if (list.length === 0) return; // the manifest hasn't resolved yet — keep waiting
            for (const led of this.pendingManifestNames) {
                const entry = list.find((e) => e.name === ledgerEntryName(led));
                if (entry) this.addManifestInstance(entry, { record: false, ...(typeof led === 'object' ? { inputs: led.inputs, props: led.props, hidden: led.hidden } : {}) });
            }
            this.pendingManifestNames = null;
            return;
        }
        if (seedEnabled) {
            for (const entry of list) if (entry.enabled) this.addManifestInstance(entry, { record: false });
        }
    }

    /** Snapshot native, manifest, and script-backed indicators for workspace indicator syncing. */
    indicatorSyncSnapshot(): IndicatorSyncSnapshot {
        const natives = this.inner ? this.nativeHandles().map((h) => nativeLedgerEntry(h)) : [];
        const resolveDeltas = (it: CellInstance) => {
            if (!it.handle) return it.values;
            const hasSchema = it.handle.inputs.length > 0 || it.handle.props.length > 0;
            return hasSchema ? instanceDeltas(it.handle) : it.values;
        };
        const manifest: LedgerManifestEntry[] =
            this.instances.length > 0 || !this.pendingManifestNames
                ? this.instances
                      .filter((it) => !it.external)
                      .map((it) => {
                          const d = resolveDeltas(it);
                          const hidden = it.handle ? !it.handle.visible : false;
                          return d || hidden ? { name: it.entry.name, ...(d ?? {}), ...(hidden ? { hidden: true } : {}) } : it.entry.name;
                      })
                : [...this.pendingManifestNames];
        const custom: PersistedCustomIndicator[] = [];
        for (const it of this.instances) {
            if (!it.external || typeof it.entry.script !== 'string') continue;
            const d = resolveDeltas(it);
            const hidden = it.handle ? !it.handle.visible : false;
            custom.push({
                name: it.entry.name,
                script: it.entry.script,
                ...(it.entry.language !== undefined ? { language: it.entry.language } : {}),
                ...(d ?? {}),
                ...(hidden ? { hidden: true } : {}),
            });
        }
        if ((this.volumeMayBePending && this.volumeIntent) || (this.inner?.pendingNativeIndicators().includes('volume') ?? false)) {
            if (!natives.some((e) => ledgerNativeType(e) === 'volume')) natives.unshift('volume');
        }
        return { natives, manifest, custom };
    }

    /** Consume a sync-originated handle id so its asynchronous `indicator:added` event does not fan back out. */
    consumeSyncedIndicatorAdd(id: string): boolean {
        return this.syncedAddedIds.delete(id);
    }

    /** Converge this cell's indicators to `snapshot` without entering its undo history. */
    applyIndicatorSyncSnapshot(snapshot: IndicatorSyncSnapshot): void {
        const chart = this.inner;
        if (!chart || this.destroyed) return;
        this.applyingIndicatorSync = true;
        this.volumeIntent = snapshot.natives.some((e) => ledgerNativeType(e) === 'volume');
        this.suppressAutoVolume = !this.volumeIntent;
        try {
            this.history.silently(() => {
                this.convergeNatives(chart, snapshot.natives, true);
                this.convergeManifestInstances(snapshot.manifest, true);
                this.convergeCustomInstances(snapshot.custom);
            });
        } finally {
            this.applyingIndicatorSync = false;
            this.syncPresentNatives();
            this.refreshNativeCatalog();
        }
    }

    /**
     * Replace the indicator ledger: natives converge to the listed set (volume
     * included — removing it sticks, the core's auto-add respects the opt-out), and
     * manifest instances are re-created by name, held until the shared manifest
     * resolves. Convergence is state application, not user edits — nothing enters the
     * undo timeline.
     */
    private applyIndicatorLedger(led: { manifest: LedgerManifestEntry[]; natives: LedgerNativeEntry[] }): void {
        const chart = this.inner;
        if (!chart) return;
        this.applyingIndicatorSync = true;
        this.volumeIntent = led.natives.some((e) => ledgerNativeType(e) === 'volume');
        this.suppressAutoVolume = false;
        try {
            this.history.silently(() => {
                this.convergeNatives(chart, led.natives, false);
                for (const it of [...this.instances]) this.dropInstance(it);
                if (this.manifest.length > 0) {
                    for (const item of led.manifest) {
                        const entry = this.manifest.find((e) => e.name === ledgerEntryName(item));
                        if (entry)
                            this.addManifestInstance(entry, {
                                record: false,
                                ...(typeof item === 'object' ? { inputs: item.inputs, props: item.props, hidden: item.hidden } : {}),
                            });
                    }
                    this.pendingManifestNames = null;
                } else if (!this.deps.manifestSettled()) {
                    this.pendingManifestNames = [...led.manifest]; // consumed by setManifest on resolution
                } else {
                    this.pendingManifestNames = null; // no manifest will ever resolve — never park names
                }
            });
        } finally {
            this.applyingIndicatorSync = false;
        }
        this.syncPresentNatives();
        this.refreshNativeCatalog();
    }

    /** Converge native handles as a multiset in place, keeping existing instances intact when possible. */
    private convergeNatives(chart: Vela, targetNatives: readonly LedgerNativeEntry[], trackSyncedIds: boolean): void {
        const owed = new Map<string, LedgerNativeEntry[]>();
        for (const e of targetNatives) {
            const type = ledgerNativeType(e);
            const queue = owed.get(type);
            if (queue) queue.push(e);
            else owed.set(type, [e]);
        }
        for (const h of this.nativeHandles()) {
            const entry = owed.get(h.nativeType!)?.shift();
            if (entry !== undefined) this.applyNativeLedgerEntry(h, entry);
            else h.remove();
        }
        for (const queue of owed.values()) {
            for (const e of queue) {
                const h = chart.addNativeIndicator(ledgerNativeType(e));
                if (trackSyncedIds) this.syncedAddedIds.add(h.id);
                this.applyNativeLedgerEntry(h, e);
            }
        }
    }

    /** Converge manifest-backed indicator instances in place by entry name. */
    private convergeManifestInstances(targetManifest: readonly LedgerManifestEntry[], trackSyncedIds: boolean): void {
        if (this.manifest.length > 0) {
            const owed = new Map<string, LedgerManifestEntry[]>();
            for (const item of targetManifest) {
                const name = ledgerEntryName(item);
                const queue = owed.get(name);
                if (queue) queue.push(item);
                else owed.set(name, [item]);
            }
            for (const it of [...this.instances]) {
                if (it.external) continue;
                const item = owed.get(it.entry.name)?.shift();
                if (item !== undefined) {
                    const inputs = typeof item === 'object' ? item.inputs : undefined;
                    const props = typeof item === 'object' ? item.props : undefined;
                    if (inputs || props) it.values = { ...(inputs ? { inputs } : {}), ...(props ? { props } : {}) };
                    else delete it.values;
                    this.convergeHandleValues(
                        it.handle,
                        inputs,
                        props,
                        typeof item === 'object' && item.hidden === true,
                    );
                } else {
                    this.dropInstance(it);
                }
            }
            for (const queue of owed.values()) {
                for (const item of queue) {
                    const entry = this.manifest.find((e) => e.name === ledgerEntryName(item));
                    if (!entry) continue;
                    const h = this.addManifestInstance(entry, {
                        record: false,
                        ...(typeof item === 'object' ? { inputs: item.inputs, props: item.props, hidden: item.hidden } : {}),
                    });
                    if (trackSyncedIds && h) this.syncedAddedIds.add(h.id);
                }
            }
            this.pendingManifestNames = null;
            return;
        }
        for (const it of [...this.instances]) if (!it.external) this.dropInstance(it);
        this.pendingManifestNames = this.deps.manifestSettled() ? null : [...targetManifest];
    }

    /** Converge script-backed external instances (Pine / custom indicators) in place by identity and source. */
    private convergeCustomInstances(targetCustom: readonly PersistedCustomIndicator[]): void {
        const keyOf = (name: string, language: string | undefined, script: string): string =>
            `${name}\u0000${language ?? ''}\u0000${script}`;
        const owed = new Map<string, PersistedCustomIndicator[]>();
        for (const item of targetCustom) {
            const k = keyOf(item.name, item.language, item.script);
            const queue = owed.get(k);
            if (queue) queue.push(item);
            else owed.set(k, [item]);
        }
        for (const it of [...this.instances]) {
            if (!it.external || typeof it.entry.script !== 'string') continue;
            const k = keyOf(it.entry.name, it.entry.language, it.entry.script);
            const item = owed.get(k)?.shift();
            if (item !== undefined) {
                if (item.inputs || item.props) it.values = { ...(item.inputs ? { inputs: item.inputs } : {}), ...(item.props ? { props: item.props } : {}) };
                else delete it.values;
                this.convergeHandleValues(it.handle, item.inputs, item.props, item.hidden === true);
            } else {
                this.dropInstance(it);
            }
        }
        for (const queue of owed.values()) {
            for (const item of queue) {
                const h = this.addManifestInstance(
                    {
                        name: item.name,
                        script: item.script,
                        ...(item.language !== undefined ? { language: item.language } : {}),
                        enabled: true,
                    },
                    {
                        record: false,
                        external: true,
                        customPersist: true,
                        ...(item.inputs ? { inputs: item.inputs } : {}),
                        ...(item.props ? { props: item.props } : {}),
                        ...(item.hidden ? { hidden: true } : {}),
                    },
                );
                if (h) this.syncedAddedIds.add(h.id);
            }
        }
    }

    /** The supported natives in picker order: A→Z by title — registration order follows
     *  the catalog's families, which is meaningless to the reader. This is the library
     *  index space the picker hands back, so `libraryRows` and `addFromLibrary` MUST both
     *  read it — indexing the unsorted catalog on add would land on a different study. */
    private supportedNatives(): CellNativeInfo[] {
        // Titles are in the chart's language, so they sort by its collation (A→Z in English).
        const locale = this.inner?.i18n.locale ?? 'en';
        const collator = new Intl.Collator(locale, { sensitivity: 'base' });
        return this.nativeCatalog.filter((n) => n.supported).sort((a, b) => collator.compare(a.title, b.title));
    }

    /** The picker's library rows: supported natives first (see {@link supportedNatives}),
     *  then the manifest in the host's own order. */
    libraryRows(): Array<{
        name: string;
        aliases?: string[];
        language?: string;
        category?: string;
        native?: boolean;
        nativeType?: string;
        beta?: boolean;
        community?: boolean;
        author?: string;
        description?: string;
        source?: string;
    }> {
        return [
            ...this.supportedNatives().map((n) => ({
                name: n.title,
                ...nativeAliases(n.type, this.inner?.i18n),
                category: textOf(this.inner?.i18n, TEXT.builtIn),
                native: true,
                nativeType: n.type,
                beta: n.beta,
            })),
            ...this.manifest.map((e) => ({
                name: e.name,
                language: e.language,
                category: e.category,
                ...(e.community ? { community: true } : {}),
                ...(e.author ? { author: e.author } : {}),
                ...(e.description ? { description: e.description } : {}),
                ...(typeof e.script === 'string' && e.script.length > 0 ? { source: e.script } : {}),
            })),
        ];
    }

    /** The picker's on-chart rows: native instances first, then live script instances. */
    onChartRows(): Array<{ name: string; aliases?: string[]; language?: string; native?: boolean; nativeType?: string }> {
        return [
            ...this.nativeHandles().map((h) => ({ name: h.title, ...nativeAliases(h.nativeType!, this.inner?.i18n), native: true, nativeType: h.nativeType })),
            ...this.instances.map((it) => ({ name: it.entry.name, language: it.entry.language })),
        ];
    }

    /** Add by picker LIBRARY index (natives precede the manifest — mirrors libraryRows).
     *  Returns `true` when the added study needs user input configuration (and opened its
     *  settings dialog), so the caller can close the library picker cleanly. */
    addFromLibrary(index: number): boolean {
        const natives = this.supportedNatives();
        if (index < natives.length) return this.addNative(natives[index]!.type, { confirmInputs: true });
        const entry = this.manifest[index - natives.length];
        if (entry) this.addManifestInstance(entry);
        return false;
    }

    /** Remove by picker ON-CHART index (native instances precede script instances — mirrors onChartRows). */
    removeFromChart(index: number): void {
        const natives = this.nativeHandles();
        if (index < natives.length) this.removeNative(natives[index]!);
        else this.removeInstance(index - natives.length);
    }

    /**
     * Add a script indicator through the PUBLIC seam (`ctx.addIndicator`) — same undo/
     * redo and picker plumbing as a manifest entry, but flagged `external` so the
     * persisted ledger never records a name the manifest can't resolve (the plugin owns
     * persistence via `registerStatePersistence`). Recording follows the ambient mute:
     * a persistence handler's `restore` runs silently, a user-driven call records.
     */
    addExternalIndicator(entry: ExternalIndicatorEntry): IndicatorHandle | null {
        const { id, inputs, props, hidden, ...script } = entry;
        return this.addManifestInstance(
            { ...script, enabled: true },
            {
                external: true,
                customPersist: id === undefined && typeof script.script === 'string',
                ...(id !== undefined ? { id } : {}),
                ...(inputs ? { inputs } : {}),
                ...(props ? { props } : {}),
                ...(hidden ? { hidden: true } : {}),
            },
        );
    }

    /** Update an existing script indicator in place on this cell's chart and keep its persisted metadata synced. */
    async updateExternalIndicator(id: string, next: { name: string; script: string; language?: string }): Promise<CodeUpdateResult> {
        if (this.destroyed) return { ok: false, error: new Error('[vela] chart cell is destroyed') };
        const it = this.instances.find((inst) => inst.id === id && inst.handle !== null);
        if (!it?.handle) {
            return { ok: false, error: new Error(`[vela] indicator "${id}" is not on this chart`) };
        }
        const res = await it.handle.updateCode(next.script);
        if (res.ok) {
            it.entry = {
                ...it.entry,
                name: next.name,
                script: next.script,
                ...(next.language !== undefined ? { language: next.language } : {}),
            };
            this.deps.onIndicatorsChanged(this.id);
            if (!this.applyingIndicatorSync) this.deps.onIndicatorSyncChanged?.(this.id);
        }
        return res;
    }

    /** Whether a script indicator with `id` is currently live on this cell's chart. */
    hasExternalIndicator(id: string): boolean {
        return !this.destroyed && this.instances.some((inst) => inst.id === id && inst.handle !== null);
    }

    /** Add ONE instance of a manifest entry (repeatable — duplicates are legitimate). */
    addManifestInstance(
        entry: ResolvedIndicator,
        opts: { record?: boolean; external?: boolean; customPersist?: boolean; id?: string; inputs?: Record<string, InputValue>; props?: Record<string, InputValue>; hidden?: boolean } = {},
    ): IndicatorHandle | null {
        if (this.destroyed) return null;
        const values = opts.inputs || opts.props ? { inputs: opts.inputs, props: opts.props } : undefined;
        const handle = this.addToChart(entry, values, opts.id);
        // The chart refused the add (a host id already live on it): no instance, no
        // history entry — a ghost row with nothing behind it would be worse than nothing.
        if (!handle) return null;
        const it: CellInstance = {
            entry,
            handle,
            id: handle.id,
            ...(opts.external ? { external: true } : {}),
            ...(opts.customPersist ? { customPersist: true } : {}),
            ...(values ? { values } : {}),
        };
        // A restored `hidden` applies right after the add — the handle is usable
        // synchronously, and hiding suspends the engine session before it spends
        // anything on an indicator the user had tucked away.
        if (opts.hidden) it.handle?.setVisible(false);
        this.instances.push(it);
        this.deps.onIndicatorsChanged(this.id);
        if (!this.applyingIndicatorSync && opts.record !== false) this.deps.onIndicatorSyncChanged?.(this.id);
        if (opts.record === false) return handle;
        const snapshot = it;
        this.history.push({
            undo: () => this.dropInstance(snapshot),
            redo: () => {
                snapshot.handle = this.addToChart(snapshot.entry, snapshot.values, snapshot.id);
                this.instances.push(snapshot);
                this.deps.onIndicatorsChanged(this.id);
            },
        });
        return handle;
    }

    private removeInstance(index: number): void {
        const it = this.instances[index];
        if (!it || this.destroyed) return;
        this.dropInstance(it);
        const snapshot = it;
        this.history.push({
            undo: () => {
                snapshot.handle = this.addToChart(snapshot.entry, snapshot.values, snapshot.id);
                this.instances.push(snapshot);
                this.deps.onIndicatorsChanged(this.id);
            },
            redo: () => this.dropInstance(snapshot),
        });
    }

    private dropInstance(it: CellInstance): void {
        const idx = this.instances.indexOf(it);
        if (idx >= 0) this.instances.splice(idx, 1);
        // Capture the deltas BEFORE removal — an undo/redo resurrection re-adds the
        // indicator with the values the user last saw, not the declaration defaults.
        const captured = instanceDeltas(it.handle);
        if (captured) it.values = captured;
        else delete it.values;
        try {
            it.handle?.remove();
        } catch {
            /* already gone */
        }
        it.handle = null;
        this.deps.onIndicatorsChanged(this.id);
    }

    /** Add a native indicator. A multi-instance type gets a fresh instance every time; a
     *  single-instance type already on the chart hands back its existing one — nothing
     *  changed, so nothing enters the undo timeline. */
    /**
     * Converge one native handle to a restored ledger entry: every schema key gets the
     * entry's value or its declaration default (the DOCUMENT is the truth — a live
     * tweak must not survive a restore that says otherwise), and visibility follows
     * the `hidden` flag. Skips the input write when nothing differs — `setInputs`
     * re-runs the indicator, and a no-op restore must not flicker every native.
     */
    private applyNativeLedgerEntry(handle: IndicatorHandle, entry: LedgerNativeEntry): void {
        this.convergeHandleValues(
            handle,
            typeof entry === 'string' ? undefined : entry.inputs,
            undefined,
            typeof entry === 'object' && entry.hidden === true,
        );
    }

    /** Converge one indicator handle's inputs, props, and visibility to target deltas without redundant re-runs. */
    private convergeHandleValues(
        handle: IndicatorHandle | null,
        wantedInputs?: Record<string, InputValue>,
        wantedProps?: Record<string, InputValue>,
        hidden?: boolean,
    ): void {
        if (!handle) return;
        if (handle.inputs.length > 0) {
            const current = handle.inputValues();
            const next: Record<string, InputValue> = {};
            for (const schema of handle.inputs) {
                const target = wantedInputs?.[schema.key] ?? schema.defval;
                if (JSON.stringify(current[schema.key]) !== JSON.stringify(target)) next[schema.key] = target;
            }
            if (Object.keys(next).length > 0) handle.setInputs(next);
        } else if (wantedInputs) {
            // Schema not exposed (nothing to diff against) — apply the stored values verbatim.
            handle.setInputs(wantedInputs);
        }
        if (handle.props.length > 0) {
            const current = handle.propValues();
            const next: Record<string, InputValue> = {};
            for (const schema of handle.props) {
                const target = wantedProps?.[schema.key] ?? schema.defval;
                if (JSON.stringify(current[schema.key]) !== JSON.stringify(target)) next[schema.key] = target;
            }
            if (Object.keys(next).length > 0) handle.setProps(next);
        } else if (wantedProps) {
            handle.setProps(wantedProps);
        }
        const visible = !hidden;
        if (handle.visible !== visible) handle.setVisible(visible);
    }

    addNative(type: string, opts?: { confirmInputs?: boolean }): boolean {
        const chart = this.inner;
        if (!chart) return false;
        if (type === 'volume') this.suppressAutoVolume = false;
        const before = new Set(chart.indicators().map((h) => h.id));
        let added: IndicatorHandle | null = chart.addNativeIndicator(type);
        this.syncPresentNatives();
        this.refreshNativeCatalog();
        if (before.has(added.id)) return false;
        this.deps.onIndicatorsChanged(this.id);
        if (!this.applyingIndicatorSync) this.deps.onIndicatorSyncChanged?.(this.id);
        this.history.push({
            undo: () => {
                added?.remove();
                added = null;
                this.refreshNativeCatalog();
            },
            redo: () => {
                added = this.inner?.addNativeIndicator(type) ?? null;
                this.refreshNativeCatalog();
            },
        });
        if (opts?.confirmInputs) {
            const values = added.inputValues();
            const needsConfig = added.inputs.some((inp) => inp.confirm && String(values[inp.key] ?? inp.defval ?? '') === '');
            if (needsConfig) {
                const targetId = added.id;
                const off = added.on('ready', () => {
                    off();
                    if (!this.destroyed && this.inner === chart) chart.renderer.openIndicatorSettings(targetId);
                });
                return true;
            }
        }
        return false;
    }

    private removeNative(handle: IndicatorHandle): void {
        // The undo entry is recorded by the indicator:removed handler — the single site
        // shared with the legend ✕ and the object tree.
        handle.remove();
        this.syncPresentNatives();
        this.refreshNativeCatalog();
        this.deps.onIndicatorsChanged(this.id);
    }

    /** The chart's native instances, insertion order — the picker's on-chart rows and
     *  the removal index space (script instances follow them). */
    private nativeHandles(): IndicatorHandle[] {
        return this.inner?.indicators().filter((h) => h.nativeType !== undefined) ?? [];
    }

    /** Sync mirror of the chart's native instances — the removal handler looks the
     *  removed id up here (the registry has already forgotten it) to record its type. */
    private syncPresentNatives(): void {
        this.presentNatives = this.nativeHandles().map((h) => ({ id: h.id, type: h.nativeType! }));
    }

    /** Refresh the native catalog (supported/present flags) for this cell's market. */
    refreshNativeCatalog(): void {
        const chart = this.inner;
        if (!chart) return;
        void chart.availableNativeIndicators().then((list) => {
            if (this.destroyed || this.inner !== chart) return;
            this.nativeCatalog = list.map((n) => ({ type: n.type, title: n.title, supported: n.supported, present: n.present, beta: n.beta }));
            this.deps.onIndicatorsChanged(this.id);
        });
    }

    private addToChart(entry: ResolvedIndicator, values?: { inputs?: Record<string, InputValue>; props?: Record<string, InputValue> }, id?: string): IndicatorHandle | null {
        try {
            return (
                this.inner?.addIndicator(entry.script, {
                    ...(id !== undefined ? { id } : {}),
                    ...(entry.language !== undefined ? { language: entry.language } : {}),
                    ...(values?.inputs ? { inputs: values.inputs } : {}),
                    ...(values?.props ? { props: values.props } : {}),
                }) ?? null
            );
        } catch (err) {
            console.warn(`[vela] indicator "${entry.name}" failed to add:`, err);
            return null;
        }
    }

    // ── third-party state (the `ext` seam) ──
    /** The cell-bound surface persistence handlers work against (built per call — the
     *  widget-context rule; nothing here may be cached by a handler). Its add methods
     *  are ALWAYS muted — a `restore` that fetches before adding escapes the sync mute
     *  of {@link restorePersistedExt}, and a state application must never enter the
     *  undo timeline, however late its continuation lands. */
    private stateContext(): CellStateContext {
        return {
            cellId: this.id,
            chart: this.chart,
            addIndicator: (entry) => this.history.silently(() => this.addExternalIndicator(entry)),
            addNativeIndicator: (type) => this.history.silently(() => this.addNative(type)),
        };
    }

    /**
     * Run the registered cell-scope `restore` handlers against the cell's restored
     * `ext` bag — the workspace calls this AFTER the core state is in place (chart
     * alive and wired, indicator ledger converged). Muted: nothing a restore does
     * enters the undo timeline. Handlers only see keys the document carries; a failing
     * handler is contained (one broken plugin must not take the cell down).
     */
    restorePersistedExt(): void {
        if (this.destroyed) return;
        this.applyingIndicatorSync = true;
        try {
            const customRaw = this.extState[CUSTOM_INDICATORS_EXT_KEY];
            if (Array.isArray(customRaw)) {
                for (const item of customRaw) {
                    if (!item || typeof item !== 'object') continue;
                    const rec = item as Record<string, unknown>;
                    if (typeof rec.name !== 'string' || typeof rec.script !== 'string') continue;
                    this.history.silently(() =>
                        this.addExternalIndicator({
                            name: rec.name as string,
                            script: rec.script as string,
                            ...(typeof rec.language === 'string' ? { language: rec.language } : {}),
                            ...(rec.inputs && typeof rec.inputs === 'object' ? { inputs: rec.inputs as Record<string, InputValue> } : {}),
                            ...(rec.props && typeof rec.props === 'object' ? { props: rec.props as Record<string, InputValue> } : {}),
                            ...(rec.hidden === true ? { hidden: true } : {}),
                        }),
                    );
                }
            }
            for (const h of statePersistenceHandlers('cell')) {
                if (!(h.key in this.extState)) continue;
                try {
                    this.history.silently(() => h.restore(this.extState[h.key], this.stateContext()));
                } catch (err) {
                    console.warn(`[vela] state persistence "${h.key}" restore failed:`, err);
                }
            }
        } finally {
            this.applyingIndicatorSync = false;
        }
    }

    /** Assemble the cell's `ext` bag: fresh handler snapshots merged OVER the preserved
     *  entries — a key with no handler this session rides along verbatim; a registered
     *  handler returning `undefined` withdraws its entry. */
    private dehydrateExt(): Record<string, unknown> | undefined {
        const ext = { ...this.extState };
        const customIndicators: PersistedCustomIndicator[] = [];
        for (const it of this.instances) {
            if (!it.external || !it.customPersist || typeof it.entry.script !== 'string') continue;
            const d = it.handle ? instanceDeltas(it.handle) : it.values;
            const hidden = it.handle ? !it.handle.visible : false;
            customIndicators.push({
                name: it.entry.name,
                script: it.entry.script,
                language: it.entry.language,
                ...(d ?? {}),
                ...(hidden ? { hidden: true } : {}),
            });
        }
        if (customIndicators.length > 0) ext[CUSTOM_INDICATORS_EXT_KEY] = customIndicators;
        else delete ext[CUSTOM_INDICATORS_EXT_KEY];
        for (const h of statePersistenceHandlers('cell')) {
            try {
                const value = h.serialize(this.stateContext());
                if (value === undefined) delete ext[h.key];
                else ext[h.key] = value;
            } catch (err) {
                console.warn(`[vela] state persistence "${h.key}" serialize failed:`, err);
            }
        }
        this.extState = ext; // the merged bag is the new baseline
        return Object.keys(ext).length > 0 ? ext : undefined;
    }

    // ── lifecycle ──
    /**
     * Apply a restored cell state IN PLACE — the chart instance survives (the market
     * switches via `setMarket`) while cosmetics, renderer config, drawings, and the
     * indicator ledger converge to the document. The workspace takes this path when a
     * state document lands on a grid of the same shape (async-storage boot, host
     * `applyState`), so chart references, indicator handles, event subscriptions, and
     * the cell host all stay valid.
     */
    rehydrate(cs: CellState | CellBoot): void {
        if (!this.inner || this.destroyed) return;
        if (cs.priceStyle && cs.priceStyle !== this.requestedPriceStyle) this.setPriceStyle(cs.priceStyle);
        if (cs.watermark !== undefined && cs.watermark !== this.watermarkOn) this.setWatermarkVisible(cs.watermark);
        if (cs.watermarkPosition !== undefined && cs.watermarkPosition !== this.watermarkPosition) this.setWatermarkPosition(cs.watermarkPosition);
        if (cs.watermarkOpacity !== undefined && cs.watermarkOpacity !== this.watermarkOpacity) this.setWatermarkOpacity(cs.watermarkOpacity);
        if (cs.watermarkSize !== undefined && cs.watermarkSize !== this.watermarkSize) this.setWatermarkSize(cs.watermarkSize);
        if (cs.replayWatermark !== undefined && cs.replayWatermark !== this.replayWatermarkOn) this.setReplayWatermarkVisible(cs.replayWatermark);
        if (cs.indicatorTitles !== undefined && cs.indicatorTitles !== this.indicatorTitlesOn) this.setIndicatorTitlesVisible(cs.indicatorTitles);
        if (cs.indicatorValues !== undefined && cs.indicatorValues !== this.indicatorValuesOn) this.setIndicatorValuesVisible(cs.indicatorValues);
        for (const [part, visible] of statuslinePartEntries(cs.statuslineParts)) {
            if (this.statusline && this.statusline.partVisible(part) !== visible) this.setStatuslinePart(part, visible);
        }
        // Cosmetics round-trip (validates untrusted input); the drawings follow the market below.
        if (cs.rendererConfig != null) this.inner.renderer.applyConfig(cs.rendererConfig);
        if (cs.indicators) this.applyIndicatorLedger(cs.indicators as { manifest: LedgerManifestEntry[]; natives: LedgerNativeEntry[] });
        // Third-party state converges to the document too: the restored bag REPLACES
        // the baseline (absent in the document = the document carries none), then the
        // registered handlers re-apply. After the ledger — a handler re-adding external
        // indicators must land on the converged (external-free) instance set.
        this.extState = { ...(cs.ext ?? {}) };
        this.restorePersistedExt();
        // Market last, as ONE in-place switch — `market:changed` re-syncs the cell
        // overlays and notifies the workspace (chrome projection, retention).
        const symbol = prefixedSymbol(cs);
        const session = normalizeSession(cs.session) ?? 'regular';
        const bars = typeof cs.bars === 'number' && Number.isFinite(cs.bars) && cs.bars > 0 ? cs.bars : 0;
        const next: { symbol?: string; timeframe?: string; bars?: number; session?: MarketSession; visibleRange?: { from: number; to: number } } = {};
        if (symbol && symbol !== this.symbol) next.symbol = symbol;
        const timeframe = cs.timeframe || this.requestedTimeframe;
        if (this.fallback && (next.symbol !== undefined || timeframe !== this.requestedTimeframe)) {
            // The document names another market or timeframe: the fallback ends, and the
            // document's timeframe is the requested one (asked for unless already shown).
            const shown = this.fallback.timeframe;
            this.fallback = null;
            this.state.timeframe = timeframe;
            if (timeframe !== shown) next.timeframe = timeframe;
        } else if (!this.fallback && cs.timeframe && cs.timeframe !== this.timeframe) next.timeframe = cs.timeframe;
        if (session !== this.session) {
            this.state.session = session;
            next.session = session;
        }
        if (bars > 0 && bars !== this.state.bars) {
            this.state.bars = bars;
            next.bars = Math.max(bars, this.rangeBars);
        }
        const nextRange =
            cs.visibleRange && typeof cs.visibleRange === 'object'
                ? { from: cs.visibleRange.from, to: cs.visibleRange.to }
                : undefined;
        if (Object.keys(next).length > 0) {
            if (nextRange) next.visibleRange = nextRange;
            this.lastVisibleRange = nextRange;
            void this.inner.setMarket(next);
        } else if (nextRange) {
            this.lastVisibleRange = nextRange;
            this.inner.setVisibleRange(nextRange);
        }
        // The drawings round-trip (untrusted input too) once the switch has STARTED: a chart
        // whose drawings belong to its symbol drops them as a symbol switch starts, and the
        // document's drawings are the ones of the market it names.
        if (cs.drawings != null) this.inner.drawings.fromJSON(cs.drawings);
    }

    /** Snapshot everything the pool needs to restore this slot later. The market fields
     *  come from the LIVE config (`chart.market`) — the requested identity — so a switch
     *  still loading when the snapshot is taken (persist-on-close) is not lost. */
    dehydrate(): PooledCellState {
        // Identity from the live config; depth (`bars`) stays the cell's own durable
        // budget — in range mode the config carries the chip's transient fetch budget.
        const live = this.inner?.market;
        const ext = this.inner ? this.dehydrateExt() : Object.keys(this.extState).length > 0 ? { ...this.extState } : undefined;
        const statuslineParts = this.statusPrefs().parts;
        const vr = this.inner?.getVisibleRange() ?? this.lastVisibleRange;
        const visibleRange =
            vr && Number.isFinite(vr.from) && Number.isFinite(vr.to) && vr.to > vr.from
                ? { from: vr.from, to: vr.to }
                : undefined;
        const { visibleRange: _seedVr, data: _seedData, ...baseState } = this.state;
        return {
            ...baseState,
            // The REQUESTED timeframe while a fallback shows another: a reload asks for it again.
            ...(live ? { symbol: live.symbol, provider: live.provider, timeframe: this.fallback && live.symbol === this.fallback.symbol && live.timeframe === this.fallback.timeframe ? this.state.timeframe : live.timeframe } : {}),
            ...(visibleRange ? { visibleRange } : {}),
            // The CHOSEN style while the symbol's data shows a fallback: a reload draws it again.
            priceStyle: this.requestedPriceStyle,
            watermark: this.watermarkOn,
            watermarkPosition: this.watermarkPosition,
            watermarkOpacity: this.watermarkOpacity,
            watermarkSize: this.watermarkSize,
            replayWatermark: this.replayWatermarkOn,
            indicatorTitles: this.indicatorTitlesOn,
            indicatorValues: this.indicatorValuesOn,
            ...(statuslineParts ? { statuslineParts } : {}),
            rendererConfig: this.inner?.renderer.getConfig() ?? undefined,
            drawings: this.inner ? this.inner.drawings.toJSON() : undefined,
            // Natives from the chart's SYNC registry read — an async catalog mirror here
            // lost unload-time saves, and the old empty-set fallbacks resurrected removed
            // indicators. Manifest names fall back to the restored ledger only until the
            // shared manifest settles. See {@link indicatorLedger}. External instances
            // (`ctx.addIndicator`) stay out: their names would never resolve against the
            // manifest — their plugin persists them via the `ext` seam instead.
            indicators: indicatorLedger({
                // Live handles carry what the registry read cannot: the input DELTAS and
                // the hidden flag, so native settings/visibility survive the round-trip.
                present: this.inner ? this.nativeHandles().map((h) => nativeLedgerEntry(h)) : [],
                instanceEntries: this.instances
                    .filter((it) => !it.external)
                    .map((it) => {
                        // LIVE deltas from the handle; a handle-less instance (add failed)
                        // keeps whatever values it was restored with.
                        const d = it.handle ? instanceDeltas(it.handle) : it.values;
                        const hidden = it.handle ? !it.handle.visible : false;
                        return d || hidden ? { name: it.entry.name, ...(d ?? {}), ...(hidden ? { hidden: true } : {}) } : it.entry.name;
                    }),
                pendingManifest: this.pendingManifestNames,
                manifestSettled: this.deps.manifestSettled(),
                volumePending: (this.volumeMayBePending && this.volumeIntent) || (this.inner?.pendingNativeIndicators().includes('volume') ?? false),
            }),
            ...(ext ? { ext } : {}),
        };
    }

    private syncPriceAlerts(): void {
        if (!this.inner || this.destroyed) return;
        const globalSound = isPriceAlertSoundEnabled();
        const alerts = this.symbol ? listPriceAlerts(this.symbol) : [];
        this.inner.renderer.setPriceAlerts?.(
            alerts.map((a) => ({ id: a.id, price: a.price, triggered: a.triggered, sound: globalSound && a.sound !== false })),
        );
    }

    private checkPriceAlertCrossings(bar: OHLCV): void {
        if (this.destroyed || !this.symbol) return;
        const prevPrice = this.lastAlertBarPrice;
        const prevTime = this.lastAlertBarTime;
        this.lastAlertBarPrice = bar.close;
        this.lastAlertBarTime = bar.time;
        const alerts = listPriceAlerts(this.symbol);
        if (alerts.length === 0) return;
        const isNewBar = prevTime !== null && bar.time !== prevTime;
        const globalSound = isPriceAlertSoundEnabled();
        for (const a of alerts) {
            if (a.triggered) continue;
            const crossedByClose =
                prevPrice !== null &&
                ((prevPrice < a.price && bar.close >= a.price) ||
                    (prevPrice > a.price && bar.close <= a.price) ||
                    (bar.close === a.price && prevPrice !== a.price));
            const crossedByWick = isNewBar && bar.low <= a.price && bar.high >= a.price;
            if (!crossedByClose && !crossedByWick) continue;
            markPriceAlertTriggered(a.id);
            if (globalSound && a.sound !== false) playPriceAlertSound();
            const priceText = String(Number(a.price.toFixed(6)));
            this.deps.onPriceAlertTriggered?.(this.id, {
                title: textOf(this.inner?.i18n, TEXT.priceAlertTitle),
                message: textOf(this.inner?.i18n, TEXT.priceAlertCrossed, { price: priceText }),
                time: bar.time,
            });
        }
    }

    destroy(): void {
        this.destroyed = true;
        this.offMarket();
        for (const off of this.priceAlertUnsubs) off();
        this.priceAlertUnsubs.length = 0;
        this.cellControls.destroy();
        this.contextMenu.destroy();
        this.history.destroy();
        this.marketStatus?.stop();
        this.sessionShading.stop();
        this.statusline?.destroy();
        this.watermark?.destroy();
        this.inner?.destroy();
        this.inner = null;
        this.host.remove();
    }
}

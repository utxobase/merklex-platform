// vela/widget — the batteries-included chart app built on the vela/ui kit.
export { VelaWidget, type VelaWidgetOptions } from './VelaWidget';
export type { VelaShellOptions } from './shell-options';
export { Topbar, priceStyleLabel, type TopbarOptions } from './topbar';
export { BarReplayBar, type BarReplayBarDeps } from './bar-replay';
export { PineEditor, type PineEditorOptions, type PineEditorDeps } from './pine-editor';
export {
    registerPineEditorPanel,
    readPineEditor,
    writePineEditor,
    PINE_EDITOR_PANEL_TITLE,
    type PineEditorBridgeSnapshot,
} from './pine-editor-panel';
export { registerWatchlistPanel, WATCHLIST_TITLE } from './watchlist';
export { registerNewsPanel, NEWS_TITLE, type NewsCategory, type NewsItem, type NewsPanelOptions } from './news';
export { registerEventsPanel, EVENTS_TITLE, type EconomicEvent, type EventsCategory, type EventsPanelOptions, type EventsScope } from './events';
export {
    registerHyperliquidPanel,
    HYPERLIQUID_TITLE,
    type HyperliquidLiquidationEvent,
    type HyperliquidMarketMetric,
    type HyperliquidPanelOptions,
    type HyperliquidSnapshot,
    type HyperliquidTab,
    type HyperliquidWhaleTrade,
} from './hyperliquid';
export {
    registerCoinglassPanel,
    COINGLASS_TITLE,
    type BtcHeatmapCluster,
    type BtcHeatmapModel,
    type BtcHeatmapModelId,
    type BtcHeatmapPalette,
    type BtcHeatmapWindow,
    type BtcKlinePoint,
    type CoinglassPanelOptions,
} from './coinglass';
export {
    registerGeminiPanel,
    GEMINI_TITLE,
    GEMINI_MODELS,
    CLAUDE_MODELS,
    AI_MODELS,
    providerForModel,
    defaultGenerateGeminiContent,
    defaultGenerateClaudeContent,
    defaultGenerateContent,
    type AiProvider,
    type AiChatSession,
    type GeminiPanelOptions,
    type GeminiMessage,
    type GeminiRequestParams,
} from './gemini';
export {
    registerPlaygroundLink,
    PLAYGROUND_ACTION_ID,
    type PlaygroundLinkOptions,
} from './playground-link';
export {
    registerChristmasSnow,
    isChristmasSeason,
    CHRISTMAS_SNOW_ACTION_ID,
    type ChristmasSnowOptions,
} from './christmas-snow';
export {
    registerEasterBunny,
    mountEasterBunnyIfRegistered,
    EASTER_BUNNY_ACTION_ID,
    type EasterBunnyOptions,
} from './easter-bunny';
export {
    registerMedusaDraw,
    mountMedusaDrawIfRegistered,
    MEDUSA_DRAW_ACTION_ID,
    type MedusaDrawOptions,
} from './medusa-draw';
export {
    mountMedusaLandingHero,
    type MedusaHeroHandle,
    type MedusaHeroOptions,
} from './medusa-hero';
export { type TerminalStyleMode } from './terminal-modes';
export { listMyScripts, saveMyScript, deleteMyScript, hydrateMyScripts, onMyScriptsChange, type SavedScript, type SavedScriptLanguage } from './my-scripts';
export {
    listSavedLayouts,
    getActiveSavedLayoutId,
    setActiveSavedLayoutId,
    getSavedLayout,
    saveNamedLayout,
    renameSavedLayout,
    deleteSavedLayout,
    hydrateSavedLayouts,
    onSavedLayoutsChange,
    type SavedChartLayout,
    type SavedLayoutMeta,
} from './saved-layouts';
export {
    LoginPanel,
    registerLoginIcons,
    type AuthAdapter,
    type AuthMode,
    type LoginAccount,
    type LoginPanelOptions,
} from './login-panel';
export {
    listPriceAlerts,
    addPriceAlert,
    updatePriceAlertPrice,
    updatePriceAlertSound,
    isPriceAlertSoundEnabled,
    setPriceAlertSoundEnabled,
    playPriceAlertSound,
    markPriceAlertTriggered,
    deletePriceAlert,
    clearPriceAlerts,
    hydratePriceAlerts,
    onPriceAlertsChange,
    type PriceAlert,
} from './price-alerts';
export {
    resolveTopbarComposition,
    topbarHas,
    pinnedTopbarActionIds,
    TOPBAR_BUILTIN_IDS,
    TOPBAR_DEFAULT_LEFT,
    TOPBAR_DEFAULT_RIGHT,
    type TopbarComposition,
    type ResolvedTopbarComposition,
} from './topbar-composition';
export {
    composeSidebar,
    SIDEBAR_DEFAULT_TOP,
    SIDEBAR_DEFAULT_BOTTOM,
    SIDEBAR_PANELS_SLOT,
    SIDEBAR_ACTIONS_SLOT,
    SIDEBAR_SEPARATOR,
    type SidebarComposition,
    type SidebarSource,
    type SidebarLayout,
} from './sidebar-composition';
export { Statusline, type StatuslineMenuHooks, type StatuslinePart } from './statusline';
export { Watermark } from './watermark';
export { Bottombar, RANGE_PRESETS, type BottombarOptions, type RangePreset } from './bottombar';
export {
    MarketResearchDialog,
    RESEARCH_SECTIONS,
    type ResearchSectionId,
    type MarketResearchDialogOptions,
} from './market-research-dialog';
export { SymbolPicker, filterSymbols, TOP_TICKERS, type SymbolPickerOptions } from './symbol-picker';
export { IndicatorPicker, type IndicatorPickerOptions, type IndicatorRow } from './indicator-picker';
export { TimeframeQuick, type TimeframeQuickOptions } from './timeframe-quick';
export { localStorageAdapter, type VelaStorage, type WidgetStorage } from './persist';
// The unified shell-state document — the SAME format `vela/workspace` exposes; the
// widget's `getState()`/`applyState()` speak it with a single `c1` cell.
export { encodeState, decodeState, sanitizeState } from '../state/document';
export type { WorkspaceState, CellState, ChartState, PanelsState, DrawingToolsState } from '../state/document';
export { SidePanel, clampPanelWidth, DEFAULT_PANEL_WIDTH, DEFAULT_PANEL_MIN_WIDTH, DEFAULT_PANEL_MAX_WIDTH, type SidePanelOptions } from './side-panel';
export { PanelDock, type PanelChrome, type PanelDockDeps, type BuiltInPanel } from './panel-dock';
export { ObjectTree } from './object-tree';
export { DataWindow, dataWindowSections, type DataWindowSection, type DataWindowLine } from './data-window';
export { ShortcutsHelp } from './shortcuts-help';
export { ChartContextMenu, type ContextMenuCallbacks } from './context-menu';
export { CONTEXT_MENU_BUILTIN_ORDER } from './context-menu-model';
export {
    registerWidgetAction,
    unregisterWidgetAction,
    widgetActions,
    registerWidgetAttachment,
    unregisterWidgetAttachment,
    widgetAttachments,
    registerSidePanel,
    unregisterSidePanel,
    sidePanels,
    DEFAULT_PANEL_ORDER,
    registerStatePersistence,
    unregisterStatePersistence,
    statePersistenceHandlers,
    topbarActionOverride,
    OVERRIDABLE_TOPBAR_IDS,
    registerSymbolRanking,
    symbolRanking,
    type SymbolRankingHook,
    type StatePersistenceHandler,
    type CellStateContext,
    type ExternalIndicatorEntry,
    type WidgetAttachment,
    type WidgetActionDescriptor,
    type WidgetActionTarget,
    type WidgetContext,
    type ContextMenuPointer,
    type SidePanelDescriptor,
    type SidePanelHandle,
    type SidePanelButton,
    type SidebarControl,
    type FullscreenControl,
} from './contributions';
export { parseTimeframe, timeframeMs, timeframeLabel, chartTimeframeOf, type ParsedTimeframe } from './timeframe';
export { TIMEZONES, normalizeTimezone, tzOffset, tzMenuLabel, tzButtonLabel, type TimezoneEntry } from './timezones';
export { decimalsFor, fmtPrice, fmtChange } from './format';
export {
    resolveIndicators,
    type IndicatorManifest,
    type IndicatorLoader,
    type IndicatorManifestEntry,
    type ResolvedIndicator,
} from './indicators';
export {
    exportChartToCsv,
    exportChartToJson,
    triggerFileDownload,
    type CsvExportOptions,
    type JsonExportMeta,
} from './export-data';

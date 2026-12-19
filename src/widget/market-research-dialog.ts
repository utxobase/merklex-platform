import { Dialog } from '@luxalgo/vela-ui/dialog';
import { createTabs, type TabsHandle } from '@luxalgo/vela-ui/tabs';
import { css } from '@luxalgo/vela-ui/css';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { t } from '@luxalgo/vela-ui/t';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import type { OHLCV } from '../core/model/ohlcv';
import {
    CURATED_US_EQUITIES,
    DEFAULT_MARKET_AI_PACE_MS,
    MARKET_AI_PACE_PRESETS,
    MARKET_AI_RELOAD_COOLDOWN_MS,
    VALUATION_INDICATOR_LABELS,
    cloudForwardHeaders,
    allocateRoundedPercentages,
    computeDcfAnalysis,
    computeEquityRiskPremiumPct,
    computeFundamentalQualityMetrics,
    computeLtpiDashboard,
    computeQuantRiskMetrics,
    computeValuationIndicators,
    computeValuationModel,
    computeWallStreetAnalysis,
    fetchGeminiGapFill,
    fetchGeminiLtpiDcfSnapshot,
    fetchGeminiResearchSnapshot,
    fetchGeminiStockBars,
    parseMarketCapString,
    readCachedAiBars,
    readCloudConnectionConfig,
    readCustomTechnicalSlots,
    readGeminiKeyForMarket,
    readMarketAiPaceMs,
    writeCloudConnectionConfig,
    writeCustomTechnicalSlots,
    writeMarketAiPaceMs,
    type CustomTechnicalSlot,
    type DcfAnalysisResult,
    type ForwardReturnReport,
    type GeminiQuantSnapshot,
    type GeminiTextGenerator,
    type LtpiDashboardResult,
    type PointInTimeFilingEntry,
    type PointInTimeTreasuryEntry,
    type ValuationIndicatorBundle,
    type ValuationIndicatorId,
    type ValuationModelResult,
    type WallStreetAnalysisResult,
} from '../data/providers/stocks';
import { mountMedusaLoadingContent } from '../renderers/native/chrome/MedusaStartupOverlay';
import { injectChromeStyles } from '../ui/chromeStyles';
import { attachDockMagnify, type DockMagnifyHandle } from '../ui/dockMagnify';

export type ResearchSectionId =
    | 'screener'
    | 'financials'
    | 'kpis'
    | 'quant'
    | 'valuation'
    | 'ltpi'
    | 'wsa'
    | 'earnings'
    | 'options'
    | 'ownership'
    | 'filings'
    | 'macro'
    | 'buzz';

export const RESEARCH_SECTIONS: readonly ResearchSectionId[] = [
    'screener',
    'financials',
    'kpis',
    'quant',
    'valuation',
    'ltpi',
    'wsa',
    'earnings',
    'options',
    'ownership',
    'filings',
    'macro',
    'buzz',
];

function registerResearchIcons(): void {
    if (!iconMarkup('mr-screener')) registerIcon('mr-screener', svg16('<path d="M2 12h2.5V8H2zm4.7 0h2.6V5H6.7zm4.8 0H14V3h-2.5z"/>'));
    if (!iconMarkup('mr-financials')) registerIcon('mr-financials', svg16('<rect x="2.5" y="2" width="11" height="12" rx="1.2"/><path d="M5 5.5h6M5 8h6M5 10.5h3.5"/>'));
    if (!iconMarkup('mr-kpis')) registerIcon('mr-kpis', svg16('<path d="M2.5 11.5 6 7.8l2.5 2.4 5-5.7"/><path d="M10.5 4.5h3v3"/>'));
    if (!iconMarkup('mr-quant')) registerIcon('mr-quant', svg16('<circle cx="8" cy="8" r="5.5"/><path d="M4.5 10.5 7 7l2.2 1.8 2.8-3.8"/>'));
    if (!iconMarkup('mr-valuation')) registerIcon('mr-valuation', svg16('<path d="M2 12.2C5 10 8.5 7 14 3.5"/><path d="M2 8.5Q8 10 14 5.5" stroke-dasharray="2 1.5"/>'));
    if (!iconMarkup('mr-ltpi')) registerIcon('mr-ltpi', svg16('<path d="M2.5 11.5a5.5 5.5 0 0 1 11 0"/><path d="M8 11.5l3-4.2"/><circle cx="8" cy="11.5" r="1.2"/>'));
    if (!iconMarkup('mr-wsa')) registerIcon('mr-wsa', svg16('<path d="M2 13.5h12M3.5 13.5V7l4.5-4 4.5 4v6.5M6.5 13.5V9.5h3v4"/>'));
    if (!iconMarkup('mr-earnings')) registerIcon('mr-earnings', svg16('<rect x="2" y="3" width="12" height="10.5" rx="1.2"/><path d="M5 1.8v2.4M11 1.8v2.4M2 6.5h12"/>'));
    if (!iconMarkup('mr-options')) registerIcon('mr-options', svg16('<path d="M2.5 12C5 4.5 11 4.5 13.5 12"/><path d="M8 3.5v9.5"/>'));
    if (!iconMarkup('mr-ownership')) registerIcon('mr-ownership', svg16('<circle cx="6" cy="5.5" r="2.2"/><path d="M2.2 13a3.8 3.8 0 0 1 7.6 0"/><circle cx="11.5" cy="6.2" r="1.6"/><path d="M10 13h4"/>'));
    if (!iconMarkup('mr-filings')) registerIcon('mr-filings', svg16('<path d="M4 2h5.5L13 5.5V14H4z"/><path d="M9.5 2v3.5H13M6 8.5h4.5M6 11h3"/>'));
    if (!iconMarkup('mr-macro')) registerIcon('mr-macro', svg16('<circle cx="8" cy="8" r="5.5"/><path d="M2.8 8h10.4M8 2.5a8.5 8.5 0 0 1 0 11M8 2.5a8.5 8.5 0 0 0 0 11"/>'));
    if (!iconMarkup('mr-buzz')) registerIcon('mr-buzz', svg16('<path d="M8.8 1.8 3.5 9h4l-.8 5.2L12.5 7h-4z"/>'));
    if (!iconMarkup('mr-cloud')) registerIcon('mr-cloud', svg16('<path d="M4.5 12.2h7.2a2.6 2.6 0 0 0 .4-5.1A3.6 3.6 0 0 0 5.3 6a3 3 0 0 0-.8 6.2z"/>'));
    if (!iconMarkup('mr-reload')) registerIcon('mr-reload', svg16('<path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65"/><path d="M13.5 2.5v3h-3"/>'));
}

registerResearchIcons();

const TEXT = {
    title: msg('widget.research.title', 'Market & Equity Research'),
    screener: msg('widget.research.tab.screener', 'Screener'),
    financials: msg('widget.research.tab.financials', 'Financials'),
    kpis: msg('widget.research.tab.kpis', 'KPIs'),
    quant: msg('widget.research.tab.quant', 'Quant & Risk'),
    valuation: msg('widget.research.tab.valuation', 'Valuation'),
    ltpi: msg('widget.research.tab.ltpi', 'LTPI'),
    wsa: msg('widget.research.tab.wsa', 'WSA'),
    earnings: msg('widget.research.tab.earnings', 'Earnings'),
    options: msg('widget.research.tab.options', 'Options & IV'),
    ownership: msg('widget.research.tab.ownership', 'Ownership'),
    filings: msg('widget.research.tab.filings', 'Filings'),
    macro: msg('widget.research.tab.macro', 'Macro & Econ'),
    buzz: msg('widget.research.tab.buzz', 'Buzz & News'),
    tickerPlaceholder: msg('widget.research.tickerPlaceholder', 'Search stocks (e.g. AAPL, NVDA)…'),
    searchToggleLabel: msg('widget.research.searchToggle', 'Browse all stocks'),
    searchCount: msg('widget.research.searchCount', '{shown} of {total} stocks & indices'),
    searchEmpty: msg('widget.research.searchEmpty', 'No matching stock symbols'),
    cloudBtn: msg('widget.research.cloudBtn', 'Cloud API'),
    cloudUrlPlaceholder: msg('widget.research.cloudUrl', 'https://api.gloom.sh'),
    cloudTokenPlaceholder: msg('widget.research.cloudToken', 'Optional bearer token'),
    cloudSave: msg('widget.research.cloudSave', 'Save'),
    cloudClear: msg('widget.research.cloudClear', 'Reset'),
    loading: msg('widget.research.loading', 'Loading live market data…'),
    annual: msg('widget.research.annual', 'Annual (10-K)'),
    quarterly: msg('widget.research.quarterly', 'Quarterly (10-Q)'),
    loadChart: msg('widget.research.loadChart', 'Chart'),
    reloadBtn: msg('widget.research.reload', 'Reload'),
    paceLabel: msg('widget.research.paceLabel', 'Pace'),
    paceAuto: msg('widget.research.paceAuto', '{interval} auto'),
    paceManual: msg('widget.research.paceManual', 'Manual'),
    statusLiveApis: msg('widget.research.statusLiveApis', 'Live Free APIs · {pace}'),
    statusGeminiIdle: msg('widget.research.statusGeminiIdle', 'Gemini AI · {pace}'),
    statusGeminiSyncing: msg('widget.research.statusGeminiSyncing', 'Gemini AI ({pace}) · syncing…'),
    statusGeminiUpdated: msg('widget.research.statusGeminiUpdated', 'Gemini AI · {pace} ({window})'),
    fullscreenLabel: msg('widget.research.fullscreen', 'Full screen'),
    exitFullscreenLabel: msg('widget.research.exitFullscreen', 'Exit Full screen'),
    closeLabel: msg('widget.research.close', 'Close'),
} as const;

const SECTION_LABELS: Readonly<Record<ResearchSectionId, MessageLike>> = {
    screener: TEXT.screener,
    financials: TEXT.financials,
    kpis: TEXT.kpis,
    quant: TEXT.quant,
    valuation: TEXT.valuation,
    ltpi: TEXT.ltpi,
    wsa: TEXT.wsa,
    earnings: TEXT.earnings,
    options: TEXT.options,
    ownership: TEXT.ownership,
    filings: TEXT.filings,
    macro: TEXT.macro,
    buzz: TEXT.buzz,
};

const STYLE_ID = 'vela-market-research';

const CSS = css`@layer vela.chrome {

.vela-mr-dialog[data-slot='dialog-content'] {
    width: min(94vw, 940px);
    max-width: min(94vw, 940px);
    max-height: min(84vh, 680px);
}
.vela-mr-dialog[data-slot='dialog-content'][data-fullscreen='1'] {
    position: fixed;
    inset: 0;
    width: 100vw;
    max-width: 100vw;
    height: 100vh;
    max-height: 100vh;
    border-radius: 0;
    margin: 0;
}
.vela-mr-dialog[data-fullscreen='1'] .vela-mr-ltpi-grid {
    grid-template-columns: minmax(300px, 390px) minmax(0, 1fr);
}
.vela-mr-dialog[data-fullscreen='1'] .vela-mr-gauge-svg {
    max-width: 340px;
}
.vela-mr-dialog [data-slot='dialog-header'] {
    display: none;
}
.vela-mr-dialog [data-slot='dialog-body'][data-flush] {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: ${t.bg};
}
.vela-mr-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-bottom: 1px solid ${t.border};
    background: ${t.surface};
}
.vela-mr-title {
    font-size: 14px;
    font-weight: 700;
    color: ${t.fg.bright};
    white-space: nowrap;
}
.vela-mr-ticker-form {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 2px;
}
.vela-mr-ticker-input {
    width: 158px;
    height: 28px;
    padding: 0 26px 0 10px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.bright};
    font-family: ${t.font};
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
}
.vela-mr-search-toggle {
    all: unset;
    box-sizing: border-box;
    position: absolute;
    inset-inline-end: 2px;
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-mr-search-toggle:hover { color: ${t.fg.bright}; background: ${t.hover}; }
.vela-mr-search-menu {
    position: absolute;
    inset-block-start: calc(100% + 4px);
    inset-inline-start: 0;
    width: 340px;
    max-height: 360px;
    z-index: ${t.z.popover};
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: ${t.surface.overlay};
    box-shadow: ${t.shadow.dialog};
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
.vela-mr-search-menu[hidden] { display: none; }
.vela-mr-search-head {
    padding: 6px 10px;
    border-bottom: 1px solid ${t.border.soft};
    background: ${t.surface.sunken};
    font-size: 10.5px;
    font-weight: 700;
    color: ${t.fg.muted};
    letter-spacing: 0.03em;
}
.vela-mr-search-list {
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 4px;
    gap: 2px;
}
.vela-mr-search-item {
    all: unset;
    box-sizing: border-box;
    display: grid;
    grid-template-columns: 70px 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: ${t.radius.sm};
    cursor: pointer;
    font-size: 12px;
    color: ${t.fg};
}
.vela-mr-search-item:hover,
.vela-mr-search-item[data-active='1'] {
    background: ${t.hover};
    color: ${t.fg.bright};
}
.vela-mr-search-item[data-selected='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
}
.vela-mr-search-sym {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.vela-mr-search-desc {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11.5px;
    color: ${t.fg.muted};
}
.vela-mr-search-item[data-selected='1'] .vela-mr-search-desc,
.vela-mr-search-item[data-selected='1'] .vela-mr-search-ex {
    color: ${t.selected.fg};
}
.vela-mr-search-ex {
    font-size: 10.5px;
    font-weight: 600;
    color: ${t.fg.muted};
    white-space: nowrap;
}
.vela-mr-quote-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: ${t.fg.bright};
}
.vela-mr-quote-chg[data-dir='up'] { color: ${t.up}; font-weight: 600; }
.vela-mr-quote-chg[data-dir='down'] { color: ${t.down}; font-weight: 600; }
.vela-mr-spacer { flex: 1 1 auto; }
.vela-mr-btn {
    all: unset;
    box-sizing: border-box;
    height: 26px;
    padding: 0 10px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg};
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-mr-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-mr-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.vela-mr-btn[data-active='1'] { background: ${t.selected.bg}; color: ${t.selected.fg}; border-color: ${t.selected.bg}; }
.vela-mr-pace {
    height: 26px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg};
    font-family: ${t.font};
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
}
.vela-mr-ai-status {
    font-size: 11px;
    color: ${t.fg.muted};
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.vela-mr-close {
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
}
.vela-mr-close:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-mr-cloudbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border-bottom: 1px solid ${t.border.soft};
    background: ${t.surface.sunken};
}
.vela-mr-cloudbar[hidden] { display: none; }
.vela-mr-cloud-input {
    flex: 1 1 180px;
    height: 28px;
    padding: 0 10px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.bg};
    color: ${t.fg.bright};
    font-size: 12px;
}
.vela-mr-tabsbar {
    display: flex;
    align-items: center;
    padding: 6px 14px;
    border-bottom: 1px solid ${t.border.soft};
    background: ${t.surface.sunken};
    overflow-x: auto;
    scrollbar-width: none;
}
.vela-mr-tabsbar::-webkit-scrollbar { display: none; }
.vela-mr-tabs [data-slot='tabs-trigger'] {
    height: 28px;
    padding: 0 10px;
    font-size: 12px;
    white-space: nowrap;
}
.vela-mr-tabs [data-slot='tabs-trigger'][data-dock-mag='1'] {
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-mr-body {
    flex: 1 1 auto;
    min-height: 280px;
    overflow-y: auto;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 14px;
}
.vela-mr-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 8px;
}
.vela-mr-card {
    padding: 10px 12px;
    border-radius: ${t.radius.md};
    background: ${t.surface};
    border: 1px solid ${t.border.soft};
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.vela-mr-card-k { font-size: 11px; color: ${t.fg.muted}; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.vela-mr-card-v { font-size: 15px; color: ${t.fg.bright}; font-weight: 700; font-variant-numeric: tabular-nums; }
.vela-mr-subrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.vela-mr-section-title { font-size: 12px; font-weight: 700; color: ${t.fg.bright}; text-transform: uppercase; letter-spacing: 0.05em; }
.vela-mr-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
}
.vela-mr-table th,
.vela-mr-table td {
    padding: 7px 8px;
    border-bottom: 1px solid ${t.border.soft};
    text-align: start;
}
.vela-mr-table th {
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
}
.vela-mr-table tr:hover td { background: ${t.hover}; }
.vela-mr-num { text-align: end; }
.vela-mr-link {
    color: ${t.accent};
    text-decoration: none;
    font-weight: 600;
}
.vela-mr-link:hover { text-decoration: underline; }
.vela-mr-status { font-size: 11.5px; color: ${t.fg.muted}; }
.vela-mr-thesis-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 10px;
}
.vela-mr-thesis-card {
    padding: 10px 12px;
    border-radius: ${t.radius.md};
    background: ${t.surface};
    border: 1px solid ${t.border.soft};
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.vela-mr-thesis-list {
    margin: 0;
    padding-inline-start: 16px;
    font-size: 12px;
    line-height: 1.45;
    color: ${t.fg};
}
.vela-mr-dir[data-dir='up'] { color: ${t.up}; }
.vela-mr-dir[data-dir='down'] { color: ${t.down}; }
.vela-mr-val-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
}
.vela-mr-val-pill {
    padding: 4px 8px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border.soft};
    background: ${t.surface};
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
}
.vela-mr-val-pill:hover {
    color: ${t.fg};
    background: ${t.hover};
}
.vela-mr-val-pill[data-active='1'] {
    background: ${t.accent};
    color: ${t.bg};
    border-color: ${t.accent};
}
.vela-mr-val-wrap {
    border: 1px solid ${t.border.soft};
    border-radius: ${t.radius.md};
    background: ${t.surface};
    padding: 10px 12px 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.vela-mr-val-svg {
    width: 100%;
    height: auto;
    display: block;
}
.vela-mr-val-grid-line {
    stroke: ${t.border.soft};
    stroke-width: 1;
    stroke-dasharray: 2 3;
}
.vela-mr-val-axis-txt {
    fill: ${t.fg.muted};
    font-size: 10px;
    font-family: ${t.font};
}
.vela-mr-val-band-outer {
    fill: ${t.accent};
    fill-opacity: 0.05;
    stroke: none;
}
.vela-mr-val-band-inner {
    fill: ${t.accent};
    fill-opacity: 0.12;
    stroke: none;
}
.vela-mr-val-band-upper {
    fill: ${t.down};
    fill-opacity: 0.09;
    stroke: none;
}
.vela-mr-val-band-lower {
    fill: ${t.up};
    fill-opacity: 0.09;
    stroke: none;
}
.vela-mr-val-std-line {
    fill: none;
    stroke-width: 1.1;
    stroke-dasharray: 4 3;
    stroke-opacity: 0.72;
}
.vela-mr-val-std-line[data-band='u2'] { stroke: ${t.down}; }
.vela-mr-val-std-line[data-band='u1'] { stroke: ${t.down}; stroke-opacity: 0.45; }
.vela-mr-val-std-line[data-band='l1'] { stroke: ${t.up}; stroke-opacity: 0.45; }
.vela-mr-val-std-line[data-band='l2'] { stroke: ${t.up}; }
.vela-mr-val-fair-line {
    fill: none;
    stroke: ${t.accent};
    stroke-width: 2;
    stroke-dasharray: 6 3;
}
.vela-mr-val-spread-area[data-dir='pos'] {
    fill: ${t.down};
    fill-opacity: 0.14;
}
.vela-mr-val-spread-area[data-dir='neg'] {
    fill: ${t.up};
    fill-opacity: 0.14;
}
.vela-mr-val-spread-bar[data-dir='pos'] { fill: ${t.down}; fill-opacity: 0.55; }
.vela-mr-val-spread-bar[data-dir='neg'] { fill: ${t.up}; fill-opacity: 0.55; }
.vela-mr-val-spread-line {
    fill: none;
    stroke: ${t.fg.bright};
    stroke-width: 1.4;
}
.vela-mr-val-ind-line {
    fill: none;
    stroke: ${t.highlight};
    stroke-width: 1.3;
    stroke-dasharray: 3 3;
}
.vela-mr-val-price-line {
    fill: none;
    stroke: ${t.up};
    stroke-width: 2;
}
.vela-mr-val-price-line[data-regime='Overvalued'],
.vela-mr-val-price-line[data-regime='Premium'] {
    stroke: ${t.down};
}
.vela-mr-val-ai-line {
    fill: none;
    stroke: ${t.fg};
    stroke-width: 1.4;
    stroke-dasharray: 2 3;
}
.vela-mr-val-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 11px;
    color: ${t.fg.muted};
    align-items: center;
}
.vela-mr-val-legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
}
.vela-mr-val-swatch {
    width: 12px;
    height: 3px;
    border-radius: 2px;
    display: inline-block;
    background: ${t.accent};
}
.vela-mr-val-swatch[data-kind='price'] { background: ${t.up}; }
.vela-mr-val-swatch[data-kind='band'] { background: ${t.accent}; opacity: 0.4; height: 8px; }
.vela-mr-val-swatch[data-kind='ai'] { background: ${t.fg}; }
.vela-mr-val-swatch[data-kind='low'] { background: ${t.up}; }
.vela-mr-val-swatch[data-kind='high'] { background: ${t.down}; }
.vela-mr-val-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.vela-mr-zoom-group {
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
.vela-mr-val-seg {
    fill: none;
    stroke: ${t.accent};
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
}
.vela-mr-val-seg[data-zone='low'] { stroke: ${t.up}; }
.vela-mr-val-seg[data-zone='high'] { stroke: ${t.down}; }
.vela-mr-val-marker[data-kind='low'] { fill: ${t.up}; stroke: ${t.bg}; stroke-width: 1.5; }
.vela-mr-val-marker[data-kind='high'] { fill: ${t.down}; stroke: ${t.bg}; stroke-width: 1.5; }
.vela-mr-val-marker-txt {
    font-size: 9.5px;
    font-weight: 700;
    font-family: ${t.font};
    fill: ${t.fg.bright};
}
.vela-mr-val-marker-txt[data-kind='low'] { fill: ${t.up}; }
.vela-mr-val-marker-txt[data-kind='high'] { fill: ${t.down}; }
.vela-mr-ltpi-topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.vela-mr-ltpi-grid {
    display: grid;
    grid-template-columns: minmax(270px, 340px) minmax(0, 1fr);
    gap: 12px;
    align-items: stretch;
}
.vela-mr-ltpi-card {
    border: 1px solid ${t.border.soft};
    border-radius: ${t.radius.md};
    background: ${t.surface};
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.vela-mr-gauge-svg {
    width: 100%;
    max-width: 300px;
    height: auto;
    align-self: center;
    display: block;
}
.vela-mr-gauge-arc {
    fill: none;
    stroke-width: 14;
    stroke-linecap: butt;
}
.vela-mr-gauge-arc[data-zone='sell'] { stroke: ${t.down}; }
.vela-mr-gauge-arc[data-zone='neutral'] { stroke: ${t.highlight}; }
.vela-mr-gauge-arc[data-zone='buy'] { stroke: ${t.up}; }
.vela-mr-gauge-needle {
    stroke: ${t.fg.bright};
    stroke-width: 2.5;
    stroke-linecap: round;
}
.vela-mr-gauge-pivot {
    fill: ${t.fg.bright};
}
.vela-mr-gauge-val {
    fill: ${t.fg.bright};
    font-size: 20px;
    font-weight: 800;
    font-family: ${t.font};
}
.vela-mr-gauge-sub {
    fill: ${t.fg.muted};
    font-size: 10.5px;
    font-weight: 700;
    font-family: ${t.font};
}
.vela-mr-cloud-wrap {
    border: 1px solid ${t.border.soft};
    border-radius: ${t.radius.sm};
    background: ${t.surface.sunken};
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.vela-mr-cloud-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
}
.vela-mr-cloud-chip {
    padding: 3px 7px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border.soft};
    background: ${t.surface};
    font-size: 10.5px;
    font-weight: 700;
    color: ${t.fg};
}
.vela-mr-cloud-chip[data-bias='up'] { border-color: ${t.up}; color: ${t.up}; }
.vela-mr-cloud-chip[data-bias='down'] { border-color: ${t.down}; color: ${t.down}; }
.vela-mr-z-bars {
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.vela-mr-z-row {
    display: grid;
    grid-template-columns: 98px 1fr 44px;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: ${t.fg};
}
.vela-mr-z-track {
    position: relative;
    height: 7px;
    border-radius: ${t.radius.sm};
    background: ${t.border.soft};
    overflow: hidden;
}
.vela-mr-z-fill {
    position: absolute;
    inset-block: 0;
    background: ${t.highlight};
}
.vela-mr-z-fill[data-dir='up'] { background: ${t.up}; }
.vela-mr-z-fill[data-dir='down'] { background: ${t.down}; }
.vela-mr-sdca-svg,
.vela-mr-wsa-svg {
    width: 100%;
    height: auto;
    display: block;
}
.vela-mr-sdca-zone {
    fill-opacity: 0.11;
}
.vela-mr-sdca-zone[data-zone='sell'] { fill: ${t.down}; }
.vela-mr-sdca-zone[data-zone='trim'] { fill: ${t.highlight}; }
.vela-mr-sdca-zone[data-zone='accumulate'] { fill: ${t.accent}; }
.vela-mr-sdca-zone[data-zone='buy'] { fill: ${t.up}; }
.vela-mr-sdca-price {
    fill: none;
    stroke: ${t.fg.bright};
    stroke-width: 1.7;
}
.vela-mr-sdca-seg {
    fill: none;
    stroke-width: 2;
    stroke-linecap: round;
}
.vela-mr-sdca-seg[data-zone='buy'] { stroke: ${t.up}; }
.vela-mr-sdca-seg[data-zone='accumulate'] { stroke: ${t.highlight}; }
.vela-mr-sdca-seg[data-zone='trim'] { stroke: ${t.accent}; }
.vela-mr-sdca-seg[data-zone='sell'] { stroke: ${t.down}; }
.vela-mr-sdca-brush-bg {
    fill: ${t.surface.sunken};
    stroke: ${t.border.soft};
    stroke-width: 1;
}
.vela-mr-sdca-brush-win {
    fill: ${t.accent};
    fill-opacity: 0.14;
    stroke: ${t.accent};
    stroke-width: 1;
}
.vela-mr-custom-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 8px;
}
.vela-mr-custom-slot {
    padding: 8px 10px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border.soft};
    background: ${t.surface};
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.vela-mr-custom-row {
    display: flex;
    align-items: center;
    gap: 6px;
}
.vela-mr-custom-name,
.vela-mr-custom-z {
    height: 26px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.bright};
    font-family: ${t.font};
    font-size: 11.5px;
}
.vela-mr-custom-name { flex: 1 1 auto; min-width: 0; }
.vela-mr-custom-z { width: 68px; text-align: end; }
.vela-mr-wsa-zone { fill-opacity: 0.12; }
.vela-mr-wsa-zone[data-zone='high-value'] { fill: ${t.up}; }
.vela-mr-wsa-zone[data-zone='fair-value'] { fill: ${t.highlight}; }
.vela-mr-wsa-zone[data-zone='low-value'] { fill: ${t.down}; }
.vela-mr-wsa-seg {
    fill: none;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke: ${t.highlight};
}
.vela-mr-wsa-seg[data-zone='high-value'] { stroke: ${t.up}; }
.vela-mr-wsa-seg[data-zone='low-value'] { stroke: ${t.down}; }
.vela-mr-zoom-sel {
    fill: ${t.accent};
    fill-opacity: 0.18;
    stroke: ${t.accent};
    stroke-width: 1;
}
.vela-mr-xhair-line {
    stroke: ${t.fg.muted};
    stroke-width: 1;
    stroke-dasharray: 3 3;
    pointer-events: none;
}
.vela-mr-xhair-dot {
    fill: ${t.fg.bright};
    stroke: ${t.accent};
    stroke-width: 1.5;
    pointer-events: none;
}
.vela-mr-xhair-hud {
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: ${t.fg.bright};
    min-height: 16px;
}
.vela-mr-veto-badge {
    padding: 3px 8px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.down};
    color: ${t.down};
    font-size: 11px;
    font-weight: 700;
}
.vela-mr-date-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: ${t.fg.muted};
}
.vela-mr-date-input {
    height: 24px;
    padding: 0 6px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.bright};
    font-family: ${t.font};
    font-size: 11px;
}
@media (max-width: 780px) {
    .vela-mr-ltpi-grid { grid-template-columns: 1fr; }
}

}`;

export interface MarketResearchDialogOptions {
    host: HTMLElement;
    activeSymbol: () => string;
    /** Live spot close from the active chart, kept in sync when opening or viewing the same symbol. */
    activePrice?: () => number | null;
    onSelectTicker?: (symbol: string) => void;
    apiBase?: string;
    fetcher?: typeof fetch;
    /** Optional Gemini API key override (defaults to saved `vela-gemini-api-key-v1`). */
    geminiApiKey?: string;
    /** Custom Gemini text generator (useful in unit tests). */
    generateGemini?: GeminiTextGenerator;
    /** Minimum cooldown between manual reloads in ms (defaults to 15s). */
    reloadCooldownMs?: number;
    i18n?: Translator;
}

interface SecFilingsPayload {
    ticker: string;
    cik: string | null;
    name: string;
    filings: Array<{ form: string; filingDate: string; reportDate: string; description: string; url: string }>;
    insiders: Array<{ form: string; filingDate: string; reportDate: string; description: string; url: string }>;
}

interface FinancialRow {
    period: string;
    periodEnd?: string;
    filed: string;
    revenue?: number;
    grossProfit?: number;
    operatingIncome?: number;
    netIncome?: number;
    eps?: number;
    operatingCashFlow?: number;
    freeCashFlow?: number;
    totalAssets?: number;
    totalDebt?: number;
    totalEquity?: number;
    cash?: number;
    shares?: number;
    buybacks?: number;
}

interface SecFinancialsPayload {
    ticker: string;
    cik: string | null;
    name: string;
    annual: FinancialRow[];
    quarterly: FinancialRow[];
    kpis: Record<string, number | null> | null;
}

interface QuotePayload {
    ticker: string;
    price: number;
    changePct: number;
    volume: number;
    fiftyTwoWeekHigh?: number;
    fiftyTwoWeekLow?: number;
    marketCap?: string;
    peRatio?: string;
    forwardPe?: string;
    sector?: string;
    industry?: string;
    oneYrTarget?: string;
    dividendYield?: string;
    _source?: 'live-api' | 'gemini-ai';
    _fetchedAt?: number;
}

interface ValuationSummaryRow {
    ticker: string;
    assetType?: string;
    currentPrice: number;
    fairValue: number;
    upsidePct: number;
    zScore: number;
    regime: string;
}

const TOP_US_STOCKS_AND_INDICES: readonly string[] = [
    'AAPL',
    'MSFT',
    'NVDA',
    'AMZN',
    'GOOGL',
    'META',
    'TSLA',
    'AVGO',
    'BRK-B',
    'JPM',
    'LLY',
    'COST',
    'NFLX',
    'AMD',
    'V',
    'SPY',
    'QQQ',
    'IWM',
    'DIA',
    'SPX',
    'NDX',
    'DJI',
    'RUT',
    'VIX',
];

const US_INDEX_TICKERS = new Set(['SPX', 'NDX', 'DJI', 'RUT', 'VIX']);

interface ScreenerPayload {
    source?: string;
    sectors?: Array<{ ticker: string; price?: number; changePct?: number }>;
    indices?: Array<{ ticker: string; price?: number; changePct?: number }>;
    equities?: Array<{ ticker: string; name: string; price?: number; change?: number; changePct?: number; marketCap?: string }>;
}

interface MacroPayload {
    source?: string;
    yieldCurve?: { date: string; yields: Array<{ tenor: string; rate: number }> } | null;
    fred?: Array<{ id: string; name: string; date: string; value: number; change: number }>;
    dgs10History?: Array<{ date: string; value: number }>;
    econAsOf?: string;
    economicEvents?: Array<Record<string, string>>;
    cot?: Array<{
        market: string;
        date: string;
        openInterest: number;
        assetMgrLong: number;
        assetMgrShort: number;
        levLong: number;
        levShort: number;
    }>;
}

const MACRO_EVENTS_FALLBACK = [
    { date: 'Weekly Wed', event: 'MBA Mortgage Applications / EIA Petroleum', impact: 'Medium', source: 'EIA' },
    { date: 'Weekly Thu', event: 'Initial Jobless Claims', impact: 'High', source: 'US Dept. of Labor' },
    { date: 'Monthly', event: 'FOMC Rate Decision & Statement', impact: 'High', source: 'Federal Reserve / FRED' },
    { date: 'Monthly', event: 'US CPI / Core CPI YoY & MoM', impact: 'High', source: 'BLS / FRED' },
    { date: 'Monthly', event: 'Nonfarm Payrolls & Unemployment Rate', impact: 'High', source: 'BLS / FRED' },
    { date: 'Weekly Fri', event: 'CFTC Commitments of Traders (COT Board)', impact: 'Medium', source: 'CFTC' },
];

const CURATED_RATES_FALLBACK = [
    { name: 'Fed Funds Effective (FEDFUNDS)', rate: '4.33%', chg: '0.00%' },
    { name: 'US 3M Treasury Bill (DGS3MO)', rate: '4.28%', chg: '-0.02%' },
    { name: 'US 2Y Treasury Note (DGS2)', rate: '4.14%', chg: '+0.03%' },
    { name: 'US 10Y Treasury Note (DGS10)', rate: '4.22%', chg: '+0.04%' },
    { name: 'SOFR Overnight Rate', rate: '4.31%', chg: '-0.01%' },
];

/**
 * Unified Market & Equity Research modal dialog launched from Bottombar feature pills
 * (Screener, Financials, KPIs, Earnings, Options & IV, Ownership, Filings, Macro, Buzz & News).
 */
export class MarketResearchDialog {
    private readonly doc: Document;
    private readonly apiBase: string;
    private readonly fetcher: typeof fetch | null;
    private readonly dialog: Dialog;
    private readonly tabs: TabsHandle;
    private readonly tabsDockMag: DockMagnifyHandle;
    private readonly tickerForm: HTMLFormElement;
    private readonly tickerInput: HTMLInputElement;
    private readonly searchToggleBtn: HTMLButtonElement;
    private readonly searchMenu: HTMLElement;
    private readonly searchHeadEl: HTMLElement;
    private readonly searchListEl: HTMLElement;
    private readonly onDocPointerDown: (ev: Event) => void;
    private readonly onFullscreenChange: () => void;
    private readonly titleEl: HTMLElement;
    private readonly quoteEl: HTMLElement;
    private readonly aiStatusEl: HTMLElement;
    private readonly paceSelect: HTMLSelectElement;
    private readonly reloadBtn: HTMLButtonElement;
    private readonly reloadBtnLabel: HTMLElement;
    private readonly cloudBar: HTMLElement;
    private readonly cloudBtn: HTMLButtonElement;
    private readonly cloudBtnLabel: HTMLElement;
    private readonly cloudUrlInput: HTMLInputElement;
    private readonly cloudTokenInput: HTMLInputElement;
    private readonly saveCloudBtn: HTMLButtonElement;
    private readonly clearCloudBtn: HTMLButtonElement;
    private readonly closeBtn: HTMLButtonElement;
    private readonly bodyEl: HTMLElement;
    private i18n?: Translator;
    private section: ResearchSectionId = 'screener';
    private currentTicker = 'AAPL';
    private finPeriod: 'annual' | 'quarterly' = 'annual';
    private paceMs: number = readMarketAiPaceMs();
    private lastAiUpdateAt: number | null = null;
    private lastManualReloadAt = 0;
    private aiActive = false;
    private aiModelUsed = '';
    private autoTimer: ReturnType<typeof setInterval> | null = null;
    private cooldownTimer: ReturnType<typeof setInterval> | null = null;
    private quoteCache = new Map<string, QuotePayload>();
    private filingsCache = new Map<string, SecFilingsPayload>();
    private finCache = new Map<string, SecFinancialsPayload>();
    private bundleCache = new Map<string, Record<string, unknown>>();
    private barsCache = new Map<string, OHLCV[]>();
    private quantCache = new Map<string, GeminiQuantSnapshot>();
    private screenerCache: ScreenerPayload | null = null;
    private macroCache: MacroPayload | null = null;
    private valuationsCache: ValuationSummaryRow[] | null = null;
    private universeCache: Array<{ ticker: string; description: string; exchange: string }> | null = null;
    private universeLoading: Promise<void> | null = null;
    private searchHighlightIdx = 0;
    private searchShowAllOnFocus = false;
    private gapFillTried = new Set<string>();
    private valZoom: { start: number; end: number } = { start: 0, end: 1 };
    private ltpiZoom: { start: number; end: number } = { start: 0, end: 1 };
    private wsaZoom: { start: number; end: number } = { start: 0, end: 1 };
    private selectedValIndicator: ValuationIndicatorId = 'all';
    private includeFlowsOverlay = false;
    private isFullscreen = false;
    private loadToken = 0;
    private loadingDispose: (() => void) | null = null;

    constructor(private readonly opts: MarketResearchDialogOptions) {
        this.doc = opts.host.ownerDocument;
        this.apiBase = (opts.apiBase ?? '/api').replace(/\/+$/, '');
        this.fetcher = opts.fetcher ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
        this.i18n = opts.i18n;
        injectChromeStyles(STYLE_ID, CSS, this.doc);

        this.titleEl = this.doc.createElement('span');
        this.titleEl.className = 'vela-mr-title';
        this.titleEl.textContent = this.t(TEXT.title);

        this.tickerInput = this.doc.createElement('input');
        this.tickerInput.className = 'vela-mr-ticker-input';
        this.tickerInput.placeholder = this.t(TEXT.tickerPlaceholder);
        this.tickerInput.setAttribute('autocomplete', 'off');
        this.tickerInput.setAttribute('aria-haspopup', 'listbox');

        this.searchToggleBtn = this.doc.createElement('button');
        this.searchToggleBtn.type = 'button';
        this.searchToggleBtn.className = 'vela-mr-search-toggle';
        this.searchToggleBtn.setAttribute('aria-label', this.t(TEXT.searchToggleLabel));
        this.searchToggleBtn.appendChild(iconEl('chevron-down', this.doc));

        this.searchHeadEl = this.doc.createElement('div');
        this.searchHeadEl.className = 'vela-mr-search-head';
        this.searchListEl = this.doc.createElement('div');
        this.searchListEl.className = 'vela-mr-search-list';
        this.searchListEl.setAttribute('role', 'listbox');

        this.searchMenu = this.doc.createElement('div');
        this.searchMenu.className = 'vela-mr-search-menu';
        this.searchMenu.hidden = true;
        this.searchMenu.append(this.searchHeadEl, this.searchListEl);

        this.tickerForm = this.doc.createElement('form');
        this.tickerForm.className = 'vela-mr-ticker-form';
        this.tickerForm.append(this.tickerInput, this.searchToggleBtn, this.searchMenu);
        const tickerForm = this.tickerForm;

        this.tickerInput.addEventListener('focus', () => {
            this.searchShowAllOnFocus = this.tickerInput.value.trim().toUpperCase() === this.currentTicker;
            this.openSearchDropdown();
        });
        this.tickerInput.addEventListener('click', () => {
            if (this.searchMenu.hidden) {
                this.searchShowAllOnFocus = this.tickerInput.value.trim().toUpperCase() === this.currentTicker;
                this.openSearchDropdown();
            }
        });
        this.tickerInput.addEventListener('input', () => {
            this.searchShowAllOnFocus = false;
            this.searchHighlightIdx = 0;
            this.openSearchDropdown();
        });
        this.tickerInput.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
                this.closeSearchDropdown();
                return;
            }
            if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
                ev.preventDefault();
                if (this.searchMenu.hidden) {
                    this.openSearchDropdown();
                    return;
                }
                const items = [...this.searchListEl.querySelectorAll<HTMLButtonElement>('.vela-mr-search-item')];
                if (items.length === 0) return;
                this.searchHighlightIdx =
                    ev.key === 'ArrowDown'
                        ? (this.searchHighlightIdx + 1) % items.length
                        : (this.searchHighlightIdx - 1 + items.length) % items.length;
                items.forEach((el, idx) => {
                    el.dataset.active = idx === this.searchHighlightIdx ? '1' : '0';
                });
                items[this.searchHighlightIdx]?.scrollIntoView({ block: 'nearest' });
            }
        });
        this.searchToggleBtn.addEventListener('click', () => {
            if (this.searchMenu.hidden) {
                this.searchShowAllOnFocus = true;
                this.openSearchDropdown();
                this.tickerInput.focus();
            } else {
                this.closeSearchDropdown();
            }
        });
        tickerForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const activeItem = !this.searchMenu.hidden
                ? this.searchListEl.querySelector<HTMLButtonElement>(".vela-mr-search-item[data-active='1']")
                : null;
            const picked = activeItem?.dataset.ticker || normalizeResearchTicker(this.tickerInput.value);
            if (picked) {
                this.selectSearchTicker(picked);
            }
        });

        this.onDocPointerDown = (ev: Event) => {
            if (this.searchMenu.hidden) return;
            const target = ev.target as Node | null;
            if (target && !this.tickerForm.contains(target)) {
                this.closeSearchDropdown();
            }
        };
        this.doc.addEventListener('pointerdown', this.onDocPointerDown);

        this.quoteEl = this.doc.createElement('span');
        this.quoteEl.className = 'vela-mr-quote-badge';

        const spacer = this.doc.createElement('span');
        spacer.className = 'vela-mr-spacer';

        this.aiStatusEl = this.doc.createElement('span');
        this.aiStatusEl.className = 'vela-mr-ai-status';

        this.paceSelect = this.doc.createElement('select');
        this.paceSelect.className = 'vela-mr-pace';
        this.paceSelect.setAttribute('aria-label', this.t(TEXT.paceLabel));
        for (const p of MARKET_AI_PACE_PRESETS) {
            const opt = this.doc.createElement('option');
            opt.value = String(p.ms);
            opt.textContent = p.ms === 0 ? this.t(TEXT.paceManual) : this.t(TEXT.paceAuto, { interval: p.label.replace(/\s+auto$/, '') });
            if (p.ms === this.paceMs) opt.selected = true;
            this.paceSelect.appendChild(opt);
        }
        this.paceSelect.addEventListener('change', () => {
            const next = Number(this.paceSelect.value);
            this.paceMs = Number.isFinite(next) && next >= 0 ? next : DEFAULT_MARKET_AI_PACE_MS;
            writeMarketAiPaceMs(this.paceMs);
            this.armAutoRefresh();
            this.updateAiStatus();
        });

        this.reloadBtn = this.doc.createElement('button');
        this.reloadBtn.type = 'button';
        this.reloadBtn.className = 'vela-mr-btn vela-mr-reload-btn';
        this.reloadBtnLabel = this.doc.createElement('span');
        this.reloadBtnLabel.textContent = this.t(TEXT.reloadBtn);
        this.reloadBtn.append(iconEl('mr-reload', this.doc), this.reloadBtnLabel);
        this.reloadBtn.addEventListener('click', () => {
            void this.manualReload();
        });

        this.cloudBtn = this.doc.createElement('button');
        this.cloudBtn.type = 'button';
        this.cloudBtn.className = 'vela-mr-btn';
        this.cloudBtnLabel = this.doc.createElement('span');
        this.cloudBtnLabel.textContent = this.t(TEXT.cloudBtn);
        this.cloudBtn.append(iconEl('mr-cloud', this.doc), this.cloudBtnLabel);
        this.cloudBtn.addEventListener('click', () => {
            this.cloudBar.hidden = !this.cloudBar.hidden;
            this.cloudBtn.dataset.active = this.cloudBar.hidden ? '0' : '1';
        });

        this.closeBtn = this.doc.createElement('button');
        this.closeBtn.type = 'button';
        this.closeBtn.className = 'vela-mr-close';
        this.closeBtn.setAttribute('aria-label', this.t(TEXT.closeLabel));
        this.closeBtn.appendChild(iconEl('close', this.doc));
        this.closeBtn.addEventListener('click', () => this.close());

        const head = this.doc.createElement('div');
        head.className = 'vela-mr-head';
        head.append(
            this.titleEl,
            tickerForm,
            this.quoteEl,
            spacer,
            this.aiStatusEl,
            this.paceSelect,
            this.reloadBtn,
            this.cloudBtn,
            this.closeBtn,
        );

        this.cloudBar = this.doc.createElement('div');
        this.cloudBar.className = 'vela-mr-cloudbar';
        this.cloudBar.hidden = true;
        const storedCloud = readCloudConnectionConfig();
        this.cloudUrlInput = this.doc.createElement('input');
        this.cloudUrlInput.className = 'vela-mr-cloud-input';
        this.cloudUrlInput.placeholder = this.t(TEXT.cloudUrlPlaceholder);
        this.cloudUrlInput.value = storedCloud?.url ?? '';
        this.cloudTokenInput = this.doc.createElement('input');
        this.cloudTokenInput.className = 'vela-mr-cloud-input';
        this.cloudTokenInput.type = 'password';
        this.cloudTokenInput.placeholder = this.t(TEXT.cloudTokenPlaceholder);
        this.cloudTokenInput.value = storedCloud?.token ?? '';
        this.saveCloudBtn = this.doc.createElement('button');
        this.saveCloudBtn.type = 'button';
        this.saveCloudBtn.className = 'vela-mr-btn';
        this.saveCloudBtn.textContent = this.t(TEXT.cloudSave);
        this.saveCloudBtn.addEventListener('click', () => {
            const url = this.cloudUrlInput.value.trim();
            const token = this.cloudTokenInput.value.trim();
            writeCloudConnectionConfig(url ? { url, ...(token ? { token } : {}) } : null);
            this.bundleCache.clear();
            this.cloudBar.hidden = true;
            this.cloudBtn.dataset.active = '0';
            void this.loadCurrent();
        });
        this.clearCloudBtn = this.doc.createElement('button');
        this.clearCloudBtn.type = 'button';
        this.clearCloudBtn.className = 'vela-mr-btn';
        this.clearCloudBtn.textContent = this.t(TEXT.cloudClear);
        this.clearCloudBtn.addEventListener('click', () => {
            this.cloudUrlInput.value = '';
            this.cloudTokenInput.value = '';
            writeCloudConnectionConfig(null);
            this.bundleCache.clear();
            void this.loadCurrent();
        });
        this.cloudBar.append(this.cloudUrlInput, this.cloudTokenInput, this.saveCloudBtn, this.clearCloudBtn);

        this.tabs = createTabs({
            variant: 'filled',
            className: 'vela-mr-tabs',
            items: RESEARCH_SECTIONS.map((id) => ({ value: id, label: this.t(SECTION_LABELS[id]) })),
            defaultValue: this.section,
            onValueChange: (val) => {
                this.section = val as ResearchSectionId;
                this.renderBody();
            },
        });
        const tabsBar = this.doc.createElement('div');
        tabsBar.className = 'vela-mr-tabsbar';
        tabsBar.appendChild(this.tabs.el);

        this.tabsDockMag = attachDockMagnify(tabsBar, {
            axis: 'x',
            items: () => [...tabsBar.querySelectorAll<HTMLElement>("[data-slot='tabs-trigger']")],
            intensity: 0.56,
            origin: 'center center',
            nudgePx: 0,
        });

        this.bodyEl = this.doc.createElement('div');
        this.bodyEl.className = 'vela-mr-body';

        const container = this.doc.createElement('div');
        container.style.cssText = 'display:flex;flex-direction:column;height:100%;min-height:0;';
        container.append(head, this.cloudBar, tabsBar, this.bodyEl);

        this.dialog = new Dialog({
            title: this.t(TEXT.title),
            ...(opts.i18n ? { i18n: opts.i18n } : {}),
            host: opts.host,
            className: 'vela-mr-dialog',
            flush: true,
            closeOnInteractOutside: true,
            content: container,
        });
        this.onFullscreenChange = () => {
            if (this.isFullscreen && this.doc.fullscreenElement !== this.dialog.panel) {
                this.setFullscreen(false, false);
            }
        };
        this.doc.addEventListener('fullscreenchange', this.onFullscreenChange);
        this.armAutoRefresh();
        this.updateAiStatus();
    }

    relabel(i18n?: Translator): void {
        if (i18n) this.i18n = i18n;
        this.dialog.titleEl.textContent = this.t(TEXT.title);
        this.dialog.setI18n(this.i18n ?? null);
        this.titleEl.textContent = this.t(TEXT.title);
        this.tickerInput.placeholder = this.t(TEXT.tickerPlaceholder);
        this.searchToggleBtn.setAttribute('aria-label', this.t(TEXT.searchToggleLabel));
        this.paceSelect.setAttribute('aria-label', this.t(TEXT.paceLabel));
        for (const opt of this.paceSelect.querySelectorAll<HTMLOptionElement>('option')) {
            const preset = MARKET_AI_PACE_PRESETS.find((p) => String(p.ms) === opt.value);
            if (!preset) continue;
            opt.textContent = preset.ms === 0 ? this.t(TEXT.paceManual) : this.t(TEXT.paceAuto, { interval: preset.label.replace(/\s+auto$/, '') });
        }
        this.reloadBtnLabel.textContent = this.t(TEXT.reloadBtn);
        this.cloudBtnLabel.textContent = this.t(TEXT.cloudBtn);
        this.cloudUrlInput.placeholder = this.t(TEXT.cloudUrlPlaceholder);
        this.cloudTokenInput.placeholder = this.t(TEXT.cloudTokenPlaceholder);
        this.saveCloudBtn.textContent = this.t(TEXT.cloudSave);
        this.clearCloudBtn.textContent = this.t(TEXT.cloudClear);
        this.closeBtn.setAttribute('aria-label', this.t(TEXT.closeLabel));
        this.tabs.setItems(RESEARCH_SECTIONS.map((id) => ({ value: id, label: this.t(SECTION_LABELS[id]) })));
        this.tabsDockMag.sync();
        this.syncFullscreenButtons();
        this.updateAiStatus();
    }

    open(section: ResearchSectionId = 'screener'): void {
        this.section = section;
        this.tabs.setValue(section);
        this.currentTicker = resolveResearchTicker(this.opts.activeSymbol());
        this.tickerInput.value = this.currentTicker;
        this.closeSearchDropdown();
        this.dialog.show();
        this.tabsDockMag.sync();
        void this.ensureUniverseLoaded();
        void this.loadCurrent(false);
    }

    close(): void {
        if (this.isFullscreen) {
            this.setFullscreen(false);
        }
        this.closeSearchDropdown();
        this.dialog.hide();
    }

    destroy(): void {
        this.loadingDispose?.();
        this.loadingDispose = null;
        if (this.autoTimer) {
            clearInterval(this.autoTimer);
            this.autoTimer = null;
        }
        if (this.cooldownTimer) {
            clearInterval(this.cooldownTimer);
            this.cooldownTimer = null;
        }
        if (this.isFullscreen) {
            this.setFullscreen(false);
        }
        this.doc.removeEventListener('pointerdown', this.onDocPointerDown);
        this.doc.removeEventListener('fullscreenchange', this.onFullscreenChange);
        this.tabsDockMag.destroy();
        this.dialog.destroy();
    }

    private setFullscreen(next: boolean, useNativeApi = true): void {
        this.isFullscreen = next;
        this.dialog.panel.dataset.fullscreen = next ? '1' : '0';
        if (useNativeApi) {
            try {
                if (next) {
                    if (
                        typeof this.dialog.panel.requestFullscreen === 'function' &&
                        this.doc.fullscreenElement !== this.dialog.panel
                    ) {
                        void Promise.resolve(this.dialog.panel.requestFullscreen()).catch(() => undefined);
                    }
                } else if (
                    this.doc.fullscreenElement === this.dialog.panel &&
                    typeof this.doc.exitFullscreen === 'function'
                ) {
                    void Promise.resolve(this.doc.exitFullscreen()).catch(() => undefined);
                }
            } catch {
                // Viewport fallback ([data-fullscreen='1']) remains active when native fullscreen is unavailable.
            }
        }
        this.syncFullscreenButtons();
    }

    private applyFullscreenButtonState(btn: HTMLButtonElement): void {
        const label = this.t(this.isFullscreen ? TEXT.exitFullscreenLabel : TEXT.fullscreenLabel);
        btn.dataset.active = this.isFullscreen ? '1' : '0';
        btn.setAttribute('aria-pressed', String(this.isFullscreen));
        btn.setAttribute('aria-label', label);
        btn.replaceChildren(iconEl(this.isFullscreen ? 'restore' : 'maximize', this.doc));
        const txt = this.doc.createElement('span');
        txt.textContent = label;
        btn.appendChild(txt);
    }

    private syncFullscreenButtons(): void {
        for (const btn of this.dialog.panel.querySelectorAll<HTMLButtonElement>('[data-mr-fullscreen]')) {
            this.applyFullscreenButtonState(btn);
        }
    }

    private makeFullscreenBtn(): HTMLButtonElement {
        const btn = this.doc.createElement('button');
        btn.type = 'button';
        btn.className = 'vela-mr-btn vela-mr-fullscreen-btn';
        btn.dataset.mrFullscreen = '1';
        this.applyFullscreenButtonState(btn);
        btn.addEventListener('click', () => {
            this.setFullscreen(!this.isFullscreen);
        });
        return btn;
    }

    private seedUniverseList(): Array<{ ticker: string; description: string; exchange: string }> {
        const seen = new Map<string, { ticker: string; description: string; exchange: string }>();
        for (const item of CURATED_US_EQUITIES) {
            const sym = item.ticker.toUpperCase();
            if (!seen.has(sym)) {
                seen.set(sym, {
                    ticker: sym,
                    description: item.description || sym,
                    exchange: item.prefix || (US_INDEX_TICKERS.has(sym) ? 'INDEX' : 'US'),
                });
            }
        }
        for (const sym of TOP_US_STOCKS_AND_INDICES) {
            if (!seen.has(sym)) {
                seen.set(sym, {
                    ticker: sym,
                    description: US_INDEX_TICKERS.has(sym) ? `${sym} Index` : sym,
                    exchange: US_INDEX_TICKERS.has(sym) ? 'INDEX' : 'US',
                });
            }
        }
        for (const row of this.universeCache ?? []) {
            const sym = row.ticker.toUpperCase();
            if (!seen.has(sym)) {
                seen.set(sym, { ticker: sym, description: row.description || sym, exchange: row.exchange || 'US' });
            } else if (!seen.get(sym)!.exchange || seen.get(sym)!.exchange === 'US') {
                seen.get(sym)!.exchange = row.exchange || seen.get(sym)!.exchange;
            }
        }
        return [...seen.values()];
    }

    private async ensureUniverseLoaded(): Promise<void> {
        if (this.universeCache) return;
        if (this.universeLoading) return this.universeLoading;
        this.universeLoading = this.fetchApi<{ stocks?: Array<{ ticker?: string; description?: string; exchange?: string }> }>(
            '/market/stocks/universe',
        )
            .then((res) => {
                const raw = Array.isArray(res?.stocks) ? res.stocks : [];
                if (raw.length > 0) {
                    this.universeCache = raw
                        .filter((r) => typeof r.ticker === 'string' && r.ticker.trim())
                        .map((r) => ({
                            ticker: r.ticker!.trim().toUpperCase(),
                            description: String(r.description ?? r.ticker).trim(),
                            exchange: String(r.exchange ?? 'US').trim(),
                        }));
                    if (!this.searchMenu.hidden) {
                        this.renderSearchDropdown();
                    }
                }
            })
            .finally(() => {
                this.universeLoading = null;
            });
        return this.universeLoading;
    }

    private openSearchDropdown(): void {
        this.searchMenu.hidden = false;
        this.renderSearchDropdown();
        void this.ensureUniverseLoaded();
    }

    private closeSearchDropdown(): void {
        this.searchMenu.hidden = true;
    }

    private selectSearchTicker(ticker: string): void {
        const clean = normalizeResearchTicker(ticker);
        if (!clean) return;
        this.closeSearchDropdown();
        this.valZoom = { start: 0, end: 1 };
        this.ltpiZoom = { start: 0, end: 1 };
        this.wsaZoom = { start: 0, end: 1 };
        this.currentTicker = clean;
        this.tickerInput.value = clean;
        void this.loadCurrent(false);
    }

    private renderSearchDropdown(): void {
        const all = this.seedUniverseList();
        const rawQuery = this.searchShowAllOnFocus ? '' : this.tickerInput.value.trim().toUpperCase();

        const matched = rawQuery
            ? all
                  .filter((item) => item.ticker.includes(rawQuery) || item.description.toUpperCase().includes(rawQuery))
                  .sort((a, b) => {
                      const aExact = a.ticker === rawQuery ? 0 : a.ticker.startsWith(rawQuery) ? 1 : 2;
                      const bExact = b.ticker === rawQuery ? 0 : b.ticker.startsWith(rawQuery) ? 1 : 2;
                      if (aExact !== bExact) return aExact - bExact;
                      return a.ticker.localeCompare(b.ticker);
                  })
            : all;

        const maxVisible = 250;
        const shown = matched.slice(0, maxVisible);
        this.searchHeadEl.textContent = this.t(TEXT.searchCount, {
            shown: shown.length.toLocaleString('en-US'),
            total: matched.length.toLocaleString('en-US'),
        });

        this.searchListEl.replaceChildren();
        if (shown.length === 0) {
            const empty = this.doc.createElement('div');
            empty.className = 'vela-mr-status';
            empty.textContent = this.t(TEXT.searchEmpty);
            this.searchListEl.appendChild(empty);
            return;
        }

        if (this.searchHighlightIdx >= shown.length) this.searchHighlightIdx = 0;

        for (let i = 0; i < shown.length; i += 1) {
            const item = shown[i]!;
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-mr-search-item';
            btn.setAttribute('role', 'option');
            btn.dataset.ticker = item.ticker;
            btn.dataset.selected = item.ticker === this.currentTicker ? '1' : '0';
            btn.dataset.active = i === this.searchHighlightIdx ? '1' : '0';

            const symEl = this.doc.createElement('span');
            symEl.className = 'vela-mr-search-sym';
            symEl.textContent = item.ticker;

            const descEl = this.doc.createElement('span');
            descEl.className = 'vela-mr-search-desc';
            descEl.textContent = item.description;

            const exEl = this.doc.createElement('span');
            exEl.className = 'vela-mr-search-ex';
            exEl.textContent = item.exchange;

            btn.append(symEl, descEl, exEl);
            btn.addEventListener('pointerdown', (ev) => {
                // Select on pointerdown before outside click / blur interferes
                ev.preventDefault();
                this.selectSearchTicker(item.ticker);
            });
            this.searchListEl.appendChild(btn);
        }
    }

    private armAutoRefresh(): void {
        if (this.autoTimer) {
            clearInterval(this.autoTimer);
            this.autoTimer = null;
        }
        if (this.paceMs > 0) {
            this.autoTimer = setInterval(() => {
                void this.loadCurrent(true);
            }, this.paceMs);
        }
    }

    /** Manually reload data with enforced cooldown pacing to avoid spamming the AI API. */
    async manualReload(): Promise<void> {
        const now = Date.now();
        const cooldown = this.opts.reloadCooldownMs ?? MARKET_AI_RELOAD_COOLDOWN_MS;
        const remainMs = this.lastManualReloadAt > 0 ? cooldown - (now - this.lastManualReloadAt) : 0;
        if (remainMs > 0) {
            this.syncReloadCooldownUi(remainMs);
            return;
        }
        this.lastManualReloadAt = now;
        this.syncReloadCooldownUi(cooldown);
        await this.loadCurrent(true);
    }

    private syncReloadCooldownUi(initialRemainMs = 0): void {
        const cooldown = this.opts.reloadCooldownMs ?? MARKET_AI_RELOAD_COOLDOWN_MS;
        if (cooldown <= 0) {
            this.reloadBtn.disabled = false;
            this.reloadBtnLabel.textContent = this.t(TEXT.reloadBtn);
            return;
        }
        const update = (): void => {
            const leftMs = this.lastManualReloadAt > 0 ? cooldown - (Date.now() - this.lastManualReloadAt) : 0;
            if (leftMs <= 0) {
                if (this.cooldownTimer) {
                    clearInterval(this.cooldownTimer);
                    this.cooldownTimer = null;
                }
                this.reloadBtn.disabled = false;
                this.reloadBtnLabel.textContent = this.t(TEXT.reloadBtn);
            } else {
                this.reloadBtn.disabled = true;
                const secs = Math.max(1, Math.ceil(leftMs / 1000));
                this.reloadBtnLabel.textContent = `${this.t(TEXT.reloadBtn)} (${secs}s)`;
            }
        };
        if (initialRemainMs > 0 && !this.cooldownTimer) {
            this.cooldownTimer = setInterval(update, 500);
        }
        update();
    }

    private updateAiStatus(loading = false): void {
        const paceTag =
            this.paceMs > 0
                ? `${Math.round(this.paceMs / 60_000) >= 60 ? `${Math.round(this.paceMs / 3_600_000)}h` : `${Math.round(this.paceMs / 60_000)}m`}`
                : this.t(TEXT.paceManual);
        if (loading) {
            this.aiStatusEl.textContent = this.t(TEXT.statusGeminiSyncing, { pace: paceTag });
            return;
        }
        if (this.aiActive && this.lastAiUpdateAt) {
            const hhmm = (ts: number) => new Date(ts).toTimeString().slice(0, 5);
            const nextStr = this.paceMs > 0 ? ` → ${hhmm(this.lastAiUpdateAt + this.paceMs)}` : '';
            const win = `${hhmm(this.lastAiUpdateAt)}${nextStr}`;
            const label = this.aiModelUsed ? `${paceTag} · ${this.aiModelUsed}` : paceTag;
            this.aiStatusEl.textContent = this.t(TEXT.statusGeminiUpdated, { pace: label, window: win });
            return;
        }
        const hasKey = Boolean((this.opts.geminiApiKey ?? readGeminiKeyForMarket()).trim());
        this.aiStatusEl.textContent = hasKey
            ? this.t(TEXT.statusGeminiIdle, { pace: paceTag })
            : this.t(TEXT.statusLiveApis, { pace: paceTag });
    }

    private t(text: MessageLike, values?: MessageArgs): string {
        return textOf(this.i18n, text, values);
    }

    private async fetchApi<T>(path: string): Promise<T | null> {
        if (!this.fetcher || typeof window === 'undefined' || window.location.protocol === 'about:') return null;
        try {
            const res = await this.fetcher(`${this.apiBase}${path}`, {
                headers: { Accept: 'application/json', ...cloudForwardHeaders() },
            });
            if (!res.ok) return null;
            return (await res.json()) as T;
        } catch {
            return null;
        }
    }

    private async loadCurrent(force = false): Promise<void> {
        const token = ++this.loadToken;
        const ticker = this.currentTicker;
        this.tickerInput.value = ticker;
        this.renderQuoteBadge(ticker);
        this.updateAiStatus(true);
        this.renderBody(true);

        if (force) {
            this.quoteCache.delete(ticker);
            this.filingsCache.delete(ticker);
            this.finCache.delete(ticker);
            this.bundleCache.delete(ticker);
            this.barsCache.delete(ticker);
            this.quantCache.delete(ticker);
            this.gapFillTried.delete(ticker);
            this.screenerCache = null;
            this.macroCache = null;
            this.valuationsCache = null;
        }

        const aiKey = (this.opts.geminiApiKey ?? readGeminiKeyForMarket()).trim();
        const applyAiSnap = (snap: Awaited<ReturnType<typeof fetchGeminiResearchSnapshot>>): void => {
            if (!snap) return;
            this.aiActive = true;
            this.aiModelUsed = snap.model;
            this.lastAiUpdateAt = snap.updatedAt;
            if (snap.quote && !this.quoteCache.has(ticker)) {
                this.quoteCache.set(ticker, { ...snap.quote, volume: snap.quote.volume ?? 0, _source: 'gemini-ai', _fetchedAt: Date.now() });
            }
            if (snap.quant) {
                this.quantCache.set(ticker, { ...(this.quantCache.get(ticker) ?? {}), ...snap.quant });
            }
            if (snap.filings && snap.filings.filings.length > 0 && !this.filingsCache.get(ticker)?.filings.length) {
                this.filingsCache.set(ticker, { ticker, ...snap.filings });
            }
            if (
                snap.financials &&
                (snap.financials.annual.length > 0 || snap.financials.quarterly.length > 0 || snap.financials.kpis) &&
                !(this.finCache.get(ticker)?.annual.length)
            ) {
                this.finCache.set(ticker, {
                    ticker,
                    cik: snap.financials.cik,
                    name: snap.financials.name,
                    annual: snap.financials.annual as unknown as FinancialRow[],
                    quarterly: snap.financials.quarterly as unknown as FinancialRow[],
                    kpis: snap.financials.kpis,
                });
            }
            if (snap.screener && (snap.screener.equities.length > 0 || snap.screener.sectors.length > 0) && !this.screenerCache?.equities?.length) {
                this.screenerCache = { source: 'gemini-ai', ...snap.screener };
            }
            if (snap.macro && (snap.macro.fred.length > 0 || snap.macro.yieldCurve || snap.macro.economicEvents.length > 0) && !this.macroCache?.fred?.length) {
                this.macroCache = { source: 'gemini-ai', ...snap.macro };
            }
            if (snap.bundle) {
                const prevB = this.bundleCache.get(ticker) ?? {};
                this.bundleCache.set(ticker, { ...snap.bundle, ...prevB });
            }
        };

        if (aiKey) {
            try {
                const snap = await fetchGeminiResearchSnapshot({
                    ticker,
                    apiKey: aiKey,
                    fetcher: this.fetcher ?? undefined,
                    generate: this.opts.generateGemini,
                    force,
                    paceMs: this.paceMs,
                });
                if (token !== this.loadToken) return;
                applyAiSnap(snap);
                if (force) {
                    void fetchGeminiStockBars({
                        ticker,
                        timeframe: 'D',
                        limit: 80,
                        apiKey: aiKey,
                        fetcher: this.fetcher ?? undefined,
                        generate: this.opts.generateGemini,
                        force: true,
                    })
                        .then((aiBars) => {
                            if (aiBars.length > 0) this.barsCache.set(ticker, aiBars);
                        })
                        .catch(() => {});
                }
            } catch {
                /* fall through cleanly to free market APIs when AI call fails */
            }
        } else {
            this.aiActive = false;
        }

        const cachedBars = readCachedAiBars(ticker, 'D', this.paceMs || DEFAULT_MARKET_AI_PACE_MS);
        if (cachedBars?.length && !this.barsCache.has(ticker)) {
            this.barsCache.set(ticker, cachedBars);
        }

        const barsPromise = this.barsCache.has(ticker)
            ? Promise.resolve(this.barsCache.get(ticker)!)
            : this.fetchApi<{ bars?: OHLCV[]; meta?: { regularMarketPrice?: number; chartPreviousClose?: number } }>(
                  `/market/stocks/bars?ticker=${encodeURIComponent(ticker)}&tf=D&limit=3000`,
              ).then((res) => {
                  const list = Array.isArray(res?.bars) ? res.bars : [];
                  if (list.length > 0) this.barsCache.set(ticker, list);
                  const regPx = res?.meta?.regularMarketPrice;
                  if (typeof regPx === 'number' && Number.isFinite(regPx) && regPx > 0) {
                      const prevQ = this.quoteCache.get(ticker);
                      if (!prevQ || prevQ._source !== 'live-api') {
                          const prevClose = res?.meta?.chartPreviousClose ?? list[list.length - 2]?.close ?? regPx;
                          const chgPct = prevClose > 0 ? ((regPx - prevClose) / prevClose) * 100 : 0;
                          this.quoteCache.set(ticker, {
                              ...(prevQ ?? { ticker, volume: 0, changePct: chgPct }),
                              ticker,
                              price: regPx,
                              changePct: prevQ?.changePct ?? chgPct,
                              _source: 'live-api',
                              _fetchedAt: Date.now(),
                          });
                      }
                  }
                  return list;
              });
        const cachedQuote = this.quoteCache.get(ticker);
        const quoteFresh =
            cachedQuote != null &&
            cachedQuote._source === 'live-api' &&
            cachedQuote._fetchedAt != null &&
            Date.now() - cachedQuote._fetchedAt < 15_000;
        const qPromise = quoteFresh
            ? Promise.resolve(cachedQuote!)
            : this.fetchApi<QuotePayload>(`/market/stocks/quote?ticker=${encodeURIComponent(ticker)}`).then((q) => {
                  if (q && typeof q.price === 'number' && q.price > 0) {
                      const liveQ: QuotePayload = { ...q, _source: 'live-api', _fetchedAt: Date.now() };
                      this.quoteCache.set(ticker, liveQ);
                      return liveQ;
                  }
                  return cachedQuote ?? null;
              });
        const fPromise = this.filingsCache.has(ticker)
            ? Promise.resolve(this.filingsCache.get(ticker)!)
            : this.fetchApi<SecFilingsPayload>(`/market/research/filings?ticker=${encodeURIComponent(ticker)}`).then((d) => {
                  if (d && (Array.isArray(d.filings) || Array.isArray(d.insiders))) this.filingsCache.set(ticker, d);
                  return d;
              });
        const xPromise = this.finCache.has(ticker)
            ? Promise.resolve(this.finCache.get(ticker)!)
            : this.fetchApi<SecFinancialsPayload>(`/market/research/financials?ticker=${encodeURIComponent(ticker)}`).then((d) => {
                  if (d && (Array.isArray(d.annual) || Array.isArray(d.quarterly) || d.kpis)) this.finCache.set(ticker, d);
                  return d;
              });
        const bPromise = this.bundleCache.has(ticker)
            ? Promise.resolve(this.bundleCache.get(ticker)!)
            : this.fetchApi<Record<string, unknown>>(`/market/research/bundle?ticker=${encodeURIComponent(ticker)}`).then((b) => {
                  if (b) this.bundleCache.set(ticker, b);
                  return b;
              });
        const sPromise = this.screenerCache
            ? Promise.resolve(this.screenerCache)
            : this.fetchApi<ScreenerPayload>('/market/research/screener').then((s) => {
                  if (s && (s.equities?.length || s.sectors?.length)) this.screenerCache = s;
                  return s;
              });
        const macroIsLive = Boolean(this.macroCache && this.macroCache.source !== 'gemini-ai');
        const mPromise = macroIsLive
            ? Promise.resolve(this.macroCache)
            : this.fetchApi<MacroPayload>('/market/research/macro').then((m) => {
                  if (m && (m.fred?.length || m.yieldCurve || m.economicEvents?.length || m.cot?.length)) {
                      this.macroCache = m;
                  }
                  return this.macroCache;
              });
        const vPromise = this.valuationsCache
            ? Promise.resolve(this.valuationsCache)
            : this.fetchApi<{ valuations?: ValuationSummaryRow[] }>('/market/research/valuations').then((v) => {
                  if (v && Array.isArray(v.valuations) && v.valuations.length > 0) {
                      this.valuationsCache = v.valuations;
                  }
                  return v?.valuations ?? null;
              });

        await Promise.all([barsPromise, qPromise, fPromise, xPromise, bPromise, sPromise, mPromise, vPromise]);
        if (token !== this.loadToken) return;

        // If Gemini AI is active and any key research/quant/KPI/valuation fields are still missing after REST enrichment, run gap-fill once.
        const hasFinGap = !(this.finCache.get(ticker)?.annual?.length);
        const hasQuantGap = !this.quantCache.has(ticker);
        const hasBundleGap = !this.bundleCache.get(ticker)?.news;
        if (aiKey && !force && (hasFinGap || hasQuantGap || hasBundleGap) && !this.aiActive) {
            try {
                const fill = await fetchGeminiResearchSnapshot({
                    ticker,
                    apiKey: aiKey,
                    fetcher: this.fetcher ?? undefined,
                    generate: this.opts.generateGemini,
                    force: true,
                    paceMs: this.paceMs,
                });
                if (token !== this.loadToken) return;
                applyAiSnap(fill);
            } catch {
                /* keep computed quant & available API data */
            }
        }

        const missingFields = this.collectMissingFields(ticker);
        if (aiKey && missingFields.length > 0 && (!this.gapFillTried.has(ticker) || force)) {
            this.gapFillTried.add(ticker);
            try {
                const filled = await fetchGeminiGapFill({
                    ticker,
                    missingFields,
                    currentPrice: this.quoteCache.get(ticker)?.price,
                    apiKey: aiKey,
                    fetcher: this.fetcher ?? undefined,
                    generate: this.opts.generateGemini,
                });
                if (token !== this.loadToken) return;
                this.mergeGapFill(ticker, filled);
                this.aiActive = true;
            } catch {
                /* keep computed math & available API fields */
            }
        }

        this.updateAiStatus(false);
        this.renderQuoteBadge(ticker);
        this.renderBody(false);
    }

    private collectMissingFields(ticker: string): string[] {
        const missing: string[] = [];
        const q = this.quoteCache.get(ticker);
        const ai = this.quantCache.get(ticker);
        const fin = this.finCache.get(ticker);
        const bars = this.barsCache.get(ticker) ?? [];
        const k = fin?.kpis;
        const latest = fin?.annual?.[0] ?? fin?.quarterly?.[0];
        const summary = this.bundleCache.get(ticker) as { summary?: { quoteSummary?: { result?: Array<Record<string, unknown>> } } } | undefined;
        const qs = summary?.summary?.quoteSummary?.result?.[0] ?? {};
        const fd = (qs.financialData ?? {}) as Record<string, { raw?: number }>;
        const ks = (qs.defaultKeyStatistics ?? {}) as Record<string, { raw?: number }>;

        if (ai?.fairValueMid == null) missing.push('fairValueMid');
        if (!ai?.intrinsicValueRange && !ai?.dcfLow) missing.push('dcfLow', 'dcfHigh');
        if (ai?.dcfBase == null && ai?.waccPct == null) missing.push('waccPct', 'terminalGrowthPct', 'fcfCagr5yPct', 'dcfBear', 'dcfBase', 'dcfBull', 'dcfSummary');
        if (ai?.ltpiValuationZ == null) missing.push('ltpiValuationZ', 'ltpiCashflowZ', 'ltpiMacroZ', 'ltpiTechnicalZ', 'ltpiSignalThesis');
        if (ai?.grahamValue == null) missing.push('grahamValue', 'lynchFairValue', 'wsaRating', 'wsaThesis');
        if (ai?.shillerCape == null) missing.push('shillerCape', 'equityAllocPct', 'marginDebtPct', 'buffettRatioPct', 'tobinQ', 'capToM2Ratio');
        if (!ai?.valuationNotes) missing.push('valuationNotes');
        if (!ai?.peerCompare) missing.push('peerCompare');
        if (US_INDEX_TICKERS.has(ticker)) {
            if (!(q?.fiftyTwoWeekLow && q?.fiftyTwoWeekHigh) && bars.length < 2) {
                missing.push('fiftyTwoWeekLow', 'fiftyTwoWeekHigh');
            }
            return missing;
        }
        const hasEps = k?.eps != null || ks.trailingEps?.raw != null;
        if (!q?.peRatio && !ks.trailingPE?.raw && !(q?.price && hasEps)) missing.push('peRatio');
        if (!q?.forwardPe && !ks.forwardPE?.raw) missing.push('forwardPe');
        if (ai?.pegRatio == null) missing.push('pegRatio');
        if (ai?.evToEbitda == null && ks.enterpriseToEbitda?.raw == null) missing.push('evToEbitda');
        if (k?.freeCashFlow == null && fd.freeCashflow?.raw == null && latest?.freeCashFlow == null) {
            missing.push('freeCashFlow');
        }
        if (ai?.fcfYieldPct == null && k?.freeCashFlow == null && fd.freeCashflow?.raw == null) {
            missing.push('fcfYieldPct');
        }
        if (!(q?.fiftyTwoWeekLow && q?.fiftyTwoWeekHigh) && bars.length < 2) {
            missing.push('fiftyTwoWeekLow', 'fiftyTwoWeekHigh');
        }
        if (!q?.dividendYield) missing.push('dividendYield');
        if (ai?.historicalAvgPe == null) missing.push('historicalAvgPe');
        if (ai?.impliedGrowthPct == null) missing.push('impliedGrowthPct');
        return missing;
    }

    private mergeGapFill(ticker: string, fill: Record<string, unknown> | null): void {
        if (!fill) return;
        const strVal = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
        const numVal = (v: unknown): number | undefined =>
            typeof v === 'number' && Number.isFinite(v)
                ? v
                : typeof v === 'string' && v.trim() && Number.isFinite(Number(v))
                  ? Number(v)
                  : undefined;

        const prevQ: QuotePayload = this.quoteCache.get(ticker) ?? {
            ticker,
            price: 0,
            changePct: 0,
            volume: 0,
        };
        const nextQ: QuotePayload = { ...prevQ };
        if (!nextQ.peRatio) {
            const pe = strVal(fill.peRatio) ?? (numVal(fill.peRatio) != null ? `${numVal(fill.peRatio)!.toFixed(2)}x` : undefined);
            if (pe) nextQ.peRatio = pe;
        }
        if (!nextQ.forwardPe) {
            const fpe = strVal(fill.forwardPe) ?? (numVal(fill.forwardPe) != null ? `${numVal(fill.forwardPe)!.toFixed(2)}x` : undefined);
            if (fpe) nextQ.forwardPe = fpe;
        }
        if (!nextQ.dividendYield) {
            const dy =
                strVal(fill.dividendYield) ??
                (numVal(fill.dividendYieldPct ?? fill.dividendYield) != null
                    ? `${numVal(fill.dividendYieldPct ?? fill.dividendYield)!.toFixed(2)}%`
                    : undefined);
            if (dy) nextQ.dividendYield = dy;
        }
        if (!nextQ.fiftyTwoWeekLow && numVal(fill.fiftyTwoWeekLow) != null) nextQ.fiftyTwoWeekLow = numVal(fill.fiftyTwoWeekLow);
        if (!nextQ.fiftyTwoWeekHigh && numVal(fill.fiftyTwoWeekHigh) != null) nextQ.fiftyTwoWeekHigh = numVal(fill.fiftyTwoWeekHigh);
        if (!nextQ.oneYrTarget && strVal(fill.oneYrTarget)) nextQ.oneYrTarget = strVal(fill.oneYrTarget);
        if (!nextQ.sector && strVal(fill.sector)) nextQ.sector = strVal(fill.sector);
        if (!nextQ.marketCap && strVal(fill.marketCap)) nextQ.marketCap = strVal(fill.marketCap);
        this.quoteCache.set(ticker, nextQ);

        const prevQuant = this.quantCache.get(ticker) ?? {};
        const nextQuant: GeminiQuantSnapshot = { ...prevQuant };
        const numericQuantKeys = [
            'pegRatio',
            'evToEbitda',
            'fcfYieldPct',
            'roicPct',
            'sharpeRatio',
            'sortinoRatio',
            'omegaRatio',
            'martinRatio',
            'fairValueMid',
            'dcfLow',
            'dcfHigh',
            'historicalAvgPe',
            'impliedGrowthPct',
            'waccPct',
            'terminalGrowthPct',
            'fcfCagr5yPct',
            'dcfBear',
            'dcfBase',
            'dcfBull',
            'ltpiValuationZ',
            'ltpiCashflowZ',
            'ltpiMacroZ',
            'ltpiTechnicalZ',
            'grahamValue',
            'lynchFairValue',
            'shillerCape',
            'equityAllocPct',
            'marginDebtPct',
            'buffettRatioPct',
            'tobinQ',
            'capToM2Ratio',
        ] as const;
        for (const k of numericQuantKeys) {
            const n = numVal(fill[k]);
            if (nextQuant[k] == null && n != null) nextQuant[k] = n;
        }
        if (!nextQuant.intrinsicValueRange && nextQuant.dcfLow != null && nextQuant.dcfHigh != null) {
            nextQuant.intrinsicValueRange = `$${nextQuant.dcfLow.toFixed(0)} – $${nextQuant.dcfHigh.toFixed(0)}`;
        }
        if (!nextQuant.peerCompare && strVal(fill.peerCompare)) nextQuant.peerCompare = strVal(fill.peerCompare);
        if (!nextQuant.valuationNotes && strVal(fill.valuationNotes)) nextQuant.valuationNotes = strVal(fill.valuationNotes);
        if (!nextQuant.dcfSummary && strVal(fill.dcfSummary)) nextQuant.dcfSummary = strVal(fill.dcfSummary);
        if (!nextQuant.ltpiSignalThesis && strVal(fill.ltpiSignalThesis)) nextQuant.ltpiSignalThesis = strVal(fill.ltpiSignalThesis);
        if (!nextQuant.wsaRating && strVal(fill.wsaRating)) nextQuant.wsaRating = strVal(fill.wsaRating);
        if (!nextQuant.wsaThesis && strVal(fill.wsaThesis)) nextQuant.wsaThesis = strVal(fill.wsaThesis);
        this.quantCache.set(ticker, nextQuant);

        const fcfVal = numVal(fill.freeCashFlow);
        if (fcfVal != null) {
            const prevFin = this.finCache.get(ticker);
            if (prevFin) {
                const kpis = { ...(prevFin.kpis ?? {}) };
                if (kpis.freeCashFlow == null) kpis.freeCashFlow = fcfVal;
                const annual = prevFin.annual.map((r, i) => (i === 0 && r.freeCashFlow == null ? { ...r, freeCashFlow: fcfVal } : r));
                this.finCache.set(ticker, { ...prevFin, kpis, annual });
            } else {
                this.finCache.set(ticker, {
                    ticker,
                    cik: null,
                    name: ticker,
                    annual: [],
                    quarterly: [],
                    kpis: { freeCashFlow: fcfVal },
                });
            }
        }
    }

    private resolveSpotPrice(ticker: string): number {
        const q = this.quoteCache.get(ticker);
        const summary = this.summaryResult();
        const fd = (summary.financialData ?? {}) as Record<string, { raw?: number }>;
        const priceObj = (summary.price ?? {}) as Record<string, { raw?: number }>;
        const sumRegPrice =
            typeof priceObj.regularMarketPrice?.raw === 'number' && Number.isFinite(priceObj.regularMarketPrice.raw) && priceObj.regularMarketPrice.raw > 0
                ? priceObj.regularMarketPrice.raw
                : 0;
        const fdPrice = typeof fd.currentPrice?.raw === 'number' && Number.isFinite(fd.currentPrice.raw) && fd.currentPrice.raw > 0 ? fd.currentPrice.raw : 0;
        const bars = this.barsCache.get(ticker) ?? [];
        const barLast = bars.length > 0 ? bars[bars.length - 1]!.close : 0;
        // CRITICAL: compare raw normalized chart symbol (never resolveResearchTicker, which maps crypto e.g. BTCUSDT -> AAPL!)
        const rawActiveSym = normalizeResearchTicker(this.opts.activeSymbol());
        const rawLiveChart = rawActiveSym === ticker ? (this.opts.activePrice?.() ?? 0) : 0;
        const refPrice = (q && q.price > 0 ? q.price : 0) || sumRegPrice || fdPrice || barLast;
        // Sanity check: reject outlier chart price (e.g. stale pre-switch bar) >2.5x or <0.4x away from reference equity price
        const liveChartPrice =
            rawLiveChart > 0 && (refPrice <= 0 || (rawLiveChart <= refPrice * 2.5 && rawLiveChart >= refPrice * 0.4))
                ? rawLiveChart
                : 0;
        if (liveChartPrice > 0) return liveChartPrice;
        if (q && q._source === 'live-api' && q.price > 0) return q.price;
        if (sumRegPrice > 0) return sumRegPrice;
        if (fdPrice > 0) return fdPrice;
        if (q && q.price > 0) return q.price;
        return barLast;
    }

    private renderQuoteBadge(ticker: string): void {
        const q = this.quoteCache.get(ticker);
        const spot = this.resolveSpotPrice(ticker);
        this.quoteEl.replaceChildren();
        const sym = this.doc.createElement('strong');
        sym.textContent = ticker;
        this.quoteEl.appendChild(sym);
        if (spot > 0) {
            const px = this.doc.createElement('span');
            px.textContent = `$${spot.toFixed(2)}`;
            this.quoteEl.appendChild(px);
            if (q) {
                const chg = this.doc.createElement('span');
                chg.className = 'vela-mr-quote-chg';
                chg.dataset.dir = q.changePct >= 0 ? 'up' : 'down';
                chg.textContent = `${q.changePct >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%`;
                this.quoteEl.appendChild(chg);
            }
        }
    }

    private renderBody(loading = false): void {
        this.loadingDispose?.();
        this.loadingDispose = null;
        this.bodyEl.replaceChildren();
        if (loading) {
            const st = this.doc.createElement('div');
            st.className = 'vela-mr-status';
            st.style.display = 'flex';
            st.style.flexDirection = 'column';
            st.style.alignItems = 'center';
            st.style.gap = '8px';
            const logoBox = this.doc.createElement('div');
            logoBox.className = 'vela-mr-loading-logo';
            this.loadingDispose = mountMedusaLoadingContent(logoBox, {
                channel: 'research-loading',
                size: '64px',
                showLabel: true,
                i18n: this.i18n,
            });
            const msgEl = this.doc.createElement('div');
            msgEl.textContent = `${this.t(TEXT.loading)} (${this.currentTicker})`;
            st.append(logoBox, msgEl);
            this.bodyEl.appendChild(st);
        }
        switch (this.section) {
            case 'screener':
                this.renderScreener();
                break;
            case 'financials':
                this.renderFinancials();
                break;
            case 'kpis':
                this.renderKpis();
                break;
            case 'quant':
                this.renderQuant();
                break;
            case 'valuation':
                this.renderValuation();
                break;
            case 'ltpi':
                this.renderLtpi();
                break;
            case 'wsa':
                this.renderWsa();
                break;
            case 'earnings':
                this.renderEarnings();
                break;
            case 'options':
                this.renderOptions();
                break;
            case 'ownership':
                this.renderOwnership();
                break;
            case 'filings':
                this.renderFilings();
                break;
            case 'macro':
                this.renderMacro();
                break;
            case 'buzz':
                this.renderBuzz();
                break;
        }
    }

    private renderScreener(): void {
        const screener = this.screenerCache;
        const bundle = this.bundleCache.get(this.currentTicker) as { sectors?: Array<{ ticker: string; price?: number; changePct?: number }> } | undefined;

        if (screener?.indices?.length) {
            const idxHdr = this.doc.createElement('div');
            idxHdr.className = 'vela-mr-section-title';
            idxHdr.textContent = 'US Market Benchmarks (Live)';
            this.bodyEl.appendChild(idxHdr);
            const idxGrid = this.doc.createElement('div');
            idxGrid.className = 'vela-mr-grid';
            for (const ix of screener.indices) {
                idxGrid.appendChild(this.makeQuoteCard(ix.ticker, ix.price, ix.changePct, 'AMEX'));
            }
            this.bodyEl.appendChild(idxGrid);
        }

        const secHdr = this.doc.createElement('div');
        secHdr.className = 'vela-mr-section-title';
        secHdr.textContent = 'US Sector ETFs & Themes';
        this.bodyEl.appendChild(secHdr);

        const secGrid = this.doc.createElement('div');
        secGrid.className = 'vela-mr-grid';
        const sectors: Array<{ ticker: string; price?: number; changePct?: number }> = screener?.sectors?.length
            ? screener.sectors
            : bundle?.sectors?.length
              ? bundle.sectors
              : CURATED_US_EQUITIES.filter((s) => s.ticker.startsWith('XL')).map((s) => ({ ticker: s.ticker }));
        for (const s of sectors) {
            secGrid.appendChild(this.makeQuoteCard(s.ticker, s.price, s.changePct, 'AMEX'));
        }
        this.bodyEl.appendChild(secGrid);

        const listHdr = this.doc.createElement('div');
        listHdr.className = 'vela-mr-section-title';
        listHdr.textContent = 'US Equities Screener (NASDAQ / NYSE / AMEX / Indices)';
        this.bodyEl.appendChild(listHdr);

        if (screener?.equities?.length) {
            const table = this.makeTable(
                ['Ticker', 'Company', 'Price', 'Chg %', 'Market Cap', 'Action'],
                screener.equities.slice(0, 50).map((e) => {
                    const btn = this.doc.createElement('button');
                    btn.type = 'button';
                    btn.className = 'vela-mr-btn';
                    btn.textContent = this.t(TEXT.loadChart);
                    btn.addEventListener('click', () => {
                        const hit = CURATED_US_EQUITIES.find((s) => s.ticker === e.ticker);
                        this.selectChartSymbol(`${hit?.prefix ?? 'stocks'}:${e.ticker}`);
                    });
                    return [
                        e.ticker,
                        e.name,
                        e.price != null ? `$${e.price.toFixed(2)}` : '—',
                        e.changePct != null ? fmtPct(e.changePct) : '—',
                        e.marketCap || '—',
                        btn,
                    ];
                }),
            );
            this.bodyEl.appendChild(table);
            return;
        }

        const table = this.makeTable(['Ticker', 'Company', 'Type', 'Venue', 'Action'], CURATED_US_EQUITIES.slice(0, 45).map((s) => {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-mr-btn';
            btn.textContent = this.t(TEXT.loadChart);
            btn.addEventListener('click', () => this.selectChartSymbol(`${s.prefix ?? 'NASDAQ'}:${s.ticker}`));
            return [s.ticker, s.description ?? '', s.type ?? 'stock', s.prefix ?? 'NASDAQ', btn];
        }));
        this.bodyEl.appendChild(table);
    }

    private makeQuoteCard(ticker: string, price?: number, changePct?: number, prefix = 'NASDAQ'): HTMLElement {
        const card = this.doc.createElement('button');
        card.type = 'button';
        card.className = 'vela-mr-card';
        card.style.cursor = 'pointer';
        const k = this.doc.createElement('span');
        k.className = 'vela-mr-card-k';
        k.textContent = ticker;
        const v = this.doc.createElement('span');
        v.className = 'vela-mr-card-v';
        v.textContent = price ? `$${Number(price).toFixed(2)}` : 'Sector ETF';
        card.append(k, v);
        if (typeof changePct === 'number' && Number.isFinite(changePct)) {
            const c = this.doc.createElement('span');
            c.className = 'vela-mr-quote-chg';
            c.dataset.dir = changePct >= 0 ? 'up' : 'down';
            c.style.fontSize = '11px';
            c.textContent = `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%`;
            card.appendChild(c);
        }
        card.addEventListener('click', () => this.selectChartSymbol(`${prefix}:${ticker}`));
        return card;
    }

    private renderFinancials(): void {
        const sub = this.doc.createElement('div');
        sub.className = 'vela-mr-subrow';
        for (const p of ['annual', 'quarterly'] as const) {
            const b = this.doc.createElement('button');
            b.type = 'button';
            b.className = 'vela-mr-btn';
            b.dataset.active = this.finPeriod === p ? '1' : '0';
            b.textContent = this.t(p === 'annual' ? TEXT.annual : TEXT.quarterly);
            b.addEventListener('click', () => {
                this.finPeriod = p;
                this.renderBody();
            });
            sub.appendChild(b);
        }
        this.bodyEl.appendChild(sub);

        const data = this.finCache.get(this.currentTicker);
        const rows = this.finPeriod === 'annual' ? data?.annual ?? [] : data?.quarterly ?? [];
        if (rows.length === 0) {
            this.appendNote(`No SEC EDGAR XBRL 10-K/10-Q statement rows found for ${this.currentTicker}.`);
            return;
        }
        this.bodyEl.appendChild(
            this.makeTable(
                ['Period', 'Revenue', 'Gross Profit', 'Op. Income', 'Net Income', 'EPS', 'FCF', 'Assets', 'Equity'],
                rows.map((r) => [
                    r.period,
                    fmtMoney(r.revenue),
                    fmtMoney(r.grossProfit),
                    fmtMoney(r.operatingIncome),
                    fmtMoney(r.netIncome),
                    r.eps != null ? `$${r.eps.toFixed(2)}` : '—',
                    fmtMoney(r.freeCashFlow),
                    fmtMoney(r.totalAssets),
                    fmtMoney(r.totalEquity),
                ]),
            ),
        );
    }

    private computeTickerQuant() {
        const ticker = this.currentTicker;
        const bars = this.barsCache.get(ticker) ?? [];
        const rfSeries = this.macroCache?.fred?.find((f) => f.id === 'FEDFUNDS' || f.id === 'DGS2');
        const rfPct = rfSeries?.value ?? 4.3;
        const risk = computeQuantRiskMetrics(bars, rfPct);
        const fin = this.finCache.get(ticker);
        const latest = fin?.annual?.[0] ?? fin?.quarterly?.[0];
        const prior = fin?.annual?.[1] ?? fin?.quarterly?.[1];
        const q = this.quoteCache.get(ticker);
        const quality = computeFundamentalQualityMetrics({
            revenue: latest?.revenue,
            priorRevenue: prior?.revenue,
            grossProfit: latest?.grossProfit,
            operatingIncome: latest?.operatingIncome,
            netIncome: latest?.netIncome,
            priorNetIncome: prior?.netIncome,
            operatingCashFlow: latest?.operatingCashFlow,
            freeCashFlow: latest?.freeCashFlow,
            totalAssets: latest?.totalAssets,
            priorAssets: prior?.totalAssets,
            totalDebt: latest?.totalDebt,
            priorDebt: prior?.totalDebt,
            totalEquity: latest?.totalEquity,
            cash: latest?.cash,
            shares: latest?.shares,
            priorShares: prior?.shares,
            buybacks: latest?.buybacks,
            marketCapNum: parseMarketCapString(q?.marketCap),
        });
        const ai = this.quantCache.get(ticker);
        return { risk, quality, ai };
    }

    private renderKpis(): void {
        const data = this.finCache.get(this.currentTicker);
        const q = this.quoteCache.get(this.currentTicker);
        const bars = this.barsCache.get(this.currentTicker) ?? [];
        const { risk, quality, ai } = this.computeTickerQuant();
        const summary = this.summaryResult();
        const fd = (summary.financialData ?? {}) as Record<string, { fmt?: string; raw?: number }>;
        const ks = (summary.defaultKeyStatistics ?? {}) as Record<string, { fmt?: string; raw?: number }>;
        const k = data?.kpis;
        const latest = data?.annual?.[0] ?? data?.quarterly?.[0];
        const sharpe = risk.sharpeRatio ?? ai?.sharpeRatio;
        const sortino = risk.sortinoRatio ?? ai?.sortinoRatio;
        const omega = risk.omegaRatio ?? ai?.omegaRatio;
        const martin = risk.martinRatio ?? ai?.martinRatio;
        const roic = quality.roicPct ?? ai?.roicPct;
        const priceNum = q?.price || fd.currentPrice?.raw || (bars.length > 0 ? bars[bars.length - 1]!.close : 0);
        const mcapNum = parseMarketCapString(q?.marketCap) ?? ks.enterpriseValue?.raw ?? undefined;
        const mcapText = mcapNum != null ? fmtMoney(mcapNum) : q?.marketCap || ks.enterpriseValue?.fmt || '—';
        const epsVal = k?.eps ?? ks.trailingEps?.raw ?? undefined;
        const peComputed = priceNum > 0 && epsVal != null && epsVal > 0 ? priceNum / epsVal : undefined;
        const peRaw = parseFloat(String(q?.peRatio ?? '').replace(/[^0-9.-]/g, ''));
        const peDisplay =
            q?.peRatio || (typeof ks.trailingPE?.raw === 'number' && Number.isFinite(ks.trailingPE.raw) ? `${ks.trailingPE.raw.toFixed(2)}x` : peComputed != null ? `${peComputed.toFixed(2)}x` : '—');
        const peNum = Number.isFinite(peRaw) && peRaw > 0 ? peRaw : ks.trailingPE?.raw ?? peComputed;
        const growthPct = k?.revGrowthPct ?? (fd.revenueGrowth?.raw != null ? fd.revenueGrowth.raw * 100 : undefined);
        const forwardPeDisplay =
            q?.forwardPe ||
            ks.forwardPE?.fmt ||
            (peNum != null && growthPct != null && growthPct > 0 ? `${Math.max(4, peNum / (1 + Math.min(1.5, growthPct / 100))).toFixed(2)}x` : '—');
        const pegVal =
            ai?.pegRatio ??
            (peNum != null && growthPct != null && growthPct > 1 ? peNum / growthPct : undefined);
        const fcfVal = k?.freeCashFlow ?? fd.freeCashflow?.raw ?? latest?.freeCashFlow ?? undefined;
        const fcfYield =
            quality.fcfYieldPct ??
            ai?.fcfYieldPct ??
            (fcfVal != null && mcapNum != null && mcapNum > 0 ? (fcfVal / mcapNum) * 100 : null);
        const evEbitda = ai?.evToEbitda ?? ks.enterpriseToEbitda?.raw ?? quality.evToEbit;
        let range52w = '—';
        if (q?.fiftyTwoWeekLow && q?.fiftyTwoWeekHigh) {
            range52w = `$${q.fiftyTwoWeekLow.toFixed(2)} – $${q.fiftyTwoWeekHigh.toFixed(2)}`;
        } else if (bars.length >= 2) {
            const win = bars.slice(-252);
            let lo = Infinity;
            let hi = -Infinity;
            for (const b of win) {
                if (b.low < lo) lo = b.low;
                if (b.high > hi) hi = b.high;
            }
            if (Number.isFinite(lo) && Number.isFinite(hi) && hi > 0) {
                range52w = `$${lo.toFixed(2)} – $${hi.toFixed(2)}`;
            }
        }
        const grid = this.doc.createElement('div');
        grid.className = 'vela-mr-grid';
        const items: Array<[string, string]> = [
            ['Price', priceNum > 0 ? `$${priceNum.toFixed(2)}` : '—'],
            ['Market Cap', mcapText],
            ['P/E (TTM)', peDisplay],
            ['Forward P/E', forwardPeDisplay],
            ['PEG Ratio', pegVal != null && Number.isFinite(pegVal) ? `${pegVal.toFixed(2)}x` : '—'],
            ['EV / EBITDA', evEbitda != null ? `${evEbitda.toFixed(1)}x` : '—'],
            ['FCF Yield', fmtPct(fcfYield)],
            ['52W Range', range52w],
            ['1Y Target', fd.targetMeanPrice?.fmt || q?.oneYrTarget || (ai?.fairValueMid != null ? `$${ai.fairValueMid.toFixed(2)}` : ai?.intrinsicValueRange) || '—'],
            ['Dividend Yield', q?.dividendYield || '—'],
            ['Sector', q?.sector || '—'],
            ['Revenue (FY/TTM)', fmtMoney(k?.revenue ?? fd.totalRevenue?.raw)],
            ['Net Income', fmtMoney(k?.netIncome)],
            ['Diluted EPS', epsVal != null ? `$${epsVal.toFixed(2)}` : ks.trailingEps?.fmt ?? '—'],
            ['Free Cash Flow', fmtMoney(fcfVal)],
            ['Revenue Growth YoY', k?.revGrowthPct != null ? fmtPct(k.revGrowthPct) : fd.revenueGrowth?.fmt ?? '—'],
            ['Gross Margin', k?.grossMarginPct != null ? fmtPct(k.grossMarginPct) : fd.grossMargins?.fmt ?? '—'],
            ['Operating Margin', k?.opMarginPct != null ? fmtPct(k.opMarginPct) : fd.operatingMargins?.fmt ?? '—'],
            ['Net Margin', k?.netMarginPct != null ? fmtPct(k.netMarginPct) : fd.profitMargins?.fmt ?? '—'],
            ['ROIC', fmtPct(roic)],
            ['Return on Equity', k?.roePct != null ? fmtPct(k.roePct) : fd.returnOnEquity?.fmt ?? '—'],
            ['Debt / Equity', k?.debtToEquity != null ? `${k.debtToEquity.toFixed(2)}x` : fd.debtToEquity?.fmt ?? '—'],
            ['Share Buybacks', fmtMoney(k?.buybacks)],
            ['Sharpe Ratio', fmtRatio(sharpe)],
            ['Sortino Ratio', fmtRatio(sortino)],
            ['Omega Ratio', fmtRatio(omega)],
            ['Martin Ratio', fmtRatio(martin)],
        ];
        for (const [label, val] of items) {
            grid.appendChild(this.makeStatCard(label, val));
        }
        this.bodyEl.appendChild(grid);
    }

    private renderQuant(): void {
        const { risk, quality, ai } = this.computeTickerQuant();
        const obsTxt = risk.observations > 0 ? `${risk.observations} trading days · Rf ${risk.riskFreePct.toFixed(2)}%` : 'Gemini AI Quant Synthesis';
        this.appendNote(`Institutional Quant & Investing Engine (${this.currentTicker}) · ${obsTxt}`);

        const rHdr = this.doc.createElement('div');
        rHdr.className = 'vela-mr-section-title';
        rHdr.textContent = 'Risk-Adjusted Performance & Tail Ratios';
        this.bodyEl.appendChild(rHdr);

        const rGrid = this.doc.createElement('div');
        rGrid.className = 'vela-mr-grid';
        const ratioCards: Array<[string, string, 'up' | 'down' | null]> = [
            ['Sharpe Ratio', fmtRatio(risk.sharpeRatio ?? ai?.sharpeRatio), dirOf((risk.sharpeRatio ?? ai?.sharpeRatio) ?? null, 1)],
            ['Sortino Ratio', fmtRatio(risk.sortinoRatio ?? ai?.sortinoRatio), dirOf((risk.sortinoRatio ?? ai?.sortinoRatio) ?? null, 1)],
            ['Omega Ratio', fmtRatio(risk.omegaRatio ?? ai?.omegaRatio), dirOf((risk.omegaRatio ?? ai?.omegaRatio) ?? null, 1)],
            ['Martin Ratio (UPI)', fmtRatio(risk.martinRatio ?? ai?.martinRatio), dirOf((risk.martinRatio ?? ai?.martinRatio) ?? null, 1)],
            ['Calmar Ratio', fmtRatio(risk.calmarRatio ?? ai?.calmarRatio), dirOf((risk.calmarRatio ?? ai?.calmarRatio) ?? null, 0.5)],
            ['CAGR (Ann.)', fmtPct(risk.cagrPct ?? ai?.cagrPct), dirOf((risk.cagrPct ?? ai?.cagrPct) ?? null, 0)],
            ['Volatility (Ann.)', fmtPctAbs(risk.annualVolatilityPct ?? ai?.annualVolatilityPct), null],
            ['Downside Dev.', fmtPctAbs(risk.downsideDeviationPct), null],
            ['Max Drawdown', fmtPct(risk.maxDrawdownPct ?? ai?.maxDrawdownPct), 'down'],
            ['Ulcer Index', fmtPctAbs(risk.ulcerIndexPct ?? ai?.ulcerIndexPct), null],
            ['Max DD Span', risk.maxDrawdownDays != null ? `${risk.maxDrawdownDays}d` : '—', null],
            ['Daily VaR (95%)', fmtPct(risk.var95Pct ?? ai?.var95Pct), 'down'],
            ['CVaR / ES (95%)', fmtPct(risk.cvar95Pct ?? ai?.cvar95Pct), 'down'],
            ['Win Day %', risk.winRatePct != null ? `${risk.winRatePct.toFixed(1)}%` : '—', null],
            ['Profit Factor', fmtRatio(risk.profitFactor), dirOf(risk.profitFactor, 1)],
            ['Skew / Kurtosis', risk.skewness != null ? `${risk.skewness.toFixed(2)} / ${(risk.kurtosis ?? 0).toFixed(2)}` : '—', null],
            ['Beta / Alpha', ai?.beta != null ? `${ai.beta.toFixed(2)} / ${fmtPct(ai.alphaPct)}` : '—', null],
        ];
        for (const [k, v, dir] of ratioCards) {
            rGrid.appendChild(this.makeStatCard(k, v, dir));
        }
        this.bodyEl.appendChild(rGrid);

        const qHdr = this.doc.createElement('div');
        qHdr.className = 'vela-mr-section-title';
        qHdr.textContent = 'Fundamental Investing & Solvency Scores';
        this.bodyEl.appendChild(qHdr);

        const qGrid = this.doc.createElement('div');
        qGrid.className = 'vela-mr-grid';
        const qCards: Array<[string, string, 'up' | 'down' | null]> = [
            ['ROIC', fmtPct(quality.roicPct ?? ai?.roicPct), dirOf((quality.roicPct ?? ai?.roicPct) ?? null, 12)],
            ['Piotroski F-Score', (quality.piotroskiFScore ?? ai?.piotroskiF) != null ? `${quality.piotroskiFScore ?? ai?.piotroskiF} / 9` : '—', dirOf((quality.piotroskiFScore ?? ai?.piotroskiF) ?? null, 6)],
            ['Altman Z-Score', fmtRatio(quality.altmanZApprox ?? ai?.altmanZ), dirOf((quality.altmanZApprox ?? ai?.altmanZ) ?? null, 2.99)],
            ['FCF Yield', fmtPct(quality.fcfYieldPct ?? ai?.fcfYieldPct), dirOf((quality.fcfYieldPct ?? ai?.fcfYieldPct) ?? null, 2)],
            ['EV / EBITDA', ai?.evToEbitda != null ? `${ai.evToEbitda.toFixed(1)}x` : fmtMult(quality.evToEbit), null],
            ['EV / Revenue', fmtMult(quality.evToRevenue), null],
            ['Price / Book', fmtMult(quality.priceToBook ?? ai?.priceToBook), null],
            ['Price / Sales', fmtMult(quality.priceToSales ?? ai?.priceToSales), null],
            ['PEG Ratio', fmtMult(ai?.pegRatio), null],
            ['Current Ratio', fmtMult(ai?.currentRatio), null],
            ['Interest Coverage', fmtMult(ai?.interestCoverage), null],
            ['Net Debt', fmtMoney(quality.netDebt)],
        ].map(([k, v, d]): [string, string, 'up' | 'down' | null] => [String(k), String(v), (d ?? null) as 'up' | 'down' | null]);
        for (const [k, v, dir] of qCards) {
            qGrid.appendChild(this.makeStatCard(k, v, dir));
        }
        this.bodyEl.appendChild(qGrid);

        if (risk.horizonReturns.length > 0) {
            const hHdr = this.doc.createElement('div');
            hHdr.className = 'vela-mr-section-title';
            hHdr.textContent = 'Trailing Horizon Performance';
            this.bodyEl.appendChild(hHdr);
            const hGrid = this.doc.createElement('div');
            hGrid.className = 'vela-mr-grid';
            for (const h of risk.horizonReturns) {
                hGrid.appendChild(this.makeStatCard(h.label, fmtPct(h.returnPct), dirOf(h.returnPct, 0)));
            }
            this.bodyEl.appendChild(hGrid);
        }

        if (ai && (ai.intrinsicValueRange || ai.moatRating || ai.bullThesis?.length || ai.bearThesis?.length || ai.summary)) {
            const tHdr = this.doc.createElement('div');
            tHdr.className = 'vela-mr-section-title';
            tHdr.textContent = 'Gemini AI Valuation, Moat & Investing Thesis';
            this.bodyEl.appendChild(tHdr);

            const metaGrid = this.doc.createElement('div');
            metaGrid.className = 'vela-mr-grid';
            metaGrid.append(
                this.makeStatCard('AI Grade', ai.investingGrade || '—', null),
                this.makeStatCard('Intrinsic Value', ai.intrinsicValueRange || '—', null),
                this.makeStatCard('Economic Moat', ai.moatRating || '—', null),
                this.makeStatCard('Capital Alloc.', ai.capitalAllocation || '—', null),
            );
            this.bodyEl.appendChild(metaGrid);

            if (ai.summary) this.appendNote(ai.summary);

            if (ai.bullThesis?.length || ai.bearThesis?.length) {
                const pair = this.doc.createElement('div');
                pair.className = 'vela-mr-thesis-grid';
                const buildListCard = (title: string, dir: 'up' | 'down', items: readonly string[]) => {
                    const card = this.doc.createElement('div');
                    card.className = 'vela-mr-thesis-card';
                    const hdr = this.doc.createElement('span');
                    hdr.className = 'vela-mr-card-k vela-mr-dir';
                    hdr.dataset.dir = dir;
                    hdr.textContent = title;
                    const ul = this.doc.createElement('ul');
                    ul.className = 'vela-mr-thesis-list';
                    for (const txt of items) {
                        const li = this.doc.createElement('li');
                        li.textContent = txt;
                        ul.appendChild(li);
                    }
                    card.append(hdr, ul);
                    return card;
                };
                if (ai.bullThesis?.length) pair.appendChild(buildListCard('Bull Catalysts', 'up', ai.bullThesis));
                if (ai.bearThesis?.length) pair.appendChild(buildListCard('Bear Risks', 'down', ai.bearThesis));
                this.bodyEl.appendChild(pair);
            }
        }
    }

    private renderValuation(): void {
        const ticker = this.currentTicker;
        const bars = this.barsCache.get(ticker) ?? [];
        const q = this.quoteCache.get(ticker);
        const ai = this.quantCache.get(ticker);

        const pillHdr = this.doc.createElement('div');
        pillHdr.className = 'vela-mr-section-title';
        pillHdr.textContent = 'Top US Stocks & Indices Valuation Selector';
        this.bodyEl.appendChild(pillHdr);

        const pills = this.doc.createElement('div');
        pills.className = 'vela-mr-val-pills';
        for (const sym of TOP_US_STOCKS_AND_INDICES) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-mr-val-pill';
            btn.dataset.ticker = sym;
            btn.dataset.active = sym === ticker ? '1' : '0';
            btn.textContent = sym;
            btn.addEventListener('click', () => {
                if (this.currentTicker !== sym) {
                    this.valZoom = { start: 0, end: 1 };
                    this.ltpiZoom = { start: 0, end: 1 };
                    this.currentTicker = sym;
                    this.tickerInput.value = sym;
                    void this.loadCurrent(false);
                }
            });
            pills.appendChild(btn);
        }
        this.bodyEl.appendChild(pills);

        const indBundle = this.computeTickerValuationIndicators(ticker);
        const activeIndicatorFair =
            this.selectedValIndicator === 'all'
                ? indBundle.compositeFairValue
                : indBundle.byId[this.selectedValIndicator]?.impliedFairValue ?? indBundle.compositeFairValue;

        const indHdr = this.doc.createElement('div');
        indHdr.className = 'vela-mr-section-title';
        indHdr.textContent = 'Valuation Graph Indicator Drivers (Macro + Fundamental)';
        this.bodyEl.appendChild(indHdr);

        const indPills = this.doc.createElement('div');
        indPills.className = 'vela-mr-val-pills';
        const allIndIds: ValuationIndicatorId[] = [
            'all',
            'buffett',
            'cape',
            'erp',
            'tobin_q',
            'equity_alloc',
            'div_yield',
            'margin_debt',
            'cap_profits',
            'cap_m2',
        ];
        for (const indId of allIndIds) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-mr-val-pill';
            btn.dataset.indicator = indId;
            btn.dataset.active = this.selectedValIndicator === indId ? '1' : '0';
            btn.textContent = VALUATION_INDICATOR_LABELS[indId];
            btn.addEventListener('click', () => {
                this.selectedValIndicator = indId;
                this.renderBody(false);
            });
            indPills.appendChild(btn);
        }
        this.bodyEl.appendChild(indPills);

        const spotPriceVal = this.resolveSpotPrice(ticker);
        const model = computeValuationModel(bars, {
            ticker,
            currentPrice: spotPriceVal > 0 ? spotPriceVal : undefined,
            aiIntrinsicRange: ai?.intrinsicValueRange,
            aiFairMid: ai?.fairValueMid,
            indicatorFairValue: activeIndicatorFair,
        });

        const aiMid =
            ai?.fairValueMid ??
            (model?.aiFairLow != null && model?.aiFairHigh != null ? (model.aiFairLow + model.aiFairHigh) / 2 : null);

        if (model) {
            const graphHdr = this.doc.createElement('div');
            graphHdr.className = 'vela-mr-val-toolbar';
            const titleEl = this.doc.createElement('div');
            titleEl.className = 'vela-mr-section-title';
            titleEl.textContent = `Stock Valuation Graph · ${ticker} (${VALUATION_INDICATOR_LABELS[this.selectedValIndicator]} · ${model.regime})`;

            const zoomGroup = this.doc.createElement('div');
            zoomGroup.className = 'vela-mr-zoom-group';
            const graphMount = this.doc.createElement('div');

            const applyZoom = (nextStart: number, nextEnd: number) => {
                const span = Math.max(0.08, Math.min(1, nextEnd - nextStart));
                const s = Math.max(0, Math.min(1 - span, nextStart));
                this.valZoom = { start: s, end: Math.min(1, s + span) };
                graphMount.replaceChildren(this.buildValuationSvg(model, aiMid, applyZoom));
            };

            const zoomBtns: Array<[string, string, () => void]> = [
                ['zoom-in', '+ Zoom', () => {
                    const span = this.valZoom.end - this.valZoom.start;
                    const mid = (this.valZoom.start + this.valZoom.end) / 2;
                    const nextSpan = Math.max(0.1, span * 0.65);
                    applyZoom(this.valZoom.end === 1 ? 1 - nextSpan : mid - nextSpan / 2, this.valZoom.end === 1 ? 1 : mid + nextSpan / 2);
                }],
                ['zoom-out', '− Out', () => {
                    const span = this.valZoom.end - this.valZoom.start;
                    const mid = (this.valZoom.start + this.valZoom.end) / 2;
                    const nextSpan = Math.min(1, span / 0.65);
                    applyZoom(mid - nextSpan / 2, mid + nextSpan / 2);
                }],
                ['range-3m', '3M', () => applyZoom(Math.max(0, 1 - 63 / Math.max(63, model.points.length)), 1)],
                ['range-6m', '6M', () => applyZoom(Math.max(0, 1 - 126 / Math.max(126, model.points.length)), 1)],
                ['range-1y', '1Y', () => applyZoom(Math.max(0, 1 - 252 / Math.max(252, model.points.length)), 1)],
                ['reset', 'ALL', () => applyZoom(0, 1)],
            ];
            for (const [act, label, handler] of zoomBtns) {
                const zb = this.doc.createElement('button');
                zb.type = 'button';
                zb.className = 'vela-mr-val-pill';
                zb.dataset.zoomAction = act;
                zb.textContent = label;
                zb.addEventListener('click', handler);
                zoomGroup.appendChild(zb);
            }
            graphHdr.append(titleEl, zoomGroup);
            this.bodyEl.appendChild(graphHdr);
            graphMount.appendChild(this.buildValuationSvg(model, aiMid, applyZoom));
            this.bodyEl.appendChild(graphMount);

            const kGrid = this.doc.createElement('div');
            kGrid.className = 'vela-mr-grid';
            const dcfStr =
                ai?.dcfLow != null && ai?.dcfHigh != null
                    ? `$${ai.dcfLow.toFixed(0)} – $${ai.dcfHigh.toFixed(0)}`
                    : ai?.intrinsicValueRange || '—';
            const trendUpsidePct = ((model.modelFairValue - model.currentPrice) / model.currentPrice) * 100;
            const cards: Array<[string, string, 'up' | 'down' | null]> = [
                ['Spot Price', `$${model.currentPrice.toFixed(2)}`, null],
                ['Hybrid Fair Value', `$${model.hybridFairValue.toFixed(2)}`, dirOf(model.upsidePct, 0)],
                ['Trend Fair Value', `$${model.modelFairValue.toFixed(2)}`, dirOf(trendUpsidePct, 0)],
                ['Reg. Spread (%)', fmtPct(model.spreadPct), model.spreadPct <= 0 ? 'up' : 'down'],
                ['Std Dev (±1σ Width)', `±${model.bandWidthPct.toFixed(1)}%`, null],
                ['Gemini Fair Mid', aiMid != null ? `$${aiMid.toFixed(2)}` : '—', null],
                ['Upside / Discount', fmtPct(model.upsidePct), dirOf(model.upsidePct, 0)],
                ['Valuation Regime', model.regime, model.zScore <= -0.35 ? 'up' : model.zScore >= 0.35 ? 'down' : null],
                ['Valuation Z-Score', `${model.zScore >= 0 ? '+' : ''}${model.zScore.toFixed(2)}σ`, model.zScore <= 0 ? 'up' : 'down'],
                ['Trend Percentile', `${model.percentile.toFixed(0)}th`, null],
                ['Ann. Trend Growth', fmtPct(model.annualTrendPct), dirOf(model.annualTrendPct, 0)],
                ['Trend R² Fit', `${(model.rSquared * 100).toFixed(1)}%`, null],
                ['200-SMA Diff', fmtPct(model.sma200DiffPct), dirOf(model.sma200DiffPct, 0)],
                ['DCF / Target Range', dcfStr, null],
                ['Hist. Avg P/E', ai?.historicalAvgPe != null ? `${ai.historicalAvgPe.toFixed(1)}x` : '—', null],
                ['Implied Growth', fmtPct(ai?.impliedGrowthPct), dirOf(ai?.impliedGrowthPct ?? null, 0)],
                ['Indicator Implied Fair', activeIndicatorFair != null ? `$${activeIndicatorFair.toFixed(2)}` : '—', activeIndicatorFair != null ? dirOf(((activeIndicatorFair - model.currentPrice) / model.currentPrice) * 100, 0) : null],
            ];
            for (const [k, v, d] of cards) {
                kGrid.appendChild(this.makeStatCard(k, v, d));
            }
            this.bodyEl.appendChild(kGrid);
        } else {
            this.appendNote(`Valuation graph for ${ticker}: need at least 10 daily bars to compute log-linear fair value bands.`);
        }

        // 9-Indicator Valuation Breakdown Cards & Table (Buffett, CAPE, ERP, Tobin Q, Equity alloc, Div yield, Margin debt, Cap / profits, Cap / M2)
        const iHdr = this.doc.createElement('div');
        iHdr.className = 'vela-mr-section-title';
        iHdr.textContent = `Institutional Valuation Indicator Suite (${ticker} · Stretch ${indBundle.compositeStretchZ >= 0 ? '+' : ''}${indBundle.compositeStretchZ.toFixed(2)}σ)`;
        this.bodyEl.appendChild(iHdr);
        const iGrid = this.doc.createElement('div');
        iGrid.className = 'vela-mr-grid';
        for (const m of indBundle.metrics) {
            iGrid.appendChild(
                this.makeStatCard(
                    `${m.label} (${m.signal})`,
                    `${m.valueDisplay} · FV ${m.impliedFairValue != null ? `$${m.impliedFairValue.toFixed(0)}` : '—'}`,
                    m.stretchZ <= -0.35 ? 'up' : m.stretchZ >= 0.35 ? 'down' : null,
                ),
            );
        }
        this.bodyEl.appendChild(iGrid);
        this.bodyEl.appendChild(
            this.makeTable(
                ['Indicator', 'Current Value', 'Hist. Norm', 'Implied Fair Value', 'Z-Stretch', 'Signal', 'Method Basis'],
                indBundle.metrics.map((m) => [
                    m.label,
                    m.valueDisplay,
                    m.benchmarkDisplay,
                    m.impliedFairValue != null ? `$${m.impliedFairValue.toFixed(2)}` : '—',
                    `${m.stretchZ >= 0 ? '+' : ''}${m.stretchZ.toFixed(2)}σ`,
                    m.signal,
                    m.formulaNote,
                ]),
            ),
        );

        // Discounted Cash Flow (DCF) Analysis powered by Gemini AI + SEC XBRL Cash Flow
        const fin = this.finCache.get(ticker);
        const latestFin = fin?.annual?.[0] ?? fin?.quarterly?.[0];
        const { quality } = this.computeTickerQuant();
        const fundInputs = this.extractTickerFundamentalInputs(ticker);
        const priceNow = spotPriceVal > 0 ? spotPriceVal : model?.currentPrice ?? 0;
        const dcf = computeDcfAnalysis({
            ticker,
            currentPrice: priceNow,
            freeCashFlow: fin?.kpis?.freeCashFlow ?? latestFin?.freeCashFlow ?? null,
            shares: latestFin?.shares ?? null,
            marketCap: parseMarketCapString(q?.marketCap),
            netDebt: quality.netDebt,
            revGrowthPct: fin?.kpis?.revGrowthPct ?? null,
            analystGrowthPct: fundInputs.analystGrowthPct,
            epsCagr3yPct: fundInputs.epsCagr3yPct,
            ai,
        });
        if (dcf) {
            this.renderDcfSection(dcf);
        }

        if (ai?.valuationNotes || ai?.peerCompare) {
            const aiHdr = this.doc.createElement('div');
            aiHdr.className = 'vela-mr-section-title';
            aiHdr.textContent = `Gemini AI Valuation Synthesis (${ticker})`;
            this.bodyEl.appendChild(aiHdr);
            if (ai.valuationNotes) this.appendNote(ai.valuationNotes);
            if (ai.peerCompare) this.appendNote(`Peer Comparison: ${ai.peerCompare}`);
        }

        const matrix = this.valuationsCache ?? [];
        if (matrix.length > 0) {
            const mHdr = this.doc.createElement('div');
            mHdr.className = 'vela-mr-section-title';
            mHdr.textContent = 'Top US Stocks & Indices Fair-Value Matrix';
            this.bodyEl.appendChild(mHdr);
            const sorted = [...matrix].sort((a, b) => b.upsidePct - a.upsidePct);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Ticker', 'Class', 'Price', 'Fair Value', 'Discount / Upside', 'Z-Score', 'Regime', 'Action'],
                    sorted.map((row) => {
                        const upEl = this.doc.createElement('span');
                        upEl.className = 'vela-mr-dir';
                        upEl.dataset.dir = row.upsidePct >= 0 ? 'up' : 'down';
                        upEl.textContent = fmtPct(row.upsidePct);

                        const actBtn = this.doc.createElement('button');
                        actBtn.type = 'button';
                        actBtn.className = 'vela-mr-val-pill';
                        actBtn.dataset.active = row.ticker === ticker ? '1' : '0';
                        actBtn.textContent = row.ticker === ticker ? 'Active' : 'Plot Graph';
                        actBtn.addEventListener('click', () => {
                            this.valZoom = { start: 0, end: 1 };
                            this.ltpiZoom = { start: 0, end: 1 };
                            this.currentTicker = row.ticker;
                            this.tickerInput.value = row.ticker;
                            void this.loadCurrent(false);
                        });

                        return [
                            row.ticker,
                            (row.assetType ?? 'stocks').toUpperCase(),
                            `$${row.currentPrice.toFixed(2)}`,
                            `$${row.fairValue.toFixed(2)}`,
                            upEl,
                            `${row.zScore >= 0 ? '+' : ''}${row.zScore.toFixed(2)}σ`,
                            row.regime,
                            actBtn,
                        ];
                    }),
                ),
            );
        }
    }

    private renderDcfSection(dcf: DcfAnalysisResult): void {
        const hdr = this.doc.createElement('div');
        hdr.className = 'vela-mr-section-title';
        hdr.textContent = `Discounted Cash Flow (DCF) Analysis · ${dcf.ticker} (${dcf.source === 'gemini-hybrid' ? 'Gemini AI Hybrid' : 'Fundamental'})`;
        this.bodyEl.appendChild(hdr);

        const grid = this.doc.createElement('div');
        grid.className = 'vela-mr-grid';
        const dcfCards: Array<[string, string, 'up' | 'down' | null]> = [
            ['DCF Base Fair Value', dcf.dcfBase != null ? `$${dcf.dcfBase.toFixed(2)}` : '—', dirOf(dcf.marginOfSafetyPct, 0)],
            ['DCF Bear Case', dcf.dcfBear != null ? `$${dcf.dcfBear.toFixed(2)}` : '—', 'down'],
            ['DCF Bull Case', dcf.dcfBull != null ? `$${dcf.dcfBull.toFixed(2)}` : '—', 'up'],
            ['Margin of Safety', fmtPct(dcf.marginOfSafetyPct), dirOf(dcf.marginOfSafetyPct, 0)],
            ['WACC Discount Rate', `${dcf.waccPct.toFixed(2)}%`, null],
            ['5Y FCF CAGR', `${dcf.fcfCagr5yPct.toFixed(1)}%`, dirOf(dcf.fcfCagr5yPct, 8)],
            ['Terminal Growth', `${dcf.terminalGrowthPct.toFixed(2)}%`, null],
            ['Enterprise Value (EV)', fmtMoney(dcf.enterpriseValue), null],
            ['PV(5Y Cash Flows)', fmtMoney(dcf.pvExplicitSum), null],
            ['PV(Terminal Value)', fmtMoney(dcf.pvTerminal), null],
        ];
        for (const [k, v, d] of dcfCards) {
            grid.appendChild(this.makeStatCard(k, v, d));
        }
        this.bodyEl.appendChild(grid);

        if (dcf.projections.length > 0) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Projection Year', 'Projected Free Cash Flow', 'Discounted Present Value'],
                    dcf.projections.map((row) => [`Year +${row.year}`, fmtMoney(row.fcf), fmtMoney(row.presentValue)]),
                ),
            );
        }
        if (dcf.summary) {
            this.appendNote(dcf.summary);
        }
    }

    private buildValuationSvg(
        model: ValuationModelResult,
        aiFairMid: number | null = null,
        onZoom?: (start: number, end: number) => void,
    ): HTMLElement {
        const NS = 'http://www.w3.org/2000/svg';
        const wrap = this.doc.createElement('div');
        wrap.className = 'vela-mr-val-wrap';

        const W = 820;
        const H = 338;
        const padL = 56;
        const padR = 76;
        const padT = 14;
        const mainH = 196;
        const gapPane = 28;
        const spreadTop = padT + mainH + gapPane;
        const spreadH = 74;
        const innerW = W - padL - padR;

        const fullPts = model.points;
        const startIdx = Math.max(0, Math.min(fullPts.length - 5, Math.floor(this.valZoom.start * (fullPts.length - 1))));
        const endIdx = Math.max(startIdx + 4, Math.min(fullPts.length - 1, Math.ceil(this.valZoom.end * (fullPts.length - 1))));
        const pts = fullPts.slice(startIdx, endIdx + 1);

        const fmtIso = (ts: number) => new Date(ts < 1e12 ? ts * 1000 : ts).toISOString().slice(0, 10);
        const lastPt = pts[pts.length - 1];
        const hudEl = this.doc.createElement('div');
        hudEl.className = 'vela-mr-xhair-hud';
        if (pts.length > 0 && lastPt) {
            hudEl.textContent = `${fmtIso(pts[0]!.time)} → ${fmtIso(lastPt.time)} · Spot $${lastPt.price.toFixed(2)} · Reg $${lastPt.fairValue.toFixed(2)} · Spread ${lastPt.spreadPct >= 0 ? '+' : ''}${lastPt.spreadPct.toFixed(1)}% (${lastPt.zScore >= 0 ? '+' : ''}${lastPt.zScore.toFixed(2)}σ) · ±1σ [$${lastPt.lower1s.toFixed(1)}–$${lastPt.upper1s.toFixed(1)}]`;
        }
        wrap.appendChild(hudEl);

        let minP = Infinity;
        let maxP = -Infinity;
        let lowZIdx = 0;
        let highZIdx = 0;
        for (let i = 0; i < pts.length; i += 1) {
            const p = pts[i]!;
            if (p.lower2s < minP) minP = p.lower2s;
            if (p.price < minP) minP = p.price;
            if (p.upper2s > maxP) maxP = p.upper2s;
            if (p.price > maxP) maxP = p.price;
            if (p.zScore < pts[lowZIdx]!.zScore) lowZIdx = i;
            if (p.zScore > pts[highZIdx]!.zScore) highZIdx = i;
        }
        if (aiFairMid != null && Number.isFinite(aiFairMid) && aiFairMid > minP * 0.45 && aiFairMid < maxP * 2.2) {
            if (aiFairMid < minP) minP = aiFairMid;
            if (aiFairMid > maxP) maxP = aiFairMid;
        }
        if (
            model.indicatorFairValue != null &&
            Number.isFinite(model.indicatorFairValue) &&
            model.indicatorFairValue > minP * 0.45 &&
            model.indicatorFairValue < maxP * 2.2
        ) {
            if (model.indicatorFairValue < minP) minP = model.indicatorFairValue;
            if (model.indicatorFairValue > maxP) maxP = model.indicatorFairValue;
        }
        if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) {
            minP = model.currentPrice * 0.8;
            maxP = model.currentPrice * 1.2;
        }

        // True Logarithmic Y-axis renders log-linear regression & +-1s / +-2s std-dev rails straight & equidistant
        const minLog = Math.log(Math.max(0.01, minP * 0.94));
        const maxLog = Math.log(Math.max(0.02, maxP * 1.06));
        const xAt = (i: number): number => padL + (pts.length > 1 ? (i / (pts.length - 1)) * innerW : innerW / 2);
        const yAt = (price: number): number => {
            const lp = Math.log(Math.max(0.01, price));
            const frac = (lp - minLog) / Math.max(1e-6, maxLog - minLog);
            return padT + mainH - Math.max(-0.08, Math.min(1.08, frac)) * mainH;
        };

        // Spread Z-score sub-panel Y-scale anchored dynamically around +-2.5sigma
        let maxAbsZ = 2.4;
        for (const p of pts) {
            const az = Math.abs(p.zScore);
            if (az > maxAbsZ) maxAbsZ = Math.min(4.0, az * 1.08);
        }
        const ySpread = (z: number): number =>
            spreadTop + spreadH / 2 - (Math.max(-maxAbsZ, Math.min(maxAbsZ, z)) / maxAbsZ) * (spreadH / 2 - 4);

        const svg = this.doc.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'vela-mr-val-svg');
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `${model.ticker} log-linear regression, spread, and standard deviation valuation graph`);

        // Left Log-Price grid lines + ticks
        for (let step = 0; step <= 4; step += 1) {
            const frac = step / 4;
            const y = padT + frac * mainH;
            const val = Math.exp(maxLog - frac * (maxLog - minLog));
            const line = this.doc.createElementNS(NS, 'line');
            line.setAttribute('class', 'vela-mr-val-grid-line');
            line.setAttribute('x1', String(padL));
            line.setAttribute('x2', String(W - padR));
            line.setAttribute('y1', y.toFixed(1));
            line.setAttribute('y2', y.toFixed(1));
            svg.appendChild(line);

            const txt = this.doc.createElementNS(NS, 'text');
            txt.setAttribute('class', 'vela-mr-val-axis-txt');
            txt.setAttribute('x', '4');
            txt.setAttribute('y', (y + 3.5).toFixed(1));
            txt.textContent = val >= 1000 ? `$${(val / 1000).toFixed(1)}k` : `$${val.toFixed(1)}`;
            svg.appendChild(txt);
        }

        const polyArea = (upper: (p: typeof pts[number]) => number, lower: (p: typeof pts[number]) => number): string => {
            const top = pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(upper(p)).toFixed(1)}`).join(' ');
            const bot = [...pts]
                .reverse()
                .map((p, ri) => `${xAt(pts.length - 1 - ri).toFixed(1)},${yAt(lower(p)).toFixed(1)}`)
                .join(' ');
            return `${top} ${bot}`;
        };

        // 1) Outer (+-2sigma) & Inner (+-1sigma) std dev channel corridors + semantic stretch bands
        const band2 = this.doc.createElementNS(NS, 'polygon');
        band2.setAttribute('class', 'vela-mr-val-band-outer');
        band2.setAttribute('points', polyArea((p) => p.upper2s, (p) => p.lower2s));
        svg.appendChild(band2);

        const bandUpper = this.doc.createElementNS(NS, 'polygon');
        bandUpper.setAttribute('class', 'vela-mr-val-band-upper');
        bandUpper.setAttribute('points', polyArea((p) => p.upper2s, (p) => p.upper1s));
        svg.appendChild(bandUpper);

        const bandLower = this.doc.createElementNS(NS, 'polygon');
        bandLower.setAttribute('class', 'vela-mr-val-band-lower');
        bandLower.setAttribute('points', polyArea((p) => p.lower1s, (p) => p.lower2s));
        svg.appendChild(bandLower);

        const band1 = this.doc.createElementNS(NS, 'polygon');
        band1.setAttribute('class', 'vela-mr-val-band-inner');
        band1.setAttribute('points', polyArea((p) => p.upper1s, (p) => p.lower1s));
        svg.appendChild(band1);

        // 2) On-chart Spread Fill between Price and Regression centerline (red = premium above Reg, green = discount below Reg)
        if (pts.length > 1) {
            const spreadPos = this.doc.createElementNS(NS, 'polygon');
            spreadPos.setAttribute('class', 'vela-mr-val-spread-area');
            spreadPos.dataset.dir = 'pos';
            spreadPos.setAttribute('points', polyArea((p) => Math.max(p.price, p.fairValue), (p) => p.fairValue));
            svg.appendChild(spreadPos);

            const spreadNeg = this.doc.createElementNS(NS, 'polygon');
            spreadNeg.setAttribute('class', 'vela-mr-val-spread-area');
            spreadNeg.dataset.dir = 'neg';
            spreadNeg.setAttribute('points', polyArea((p) => p.fairValue, (p) => Math.min(p.price, p.fairValue)));
            svg.appendChild(spreadNeg);
        }

        const polyLine = (pick: (p: typeof pts[number]) => number): string =>
            pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(pick(p)).toFixed(1)}`).join(' ');

        // 3) Crisp Std Dev Boundary Lines (+2sigma, +1sigma, -1sigma, -2sigma) + Regression centerline (0sigma)
        const stdBands: Array<['u2' | 'u1' | 'l1' | 'l2', (p: typeof pts[number]) => number]> = [
            ['u2', (p) => p.upper2s],
            ['u1', (p) => p.upper1s],
            ['l1', (p) => p.lower1s],
            ['l2', (p) => p.lower2s],
        ];
        for (const [bKind, pick] of stdBands) {
            const line = this.doc.createElementNS(NS, 'polyline');
            line.setAttribute('class', 'vela-mr-val-std-line');
            line.dataset.band = bKind;
            line.setAttribute('points', polyLine(pick));
            svg.appendChild(line);
        }

        const fairPath = this.doc.createElementNS(NS, 'polyline');
        fairPath.setAttribute('class', 'vela-mr-val-fair-line');
        fairPath.setAttribute('points', polyLine((p) => p.fairValue));
        svg.appendChild(fairPath);

        // Optional macro Indicator & Gemini AI Fair-Value horizontal reference guides (do not bend OLS channel)
        if (model.indicatorFairValue != null && Number.isFinite(model.indicatorFairValue)) {
            const indY = Math.max(padT + 4, Math.min(padT + mainH - 4, yAt(model.indicatorFairValue)));
            const indLine = this.doc.createElementNS(NS, 'line');
            indLine.setAttribute('class', 'vela-mr-val-ind-line');
            indLine.setAttribute('x1', String(padL));
            indLine.setAttribute('x2', String(W - padR));
            indLine.setAttribute('y1', indY.toFixed(1));
            indLine.setAttribute('y2', indY.toFixed(1));
            svg.appendChild(indLine);
        }
        if (aiFairMid != null && Number.isFinite(aiFairMid)) {
            const aiY = Math.max(padT + 4, Math.min(padT + mainH - 4, yAt(aiFairMid)));
            const aiLine = this.doc.createElementNS(NS, 'line');
            aiLine.setAttribute('class', 'vela-mr-val-ai-line');
            aiLine.setAttribute('x1', String(padL));
            aiLine.setAttribute('x2', String(W - padR));
            aiLine.setAttribute('y1', aiY.toFixed(1));
            aiLine.setAttribute('y2', aiY.toFixed(1));
            svg.appendChild(aiLine);
        }

        // Right-edge Std Dev & Regression Value tags (+2s, +1s, REG, -1s, -2s) with anti-overlap spacing
        if (lastPt) {
            const rawTags: Array<{ label: string; y: number; cls: string }> = [
                { label: `+2σ $${lastPt.upper2s.toFixed(0)}`, y: yAt(lastPt.upper2s), cls: 'vela-mr-val-axis-txt' },
                { label: `+1σ $${lastPt.upper1s.toFixed(0)}`, y: yAt(lastPt.upper1s), cls: 'vela-mr-val-axis-txt' },
                { label: `REG $${lastPt.fairValue.toFixed(0)}`, y: yAt(lastPt.fairValue), cls: 'vela-mr-val-marker-txt' },
                { label: `-1σ $${lastPt.lower1s.toFixed(0)}`, y: yAt(lastPt.lower1s), cls: 'vela-mr-val-axis-txt' },
                { label: `-2σ $${lastPt.lower2s.toFixed(0)}`, y: yAt(lastPt.lower2s), cls: 'vela-mr-val-axis-txt' },
            ];
            let prevY = -999;
            for (const tag of rawTags) {
                const clampedY = Math.max(padT + 8, Math.min(padT + mainH - 4, Math.max(prevY + 11, tag.y + 3)));
                prevY = clampedY;
                const rl = this.doc.createElementNS(NS, 'text');
                rl.setAttribute('class', tag.cls);
                rl.setAttribute('x', String(W - padR + 5));
                rl.setAttribute('y', clampedY.toFixed(1));
                rl.textContent = tag.label;
                svg.appendChild(rl);
            }
        }

        // Zone-colored segments along the price curve: green for Undervalued (z <= -0.35), red for Overvalued (z >= +0.35)
        const zoneOf = (z: number): 'low' | 'fair' | 'high' => (z <= -0.35 ? 'low' : z >= 0.35 ? 'high' : 'fair');
        const segFrag = this.doc.createDocumentFragment();
        for (let i = 1; i < pts.length; i += 1) {
            const p0 = pts[i - 1]!;
            const p1 = pts[i]!;
            const seg = this.doc.createElementNS(NS, 'line');
            seg.setAttribute('class', 'vela-mr-val-seg');
            seg.dataset.zone = zoneOf((p0.zScore + p1.zScore) / 2);
            seg.setAttribute('x1', xAt(i - 1).toFixed(1));
            seg.setAttribute('y1', yAt(p0.price).toFixed(1));
            seg.setAttribute('x2', xAt(i).toFixed(1));
            seg.setAttribute('y2', yAt(p1.price).toFixed(1));
            segFrag.appendChild(seg);
        }
        svg.appendChild(segFrag);

        // High/Low Value Peak Markers
        const addPeakMarker = (idx: number, kind: 'low' | 'high', prefix: string) => {
            const pt = pts[idx];
            if (!pt) return;
            const cx = xAt(idx);
            const cy = yAt(pt.price);
            const dot = this.doc.createElementNS(NS, 'circle');
            dot.setAttribute('class', 'vela-mr-val-marker');
            dot.dataset.kind = kind;
            dot.setAttribute('cx', cx.toFixed(1));
            dot.setAttribute('cy', cy.toFixed(1));
            dot.setAttribute('r', '4.2');
            svg.appendChild(dot);

            const lbl = this.doc.createElementNS(NS, 'text');
            lbl.setAttribute('class', 'vela-mr-val-marker-txt');
            lbl.dataset.kind = kind;
            lbl.setAttribute('x', Math.min(W - padR - 64, Math.max(padL, cx - 22)).toFixed(1));
            lbl.setAttribute('y', (kind === 'high' ? Math.max(padT + 10, cy - 8) : Math.min(padT + mainH - 4, cy + 13)).toFixed(1));
            lbl.textContent = `${prefix} $${pt.price.toFixed(1)}`;
            svg.appendChild(lbl);
        };
        addPeakMarker(lowZIdx, 'low', 'LOW');
        if (highZIdx !== lowZIdx) addPeakMarker(highZIdx, 'high', 'HIGH');

        // X-axis date ticks between Price Pane and Spread Sub-Panel
        const xTicks = [0, Math.floor((pts.length - 1) / 2), pts.length - 1];
        for (const idx of xTicks) {
            const pt = pts[idx];
            if (!pt) continue;
            const label = fmtIso(pt.time);
            const txt = this.doc.createElementNS(NS, 'text');
            txt.setAttribute('class', 'vela-mr-val-axis-txt');
            const x = xAt(idx);
            txt.setAttribute('x', idx === pts.length - 1 ? (x - 56).toFixed(1) : idx === 0 ? x.toFixed(1) : (x - 28).toFixed(1));
            txt.setAttribute('y', String(padT + mainH + 14));
            txt.textContent = label;
            svg.appendChild(txt);
        }

        // 4) Synchronized Bottom Sub-Panel: Regression Spread & Std Dev (σ) Oscillator
        const spTitle = this.doc.createElementNS(NS, 'text');
        spTitle.setAttribute('class', 'vela-mr-val-axis-txt');
        spTitle.setAttribute('x', String(padL));
        spTitle.setAttribute('y', String(spreadTop - 4));
        spTitle.textContent = 'Regression Spread (Price − Regression in σ Std Dev & %)';
        svg.appendChild(spTitle);

        for (const zRef of [2, 1, 0, -1, -2]) {
            const zy = ySpread(zRef);
            const gl = this.doc.createElementNS(NS, 'line');
            gl.setAttribute('class', zRef === 0 ? 'vela-mr-val-fair-line' : 'vela-mr-val-grid-line');
            if (zRef === 0) gl.setAttribute('style', 'stroke-width:1;stroke-dasharray:4 3;opacity:0.65');
            gl.setAttribute('x1', String(padL));
            gl.setAttribute('x2', String(W - padR));
            gl.setAttribute('y1', zy.toFixed(1));
            gl.setAttribute('y2', zy.toFixed(1));
            svg.appendChild(gl);

            if (zRef === 2 || zRef === 0 || zRef === -2) {
                const zl = this.doc.createElementNS(NS, 'text');
                zl.setAttribute('class', 'vela-mr-val-axis-txt');
                zl.setAttribute('x', String(W - padR + 5));
                zl.setAttribute('y', (zy + 3).toFixed(1));
                zl.textContent = `${zRef > 0 ? '+' : ''}${zRef}σ`;
                svg.appendChild(zl);
            }
        }

        const yZero = ySpread(0);
        const barW = Math.max(1.2, (innerW / Math.max(1, pts.length)) * 0.72);
        const barFrag = this.doc.createDocumentFragment();
        for (let i = 0; i < pts.length; i += 1) {
            const p = pts[i]!;
            const yValZ = ySpread(p.zScore);
            const rect = this.doc.createElementNS(NS, 'rect');
            rect.setAttribute('class', 'vela-mr-val-spread-bar');
            rect.dataset.dir = p.zScore >= 0 ? 'pos' : 'neg';
            rect.setAttribute('x', (xAt(i) - barW / 2).toFixed(1));
            rect.setAttribute('y', Math.min(yZero, yValZ).toFixed(1));
            rect.setAttribute('width', barW.toFixed(1));
            rect.setAttribute('height', Math.max(1, Math.abs(yValZ - yZero)).toFixed(1));
            barFrag.appendChild(rect);
        }
        svg.appendChild(barFrag);

        const spreadCurve = this.doc.createElementNS(NS, 'polyline');
        spreadCurve.setAttribute('class', 'vela-mr-val-spread-line');
        spreadCurve.setAttribute('points', pts.map((p, i) => `${xAt(i).toFixed(1)},${ySpread(p.zScore).toFixed(1)}`).join(' '));
        svg.appendChild(spreadCurve);

        // Live Crosshair vertical line & dual dots across Price + Spread panes
        const xLine = this.doc.createElementNS(NS, 'line');
        xLine.setAttribute('class', 'vela-mr-xhair-line');
        xLine.setAttribute('y1', String(padT));
        xLine.setAttribute('y2', String(spreadTop + spreadH));
        xLine.style.display = 'none';

        const xDotP = this.doc.createElementNS(NS, 'circle');
        xDotP.setAttribute('class', 'vela-mr-xhair-dot');
        xDotP.setAttribute('r', '3.5');
        xDotP.style.display = 'none';

        const xDotZ = this.doc.createElementNS(NS, 'circle');
        xDotZ.setAttribute('class', 'vela-mr-xhair-dot');
        xDotZ.setAttribute('r', '3.2');
        xDotZ.style.display = 'none';
        svg.append(xLine, xDotP, xDotZ);

        // Hover crosshair + mouse wheel zoom & drag panning directly on valuation chart
        let dragX: number | null = null;
        let dragStart = this.valZoom.start;
        let dragEnd = this.valZoom.end;

        const toSvgX = (clientX: number): number => {
            const rect = svg.getBoundingClientRect();
            const w = rect.width > 0 ? rect.width : W;
            return rect.width > 0 ? ((clientX - rect.left) / w) * W : clientX;
        };

        if (onZoom) {
            svg.addEventListener(
                'wheel',
                (ev) => {
                    ev.preventDefault();
                    const sx = toSvgX(ev.clientX);
                    const cursorFrac = Math.max(0, Math.min(1, (sx - padL) / innerW));
                    const span = this.valZoom.end - this.valZoom.start;
                    const factor = ev.deltaY > 0 ? 1.25 : 0.8;
                    const nextSpan = Math.max(0.08, Math.min(1, span * factor));
                    const pivot = this.valZoom.start + cursorFrac * span;
                    onZoom(pivot - cursorFrac * nextSpan, pivot + (1 - cursorFrac) * nextSpan);
                },
                { passive: false },
            );
            svg.addEventListener('pointerdown', (ev) => {
                dragX = ev.clientX;
                dragStart = this.valZoom.start;
                dragEnd = this.valZoom.end;
            });
            const endDrag = () => {
                dragX = null;
            };
            svg.addEventListener('pointerup', endDrag);
        }

        svg.addEventListener('pointermove', (ev) => {
            if (dragX != null && onZoom) {
                const span = dragEnd - dragStart;
                if (span < 0.99) {
                    const dxFrac = ((ev.clientX - dragX) / Math.max(200, svg.clientWidth || innerW)) * span;
                    onZoom(dragStart - dxFrac, dragEnd - dxFrac);
                    return;
                }
            }
            if (pts.length === 0) return;
            const sx = Math.max(padL, Math.min(W - padR, toSvgX(ev.clientX)));
            const frac = Math.max(0, Math.min(1, (sx - padL) / innerW));
            const idx = Math.round(frac * (pts.length - 1));
            const pt = pts[idx];
            if (pt) {
                const cx = xAt(idx);
                xLine.setAttribute('x1', cx.toFixed(1));
                xLine.setAttribute('x2', cx.toFixed(1));
                xLine.style.display = 'block';
                xDotP.setAttribute('cx', cx.toFixed(1));
                xDotP.setAttribute('cy', yAt(pt.price).toFixed(1));
                xDotP.style.display = 'block';
                xDotZ.setAttribute('cx', cx.toFixed(1));
                xDotZ.setAttribute('cy', ySpread(pt.zScore).toFixed(1));
                xDotZ.style.display = 'block';
                hudEl.textContent = `${fmtIso(pt.time)} · Price $${pt.price.toFixed(2)} · Reg $${pt.fairValue.toFixed(2)} · Spread ${pt.spreadPct >= 0 ? '+' : ''}${pt.spreadPct.toFixed(1)}% (${pt.zScore >= 0 ? '+' : ''}${pt.zScore.toFixed(2)}σ) · ±2σ [$${pt.lower2s.toFixed(1)}–$${pt.upper2s.toFixed(1)}]`;
            }
        });
        svg.addEventListener('pointerleave', () => {
            dragX = null;
            xLine.style.display = 'none';
            xDotP.style.display = 'none';
            xDotZ.style.display = 'none';
        });

        wrap.appendChild(svg);

        const legend = this.doc.createElement('div');
        legend.className = 'vela-mr-val-legend';
        const items: Array<[string, string]> = [
            ['low', 'Discount Spread ≤ -0.35σ (Green)'],
            ['high', 'Premium Spread ≥ +0.35σ (Red)'],
            ['fair', `OLS Log-Regression ($${model.modelFairValue.toFixed(2)})`],
            ['band', `±1σ / ±2σ Channels (±${model.bandWidthPct.toFixed(1)}% · Wheel / Drag to Zoom)`],
        ];
        if (aiFairMid != null) {
            items.push(['ai', `Gemini Intrinsic ($${aiFairMid.toFixed(2)})`]);
        }
        for (const [kind, text] of items) {
            const it = this.doc.createElement('span');
            it.className = 'vela-mr-val-legend-item';
            const sw = this.doc.createElement('span');
            sw.className = 'vela-mr-val-swatch';
            sw.dataset.kind = kind;
            const lb = this.doc.createElement('span');
            lb.textContent = text;
            it.append(sw, lb);
            legend.appendChild(it);
        }
        wrap.appendChild(legend);
        return wrap;
    }

    private async refreshLtpiRealtime(): Promise<void> {
        const ticker = this.currentTicker;
        const aiKey = (this.opts.geminiApiKey ?? readGeminiKeyForMarket()).trim();
        this.updateAiStatus(true);
        if (aiKey) {
            try {
                const live = await fetchGeminiLtpiDcfSnapshot({
                    ticker,
                    currentPrice: this.quoteCache.get(ticker)?.price,
                    apiKey: aiKey,
                    fetcher: this.fetcher ?? undefined,
                    generate: this.opts.generateGemini,
                });
                this.mergeGapFill(ticker, live);
                this.aiActive = true;
                this.lastAiUpdateAt = Date.now();
            } catch {
                /* proceed with force reload from live APIs */
            }
        }
        await this.loadCurrent(true);
    }

    private renderLtpi(): void {
        const ticker = this.currentTicker;
        const bars = this.barsCache.get(ticker) ?? [];
        const q = this.quoteCache.get(ticker);
        const { risk, quality, ai } = this.computeTickerQuant();
        const indBundle = this.computeTickerValuationIndicators(ticker);
        const spotPriceLtpi = this.resolveSpotPrice(ticker);
        const valModel = computeValuationModel(bars, {
            ticker,
            currentPrice: spotPriceLtpi > 0 ? spotPriceLtpi : undefined,
            aiIntrinsicRange: ai?.intrinsicValueRange,
            aiFairMid: ai?.fairValueMid,
            indicatorFairValue: indBundle.compositeFairValue,
        });

        const fred = this.macroCache?.fred ?? [];
        const fredItem = (id: string) => fred.find((f) => f.id === id);
        const yieldCurve = this.macroCache?.yieldCurve?.yields;
        const y10 = this.latestTreasury10yPct();
        const y2 = yieldCurve?.find((y) => /2\s*y/i.test(y.tenor))?.rate ?? fredItem('DGS2')?.value;
        const spread10y2y = fredItem('T10Y2Y')?.value ?? (y10 != null && y2 != null ? y10 - y2 : null);
        const spread10y3m = fredItem('T10Y3M')?.value ?? null;
        const spreadChg = fredItem('T10Y2Y')?.change ?? fredItem('T10Y3M')?.change ?? null;
        const fedFunds = fredItem('FEDFUNDS')?.value ?? null;
        const vixLevel = fredItem('VIXCLS')?.value ?? null;
        const hyOas = fredItem('BAMLH0A0HYM2');
        const indpro = fredItem('INDPRO');
        const m2 = fredItem('M2SL');
        const m2YoyChangePct =
            m2 && m2.value > 0 && Number.isFinite(m2.change) && m2.change !== 0
                ? (m2.change / Math.max(1, m2.value - m2.change)) * 1200
                : null;
        const fundInputs = this.extractTickerFundamentalInputs(ticker);
        const peRaw = fundInputs.peRatio ?? parseFloat(String(q?.peRatio ?? '').replace(/[^0-9.-]/g, ''));

        // Structural sector breadth (avoid noisy single-day equity ticks whipping LTPI)
        const secList = this.screenerCache?.sectors ?? [];
        const breadthPct =
            secList.length >= 5
                ? (secList.filter((s) => (s.changePct ?? 0) >= 0).length / secList.length) * 100
                : null;
        const finEntry = this.finCache.get(ticker);
        const finLatest = finEntry?.annual?.[0] ?? finEntry?.quarterly?.[0];
        const finPrior = finEntry?.annual?.[1] ?? finEntry?.quarterly?.[1];
        const revGrowthPct =
            finLatest?.revenue != null && finPrior?.revenue != null && finPrior.revenue > 0
                ? ((finLatest.revenue - finPrior.revenue) / finPrior.revenue) * 100
                : null;
        const operatingMarginPct =
            finLatest?.operatingIncome != null && finLatest?.revenue != null && finLatest.revenue > 0
                ? (finLatest.operatingIncome / finLatest.revenue) * 100
                : null;
        const spotPrice = q?.price ?? (bars.length > 0 ? bars[bars.length - 1]!.close : 0);
        const dcfResult =
            spotPrice > 0
                ? computeDcfAnalysis({
                      ticker,
                      currentPrice: spotPrice,
                      freeCashFlow: finLatest?.freeCashFlow,
                      shares: finLatest?.shares,
                      marketCap: parseMarketCapString(q?.marketCap),
                      netDebt:
                          finLatest?.totalDebt != null && finLatest?.cash != null
                              ? finLatest.totalDebt - finLatest.cash
                              : finLatest?.totalDebt,
                      revGrowthPct,
                      analystGrowthPct: fundInputs.analystGrowthPct,
                      epsCagr3yPct: fundInputs.epsCagr3yPct,
                      ai,
                  })
                : null;
        const bundleObj = this.bundleCache.get(ticker) as {
            earningsSurprise?: { earningsSurpriseTable?: { rows?: Array<{ percentageSurprise?: string }> } };
            shortInterest?: { shortInterestTable?: { rows?: Array<Record<string, unknown>> } };
        } | undefined;
        const surpRaw = parseFloat(String(bundleObj?.earningsSurprise?.earningsSurpriseTable?.rows?.[0]?.percentageSurprise ?? '').replace(/[^0-9.-]/g, ''));
        const shortRaw = parseFloat(String(bundleObj?.shortInterest?.shortInterestTable?.rows?.[0]?.shortPercentOfFloat ?? '').replace(/[^0-9.-]/g, ''));
        const capeParsed = parseFloat(String(indBundle.byId.cape.valueDisplay).replace(/[^0-9.-]/g, ''));
        const erpUnified = computeEquityRiskPremiumPct({
            peRatio: Number.isFinite(peRaw) && peRaw > 0 ? peRaw : null,
            fcfYieldPct: quality.fcfYieldPct ?? ai?.fcfYieldPct ?? null,
            capeRatio: Number.isFinite(capeParsed) && capeParsed > 0 ? capeParsed : null,
            treasury10yPct: y10,
        });

        let customSlots: CustomTechnicalSlot[] = readCustomTechnicalSlots(ticker);
        const buildDashboard = (): LtpiDashboardResult =>
            computeLtpiDashboard({
                ticker,
                bars,
                valuation: valModel,
                risk,
                quality,
                ai,
                peRatio: Number.isFinite(peRaw) && peRaw > 0 ? peRaw : null,
                yieldSpread10y2y: spread10y2y,
                yieldSpread10y3m: spread10y3m,
                yieldSpreadChange: spreadChg,
                fedFundsPct: fedFunds,
                hyOasPct: hyOas?.value ?? null,
                hyOasChange: hyOas?.change ?? null,
                indproChange: indpro?.change ?? null,
                m2YoyChangePct,
                vixLevel,
                marketBreadthPct: breadthPct,
                earningsSurprisePct: Number.isFinite(surpRaw) ? surpRaw : null,
                shortInterestPct: Number.isFinite(shortRaw) ? shortRaw : null,
                equityRiskPremiumPct: erpUnified,
                treasury10yPct: y10,
                capeRatio: Number.isFinite(capeParsed) && capeParsed > 0 ? capeParsed : null,
                dcfMarginOfSafetyPct: dcfResult?.marginOfSafetyPct ?? null,
                revGrowthPct,
                operatingMarginPct,
                includeFlowsOverlay: this.includeFlowsOverlay,
                customSlots,
                pointInTimeFilings: fundInputs.pointInTimeFilings,
            });

        const topBar = this.doc.createElement('div');
        topBar.className = 'vela-mr-ltpi-topbar';
        const topTitle = this.doc.createElement('div');
        topTitle.className = 'vela-mr-section-title';
        topTitle.textContent = `Investor LTPI — Long Term Probability Indicator (${ticker})`;

        const rightControls = this.doc.createElement('div');
        rightControls.className = 'vela-mr-zoom-group';

        const flowsBtn = this.doc.createElement('button');
        flowsBtn.type = 'button';
        flowsBtn.className = 'vela-mr-val-pill vela-mr-flows-toggle';
        flowsBtn.dataset.active = this.includeFlowsOverlay ? '1' : '0';
        flowsBtn.textContent = this.includeFlowsOverlay ? 'Flows & Sentiment: ON' : '+ Flows Overlay';

        const reloadLiveBtn = this.doc.createElement('button');
        reloadLiveBtn.type = 'button';
        reloadLiveBtn.className = 'vela-mr-btn vela-mr-ltpi-reload';
        reloadLiveBtn.appendChild(iconEl('mr-reload', this.doc));
        const reloadTxt = this.doc.createElement('span');
        reloadTxt.textContent = 'Reload Real-Time LTPI & Gemini Signals';
        reloadLiveBtn.appendChild(reloadTxt);
        reloadLiveBtn.addEventListener('click', () => {
            reloadLiveBtn.disabled = true;
            reloadTxt.textContent = 'Reloading Signals…';
            void this.refreshLtpiRealtime();
        });
        rightControls.append(flowsBtn, reloadLiveBtn, this.makeFullscreenBtn());
        topBar.append(topTitle, rightControls);
        this.bodyEl.appendChild(topBar);

        const dynamicMount = this.doc.createElement('div');
        dynamicMount.style.cssText = 'display:flex;flex-direction:column;gap:12px;';
        this.bodyEl.appendChild(dynamicMount);

        let cachedSvgWrap: HTMLElement | null = null;
        let cachedZoomSig = '';

        const renderDynamic = () => {
            dynamicMount.replaceChildren();
            const dash = buildDashboard();

            const kpiRow = this.doc.createElement('div');
            kpiRow.className = 'vela-mr-grid';
            const customSeg = dash.segments.find((s) => s.id === 'custom');
            const summaryCards: Array<[string, string, 'up' | 'down' | null]> = [
                ['LTPI Signal [-1..+1]', `${dash.ltpiScore >= 0 ? '+' : ''}${dash.ltpiScore.toFixed(2)}`, dash.ltpiScore >= 0.15 ? 'up' : dash.ltpiScore <= -0.15 ? 'down' : null],
                ['Market Regime', dash.regime, dash.ltpiScore >= 0.15 ? 'up' : dash.ltpiScore <= -0.15 ? 'down' : null],
                ['Weighted Composite Z', `${dash.aggregateZ >= 0 ? '+' : ''}${dash.aggregateZ.toFixed(2)}σ`, dirOf(dash.aggregateZ, 0)],
                ['VAM (Vol-Adj Mom)', `${dash.vamZ >= 0 ? '+' : ''}${dash.vamZ.toFixed(2)}σ`, dirOf(dash.vamZ, 0)],
                ['Uptrend Prob.', `${dash.uptrendProbPct.toFixed(1)}%`, dirOf(dash.uptrendProbPct, 50)],
                ...dash.segments
                    .filter((s) => s.id !== 'custom')
                    .map((s): [string, string, 'up' | 'down' | null] => [
                        `${s.label} Z`,
                        `${s.zScore >= 0 ? '+' : ''}${s.zScore.toFixed(2)}σ`,
                        dirOf(s.zScore, 0),
                    ]),
                ['Custom Tech Z', customSeg ? `${customSeg.zScore >= 0 ? '+' : ''}${customSeg.zScore.toFixed(2)}σ` : '—', customSeg ? dirOf(customSeg.zScore, 0) : null],
            ];
            for (const [k, v, d] of summaryCards) {
                kpiRow.appendChild(this.makeStatCard(k, v, d));
            }
            dynamicMount.appendChild(kpiRow);

            // Side-by-side layout: Left = Gauge + Quant Cloud, Right = 3Y Backtested Z-Score Overlay Chart
            const mainGrid = this.doc.createElement('div');
            mainGrid.className = 'vela-mr-ltpi-grid';

            const leftCard = this.doc.createElement('div');
            leftCard.className = 'vela-mr-ltpi-card';
            const gHdr = this.doc.createElement('div');
            gHdr.className = 'vela-mr-section-title';
            gHdr.textContent = 'LTPI Probability Gauge (-1 to +1)';
            leftCard.appendChild(gHdr);
            leftCard.appendChild(this.buildLtpiGaugeSvg(dash));

            if (dash.macroVetoActive) {
                const veto = this.doc.createElement('div');
                veto.className = 'vela-mr-veto-badge';
                veto.textContent = 'MACRO VETO ACTIVE: Curve/Credit Stress Sizing Cut (×0.65)';
                leftCard.appendChild(veto);
            }

            // Quant Cloud panel inside Left Column
            const cloudWrap = this.doc.createElement('div');
            cloudWrap.className = 'vela-mr-cloud-wrap';
            const cHdr = this.doc.createElement('span');
            cHdr.className = 'vela-mr-card-k';
            cHdr.textContent = 'Wall-Street Quant Cloud & 6-Segment Matrix';
            const chips = this.doc.createElement('div');
            chips.className = 'vela-mr-cloud-pills';
            for (const f of dash.quantCloud) {
                const ch = this.doc.createElement('span');
                ch.className = 'vela-mr-cloud-chip';
                ch.dataset.bias = f.bias;
                ch.textContent = `${f.name} ${f.scorePct}%`;
                chips.appendChild(ch);
            }
            const barsBox = this.doc.createElement('div');
            barsBox.className = 'vela-mr-z-bars';
            for (const seg of dash.segments) {
                const row = this.doc.createElement('div');
                row.className = 'vela-mr-z-row';
                const lbl = this.doc.createElement('span');
                lbl.textContent = seg.label;
                const track = this.doc.createElement('div');
                track.className = 'vela-mr-z-track';
                const fill = this.doc.createElement('div');
                fill.className = 'vela-mr-z-fill';
                const normPct = Math.min(50, (Math.abs(seg.zScore) / 3) * 50);
                if (seg.zScore >= 0) {
                    fill.dataset.dir = 'up';
                    fill.style.insetInlineStart = '50%';
                    fill.style.width = `${normPct.toFixed(1)}%`;
                } else {
                    fill.dataset.dir = 'down';
                    fill.style.insetInlineStart = `${(50 - normPct).toFixed(1)}%`;
                    fill.style.width = `${normPct.toFixed(1)}%`;
                }
                track.appendChild(fill);
                const val = this.doc.createElement('span');
                val.className = 'vela-mr-dir';
                val.dataset.dir = seg.zScore >= 0 ? 'up' : 'down';
                val.textContent = `${seg.zScore >= 0 ? '+' : ''}${seg.zScore.toFixed(2)}`;
                row.append(lbl, track, val);
                barsBox.appendChild(row);
            }
            cloudWrap.append(cHdr, chips, barsBox);
            leftCard.appendChild(cloudWrap);

            // Right Card: Backtested 10Y Price + Composite Z-Score / Risk Overlay
            const rightCard = this.doc.createElement('div');
            rightCard.className = 'vela-mr-ltpi-card';
            const btHdrRow = this.doc.createElement('div');
            btHdrRow.className = 'vela-mr-val-toolbar';
            const btHdr = this.doc.createElement('div');
            btHdr.className = 'vela-mr-section-title';
            btHdr.textContent = `10Y Backtested Price vs LTPI Z-Score Risk Overlay (${ticker})`;
            const btZoomGroup = this.doc.createElement('div');
            btZoomGroup.className = 'vela-mr-zoom-group';
            const btMount = this.doc.createElement('div');

            const applyBtZoom = (nextStart: number, nextEnd: number) => {
                const minSpan = Math.min(0.05, 15 / Math.max(100, dash.backtestPoints.length));
                const span = Math.max(minSpan, Math.min(1, nextEnd - nextStart));
                const s = Math.max(0, Math.min(1 - span, nextStart));
                this.ltpiZoom = { start: s, end: Math.min(1, s + span) };
                cachedZoomSig = '';
                cachedSvgWrap = this.buildLtpiBacktestSvg(dash, applyBtZoom);
                cachedZoomSig = `${this.ltpiZoom.start}:${this.ltpiZoom.end}:${dash.backtestPoints.length}`;
                btMount.replaceChildren(cachedSvgWrap);
            };

            const nPts = Math.max(252, dash.backtestPoints.length);
            const btZoomBtns: Array<[string, string, () => void]> = [
                ['zoom-in', '+ Zoom', () => {
                    const span = this.ltpiZoom.end - this.ltpiZoom.start;
                    const mid = (this.ltpiZoom.start + this.ltpiZoom.end) / 2;
                    const ns = Math.max(0.06, span * 0.65);
                    applyBtZoom(this.ltpiZoom.end === 1 ? 1 - ns : mid - ns / 2, this.ltpiZoom.end === 1 ? 1 : mid + ns / 2);
                }],
                ['zoom-out', '− Out', () => {
                    const span = this.ltpiZoom.end - this.ltpiZoom.start;
                    const mid = (this.ltpiZoom.start + this.ltpiZoom.end) / 2;
                    const ns = Math.min(1, span / 0.65);
                    applyBtZoom(mid - ns / 2, mid + ns / 2);
                }],
                ['3m', '3M', () => applyBtZoom(Math.max(0, 1 - 63 / nPts), 1)],
                ['6m', '6M', () => applyBtZoom(Math.max(0, 1 - 126 / nPts), 1)],
                ['1y', '1Y', () => applyBtZoom(Math.max(0, 1 - 252 / nPts), 1)],
                ['3y', '3Y', () => applyBtZoom(Math.max(0, 1 - 756 / nPts), 1)],
                ['5y', '5Y', () => applyBtZoom(Math.max(0, 1 - 1260 / nPts), 1)],
                ['10y', '10Y', () => applyBtZoom(0, 1)],
            ];
            for (const [act, label, handler] of btZoomBtns) {
                const b = this.doc.createElement('button');
                b.type = 'button';
                b.className = 'vela-mr-val-pill';
                b.dataset.ltpiZoom = act;
                b.textContent = label;
                b.addEventListener('click', handler);
                btZoomGroup.appendChild(b);
            }
            btHdrRow.append(btHdr, btZoomGroup);
            rightCard.appendChild(btHdrRow);

            if (dash.backtestPoints.length > 0) {
                const zoomSig = `${this.ltpiZoom.start}:${this.ltpiZoom.end}:${dash.backtestPoints.length}`;
                if (!cachedSvgWrap || cachedZoomSig !== zoomSig) {
                    cachedSvgWrap = this.buildLtpiBacktestSvg(dash, applyBtZoom);
                    cachedZoomSig = zoomSig;
                }
                btMount.appendChild(cachedSvgWrap);
                rightCard.appendChild(btMount);

                const st = dash.backtestStats;
                const latestPt = dash.backtestPoints[dash.backtestPoints.length - 1]!;
                const btStatsGrid = this.doc.createElement('div');
                btStatsGrid.className = 'vela-mr-grid';
                btStatsGrid.append(
                    this.makeStatCard('Spot Risk Level', `${latestPt.riskPct.toFixed(1)}% (${latestPt.zone.toUpperCase()})`, latestPt.riskPct <= 45 ? 'up' : latestPt.riskPct >= 70 ? 'down' : null),
                    this.makeStatCard('Buy-Zone Days (10Y)', `${st.buyZoneDays} / ${st.observations}d`, null),
                    this.makeStatCard('Buy-Zone Avg 20D Ret', fmtPct(st.avgFwd20dInBuyPct), dirOf(st.avgFwd20dInBuyPct, 0)),
                    this.makeStatCard('Buy-Zone Win Rate', st.buyZoneWinRatePct != null ? `${st.buyZoneWinRatePct.toFixed(0)}%` : '—', dirOf(st.buyZoneWinRatePct, 50)),
                    this.makeStatCard('Sell-Zone Avg 20D Ret', fmtPct(st.avgFwd20dInSellPct), dirOf(st.avgFwd20dInSellPct, 0)),
                );
                rightCard.appendChild(btStatsGrid);
            } else {
                const emptyNote = this.doc.createElement('div');
                emptyNote.className = 'vela-mr-status';
                emptyNote.textContent = `Need at least 15 daily bars for ${ticker} to render 10Y backtested Z-score overlay.`;
                rightCard.appendChild(emptyNote);
            }

            mainGrid.append(leftCard, rightCard);
            dynamicMount.appendChild(mainGrid);

            const segHdr = this.doc.createElement('div');
            segHdr.className = 'vela-mr-section-title';
            segHdr.textContent = '6-Segment Trend-Catching Framework & Gemini AI Thesis';
            dynamicMount.appendChild(segHdr);

            const thesisNote = this.doc.createElement('div');
            thesisNote.className = 'vela-mr-status';
            thesisNote.textContent = dash.aiThesis;
            dynamicMount.appendChild(thesisNote);

            dynamicMount.appendChild(
                this.makeTable(
                    ['Segment', 'Role / Weight', 'Z-Score', 'Signal', 'Active Indicators & Drivers'],
                    [
                        ...dash.segments.map((s) => [
                            s.label,
                            s.role,
                            `${s.zScore >= 0 ? '+' : ''}${s.zScore.toFixed(2)}σ`,
                            s.signal,
                            s.drivers.length > 0 ? s.drivers.join(' · ') : 'Baseline neutral',
                        ]),
                        [
                            'Weighted Composite Total',
                            `100%${dash.macroVetoActive ? ' (×0.65 Macro Veto)' : ''}`,
                            `${dash.aggregateZ >= 0 ? '+' : ''}${dash.aggregateZ.toFixed(2)}σ`,
                            dash.regime,
                            `LTPI Signal = tanh(${dash.aggregateZ >= 0 ? '+' : ''}${dash.aggregateZ.toFixed(2)} / 1.25) = ${dash.ltpiScore >= 0 ? '+' : ''}${dash.ltpiScore.toFixed(2)}`,
                        ],
                    ],
                ),
            );

            if (dash.backtestPoints.length > 0) {
                const oosHdr = this.doc.createElement('div');
                oosHdr.className = 'vela-mr-section-title';
                oosHdr.textContent = `Out-of-Sample Forward Returns by LTPI Cycle Zone (3M / 6M / 12M · Warmup ${dash.backtestStats.forwardReport.warmupBarsExcluded}d Excluded)`;
                dynamicMount.appendChild(oosHdr);
                dynamicMount.appendChild(
                    this.makeForwardReturnTable(dash.backtestStats.forwardReport, {
                        buy: '0–25% Buy (Green)',
                        accumulate: '25–50% Accumulate',
                        trim: '50–75% Trim',
                        sell: '75–100% Sell (Red)',
                    }),
                );
            }
        };

        flowsBtn.addEventListener('click', () => {
            this.includeFlowsOverlay = !this.includeFlowsOverlay;
            flowsBtn.dataset.active = this.includeFlowsOverlay ? '1' : '0';
            flowsBtn.textContent = this.includeFlowsOverlay ? 'Flows & Sentiment: ON' : '+ Flows Overlay';
            renderDynamic();
        });

        // 3 Manual Custom Technical Indicator Z-score slots rendered once so typing stays focused while live-updating dynamicMount
        renderDynamic();

        const customHdr = this.doc.createElement('div');
        customHdr.className = 'vela-mr-section-title';
        customHdr.textContent = 'Custom Technical Indicators (Manual Z-Score Inputs · -3.00 to +3.00)';
        this.bodyEl.appendChild(customHdr);

        const customGrid = this.doc.createElement('div');
        customGrid.className = 'vela-mr-custom-grid';
        customSlots.forEach((slot, idx) => {
            const box = this.doc.createElement('div');
            box.className = 'vela-mr-custom-slot';
            const row = this.doc.createElement('div');
            row.className = 'vela-mr-custom-row';

            const chk = this.doc.createElement('input');
            chk.type = 'checkbox';
            chk.checked = slot.enabled;
            chk.setAttribute('aria-label', `Enable ${slot.name}`);

            const nameInp = this.doc.createElement('input');
            nameInp.type = 'text';
            nameInp.className = 'vela-mr-custom-name';
            nameInp.value = slot.name;
            nameInp.placeholder = `Indicator #${idx + 1} name`;

            const zInp = this.doc.createElement('input');
            zInp.type = 'number';
            zInp.step = '0.05';
            zInp.min = '-3';
            zInp.max = '3';
            zInp.placeholder = 'Z-score';
            zInp.className = 'vela-mr-custom-z';
            zInp.value = slot.zScore != null ? String(slot.zScore) : '';

            const syncSlots = () => {
                const rawZ = zInp.value.trim();
                const parsed = rawZ ? Number(rawZ) : NaN;
                const validZ = Number.isFinite(parsed) ? Math.max(-3, Math.min(3, parsed)) : null;
                customSlots = customSlots.map((s, i) =>
                    i === idx
                        ? {
                              ...s,
                              name: nameInp.value.trim() || `Custom Indicator ${idx + 1}`,
                              zScore: validZ,
                              enabled: chk.checked && validZ != null,
                          }
                        : s,
                );
                writeCustomTechnicalSlots(ticker, customSlots);
                renderDynamic();
            };

            zInp.addEventListener('input', () => {
                if (zInp.value.trim() && !chk.checked) chk.checked = true;
                syncSlots();
            });
            nameInp.addEventListener('input', syncSlots);
            chk.addEventListener('change', syncSlots);

            row.append(chk, nameInp, zInp);
            box.appendChild(row);
            customGrid.appendChild(box);
        });
        this.bodyEl.appendChild(customGrid);
    }

    private buildLtpiGaugeSvg(dash: LtpiDashboardResult): SVGElement {
        return this.buildProbabilityGaugeSvg(
            dash.ltpiScore,
            dash.aggregateZ,
            dash.regime,
            '-1.0 SELL',
            '+1.0 BUY',
            `LTPI gauge ${dash.ltpiScore.toFixed(2)}`,
        );
    }

    private buildProbabilityGaugeSvg(
        score: number,
        aggregateZ: number,
        regime: string,
        negLabel: string,
        posLabel: string,
        ariaLabel: string,
    ): SVGElement {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = this.doc.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'vela-mr-gauge-svg');
        svg.setAttribute('viewBox', '0 0 260 155');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', ariaLabel);

        const cx = 130;
        const cy = 122;
        const r = 92;

        const angleForScore = (s: number): number => Math.PI - ((s + 1) / 2) * Math.PI;
        const arcPath = (fromScore: number, toScore: number): string => {
            const a1 = angleForScore(fromScore);
            const a2 = angleForScore(toScore);
            const x1 = cx + r * Math.cos(a1);
            const y1 = cy - r * Math.sin(a1);
            const x2 = cx + r * Math.cos(a2);
            const y2 = cy - r * Math.sin(a2);
            return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        };

        const zones: Array<[string, number, number]> = [
            ['sell', -1.0, -0.35],
            ['neutral', -0.35, 0.35],
            ['buy', 0.35, 1.0],
        ];
        for (const [zone, a, b] of zones) {
            const arc = this.doc.createElementNS(NS, 'path');
            arc.setAttribute('class', 'vela-mr-gauge-arc');
            arc.dataset.zone = zone;
            arc.setAttribute('d', arcPath(a, b));
            svg.appendChild(arc);
        }

        const theta = angleForScore(score);
        const nx = cx + (r - 12) * Math.cos(theta);
        const ny = cy - (r - 12) * Math.sin(theta);
        const needle = this.doc.createElementNS(NS, 'line');
        needle.setAttribute('class', 'vela-mr-gauge-needle');
        needle.setAttribute('x1', String(cx));
        needle.setAttribute('y1', String(cy));
        needle.setAttribute('x2', nx.toFixed(1));
        needle.setAttribute('y2', ny.toFixed(1));
        svg.appendChild(needle);

        const pivot = this.doc.createElementNS(NS, 'circle');
        pivot.setAttribute('class', 'vela-mr-gauge-pivot');
        pivot.setAttribute('cx', String(cx));
        pivot.setAttribute('cy', String(cy));
        pivot.setAttribute('r', '5');
        svg.appendChild(pivot);

        const ticks: Array<[string, number, number]> = [
            [negLabel, 14, 138],
            ['0.0', 122, 22],
            [posLabel, 200, 138],
        ];
        for (const [txt, tx, ty] of ticks) {
            const tEl = this.doc.createElementNS(NS, 'text');
            tEl.setAttribute('class', 'vela-mr-val-axis-txt');
            tEl.setAttribute('x', String(tx));
            tEl.setAttribute('y', String(ty));
            tEl.textContent = txt;
            svg.appendChild(tEl);
        }

        const valTxt = this.doc.createElementNS(NS, 'text');
        valTxt.setAttribute('class', 'vela-mr-gauge-val');
        valTxt.setAttribute('text-anchor', 'middle');
        valTxt.setAttribute('x', String(cx));
        valTxt.setAttribute('y', '104');
        valTxt.textContent = `${score >= 0 ? '+' : ''}${score.toFixed(2)}`;
        svg.appendChild(valTxt);

        const subTxt = this.doc.createElementNS(NS, 'text');
        subTxt.setAttribute('class', 'vela-mr-gauge-sub');
        subTxt.setAttribute('text-anchor', 'middle');
        subTxt.setAttribute('x', String(cx));
        subTxt.setAttribute('y', '147');
        subTxt.textContent = `${regime.toUpperCase()} · Z=${aggregateZ >= 0 ? '+' : ''}${aggregateZ.toFixed(2)}`;
        svg.appendChild(subTxt);

        return svg;
    }

    private buildLtpiBacktestSvg(
        dash: LtpiDashboardResult,
        onZoom?: (start: number, end: number) => void,
    ): HTMLElement {
        const NS = 'http://www.w3.org/2000/svg';
        const wrap = this.doc.createElement('div');
        wrap.className = 'vela-mr-val-wrap';

        const legend = this.doc.createElement('div');
        legend.className = 'vela-mr-val-legend';
        const items: Array<[string, string]> = [
            ['low', '0–25% Buy Zone (Green)'],
            ['fair', '25–75% Accumulate / Trim'],
            ['high', '75–100% Sell Zone (Red)'],
            ['ai', 'Stock Price (Log Scale White · Drag to Zoom Period)'],
        ];
        for (const [kind, txt] of items) {
            const it = this.doc.createElement('span');
            it.className = 'vela-mr-val-legend-item';
            const sw = this.doc.createElement('span');
            sw.className = 'vela-mr-val-swatch';
            sw.dataset.kind = kind;
            const lb = this.doc.createElement('span');
            lb.textContent = txt;
            it.append(sw, lb);
            legend.appendChild(it);
        }
        wrap.appendChild(legend);

        const W = 720;
        const H = 265;
        const padL = 48;
        const padR = 38;
        const padT = 12;
        const brushH = 28;
        const gapBrush = 22;
        const plotH = H - padT - brushH - gapBrush;
        const plotW = W - padL - padR;

        const all = dash.backtestPoints;
        const sIdx = Math.max(0, Math.min(all.length - 5, Math.floor(this.ltpiZoom.start * (all.length - 1))));
        const eIdx = Math.max(sIdx + 4, Math.min(all.length - 1, Math.ceil(this.ltpiZoom.end * (all.length - 1))));
        const pts = all.slice(sIdx, eIdx + 1);

        const fmtIso = (ts: number) => new Date(ts < 1e12 ? ts * 1000 : ts).toISOString().slice(0, 10);
        const latestPt = pts[pts.length - 1];
        const hudEl = this.doc.createElement('div');
        hudEl.className = 'vela-mr-xhair-hud';
        if (pts.length > 0 && latestPt) {
            hudEl.textContent = `${fmtIso(pts[0]!.time)} → ${fmtIso(latestPt.time)} (${pts.length}d) · Spot $${latestPt.price.toFixed(2)} · Cycle Risk Z ${latestPt.riskZ >= 0 ? '+' : ''}${latestPt.riskZ.toFixed(2)}σ · Risk ${latestPt.riskPct.toFixed(1)}% · LTPI ${dash.ltpiScore >= 0 ? '+' : ''}${dash.ltpiScore.toFixed(2)}`;
        }
        wrap.appendChild(hudEl);

        let minP = Infinity;
        let maxP = -Infinity;
        for (const p of pts) {
            if (p.price < minP) minP = p.price;
            if (p.price > maxP) maxP = p.price;
        }
        const minLog = Math.log(Math.max(0.01, minP * 0.96));
        const maxLog = Math.log(Math.max(0.02, maxP * 1.04));

        const xAt = (i: number) => padL + (pts.length > 1 ? (i / (pts.length - 1)) * plotW : plotW / 2);
        const yPrice = (price: number) => padT + plotH - ((Math.log(Math.max(0.01, price)) - minLog) / Math.max(1e-6, maxLog - minLog)) * plotH;
        const yRisk = (riskPct: number) => padT + plotH - (riskPct / 100) * plotH;

        const svg = this.doc.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'vela-mr-sdca-svg');
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `${dash.ticker} LTPI 10Y backtested Z-score overlay`);

        // Background horizontal risk bands matching 75-100 Sell, 50-75 Trim, 25-50 Accumulate, 0-25 Buy
        const bands: Array<[string, number, number]> = [
            ['sell', 75, 100],
            ['trim', 50, 75],
            ['accumulate', 25, 50],
            ['buy', 0, 25],
        ];
        for (const [z, lo, hi] of bands) {
            const rect = this.doc.createElementNS(NS, 'rect');
            rect.setAttribute('class', 'vela-mr-sdca-zone');
            rect.dataset.zone = z;
            rect.setAttribute('x', String(padL));
            rect.setAttribute('y', yRisk(hi).toFixed(1));
            rect.setAttribute('width', String(plotW));
            rect.setAttribute('height', Math.max(1, yRisk(lo) - yRisk(hi)).toFixed(1));
            svg.appendChild(rect);
        }

        // Right Y-axis risk labels (100%, 75%, 50%, 25%, 0%) + Left Y-axis price labels
        for (const pct of [0, 25, 50, 75, 100]) {
            const y = yRisk(pct);
            const gLine = this.doc.createElementNS(NS, 'line');
            gLine.setAttribute('class', 'vela-mr-val-grid-line');
            gLine.setAttribute('x1', String(padL));
            gLine.setAttribute('x2', String(W - padR));
            gLine.setAttribute('y1', y.toFixed(1));
            gLine.setAttribute('y2', y.toFixed(1));
            svg.appendChild(gLine);

            const rLbl = this.doc.createElementNS(NS, 'text');
            rLbl.setAttribute('class', 'vela-mr-val-axis-txt');
            rLbl.setAttribute('x', String(W - padR + 4));
            rLbl.setAttribute('y', (y + 3).toFixed(1));
            rLbl.textContent = `${pct}%`;
            svg.appendChild(rLbl);

            const pVal = Math.exp(minLog + (pct / 100) * (maxLog - minLog));
            const lLbl = this.doc.createElementNS(NS, 'text');
            lLbl.setAttribute('class', 'vela-mr-val-axis-txt');
            lLbl.setAttribute('x', '4');
            lLbl.setAttribute('y', (y + 3).toFixed(1));
            lLbl.textContent = pVal >= 1000 ? `$${(pVal / 1000).toFixed(1)}k` : `$${pVal.toFixed(0)}`;
            svg.appendChild(lLbl);
        }

        // White stock price line overlay (3Y)
        const pricePoly = this.doc.createElementNS(NS, 'polyline');
        pricePoly.setAttribute('class', 'vela-mr-sdca-price');
        pricePoly.setAttribute('points', pts.map((p, i) => `${xAt(i).toFixed(1)},${yPrice(p.price).toFixed(1)}`).join(' '));
        svg.appendChild(pricePoly);

        // Multi-zone colored Composite Z-Score / Risk line chart over the stock (batched into DocumentFragment)
        const segFrag = this.doc.createDocumentFragment();
        for (let i = 1; i < pts.length; i += 1) {
            const p0 = pts[i - 1]!;
            const p1 = pts[i]!;
            const seg = this.doc.createElementNS(NS, 'line');
            seg.setAttribute('class', 'vela-mr-sdca-seg');
            seg.dataset.zone = p1.zone;
            seg.setAttribute('x1', xAt(i - 1).toFixed(1));
            seg.setAttribute('y1', yRisk(p0.riskPct).toFixed(1));
            seg.setAttribute('x2', xAt(i).toFixed(1));
            seg.setAttribute('y2', yRisk(p1.riskPct).toFixed(1));
            segFrag.appendChild(seg);
        }
        svg.appendChild(segFrag);

        // Date ticks
        for (const idx of [0, Math.floor((pts.length - 1) / 2), pts.length - 1]) {
            const pt = pts[idx];
            if (!pt) continue;
            const dTxt = this.doc.createElementNS(NS, 'text');
            dTxt.setAttribute('class', 'vela-mr-val-axis-txt');
            const x = xAt(idx);
            dTxt.setAttribute('x', idx === pts.length - 1 ? (x - 56).toFixed(1) : idx === 0 ? x.toFixed(1) : (x - 28).toFixed(1));
            dTxt.setAttribute('y', String(padT + plotH + 13));
            dTxt.textContent = fmtIso(pt.time);
            svg.appendChild(dTxt);
        }

        // Miniature overview strip + zoom window indicator at bottom (matching Composite Risk bottom bar)
        const brushTop = H - brushH;
        const bBg = this.doc.createElementNS(NS, 'rect');
        bBg.setAttribute('class', 'vela-mr-sdca-brush-bg');
        bBg.setAttribute('x', String(padL));
        bBg.setAttribute('y', String(brushTop));
        bBg.setAttribute('width', String(plotW));
        bBg.setAttribute('height', String(brushH - 2));
        svg.appendChild(bBg);

        if (all.length > 1) {
            const bPoly = this.doc.createElementNS(NS, 'polyline');
            bPoly.setAttribute('class', 'vela-mr-sdca-price');
            bPoly.setAttribute(
                'points',
                all
                    .map((p, i) => {
                        const bx = padL + (i / (all.length - 1)) * plotW;
                        const by = brushTop + brushH - 4 - (p.riskPct / 100) * (brushH - 8);
                        return `${bx.toFixed(1)},${by.toFixed(1)}`;
                    })
                    .join(' '),
            );
            svg.appendChild(bPoly);

            const bWin = this.doc.createElementNS(NS, 'rect');
            bWin.setAttribute('class', 'vela-mr-sdca-brush-win');
            bWin.setAttribute('x', (padL + this.ltpiZoom.start * plotW).toFixed(1));
            bWin.setAttribute('y', String(brushTop));
            bWin.setAttribute('width', Math.max(8, (this.ltpiZoom.end - this.ltpiZoom.start) * plotW).toFixed(1));
            bWin.setAttribute('height', String(brushH - 2));
            svg.appendChild(bWin);
        }

        // Fast zero-lag hover crosshair + drag-to-select period zoom overlay
        const selRect = this.doc.createElementNS(NS, 'rect');
        selRect.setAttribute('class', 'vela-mr-zoom-sel');
        selRect.setAttribute('y', String(padT));
        selRect.setAttribute('height', String(plotH));
        selRect.style.display = 'none';

        const xLine = this.doc.createElementNS(NS, 'line');
        xLine.setAttribute('class', 'vela-mr-xhair-line');
        xLine.setAttribute('y1', String(padT));
        xLine.setAttribute('y2', String(padT + plotH));
        xLine.style.display = 'none';

        const xDotP = this.doc.createElementNS(NS, 'circle');
        xDotP.setAttribute('class', 'vela-mr-xhair-dot');
        xDotP.setAttribute('r', '3.5');
        xDotP.style.display = 'none';

        const xDotR = this.doc.createElementNS(NS, 'circle');
        xDotR.setAttribute('class', 'vela-mr-xhair-dot');
        xDotR.setAttribute('r', '3.5');
        xDotR.style.display = 'none';

        svg.append(selRect, xLine, xDotP, xDotR);

        const toSvgXY = (ev: MouseEvent) => {
            const rect = svg.getBoundingClientRect();
            const w = rect.width > 0 ? rect.width : W;
            const h = rect.height > 0 ? rect.height : H;
            const sx = rect.width > 0 ? ((ev.clientX - rect.left) / w) * W : ev.clientX;
            const sy = rect.height > 0 ? ((ev.clientY - rect.top) / h) * H : ev.clientY;
            return { sx, sy };
        };

        let dragStartX: number | null = null;
        let brushDrag = false;
        const currentSpan = this.ltpiZoom.end - this.ltpiZoom.start;

        if (onZoom) {
            svg.addEventListener(
                'wheel',
                (ev) => {
                    ev.preventDefault();
                    const { sx } = toSvgXY(ev);
                    const cursorFrac = Math.max(0, Math.min(1, (sx - padL) / plotW));
                    const span = this.ltpiZoom.end - this.ltpiZoom.start;
                    const nextSpan = Math.max(0.05, Math.min(1, span * (ev.deltaY > 0 ? 1.25 : 0.78)));
                    const pivot = this.ltpiZoom.start + cursorFrac * span;
                    onZoom(pivot - cursorFrac * nextSpan, pivot + (1 - cursorFrac) * nextSpan);
                },
                { passive: false },
            );

            svg.addEventListener('pointerdown', (ev) => {
                const { sx, sy } = toSvgXY(ev);
                if (sy >= brushTop) {
                    brushDrag = true;
                    const center = Math.max(0, Math.min(1, (sx - padL) / plotW));
                    onZoom(center - currentSpan / 2, center + currentSpan / 2);
                    return;
                }
                dragStartX = Math.max(padL, Math.min(W - padR, sx));
                selRect.setAttribute('x', dragStartX.toFixed(1));
                selRect.setAttribute('width', '0');
                selRect.style.display = 'block';
            });

            svg.addEventListener('pointerup', (ev) => {
                if (brushDrag) {
                    brushDrag = false;
                    return;
                }
                if (dragStartX == null) return;
                const { sx } = toSvgXY(ev);
                const endX = Math.max(padL, Math.min(W - padR, sx));
                const dPx = Math.abs(endX - dragStartX);
                selRect.style.display = 'none';
                const startXCopy = dragStartX;
                dragStartX = null;
                if (dPx >= 12) {
                    const loFrac = (Math.min(startXCopy, endX) - padL) / plotW;
                    const hiFrac = (Math.max(startXCopy, endX) - padL) / plotW;
                    const curSpan = this.ltpiZoom.end - this.ltpiZoom.start;
                    onZoom(this.ltpiZoom.start + loFrac * curSpan, this.ltpiZoom.start + hiFrac * curSpan);
                }
            });
        }

        svg.addEventListener('pointermove', (ev) => {
            if (pts.length === 0) return;
            const { sx } = toSvgXY(ev);
            const clampedX = Math.max(padL, Math.min(W - padR, sx));
            const frac = Math.max(0, Math.min(1, (clampedX - padL) / plotW));
            const idx = Math.round(frac * (pts.length - 1));
            const pt = pts[idx];
            if (pt) {
                const cx = xAt(idx);
                xLine.setAttribute('x1', cx.toFixed(1));
                xLine.setAttribute('x2', cx.toFixed(1));
                xLine.style.display = 'block';
                xDotP.setAttribute('cx', cx.toFixed(1));
                xDotP.setAttribute('cy', yPrice(pt.price).toFixed(1));
                xDotP.style.display = 'block';
                xDotR.setAttribute('cx', cx.toFixed(1));
                xDotR.setAttribute('cy', yRisk(pt.riskPct).toFixed(1));
                xDotR.style.display = 'block';
                hudEl.textContent = `${fmtIso(pt.time)} · Price $${pt.price.toFixed(2)} · Cycle Risk Z ${pt.riskZ >= 0 ? '+' : ''}${pt.riskZ.toFixed(2)}σ · Risk ${pt.riskPct.toFixed(1)}% (${pt.zone.toUpperCase()})`;
            }

            if (brushDrag && onZoom) {
                onZoom(frac - currentSpan / 2, frac + currentSpan / 2);
                return;
            }
            if (dragStartX != null) {
                const loX = Math.min(dragStartX, clampedX);
                const w = Math.abs(clampedX - dragStartX);
                selRect.setAttribute('x', loX.toFixed(1));
                selRect.setAttribute('width', w.toFixed(1));
            }
        });

        svg.addEventListener('pointerleave', () => {
            xLine.style.display = 'none';
            xDotP.style.display = 'none';
            xDotR.style.display = 'none';
            if (dragStartX != null) {
                dragStartX = null;
                selRect.style.display = 'none';
            }
            brushDrag = false;
        });

        wrap.appendChild(svg);
        return wrap;
    }

    private latestTreasury10yPct(): number | null {
        const toIso = (raw: string | undefined): string => {
            if (!raw) return '';
            const trimmed = raw.trim();
            const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
            if (m) return `${m[3]!}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
            return trimmed.slice(0, 10);
        };
        const fred = this.macroCache?.fred ?? [];
        const dgs10 = fred.find((f) => f.id === 'DGS10');
        const yc = this.macroCache?.yieldCurve;
        const ycRate = yc?.yields?.find((y) => /10\s*y/i.test(y.tenor))?.rate;
        const hasYc = ycRate != null && Number.isFinite(ycRate);
        const hasDgs = dgs10?.value != null && Number.isFinite(dgs10.value);
        if (hasYc && hasDgs) {
            const ycIso = toIso(yc?.date);
            const dgsIso = toIso(dgs10?.date);
            if (dgsIso && (!ycIso || dgsIso >= ycIso)) {
                return dgs10!.value;
            }
            return ycRate!;
        }
        return (hasDgs ? dgs10!.value : null) ?? (hasYc ? ycRate! : null);
    }

    private extractTickerFundamentalInputs(ticker: string): {
        eps: number | null;
        epsCagr3yPct: number | null;
        analystGrowthPct: number | null;
        bvps: number | null;
        peRatio: number | null;
        revGrowthPct: number | null;
        buybacks: number | null;
        pointInTimeFilings: PointInTimeFilingEntry[];
    } {
        const q = this.quoteCache.get(ticker);
        const fin = this.finCache.get(ticker);
        const bars = this.barsCache.get(ticker) ?? [];
        const summary = this.summaryResult();
        const fd = (summary.financialData ?? {}) as Record<string, { fmt?: string; raw?: number }>;
        const ks = (summary.defaultKeyStatistics ?? {}) as Record<string, { fmt?: string; raw?: number }>;
        const priceNow = this.resolveSpotPrice(ticker);
        const mcap = parseMarketCapString(q?.marketCap);

        const annualSorted = [...(fin?.annual ?? [])].sort((a, b) =>
            (b.periodEnd ?? b.period ?? b.filed).localeCompare(a.periodEnd ?? a.period ?? a.filed),
        );
        const quarterSorted = [...(fin?.quarterly ?? [])].sort((a, b) =>
            (b.periodEnd ?? b.period ?? b.filed).localeCompare(a.periodEnd ?? a.period ?? a.filed),
        );
        const latestAnnual = annualSorted[0];
        const priorAnnual = annualSorted[1];
        const latestAny = latestAnnual ?? quarterSorted[0];

        const latestAnnKey = latestAnnual?.periodEnd ?? latestAnnual?.period ?? latestAnnual?.filed ?? '';
        const latestQtrKey = quarterSorted[0]?.periodEnd ?? quarterSorted[0]?.period ?? quarterSorted[0]?.filed ?? '';
        const qWithEps = quarterSorted.filter((r) => typeof r.eps === 'number' && Number.isFinite(r.eps)).slice(0, 4);
        const ttmQuarterEps =
            qWithEps.length === 4 && latestQtrKey > latestAnnKey
                ? qWithEps.reduce((s, r) => s + (r.eps ?? 0), 0)
                : null;

        const peParsed = parseFloat(String(q?.peRatio ?? '').replace(/[^0-9.-]/g, ''));
        const peQuote = Number.isFinite(peParsed) && peParsed > 0 ? peParsed : ks.trailingPE?.raw ?? null;
        const epsFromNi =
            latestAny?.netIncome != null && latestAny?.shares != null && latestAny.shares > 0
                ? latestAny.netIncome / latestAny.shares
                : null;
        const eps =
            ttmQuarterEps ??
            latestAnnual?.eps ??
            fin?.kpis?.eps ??
            ks.trailingEps?.raw ??
            epsFromNi ??
            (peQuote != null && peQuote > 0 && priceNow > 0 ? priceNow / peQuote : null);

        const peRatio = eps != null && eps > 0 && priceNow > 0 ? priceNow / eps : peQuote;

        // Trailing 3Y Diluted EPS CAGR across annual 10-K filings
        let epsCagr3yPct =
            fin?.kpis?.epsCagr3yPct != null && Number.isFinite(fin.kpis.epsCagr3yPct) ? fin.kpis.epsCagr3yPct : null;
        if (epsCagr3yPct == null) {
            const epsRows = annualSorted.filter((r) => typeof r.eps === 'number' && Number.isFinite(r.eps) && (r.eps ?? 0) > 0);
            if (epsRows.length >= 2) {
                const newest = epsRows[0]!;
                const oldest = epsRows[Math.min(3, epsRows.length - 1)]!;
                const msNew = Date.parse(newest.periodEnd ?? newest.filed);
                const msOld = Date.parse(oldest.periodEnd ?? oldest.filed);
                const yrs =
                    Number.isFinite(msNew) && Number.isFinite(msOld) && msNew > msOld
                        ? Math.max(0.8, (msNew - msOld) / (365.25 * 86_400_000))
                        : Math.min(3, epsRows.length - 1);
                epsCagr3yPct = (Math.pow(newest.eps! / oldest.eps!, 1 / yrs) - 1) * 100;
            }
        }

        // Analyst Consensus EPS Growth from Yahoo earningsTrend / financialData, Nasdaq earningsForecast, or Forward P/E
        let analystGrowthPct: number | null = null;
        const trendRows = (summary.earningsTrend as { trend?: Array<{ period?: string; growth?: { raw?: number } }> } | undefined)?.trend ?? [];
        const g5y = trendRows.find((r) => r.period === '+5y')?.growth?.raw;
        const g1y = trendRows.find((r) => r.period === '+1y')?.growth?.raw;
        if (typeof g5y === 'number' && Number.isFinite(g5y)) {
            analystGrowthPct = g5y * 100;
        } else if (typeof g1y === 'number' && Number.isFinite(g1y)) {
            analystGrowthPct = g1y * 100;
        } else if (typeof fd.earningsGrowth?.raw === 'number' && Number.isFinite(fd.earningsGrowth.raw)) {
            analystGrowthPct = fd.earningsGrowth.raw * 100;
        }

        if (analystGrowthPct == null) {
            const bundle = this.bundleCache.get(ticker) as {
                earningsForecast?: { yearlyForecast?: { rows?: Array<Record<string, unknown>> } };
            } | undefined;
            const yFcst = bundle?.earningsForecast?.yearlyForecast?.rows ?? [];
            const fcstNums = yFcst
                .map((r) => parseFloat(String(r.consensusEPSForecast ?? '').replace(/[^0-9.-]/g, '')))
                .filter((v) => Number.isFinite(v) && v > 0);
            if (fcstNums.length >= 2) {
                analystGrowthPct = ((fcstNums[1]! - fcstNums[0]!) / fcstNums[0]!) * 100;
            } else if (fcstNums.length === 1 && eps != null && eps > 0) {
                analystGrowthPct = ((fcstNums[0]! - eps) / eps) * 100;
            }
        }

        if (analystGrowthPct == null) {
            const fwdPeRaw = parseFloat(String(q?.forwardPe ?? '').replace(/[^0-9.-]/g, ''));
            const fwdPe = Number.isFinite(fwdPeRaw) && fwdPeRaw > 0 ? fwdPeRaw : ks.forwardPE?.raw ?? null;
            if (peRatio != null && peRatio > 0 && fwdPe != null && fwdPe > 0 && peRatio > fwdPe) {
                analystGrowthPct = (peRatio / fwdPe - 1) * 100;
            }
        }

        const bvps =
            latestAny?.totalEquity && latestAny?.shares && latestAny.shares > 0
                ? latestAny.totalEquity / latestAny.shares
                : mcap && latestAny?.totalEquity && priceNow > 0
                  ? (latestAny.totalEquity / mcap) * priceNow
                  : ks.bookValue?.raw ?? null;

        const revGrowthPct =
            fin?.kpis?.revGrowthPct ??
            (latestAnnual?.revenue != null && priorAnnual?.revenue != null && priorAnnual.revenue > 0
                ? ((latestAnnual.revenue - priorAnnual.revenue) / priorAnnual.revenue) * 100
                : null);

        const buybacks = latestAny?.buybacks ?? fin?.kpis?.buybacks ?? null;

        const annualAsc = annualSorted
            .map((r) => ({
                row: r,
                filedMs: Date.parse(r.filed || r.periodEnd || ''),
                endMs: Date.parse(r.periodEnd || r.filed || ''),
            }))
            .filter((x) => Number.isFinite(x.filedMs))
            .sort((a, b) => a.filedMs - b.filedMs);

        const pitAnnuals: PointInTimeFilingEntry[] = annualAsc.map((cur, idx) => {
            // Strictly causal historical 3Y EPS CAGR using ONLY annual filings known on or before cur.filedMs
            let epsCagrPct: number | null = null;
            if (cur.row.eps != null && cur.row.eps > 0) {
                let backIdx = Math.max(0, idx - 3);
                while (backIdx < idx && !((annualAsc[backIdx]!.row.eps ?? 0) > 0)) backIdx += 1;
                const old = annualAsc[backIdx];
                if (old && old !== cur && old.row.eps && old.row.eps > 0 && cur.endMs > old.endMs) {
                    const yrs = Math.max(0.8, (cur.endMs - old.endMs) / (365.25 * 86_400_000));
                    epsCagrPct = (Math.pow(cur.row.eps / old.row.eps, 1 / yrs) - 1) * 100;
                }
            }
            return {
                filedMs: cur.filedMs,
                eps: cur.row.eps ?? null,
                epsCagrPct,
                freeCashFlow: cur.row.freeCashFlow ?? null,
                shares: cur.row.shares ?? null,
                revenue: cur.row.revenue ?? null,
            };
        });

        const pitQuarterlies: PointInTimeFilingEntry[] = quarterSorted
            .map((r) => {
                const filedMs = Date.parse(r.filed || r.periodEnd || '');
                return Number.isFinite(filedMs)
                    ? {
                          filedMs,
                          eps: r.eps ?? null,
                          freeCashFlow: r.freeCashFlow ?? null,
                          shares: r.shares ?? null,
                          revenue: r.revenue ?? null,
                      }
                    : null;
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);

        // Build chronological point-in-time TTM / annual filing timeline without lookahead
        const pointInTimeFilings: PointInTimeFilingEntry[] = [...pitAnnuals, ...pitQuarterlies]
            .sort((a, b) => a.filedMs - b.filedMs);

        return {
            eps,
            epsCagr3yPct,
            analystGrowthPct,
            bvps,
            peRatio,
            revGrowthPct,
            buybacks,
            pointInTimeFilings,
        };
    }

    private makeForwardReturnTable(report: ForwardReturnReport, zoneLabels: Record<string, string>): HTMLElement {
        const fmtCell = (val: number | null, win: number | null): string => {
            if (val == null || !Number.isFinite(val)) return '—';
            const sign = val >= 0 ? '+' : '';
            return win != null ? `${sign}${val.toFixed(1)}% (${win.toFixed(0)}% win)` : `${sign}${val.toFixed(1)}%`;
        };
        return this.makeTable(
            ['Zone', 'OOS Days', 'Avg 3M (63d)', 'Avg 6M (126d)', 'Avg 12M (252d)'],
            report.zones.map((z) => [
                zoneLabels[z.zone] ?? z.zone,
                `${z.count}d`,
                fmtCell(z.avg3mPct, z.win3mPct),
                fmtCell(z.avg6mPct, z.win6mPct),
                fmtCell(z.avg12mPct, z.win12mPct),
            ]),
        );
    }

    private computeTickerValuationIndicators(ticker: string): ValuationIndicatorBundle {
        const bars = this.barsCache.get(ticker) ?? [];
        const q = this.quoteCache.get(ticker);
        const fin = this.finCache.get(ticker);
        const latest = fin?.annual?.[0] ?? fin?.quarterly?.[0];
        const ai = this.quantCache.get(ticker);
        const { quality } = this.computeTickerQuant();
        const fundInputs = this.extractTickerFundamentalInputs(ticker);
        const fred = this.macroCache?.fred ?? [];
        const fredNum = (id: string): number | null => {
            const v = fred.find((f) => f.id === id)?.value;
            return v != null && Number.isFinite(v) ? v : null;
        };
        const y10 = this.latestTreasury10yPct();
        const divRaw = parseFloat(String(q?.dividendYield ?? '').replace(/[^0-9.-]/g, ''));
        const priceNow = this.resolveSpotPrice(ticker) || (bars.length > 0 ? bars[bars.length - 1]!.close : 100);
        const mcap = parseMarketCapString(q?.marketCap);

        return computeValuationIndicators({
            ticker,
            currentPrice: priceNow,
            marketCap: mcap,
            revenue: latest?.revenue ?? fin?.kpis?.revenue ?? null,
            netIncome: latest?.netIncome ?? fin?.kpis?.netIncome ?? null,
            totalAssets: latest?.totalAssets ?? null,
            totalDebt: latest?.totalDebt ?? null,
            totalEquity: latest?.totalEquity ?? null,
            peRatio: fundInputs.peRatio,
            fcfYieldPct: quality.fcfYieldPct ?? ai?.fcfYieldPct ?? null,
            dividendYieldPct: Number.isFinite(divRaw) && divRaw >= 0 ? divRaw : null,
            buybacks: fundInputs.buybacks,
            treasury10yPct: y10,
            gdpBillions: fredNum('GDP'),
            m2Billions: fredNum('M2SL'),
            corpProfitsBillions: fredNum('CP'),
            nonfinEquitiesCapMillions: fredNum('NCBEILQ027S'),
            totalEquitiesCapMillions: fredNum('BOGZ1FL893064105Q'),
            aiBuffettPct: ai?.buffettRatioPct ?? null,
            aiCape: ai?.shillerCape ?? null,
            aiTobinQ: ai?.tobinQ ?? null,
            aiEquityAllocPct: ai?.equityAllocPct ?? null,
            aiMarginDebtPct: ai?.marginDebtPct ?? null,
            aiCapM2: ai?.capToM2Ratio ?? null,
        });
    }

    private renderWsa(): void {
        const ticker = this.currentTicker;
        const bars = this.barsCache.get(ticker) ?? [];
        const q = this.quoteCache.get(ticker);
        const fin = this.finCache.get(ticker);
        const latestFin = fin?.annual?.[0] ?? fin?.quarterly?.[0];
        const { quality, ai } = this.computeTickerQuant();
        const fundInputs = this.extractTickerFundamentalInputs(ticker);
        const indBundle = this.computeTickerValuationIndicators(ticker);
        const spotPrice = this.resolveSpotPrice(ticker);
        // Use conservative trailing 5Y window (~1,260d) for Statistical Log-Trend so 10Y multiple expansion isn't extrapolated linearly
        const conservativeTrendBars = bars.length > 1260 ? bars.slice(-1260) : bars;
        const valModel = computeValuationModel(conservativeTrendBars, {
            ticker,
            currentPrice: spotPrice > 0 ? spotPrice : undefined,
            aiIntrinsicRange: ai?.intrinsicValueRange,
            aiFairMid: ai?.fairValueMid,
            indicatorFairValue: indBundle.compositeFairValue,
        });
        const priceNow = spotPrice > 0 ? spotPrice : valModel?.currentPrice ?? 0;
        const mcap = parseMarketCapString(q?.marketCap);
        const dcf = computeDcfAnalysis({
            ticker,
            currentPrice: priceNow,
            freeCashFlow: fin?.kpis?.freeCashFlow ?? latestFin?.freeCashFlow ?? null,
            shares: latestFin?.shares ?? null,
            marketCap: mcap,
            netDebt: quality.netDebt,
            revGrowthPct: fundInputs.revGrowthPct,
            analystGrowthPct: fundInputs.analystGrowthPct,
            epsCagr3yPct: fundInputs.epsCagr3yPct,
            ai,
        });

        const divRaw = parseFloat(String(q?.dividendYield ?? '').replace(/[^0-9.-]/g, ''));
        const y10 = this.latestTreasury10yPct();
        const vixNow = this.macroCache?.fred?.find((f) => f.id === 'VIXCLS')?.value ?? null;
        const dgs10History: PointInTimeTreasuryEntry[] = (this.macroCache?.dgs10History ?? [])
            .map((r) => ({ dateMs: Date.parse(r.date), ratePct: r.value }))
            .filter((r) => Number.isFinite(r.dateMs) && Number.isFinite(r.ratePct) && r.ratePct > 0.2);

        const wsa: WallStreetAnalysisResult = computeWallStreetAnalysis({
            ticker,
            currentPrice: priceNow,
            eps: fundInputs.eps,
            bookValuePerShare: fundInputs.bvps,
            freeCashFlow: fin?.kpis?.freeCashFlow ?? latestFin?.freeCashFlow ?? null,
            operatingIncome: latestFin?.operatingIncome ?? null,
            shares: latestFin?.shares ?? null,
            marketCap: mcap,
            netDebt: quality.netDebt,
            buybacks: fundInputs.buybacks,
            priceToBook: quality.priceToBook,
            revGrowthPct: fundInputs.revGrowthPct,
            analystGrowthPct: fundInputs.analystGrowthPct,
            epsCagr3yPct: fundInputs.epsCagr3yPct,
            dividendYieldPct: Number.isFinite(divRaw) && divRaw >= 0 ? divRaw : null,
            roicPct: quality.roicPct ?? ai?.roicPct ?? null,
            treasury10yPct: y10,
            vixLevel: vixNow,
            bars,
            valuation: valModel,
            dcf,
            ai,
            pointInTimeFilings: fundInputs.pointInTimeFilings,
            dgs10History,
        });

        const topBar = this.doc.createElement('div');
        topBar.className = 'vela-mr-ltpi-topbar';
        const topTitle = this.doc.createElement('div');
        topTitle.className = 'vela-mr-section-title';
        topTitle.textContent = `Wall Street Analysis (WSA · ${ticker}) — High Value = Cheaper (Green) / Low Value = Costly (Red)`;

        const reloadBtn = this.doc.createElement('button');
        reloadBtn.type = 'button';
        reloadBtn.className = 'vela-mr-btn vela-mr-wsa-reload';
        reloadBtn.appendChild(iconEl('mr-reload', this.doc));
        const rTxt = this.doc.createElement('span');
        rTxt.textContent = 'Reload WSA & Indicators';
        reloadBtn.appendChild(rTxt);
        reloadBtn.addEventListener('click', () => {
            reloadBtn.disabled = true;
            rTxt.textContent = 'Reloading…';
            void this.refreshLtpiRealtime();
        });
        const wsaRightControls = this.doc.createElement('div');
        wsaRightControls.className = 'vela-mr-zoom-group';
        wsaRightControls.append(reloadBtn, this.makeFullscreenBtn());
        topBar.append(topTitle, wsaRightControls);
        this.bodyEl.appendChild(topBar);

        const summaryGrid = this.doc.createElement('div');
        summaryGrid.className = 'vela-mr-grid';
        const verdictDir: 'up' | 'down' | null =
            wsa.overallValueScore >= 60 ? 'up' : wsa.overallValueScore <= 40 ? 'down' : null;
        const summaryCards: Array<[string, string, 'up' | 'down' | null]> = [
            ['Spot Price Used', priceNow > 0 ? `$${priceNow.toFixed(2)}` : '—', null],
            ['WSA Value Score', `${wsa.overallValueScore.toFixed(0)} / 100`, verdictDir],
            ['Vol-Adj Hurdle Score', `${wsa.volAdjustedValueScore.toFixed(0)} / 100`, dirOf(wsa.volAdjustedValueScore, 55)],
            ['Valuation Verdict', wsa.valueVerdict, verdictDir],
            ['Growth Input Used', `${wsa.growthPctUsed.toFixed(1)}% · ${wsa.growthSource}`, dirOf(wsa.growthPctUsed, 8)],
            ['EWMA Vol / Regime', `${wsa.ewmaVolPct.toFixed(1)}% (${wsa.volRatio.toFixed(2)}x) · ${wsa.volRegimeLabel}`, wsa.volRatio >= 1.15 ? 'down' : wsa.volRatio <= 0.85 ? 'up' : null],
            ['Street Fair Target', wsa.consensusTargetPrice != null ? `$${wsa.consensusTargetPrice.toFixed(2)}` : '—', wsa.consensusTargetPrice != null && priceNow > 0 ? dirOf(wsa.consensusTargetPrice - priceNow, 0) : null],
            ['Graham Formula', wsa.grahamFormulaValue != null ? `$${wsa.grahamFormulaValue.toFixed(2)}` : '—', wsa.grahamFormulaValue != null && priceNow > 0 ? dirOf(wsa.grahamFormulaValue - priceNow, 0) : null],
            ['Graham Number', wsa.grahamNumberValue != null ? `$${wsa.grahamNumberValue.toFixed(2)}` : '—', null],
            ['Peter Lynch GARP', wsa.peterLynchFairValue != null ? `$${wsa.peterLynchFairValue.toFixed(2)}` : '—', wsa.peterLynchFairValue != null && priceNow > 0 ? dirOf(wsa.peterLynchFairValue - priceNow, 0) : null],
            ['Greenblatt Magic Yield', wsa.greenblattEarningsYieldPct != null ? `${wsa.greenblattEarningsYieldPct.toFixed(2)}%` : '—', dirOf(wsa.greenblattEarningsYieldPct, 4)],
            ['Equity Risk Prem. (ERP)', wsa.equityRiskPremiumPct != null ? fmtPct(wsa.equityRiskPremiumPct) : '—', dirOf(wsa.equityRiskPremiumPct, 0)],
            ['Buffett Indicator', indBundle.byId.buffett.valueDisplay, indBundle.byId.buffett.stretchZ <= -0.35 ? 'up' : indBundle.byId.buffett.stretchZ >= 0.35 ? 'down' : null],
            ['Shiller CAPE', indBundle.byId.cape.valueDisplay, indBundle.byId.cape.stretchZ <= -0.35 ? 'up' : indBundle.byId.cape.stretchZ >= 0.35 ? 'down' : null],
            ['Tobin Q', indBundle.byId.tobin_q.valueDisplay, indBundle.byId.tobin_q.stretchZ <= -0.35 ? 'up' : indBundle.byId.tobin_q.stretchZ >= 0.35 ? 'down' : null],
            ['Cap / M2 Liquidity', indBundle.byId.cap_m2.valueDisplay, indBundle.byId.cap_m2.stretchZ <= -0.35 ? 'up' : indBundle.byId.cap_m2.stretchZ >= 0.35 ? 'down' : null],
        ];
        for (const [k, v, d] of summaryCards) {
            summaryGrid.appendChild(this.makeStatCard(k, v, d));
        }
        this.bodyEl.appendChild(summaryGrid);

        if (wsa.historyPoints.length > 0) {
            const chartHdr = this.doc.createElement('div');
            chartHdr.className = 'vela-mr-val-toolbar';
            const cTitle = this.doc.createElement('div');
            cTitle.className = 'vela-mr-section-title';
            cTitle.textContent = `10Y Historical Wall Street Value Curve · ${ticker} (${wsa.historyPoints.length}d · Green = High Value / Cheaper · Red = Low Value / Costly)`;

            const wsaZoomGroup = this.doc.createElement('div');
            wsaZoomGroup.className = 'vela-mr-zoom-group';
            const wsaMount = this.doc.createElement('div');

            const ptsAll = wsa.historyPoints;
            const fmtIso = (ts: number) => new Date(ts < 1e12 ? ts * 1000 : ts).toISOString().slice(0, 10);

            const dateBar = this.doc.createElement('div');
            dateBar.className = 'vela-mr-date-bar';
            const fromLbl = this.doc.createElement('span');
            fromLbl.textContent = 'Custom Date:';
            const fromInp = this.doc.createElement('input');
            fromInp.type = 'date';
            fromInp.className = 'vela-mr-date-input';
            fromInp.dataset.wsaFrom = '1';
            fromInp.min = fmtIso(ptsAll[0]!.time);
            fromInp.max = fmtIso(ptsAll[ptsAll.length - 1]!.time);

            const sepLbl = this.doc.createElement('span');
            sepLbl.textContent = '→';
            const toInp = this.doc.createElement('input');
            toInp.type = 'date';
            toInp.className = 'vela-mr-date-input';
            toInp.dataset.wsaTo = '1';
            toInp.min = fmtIso(ptsAll[0]!.time);
            toInp.max = fmtIso(ptsAll[ptsAll.length - 1]!.time);

            const syncDateInputs = () => {
                const sIdx = Math.max(0, Math.min(ptsAll.length - 5, Math.floor(this.wsaZoom.start * (ptsAll.length - 1))));
                const eIdx = Math.max(sIdx + 4, Math.min(ptsAll.length - 1, Math.ceil(this.wsaZoom.end * (ptsAll.length - 1))));
                fromInp.value = fmtIso(ptsAll[sIdx]!.time);
                toInp.value = fmtIso(ptsAll[eIdx]!.time);
            };
            syncDateInputs();

            const applyWsaZoom = (ns: number, ne: number) => {
                const minSpan = Math.min(0.03, 15 / Math.max(100, ptsAll.length));
                const span = Math.max(minSpan, Math.min(1, ne - ns));
                const s = Math.max(0, Math.min(1 - span, ns));
                this.wsaZoom = { start: s, end: Math.min(1, s + span) };
                syncDateInputs();
                wsaMount.replaceChildren(this.buildWsaChartSvg(wsa, applyWsaZoom));
            };

            const applyCustomDates = () => {
                const fMs = Date.parse(fromInp.value);
                const tMs = Date.parse(toInp.value);
                if (!Number.isFinite(fMs) || !Number.isFinite(tMs) || fMs > tMs) return;
                const sIdx = ptsAll.findIndex((p) => (p.time < 1e12 ? p.time * 1000 : p.time) >= fMs);
                let eIdx = ptsAll.length - 1;
                for (let i = ptsAll.length - 1; i >= 0; i -= 1) {
                    const pm = ptsAll[i]!.time < 1e12 ? ptsAll[i]!.time * 1000 : ptsAll[i]!.time;
                    if (pm <= tMs + 86_399_000) {
                        eIdx = i;
                        break;
                    }
                }
                if (sIdx < 0 || eIdx - sIdx < 4) return;
                applyWsaZoom(sIdx / Math.max(1, ptsAll.length - 1), eIdx / Math.max(1, ptsAll.length - 1));
            };

            const applyDateBtn = this.doc.createElement('button');
            applyDateBtn.type = 'button';
            applyDateBtn.className = 'vela-mr-val-pill';
            applyDateBtn.dataset.wsaDateApply = '1';
            applyDateBtn.textContent = 'Apply Range';
            applyDateBtn.addEventListener('click', applyCustomDates);
            fromInp.addEventListener('change', applyCustomDates);
            toInp.addEventListener('change', applyCustomDates);
            dateBar.append(fromLbl, fromInp, sepLbl, toInp, applyDateBtn);

            const nPts = Math.max(252, ptsAll.length);
            const wsaZoomBtns: Array<[string, string, () => void]> = [
                ['zoom-in', '+ Zoom', () => {
                    const span = this.wsaZoom.end - this.wsaZoom.start;
                    const mid = (this.wsaZoom.start + this.wsaZoom.end) / 2;
                    const nextSpan = Math.max(0.04, span * 0.65);
                    applyWsaZoom(this.wsaZoom.end === 1 ? 1 - nextSpan : mid - nextSpan / 2, this.wsaZoom.end === 1 ? 1 : mid + nextSpan / 2);
                }],
                ['zoom-out', '− Out', () => {
                    const span = this.wsaZoom.end - this.wsaZoom.start;
                    const mid = (this.wsaZoom.start + this.wsaZoom.end) / 2;
                    const nextSpan = Math.min(1, span / 0.65);
                    applyWsaZoom(mid - nextSpan / 2, mid + nextSpan / 2);
                }],
                ['3m', '3M', () => applyWsaZoom(Math.max(0, 1 - 63 / nPts), 1)],
                ['6m', '6M', () => applyWsaZoom(Math.max(0, 1 - 126 / nPts), 1)],
                ['1y', '1Y', () => applyWsaZoom(Math.max(0, 1 - 252 / nPts), 1)],
                ['3y', '3Y', () => applyWsaZoom(Math.max(0, 1 - 756 / nPts), 1)],
                ['5y', '5Y', () => applyWsaZoom(Math.max(0, 1 - 1260 / nPts), 1)],
                ['10y', '10Y', () => applyWsaZoom(0, 1)],
            ];
            for (const [act, label, handler] of wsaZoomBtns) {
                const zb = this.doc.createElement('button');
                zb.type = 'button';
                zb.className = 'vela-mr-val-pill';
                zb.dataset.wsaZoom = act;
                zb.textContent = label;
                zb.addEventListener('click', handler);
                wsaZoomGroup.appendChild(zb);
            }
            chartHdr.append(cTitle, wsaZoomGroup);
            this.bodyEl.append(chartHdr, dateBar);
            wsaMount.appendChild(this.buildWsaChartSvg(wsa, applyWsaZoom));
            this.bodyEl.appendChild(wsaMount);

            const oosWsaHdr = this.doc.createElement('div');
            oosWsaHdr.className = 'vela-mr-section-title';
            oosWsaHdr.textContent = `Out-of-Sample Forward Returns by WSA Value Zone (3M / 6M / 12M · Warmup ${wsa.forwardReport.warmupBarsExcluded}d Excluded)`;
            this.bodyEl.appendChild(oosWsaHdr);
            this.bodyEl.appendChild(
                this.makeForwardReturnTable(wsa.forwardReport, {
                    'high-value': 'High Value 60–100 (Cheaper)',
                    'fair-value': 'Fair Value 40–60',
                    'low-value': 'Low Value 0–40 (Costly)',
                }),
            );
        } else {
            this.appendNote(`Wall Street Value history chart for ${ticker}: need at least 15 daily bars.`);
        }

        const roundedWeights = allocateRoundedPercentages(wsa.models.map((m) => m.weight));
        const mHdr = this.doc.createElement('div');
        mHdr.className = 'vela-mr-section-title';
        mHdr.textContent = 'Institutional Wall Street Valuation Methods';
        this.bodyEl.appendChild(mHdr);
        this.bodyEl.appendChild(
            this.makeTable(
                ['Wall Street Method', 'Intrinsic Value', 'Spread / Yield', 'Value Score', 'Weight', 'Verdict', 'Model Basis'],
                wsa.models.map((m, idx) => [
                    m.method,
                    m.intrinsicPrice != null ? `$${m.intrinsicPrice.toFixed(2)}` : '—',
                    m.spreadPct != null ? fmtPct(m.spreadPct) : '—',
                    `${m.score0To100.toFixed(0)} / 100`,
                    m.weight > 0 ? `${roundedWeights[idx]}%` : '0% (Excluded)',
                    m.verdict,
                    m.formulaNote,
                ]),
            ),
        );
        this.appendNote(wsa.thesis);
    }

    private buildWsaChartSvg(
        wsa: WallStreetAnalysisResult,
        onZoom?: (start: number, end: number) => void,
    ): HTMLElement {
        const NS = 'http://www.w3.org/2000/svg';
        const wrap = this.doc.createElement('div');
        wrap.className = 'vela-mr-val-wrap';

        const legend = this.doc.createElement('div');
        legend.className = 'vela-mr-val-legend';
        const items: Array<[string, string]> = [
            ['low', 'High Value 60–100 (Cheaper Green)'],
            ['fair', 'Fair Value 40–60'],
            ['high', 'Low Value 0–40 (Costly Red)'],
            ['ai', 'Stock Price Overlay · Drag to Zoom Custom Period'],
        ];
        for (const [kind, txt] of items) {
            const it = this.doc.createElement('span');
            it.className = 'vela-mr-val-legend-item';
            const sw = this.doc.createElement('span');
            sw.className = 'vela-mr-val-swatch';
            sw.dataset.kind = kind;
            const lb = this.doc.createElement('span');
            lb.textContent = txt;
            it.append(sw, lb);
            legend.appendChild(it);
        }
        wrap.appendChild(legend);

        const W = 820;
        const H = 285;
        const padL = 50;
        const padR = 40;
        const padT = 16;
        const brushH = 28;
        const gapBrush = 22;
        const plotH = H - padT - brushH - gapBrush;
        const plotW = W - padL - padR;

        const all = wsa.historyPoints;
        const sIdx = Math.max(0, Math.min(all.length - 5, Math.floor(this.wsaZoom.start * (all.length - 1))));
        const eIdx = Math.max(sIdx + 4, Math.min(all.length - 1, Math.ceil(this.wsaZoom.end * (all.length - 1))));
        const pts = all.slice(sIdx, eIdx + 1);

        const fmtIso = (ts: number) => new Date(ts < 1e12 ? ts * 1000 : ts).toISOString().slice(0, 10);
        const latestPt = pts[pts.length - 1];
        const hudEl = this.doc.createElement('div');
        hudEl.className = 'vela-mr-xhair-hud';
        if (pts.length > 0 && latestPt) {
            hudEl.textContent = `${fmtIso(pts[0]!.time)} → ${fmtIso(latestPt.time)} (${pts.length}d) · Spot $${latestPt.price.toFixed(2)} · Value ${latestPt.valueScore.toFixed(1)}/100 · Vol ${latestPt.annVolPct.toFixed(1)}%`;
        }
        wrap.appendChild(hudEl);

        let minP = Infinity;
        let maxP = -Infinity;
        let highValIdx = 0;
        let lowValIdx = 0;
        for (let i = 0; i < pts.length; i += 1) {
            const p = pts[i]!;
            if (p.price < minP) minP = p.price;
            if (p.price > maxP) maxP = p.price;
            if (p.valueScore > pts[highValIdx]!.valueScore) highValIdx = i;
            if (p.valueScore < pts[lowValIdx]!.valueScore) lowValIdx = i;
        }
        const minLog = Math.log(Math.max(0.01, minP * 0.96));
        const maxLog = Math.log(Math.max(0.02, maxP * 1.04));

        const xAt = (i: number) => padL + (pts.length > 1 ? (i / (pts.length - 1)) * plotW : plotW / 2);
        const yVal = (val: number) => padT + plotH - (val / 100) * plotH;
        const yPrice = (price: number) =>
            padT + plotH - ((Math.log(Math.max(0.01, price)) - minLog) / Math.max(1e-6, maxLog - minLog)) * plotH;

        const svg = this.doc.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'vela-mr-wsa-svg');
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `${wsa.ticker} Wall Street value chart`);

        // Top band = High Value (60-100, Green), Middle = Fair (40-60), Bottom = Low Value (0-40, Red)
        const zones: Array<[string, number, number]> = [
            ['high-value', 60, 100],
            ['fair-value', 40, 60],
            ['low-value', 0, 40],
        ];
        for (const [z, lo, hi] of zones) {
            const rect = this.doc.createElementNS(NS, 'rect');
            rect.setAttribute('class', 'vela-mr-wsa-zone');
            rect.dataset.zone = z;
            rect.setAttribute('x', String(padL));
            rect.setAttribute('y', yVal(hi).toFixed(1));
            rect.setAttribute('width', String(plotW));
            rect.setAttribute('height', Math.max(1, yVal(lo) - yVal(hi)).toFixed(1));
            svg.appendChild(rect);
        }

        for (const pct of [0, 20, 40, 60, 80, 100]) {
            const y = yVal(pct);
            const gLine = this.doc.createElementNS(NS, 'line');
            gLine.setAttribute('class', 'vela-mr-val-grid-line');
            gLine.setAttribute('x1', String(padL));
            gLine.setAttribute('x2', String(W - padR));
            gLine.setAttribute('y1', y.toFixed(1));
            gLine.setAttribute('y2', y.toFixed(1));
            svg.appendChild(gLine);

            const rLbl = this.doc.createElementNS(NS, 'text');
            rLbl.setAttribute('class', 'vela-mr-val-axis-txt');
            rLbl.setAttribute('x', String(W - padR + 4));
            rLbl.setAttribute('y', (y + 3).toFixed(1));
            rLbl.textContent = `${pct}`;
            svg.appendChild(rLbl);

            const pVal = Math.exp(minLog + (pct / 100) * (maxLog - minLog));
            const lLbl = this.doc.createElementNS(NS, 'text');
            lLbl.setAttribute('class', 'vela-mr-val-axis-txt');
            lLbl.setAttribute('x', '4');
            lLbl.setAttribute('y', (y + 3).toFixed(1));
            lLbl.textContent = pVal >= 1000 ? `$${(pVal / 1000).toFixed(1)}k` : `$${pVal.toFixed(0)}`;
            svg.appendChild(lLbl);
        }

        const pricePoly = this.doc.createElementNS(NS, 'polyline');
        pricePoly.setAttribute('class', 'vela-mr-sdca-price');
        pricePoly.setAttribute('points', pts.map((p, i) => `${xAt(i).toFixed(1)},${yPrice(p.price).toFixed(1)}`).join(' '));
        svg.appendChild(pricePoly);

        for (let i = 1; i < pts.length; i += 1) {
            const p0 = pts[i - 1]!;
            const p1 = pts[i]!;
            const seg = this.doc.createElementNS(NS, 'line');
            seg.setAttribute('class', 'vela-mr-wsa-seg');
            seg.dataset.zone = p1.zone;
            seg.setAttribute('x1', xAt(i - 1).toFixed(1));
            seg.setAttribute('y1', yVal(p0.valueScore).toFixed(1));
            seg.setAttribute('x2', xAt(i).toFixed(1));
            seg.setAttribute('y2', yVal(p1.valueScore).toFixed(1));
            svg.appendChild(seg);
        }

        const markPeak = (idx: number, kind: 'low' | 'high', text: string) => {
            const pt = pts[idx];
            if (!pt) return;
            const cx = xAt(idx);
            const cy = yVal(pt.valueScore);
            const dot = this.doc.createElementNS(NS, 'circle');
            dot.setAttribute('class', 'vela-mr-val-marker');
            dot.dataset.kind = kind;
            dot.setAttribute('cx', cx.toFixed(1));
            dot.setAttribute('cy', cy.toFixed(1));
            dot.setAttribute('r', '4.2');
            svg.appendChild(dot);

            const lbl = this.doc.createElementNS(NS, 'text');
            lbl.setAttribute('class', 'vela-mr-val-marker-txt');
            lbl.dataset.kind = kind;
            lbl.setAttribute('x', Math.min(W - 108, Math.max(padL, cx - 28)).toFixed(1));
            lbl.setAttribute('y', (kind === 'low' ? Math.max(padT + 10, cy - 8) : Math.min(padT + plotH - 4, cy + 13)).toFixed(1));
            lbl.textContent = `${text} $${pt.price.toFixed(1)}`;
            svg.appendChild(lbl);
        };
        markPeak(highValIdx, 'low', 'HIGH VAL'); // Cheapest / High Value = Green
        if (lowValIdx !== highValIdx) markPeak(lowValIdx, 'high', 'LOW VAL'); // Costliest / Low Value = Red

        for (const idx of [0, Math.floor((pts.length - 1) / 2), pts.length - 1]) {
            const pt = pts[idx];
            if (!pt) continue;
            const dTxt = this.doc.createElementNS(NS, 'text');
            dTxt.setAttribute('class', 'vela-mr-val-axis-txt');
            const x = xAt(idx);
            dTxt.setAttribute('x', idx === pts.length - 1 ? (x - 56).toFixed(1) : idx === 0 ? x.toFixed(1) : (x - 28).toFixed(1));
            dTxt.setAttribute('y', String(padT + plotH + 13));
            dTxt.textContent = fmtIso(pt.time);
            svg.appendChild(dTxt);
        }

        // Bottom 5Y overview timeline brush + zoom window
        const brushTop = H - brushH;
        const bBg = this.doc.createElementNS(NS, 'rect');
        bBg.setAttribute('class', 'vela-mr-sdca-brush-bg');
        bBg.setAttribute('x', String(padL));
        bBg.setAttribute('y', String(brushTop));
        bBg.setAttribute('width', String(plotW));
        bBg.setAttribute('height', String(brushH - 2));
        svg.appendChild(bBg);

        if (all.length > 1) {
            const bPoly = this.doc.createElementNS(NS, 'polyline');
            bPoly.setAttribute('class', 'vela-mr-sdca-price');
            bPoly.setAttribute(
                'points',
                all
                    .map((p, i) => {
                        const bx = padL + (i / (all.length - 1)) * plotW;
                        const by = brushTop + brushH - 4 - (p.valueScore / 100) * (brushH - 8);
                        return `${bx.toFixed(1)},${by.toFixed(1)}`;
                    })
                    .join(' '),
            );
            svg.appendChild(bPoly);

            const bWin = this.doc.createElementNS(NS, 'rect');
            bWin.setAttribute('class', 'vela-mr-sdca-brush-win');
            bWin.setAttribute('x', (padL + this.wsaZoom.start * plotW).toFixed(1));
            bWin.setAttribute('y', String(brushTop));
            bWin.setAttribute('width', Math.max(8, (this.wsaZoom.end - this.wsaZoom.start) * plotW).toFixed(1));
            bWin.setAttribute('height', String(brushH - 2));
            svg.appendChild(bWin);
        }

        // Fast zero-lag crosshair + marquee selection zoom
        const selRect = this.doc.createElementNS(NS, 'rect');
        selRect.setAttribute('class', 'vela-mr-zoom-sel');
        selRect.setAttribute('y', String(padT));
        selRect.setAttribute('height', String(plotH));
        selRect.style.display = 'none';

        const xLine = this.doc.createElementNS(NS, 'line');
        xLine.setAttribute('class', 'vela-mr-xhair-line');
        xLine.setAttribute('y1', String(padT));
        xLine.setAttribute('y2', String(padT + plotH));
        xLine.style.display = 'none';

        const xDotP = this.doc.createElementNS(NS, 'circle');
        xDotP.setAttribute('class', 'vela-mr-xhair-dot');
        xDotP.setAttribute('r', '3.5');
        xDotP.style.display = 'none';

        const xDotV = this.doc.createElementNS(NS, 'circle');
        xDotV.setAttribute('class', 'vela-mr-xhair-dot');
        xDotV.setAttribute('r', '3.5');
        xDotV.style.display = 'none';

        svg.append(selRect, xLine, xDotP, xDotV);

        const toSvgXY = (ev: MouseEvent) => {
            const rect = svg.getBoundingClientRect();
            const w = rect.width > 0 ? rect.width : W;
            const h = rect.height > 0 ? rect.height : H;
            const sx = rect.width > 0 ? ((ev.clientX - rect.left) / w) * W : ev.clientX;
            const sy = rect.height > 0 ? ((ev.clientY - rect.top) / h) * H : ev.clientY;
            return { sx, sy };
        };

        let dragStartX: number | null = null;
        let brushDrag = false;
        const currentSpan = this.wsaZoom.end - this.wsaZoom.start;

        if (onZoom) {
            svg.addEventListener(
                'wheel',
                (ev) => {
                    ev.preventDefault();
                    const { sx } = toSvgXY(ev);
                    const cursorFrac = Math.max(0, Math.min(1, (sx - padL) / plotW));
                    const span = this.wsaZoom.end - this.wsaZoom.start;
                    const nextSpan = Math.max(0.03, Math.min(1, span * (ev.deltaY > 0 ? 1.25 : 0.78)));
                    const pivot = this.wsaZoom.start + cursorFrac * span;
                    onZoom(pivot - cursorFrac * nextSpan, pivot + (1 - cursorFrac) * nextSpan);
                },
                { passive: false },
            );

            svg.addEventListener('pointerdown', (ev) => {
                const { sx, sy } = toSvgXY(ev);
                if (sy >= brushTop) {
                    brushDrag = true;
                    const center = Math.max(0, Math.min(1, (sx - padL) / plotW));
                    onZoom(center - currentSpan / 2, center + currentSpan / 2);
                    return;
                }
                dragStartX = Math.max(padL, Math.min(W - padR, sx));
                selRect.setAttribute('x', dragStartX.toFixed(1));
                selRect.setAttribute('width', '0');
                selRect.style.display = 'block';
            });

            svg.addEventListener('pointerup', (ev) => {
                if (brushDrag) {
                    brushDrag = false;
                    return;
                }
                if (dragStartX == null) return;
                const { sx } = toSvgXY(ev);
                const endX = Math.max(padL, Math.min(W - padR, sx));
                const dPx = Math.abs(endX - dragStartX);
                selRect.style.display = 'none';
                const startXCopy = dragStartX;
                dragStartX = null;
                if (dPx >= 12) {
                    const loFrac = (Math.min(startXCopy, endX) - padL) / plotW;
                    const hiFrac = (Math.max(startXCopy, endX) - padL) / plotW;
                    const curSpan = this.wsaZoom.end - this.wsaZoom.start;
                    onZoom(this.wsaZoom.start + loFrac * curSpan, this.wsaZoom.start + hiFrac * curSpan);
                }
            });
        }

        svg.addEventListener('pointermove', (ev) => {
            if (pts.length === 0) return;
            const { sx } = toSvgXY(ev);
            const clampedX = Math.max(padL, Math.min(W - padR, sx));
            const frac = Math.max(0, Math.min(1, (clampedX - padL) / plotW));
            const idx = Math.round(frac * (pts.length - 1));
            const pt = pts[idx];
            if (pt) {
                const cx = xAt(idx);
                xLine.setAttribute('x1', cx.toFixed(1));
                xLine.setAttribute('x2', cx.toFixed(1));
                xLine.style.display = 'block';
                xDotP.setAttribute('cx', cx.toFixed(1));
                xDotP.setAttribute('cy', yPrice(pt.price).toFixed(1));
                xDotP.style.display = 'block';
                xDotV.setAttribute('cx', cx.toFixed(1));
                xDotV.setAttribute('cy', yVal(pt.valueScore).toFixed(1));
                xDotV.style.display = 'block';
                const verdict = pt.zone === 'high-value' ? 'HIGH VALUE (CHEAPER)' : pt.zone === 'low-value' ? 'LOW VALUE (COSTLY)' : 'FAIR VALUE';
                hudEl.textContent = `${fmtIso(pt.time)} · Price $${pt.price.toFixed(2)} · Value ${pt.valueScore.toFixed(1)}/100 (${verdict}) · Vol ${pt.annVolPct.toFixed(1)}%`;
            }
            if (brushDrag && onZoom) {
                onZoom(frac - currentSpan / 2, frac + currentSpan / 2);
                return;
            }
            if (dragStartX != null) {
                const loX = Math.min(dragStartX, clampedX);
                selRect.setAttribute('x', loX.toFixed(1));
                selRect.setAttribute('width', Math.abs(clampedX - dragStartX).toFixed(1));
            }
        });

        svg.addEventListener('pointerleave', () => {
            xLine.style.display = 'none';
            xDotP.style.display = 'none';
            xDotV.style.display = 'none';
            if (dragStartX != null) {
                dragStartX = null;
                selRect.style.display = 'none';
            }
            brushDrag = false;
        });

        wrap.appendChild(svg);
        return wrap;
    }

    private makeStatCard(label: string, val: string, dir: 'up' | 'down' | null = null): HTMLElement {
        const card = this.doc.createElement('div');
        card.className = 'vela-mr-card';
        const kl = this.doc.createElement('span');
        kl.className = 'vela-mr-card-k';
        kl.textContent = label;
        const vl = this.doc.createElement('span');
        vl.className = dir ? 'vela-mr-card-v vela-mr-dir' : 'vela-mr-card-v';
        if (dir) vl.dataset.dir = dir;
        vl.textContent = val;
        card.append(kl, vl);
        return card;
    }

    private renderEarnings(): void {
        const bundle = this.bundleCache.get(this.currentTicker) as {
            earningsForecast?: { quarterlyForecast?: { rows?: Array<Record<string, unknown>> }; yearlyForecast?: { rows?: Array<Record<string, unknown>> } };
            earningsSurprise?: { earningsSurpriseTable?: { rows?: Array<Record<string, unknown>> } };
            analystRatings?: { ratingsSummary?: string; meanRatingType?: string };
            earningsCalendar?: Array<Record<string, string>>;
        } | undefined;

        const summary = this.summaryResult();
        const yhEarnings = (summary.earnings as { financialsChart?: { quarterly?: Array<{ date: string; actual?: { fmt?: string }; estimate?: { fmt?: string } }> } } | undefined)?.financialsChart?.quarterly ?? [];
        const recs = (summary.recommendationTrend as { trend?: Array<{ period: string; strongBuy: number; buy: number; hold: number; sell: number }> } | undefined)?.trend ?? [];

        if (bundle?.analystRatings?.ratingsSummary) {
            this.appendNote(`${bundle.analystRatings.meanRatingType ?? 'Consensus'} — ${bundle.analystRatings.ratingsSummary}`);
        }

        const qFcst = bundle?.earningsForecast?.quarterlyForecast?.rows ?? [];
        if (qFcst.length > 0) {
            const h = this.doc.createElement('div');
            h.className = 'vela-mr-section-title';
            h.textContent = `${this.currentTicker} Consensus EPS Forecasts`;
            this.bodyEl.appendChild(h);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Quarter End', 'Consensus EPS', 'Low', 'High', 'No. Est.'],
                    qFcst.map((r) => [
                        String(r.fiscalEnd ?? '—'),
                        String(r.consensusEPSForecast ?? '—'),
                        String(r.lowEPSForecast ?? '—'),
                        String(r.highEPSForecast ?? '—'),
                        String(r.noOfEstimates ?? '—'),
                    ]),
                ),
            );
        }

        const surprises = bundle?.earningsSurprise?.earningsSurpriseTable?.rows ?? [];
        if (surprises.length > 0) {
            const h = this.doc.createElement('div');
            h.className = 'vela-mr-section-title';
            h.textContent = `${this.currentTicker} EPS Surprises`;
            this.bodyEl.appendChild(h);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Fiscal Qtr', 'Reported Date', 'EPS Reported', 'Consensus', '% Surprise'],
                    surprises.map((r) => [
                        String(r.fiscalQtrEnd ?? '—'),
                        String(r.dateReported ?? '—'),
                        String(r.eps ?? '—'),
                        String(r.consensusForecast ?? '—'),
                        String(r.percentageSurprise ?? '—'),
                    ]),
                ),
            );
        } else if (yhEarnings.length > 0) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Quarter', 'EPS Actual', 'EPS Estimate'],
                    yhEarnings.map((e) => [e.date, e.actual?.fmt ?? '—', e.estimate?.fmt ?? '—']),
                ),
            );
        }

        if (recs.length > 0) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Analyst Period', 'Strong Buy', 'Buy', 'Hold', 'Sell'],
                    recs.map((r) => [r.period, String(r.strongBuy), String(r.buy), String(r.hold), String(r.sell)]),
                ),
            );
        }

        const calRows = bundle?.earningsCalendar ?? [];
        if (calRows.length > 0) {
            const h = this.doc.createElement('div');
            h.className = 'vela-mr-section-title';
            h.textContent = 'Upcoming / Recent Earnings Calendar';
            this.bodyEl.appendChild(h);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Symbol', 'Company', 'Fiscal Qtr', 'Consensus EPS', 'Market Cap'],
                    calRows.slice(0, 12).map((r) => [
                        String(r.symbol ?? '—'),
                        String(r.name ?? '—'),
                        String(r.fiscalQuarterEnding ?? '—'),
                        String(r.epsForecast ?? '—'),
                        String(r.marketCap ?? '—'),
                    ]),
                ),
            );
        }

        if (!bundle?.analystRatings?.ratingsSummary && qFcst.length === 0 && surprises.length === 0 && yhEarnings.length === 0 && calRows.length === 0) {
            this.appendNote(`No earnings estimates currently available for ${this.currentTicker}.`);
        }
    }

    private renderOptions(): void {
        const bundle = this.bundleCache.get(this.currentTicker) as {
            options?: { optionChain?: { result?: Array<{ options?: Array<{ calls?: Array<Record<string, unknown>>; puts?: Array<Record<string, unknown>> }> }> } };
            nasdaqOptions?: { lastTrade?: string; table?: { rows?: Array<Record<string, unknown>> } };
        } | undefined;
        const chain = bundle?.options?.optionChain?.result?.[0]?.options?.[0];
        const calls = chain?.calls ?? [];
        const puts = chain?.puts ?? [];
        if (calls.length > 0 || puts.length > 0) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Side', 'Strike', 'Last', 'Bid / Ask', 'Volume', 'OI', 'IV %'],
                    [
                        ...calls.slice(0, 10).map((c) => ['CALL', fmtOpt(c.strike), fmtOpt(c.lastPrice), `${fmtOpt(c.bid)} / ${fmtOpt(c.ask)}`, String(c.volume ?? '—'), String(c.openInterest ?? '—'), fmtOptPct(c.impliedVolatility)]),
                        ...puts.slice(0, 10).map((p) => ['PUT', fmtOpt(p.strike), fmtOpt(p.lastPrice), `${fmtOpt(p.bid)} / ${fmtOpt(p.ask)}`, String(p.volume ?? '—'), String(p.openInterest ?? '—'), fmtOptPct(p.impliedVolatility)]),
                    ],
                ),
            );
            return;
        }
        const nqRows = bundle?.nasdaqOptions?.table?.rows ?? [];
        if (nqRows.length > 0) {
            if (bundle?.nasdaqOptions?.lastTrade) this.appendNote(bundle.nasdaqOptions.lastTrade);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Call Last', 'Call Vol / OI', 'Strike', 'Put Last', 'Put Vol / OI', 'Expiry'],
                    nqRows
                        .filter((r) => r.strike)
                        .slice(0, 20)
                        .map((r) => [
                            String(r.c_Last ?? '—'),
                            `${String(r.c_Volume ?? '0')} / ${String(r.c_Openinterest ?? '0')}`,
                            String(r.strike ?? '—'),
                            String(r.p_Last ?? '—'),
                            `${String(r.p_Volume ?? '0')} / ${String(r.p_Openinterest ?? '0')}`,
                            String(r.expiryDate ?? '—'),
                        ]),
                ),
            );
            return;
        }
        this.appendNote(`No listed US equity option chain returned for ${this.currentTicker}.`);
    }

    private renderOwnership(): void {
        const data = this.finCache.get(this.currentTicker);
        const filings = this.filingsCache.get(this.currentTicker);
        const bundle = this.bundleCache.get(this.currentTicker) as {
            institutional?: {
                ownershipSummary?: Record<string, { label?: string; value?: string }>;
                holdingsTransactions?: { table?: { rows?: Array<Record<string, unknown>> } };
            };
            insiders?: {
                transactionTable?: { rows?: Array<Record<string, unknown>> };
            };
            shortInterest?: {
                shortInterestTable?: { rows?: Array<Record<string, unknown>> };
            };
        } | undefined;

        const instSummary = bundle?.institutional?.ownershipSummary;
        if (instSummary?.SharesOutstandingPCT?.value) {
            this.appendNote(
                `Institutional Ownership: ${instSummary.SharesOutstandingPCT.value} · Total Shares Out: ${instSummary.ShareoutstandingTotal?.value ?? '—'} · Total Value Held: ${instSummary.TotalHoldingsValue?.value ?? '—'}`,
            );
        }

        const rows = (data?.annual ?? []).filter((r) => r.shares != null || r.buybacks != null);
        if (rows.length > 0) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Period', 'Shares Outstanding', 'Share Repurchases'],
                    rows.map((r) => [r.period, fmtShares(r.shares), fmtMoney(r.buybacks)]),
                ),
            );
        }

        const instHolders = bundle?.institutional?.holdingsTransactions?.table?.rows ?? [];
        if (instHolders.length > 0) {
            const h = this.doc.createElement('div');
            h.className = 'vela-mr-section-title';
            h.textContent = 'Top Institutional Holders';
            this.bodyEl.appendChild(h);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Institution', 'Shares Held', 'Change', 'Value ($K)'],
                    instHolders.slice(0, 12).map((r) => [
                        String(r.ownerName ?? '—'),
                        String(r.sharesHeld ?? '—'),
                        String(r.sharesChange ?? '—'),
                        String(r.marketValue ?? '—'),
                    ]),
                ),
            );
        }

        const shortRows = bundle?.shortInterest?.shortInterestTable?.rows ?? [];
        if (shortRows.length > 0) {
            const h = this.doc.createElement('div');
            h.className = 'vela-mr-section-title';
            h.textContent = 'Short Interest History';
            this.bodyEl.appendChild(h);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Settlement Date', 'Short Interest', 'Avg Daily Vol', 'Days to Cover'],
                    shortRows.slice(0, 8).map((r) => [
                        String(r.settlementDate ?? '—'),
                        String(r.interest ?? '—'),
                        String(r.avgDailyShareVolume ?? '—'),
                        String(r.daysToCover ?? '—'),
                    ]),
                ),
            );
        }

        const nqInsiders = bundle?.insiders?.transactionTable?.rows ?? [];
        if (nqInsiders.length > 0) {
            const h = this.doc.createElement('div');
            h.className = 'vela-mr-section-title';
            h.textContent = 'Recent Insider Trades';
            this.bodyEl.appendChild(h);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Insider', 'Relation', 'Type', 'Date', 'Shares', 'Price'],
                    nqInsiders.slice(0, 12).map((r) => [
                        String(r.insider ?? '—'),
                        String(r.relation ?? '—'),
                        String(r.transactionType ?? '—'),
                        String(r.lastDate ?? '—'),
                        String(r.sharesTraded ?? '—'),
                        String(r.lastPrice ?? '—'),
                    ]),
                ),
            );
        }

        const secInsiders = filings?.insiders ?? [];
        if (secInsiders.length > 0) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Form', 'Filed', 'Description', 'SEC Link'],
                    secInsiders.slice(0, 15).map((f) => [f.form, f.filingDate, f.description, this.secLinkEl(f.url)]),
                ),
            );
        }

        if (rows.length === 0 && secInsiders.length === 0 && instHolders.length === 0 && nqInsiders.length === 0) {
            this.appendNote(`No SEC ownership, buyback, or Form 4 records found for ${this.currentTicker}.`);
        }
    }

    private renderFilings(): void {
        const filings = this.filingsCache.get(this.currentTicker)?.filings ?? [];
        if (filings.length === 0) {
            this.appendNote(`No SEC EDGAR filings found for ${this.currentTicker}.`);
            return;
        }
        this.bodyEl.appendChild(
            this.makeTable(
                ['Form', 'Filed', 'Period End', 'Document', 'SEC EDGAR'],
                filings.map((f) => [f.form, f.filingDate, f.reportDate || '—', f.description, this.secLinkEl(f.url)]),
            ),
        );
    }

    private renderMacro(): void {
        const macro = this.macroCache;
        if (macro?.yieldCurve?.yields?.length) {
            const yh = this.doc.createElement('div');
            yh.className = 'vela-mr-section-title';
            yh.textContent = `US Treasury Daily Par Yield Curve (${macro.yieldCurve.date})`;
            this.bodyEl.appendChild(yh);
            const grid = this.doc.createElement('div');
            grid.className = 'vela-mr-grid';
            for (const y of macro.yieldCurve.yields) {
                const card = this.doc.createElement('div');
                card.className = 'vela-mr-card';
                const k = this.doc.createElement('span');
                k.className = 'vela-mr-card-k';
                k.textContent = y.tenor;
                const v = this.doc.createElement('span');
                v.className = 'vela-mr-card-v';
                v.textContent = `${y.rate.toFixed(2)}%`;
                card.append(k, v);
                grid.appendChild(card);
            }
            this.bodyEl.appendChild(grid);
        }

        const h1 = this.doc.createElement('div');
        h1.className = 'vela-mr-section-title';
        h1.textContent = 'US Short Rates, Treasury Yields & FRED Benchmarks';
        this.bodyEl.appendChild(h1);
        if (macro?.fred?.length) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Benchmark Series', 'Latest', 'Change', 'As Of'],
                    macro.fred.map((f) => [
                        f.name,
                        f.id === 'CPIAUCSL' ? f.value.toFixed(2) : `${f.value.toFixed(2)}%`,
                        `${f.change >= 0 ? '+' : ''}${f.change.toFixed(2)}`,
                        f.date,
                    ]),
                ),
            );
        } else {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Benchmark Series', 'Rate', 'Change'],
                    CURATED_RATES_FALLBACK.map((r) => [r.name, r.rate, r.chg]),
                ),
            );
        }

        const h2 = this.doc.createElement('div');
        h2.className = 'vela-mr-section-title';
        h2.textContent = macro?.econAsOf ? `Global Economic Calendar (${macro.econAsOf})` : 'Economic Calendar';
        this.bodyEl.appendChild(h2);
        if (macro?.economicEvents?.length) {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Time (GMT)', 'Country', 'Event', 'Actual', 'Consensus', 'Previous'],
                    macro.economicEvents.map((e) => [
                        String(e.gmt ?? '—'),
                        String(e.country ?? '—'),
                        String(e.eventName ?? '—'),
                        String(e.actual ?? '—'),
                        String(e.consensus ?? '—'),
                        String(e.previous ?? '—'),
                    ]),
                ),
            );
        } else {
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Cadence', 'Release / Board', 'Impact', 'Source'],
                    MACRO_EVENTS_FALLBACK.map((m) => [m.date, m.event, m.impact, m.source]),
                ),
            );
        }

        if (macro?.cot?.length) {
            const h3 = this.doc.createElement('div');
            h3.className = 'vela-mr-section-title';
            h3.textContent = 'CFTC Commitments of Traders (Financial Futures)';
            this.bodyEl.appendChild(h3);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Contract / Exchange', 'Report Date', 'Open Int.', 'Asset Mgr L / S', 'Lev Funds L / S'],
                    macro.cot.map((c) => [
                        c.market,
                        c.date,
                        c.openInterest.toLocaleString('en-US'),
                        `${c.assetMgrLong.toLocaleString('en-US')} / ${c.assetMgrShort.toLocaleString('en-US')}`,
                        `${c.levLong.toLocaleString('en-US')} / ${c.levShort.toLocaleString('en-US')}`,
                    ]),
                ),
            );
        }
    }

    private renderBuzz(): void {
        const bundle = this.bundleCache.get(this.currentTicker) as {
            news?: Array<{ title: string; publisher: string; link: string; publishedAt: string }>;
            buzz?: Array<{ rank: number; ticker: string; name: string; mentions: number; upvotes: number; rank24hAgo: number }>;
        } | undefined;
        const summary = this.summaryResult();
        const cal = (summary.calendarEvents as { earnings?: { earningsDate?: Array<{ fmt?: string }> } } | undefined)?.earnings?.earningsDate ?? [];
        const calNote = cal.length > 0 ? `Next Earnings Window: ${cal.map((d) => d.fmt).filter(Boolean).join(' – ')}` : `Active Watch Ticker: ${this.currentTicker}`;
        this.appendNote(calNote);

        const news = bundle?.news ?? [];
        if (news.length > 0) {
            const nh = this.doc.createElement('div');
            nh.className = 'vela-mr-section-title';
            nh.textContent = `${this.currentTicker} Latest News & Catalysts`;
            this.bodyEl.appendChild(nh);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Headline', 'Publisher', 'Published'],
                    news.map((n) => {
                        const a = this.doc.createElement('a');
                        a.className = 'vela-mr-link';
                        a.href = n.link;
                        a.target = '_blank';
                        a.rel = 'noopener noreferrer';
                        a.textContent = n.title;
                        return [a, n.publisher || '—', n.publishedAt ? n.publishedAt.slice(0, 16).replace('T', ' ') : '—'];
                    }),
                ),
            );
        }

        const buzz = bundle?.buzz ?? [];
        if (buzz.length > 0) {
            const bh = this.doc.createElement('div');
            bh.className = 'vela-mr-section-title';
            bh.textContent = 'Retail Attention & Social Mention Rank (ApeWisdom / Reddit)';
            this.bodyEl.appendChild(bh);
            this.bodyEl.appendChild(
                this.makeTable(
                    ['Rank', 'Ticker', 'Name', 'Mentions', 'Upvotes', '24h Rank'],
                    buzz.slice(0, 15).map((b) => [
                        `#${b.rank}`,
                        b.ticker,
                        b.name,
                        String(b.mentions),
                        String(b.upvotes),
                        b.rank24hAgo ? `#${b.rank24hAgo}` : '—',
                    ]),
                ),
            );
        }
    }

    private summaryResult(): Record<string, unknown> {
        const bundle = this.bundleCache.get(this.currentTicker) as {
            summary?: { quoteSummary?: { result?: Array<Record<string, unknown>> } };
        } | undefined;
        return bundle?.summary?.quoteSummary?.result?.[0] ?? {};
    }

    private selectChartSymbol(symbol: string): void {
        this.currentTicker = resolveResearchTicker(symbol);
        this.opts.onSelectTicker?.(symbol);
        this.close();
    }

    private secLinkEl(url: string): HTMLAnchorElement {
        const a = this.doc.createElement('a');
        a.className = 'vela-mr-link';
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = 'sec.gov ↗';
        return a;
    }

    private appendNote(text: string): void {
        const el = this.doc.createElement('div');
        el.className = 'vela-mr-status';
        el.textContent = text;
        this.bodyEl.appendChild(el);
    }

    private makeTable(headers: readonly string[], rows: ReadonlyArray<ReadonlyArray<string | HTMLElement>>): HTMLTableElement {
        const table = this.doc.createElement('table');
        table.className = 'vela-mr-table';
        const thead = this.doc.createElement('thead');
        const trH = this.doc.createElement('tr');
        for (const h of headers) {
            const th = this.doc.createElement('th');
            th.textContent = h;
            trH.appendChild(th);
        }
        thead.appendChild(trH);
        const tbody = this.doc.createElement('tbody');
        for (const r of rows) {
            const tr = this.doc.createElement('tr');
            for (const cell of r) {
                const td = this.doc.createElement('td');
                if (typeof cell === 'string') td.textContent = cell;
                else td.appendChild(cell);
                tr.appendChild(td);
            }
            tbody.appendChild(tr);
        }
        table.append(thead, tbody);
        return table;
    }
}

function normalizeResearchTicker(raw: string): string {
    const u = raw.trim().toUpperCase();
    const idx = u.indexOf(':');
    return idx >= 0 ? u.slice(idx + 1) : u;
}

function resolveResearchTicker(symbol: string): string {
    const clean = normalizeResearchTicker(symbol);
    if (clean.endsWith('USDT') || clean.endsWith('-USD')) return 'AAPL';
    return clean || 'AAPL';
}

function fmtMoney(v: number | null | undefined): string {
    if (v == null || !Number.isFinite(v)) return '—';
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
    return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

function fmtShares(v: number | null | undefined): string {
    if (v == null || !Number.isFinite(v)) return '—';
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
    return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function fmtPct(v: number | null | undefined): string {
    if (v == null || !Number.isFinite(v)) return '—';
    return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function fmtPctAbs(v: number | null | undefined): string {
    if (v == null || !Number.isFinite(v)) return '—';
    return `${v.toFixed(2)}%`;
}

function fmtRatio(v: number | null | undefined): string {
    if (v == null || !Number.isFinite(v)) return '—';
    return v.toFixed(2);
}

function fmtMult(v: number | null | undefined): string {
    if (v == null || !Number.isFinite(v)) return '—';
    return `${v.toFixed(2)}x`;
}

function dirOf(v: number | null | undefined, threshold: number): 'up' | 'down' | null {
    if (v == null || !Number.isFinite(v)) return null;
    return v >= threshold ? 'up' : 'down';
}

function fmtOpt(v: unknown): string {
    return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '—';
}

function fmtOptPct(v: unknown): string {
    return typeof v === 'number' && Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : '—';
}

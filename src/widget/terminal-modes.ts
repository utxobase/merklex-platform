// Full-platform UI, icon, and surface overhaul for easter-egg terminal modes:
// - 'retro': 1980s CRT phosphor workstation (stepped pixel frames, scanline CRT sheen,
//   classic pixel-art 8-bit SVG icon pack across every bar and panel).
// - 'bloomberg': institutional amber-on-black terminal workstation (zero-radius grid
//   chrome, amber keycaps, dense tabular typography, crisp angular wireframe icons).
// - 'normal': cleanly restores default UI styles and standard vector icons.
import { css } from '@luxalgo/vela-ui/css';
import { iconMarkup } from '@luxalgo/vela-ui/icons';
import { t } from '@luxalgo/vela-ui/t';
import { injectChromeStyles } from '../ui/chromeStyles';

export type TerminalStyleMode = 'normal' | 'retro' | 'bloomberg';

const STYLE_ID = 'vela-terminal-modes';

const RETRO_SCANLINES_VALUE =
    'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0) 0px, rgba(0, 0, 0, 0) 2px, rgba(0, 0, 0, 0.24) 2px, rgba(0, 0, 0, 0.24) 4px)';
const RETRO_VIGNETTE_VALUE =
    'radial-gradient(ellipse at center, rgba(56, 255, 108, 0.05) 52%, rgba(0, 0, 0, 0.48) 100%)'; // palette-exempt: CRT phosphor vignette sheen
const RETRO_TEXT_GLOW = '0 0 6px rgba(56, 255, 108, 0.42)'; // palette-exempt: CRT phosphor text glow
const RETRO_STEPPED_BEVEL = '2px 2px 0 rgba(0, 229, 255, 0.28), inset 1px 1px 0 rgba(56, 255, 108, 0.35)'; // palette-exempt: 1980s pixel window bevel
const BLOOMBERG_PANEL_BORDER = 'rgba(255, 158, 27, 0.42)'; // palette-exempt: institutional amber frame border
const BLOOMBERG_FUNCTION_BAR = 'linear-gradient(180deg, rgba(255, 158, 27, 0.14) 0%, rgba(255, 158, 27, 0.03) 100%)'; // palette-exempt: amber terminal top highlight

const px16 = (body: string): string =>
    `<svg viewBox="0 0 16 16" width="1em" height="1em" shape-rendering="crispEdges" fill="currentColor" stroke="none">${body}</svg>`;

// 8-bit stepped pixel-art icons rendered on a 16x16 grid when 1980s Retro mode is active.
const RETRO_ICONS: Readonly<Record<string, string>> = {
    indicators: px16('<path d="M2 11h2v2H2zm2-2h2v2H4zm2-2h2v2H6zm2 2h2v2H8zm2-4h2v2h-2zm2-2h2v2h-2zM2 14h12v1H2z"/>'),
    undo: px16('<path d="M5 3h2v2H5zM3 5h2v2H3zM1 7h2v2H1zM3 9h2v2H3zM5 11h2v2H5zM5 7h7v2H5zM11 9h2v4h-2z"/>'),
    redo: px16('<path d="M9 3h2v2H9zM11 5h2v2h-2zM13 7h2v2h-2zM11 9h2v2h-2zM9 11h2v2H9zM4 7h7v2H4zM3 9h2v4H3z"/>'),
    replay: px16('<path d="M7 3h2v10H7zM5 5h2v6H5zM3 7h2v2H3zM13 3h2v10h-2zM11 5h2v6h-2zM9 7h2v2H9z"/>'),
    save: px16('<path d="M2 2h10v2H2zm10 2h2v10h-2zM2 4h2v10H2zm2 8h8v2H4zM5 3h4v3H5zM5 9h6v3H5z"/>'),
    'market-open': px16('<path d="M7 1h2v3H7zm0 11h2v3H7zM1 7h3v2H1zm11 0h3v2h-3zM5 5h6v6H5zM3 3h2v2H3zm8 0h2v2h-2zM3 11h2v2H3zm8 0h2v2h-2z"/>'),
    'market-closed': px16('<path d="M7 2h4v2H7zM5 4h2v2H5zM4 6h2v4H4zM5 10h2v2H5zM7 12h5v2H7zM10 10h3v2h-3z"/>'),
    bell: px16('<path d="M6 2h4v2H6zM4 4h2v6H4zM10 4h2v6h-2zM2 10h12v2H2zM6 12h4v2H6z"/>'),
    export: px16('<path d="M7 2h2v7H7zM5 7h2v2H5zm4 0h2v2H9zM7 9h2v2H7zM2 12h12v2H2z"/>'),
    camera: px16('<path d="M5 2h6v2H5zM2 4h12v9H2zm4 2v5h4V6zm1 1h2v3H7z"/>'),
    maximize: px16('<path d="M2 2h4v2H4v2H2zm8 0h4v4h-2V4h-2zM2 10h2v2h2v2H2zm10 0h2v4h-4v-2h2z"/>'),
    restore: px16('<path d="M4 2h2v4H2V4h2zm6 0h2v2h2v2h-4zM2 10h4v4H4v-2H2zm8 0h4v2h-2v2h-2z"/>'),
    user: px16('<path d="M6 2h4v4H6zM5 6h6v1H5zM3 9h10v2H3zm-1 2h12v3H2z"/>'),
    watchlist: px16('<path d="M2 3h2v2H2zm3 0h9v2H5zM2 7h2v2H2zm3 0h9v2H5zM2 11h2v2H2zm3 0h9v2H5z"/>'),
    news: px16('<path d="M2 2h12v12H2zm2 2v2h8V4zm0 4v2h5V8zm0 3v1h8v-1z"/>'),
    events: px16('<path d="M4 1h2v2H4zm6 0h2v2h-2zM2 3h12v2H2zm0 2h2v9H2zm10 0h2v9h-2zm-8 7h8v2H4zm2-5h4v4H6z"/>'),
    'pine-editor': px16('<path d="M2 3h12v2H2zm0 2h2v8H2zm10 0h2v8h-2zm-8 6h8v2H4zM6 7h2v2H6zm2 2h2v2H8z"/>'),
    gemini: px16('<path d="M7 1h2v14H7zM1 7h14v2H1zM4 4h2v2H4zm6 0h2v2h-2zM4 10h2v2H4zm6 0h2v2h-2z"/>'),
    playground: px16('<path d="M2 2h5v5H2zm7 0h5v5H9zM2 9h5v5H2zm8 1h2v4h-2zm2 1h2v2h-2z"/>'),
    snowflake: px16('<path d="M7 1h2v14H7zM1 7h14v2H1zM3 3h2v2H3zm8 0h2v2h-2zM3 11h2v2H3zm8 0h2v2h-2z"/>'),
    'easter-bunny': px16('<path d="M4 2h2v5H4zm6 0h2v5h-2zM3 7h10v6H3zm2 2v2h2V9zm4 0v2h2V9z"/>'),
    objects: px16('<path d="M4 2h8v2H4zM2 4h12v2H2zM3 7h10v2H3zM4 10h8v2H4zM5 13h6v1H5z"/>'),
    datawindow: px16('<path d="M2 2h12v12H2zm2 3v2h4V5zm0 3v2h8V8zm0 3v2h6v-2z"/>'),
    trash: px16('<path d="M5 2h6v2H5zM2 4h12v2H2zM4 6h2v8H4zm3 0h2v8H7zm3 0h2v8h-2z"/>'),
    'easter-egg': px16('<path d="M1 2h14v9H1zm2 2v5h10V4zm2 3h2v2H5zm4-2h2v2H9zM5 12h6v2H5z"/>'),
    plus: px16('<path d="M7 2h2v12H7zM2 7h12v2H2z"/>'),
    close: px16('<path d="M3 3h2v2H3zm8 0h2v2h-2zM5 5h2v2H5zm4 0h2v2H9zM7 7h2v2H7zM5 9h2v2H5zm4 0h2v2H9zM3 11h2v2H3zm8 0h2v2h-2z"/>'),
    'chevron-left': px16('<path d="M9 3h2v2H9zM7 5h2v2H7zM5 7h2v2H5zM7 9h2v2H7zM9 11h2v2H9z"/>'),
    'chevron-right': px16('<path d="M5 3h2v2H5zM7 5h2v2H7zM9 7h2v2H9zM7 9h2v2H7zM5 11h2v2H5z"/>'),
    'chevron-down': px16('<path d="M3 5h2v2H3zm8 0h2v2h-2zM5 7h2v2H5zm4 0h2v2H9zM7 9h2v2H7z"/>'),
    'chevron-up': px16('<path d="M7 5h2v2H7zM5 7h2v2H5zm4 0h2v2H9zM3 9h2v2H3zm8 0h2v2h-2z"/>'),
    search: px16('<path d="M4 2h5v2H4zM2 4h2v5H2zm7 0h2v5H9zM4 9h5v2H4zM9 9h2v2H9zm2 2h2v2h-2zm2 2h2v2h-2z"/>'),
    'style-candles': px16('<path d="M4 2h2v12H4zM3 5h4v6H3zM10 1h2v13h-2zM9 4h4v7H9z"/>'),
    'style-hollow': px16('<path d="M4 2h2v2H4zm0 9h2v3H4zM3 4h4v1H3zm0 5h4v1H3zM3 5h1v4H3zm3 0h1v4H6zM10 2h2v12h-2zM9 4h4v7H9z"/>'),
};

const blp16 = (body: string): string =>
    `<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter">${body}</svg>`;

// High-density wireframe terminal glyphs inspired by pro institutional terminal keycaps.
const BLOOMBERG_ICONS: Readonly<Record<string, string>> = {
    indicators: blp16('<path d="M1.5 13.5h13M2.5 10.5l3-4 2.5 2 3.5-5.5 2 2.5"/><rect x="10.5" y="2" width="2.5" height="2.5" fill="currentColor" stroke="none"/>'),
    undo: blp16('<path d="M5.5 3.5 2 6.5l3.5 3"/><path d="M2 6.5h9v5.5H7"/>'),
    redo: blp16('<path d="M10.5 3.5 14 6.5l-3.5 3"/><path d="M14 6.5H5v5.5h4"/>'),
    replay: blp16('<path d="M13.5 3.5v9L8.5 8zM7.5 3.5v9L2.5 8z" fill="currentColor"/>'),
    save: blp16('<path d="M2 2h9l3 3v9H2z"/><path d="M5 2v4h5V2M4.5 14v-4.5h7V14"/>'),
    'market-open': blp16('<rect x="2.5" y="2.5" width="11" height="11"/><path d="M5 8h6M8 5v6"/>'),
    'market-closed': blp16('<rect x="2.5" y="2.5" width="11" height="11"/><path d="M5.5 5.5h5v5h-5z" fill="currentColor" stroke="none"/>'),
    bell: blp16('<path d="M4 3h8v7H2.5v2h11v-2H12V3z"/><path d="M6.5 13h3"/>'),
    export: blp16('<path d="M8 2v8M5 7.5 8 10.5 11 7.5M2.5 11v2.5h11V11"/>'),
    camera: blp16('<rect x="2" y="4" width="12" height="9"/><path d="M5 4l1-2h4l1 2"/><rect x="6.2" y="6.8" width="3.6" height="3.6"/>'),
    maximize: blp16('<path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/>'),
    restore: blp16('<path d="M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4"/>'),
    user: blp16('<rect x="5.2" y="2.2" width="5.6" height="5.2"/><path d="M2.5 13.8V10h11v3.8"/>'),
    watchlist: blp16('<rect x="2" y="2" width="12" height="12"/><path d="M2 5.5h12M6 5.5V14M4 8.2h.5M4 11h.5M8 8.2h4M8 11h4"/>'),
    news: blp16('<rect x="2" y="2" width="12" height="12"/><path d="M4.2 5h7.6M4.2 8h7.6M4.2 11h4.6"/>'),
    events: blp16('<rect x="2" y="3" width="12" height="11"/><path d="M2 6.5h12M5 1.5v2M11 1.5v2M5 9.5h2.5v2H5z"/>'),
    'pine-editor': blp16('<rect x="1.8" y="2.2" width="12.4" height="11.6"/><path d="M4.5 6 7 8 4.5 10M8.2 10.5h3.5"/>'),
    gemini: blp16('<rect x="2" y="2" width="12" height="12"/><path d="M8 4v8M4 8h8M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6"/>'),
    playground: blp16('<rect x="2" y="2" width="5.2" height="5.2"/><rect x="8.8" y="2" width="5.2" height="5.2"/><rect x="2" y="8.8" width="5.2" height="5.2"/><rect x="8.8" y="8.8" width="5.2" height="5.2" fill="currentColor"/>'),
    snowflake: blp16('<path d="M8 1.5v13M2.4 4.8l11.2 6.4M13.6 4.8 2.4 11.2"/>'),
    'easter-bunny': blp16('<path d="M5.4 6.5 4.6 2.2h1.7L7 6.5M10.6 6.5l.8-4.3H9.7L9 6.5"/><rect x="3.8" y="6.5" width="8.4" height="7"/><path d="M6.2 9.8h1M8.8 9.8h1"/>'),
    objects: blp16('<rect x="2.2" y="2.5" width="11.6" height="3.2"/><rect x="2.2" y="6.8" width="11.6" height="3.2"/><rect x="2.2" y="11" width="11.6" height="2.6"/>'),
    datawindow: blp16('<rect x="2" y="2" width="12" height="12"/><path d="M2 5.2h12M7.8 5.2V14M4 8h2M4 11h2M9.5 8h2.5M9.5 11h2.5"/>'),
    trash: blp16('<path d="M2.5 4h11M6 4V2.2h4V4M4 4l.8 9.8h6.4L12 4M6.8 6.8v4.6M9.2 6.8v4.6"/>'),
    'easter-egg': blp16('<rect x="1.8" y="2.5" width="12.4" height="9"/><path d="M5 13.5h6M8 11.5v2M4 8.5l2.5-3L8.8 7.5 12 4.5"/>'),
    plus: blp16('<path d="M8 2.5v11M2.5 8h11"/>'),
    close: blp16('<path d="M3.2 3.2l9.6 9.6M12.8 3.2l-9.6 9.6"/>'),
    'chevron-left': blp16('<path d="M10.2 3.2 5.4 8l4.8 4.8"/>'),
    'chevron-right': blp16('<path d="M5.8 3.2 10.6 8l-4.8 4.8"/>'),
    'chevron-down': blp16('<path d="M3.2 5.8 8 10.6l4.8-4.8"/>'),
    'chevron-up': blp16('<path d="M3.2 10.2 8 5.4l4.8 4.8"/>'),
    search: blp16('<rect x="2.5" y="2.5" width="8" height="8"/><path d="M10.5 10.5l3.5 3.5"/>'),
    'mr-screener': blp16('<path d="M2 13.5h12M3 13.5V9h2.2v4.5M6.9 13.5V5.5h2.2v8M10.8 13.5V2.5H13v11"/>'),
    'mr-financials': blp16('<rect x="2.2" y="1.8" width="11.6" height="12.4"/><path d="M4.5 5h7M4.5 8h7M4.5 11h4.5"/>'),
    'mr-kpis': blp16('<path d="M2 12.5 5.8 8l2.6 2.5L13.5 4M10.5 4h3v3"/>'),
    'mr-quant': blp16('<rect x="2" y="2" width="12" height="12"/><path d="M3.5 11.2 6.5 7l2.2 2 3.8-4.8"/>'),
    'mr-valuation': blp16('<path d="M2 12.5L6.5 9 10 6.5 14 3"/><path d="M2 9.5l12-4" stroke-dasharray="1.8 1.5"/>'),
    'mr-ltpi': blp16('<path d="M2.2 12a5.8 5.8 0 0 1 11.6 0"/><path d="M8 12l3.2-4.4"/><rect x="7" y="11" width="2" height="2"/>'),
    'mr-wsa': blp16('<path d="M2 13.5h12M3.2 13.5V7l4.8-4.2L12.8 7v6.5M6.2 13.5V9.5h3.6v4"/>'),
    'mr-earnings': blp16('<rect x="2" y="3" width="12" height="11"/><path d="M2 6.5h12M5 1.5v2M11 1.5v2M5 9.5h6"/>'),
    'mr-options': blp16('<path d="M2 12.5C4.8 4.2 11.2 4.2 14 12.5M8 3v10.5"/>'),
    'mr-ownership': blp16('<rect x="3" y="2.5" width="4.5" height="4.5"/><path d="M1.8 13.5V9.5h7v4"/><rect x="10" y="4" width="3.5" height="3.5"/><path d="M9.5 13.5V10h4.5v3.5"/>'),
    'mr-filings': blp16('<path d="M3.5 1.8h6l3 3v9.4h-9z"/><path d="M9.5 1.8v3h3M5.5 8h5M5.5 11h3.5"/>'),
    'mr-macro': blp16('<rect x="2" y="2" width="12" height="12"/><path d="M2 8h12M8 2v12M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
    'mr-buzz': blp16('<path d="M9 1.5 3.5 9h4.2l-.9 5.5 5.7-7.5H8.3z"/>'),
    'mr-cloud': blp16('<path d="M4 12.2h8a2.5 2.5 0 0 0 .3-5 3.5 3.5 0 0 0-6.8-1 2.8 2.8 0 0 0-1.5 6z"/>'),
    'mr-reload': blp16('<path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.2v3.3h-3.3"/>'),
};

const CSS = css`@layer vela.chrome {

/* ── 1980s Retro CRT Workstation UI overhaul ── */
[data-vela-terminal-style='retro'] {
    font-family: ${t.font};
    text-shadow: var(--_vela-phosphor-glow, none);
}
[data-vela-terminal-style='retro'] button,
[data-vela-terminal-style='retro'] input,
[data-vela-terminal-style='retro'] textarea,
[data-vela-terminal-style='retro'] select {
    font-family: inherit;
    letter-spacing: 0.04em;
    border-radius: 0;
}
[data-vela-terminal-style='retro'] .vela-widget-topbar,
[data-vela-terminal-style='retro'] .vela-ws-tabs,
[data-vela-terminal-style='retro'] .vela-sidebar,
[data-vela-terminal-style='retro'] .vela-dock-panel,
[data-vela-terminal-style='retro'] .vela-bottombar {
    border-color: ${t.border.strong};
    background: ${t.surface.elev};
    box-shadow: ${t.shadow};
}
[data-vela-terminal-style='retro'] .vela-ws-grid {
    gap: 6px;
}
[data-vela-terminal-style='retro'] .vela-cell {
    border: 2px solid ${t.border};
    outline-width: 0;
    box-shadow: ${t.shadow};
}
[data-vela-terminal-style='retro'] .vela-cell[data-active='1'] {
    border-color: ${t.accent};
}
[data-vela-terminal-style='retro'] .vela-wt-tab,
[data-vela-terminal-style='retro'] .vela-widget-tool,
[data-vela-terminal-style='retro'] .vela-widget-symbol,
[data-vela-terminal-style='retro'] .vela-widget-tf,
[data-vela-terminal-style='retro'] .vela-widget-style,
[data-vela-terminal-style='retro'] .vela-widget-indicators,
[data-vela-terminal-style='retro'] .vela-widget-replay,
[data-vela-terminal-style='retro'] .vela-sidebar-btn,
[data-vela-terminal-style='retro'] .vela-topbar-scroll,
[data-vela-terminal-style='retro'] .vela-wt-marquee-chip {
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    border-radius: 0;
}
[data-vela-terminal-style='retro'] .vela-statusline {
    border-radius: 0;
    border: 1px solid ${t.border.strong};
    background: ${t.surface.sunken};
}
[data-vela-terminal-style='retro'] .vela-sl-avatar,
[data-vela-terminal-style='retro'] .vela-wl-icon,
[data-vela-terminal-style='retro'] .vela-sp-avatar,
[data-vela-terminal-style='retro'] .vela-ip-tile,
[data-vela-terminal-style='retro'] .vela-ip-body,
[data-vela-terminal-style='retro'] .vela-ip-searchrow,
[data-vela-terminal-style='retro'] .vela-sp-head,
[data-vela-terminal-style='retro'] .vela-sp-body-card {
    border-radius: 0;
    border-color: ${t.border.strong};
}
[data-vela-terminal-style='retro'] .vela-wt-tab[data-active='1'],
[data-vela-terminal-style='retro'] .vela-widget-tf[data-current='1'],
[data-vela-terminal-style='retro'] .vela-widget-style-chip[data-current='1'],
[data-vela-terminal-style='retro'] .vela-sidebar-btn[data-active='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    border-color: ${t.selected.bg};
    text-shadow: none;
}
[data-vela-terminal-style='retro'] .vela-widget-symbol,
[data-vela-terminal-style='retro'] .vela-dock-hdr,
[data-vela-terminal-style='retro'] .vela-wt-title {
    text-transform: uppercase;
}
[data-vela-terminal-style='retro'] .vela-dock-hdr {
    border-bottom: 2px solid ${t.border.strong};
    background: ${t.surface.overlay};
}
[data-vela-terminal-style='retro'] .vela-widget-easter-egg[data-active='1'] {
    background: ${t.accent};
    color: ${t.fg.onFill};
    outline: 2px solid ${t.selected.bg};
    outline-offset: -2px;
    text-shadow: none;
}

.vela-retro-crt-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: ${t.z.dialog};
    background-image: var(--_vela-crt-vignette, none), var(--_vela-crt-scanlines, none);
}

/* ── Bloomberg-style Institutional Pro Terminal UI overhaul ── */
[data-vela-terminal-style='bloomberg'] {
    font-family: ${t.font};
    font-variant-numeric: tabular-nums;
}
[data-vela-terminal-style='bloomberg'] button,
[data-vela-terminal-style='bloomberg'] input,
[data-vela-terminal-style='bloomberg'] textarea,
[data-vela-terminal-style='bloomberg'] select {
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    border-radius: 0;
}
[data-vela-terminal-style='bloomberg'] .vela-ws-tabs,
[data-vela-terminal-style='bloomberg'] .vela-widget-topbar {
    background-image: var(--_vela-blp-bar, none);
    border-color: var(--_vela-amber-border, ${t.border.strong});
}
[data-vela-terminal-style='bloomberg'] .vela-sidebar,
[data-vela-terminal-style='bloomberg'] .vela-dock-panel,
[data-vela-terminal-style='bloomberg'] .vela-bottombar {
    border-color: var(--_vela-amber-border, ${t.border.strong});
    background: ${t.surface.elev};
}
[data-vela-terminal-style='bloomberg'] .vela-ws-grid {
    gap: 2px;
    background: var(--_vela-amber-border, ${t.border.strong});
}
[data-vela-terminal-style='bloomberg'] .vela-cell {
    border-radius: 0;
    outline: 1px solid ${t.border};
}
[data-vela-terminal-style='bloomberg'] .vela-cell[data-active='1'] {
    outline: 2px solid ${t.accent};
    outline-offset: -2px;
}
[data-vela-terminal-style='bloomberg'] .vela-wt-tab,
[data-vela-terminal-style='bloomberg'] .vela-widget-tool,
[data-vela-terminal-style='bloomberg'] .vela-widget-symbol,
[data-vela-terminal-style='bloomberg'] .vela-widget-tf,
[data-vela-terminal-style='bloomberg'] .vela-widget-style,
[data-vela-terminal-style='bloomberg'] .vela-widget-indicators,
[data-vela-terminal-style='bloomberg'] .vela-widget-replay,
[data-vela-terminal-style='bloomberg'] .vela-topbar-scroll {
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    border-radius: 0;
}
[data-vela-terminal-style='bloomberg'] .vela-widget-symbol,
[data-vela-terminal-style='bloomberg'] .vela-dock-hdr,
[data-vela-terminal-style='bloomberg'] .vela-wt-title,
[data-vela-terminal-style='bloomberg'] .vela-sl-symbol,
[data-vela-terminal-style='bloomberg'] .vela-wl-ticker,
[data-vela-terminal-style='bloomberg'] .vela-sp-ticker,
[data-vela-terminal-style='bloomberg'] .vela-wt-mc-sym {
    text-transform: uppercase;
    letter-spacing: 0.05em;
}
[data-vela-terminal-style='bloomberg'] .vela-dock-hdr {
    background: var(--_vela-blp-bar, ${t.surface.overlay});
    border-bottom: 1px solid ${t.accent};
    color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-wt-tab[data-active='1'],
[data-vela-terminal-style='bloomberg'] .vela-widget-tf[data-current='1'],
[data-vela-terminal-style='bloomberg'] .vela-widget-style-chip[data-current='1'],
[data-vela-terminal-style='bloomberg'] .vela-sidebar-btn[data-active='1'],
[data-vela-terminal-style='bloomberg'] .vela-widget-easter-egg[data-active='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    border-color: ${t.selected.bg};
}

/* Institutional shared overlays, menus, tooltips, and statusline chrome */
[data-vela-terminal-style='bloomberg'] [data-slot='dialog-content'],
[data-vela-terminal-style='bloomberg'] [data-slot='popover-content'],
[data-vela-terminal-style='bloomberg'] [data-slot='dropdown-menu-content'],
[data-vela-terminal-style='bloomberg'] [data-slot='context-menu-content'],
[data-vela-terminal-style='bloomberg'] [data-slot='select-content'],
[data-vela-terminal-style='bloomberg'] [data-slot='tooltip-content'] {
    border-radius: 0;
    border-color: var(--_vela-amber-border, ${t.border.strong});
    background: ${t.bg};
    backdrop-filter: none;
}
[data-vela-terminal-style='bloomberg'] [data-slot='dialog-header'] {
    background: var(--_vela-blp-bar, ${t.surface.overlay});
    border-bottom: 1px solid ${t.accent};
    color: ${t.accent};
    text-transform: uppercase;
    letter-spacing: 0.06em;
}
[data-vela-terminal-style='bloomberg'] .vela-statusline {
    border-radius: 0;
    background: ${t.surface.sunken};
    border: 1px solid var(--_vela-amber-border, ${t.border.strong});
}
[data-vela-terminal-style='bloomberg'] .vela-statusline .vela-sl-avatar {
    border-radius: 0;
    border: 1px solid ${t.accent};
    background: ${t.surface.elev};
    color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-statusline .vela-sl-symbol {
    color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-wt-marquee {
    border-radius: 0;
}
[data-vela-terminal-style='bloomberg'] .vela-wt-marquee-chip,
[data-vela-terminal-style='bloomberg'] .vela-wt-marquee-empty {
    border-radius: 0;
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
}
[data-vela-terminal-style='bloomberg'] .vela-wt-mc-sym {
    color: ${t.accent};
}

/* Bloomberg Indicators Command Terminal (<INDD> / Community Scripts / Pine Editor) */
[data-vela-terminal-style='bloomberg'] .vela-ip-searchrow,
[data-vela-terminal-style='bloomberg'] .vela-ip-body,
[data-vela-terminal-style='bloomberg'] .vela-ip-oncard,
[data-vela-terminal-style='bloomberg'] .vela-ip-row,
[data-vela-terminal-style='bloomberg'] .vela-ip-tile,
[data-vela-terminal-style='bloomberg'] .vela-ip-badge,
[data-vela-terminal-style='bloomberg'] .vela-ip-pill,
[data-vela-terminal-style='bloomberg'] .vela-ip-hero-icon,
[data-vela-terminal-style='bloomberg'] .vela-ip-dmainbtn,
[data-vela-terminal-style='bloomberg'] .vela-ip-diconbtn,
[data-vela-terminal-style='bloomberg'] .vela-ip-slotpill,
[data-vela-terminal-style='bloomberg'] .vela-ip-kbd,
[data-vela-terminal-style='bloomberg'] .vela-ip-closebtn,
[data-vela-terminal-style='bloomberg'] .vela-ip-avatar {
    border-radius: 0;
    backdrop-filter: none;
}
[data-vela-terminal-style='bloomberg'] .vela-ip-searchrow,
[data-vela-terminal-style='bloomberg'] .vela-ip-body {
    background: ${t.bg};
    border: 1px solid var(--_vela-amber-border, ${t.border.strong});
    box-shadow: none;
}
[data-vela-terminal-style='bloomberg'] .vela-ip-tabsbar {
    background: var(--_vela-blp-bar, ${t.surface.overlay});
    border-bottom: 1px solid ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-ip-tabs[data-slot='tabs-list'] {
    border-radius: 0;
    background: ${t.surface.sunken};
    border: 1px solid ${t.border};
    padding: 2px;
}
[data-vela-terminal-style='bloomberg'] .vela-ip-tabs [data-slot='tabs-trigger'] {
    border-radius: 0;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-size: 11px;
    color: ${t.fg};
}
[data-vela-terminal-style='bloomberg'] .vela-ip-tabs [data-slot='tabs-trigger'][data-selected] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    box-shadow: none;
}
[data-vela-terminal-style='bloomberg'] .vela-ip-leftcard {
    border-inline-end: 1px solid ${t.border.strong};
}
[data-vela-terminal-style='bloomberg'] .vela-ip-group {
    color: ${t.accent};
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid ${t.border.soft};
}
[data-vela-terminal-style='bloomberg'] .vela-ip-oncard {
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.strong};
}
[data-vela-terminal-style='bloomberg'] .vela-ip-row {
    border-bottom: 1px solid ${t.border.soft};
}
[data-vela-terminal-style='bloomberg'] .vela-ip-row[data-selected='1'] {
    background: ${t.surface.elev};
    outline: 1px solid ${t.accent};
    outline-offset: -1px;
}
[data-vela-terminal-style='bloomberg'] .vela-ip-dmainbtn {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    text-transform: uppercase;
    letter-spacing: 0.05em;
}
[data-vela-terminal-style='bloomberg'] .vela-pe-panel-host .vela-pine-editor {
    background: ${t.bg};
    border-color: ${t.border.strong};
}

/* Bloomberg Coins / Watchlist & Symbol Screener (<WL> / <SECF>) */
[data-vela-terminal-style='bloomberg'] .vela-wl {
    background: ${t.bg};
}
[data-vela-terminal-style='bloomberg'] .vela-wl-tabs,
[data-vela-terminal-style='bloomberg'] .vela-wl-cols {
    background: var(--_vela-blp-bar, ${t.surface.overlay});
    border-bottom: 1px solid ${t.border.strong};
    color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-wl-search,
[data-vela-terminal-style='bloomberg'] .vela-wl-add-btn,
[data-vela-terminal-style='bloomberg'] .vela-wl-tab,
[data-vela-terminal-style='bloomberg'] .vela-wl-refresh,
[data-vela-terminal-style='bloomberg'] .vela-wl-add-sec-btn,
[data-vela-terminal-style='bloomberg'] .vela-wl-sec-input,
[data-vela-terminal-style='bloomberg'] .vela-wl-sec-confirm,
[data-vela-terminal-style='bloomberg'] .vela-wl-sec-cancel,
[data-vela-terminal-style='bloomberg'] .vela-wl-section-act,
[data-vela-terminal-style='bloomberg'] .vela-wl-icon,
[data-vela-terminal-style='bloomberg'] .vela-wl-change {
    border-radius: 0;
}
[data-vela-terminal-style='bloomberg'] .vela-wl-tab {
    text-transform: uppercase;
    letter-spacing: 0.05em;
    border: 1px solid transparent;
}
[data-vela-terminal-style='bloomberg'] .vela-wl-tab[data-active='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    border-color: ${t.selected.bg};
}
[data-vela-terminal-style='bloomberg'] .vela-wl-section-hdr {
    background: ${t.surface.sunken};
    border-bottom: 1px solid ${t.border.strong};
    color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-wl-row {
    border-bottom: 1px solid ${t.border.soft};
}
[data-vela-terminal-style='bloomberg'] .vela-wl-row[data-active='1'] {
    background: ${t.surface.elev};
    box-shadow: inset 3px 0 0 ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-wl-ticker {
    color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-sp-head,
[data-vela-terminal-style='bloomberg'] .vela-sp-body-card,
[data-vela-terminal-style='bloomberg'] .vela-sp-searchrow,
[data-vela-terminal-style='bloomberg'] .vela-sp-chip,
[data-vela-terminal-style='bloomberg'] .vela-sp-chip-av,
[data-vela-terminal-style='bloomberg'] .vela-sp-kbd,
[data-vela-terminal-style='bloomberg'] .vela-sp-close,
[data-vela-terminal-style='bloomberg'] .vela-sp-rail-btn,
[data-vela-terminal-style='bloomberg'] .vela-sp-favfilter,
[data-vela-terminal-style='bloomberg'] .vela-sp-row,
[data-vela-terminal-style='bloomberg'] .vela-sp-avatar,
[data-vela-terminal-style='bloomberg'] .vela-sp-badge,
[data-vela-terminal-style='bloomberg'] .vela-sp-wl-add,
[data-vela-terminal-style='bloomberg'] .vela-sp-expander,
[data-vela-terminal-style='bloomberg'] .vela-sp-venue-row {
    border-radius: 0;
    backdrop-filter: none;
}
[data-vela-terminal-style='bloomberg'] .vela-sp-head,
[data-vela-terminal-style='bloomberg'] .vela-sp-body-card {
    background: ${t.bg};
    border: 1px solid var(--_vela-amber-border, ${t.border.strong});
    box-shadow: none;
}
[data-vela-terminal-style='bloomberg'] .vela-sp-tabs [data-slot='tabs-trigger'] {
    border-radius: 0;
    text-transform: uppercase;
    letter-spacing: 0.05em;
}
[data-vela-terminal-style='bloomberg'] .vela-sp-tabs [data-slot='tabs-trigger'][data-selected] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
}
[data-vela-terminal-style='bloomberg'] .vela-sp-colhdr,
[data-vela-terminal-style='bloomberg'] .vela-sp-rail-hdr,
[data-vela-terminal-style='bloomberg'] .vela-sp-detail-sec {
    color: ${t.accent};
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid ${t.border.soft};
}
[data-vela-terminal-style='bloomberg'] .vela-sp-row {
    border-bottom: 1px solid ${t.border.soft};
}
[data-vela-terminal-style='bloomberg'] .vela-sp-row[data-highlighted] {
    background: ${t.surface.elev};
    outline: 1px solid ${t.accent};
    outline-offset: -1px;
}
[data-vela-terminal-style='bloomberg'] .vela-sp-ticker,
[data-vela-terminal-style='bloomberg'] .vela-sp-detail-sym {
    color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-sp-rail-btn[data-active='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
}

/* Bloomberg Bottombar & Market Research Terminal (<SECF> / <FA> / <ANR> / <ECO>) */
[data-vela-terminal-style='bloomberg'] .vela-widget-bottombar {
    background: ${t.bg};
    background-image: var(--_vela-blp-bar, none);
    border-top: 1px solid var(--_vela-amber-border, ${t.border.strong});
}
[data-vela-terminal-style='bloomberg'] .vela-bb-range,
[data-vela-terminal-style='bloomberg'] .vela-bb-tz,
[data-vela-terminal-style='bloomberg'] .vela-bb-session,
[data-vela-terminal-style='bloomberg'] .vela-bb-settings,
[data-vela-terminal-style='bloomberg'] .vela-bb-pine-btn {
    border-radius: 0;
}
[data-vela-terminal-style='bloomberg'] .vela-bb-tool {
    border-radius: 0;
    background: ${t.surface.sunken};
    border: 1px solid var(--_vela-amber-border, ${t.border.strong});
    color: ${t.accent};
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-weight: 700;
}
[data-vela-terminal-style='bloomberg'] .vela-bb-tool:hover {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    border-color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-bb-range[data-active='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-dialog[data-slot='dialog-content'] {
    border-radius: 0;
    border: 1px solid ${t.accent};
    background: ${t.bg};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-head {
    background: var(--_vela-blp-bar, ${t.surface.overlay});
    border-bottom: 1px solid ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-title {
    color: ${t.accent};
    text-transform: uppercase;
    letter-spacing: 0.07em;
}
[data-vela-terminal-style='bloomberg'] .vela-mr-ticker-input,
[data-vela-terminal-style='bloomberg'] .vela-mr-quote-badge,
[data-vela-terminal-style='bloomberg'] .vela-mr-btn,
[data-vela-terminal-style='bloomberg'] .vela-mr-pace,
[data-vela-terminal-style='bloomberg'] .vela-mr-close,
[data-vela-terminal-style='bloomberg'] .vela-mr-cloud-input,
[data-vela-terminal-style='bloomberg'] .vela-mr-card,
[data-vela-terminal-style='bloomberg'] .vela-mr-thesis-card,
[data-vela-terminal-style='bloomberg'] .vela-mr-val-wrap,
[data-vela-terminal-style='bloomberg'] .vela-mr-val-pill,
[data-vela-terminal-style='bloomberg'] .vela-mr-ltpi-card,
[data-vela-terminal-style='bloomberg'] .vela-mr-cloud-wrap,
[data-vela-terminal-style='bloomberg'] .vela-mr-cloud-chip,
[data-vela-terminal-style='bloomberg'] .vela-mr-custom-slot,
[data-vela-terminal-style='bloomberg'] .vela-mr-custom-name,
[data-vela-terminal-style='bloomberg'] .vela-mr-custom-z,
[data-vela-terminal-style='bloomberg'] .vela-mr-search-menu,
[data-vela-terminal-style='bloomberg'] .vela-mr-search-head,
[data-vela-terminal-style='bloomberg'] .vela-mr-search-item,
[data-vela-terminal-style='bloomberg'] .vela-mr-date-input {
    border-radius: 0;
    border-color: var(--_vela-amber-border, ${t.border.strong});
    background: ${t.surface.sunken};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-val-pill[data-active='1'] {
    background: ${t.accent};
    color: ${t.bg};
    border-color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-tabsbar {
    background: ${t.bg};
    border-bottom: 1px solid var(--_vela-amber-border, ${t.border.strong});
}
[data-vela-terminal-style='bloomberg'] .vela-mr-tabs [data-slot='tabs-trigger'] {
    border-radius: 0;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: ${t.fg};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-tabs [data-slot='tabs-trigger'][data-selected] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-btn[data-active='1'] {
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    border-color: ${t.accent};
}
[data-vela-terminal-style='bloomberg'] .vela-mr-section-title,
[data-vela-terminal-style='bloomberg'] .vela-mr-card-k {
    color: ${t.accent};
    letter-spacing: 0.06em;
}
[data-vela-terminal-style='bloomberg'] .vela-mr-table th {
    background: var(--_vela-blp-bar, ${t.surface.overlay});
    color: ${t.accent};
    border-bottom: 1px solid ${t.accent};
    letter-spacing: 0.06em;
}
[data-vela-terminal-style='bloomberg'] .vela-mr-table td {
    border-bottom: 1px solid ${t.border.soft};
}

}`;

export const RETRO_SIDEBAR_COLORS = {
    odd: '#00e5ff', // palette-exempt: 1980s retro cyan sidebar accent
    even: '#38ff6c', // palette-exempt: 1980s retro phosphor green sidebar accent
} as const;

export const BLOOMBERG_SIDEBAR_COLORS = {
    odd: '#ff9e1b', // palette-exempt: institutional amber sidebar accent
    even: '#ffd180', // palette-exempt: bright amber sidebar accent
} as const;

const modeObservers = new WeakMap<HTMLElement, { observer: MutationObserver; mode: TerminalStyleMode }>();

function swapIconsInSubtree(container: HTMLElement, mode: TerminalStyleMode): void {
    const pack = mode === 'retro' ? RETRO_ICONS : mode === 'bloomberg' ? BLOOMBERG_ICONS : null;
    const nodes = container.querySelectorAll<HTMLElement>('.vela-icon[data-icon]');
    for (const el of nodes) {
        const id = el.dataset.icon;
        if (!id) continue;
        const markup = pack?.[id] ?? iconMarkup(id);
        if (markup && el.dataset.velaAppliedIconMode !== mode) {
            el.innerHTML = markup;
            if (mode === 'normal') delete el.dataset.velaAppliedIconMode;
            else el.dataset.velaAppliedIconMode = mode;
        } else if (markup && mode === 'normal' && el.dataset.velaAppliedIconMode) {
            el.innerHTML = markup;
            delete el.dataset.velaAppliedIconMode;
        }
    }
}

function attachModeObserver(root: HTMLElement, mode: TerminalStyleMode): void {
    const prev = modeObservers.get(root);
    if (mode === 'normal') {
        prev?.observer.disconnect();
        modeObservers.delete(root);
        swapIconsInSubtree(root, 'normal');
        return;
    }
    if (prev && prev.mode === mode) {
        swapIconsInSubtree(root, mode);
        return;
    }
    prev?.observer.disconnect();
    swapIconsInSubtree(root, mode);
    if (typeof MutationObserver === 'undefined') return;
    let queued = false;
    const observer = new MutationObserver(() => {
        if (queued) return;
        queued = true;
        queueMicrotask(() => {
            queued = false;
            const current = modeObservers.get(root)?.mode;
            if (current && current !== 'normal') swapIconsInSubtree(root, current);
        });
    });
    observer.observe(root, { childList: true, subtree: true });
    modeObservers.set(root, { observer, mode });
}

/** Derive the terminal easter-egg mode corresponding to an active theme id. */
export function terminalModeOfThemeId(themeId: string): TerminalStyleMode {
    if (themeId === 'retro') return 'retro';
    if (themeId === 'bloomberg') return 'bloomberg';
    return 'normal';
}

/**
 * Apply or clear platform-wide Retro CRT / Amber Terminal UI, icon sets, and overlays on the
 * workspace root cleanly.
 */
export function syncTerminalStyleRoot(root: HTMLElement, mode: TerminalStyleMode): void {
    injectChromeStyles(STYLE_ID, CSS, root.ownerDocument);
    const existingOverlay = root.querySelector<HTMLElement>('.vela-retro-crt-overlay');

    if (mode === 'retro') {
        root.dataset.velaTerminalStyle = 'retro';
        root.style.setProperty('--_vela-crt-scanlines', RETRO_SCANLINES_VALUE);
        root.style.setProperty('--_vela-crt-vignette', RETRO_VIGNETTE_VALUE);
        root.style.setProperty('--_vela-phosphor-glow', RETRO_TEXT_GLOW);
        root.style.setProperty('--_vela-retro-bevel', RETRO_STEPPED_BEVEL);
        root.style.removeProperty('--_vela-amber-border');
        root.style.removeProperty('--_vela-blp-bar');
        if (!existingOverlay) {
            const crt = root.ownerDocument.createElement('div');
            crt.className = 'vela-retro-crt-overlay';
            crt.setAttribute('aria-hidden', 'true');
            root.appendChild(crt);
        }
        attachModeObserver(root, 'retro');
        return;
    }

    if (mode === 'bloomberg') {
        root.dataset.velaTerminalStyle = 'bloomberg';
        root.style.setProperty('--_vela-amber-border', BLOOMBERG_PANEL_BORDER);
        root.style.setProperty('--_vela-blp-bar', BLOOMBERG_FUNCTION_BAR);
        root.style.removeProperty('--_vela-crt-scanlines');
        root.style.removeProperty('--_vela-crt-vignette');
        root.style.removeProperty('--_vela-phosphor-glow');
        root.style.removeProperty('--_vela-retro-bevel');
        existingOverlay?.remove();
        attachModeObserver(root, 'bloomberg');
        return;
    }

    delete root.dataset.velaTerminalStyle;
    root.style.removeProperty('--_vela-crt-scanlines');
    root.style.removeProperty('--_vela-crt-vignette');
    root.style.removeProperty('--_vela-phosphor-glow');
    root.style.removeProperty('--_vela-retro-bevel');
    root.style.removeProperty('--_vela-amber-border');
    root.style.removeProperty('--_vela-blp-bar');
    existingOverlay?.remove();
    attachModeObserver(root, 'normal');
}

// Indicator picker — command-palette modal dialog over the widget's indicator manifest:
// top search bar with shortcut cap and live slot counter, centered pill filter tabs
// (All / Built-in / My scripts / Favorites), and a two-pane split body (left scrollable
// indicator cards + On-Chart summary card, right indicator preview & information card).
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import { Dialog } from '@luxalgo/vela-ui/dialog';
import { createTabs, type TabsHandle } from '@luxalgo/vela-ui/tabs';
import { injectChromeStyles } from '../ui/chromeStyles';
import { attachDockMagnify, type DockMagnifyHandle } from '../ui/dockMagnify';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';

function registerPickerIcons(): void {
    if (!iconMarkup('ip-code')) {
        registerIcon('ip-code', svg16('<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/><path d="m9 3.5-2 9"/>'));
    }
    if (!iconMarkup('ip-check')) {
        registerIcon('ip-check', svg16('<path d="M3.2 8.4 6.5 11.7 13 4.8"/>'));
    }
    if (!iconMarkup('ip-star')) {
        registerIcon('ip-star', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M8 2l1.85 3.75 4.15.6-3 2.92.71 4.13L8 11.45 4.29 13.4 5 9.27 2 6.35l4.15-.6z"/></svg>');
    }
    if (!iconMarkup('ip-star-on')) {
        registerIcon('ip-star-on', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" stroke="none"><path d="M8 1.8l1.9 3.85 4.25.62-3.07 2.99.72 4.24L8 11.5l-3.8 2 .72-4.24-3.07-2.99 4.25-.62z"/></svg>');
    }
    if (!iconMarkup('ip-export')) {
        registerIcon('ip-export', svg16('<path d="M8 2.5v8M5 7.5 8 10.5l3-3"/><path d="M2.5 10.5v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2.5"/>'));
    }
}

registerPickerIcons();

const FAV_STORAGE_KEY = 'vela-indicator-favorites-v1';

function readFavoriteIndicators(): Set<string> {
    try {
        if (typeof localStorage === 'undefined') return new Set();
        const raw = localStorage.getItem(FAV_STORAGE_KEY);
        if (!raw) return new Set();
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
    } catch {
        return new Set();
    }
}

function writeFavoriteIndicators(favs: Set<string>): void {
    try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...favs]));
    } catch {
        /* ignore quota errors */
    }
}

export interface IndicatorRow {
    /** The name the picker shows, in the shell's language. */
    name: string;
    /** Other names search matches: the English name when {@link name} is a translation, and
     *  the short title (`RSI`) in both languages. A reader of any language still finds an
     *  indicator by the names its literature uses. */
    aliases?: readonly string[];
    language?: string;
    category?: string;
    /** Core-computed (native) indicator — accent styling + 'native' routing. */
    native?: boolean;
    /** Native type id (routing key for add/remove). */
    nativeType?: string;
    /** Beta badge (native catalog flag). */
    beta?: boolean;
    /** Community library PineScript indicator (grouped in the separate Communities section). */
    community?: boolean;
    /** Optional community script creator handle. */
    author?: string;
    /** Optional summary shown in the detail inspector. */
    description?: string;
    /** Saved user script that can be deleted from the library list. */
    removable?: boolean;
    /** Optional script source code (enables direct Pine Script export from picker). */
    source?: string;
}

const TEXT = {
    title: msg('widget.indicatorPicker.title', 'Indicators'),
    search: msg('widget.indicatorPicker.search', 'What do you want to add?'),
    shortcutHint: msg('widget.indicatorPicker.shortcutHint', '/ from anywhere'),
    activeBadge: msg('widget.indicatorPicker.activeBadge', '{count} active'),
    tabAll: msg('widget.indicatorPicker.tab.all', 'All'),
    tabBuiltin: msg('widget.indicatorPicker.tab.builtin', 'Built-in'),
    tabCommunities: msg('widget.indicatorPicker.tab.communities', 'Communities'),
    tabMine: msg('widget.indicatorPicker.tab.mine', 'Mine'),
    tabFavorites: msg('widget.indicatorPicker.tab.favorites', 'Favorites'),
    beta: msg('widget.indicatorPicker.beta', 'beta'),
    remove: msg('widget.indicatorPicker.remove', 'Remove'),
    onChart: msg('widget.indicatorPicker.onChart', 'On chart · {count}'),
    onChartSub: msg('widget.indicatorPicker.onChartSub', 'Live indicators mounted right now'),
    general: msg('widget.indicatorPicker.general', 'General'),
    communities: msg('widget.indicatorPicker.communities', 'Communities'),
    communityLabel: msg('widget.indicatorPicker.communityLabel', 'Community'),
    myScriptsLabel: msg('widget.indicatorPicker.myScripts', 'My scripts'),
    builtInLabel: msg('widget.indicatorPicker.builtIn', 'Built-in'),
    addBtn: msg('widget.indicatorPicker.add', 'Add'),
    addedBtn: msg('widget.indicatorPicker.added', 'Added'),
    infoHeading: msg('widget.indicatorPicker.infoHeading', 'Information'),
    infoSource: msg('widget.indicatorPicker.infoSource', 'Source'),
    infoAuthor: msg('widget.indicatorPicker.infoAuthor', 'Author'),
    infoLanguage: msg('widget.indicatorPicker.infoLanguage', 'Language'),
    infoCategory: msg('widget.indicatorPicker.infoCategory', 'Category'),
    infoStatus: msg('widget.indicatorPicker.infoStatus', 'Status'),
    statusActive: msg('widget.indicatorPicker.statusActive', 'Added'),
    statusReady: msg('widget.indicatorPicker.statusReady', 'Available'),
    langVela: msg('widget.indicatorPicker.langVela', 'Merkle'),
    langPine: msg('widget.indicatorPicker.langPine', 'PineScript'),
    langTs: msg('widget.indicatorPicker.langTs', 'TypeScript'),
    favToggle: msg('widget.indicatorPicker.favToggle', 'Toggle favorite'),
    exportPine: msg('widget.indicatorPicker.exportPine', 'Export Pine Script (.txt)'),
    closeLabel: msg('widget.indicatorPicker.close', 'Close'),
    noMatch: msg('widget.indicatorPicker.noMatch', 'No indicators match.'),
    empty: msg('widget.indicatorPicker.empty', 'No indicators in the manifest.'),
};

/** The category of a row that declares none (an identity: the heading shows {@link TEXT.general}). */
const GENERAL = 'General';
const COMMUNITIES_SECTION = '__communities__';

type PickerTab = 'all' | 'builtin' | 'communities' | 'mine' | 'favorites';

const STYLE_ID = 'vela-widget-indpicker';
const CSS = css`@layer vela.chrome {

.vela-ip-dialog[data-slot='dialog-content'] {
    width: min(94vw, 860px);
    max-width: min(94vw, 860px);
    max-height: min(86vh, 660px);
    background: transparent;
    border: none;
    box-shadow: none;
    border-radius: 0;
    overflow: visible;
}
.vela-ip-dialog [data-slot='dialog-header'] {
    display: none;
}
.vela-ip-dialog [data-slot='dialog-body'][data-flush] {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 0;
    background: transparent;
    overflow: visible;
}
[data-layout='mobile'] .vela-ip-dialog[data-slot='dialog-content'] {
    width: 100%;
    max-width: 100%;
    max-height: 100%;
    background: ${t.bg};
}
[data-layout='mobile'] .vela-ip-dialog [data-slot='dialog-body'][data-flush] {
    gap: 8px;
    padding: 8px;
    overflow: hidden;
}
.vela-ip-searchrow {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 52px;
    padding-block: 0;
    padding-inline: 16px 12px;
    background: color-mix(in srgb, ${t.surface} 78%, ${t.surface.elev});
    backdrop-filter: blur(26px) saturate(1.45);
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 12%, ${t.border});
    border-radius: ${t.radius.lg};
    box-shadow: ${t.shadow.dialog};
    transition: border-color ${t.dur.fast} ${t.ease}, outline-color ${t.dur.fast} ${t.ease};
}
.vela-ip-searchrow:focus-within {
    border-color: ${t.accent};
    outline: 3px solid color-mix(in srgb, ${t.accent} 22%, transparent);
}
.vela-ip-searchicon { color: ${t.fg.muted}; flex: none; transition: color ${t.dur.fast} ${t.ease}; }
.vela-ip-searchrow:focus-within > .vela-ip-searchicon { color: ${t.accent}; }
.vela-ip-body {
    flex: 1 1 auto;
    height: min(68vh, 520px);
    min-height: 340px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: color-mix(in srgb, ${t.surface} 84%, ${t.bg});
    backdrop-filter: blur(26px) saturate(1.4);
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 11%, ${t.border});
    border-radius: ${t.radius.lg};
    box-shadow: ${t.shadow.dialog};
}
[data-layout='mobile'] .vela-ip-body {
    height: auto;
    min-height: 0;
}
.vela-ip-search {
    flex: 1 1 auto;
    min-width: 0;
    background: transparent;
    color: ${t.fg.bright};
    border: none;
    font-size: 14.5px;
    letter-spacing: -0.01em;
    outline: 2px solid transparent;
}
.vela-ip-search::placeholder { color: ${t.fg.muted}; }
.vela-ip-kbd {
    flex: none;
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 999px;
    background: color-mix(in srgb, ${t.fg.bright} 6%, ${t.surface.elev});
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 10%, ${t.border.soft});
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 600;
}
.vela-ip-slotpill {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 999px;
    background: color-mix(in srgb, ${t.accent} 14%, ${t.surface.elev});
    border: 1px solid color-mix(in srgb, ${t.accent} 28%, ${t.border.soft});
    color: ${t.fg.bright};
    font-size: 11.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
}
.vela-ip-closebtn {
    all: unset;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: color-mix(in srgb, ${t.fg.bright} 6%, transparent);
    color: ${t.fg.muted};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-closebtn:hover { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-ip-closebtn:active { transform: scale(0.92); }
.vela-ip-closebtn[data-dock-mag='1'] { transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}; }
.vela-ip-tabsbar {
    display: flex;
    justify-content: center;
    align-items: center;
    flex: none;
    padding: 10px 14px;
    background: color-mix(in srgb, ${t.surface.sunken} 75%, transparent);
    border-bottom: 1px solid color-mix(in srgb, ${t.fg.bright} 7%, transparent);
}
.vela-ip-tabs[data-slot='tabs-list'] {
    padding: 3px;
    border-radius: 999px;
    background: color-mix(in srgb, ${t.fg.bright} 5%, ${t.surface});
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 8%, ${t.border.soft});
    gap: 2px;
}
.vela-ip-tabs [data-slot='tabs-trigger'] {
    height: 28px;
    padding: 0 14px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-tabs [data-slot='tabs-trigger'][data-dock-mag='1'] {
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-ip-tabs [data-slot='tabs-trigger'][data-selected] {
    background: ${t.fg.bright};
    color: ${t.bg};
    box-shadow: ${t.shadow};
}
.vela-ip-split {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(250px, 0.85fr);
    gap: 0;
}
[data-layout='mobile'] .vela-ip-split {
    grid-template-columns: minmax(0, 1fr);
}
.vela-ip-leftcard {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: transparent;
    border-inline-end: 1px solid ${t.border.soft};
    overflow: hidden;
}
[data-layout='mobile'] .vela-ip-leftcard {
    border-inline-end: none;
}
.vela-ip-list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.vela-ip-oncard {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px;
    margin-bottom: 8px;
    border-radius: ${t.radius.lg};
    background: color-mix(in srgb, ${t.fg.bright} 3%, ${t.surface.sunken});
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 8%, ${t.border.soft});
}
.vela-ip-group {
    color: ${t.fg.muted};
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 8px 4px 4px;
}
.vela-ip-oncard .vela-ip-group { padding-top: 2px; }
.vela-ip-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: ${t.radius.lg};
    border: 1px solid transparent;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-row:hover { background: color-mix(in srgb, ${t.fg.bright} 5%, ${t.hover}); }
.vela-ip-row:active { transform: scale(0.992); }
.vela-ip-row[data-selected='1'] {
    background: color-mix(in srgb, ${t.accent} 10%, ${t.surface.elev});
    border-color: color-mix(in srgb, ${t.accent} 34%, ${t.border.strong});
}
.vela-ip-tile {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: ${t.radius.md};
    background: color-mix(in srgb, ${t.up} 14%, ${t.surface.sunken});
    border: 1px solid color-mix(in srgb, ${t.up} 26%, ${t.border});
    color: ${t.up};
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.vela-ip-tile[data-native='1'] {
    background: color-mix(in srgb, ${t.accent} 14%, ${t.surface.sunken});
    border-color: color-mix(in srgb, ${t.accent} 28%, ${t.border});
    color: ${t.accent};
}
.vela-ip-tile[data-community='1'] {
    background: color-mix(in srgb, ${t.highlight} 15%, ${t.surface.sunken});
    border-color: color-mix(in srgb, ${t.highlight} 32%, ${t.border});
    color: ${t.highlight};
}
.vela-ip-ddesc {
    font-size: 12px;
    line-height: 1.45;
    color: ${t.fg.muted};
}
.vela-ip-row-meta {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.vela-ip-headgroup {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
}
.vela-ip-headgroup[data-dock-mag='1'] {
    position: relative;
}
.vela-ip-name {
    font-weight: 600;
    color: ${t.fg.bright};
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-ip-sub {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: ${t.fg.muted};
}
.vela-ip-avatar {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: ${t.surface.elev};
    border: 1px solid ${t.border};
    color: ${t.fg.bright};
    font-size: 8.5px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
}
.vela-ip-badge {
    flex: none;
    padding: 1px 6px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.border};
    color: ${t.accent};
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
}
.vela-ip-pill {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 12px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 12%, ${t.border});
    background: color-mix(in srgb, ${t.fg.bright} 6%, ${t.surface.sunken});
    color: ${t.fg.bright};
    font-size: 11.5px;
    font-weight: 600;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-row:hover .vela-ip-pill:not([data-added='1']) {
    background: ${t.fg.bright};
    border-color: ${t.fg.bright};
    color: ${t.bg};
}
.vela-ip-pill[data-added='1'] {
    background: color-mix(in srgb, ${t.up} 14%, ${t.surface.elev});
    border-color: color-mix(in srgb, ${t.up} 34%, ${t.border.strong});
    color: ${t.up};
}
.vela-ip-star {
    all: unset;
    box-sizing: border-box;
    width: 26px;
    height: 26px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: ${t.fg.muted};
    border-radius: 999px;
    border: 1px solid transparent;
    opacity: 0.7;
    transition:
        background ${t.dur.fast} ${t.ease},
        border-color ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        opacity ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-ip-star:hover {
    color: ${t.fg.bright};
    background: ${t.surface.sunken};
    border-color: ${t.border};
    opacity: 1;
}
.vela-ip-star:active { transform: scale(0.92); }
.vela-ip-row:hover .vela-ip-star { opacity: 1; }
.vela-ip-star[data-active='1'] {
    color: ${t.accent};
    opacity: 1;
}
.vela-ip-star .vela-icon, .vela-ip-star svg { width: 14px; height: 14px; }
.vela-ip-trash {
    all: unset;
    box-sizing: border-box;
    width: 26px;
    height: 26px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: ${t.fg.muted};
    border-radius: 999px;
    border: 1px solid ${t.border.soft};
    background: ${t.surface.sunken};
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-trash:hover { color: ${t.down}; border-color: ${t.border}; background: ${t.hover}; }
.vela-ip-trash:active { transform: scale(0.92); }
.vela-ip-detail {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    background: color-mix(in srgb, ${t.surface.sunken} 82%, transparent);
    overflow-y: auto;
}
[data-layout='mobile'] .vela-ip-detail {
    display: none;
}
.vela-ip-hero {
    height: 136px;
    border-radius: ${t.radius.lg};
    background: radial-gradient(circle at top, color-mix(in srgb, ${t.accent} 10%, ${t.surface}), ${t.surface.sunken});
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 8%, ${t.border.soft});
    box-shadow: ${t.shadow};
    display: flex;
    align-items: center;
    justify-content: center;
}
.vela-ip-hero-icon {
    width: 50px;
    height: 50px;
    border-radius: ${t.radius.lg};
    background: color-mix(in srgb, ${t.up} 16%, ${t.surface});
    border: 1px solid color-mix(in srgb, ${t.up} 30%, ${t.border});
    color: ${t.up};
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.vela-ip-hero-icon[data-native='1'] {
    background: color-mix(in srgb, ${t.accent} 14%, ${t.surface});
    border-color: color-mix(in srgb, ${t.accent} 30%, ${t.border});
    color: ${t.accent};
}
.vela-ip-hero-icon[data-community='1'] {
    background: color-mix(in srgb, ${t.highlight} 16%, ${t.surface});
    border-color: color-mix(in srgb, ${t.highlight} 32%, ${t.border});
    color: ${t.highlight};
}
.vela-ip-hero-icon svg { width: 24px; height: 24px; }
.vela-ip-dtitle {
    font-size: 16px;
    font-weight: 700;
    letter-spacing: -0.015em;
    color: ${t.fg.bright};
    line-height: 1.3;
    overflow-wrap: anywhere;
}
.vela-ip-dactions {
    display: flex;
    align-items: center;
    gap: 8px;
}
.vela-ip-dmainbtn {
    all: unset;
    box-sizing: border-box;
    flex: 1 1 auto;
    height: 36px;
    padding: 0 16px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: ${t.fg.bright};
    color: ${t.bg};
    font-size: 12.5px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    cursor: pointer;
    transition: opacity ${t.dur.fast} ${t.ease}, background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-dmainbtn:hover { opacity: 0.92; }
.vela-ip-dmainbtn[data-added='1'] {
    background: color-mix(in srgb, ${t.up} 14%, ${t.surface.elev});
    color: ${t.up};
    border-color: color-mix(in srgb, ${t.up} 36%, ${t.border.strong});
}
.vela-ip-dmainbtn[data-added='1']:hover { opacity: 1; background: color-mix(in srgb, ${t.up} 20%, ${t.hover.strong}); }
.vela-ip-dmainbtn:active { transform: scale(0.97); }
.vela-ip-diconbtn {
    all: unset;
    box-sizing: border-box;
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: 999px;
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.muted};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-diconbtn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-ip-diconbtn:active { transform: scale(0.94); }
.vela-ip-diconbtn[data-active='1'] { color: ${t.accent}; border-color: ${t.border.strong}; }
.vela-ip-dinfo-hdr {
    font-size: 12.5px;
    font-weight: 700;
    color: ${t.fg.bright};
    padding-top: 4px;
}
.vela-ip-dkv {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 0;
    border-bottom: 1px solid ${t.border.faint};
    font-size: 12px;
}
.vela-ip-dk { color: ${t.fg.muted}; }
.vela-ip-dv { color: ${t.fg.bright}; font-weight: 600; }
.vela-ip-empty { padding: ${t.space[4]}; color: ${t.fg.muted}; text-align: center; font-size: 13px; }

}`;

export interface IndicatorPickerOptions {
    /** The manifest library — clicking a row ADDS an instance (repeatable). */
    library: () => readonly IndicatorRow[];
    /** The live instances on the chart — the trash removes one. */
    onChart: () => readonly IndicatorRow[];
    onAdd: (libraryIndex: number) => void;
    onRemove: (instanceIndex: number) => void;
    onRemoveLibrary?: (libraryIndex: number) => void;
    onExport?: (row: IndicatorRow) => void;
    onOpenChange?: (open: boolean) => void;
    host?: HTMLElement;
    /** The shell's translator. Absent: English. */
    i18n?: Translator;
}

export class IndicatorPicker {
    private readonly dialog: Dialog;
    private readonly list: HTMLElement;
    private readonly detailEl: HTMLElement;
    private readonly search: HTMLInputElement;
    private readonly kbdHintEl: HTMLElement;
    private readonly slotPillEl: HTMLElement;
    private readonly closeBtn: HTMLButtonElement;
    private readonly tabs: TabsHandle;
    private readonly opts: IndicatorPickerOptions;
    private readonly listDockMag: DockMagnifyHandle;
    private readonly tabsDockMag: DockMagnifyHandle;
    private readonly headDockMag: DockMagnifyHandle;
    private activeTab: PickerTab = 'all';
    private favorites = readFavoriteIndicators();
    private selectedLibraryIndex: number | null = null;
    private isOpen = false;

    constructor(opts: IndicatorPickerOptions) {
        this.opts = opts;
        const doc = (opts.host ?? document.body).ownerDocument;
        injectChromeStyles(STYLE_ID, CSS, doc);

        this.search = doc.createElement('input');
        this.search.className = 'vela-ip-search';
        this.search.placeholder = this.t(TEXT.search);
        this.search.spellcheck = false;
        this.search.addEventListener('input', () => this.refresh());

        this.kbdHintEl = doc.createElement('span');
        this.kbdHintEl.className = 'vela-ip-kbd';
        this.kbdHintEl.textContent = this.t(TEXT.shortcutHint);

        this.slotPillEl = doc.createElement('span');
        this.slotPillEl.className = 'vela-ip-slotpill';
        this.slotPillEl.textContent = this.t(TEXT.activeBadge, { count: 0 });

        this.closeBtn = doc.createElement('button');
        this.closeBtn.type = 'button';
        this.closeBtn.className = 'vela-ip-closebtn';
        this.closeBtn.appendChild(iconEl('close', doc));
        this.closeBtn.setAttribute('aria-label', this.t(TEXT.closeLabel));
        this.closeBtn.addEventListener('click', () => this.close());

        const searchIcon = iconEl('search', doc);
        searchIcon.classList.add('vela-ip-searchicon');
        const searchRow = doc.createElement('div');
        searchRow.className = 'vela-ip-searchrow';
        searchRow.append(searchIcon, this.search, this.kbdHintEl, this.slotPillEl, this.closeBtn);

        this.tabs = createTabs({
            variant: 'filled',
            className: 'vela-ip-tabs',
            items: this.tabItems(),
            defaultValue: this.activeTab,
            onValueChange: (val) => {
                this.activeTab = val as PickerTab;
                this.refresh();
            },
        });
        const tabsBar = doc.createElement('div');
        tabsBar.className = 'vela-ip-tabsbar';
        tabsBar.appendChild(this.tabs.el);

        this.list = doc.createElement('div');
        this.list.className = 'vela-ip-list';
        const leftCard = doc.createElement('div');
        leftCard.className = 'vela-ip-leftcard';
        leftCard.appendChild(this.list);

        this.detailEl = doc.createElement('div');
        this.detailEl.className = 'vela-ip-detail';

        const split = doc.createElement('div');
        split.className = 'vela-ip-split';
        split.append(leftCard, this.detailEl);

        const bodyCard = doc.createElement('div');
        bodyCard.className = 'vela-ip-body';
        bodyCard.append(tabsBar, split);

        this.dialog = new Dialog({
            title: this.t(TEXT.title),
            ...(opts.i18n ? { i18n: opts.i18n } : {}),
            host: opts.host,
            className: 'vela-ip-dialog',
            flush: true,
            closeOnInteractOutside: true,
            content: (body) => body.append(searchRow, bodyCard),
            onOpenChange: (open) => {
                this.isOpen = open;
                if (open) {
                    this.search.value = '';
                    this.selectedLibraryIndex = 0;
                    this.relabel();
                    this.refresh();
                    if (!this.search.closest('[data-layout="mobile"]')) setTimeout(() => this.search.focus(), 0);
                }
                opts.onOpenChange?.(open);
            },
        });

        this.list.addEventListener('click', (e) => {
            const star = (e.target as HTMLElement).closest<HTMLElement>('.vela-ip-star');
            const trash = (e.target as HTMLElement).closest<HTMLElement>('.vela-ip-trash');
            const row = (e.target as HTMLElement).closest<HTMLElement>('.vela-ip-row');
            if (!row) return;
            if (star) {
                const name = star.dataset.name;
                if (name) this.toggleFavorite(name);
                return;
            }
            if (trash) {
                if (row.dataset.instance !== undefined) this.opts.onRemove(Number(row.dataset.instance));
                else if (row.dataset.library !== undefined) this.opts.onRemoveLibrary?.(Number(row.dataset.library));
            } else if (row.dataset.library !== undefined) {
                const libIdx = Number(row.dataset.library);
                this.selectedLibraryIndex = libIdx;
                this.opts.onAdd(libIdx);
            } else if (row.dataset.instance !== undefined) {
                const inst = this.opts.onChart()[Number(row.dataset.instance)];
                if (inst) {
                    const matchIdx = this.opts.library().findIndex((l) => l.name === inst.name);
                    if (matchIdx >= 0) this.selectedLibraryIndex = matchIdx;
                }
            }
            this.refresh();
        });
        this.listDockMag = attachDockMagnify(this.list, {
            axis: 'y',
            items: () => [...this.list.querySelectorAll<HTMLElement>('.vela-ip-row')],
            targetOf: (row) => row.querySelector<HTMLElement>('.vela-ip-headgroup') ?? row,
            intensity: 0.65,
            origin: 'left center',
            nudgePx: 6,
            nudgeAxis: 'x',
        });
        this.tabsDockMag = attachDockMagnify(tabsBar, {
            axis: 'x',
            items: () => [...tabsBar.querySelectorAll<HTMLElement>("[data-slot='tabs-trigger']")],
            intensity: 0.6,
            origin: 'center center',
            nudgePx: 0,
        });
        this.headDockMag = attachDockMagnify(searchRow, {
            axis: 'x',
            items: () =>
                [...searchRow.querySelectorAll<HTMLElement>('.vela-ip-searchicon, .vela-ip-slotpill, .vela-ip-closebtn')].filter(
                    (el) => !el.hidden && !el.closest('[hidden]'),
                ),
            intensity: 0.72,
            origin: 'center center',
            nudgePx: 0,
        });
    }

    private toggleFavorite(name: string): void {
        if (this.favorites.has(name)) this.favorites.delete(name);
        else this.favorites.add(name);
        writeFavoriteIndicators(this.favorites);
        this.refresh();
    }

    private tabItems(): Array<{ value: PickerTab; label: string }> {
        return [
            { value: 'all', label: this.t(TEXT.tabAll) },
            { value: 'builtin', label: this.t(TEXT.tabBuiltin) },
            { value: 'communities', label: this.t(TEXT.tabCommunities) },
            { value: 'mine', label: this.t(TEXT.tabMine) },
            { value: 'favorites', label: this.t(TEXT.tabFavorites) },
        ];
    }

    open(): void {
        this.dialog.show();
    }

    /** The dialog's fixed text in the shell's language, re-read on every open. */
    relabel(): void {
        this.dialog.titleEl.textContent = this.t(TEXT.title);
        this.dialog.setI18n(this.opts.i18n ?? null);
        this.search.placeholder = this.t(TEXT.search);
        this.kbdHintEl.textContent = this.t(TEXT.shortcutHint);
        this.closeBtn.setAttribute('aria-label', this.t(TEXT.closeLabel));
        this.tabs.setItems(this.tabItems());
        this.slotPillEl.textContent = this.t(TEXT.activeBadge, { count: this.opts.onChart().length });
        this.tabsDockMag.sync();
        this.headDockMag.sync();
    }

    private t(text: MessageLike, values?: MessageArgs): string {
        return textOf(this.opts.i18n, text, values);
    }

    /** Re-render the lists if the dialog is open (async catalog updates land late). */
    sync(): void {
        if (this.isOpen) this.refresh();
    }

    close(): void {
        this.dialog.hide();
    }

    destroy(): void {
        this.listDockMag.destroy();
        this.tabsDockMag.destroy();
        this.headDockMag.destroy();
        this.dialog.destroy();
    }

    private languageLabel(r: IndicatorRow): string {
        if (r.native) return this.t(TEXT.langVela);
        if (r.language === 'ts') return this.t(TEXT.langTs);
        return this.t(TEXT.langPine);
    }

    private refresh(): void {
        const doc = this.list.ownerDocument;
        const raw = this.search.value.trim();
        const locale = this.opts.i18n?.locale;
        const lower = (s: string): string => {
            try {
                return s.toLocaleLowerCase(locale);
            } catch {
                return s.toLowerCase();
            }
        };
        const q = lower(raw);
        const qPlain = raw.toLowerCase();
        const library = this.opts.library();
        const instances = this.opts.onChart();
        const addedNames = new Set(instances.map((x) => x.name));

        this.slotPillEl.textContent = this.t(TEXT.activeBadge, { count: instances.length });
        this.list.replaceChildren();

        const matchQuery = (r: IndicatorRow): boolean =>
            !raw || [r.name, ...(r.aliases ?? []), ...(r.author ? [r.author] : [])].some((n) => lower(n).includes(q) || n.toLowerCase().includes(qPlain));

        const matchTab = (r: IndicatorRow): boolean => {
            if (this.activeTab === 'builtin') return Boolean(r.native);
            if (this.activeTab === 'communities') return Boolean(r.community);
            if (this.activeTab === 'mine') return Boolean(r.removable);
            if (this.activeTab === 'favorites') return this.favorites.has(r.name);
            return true;
        };

        let firstMatchedIdx: number | null = null;
        let selectedStillVisible = false;

        const rowEl = (r: IndicatorRow, opts: { library?: number; instance?: number }): HTMLElement => {
            const isAdded = addedNames.has(r.name);
            const isSelected = opts.library !== undefined && opts.library === this.selectedLibraryIndex;
            const row = doc.createElement('div');
            row.className = 'vela-ip-row';
            if (opts.library !== undefined) row.dataset.library = String(opts.library);
            if (opts.instance !== undefined) row.dataset.instance = String(opts.instance);
            if (r.native) row.dataset.native = '1';
            if (isSelected) row.dataset.selected = '1';

            const tile = doc.createElement('span');
            tile.className = 'vela-ip-tile';
            if (r.native) tile.dataset.native = '1';
            else if (r.community) tile.dataset.community = '1';
            tile.appendChild(iconEl(r.native ? 'indicators' : 'ip-code', doc));

            const meta = doc.createElement('div');
            meta.className = 'vela-ip-row-meta';

            const name = doc.createElement('span');
            name.className = 'vela-ip-name';
            name.textContent = r.name;

            const sub = doc.createElement('div');
            sub.className = 'vela-ip-sub';
            const avatar = doc.createElement('span');
            avatar.className = 'vela-ip-avatar';
            avatar.textContent = r.native ? 'V' : r.community ? 'C' : 'M';
            const srcText = doc.createElement('span');
            srcText.textContent = r.removable
                ? this.t(TEXT.myScriptsLabel)
                : r.community
                  ? (r.author ?? this.t(TEXT.communityLabel))
                  : this.t(TEXT.builtInLabel);
            sub.append(avatar, srcText);
            if (r.beta) {
                const beta = doc.createElement('span');
                beta.className = 'vela-ip-badge';
                beta.textContent = this.t(TEXT.beta);
                sub.appendChild(beta);
            }
            meta.append(name, sub);

            const headGroup = doc.createElement('span');
            headGroup.className = 'vela-ip-headgroup';
            headGroup.append(tile, meta);
            row.append(headGroup);

            const isRowFav = this.favorites.has(r.name);
            const starBtn = doc.createElement('button');
            starBtn.type = 'button';
            starBtn.className = 'vela-ip-star';
            starBtn.dataset.name = r.name;
            starBtn.dataset.active = isRowFav ? '1' : '0';
            starBtn.title = this.t(TEXT.favToggle);
            starBtn.setAttribute('aria-label', this.t(TEXT.favToggle));
            starBtn.setAttribute('aria-pressed', isRowFav ? 'true' : 'false');
            starBtn.appendChild(iconEl(isRowFav ? 'ip-star-on' : 'ip-star', doc));
            row.appendChild(starBtn);

            if (opts.instance !== undefined || (opts.library !== undefined && r.removable)) {
                const trash = doc.createElement('button');
                trash.type = 'button';
                trash.className = 'vela-ip-trash';
                trash.appendChild(iconEl('trash', doc));
                trash.title = this.t(TEXT.remove);
                trash.setAttribute('aria-label', this.t(TEXT.remove));
                row.appendChild(trash);
            }

            if (opts.library !== undefined) {
                const pill = doc.createElement('span');
                pill.className = 'vela-ip-pill';
                if (isAdded) {
                    pill.dataset.added = '1';
                    pill.append(iconEl('ip-check', doc), doc.createTextNode(this.t(TEXT.addedBtn)));
                } else {
                    pill.appendChild(doc.createTextNode(this.t(TEXT.addBtn)));
                }
                row.appendChild(pill);
            }
            return row;
        };

        // Live active instances card ("ON CHART · n")
        const onChart = instances.map((r, i) => [r, i] as const).filter(([r]) => matchQuery(r));
        if (onChart.length && this.activeTab === 'all') {
            const card = doc.createElement('div');
            card.className = 'vela-ip-oncard';
            const title = doc.createElement('div');
            title.className = 'vela-ip-group';
            title.textContent = this.t(TEXT.onChart, { count: onChart.length });
            card.appendChild(title);
            for (const [r, i] of onChart) card.appendChild(rowEl(r, { instance: i }));
            this.list.appendChild(card);
        }

        // Categorized manifest rows — keep community scripts grouped in their own Communities section.
        const byCat = new Map<string, Array<readonly [IndicatorRow, number]>>();
        library.forEach((r, i) => {
            if (!matchQuery(r) || !matchTab(r)) return;
            if (firstMatchedIdx === null) firstMatchedIdx = i;
            if (this.selectedLibraryIndex === i) selectedStillVisible = true;
            const cat = r.community ? COMMUNITIES_SECTION : (r.category ?? GENERAL);
            const bucket = byCat.get(cat) ?? [];
            bucket.push([r, i] as const);
            byCat.set(cat, bucket);
        });

        if (!selectedStillVisible) {
            this.selectedLibraryIndex = firstMatchedIdx;
        }

        for (const [cat, bucket] of byCat) {
            const title = doc.createElement('div');
            title.className = 'vela-ip-group';
            title.textContent =
                cat === COMMUNITIES_SECTION
                    ? this.t(TEXT.communities)
                    : cat === GENERAL
                      ? this.t(TEXT.general)
                      : cat;
            this.list.appendChild(title);
            for (const [r, i] of bucket) this.list.appendChild(rowEl(r, { library: i }));
        }

        if (!onChart.length && byCat.size === 0) {
            const empty = doc.createElement('div');
            empty.className = 'vela-ip-empty';
            empty.textContent = this.t(library.length ? TEXT.noMatch : TEXT.empty);
            this.list.appendChild(empty);
        }

        this.renderDetailPane(library, instances);
        this.listDockMag.sync();
        this.tabsDockMag.sync();
        this.headDockMag.sync();
    }

    private renderDetailPane(library: readonly IndicatorRow[], instances: readonly IndicatorRow[]): void {
        const doc = this.detailEl.ownerDocument;
        this.detailEl.replaceChildren();
        const libIdx = this.selectedLibraryIndex;
        const row = libIdx != null ? library[libIdx] : library[0];
        if (!row) {
            const empty = doc.createElement('div');
            empty.className = 'vela-ip-empty';
            empty.textContent = this.t(TEXT.empty);
            this.detailEl.appendChild(empty);
            return;
        }

        const effectiveIdx = libIdx != null && library[libIdx] ? libIdx : 0;
        const instanceIdx = instances.findIndex((x) => x.name === row.name);
        const isAdded = instanceIdx >= 0;
        const isFav = this.favorites.has(row.name);

        const hero = doc.createElement('div');
        hero.className = 'vela-ip-hero';
        const heroBadge = doc.createElement('span');
        heroBadge.className = 'vela-ip-hero-icon';
        if (row.native) heroBadge.dataset.native = '1';
        else if (row.community) heroBadge.dataset.community = '1';
        heroBadge.appendChild(iconEl(row.native ? 'indicators' : 'ip-code', doc));
        hero.appendChild(heroBadge);

        const title = doc.createElement('div');
        title.className = 'vela-ip-dtitle';
        title.textContent = row.name;

        const actions = doc.createElement('div');
        actions.className = 'vela-ip-dactions';

        const mainBtn = doc.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'vela-ip-dmainbtn';
        if (isAdded) {
            mainBtn.dataset.added = '1';
            mainBtn.append(iconEl('ip-check', doc), doc.createTextNode(this.t(TEXT.addedBtn)));
        } else {
            mainBtn.appendChild(doc.createTextNode(this.t(TEXT.addBtn)));
        }
        mainBtn.addEventListener('click', () => {
            this.opts.onAdd(effectiveIdx);
            this.refresh();
        });

        const favBtn = doc.createElement('button');
        favBtn.type = 'button';
        favBtn.className = 'vela-ip-diconbtn';
        favBtn.dataset.active = isFav ? '1' : '0';
        favBtn.setAttribute('aria-label', this.t(TEXT.favToggle));
        favBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        favBtn.appendChild(iconEl(isFav ? 'ip-star-on' : 'ip-star', doc));
        favBtn.addEventListener('click', () => this.toggleFavorite(row.name));

        actions.append(mainBtn, favBtn);

        if (typeof row.source === 'string' && row.source.trim().length > 0 && (!row.language || row.language === 'pine') && this.opts.onExport) {
            const expBtn = doc.createElement('button');
            expBtn.type = 'button';
            expBtn.className = 'vela-ip-diconbtn vela-ip-dexport';
            const exportLabel = this.t(TEXT.exportPine);
            expBtn.setAttribute('aria-label', exportLabel);
            expBtn.title = exportLabel;
            expBtn.appendChild(iconEl('ip-export', doc));
            expBtn.addEventListener('click', () => this.opts.onExport?.(row));
            actions.appendChild(expBtn);
        }

        if (instanceIdx >= 0) {
            const remBtn = doc.createElement('button');
            remBtn.type = 'button';
            remBtn.className = 'vela-ip-diconbtn';
            remBtn.setAttribute('aria-label', this.t(TEXT.remove));
            remBtn.title = this.t(TEXT.remove);
            remBtn.appendChild(iconEl('trash', doc));
            remBtn.addEventListener('click', () => {
                this.opts.onRemove(instanceIdx);
                this.refresh();
            });
            actions.appendChild(remBtn);
        }

        const infoHdr = doc.createElement('div');
        infoHdr.className = 'vela-ip-dinfo-hdr';
        infoHdr.textContent = this.t(TEXT.infoHeading);

        const addKv = (k: MessageLike, v: string): void => {
            const r = doc.createElement('div');
            r.className = 'vela-ip-dkv';
            const kl = doc.createElement('span');
            kl.className = 'vela-ip-dk';
            kl.textContent = this.t(k);
            const vl = doc.createElement('span');
            vl.className = 'vela-ip-dv';
            vl.textContent = v;
            r.append(kl, vl);
            this.detailEl.appendChild(r);
        };

        this.detailEl.append(hero, title, actions);
        if (row.description) {
            const desc = doc.createElement('div');
            desc.className = 'vela-ip-ddesc';
            desc.textContent = row.description;
            this.detailEl.appendChild(desc);
        }
        this.detailEl.append(infoHdr);
        addKv(
            TEXT.infoSource,
            row.removable
                ? this.t(TEXT.myScriptsLabel)
                : row.community
                  ? this.t(TEXT.communityLabel)
                  : this.t(TEXT.builtInLabel),
        );
        if (row.author) addKv(TEXT.infoAuthor, row.author);
        addKv(TEXT.infoLanguage, this.languageLabel(row));
        addKv(
            TEXT.infoCategory,
            row.community
                ? this.t(TEXT.communities)
                : !row.category || row.category === GENERAL
                  ? this.t(TEXT.general)
                  : row.category,
        );
        addKv(TEXT.infoStatus, this.t(isAdded ? TEXT.statusActive : TEXT.statusReady));
    }
}

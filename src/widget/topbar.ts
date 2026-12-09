// Topbar — symbol label, timeframe dropdown, and the price-style dropdown (built-ins +
// every chart type registered through the plugin SDK, labels from the registry).
import { PRICE_STYLE_UNAVAILABLE, priceStyleMessage } from '../chart-types/labels';
import { textOf } from '../core/i18n/text';
import { msg } from '../core/i18n/message';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import type { ThemeId } from '../core/options';
import { registeredThemes } from '../core/theme';
import { DropdownMenu, type MenuItemDescriptor } from '@luxalgo/vela-ui/dropdown-menu';
import { Popover } from '@luxalgo/vela-ui/popover';
import { createButton } from '@luxalgo/vela-ui/button';
import { Tooltip } from '@luxalgo/vela-ui/tooltip';
import { LayoutPicker, type LayoutPickerShape } from './layout-picker';
import { registerLoginIcons, type LoginAccount } from './login-panel';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { injectChromeStyles } from '../ui/chromeStyles';

import { attachToolbarDrag } from '../ui/dragReorder';
import { attachDockMagnify, type DockMagnifyHandle } from '../ui/dockMagnify';
import { terminalModeOfThemeId, type TerminalStyleMode } from './terminal-modes';

registerIcon('save', '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 2.5h8l2.5 2.5v8.5H3z"/><path d="M5 2.5v3h5v-3M5 13.5v-4h6v4"/></svg>');
registerIcon('easter-egg', '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2.5" width="13" height="9" rx="1.2"/><path d="M5 13.5h6M8 11.5v2"/><path d="M4.2 7.5 6 5.7 7.6 7.3 10.6 4.5" stroke-width="1.4"/><circle cx="11.5" cy="7.5" r="0.8" fill="currentColor" stroke="none"/></svg>');
import { chartType } from '../chart-types/registry';
import { topbarActionOverride, widgetActions, type SidePanelButton, type WidgetContext } from './contributions';
import { resolveTopbarComposition, topbarHas, TOPBAR_BUILTIN_IDS, type ResolvedTopbarComposition, type TopbarComposition } from './topbar-composition';
import { BUILTIN_PRICE_STYLES, priceStyleIds } from '../renderers/native/core/chartConfig';
import { favoriteTimeframeChips, parseTimeframe, timeframeLabel } from './timeframe';
import { parseSymbol } from '../data/ProviderRegistry';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';

const TOPBAR_ORDER_STORAGE = 'vela-topbar-order-v1';

interface SavedTopbarOrder {
    left: string[];
    right: string[];
}

function readTopbarOrder(): SavedTopbarOrder | null {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return null;
        const raw = localStorage.getItem(TOPBAR_ORDER_STORAGE);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<SavedTopbarOrder>;
        if (!Array.isArray(parsed.left) || !Array.isArray(parsed.right)) return null;
        return {
            left: parsed.left.filter((id): id is string => typeof id === 'string'),
            right: parsed.right.filter((id): id is string => typeof id === 'string'),
        };
    } catch {
        return null;
    }
}

function writeTopbarOrder(order: SavedTopbarOrder): void {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(TOPBAR_ORDER_STORAGE, JSON.stringify(order));
        }
    } catch {
        /* best-effort persistence */
    }
}

function mergeTopbarOrder(base: ResolvedTopbarComposition, saved: SavedTopbarOrder | null): ResolvedTopbarComposition {
    if (!saved) return base;
    const baseLeft = [...base.left];
    const baseRight = [...base.right];
    const validNamed = new Set([...baseLeft, ...baseRight].filter((id) => id !== 'actions'));
    const used = new Set<string>();

    // Pin 'timeframes' at its resolved left slot index so user reordering never moves it.
    const tfIdx = baseLeft.indexOf('timeframes');
    const takeSide = (savedIds: readonly string[], allowActions: boolean): string[] => {
        const out: string[] = [];
        for (const id of savedIds) {
            if (id === 'timeframes') continue;
            if (id === 'actions') {
                if (allowActions && !out.includes('actions')) out.push('actions');
                continue;
            }
            if (!validNamed.has(id) || used.has(id)) continue;
            used.add(id);
            out.push(id);
        }
        return out;
    };

    const left = takeSide(saved.left, baseLeft.includes('actions'));
    const right = takeSide(saved.right, baseRight.includes('actions'));
    for (const id of baseLeft) {
        if (id !== 'timeframes' && id !== 'actions' && !used.has(id)) {
            used.add(id);
            left.push(id);
        }
    }
    if (baseLeft.includes('actions') && !left.includes('actions')) left.push('actions');
    for (const id of baseRight) {
        if (id !== 'timeframes' && id !== 'actions' && !used.has(id)) {
            used.add(id);
            right.push(id);
        }
    }
    if (baseRight.includes('actions') && !right.includes('actions')) right.push('actions');
    if (tfIdx >= 0) {
        left.splice(Math.min(tfIdx, left.length), 0, 'timeframes');
    }
    return { left, right };
}

// The component owns its stylesheet (id-guarded, injected at construction) so EVERY
// host that mounts a Topbar — the widget, a multi-chart workspace — gets the same look.
const STYLE_ID = 'vela-topbar';
const CSS = css`@layer vela.chrome {

.vela-widget-topbar [data-topbar-hidden] { display: none !important; }
.vela-widget-topbar {
    position: relative;
    display: flex;
    align-items: center;
    gap: ${t.space[1]};
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    padding: ${t.space[1]} ${t.space[2]};
    border-bottom: 1px solid ${t.border.soft};
    color: ${t.fg};
    font-size: ${t.fontSize.md};
    flex: none;
}
.vela-widget-topbar::-webkit-scrollbar { display: none; }
.vela-topbar-scroll {
    all: unset;
    box-sizing: border-box;
    position: sticky;
    flex: none;
    width: 22px;
    height: 28px;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: ${t.surface.elev};
    color: ${t.fg.bright};
    cursor: pointer;
    z-index: ${t.z.dialog};
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        border-color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-topbar-scroll[data-dir='prev'] { inset-inline-start: 0; order: -1; }
.vela-topbar-scroll[data-dir='next'] { inset-inline-end: 0; }
.vela-topbar-scroll:where(:not([hidden])) { display: inline-flex; }
.vela-topbar-scroll:hover { background: ${t.hover.strong}; border-color: ${t.border.strong}; }
.vela-topbar-scroll:active { transform: scale(0.92); }
.vela-topbar-scroll .vela-icon { font-size: 14px; width: 14px; height: 14px; }
.vela-widget-symbol, .vela-widget-tf, .vela-widget-style, .vela-widget-indicators, .vela-widget-replay, .vela-widget-login, .vela-widget-action-left {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 10px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.muted};
    font-size: 13px;
    font-weight: 550;
    white-space: nowrap;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-widget-topbar .vela-icon { color: inherit; display: inline-flex; align-items: center; justify-content: center; flex: none; font-size: 20px; width: 20px; height: 20px; }
.vela-widget-topbar .vela-icon svg { width: 100%; height: 100%; display: block; }
.vela-widget-symbol {
    color: ${t.fg.bright};
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0.3px;
    padding: 0 10px;
    gap: 7px;
}
.vela-widget-tf, .vela-widget-style, .vela-widget-indicators, .vela-widget-replay, .vela-widget-login, .vela-widget-action-left {
    color: ${t.fg.bright};
}
.vela-widget-symbol:hover, .vela-widget-tf:hover, .vela-widget-style:hover, .vela-widget-indicators:hover, .vela-widget-replay:hover, .vela-widget-login:hover, .vela-widget-action-left:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-widget-symbol:active, .vela-widget-tf:active, .vela-widget-style:active, .vela-widget-indicators:active, .vela-widget-replay:active, .vela-widget-login:active, .vela-widget-action-left:active { transform: scale(0.95); }
.vela-widget-login[data-signed-in='1'] { background: ${t.hover}; color: ${t.accent}; }
.vela-widget-replay[data-active='1'] { background: ${t.hover.strong}; color: ${t.accent}; }
/* Timeframe cluster: duration-sorted favorite chips, highlight in place, caret
   opening the full dropdown. With no favorites the caret is the merged trigger
   (label + chevron). An unstarred current value sits as an extra chip by the caret. */
.vela-widget-tf-group { display: inline-flex; align-items: center; gap: 2px; }
.vela-widget-tf-chips { display: inline-flex; align-items: center; gap: 2px; }
.vela-widget-tf-chips:empty { display: none; }
.vela-widget-tf[data-current='1'] { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-widget-tf-caret {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 32px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.muted};
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-widget-tf-caret:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-widget-tf-caret:active { transform: scale(0.95); }
/* The merged trigger is a plain button (hover feedback only) — the highlight
   background marks the CURRENT chip among favorites, and a lone trigger with a
   permanent highlight would read as stuck-pressed. */
.vela-widget-tf-caret[data-solo='1'] {
    width: auto;
    padding: 0 6px 0 9px;
    gap: 4px;
    color: ${t.fg.bright};
    font-size: 13px;
    font-weight: 550;
    white-space: nowrap;
}
.vela-widget-topbar .vela-widget-tf-caret .vela-icon { font-size: 15px; width: 15px; height: 15px; }
.vela-widget-style-group { display: inline-flex; align-items: center; gap: 2px; }
.vela-widget-style-chips { display: inline-flex; align-items: center; gap: 2px; }
.vela-widget-style-chips:empty { display: none; }
.vela-widget-style-chip {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 30px;
    height: 32px;
    padding: 0 7px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.bright};
    font-size: 12.5px;
    font-weight: 550;
    white-space: nowrap;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-widget-style-chip:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-widget-style-chip:active { transform: scale(0.95); }
.vela-widget-style-chip[data-current='1'] { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-widget-style[data-chips='1'] { width: 18px; padding: 0; color: ${t.fg.muted}; justify-content: center; }
.vela-widget-style[data-chips='1'] .vela-icon { font-size: 15px; width: 15px; height: 15px; }
/* Width is set in syncHairlines() to exactly one device pixel — a CSS 1px at
   fractional DPR (1.25, 1.5…) straddles two physical pixels and siblings end
   up looking like different thicknesses depending on subpixel placement. */
.vela-sep { height: 22px; margin: 0 2px; flex: none; background: ${t.border.strong}; }
.vela-alerts-badge {
    position: absolute;
    top: 2px;
    inset-inline-end: 2px;
    min-width: 13px;
    height: 13px;
    padding: 0 3px;
    border-radius: 999px;
    background: ${t.accent};
    color: ${t.fg.onFill};
    font-size: 9px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
/* The right side of the bar — whatever the composition puts there rides this one
   auto-margin push (the flow-actions host used to carry it; composition can omit it). */
.vela-topbar-right { margin-inline-start: auto; display: inline-flex; align-items: center; gap: ${t.space[1]}; }
.vela-widget-actions { display: inline-flex; gap: ${t.space[1]}; }
/* Left-aligned contributed actions — the primary-chrome cluster after the dropdowns. */
.vela-widget-actions-left { display: inline-flex; align-items: center; gap: ${t.space[1]}; }
/* One PINNED contributed action's slot (a composition entry naming the action's id). */
.vela-widget-action-pin { display: inline-flex; align-items: center; }
/* The side-panel toggles, one per docked panel — a group so the dock can rebuild them
   without disturbing the tools around it. */
.vela-widget-panels { display: inline-flex; align-items: center; gap: ${t.space[1]}; }
.vela-widget-tool {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 32px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.muted};
    font-size: 20px;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-widget-tool:hover:not(:disabled) { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-widget-tool:active:not(:disabled) { transform: scale(0.93); }
.vela-widget-tool:disabled { opacity: 0.35; cursor: default; }
.vela-widget-tool[data-active='1'] { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-widget-undoredo { display: inline-flex; align-items: center; gap: ${t.space[1]}; }
.vela-widget-topbar [data-topbar-id][data-dragging='1'] { cursor: grabbing; background: ${t.surface.elev}; border-radius: ${t.radius.md}; box-shadow: ${t.shadow.dialog}; transition: none; }
.vela-widget-topbar [data-dock-mag='1'] { transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}; }
.vela-widget-save-group { display: inline-flex; align-items: center; gap: 1px; }
.vela-widget-save-caret {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 32px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.muted};
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-widget-save-caret:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-widget-save-caret:active { transform: scale(0.95); }
.vela-widget-save-caret[data-active='1'] { background: ${t.hover}; color: ${t.accent}; }
.vela-widget-topbar .vela-widget-save-caret .vela-icon { font-size: 13px; width: 13px; height: 13px; }

.vela-save-layouts-pop {
    width: 320px;
    max-width: calc(100vw - 24px);
    padding: 12px 14px 14px;
    background: ${t.surface.elev};
    border: 1px solid ${t.border.strong};
    border-radius: ${t.radius.lg};
    box-shadow: ${t.shadow.dialog};
    color: ${t.fg};
    font-family: ${t.font};
    font-size: ${t.fontSize.md};
}
.vela-sl-hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
}
.vela-sl-title {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: ${t.fg.bright};
}
.vela-sl-create {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 10px;
}
.vela-sl-input {
    all: unset;
    box-sizing: border-box;
    flex: 1 1 auto;
    min-width: 0;
    height: 30px;
    padding: 0 9px;
    border-radius: ${t.radius.md};
    background: ${t.bg};
    border: 1px solid ${t.border};
    color: ${t.fg.bright};
    font-family: ${t.font};
    font-size: 12.5px;
}
.vela-sl-input:focus { border-color: ${t.accent}; }
.vela-sl-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 260px;
    overflow-y: auto;
}
.vela-sl-empty {
    padding: 14px 8px;
    text-align: center;
    color: ${t.fg.muted};
    font-size: 12px;
    line-height: 1.45;
}
.vela-sl-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: ${t.radius.md};
    border: 1px solid transparent;
    background: transparent;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-sl-row:hover { background: ${t.hover}; }
.vela-sl-row[data-active='1'] {
    background: ${t.hover};
    border-color: ${t.border.strong};
}
.vela-sl-load {
    all: unset;
    box-sizing: border-box;
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    cursor: pointer;
}
.vela-sl-name-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
.vela-sl-name {
    font-size: 12.5px;
    font-weight: 600;
    color: ${t.fg.bright};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-sl-badge {
    flex: none;
    padding: 1px 5px;
    border-radius: ${t.radius.sm};
    background: ${t.selected.bg};
    color: ${t.selected.fg};
    font-size: 10px;
    font-weight: 600;
}
.vela-sl-summary {
    font-size: 11px;
    color: ${t.fg.muted};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-sl-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: none;
}
.vela-sl-icon-btn {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    cursor: pointer;
    font-size: 13px;
}
.vela-sl-icon-btn:hover { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-sl-rename-form {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1 1 auto;
    min-width: 0;
}
.vela-widget-action {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg};
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-widget-action:hover { background: ${t.hover}; }
.vela-widget-action:active { transform: scale(0.95); }

}`;

/** A price style's name, in `i18n`'s language (English without one). */
export function priceStyleLabel(id: string, i18n?: Translator | null): string {
    return textOf(i18n, priceStyleMessage(id));
}

/** Icon id for a price style — registers a plugin type's `icon` markup on first use. */
export function priceStyleIcon(id: string): string | undefined {
    const iconId = `style-${id}`;
    if (iconMarkup(iconId)) return iconId;
    const svg = chartType(id)?.icon;
    if (svg) {
        registerIcon(iconId, svg);
        return iconId;
    }
    return undefined;
}

registerIcon('export', svg16('<path d="M8 2.5v7.5M4.5 7 8 10.5 11.5 7M2.5 13.5h11"/>'));
registerIcon('edit', svg16('<path d="M11.3 2.5a1.5 1.5 0 0 1 2.2 2.2L5.6 12.6 2.5 13.5l.9-3.1z"/>'));

export interface TopbarSavedLayoutItem {
    id: string;
    name: string;
    summary: string;
    updatedAt?: number;
}

export interface TopbarOptions {
    symbol: string;
    onSymbolClick?: () => void;
    timeframe: string;
    timeframes: readonly string[];
    /** Opens the free-form timeframe entry from the preset menu. */
    onCustomTimeframe?: () => void;
    /** Favorite timeframes — duration-sorted quick-switch chips, stars in the
     *  dropdown rows. Push later changes with {@link Topbar.setTimeframeFavorites}. */
    timeframeFavorites?: readonly string[];
    priceStyle: string;
    /** Starred chart styles, shown in the style picker. */
    priceStyleFavorites?: readonly string[];
    onTimeframe: (tf: string) => void;
    /** A dropdown star was toggled. Omitted, the dropdown carries no stars and the
     *  chips never render — the host owns (and persists) the favorite set. */
    onTimeframeFavorite?: (tf: string, on: boolean) => void;
    onPriceStyle: (style: string) => void;
    /** Called when a chart-style star is toggled. */
    onPriceStyleFavorite?: (style: string, on: boolean) => void;
    /** Right-clicking a chart style button/chip opens that style's customizable settings popup. */
    onStyleSettings?: (style: string) => void;
    /** Optional workspace LAYOUT dropdown (rendered after the style dropdown when
     *  given) — the grid-canvas picker composing uniform grids, with the workspace
     *  SYNC switches beside it. Everything is read live, so plugin-registered
     *  layouts and setting flips appear automatically. */
    layout?: {
        current: string;
        /** Current layout's picker-canvas shape (null = not canvas-expressible). */
        shape: () => LayoutPickerShape | null;
        /** Registered layouts the canvas cannot express — rendered as labeled rows. */
        presets: () => Array<{ id: string; label: string; glyph?: string }>;
        onSelectGrid: (rows: number, cols: number) => void;
        onSelectPreset: (id: string) => void;
        /** SYNC switch rows (re-read on every open and after each toggle). */
        syncs: () => Array<{ id: string; label: string; checked: boolean }>;
        onToggleSync: (id: string) => void;
        /** The current layout's 16px glyph (`<svg>` markup) for the button, re-read on
         *  every {@link Topbar.setLayout}. Omitted ⇒ the registered `'layout'` icon. */
        glyph?: () => string;
    };
    onIndicatorsClick?: () => void;
    onReplayClick?: () => void;
    /** Unified undo/redo (same stack as Ctrl+Z / Ctrl+Y). Enabled state is pushed with
     *  {@link Topbar.setHistoryState}. */
    onUndoClick?: () => void;
    onRedoClick?: () => void;
    onExportClick?: (format: 'csv' | 'csv-unix' | 'json') => void;
    onScreenshotClick?: () => void;
    /** Omitted ⇒ no full screen button: the shell has no full screen to enter. */
    onFullscreenClick?: () => void;
    onLoginClick?: (anchor: HTMLElement) => void;
    onAlertsClick?: (anchor: HTMLElement) => void;
    /** Explicit save button click (saves workspace state + loaded indicators). */
    onSaveClick?: () => void;
    /** Saved named chart layouts menu attached beside the topbar Save button. */
    savedLayouts?: {
        list: () => TopbarSavedLayoutItem[];
        activeId: () => string | null;
        defaultName?: () => string;
        onSaveNew: (name: string) => void;
        onLoad: (id: string) => void;
        onOverwrite: (id: string) => void;
        onRename: (id: string, name: string) => void;
        onDelete: (id: string) => void;
    };
    /** Active theme id (`'light'`, `'black'`, `'dark'`, `'retro'`, `'bloomberg'`, or a registered id). */
    theme?: ThemeId;
    /** Theme switcher callback from the topbar theme dropdown. */
    onThemeChange?: (theme: ThemeId) => void;
    /** Easter egg terminal style switcher callback (`retro`, `bloomberg`, `normal`). */
    onEasterEggChange?: (mode: TerminalStyleMode) => void;
    /** Live widget context for contributed actions (topbar target). */
    getContext?: () => WidgetContext;
    /** The host's declarative composition (see {@link TopbarComposition}) — which
     *  entries render, per side, in list order. An undeclared side keeps its default.
     *  The shell that owns this bar also gates the matching mobile entries and
     *  keyboard chords on the same composition — the bar only handles its own DOM. */
    composition?: TopbarComposition;
    /** The shell's translator (labels, tooltips, menus). Absent: English. */
    i18n?: Translator;
}

const TEXT = {
    timeframes: msg('widget.topbar.timeframes', 'Timeframes'),
    indicators: msg('widget.topbar.indicators', 'Indicators'),
    replay: msg('widget.topbar.replay', 'Replay'),
    undo: msg('widget.topbar.undo', 'Undo'),
    redo: msg('widget.topbar.redo', 'Redo'),
    export: msg('widget.topbar.export', 'Export chart data'),
    exportCsv: msg('widget.topbar.exportCsv', 'Export CSV (ISO Date)'),
    exportCsvUnix: msg('widget.topbar.exportCsvUnix', 'Export CSV (UNIX Time)'),
    exportJson: msg('widget.topbar.exportJson', 'Export JSON'),
    screenshot: msg('widget.topbar.screenshot', 'Download screenshot'),
    fullscreen: msg('widget.topbar.fullscreen', 'Full screen'),
    login: msg('widget.topbar.login', 'Log in'),
    alerts: msg('widget.topbar.alerts', 'Alerts'),
    save: msg('widget.topbar.save', 'Save chart & indicators'),
    saveLayouts: msg('widget.topbar.saveLayouts', 'Manage saved chart layouts'),
    savedLayoutsTitle: msg('widget.topbar.savedLayoutsTitle', 'Saved chart layouts'),
    layoutNamePlaceholder: msg('widget.topbar.layoutNamePlaceholder', 'New layout name…'),
    saveNewLayout: msg('widget.topbar.saveNewLayout', 'Save New'),
    noSavedLayouts: msg('widget.topbar.noSavedLayouts', 'No saved layouts yet. Save your current chart, drawings, data view, and indicators above.'),
    activeLayoutBadge: msg('widget.topbar.activeLayoutBadge', 'Active'),
    updateLayout: msg('widget.topbar.updateLayout', 'Update with current chart'),
    renameLayout: msg('widget.topbar.renameLayout', 'Rename layout'),
    deleteLayout: msg('widget.topbar.deleteLayout', 'Delete layout'),
    closeSavedLayouts: msg('widget.topbar.closeSavedLayouts', 'Close'),
    theme: msg('widget.topbar.theme', 'Theme'),
    themeLight: msg('widget.topbar.themeLight', 'Light'),
    themeBlack: msg('widget.topbar.themeBlack', 'Dark (Black)'),
    themeDark: msg('widget.topbar.themeDark', 'Dark'),
    easterEgg: msg('widget.topbar.easterEgg', 'Terminal Style'),
    themeRetro: msg('widget.topbar.themeRetro', '1980s Retro'),
    themeBloomberg: msg('widget.topbar.themeBloomberg', 'Bloomberg Terminal'),
    themeNormal: msg('widget.topbar.themeNormal', 'Normal'),
    scrollLeft: msg('widget.topbar.scrollLeft', 'Scroll toolbar left'),
    scrollRight: msg('widget.topbar.scrollRight', 'Scroll toolbar right'),
    timeframe: msg('widget.topbar.timeframe', 'Timeframe'),
    chartStyle: msg('widget.topbar.chartStyle', 'Chart style'),
    layout: msg('widget.topbar.layout', 'Layout'),
    switchTimeframe: msg('widget.topbar.switchTimeframe', 'Switch timeframe to {timeframe}'),
    currentTimeframe: msg('widget.topbar.currentTimeframe', 'Timeframe — {timeframe}'),
    timeframeUnavailable: msg('widget.topbar.timeframeUnavailable', 'Not available for this symbol'),
    customTimeframe: msg('widget.topbar.customTimeframe', 'Custom…'),
    currentLayout: msg('widget.topbar.currentLayout', 'Layout — {layout}'),
    currentStyle: msg('widget.topbar.currentStyle', 'Chart style — {style}'),
    styleSettings: msg('widget.topbar.styleSettings', '{style} settings…'),
    removeStyleFromToolbar: msg('widget.topbar.removeStyleFromToolbar', 'Remove from top toolbar'),
};

/** Reserved menu id: it cannot collide with a valid timeframe grammar value. */
const CUSTOM_TIMEFRAME_ID = '__vela-custom-timeframe__';

export class Topbar {
    readonly el: HTMLElement;
    private readonly symbolEl: HTMLElement;
    /** Duration-sorted favorite chips (plus an unstarred current, when needed). */
    private readonly tfChipsHost: HTMLElement;
    private readonly tfCaret: HTMLButtonElement;
    private tfFavs: string[];
    private styleFavs: string[];
    private readonly styleChipsHost: HTMLElement;
    private readonly styleButton: HTMLElement;
    private styleChipTooltips: Tooltip[] = [];
    private styleChipMenu: DropdownMenu | null = null;
    private layoutButton: HTMLElement | null = null;
    private layoutPicker: LayoutPicker | null = null;
    private layoutId: string | null = null;
    private readonly tfMenu: DropdownMenu;
    private readonly styleMenu: DropdownMenu;
    private readonly tooltips: Tooltip[] = [];
    private readonly actionsHost: HTMLElement;
    /** Left-aligned contributed actions (`align: 'left'`) — right after the dropdowns. */
    private readonly leftActionsHost: HTMLElement;
    /** The hairline after the left cluster — hidden while the cluster is empty. */
    private readonly leftActionsSep: HTMLElement;
    /** The side-panel toggle group — filled by the dock through {@link setPanelButtons}. */
    private readonly panelsHost: HTMLElement;
    private undoBtn!: HTMLButtonElement;
    private redoBtn!: HTMLButtonElement;
    private replayBtn: HTMLButtonElement | null = null;
    private readonly exportMenu: DropdownMenu | null = null;
    private saveLayoutsBtn: HTMLButtonElement | null = null;
    private saveLayoutsPopover: Popover | null = null;
    private saveLayoutsBody: HTMLElement | null = null;
    private editingLayoutId: string | null = null;
    private themeBtn: HTMLButtonElement | null = null;
    private readonly themeMenu: DropdownMenu | null = null;
    private easterEggBtn: HTMLButtonElement | null = null;
    private readonly easterEggMenu: DropdownMenu | null = null;
    private loginBtn!: HTMLButtonElement;
    private loginLabel: Text | null = null;
    private loginAccount: LoginAccount | null = null;
    private alertsBtn!: HTMLButtonElement;
    private panelBtns = new Map<string, HTMLButtonElement>();
    private panelTooltips: Tooltip[] = [];
    private readonly host: HTMLElement;
    private alertsBadge!: HTMLElement;
    /** The resolved composition (defaults applied) — what renders, where, in order. */
    private readonly comp: ResolvedTopbarComposition;
    private readonly baseTfIndex: number;
    private readonly rightContainer: HTMLElement;
    private readonly scrollPrevBtn: HTMLButtonElement;
    private readonly scrollNextBtn: HTMLButtonElement;
    private scrollTargetLeft: number | null = null;
    private scrollPos = 0;
    private scrollRaf: number | null = null;
    private scrollLastMs = 0;
    private scrollHoldTimer: number | null = null;
    private scrollHoldDir: -1 | 1 | 0 = 0;
    private scrollHoldUsed = false;
    private readonly disposeDrag: () => void;
    private readonly dockMag: DockMagnifyHandle;
    private renderBarSideEls: (side: 'left' | 'right', id: string) => HTMLElement[] = () => [];
    /** Each rendered built-in item's elements (its trailing hairline included), for runtime hiding. */
    private readonly itemEls = new Map<string, HTMLElement[]>();
    /** Pinned contributed-action slots, by action id (composition entries that name one,
     *  plus built-in slots taken over by an override). */
    private readonly pinned = new Map<string, { host: HTMLElement; left: boolean }>();
    /** Overrides that LEFT their native slot (default side + a declared `order`) — they
     *  render through the flow cluster like ordinary actions. */
    private readonly flowingOverrides = new Set<string>();
    /** Tooltips of the CURRENT icon-only action buttons — rebuilt with every
     *  renderActions pass (contributed buttons are replaceChildren'd away). */
    private actionTooltips: Tooltip[] = [];
    /** `iconOnly` misuse warned once per action id (renderActions re-runs freely). */
    private readonly warnedIconless = new Set<string>();
    private readonly opts: TopbarOptions;
    private timeframe: string;
    private priceStyle: string;
    private themeId: ThemeId;
    /** Style ids the current symbol's data cannot draw: listed greyed, not selectable. */
    private unavailableStyles: ReadonlySet<string> = new Set();
    /** Timeframe ids the current symbol's data cannot serve: listed greyed, not selectable. */
    private unavailableTimeframes: ReadonlySet<string> = new Set();
    private readonly onHairlineSync = (): void => {
        if (this.hairlineRaf) return;
        const win = this.el.ownerDocument.defaultView;
        this.hairlineRaf = win?.requestAnimationFrame(() => {
            this.hairlineRaf = 0;
            this.syncHairlines();
            this.syncScrollArrows();
        }) ?? 0;
    };
    private hairlineRo: ResizeObserver | null = null;
    private hairlineRaf = 0;
    /** Re-apply each fixed label in the current language (see {@link relocalize}). */
    private readonly relabels: Array<() => void> = [];

    private get i18n(): Translator | null {
        return this.opts.i18n ?? null;
    }

    private t(m: MessageLike, values?: MessageArgs): string {
        return textOf(this.i18n, m, values);
    }

    constructor(host: HTMLElement, opts: TopbarOptions) {
        this.opts = opts;
        this.host = host;
        this.timeframe = opts.timeframe;
        this.priceStyle = opts.priceStyle;
        this.themeId = opts.theme ?? 'dark';
        this.styleFavs = [...(opts.priceStyleFavorites ?? [])];
        const baseComp = resolveTopbarComposition(opts.composition);
        this.baseTfIndex = baseComp.left.indexOf('timeframes');
        this.comp = mergeTopbarOrder(baseComp, readTopbarOrder());
        const vis = (id: string): boolean => topbarHas(this.comp, id);
        const doc = host.ownerDocument;
        registerLoginIcons();
        injectChromeStyles(STYLE_ID, CSS, doc);

        this.el = doc.createElement('div');
        this.el.className = 'vela-widget-topbar';
        this.symbolEl = doc.createElement('button');
        this.symbolEl.className = 'vela-widget-symbol';
        // The button DISPLAYS the bare ticker; the venue-prefixed identity stays in the
        // shell's state (the statusline meta and the picker badges name the venue).
        this.symbolEl.textContent = parseSymbol(opts.symbol).ticker;
        if (opts.onSymbolClick) this.symbolEl.addEventListener('click', opts.onSymbolClick);
        // Duration-sorted chips with highlight in place; the caret is the dropdown
        // trigger (merged with the current label when there are no favorites).
        this.tfFavs = [...(opts.timeframeFavorites ?? [])];
        this.tfChipsHost = doc.createElement('span');
        this.tfChipsHost.className = 'vela-widget-tf-chips';
        this.tfCaret = doc.createElement('button');
        this.tfCaret.className = 'vela-widget-tf-caret';
        this.tfCaret.appendChild(iconEl('chevron-down', doc));
        this.tfCaret.setAttribute('aria-label', this.t(TEXT.timeframes));
        const tfGroup = doc.createElement('span');
        tfGroup.className = 'vela-widget-tf-group';
        tfGroup.append(this.tfChipsHost, this.tfCaret);
        this.styleChipsHost = doc.createElement('span');
        this.styleChipsHost.className = 'vela-widget-style-chips';
        this.styleButton = doc.createElement('button');
        this.styleButton.className = 'vela-widget-style';
        if (opts.onStyleSettings) {
            this.styleButton.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.opts.onStyleSettings?.(this.priceStyle);
            });
        }
        const styleGroup = doc.createElement('span');
        styleGroup.className = 'vela-widget-style-group';
        styleGroup.append(this.styleChipsHost, this.styleButton);
        this.renderStyleButton(doc);
        // No callback ⇒ no button: a host hiding the built-in picker (composition
        // without 'indicators', or the deprecated `indicatorPicker: false`) must not
        // show a dead entry point. An OVERRIDE of the slot renders through
        // renderActions instead.
        let indicatorsBtn: HTMLButtonElement | null = null;
        if (opts.onIndicatorsClick && !topbarActionOverride('indicators')) {
            indicatorsBtn = doc.createElement('button');
            indicatorsBtn.className = 'vela-widget-indicators';
            const label = doc.createTextNode(this.t(TEXT.indicators));
            indicatorsBtn.append(iconEl('indicators', doc), label);
            this.relabels.push(() => (label.textContent = this.t(TEXT.indicators)));
            indicatorsBtn.addEventListener('click', opts.onIndicatorsClick);
        }

        let replayBtn: HTMLButtonElement | null = null;
        if (opts.onReplayClick && vis('replay')) {
            replayBtn = doc.createElement('button');
            replayBtn.className = 'vela-widget-replay';
            const label = doc.createTextNode(this.t(TEXT.replay));
            replayBtn.append(iconEl('replay', doc), label);
            this.relabels.push(() => (label.textContent = this.t(TEXT.replay)));
            replayBtn.addEventListener('click', opts.onReplayClick);
            this.replayBtn = replayBtn;
        }

        // Right-hand cluster: contributed actions, then icon-only tools — the side-panel
        // toggles (filled by the dock), screenshot and full screen. Labels live in their tooltips.
        this.actionsHost = doc.createElement('span');
        this.actionsHost.className = 'vela-widget-actions';
        this.leftActionsHost = doc.createElement('span');
        this.leftActionsHost.className = 'vela-widget-actions-left';
        this.panelsHost = doc.createElement('span');
        this.panelsHost.className = 'vela-widget-panels';
        const tool = (cls: string, icon: string, tip: MessageLike, onClick?: () => void): HTMLButtonElement =>
            this.toolButton(cls, icon, tip, onClick, this.tooltips);
        // Hidden tools get a DETACHED bare button instead: the state setters
        // (setHistoryState, setAlertCount) stay safe no-ops, and no tooltip machine
        // ever binds to chrome the composition removed.
        // Undo/redo sit beside Indicators (same icon-tool chrome as the right cluster).
        let undoRedoGroup: HTMLElement | null = null;
        if (vis('undo-redo')) {
            this.undoBtn = tool('vela-widget-undo', 'undo', TEXT.undo, opts.onUndoClick);
            this.redoBtn = tool('vela-widget-redo', 'redo', TEXT.redo, opts.onRedoClick);
            undoRedoGroup = doc.createElement('span');
            undoRedoGroup.className = 'vela-widget-undoredo';
            undoRedoGroup.append(this.undoBtn, this.redoBtn);
        } else {
            this.undoBtn = doc.createElement('button');
            this.redoBtn = doc.createElement('button');
        }
        this.setHistoryState(false, false);
        const exportBtn = vis('export') ? tool('vela-widget-export', 'export', TEXT.export) : null;
        if (exportBtn) {
            this.exportMenu = new DropdownMenu({
                trigger: exportBtn,
                triggerId: 'vela-topbar-export',
                host,
                side: 'bottom',
                align: 'end',
                items: this.exportItems(),
                onSelect: (id) => opts.onExportClick?.(id as 'csv' | 'csv-unix' | 'json'),
            });
        }
        let saveGroup: HTMLElement | null = null;
        const saveBtn = vis('save') && opts.onSaveClick
            ? tool('vela-widget-save', 'save', TEXT.save, opts.onSaveClick)
            : null;
        if (saveBtn) {
            if (opts.savedLayouts) {
                const caret = doc.createElement('button');
                caret.type = 'button';
                caret.className = 'vela-widget-save-caret';
                caret.appendChild(iconEl('chevron-down', doc));
                caret.setAttribute('aria-label', this.t(TEXT.saveLayouts));
                this.labeledTooltip(caret, TEXT.saveLayouts, 'vela-tool-save-layouts', this.tooltips);
                this.relabels.push(() => caret.setAttribute('aria-label', this.t(TEXT.saveLayouts)));
                caret.addEventListener('click', () => this.toggleSaveLayoutsPopover());
                this.saveLayoutsBtn = caret;
                this.syncSaveLayoutsButton();
                const group = doc.createElement('span');
                group.className = 'vela-widget-save-group';
                group.append(saveBtn, caret);
                saveGroup = group;
            } else {
                saveGroup = saveBtn;
            }
        }
        const themeBtn = vis('theme') && opts.onThemeChange
            ? tool('vela-widget-theme', this.themeIconFor(this.themeId), TEXT.theme)
            : null;
        if (themeBtn) {
            this.themeBtn = themeBtn;
            themeBtn.dataset.theme = this.themeId;
            this.themeMenu = new DropdownMenu({
                trigger: themeBtn,
                triggerId: 'vela-topbar-theme',
                host,
                side: 'bottom',
                align: 'end',
                items: this.themeItems(),
                onSelect: (id) => {
                    this.setTheme(id);
                    opts.onThemeChange?.(id);
                },
            });
        }
        const easterEggBtn = vis('easterEgg') && opts.onEasterEggChange
            ? tool('vela-widget-easter-egg', 'easter-egg', TEXT.easterEgg)
            : null;
        if (easterEggBtn) {
            this.easterEggBtn = easterEggBtn;
            const mode = terminalModeOfThemeId(this.themeId);
            easterEggBtn.dataset.mode = mode;
            if (mode !== 'normal') easterEggBtn.dataset.active = '1';
            this.easterEggMenu = new DropdownMenu({
                trigger: easterEggBtn,
                triggerId: 'vela-topbar-easter-egg',
                host,
                side: 'bottom',
                align: 'end',
                items: this.easterEggItems(),
                onSelect: (id) => {
                    const next = (id === 'retro' || id === 'bloomberg' ? id : 'normal') as TerminalStyleMode;
                    opts.onEasterEggChange?.(next);
                },
            });
        }
        const screenshotBtn = vis('screenshot') && !topbarActionOverride('screenshot') ? tool('vela-widget-screenshot', 'camera', TEXT.screenshot, opts.onScreenshotClick) : null;
        const fullscreenBtn = vis('fullscreen') && opts.onFullscreenClick ? tool('vela-widget-fullscreen', 'maximize', TEXT.fullscreen, opts.onFullscreenClick) : null;
        if (vis('login')) {
            this.loginBtn = doc.createElement('button');
            this.loginBtn.type = 'button';
            this.loginBtn.className = 'vela-widget-login';
            const label = doc.createTextNode(this.t(TEXT.login));
            this.loginLabel = label;
            this.loginBtn.append(iconEl('user', doc), label);
            this.loginBtn.setAttribute('aria-label', this.t(TEXT.login));
            this.relabels.push(() => this.syncLoginButton());
            if (opts.onLoginClick) this.loginBtn.addEventListener('click', () => opts.onLoginClick!(this.loginBtn));
        } else {
            this.loginBtn = doc.createElement('button');
        }
        this.alertsBtn = vis('alerts') ? tool('vela-widget-alerts', 'bell', TEXT.alerts) : doc.createElement('button');
        this.alertsBtn.style.position = 'relative';
        if (opts.onAlertsClick) this.alertsBtn.addEventListener('click', () => opts.onAlertsClick!(this.alertsBtn));
        this.alertsBadge = doc.createElement('span');
        this.alertsBadge.className = 'vela-alerts-badge';
        this.alertsBadge.style.display = 'none';
        this.alertsBtn.appendChild(this.alertsBadge);

        // Workspace layout dropdown — present only when the host supplies the option
        // (and the composition keeps it).
        if (opts.layout && vis('layout')) {
            this.layoutId = opts.layout.current;
            this.layoutButton = doc.createElement('button');
            this.layoutButton.className = 'vela-widget-style';
            this.renderLayoutButton(doc);
        }

        const sep = (): HTMLElement => {
            const d = doc.createElement('span');
            d.className = 'vela-sep';
            return d;
        };
        // The left action cluster's trailing hairline shows only while the cluster is
        // non-empty (renderActions).
        this.leftActionsSep = sep();
        this.leftActionsSep.hidden = true;
        // ── assemble per the composition: each side is its list, in order. Primary
        // controls carry a trailing hairline (except as a side's last entry); `actions`
        // is the FLOW slot for unlisted contributed actions; any other unknown id is a
        // PINNED slot for the contributed action with that id (filled by renderActions).
        const primaries = new Set(['symbol', 'timeframes', 'style', 'layout', 'indicators', 'replay']);
        const pinSlot = (id: string, left: boolean): HTMLElement[] => {
            const slot = doc.createElement('span');
            slot.className = 'vela-widget-action-pin';
            this.pinned.set(id, { host: slot, left });
            return [slot];
        };
        // A built-in slot taken over by an OVERRIDE (an action registered under the
        // built-in id) renders the contributed action instead of the native button, at
        // the slot's position. One exception: on a side the host left on DEFAULTS, an
        // override that declares `order` opts back into ordinary flow placement — the
        // host's explicit list, when there is one, always has the last word.
        const overridden = (id: string, left: boolean): HTMLElement[] | null => {
            const ov = topbarActionOverride(id);
            if (!ov) return null;
            const sideDeclared = left ? opts.composition?.left != null : opts.composition?.right != null;
            if (!sideDeclared && ov.order !== undefined) {
                this.flowingOverrides.add(id);
                return [];
            }
            return pinSlot(id, left);
        };
        const tagMovable = (el: HTMLElement, id: string, side: 'left' | 'right', fixed = false): void => {
            if (fixed) {
                el.dataset.topbarFixed = '1';
                return;
            }
            el.dataset.topbarId = id === 'actions' ? `actions:${side}` : id;
            el.dataset.topbarSide = side;
        };
        const elementsFor = (id: string, left: boolean): HTMLElement[] => {
            const side: 'left' | 'right' = left ? 'left' : 'right';
            let els: HTMLElement[];
            switch (id) {
                case 'symbol':
                    els = [this.symbolEl];
                    break;
                case 'timeframes':
                    els = [tfGroup];
                    break;
                case 'style':
                    els = [styleGroup];
                    break;
                case 'layout':
                    els = this.layoutButton ? [this.layoutButton] : [];
                    break;
                case 'indicators':
                    els = overridden(id, left) ?? (indicatorsBtn ? [indicatorsBtn] : []);
                    break;
                case 'replay':
                    els = this.replayBtn ? [this.replayBtn] : [];
                    break;
                case 'actions':
                    els = left ? [this.leftActionsHost, this.leftActionsSep] : [this.actionsHost];
                    break;
                case 'undo-redo':
                    els = undoRedoGroup ? [undoRedoGroup] : [];
                    break;
                case 'login':
                    els = [this.loginBtn];
                    break;
                case 'alerts':
                    els = [this.alertsBtn];
                    break;
                case 'save':
                    els = saveGroup ? [saveGroup] : [];
                    break;
                case 'theme':
                    els = themeBtn ? [themeBtn] : [];
                    break;
                case 'easterEgg':
                    els = easterEggBtn ? [easterEggBtn] : [];
                    break;
                case 'panels':
                    els = [this.panelsHost];
                    break;
                case 'export':
                    els = exportBtn ? [exportBtn] : [];
                    break;
                case 'screenshot':
                    els = overridden(id, left) ?? (screenshotBtn ? [screenshotBtn] : []);
                    break;
                case 'fullscreen':
                    els = fullscreenBtn ? [fullscreenBtn] : [];
                    break;
                default:
                    els = pinSlot(id, left);
                    break;
            }
            if (els[0]) tagMovable(els[0], id, side, id === 'timeframes');
            return els;
        };
        const sideItems = new Map<string, HTMLElement[]>();
        for (const id of this.comp.left) sideItems.set(`left:${id}`, elementsFor(id, true));
        for (const id of this.comp.right) sideItems.set(`right:${id}`, elementsFor(id, false));
        this.renderBarSideEls = (side, id) => {
            const existing = sideItems.get(`${side}:${id}`);
            if (existing) {
                if (existing[0]) tagMovable(existing[0], id, side, id === 'timeframes');
                return existing;
            }
            const opposite = sideItems.get(`${side === 'left' ? 'right' : 'left'}:${id}`);
            if (opposite) {
                sideItems.delete(`${side === 'left' ? 'right' : 'left'}:${id}`);
                if (opposite[0]) tagMovable(opposite[0], id, side, id === 'timeframes');
                const pin = this.pinned.get(id);
                if (pin) pin.left = side === 'left';
                sideItems.set(`${side}:${id}`, opposite);
                return opposite;
            }
            return [];
        };

        this.rightContainer = doc.createElement('span');
        this.rightContainer.className = 'vela-topbar-right';

        const makeScrollArrow = (dir: 'prev' | 'next', icon: string, label: MessageLike): HTMLButtonElement => {
            const sign: -1 | 1 = dir === 'next' ? 1 : -1;
            const btn = doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-topbar-scroll';
            btn.dataset.dir = dir;
            btn.hidden = true;
            btn.setAttribute('aria-label', this.t(label));
            btn.appendChild(iconEl(icon, doc));
            this.labeledTooltip(btn, label, `vela-topbar-scroll-${dir}`, this.tooltips);
            this.relabels.push(() => btn.setAttribute('aria-label', this.t(label)));
            btn.addEventListener('pointerdown', (e) => {
                if (e.button !== 0) return;
                this.startArrowHold(sign);
            });
            for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur'] as const) {
                btn.addEventListener(ev, () => this.stopArrowHold());
            }
            btn.addEventListener('click', () => {
                if (this.scrollHoldUsed) {
                    this.scrollHoldUsed = false;
                    return;
                }
                this.slideTrack(sign);
            });
            return btn;
        };
        this.scrollPrevBtn = makeScrollArrow('prev', 'chevron-left', TEXT.scrollLeft);
        this.scrollNextBtn = makeScrollArrow('next', 'chevron-right', TEXT.scrollRight);

        this.layoutBar();
        host.appendChild(this.el);

        this.el.addEventListener('scroll', () => {
            if (this.scrollRaf == null) this.scrollTargetLeft = null;
            this.syncScrollArrows();
        }, { passive: true });
        this.el.addEventListener(
            'wheel',
            (e) => {
                if (this.el.scrollWidth <= this.el.clientWidth + 1) return;
                const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
                if (delta !== 0) {
                    e.preventDefault();
                    this.glideTrackBy(delta);
                }
            },
            { passive: false },
        );

        this.disposeDrag = attachToolbarDrag(this.el, {
            axis: 'x',
            items: () => {
                const collect = (container: HTMLElement, section: 'left' | 'right') =>
                    [...container.children]
                        .filter(
                            (child): child is HTMLElement =>
                                child instanceof HTMLElement &&
                                child !== this.rightContainer &&
                                !child.classList.contains('vela-topbar-scroll') &&
                                typeof child.dataset.topbarId === 'string' &&
                                child.dataset.topbarFixed === undefined &&
                                child.dataset.topbarHidden === undefined &&
                                !child.hidden &&
                                !(child.dataset.topbarId.startsWith('actions:') && child.childElementCount === 0),
                        )
                        .map((el) => ({ id: el.dataset.topbarId!, el, section }));
                return [...collect(this.el, 'left'), ...collect(this.rightContainer, 'right')];
            },
            resolveSection: (clientX, _y, current) => {
                const rightRect = this.rightContainer.getBoundingClientRect();
                if (rightRect.width > 0 && clientX >= rightRect.left - 12) return 'right';
                const leftEls = [...this.el.children].filter(
                    (el): el is HTMLElement =>
                        el !== this.rightContainer && !el.classList.contains('vela-topbar-scroll') && el instanceof HTMLElement,
                );
                const leftLast = leftEls[leftEls.length - 1];
                const leftEnd = leftLast ? leftLast.getBoundingClientRect().right : 0;
                if (leftEnd > 0 && clientX <= leftEnd + 12) return 'left';
                return current;
            },
            onStart: () => {
                this.tfMenu.api.setOpen(false);
                this.styleMenu.api.setOpen(false);
                this.styleChipMenu?.api.setOpen(false);
                this.exportMenu?.api.setOpen(false);
                this.themeMenu?.api.setOpen(false);
                this.easterEggMenu?.api.setOpen(false);
                this.layoutPicker?.close();
                this.closeSaveLayoutsPopover();
            },
            onReorder: ({ movedId, fromSection, toSection, toSectionIdx }) => {
                this.reorderTool(
                    movedId,
                    fromSection === 'right' ? 'right' : 'left',
                    toSection === 'right' ? 'right' : 'left',
                    toSectionIdx,
                );
            },
        });
        this.dockMag = attachDockMagnify(this.el, {
            axis: 'x',
            items: () =>
                [
                    ...this.el.querySelectorAll<HTMLElement>(
                        '.vela-widget-tool, .vela-widget-symbol, .vela-widget-tf, .vela-widget-tf-caret, .vela-widget-style-chip, .vela-widget-style, .vela-widget-indicators, .vela-widget-replay, .vela-widget-login, .vela-widget-action-left',
                    ),
                ].filter((el) => !el.hidden && !el.closest('[hidden]') && !el.closest('[data-topbar-hidden]')),
            targetOf: (el) => {
                const icon = el.classList.contains('vela-widget-tool') ? el.querySelector<HTMLElement>('.vela-icon') : null;
                return icon ?? el;
            },
            intensity: 0.85,
            origin: 'center center',
            nudgePx: 0,
            nudgeAxis: 'y',
        });
        this.renderTfChips();
        this.renderStyleChips();
        // Snap after layout; RO catches later reflows (symbol / timeframe length).
        this.onHairlineSync();
        this.hairlineRo = new ResizeObserver(this.onHairlineSync);
        this.hairlineRo.observe(this.el);
        doc.defaultView?.addEventListener('resize', this.onHairlineSync);
        this.renderActions();
        this.syncScrollArrows();

        this.labeledTooltip(this.tfCaret, TEXT.timeframe, 'vela-topbar-tf', this.tooltips);
        this.labeledTooltip(this.styleButton, TEXT.chartStyle, 'vela-topbar-style', this.tooltips);
        if (this.layoutButton && opts.layout) {
            this.labeledTooltip(this.layoutButton, TEXT.layout, 'vela-topbar-layout', this.tooltips);
            const layout = opts.layout;
            this.layoutPicker = new LayoutPicker({
                trigger: this.layoutButton,
                host,
                ...(opts.i18n ? { i18n: opts.i18n } : {}),
                shape: () => layout.shape(),
                presets: () => layout.presets().map((p) => ({ ...p, checked: p.id === this.layoutId })),
                onSelectGrid: (rows, cols) => layout.onSelectGrid(rows, cols),
                onSelectPreset: (id) => layout.onSelectPreset(id),
                syncs: () => layout.syncs(),
                onToggleSync: (id) => layout.onToggleSync(id),
            });
        }
        this.tfMenu = new DropdownMenu({
            trigger: this.tfCaret,
            triggerId: 'vela-topbar-tf',
            host,
            i18n: opts.i18n ?? null,
            items: this.tfItems(),
            onSelect: (id) => {
                if (id === CUSTOM_TIMEFRAME_ID) opts.onCustomTimeframe?.();
                else opts.onTimeframe(id);
            },
            onFavorite: (id, on) => opts.onTimeframeFavorite?.(id, on),
            // Timeframe labels are two-or-three characters ("1m", "4h", "1D") — the
            // stylesheet's default min-width would leave the list mostly empty.
            minWidth: '84px',
        });
        this.styleMenu = new DropdownMenu({
            trigger: this.styleButton,
            triggerId: 'vela-topbar-style',
            host,
            i18n: opts.i18n ?? null,
            items: this.styleItems(),
            onSelect: (id) => opts.onPriceStyle(id),
            onFavorite: (id, on) => opts.onPriceStyleFavorite?.(id, on),
            iconBadges: true,
        });
        if (opts.onStyleSettings) {
            const contentId = this.styleMenu.api.getContentProps().id;
            const listEl = contentId
                ? (doc.getElementById(contentId) ??
                   [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-content"]')].find((el) => el.id === contentId))
                : null;
            listEl?.addEventListener('contextmenu', (e) => {
                const row = (e.target as Element | null)?.closest<HTMLElement>('[data-slot~="dropdown-menu-item"][data-value]');
                const id = row?.dataset.value;
                if (!id || row.dataset.disabled !== undefined) return;
                e.preventDefault();
                e.stopPropagation();
                this.styleMenu.api.setOpen(false);
                opts.onStyleSettings?.(id);
            });
        }
    }

    private layoutBar(): void {
        const doc = this.el.ownerDocument;
        const primaries = new Set(['symbol', 'timeframes', 'style', 'layout', 'indicators', 'replay']);
        const builtin = new Set<string>(TOPBAR_BUILTIN_IDS);
        this.itemEls.clear();

        const buildSide = (list: readonly string[], side: 'left' | 'right'): HTMLElement[] => {
            const out: HTMLElement[] = [];
            for (const [i, id] of list.entries()) {
                const els = this.renderBarSideEls(side, id);
                if (els.length === 0) continue;
                const item = [...els];
                if (primaries.has(id) && i < list.length - 1) {
                    const sep = doc.createElement('span');
                    sep.className = 'vela-sep';
                    item.push(sep);
                }
                out.push(...item);
                if (builtin.has(id) && id !== 'actions') this.itemEls.set(id, item);
            }
            return out;
        };

        this.rightContainer.replaceChildren(...buildSide(this.comp.right, 'right'));
        this.el.replaceChildren(this.scrollPrevBtn, ...buildSide(this.comp.left, 'left'), this.rightContainer, this.scrollNextBtn);
        this.syncScrollArrows();
        this.dockMag?.sync();
    }

    private reorderTool(rawMovedId: string, fromSection: 'left' | 'right', toSection: 'left' | 'right', toSectionIdx: number): void {
        const movedId = rawMovedId.startsWith('actions:') ? 'actions' : rawMovedId;
        if (movedId === 'timeframes') return;
        // Keep side-specific `actions` flow slots within their own side.
        const destSection = movedId === 'actions' ? fromSection : toSection;

        const visibleIds = (container: HTMLElement): string[] =>
            [...container.children]
                .filter(
                    (el): el is HTMLElement =>
                        el instanceof HTMLElement &&
                        typeof el.dataset.topbarId === 'string' &&
                        el.dataset.topbarFixed === undefined &&
                        el.dataset.topbarHidden === undefined &&
                        !el.hidden &&
                        !(el.dataset.topbarId.startsWith('actions:') && el.childElementCount === 0),
                )
                .map((el) => (el.dataset.topbarId!.startsWith('actions:') ? 'actions' : el.dataset.topbarId!));

        const visSrc = visibleIds(fromSection === 'left' ? this.el : this.rightContainer);
        const visDst = fromSection === destSection ? visSrc : visibleIds(destSection === 'left' ? this.el : this.rightContainer);
        const targetAnchorId =
            destSection === fromSection
                ? visDst.filter((id) => id !== movedId)[toSectionIdx]
                : visDst[toSectionIdx];

        const removeId = (list: string[], id: string): void => {
            const idx = list.indexOf(id);
            if (idx >= 0) list.splice(idx, 1);
        };
        const left = this.comp.left.filter((id) => id !== 'timeframes');
        const right = [...this.comp.right];
        removeId(fromSection === 'left' ? left : right, movedId);

        const dstList = destSection === 'left' ? left : right;
        const anchorPos = targetAnchorId !== undefined ? dstList.indexOf(targetAnchorId) : -1;
        if (anchorPos >= 0) dstList.splice(anchorPos, 0, movedId);
        else dstList.push(movedId);

        if (this.baseTfIndex >= 0) {
            left.splice(Math.min(this.baseTfIndex, left.length), 0, 'timeframes');
        }
        this.comp.left = left;
        this.comp.right = right;
        writeTopbarOrder({ left, right });
        this.layoutBar();
        this.onHairlineSync();
    }

    setSymbol(symbol: string): void {
        this.symbolEl.textContent = parseSymbol(symbol).ticker;
    }

    setTimeframe(tf: string): void {
        this.timeframe = tf;
        this.tfMenu.setItems(this.tfItems());
        this.renderTfChips();
    }

    /** Reflect the timeframes the current symbol's source cannot serve (greyed in the menu). */
    setUnavailableTimeframes(unavailable: readonly string[] = []): void {
        this.unavailableTimeframes = new Set(unavailable);
        this.tfMenu.setItems(this.tfItems());
    }

    /** Reflect the favorite-timeframe set — the quick-switch chips and the dropdown stars. */
    setTimeframeFavorites(favs: readonly string[]): void {
        this.tfFavs = [...favs];
        this.renderTfChips();
        this.tfMenu.setItems(this.tfItems());
    }

    /** Rebuild the quick-switch chips (current value changed, or the favorite set did). */
    private renderTfChips(): void {
        const doc = this.el.ownerDocument;
        this.tfChipsHost.replaceChildren();
        const stars = this.opts.onTimeframeFavorite !== undefined;
        const chips = stars ? favoriteTimeframeChips(this.tfFavs) : [];
        const currentIsFav = chips.includes(this.timeframe);
        // Unstarred current sits next to the caret so the favorite row never jumps.
        const shown = currentIsFav || chips.length === 0 ? chips : [...chips, this.timeframe];
        for (const tf of shown) {
            const b = doc.createElement('button');
            b.className = 'vela-widget-tf';
            const label = timeframeLabel(tf, this.i18n);
            b.textContent = label;
            if (tf === this.timeframe) {
                b.dataset.current = '1';
                b.setAttribute('aria-current', 'true');
            } else {
                b.setAttribute('aria-label', this.t(TEXT.switchTimeframe, { timeframe: label }));
                b.addEventListener('click', () => this.opts.onTimeframe(tf));
            }
            this.tfChipsHost.appendChild(b);
        }
        this.tfCaret.replaceChildren();
        if (chips.length === 0) {
            this.tfCaret.dataset.solo = '1';
            this.tfCaret.append(doc.createTextNode(timeframeLabel(this.timeframe, this.i18n)), iconEl('chevron-down', doc));
            this.tfCaret.setAttribute('aria-label', this.t(TEXT.currentTimeframe, { timeframe: timeframeLabel(this.timeframe, this.i18n) }));
        } else {
            delete this.tfCaret.dataset.solo;
            this.tfCaret.appendChild(iconEl('chevron-down', doc));
            this.tfCaret.setAttribute('aria-label', this.t(TEXT.timeframes));
        }
        this.onHairlineSync(); // the cluster width changed
    }

    /** Reflect the style the chart draws, and the styles its symbol's data cannot draw
     *  (greyed in the menu with a tooltip saying why; omitted ⇒ none). */
    setPriceStyle(style: string, unavailable: readonly string[] = []): void {
        this.priceStyle = style;
        this.unavailableStyles = new Set(unavailable);
        this.renderStyleChips();
        this.styleMenu.setItems(this.styleItems());
    }

    /** Update the stars in the chart-style menu and quick-switch toolbar chips. */
    setPriceStyleFavorites(favs: readonly string[]): void {
        this.styleFavs = [...favs];
        this.renderStyleChips();
        this.styleMenu.setItems(this.styleItems());
    }

    /** Rebuild pinned chart-style favorite buttons and right-click removal context menu. */
    private renderStyleChips(): void {
        const doc = this.el.ownerDocument;
        for (const tip of this.styleChipTooltips) tip.destroy();
        this.styleChipTooltips = [];
        this.styleChipsHost.replaceChildren();

        const valid = new Set(priceStyleIds());
        const stars = this.opts.onPriceStyleFavorite !== undefined;
        const favs = stars ? this.styleFavs.filter((id) => valid.has(id)) : [];
        const shown = favs.length === 0 ? [] : favs.includes(this.priceStyle) ? favs : [...favs, this.priceStyle];

        for (const id of shown) {
            const label = priceStyleLabel(id, this.i18n);
            const icon = priceStyleIcon(id);
            const isCurrent = id === this.priceStyle;
            const isFav = favs.includes(id);

            const b = doc.createElement('button');
            b.type = 'button';
            b.className = 'vela-widget-style-chip';
            b.dataset.style = id;
            if (isCurrent) {
                b.dataset.current = '1';
                b.setAttribute('aria-current', 'true');
            }
            if (icon) b.appendChild(iconEl(icon, doc));
            else b.appendChild(doc.createTextNode(label));
            b.setAttribute('aria-label', label);
            this.styleChipTooltips.push(new Tooltip(b, { content: label, triggerId: `vela-style-chip-${id}`, host: this.host }));

            if (!isCurrent) {
                b.addEventListener('click', () => this.opts.onPriceStyle(id));
            }
            if ((isFav && stars) || this.opts.onStyleSettings) {
                b.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this.openStyleChipContextMenu(id, e.clientX, e.clientY, isFav && stars);
                });
            }
            this.styleChipsHost.appendChild(b);
        }

        this.renderStyleButton(doc, shown.length > 0);
        this.onHairlineSync();
    }

    private openStyleChipContextMenu(styleId: string, x: number, y: number, removable: boolean): void {
        const items: MenuItemDescriptor[] = [];
        if (this.opts.onStyleSettings) {
            items.push({
                id: 'settings',
                label: this.t(TEXT.styleSettings, { style: priceStyleLabel(styleId, this.i18n) }),
                icon: 'gear',
            });
        }
        if (removable) {
            items.push({ id: 'remove', label: this.t(TEXT.removeStyleFromToolbar), icon: 'close', separatorBefore: items.length > 0 });
        }
        if (items.length === 0) return;
        this.styleChipMenu?.destroy();
        this.styleChipMenu = new DropdownMenu({
            host: this.host,
            items,
            onSelect: (actionId) => {
                if (actionId === 'settings') this.opts.onStyleSettings?.(styleId);
                else if (actionId === 'remove') this.opts.onPriceStyleFavorite?.(styleId, false);
            },
        });
        this.styleChipMenu.openAt(x, y);
    }

    /** Reflect the current workspace layout (no-op without the layout dropdown). */
    setLayout(id: string): void {
        if (!this.layoutButton) return;
        this.layoutId = id;
        this.renderLayoutButton(this.layoutButton.ownerDocument);
        this.layoutPicker?.refresh();
    }

    private renderLayoutButton(doc: Document): void {
        if (!this.layoutButton) return;
        this.layoutButton.replaceChildren();
        // The host's glyph of the current layout, else the registered 'layout' icon;
        // with neither, the current layout id as text.
        const glyph = this.opts.layout?.glyph?.();
        if (glyph || iconMarkup('layout')) {
            const icon = iconEl('layout', doc);
            if (glyph) icon.innerHTML = glyph;
            this.layoutButton.appendChild(icon);
        } else {
            this.layoutButton.appendChild(doc.createTextNode(this.layoutId ?? ''));
        }
        this.layoutButton.setAttribute('aria-label', this.t(TEXT.currentLayout, { layout: this.layoutId ?? '' }));
    }

    private renderStyleButton(doc: Document, hasChips = false): void {
        this.styleButton.replaceChildren();
        if (hasChips) {
            this.styleButton.dataset.chips = '1';
            this.styleButton.appendChild(iconEl('chevron-down', doc));
            this.styleButton.setAttribute('aria-label', this.t(TEXT.chartStyle));
            return;
        }
        delete this.styleButton.dataset.chips;
        const icon = priceStyleIcon(this.priceStyle);
        // Icon-only entry (like the reference app); the label lives in the tooltip and the
        // dropdown rows. Unknown plugin styles without an icon fall back to their label.
        if (icon) this.styleButton.appendChild(iconEl(icon, doc));
        else this.styleButton.appendChild(doc.createTextNode(priceStyleLabel(this.priceStyle, this.i18n)));
        this.styleButton.setAttribute('aria-label', this.t(TEXT.currentStyle, { style: priceStyleLabel(this.priceStyle, this.i18n) }));
    }

    /** Re-project the contributed topbar actions (call after registrations change).
     *  An action PINNED by the composition renders into its named slot (list position
     *  wins over `align`/`order`); the rest flow into the side's `actions` slot — or
     *  not at all when an explicit list omits it (the list is the side's contract). */
    renderActions(): void {
        const ctx = this.opts.getContext?.();
        this.actionsHost.replaceChildren();
        this.leftActionsHost.replaceChildren();
        for (const pin of this.pinned.values()) pin.host.replaceChildren();
        // Icon-only action buttons carry kit tooltips — dispose the previous render's
        // machines before the buttons they were bound to are discarded.
        for (const t of this.actionTooltips) t.destroy();
        this.actionTooltips = [];
        const doc = this.actionsHost.ownerDocument;
        const flowLeft = this.comp.left.includes('actions');
        const flowRight = this.comp.right.includes('actions');
        const builtin = new Set<string>(TOPBAR_BUILTIN_IDS);
        for (const action of widgetActions('topbar', ctx)) {
            const pin = this.pinned.get(action.id);
            // A built-in-id action renders only through its slot pin, or through the
            // flow when the override opted back into it (default side + `order`) —
            // never as an ordinary extra button beside a still-native slot.
            if (!pin && builtin.has(action.id) && !this.flowingOverrides.has(action.id)) continue;
            const left = pin ? pin.left : action.align === 'left';
            if (!pin && !(left ? flowLeft : flowRight)) continue;
            const iconOnly = action.iconOnly === true && !!action.icon;
            if (action.iconOnly === true && !action.icon && !this.warnedIconless.has(action.id)) {
                this.warnedIconless.add(action.id);
                console.warn(`[vela] widget action "${action.id}": iconOnly needs an \`icon\` — rendering the label instead.`);
            }
            const b = doc.createElement('button');
            // Left actions wear the primary-chrome styling (the built-in Indicators
            // button's own class list); right actions keep the compact tool look — and
            // icon-only ones on the right take the native 32px TOOL chrome outright,
            // so a slot override is pixel-faithful to the button it replaces.
            b.className = left ? 'vela-widget-action-left' : iconOnly ? 'vela-widget-tool' : 'vela-widget-action';
            b.dataset.actionId = action.id;
            if (action.icon) b.appendChild(iconEl(action.icon, doc));
            const label = textOf(ctx?.i18n ?? this.i18n, action.label);
            if (iconOnly) {
                // The label still speaks — as the accessible name and the hover tooltip.
                b.setAttribute('aria-label', label);
                this.actionTooltips.push(new Tooltip(b, { content: label, triggerId: `vela-action-${action.id}`, host: this.host }));
            } else {
                b.appendChild(doc.createTextNode(label));
            }
            b.addEventListener('click', () => {
                const c = this.opts.getContext?.();
                if (c) action.run(c);
            });
            (pin ? pin.host : left ? this.leftActionsHost : this.actionsHost).appendChild(b);
        }
        this.leftActionsSep.hidden = this.leftActionsHost.childElementCount === 0;
        this.onHairlineSync(); // the visible hairline set may have changed
    }

    setIndicatorCount(_n: number): void {
        // Count badge intentionally hidden — kept as a no-op so hosts can keep calling it.
    }

    setReplayActive(active: boolean): void {
        if (!this.replayBtn) return;
        if (active) this.replayBtn.dataset.active = '1';
        else delete this.replayBtn.dataset.active;
    }

    /** Hide or show a rendered built-in item (and its trailing hairline). An item the
     *  composition left out has nothing to show; the call is a no-op for it. */
    setItemVisible(id: string, visible: boolean): void {
        for (const el of this.itemEls.get(id) ?? []) {
            if (visible) delete el.dataset.topbarHidden;
            else el.dataset.topbarHidden = '1';
        }
    }

    /** Enable/disable the undo and redo tools from the host's unified history. */
    setHistoryState(canUndo: boolean, canRedo: boolean): void {
        this.undoBtn.disabled = !canUndo;
        this.redoBtn.disabled = !canRedo;
    }

    setAlertCount(n: number): void {
        this.alertsBadge.textContent = n > 9 ? '9+' : String(n);
        this.alertsBadge.style.display = n > 0 ? '' : 'none';
    }

    /** Reflect the signed-in account on the topbar login button (null returns to "Log in"). */
    setLoginAccount(account: LoginAccount | null): void {
        this.loginAccount = account;
        this.syncLoginButton();
    }

    private syncLoginButton(): void {
        const text = this.loginAccount ? (this.loginAccount.name || this.loginAccount.email) : this.t(TEXT.login);
        if (this.loginLabel) this.loginLabel.textContent = text;
        this.loginBtn.setAttribute('aria-label', text);
        if (this.loginAccount) this.loginBtn.dataset.signedIn = '1';
        else delete this.loginBtn.dataset.signedIn;
    }

    /** Reflect the active workspace theme id (`light`, `black`, `dark`, `retro`, `bloomberg`, or registered id). */
    setTheme(theme: ThemeId): void {
        this.themeId = theme;
        if (this.themeBtn) {
            this.themeBtn.dataset.theme = theme;
            this.themeBtn.replaceChildren(iconEl(this.themeIconFor(theme), this.themeBtn.ownerDocument));
        }
        if (this.easterEggBtn) {
            const mode = terminalModeOfThemeId(theme);
            this.easterEggBtn.dataset.mode = mode;
            if (mode !== 'normal') this.easterEggBtn.dataset.active = '1';
            else delete this.easterEggBtn.dataset.active;
        }
        this.themeMenu?.setItems(this.themeItems());
        this.easterEggMenu?.setItems(this.easterEggItems());
    }

    /**
     * Replace the side-panel toggle group — one icon button per docked panel, in the dock's own
     * order. The dock calls this whenever its panel set changes (built-ins at construction,
     * contributed panels on every `refreshActions()`), then pushes each pressed state.
     */
    setPanelButtons(buttons: readonly SidePanelButton[], onClick: (id: string) => void): void {
        for (const t of this.panelTooltips) t.destroy();
        this.panelTooltips = [];
        this.panelBtns.clear();
        this.panelsHost.replaceChildren();
        for (const b of buttons) {
            const el = this.toolButton(`vela-widget-panel-${b.id}`, b.icon, b.title, () => onClick(b.id), this.panelTooltips);
            this.panelBtns.set(b.id, el);
            this.panelsHost.appendChild(el);
        }
    }

    /** Reflect a docked side panel's open state on its button — the panels toggle each other,
     *  so the dock pushes the state rather than the button assuming it. */
    setPanelActive(id: string, open: boolean): void {
        const btn = this.panelBtns.get(id);
        if (btn) btn.dataset.active = open ? '1' : '';
    }

    /** Refresh saved layouts UI (active caret highlight & open popover list). */
    refreshSavedLayouts(): void {
        this.syncSaveLayoutsButton();
        if (this.saveLayoutsBody && this.saveLayoutsPopover) {
            this.renderSaveLayoutsBody(this.saveLayoutsBody);
        }
    }

    private syncSaveLayoutsButton(): void {
        if (!this.saveLayoutsBtn || !this.opts.savedLayouts) return;
        const active = this.opts.savedLayouts.activeId() !== null;
        this.saveLayoutsBtn.dataset.active = active ? '1' : '0';
    }

    private toggleSaveLayoutsPopover(): void {
        if (this.saveLayoutsPopover) {
            this.closeSaveLayoutsPopover();
            return;
        }
        if (!this.saveLayoutsBtn || !this.opts.savedLayouts) return;
        this.editingLayoutId = null;
        this.saveLayoutsPopover = new Popover({
            trigger: this.saveLayoutsBtn,
            host: this.host,
            side: 'bottom',
            align: 'end',
            sideOffset: 6,
            className: 'vela-save-layouts-pop',
            content: (body) => {
                this.saveLayoutsBody = body;
                this.renderSaveLayoutsBody(body);
            },
            onClose: () => {
                this.saveLayoutsPopover = null;
                this.saveLayoutsBody = null;
                this.editingLayoutId = null;
            },
        });
        this.saveLayoutsPopover.show();
    }

    private closeSaveLayoutsPopover(): void {
        this.saveLayoutsPopover?.destroy();
        this.saveLayoutsPopover = null;
        this.saveLayoutsBody = null;
        this.editingLayoutId = null;
    }

    private renderSaveLayoutsBody(body: HTMLElement): void {
        const api = this.opts.savedLayouts;
        if (!api) return;
        const doc = this.el.ownerDocument;
        body.replaceChildren();

        const hdr = doc.createElement('div');
        hdr.className = 'vela-sl-hdr';
        const title = doc.createElement('h4');
        title.className = 'vela-sl-title';
        title.textContent = this.t(TEXT.savedLayoutsTitle);
        const closeBtn = createButton({
            variant: 'ghost',
            size: 'icon-xs',
            icon: 'close',
            label: this.t(TEXT.closeSavedLayouts),
            onClick: () => this.closeSaveLayoutsPopover(),
        });
        hdr.append(title, closeBtn.el);
        body.appendChild(hdr);

        const createRow = doc.createElement('form');
        createRow.className = 'vela-sl-create';
        const input = doc.createElement('input');
        input.type = 'text';
        input.className = 'vela-sl-input';
        input.placeholder = this.t(TEXT.layoutNamePlaceholder);
        const suggested = api.defaultName?.();
        if (suggested) input.value = suggested;
        const submitBtn = createButton({
            variant: 'default',
            size: 'sm',
            text: this.t(TEXT.saveNewLayout),
            className: 'vela-sl-save-new',
            onClick: () => submitNew(),
        });
        const submitNew = (): void => {
            const name = input.value.trim() || suggested || 'Layout';
            api.onSaveNew(name);
            this.refreshSavedLayouts();
        };
        createRow.addEventListener('submit', (e) => {
            e.preventDefault();
            submitNew();
        });
        createRow.append(input, submitBtn.el);
        body.appendChild(createRow);

        const list = doc.createElement('div');
        list.className = 'vela-sl-list';
        const items = api.list();
        const activeId = api.activeId();

        if (items.length === 0) {
            const empty = doc.createElement('div');
            empty.className = 'vela-sl-empty';
            empty.textContent = this.t(TEXT.noSavedLayouts);
            list.appendChild(empty);
        } else {
            for (const item of items) {
                const isActive = item.id === activeId;
                const row = doc.createElement('div');
                row.className = 'vela-sl-row';
                row.dataset.layoutId = item.id;
                row.dataset.active = isActive ? '1' : '0';

                if (this.editingLayoutId === item.id) {
                    const form = doc.createElement('form');
                    form.className = 'vela-sl-rename-form';
                    const editInput = doc.createElement('input');
                    editInput.type = 'text';
                    editInput.className = 'vela-sl-input';
                    editInput.value = item.name;
                    const commitRename = (save: boolean): void => {
                        if (save) {
                            const nextName = editInput.value.trim();
                            if (nextName) api.onRename(item.id, nextName);
                        }
                        this.editingLayoutId = null;
                        this.renderSaveLayoutsBody(body);
                    };
                    editInput.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            commitRename(true);
                        } else if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            commitRename(false);
                        }
                    });
                    form.addEventListener('submit', (e) => {
                        e.preventDefault();
                        commitRename(true);
                    });
                    const okBtn = createButton({
                        variant: 'secondary',
                        size: 'xs',
                        icon: 'check',
                        label: this.t(TEXT.renameLayout),
                        onClick: () => commitRename(true),
                    });
                    form.append(editInput, okBtn.el);
                    row.appendChild(form);
                    queueMicrotask(() => {
                        editInput.focus();
                        editInput.select();
                    });
                } else {
                    const loadBtn = doc.createElement('button');
                    loadBtn.type = 'button';
                    loadBtn.className = 'vela-sl-load';
                    loadBtn.addEventListener('click', () => {
                        api.onLoad(item.id);
                        this.closeSaveLayoutsPopover();
                    });

                    const nameRow = doc.createElement('span');
                    nameRow.className = 'vela-sl-name-row';
                    const nameEl = doc.createElement('span');
                    nameEl.className = 'vela-sl-name';
                    nameEl.textContent = item.name;
                    nameRow.appendChild(nameEl);
                    if (isActive) {
                        const badge = doc.createElement('span');
                        badge.className = 'vela-sl-badge';
                        badge.textContent = this.t(TEXT.activeLayoutBadge);
                        nameRow.appendChild(badge);
                    }
                    const summaryEl = doc.createElement('span');
                    summaryEl.className = 'vela-sl-summary';
                    summaryEl.textContent = item.summary;
                    loadBtn.append(nameRow, summaryEl);

                    const actions = doc.createElement('div');
                    actions.className = 'vela-sl-actions';

                    const updateBtn = doc.createElement('button');
                    updateBtn.type = 'button';
                    updateBtn.className = 'vela-sl-icon-btn vela-sl-update';
                    updateBtn.title = this.t(TEXT.updateLayout);
                    updateBtn.setAttribute('aria-label', this.t(TEXT.updateLayout));
                    updateBtn.appendChild(iconEl('save', doc));
                    updateBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        api.onOverwrite(item.id);
                        this.refreshSavedLayouts();
                    });

                    const renameBtn = doc.createElement('button');
                    renameBtn.type = 'button';
                    renameBtn.className = 'vela-sl-icon-btn vela-sl-rename';
                    renameBtn.title = this.t(TEXT.renameLayout);
                    renameBtn.setAttribute('aria-label', this.t(TEXT.renameLayout));
                    renameBtn.appendChild(iconEl('edit', doc));
                    renameBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.editingLayoutId = item.id;
                        this.renderSaveLayoutsBody(body);
                    });

                    const deleteBtn = doc.createElement('button');
                    deleteBtn.type = 'button';
                    deleteBtn.className = 'vela-sl-icon-btn vela-sl-delete';
                    deleteBtn.title = this.t(TEXT.deleteLayout);
                    deleteBtn.setAttribute('aria-label', this.t(TEXT.deleteLayout));
                    deleteBtn.appendChild(iconEl('close', doc));
                    deleteBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        api.onDelete(item.id);
                        this.refreshSavedLayouts();
                    });

                    actions.append(updateBtn, renameBtn, deleteBtn);
                    row.append(loadBtn, actions);
                }

                list.appendChild(row);
            }
        }
        body.appendChild(list);
    }

    destroy(): void {
        this.stopTrackGlide();
        this.dockMag.destroy();
        this.disposeDrag();
        this.closeSaveLayoutsPopover();
        this.hairlineRo?.disconnect();
        const win = this.el.ownerDocument.defaultView;
        win?.removeEventListener('resize', this.onHairlineSync);
        if (this.hairlineRaf) win?.cancelAnimationFrame(this.hairlineRaf);
        this.tfMenu.destroy();
        this.styleMenu.destroy();
        this.styleChipMenu?.destroy();
        this.exportMenu?.destroy();
        this.themeMenu?.destroy();
        this.easterEggMenu?.destroy();
        this.layoutPicker?.destroy();
        for (const t of [...this.tooltips, ...this.styleChipTooltips, ...this.panelTooltips, ...this.actionTooltips]) t.destroy();
        this.el.remove();
    }

    /** One icon-only tool button with its kit tooltip, parked in `sink` for disposal. */
    private toolButton(cls: string, icon: string, tip: MessageLike, onClick: (() => void) | undefined, sink: Tooltip[]): HTMLButtonElement {
        const doc = this.el.ownerDocument;
        const b = doc.createElement('button');
        b.className = `vela-widget-tool ${cls}`;
        b.appendChild(iconEl(icon, doc));
        b.setAttribute('aria-label', this.t(tip));
        // Kit tooltip only — a native `title` on top of it double-tooltips. Explicit host: at
        // construction the topbar is NOT in the DOM yet, so the closest('.vela-ui') fallback
        // would portal to <body> — outside the theme vars.
        const tooltip = new Tooltip(b, { content: this.t(tip), triggerId: `vela-tool-${cls}`, host: this.host });
        sink.push(tooltip);
        this.relabels.push(() => {
            b.setAttribute('aria-label', this.t(tip));
            tooltip.setContent(this.t(tip));
        });
        if (onClick) b.addEventListener('click', onClick);
        return b;
    }

    /** A kit tooltip whose text follows the language. */
    private labeledTooltip(el: HTMLElement, text: MessageLike, triggerId: string, sink: Tooltip[]): void {
        const tooltip = new Tooltip(el, { content: this.t(text), triggerId, host: this.host });
        sink.push(tooltip);
        this.relabels.push(() => tooltip.setContent(this.t(text)));
    }

    /** Re-read every label, tooltip and menu in the current language. */
    relocalize(): void {
        for (const relabel of this.relabels) relabel();
        this.renderTfChips();
        this.renderStyleChips();
        if (this.layoutButton) this.renderLayoutButton(this.layoutButton.ownerDocument);
        this.tfMenu.setItems(this.tfItems());
        this.styleMenu.setItems(this.styleItems());
        this.exportMenu?.setItems(this.exportItems());
        this.themeMenu?.setItems(this.themeItems());
        this.easterEggMenu?.setItems(this.easterEggItems());
        this.layoutPicker?.relabel();
        this.renderActions();
    }

    private easterEggItems(): MenuItemDescriptor[] {
        const mode = terminalModeOfThemeId(this.themeId);
        return [
            { id: 'retro', label: this.t(TEXT.themeRetro), icon: 'easter-egg', checked: mode === 'retro' },
            { id: 'bloomberg', label: this.t(TEXT.themeBloomberg), icon: 'style-candles', checked: mode === 'bloomberg' },
            { id: 'normal', label: this.t(TEXT.themeNormal), icon: this.themeIconFor(this.themeId), separatorBefore: true, checked: mode === 'normal' },
        ];
    }

    private themeIconFor(theme: ThemeId): string {
        return theme === 'light' ? 'market-open' : 'market-closed';
    }

    private themeItems(): MenuItemDescriptor[] {
        const builtins: MenuItemDescriptor[] = [
            { id: 'light', label: this.t(TEXT.themeLight), icon: 'market-open', checked: this.themeId === 'light' },
            { id: 'black', label: this.t(TEXT.themeBlack), icon: 'market-closed', checked: this.themeId === 'black' },
            { id: 'dark', label: this.t(TEXT.themeDark), icon: 'market-closed', checked: this.themeId === 'dark' },
        ];
        const extra = registeredThemes();
        return [
            ...builtins,
            ...extra.map((r, i) => ({
                id: r.id,
                label: r.label,
                checked: this.themeId === r.id,
                ...(i === 0 ? { separatorBefore: true } : {}),
            })),
        ];
    }

    /** Update mini scroll arrow visibility based on horizontal overflow of `.vela-widget-topbar`. */
    syncScrollArrows(): void {
        const overflow = this.el.scrollWidth > this.el.clientWidth + 1;
        if (!overflow) {
            this.scrollPrevBtn.hidden = true;
            this.scrollNextBtn.hidden = true;
            return;
        }
        const left = this.el.scrollLeft;
        const maxLeft = this.el.scrollWidth - this.el.clientWidth;
        this.scrollPrevBtn.hidden = left <= 1;
        this.scrollNextBtn.hidden = left >= maxLeft - 1;
    }

    private slideTrack(dir: -1 | 1): void {
        const step = Math.max(150, Math.round((this.el.clientWidth || 320) * 0.55));
        this.glideTrackBy(dir * step);
    }

    private startArrowHold(dir: -1 | 1): void {
        this.stopArrowHold();
        this.scrollHoldUsed = false;
        const win = this.el.ownerDocument.defaultView;
        if (!win) return;
        this.scrollHoldTimer = win.setTimeout(() => {
            this.scrollHoldTimer = null;
            this.scrollHoldDir = dir;
            this.scrollHoldUsed = true;
            this.ensureTrackGlideLoop();
        }, 170);
    }

    private stopArrowHold(): void {
        const win = this.el.ownerDocument.defaultView;
        if (this.scrollHoldTimer != null) {
            win?.clearTimeout(this.scrollHoldTimer);
            this.scrollHoldTimer = null;
        }
        this.scrollHoldDir = 0;
    }

    private glideTrackBy(deltaPx: number): void {
        const maxLeft = Math.max(0, this.el.scrollWidth - this.el.clientWidth);
        if (maxLeft <= 0) return;
        const base = this.scrollRaf != null && this.scrollTargetLeft != null ? this.scrollTargetLeft : this.el.scrollLeft;
        if (this.scrollRaf == null) this.scrollPos = this.el.scrollLeft;
        this.scrollTargetLeft = Math.max(0, Math.min(maxLeft, base + deltaPx));
        this.ensureTrackGlideLoop();
    }

    private ensureTrackGlideLoop(): void {
        if (this.scrollRaf != null) return;
        const win = this.el.ownerDocument.defaultView;
        if (!win || typeof win.requestAnimationFrame !== 'function') {
            if (this.scrollTargetLeft != null) {
                this.el.scrollLeft = this.scrollTargetLeft;
                this.scrollTargetLeft = null;
                this.syncScrollArrows();
            }
            return;
        }
        this.scrollLastMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const stepFrame = (now: number): void => {
            this.scrollRaf = null;
            const dt = Math.min(0.05, Math.max(0.001, (now - this.scrollLastMs) / 1000));
            this.scrollLastMs = now;
            const maxLeft = Math.max(0, this.el.scrollWidth - this.el.clientWidth);
            if (this.scrollHoldDir !== 0) {
                const holdBase = this.scrollTargetLeft ?? this.scrollPos;
                this.scrollTargetLeft = Math.max(0, Math.min(maxLeft, holdBase + this.scrollHoldDir * 440 * dt));
            }
            if (this.scrollTargetLeft == null) return;
            const target = Math.max(0, Math.min(maxLeft, this.scrollTargetLeft));
            const diff = target - this.scrollPos;
            if (Math.abs(diff) <= 0.75 && this.scrollHoldDir === 0) {
                this.scrollPos = target;
                this.el.scrollLeft = target;
                this.scrollTargetLeft = null;
                this.syncScrollArrows();
                return;
            }
            // Critically damped sub-pixel easing curve (~15 rad/s) — buttery smooth across 60Hz/120Hz displays.
            const alpha = 1 - Math.exp(-15 * dt);
            this.scrollPos += diff * alpha;
            this.el.scrollLeft = this.scrollPos;
            this.syncScrollArrows();
            this.scrollRaf = win.requestAnimationFrame(stepFrame);
        };
        this.scrollRaf = win.requestAnimationFrame(stepFrame);
    }

    private stopTrackGlide(): void {
        this.stopArrowHold();
        const win = this.el.ownerDocument.defaultView;
        if (this.scrollRaf != null) {
            win?.cancelAnimationFrame(this.scrollRaf);
            this.scrollRaf = null;
        }
        this.scrollTargetLeft = null;
    }

    /** Paint each `.vela-sep` as exactly one device pixel, snapped to the pixel grid. */
    private syncHairlines(): void {
        const win = this.el.ownerDocument.defaultView;
        if (!win) return;
        const dpr = win.devicePixelRatio || 1;
        for (const el of this.el.querySelectorAll<HTMLElement>('.vela-sep')) {
            el.style.width = `${1 / dpr}px`;
            el.style.transform = '';
            const left = el.getBoundingClientRect().left;
            const dx = Math.round(left * dpr) / dpr - left;
            if (dx) el.style.transform = `translateX(${dx}px)`;
        }
    }

    private tfItems(): MenuItemDescriptor[] {
        // Stars only when the host handles the toggle — a starless dropdown otherwise.
        const stars = this.opts.onTimeframeFavorite !== undefined;
        let prevGroup: string | null = null;
        // A custom interval becomes a normal selectable row while it is active, so the
        // user can star it and keep it in the quick-switch chips.
        const timeframes = this.opts.timeframes.includes(this.timeframe) ? this.opts.timeframes : [...this.opts.timeframes, this.timeframe];
        const items: MenuItemDescriptor[] = timeframes.map((tf) => {
            const group = timeframeFamily(tf);
            const separatorBefore = prevGroup !== null && group !== prevGroup;
            prevGroup = group;
            const disabled = this.unavailableTimeframes.has(tf);
            return {
                id: tf,
                label: timeframeLabel(tf, this.i18n),
                checked: tf === this.timeframe,
                ...(separatorBefore ? { separatorBefore: true } : {}),
                ...(disabled ? { disabled: true, title: this.t(TEXT.timeframeUnavailable) } : {}),
                ...(stars ? { favorite: this.tfFavs.includes(tf) } : {}),
            };
        });
        if (this.opts.onCustomTimeframe) {
            items.push({ id: CUSTOM_TIMEFRAME_ID, label: this.t(TEXT.customTimeframe), separatorBefore: items.length > 0 });
        }
        return items;
    }

    private styleItems(): MenuItemDescriptor[] {
        // Live list: built-ins ∪ plugin-registered chart types (a registered type shows
        // up here automatically — the SDK's style-picker contribution). Registered types
        // sit BELOW a separator: the built-in price styles and the plugin chart types
        // read as two distinct families.
        const stars = this.opts.onPriceStyleFavorite !== undefined;
        return priceStyleIds().map((id, i) => ({
            id,
            label: priceStyleLabel(id, this.i18n),
            icon: priceStyleIcon(id),
            checked: id === this.priceStyle,
            separatorBefore: i === BUILTIN_PRICE_STYLES.length,
            ...(this.unavailableStyles.has(id) ? { disabled: true, title: this.t(PRICE_STYLE_UNAVAILABLE) } : {}),
            ...(stars ? { favorite: this.styleFavs.includes(id) } : {}),
        }));
    }

    private exportItems(): MenuItemDescriptor[] {
        return [
            { id: 'csv', label: this.t(TEXT.exportCsv) },
            { id: 'csv-unix', label: this.t(TEXT.exportCsvUnix) },
            { id: 'json', label: this.t(TEXT.exportJson) },
        ];
    }
}

/** Broad timeframe unit family — separates ticks, seconds, and standard time bars cleanly. */
function timeframeFamily(tf: string): 'ticks' | 'seconds' | 'time' {
    const unit = parseTimeframe(tf).unit;
    if (unit === 'T') return 'ticks';
    if (unit === 'S') return 'seconds';
    return 'time';
}

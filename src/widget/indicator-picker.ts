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
    /** Saved user script that can be deleted from the library list. */
    removable?: boolean;
}

const TEXT = {
    title: msg('widget.indicatorPicker.title', 'Indicators'),
    search: msg('widget.indicatorPicker.search', 'What do you want to add?'),
    shortcutHint: msg('widget.indicatorPicker.shortcutHint', '/ from anywhere'),
    activeBadge: msg('widget.indicatorPicker.activeBadge', '{count} active'),
    tabAll: msg('widget.indicatorPicker.tab.all', 'All'),
    tabBuiltin: msg('widget.indicatorPicker.tab.builtin', 'Built-in'),
    tabMine: msg('widget.indicatorPicker.tab.mine', 'Mine'),
    tabFavorites: msg('widget.indicatorPicker.tab.favorites', 'Favorites'),
    beta: msg('widget.indicatorPicker.beta', 'beta'),
    remove: msg('widget.indicatorPicker.remove', 'Remove'),
    onChart: msg('widget.indicatorPicker.onChart', 'On chart · {count}'),
    onChartSub: msg('widget.indicatorPicker.onChartSub', 'Live indicators mounted right now'),
    general: msg('widget.indicatorPicker.general', 'General'),
    myScriptsLabel: msg('widget.indicatorPicker.myScripts', 'My scripts'),
    builtInLabel: msg('widget.indicatorPicker.builtIn', 'Built-in'),
    addBtn: msg('widget.indicatorPicker.add', 'Add'),
    addedBtn: msg('widget.indicatorPicker.added', 'Added'),
    infoHeading: msg('widget.indicatorPicker.infoHeading', 'Information'),
    infoSource: msg('widget.indicatorPicker.infoSource', 'Source'),
    infoLanguage: msg('widget.indicatorPicker.infoLanguage', 'Language'),
    infoCategory: msg('widget.indicatorPicker.infoCategory', 'Category'),
    infoStatus: msg('widget.indicatorPicker.infoStatus', 'Status'),
    statusActive: msg('widget.indicatorPicker.statusActive', 'Added'),
    statusReady: msg('widget.indicatorPicker.statusReady', 'Available'),
    langVela: msg('widget.indicatorPicker.langVela', 'Merkle'),
    langPine: msg('widget.indicatorPicker.langPine', 'PineScript'),
    langTs: msg('widget.indicatorPicker.langTs', 'TypeScript'),
    favToggle: msg('widget.indicatorPicker.favToggle', 'Toggle favorite'),
    closeLabel: msg('widget.indicatorPicker.close', 'Close'),
    noMatch: msg('widget.indicatorPicker.noMatch', 'No indicators match.'),
    empty: msg('widget.indicatorPicker.empty', 'No indicators in the manifest.'),
};

/** The category of a row that declares none (an identity: the heading shows {@link TEXT.general}). */
const GENERAL = 'General';

type PickerTab = 'all' | 'builtin' | 'mine' | 'favorites';

const STYLE_ID = 'vela-widget-indpicker';
const CSS = css`@layer vela.chrome {

.vela-ip-dialog[data-slot='dialog-content'] {
    width: min(94vw, 860px);
    max-width: min(94vw, 860px);
    max-height: min(84vh, 640px);
    background: ${t.bg};
    border: 1px solid ${t.border.strong};
    border-radius: ${t.radius.lg};
}
.vela-ip-dialog [data-slot='dialog-header'] {
    display: none;
}
[data-layout='mobile'] .vela-ip-dialog[data-slot='dialog-content'] {
    width: 100%;
    max-width: 100%;
    max-height: 100%;
}
.vela-ip-shell {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 4px 2px;
    height: min(74vh, 560px);
    min-height: 360px;
}
[data-layout='mobile'] .vela-ip-shell {
    height: auto;
    min-height: 0;
}
.vela-ip-searchrow {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 44px;
    padding: 0 12px 0 14px;
    background: ${t.surface};
    border: 1px solid ${t.border};
    border-radius: ${t.radius.lg};
    transition: border-color ${t.dur.fast} ${t.ease};
}
.vela-ip-searchrow:focus-within { border-color: ${t.border.strong}; }
.vela-ip-searchrow .vela-icon { color: ${t.fg.muted}; flex: none; }
.vela-ip-search {
    flex: 1 1 auto;
    min-width: 0;
    background: transparent;
    color: ${t.fg.bright};
    border: none;
    font-size: 14px;
    outline: none;
}
.vela-ip-search::placeholder { color: ${t.fg.muted}; }
.vela-ip-kbd {
    flex: none;
    display: inline-flex;
    align-items: center;
    padding: 3px 8px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.elev};
    border: 1px solid ${t.border.soft};
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 600;
}
.vela-ip-slotpill {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: ${t.radius.md};
    background: ${t.surface.elev};
    border: 1px solid ${t.border.soft};
    color: ${t.fg};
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
    border-radius: ${t.radius.md};
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-ip-closebtn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-ip-tabsbar {
    display: flex;
    justify-content: center;
    align-items: center;
    flex: none;
}
.vela-ip-tabs[data-slot='tabs-list'] {
    padding: 4px;
    border-radius: ${t.radius.lg};
    background: ${t.surface};
    border: 1px solid ${t.border};
    gap: 4px;
}
.vela-ip-tabs [data-slot='tabs-trigger'] {
    height: 30px;
    padding: 0 14px;
    border-radius: ${t.radius.md};
    font-size: 12.5px;
    font-weight: 600;
}
.vela-ip-tabs [data-slot='tabs-trigger'][data-selected] {
    background: ${t.fg.bright};
    color: ${t.bg};
}
.vela-ip-split {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.85fr);
    gap: 12px;
}
[data-layout='mobile'] .vela-ip-split {
    grid-template-columns: minmax(0, 1fr);
}
.vela-ip-leftcard {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-radius: ${t.radius.lg};
    background: ${t.surface};
    border: 1px solid ${t.border};
    overflow: hidden;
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
    padding: 8px 10px;
    margin-bottom: 6px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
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
    border-radius: ${t.radius.md};
    border: 1px solid transparent;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-ip-row:hover { background: ${t.hover}; }
.vela-ip-row[data-selected='1'] {
    background: ${t.surface.elev};
    border-color: ${t.border.strong};
}
.vela-ip-tile {
    width: 34px;
    height: 34px;
    flex: none;
    border-radius: ${t.radius.md};
    background: color-mix(in srgb, ${t.up} 12%, ${t.surface.sunken});
    border: 1px solid color-mix(in srgb, ${t.up} 24%, ${t.border});
    color: ${t.up};
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.vela-ip-tile[data-native='1'] {
    background: color-mix(in srgb, ${t.accent} 12%, ${t.surface.sunken});
    border-color: color-mix(in srgb, ${t.accent} 26%, ${t.border});
    color: ${t.accent};
}
.vela-ip-row-meta {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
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
    padding: 0 10px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.bright};
    font-size: 11.5px;
    font-weight: 600;
}
.vela-ip-pill[data-added='1'] {
    background: ${t.hover.strong};
    border-color: ${t.border.strong};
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
    border-radius: ${t.radius.md};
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
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border.soft};
    background: ${t.surface.sunken};
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-ip-trash:hover { color: ${t.down}; border-color: ${t.border}; background: ${t.hover}; }
.vela-ip-detail {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
    border-radius: ${t.radius.lg};
    background: ${t.surface};
    border: 1px solid ${t.border};
    overflow-y: auto;
}
[data-layout='mobile'] .vela-ip-detail {
    display: none;
}
.vela-ip-hero {
    height: 136px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
    display: flex;
    align-items: center;
    justify-content: center;
}
.vela-ip-hero-icon {
    width: 48px;
    height: 48px;
    border-radius: ${t.radius.lg};
    background: color-mix(in srgb, ${t.up} 14%, ${t.surface});
    border: 1px solid color-mix(in srgb, ${t.up} 28%, ${t.border});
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
.vela-ip-hero-icon svg { width: 24px; height: 24px; }
.vela-ip-dtitle {
    font-size: 16px;
    font-weight: 700;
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
    height: 34px;
    padding: 0 14px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border.strong};
    background: ${t.surface.elev};
    color: ${t.fg.bright};
    font-size: 12.5px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-ip-dmainbtn:hover { background: ${t.hover.strong}; }
.vela-ip-dmainbtn:active { transform: scale(0.98); }
.vela-ip-diconbtn {
    all: unset;
    box-sizing: border-box;
    width: 34px;
    height: 34px;
    flex: none;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.muted};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}
.vela-ip-diconbtn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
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

        const searchRow = doc.createElement('div');
        searchRow.className = 'vela-ip-searchrow';
        searchRow.append(iconEl('search', doc), this.search, this.kbdHintEl, this.slotPillEl, this.closeBtn);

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

        const shell = doc.createElement('div');
        shell.className = 'vela-ip-shell';
        shell.append(searchRow, tabsBar, split);

        this.dialog = new Dialog({
            title: this.t(TEXT.title),
            ...(opts.i18n ? { i18n: opts.i18n } : {}),
            host: opts.host,
            className: 'vela-ip-dialog',
            draggable: true,
            closeOnInteractOutside: true,
            content: (body) => body.append(shell),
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
            !raw || [r.name, ...(r.aliases ?? [])].some((n) => lower(n).includes(q) || n.toLowerCase().includes(qPlain));

        const matchTab = (r: IndicatorRow): boolean => {
            if (this.activeTab === 'builtin') return Boolean(r.native);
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
            avatar.textContent = r.native ? 'V' : 'M';
            const srcText = doc.createElement('span');
            srcText.textContent = r.removable ? this.t(TEXT.myScriptsLabel) : this.t(TEXT.builtInLabel);
            sub.append(avatar, srcText);
            if (r.beta) {
                const beta = doc.createElement('span');
                beta.className = 'vela-ip-badge';
                beta.textContent = this.t(TEXT.beta);
                sub.appendChild(beta);
            }
            meta.append(name, sub);

            row.append(tile, meta);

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

        // Categorized manifest rows
        const byCat = new Map<string, Array<readonly [IndicatorRow, number]>>();
        library.forEach((r, i) => {
            if (!matchQuery(r) || !matchTab(r)) return;
            if (firstMatchedIdx === null) firstMatchedIdx = i;
            if (this.selectedLibraryIndex === i) selectedStillVisible = true;
            const cat = r.category ?? GENERAL;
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
            title.textContent = cat === GENERAL ? this.t(TEXT.general) : cat;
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
        if (isAdded) mainBtn.append(iconEl('ip-check', doc), doc.createTextNode(this.t(TEXT.addedBtn)));
        else mainBtn.appendChild(doc.createTextNode(this.t(TEXT.addBtn)));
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

        this.detailEl.append(hero, title, actions, infoHdr);
        addKv(TEXT.infoSource, row.removable ? this.t(TEXT.myScriptsLabel) : this.t(TEXT.builtInLabel));
        addKv(TEXT.infoLanguage, this.languageLabel(row));
        addKv(TEXT.infoCategory, !row.category || row.category === GENERAL ? this.t(TEXT.general) : row.category);
        addKv(TEXT.infoStatus, this.t(isAdded ? TEXT.statusActive : TEXT.statusReady));
    }
}

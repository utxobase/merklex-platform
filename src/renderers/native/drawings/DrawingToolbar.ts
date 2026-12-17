import type { VelaTheme } from '../../../core/options';
import type { DrawingTypeKey, SnapMode } from '../../../core/drawings';
import type { ToolbarDefinition, ToolDefinition, ToolGroup, ToolSection } from '../../../core/drawings';
import { icon } from '../../../core/icons';
import { applyChromeTokens } from '../../shared/theme-tokens';
import { attachChromeTooltip } from '../../shared/chrome-tooltip';
import { announceSurface } from '@luxalgo/vela-ui/surface-events';
import { holdForExit, type SurfaceExit } from '@luxalgo/vela-ui/surface-exit';
import { msg } from '../../../core/i18n/message';
import { textOf, upperCase } from '../../../core/i18n/text';
import type { MessageLike, Translator } from '../../../core/i18n/types';
import { attachToolbarDrag, getToolbarDragEnabled } from '../../../ui/dragReorder';
import { attachDockMagnify, type DockMagnifyHandle } from '../../../ui/dockMagnify';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';


const TEXT = {
    cursor: msg('drawing.toolbar.cursor', 'Cursor'),
    measure: msg('drawing.toolbar.measure', 'Measure'),
    eraser: msg('drawing.toolbar.eraser', 'Eraser (click/drag to delete)'),
    stay: msg('drawing.toolbar.stay', 'Stay in drawing mode'),
    sync: msg('drawing.toolbar.sync', 'Sync drawings on all charts'),
    favoritesBar: msg('drawing.toolbar.favoritesBar', 'Favorite drawing tools'),
    favoritesEmpty: msg('drawing.toolbar.favoritesEmpty', 'Star tools in the menu to pin them here'),
    closeFavoritesBar: msg('drawing.toolbar.closeFavoritesBar', 'Hide favorites bar'),
    dragFavoritesBar: msg('drawing.toolbar.dragFavoritesBar', 'Drag to move'),
    collapse: msg('drawing.toolbar.collapse', 'Collapse toolbar'),
    expand: msg('drawing.toolbar.expand', 'Expand toolbar'),
    removeFavorite: msg('drawing.toolbar.removeFavorite', 'Remove from favorites'),
    addFavorite: msg('drawing.toolbar.addFavorite', 'Add to favorites'),
    more: msg('drawing.toolbar.more', '{tool} — more'),
    magnetSnap: msg('drawing.toolbar.magnetSnap', 'Magnet snap'),
    magnetOff: msg('drawing.toolbar.magnetSnapOff', 'Magnet snap: Off'),
    magnetWeak: msg('drawing.toolbar.magnetSnapWeak', 'Magnet snap: Weak'),
    magnetStrong: msg('drawing.toolbar.magnetSnapStrong', 'Magnet snap: Strong'),
    magnet: msg('drawing.toolbar.magnet', 'Magnet'),
    off: msg('drawing.toolbar.magnet.off', 'Off'),
    weak: msg('drawing.toolbar.magnet.weak', 'Weak'),
    strong: msg('drawing.toolbar.magnet.strong', 'Strong'),
};

/** Expanded bar width in px — matches the right sidebar width for symmetric chrome gutters. */
export const TOOLBAR_WIDTH = 52;
/** Collapsed-strip width in px — just the expand chevron. */
export const TOOLBAR_COLLAPSED_WIDTH = 16;
/** Space between the bar's edge and an open flyout: the clearance the topbar dropdowns
 *  keep below the topbar. */
const FLYOUT_GAP = 3;
/** Default icon size (px) matching the right sidebar's 26px icons. */
const TOOLBAR_ICON_SIZE = 26;
const DTB_ORDER_STORAGE = 'vela-drawing-toolbar-order-v1';

function readDtbOrder(): string[] | null {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return null;
        const raw = localStorage.getItem(DTB_ORDER_STORAGE);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return null;
        return parsed.filter((id): id is string => typeof id === 'string');
    } catch {
        return null;
    }
}

function writeDtbOrder(order: readonly string[]): void {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(DTB_ORDER_STORAGE, JSON.stringify(order));
        }
    } catch {
        /* best-effort persistence */
    }
}

/** Cosmetic/placement options — defaults reproduce the in-renderer docked bar exactly. */
export interface DrawingToolbarOptions {
    /** Border/divider color. Default: the theme's border color (follows theme swaps). */
    borderColor?: string;
    /** Bar width in px. In docked (`'absolute'`) use it MUST match the host renderer's
     *  left-gutter reservation ({@link TOOLBAR_WIDTH}, 52). Default 52. */
    width?: number;
    /** `'absolute'` (default): pinned over the renderer's left gutter. `'static'`: a
     *  normal column child — a workspace docks ONE shared bar in its own layout. */
    dock?: 'absolute' | 'static';
    /** Collapse/expand notification — a docked host resizes its gutter reservation to
     *  {@link TOOLBAR_COLLAPSED_WIDTH} / the full width (a static bar reflows on its own). */
    onCollapse?: (collapsed: boolean) => void;
    /** When given, a drawings-sync toggle renders below the stay button: enabled, every
     *  NEWLY CREATED drawing is copied onto the other linked charts and the set stays
     *  linked — edits and removals follow (a multi-chart host's concern — a
     *  single-chart bar omits the callback and never shows it). */
    onDrawingsSync?: (on: boolean) => void;
    /** The chart's (or the workspace's) translator, read each time the bar renders text.
     *  Absent: English. */
    i18n?: () => Translator;
    /** Host container where the movable floating favorites bar mounts (defaults to `host`). */
    floatingHost?: HTMLElement;
    /** Called when the user drags a tool inside the floating favorites bar to reorder it. */
    onReorderFavorites?: (types: DrawingTypeKey[]) => void;
}

/**
 * The vertical drawing toolbar (renderer chrome), docked as a flush bar in the left gutter. Each
 * {@link ToolGroup} is a cell: clicking the icon arms the group's last-used tool; a chevron beside
 * it — its own hover target, revealed on cell hover — opens a flyout listing the group's tools. A
 * cursor button returns to select/idle; measure/eraser modes sit at the bottom, and the magnet is a
 * cell whose chevron opens an Off/Weak/Strong menu (its icon toggles the last-used strength on/off).
 * Below the magnet, a stay-in-drawing-mode toggle keeps tools armed after each placement.
 * Hover and active tints are CSS-driven (`:hover` + `[data-active]`) so they never lag. Every
 * icon carries a themed tooltip (the chrome default 700ms dwell); a group cell's tip names the
 * tool its icon arms (the last-used one). Pure vanilla DOM on the host (a `pointer-events:auto`
 * island).
 */
export class DrawingToolbar {
    private readonly root: HTMLDivElement;
    private def: ToolbarDefinition = { groups: [] };
    private active: DrawingTypeKey | null = null;
    private readonly lastUsed = new Map<string, DrawingTypeKey>();
    /** FAVORITE tool types (core-authoritative; pushed via setFavorites). */
    private favorites = new Set<DrawingTypeKey>();
    /** Per-tool shortcut display strings (host-pushed via setShortcuts). */
    private shortcuts = new Map<DrawingTypeKey, string>();
    /** Star elements of the currently open flyout, by tool type (live-updated, never stale). */
    private readonly starEls = new Map<DrawingTypeKey, HTMLElement>();
    private flyout: HTMLDivElement | null = null;
    private flyoutOwnerId: string | null = null; // group id (or MAGNET_ID) whose flyout is open
    private flyoutCell: HTMLElement | null = null; // the cell the open flyout is anchored to
    /** Closed flyouts still playing their exit animation, by owner id — reopening the same
     *  owner takes its element back instead of stacking a second one on it. */
    private readonly exitingFlyouts = new Map<string, { fly: HTMLDivElement; exit: SurfaceExit }>();
    private readonly groupCells = new Map<string, HTMLElement>(); // the composite cell (hover/active bg + flyout anchor)
    private readonly groupIcons = new Map<string, HTMLButtonElement>(); // the icon button inside each cell
    private cursorBtn: HTMLButtonElement | null = null;
    private magnetCell: HTMLElement | null = null;
    private magnetIcon: HTMLButtonElement | null = null;
    private magnetMode: SnapMode = 'off';
    private lastMagnetOn: SnapMode = 'weak'; // strength restored when the magnet icon toggles back on
    private measureBtn: HTMLButtonElement | null = null;
    private measureActive = false;
    private eraserBtn: HTMLButtonElement | null = null;
    private eraserActive = false;
    private stayBtn: HTMLButtonElement | null = null;
    private stayActive = false;
    private syncBtn: HTMLButtonElement | null = null;
    private syncActive = false;
    private favBarBtn: HTMLButtonElement | null = null;
    private favBarOpen = false;
    private favBar: HTMLDivElement | null = null;
    private favBarExit: SurfaceExit | null = null;
    private favBarPos: { x: number; y: number } | null = null;
    private readonly favBarBtns = new Map<DrawingTypeKey, HTMLButtonElement>();
    private favBarTipDisposers: Array<() => void> = [];
    private collapseBtn: HTMLButtonElement | null = null;
    private collapsed = false;
    private visible = false;
    private readonly tipText = new WeakMap<HTMLElement, string>(); // per-anchor tooltip text (magnet's changes with mode)
    /** Chrome-tooltip disposers — flushed whenever the cells are recreated (rebuild/destroy). */
    private tipDisposers: Array<() => void> = [];
    private customOrder: string[] | null = readDtbOrder();
    private readonly disposeDrag: () => void;
    private readonly dockMag: DockMagnifyHandle;

    /** Explicit border override from options; `null` follows the live theme's border. */
    private readonly borderOverride: string | null;
    private readonly width: number;
    private readonly dock: 'absolute' | 'static';
    private readonly onCollapse: (collapsed: boolean) => void;
    private readonly onDrawingsSync: ((on: boolean) => void) | null;
    private readonly i18n: (() => Translator) | null;
    private readonly floatingHost: HTMLElement;
    private readonly onReorderFavorites: (types: DrawingTypeKey[]) => void;

    constructor(
        private readonly host: HTMLElement,
        private theme: VelaTheme,
        private readonly onArm: (type: DrawingTypeKey | null) => void,
        private readonly onMagnet: (mode: SnapMode) => void = () => {},
        private readonly onMeasure: () => void = () => {},
        private readonly onEraser: () => void = () => {},
        private readonly onToggleFavorite: (type: DrawingTypeKey, on: boolean) => void = () => {},
        private readonly onStayMode: (on: boolean) => void = () => {},
        options: DrawingToolbarOptions = {},
    ) {
        this.borderOverride = options.borderColor ?? null;
        this.width = options.width ?? TOOLBAR_WIDTH;
        this.dock = options.dock ?? 'absolute';
        this.onCollapse = options.onCollapse ?? (() => {});
        this.onDrawingsSync = options.onDrawingsSync ?? null;
        this.i18n = options.i18n ?? null;
        this.floatingHost = options.floatingHost ?? host;
        this.onReorderFavorites = options.onReorderFavorites ?? (() => {});
        ensureStyles();
        this.root = document.createElement('div');
        this.root.className = 'vela-dtb';
        this.styleRoot();
        host.appendChild(this.root);
        this.disposeDrag = attachToolbarDrag(this.root, {
            axis: 'y',
            ignore: (target) => Boolean(target.closest('.vela-dtb-arrow')),
            items: () =>
                [...this.root.querySelectorAll<HTMLElement>('[data-dtb-item-id]')].map((el) => ({
                    id: el.dataset.dtbItemId!,
                    el,
                })),
            onStart: () => this.closeFlyout(),
            onReorder: ({ nextIds }) => {
                this.customOrder = nextIds;
                writeDtbOrder(nextIds);
                this.rebuild();
            },
        });
        this.dockMag = attachDockMagnify(this.root, {
            axis: 'y',
            items: () => [...this.root.querySelectorAll<HTMLElement>('.vela-dtb-btn, .vela-dtb-cell')].filter((el) => !el.hidden && el.style.display !== 'none'),
            targetOf: (el) => el.querySelector<SVGElement>('.vela-dtb-hit svg') ?? el.querySelector<HTMLElement>('.vela-dtb-hit') ?? el,
            intensity: 1,
            origin: 'center center',
            nudgePx: 1,
            nudgeAxis: 'x',
        });
    }

    private t(m: MessageLike, values?: Record<string, string | number>): string {
        return textOf(this.i18n?.() ?? null, m, values);
    }

    /** Re-read every label in the current language (the chart's language changed). */
    relabel(): void {
        this.closeFlyout();
        this.rebuild();
        if (this.favBarOpen) this.renderFavBar();
    }

    /** Live divider/border ink — the option override, else the current theme's border
     *  (so a theme swap re-inks the bar without a rebuild option). */
    private get borderColor(): string {
        return this.borderOverride ?? this.theme.borderColor;
    }

    /** Flush vertical bar pinned to the left gutter (full height, right border, no card chrome).
     *  The shared tokens are written on the root so the scoped stylesheet drives every
     *  hover/active state without per-frame JS — and so a workspace can dock the bar outside a
     *  chart container and still resolve them. */
    private styleRoot(): void {
        const t = this.theme;
        applyChromeTokens(this.root, t);
        // Docked (default): pinned over the renderer's left gutter — width must match the
        // host's gutter reservation. Static: a normal column child (a workspace's
        // shared bar) — the host's own layout places it. Collapsed, the bar narrows to a
        // slim strip carrying only the expand chevron (the stylesheet hides the rest).
        const width = this.collapsed ? TOOLBAR_COLLAPSED_WIDTH : this.width;
        this.root.dataset.collapsed = this.collapsed ? '1' : '';
        const placement = this.dock === 'absolute'
            ? `position:absolute;left:0;top:0;height:100%;width:${width}px;z-index:21;`
            : `position:relative;height:100%;width:${width}px;flex:none;`;
        this.root.style.cssText =
            placement +
            `display:${this.visible ? 'flex' : 'none'};flex-direction:column;gap:4px;` +
            `padding:6px 0;box-sizing:border-box;background:${t.background};border-right:1px solid ${this.borderColor};color:var(--vela-fg-muted);` + // no h-padding → buttons span the bar width
            `pointer-events:auto;overflow-y:auto;overflow-x:hidden;`;
    }

    setDefinition(def: ToolbarDefinition): void {
        this.def = def;
        for (const g of def.groups) {
            const first = g.tools[0];
            if (first && !this.lastUsed.has(g.id)) this.lastUsed.set(g.id, first.type);
        }
        this.rebuild();
        if (this.favBarOpen) this.renderFavBar();
    }

    /** Reflect the core's favorite set. An OPEN flyout updates its stars IN PLACE — starring
     *  is a side action, so it must never close the menu the user is still browsing. */
    setFavorites(types: readonly DrawingTypeKey[]): void {
        this.favorites = new Set(types);
        for (const [type, el] of this.starEls) this.paintStar(el, type);
        if (this.favBarOpen) this.renderFavBar();
    }

    /** Per-tool shortcut hints (pre-formatted display strings, e.g. `'Alt+T'`) shown at the
     *  right edge of the flyout rows, beside the favorite star. */
    setShortcuts(map: Readonly<Partial<Record<DrawingTypeKey, string>>>): void {
        this.shortcuts = new Map(Object.entries(map) as [DrawingTypeKey, string][]);
        if (this.favBarOpen) this.renderFavBar();
    }

    /** Paint one star for the current favorite state (filled + gold, or outline). */
    private paintStar(el: HTMLElement, type: DrawingTypeKey): void {
        const on = this.favorites.has(type);
        el.classList.toggle('vela-fav', on);
        el.setAttribute('aria-label', this.t(on ? TEXT.removeFavorite : TEXT.addFavorite));
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
        el.innerHTML = sizedIcon(on ? STAR_FILLED_ICON : STAR_ICON);
    }

    setVisible(visible: boolean): void {
        this.visible = visible;
        this.root.style.display = visible ? 'flex' : 'none';
        if (this.favBar) this.favBar.style.display = visible && this.favBarOpen ? 'inline-flex' : 'none';
    }

    setActiveTool(type: DrawingTypeKey | null): void {
        this.active = type;
        if (type) {
            const group = this.def.groups.find((g) => g.tools.some((t) => t.type === type));
            if (group) {
                this.lastUsed.set(group.id, type);
                this.paintGroupIcon(group);
            }
        }
        this.closeFlyout();
        this.highlight();
    }

    setTheme(theme: VelaTheme): void {
        this.theme = theme;
        this.styleRoot();
        this.rebuild();
        if (this.favBar) {
            applyChromeTokens(this.favBar, theme);
            if (this.favBarOpen) this.renderFavBar();
        }
    }

    destroy(): void {
        this.dockMag.destroy();
        this.disposeDrag();
        this.closeFlyout();
        for (const { exit } of [...this.exitingFlyouts.values()]) exit.finish();
        this.closeFavBar(true);
        for (const dispose of this.tipDisposers.splice(0)) dispose();
        this.root.remove();
    }

    // ── internals ──
    private rebuild(): void {
        for (const dispose of this.tipDisposers.splice(0)) dispose(); // the cells are recreated below
        this.root.replaceChildren();
        this.groupCells.clear();
        this.groupIcons.clear();

        const itemEls = new Map<string, HTMLElement>();
        const registerItem = (id: string, el: HTMLElement): void => {
            el.dataset.dtbItemId = id;
            itemEls.set(id, el);
        };

        this.cursorBtn = this.makeButton(CURSOR_ICON, this.t(TEXT.cursor), () => this.onCursorClick());
        registerItem('cursor', this.cursorBtn);

        const groupIds: string[] = [];
        for (const g of this.def.groups) {
            const id = `group:${g.id}`;
            groupIds.push(id);
            registerItem(id, this.makeGroupCell(g));
        }

        // Measure ruler + eraser + magnet — renderer-local modes, not persistent-drawing tools.
        this.measureBtn = this.makeButton(RULER_ICON, this.t(TEXT.measure), () => this.onMeasure());
        registerItem('measure', this.measureBtn);
        this.eraserBtn = this.makeButton(ERASER_ICON, this.t(TEXT.eraser), () => this.onEraser());
        registerItem('eraser', this.eraserBtn);
        registerItem('magnet', this.makeMagnetCell());
        this.stayBtn = this.makeButton(STAY_ICON, this.t(TEXT.stay), () => this.toggleStay());
        registerItem('stay', this.stayBtn);
        // Drawings-sync toggle — only a multi-chart host provides the callback.
        if (this.onDrawingsSync) {
            this.syncBtn = this.makeButton(SYNC_ICON, this.t(TEXT.sync), () => this.toggleDrawingsSync());
            registerItem('sync', this.syncBtn);
        } else {
            this.syncBtn = null;
        }
        // Star button — toggles the movable floating bar of favorited drawing tools.
        this.favBarBtn = this.makeButton(STAR_ICON, this.t(TEXT.favoritesBar), () => this.toggleFavBar());
        this.favBarBtn.classList.add('vela-dtb-fav-toggle');
        registerItem('favBar', this.favBarBtn);

        const defaultOrder = [
            'cursor',
            ...groupIds,
            'measure',
            'eraser',
            'magnet',
            'stay',
            ...(this.onDrawingsSync ? ['sync'] : []),
            'favBar',
        ];
        const orderedIds = this.mergeOrder(defaultOrder);
        const firstGroupIdx = orderedIds.findIndex((id) => id.startsWith('group:'));
        let lastGroupIdx = -1;
        for (let i = orderedIds.length - 1; i >= 0; i -= 1) {
            if (orderedIds[i]!.startsWith('group:')) {
                lastGroupIdx = i;
                break;
            }
        }
        for (const [i, id] of orderedIds.entries()) {
            if (i === firstGroupIdx && i > 0) this.root.appendChild(this.divider());
            const el = itemEls.get(id);
            if (el) this.root.appendChild(el);
            if (i === lastGroupIdx && i < orderedIds.length - 1) this.root.appendChild(this.divider());
        }
        for (const g of this.def.groups) this.paintGroupIcon(g);

        // Collapse/expand toggle — pinned to the bottom; the only child a collapsed strip shows.
        this.collapseBtn = this.makeButton(COLLAPSE_ICON, this.t(TEXT.collapse), () => this.toggleCollapsed());
        this.collapseBtn.classList.add('vela-dtb-collapse');
        this.root.appendChild(this.collapseBtn);
        this.paintMeasure();
        this.paintEraser();
        this.paintMagnet();
        this.paintStay();
        this.paintDrawingsSync();
        this.paintFavBarBtn();
        this.paintCollapse();
        this.highlight();
        this.dockMag?.sync();
    }

    private mergeOrder(defaultOrder: readonly string[]): string[] {
        if (!this.customOrder) return [...defaultOrder];
        const valid = new Set(defaultOrder);
        const seen = new Set<string>();
        const merged: string[] = [];
        for (const id of this.customOrder) {
            if (!valid.has(id) || seen.has(id)) continue;
            seen.add(id);
            merged.push(id);
        }
        for (const id of defaultOrder) {
            if (!seen.has(id)) merged.push(id);
        }
        return merged;
    }

    /** Collapse to a slim expand-strip / restore the full bar, and tell the host so a
     *  docked renderer can resize its gutter reservation. */
    private toggleCollapsed(): void {
        this.collapsed = !this.collapsed;
        this.closeFlyout();
        this.styleRoot();
        this.paintCollapse();
        this.onCollapse(this.collapsed);
    }

    private paintCollapse(): void {
        const b = this.collapseBtn;
        if (!b) return;
        const label = this.t(this.collapsed ? TEXT.expand : TEXT.collapse);
        b.innerHTML = hitHtml(this.collapsed ? EXPAND_ICON : COLLAPSE_ICON, 12);
        b.setAttribute('aria-label', label);
        this.tipText.set(b, label);
    }

    /** A cell: a full-width icon button (arms/toggles the primary action) plus, when
     *  {@link opts.multi} is set, a chevron button absolutely pinned to the right. The icon spans the
     *  whole cell so its glyph stays centered in the bar (aligned with the single-icon buttons); the
     *  hover/active tint lives on a centered square (`.vela-dtb-hit`) that hugs the glyph, not the whole
     *  row. The chevron is its own hover target — revealed on cell hover, tinted only on its own hover. */
    private makeCell(
        label: string,
        opts: { iconSvg?: string; multi: boolean; onIcon: () => void; onArrow?: () => void },
    ): { cell: HTMLDivElement; icon: HTMLButtonElement; arrow: HTMLButtonElement | null } {
        const cell = document.createElement('div');
        cell.className = 'vela-dtb-cell';
        const icon = document.createElement('button');
        icon.type = 'button';
        icon.className = 'vela-dtb-icon';
        icon.setAttribute('aria-label', label);
        if (opts.iconSvg) icon.innerHTML = hitHtml(opts.iconSvg);
        icon.addEventListener('click', opts.onIcon);
        cell.appendChild(icon);
        let arrow: HTMLButtonElement | null = null;
        if (opts.multi && opts.onArrow) {
            const onArrow = opts.onArrow;
            arrow = document.createElement('button'); // its own hover target, hidden until the cell is hovered (CSS)
            arrow.type = 'button';
            arrow.className = 'vela-dtb-arrow';
            arrow.setAttribute('aria-label', this.t(TEXT.more, { tool: label }));
            arrow.innerHTML = arrowHitHtml(ARROW_ICON);
            arrow.addEventListener('click', (e) => {
                e.stopPropagation();
                onArrow();
            });
            cell.appendChild(arrow);
        }
        this.tipDisposers.push(
            attachChromeTooltip(cell, { host: this.host, theme: () => this.theme, text: () => this.tipText.get(cell) ?? label, placement: 'right' }),
        );
        return { cell, icon, arrow };
    }

    private makeGroupCell(g: ToolGroup): HTMLElement {
        const multi = g.tools.length > 1;
        const { cell, icon } = this.makeCell(this.t(g.label), {
            multi,
            onIcon: () => this.onGroupIconClick(g),
            onArrow: multi ? () => this.onArrowClick(g) : undefined,
        });
        this.groupCells.set(g.id, cell);
        this.groupIcons.set(g.id, icon);
        return cell;
    }

    private makeMagnetCell(): HTMLElement {
        const { cell, icon } = this.makeCell(this.t(TEXT.magnetSnap), {
            iconSvg: MAGNET_ICON,
            multi: true,
            onIcon: () => this.toggleMagnet(),
            onArrow: () => this.onMagnetArrowClick(),
        });
        this.magnetCell = cell;
        this.magnetIcon = icon;
        return cell;
    }

    /** Cursor returns to select/idle: an active measure/eraser mode exits through its own
     *  toggle callback (disarming a tool via `onArm(null)` alone can't — the host treats a
     *  null arm as a no-op side effect of entering those modes), then the tool disarms. */
    private onCursorClick(): void {
        if (this.measureActive) this.onMeasure();
        if (this.eraserActive) this.onEraser();
        this.onArm(null);
    }

    /** Clicking the icon arms the group's last-used tool (it does NOT open the flyout). */
    private onGroupIconClick(group: ToolGroup): void {
        const type = this.lastUsed.get(group.id) ?? group.tools[0]?.type;
        if (type) this.onArm(type);
    }

    /** Clicking the chevron toggles the group's flyout (same group → close; another → switch). */
    private onArrowClick(group: ToolGroup): void {
        const wasOpen = this.flyoutOwnerId === group.id;
        this.closeFlyout();
        if (!wasOpen) this.openGroupFlyout(group);
    }

    /** The magnet icon toggles the last-used strength on/off; the chevron opens the strength menu. */
    private toggleMagnet(): void {
        this.applyMagnet(this.magnetMode === 'off' ? this.lastMagnetOn : 'off');
    }

    private onMagnetArrowClick(): void {
        const wasOpen = this.flyoutOwnerId === MAGNET_ID;
        this.closeFlyout();
        if (!wasOpen) this.openMagnetFlyout();
    }

    /** Set the magnet mode, notify the renderer, and repaint (used by the menu + icon toggle). */
    private applyMagnet(mode: SnapMode): void {
        this.magnetMode = mode;
        if (mode !== 'off') this.lastMagnetOn = mode;
        this.onMagnet(mode);
        this.paintMagnet();
        this.highlight();
    }

    /** Reflect the magnet mode externally (e.g. if set programmatically) without notifying back. */
    setMagnetMode(mode: SnapMode): void {
        this.magnetMode = mode;
        if (mode !== 'off') this.lastMagnetOn = mode;
        this.paintMagnet();
        this.highlight();
    }

    /** Highlight the Measure ruler button while the transient ruler is armed. */
    setMeasureActive(active: boolean): void {
        this.measureActive = active;
        this.paintMeasure();
        this.highlight();
    }

    private paintMeasure(): void {
        const b = this.measureBtn;
        if (!b) return;
        b.dataset.active = this.measureActive ? '1' : '';
    }

    /** Highlight the Eraser button while erase mode is active. */
    setEraserActive(active: boolean): void {
        this.eraserActive = active;
        this.paintEraser();
        this.highlight();
    }

    private paintEraser(): void {
        const b = this.eraserBtn;
        if (!b) return;
        b.dataset.active = this.eraserActive ? '1' : '';
    }

    private paintMagnet(): void {
        const cell = this.magnetCell;
        const icon = this.magnetIcon;
        if (!cell || !icon) return;
        this.tipText.set(cell, this.t(this.magnetMode === 'off' ? TEXT.magnetOff : this.magnetMode === 'weak' ? TEXT.magnetWeak : TEXT.magnetStrong));
        const on = this.magnetMode !== 'off';
        cell.dataset.active = on ? '1' : '';
        icon.style.opacity = on ? '1' : '0.5';
    }

    /** Toggle stay-in-drawing-mode on/off and notify the renderer. */
    private toggleStay(): void {
        this.stayActive = !this.stayActive;
        this.onStayMode(this.stayActive);
        this.paintStay();
    }

    /** Reflect stay-in-drawing-mode externally without notifying back. */
    setStayMode(on: boolean): void {
        this.stayActive = on;
        this.paintStay();
    }

    private paintStay(): void {
        const b = this.stayBtn;
        if (!b) return;
        b.dataset.active = this.stayActive ? '1' : '';
        b.style.opacity = this.stayActive ? '1' : '0.5';
    }

    /** Toggle drawings sync on/off and notify the host. */
    private toggleDrawingsSync(): void {
        this.syncActive = !this.syncActive;
        this.onDrawingsSync?.(this.syncActive);
        this.paintDrawingsSync();
    }

    /** Reflect drawings sync externally (e.g. set through the API) without notifying back. */
    setDrawingsSyncMode(on: boolean): void {
        this.syncActive = on;
        this.paintDrawingsSync();
    }

    private paintDrawingsSync(): void {
        const b = this.syncBtn;
        if (!b) return;
        b.dataset.active = this.syncActive ? '1' : '';
        b.style.opacity = this.syncActive ? '1' : '0.5';
    }

    // ── flyout ──
    /** Create the positioned flyout panel anchored to a cell, register it as open, and start the
     *  outside-dismiss. Callers fill it with items. */
    private beginFlyout(ownerId: string, cell: HTMLElement): HTMLDivElement {
        const t = this.theme;
        const back = this.exitingFlyouts.get(ownerId);
        if (back) {
            this.exitingFlyouts.delete(ownerId);
            back.exit.cancel();
            back.fly.replaceChildren();
        }
        const fly = back?.fly ?? document.createElement('div');
        fly.className = 'vela-dtb-flyout';
        // A detached card like the topbar dropdowns, on the bar's own surface: over a chart of
        // that same color its edge comes from the menu border + shadow.
        fly.style.cssText =
            `position:absolute;z-index:23;display:flex;flex-direction:column;gap:2px;padding:4px;border-radius:var(--vela-radius-md);` +
            `background:var(--vela-surface);border:1px solid ${this.borderOverride ?? 'var(--vela-border-strong)'};box-shadow:var(--vela-shadow);pointer-events:auto;` +
            `overflow-y:auto;overscroll-behavior:contain;`;
        // The flyout is hosted OUTSIDE the bar root (it must escape its overflow), so it
        // carries its own copy of the tokens.
        applyChromeTokens(fly, t);
        this.host.appendChild(fly);
        const r = cell.getBoundingClientRect();
        const rootR = this.root.getBoundingClientRect();
        const hostR = this.host.getBoundingClientRect();
        const top = r.top - hostR.top;
        fly.style.left = `${rootR.right - hostR.left + FLYOUT_GAP}px`;
        fly.style.top = `${top}px`;
        // Cap height to the remaining space in the host so long tool lists scroll instead of clipping.
        fly.style.maxHeight = `${Math.max(120, hostR.height - top - 8)}px`;
        this.flyout = fly;
        this.flyoutOwnerId = ownerId;
        this.flyoutCell = cell;
        cell.classList.add('vela-open'); // keep the opening cell highlighted (+ square its right corners) while open
        this.highlight();
        // dismiss on the next OUTSIDE press; this click's pointerdown already fired, so add synchronously
        document.addEventListener('pointerdown', this.onOutside);
        return fly;
    }

    private openGroupFlyout(group: ToolGroup): void {
        const cell = this.groupCells.get(group.id);
        if (!cell) return;
        const fly = this.beginFlyout(group.id, cell);
        const sections: ToolSection[] = group.sections ?? [{ label: '', tools: group.tools }];
        const badge = sections.some((s) => s.tools.some((tool) => !!tool.icon));
        for (let si = 0; si < sections.length; si++) {
            const section = sections[si]!;
            if (section.label) {
                if (si > 0) fly.appendChild(this.flyoutSeparator());
                fly.appendChild(this.flyoutHeader(this.t(section.label)));
            }
            for (const tool of section.tools) {
                fly.appendChild(
                    this.makeFlyoutItem({
                        icon: tool.icon,
                        badge,
                        label: this.t(tool.label),
                        selected: tool.type === this.active,
                        shortcut: this.shortcuts.get(tool.type),
                        onSelect: () => this.onArm(tool.type),
                        favorite: {
                            type: tool.type,
                            toggle: () => this.onToggleFavorite(tool.type, !this.favorites.has(tool.type)),
                        },
                    }),
                );
            }
        }
        announceSurface(fly, true, 'menu', cell);
    }

    private openMagnetFlyout(): void {
        const cell = this.magnetCell;
        if (!cell) return;
        const fly = this.beginFlyout(MAGNET_ID, cell);
        fly.appendChild(this.flyoutHeader(this.t(TEXT.magnet)));
        const modes: readonly [SnapMode, MessageLike][] = [
            ['off', TEXT.off],
            ['weak', TEXT.weak],
            ['strong', TEXT.strong],
        ];
        for (const [mode, label] of modes) {
            fly.appendChild(
                this.makeFlyoutItem({
                    label: this.t(label),
                    selected: mode === this.magnetMode,
                    onSelect: () => {
                        this.applyMagnet(mode);
                        this.closeFlyout();
                    },
                }),
            );
        }
        announceSurface(fly, true, 'menu', cell);
    }

    private flyoutHeader(text: string): HTMLElement {
        const t = this.theme;
        const header = document.createElement('div');
        header.textContent = upperCase(text, this.i18n?.().locale);
        header.style.cssText =
            `padding:6px 12px 2px 8px;font:var(--vela-font-size-sm) ${t.fontFamily};font-weight:600;letter-spacing:0.04em;` +
            `color:var(--vela-fg-muted);user-select:none;`;
        return header;
    }

    private flyoutSeparator(): HTMLElement {
        const div = document.createElement('div');
        div.style.cssText = `height:1px;margin:4px 8px;background:${this.borderColor};`;
        return div;
    }

    /** A flyout row, left to right: optional leading icon badge, label, a check when it's the
     *  selected entry, an optional shortcut hint, and — at the far right — the favorite star (tool
     *  rows). Hover tint is CSS (`.vela-dtb-item:hover`), so navigating the menu stays smooth. */
    private makeFlyoutItem(opts: {
        icon?: string;
        /** Reserve the badge column on an icon-less row (a flyout whose other rows carry icons),
         *  so labels align. A row with an icon always gets its badge. */
        badge?: boolean;
        label: string;
        selected?: boolean;
        /** Shortcut hint (pre-formatted display string) rendered right-aligned, left of the star. */
        shortcut?: string;
        onSelect: () => void;
        /** Star toggle (tool rows only — mode rows have no favorites). */
        favorite?: { type: DrawingTypeKey; toggle: () => void };
    }): HTMLButtonElement {
        const t = this.theme;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'vela-dtb-item';
        item.setAttribute('aria-label', opts.label);
        const badged = opts.badge === true || !!opts.icon;
        // A badged row grows to the 24px badge, so it trims its own vertical padding.
        const box = badged ? 'gap:10px;padding:4px 10px 4px 6px;' : 'gap:8px;padding:5px 10px 5px 8px;';
        item.style.cssText = `display:flex;align-items:center;${box}cursor:pointer;color:${t.textColor};border-radius:var(--vela-radius-md);font:13px ${t.fontFamily};white-space:nowrap;min-width:148px;`;
        if (opts.selected) item.dataset.selected = '1';
        if (badged) {
            const badge = document.createElement('span');
            badge.className = 'vela-dtb-badge';
            if (opts.icon) badge.innerHTML = opts.icon;
            item.appendChild(badge);
        }
        const label = document.createElement('span');
        label.textContent = opts.label;
        label.style.cssText = 'flex:1 1 auto;text-align:left;';
        item.appendChild(label);
        const check = document.createElement('span');
        check.style.cssText = 'width:14px;height:14px;display:flex;align-items:center;justify-content:center;flex:none;';
        if (opts.selected) check.innerHTML = sizedIcon(CHECK_ICON);
        item.appendChild(check);
        if (opts.shortcut) {
            const hint = document.createElement('span');
            hint.className = 'vela-dtb-hint';
            hint.textContent = opts.shortcut;
            hint.style.cssText = `flex:none;font:var(--vela-font-size-md) ${t.fontFamily};color:var(--vela-fg-muted);`;
            item.appendChild(hint);
        }
        if (opts.favorite) {
            const star = document.createElement('span');
            star.className = 'vela-dtb-star';
            star.setAttribute('role', 'button');
            this.paintStar(star, opts.favorite.type);
            this.starEls.set(opts.favorite.type, star);
            // Swallow the WHOLE pointer sequence: the row arms its tool on click, and a
            // pointerdown that starts on the star must never reach it (nor the flyout's
            // outside-dismiss listener).
            for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup'] as const) {
                star.addEventListener(ev, (e) => e.stopPropagation());
            }
            star.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                opts.favorite!.toggle();
            });
            item.appendChild(star);
        }
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            opts.onSelect();
        });
        return item;
    }

    private readonly onOutside = (e: PointerEvent): void => {
        const target = e.target as Node;
        // presses inside the toolbar (arrows/cells) are handled by their own click handlers — don't
        // dismiss here, or an arrow's pointerdown would close the flyout before its click can toggle it.
        if (this.flyout && !this.flyout.contains(target) && !this.root.contains(target)) this.closeFlyout();
    };

    private closeFlyout(): void {
        this.starEls.clear();
        const fly = this.flyout;
        if (fly) {
            // Cleared before announcing: a listener that closes the flyout must not re-enter.
            this.flyout = null;
            announceSurface(fly, false, 'menu', this.flyoutCell);
            const owner = this.flyoutOwnerId ?? '';
            const exit = holdForExit(fly, () => {
                if (this.exitingFlyouts.get(owner)?.fly === fly) this.exitingFlyouts.delete(owner);
                fly.remove();
            });
            if (exit) this.exitingFlyouts.set(owner, { fly, exit });
            this.flyoutCell?.classList.remove('vela-open');
            this.flyoutCell = null;
            this.flyoutOwnerId = null;
            document.removeEventListener('pointerdown', this.onOutside);
            this.highlight();
        }
    }

    private paintGroupIcon(group: ToolGroup): void {
        const iconBtn = this.groupIcons.get(group.id);
        if (!iconBtn) return;
        const type = this.lastUsed.get(group.id) ?? group.tools[0]?.type;
        const tool = group.tools.find((t) => t.type === type) ?? group.tools[0];
        iconBtn.innerHTML = hitHtml(tool?.icon ?? '');
        // The tip names the tool the icon arms (the group's last-used), not the group label.
        const cell = this.groupCells.get(group.id);
        if (cell) this.tipText.set(cell, this.t(tool?.label ?? group.label));
    }

    /** Reconcile active tints from state (armed group / open flyout / cursor / modes). Active is a
     *  `data-active` attribute the stylesheet paints — no inline background, so hover never sticks. */
    private highlight(): void {
        const activeGroup = this.active ? this.def.groups.find((g) => g.tools.some((t) => t.type === this.active)) : null;
        for (const [id, cell] of this.groupCells) {
            const on = id === activeGroup?.id; // armed group only — flyout-open tints the chevron via vela-open
            cell.dataset.active = on ? '1' : '';
        }
        if (this.cursorBtn) this.cursorBtn.dataset.active = this.active == null && !this.measureActive && !this.eraserActive ? '1' : '';
        this.paintMeasure();
        this.paintEraser();
        this.paintMagnet();
        this.paintStay();
        this.highlightFavBar();
    }

    // ── movable floating favorites bar ──
    private toggleFavBar(): void {
        this.setFavBarOpen(!this.favBarOpen);
    }

    /** Show or hide the movable floating bar of favorited drawing tools. */
    setFavBarOpen(open: boolean): void {
        if (open === this.favBarOpen) return;
        this.favBarOpen = open;
        this.paintFavBarBtn();
        if (open) this.openFavBar();
        else this.closeFavBar();
    }

    private paintFavBarBtn(): void {
        const b = this.favBarBtn;
        if (!b) return;
        b.dataset.active = this.favBarOpen ? '1' : '';
        b.setAttribute('aria-pressed', this.favBarOpen ? 'true' : 'false');
        b.innerHTML = hitHtml(this.favBarOpen ? STAR_FILLED_ICON : STAR_ICON);
    }

    private resolveFavoriteTools(): ToolDefinition[] {
        const byType = new Map<DrawingTypeKey, ToolDefinition>();
        for (const g of this.def.groups) {
            const list = g.sections ? g.sections.flatMap((s) => s.tools) : g.tools;
            for (const tool of list) if (!byType.has(tool.type)) byType.set(tool.type, tool);
        }
        const out: ToolDefinition[] = [];
        for (const type of this.favorites) {
            const tool = byType.get(type);
            if (tool) out.push(tool);
        }
        return out;
    }

    private favBarHost(): HTMLElement {
        return this.host.ownerDocument.body ?? this.floatingHost;
    }

    private openFavBar(): void {
        this.favBarExit?.finish();
        this.favBarExit = null;
        if (!this.favBar) {
            const bar = this.host.ownerDocument.createElement('div');
            bar.className = 'vela-dtb-favbar';
            bar.setAttribute('role', 'toolbar');
            bar.style.zIndex = '45';
            applyChromeTokens(bar, this.theme);
            const portal = this.favBarHost();
            portal.appendChild(bar);
            this.favBar = bar;
            this.setupFavBarDrag(bar);
            const hostRect = this.floatingHost.getBoundingClientRect();
            const doc = bar.ownerDocument;
            const vw = doc.defaultView?.innerWidth || doc.documentElement?.clientWidth || 1280;
            const vh = doc.defaultView?.innerHeight || doc.documentElement?.clientHeight || 800;
            const leftOffset = this.floatingHost === this.host ? (this.collapsed ? TOOLBAR_COLLAPSED_WIDTH : this.width) + 12 : 12;
            const rawX = hostRect.width > 0 ? Math.round(hostRect.left + leftOffset) : Math.round(leftOffset);
            const rawY = hostRect.height > 0 ? Math.round(hostRect.top + 12) : 12;
            const pos = this.favBarPos ?? {
                x: Math.max(4, Math.min(vw - 120, rawX)),
                y: Math.max(4, Math.min(vh - 48, rawY)),
            };
            bar.style.left = `${pos.x}px`;
            bar.style.top = `${pos.y}px`;
        }
        this.favBar.style.display = this.visible ? 'inline-flex' : 'none';
        this.renderFavBar();
    }

    private closeFavBar(instant = false): void {
        this.disposeFavBarTips();
        this.favBarBtns.clear();
        const bar = this.favBar;
        this.favBar = null;
        if (!bar) return;
        if (instant) {
            this.favBarExit?.finish();
            this.favBarExit = null;
            bar.remove();
            return;
        }
        this.favBarExit = holdForExit(bar, () => {
            this.favBarExit = null;
            bar.remove();
        });
    }

    private disposeFavBarTips(): void {
        for (const dispose of this.favBarTipDisposers.splice(0)) dispose();
    }

    private renderFavBar(): void {
        const bar = this.favBar;
        if (!bar) return;
        this.disposeFavBarTips();
        this.favBarBtns.clear();
        bar.replaceChildren();
        bar.setAttribute('aria-label', this.t(TEXT.favoritesBar));
        applyChromeTokens(bar, this.theme);

        const tipHost = this.favBarHost();
        const handle = document.createElement('span');
        handle.className = 'vela-dtb-favbar-handle';
        handle.setAttribute('aria-label', this.t(TEXT.dragFavoritesBar));
        handle.innerHTML = iconSpan(GRIP_ICON, 14);
        bar.appendChild(handle);

        const tools = this.resolveFavoriteTools();
        if (tools.length === 0) {
            const empty = document.createElement('span');
            empty.className = 'vela-dtb-favbar-empty';
            empty.textContent = this.t(TEXT.favoritesEmpty);
            bar.appendChild(empty);
        } else {
            const order = tools.map((t) => t.type);
            for (const tool of tools) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'vela-dtb-favbar-btn';
                btn.dataset.toolType = tool.type;
                const label = this.t(tool.label);
                const shortcut = this.shortcuts.get(tool.type);
                const tip = shortcut ? `${label} (${shortcut})` : label;
                btn.setAttribute('aria-label', label);
                btn.innerHTML = iconSpan(tool.icon, TOOLBAR_ICON_SIZE);
                this.setupFavToolDrag(btn, tool.type, order, bar);
                this.favBarTipDisposers.push(
                    attachChromeTooltip(btn, { host: tipHost, theme: () => this.theme, text: () => tip, placement: 'below' }),
                );
                this.favBarBtns.set(tool.type, btn);
                bar.appendChild(btn);
            }
        }

        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'vela-dtb-favbar-close';
        close.setAttribute('aria-label', this.t(TEXT.closeFavoritesBar));
        close.innerHTML = iconSpan(CLOSE_ICON, 12);
        close.addEventListener('click', (e) => {
            e.stopPropagation();
            this.setFavBarOpen(false);
        });
        this.favBarTipDisposers.push(
            attachChromeTooltip(close, { host: tipHost, theme: () => this.theme, text: () => this.t(TEXT.closeFavoritesBar), placement: 'below' }),
        );
        bar.appendChild(close);
        this.highlightFavBar();
    }

    private highlightFavBar(): void {
        for (const [type, btn] of this.favBarBtns) {
            btn.dataset.active = type === this.active ? '1' : '';
        }
    }

    private setupFavBarDrag(bar: HTMLDivElement): void {
        let dragging = false;
        let startX = 0;
        let startY = 0;
        let initialX = 0;
        let initialY = 0;

        bar.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            if ((e.target as Element | null)?.closest('button')) return;
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            const rect = bar.getBoundingClientRect();
            initialX = rect.left;
            initialY = rect.top;
            bar.style.cursor = 'grabbing';
            try {
                bar.setPointerCapture(e.pointerId);
            } catch {
                /* ignore if pointer capture is unavailable */
            }
            e.preventDefault();
        });
        bar.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const doc = bar.ownerDocument;
            const vw = doc.defaultView?.innerWidth || doc.documentElement?.clientWidth || 1280;
            const vh = doc.defaultView?.innerHeight || doc.documentElement?.clientHeight || 800;
            const barRect = bar.getBoundingClientRect();
            const w = barRect.width || bar.offsetWidth || 120;
            const h = barRect.height || bar.offsetHeight || 36;
            const maxX = Math.max(4, vw - w - 4);
            const maxY = Math.max(4, vh - h - 4);
            const x = Math.round(Math.max(4, Math.min(maxX, initialX + (e.clientX - startX))));
            const y = Math.round(Math.max(4, Math.min(maxY, initialY + (e.clientY - startY))));
            this.favBarPos = { x, y };
            bar.style.left = `${x}px`;
            bar.style.top = `${y}px`;
        });
        const stop = (e: PointerEvent): void => {
            if (!dragging) return;
            dragging = false;
            bar.style.cursor = '';
            try {
                bar.releasePointerCapture(e.pointerId);
            } catch {
                /* ignore if pointer capture was already released */
            }
        };
        bar.addEventListener('pointerup', stop);
        bar.addEventListener('pointercancel', stop);
    }

    private setupFavToolDrag(
        btn: HTMLButtonElement,
        type: DrawingTypeKey,
        order: readonly DrawingTypeKey[],
        bar: HTMLDivElement,
    ): void {
        let active = false;
        let moved = false;
        let suppressClick = false;
        let startX = 0;
        let startY = 0;
        let srcIdx = -1;
        let targetIdx = -1;
        let slotStep = 32;
        let btns: HTMLButtonElement[] = [];
        let rects: DOMRect[] = [];

        btn.addEventListener('click', (e) => {
            if (suppressClick) {
                suppressClick = false;
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            e.stopPropagation();
            this.onArm(type);
        });

        btn.addEventListener('pointerdown', (e) => {
            if (!getToolbarDragEnabled()) return;
            if (e.button !== 0 || order.length < 2) return;
            e.stopPropagation();
            btns = [...bar.querySelectorAll<HTMLButtonElement>('.vela-dtb-favbar-btn')];
            srcIdx = btns.indexOf(btn);
            if (srcIdx < 0) return;
            targetIdx = srcIdx;
            rects = btns.map((b) => b.getBoundingClientRect());
            slotStep =
                btns.length > 1 && rects[1]!.left > rects[0]!.left
                    ? rects[1]!.left - rects[0]!.left
                    : (rects[srcIdx]!.width || 28) + 4;
            startX = e.clientX;
            startY = e.clientY;
            moved = false;
            active = true;
            try {
                btn.setPointerCapture(e.pointerId);
            } catch {
                /* ignore if pointer capture is unavailable */
            }
        });

        btn.addEventListener('pointermove', (e) => {
            if (!active) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!moved) {
                if (Math.hypot(dx, dy) < 5) return;
                moved = true;
                suppressClick = true;
                btn.dataset.dragging = '1';
                btn.style.zIndex = '2';
            }
            btn.style.transform = `translateX(${dx}px)`;
            const centerOf = (i: number): number =>
                rects[i]!.width > 0 ? rects[i]!.left + rects[i]!.width / 2 : startX + (i - srcIdx) * slotStep;
            const dragCenter = centerOf(srcIdx) + dx;
            let nextIdx = 0;
            for (let i = 0; i < btns.length; i += 1) {
                if (i !== srcIdx && centerOf(i) < dragCenter) nextIdx += 1;
            }
            targetIdx = nextIdx;
            for (let i = 0; i < btns.length; i += 1) {
                if (i === srcIdx) continue;
                const shift =
                    i > srcIdx && i <= targetIdx ? -slotStep : i < srcIdx && i >= targetIdx ? slotStep : 0;
                btns[i]!.style.transform = shift !== 0 ? `translateX(${shift}px)` : '';
            }
        });

        const finish = (e: PointerEvent, commit: boolean): void => {
            if (!active) return;
            active = false;
            try {
                btn.releasePointerCapture(e.pointerId);
            } catch {
                /* ignore if pointer capture was already released */
            }
            delete btn.dataset.dragging;
            btn.style.zIndex = '';
            for (const item of btns) item.style.transform = '';
            if (moved) {
                setTimeout(() => {
                    suppressClick = false;
                }, 0);
                if (commit && targetIdx !== srcIdx) {
                    const nextOrder = [...order];
                    nextOrder.splice(srcIdx, 1);
                    nextOrder.splice(targetIdx, 0, type);
                    this.favorites = new Set(nextOrder);
                    this.renderFavBar();
                    this.onReorderFavorites(nextOrder);
                }
            }
        };

        btn.addEventListener('pointerup', (e) => finish(e, true));
        btn.addEventListener('pointercancel', (e) => finish(e, false));
    }

    private makeButton(icon: string, title: string, onClick: () => void): HTMLButtonElement {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vela-dtb-btn';
        btn.setAttribute('aria-label', title); // not `title` — we render our own 2s-dwell tooltip
        this.tipText.set(btn, title);
        if (icon) btn.innerHTML = hitHtml(icon);
        this.tipDisposers.push(
            attachChromeTooltip(btn, { host: this.host, theme: () => this.theme, text: () => this.tipText.get(btn) ?? title, placement: 'right' }),
        );
        btn.addEventListener('click', onClick);
        return btn;
    }

    private divider(): HTMLElement {
        const d = document.createElement('div');
        d.style.cssText = `width:24px;height:1px;margin:2px auto;flex:none;background:${this.borderColor};`;
        return d;
    }
}

const MAGNET_ID = '__magnet__';

const STYLE_ID = 'vela-drawing-toolbar-styles';
/** Inject the scoped CSS that inline styles can't express: the centered hit-square that carries the
 *  hover/active tint (so the highlight hugs the icon rather than filling the row), the chevron's own
 *  hover target, and the chevron reveal — all `:hover`/`[data-active]`-driven and transitioned so
 *  state changes never lag or stick. Colors come from CSS variables on the root (set in
 *  {@link DrawingToolbar.styleRoot}). Idempotent — one shared sheet for all toolbars. */
function ensureStyles(): void {
    if (typeof document === 'undefined') return;
    let s = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!s) {
        s = document.createElement('style');
        s.id = STYLE_ID;
        document.head.appendChild(s);
    }
    s.textContent = css`@layer vela.chrome {

.vela-dtb-hit{width:38px;height:38px;display:flex;align-items:center;justify-content:center;border-radius:${t.radius.md};transition:background ${t.dur.fast} ${t.ease},color ${t.dur.fast} ${t.ease},transform ${t.dur.fast} ${t.ease};}
.vela-dtb-hit--arrow{width:12px;height:38px;}
.vela-dtb-btn{position:relative;width:100%;height:40px;flex:none;display:flex;align-items:center;justify-content:center;cursor:pointer;color:inherit;background:transparent;border:none;padding:0;transition:color ${t.dur.fast} ease;}
.vela-dtb-btn:hover{color:${t.fg.bright};}
.vela-dtb-btn:hover .vela-dtb-hit{background:${t.hover};}
.vela-dtb-btn:active .vela-dtb-hit{transform:scale(0.92);}
.vela-dtb-btn[data-active='1']{color:${t.fg.bright};}
.vela-dtb-btn[data-active='1'] .vela-dtb-hit{background:${t.active};}
.vela-dtb-cell{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:40px;}
.vela-dtb-icon{flex:none;width:38px;height:40px;display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:inherit;cursor:pointer;padding:0;transition:color ${t.dur.fast} ease;}
.vela-dtb-icon:hover{color:${t.fg.bright};}
.vela-dtb-icon:active .vela-dtb-hit{transform:scale(0.92);}
.vela-dtb-cell[data-active='1'] .vela-dtb-icon{color:${t.fg.bright};}
.vela-dtb-cell[data-active='1'] .vela-dtb-icon .vela-dtb-hit{background:${t.active};}
.vela-dtb-btn[data-dragging='1'],.vela-dtb-cell[data-dragging='1']{cursor:grabbing;background:${t.surface.elev};color:${t.fg.bright};border-radius:${t.radius.md};box-shadow:${t.shadow.dialog};transition:none;}
.vela-dtb-hit[data-dock-mag='1']{transition:background ${t.dur.fast} ${t.ease},color ${t.dur.fast} ${t.ease};}
.vela-dtb-arrow{position:absolute;inset-inline-end:1px;top:50%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:inherit;cursor:pointer;padding:0;opacity:0;pointer-events:none;transition:opacity ${t.dur.fast} ease,color ${t.dur.fast} ease;}
.vela-dtb-cell:hover .vela-dtb-arrow,.vela-dtb-icon:hover~.vela-dtb-arrow,.vela-dtb-cell.vela-open .vela-dtb-arrow{opacity:1;pointer-events:auto;}
.vela-dtb-arrow:hover{color:${t.fg.bright};}
.vela-dtb-icon:hover .vela-dtb-hit,.vela-dtb-arrow:hover .vela-dtb-hit{background:${t.hover};}
.vela-dtb-cell.vela-open .vela-dtb-arrow .vela-dtb-hit{background:${t.active};}
.vela-dtb-cell.vela-open .vela-dtb-arrow:hover .vela-dtb-hit{background:${t.hover};}
.vela-dtb-collapse{margin-top:auto;}
.vela-dtb[data-collapsed='1']>*:not(.vela-dtb-collapse){display:none;}
.vela-dtb[data-collapsed='1'] .vela-dtb-collapse .vela-dtb-hit{width:14px;}
.vela-dtb-flyout{transform-origin:left center;will-change:transform,opacity;animation:vela-dtb-flyout-in ${t.dur.fast} ${t.ease};}
.vela-dtb-flyout[data-closing]{animation:vela-dtb-flyout-out calc(${t.dur.med} * 1.1) cubic-bezier(0.4,0,0.2,1) forwards;}
@keyframes vela-dtb-flyout-in{from{opacity:0;transform:translate3d(-6px,0,0) scale(0.97);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}
@keyframes vela-dtb-flyout-out{from{opacity:1;transform:perspective(700px) translate3d(0,0,0) rotateY(0deg) scale(1,1);}to{opacity:0;transform:perspective(700px) translate3d(-18%,0,0) rotateY(16deg) scale(0.68,0.56);}}
.vela-dtb-item{background:transparent;border:none;transition:background ${t.dur.fast} ${t.ease},transform ${t.dur.fast} ${t.ease};}
.vela-dtb-item:hover{background:${t.hover.strong};}
.vela-dtb-item:active{transform:scale(0.98);}
.vela-dtb-badge{width:24px;height:24px;padding:3px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex:none;border-radius:${t.radius.md};background:${t.hover};border:1px solid ${t.border};color:${t.fg.muted};transition:background ${t.dur.fast} ease,border-color ${t.dur.fast} ease,color ${t.dur.fast} ease;}
.vela-dtb-badge:empty{background:transparent;border-color:transparent;}
.vela-dtb-badge svg{width:100%;height:100%;}
.vela-dtb-item:hover .vela-dtb-badge:not(:empty){background:${t.active};color:${t.fg.bright};}
.vela-dtb-item[data-selected='1'] .vela-dtb-badge:not(:empty){background:color-mix(in srgb,${t.fg.bright} 83%,${t.surface});border-color:color-mix(in srgb,${t.fg.bright} 40%,transparent);color:${t.surface};}
.vela-dtb-star{width:26px;height:22px;margin:-3px -5px -3px 0;padding:3px 5px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex:none;opacity:0;color:inherit;border-radius:${t.radius.sm};transition:opacity .1s ease,color .1s ease,background .1s ease;}
.vela-dtb-star svg{width:16px;height:16px;}
.vela-dtb-item:hover .vela-dtb-star{opacity:.55;}
.vela-dtb-star:hover{opacity:1 !important;background:${t.hover.strong};}
.vela-dtb-star.vela-fav{opacity:.95;color:${t.highlight};}
.vela-dtb-fav-toggle[data-active='1']{color:${t.highlight};}
.vela-dtb-favbar{transform-origin:center bottom;will-change:transform,opacity;position:fixed;display:inline-flex;align-items:center;gap:${t.space[1]};padding:${t.space[1]} ${t.space[2]};border-radius:${t.radius.lg};background:${t.surface};border:1px solid ${t.border.strong};box-shadow:${t.shadow.dialog};color:${t.fg};cursor:grab;touch-action:none;pointer-events:auto;user-select:none;animation:vela-dtb-favbar-in ${t.dur.med} ${t.ease};}
.vela-dtb-favbar[data-closing]{animation:vela-dtb-favbar-out calc(${t.dur.med} * 1.1) cubic-bezier(0.4,0,0.2,1) forwards;}
@keyframes vela-dtb-favbar-in{from{opacity:0;transform:translate3d(0,-4px,0) scale(0.96);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}
@keyframes vela-dtb-favbar-out{from{opacity:1;transform:perspective(700px) translate3d(0,0,0) rotateX(0deg) scale(1,1);}to{opacity:0;transform:perspective(700px) translate3d(0,20%,0) rotateX(14deg) scale(0.6,0.45);}}
.vela-dtb-favbar-handle{display:inline-flex;align-items:center;justify-content:center;width:16px;height:38px;color:${t.fg.muted};cursor:grab;touch-action:none;flex:none;transition:color ${t.dur.fast} ${t.ease};}
.vela-dtb-favbar-handle:hover{color:${t.fg.bright};}
.vela-dtb-favbar-handle:active{cursor:grabbing;}
.vela-dtb-favbar-btn{width:38px;height:38px;padding:0;border:none;border-radius:${t.radius.md};background:transparent;color:${t.fg.muted};display:inline-flex;align-items:center;justify-content:center;cursor:pointer;touch-action:none;flex:none;transition:background ${t.dur.fast} ${t.ease},color ${t.dur.fast} ${t.ease},transform ${t.dur.fast} ${t.ease};}
.vela-dtb-favbar-btn:hover{background:${t.hover};color:${t.fg.bright};}
.vela-dtb-favbar-btn:active{transform:scale(0.92);}
.vela-dtb-favbar-btn[data-active='1']{background:${t.active};color:${t.fg.bright};}
.vela-dtb-favbar-btn[data-dragging='1']{cursor:grabbing;background:${t.hover};color:${t.fg.bright};box-shadow:${t.shadow.dialog};transition:none;}
.vela-dtb-favbar-empty{padding:0 ${t.space[1]};font-size:${t.fontSize.md};color:${t.fg.muted};white-space:nowrap;}
.vela-dtb-favbar-close{width:22px;height:22px;padding:0;border:none;border-radius:${t.radius.md};background:transparent;color:${t.fg.muted};display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;transition:background ${t.dur.fast} ${t.ease},color ${t.dur.fast} ${t.ease},transform ${t.dur.fast} ${t.ease};}
.vela-dtb-favbar-close:hover{background:${t.hover};color:${t.fg.bright};}
.vela-dtb-favbar-close:active{transform:scale(0.92);}
}`;
}

const CURSOR_ICON = icon('cursor');
const RULER_ICON = icon('ruler');
/** Double chevrons for the bottom collapse/expand toggle. */
const COLLAPSE_ICON = icon('chevrons-left');
const EXPAND_ICON = icon('chevrons-right');
const MAGNET_ICON = icon('magnet');
/** Pen with a padlock — stay-in-drawing-mode (tools remain armed after each placement). */
const STAY_ICON = icon('pen-lock');
/** Pen with stacked panes — sync new drawings onto every linked chart. */
const SYNC_ICON = icon('pen-sync');
const ERASER_ICON = icon('eraser');
/** A right-pointing chevron for the group/magnet flyout arrow (beside the icon). */
const ARROW_ICON = icon('chevron-right');
/** A check mark for the selected entry in a flyout (e.g. the current magnet strength). */
const CHECK_ICON = icon('check');
const STAR_ICON = icon('star');
const STAR_FILLED_ICON = icon('star-filled');
const GRIP_ICON = icon('grip');
const CLOSE_ICON = icon('close');

/** Force an inline SVG icon to fill its slot. */
function sizedIcon(svg: string): string {
    return svg.replace('<svg ', '<svg width="100%" height="100%" ');
}

/** Wrap an SVG in a centered, fixed-size span so it sits consistently in a button. */
function iconSpan(svg: string, size = TOOLBAR_ICON_SIZE): string {
    if (!svg) return '';
    return `<span style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">${sizedIcon(svg)}</span>`;
}

/** A button's inner content: the glyph inside a centered square (`.vela-dtb-hit`) that carries the
 *  hover/active highlight, so the tint hugs the icon instead of stretching across the whole row. */
function hitHtml(svg: string, iconSize = TOOLBAR_ICON_SIZE): string {
    return `<span class="vela-dtb-hit">${iconSpan(svg, iconSize)}</span>`;
}

/** The chevron's inner content: same hover/active tint as the icon hit, in a narrow pill beside it. */
function arrowHitHtml(svg: string): string {
    return `<span class="vela-dtb-hit vela-dtb-hit--arrow">${iconSpan(svg, 11)}</span>`;
}

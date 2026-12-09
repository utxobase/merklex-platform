// The SIDEBAR — the shell's right-edge toolbar, the counterpart of the topbar, the bottom bar
// and the drawing toolbar on the fourth side. It hosts the side-panel toggles (the dock
// drives it through {@link PanelChrome}, as it drives the topbar) and the actions plugins
// register with `target: 'sidebar'`, laid out by the host's `sidebar` composition. Desktop
// only: on the mobile layout the panels keep their menu rows and the actions join them.
import { Tooltip } from '@luxalgo/vela-ui/tooltip';
import { iconEl } from '@luxalgo/vela-ui/icons';
import { injectChromeStyles } from '../ui/chromeStyles';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageLike, Translator } from '../core/i18n/types';
import type { PanelChrome } from './panel-dock';
import { widgetActions, type SidebarControl, type SidePanelButton, type WidgetActionDescriptor, type WidgetContext } from './contributions';
import { composeSidebar, SIDEBAR_ACTIONS_SLOT, SIDEBAR_PANELS_SLOT, type SidebarComposition } from './sidebar-composition';
import { attachToolbarDrag } from '../ui/dragReorder';
import { attachDockMagnify, type DockMagnifyHandle } from '../ui/dockMagnify';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';

const TEXT = {
    sidebar: msg('vela.sidebar.label', 'Sidebar'),
} as const;

export const SIDEBAR_WIDTH_PX = 52;
export const DEFAULT_SIDEBAR_ODD_COLOR = '#f97316'; // palette-exempt: default sidebar icon stripe color
export const DEFAULT_SIDEBAR_EVEN_COLOR = '#ffffff';
const SIDEBAR_ORDER_STORAGE = 'vela-sidebar-order-v1';

interface SavedSidebarOrder {
    top: string[];
    bottom: string[];
}

function readSidebarOrder(): SavedSidebarOrder | null {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return null;
        const raw = localStorage.getItem(SIDEBAR_ORDER_STORAGE);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<SavedSidebarOrder>;
        if (!Array.isArray(parsed.top) || !Array.isArray(parsed.bottom)) return null;
        return {
            top: parsed.top.filter((id): id is string => typeof id === 'string'),
            bottom: parsed.bottom.filter((id): id is string => typeof id === 'string'),
        };
    } catch {
        return null;
    }
}

function writeSidebarOrder(order: SavedSidebarOrder): void {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(SIDEBAR_ORDER_STORAGE, JSON.stringify(order));
        }
    } catch {
        /* best-effort persistence */
    }
}

const STYLE_ID = 'vela-sidebar';
const CSS = css`@layer vela.chrome {

.vela-sidebar {
    order: 1;
    width: ${SIDEBAR_WIDTH_PX}px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 14px;
    padding: 8px 0;
    border-inline-start: 1px solid ${t.border.soft};
    color: ${t.fg.muted};
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: none;
    user-select: none;
}
.vela-sidebar::-webkit-scrollbar { display: none; }
[data-layout='mobile'] .vela-sidebar { display: none; }
.vela-sidebar-section, .vela-sidebar-group { flex: none; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.vela-sidebar-sep { flex: none; width: 24px; height: 1px; margin: 2px 0; background: ${t.border}; }
.vela-sidebar-btn {
    all: unset;
    box-sizing: border-box;
    flex: none;
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.muted};
    /* Icons draw at 1em: bumped +6px (26px) for balanced right-sidebar legibility. */
    font-size: 26px;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-sidebar-btn .vela-icon { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; }
.vela-sidebar-btn .vela-icon[data-dock-mag='1'] { transition: none; }
.vela-sidebar-btn .vela-icon svg { width: 100%; height: 100%; display: block; }
.vela-sidebar-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-sidebar-btn:active { transform: scale(0.92); }
.vela-sidebar-btn[data-active='1'] { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-sidebar-btn[data-dragging='1'] { cursor: grabbing; background: ${t.surface.elev}; color: ${t.fg.bright}; box-shadow: ${t.shadow.dialog}; transition: none; }
.vela-sidebar-btn:focus-visible { outline: 2px solid ${t.focus}; outline-offset: -2px; }
.vela-sidebar-btn[data-sidebar-parity='odd'] { color: var(--_sidebar-icon-odd, ${DEFAULT_SIDEBAR_ODD_COLOR}); }
.vela-sidebar-btn[data-sidebar-parity='even'] { color: var(--_sidebar-icon-even, ${DEFAULT_SIDEBAR_EVEN_COLOR}); }
.vela-sidebar-btn[data-sidebar-parity='odd']:hover { color: var(--_sidebar-icon-odd, ${DEFAULT_SIDEBAR_ODD_COLOR}); filter: brightness(1.15); }
.vela-sidebar-btn[data-sidebar-parity='even']:hover { color: var(--_sidebar-icon-even, ${DEFAULT_SIDEBAR_EVEN_COLOR}); filter: brightness(1.15); }
.vela-sidebar-btn[data-active='1'][data-sidebar-parity='odd'] { color: var(--_sidebar-icon-odd, ${DEFAULT_SIDEBAR_ODD_COLOR}); }
.vela-sidebar-btn[data-active='1'][data-sidebar-parity='even'] { color: var(--_sidebar-icon-even, ${DEFAULT_SIDEBAR_EVEN_COLOR}); }
.vela-sidebar-badge {
    position: absolute;
    top: 1px;
    inset-inline-end: 1px;
    min-width: 13px;
    height: 13px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: 999px;
    background: ${t.accent};
    color: ${t.fg.onFill};
    font-size: 9px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
}

}`;

export interface SidebarOptions {
    /** The host's layout of the entries (default: panels on top, the inspection panels and
     *  the actions at the bottom). */
    composition?: SidebarComposition;
    /** Where the tooltips mount (the shell root: it carries the theme tokens). */
    host: HTMLElement;
    /** The shell's translator. Absent: English. */
    i18n?: Translator;
    /** The live widget context, handed to the actions. */
    context(): WidgetContext;
}

export interface SidebarBuiltinButton {
    id: string;
    order?: number;
    title: () => string;
    icon: string;
    active?: () => boolean;
    run: (anchor: HTMLElement) => void;
}

interface Entry {
    id: string;
    kind: 'panel' | 'action' | 'builtin';
    order: number;
    title: string;
    icon: string;
    active: boolean;
    run(anchor: HTMLElement): void;
}

export class Sidebar implements PanelChrome {
    readonly el: HTMLElement;
    private readonly topEl: HTMLElement;
    private readonly bottomEl: HTMLElement;
    private panels: SidePanelButton[] = [];
    private builtins: SidebarBuiltinButton[] = [];
    private onPanel: (id: string) => void = () => {};
    private readonly open = new Set<string>();
    private readonly badges = new Map<string, string>();
    /** Entries a plugin hid at runtime (`ctx.sidebar.setVisible`). */
    private readonly hidden = new Set<string>();
    private readonly buttons = new Map<string, HTMLButtonElement>();
    private tooltips: Tooltip[] = [];
    /** The shell finished building: the actions (which read the context) may show. */
    private live = false;
    private oddColor = DEFAULT_SIDEBAR_ODD_COLOR;
    private evenColor = DEFAULT_SIDEBAR_EVEN_COLOR;
    private customOrder: SavedSidebarOrder | null = readSidebarOrder();
    private readonly disposeDrag: () => void;
    private readonly dockMag: DockMagnifyHandle;

    constructor(private readonly opts: SidebarOptions) {
        const doc = opts.host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS, doc);
        this.el = doc.createElement('nav');
        this.el.className = 'vela-sidebar';
        this.applyColorVars();
        this.topEl = doc.createElement('div');
        this.topEl.className = 'vela-sidebar-section';
        this.topEl.dataset.section = 'top';
        this.bottomEl = doc.createElement('div');
        this.bottomEl.className = 'vela-sidebar-section';
        this.bottomEl.dataset.section = 'bottom';
        this.el.append(this.topEl, this.bottomEl);
        this.disposeDrag = attachToolbarDrag(this.el, {
            axis: 'y',
            items: () => [
                ...[...this.topEl.querySelectorAll<HTMLElement>('.vela-sidebar-btn[data-id]')].map((el) => ({
                    id: el.dataset.id!,
                    el,
                    section: 'top',
                })),
                ...[...this.bottomEl.querySelectorAll<HTMLElement>('.vela-sidebar-btn[data-id]')].map((el) => ({
                    id: el.dataset.id!,
                    el,
                    section: 'bottom',
                })),
            ],
            resolveSection: (_x, clientY, current) => {
                const topRect = this.topEl.getBoundingClientRect();
                const bottomRect = this.bottomEl.getBoundingClientRect();
                if (bottomRect.height > 0 && clientY >= bottomRect.top - 12) return 'bottom';
                if (topRect.height > 0 && clientY <= topRect.bottom + 12) return 'top';
                return current;
            },
            onReorder: ({ movedId, fromSection, toSection, toSectionIdx }) => {
                this.reorderIcon(movedId, fromSection === 'bottom' ? 'bottom' : 'top', toSection === 'bottom' ? 'bottom' : 'top', toSectionIdx);
            },
        });
        this.dockMag = attachDockMagnify(this.el, {
            axis: 'y',
            items: () => [...this.el.querySelectorAll<HTMLElement>('.vela-sidebar-btn')],
            targetOf: (btn) => btn.querySelector<HTMLElement>('.vela-icon') ?? btn,
            intensity: 1,
            origin: 'center center',
            nudgePx: -2,
            nudgeAxis: 'x',
        });
        this.relocalize();
    }

    private reorderIcon(movedId: string, fromSection: 'top' | 'bottom', toSection: 'top' | 'bottom', toSectionIdx: number): void {
        const readSection = (el: HTMLElement): string[] =>
            [...el.querySelectorAll<HTMLElement>('.vela-sidebar-btn[data-id]')].map((b) => b.dataset.id!);
        const top = readSection(this.topEl);
        const bottom = readSection(this.bottomEl);
        const src = fromSection === 'top' ? top : bottom;
        const dst = toSection === 'top' ? top : bottom;
        const oldIdx = src.indexOf(movedId);
        if (oldIdx < 0) return;
        src.splice(oldIdx, 1);
        const clamped = Math.max(0, Math.min(dst.length, toSectionIdx));
        dst.splice(clamped, 0, movedId);
        this.customOrder = { top, bottom };
        writeSidebarOrder(this.customOrder);
        this.render();
    }

    setPanelButtons(buttons: readonly SidePanelButton[], onClick: (id: string) => void): void {
        this.panels = [...buttons];
        this.onPanel = onClick;
        this.render();
    }

    setPanelActive(id: string, open: boolean): void {
        if (open) this.open.add(id);
        else this.open.delete(id);
        const b = this.buttons.get(id);
        if (b) this.paintActive(b, open);
    }

    setBuiltinButtons(buttons: readonly SidebarBuiltinButton[]): void {
        this.builtins = [...buttons];
        this.render();
    }

    setBuiltinActive(id: string, active: boolean): void {
        const b = this.buttons.get(id);
        if (b) this.paintActive(b, active);
    }

    setBadge(id: string, badge: string | number | null): void {
        const text = badge == null || badge === 0 || badge === '' ? null : typeof badge === 'number' && badge > 99 ? '99+' : String(badge);
        if ((this.badges.get(id) ?? null) === text) return;
        if (text === null) this.badges.delete(id);
        else this.badges.set(id, text);
        this.render();
    }

    isVisible(id: string): boolean {
        return this.buttons.has(id);
    }

    setVisible(id: string, visible: boolean): void {
        if (visible === !this.hidden.has(id)) return;
        if (visible) this.hidden.delete(id);
        else this.hidden.add(id);
        this.render();
    }

    /** The shell is built: show the actions from now on. */
    activate(): void {
        this.live = true;
        this.render();
    }

    /** Set custom CSS colors for odd (1st, 3rd, …) and even (2nd, 4th, …) sidebar icons. */
    setIconColors(colors?: { odd?: string; even?: string }): void {
        this.oddColor = colors?.odd?.trim() || DEFAULT_SIDEBAR_ODD_COLOR;
        this.evenColor = colors?.even?.trim() || DEFAULT_SIDEBAR_EVEN_COLOR;
        this.applyColorVars();
    }

    /** Current configured odd and even sidebar icon colors. */
    getIconColors(): { odd: string; even: string } {
        return { odd: this.oddColor, even: this.evenColor };
    }

    private applyColorVars(): void {
        this.el.style.setProperty('--_sidebar-icon-odd', this.oddColor);
        this.el.style.setProperty('--_sidebar-icon-even', this.evenColor);
    }

    /** Redraw from the dock's panels and the registered sidebar actions. */
    render(): void {
        for (const t of this.tooltips) t.destroy();
        this.tooltips = [];
        this.buttons.clear();
        const entries: Entry[] = [
            ...this.panels.map((p, i) => ({ id: p.id, kind: 'panel' as const, order: i, title: p.title, icon: p.icon, active: this.open.has(p.id), run: () => this.onPanel(p.id) })),
            ...this.builtins.map((b, i) => ({ id: b.id, kind: 'builtin' as const, order: b.order ?? i, title: b.title(), icon: b.icon, active: safe(() => b.active?.() ?? false), run: (anchor: HTMLElement) => b.run(anchor) })),
            ...(this.live ? this.actions(this.opts.context()) : []),
        ];
        const comp = this.customOrder
            ? {
                  top:
                      !this.opts.composition?.top || this.opts.composition.top.includes(SIDEBAR_PANELS_SLOT)
                          ? [...this.customOrder.top, SIDEBAR_PANELS_SLOT]
                          : this.customOrder.top,
                  bottom:
                      !this.opts.composition?.bottom || this.opts.composition.bottom.includes(SIDEBAR_ACTIONS_SLOT)
                          ? [...this.customOrder.bottom, SIDEBAR_ACTIONS_SLOT]
                          : this.customOrder.bottom,
              }
            : this.opts.composition;
        const layout = composeSidebar(
            entries.filter((e) => !this.hidden.has(e.id)),
            comp,
        );
        const nextParity = { index: 0 };
        this.topEl.replaceChildren(...this.groups(layout.top, nextParity));
        this.bottomEl.replaceChildren(...this.groups(layout.bottom, nextParity));
        this.dockMag?.sync();
    }

    relocalize(): void {
        this.el.setAttribute('aria-label', this.t(TEXT.sidebar));
        this.render();
    }

    destroy(): void {
        this.dockMag.destroy();
        this.disposeDrag();
        for (const t of this.tooltips) t.destroy();
        this.tooltips = [];
        this.el.remove();
    }

    private actions(ctx: WidgetContext): Entry[] {
        const out: Entry[] = [];
        // `widgetActions` is the registry's order; the index keeps it as the flow order.
        for (const [i, a] of sidebarActions(ctx).entries()) {
            out.push({
                id: a.id,
                kind: 'action',
                order: i,
                title: this.t(a.label),
                icon: a.icon ?? 'kebab',
                active: safe(() => a.active?.(ctx) ?? false),
                run: () => {
                    a.run(this.opts.context());
                    this.render();
                },
            });
        }
        return out;
    }

    private groups(groups: Entry[][], nextParity: { index: number }): HTMLElement[] {
        const doc = this.el.ownerDocument;
        const out: HTMLElement[] = [];
        groups.forEach((g, i) => {
            if (i > 0) {
                const sep = doc.createElement('div');
                sep.className = 'vela-sidebar-sep';
                sep.setAttribute('role', 'separator');
                out.push(sep);
            }
            const group = doc.createElement('div');
            group.className = 'vela-sidebar-group';
            group.append(...g.map((e) => this.button(e, nextParity.index++)));
            out.push(group);
        });
        return out;
    }

    private button(e: Entry, parityIndex: number): HTMLButtonElement {
        const doc = this.el.ownerDocument;
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'vela-sidebar-btn';
        b.dataset.sidebarParity = parityIndex % 2 === 0 ? 'odd' : 'even';
        b.dataset.id = e.id;
        b.dataset.kind = e.kind;
        // The same hooks as the topbar's and the mobile bar's buttons: a plugin anchors its
        // popover to `[data-action-id="<its id>"]`.
        if (e.kind === 'action') b.dataset.actionId = e.id;
        else if (e.kind === 'panel') b.dataset.panelId = e.id;
        b.setAttribute('aria-label', e.title);
        b.appendChild(iconEl(e.icon, doc));
        const badge = this.badges.get(e.id);
        if (badge) {
            const span = doc.createElement('span');
            span.className = 'vela-sidebar-badge';
            span.textContent = badge;
            b.appendChild(span);
        }
        this.paintActive(b, e.active);
        b.addEventListener('click', () => e.run(b));
        this.tooltips.push(new Tooltip(b, { content: e.title, side: 'left', triggerId: `vela-sidebar-${e.id}`, host: this.opts.host }));
        this.buttons.set(e.id, b);
        return b;
    }

    private paintActive(b: HTMLButtonElement, on: boolean): void {
        b.dataset.active = on ? '1' : '';
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    private t(m: MessageLike): string {
        return textOf(this.opts.i18n ?? null, m);
    }
}

/** `ctx.sidebar` over a shell's sidebar, if it has one (read at call time). */
export function sidebarControl(get: () => Sidebar | null): SidebarControl {
    return {
        get enabled() {
            return get() !== null;
        },
        setBadge: (id, badge) => get()?.setBadge(id, badge),
        refresh: () => get()?.render(),
        isVisible: (id) => get()?.isVisible(id) ?? false,
        setVisible: (id, visible) => get()?.setVisible(id, visible),
    };
}

/** The actions contributed to the sidebar, `when`-filtered. */
export function sidebarActions(ctx: WidgetContext): WidgetActionDescriptor[] {
    return widgetActions('sidebar', ctx);
}

function safe(fn: () => boolean): boolean {
    try {
        return fn();
    } catch {
        return false;
    }
}

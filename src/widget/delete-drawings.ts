// Delete drawings menu — anchored popover opened from the right sidebar's bottom trash
// button. Lists every drawing on the active chart so each can be deleted individually,
// alongside a one-click "Delete all drawings" action.
import type { Vela } from '../Vela';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import type { Unsubscribe } from '../core/util/types';
import { createButton } from '@luxalgo/vela-ui/button';
import { iconEl } from '@luxalgo/vela-ui/icons';
import { Popover } from '@luxalgo/vela-ui/popover';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';
import { injectChromeStyles } from '../ui/chromeStyles';
import { drawingLabel, drawingMeta } from './object-tree-model';

const TEXT = {
    title: msg('widget.deleteDrawings.title', 'Delete drawings'),
    close: msg('widget.deleteDrawings.close', 'Close'),
    empty: msg('widget.deleteDrawings.empty', 'No drawings on chart'),
    deleteOne: msg('widget.deleteDrawings.deleteOne', 'Delete {name}'),
    deleteAll: msg('widget.deleteDrawings.deleteAll', 'Delete all drawings'),
    deleteAllCount: msg('widget.deleteDrawings.deleteAllCount', 'Delete all drawings ({count})'),
} as const;

export const DELETE_DRAWINGS_LABEL = TEXT.title;

const STYLE_ID = 'vela-widget-delete-drawings';
const CSS = css`@layer vela.chrome {

.vela-dd-pop {
    width: 272px;
    max-width: calc(100vw - 24px);
    background: ${t.surface};
    color: ${t.fg};
    border: 1px solid ${t.border.strong};
    border-radius: ${t.radius.lg};
    box-shadow: ${t.shadow.dialog};
    overflow: hidden;
    display: flex;
    flex-direction: column;
}
.vela-dd-hdr {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 10px 10px 14px;
    border-bottom: 1px solid ${t.border.soft};
}
.vela-dd-title {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    color: ${t.fg.bright};
}
.vela-dd-count {
    flex: none;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    box-sizing: border-box;
    border-radius: 999px;
    background: ${t.surface.elev};
    border: 1px solid ${t.border.soft};
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.vela-dd-list {
    max-height: 260px;
    overflow-y: auto;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.vela-dd-empty {
    padding: 20px 12px;
    text-align: center;
    font-size: 12.5px;
    color: ${t.fg.muted};
}
.vela-dd-row {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 8px;
    border-radius: ${t.radius.md};
    color: ${t.fg};
    font-size: 12.5px;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-dd-row:hover {
    background: ${t.hover};
    color: ${t.fg.bright};
}
.vela-dd-row:focus-visible {
    outline: 2px solid ${t.focus};
    outline-offset: -2px;
}
.vela-dd-icon {
    flex: none;
    width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: ${t.fg.muted};
}
.vela-dd-icon svg {
    width: 16px;
    height: 16px;
    display: block;
}
.vela-dd-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-dd-lock {
    flex: none;
    color: ${t.fg.muted};
    display: inline-flex;
    align-items: center;
}
.vela-dd-lock svg {
    width: 12px;
    height: 12px;
}
.vela-dd-del {
    flex: none;
    color: ${t.fg.muted};
    display: inline-flex;
    align-items: center;
    opacity: 0.7;
    transition: color ${t.dur.fast} ${t.ease}, opacity ${t.dur.fast} ${t.ease};
}
.vela-dd-del svg {
    width: 14px;
    height: 14px;
}
.vela-dd-row:hover .vela-dd-del {
    color: ${t.down};
    opacity: 1;
}
.vela-dd-foot {
    padding: 8px;
    border-top: 1px solid ${t.border.soft};
    background: ${t.surface.sunken};
    display: flex;
}
.vela-dd-all {
    width: 100%;
    justify-content: center;
}

}`;

export interface DeleteDrawingsMenuOptions {
    host: HTMLElement;
    chart: () => Vela | null;
    i18n?: Translator;
    onOpenChange?: (open: boolean) => void;
}

const DRAWING_EVENTS = ['drawing:created', 'drawing:removed', 'drawing:edited', 'drawing:replaced'] as const;

export class DeleteDrawingsMenu {
    private readonly doc: Document;
    private popover: Popover | null = null;
    private bodyEl: HTMLElement | null = null;
    private i18n?: Translator;
    private boundChart: Vela | null = null;
    private unsubs: Unsubscribe[] = [];

    constructor(private readonly opts: DeleteDrawingsMenuOptions) {
        this.doc = opts.host.ownerDocument;
        this.i18n = opts.i18n;
        injectChromeStyles(STYLE_ID, CSS, this.doc);
    }

    get isOpen(): boolean {
        return Boolean(this.popover?.open);
    }

    setTranslator(i18n?: Translator): void {
        this.i18n = i18n;
        if (this.isOpen && this.bodyEl) this.renderBody(this.bodyEl);
    }

    onChart(chart: Vela | null): void {
        if (this.boundChart === chart) return;
        for (const off of this.unsubs.splice(0)) off();
        this.boundChart = chart;
        if (chart) {
            for (const ev of DRAWING_EVENTS) {
                this.unsubs.push(chart.on(ev, () => this.refresh()));
            }
        }
        this.refresh();
    }

    toggle(anchor: HTMLElement): void {
        if (this.popover?.open && this.popover.trigger === anchor) {
            this.close();
            return;
        }
        this.open(anchor);
    }

    open(anchor: HTMLElement): void {
        this.onChart(this.opts.chart());
        this.popover?.destroy();
        this.popover = new Popover({
            trigger: anchor,
            host: this.opts.host,
            side: 'left',
            align: 'end',
            sideOffset: 8,
            className: 'vela-dd-pop',
            content: (body) => {
                this.bodyEl = body;
                this.renderBody(body);
            },
            onClose: () => {
                this.popover = null;
                this.bodyEl = null;
                this.opts.onOpenChange?.(false);
            },
        });
        this.popover.show();
        this.opts.onOpenChange?.(true);
    }

    close(): void {
        this.popover?.hide();
    }

    destroy(): void {
        for (const off of this.unsubs.splice(0)) off();
        this.boundChart = null;
        this.popover?.destroy();
        this.popover = null;
        this.bodyEl = null;
    }

    private refresh(): void {
        if (this.isOpen && this.bodyEl) this.renderBody(this.bodyEl);
    }

    private t(text: MessageLike, values?: MessageArgs): string {
        return textOf(this.i18n, text, values);
    }

    private renderBody(body: HTMLElement): void {
        const doc = this.doc;
        body.replaceChildren();

        const chart = this.opts.chart();
        const drawings = chart ? [...chart.drawings.all()].reverse() : [];

        const hdr = doc.createElement('div');
        hdr.className = 'vela-dd-hdr';
        const title = doc.createElement('h4');
        title.className = 'vela-dd-title';
        title.textContent = this.t(TEXT.title);
        hdr.appendChild(title);

        if (drawings.length > 0) {
            const count = doc.createElement('span');
            count.className = 'vela-dd-count';
            count.textContent = String(drawings.length);
            hdr.appendChild(count);
        }

        const closeBtn = createButton({
            variant: 'ghost',
            size: 'icon-xs',
            icon: 'close',
            label: this.t(TEXT.close),
            onClick: () => this.close(),
        });
        hdr.appendChild(closeBtn.el);
        body.appendChild(hdr);

        const list = doc.createElement('div');
        list.className = 'vela-dd-list';

        if (drawings.length === 0) {
            const empty = doc.createElement('div');
            empty.className = 'vela-dd-empty';
            empty.textContent = this.t(TEXT.empty);
            list.appendChild(empty);
        } else {
            for (const d of drawings) {
                const label = drawingLabel(d, this.i18n);
                const meta = drawingMeta(d.type, this.i18n);

                const row = doc.createElement('button');
                row.type = 'button';
                row.className = 'vela-dd-row';
                row.dataset.drawingId = d.id;
                row.setAttribute('aria-label', this.t(TEXT.deleteOne, { name: label }));
                row.title = this.t(TEXT.deleteOne, { name: label });

                let icon: HTMLElement;
                if (meta.icon) {
                    icon = doc.createElement('span');
                    icon.className = 'vela-dd-icon';
                    icon.setAttribute('aria-hidden', 'true');
                    icon.innerHTML = meta.icon;
                } else {
                    icon = iconEl('pen', doc);
                    icon.classList.add('vela-dd-icon');
                }

                const name = doc.createElement('span');
                name.className = 'vela-dd-name';
                name.textContent = label;
                row.append(icon, name);

                if (d.locked) {
                    const lock = iconEl('lock', doc);
                    lock.classList.add('vela-dd-lock');
                    row.appendChild(lock);
                }

                const trash = iconEl('trash', doc);
                trash.classList.add('vela-dd-del');
                row.appendChild(trash);

                row.addEventListener('click', () => {
                    this.opts.chart()?.drawings.remove(d.id);
                    this.refresh();
                });

                list.appendChild(row);
            }
        }
        body.appendChild(list);

        const foot = doc.createElement('div');
        foot.className = 'vela-dd-foot';
        const allText = drawings.length > 0
            ? this.t(TEXT.deleteAllCount, { count: drawings.length })
            : this.t(TEXT.deleteAll);
        const clearAllBtn = createButton({
            variant: 'destructive',
            size: 'sm',
            icon: 'trash',
            text: allText,
            disabled: drawings.length === 0,
            className: 'vela-dd-all',
            onClick: () => {
                this.opts.chart()?.drawings.clear();
                this.close();
            },
        });
        foot.appendChild(clearAllBtn.el);
        body.appendChild(foot);
    }
}

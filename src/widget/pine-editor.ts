// TradingView-style Pine Editor — a docked script editor allowing users to author,
// test, and add Pine Script indicators directly to the active chart.
import type { Translator } from '../core/i18n/types';
import { iconEl, registerIcon } from '@luxalgo/vela-ui/icons';
import { injectChromeStyles } from '../ui/chromeStyles';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';
import { DropdownMenu } from '@luxalgo/vela-ui/dropdown-menu';
import { Tooltip } from '@luxalgo/vela-ui/tooltip';
import { COMMUNITY_SCRIPTS, type CommunityScript } from '../core/engine/community-scripts';
import { parsePineScript } from '../core/engine/pine-engine';

registerIcon('code', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m5 4.5-3.5 3.5L5 11.5m6-7 3.5 3.5L11 11.5"/></svg>');
registerIcon('play-add', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M3 2.5v11l7-5.5z"/><path d="M12 5v6m-3-3h6" stroke="currentColor" stroke-width="1.5"/></svg>');
registerIcon('save', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 2.5h8l2.5 2.5v8.5H3z"/><path d="M5 2.5v3h5v-3M5 13.5v-4h6v4"/></svg>');

const STYLE_ID = 'vela-widget-pine-editor';
const CSS = css`@layer vela.chrome {

.vela-pine-editor {
    display: flex;
    flex-direction: column;
    height: 320px;
    background: ${t.surface};
    border-top: 1px solid ${t.border.strong};
    color: ${t.fg};
    font-size: 13px;
    z-index: 15;
    user-select: none;
    box-sizing: border-box;
    position: relative;
}
.vela-pine-editor[hidden] {
    display: none !important;
}
.vela-pine-editor[data-maximized='1'] {
    position: absolute;
    inset: 0;
    height: 100% !important;
    z-index: 50;
}
.vela-pe-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 38px;
    padding: 0 10px;
    background: ${t.surface.elev};
    border-bottom: 1px solid ${t.border};
    flex: none;
    gap: 8px;
}
.vela-pe-title-group {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
}
.vela-pe-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 600;
    font-size: 13px;
    color: ${t.fg.bright};
}
.vela-pe-name-input {
    all: unset;
    box-sizing: border-box;
    font-weight: 500;
    font-size: 13px;
    color: ${t.fg.bright};
    padding: 3px 8px;
    border-radius: ${t.radius.sm};
    background: ${t.surface};
    border: 1px solid ${t.border};
    width: 180px;
}
.vela-pe-name-input:focus {
    border-color: ${t.accent};
}
.vela-pe-actions {
    display: flex;
    align-items: center;
    gap: 6px;
}
.vela-pe-btn {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 9px;
    border-radius: ${t.radius.sm};
    cursor: pointer;
    font-size: 12px;
    font-weight: 500;
    color: ${t.fg};
}
.vela-pe-btn:hover {
    background: ${t.hover};
    color: ${t.fg.bright};
}
.vela-pe-btn-accent {
    background: ${t.accent};
    color: ${t.fg.onFill} !important;
    font-weight: 600;
}
.vela-pe-btn-accent:hover {
    opacity: 0.9;
}
.vela-pe-body {
    display: flex;
    flex: 1;
    overflow: hidden;
    position: relative;
    background: ${t.surface.sunken};
}
.vela-pe-gutter {
    width: 44px;
    background: ${t.surface.elev};
    border-right: 1px solid ${t.border};
    color: ${t.fg.muted};
    font-family: 'JetBrains Mono', Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    line-height: 20px;
    padding: 8px 4px 8px 0;
    text-align: right;
    user-select: none;
    box-sizing: border-box;
    overflow: hidden;
    flex: none;
}
.vela-pe-textarea {
    all: unset;
    box-sizing: border-box;
    flex: 1;
    padding: 8px 12px;
    font-family: 'JetBrains Mono', Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    line-height: 20px;
    color: ${t.fg.bright};
    background: transparent;
    overflow: auto;
    white-space: pre;
    tab-size: 4;
}
.vela-pe-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 26px;
    padding: 0 10px;
    background: ${t.surface.elev};
    border-top: 1px solid ${t.border};
    font-size: 11px;
    color: ${t.fg.muted};
    flex: none;
}
.vela-pe-status {
    display: flex;
    align-items: center;
    gap: 6px;
}
.vela-pe-status[data-status='error'] {
    color: ${t.down};
}
.vela-pe-status[data-status='success'] {
    color: ${t.up};
}

}`;

export interface PineEditorDeps {
    host: HTMLElement;
    i18n?: Translator | null;
    addIndicator: (entry: { name: string; script: string; language: string }) => void;
    onMaximize?: (maximized: boolean) => void;
    onClose?: () => void;
    /** Whether to append to host automatically in constructor. Default true. */
    mount?: boolean;
}

export type PineEditorOptions = PineEditorDeps;

export class PineEditor {
    readonly el: HTMLElement;
    private readonly nameInput: HTMLInputElement;
    private readonly textarea: HTMLTextAreaElement;
    private readonly gutter: HTMLElement;
    private readonly statusEl: HTMLElement;
    private readonly templateBtn: HTMLButtonElement;
    private readonly templateMenu: DropdownMenu;
    private readonly addBtn: HTMLButtonElement;
    private readonly maxBtn: HTMLButtonElement;
    private readonly closeBtn: HTMLButtonElement;
    private readonly tooltips: Tooltip[] = [];
    private maximized = false;
    private isVisible = false;

    get isOpen(): boolean {
        return this.isVisible;
    }

    constructor(private readonly deps: PineEditorDeps) {
        const doc = deps.host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS, doc);

        this.el = doc.createElement('div');
        this.el.className = 'vela-pine-editor';
        this.el.hidden = true;

        // Header
        const header = doc.createElement('div');
        header.className = 'vela-pe-header';

        const titleGroup = doc.createElement('div');
        titleGroup.className = 'vela-pe-title-group';

        const badge = doc.createElement('span');
        badge.className = 'vela-pe-badge';
        badge.append(iconEl('code', doc), doc.createTextNode('Pine Editor'));

        this.nameInput = doc.createElement('input');
        this.nameInput.className = 'vela-pe-name-input';
        this.nameInput.value = 'My Indicator';

        titleGroup.append(badge, this.nameInput);

        // Actions
        const actions = doc.createElement('div');
        actions.className = 'vela-pe-actions';

        this.templateBtn = doc.createElement('button');
        this.templateBtn.className = 'vela-pe-btn';
        this.templateBtn.append(doc.createTextNode('Templates'), iconEl('chevron-down', doc));

        this.templateMenu = new DropdownMenu({
            trigger: this.templateBtn,
            triggerId: 'vela-pe-templates',
            host: deps.host,
            side: 'top',
            align: 'start',
            items: COMMUNITY_SCRIPTS.map((s) => ({ id: s.id, label: s.name })),
            onSelect: (id) => {
                const s = COMMUNITY_SCRIPTS.find((c) => c.id === id);
                if (s) {
                    this.loadScript(s.name, s.script);
                }
            },
        });

        this.addBtn = doc.createElement('button');
        this.addBtn.className = 'vela-pe-btn vela-pe-btn-accent';
        this.addBtn.append(iconEl('play-add', doc), doc.createTextNode('Add to chart'));
        this.addBtn.addEventListener('click', () => this.addToChart());

        this.maxBtn = doc.createElement('button');
        this.maxBtn.className = 'vela-pe-btn';
        this.maxBtn.appendChild(iconEl('pane-expand', doc));
        this.maxBtn.addEventListener('click', () => this.toggleMaximize());

        this.closeBtn = doc.createElement('button');
        this.closeBtn.className = 'vela-pe-btn';
        this.closeBtn.appendChild(iconEl('close', doc));
        this.closeBtn.addEventListener('click', () => this.close());

        actions.append(this.templateBtn, this.addBtn, this.maxBtn, this.closeBtn);
        header.append(titleGroup, actions);

        // Code Editor Body
        const body = doc.createElement('div');
        body.className = 'vela-pe-body';

        this.gutter = doc.createElement('div');
        this.gutter.className = 'vela-pe-gutter';

        this.textarea = doc.createElement('textarea');
        this.textarea.className = 'vela-pe-textarea';
        this.textarea.spellcheck = false;

        body.append(this.gutter, this.textarea);

        // Footer / Console
        const footer = doc.createElement('div');
        footer.className = 'vela-pe-footer';

        this.statusEl = doc.createElement('div');
        this.statusEl.className = 'vela-pe-status';
        this.statusEl.dataset.status = 'success';
        this.statusEl.textContent = 'Pine Script ready';

        const info = doc.createElement('div');
        info.textContent = 'Pine Script v5 engine';

        footer.append(this.statusEl, info);

        this.el.append(header, body, footer);
        if (deps.mount !== false) deps.host.appendChild(this.el);

        // Default template
        this.loadScript('My Indicator', COMMUNITY_SCRIPTS[0]!.script);

        this.updateGutter();
    }

    loadScript(name: string, source: string): void {
        this.nameInput.value = name;
        this.textarea.value = source;
        this.updateGutter();
        this.statusEl.className = 'vela-pe-status';
        this.statusEl.textContent = `Loaded template "${name}"`;
    }

    private updateGutter(): void {
        const lineCount = this.textarea.value.split('\n').length;
        const nums = Array.from({ length: lineCount }, (_, i) => i + 1).join('\n');
        this.gutter.textContent = nums;
    }

    addToChart(): void {
        const script = this.textarea.value;
        const name = this.nameInput.value.trim() || 'My Indicator';

        try {
            // Verify compilation
            const prog = parsePineScript(script);
            this.deps.addIndicator({
                name: prog.title || name,
                script,
                language: 'pine',
            });
            this.statusEl.className = 'vela-pe-status';
            this.statusEl.dataset.status = 'success';
            this.statusEl.textContent = `Compiled successfully. Added "${prog.title || name}" to chart.`;
        } catch (err) {
            this.statusEl.className = 'vela-pe-status';
            this.statusEl.dataset.status = 'error';
            this.statusEl.textContent = `Compilation error: ${err instanceof Error ? err.message : String(err)}`;
        }
    }

    toggleMaximize(): void {
        this.maximized = !this.maximized;
        if (this.maximized) this.el.setAttribute('data-maximized', '1');
        else this.el.removeAttribute('data-maximized');
        this.deps.onMaximize?.(this.maximized);
    }

    open(): void {
        this.isVisible = true;
        this.el.hidden = false;
        this.updateGutter();
    }

    close(): void {
        this.isVisible = false;
        this.el.hidden = true;
        if (this.maximized) {
            this.toggleMaximize();
        }
        this.deps.onClose?.();
    }

    toggle(): void {
        if (this.isVisible) this.close();
        else this.open();
    }

    destroy(): void {
        for (const t of this.tooltips) t.destroy();
        this.templateMenu.destroy();
        this.el.remove();
    }
}

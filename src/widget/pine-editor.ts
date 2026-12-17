// Pine Script Editor — dockable editor for authoring, syntax-highlighting,
// saving ("My Scripts"), and live-updating Pine Script indicators on the active chart.
import type { Translator } from '../core/i18n/types';
import { iconEl, registerIcon } from '@luxalgo/vela-ui/icons';
import { injectChromeStyles } from '../ui/chromeStyles';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';
import { Tooltip } from '@luxalgo/vela-ui/tooltip';
import { DropdownMenu, type MenuItemDescriptor } from '@luxalgo/vela-ui/dropdown-menu';
import { COMMUNITY_SCRIPTS } from '../core/engine/community-scripts';
import { triggerFileDownload } from './export-data';
import { listMyScripts, onMyScriptsChange, saveMyScript, type SavedScript } from './my-scripts';

registerIcon('code', '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m5 4.5-3.5 3.5L5 11.5m6-7 3.5 3.5L11 11.5"/></svg>');
registerIcon('play-add', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M3 2.5v11l7-5.5z"/><path d="M12 5v6m-3-3h6" stroke="currentColor" stroke-width="1.5"/></svg>');
registerIcon('save', '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 2.5h8l2.5 2.5v8.5H3z"/><path d="M5 2.5v3h5v-3M5 13.5v-4h6v4"/></svg>');
registerIcon('plus', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 3v10M3 8h10"/></svg>');
registerIcon('scripts-folder', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1.8 4.5a1 1 0 0 1 1-1h2.6l1.3 1.5h6.5a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1z"/><path d="M5.5 9h5"/></svg>');
registerIcon('pe-import', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 10.5V2.5M5 5.5 8 2.5l3 3"/><path d="M2.5 10.5v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2.5"/></svg>');
registerIcon('pe-export', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v8M5 7.5 8 10.5l3-3"/><path d="M2.5 10.5v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2.5"/></svg>');

export function sanitizeScriptFilename(name: string): string {
    const clean = name
        .trim()
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, ' ')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
    return clean || 'pine-script';
}

/** Download Pine Script source as a `.txt` file attachment and return the filename used. */
export function exportPineScriptFile(doc: Document, name: string, source: string): string {
    const filename = `${sanitizeScriptFilename(name)}.txt`;
    triggerFileDownload(doc, source, filename, 'text/plain;charset=utf-8');
    return filename;
}

async function readTextFromFile(file: { name?: string; text?: () => Promise<string> }): Promise<string> {
    if (typeof file.text === 'function') return file.text();
    if (typeof FileReader !== 'undefined' && file instanceof Blob) {
        return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
            reader.readAsText(file);
        });
    }
    return '';
}

export type EditorLanguage = 'pine';

/** Extract the indicator/study/strategy title literal from Pine Script source, if present. */
export function extractPineTitle(source: string): string | null {
    const match = /^\s*(?:indicator|study|strategy)\s*\(([^)]+)\)/m.exec(source);
    if (!match) return null;
    const args = match[1] ?? '';
    const named = /(?:^|,)\s*title\s*=\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)')/.exec(args);
    if (named) return (named[1] ?? named[2] ?? '').trim() || null;
    const positional = /^\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)')/.exec(args);
    if (positional) return (positional[1] ?? positional[2] ?? '').trim() || null;
    return null;
}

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
    flex-wrap: wrap;
    min-height: 38px;
    padding: 4px 8px;
    background: ${t.surface.elev};
    border-bottom: 1px solid ${t.border};
    flex: none;
    gap: 6px;
}
.vela-pe-title-group {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1 1 auto;
    min-width: 0;
}
.vela-pe-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 600;
    font-size: 12px;
    color: ${t.fg.bright};
    flex: none;
}
.vela-pe-lang-pill {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    background: color-mix(in srgb, ${t.accent} 16%, transparent);
    border: 1px solid color-mix(in srgb, ${t.accent} 38%, transparent);
    color: ${t.accent};
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.02em;
    flex: none;
}
.vela-pe-state-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 20px;
    padding: 0 7px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 600;
    background: ${t.surface};
    border: 1px solid ${t.border};
    color: ${t.fg.muted};
    flex: none;
}
.vela-pe-state-pill[hidden] { display: none; }
.vela-pe-state-pill::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${t.up};
}
.vela-pe-state-pill[data-state='dirty'] {
    border-color: color-mix(in srgb, ${t.accent} 45%, transparent);
    color: ${t.fg.bright};
}
.vela-pe-state-pill[data-state='dirty']::before {
    background: ${t.accent};
}
.vela-pe-save-btn[data-dirty='1'] {
    background: color-mix(in srgb, ${t.accent} 16%, transparent);
    border: 1px solid color-mix(in srgb, ${t.accent} 42%, transparent);
    color: ${t.fg.bright};
}
.vela-pe-save-btn[data-dirty='1']:hover {
    background: color-mix(in srgb, ${t.accent} 24%, transparent);
}
.vela-pe-add-copy-btn[hidden] { display: none; }
.vela-pe-add-copy-btn {
    padding: 0 6px;
    border: 1px solid ${t.border};
}
.vela-pe-name-input {
    all: unset;
    box-sizing: border-box;
    font-weight: 500;
    font-size: 12px;
    color: ${t.fg.bright};
    padding: 3px 7px;
    border-radius: ${t.radius.sm};
    background: ${t.surface};
    border: 1px solid ${t.border};
    min-width: 80px;
    flex: 1 1 100px;
    max-width: 170px;
}
.vela-pe-name-input:focus {
    border-color: ${t.accent};
}
.vela-pe-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    flex: none;
}
.vela-pe-btn {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 7px;
    border-radius: ${t.radius.sm};
    cursor: pointer;
    font-size: 11.5px;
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
.vela-pe-saveas[hidden] {
    display: none;
}
.vela-pe-saveas {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    background: ${t.surface.elev};
    border-bottom: 1px solid ${t.border};
    flex: none;
}
.vela-pe-saveas-label {
    font-size: 11.5px;
    font-weight: 600;
    color: ${t.fg.muted};
    flex: none;
}
.vela-pe-saveas-input {
    all: unset;
    box-sizing: border-box;
    flex: 1;
    min-width: 0;
    height: 26px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border};
    font-size: 12px;
    color: ${t.fg.bright};
}
.vela-pe-saveas-input:focus { border-color: ${t.accent}; }
.vela-pe-body {
    display: flex;
    flex: 1;
    overflow: hidden;
    position: relative;
    background: ${t.surface.sunken};
}
.vela-pe-body[data-drop-file='1'] {
    outline: 1.5px dashed ${t.accent};
    outline-offset: -3px;
}
.vela-pe-gutter {
    min-width: 42px;
    background: ${t.surface.elev};
    border-right: 1px solid ${t.border};
    color: ${t.fg.muted};
    font-family: 'JetBrains Mono', Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    line-height: 20px;
    padding: 8px 8px 24px 6px;
    text-align: right;
    white-space: pre;
    font-variant-numeric: tabular-nums;
    user-select: none;
    box-sizing: border-box;
    overflow: hidden;
    flex: none;
}
[data-slot~='dropdown-menu-content'][data-vela-pe-menu='1'] {
    background: ${t.surface.elev};
    color: ${t.fg.bright};
    border-color: ${t.border.strong};
}
[data-slot~='dropdown-menu-content'][data-vela-pe-menu='1'] [data-slot~='dropdown-menu-item'] {
    color: ${t.fg.bright};
}
[data-slot~='dropdown-menu-content'][data-vela-pe-menu='1'] [data-slot~='dropdown-menu-hint'] {
    color: ${t.fg};
}
.vela-pe-stage {
    position: relative;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-family: 'JetBrains Mono', Menlo, Monaco, Consolas, monospace;
}
.vela-pe-highlight,
.vela-pe-textarea {
    position: absolute;
    inset: 0;
    margin: 0;
    padding: 8px 12px;
    font-family: inherit;
    font-size: 12px;
    line-height: 20px;
    tab-size: 4;
    white-space: pre;
    box-sizing: border-box;
    overflow: auto;
    border: 0;
}
.vela-pe-highlight {
    pointer-events: none;
    color: ${t.fg.bright};
    background: transparent;
}
.vela-pe-highlight code {
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
}
.vela-pe-textarea {
    all: unset;
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    padding: 8px 12px;
    font-family: inherit;
    font-size: 12px;
    line-height: 20px;
    color: transparent;
    caret-color: ${t.fg.bright};
    background: transparent;
    overflow: auto;
    white-space: pre;
    tab-size: 4;
    user-select: text;
}
.vela-pe-textarea::selection {
    background: color-mix(in srgb, ${t.accent} 32%, transparent);
}
.vela-pe-textarea::placeholder {
    color: ${t.fg.muted};
}
/* Syntax token colors — theme-token derived so both dark and light themes stay legible. */
.vela-pe-tok-comment { color: ${t.fg.muted}; font-style: italic; }
.vela-pe-tok-string { color: ${t.up}; }
.vela-pe-tok-number { color: ${t.down}; }
.vela-pe-tok-keyword { color: ${t.accent}; font-weight: 600; }
.vela-pe-tok-type { color: color-mix(in srgb, ${t.up} 75%, ${t.accent}); }
.vela-pe-tok-builtin { color: color-mix(in srgb, ${t.accent} 75%, ${t.fg.bright}); }
.vela-pe-tok-op { color: ${t.fg}; }

.vela-pe-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 26px;
    padding: 2px 10px;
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
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-pe-status[data-status='error'] {
    color: ${t.down};
}
.vela-pe-status[data-status='success'] {
    color: ${t.up};
}
.vela-pe-engine-label {
    flex: none;
    color: ${t.fg.muted};
}

}`;

const KEYWORDS = new Set([
    'indicator', 'strategy', 'study', 'if', 'else', 'for', 'while', 'return',
    'const', 'let', 'var', 'function', 'export', 'import', 'from', 'as', 'new',
    'type', 'interface', 'true', 'false', 'na', 'and', 'or', 'not', 'in',
    'switch', 'case', 'default', 'break', 'continue', 'to', 'by', 'null', 'undefined',
]);

const TYPES = new Set([
    'int', 'float', 'bool', 'string', 'color', 'series', 'simple', 'const',
    'number', 'boolean', 'void', 'any', 'unknown', 'never', 'OHLCV', 'Array', 'Record',
]);

const BUILTINS = new Set([
    'plot', 'plotshape', 'plotchar', 'plotbar', 'plotcandle', 'hline', 'fill',
    'bgcolor', 'barcolor', 'alertcondition', 'nz', 'na', 'fixnan',
    'open', 'high', 'low', 'close', 'volume', 'time', 'hl2', 'hlc3', 'ohlc4',
    'bar_index', 'bars', 'ta', 'math', 'str', 'input', 'request', 'syminfo', 'timeframe',
]);

const TOKEN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(#(?:[0-9a-fA-F]{3,8})\b|\b\d+(?:\.\d+)?\b)|(\b(?:ta|math|str|color|input|request|syminfo|timeframe)\.[A-Za-z_]\w*|\b[A-Za-z_$][\w$]*\b)|(=>|===|!==|==|!=|<=|>=|&&|\|\||[+\-*/%<>=?:])/g;

function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Highlight Pine Script or TypeScript source into safe HTML spans. */
export function highlightCode(source: string): string {
    let out = '';
    let last = 0;
    TOKEN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TOKEN_RE.exec(source)) !== null) {
        if (m.index > last) out += escapeHtml(source.slice(last, m.index));
        const [full, comment, str, num, ident, op] = m;
        if (comment) out += `<span class="vela-pe-tok-comment">${escapeHtml(comment)}</span>`;
        else if (str) out += `<span class="vela-pe-tok-string">${escapeHtml(str)}</span>`;
        else if (num) out += `<span class="vela-pe-tok-number">${escapeHtml(num)}</span>`;
        else if (ident) {
            if (ident.includes('.') || BUILTINS.has(ident)) {
                out += `<span class="vela-pe-tok-builtin">${escapeHtml(ident)}</span>`;
            } else if (KEYWORDS.has(ident)) {
                out += `<span class="vela-pe-tok-keyword">${escapeHtml(ident)}</span>`;
            } else if (TYPES.has(ident)) {
                out += `<span class="vela-pe-tok-type">${escapeHtml(ident)}</span>`;
            } else {
                out += escapeHtml(ident);
            }
        } else if (op) {
            out += `<span class="vela-pe-tok-op">${escapeHtml(op)}</span>`;
        } else {
            out += escapeHtml(full);
        }
        last = TOKEN_RE.lastIndex;
    }
    if (last < source.length) out += escapeHtml(source.slice(last));
    if (source.endsWith('\n')) out += '\n';
    return out;
}

export interface PineEditorDeps {
    host: HTMLElement;
    i18n?: Translator | null;
    addIndicator: (entry: { name: string; script: string; language: string }) => unknown;
    updateIndicator?: (id: string, entry: { name: string; script: string; language: string }) => Promise<{ ok: boolean; error: Error | null }>;
    hasIndicator?: (id: string) => boolean;
    onSave?: (saved: SavedScript, opts?: { updatedOnChart: boolean }) => void;
    onExport?: (filename: string, source: string) => void;
    onMaximize?: (maximized: boolean) => void;
    onClose?: () => void;
    /** Whether to append to host automatically in constructor. Default true. */
    mount?: boolean;
}

export type PineEditorOptions = PineEditorDeps;

export class PineEditor {
    readonly el: HTMLElement;
    private readonly nameInput: HTMLInputElement;
    private readonly statePill: HTMLElement;
    private readonly textarea: HTMLTextAreaElement;
    private readonly highlightEl: HTMLElement;
    private readonly preEl: HTMLElement;
    private readonly gutter: HTMLElement;
    private readonly statusEl: HTMLElement;
    private readonly engineLabelEl: HTMLElement;
    private readonly openScriptsBtn: HTMLButtonElement;
    private myScriptsMenu: DropdownMenu | null = null;
    private readonly offMyScripts: () => void;
    private readonly newScriptBtn: HTMLButtonElement;
    private readonly saveBtn: HTMLButtonElement;
    private readonly saveBtnText: Text;
    private readonly saveAsBtn: HTMLButtonElement;
    private readonly importBtn: HTMLButtonElement;
    private readonly exportBtn: HTMLButtonElement;
    private readonly fileInput: HTMLInputElement;
    private readonly saveAsBar: HTMLElement;
    private readonly saveAsInput: HTMLInputElement;
    private readonly addBtn: HTMLButtonElement;
    private readonly addBtnText: Text;
    private readonly addCopyBtn: HTMLButtonElement;
    private readonly maxBtn: HTMLButtonElement;
    private readonly closeBtn: HTMLButtonElement;
    private readonly tooltips: Tooltip[] = [];
    private activeSavedId: string | null = null;
    private boundHandleId: string | null = null;
    private readonly savedToHandle = new Map<string, string>();
    private savedSnapshot: { name: string; script: string } | null = null;
    private nameManuallyEdited = false;
    private preservingError = false;
    private maximized = false;
    private isVisible = false;

    get isOpen(): boolean {
        return this.isVisible;
    }

    get currentLanguage(): EditorLanguage {
        return 'pine';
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
        badge.append(iconEl('code', doc));

        const langPill = doc.createElement('span');
        langPill.className = 'vela-pe-lang-pill';
        langPill.textContent = 'Pine';

        this.nameInput = doc.createElement('input');
        this.nameInput.className = 'vela-pe-name-input';
        this.nameInput.value = 'My Indicator';
        this.nameInput.addEventListener('input', () => {
            this.nameManuallyEdited = true;
            this.syncToolbarState();
        });

        this.statePill = doc.createElement('span');
        this.statePill.className = 'vela-pe-state-pill';
        this.statePill.hidden = true;

        titleGroup.append(badge, langPill, this.nameInput, this.statePill);

        // Actions
        const actions = doc.createElement('div');
        actions.className = 'vela-pe-actions';

        this.openScriptsBtn = doc.createElement('button');
        this.openScriptsBtn.type = 'button';
        this.openScriptsBtn.className = 'vela-pe-btn vela-pe-open-btn';
        this.openScriptsBtn.title = 'Open saved indicator from My Scripts';
        this.openScriptsBtn.append(iconEl('scripts-folder', doc), doc.createTextNode('My Scripts'), iconEl('chevron-down', doc));
        this.openScriptsBtn.addEventListener('click', () => {
            if (!this.myScriptsMenu) this.ensureMyScriptsMenu().open();
        });
        this.offMyScripts = onMyScriptsChange(() => this.refreshMyScriptsMenu());

        this.newScriptBtn = doc.createElement('button');
        this.newScriptBtn.type = 'button';
        this.newScriptBtn.className = 'vela-pe-btn vela-pe-new-btn';
        this.newScriptBtn.title = 'Open a blank Pine Script page';
        this.newScriptBtn.append(iconEl('plus', doc), doc.createTextNode('New Script'));
        this.newScriptBtn.addEventListener('click', () => this.newScript());

        this.saveBtn = doc.createElement('button');
        this.saveBtn.type = 'button';
        this.saveBtn.className = 'vela-pe-btn vela-pe-save-btn';
        this.saveBtn.title = 'Save to My Scripts (Cmd/Ctrl+S)';
        this.saveBtnText = doc.createTextNode('Save');
        this.saveBtn.append(iconEl('save', doc), this.saveBtnText);
        this.saveBtn.addEventListener('click', () => this.save());

        this.saveAsBtn = doc.createElement('button');
        this.saveAsBtn.type = 'button';
        this.saveAsBtn.className = 'vela-pe-btn vela-pe-saveas-btn';
        this.saveAsBtn.title = 'Save As new script in My Scripts (Cmd/Ctrl+Shift+S)';
        this.saveAsBtn.textContent = 'Save As…';
        this.saveAsBtn.addEventListener('click', () => this.openSaveAs());

        this.importBtn = doc.createElement('button');
        this.importBtn.type = 'button';
        this.importBtn.className = 'vela-pe-btn vela-pe-import-btn';
        this.importBtn.title = 'Open a .txt or .pine file into Pine Editor';
        this.importBtn.append(iconEl('pe-import', doc), doc.createTextNode('Import .txt'));

        this.fileInput = doc.createElement('input');
        this.fileInput.type = 'file';
        this.fileInput.accept = '.txt,.pine,text/plain';
        this.fileInput.className = 'vela-pe-file-input';
        this.fileInput.hidden = true;
        this.fileInput.addEventListener('change', () => {
            const file = this.fileInput.files?.[0];
            if (file) void this.importTextFile(file);
        });
        this.importBtn.addEventListener('click', () => {
            this.fileInput.value = '';
            this.fileInput.click();
        });

        this.exportBtn = doc.createElement('button');
        this.exportBtn.type = 'button';
        this.exportBtn.className = 'vela-pe-btn vela-pe-export-btn';
        this.exportBtn.title = 'Export Pine Script as a .txt file';
        this.exportBtn.append(iconEl('pe-export', doc), doc.createTextNode('Export'));
        this.exportBtn.addEventListener('click', () => this.exportScript());

        this.addBtn = doc.createElement('button');
        this.addBtn.type = 'button';
        this.addBtn.className = 'vela-pe-btn vela-pe-btn-accent';
        this.addBtn.title = 'Add script to chart (Cmd/Ctrl+Enter)';
        this.addBtnText = doc.createTextNode('Add to chart');
        this.addBtn.append(iconEl('play-add', doc), this.addBtnText);
        this.addBtn.addEventListener('click', () => this.addToChart());

        this.addCopyBtn = doc.createElement('button');
        this.addCopyBtn.type = 'button';
        this.addCopyBtn.className = 'vela-pe-btn vela-pe-add-copy-btn';
        this.addCopyBtn.title = 'Add as another copy on chart';
        this.addCopyBtn.setAttribute('aria-label', 'Add another copy on chart');
        this.addCopyBtn.hidden = true;
        this.addCopyBtn.append(iconEl('plus', doc));
        this.addCopyBtn.addEventListener('click', () => this.addToChart({ asNewInstance: true }));

        this.maxBtn = doc.createElement('button');
        this.maxBtn.type = 'button';
        this.maxBtn.className = 'vela-pe-btn';
        this.maxBtn.appendChild(iconEl('pane-expand', doc));
        this.maxBtn.addEventListener('click', () => this.toggleMaximize());

        this.closeBtn = doc.createElement('button');
        this.closeBtn.type = 'button';
        this.closeBtn.className = 'vela-pe-btn';
        this.closeBtn.appendChild(iconEl('close', doc));
        this.closeBtn.addEventListener('click', () => this.close());

        actions.append(this.openScriptsBtn, this.newScriptBtn, this.importBtn, this.saveBtn, this.saveAsBtn, this.exportBtn, this.addBtn, this.addCopyBtn, this.maxBtn, this.closeBtn);
        header.append(titleGroup, actions);

        // Inline Save As prompt bar
        this.saveAsBar = doc.createElement('div');
        this.saveAsBar.className = 'vela-pe-saveas';
        this.saveAsBar.hidden = true;
        const saveAsLabel = doc.createElement('span');
        saveAsLabel.className = 'vela-pe-saveas-label';
        saveAsLabel.textContent = 'Save as:';
        this.saveAsInput = doc.createElement('input');
        this.saveAsInput.type = 'text';
        this.saveAsInput.className = 'vela-pe-saveas-input';
        this.saveAsInput.placeholder = 'New script name…';
        this.saveAsInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.confirmSaveAs();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                this.closeSaveAs();
            }
        });
        const confirmSaveAsBtn = doc.createElement('button');
        confirmSaveAsBtn.type = 'button';
        confirmSaveAsBtn.className = 'vela-pe-btn vela-pe-btn-accent vela-pe-saveas-confirm';
        confirmSaveAsBtn.textContent = 'Save';
        confirmSaveAsBtn.addEventListener('click', () => this.confirmSaveAs());
        const cancelSaveAsBtn = doc.createElement('button');
        cancelSaveAsBtn.type = 'button';
        cancelSaveAsBtn.className = 'vela-pe-btn vela-pe-saveas-cancel';
        cancelSaveAsBtn.textContent = 'Cancel';
        cancelSaveAsBtn.addEventListener('click', () => this.closeSaveAs());
        this.saveAsBar.append(saveAsLabel, this.saveAsInput, confirmSaveAsBtn, cancelSaveAsBtn);

        // Code Editor Body (gutter + syntax-highlighted backdrop + transparent textarea)
        const body = doc.createElement('div');
        body.className = 'vela-pe-body';

        this.gutter = doc.createElement('div');
        this.gutter.className = 'vela-pe-gutter';

        const stage = doc.createElement('div');
        stage.className = 'vela-pe-stage';

        this.preEl = doc.createElement('pre');
        this.preEl.className = 'vela-pe-highlight';
        this.preEl.setAttribute('aria-hidden', 'true');
        this.highlightEl = doc.createElement('code');
        this.preEl.appendChild(this.highlightEl);

        this.textarea = doc.createElement('textarea');
        this.textarea.className = 'vela-pe-textarea';
        this.textarea.placeholder = 'Paste or write Pine Script code…';
        this.textarea.spellcheck = false;
        this.textarea.setAttribute('autocapitalize', 'off');
        this.textarea.setAttribute('autocomplete', 'off');
        this.textarea.addEventListener('input', () => {
            if (!this.activeSavedId && !this.nameManuallyEdited) {
                const extracted = extractPineTitle(this.textarea.value);
                if (extracted) this.nameInput.value = extracted;
            }
            this.syncEditor();
        });
        this.textarea.addEventListener('scroll', () => {
            this.gutter.scrollTop = this.textarea.scrollTop;
            this.preEl.scrollTop = this.textarea.scrollTop;
            this.preEl.scrollLeft = this.textarea.scrollLeft;
        });
        this.textarea.addEventListener('keydown', (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
                event.preventDefault();
                if (event.shiftKey) this.openSaveAs();
                else this.save();
                return;
            }
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                this.addToChart();
                return;
            }
            if (event.key !== 'Tab') return;
            event.preventDefault();
            const start = this.textarea.selectionStart;
            const end = this.textarea.selectionEnd;
            const value = this.textarea.value;
            this.textarea.value = `${value.slice(0, start)}    ${value.slice(end)}`;
            this.textarea.setSelectionRange(start + 4, end + 4);
            this.syncEditor();
        });

        stage.append(this.preEl, this.textarea);
        body.append(this.gutter, stage);
        body.addEventListener('dragover', (e) => {
            if (!e.dataTransfer || (!e.dataTransfer.types.includes('Files') && e.dataTransfer.files.length === 0)) return;
            e.preventDefault();
            body.dataset.dropFile = '1';
        });
        body.addEventListener('dragleave', () => {
            delete body.dataset.dropFile;
        });
        body.addEventListener('drop', (e) => {
            delete body.dataset.dropFile;
            const file = e.dataTransfer?.files?.[0];
            if (!file) return;
            e.preventDefault();
            void this.importTextFile(file);
        });

        // Footer / Console
        const footer = doc.createElement('div');
        footer.className = 'vela-pe-footer';

        this.statusEl = doc.createElement('div');
        this.statusEl.className = 'vela-pe-status';
        this.statusEl.dataset.status = 'success';
        this.statusEl.textContent = 'Ready (Cmd/Ctrl+Enter to run)';

        this.engineLabelEl = doc.createElement('div');
        this.engineLabelEl.className = 'vela-pe-engine-label';
        this.engineLabelEl.textContent = 'Pine Script v5/v6';

        footer.append(this.statusEl, this.engineLabelEl);

        this.el.append(header, this.saveAsBar, body, footer, this.fileInput);
        if (deps.mount !== false) deps.host.appendChild(this.el);

        // Default starter script (unsaved draft; pasting a script with indicator(...) adopts its title)
        this.loadScript('My Indicator', COMMUNITY_SCRIPTS[0]!.script);
    }

    /** Notify the editor when an indicator instance is removed from the active chart. */
    notifyIndicatorRemoved(id: string): void {
        if (this.boundHandleId === id) this.boundHandleId = null;
        for (const [savedId, handleId] of this.savedToHandle) {
            if (handleId === id) this.savedToHandle.delete(savedId);
        }
        this.syncToolbarState();
    }

    /** Record an external `script:run` confirmation unless preserving the error from a failed update rollback. */
    notifyScriptRun(title: string, plotCount: number): void {
        if (this.preservingError) return;
        this.setStatus('success', `Running "${title}" (${plotCount} ${plotCount === 1 ? 'plot' : 'plots'})`);
    }

    /** Re-verify bound indicator against the currently active chart cell. */
    syncChartBinding(): void {
        if (this.boundHandleId && this.deps.hasIndicator && !this.deps.hasIndicator(this.boundHandleId)) {
            this.boundHandleId = null;
        }
        if (!this.boundHandleId && this.activeSavedId) {
            const candidate = this.savedToHandle.get(this.activeSavedId) ?? null;
            if (candidate && (!this.deps.hasIndicator || this.deps.hasIndicator(candidate))) {
                this.boundHandleId = candidate;
            }
        }
        this.syncToolbarState();
    }

    private activeBoundHandleId(): string | null {
        if (!this.boundHandleId) return null;
        if (this.deps.hasIndicator && !this.deps.hasIndicator(this.boundHandleId)) {
            this.notifyIndicatorRemoved(this.boundHandleId);
            return null;
        }
        return this.boundHandleId;
    }

    private isDirty(): boolean {
        const script = this.textarea.value;
        const name = this.nameInput.value.trim() || 'My Script';
        if (this.activeSavedId && this.savedSnapshot) {
            return script !== this.savedSnapshot.script || name !== this.savedSnapshot.name;
        }
        return script.trim().length > 0 && (this.savedSnapshot === null || script !== this.savedSnapshot.script || name !== this.savedSnapshot.name);
    }

    private syncToolbarState(): void {
        const boundId = this.activeBoundHandleId();
        const dirty = this.isDirty();
        const empty = !this.textarea.value.trim();

        if (empty && !this.activeSavedId) {
            this.statePill.hidden = true;
            delete this.statePill.dataset.state;
        } else if (this.activeSavedId && !dirty) {
            this.statePill.hidden = false;
            this.statePill.dataset.state = 'saved';
            this.statePill.textContent = 'Saved';
        } else {
            this.statePill.hidden = false;
            this.statePill.dataset.state = 'dirty';
            this.statePill.textContent = this.activeSavedId ? 'Modified' : 'Unsaved';
        }

        if (dirty) this.saveBtn.dataset.dirty = '1';
        else delete this.saveBtn.dataset.dirty;
        this.saveBtnText.data = this.activeSavedId && !dirty ? 'Saved' : boundId ? 'Save & Update' : 'Save';
        this.saveBtn.title = boundId
            ? 'Save to My Scripts & update live chart indicator (Cmd/Ctrl+S)'
            : 'Save to My Scripts (Cmd/Ctrl+S)';

        this.addBtnText.data = boundId ? 'Update on chart' : 'Add to chart';
        this.addBtn.title = boundId
            ? 'Update live indicator on chart (Cmd/Ctrl+Enter)'
            : 'Add script to chart (Cmd/Ctrl+Enter)';
        this.addCopyBtn.hidden = !boundId;
    }

    /** Export the current Pine Script editor buffer as a downloadable `.txt` file. */
    exportScript(): { filename: string; content: string } | null {
        const source = this.textarea.value;
        if (!source.trim()) {
            this.setStatus('error', 'Enter a script before exporting.');
            return null;
        }
        const name = this.nameInput.value.trim() || extractPineTitle(source) || 'My Indicator';
        const filename = exportPineScriptFile(this.el.ownerDocument, name, source);
        this.setStatus('success', `Exported "${filename}"`);
        this.deps.onExport?.(filename, source);
        return { filename, content: source };
    }

    /** Import a `.txt` or `.pine` file containing Pine Script code into the editor. */
    async importTextFile(
        file: { name?: string; text?: () => Promise<string> },
    ): Promise<{ name: string; source: string } | null> {
        const rawName = file.name?.trim() || 'imported.txt';
        try {
            const text = await readTextFromFile(file);
            if (!text.trim()) {
                this.setStatus('error', `File "${rawName}" is empty.`);
                return null;
            }
            const baseName = rawName.replace(/\.(txt|pine)$/i, '').trim() || 'Imported Script';
            const resolvedName = extractPineTitle(text) ?? baseName;
            this.closeSaveAs();
            this.loadScript(resolvedName, text, false);
            this.setStatus('success', `Imported "${resolvedName}" from ${rawName}`);
            this.textarea.focus();
            return { name: resolvedName, source: text };
        } catch (err) {
            this.setStatus('error', `Import failed: ${err instanceof Error ? err.message : String(err)}`);
            return null;
        }
    }

    /** Open a blank Pine Script page for writing or pasting new code. */
    newScript(): void {
        this.activeSavedId = null;
        this.boundHandleId = null;
        this.savedSnapshot = null;
        this.nameManuallyEdited = false;
        this.refreshMyScriptsMenu();
        this.closeSaveAs();
        this.nameInput.value = 'Untitled Script';
        this.textarea.value = '';
        this.syncEditor();
        this.setStatus('idle', 'New blank Pine Script — paste or write code');
        this.textarea.focus();
    }

    save(): SavedScript | null {
        const script = this.textarea.value;
        if (!script.trim()) {
            this.setStatus('error', 'Enter a script before saving.');
            return null;
        }
        const extracted = !this.nameManuallyEdited ? extractPineTitle(script) : null;
        const name = (extracted ?? this.nameInput.value.trim()) || 'My Script';
        const isExisting = this.activeSavedId !== null;
        const saved = saveMyScript(
            {
                ...(this.activeSavedId ? { id: this.activeSavedId } : {}),
                name,
                script,
                language: 'pine',
            },
            { asNew: !isExisting },
        );
        this.activeSavedId = saved.id;
        this.savedSnapshot = { name: saved.name, script: saved.script };
        this.nameManuallyEdited = true;
        this.nameInput.value = saved.name;

        const boundId = this.activeBoundHandleId();
        if (boundId) this.savedToHandle.set(saved.id, boundId);
        const canPush = Boolean(boundId && this.deps.updateIndicator);

        this.refreshMyScriptsMenu();
        this.syncToolbarState();

        if (canPush && boundId) {
            this.setStatus('success', `Saved "${saved.name}" · Updating on chart…`);
            void this.pushUpdateToChart(boundId, saved.name, saved.script, true);
        } else {
            this.setStatus('success', `Saved "${saved.name}" to My Scripts`);
        }
        this.deps.onSave?.(saved, { updatedOnChart: canPush });
        return saved;
    }

    openSaveAs(): void {
        const current = this.nameInput.value.trim() || 'My Script';
        this.saveAsInput.value = this.activeSavedId ? `${current} copy` : current;
        this.saveAsBar.hidden = false;
        this.saveAsInput.focus();
        this.saveAsInput.select();
    }

    closeSaveAs(): void {
        this.saveAsBar.hidden = true;
    }

    confirmSaveAs(): SavedScript | null {
        const script = this.textarea.value;
        const name = this.saveAsInput.value.trim() || 'My Script';
        if (!script.trim()) {
            this.setStatus('error', 'Enter a script before saving.');
            this.closeSaveAs();
            return null;
        }
        const saved = saveMyScript(
            { name, script, language: 'pine' },
            { asNew: true },
        );
        this.activeSavedId = saved.id;
        this.boundHandleId = null;
        this.savedSnapshot = { name: saved.name, script: saved.script };
        this.nameManuallyEdited = true;
        this.refreshMyScriptsMenu();
        this.nameInput.value = saved.name;
        this.closeSaveAs();
        this.syncToolbarState();
        this.setStatus('success', `Saved "${saved.name}" to My Scripts`);
        this.deps.onSave?.(saved, { updatedOnChart: false });
        return saved;
    }

    /** Open a live Pine Script chart indicator inside the editor and bind it for in-place updates. */
    openChartIndicator(ind: { id: string; title: string; source: string; language?: string }): void {
        this.closeSaveAs();
        const savedScripts = listMyScripts().filter((s) => s.language === 'pine');
        let matched = savedScripts.find((s) => this.savedToHandle.get(s.id) === ind.id);
        if (!matched) {
            matched =
                savedScripts.find((s) => s.name === ind.title && s.script === ind.source) ??
                savedScripts.find((s) => s.script === ind.source);
        }
        this.activeSavedId = matched?.id ?? null;
        this.boundHandleId = ind.id;
        this.savedSnapshot = matched ? { name: matched.name, script: matched.script } : null;
        this.nameManuallyEdited = true;
        if (matched) this.savedToHandle.set(matched.id, ind.id);
        const displayName = matched?.name ?? ind.title;
        this.loadScript(displayName, ind.source, true);
        this.refreshMyScriptsMenu();
        this.setStatus('success', `Editing "${displayName}"`);
        this.textarea.focus();
    }

    /** Load a saved Pine script from My Scripts into the editor. */
    openSavedScript(id: string): SavedScript | null {
        const found = listMyScripts().find((s) => s.id === id && s.language === 'pine');
        if (!found) return null;
        this.closeSaveAs();
        this.activeSavedId = found.id;
        const knownHandle = this.savedToHandle.get(found.id) ?? null;
        this.boundHandleId = knownHandle && (!this.deps.hasIndicator || this.deps.hasIndicator(knownHandle)) ? knownHandle : null;
        this.savedSnapshot = { name: found.name, script: found.script };
        this.nameManuallyEdited = true;
        this.loadScript(found.name, found.script, true);
        this.refreshMyScriptsMenu();
        this.textarea.focus();
        return found;
    }

    private myScriptsItems(): MenuItemDescriptor[] {
        const saved = listMyScripts().filter((s) => s.language === 'pine');
        if (saved.length === 0) {
            return [{ id: '__empty__', label: 'No saved Pine scripts yet', disabled: true }];
        }
        return saved.map((s) => {
            const boundId = this.savedToHandle.get(s.id);
            const live = Boolean(boundId && (!this.deps.hasIndicator || this.deps.hasIndicator(boundId)));
            return {
                id: s.id,
                label: s.name,
                hint: live ? 'On chart' : 'Pine',
                checked: s.id === this.activeSavedId,
            };
        });
    }

    private ensureMyScriptsMenu(): DropdownMenu {
        if (this.myScriptsMenu) return this.myScriptsMenu;
        const menuHost = this.el.closest<HTMLElement>('.vela-ui') ?? this.deps.host.closest<HTMLElement>('.vela-ui') ?? this.deps.host;
        const menu = new DropdownMenu({
            trigger: this.openScriptsBtn,
            triggerId: 'vela-pe-my-scripts',
            host: menuHost,
            side: 'bottom',
            align: 'start',
            items: this.myScriptsItems(),
            onSelect: (id) => this.openSavedScript(id),
        });
        const contentId = menu.api.getContentProps().id;
        const listEl = contentId ? this.el.ownerDocument.getElementById(contentId) : null;
        if (listEl) listEl.dataset.velaPeMenu = '1';
        this.myScriptsMenu = menu;
        return menu;
    }

    private refreshMyScriptsMenu(): void {
        this.myScriptsMenu?.setItems(this.myScriptsItems());
    }

    setStatus(status: 'idle' | 'success' | 'error', message: string): void {
        this.preservingError = status === 'error';
        this.statusEl.className = 'vela-pe-status';
        this.statusEl.dataset.status = status;
        this.statusEl.textContent = message;
        this.statusEl.title = message;
    }

    loadScript(name: string, source: string, preserveBinding = false): void {
        if (!preserveBinding) {
            this.activeSavedId = null;
            this.boundHandleId = null;
            this.savedSnapshot = null;
            this.nameManuallyEdited = false;
        }
        this.nameInput.value = name;
        this.textarea.value = source;
        this.syncEditor();
        this.setStatus('success', `Loaded "${name}"`);
    }

    /** Return current script name, source, and status text in the editor. */
    getState(): { name: string; source: string; status: string } {
        return {
            name: this.nameInput.value.trim() || 'My Indicator',
            source: this.textarea.value,
            status: this.statusEl.textContent ?? '',
        };
    }

    /** Replace/type Pine Script directly into the editor while preserving chart binding when applicable. */
    setCode(
        source: string,
        opts: { name?: string; runOnChart?: boolean; focus?: boolean; statusLabel?: string } = {},
    ): void {
        this.closeSaveAs();
        this.textarea.value = source;
        if (opts.name) {
            this.nameInput.value = opts.name;
            this.nameManuallyEdited = true;
        } else if (!this.activeSavedId && !this.nameManuallyEdited) {
            const extracted = extractPineTitle(source);
            if (extracted) this.nameInput.value = extracted;
        }
        this.syncEditor();
        const activeName = this.nameInput.value.trim() || 'My Indicator';
        this.setStatus('success', opts.statusLabel ?? `Updated "${activeName}"`);
        if (opts.focus) this.textarea.focus();
        if (opts.runOnChart) this.addToChart();
    }

    private syncEditor(): void {
        this.updateGutter();
        this.highlightEl.innerHTML = highlightCode(this.textarea.value);
        this.syncToolbarState();
    }

    private updateGutter(): void {
        const lineCount = Math.max(1, this.textarea.value.split('\n').length);
        const digits = String(lineCount).length;
        this.gutter.style.minWidth = `${Math.max(42, digits * 9 + 18)}px`;
        const nums = Array.from({ length: lineCount }, (_, i) => String(i + 1)).join('\n');
        this.gutter.textContent = nums;
    }

    private async pushUpdateToChart(id: string, name: string, script: string, fromSave: boolean): Promise<void> {
        if (!this.deps.updateIndicator) return;
        const res = await this.deps.updateIndicator(id, { name, script, language: 'pine' });
        if (res.ok) {
            this.preservingError = false;
            this.setStatus('success', fromSave ? `Saved "${name}" & updated on chart` : `Updated "${name}" on chart`);
        } else {
            this.preservingError = true;
            const msgText = res.error?.message || 'Script failed to update on chart';
            this.setStatus('error', msgText);
        }
    }

    addToChart(opts: { asNewInstance?: boolean } = {}): void {
        const script = this.textarea.value;
        const extracted = !this.nameManuallyEdited ? extractPineTitle(script) : null;
        const name = (extracted ?? this.nameInput.value.trim()) || 'My Indicator';
        if (extracted && this.nameInput.value !== extracted) this.nameInput.value = extracted;

        try {
            if (!script.trim()) throw new Error('Enter a script before adding it to the chart.');
            const boundId = opts.asNewInstance ? null : this.activeBoundHandleId();
            if (boundId && this.deps.updateIndicator) {
                this.setStatus('success', `Updating "${name}" on chart…`);
                void this.pushUpdateToChart(boundId, name, script, false);
                return;
            }
            const added = this.deps.addIndicator({
                name,
                script,
                language: 'pine',
            });
            const bindId = (id: string | null | undefined): void => {
                if (!id) return;
                this.boundHandleId = id;
                if (this.activeSavedId) this.savedToHandle.set(this.activeSavedId, id);
                this.refreshMyScriptsMenu();
                this.syncToolbarState();
            };
            if (added && typeof added === 'object' && 'then' in added && typeof (added as Promise<unknown>).then === 'function') {
                void (added as Promise<unknown>).then((resolved) => {
                    const id = typeof resolved === 'string' ? resolved : resolved && typeof resolved === 'object' && 'id' in resolved ? String((resolved as { id: unknown }).id) : null;
                    bindId(id);
                });
            } else {
                const id = typeof added === 'string' ? added : added && typeof added === 'object' && 'id' in added ? String((added as { id: unknown }).id) : null;
                bindId(id);
            }
            this.setStatus('success', `Compiling "${name}" (PINE)…`);
        } catch (err) {
            this.setStatus('error', `Error: ${err instanceof Error ? err.message : String(err)}`);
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
        if (this.el.closest('.vela-ui')) this.ensureMyScriptsMenu();
        this.syncEditor();
        this.gutter.scrollTop = this.textarea.scrollTop;
    }

    close(): void {
        this.isVisible = false;
        this.el.hidden = true;
        this.closeSaveAs();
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
        this.offMyScripts();
        this.myScriptsMenu?.destroy();
        for (const t of this.tooltips) t.destroy();
        this.el.remove();
    }
}

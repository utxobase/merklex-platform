// Pine Script Editor as a contributed SIDE PANEL — opens on the right edge of
// the chart canvas, toggled from the sidebar toolbar. Binds to the active chart to
// surface real compilation/runtime errors, update live indicators in place, and
// confirm runs in the footer.
import { msg } from '../core/i18n/message';
import type { Vela } from '../Vela';
import { registerIcon } from '@luxalgo/vela-ui/icons';
import { injectChromeStyles } from '../ui/chromeStyles';
import { css } from '@luxalgo/vela-ui/css';
import { PineEditor } from './pine-editor';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type SidePanelHeader, type WidgetContext } from './contributions';

registerIcon('code', '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m5 4.5-3.5 3.5L5 11.5m6-7 3.5 3.5L11 11.5"/></svg>');

const STYLE_ID = 'vela-widget-pine-editor-panel';

const CSS_TEXT = css`@layer vela.chrome {

.vela-pe-panel-host .vela-pine-editor {
    height: 100% !important;
    border-top: none;
    z-index: auto;
}
.vela-pe-panel-host .vela-pine-editor[data-maximized='1'] {
    position: relative;
    inset: auto;
    height: 100% !important;
}
.vela-pe-panel-host { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
.vela-pe-panel-host .vela-pe-body { flex: 1; min-height: 0; }
.vela-pe-panel-host .vela-pe-textarea { min-height: 100%; }

}`;

const TEXT = {
    title: msg('widget.pineEditorPanel.title', 'Pine Editor'),
};

export const PINE_EDITOR_PANEL_TITLE = TEXT.title;

export interface PineChartIndicatorPayload {
    id: string;
    title: string;
    source: string;
    language?: string;
}

export interface PineEditorBridgeSnapshot {
    name: string;
    source: string;
    status: string;
}

const mountedPanelEditors = new WeakMap<HTMLElement, PineEditor>();
const pendingPanelIndicators = new WeakMap<HTMLElement, PineChartIndicatorPayload>();

/** Read the current Pine Script name, source, and status from the shell's Pine Editor panel. */
export function readPineEditor(host: HTMLElement): PineEditorBridgeSnapshot | null {
    const editor = mountedPanelEditors.get(host);
    if (editor) return editor.getState();
    const pending = pendingPanelIndicators.get(host);
    if (pending) return { name: pending.title, source: pending.source, status: 'Pending' };
    return null;
}

/** Write/type Pine Script directly into the shell's Pine Editor panel and optionally run it on chart. */
export function writePineEditor(
    host: HTMLElement,
    source: string,
    opts: { name?: string; runOnChart?: boolean; focus?: boolean; statusLabel?: string } = {},
): boolean {
    const editor = mountedPanelEditors.get(host);
    if (editor) {
        editor.setCode(source, opts);
        return true;
    }
    pendingPanelIndicators.set(host, {
        id: 'gemini-draft',
        title: opts.name || 'Gemini Pine Script',
        source,
        language: 'pine',
    });
    return true;
}

/** Open a chart's Pine script inside the mounted right-sidebar Pine Editor panel (or queue until mounted). */
export function openIndicatorInPinePanel(host: HTMLElement, indicator: PineChartIndicatorPayload): boolean {
    const editor = mountedPanelEditors.get(host);
    if (editor) {
        editor.openChartIndicator(indicator);
        return true;
    }
    pendingPanelIndicators.set(host, indicator);
    return false;
}

/** Register the Pine Editor as a contributed side panel. */
export function registerPineEditorPanel(): () => void {
    const desc: SidePanelDescriptor = {
        id: 'pineEditor',
        title: TEXT.title,
        icon: 'code',
        order: 30,
        width: 440,
        resizable: true,
        minWidth: 320,
        maxWidth: 760,
        overlay: true,
        maximizable: true,
        header: 'none',
        mount(ctx: WidgetContext, body: HTMLElement, header: SidePanelHeader): SidePanelHandle {
            const doc = body.ownerDocument;
            injectChromeStyles(STYLE_ID, CSS_TEXT, doc);
            body.style.padding = '0';
            body.style.overflow = 'hidden';
            body.classList.add('vela-pe-panel-host');

            let offError: (() => void) | null = null;
            let offRun: (() => void) | null = null;
            let offRemoved: (() => void) | null = null;
            const unbind = (): void => {
                offError?.();
                offError = null;
                offRun?.();
                offRun = null;
                offRemoved?.();
                offRemoved = null;
            };

            const editor = new PineEditor({
                host: body,
                i18n: ctx.i18n,
                mount: true,
                addIndicator: (entry) => ctx.addIndicator(entry),
                updateIndicator: ctx.updateIndicator ? (id, entry) => ctx.updateIndicator!(id, entry) : undefined,
                hasIndicator: ctx.hasIndicator ? (id) => ctx.hasIndicator!(id) : undefined,
                onSave: (saved, opts) => ctx.toast(opts?.updatedOnChart ? `Saved "${saved.name}" & updated on chart` : `Saved "${saved.name}" to My Scripts`, 'success'),
                onExport: (filename) => ctx.toast(`Exported "${filename}"`, 'success'),
                onMaximize: (maximized) => header.setMaximized(maximized),
                onClose: () => header.close(),
            });
            mountedPanelEditors.set(ctx.host, editor);
            editor.open();
            const queued = pendingPanelIndicators.get(ctx.host);
            if (queued) {
                pendingPanelIndicators.delete(ctx.host);
                editor.openChartIndicator(queued);
            }

            return {
                onChart(chart: Vela) {
                    unbind();
                    editor.syncChartBinding();
                    offError = chart.on('indicator:error', ({ error }) => {
                        const message = error.message || String(error);
                        editor.setStatus('error', message);
                        ctx.toast(message, 'error');
                    });
                    offRun = chart.on('script:run', (run) => {
                        editor.notifyScriptRun(run.title, run.series.length);
                    });
                    offRemoved = chart.on('indicator:removed', ({ id }) => {
                        editor.notifyIndicatorRemoved(id);
                    });
                },
                onOpen() {
                    editor.open();
                    const queuedOnOpen = pendingPanelIndicators.get(ctx.host);
                    if (queuedOnOpen) {
                        pendingPanelIndicators.delete(ctx.host);
                        editor.openChartIndicator(queuedOnOpen);
                    }
                },
                destroy() {
                    unbind();
                    if (mountedPanelEditors.get(ctx.host) === editor) mountedPanelEditors.delete(ctx.host);
                    pendingPanelIndicators.delete(ctx.host);
                    editor.destroy();
                },
            };
        },
    };
    return registerSidePanel(desc);
}

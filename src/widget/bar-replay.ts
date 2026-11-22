// Bar replay toolbar (TradingView-style) — a floating, draggable toolbar providing
// interactive controls over `WorkspaceReplay`: jump to bar (interactive click on chart with
// visual cut-line guideline), timeline scrubbing slider, date selection, play/pause, step forward & back,
// adjustable playback speed, progress indicator, and exit.
import type { Vela } from '../Vela';
import type { WorkspaceReplay } from '../workspace/WorkspaceReplay';
import type { Translator } from '../core/i18n/types';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import { iconEl, registerIcon } from '@luxalgo/vela-ui/icons';
import { DropdownMenu, type MenuItemDescriptor } from '@luxalgo/vela-ui/dropdown-menu';
import { Tooltip } from '@luxalgo/vela-ui/tooltip';
import { injectChromeStyles } from '../ui/chromeStyles';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';

// Register Bar Replay specific SVG icons
registerIcon('replay-play', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M4.5 3v10l8-5z"/></svg>');
registerIcon('replay-pause', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><rect x="3.5" y="3" width="3" height="10" rx="0.5"/><rect x="9.5" y="3" width="3" height="10" rx="0.5"/></svg>');
registerIcon('replay-step', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M3.5 3.5v9l6.5-4.5z"/><rect x="11" y="3.5" width="1.5" height="9" rx="0.5"/></svg>');
registerIcon('replay-step-back', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><rect x="3.5" y="3.5" width="1.5" height="9" rx="0.5"/><path d="M12.5 3.5v9l-6.5-4.5z"/></svg>');
registerIcon('replay-jump', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2.5 8h7.5m-3-3 3 3-3 3M13 2.5v11"/></svg>');
registerIcon('replay-grip', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><circle cx="6" cy="4" r="1.2"/><circle cx="10" cy="4" r="1.2"/><circle cx="6" cy="8" r="1.2"/><circle cx="10" cy="8" r="1.2"/><circle cx="6" cy="12" r="1.2"/><circle cx="10" cy="12" r="1.2"/></svg>');

const STYLE_ID = 'vela-widget-bar-replay';
const CSS = css`@layer vela.chrome {

.vela-bar-replay-toolbar {
    position: absolute;
    bottom: 50px;
    inset-inline-start: 50%;
    transform: translateX(-50%);
    z-index: 25;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 40px;
    padding: 0 10px;
    border-radius: ${t.radius.md};
    background: ${t.surface};
    border: 1px solid ${t.border.strong};
    box-shadow: ${t.shadow.dialog};
    color: ${t.fg};
    font-size: 13px;
    user-select: none;
    pointer-events: auto;
}
.vela-bar-replay-toolbar[hidden] {
    display: none !important;
}
.vela-bar-replay-handle {
    cursor: grab;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 2px;
    color: ${t.fg.muted};
}
.vela-bar-replay-handle:active {
    cursor: grabbing;
}
.vela-bar-replay-title {
    font-weight: 600;
    font-size: 12px;
    color: ${t.fg.bright};
    margin-inline-end: 2px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
.vela-bar-replay-live-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: ${t.accent};
    display: inline-block;
    transition: background 0.15s, box-shadow 0.15s;
}
.vela-bar-replay-live-dot.is-playing {
    background: ${t.up};
    box-shadow: 0 0 6px ${t.up};
}
.vela-bar-replay-live-dot.is-picking {
    background: ${t.accent};
    box-shadow: 0 0 6px ${t.accent};
}
.vela-bar-replay-btn {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 28px;
    padding: 0 8px;
    border-radius: ${t.radius.sm};
    cursor: pointer;
    color: ${t.fg};
    font-size: 12px;
    font-weight: 500;
}
.vela-bar-replay-btn:hover {
    background: ${t.hover};
    color: ${t.fg.bright};
}
.vela-bar-replay-btn[data-active='1'] {
    background: ${t.accent};
    color: ${t.fg.onFill};
}
.vela-bar-replay-btn:disabled {
    opacity: 0.4;
    cursor: default;
}
.vela-bar-replay-btn .vela-icon {
    font-size: 14px;
    width: 14px;
    height: 14px;
}
.vela-bar-replay-speed {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 28px;
    padding: 0 7px;
    border-radius: ${t.radius.sm};
    cursor: pointer;
    color: ${t.fg.muted};
    font-size: 12px;
    font-weight: 600;
}
.vela-bar-replay-speed:hover {
    background: ${t.hover};
    color: ${t.fg.bright};
}
.vela-bar-replay-info {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    font-size: 11px;
    color: ${t.fg.muted};
    font-variant-numeric: tabular-nums;
    border-inline-start: 1px solid ${t.border};
    border-inline-end: 1px solid ${t.border};
}
.vela-bar-replay-time {
    color: ${t.fg.bright};
    font-weight: 500;
}
.vela-bar-replay-slider {
    width: 90px;
    height: 4px;
    accent-color: ${t.accent};
    cursor: pointer;
}
.vela-bar-replay-close {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: ${t.radius.sm};
    cursor: pointer;
    color: ${t.fg.muted};
    margin-inline-start: 2px;
}
.vela-bar-replay-close:hover {
    background: ${t.hover};
    color: ${t.fg.bright};
}
.vela-bar-replay-date-picker {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 4px;
    border-radius: ${t.radius.sm};
    background: transparent;
    color: ${t.fg.bright};
    font-size: 11px;
    cursor: pointer;
}
.vela-bar-replay-date-picker::-webkit-calendar-picker-indicator {
    filter: invert(0.8);
    cursor: pointer;
}
.vela-bar-replay-cutline {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    border-inline-start: 2px dashed ${t.accent};
    pointer-events: none;
    z-index: 50;
    display: none;
}
.vela-bar-replay-cutbadge {
    position: absolute;
    top: 14px;
    inset-inline-start: 6px;
    background: ${t.accent};
    color: ${t.fg.onFill};
    padding: 3px 8px;
    border-radius: ${t.radius.sm};
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: ${t.shadow.dialog};
    pointer-events: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
}

}`;

const SPEED_OPTIONS = [
    { label: '0.1s', ms: 100 },
    { label: '0.2s', ms: 200 },
    { label: '0.5s', ms: 500 },
    { label: '1s', ms: 1000 },
    { label: '2s', ms: 2000 },
    { label: '3s', ms: 3000 },
    { label: '5s', ms: 5000 },
] as const;

export interface BarReplayBarDeps {
    replay: WorkspaceReplay;
    cells: () => ReadonlyArray<{ id: string; chart: Vela; host?: HTMLElement }>;
    i18n?: Translator | null;
}

const TEXT = {
    replay: msg('widget.barReplay.title', 'Bar Replay'),
    jump: msg('widget.barReplay.jump', 'Jump to bar (click on chart)'),
    play: msg('widget.barReplay.play', 'Play'),
    pause: msg('widget.barReplay.pause', 'Pause'),
    step: msg('widget.barReplay.step', 'Step forward (1 bar)'),
    stepBack: msg('widget.barReplay.stepBack', 'Step backward (1 bar)'),
    speed: msg('widget.barReplay.speed', 'Replay speed'),
    exit: msg('widget.barReplay.exit', 'Exit replay mode'),
};

export class BarReplayBar {
    readonly el: HTMLElement;
    private readonly dotEl: HTMLElement;
    private readonly jumpBtn: HTMLButtonElement;
    private readonly playBtn: HTMLButtonElement;
    private readonly stepBtn: HTMLButtonElement;
    private readonly stepBackBtn: HTMLButtonElement;
    private readonly slider: HTMLInputElement;
    private readonly speedBtn: HTMLButtonElement;
    private readonly speedMenu: DropdownMenu;
    private readonly infoEl: HTMLElement;
    private readonly timeEl: HTMLElement;
    private readonly remainingEl: HTMLElement;
    private readonly dateInput: HTMLInputElement;
    private readonly closeBtn: HTMLButtonElement;
    private readonly tooltips: Tooltip[] = [];
    private readonly unsubReplay: Array<() => void> = [];
    private pickCleanups: Array<() => void> = [];
    private picking = false;
    private currentSpeedMs = 1000;
    private isVisible = false;
    private scrubTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(
        private readonly host: HTMLElement,
        private readonly deps: BarReplayBarDeps,
        private readonly onActiveChange?: (active: boolean) => void,
    ) {
        const doc = host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS, doc);

        this.el = doc.createElement('div');
        this.el.className = 'vela-bar-replay-toolbar';
        this.el.hidden = true;

        // Drag handle
        const handle = doc.createElement('span');
        handle.className = 'vela-bar-replay-handle';
        handle.appendChild(iconEl('replay-grip', doc));
        this.setupDrag(handle);

        // Title with live dot
        const title = doc.createElement('span');
        title.className = 'vela-bar-replay-title';
        this.dotEl = doc.createElement('span');
        this.dotEl.className = 'vela-bar-replay-live-dot';
        title.append(this.dotEl, iconEl('replay', doc), doc.createTextNode(textOf(deps.i18n, TEXT.replay)));

        // Jump to bar button (TradingView cut tool)
        this.jumpBtn = doc.createElement('button');
        this.jumpBtn.className = 'vela-bar-replay-btn';
        this.jumpBtn.append(iconEl('replay-jump', doc), doc.createTextNode('Jump'));
        this.jumpBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.jump));
        this.jumpBtn.addEventListener('click', () => this.togglePick());
        this.tooltips.push(new Tooltip(this.jumpBtn, { content: textOf(deps.i18n, TEXT.jump), triggerId: 'vela-replay-jump', host }));

        // Step back button
        this.stepBackBtn = doc.createElement('button');
        this.stepBackBtn.className = 'vela-bar-replay-btn';
        this.stepBackBtn.appendChild(iconEl('replay-step-back', doc));
        this.stepBackBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.stepBack));
        this.stepBackBtn.addEventListener('click', () => this.stepBack());
        this.tooltips.push(new Tooltip(this.stepBackBtn, { content: textOf(deps.i18n, TEXT.stepBack), triggerId: 'vela-replay-step-back', host }));

        // Play/Pause button
        this.playBtn = doc.createElement('button');
        this.playBtn.className = 'vela-bar-replay-btn';
        this.playBtn.appendChild(iconEl('replay-play', doc));
        this.playBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.play));
        this.playBtn.addEventListener('click', () => this.togglePlay());
        this.tooltips.push(new Tooltip(this.playBtn, { content: textOf(deps.i18n, TEXT.play), triggerId: 'vela-replay-play', host }));

        // Step forward button
        this.stepBtn = doc.createElement('button');
        this.stepBtn.className = 'vela-bar-replay-btn';
        this.stepBtn.appendChild(iconEl('replay-step', doc));
        this.stepBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.step));
        this.stepBtn.addEventListener('click', () => {
            this.deps.replay.step();
            this.syncState();
        });
        this.tooltips.push(new Tooltip(this.stepBtn, { content: textOf(deps.i18n, TEXT.step), triggerId: 'vela-replay-step', host }));

        // Speed button & dropdown
        this.speedBtn = doc.createElement('button');
        this.speedBtn.className = 'vela-bar-replay-speed';
        this.speedBtn.textContent = '1s';
        this.speedBtn.appendChild(iconEl('chevron-down', doc));
        this.speedBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.speed));
        this.tooltips.push(new Tooltip(this.speedBtn, { content: textOf(deps.i18n, TEXT.speed), triggerId: 'vela-replay-speed', host }));

        this.speedMenu = new DropdownMenu({
            trigger: this.speedBtn,
            triggerId: 'vela-replay-speed',
            host,
            side: 'top',
            align: 'center',
            items: this.speedItems(),
            onSelect: (id) => {
                const opt = SPEED_OPTIONS.find((s) => s.label === id);
                if (opt) {
                    this.setSpeed(opt.ms, opt.label);
                }
            },
        });

        // Timeline scrubbing slider
        this.slider = doc.createElement('input');
        this.slider.type = 'range';
        this.slider.className = 'vela-bar-replay-slider';
        this.slider.min = '0';
        this.slider.max = '100';
        this.slider.value = '50';
        this.slider.addEventListener('input', () => {
            const bounds = this.deps.replay.bounds;
            if (bounds && bounds.last > bounds.first) {
                const pct = Number(this.slider.value) / 100;
                const target = bounds.first + (bounds.last - bounds.first) * pct;
                const d = new Date(target);
                this.timeEl.textContent = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                if (this.scrubTimer) clearTimeout(this.scrubTimer);
                this.scrubTimer = setTimeout(() => {
                    void this.deps.replay.start({ from: target });
                }, 80);
            }
        });
        this.slider.addEventListener('change', () => {
            if (this.scrubTimer) {
                clearTimeout(this.scrubTimer);
                this.scrubTimer = null;
            }
            const bounds = this.deps.replay.bounds;
            if (bounds && bounds.last > bounds.first) {
                const pct = Number(this.slider.value) / 100;
                const target = bounds.first + (bounds.last - bounds.first) * pct;
                void this.deps.replay.start({ from: target });
            }
        });

        // Date Picker input
        this.dateInput = doc.createElement('input');
        this.dateInput.type = 'date';
        this.dateInput.className = 'vela-bar-replay-date-picker';
        this.dateInput.addEventListener('change', () => {
            if (this.dateInput.value) {
                const ms = new Date(this.dateInput.value).getTime();
                if (Number.isFinite(ms)) {
                    void this.deps.replay.start({ from: ms });
                }
            }
        });

        // Info container (time + remaining count)
        this.infoEl = doc.createElement('span');
        this.infoEl.className = 'vela-bar-replay-info';
        this.timeEl = doc.createElement('span');
        this.timeEl.className = 'vela-bar-replay-time';
        this.remainingEl = doc.createElement('span');
        this.infoEl.append(this.timeEl, this.remainingEl, this.slider, this.dateInput);

        // Close / Exit button
        this.closeBtn = doc.createElement('button');
        this.closeBtn.className = 'vela-bar-replay-close';
        this.closeBtn.appendChild(iconEl('close', doc));
        this.closeBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.exit));
        this.closeBtn.addEventListener('click', () => this.close());
        this.tooltips.push(new Tooltip(this.closeBtn, { content: textOf(deps.i18n, TEXT.exit), triggerId: 'vela-replay-exit', host }));

        this.el.append(
            handle,
            title,
            this.jumpBtn,
            this.stepBackBtn,
            this.playBtn,
            this.stepBtn,
            this.speedBtn,
            this.infoEl,
            this.closeBtn,
        );
        host.appendChild(this.el);

        // Keyboard hotkeys
        const onGlobalKey = (e: KeyboardEvent): void => {
            if (!this.isVisible) return;
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

            if (e.code === 'Space') {
                e.preventDefault();
                this.togglePlay();
            } else if (e.code === 'ArrowRight') {
                e.preventDefault();
                this.deps.replay.step();
                this.syncState();
            } else if (e.code === 'ArrowLeft') {
                e.preventDefault();
                this.stepBack();
            } else if (e.code === 'Escape' && this.picking) {
                this.exitPick();
            }
        };
        doc.addEventListener('keydown', onGlobalKey);
        this.unsubReplay.push(() => doc.removeEventListener('keydown', onGlobalKey));

        // Subscribe to replay events
        this.unsubReplay.push(
            this.deps.replay.on('replay:start', () => this.syncState()),
            this.deps.replay.on('replay:step', () => this.syncState()),
            this.deps.replay.on('replay:play', () => this.syncState()),
            this.deps.replay.on('replay:pause', () => this.syncState()),
            this.deps.replay.on('replay:end', () => this.syncState()),
        );

        this.syncState();
    }

    private speedItems(): MenuItemDescriptor[] {
        return SPEED_OPTIONS.map((opt) => ({
            id: opt.label,
            label: `${opt.label} per bar`,
            checked: opt.ms === this.currentSpeedMs,
        }));
    }

    private setSpeed(ms: number, label: string): void {
        this.currentSpeedMs = ms;
        this.speedBtn.firstChild!.textContent = label;
        this.speedMenu.setItems(this.speedItems());
        if (this.deps.replay.state.playing) {
            this.deps.replay.play(ms);
        }
    }

    private togglePlay(): void {
        if (this.deps.replay.state.playing) {
            this.deps.replay.pause();
        } else {
            this.deps.replay.play(this.currentSpeedMs);
        }
        this.syncState();
    }

    private stepBack(): void {
        this.deps.replay.stepBack();
        this.syncState();
    }

    togglePick(): void {
        if (this.picking) {
            this.exitPick();
        } else {
            this.enterPick();
        }
    }

    private enterPick(): void {
        this.exitPick();
        this.picking = true;
        this.jumpBtn.dataset.active = '1';
        this.dotEl.classList.add('is-picking');

        const onKeyDown = (e: KeyboardEvent): void => {
            if (e.key === 'Escape') this.exitPick();
        };
        this.host.ownerDocument.addEventListener('keydown', onKeyDown);
        this.pickCleanups.push(() => this.host.ownerDocument.removeEventListener('keydown', onKeyDown));

        for (const cell of this.deps.cells()) {
            const container = cell.host ?? this.host;
            const cutLine = this.host.ownerDocument.createElement('div');
            cutLine.className = 'vela-bar-replay-cutline';
            const badge = this.host.ownerDocument.createElement('span');
            badge.className = 'vela-bar-replay-cutbadge';
            badge.textContent = '✂ Jump to this bar';
            cutLine.appendChild(badge);
            container.appendChild(cutLine);

            const onPointerMove = (e: PointerEvent): void => {
                const rect = container.getBoundingClientRect();
                const x = e.clientX - rect.left;
                cutLine.style.display = 'block';
                cutLine.style.insetInlineStart = `${x}px`;
            };

            const onPointerLeave = (): void => {
                cutLine.style.display = 'none';
            };

            container.addEventListener('pointermove', onPointerMove);
            container.addEventListener('pointerleave', onPointerLeave);
            this.pickCleanups.push(() => {
                container.removeEventListener('pointermove', onPointerMove);
                container.removeEventListener('pointerleave', onPointerLeave);
                cutLine.remove();
            });

            const uncross = cell.chart.renderer.onCrosshairMove?.((e) => {
                if (e.time != null) {
                    const d = new Date(e.time);
                    const timeStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    badge.textContent = `✂ Jump: ${timeStr}`;
                }
            });
            if (uncross) this.pickCleanups.push(uncross);

            const unclick = cell.chart.renderer.onClick(async (e) => {
                if (e.time != null) {
                    this.exitPick();
                    await this.deps.replay.start({ from: e.time, cell: cell.id });
                    this.syncState();
                }
            });
            this.pickCleanups.push(unclick);
        }
    }

    private exitPick(): void {
        this.picking = false;
        delete this.jumpBtn.dataset.active;
        this.dotEl.classList.remove('is-picking');
        for (const off of this.pickCleanups) off();
        this.pickCleanups = [];
    }

    syncState(): void {
        const state = this.deps.replay.state;
        const doc = this.el.ownerDocument;

        // Play/Pause icon & tip
        this.playBtn.replaceChildren(iconEl(state.playing ? 'replay-pause' : 'replay-play', doc));
        const tipText = textOf(this.deps.i18n, state.playing ? TEXT.pause : TEXT.play);
        this.playBtn.setAttribute('aria-label', tipText);
        this.dotEl.classList.toggle('is-playing', state.playing);

        // Status line: cursor time & remaining & slider
        if (state.cursorTime != null) {
            const d = new Date(state.cursorTime);
            const timeStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            this.timeEl.textContent = timeStr;
            this.remainingEl.textContent = `(${state.remaining} left)`;
            this.dateInput.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

            const bounds = this.deps.replay.bounds;
            if (bounds && bounds.last > bounds.first) {
                const pct = Math.round(((state.cursorTime - bounds.first) / (bounds.last - bounds.first)) * 100);
                this.slider.value = String(Math.max(0, Math.min(100, pct)));
            }
        } else {
            this.timeEl.textContent = this.picking ? 'Click on a bar to start replay' : 'Select starting bar';
            this.remainingEl.textContent = '';
        }

        // If replay stopped externally, sync active status
        if (!state.active && this.isVisible && !this.picking) {
            this.onActiveChange?.(false);
        }
    }

    async open(): Promise<void> {
        this.isVisible = true;
        this.el.hidden = false;
        this.onActiveChange?.(true);

        const state = this.deps.replay.state;
        if (!state.active) {
            const bounds = this.deps.replay.bounds;
            if (bounds && bounds.last > bounds.first) {
                const span = bounds.last - bounds.first;
                const rewind = Math.min(span * 0.3, 60 * 3600_000);
                const from = Math.max(bounds.first, bounds.last - rewind);
                await this.deps.replay.start({ from });
            } else {
                this.enterPick();
            }
        }
        this.syncState();
    }

    close(): void {
        this.exitPick();
        if (this.deps.replay.state.active) {
            this.deps.replay.stop();
        }
        this.isVisible = false;
        this.el.hidden = true;
        this.onActiveChange?.(false);
    }

    toggle(): void {
        if (this.isVisible) {
            this.close();
        } else {
            void this.open();
        }
    }

    private setupDrag(handle: HTMLElement): void {
        let dragging = false;
        let startX = 0;
        let startY = 0;
        let initialX = 0;
        let initialY = 0;

        const onPointerDown = (e: PointerEvent): void => {
            if (e.button !== 0) return;
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            const rect = this.el.getBoundingClientRect();
            const hostRect = this.host.getBoundingClientRect();
            initialX = rect.left - hostRect.left;
            initialY = rect.top - hostRect.top;
            handle.setPointerCapture(e.pointerId);
            e.preventDefault();
        };

        const onPointerMove = (e: PointerEvent): void => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            this.el.style.insetInlineStart = `${initialX + dx}px`;
            this.el.style.top = `${initialY + dy}px`;
            this.el.style.bottom = 'auto';
            this.el.style.transform = 'none';
        };

        const onPointerUp = (e: PointerEvent): void => {
            if (!dragging) return;
            dragging = false;
            try {
                handle.releasePointerCapture(e.pointerId);
            } catch {
                // safe ignore
            }
        };

        handle.addEventListener('pointerdown', onPointerDown);
        handle.addEventListener('pointermove', onPointerMove);
        handle.addEventListener('pointerup', onPointerUp);
        handle.addEventListener('pointercancel', onPointerUp);
    }

    destroy(): void {
        this.exitPick();
        if (this.scrubTimer) clearTimeout(this.scrubTimer);
        for (const off of this.unsubReplay) off();
        for (const t of this.tooltips) t.destroy();
        this.speedMenu.destroy();
        this.el.remove();
    }
}

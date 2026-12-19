// Bar replay toolbar — fixed above the bottom bar with a minimalist control strip,
// floating "Select starting point" menu (Bar / Date... / First available date / Random bar),
// full monthly "Select date" calendar + time modal, speed multiplier selector, active
// timeframe badge, play/pause, step forward/backward, and chart cut-line bar picker.
import type { Vela } from '../Vela';
import type { WorkspaceReplay } from '../workspace/WorkspaceReplay';
import type { Translator } from '../core/i18n/types';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import { timeframeLabel } from './timeframe';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { DropdownMenu, type MenuItemDescriptor } from '@luxalgo/vela-ui/dropdown-menu';
import { Tooltip } from '@luxalgo/vela-ui/tooltip';
import { injectChromeStyles } from '../ui/chromeStyles';
import { mountMedusaLoadingContent } from '../renderers/native/chrome/MedusaStartupOverlay';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';

function registerReplayIcons(): void {
    registerIcon('replay-play', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 3.2v9.6L12.5 8z"/></svg>');
    registerIcon('replay-pause', '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><rect x="3.5" y="3" width="3" height="10" rx="0.6"/><rect x="9.5" y="3" width="3" height="10" rx="0.6"/></svg>');
    registerIcon('replay-step', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3.5 3.5v9L10 8z"/><path d="M12.2 3.2v9.6" stroke-linecap="round"/></svg>');
    registerIcon('replay-step-back', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3.8 3.2v9.6" stroke-linecap="round"/><path d="M12.5 3.5v9L6 8z"/></svg>');
    registerIcon('replay-forward-end', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2.5 3.5v9L8.5 8z"/><path d="M11 3.2v9.6M13.5 3.2v9.6" stroke-linecap="round"/></svg>');
    registerIcon('replay-jump', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2.5v11"/><path d="M13 8H6M9 5 6 8l3 3"/></svg>');
    registerIcon('replay-select-date', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="12" height="10.5" rx="1.6"/><path d="M5 1.8v2.2M11 1.8v2.2M2 6h12"/><path d="M10.8 9.8H5.5M7.5 7.8 5.5 9.8l2 2"/></svg>');
    registerIcon('replay-flag', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 2.5v11"/><path d="M3.5 3.2h8.2l-1.6 2.6 1.6 2.6H3.5"/></svg>');
    registerIcon('replay-random', '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/><circle cx="5.8" cy="5.8" r="0.8" fill="currentColor" stroke="none"/><circle cx="10.2" cy="5.8" r="0.8" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="0.8" fill="currentColor" stroke="none"/><circle cx="5.8" cy="10.2" r="0.8" fill="currentColor" stroke="none"/><circle cx="10.2" cy="10.2" r="0.8" fill="currentColor" stroke="none"/></svg>');
    if (!iconMarkup('replay-clock')) {
        registerIcon('replay-clock', svg16('<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2.2 1.4"/>'));
    }
}

registerReplayIcons();

const STYLE_ID = 'vela-widget-bar-replay';

const CSS = css`@layer vela.chrome {

.vela-bar-replay-toolbar {
    position: relative;
    z-index: ${t.z.dialog};
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 6px;
    height: 44px;
    padding: 0 12px;
    background: ${t.bg};
    border-top: 1px solid ${t.border};
    border-bottom: 1px solid ${t.border};
    user-select: none;
    white-space: nowrap;
}
.vela-bar-replay-toolbar[hidden] { display: none; }
.vela-br-center {
    grid-column: 2;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
.vela-br-split {
    position: relative;
    display: inline-flex;
    align-items: center;
    height: 30px;
    border-radius: ${t.radius.md};
    background: transparent;
}
.vela-br-select-btn {
    padding: 0 10px 0 8px;
    border-start-end-radius: 0;
    border-end-end-radius: 0;
    color: ${t.fg.bright};
}
.vela-br-caret-btn {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 30px;
    border-start-end-radius: ${t.radius.md};
    border-end-end-radius: ${t.radius.md};
    background: ${t.surface.elev};
    color: ${t.fg.bright};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease};
}
.vela-br-caret-btn:hover { background: ${t.hover.strong}; }
.vela-br-div {
    width: 1px;
    height: 20px;
    background: ${t.border};
    margin: 0 4px;
    flex: none;
}
.vela-bar-replay-btn {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 30px;
    min-width: 30px;
    padding: 0 6px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg};
    font-size: 13px;
    font-weight: 500;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-bar-replay-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-bar-replay-btn[data-active='1'] { background: ${t.accent}; color: ${t.fg.onFill}; }
.vela-bar-replay-btn:not(:disabled):active { transform: scale(0.95); }
.vela-bar-replay-btn .vela-icon, .vela-bar-replay-btn svg { width: 16px; height: 16px; pointer-events: none; }
.vela-bar-replay-speed {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    padding: 0 8px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.bright};
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    transition: background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-bar-replay-speed:hover { background: ${t.hover}; }
.vela-bar-replay-speed:active { transform: scale(0.95); }
.vela-br-tf {
    display: inline-flex;
    align-items: center;
    height: 28px;
    padding: 0 6px;
    font-size: 13px;
    font-weight: 500;
    color: ${t.fg.bright};
}
.vela-br-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${t.down};
    margin-inline-end: 2px;
    flex: none;
}
.vela-br-dot[data-state='playing'] { background: ${t.up}; }
.vela-br-dot[data-state='picking'] { background: ${t.accent}; box-shadow: ${t.shadow.dialog}; }
.vela-br-info {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px;
    font-size: 11.5px;
    color: ${t.fg.muted};
    font-variant-numeric: tabular-nums;
}
.vela-br-time {
    color: ${t.fg};
    font-weight: 500;
}
.vela-bar-replay-slider {
    width: 110px;
    height: 4px;
    accent-color: ${t.accent};
    cursor: pointer;
}
.vela-bar-replay-close {
    all: unset;
    box-sizing: border-box;
    grid-column: 3;
    justify-self: end;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: ${t.radius.md};
    cursor: pointer;
    color: ${t.fg.muted};
}
.vela-bar-replay-close:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-bar-replay-close svg { width: 16px; height: 16px; }

/* Select starting point floating popover menu */
.vela-br-start-menu {
    position: absolute;
    bottom: calc(100% + 8px);
    inset-inline-start: 0;
    z-index: ${t.z.menu};
    min-width: 224px;
    padding: 8px;
    border-radius: ${t.radius.lg};
    background: ${t.surface.overlay};
    border: 1px solid ${t.border};
    box-shadow: ${t.shadow.dialog};
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.vela-br-start-menu[hidden] { display: none; }
.vela-br-start-hdr {
    padding: 6px 10px 6px;
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${t.fg.muted};
}
.vela-br-start-item {
    all: unset;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border-radius: ${t.radius.md};
    font-size: 13.5px;
    font-weight: 500;
    color: ${t.fg};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-br-start-item svg, .vela-br-start-item .vela-icon { width: 17px; height: 17px; flex: none; }
.vela-br-start-item:hover,
.vela-br-start-item[data-highlighted='1'] {
    background: ${t.fg.bright};
    color: ${t.bg};
}

/* Select date calendar modal */
.vela-br-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: ${t.z.dialog};
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, ${t.bg} 55%, transparent);
    backdrop-filter: blur(2px);
}
.vela-br-modal-backdrop[hidden] { display: none; }
.vela-br-modal {
    width: 312px;
    max-width: calc(100vw - 24px);
    padding: 18px;
    border-radius: ${t.radius.lg};
    background: ${t.surface.overlay};
    border: 1px solid ${t.border};
    box-shadow: ${t.shadow.dialog};
    display: flex;
    flex-direction: column;
    gap: 14px;
    color: ${t.fg};
    font-family: ${t.font};
}
.vela-br-modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.vela-br-modal-title {
    font-size: 17px;
    font-weight: 700;
    color: ${t.fg.bright};
}
.vela-br-modal-close {
    all: unset;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    border-radius: ${t.radius.md};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-br-modal-close:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-br-inputs {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 10px;
}
.vela-br-field {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 10px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.muted};
}
.vela-br-field:focus-within { border-color: ${t.fg.bright}; color: ${t.fg.bright}; }
.vela-br-field input {
    all: unset;
    width: 100%;
    min-width: 0;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    color: ${t.fg.bright};
}
.vela-br-field svg, .vela-br-field .vela-icon { width: 15px; height: 15px; flex: none; }
.vela-br-caret-btn[data-open='1'] > .vela-icon { transform: rotate(180deg); }
.vela-br-month-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 4px;
}
.vela-br-month-btn {
    all: unset;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    border-radius: ${t.radius.md};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: ${t.fg.muted};
    cursor: pointer;
}
.vela-br-month-btn:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-br-month-lbl {
    font-size: 13.5px;
    font-weight: 600;
    color: ${t.fg.bright};
}
.vela-br-weekdays {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    padding: 5px 4px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    text-align: center;
    font-size: 11.5px;
    font-weight: 500;
    color: ${t.fg.muted};
}
.vela-br-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 2px;
    text-align: center;
}
.vela-br-day-blank { height: 32px; }
.vela-br-day {
    all: unset;
    box-sizing: border-box;
    height: 32px;
    border-radius: ${t.radius.md};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    color: ${t.fg.bright};
    cursor: pointer;
    border: 1.5px solid transparent;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-br-day:disabled { color: ${t.fg.muted}; opacity: 0.35; cursor: default; }
.vela-br-day:hover:not(:disabled) { background: ${t.hover}; }
.vela-br-day[data-selected='1'] {
    border-color: ${t.fg.bright};
    font-weight: 700;
}
.vela-br-day[data-selected='1'] span {
    text-decoration: underline;
    text-underline-offset: 3px;
}
.vela-br-first-btn {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    height: 36px;
    border-radius: ${t.radius.md};
    background: ${t.surface.elev};
    color: ${t.fg.bright};
    font-size: 13px;
    font-weight: 500;
    text-align: center;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease};
}
.vela-br-first-btn:hover { background: ${t.hover.strong}; }
.vela-br-modal-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
}
.vela-br-cancel-btn,
.vela-br-confirm-btn {
    all: unset;
    box-sizing: border-box;
    height: 34px;
    padding: 0 16px;
    border-radius: ${t.radius.md};
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
}
.vela-br-cancel-btn {
    border: 1px solid ${t.border};
    color: ${t.fg.bright};
}
.vela-br-cancel-btn:hover { background: ${t.hover}; }
.vela-br-confirm-btn {
    background: ${t.fg.bright};
    color: ${t.bg};
}
.vela-br-confirm-btn:hover { opacity: 0.9; }

/* Interactive cut-line picker & loading overlay */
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
.vela-bar-replay-futuremask {
    position: absolute;
    top: 0;
    bottom: 0;
    inset-inline-end: 0;
    pointer-events: none;
    z-index: ${t.z.menu};
    display: none;
    backdrop-filter: grayscale(100%) brightness(0.82);
    background: color-mix(in srgb, ${t.bg} 58%, transparent);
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
.vela-bar-replay-loading {
    position: absolute;
    inset: 0;
    z-index: ${t.z.menu};
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 16px;
    text-align: center;
    background: ${t.bg};
    color: ${t.fg.bright};
    font-size: 13px;
    font-weight: 600;
    pointer-events: auto;
}
.vela-bar-replay-loading[hidden] { display: none; }
.vela-bar-replay-logo {
    display: flex;
    align-items: center;
    justify-content: center;
}
.vela-bar-replay-loading-sub {
    font-size: 11.5px;
    font-weight: 400;
    color: ${t.fg.muted};
}
[data-vela-replay-loading='1'] .vela-loading {
    opacity: 0;
}

}`;

const SPEED_OPTIONS = [
    { id: '0.2', label: '0.2', ms: 5000 },
    { id: '0.33', label: '0.33', ms: 3000 },
    { id: '0.5', label: '0.5', ms: 2000 },
    { id: '1', label: '1', ms: 1000 },
    { id: '2', label: '2', ms: 500 },
    { id: '4', label: '4', ms: 250 },
    { id: '5', label: '5', ms: 200 },
    { id: '10', label: '10', ms: 100 },
    { id: '20', label: '20', ms: 50 },
] as const;

export interface BarReplayBarDeps {
    replay: WorkspaceReplay;
    cells: () => ReadonlyArray<{ id: string; chart: Vela; host?: HTMLElement }>;
    onCells?: (handler: (e: { kind: 'created' | 'destroyed' | 'active'; id: string }) => void) => () => void;
    i18n?: Translator | null;
    /** Optional bottom-bar strip container where the replay toolbar docks (defaults to `host`). */
    dockHost?: HTMLElement;
}

const TEXT = {
    selectBarLabel: msg('widget.barReplay.selectBar', 'Select bar'),
    selectDateTitle: msg('widget.barReplay.selectDate', 'Select date'),
    selectStartingPoint: msg('widget.barReplay.selectStartingPoint', 'Select starting point'),
    startBar: msg('widget.barReplay.startBar', 'Bar'),
    startDate: msg('widget.barReplay.startDate', 'Date…'),
    startFirst: msg('widget.barReplay.startFirst', 'First available date'),
    startRandom: msg('widget.barReplay.startRandom', 'Random bar'),
    selectFirstDay: msg('widget.barReplay.selectFirstDay', 'Select the first available day'),
    cancel: msg('widget.barReplay.cancel', 'Cancel'),
    confirmSelect: msg('widget.barReplay.confirmSelect', 'Select'),
    jump: msg('widget.barReplay.jump', 'Jump to bar (click on chart)'),
    play: msg('widget.barReplay.play', 'Play'),
    pause: msg('widget.barReplay.pause', 'Pause'),
    step: msg('widget.barReplay.step', 'Step forward (1 bar)'),
    stepBack: msg('widget.barReplay.stepBack', 'Step backward (1 bar)'),
    speed: msg('widget.barReplay.speed', 'Replay speed'),
    speedMult: msg('widget.barReplay.speedMult', '{mult}x'),
    speedRate: msg('widget.barReplay.speedRate', '{mult}x speed'),
    remaining: msg('widget.barReplay.remaining', '({count} left)'),
    cutBadgeDefault: msg('widget.barReplay.cutBadgeDefault', '✂ Jump to this bar'),
    cutBadgeAt: msg('widget.barReplay.cutBadgeAt', '✂ Jump: {time}'),
    exit: msg('widget.barReplay.exit', 'Exit replay mode'),
    loading: msg('widget.barReplay.loading', 'Loading replay timeframe…'),
    loadingSub: msg('widget.barReplay.loadingSub', 'Syncing bars to your replay position'),
    wkMon: msg('widget.barReplay.wkMon', 'Mo'),
    wkTue: msg('widget.barReplay.wkTue', 'Tu'),
    wkWed: msg('widget.barReplay.wkWed', 'We'),
    wkThu: msg('widget.barReplay.wkThu', 'Th'),
    wkFri: msg('widget.barReplay.wkFri', 'Fr'),
    wkSat: msg('widget.barReplay.wkSat', 'Sa'),
    wkSun: msg('widget.barReplay.wkSun', 'Su'),
};

function toIsoDateStr(d: Date): string {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export class BarReplayBar {
    readonly el: HTMLElement;
    private readonly selectDateBtn: HTMLButtonElement;
    private readonly selectDateText: Text;
    private readonly caretBtn: HTMLButtonElement;
    private readonly startMenuEl: HTMLElement;
    private readonly startMenuHdr: HTMLElement;
    private readonly startBarBtn: HTMLButtonElement;
    private readonly startDateBtn: HTMLButtonElement;
    private readonly startFirstBtn: HTMLButtonElement;
    private readonly startRandomBtn: HTMLButtonElement;
    private readonly dotEl: HTMLElement;
    private readonly stepBackBtn: HTMLButtonElement;
    private readonly playBtn: HTMLButtonElement;
    private readonly playTip: Tooltip;
    private readonly stepBtn: HTMLButtonElement;
    private readonly speedBtn: HTMLButtonElement;
    private readonly speedText: Text;
    private readonly speedMenu: DropdownMenu;
    private readonly tfBadgeEl: HTMLElement;
    private readonly jumpBtn: HTMLButtonElement;
    private readonly infoEl: HTMLElement;
    private readonly timeEl: HTMLElement;
    private readonly remainingEl: HTMLElement;
    private readonly slider: HTMLInputElement;
    private readonly closeBtn: HTMLButtonElement;
    private scrubTimer: ReturnType<typeof setTimeout> | null = null;

    // Calendar date modal controls
    private readonly modalBackdropEl: HTMLElement;
    private readonly modalTitleEl: HTMLElement;
    private readonly dateTextInput: HTMLInputElement;
    private readonly timeTextInput: HTMLInputElement;
    private readonly monthLabelEl: HTMLElement;
    private readonly weekdaysEl: HTMLElement;
    private readonly calGridEl: HTMLElement;
    private readonly firstDayModalBtn: HTMLButtonElement;
    private readonly cancelModalBtn: HTMLButtonElement;
    private readonly confirmModalBtn: HTMLButtonElement;

    private readonly loadingEl: HTMLElement;
    private readonly loadingLogoEl: HTMLElement;
    private readonly loadingTitleEl: HTMLElement;
    private readonly loadingSubEl: HTMLElement;
    private loadingDispose: (() => void) | null = null;
    private destroyed = false;
    private readonly relabels: Array<() => void> = [];
    private readonly tooltips: Tooltip[] = [];
    private readonly unsubReplay: Array<() => void> = [];
    private readonly watchedCells = new Map<string, () => void>();
    private pickCleanups: Array<() => void> = [];
    private picking = false;
    private startMenuOpen = false;
    private speedOpenedByPointer = false;
    private lastPlayingState: boolean | null = null;
    private currentSpeedMs = 1000;
    private currentSpeedMult = '1';
    private isVisible = false;
    private readonly loadingCells = new Set<string>();

    private viewYear: number;
    private viewMonth: number; // 0..11 UTC
    private chosenDateIso: string;

    constructor(
        private readonly host: HTMLElement,
        private readonly deps: BarReplayBarDeps,
        private readonly onActiveChange?: (active: boolean) => void,
    ) {
        const doc = host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS, doc);

        const nowDate = new Date();
        this.viewYear = nowDate.getUTCFullYear();
        this.viewMonth = nowDate.getUTCMonth();
        this.chosenDateIso = toIsoDateStr(nowDate);

        this.el = doc.createElement('div');
        this.el.className = 'vela-bar-replay-toolbar';
        this.el.hidden = true;

        this.loadingEl = doc.createElement('div');
        this.loadingEl.className = 'vela-bar-replay-loading';
        this.loadingEl.hidden = true;
        this.loadingLogoEl = doc.createElement('div');
        this.loadingLogoEl.className = 'vela-bar-replay-logo';
        this.loadingTitleEl = doc.createElement('div');
        this.loadingTitleEl.textContent = textOf(deps.i18n, TEXT.loading);
        this.loadingSubEl = doc.createElement('div');
        this.loadingSubEl.className = 'vela-bar-replay-loading-sub';
        this.loadingSubEl.textContent = textOf(deps.i18n, TEXT.loadingSub);
        this.loadingEl.append(this.loadingLogoEl, this.loadingTitleEl, this.loadingSubEl);

        const tip = (btn: HTMLElement, triggerId: string, label: typeof TEXT[keyof typeof TEXT]): void => {
            const tooltip = new Tooltip(btn, { content: textOf(deps.i18n, label), triggerId, host });
            this.tooltips.push(tooltip);
            this.relabels.push(() => {
                const txt = textOf(this.deps.i18n, label);
                btn.setAttribute('aria-label', txt);
                tooltip.setContent(txt);
            });
        };

        // Split control anchored on the bar: `[ • Select bar | ^ ]`
        // Left button directly triggers interactive chart bar selection; caret opens starting-point options.
        const split = doc.createElement('div');
        split.className = 'vela-br-split';

        this.jumpBtn = doc.createElement('button');
        this.jumpBtn.type = 'button';
        this.jumpBtn.className = 'vela-bar-replay-btn vela-br-select-btn';
        this.dotEl = doc.createElement('span');
        this.dotEl.className = 'vela-br-dot';
        this.selectDateText = doc.createTextNode(textOf(deps.i18n, TEXT.selectBarLabel));
        this.jumpBtn.append(this.dotEl, iconEl('replay-jump', doc), this.selectDateText);
        this.jumpBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.jump));
        this.jumpBtn.addEventListener('click', () => {
            this.toggleStartMenu(false);
            this.togglePick();
        });
        tip(this.jumpBtn, 'vela-replay-jump', TEXT.jump);
        this.selectDateBtn = this.jumpBtn;

        this.caretBtn = doc.createElement('button');
        this.caretBtn.type = 'button';
        this.caretBtn.className = 'vela-br-caret-btn';
        this.caretBtn.appendChild(iconEl('chevron-up', doc));
        this.caretBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.selectStartingPoint));
        this.caretBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleStartMenu(!this.startMenuOpen);
        });

        this.startMenuEl = doc.createElement('div');
        this.startMenuEl.className = 'vela-br-start-menu';
        this.startMenuEl.hidden = true;
        this.startMenuHdr = doc.createElement('div');
        this.startMenuHdr.className = 'vela-br-start-hdr';
        this.startMenuHdr.textContent = textOf(deps.i18n, TEXT.selectStartingPoint);

        const mkStartItem = (iconId: string, label: typeof TEXT[keyof typeof TEXT], onPick: () => void, highlighted = false): HTMLButtonElement => {
            const btn = doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-br-start-item';
            if (highlighted) btn.dataset.highlighted = '1';
            const span = doc.createElement('span');
            span.textContent = textOf(deps.i18n, label);
            btn.append(iconEl(iconId, doc), span);
            btn.addEventListener('click', () => {
                this.toggleStartMenu(false);
                onPick();
            });
            this.relabels.push(() => {
                span.textContent = textOf(this.deps.i18n, label);
            });
            return btn;
        };

        this.startBarBtn = mkStartItem('replay-jump', TEXT.startBar, () => this.enterPick(), true);
        this.startDateBtn = mkStartItem('replay-select-date', TEXT.startDate, () => this.openDateModal());
        this.startFirstBtn = mkStartItem('replay-flag', TEXT.startFirst, () => {
            const bounds = this.deps.replay.bounds;
            if (bounds) void this.startAtTimestamp(bounds.first);
        });
        this.startRandomBtn = mkStartItem('replay-random', TEXT.startRandom, () => {
            const bounds = this.deps.replay.bounds;
            if (bounds && bounds.last > bounds.first) {
                const rand = bounds.first + Math.floor(Math.random() * Math.max(1, (bounds.last - bounds.first) * 0.85));
                void this.startAtTimestamp(rand);
            }
        });
        this.startMenuEl.append(this.startMenuHdr, this.startBarBtn, this.startDateBtn, this.startFirstBtn, this.startRandomBtn);
        split.append(this.selectDateBtn, this.caretBtn, this.startMenuEl);

        const div1 = doc.createElement('span');
        div1.className = 'vela-br-div';

        // Step backward (1 bar)
        this.stepBackBtn = doc.createElement('button');
        this.stepBackBtn.type = 'button';
        this.stepBackBtn.className = 'vela-bar-replay-btn';
        this.stepBackBtn.appendChild(iconEl('replay-step-back', doc));
        this.stepBackBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.stepBack));
        this.stepBackBtn.addEventListener('click', () => this.stepBack());
        tip(this.stepBackBtn, 'vela-replay-step-back', TEXT.stepBack);

        // Play / Pause button
        this.playBtn = doc.createElement('button');
        this.playBtn.type = 'button';
        this.playBtn.className = 'vela-bar-replay-btn';
        this.playBtn.appendChild(iconEl('replay-play', doc));
        this.playBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.play));
        this.playBtn.addEventListener('click', () => this.togglePlay());
        this.playTip = new Tooltip(this.playBtn, { content: textOf(deps.i18n, TEXT.play), triggerId: 'vela-replay-play', host });
        this.tooltips.push(this.playTip);
        this.relabels.push(() => {
            const m = this.deps.replay.state.playing ? TEXT.pause : TEXT.play;
            const txt = textOf(this.deps.i18n, m);
            this.playBtn.setAttribute('aria-label', txt);
            this.playTip.setContent(txt);
        });

        // Step forward (1 bar) button
        this.stepBtn = doc.createElement('button');
        this.stepBtn.type = 'button';
        this.stepBtn.className = 'vela-bar-replay-btn';
        this.stepBtn.appendChild(iconEl('replay-step', doc));
        this.stepBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.step));
        this.stepBtn.addEventListener('click', () => {
            this.deps.replay.step();
            this.syncState();
        });
        tip(this.stepBtn, 'vela-replay-step', TEXT.step);

        // Speed multiplier (`1x`, `2x`, ..., `10x`)
        this.speedBtn = doc.createElement('button');
        this.speedBtn.type = 'button';
        this.speedBtn.className = 'vela-bar-replay-speed';
        this.speedText = doc.createTextNode(textOf(deps.i18n, TEXT.speedMult, { mult: this.currentSpeedMult }));
        this.speedBtn.append(this.speedText);
        this.speedBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.speed));
        tip(this.speedBtn, 'vela-replay-speed', TEXT.speed);

        this.speedBtn.addEventListener('pointerdown', () => {
            this.speedOpenedByPointer = true;
        });

        this.speedMenu = new DropdownMenu({
            trigger: this.speedBtn,
            triggerId: 'vela-replay-speed',
            host,
            i18n: deps.i18n ?? null,
            side: 'top',
            align: 'center',
            items: this.speedItems(),
            onSelect: (id) => {
                const opt = SPEED_OPTIONS.find((s) => s.id === id);
                if (opt) this.setSpeed(opt.ms, opt.label);
            },
            onOpenChange: (open) => {
                if (!open && this.speedOpenedByPointer) {
                    this.speedOpenedByPointer = false;
                    // Drop focus returned to the trigger after pointer selection so Spacebar keeps toggling play/pause.
                    setTimeout(() => {
                        if (doc.activeElement === this.speedBtn) this.speedBtn.blur();
                    }, 0);
                }
            },
        });

        // Active chart timeframe badge (`D`, `1h`, etc.)
        this.tfBadgeEl = doc.createElement('span');
        this.tfBadgeEl.className = 'vela-br-tf';
        this.tfBadgeEl.textContent = this.readActiveTimeframe();

        const div2 = doc.createElement('span');
        div2.className = 'vela-br-div';

        // Date modal shortcut trigger on the right of the playback cluster (for calendar picking when desired)
        const dateBtn = doc.createElement('button');
        dateBtn.type = 'button';
        dateBtn.className = 'vela-bar-replay-btn';
        dateBtn.appendChild(iconEl('replay-select-date', doc));
        dateBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.selectDateTitle));
        dateBtn.addEventListener('click', () => this.openDateModal());
        tip(dateBtn, 'vela-replay-date', TEXT.selectDateTitle);

        // Timeline scrubbing slider + cursor status (old features inside centered sleek container)
        this.infoEl = doc.createElement('span');
        this.infoEl.className = 'vela-br-info';
        this.timeEl = doc.createElement('span');
        this.timeEl.className = 'vela-br-time';
        this.remainingEl = doc.createElement('span');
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
                this.timeEl.textContent = `${toIsoDateStr(d)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
                if (this.scrubTimer) clearTimeout(this.scrubTimer);
                this.scrubTimer = setTimeout(() => {
                    void this.deps.replay.start({ from: target });
                }, 40);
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
        this.infoEl.append(this.slider, this.timeEl, this.remainingEl);

        const centerEl = doc.createElement('div');
        centerEl.className = 'vela-br-center';
        centerEl.append(
            split,
            div1,
            this.stepBackBtn,
            this.playBtn,
            this.stepBtn,
            this.speedBtn,
            this.tfBadgeEl,
            div2,
            dateBtn,
            this.infoEl,
        );

        // Exit button
        this.closeBtn = doc.createElement('button');
        this.closeBtn.type = 'button';
        this.closeBtn.className = 'vela-bar-replay-close';
        this.closeBtn.appendChild(iconEl('close', doc));
        this.closeBtn.setAttribute('aria-label', textOf(deps.i18n, TEXT.exit));
        this.closeBtn.addEventListener('click', () => this.close());
        tip(this.closeBtn, 'vela-replay-exit', TEXT.exit);

        this.el.append(centerEl, this.closeBtn);

        // Select date calendar modal (mounted onto host when opened)
        this.modalBackdropEl = doc.createElement('div');
        this.modalBackdropEl.className = 'vela-br-modal-backdrop';
        this.modalBackdropEl.hidden = true;
        this.modalBackdropEl.addEventListener('click', (e) => {
            if (e.target === this.modalBackdropEl) this.closeDateModal();
        });

        const modal = doc.createElement('div');
        modal.className = 'vela-br-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');

        const mHead = doc.createElement('div');
        mHead.className = 'vela-br-modal-head';
        this.modalTitleEl = doc.createElement('span');
        this.modalTitleEl.className = 'vela-br-modal-title';
        this.modalTitleEl.textContent = textOf(deps.i18n, TEXT.selectDateTitle);
        const mClose = doc.createElement('button');
        mClose.type = 'button';
        mClose.className = 'vela-br-modal-close';
        mClose.appendChild(iconEl('close', doc));
        mClose.setAttribute('aria-label', textOf(deps.i18n, TEXT.cancel));
        mClose.addEventListener('click', () => this.closeDateModal());
        mHead.append(this.modalTitleEl, mClose);

        const inputsRow = doc.createElement('div');
        inputsRow.className = 'vela-br-inputs';
        const dateField = doc.createElement('label');
        dateField.className = 'vela-br-field';
        this.dateTextInput = doc.createElement('input');
        this.dateTextInput.type = 'text';
        this.dateTextInput.value = this.chosenDateIso;
        this.dateTextInput.addEventListener('change', () => {
            const parsed = Date.parse(`${this.dateTextInput.value.trim()}T00:00:00Z`);
            if (Number.isFinite(parsed)) {
                const d = new Date(parsed);
                this.viewYear = d.getUTCFullYear();
                this.viewMonth = d.getUTCMonth();
                this.chosenDateIso = toIsoDateStr(d);
                this.renderCalendarGrid();
            }
        });
        dateField.append(this.dateTextInput, iconEl('replay-select-date', doc));

        const timeField = doc.createElement('label');
        timeField.className = 'vela-br-field';
        this.timeTextInput = doc.createElement('input');
        this.timeTextInput.type = 'text';
        this.timeTextInput.value = '00:00';
        timeField.append(this.timeTextInput, iconEl('replay-clock', doc));
        inputsRow.append(dateField, timeField);

        const mNav = doc.createElement('div');
        mNav.className = 'vela-br-month-nav';
        const prevMonth = doc.createElement('button');
        prevMonth.type = 'button';
        prevMonth.className = 'vela-br-month-btn';
        prevMonth.appendChild(iconEl('chevron-left', doc));
        prevMonth.addEventListener('click', () => this.shiftMonth(-1));
        this.monthLabelEl = doc.createElement('span');
        this.monthLabelEl.className = 'vela-br-month-lbl';
        const nextMonth = doc.createElement('button');
        nextMonth.type = 'button';
        nextMonth.className = 'vela-br-month-btn';
        nextMonth.appendChild(iconEl('chevron-right', doc));
        nextMonth.addEventListener('click', () => this.shiftMonth(1));
        mNav.append(prevMonth, this.monthLabelEl, nextMonth);

        this.weekdaysEl = doc.createElement('div');
        this.weekdaysEl.className = 'vela-br-weekdays';
        this.calGridEl = doc.createElement('div');
        this.calGridEl.className = 'vela-br-grid';

        this.firstDayModalBtn = doc.createElement('button');
        this.firstDayModalBtn.type = 'button';
        this.firstDayModalBtn.className = 'vela-br-first-btn';
        this.firstDayModalBtn.textContent = textOf(deps.i18n, TEXT.selectFirstDay);
        this.firstDayModalBtn.addEventListener('click', () => {
            const bounds = this.deps.replay.bounds;
            if (bounds) {
                const d = new Date(bounds.first);
                this.viewYear = d.getUTCFullYear();
                this.viewMonth = d.getUTCMonth();
                this.chosenDateIso = toIsoDateStr(d);
                this.dateTextInput.value = this.chosenDateIso;
                this.timeTextInput.value = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
                this.renderCalendarGrid();
            }
        });

        const mFoot = doc.createElement('div');
        mFoot.className = 'vela-br-modal-foot';
        this.cancelModalBtn = doc.createElement('button');
        this.cancelModalBtn.type = 'button';
        this.cancelModalBtn.className = 'vela-br-cancel-btn';
        this.cancelModalBtn.textContent = textOf(deps.i18n, TEXT.cancel);
        this.cancelModalBtn.addEventListener('click', () => this.closeDateModal());

        this.confirmModalBtn = doc.createElement('button');
        this.confirmModalBtn.type = 'button';
        this.confirmModalBtn.className = 'vela-br-confirm-btn';
        this.confirmModalBtn.textContent = textOf(deps.i18n, TEXT.confirmSelect);
        this.confirmModalBtn.addEventListener('click', () => this.commitModalDate());
        mFoot.append(this.cancelModalBtn, this.confirmModalBtn);

        modal.append(mHead, inputsRow, mNav, this.weekdaysEl, this.calGridEl, this.firstDayModalBtn, mFoot);
        this.modalBackdropEl.appendChild(modal);

        if (!deps.dockHost) host.appendChild(this.el);
        host.appendChild(this.loadingEl);

        // Close start menu on outside pointerdown
        const onDocPointer = (e: PointerEvent): void => {
            if (!this.startMenuOpen) return;
            if (!split.contains(e.target as Node)) this.toggleStartMenu(false);
        };
        doc.addEventListener('pointerdown', onDocPointer);
        this.unsubReplay.push(() => doc.removeEventListener('pointerdown', onDocPointer));

        // Drop keyboard focus from toolbar buttons after pointer clicks so Spacebar always toggles play/pause.
        const onToolbarClick = (e: MouseEvent): void => {
            if (e.detail <= 0) return;
            const btn = (e.target as HTMLElement | null)?.closest('button');
            if (btn instanceof HTMLButtonElement) btn.blur();
        };
        this.el.addEventListener('click', onToolbarClick);

        // Keyboard hotkeys
        const isTextEntry = (el: HTMLElement | null): boolean => {
            if (!el) return false;
            if (el.isContentEditable) return true;
            if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
            if (el.tagName === 'INPUT') {
                const kind = (el as HTMLInputElement).type.toLowerCase();
                return kind !== 'range' && kind !== 'button' && kind !== 'checkbox' && kind !== 'radio';
            }
            return false;
        };
        const onGlobalKey = (e: KeyboardEvent): void => {
            if (!this.modalBackdropEl.hidden && e.code === 'Escape') {
                this.closeDateModal();
                return;
            }
            if (!this.isVisible || !this.modalBackdropEl.hidden) return;
            const target = e.target as HTMLElement | null;
            if (isTextEntry(target)) return;

            if (e.code === 'Space') {
                if (target instanceof Element && target.closest('[role="menu"], [role="dialog"]')) return;
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) this.togglePlay();
            } else if (e.code === 'ArrowRight') {
                e.preventDefault();
                this.deps.replay.step();
                this.syncState();
            } else if (e.code === 'ArrowLeft') {
                e.preventDefault();
                this.stepBack();
            } else if (e.code === 'Escape' && this.picking) {
                this.exitPick();
            } else if (e.code === 'Escape' && this.startMenuOpen) {
                this.toggleStartMenu(false);
            }
        };
        const onGlobalKeyUp = (e: KeyboardEvent): void => {
            if (!this.isVisible || !this.modalBackdropEl.hidden) return;
            if (e.code === 'Space' && !isTextEntry(e.target as HTMLElement | null)) {
                e.preventDefault();
                e.stopPropagation();
            }
        };
        doc.addEventListener('keydown', onGlobalKey);
        doc.addEventListener('keyup', onGlobalKeyUp);
        this.unsubReplay.push(() => {
            this.el.removeEventListener('click', onToolbarClick);
            doc.removeEventListener('keydown', onGlobalKey);
            doc.removeEventListener('keyup', onGlobalKeyUp);
        });

        this.unsubReplay.push(
            this.deps.replay.on('replay:start', () => this.syncState()),
            this.deps.replay.on('replay:step', () => this.syncState()),
            this.deps.replay.on('replay:play', () => this.syncState()),
            this.deps.replay.on('replay:pause', () => this.syncState()),
            this.deps.replay.on('replay:end', () => this.syncState()),
        );
        for (const cell of this.deps.cells()) this.watchCell(cell);
        if (this.deps.onCells) {
            this.unsubReplay.push(
                this.deps.onCells((e) => {
                    if (e.kind === 'created') {
                        const cell = this.deps.cells().find((c) => c.id === e.id);
                        if (cell) this.watchCell(cell);
                    } else if (e.kind === 'destroyed') {
                        this.watchedCells.get(e.id)?.();
                        this.watchedCells.delete(e.id);
                    }
                    this.tfBadgeEl.textContent = this.readActiveTimeframe();
                }),
            );
        }

        this.renderWeekdays();
        this.renderCalendarGrid();
        this.syncState();
    }

    private watchCell(cell: { id: string; chart: Vela; host?: HTMLElement }): void {
        this.watchedCells.get(cell.id)?.();
        const clearCellLoading = (): void => {
            if (!this.loadingCells.delete(cell.id)) return;
            this.setLoading(this.loadingCells.size > 0);
            this.syncState();
        };
        const offs = [
            cell.chart.on('load:start', () => {
                if (this.deps.replay.state.active || cell.chart.replay.state.active) {
                    this.loadingCells.add(cell.id);
                    this.setLoading(true);
                }
            }),
            cell.chart.on('load:end', () => {
                if (!this.loadingCells.has(cell.id)) return;
                if (!this.deps.replay.state.active && !cell.chart.replay.state.active) {
                    clearCellLoading();
                }
            }),
            cell.chart.on('market:changed', () => {
                this.tfBadgeEl.textContent = this.readActiveTimeframe();
                if (!this.deps.replay.state.active && !cell.chart.replay.state.active) {
                    clearCellLoading();
                }
            }),
            cell.chart.on('replay:start', () => {
                clearCellLoading();
            }),
            cell.chart.on('replay:end', () => {
                clearCellLoading();
            }),
        ];
        this.watchedCells.set(cell.id, () => {
            for (const off of offs) off();
            clearCellLoading();
        });
    }

    private readActiveTimeframe(): string {
        const tf = this.deps.cells()[0]?.chart.market.timeframe ?? 'D';
        const formatted = timeframeLabel(tf, this.deps.i18n);
        return formatted === '1D' ? 'D' : formatted;
    }

    relabel(): void {
        this.selectDateText.data = textOf(this.deps.i18n, TEXT.selectBarLabel);
        this.caretBtn.setAttribute('aria-label', textOf(this.deps.i18n, TEXT.selectStartingPoint));
        this.startMenuHdr.textContent = textOf(this.deps.i18n, TEXT.selectStartingPoint);
        this.speedText.data = textOf(this.deps.i18n, TEXT.speedMult, { mult: this.currentSpeedMult });
        this.modalTitleEl.textContent = textOf(this.deps.i18n, TEXT.selectDateTitle);
        this.firstDayModalBtn.textContent = textOf(this.deps.i18n, TEXT.selectFirstDay);
        this.cancelModalBtn.textContent = textOf(this.deps.i18n, TEXT.cancel);
        this.confirmModalBtn.textContent = textOf(this.deps.i18n, TEXT.confirmSelect);
        this.loadingTitleEl.textContent = textOf(this.deps.i18n, TEXT.loading);
        this.loadingSubEl.textContent = textOf(this.deps.i18n, TEXT.loadingSub);
        this.tfBadgeEl.textContent = this.readActiveTimeframe();
        for (const fn of this.relabels) fn();
        this.lastPlayingState = null;
        this.speedMenu.setItems(this.speedItems());
        this.renderWeekdays();
        this.renderCalendarGrid();
        this.syncState();
    }

    private toggleStartMenu(open: boolean): void {
        this.startMenuOpen = open;
        this.startMenuEl.hidden = !open;
        this.caretBtn.dataset.open = open ? '1' : '0';
    }

    openDateModal(): void {
        if (!this.modalBackdropEl.isConnected) this.host.appendChild(this.modalBackdropEl);
        const curTime = this.deps.replay.state.cursorTime ?? this.deps.replay.bounds?.last ?? Date.now();
        const d = new Date(curTime);
        this.viewYear = d.getUTCFullYear();
        this.viewMonth = d.getUTCMonth();
        this.chosenDateIso = toIsoDateStr(d);
        this.dateTextInput.value = this.chosenDateIso;
        this.timeTextInput.value = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
        this.renderCalendarGrid();
        this.modalBackdropEl.hidden = false;
    }

    closeDateModal(): void {
        this.modalBackdropEl.hidden = true;
    }

    private shiftMonth(delta: -1 | 1): void {
        const d = new Date(Date.UTC(this.viewYear, this.viewMonth + delta, 1));
        this.viewYear = d.getUTCFullYear();
        this.viewMonth = d.getUTCMonth();
        this.renderCalendarGrid();
    }

    private renderWeekdays(): void {
        const keys = [TEXT.wkMon, TEXT.wkTue, TEXT.wkWed, TEXT.wkThu, TEXT.wkFri, TEXT.wkSat, TEXT.wkSun];
        this.weekdaysEl.replaceChildren();
        for (const k of keys) {
            const cell = this.host.ownerDocument.createElement('span');
            cell.textContent = textOf(this.deps.i18n, k);
            this.weekdaysEl.appendChild(cell);
        }
    }

    private renderCalendarGrid(): void {
        const doc = this.host.ownerDocument;
        const locale = this.deps.i18n?.locale ?? 'en';
        const firstDay = new Date(Date.UTC(this.viewYear, this.viewMonth, 1));
        this.monthLabelEl.textContent = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(firstDay);

        const leadingBlanks = (firstDay.getUTCDay() + 6) % 7;
        const daysInMonth = new Date(Date.UTC(this.viewYear, this.viewMonth + 1, 0)).getUTCDate();
        const bounds = this.deps.replay.bounds;
        const minDay = bounds ? toIsoDateStr(new Date(bounds.first)) : null;
        const maxDay = bounds ? toIsoDateStr(new Date(bounds.last)) : null;

        this.calGridEl.replaceChildren();
        for (let b = 0; b < leadingBlanks; b++) {
            const blank = doc.createElement('span');
            blank.className = 'vela-br-day-blank';
            this.calGridEl.appendChild(blank);
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const iso = `${this.viewYear}-${String(this.viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const btn = doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-br-day';
            btn.dataset.date = iso;
            btn.dataset.selected = iso === this.chosenDateIso ? '1' : '0';
            if ((minDay && iso < minDay) || (maxDay && iso > maxDay)) btn.disabled = true;
            const span = doc.createElement('span');
            span.textContent = String(day);
            btn.appendChild(span);
            btn.addEventListener('click', () => {
                this.chosenDateIso = iso;
                this.dateTextInput.value = iso;
                this.renderCalendarGrid();
            });
            this.calGridEl.appendChild(btn);
        }
    }

    private commitModalDate(): void {
        const dateStr = this.dateTextInput.value.trim() || this.chosenDateIso;
        const hmMatch = /^(\d{1,2}):(\d{2})$/.exec(this.timeTextInput.value.trim());
        const hh = hmMatch ? Math.min(23, Number(hmMatch[1])) : 0;
        const mm = hmMatch ? Math.min(59, Number(hmMatch[2])) : 0;
        const ms = Date.parse(`${dateStr}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);
        this.closeDateModal();
        if (Number.isFinite(ms)) void this.startAtTimestamp(ms);
    }

    private async startAtTimestamp(from: number, cellId?: string): Promise<void> {
        const token = '__replay-start__';
        this.loadingCells.add(token);
        this.setLoading(true);
        try {
            await this.deps.replay.start(cellId ? { from, cell: cellId } : { from });
        } finally {
            this.loadingCells.delete(token);
            if (!this.destroyed) {
                this.setLoading(this.loadingCells.size > 0);
                this.syncState();
            }
        }
    }

    private speedItems(): MenuItemDescriptor[] {
        return SPEED_OPTIONS.map((opt) => ({
            id: opt.id,
            label: textOf(this.deps.i18n, TEXT.speedRate, { mult: opt.label }),
            checked: opt.ms === this.currentSpeedMs,
        }));
    }

    private setLoading(loading: boolean): void {
        if (loading && !this.destroyed) {
            this.host.dataset.velaReplayLoading = '1';
            if (!this.loadingDispose) {
                this.loadingDispose = mountMedusaLoadingContent(this.loadingLogoEl, {
                    channel: 'replay-loading',
                    showLabel: false,
                    i18n: this.deps.i18n,
                });
            }
            this.loadingEl.hidden = false;
            return;
        }
        delete this.host.dataset.velaReplayLoading;
        this.loadingEl.hidden = true;
        this.loadingDispose?.();
        this.loadingDispose = null;
    }

    private setSpeed(ms: number, mult: string): void {
        this.currentSpeedMs = ms;
        this.currentSpeedMult = mult;
        this.speedText.data = textOf(this.deps.i18n, TEXT.speedMult, { mult });
        this.speedMenu.setItems(this.speedItems());
        if (this.deps.replay.state.playing) {
            this.deps.replay.play(ms);
        }
    }

    private togglePlay(): void {
        const state = this.deps.replay.state;
        if (state.playing) {
            this.deps.replay.pause();
            this.syncState();
            return;
        }
        this.deps.replay.play(this.currentSpeedMs);
        if (!this.deps.replay.state.active) {
            const bounds = this.deps.replay.bounds;
            if (bounds && bounds.last > bounds.first) {
                const span = bounds.last - bounds.first;
                const rewind = Math.min(span * 0.3, 60 * 3600_000);
                const from = Math.max(bounds.first, bounds.last - rewind);
                void this.startAtTimestamp(from).then(() => {
                    if (this.deps.replay.state.active) {
                        this.deps.replay.play(this.currentSpeedMs);
                    }
                    this.syncState();
                });
            } else {
                this.enterPick();
            }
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
        this.dotEl.dataset.state = 'picking';

        const onKeyDown = (e: KeyboardEvent): void => {
            if (e.key === 'Escape') this.exitPick();
        };
        this.host.ownerDocument.addEventListener('keydown', onKeyDown);
        this.pickCleanups.push(() => this.host.ownerDocument.removeEventListener('keydown', onKeyDown));

        for (const cell of this.deps.cells()) {
            const container = cell.host ?? this.host;
            const futureMask = this.host.ownerDocument.createElement('div');
            futureMask.className = 'vela-bar-replay-futuremask';
            const cutLine = this.host.ownerDocument.createElement('div');
            cutLine.className = 'vela-bar-replay-cutline';
            const badge = this.host.ownerDocument.createElement('span');
            badge.className = 'vela-bar-replay-cutbadge';
            badge.textContent = textOf(this.deps.i18n, TEXT.cutBadgeDefault);
            cutLine.appendChild(badge);
            container.append(futureMask, cutLine);

            const onPointerMove = (e: PointerEvent): void => {
                const rect = container.getBoundingClientRect();
                const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                cutLine.style.display = 'block';
                cutLine.style.insetInlineStart = `${x}px`;
                futureMask.style.display = 'block';
                futureMask.style.insetInlineStart = `${x}px`;
            };

            const onPointerLeave = (): void => {
                cutLine.style.display = 'none';
                futureMask.style.display = 'none';
            };

            container.addEventListener('pointermove', onPointerMove);
            container.addEventListener('pointerleave', onPointerLeave);
            this.pickCleanups.push(() => {
                container.removeEventListener('pointermove', onPointerMove);
                container.removeEventListener('pointerleave', onPointerLeave);
                futureMask.remove();
                cutLine.remove();
            });

            const uncross = cell.chart.renderer.onCrosshairMove?.((e) => {
                if (e.time != null) {
                    const d = new Date(e.time);
                    const timeStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
                    badge.textContent = textOf(this.deps.i18n, TEXT.cutBadgeAt, { time: timeStr });
                }
            });
            if (uncross) this.pickCleanups.push(uncross);

            const unclick = cell.chart.renderer.onClick(async (e) => {
                if (e.time != null) {
                    this.exitPick();
                    await this.startAtTimestamp(e.time, cell.id);
                }
            });
            this.pickCleanups.push(unclick);
        }
    }

    private exitPick(): void {
        this.picking = false;
        delete this.jumpBtn.dataset.active;
        if (this.dotEl.dataset.state === 'picking') delete this.dotEl.dataset.state;
        for (const off of this.pickCleanups) off();
        this.pickCleanups = [];
    }

    syncState(): void {
        const state = this.deps.replay.state;
        const doc = this.el.ownerDocument;

        if (state.playing !== this.lastPlayingState) {
            this.lastPlayingState = state.playing;
            this.playBtn.replaceChildren(iconEl(state.playing ? 'replay-pause' : 'replay-play', doc));
            const tipText = textOf(this.deps.i18n, state.playing ? TEXT.pause : TEXT.play);
            this.playBtn.setAttribute('aria-label', tipText);
            this.playTip.setContent(tipText);
        }
        if (state.playing) this.dotEl.dataset.state = 'playing';
        else if (this.picking) this.dotEl.dataset.state = 'picking';
        else delete this.dotEl.dataset.state;
        const tfText = this.readActiveTimeframe();
        if (this.tfBadgeEl.textContent !== tfText) this.tfBadgeEl.textContent = tfText;

        if (state.cursorTime != null) {
            const d = new Date(state.cursorTime);
            const hhmm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
            this.timeEl.textContent = `${toIsoDateStr(d)} ${hhmm}`;
            this.remainingEl.textContent = textOf(this.deps.i18n, TEXT.remaining, { count: state.remaining });

            const bounds = this.deps.replay.bounds;
            if (bounds && bounds.last > bounds.first) {
                const pct = Math.round(((state.cursorTime - bounds.first) / (bounds.last - bounds.first)) * 100);
                this.slider.value = String(Math.max(0, Math.min(100, pct)));
            }
        } else {
            this.timeEl.textContent = '';
            this.remainingEl.textContent = '';
        }
        const selectLabel = textOf(this.deps.i18n, TEXT.selectBarLabel);
        if (this.selectDateText.data !== selectLabel) this.selectDateText.data = selectLabel;

        if (!state.active && this.isVisible && !this.picking) {
            this.onActiveChange?.(false);
        }
    }

    async open(): Promise<void> {
        if (this.deps.dockHost && this.el.parentElement !== this.deps.dockHost) {
            this.deps.dockHost.appendChild(this.el);
        }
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
        this.loadingCells.clear();
        this.setLoading(false);
        this.exitPick();
        this.toggleStartMenu(false);
        this.closeDateModal();
        if (this.deps.replay.state.active) {
            this.deps.replay.stop();
        }
        this.isVisible = false;
        this.el.hidden = true;
        if (this.deps.dockHost) this.el.remove();
        this.onActiveChange?.(false);
    }

    toggle(): void {
        if (this.isVisible) {
            this.close();
        } else {
            void this.open();
        }
    }

    destroy(): void {
        this.destroyed = true;
        this.loadingCells.clear();
        this.setLoading(false);
        this.exitPick();
        this.closeDateModal();
        if (this.scrubTimer) clearTimeout(this.scrubTimer);
        for (const off of this.unsubReplay) off();
        for (const off of this.watchedCells.values()) off();
        this.watchedCells.clear();
        for (const t of this.tooltips) t.destroy();
        this.speedMenu.destroy();
        this.loadingEl.remove();
        this.modalBackdropEl.remove();
        this.el.remove();
    }
}

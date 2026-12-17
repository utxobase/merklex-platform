// Pointer-based drag-and-drop reordering for horizontal and vertical toolbars. Uses pointer
// travel beyond a small threshold so normal clicks, tooltips, and menus stay unaffected.

export interface DragReorderItem<Id extends string = string> {
    id: Id;
    el: HTMLElement;
    /** Optional section key; only siblings in the same section slide during a drag. */
    section?: string;
}

export interface ToolbarDragOptions<Id extends string = string> {
    /** Axis of motion: `'x'` for horizontal topbar, `'y'` for vertical left/right toolbars. */
    axis: 'x' | 'y';
    /** Ordered movable items currently rendered in this bar. */
    items: () => ReadonlyArray<DragReorderItem<Id>>;
    /** Optional dynamic gate; when returning false, drag initiation is disabled. */
    enabled?: () => boolean;
    /** Minimum pointer travel in px before drag begins (clicks under threshold stay normal clicks). Default 5. */
    threshold?: number;
    /** Skip initiating drag when `pointerdown` lands on an ignored inner control (e.g. a flyout arrow). */
    ignore?: (target: Element) => boolean;
    /** Called once drag crosses the movement threshold (use to dismiss open flyouts/menus/tooltips). */
    onStart?: (id: Id, el: HTMLElement) => void;
    /** Called on drop when the order or section changed. */
    onReorder: (result: {
        nextIds: Id[];
        movedId: Id;
        fromIdx: number;
        toIdx: number;
        fromSection?: string;
        toSection?: string;
        toSectionIdx: number;
        clientX: number;
        clientY: number;
    }) => void;
    /** Optional resolver overriding the target section/index on move/drop (for cross-section bars). */
    resolveSection?: (clientX: number, clientY: number, currentSection?: string) => string | undefined;
}

const DEFAULT_THRESHOLD_PX = 5;
const FALLBACK_GAP_PX = 6;
const FALLBACK_SPAN_PX = 40;
const DRAG_ENABLED_STORAGE_KEY = 'vela-toolbar-drag-enabled-v1';

export const DEFAULT_TOOLBAR_DRAG_ENABLED = true;

interface ToolbarDragStore {
    enabled: boolean;
    listeners: Set<(enabled: boolean) => void>;
}

const DRAG_STORE_KEY = Symbol.for('vela.toolbarDrag.store.v1');

function readStoredDragEnabled(): boolean {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
            return DEFAULT_TOOLBAR_DRAG_ENABLED;
        }
        const raw = localStorage.getItem(DRAG_ENABLED_STORAGE_KEY);
        if (raw === null) return DEFAULT_TOOLBAR_DRAG_ENABLED;
        const parsed = JSON.parse(raw) as unknown;
        return typeof parsed === 'boolean' ? parsed : DEFAULT_TOOLBAR_DRAG_ENABLED;
    } catch {
        return DEFAULT_TOOLBAR_DRAG_ENABLED;
    }
}

function getDragStore(): ToolbarDragStore {
    const g = globalThis as Record<symbol, ToolbarDragStore | undefined>;
    let store = g[DRAG_STORE_KEY];
    if (!store) {
        store = {
            enabled: readStoredDragEnabled(),
            listeners: new Set(),
        };
        g[DRAG_STORE_KEY] = store;
    }
    return store;
}

/** Read whether movable toolbar icon drag-and-drop is enabled. */
export function getToolbarDragEnabled(): boolean {
    return getDragStore().enabled;
}

/** Reload the movable toolbar setting from localStorage and notify active toolbars. */
export function reloadToolbarDragEnabled(): boolean {
    const store = getDragStore();
    store.enabled = readStoredDragEnabled();
    for (const cb of store.listeners) cb(store.enabled);
    return store.enabled;
}

/** Enable or disable movable toolbar icon drag-and-drop and persist the preference. */
export function setToolbarDragEnabled(enabled: boolean): boolean {
    const next = Boolean(enabled);
    const store = getDragStore();
    store.enabled = next;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(DRAG_ENABLED_STORAGE_KEY, JSON.stringify(next));
        }
    } catch {
        /* ignore storage errors */
    }
    for (const cb of store.listeners) cb(next);
    return next;
}

/** Subscribe to live changes to the movable toolbar setting. */
export function subscribeToolbarDrag(cb: (enabled: boolean) => void): () => void {
    const { listeners } = getDragStore();
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}

function readSpan(rect: DOMRect, axis: 'x' | 'y'): number {
    return axis === 'x' ? rect.width : rect.height;
}

function readStart(rect: DOMRect, axis: 'x' | 'y'): number {
    return axis === 'x' ? rect.left : rect.top;
}

function readEnd(rect: DOMRect, axis: 'x' | 'y'): number {
    return axis === 'x' ? rect.right : rect.bottom;
}

function measureDragSpan(rects: readonly DOMRect[], srcIdx: number, items: readonly DragReorderItem[], axis: 'x' | 'y'): number {
    const srcRect = rects[srcIdx]!;
    const size = readSpan(srcRect, axis);
    if (size <= 0) return FALLBACK_SPAN_PX;

    const srcSection = items[srcIdx]!.section;
    let gap = FALLBACK_GAP_PX;
    if (srcIdx + 1 < rects.length && items[srcIdx + 1]!.section === srcSection) {
        const raw = readStart(rects[srcIdx + 1]!, axis) - readEnd(srcRect, axis);
        if (raw >= 0 && raw <= 20) gap = raw;
    } else if (srcIdx > 0 && items[srcIdx - 1]!.section === srcSection) {
        const raw = readStart(srcRect, axis) - readEnd(rects[srcIdx - 1]!, axis);
        if (raw >= 0 && raw <= 20) gap = raw;
    }
    return size + gap;
}

/**
 * Attach pointer-based drag-to-reorder behavior to a toolbar container via event delegation.
 * Returns a disposer that removes all container and document listeners.
 */
export function attachToolbarDrag<Id extends string = string>(
    container: HTMLElement,
    opts: ToolbarDragOptions<Id>,
): () => void {
    const doc = container.ownerDocument;
    const threshold = opts.threshold ?? DEFAULT_THRESHOLD_PX;
    const axis = opts.axis;

    let active = false;
    let moved = false;
    let suppressClick = false;
    let draggedTarget: HTMLElement | null = null;
    let pointerId = -1;
    let startX = 0;
    let startY = 0;
    let srcIdx = -1;
    let targetIdx = -1;
    let targetSectionIdx = 0;
    let srcSection: string | undefined;
    let activeSection: string | undefined;
    let dragSpan = FALLBACK_SPAN_PX;
    let snapshot: DragReorderItem<Id>[] = [];
    let rects: DOMRect[] = [];

    const blockDraggedClick = (e: MouseEvent): void => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
    };

    const centerOf = (i: number): number => {
        const r = rects[i]!;
        const span = readSpan(r, axis);
        if (span > 0) return readStart(r, axis) + span / 2;
        const origin = axis === 'x' ? startX : startY;
        return origin + (i - srcIdx) * FALLBACK_SPAN_PX;
    };

    const clearVisuals = (): void => {
        for (const item of snapshot) {
            delete item.el.dataset.dragging;
            item.el.style.transform = '';
            item.el.style.zIndex = '';
            item.el.style.cursor = '';
            item.el.style.transition = '';
        }
    };

    const onPointerDown = (e: PointerEvent): void => {
        if (!getToolbarDragEnabled() || (opts.enabled && !opts.enabled())) return;
        if (e.button !== 0 || active) return;
        const target = e.target as Element | null;
        if (!target || opts.ignore?.(target)) return;

        const list = [...opts.items()];
        if (list.length === 0) return;

        const idx = list.findIndex((item) => item.el === target || item.el.contains(target));
        if (idx < 0) return;

        const draggedEl = list[idx]!.el;
        if (draggedEl instanceof HTMLButtonElement && draggedEl.disabled) return;

        snapshot = list;
        rects = list.map((item) => item.el.getBoundingClientRect());
        srcIdx = idx;
        targetIdx = idx;
        targetSectionIdx = list.slice(0, idx).filter((item) => item.section === list[idx]!.section).length;
        srcSection = list[idx]!.section;
        activeSection = srcSection;
        dragSpan = measureDragSpan(rects, srcIdx, list, axis);
        startX = e.clientX;
        startY = e.clientY;
        pointerId = e.pointerId;
        moved = false;
        active = true;

        doc.addEventListener('pointermove', onPointerMove);
        doc.addEventListener('pointerup', onPointerUp);
        doc.addEventListener('pointercancel', onPointerCancel);
    };

    const onPointerMove = (e: PointerEvent): void => {
        if (!active || e.pointerId !== pointerId) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        if (!moved) {
            if (Math.hypot(dx, dy) < threshold) return;
            moved = true;
            suppressClick = true;
            const dragged = snapshot[srcIdx]!;
            draggedTarget = dragged.el;
            draggedTarget.addEventListener('click', blockDraggedClick, { capture: true });
            dragged.el.dataset.dragging = '1';
            dragged.el.style.zIndex = '5';
            dragged.el.style.cursor = 'grabbing';
            dragged.el.style.transition = 'none';
            opts.onStart?.(dragged.id, dragged.el);
        }

        const dragged = snapshot[srcIdx]!;
        const delta = axis === 'x' ? dx : dy;
        dragged.el.style.transform = axis === 'x' ? `translateX(${dx}px)` : `translateY(${dy}px)`;

        activeSection = opts.resolveSection ? opts.resolveSection(e.clientX, e.clientY, srcSection) : srcSection;
        const dragCenter = centerOf(srcIdx) + delta;

        // Place among items belonging to `activeSection` (or all items if no sections used).
        const sectionIndices: number[] = [];
        for (let i = 0; i < snapshot.length; i += 1) {
            if (snapshot[i]!.section === activeSection) sectionIndices.push(i);
        }

        if (activeSection === srcSection) {
            let orderInSection = 0;
            for (const i of sectionIndices) {
                if (i !== srcIdx && centerOf(i) < dragCenter) orderInSection += 1;
            }
            const firstSectionPos = sectionIndices[0] ?? 0;
            targetIdx = firstSectionPos + orderInSection;
            targetSectionIdx = orderInSection;
        } else {
            // Crossed into a different section: compute insertion slot within target section.
            let insertAt = sectionIndices.length;
            for (let k = 0; k < sectionIndices.length; k += 1) {
                if (dragCenter < centerOf(sectionIndices[k]!)) {
                    insertAt = k;
                    break;
                }
            }
            const base = sectionIndices[0] ?? snapshot.length;
            targetIdx = base + insertAt;
            targetSectionIdx = insertAt;
        }

        for (let i = 0; i < snapshot.length; i += 1) {
            if (i === srcIdx) continue;
            const item = snapshot[i]!;
            let shift = 0;
            if (activeSection === srcSection && item.section === srcSection) {
                if (i > srcIdx && i <= targetIdx) shift = -dragSpan;
                else if (i < srcIdx && i >= targetIdx) shift = dragSpan;
            } else if (activeSection !== srcSection && item.section === srcSection && i > srcIdx) {
                shift = -dragSpan;
            } else if (activeSection !== srcSection && item.section === activeSection && i >= targetIdx) {
                shift = dragSpan;
            }
            item.el.style.transform = shift !== 0 ? (axis === 'x' ? `translateX(${shift}px)` : `translateY(${shift}px)`) : '';
        }
    };

    const finish = (e: PointerEvent, commit: boolean): void => {
        if (!active || e.pointerId !== pointerId) return;
        active = false;
        doc.removeEventListener('pointermove', onPointerMove);
        doc.removeEventListener('pointerup', onPointerUp);
        doc.removeEventListener('pointercancel', onPointerCancel);

        const didMove = moved;
        const fromIdx = srcIdx;
        const toIdx = targetIdx;
        const movedItem = snapshot[fromIdx];
        const fromSection = srcSection;
        const toSection = activeSection;

        clearVisuals();

        if (!didMove || !movedItem) {
            moved = false;
            return;
        }

        const blockedEl = draggedTarget;
        draggedTarget = null;
        setTimeout(() => {
            suppressClick = false;
            blockedEl?.removeEventListener('click', blockDraggedClick, { capture: true });
        }, 0);

        const changed = commit && (toSection !== fromSection || toIdx !== fromIdx);
        if (changed) {
            const ids = snapshot.map((item) => item.id);
            const [removed] = ids.splice(fromIdx, 1);
            if (removed !== undefined) {
                const clamped = toSection !== fromSection && fromIdx < toIdx ? Math.max(0, toIdx - 1) : toIdx;
                ids.splice(Math.min(ids.length, Math.max(0, clamped)), 0, removed);
                opts.onReorder({
                    nextIds: ids,
                    movedId: removed,
                    fromIdx,
                    toIdx: clamped,
                    fromSection,
                    toSection,
                    toSectionIdx: targetSectionIdx,
                    clientX: e.clientX,
                    clientY: e.clientY,
                });
            }
        }
        moved = false;
    };

    const onPointerUp = (e: PointerEvent): void => finish(e, true);
    const onPointerCancel = (e: PointerEvent): void => finish(e, false);

    const onClickCapture = (e: MouseEvent): void => {
        if (!suppressClick) return;
        suppressClick = false;
        e.preventDefault();
        e.stopPropagation();
    };

    const syncMovableAttr = (enabled: boolean): void => {
        container.dataset.toolbarMovable = enabled && (opts.enabled ? opts.enabled() : true) ? '1' : '0';
    };

    const unsubDrag = subscribeToolbarDrag((enabled) => {
        syncMovableAttr(enabled);
        if (!enabled && active) {
            active = false;
            moved = false;
            suppressClick = false;
            draggedTarget?.removeEventListener('click', blockDraggedClick, { capture: true });
            draggedTarget = null;
            doc.removeEventListener('pointermove', onPointerMove);
            doc.removeEventListener('pointerup', onPointerUp);
            doc.removeEventListener('pointercancel', onPointerCancel);
            clearVisuals();
        }
    });

    syncMovableAttr(getToolbarDragEnabled());
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('click', onClickCapture, { capture: true });

    return () => {
        unsubDrag();
        delete container.dataset.toolbarMovable;
        draggedTarget?.removeEventListener('click', blockDraggedClick, { capture: true });
        draggedTarget = null;
        doc.removeEventListener('pointermove', onPointerMove);
        doc.removeEventListener('pointerup', onPointerUp);
        doc.removeEventListener('pointercancel', onPointerCancel);
        container.removeEventListener('pointerdown', onPointerDown);
        container.removeEventListener('click', onClickCapture, { capture: true });
        clearVisuals();
    };
}

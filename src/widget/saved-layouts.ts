// Multi-layout storage ("Saved Chart Layouts") — persisted in localStorage with an
// in-memory fallback, scoped by shell instance key so single-chart and multi-chart
// shells manage independent named layouts without colliding.
import { parseSymbol } from '../data/ProviderRegistry';
import { sanitizeState, type WorkspaceState } from '../state/document';

export interface SavedLayoutMeta {
    symbol: string;
    timeframe: string;
    layout: string;
    chartCount: number;
    drawingCount: number;
    indicatorCount: number;
}

export interface SavedChartLayout {
    id: string;
    name: string;
    state: WorkspaceState;
    meta: SavedLayoutMeta;
    updatedAt: number;
}

interface StoredLayoutsDoc {
    activeId: string | null;
    layouts: SavedChartLayout[];
}

const STORAGE_PREFIX = 'vela-saved-layouts-v1:';
const memoryByScope = new Map<string, StoredLayoutsDoc>();
const listenersByScope = new Map<string, Set<() => void>>();
let seq = 0;

function normScope(scope?: string): string {
    return scope && scope.trim() ? scope.trim() : 'default';
}

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function extractMeta(state: WorkspaceState): SavedLayoutMeta {
    const primary = (state.activeCellId ? state.charts.find((c) => c.id === state.activeCellId) : undefined) ?? state.charts[0];
    const rawSymbol = primary?.symbol ?? 'BTCUSDT';
    const symbol = parseSymbol(rawSymbol).ticker || rawSymbol;
    const timeframe = primary?.timeframe ?? '60';
    let drawingCount = 0;
    let indicatorCount = 0;
    for (const c of state.charts) {
        const dDoc = c.drawings as { drawings?: unknown[] } | undefined;
        if (dDoc && Array.isArray(dDoc.drawings)) drawingCount += dDoc.drawings.length;
        if (c.indicators) {
            indicatorCount += c.indicators.manifest.length + c.indicators.natives.length;
        }
        const customRaw = c.ext?.['vela.customIndicators'];
        if (Array.isArray(customRaw)) indicatorCount += customRaw.length;
    }
    return {
        symbol,
        timeframe,
        layout: state.layout,
        chartCount: Math.max(1, state.charts.length),
        drawingCount,
        indicatorCount,
    };
}

function isSavedLayout(raw: unknown): raw is SavedChartLayout {
    if (!raw || typeof raw !== 'object') return false;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id || typeof r.name !== 'string' || typeof r.updatedAt !== 'number') return false;
    const state = sanitizeState(r.state);
    return state !== null;
}

function readStore(scope?: string): StoredLayoutsDoc {
    const key = normScope(scope);
    const cached = memoryByScope.get(key);
    if (cached) return cached;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            const raw = localStorage.getItem(STORAGE_PREFIX + key);
            if (raw) {
                const parsed = JSON.parse(raw) as Record<string, unknown>;
                const rawList = Array.isArray(parsed?.layouts) ? parsed.layouts : [];
                const layouts: SavedChartLayout[] = [];
                for (const item of rawList) {
                    if (!isSavedLayout(item)) continue;
                    const st = sanitizeState(item.state)!;
                    layouts.push({
                        id: item.id,
                        name: item.name,
                        state: st,
                        meta: extractMeta(st),
                        updatedAt: item.updatedAt,
                    });
                }
                const activeId = typeof parsed?.activeId === 'string' && layouts.some((l) => l.id === parsed.activeId) ? parsed.activeId : null;
                const doc: StoredLayoutsDoc = { activeId, layouts };
                memoryByScope.set(key, doc);
                return doc;
            }
        }
    } catch {
        /* ignore storage read errors */
    }
    const empty: StoredLayoutsDoc = { activeId: null, layouts: [] };
    memoryByScope.set(key, empty);
    return empty;
}

function notify(scope: string): void {
    const subs = listenersByScope.get(scope);
    if (!subs) return;
    for (const cb of subs) cb();
}

function writeStore(doc: StoredLayoutsDoc, scope?: string): void {
    const key = normScope(scope);
    memoryByScope.set(key, doc);
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(doc));
        }
    } catch {
        /* ignore storage write errors */
    }
    notify(key);
}

function uniqueName(base: string, existing: readonly SavedChartLayout[], excludeId?: string): string {
    const trimmed = base.trim() || 'Layout';
    const taken = new Set(existing.filter((l) => l.id !== excludeId).map((l) => l.name));
    if (!taken.has(trimmed)) return trimmed;
    let n = 2;
    while (taken.has(`${trimmed} (${n})`)) n += 1;
    return `${trimmed} (${n})`;
}

/** Saved chart layouts sorted newest first. */
export function listSavedLayouts(scope?: string): SavedChartLayout[] {
    return readStore(scope)
        .layouts.map((l) => clone(l))
        .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Currently active saved layout id for the given scope, or null. */
export function getActiveSavedLayoutId(scope?: string): string | null {
    return readStore(scope).activeId;
}

/** Update which saved layout id is marked active for this scope. */
export function setActiveSavedLayoutId(id: string | null, scope?: string): void {
    const doc = readStore(scope);
    const nextActive = id && doc.layouts.some((l) => l.id === id) ? id : null;
    if (doc.activeId === nextActive) return;
    writeStore({ ...doc, activeId: nextActive }, scope);
}

/** Retrieve one saved layout by id (cloned). */
export function getSavedLayout(id: string, scope?: string): SavedChartLayout | null {
    const found = readStore(scope).layouts.find((l) => l.id === id);
    return found ? clone(found) : null;
}

/** Save a named chart layout (updating an existing entry only when `entry.id` is provided and `!opts?.asNew`). */
export function saveNamedLayout(
    entry: { id?: string; name: string; state: WorkspaceState },
    opts?: { asNew?: boolean; scope?: string },
): SavedChartLayout {
    const scope = opts?.scope;
    const doc = readStore(scope);
    const now = Date.now();
    const stateCopy = sanitizeState(clone(entry.state)) ?? clone(entry.state);
    const meta = extractMeta(stateCopy);

    if (entry.id && !opts?.asNew) {
        const idx = doc.layouts.findIndex((l) => l.id === entry.id);
        if (idx >= 0) {
            const existing = doc.layouts[idx]!;
            const nextName = entry.name.trim() ? uniqueName(entry.name, doc.layouts, existing.id) : existing.name;
            const updated: SavedChartLayout = {
                ...existing,
                name: nextName,
                state: stateCopy,
                meta,
                updatedAt: now,
            };
            const nextLayouts = [...doc.layouts];
            nextLayouts[idx] = updated;
            writeStore({ activeId: updated.id, layouts: nextLayouts }, scope);
            return clone(updated);
        }
    }

    const id = `layout-${now.toString(36)}-${(seq += 1)}`;
    const name = uniqueName(entry.name, doc.layouts);
    const created: SavedChartLayout = {
        id,
        name,
        state: stateCopy,
        meta,
        updatedAt: now,
    };
    writeStore({ activeId: created.id, layouts: [created, ...doc.layouts] }, scope);
    return clone(created);
}

/** Rename an existing saved chart layout cleanly. */
export function renameSavedLayout(id: string, name: string, scope?: string): SavedChartLayout | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const doc = readStore(scope);
    const idx = doc.layouts.findIndex((l) => l.id === id);
    if (idx < 0) return null;
    const nextName = uniqueName(trimmed, doc.layouts, id);
    const updated: SavedChartLayout = {
        ...doc.layouts[idx]!,
        name: nextName,
        updatedAt: Date.now(),
    };
    const nextLayouts = [...doc.layouts];
    nextLayouts[idx] = updated;
    writeStore({ ...doc, layouts: nextLayouts }, scope);
    return clone(updated);
}

/** Delete one saved chart layout by id. */
export function deleteSavedLayout(id: string, scope?: string): boolean {
    const doc = readStore(scope);
    const nextLayouts = doc.layouts.filter((l) => l.id !== id);
    if (nextLayouts.length === doc.layouts.length) return false;
    const nextActive = doc.activeId === id ? null : doc.activeId;
    writeStore({ activeId: nextActive, layouts: nextLayouts }, scope);
    return true;
}

/** Subscribe to changes in the saved layouts store for a scope. */
export function onSavedLayoutsChange(cb: () => void, scope?: string): () => void {
    const key = normScope(scope);
    let set = listenersByScope.get(key);
    if (!set) {
        set = new Set();
        listenersByScope.set(key, set);
    }
    set.add(cb);
    return () => {
        set?.delete(cb);
    };
}

/** Hydrate saved chart layouts for a scope from an external backend (e.g. cloud database). */
export function hydrateSavedLayouts(layouts: readonly unknown[], activeId: string | null, scope?: string): void {
    const valid: SavedChartLayout[] = [];
    for (const item of layouts) {
        if (!isSavedLayout(item)) continue;
        const st = sanitizeState(item.state)!;
        valid.push({
            id: item.id,
            name: item.name,
            state: st,
            meta: extractMeta(st),
            updatedAt: item.updatedAt,
        });
    }
    const nextActive = activeId && valid.some((l) => l.id === activeId) ? activeId : null;
    writeStore({ activeId: nextActive, layouts: valid }, scope);
}

/** Clear saved layouts for a scope (primarily for tests). */
export function clearSavedLayouts(scope?: string): void {
    const key = normScope(scope);
    memoryByScope.delete(key);
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
            localStorage.removeItem(STORAGE_PREFIX + key);
        }
    } catch {
        /* ignore */
    }
    notify(key);
}

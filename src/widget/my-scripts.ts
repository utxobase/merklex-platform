// User-saved custom scripts ("My Scripts") — persisted in localStorage (with an
// in-memory fallback when storage is unavailable) and shared between the Pine/TS Editor
// and the Indicators picker's "My Scripts" section.

export type SavedScriptLanguage = 'pine' | 'ts';

export interface SavedScript {
    id: string;
    name: string;
    script: string;
    language: SavedScriptLanguage;
    updatedAt: number;
}

const STORAGE_KEY = 'vela-my-scripts';
const listeners = new Set<() => void>();
let memoryScripts: SavedScript[] | null = null;
let seq = 0;

function readStore(): SavedScript[] {
    if (memoryScripts !== null) return memoryScripts;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) {
                    memoryScripts = parsed.filter(isSavedScript);
                    return memoryScripts;
                }
            }
        }
    } catch {
        /* ignore storage read errors */
    }
    memoryScripts = [];
    return memoryScripts;
}

function writeStore(next: SavedScript[]): void {
    memoryScripts = next;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
    } catch {
        /* ignore storage write errors */
    }
    for (const cb of listeners) cb();
}

function isSavedScript(v: unknown): v is SavedScript {
    if (!v || typeof v !== 'object') return false;
    const o = v as Record<string, unknown>;
    return (
        typeof o.id === 'string' &&
        typeof o.name === 'string' &&
        typeof o.script === 'string' &&
        (o.language === 'pine' || o.language === 'ts') &&
        typeof o.updatedAt === 'number'
    );
}

/** All saved user scripts, newest first. */
export function listMyScripts(): SavedScript[] {
    return [...readStore()].sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Disambiguate `base` against existing script names when creating a new entry. */
function uniqueName(base: string, list: readonly SavedScript[], language: SavedScriptLanguage): string {
    const taken = new Set(list.filter((s) => s.language === language).map((s) => s.name));
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base} (${n})`)) n += 1;
    return `${base} (${n})`;
}

/** Save (create or update) a custom script under "My Scripts".
 *  Existing entries are updated ONLY when `entry.id` is provided so newly created scripts
 *  with matching or default names never overwrite older lookalike scripts. */
export function saveMyScript(
    entry: { id?: string; name: string; script: string; language: SavedScriptLanguage },
    opts: { asNew?: boolean } = {},
): SavedScript {
    const list = [...readStore()];
    const rawName = entry.name.trim() || 'My Script';
    const now = Date.now();

    if (!opts.asNew && entry.id) {
        const existingIdx = list.findIndex((s) => s.id === entry.id);
        if (existingIdx >= 0) {
            const updated: SavedScript = {
                ...list[existingIdx]!,
                name: rawName,
                script: entry.script,
                language: entry.language,
                updatedAt: now,
            };
            list[existingIdx] = updated;
            writeStore(list);
            return updated;
        }
    }

    const name = uniqueName(rawName, list, entry.language);
    const created: SavedScript = {
        id: `script-${now}-${++seq}`,
        name,
        script: entry.script,
        language: entry.language,
        updatedAt: now,
    };
    list.unshift(created);
    writeStore(list);
    return created;
}

/** Delete one saved script by id. */
export function deleteMyScript(id: string): void {
    const list = readStore();
    const next = list.filter((s) => s.id !== id);
    if (next.length === list.length) return;
    writeStore(next);
}

/** Hydrate saved custom scripts from an external backend (e.g. cloud database). */
export function hydrateMyScripts(scripts: readonly unknown[]): void {
    writeStore(scripts.filter(isSavedScript));
}

/** Clear all saved scripts (primarily for tests). */
export function clearMyScripts(): void {
    writeStore([]);
}

/** Subscribe to changes in the saved scripts list. */
export function onMyScriptsChange(cb: () => void): () => void {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

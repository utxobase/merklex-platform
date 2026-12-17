// Persisted toggle preference for the Easter Bunny easter egg (chart startup mascot animation
// and the right-toolbar Easter Bunny toggle button).

const STORAGE_KEY = 'vela-easter-bunny-enabled-v1';

export const DEFAULT_EASTER_BUNNY_ENABLED = true;

interface EasterBunnyStore {
    enabled: boolean;
    listeners: Set<(enabled: boolean) => void>;
}

const STORE_KEY = Symbol.for('vela.easterBunny.store.v1');

function readStoredEnabled(): boolean {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
            return DEFAULT_EASTER_BUNNY_ENABLED;
        }
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw === null) return DEFAULT_EASTER_BUNNY_ENABLED;
        const parsed = JSON.parse(raw) as unknown;
        return typeof parsed === 'boolean' ? parsed : DEFAULT_EASTER_BUNNY_ENABLED;
    } catch {
        return DEFAULT_EASTER_BUNNY_ENABLED;
    }
}

function getStore(): EasterBunnyStore {
    const g = globalThis as Record<symbol, EasterBunnyStore | undefined>;
    let store = g[STORE_KEY];
    if (!store) {
        store = {
            enabled: readStoredEnabled(),
            listeners: new Set(),
        };
        g[STORE_KEY] = store;
    }
    return store;
}

/** Read whether the Easter Bunny easter egg feature is enabled. */
export function getEasterBunnyEnabled(): boolean {
    return getStore().enabled;
}

/** Reload the Easter Bunny preference from localStorage and notify active surfaces. */
export function reloadEasterBunnyEnabled(): boolean {
    const store = getStore();
    store.enabled = readStoredEnabled();
    for (const cb of store.listeners) cb(store.enabled);
    return store.enabled;
}

/** Enable or disable the Easter Bunny easter egg feature and persist the choice. */
export function setEasterBunnyEnabled(enabled: boolean): boolean {
    const next = Boolean(enabled);
    const store = getStore();
    store.enabled = next;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
    } catch {
        /* ignore storage quota errors */
    }
    for (const cb of store.listeners) cb(next);
    return next;
}

/** Subscribe to live changes to the Easter Bunny feature toggle. */
export function subscribeEasterBunny(cb: (enabled: boolean) => void): () => void {
    const { listeners } = getStore();
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}

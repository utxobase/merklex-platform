// Persistent price alerts store — keyed by normalized symbol, persisted in localStorage
// (with in-memory fallback when storage is unavailable) and shared across chart cells,
// the native price-alert overlay, and the workspace alerts menu. Includes sound chime synthesis.

export interface PriceAlert {
    id: string;
    symbol: string;
    price: number;
    createdAt: number;
    triggered?: boolean;
    /** Per-alert sound toggle (defaults to true when omitted). */
    sound?: boolean;
}

const STORAGE_KEY = 'vela-price-alerts';
const SOUND_STORAGE_KEY = 'vela-price-alert-sound';
const listeners = new Set<() => void>();
let memoryAlerts: PriceAlert[] | null = null;
let memorySoundEnabled: boolean | null = null;
let audioCtx: AudioContext | null = null;
let seq = 0;

function normalizeSymbol(symbol: string): string {
    const s = symbol.trim().toUpperCase();
    const colon = s.indexOf(':');
    return colon >= 0 ? s.slice(colon + 1) : s;
}

function isPriceAlert(v: unknown): v is PriceAlert {
    if (!v || typeof v !== 'object') return false;
    const o = v as Record<string, unknown>;
    return (
        typeof o.id === 'string' &&
        typeof o.symbol === 'string' &&
        typeof o.price === 'number' &&
        Number.isFinite(o.price) &&
        typeof o.createdAt === 'number'
    );
}

function readStore(): PriceAlert[] {
    if (memoryAlerts !== null) return memoryAlerts;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) {
                    memoryAlerts = parsed.filter(isPriceAlert);
                    return memoryAlerts;
                }
            }
        }
    } catch {
        /* ignore storage read errors */
    }
    memoryAlerts = [];
    return memoryAlerts;
}

function notify(): void {
    for (const cb of listeners) cb();
}

function writeStore(next: PriceAlert[]): void {
    memoryAlerts = next;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
    } catch {
        /* ignore storage write errors */
    }
    notify();
}

/** Active price alerts for `symbol` (all alerts when omitted). */
export function listPriceAlerts(symbol?: string): PriceAlert[] {
    const all = readStore();
    if (!symbol) return [...all];
    const key = normalizeSymbol(symbol);
    return all.filter((a) => normalizeSymbol(a.symbol) === key);
}

/** Create a new price alert at `price` for `symbol`. */
export function addPriceAlert(symbol: string, price: number): PriceAlert {
    const cleanSymbol = normalizeSymbol(symbol) || 'UNKNOWN';
    const created: PriceAlert = {
        id: `alert-${Date.now()}-${++seq}`,
        symbol: cleanSymbol,
        price,
        createdAt: Date.now(),
        sound: true,
    };
    writeStore([...readStore(), created]);
    return created;
}

/** Move an existing price alert to a new `price`. */
export function updatePriceAlertPrice(id: string, price: number): PriceAlert | null {
    if (!Number.isFinite(price)) return null;
    const list = readStore();
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    const updated: PriceAlert = { ...list[idx]!, price, triggered: false };
    const next = [...list];
    next[idx] = updated;
    writeStore(next);
    return updated;
}

/** Enable or mute sound on a specific price alert by id. */
export function updatePriceAlertSound(id: string, sound: boolean): PriceAlert | null {
    const list = readStore();
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    const updated: PriceAlert = { ...list[idx]!, sound };
    const next = [...list];
    next[idx] = updated;
    writeStore(next);
    return updated;
}

/** Global master toggle for price-alert sounds (defaults to true). */
export function isPriceAlertSoundEnabled(): boolean {
    if (memorySoundEnabled !== null) return memorySoundEnabled;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            const raw = localStorage.getItem(SOUND_STORAGE_KEY);
            if (raw === '0' || raw === 'false') {
                memorySoundEnabled = false;
                return false;
            }
        }
    } catch {
        /* ignore storage read errors */
    }
    memorySoundEnabled = true;
    return true;
}

/** Set global price-alert sound preference and notify alert UI subscribers. */
export function setPriceAlertSoundEnabled(enabled: boolean): void {
    memorySoundEnabled = enabled;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(SOUND_STORAGE_KEY, enabled ? '1' : '0');
        }
    } catch {
        /* ignore storage write errors */
    }
    notify();
}

/** Play a clean dual-tone alert ring via Web Audio API. Returns false if unavailable cleanly. */
export function playPriceAlertSound(): boolean {
    try {
        const g = globalThis as unknown as {
            AudioContext?: new () => AudioContext;
            webkitAudioContext?: new () => AudioContext;
        };
        const Ctor = g.AudioContext ?? g.webkitAudioContext;
        if (!Ctor) return false;
        audioCtx ??= new Ctor();
        if (audioCtx.state === 'suspended') {
            void audioCtx.resume?.();
        }
        const now = audioCtx.currentTime;
        const notes = [
            { freq: 880, offset: 0, dur: 0.14 },
            { freq: 1174.66, offset: 0.15, dur: 0.24 },
        ];
        for (const n of notes) {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(n.freq, now + n.offset);
            gain.gain.setValueAtTime(0.0001, now + n.offset);
            gain.gain.exponentialRampToValueAtTime(0.18, now + n.offset + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + n.offset + n.dur);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now + n.offset);
            osc.stop(now + n.offset + n.dur + 0.01);
        }
        return true;
    } catch {
        return false;
    }
}

/** Reset cached in-memory sound state & WebAudio handle (for tests). */
export function resetPriceAlertSoundForTests(): void {
    audioCtx = null;
    memorySoundEnabled = null;
}

/** Mark an alert as triggered (so the same bar doesn't repeatedly notify). */
export function markPriceAlertTriggered(id: string): void {
    const list = readStore();
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0 || list[idx]!.triggered) return;
    const next = [...list];
    next[idx] = { ...list[idx]!, triggered: true };
    writeStore(next);
}

/** Delete a price alert by id. */
export function deletePriceAlert(id: string): void {
    const list = readStore();
    const next = list.filter((a) => a.id !== id);
    if (next.length === list.length) return;
    writeStore(next);
}

/** Hydrate persistent price alerts from an external backend (e.g. cloud database). */
export function hydratePriceAlerts(alerts: readonly unknown[]): void {
    writeStore(alerts.filter(isPriceAlert));
}

/** Clear all saved price alerts (primarily for tests). */
export function clearPriceAlerts(): void {
    writeStore([]);
}

/** Subscribe to changes in the price alerts list. */
export function onPriceAlertsChange(cb: () => void): () => void {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

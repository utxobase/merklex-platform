import { getFirebaseIdToken } from './firebase';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

async function requestJson<T>(path: string, init: RequestInit = {}, authRequired = true): Promise<T | null> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    if (authRequired) {
        const token = await getFirebaseIdToken();
        if (!token) return null;
        headers.set('Authorization', `Bearer ${token}`);
    }
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
    if (!res.ok) return null;
    return (await res.json()) as T;
}

export interface HealthResponse {
    ok: boolean;
    service: string;
    database: 'unconfigured' | 'connected' | 'error';
    firebaseConfigured: boolean;
    timestamp: string;
}

export async function fetchApiHealth(): Promise<HealthResponse | null> {
    try {
        return await requestJson<HealthResponse>('/api/health', {}, false);
    } catch {
        return null;
    }
}

export async function fetchCloudWorkspace(scope: string): Promise<unknown | null> {
    try {
        const res = await requestJson<{ state?: unknown }>(`/api/workspace/${encodeURIComponent(scope)}`);
        return res?.state ?? null;
    } catch {
        return null;
    }
}

export async function pushCloudWorkspace(scope: string, state: unknown): Promise<void> {
    try {
        await requestJson(`/api/workspace/${encodeURIComponent(scope)}`, {
            method: 'PUT',
            body: JSON.stringify({ state }),
        });
    } catch {
        /* non-fatal network fallback: localStorage keeps state */
    }
}

export interface SavedLayoutsSnapshot {
    activeId: string | null;
    layouts: unknown[];
}

export async function fetchCloudLayouts(scope: string): Promise<SavedLayoutsSnapshot | null> {
    try {
        const res = await requestJson<{ activeId?: string | null; layouts?: unknown[] }>(`/api/layouts/${encodeURIComponent(scope)}`);
        if (!res || !Array.isArray(res.layouts)) return null;
        return { activeId: res.activeId ?? null, layouts: res.layouts };
    } catch {
        return null;
    }
}

export async function pushCloudLayouts(scope: string, snapshot: SavedLayoutsSnapshot): Promise<void> {
    try {
        await requestJson(`/api/layouts/${encodeURIComponent(scope)}`, {
            method: 'PUT',
            body: JSON.stringify(snapshot),
        });
    } catch {
        /* non-fatal network fallback */
    }
}

export async function fetchCloudUserData<T = unknown>(namespace: string): Promise<T | null> {
    try {
        const res = await requestJson<{ payload?: T | null }>(`/api/user-data/${encodeURIComponent(namespace)}`);
        return res?.payload ?? null;
    } catch {
        return null;
    }
}

export async function pushCloudUserData(namespace: string, payload: unknown): Promise<void> {
    try {
        await requestJson(`/api/user-data/${encodeURIComponent(namespace)}`, {
            method: 'PUT',
            body: JSON.stringify({ payload }),
        });
    } catch {
        /* non-fatal network fallback */
    }
}

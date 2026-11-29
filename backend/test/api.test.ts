import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type { Express } from 'express';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { DbClient, DbQueryResult, VerifiedUser } from '../src/types.js';

interface TestResponse {
    status: number;
    body: Record<string, any>;
}

async function invokeApp(
    app: Express,
    opts: { method?: string; url: string; headers?: Record<string, string>; body?: unknown },
): Promise<TestResponse> {
    return await new Promise((resolve, reject) => {
        const rawBody = opts.body !== undefined ? Buffer.from(JSON.stringify(opts.body)) : null;
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries(opts.headers ?? {})) headers[k.toLowerCase()] = v;
        if (rawBody) {
            headers['content-type'] = 'application/json';
            headers['content-length'] = String(rawBody.byteLength);
        }

        const socket = new Socket();
        const req = new IncomingMessage(socket);
        req.method = opts.method ?? 'GET';
        req.url = opts.url;
        req.headers = headers;

        const chunks: Buffer[] = [];
        const res = new ServerResponse(req);
        res.write = ((chunk: Buffer | string) => {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            return true;
        }) as typeof res.write;
        res.end = ((chunk?: Buffer | string) => {
            if (chunk && typeof chunk !== 'function') chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            const raw = Buffer.concat(chunks).toString('utf8');
            let parsed: Record<string, any> = {};
            try {
                parsed = raw ? (JSON.parse(raw) as Record<string, any>) : {};
            } catch {
                parsed = { raw };
            }
            resolve({ status: res.statusCode, body: parsed });
            return res;
        }) as typeof res.end;

        (app as unknown as (r: IncomingMessage, s: ServerResponse, next: (e?: unknown) => void) => void)(req, res, (err) => {
            if (err) reject(err);
        });

        queueMicrotask(() => {
            if (rawBody) req.push(rawBody);
            req.push(null);
        });
    });
}

function createMemoryPostgresMock(): DbClient {
    const users = new Map<string, { uid: string; email: string | null; display_name: string | null; photo_url: string | null; provider: string }>();
    const workspaces = new Map<string, { state_json: unknown; updated_at: string }>();
    const layouts = new Map<string, { id: string; user_uid: string; scope: string; name: string; state_json: unknown; meta_json: unknown; updated_at: number; is_active: boolean }>();
    const userData = new Map<string, { payload_json: unknown; updated_at: string }>();

    return {
        async query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<DbQueryResult<T>> {
            const sql = text.replace(/\s+/g, ' ').trim();
            if (sql.startsWith('CREATE TABLE') || sql.startsWith('CREATE INDEX')) {
                return { rows: [], rowCount: 0 };
            }
            if (sql === 'SELECT 1') {
                return { rows: [{ '?column?': 1 } as T], rowCount: 1 };
            }
            if (sql.startsWith('INSERT INTO users')) {
                const [uid, email, name, photoURL, provider] = params as [string, string | null, string | null, string | null, string];
                const existing = users.get(uid);
                users.set(uid, {
                    uid,
                    email: email ?? existing?.email ?? null,
                    display_name: name ?? existing?.display_name ?? null,
                    photo_url: photoURL ?? existing?.photo_url ?? null,
                    provider,
                });
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('SELECT uid, email, display_name, photo_url, provider FROM users')) {
                const row = users.get(String(params[0]));
                return { rows: row ? [row as T] : [], rowCount: row ? 1 : 0 };
            }
            if (sql.startsWith('UPDATE users')) {
                const [uid, name, photoURL] = params as [string, string | null, string | null];
                const existing = users.get(uid);
                if (!existing) return { rows: [], rowCount: 0 };
                const updated = {
                    ...existing,
                    display_name: name ?? existing.display_name,
                    photo_url: photoURL ?? existing.photo_url,
                };
                users.set(uid, updated);
                return { rows: [updated as T], rowCount: 1 };
            }
            if (sql.startsWith('SELECT state_json, updated_at FROM workspace_states')) {
                const key = `${params[0]}:${params[1]}`;
                const row = workspaces.get(key);
                return { rows: row ? [row as T] : [], rowCount: row ? 1 : 0 };
            }
            if (sql.startsWith('INSERT INTO workspace_states')) {
                const [uid, scope, stateRaw] = params as [string, string, string];
                const row = { state_json: JSON.parse(stateRaw), updated_at: new Date().toISOString() };
                workspaces.set(`${uid}:${scope}`, row);
                return { rows: [row as T], rowCount: 1 };
            }
            if (sql.startsWith('DELETE FROM workspace_states')) {
                workspaces.delete(`${params[0]}:${params[1]}`);
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('SELECT id, name, state_json, meta_json, updated_at, is_active FROM saved_layouts')) {
                const [uid, scope] = params as [string, string];
                const rows = [...layouts.values()]
                    .filter((r) => r.user_uid === uid && r.scope === scope)
                    .sort((a, b) => b.updated_at - a.updated_at);
                return { rows: rows as T[], rowCount: rows.length };
            }
            if (sql.startsWith('DELETE FROM saved_layouts WHERE user_uid = $1 AND scope = $2 AND id = $3')) {
                const [uid, scope, id] = params as [string, string, string];
                layouts.delete(`${uid}:${scope}:${id}`);
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('DELETE FROM saved_layouts WHERE user_uid = $1 AND scope = $2')) {
                const [uid, scope] = params as [string, string];
                for (const k of [...layouts.keys()]) {
                    if (k.startsWith(`${uid}:${scope}:`)) layouts.delete(k);
                }
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('UPDATE saved_layouts SET is_active = FALSE')) {
                const [uid, scope] = params as [string, string];
                for (const r of layouts.values()) {
                    if (r.user_uid === uid && r.scope === scope) r.is_active = false;
                }
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('UPDATE saved_layouts SET is_active = TRUE')) {
                const [uid, scope, id] = params as [string, string, string];
                const target = layouts.get(`${uid}:${scope}:${id}`);
                if (target) target.is_active = true;
                return { rows: [], rowCount: target ? 1 : 0 };
            }
            if (sql.startsWith('INSERT INTO saved_layouts')) {
                const [id, uid, scope, name, stateRaw, metaRaw, updatedAt, isActive] = params as [string, string, string, string, string, string, number, boolean];
                const row = {
                    id,
                    user_uid: uid,
                    scope,
                    name,
                    state_json: JSON.parse(stateRaw),
                    meta_json: JSON.parse(metaRaw),
                    updated_at: updatedAt,
                    is_active: isActive,
                };
                layouts.set(`${uid}:${scope}:${id}`, row);
                return { rows: [row as T], rowCount: 1 };
            }
            if (sql.startsWith('SELECT payload_json, updated_at FROM user_data')) {
                const row = userData.get(`${params[0]}:${params[1]}`);
                return { rows: row ? [row as T] : [], rowCount: row ? 1 : 0 };
            }
            if (sql.startsWith('INSERT INTO user_data')) {
                const [uid, ns, raw] = params as [string, string, string];
                const row = { payload_json: JSON.parse(raw), updated_at: new Date().toISOString() };
                userData.set(`${uid}:${ns}`, row);
                return { rows: [row as T], rowCount: 1 };
            }
            if (sql.startsWith('DELETE FROM user_data')) {
                userData.delete(`${params[0]}:${params[1]}`);
                return { rows: [], rowCount: 1 };
            }
            throw new Error(`Unhandled SQL in mock: ${sql}`);
        },
    };
}

describe('@merklex/backend API', () => {
    const testUser: VerifiedUser = {
        uid: 'firebase-user-123',
        email: 'trader@merklex.dev',
        name: 'Alex Trader',
        photoURL: null,
        provider: 'google',
    };

    it('reports health status even when Firebase/Postgres are unconfigured', async () => {
        const app = createApp({
            getDb: () => null,
            isFirebaseReady: () => false,
        });
        const health = await invokeApp(app, { url: '/api/health' });
        expect(health.status).toBe(200);
        expect(health.body.database).toBe('unconfigured');
        expect(health.body.firebaseConfigured).toBe(false);

        const protectedRes = await invokeApp(app, { url: '/api/auth/me' });
        expect(protectedRes.status).toBe(503);
        expect(protectedRes.body.code).toBe('FIREBASE_NOT_CONFIGURED');
    });

    it('verifies Firebase bearer token and persists workspace state, named layouts, and user data in Postgres', async () => {
        const db = createMemoryPostgresMock();
        const app = createApp({
            getDb: () => db,
            isFirebaseReady: () => true,
            verifyToken: async (token) => {
                if (token !== 'valid-firebase-token') throw new Error('Token expired');
                return testUser;
            },
        });

        const unauth = await invokeApp(app, { url: '/api/auth/me' });
        expect(unauth.status).toBe(401);

        const me = await invokeApp(app, {
            url: '/api/auth/me',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(me.status).toBe(200);
        expect(me.body.user.email).toBe('trader@merklex.dev');
        expect(me.body.user.provider).toBe('google');

        // Workspace state round-trip
        const saveWs = await invokeApp(app, {
            method: 'PUT',
            url: '/api/workspace/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
            body: { state: { version: 1, layout: '4', charts: [] } },
        });
        expect(saveWs.status).toBe(200);
        expect(saveWs.body.state.layout).toBe('4');

        const loadWs = await invokeApp(app, {
            url: '/api/workspace/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(loadWs.status).toBe(200);
        expect(loadWs.body.state.layout).toBe('4');

        // Multi-layout snapshot round-trip
        const putLayouts = await invokeApp(app, {
            method: 'PUT',
            url: '/api/layouts/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
            body: {
                activeId: 'lay-1',
                layouts: [
                    {
                        id: 'lay-1',
                        name: 'Scalping Setup',
                        state: { version: 1, layout: '2v', charts: [] },
                        meta: { symbol: 'BTCUSDT', timeframe: '15' },
                        updatedAt: 1700000000000,
                    },
                ],
            },
        });
        expect(putLayouts.status).toBe(200);

        const getLayouts = await invokeApp(app, {
            url: '/api/layouts/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(getLayouts.status).toBe(200);
        expect(getLayouts.body.activeId).toBe('lay-1');
        expect(getLayouts.body.layouts).toHaveLength(1);
        expect(getLayouts.body.layouts[0].name).toBe('Scalping Setup');

        // User data namespaces (watchlist, scripts, alerts)
        const putData = await invokeApp(app, {
            method: 'PUT',
            url: '/api/user-data/my-scripts',
            headers: { Authorization: 'Bearer valid-firebase-token' },
            body: { payload: [{ id: 's1', name: 'EMA Cross', language: 'pine' }] },
        });
        expect(putData.status).toBe(200);

        const getData = await invokeApp(app, {
            url: '/api/user-data/my-scripts',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(getData.status).toBe(200);
        expect(getData.body.payload[0].name).toBe('EMA Cross');
    });
});

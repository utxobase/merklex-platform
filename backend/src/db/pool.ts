import pg from 'pg';
import { loadEnv } from '../config/env.js';
import type { DbClient } from '../types.js';

const { Pool } = pg;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT,
    display_name TEXT,
    photo_url TEXT,
    provider TEXT NOT NULL DEFAULT 'credentials',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspace_states (
    user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    scope TEXT NOT NULL,
    state_json JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_uid, scope)
);

CREATE TABLE IF NOT EXISTS saved_layouts (
    id TEXT NOT NULL,
    user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    scope TEXT NOT NULL,
    name TEXT NOT NULL,
    state_json JSONB NOT NULL,
    meta_json JSONB NOT NULL,
    updated_at BIGINT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (user_uid, scope, id)
);

CREATE INDEX IF NOT EXISTS idx_saved_layouts_user_scope
    ON saved_layouts (user_uid, scope, updated_at DESC);

CREATE TABLE IF NOT EXISTS user_data (
    user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    namespace TEXT NOT NULL,
    payload_json JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_uid, namespace)
);
`;

let poolInstance: pg.Pool | null = null;
let schemaPromise: Promise<void> | null = null;

export function isDatabaseConfigured(): boolean {
    return Boolean(loadEnv().databaseUrl);
}

export function getPool(): pg.Pool | null {
    if (poolInstance) return poolInstance;
    const env = loadEnv();
    if (!env.databaseUrl) return null;
    poolInstance = new Pool({
        connectionString: env.databaseUrl,
        ssl: env.databaseSsl ? { rejectUnauthorized: false } : false,
        max: 10,
        idleTimeoutMillis: 30_000,
    });
    return poolInstance;
}

export async function ensureSchema(db?: DbClient | null): Promise<void> {
    const client = db ?? getPool();
    if (!client) return;
    if (!schemaPromise) {
        schemaPromise = client.query(SCHEMA_SQL).then(
            () => undefined,
            (err) => {
                schemaPromise = null;
                throw err;
            },
        );
    }
    await schemaPromise;
}

export async function closePool(): Promise<void> {
    if (!poolInstance) return;
    const target = poolInstance;
    poolInstance = null;
    schemaPromise = null;
    await target.end();
}

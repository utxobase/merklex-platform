import { loadEnv } from './config/env.js';
import { closePool, ensureSchema, getPool } from './db/pool.js';
import { createApp } from './app.js';

const env = loadEnv();
const app = createApp();

async function start(): Promise<void> {
    const pool = getPool();
    if (pool) {
        try {
            await ensureSchema(pool);
            console.log('[merklex/backend] PostgreSQL connected and schema ready.');
        } catch (err) {
            console.warn('[merklex/backend] PostgreSQL startup schema check failed:', err);
        }
    } else {
        console.log('[merklex/backend] Starting without DATABASE_URL (health endpoint active; DB routes return 503).');
    }

    const server = app.listen(env.port, () => {
        console.log(`[merklex/backend] Listening on http://localhost:${env.port}`);
    });

    const shutdown = async () => {
        server.close(async () => {
            await closePool();
            process.exit(0);
        });
    };

    process.on('SIGINT', () => {
        void shutdown();
    });
    process.on('SIGTERM', () => {
        void shutdown();
    });
}

void start();

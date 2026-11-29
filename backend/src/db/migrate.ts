import { closePool, ensureSchema, getPool, isDatabaseConfigured } from './pool.js';

async function run(): Promise<void> {
    if (!isDatabaseConfigured()) {
        console.error('[merklex/backend] DATABASE_URL (or POSTGRES_URL) is not configured.');
        process.exitCode = 1;
        return;
    }
    const pool = getPool();
    if (!pool) {
        console.error('[merklex/backend] Failed to create PostgreSQL pool.');
        process.exitCode = 1;
        return;
    }
    await ensureSchema(pool);
    console.log('[merklex/backend] PostgreSQL schema migrated cleanly.');
    await closePool();
}

void run().catch((err) => {
    console.error('[merklex/backend] Migration failed:', err);
    process.exitCode = 1;
});

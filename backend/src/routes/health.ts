import { Router } from 'express';
import type { DbClient } from '../types.js';

export interface HealthRouteDeps {
    getDb: () => DbClient | null;
    isFirebaseReady: () => boolean;
}

export function createHealthRouter(deps: HealthRouteDeps): Router {
    const router = Router();
    router.get('/health', async (_req, res) => {
        const db = deps.getDb();
        let database: 'unconfigured' | 'connected' | 'error' = db ? 'error' : 'unconfigured';
        let dbError: string | undefined;
        if (db) {
            try {
                await db.query('SELECT 1');
                database = 'connected';
            } catch (err) {
                database = 'error';
                dbError = err instanceof Error ? err.message : 'Database ping failed';
            }
        }
        res.json({
            ok: database !== 'error',
            service: '@merklex/backend',
            database,
            ...(dbError ? { dbError } : {}),
            firebaseConfigured: deps.isFirebaseReady(),
            timestamp: new Date().toISOString(),
        });
    });
    return router;
}

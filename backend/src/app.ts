import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { isFirebaseAdminConfigured, verifyFirebaseToken } from './auth/firebase.js';
import { loadEnv } from './config/env.js';
import { getPool } from './db/pool.js';
import { requireAuth, type TokenVerifier } from './middleware/auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createHealthRouter } from './routes/health.js';
import { createMarketRouter } from './routes/market.js';
import { createLayoutsRouter } from './routes/layouts.js';
import { createUserDataRouter } from './routes/userData.js';
import { createWorkspaceRouter } from './routes/workspace.js';
import type { DbClient } from './types.js';

export interface AppDeps {
    getDb?: () => DbClient | null;
    verifyToken?: TokenVerifier;
    isFirebaseReady?: () => boolean;
    marketFetcher?: typeof fetch;
}

export function createApp(deps: AppDeps = {}): express.Express {
    const env = loadEnv();
    const getDb = deps.getDb ?? getPool;
    const verifyToken = deps.verifyToken ?? verifyFirebaseToken;
    const isFirebaseReady = deps.isFirebaseReady ?? isFirebaseAdminConfigured;

    const app = express();
    app.disable('x-powered-by');
    app.use(
        cors({
            origin: env.corsOrigins,
            credentials: true,
        }),
    );
    app.use(express.json({ limit: '10mb' }));

    app.use('/api', createHealthRouter({ getDb, isFirebaseReady }));
    app.use('/api', createMarketRouter({ fetcher: deps.marketFetcher }));

    const authGuard = requireAuth({ getDb, verifyToken, isFirebaseReady });
    app.use('/api/auth', authGuard, createAuthRouter({ getDb }));
    app.use('/api/workspace', authGuard, createWorkspaceRouter({ getDb }));
    app.use('/api/layouts', authGuard, createLayoutsRouter({ getDb }));
    app.use('/api/user-data', authGuard, createUserDataRouter({ getDb }));

    app.use('/api/*', (_req, res) => {
        res.status(404).json({ error: 'API route not found' });
    });

    app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
        const message = err instanceof Error ? err.message : 'Internal server error';
        res.status(500).json({ error: message });
    });

    return app;
}

const app = createApp();
export default app;

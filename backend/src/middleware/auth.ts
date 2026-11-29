import type { NextFunction, Request, Response } from 'express';
import { ensureSchema } from '../db/pool.js';
import type { DbClient, VerifiedUser } from '../types.js';

export interface AuthenticatedRequest extends Request {
    user?: VerifiedUser;
}

export type TokenVerifier = (idToken: string) => Promise<VerifiedUser>;

export interface AuthMiddlewareDeps {
    getDb: () => DbClient | null;
    verifyToken: TokenVerifier;
    isFirebaseReady: () => boolean;
}

export function requireAuth(deps: AuthMiddlewareDeps) {
    return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
        if (!deps.isFirebaseReady()) {
            res.status(503).json({
                error: 'Firebase Admin is not configured on the server yet.',
                code: 'FIREBASE_NOT_CONFIGURED',
            });
            return;
        }
        const header = req.header('authorization');
        if (!header || !header.startsWith('Bearer ')) {
            res.status(401).json({ error: 'Missing Bearer authorization token.', code: 'UNAUTHORIZED' });
            return;
        }
        const token = header.slice('Bearer '.length).trim();
        if (!token) {
            res.status(401).json({ error: 'Empty authorization token.', code: 'UNAUTHORIZED' });
            return;
        }
        try {
            const user = await deps.verifyToken(token);
            const db = deps.getDb();
            if (!db) {
                res.status(503).json({
                    error: 'PostgreSQL DATABASE_URL is not configured yet.',
                    code: 'DATABASE_NOT_CONFIGURED',
                });
                return;
            }
            await ensureSchema(db);
            await db.query(
                `INSERT INTO users (uid, email, display_name, photo_url, provider)
                 VALUES ($1, $2, $3, $4, $5)
                 ON CONFLICT (uid) DO UPDATE SET
                   email = COALESCE(EXCLUDED.email, users.email),
                   display_name = COALESCE(EXCLUDED.display_name, users.display_name),
                   photo_url = COALESCE(EXCLUDED.photo_url, users.photo_url),
                   provider = EXCLUDED.provider,
                   updated_at = NOW()`,
                [user.uid, user.email, user.name, user.photoURL, user.provider],
            );
            req.user = user;
            next();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Invalid token';
            res.status(401).json({ error: message, code: 'INVALID_TOKEN' });
        }
    };
}

import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import type { DbClient, VerifiedUser } from '../types.js';

export type RouteDeps = {
    getDb: () => DbClient | null;
};

export function asyncHandler(
    fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
    return (req: Request, res: Response, next: NextFunction): void => {
        void fn(req as AuthenticatedRequest, res, next).catch(next);
    };
}

export function cleanScope(raw: string | undefined, fallback = 'vela-workspace'): string {
    const trimmed = (raw ?? '').trim();
    return trimmed.slice(0, 120) || fallback;
}

export function requireAuthContext(req: AuthenticatedRequest, deps: RouteDeps, res: Response): { user: VerifiedUser; db: DbClient } | null {
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
        return null;
    }
    const db = deps.getDb();
    if (!db) {
        res.status(503).json({ error: 'Database unavailable', code: 'DATABASE_NOT_CONFIGURED' });
        return null;
    }
    return { user: req.user, db };
}

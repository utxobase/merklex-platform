import { Router } from 'express';
import { asyncHandler, requireAuthContext, type RouteDeps } from './shared.js';

interface UserRow {
    uid: string;
    email: string | null;
    display_name: string | null;
    photo_url: string | null;
    provider: string;
}

export function createAuthRouter(deps: RouteDeps): Router {
    const router = Router();

    router.get(
        '/me',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const result = await ctx.db.query<UserRow>(
                'SELECT uid, email, display_name, photo_url, provider FROM users WHERE uid = $1',
                [ctx.user.uid],
            );
            const row = result.rows[0];
            res.json({
                user: row
                    ? {
                          uid: row.uid,
                          email: row.email ?? '',
                          name: row.display_name ?? row.email ?? 'Trader',
                          photoURL: row.photo_url,
                          provider: row.provider === 'google' ? 'google' : 'credentials',
                      }
                    : {
                          uid: ctx.user.uid,
                          email: ctx.user.email ?? '',
                          name: ctx.user.name ?? ctx.user.email ?? 'Trader',
                          photoURL: ctx.user.photoURL,
                          provider: ctx.user.provider,
                      },
            });
        }),
    );

    router.put(
        '/profile',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const body = (req.body ?? {}) as Record<string, unknown>;
            const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : null;
            const photoURL = typeof body.photoURL === 'string' ? body.photoURL.trim().slice(0, 512) : null;
            const result = await ctx.db.query<UserRow>(
                `UPDATE users
                 SET display_name = COALESCE($2, display_name),
                     photo_url = COALESCE($3, photo_url),
                     updated_at = NOW()
                 WHERE uid = $1
                 RETURNING uid, email, display_name, photo_url, provider`,
                [ctx.user.uid, name, photoURL],
            );
            const row = result.rows[0];
            res.json({
                user: {
                    uid: row?.uid ?? ctx.user.uid,
                    email: row?.email ?? ctx.user.email ?? '',
                    name: row?.display_name ?? name ?? ctx.user.name ?? 'Trader',
                    photoURL: row?.photo_url ?? photoURL ?? ctx.user.photoURL,
                    provider: (row?.provider ?? ctx.user.provider) === 'google' ? 'google' : 'credentials',
                },
            });
        }),
    );

    return router;
}

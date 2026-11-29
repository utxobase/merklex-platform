import { Router } from 'express';
import { asyncHandler, cleanScope, requireAuthContext, type RouteDeps } from './shared.js';

interface UserDataRow {
    payload_json: unknown;
    updated_at: string | Date;
}

export function createUserDataRouter(deps: RouteDeps): Router {
    const router = Router();

    router.get(
        '/:namespace',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const namespace = cleanScope(req.params.namespace, 'default');
            const result = await ctx.db.query<UserDataRow>(
                'SELECT payload_json, updated_at FROM user_data WHERE user_uid = $1 AND namespace = $2',
                [ctx.user.uid, namespace],
            );
            const row = result.rows[0];
            res.json({
                namespace,
                payload: row ? row.payload_json : null,
                updatedAt: row ? new Date(row.updated_at).toISOString() : null,
            });
        }),
    );

    router.put(
        '/:namespace',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const namespace = cleanScope(req.params.namespace, 'default');
            const body = (req.body ?? {}) as { payload?: unknown };
            if (body.payload === undefined) {
                res.status(400).json({ error: 'Request body must include payload.' });
                return;
            }
            const result = await ctx.db.query<UserDataRow>(
                `INSERT INTO user_data (user_uid, namespace, payload_json, updated_at)
                 VALUES ($1, $2, $3::jsonb, NOW())
                 ON CONFLICT (user_uid, namespace) DO UPDATE SET
                   payload_json = EXCLUDED.payload_json,
                   updated_at = NOW()
                 RETURNING payload_json, updated_at`,
                [ctx.user.uid, namespace, JSON.stringify(body.payload)],
            );
            const row = result.rows[0];
            res.json({
                namespace,
                payload: row?.payload_json ?? body.payload,
                updatedAt: row ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
            });
        }),
    );

    router.delete(
        '/:namespace',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const namespace = cleanScope(req.params.namespace, 'default');
            await ctx.db.query('DELETE FROM user_data WHERE user_uid = $1 AND namespace = $2', [ctx.user.uid, namespace]);
            res.json({ ok: true, namespace });
        }),
    );

    return router;
}

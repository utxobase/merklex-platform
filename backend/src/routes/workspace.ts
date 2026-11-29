import { Router } from 'express';
import { asyncHandler, cleanScope, requireAuthContext, type RouteDeps } from './shared.js';

interface WorkspaceRow {
    state_json: unknown;
    updated_at: string | Date;
}

export function createWorkspaceRouter(deps: RouteDeps): Router {
    const router = Router();

    router.get(
        '/:scope',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            const result = await ctx.db.query<WorkspaceRow>(
                'SELECT state_json, updated_at FROM workspace_states WHERE user_uid = $1 AND scope = $2',
                [ctx.user.uid, scope],
            );
            const row = result.rows[0];
            res.json({
                scope,
                state: row ? row.state_json : null,
                updatedAt: row ? new Date(row.updated_at).toISOString() : null,
            });
        }),
    );

    router.put(
        '/:scope',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            const body = (req.body ?? {}) as { state?: unknown };
            if (!body.state || typeof body.state !== 'object') {
                res.status(400).json({ error: 'Request body must include a valid workspace state object.' });
                return;
            }
            const result = await ctx.db.query<WorkspaceRow>(
                `INSERT INTO workspace_states (user_uid, scope, state_json, updated_at)
                 VALUES ($1, $2, $3::jsonb, NOW())
                 ON CONFLICT (user_uid, scope) DO UPDATE SET
                   state_json = EXCLUDED.state_json,
                   updated_at = NOW()
                 RETURNING state_json, updated_at`,
                [ctx.user.uid, scope, JSON.stringify(body.state)],
            );
            const row = result.rows[0];
            res.json({
                scope,
                state: row?.state_json ?? body.state,
                updatedAt: row ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
            });
        }),
    );

    router.delete(
        '/:scope',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            await ctx.db.query('DELETE FROM workspace_states WHERE user_uid = $1 AND scope = $2', [ctx.user.uid, scope]);
            res.json({ ok: true, scope });
        }),
    );

    return router;
}

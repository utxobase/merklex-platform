import { Router } from 'express';
import { asyncHandler, cleanScope, requireAuthContext, type RouteDeps } from './shared.js';

interface LayoutRow {
    id: string;
    name: string;
    state_json: unknown;
    meta_json: unknown;
    updated_at: string | number;
    is_active: boolean;
}

function mapLayoutRow(row: LayoutRow) {
    return {
        id: row.id,
        name: row.name,
        state: row.state_json,
        meta: row.meta_json,
        updatedAt: Number(row.updated_at),
    };
}

export function createLayoutsRouter(deps: RouteDeps): Router {
    const router = Router();

    router.get(
        '/:scope',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            const result = await ctx.db.query<LayoutRow>(
                `SELECT id, name, state_json, meta_json, updated_at, is_active
                 FROM saved_layouts
                 WHERE user_uid = $1 AND scope = $2
                 ORDER BY updated_at DESC`,
                [ctx.user.uid, scope],
            );
            const activeRow = result.rows.find((r) => r.is_active);
            res.json({
                scope,
                activeId: activeRow?.id ?? null,
                layouts: result.rows.map(mapLayoutRow),
            });
        }),
    );

    router.put(
        '/:scope',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            const body = (req.body ?? {}) as { activeId?: unknown; layouts?: unknown[] };
            const list = Array.isArray(body.layouts) ? body.layouts : [];
            const activeId = typeof body.activeId === 'string' ? body.activeId : null;

            await ctx.db.query('DELETE FROM saved_layouts WHERE user_uid = $1 AND scope = $2', [ctx.user.uid, scope]);

            for (const raw of list) {
                if (!raw || typeof raw !== 'object') continue;
                const item = raw as Record<string, unknown>;
                if (typeof item.id !== 'string' || typeof item.name !== 'string' || !item.state || typeof item.state !== 'object') continue;
                const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? Math.trunc(item.updatedAt) : Date.now();
                const meta = item.meta && typeof item.meta === 'object' ? item.meta : {};
                await ctx.db.query(
                    `INSERT INTO saved_layouts (id, user_uid, scope, name, state_json, meta_json, updated_at, is_active)
                     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8)`,
                    [item.id, ctx.user.uid, scope, item.name, JSON.stringify(item.state), JSON.stringify(meta), updatedAt, item.id === activeId],
                );
            }

            res.json({ ok: true, scope, count: list.length, activeId });
        }),
    );

    router.post(
        '/:scope',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            const body = (req.body ?? {}) as Record<string, unknown>;
            const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `layout-${Date.now().toString(36)}`;
            const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Layout';
            if (!body.state || typeof body.state !== 'object') {
                res.status(400).json({ error: 'Layout state is required.' });
                return;
            }
            const meta = body.meta && typeof body.meta === 'object' ? body.meta : {};
            const updatedAt = typeof body.updatedAt === 'number' && Number.isFinite(body.updatedAt) ? Math.trunc(body.updatedAt) : Date.now();
            const isActive = body.active !== false;

            if (isActive) {
                await ctx.db.query('UPDATE saved_layouts SET is_active = FALSE WHERE user_uid = $1 AND scope = $2', [ctx.user.uid, scope]);
            }

            const result = await ctx.db.query<LayoutRow>(
                `INSERT INTO saved_layouts (id, user_uid, scope, name, state_json, meta_json, updated_at, is_active)
                 VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8)
                 ON CONFLICT (user_uid, scope, id) DO UPDATE SET
                   name = EXCLUDED.name,
                   state_json = EXCLUDED.state_json,
                   meta_json = EXCLUDED.meta_json,
                   updated_at = EXCLUDED.updated_at,
                   is_active = EXCLUDED.is_active
                 RETURNING id, name, state_json, meta_json, updated_at, is_active`,
                [id, ctx.user.uid, scope, name, JSON.stringify(body.state), JSON.stringify(meta), updatedAt, isActive],
            );
            res.status(201).json({ layout: mapLayoutRow(result.rows[0]!) });
        }),
    );

    router.patch(
        '/:scope/active',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            const activeId = typeof (req.body as { activeId?: unknown } | undefined)?.activeId === 'string'
                ? (req.body as { activeId: string }).activeId
                : null;
            await ctx.db.query('UPDATE saved_layouts SET is_active = FALSE WHERE user_uid = $1 AND scope = $2', [ctx.user.uid, scope]);
            if (activeId) {
                await ctx.db.query(
                    'UPDATE saved_layouts SET is_active = TRUE WHERE user_uid = $1 AND scope = $2 AND id = $3',
                    [ctx.user.uid, scope, activeId],
                );
            }
            res.json({ ok: true, scope, activeId });
        }),
    );

    router.delete(
        '/:scope/:id',
        asyncHandler(async (req, res) => {
            const ctx = requireAuthContext(req, deps, res);
            if (!ctx) return;
            const scope = cleanScope(req.params.scope);
            const id = (req.params.id ?? '').trim();
            await ctx.db.query(
                'DELETE FROM saved_layouts WHERE user_uid = $1 AND scope = $2 AND id = $3',
                [ctx.user.uid, scope, id],
            );
            res.json({ ok: true, scope, id });
        }),
    );

    return router;
}

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createMarketService } from '../backend/src/market-service';

/**
 * Vite dev middleware mounting `/api/market/*` backed by free public APIs
 * (SEC EDGAR, Yahoo Finance, Nasdaq, FRED, US Treasury, CFTC, ApeWisdom),
 * so Playground (`npm run playground`) and standalone frontend dev work
 * with live market data without running a separate backend process.
 */
export function viteMarketApi() {
    const service = createMarketService();
    return {
        name: 'vela-market-api',
        configureServer(server: {
            middlewares: {
                use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
            };
        }) {
            server.middlewares.use(async (req, res, next) => {
                const rawUrl = req.url ?? '';
                if (!rawUrl.startsWith('/api/market/')) {
                    next();
                    return;
                }
                try {
                    const url = new URL(rawUrl, 'http://localhost');
                    const out = await service.dispatch(url.pathname, url.searchParams, req.headers);
                    if (!out) {
                        next();
                        return;
                    }
                    if (out.rawBody && out.contentType) {
                        res.statusCode = out.status;
                        res.setHeader('Content-Type', out.contentType);
                        res.setHeader('Cache-Control', 'public, max-age=86400');
                        res.setHeader('Access-Control-Allow-Origin', '*');
                        res.end(Buffer.from(out.rawBody));
                        return;
                    }
                    res.statusCode = out.status;
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.setHeader('Cache-Control', 'no-store');
                    res.end(JSON.stringify(out.body));
                } catch (err) {
                    res.statusCode = 502;
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Market proxy error' }));
                }
            });
        },
    };
}

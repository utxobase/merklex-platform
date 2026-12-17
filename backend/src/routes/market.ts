import { Router } from 'express';
import {
    createMarketService,
    type FinancialPeriodRow,
    type MarketBar,
    type MarketHttpResult,
    type MarketServiceDeps,
    type SecFilingEntry,
    type StockUniverseItem,
} from '../market-service.js';

export type { FinancialPeriodRow, MarketBar, MarketHttpResult, SecFilingEntry, StockUniverseItem };
export type MarketRouteDeps = MarketServiceDeps;

export function createMarketRouter(deps: MarketRouteDeps = {}): Router {
    const router = Router();
    const service = createMarketService(deps);

    const send = (
        res: {
            status: (code: number) => { json: (body: unknown) => void; send: (buf: Buffer) => void };
            setHeader: (name: string, val: string) => void;
        },
        out: MarketHttpResult,
    ): void => {
        if (out.rawBody && out.contentType) {
            res.setHeader('Content-Type', out.contentType);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.status(out.status).send(Buffer.from(out.rawBody));
            return;
        }
        res.status(out.status).json(out.body);
    };

    router.get('/market/stocks/logo', async (req, res) => {
        send(res, await service.getLogoResponse(String(req.query.ticker ?? '')));
    });

    router.get('/market/stocks/universe', async (_req, res) => {
        send(res, await service.getUniverseResponse());
    });

    router.get('/market/stocks/bars', async (req, res) => {
        send(
            res,
            await service.getBarsResponse(
                String(req.query.ticker ?? 'AAPL'),
                String(req.query.tf ?? 'D'),
                req.query.limit,
                req.headers,
                req.query.from,
                req.query.to,
            ),
        );
    });

    router.get('/market/stocks/quote', async (req, res) => {
        send(res, await service.getQuoteResponse(String(req.query.ticker ?? 'AAPL')));
    });

    router.get('/market/research/filings', async (req, res) => {
        send(res, await service.getFilingsResponse(String(req.query.ticker ?? 'AAPL')));
    });

    router.get('/market/research/financials', async (req, res) => {
        send(res, await service.getFinancialsResponse(String(req.query.ticker ?? 'AAPL')));
    });

    router.get('/market/research/screener', async (_req, res) => {
        send(res, await service.getScreenerResponse());
    });

    router.get('/market/research/macro', async (_req, res) => {
        send(res, await service.getMacroResponse());
    });

    router.get('/market/research/valuations', async (_req, res) => {
        send(res, await service.getValuationsResponse());
    });

    router.get('/market/research/bundle', async (req, res) => {
        send(res, await service.getBundleResponse(String(req.query.ticker ?? 'AAPL'), req.headers));
    });

    return router;
}

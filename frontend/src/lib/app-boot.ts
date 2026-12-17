import { COMMUNITY_INDICATORS, type Vela } from '@luxalgo/vela';
import { BinanceProvider } from '@luxalgo/vela/providers/binance';
import { CoinbaseProvider } from '@luxalgo/vela/providers/coinbase';
import { HyperliquidProvider } from '@luxalgo/vela/providers/hyperliquid';
import { StocksProvider } from '@luxalgo/vela/providers/stocks';
import { PineWorkerEngine } from '@luxalgo/vela-pinets';
import {
    registerCoinglassPanel,
    registerEventsPanel,
    registerHyperliquidPanel,
    registerNewsPanel,
    registerPineEditorPanel,
    registerWatchlistPanel,
    registerGeminiPanel,
    registerPlaygroundLink,
    registerChristmasSnow,
    registerEasterBunny,
    registerMedusaDraw,
} from '@luxalgo/vela/widget';
import { VelaWorkspace, type VelaWorkspaceOptions } from '@luxalgo/vela/workspace';
import { createCloudSyncCoordinator } from './cloud-storage';
import { DemoEngine } from './demo-engine';
import { createFirebaseAuthAdapter } from './firebase';
import { addSampleMarks } from './marks';

let panelsRegistered = false;

function ensurePanelsRegistered(): void {
    if (panelsRegistered) return;
    panelsRegistered = true;
    registerWatchlistPanel();
    registerPineEditorPanel();
    const geminiKey = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_GEMINI_API_KEY;
    registerNewsPanel();
    registerEventsPanel({ geminiApiKey: geminiKey });
    registerHyperliquidPanel();
    registerCoinglassPanel();
    registerGeminiPanel({
        apiKey: geminiKey,
        claudeApiKey: (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_CLAUDE_API_KEY,
    });
    registerPlaygroundLink();
    registerChristmasSnow();
    registerEasterBunny();
    registerMedusaDraw();
}

export interface BootSurfaceOptions {
    container: string | HTMLElement;
    persistKey: string;
    layout: VelaWorkspaceOptions['layout'];
    cells?: VelaWorkspaceOptions['cells'];
}

/**
 * Boot either the single-chart (`layout: false`) or multi-chart workspace surface with live
 * market feeds, Pine Script + Demo engines, Firebase Auth, and Postgres cloud sync.
 */
export function bootMerklexSurface(opts: BootSurfaceOptions): VelaWorkspace {
    ensurePanelsRegistered();
    const auth = createFirebaseAuthAdapter();
    const cloud = createCloudSyncCoordinator(opts.persistKey, auth);

    const ws = new VelaWorkspace(opts.container, {
        layout: opts.layout,
        symbol: 'BTCUSDT',
        timeframe: '60',
        ...(opts.cells ? { cells: opts.cells } : {}),
        providers: {
            binance: () => new BinanceProvider(),
            coinbase: () => new CoinbaseProvider(),
            hyperliquid: () => new HyperliquidProvider(),
            stocks: () => new StocksProvider(),
        },
        engines: {
            pine: () => new PineWorkerEngine(),
            demo: () => new DemoEngine(),
        },
        defaultLanguage: 'pine',
        indicators: [...COMMUNITY_INDICATORS],
        live: true,
        theme: 'dark',
        autofocus: true,
        persist: opts.persistKey,
        storage: cloud.storage,
        auth,
        settings: { hidden: ['advanced'] },
        sidebar: true,
        pineEditor: false,
        animations: { zoom: true, pan: true, liveBar: true },
        bars: 5000,
    });

    const detachCloud = cloud.attach(ws);
    window.addEventListener('beforeunload', detachCloud, { once: true });

    const syncShellTheme = (t: { background: string }): void => {
        document.body.style.background = t.background;
    };
    for (const cell of ws.cells()) cell.chart.on('theme:changed', syncShellTheme);
    ws.on('cell:created', ({ id }) => ws.cell(id)?.chart.on('theme:changed', syncShellTheme));

    const seedMarks = (chart: Vela): void => {
        void chart.ready().then(() => addSampleMarks(chart));
    };
    for (const cell of ws.cells()) seedMarks(cell.chart);
    ws.on('cell:created', ({ id }) => {
        const cell = ws.cell(id);
        if (cell) seedMarks(cell.chart);
    });

    (window as unknown as { __ws: VelaWorkspace }).__ws = ws;
    return ws;
}

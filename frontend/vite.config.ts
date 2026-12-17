import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { velaUiSource } from '../scripts/vela-ui-source.mjs';
import { viteMarketApi } from '../scripts/vite-market-api';

export default defineConfig({
    plugins: [velaUiSource(), viteMarketApi()],
    resolve: {
        alias: {
            '@luxalgo/vela/widget': resolve(__dirname, '../src/widget/index.ts'),
            '@luxalgo/vela/workspace': resolve(__dirname, '../src/workspace/index.ts'),
            '@luxalgo/vela/plugin': resolve(__dirname, '../src/plugin.ts'),
            '@luxalgo/vela/ui': resolve(__dirname, '../src/ui/index.ts'),
            '@luxalgo/vela/providers/binance': resolve(__dirname, '../src/data/providers/binance/index.ts'),
            '@luxalgo/vela/providers/coinbase': resolve(__dirname, '../src/data/providers/coinbase/index.ts'),
            '@luxalgo/vela/providers/hyperliquid': resolve(__dirname, '../src/data/providers/hyperliquid/index.ts'),
            '@luxalgo/vela/providers/stocks': resolve(__dirname, '../src/data/providers/stocks/index.ts'),
            '@luxalgo/vela': resolve(__dirname, '../src/index.ts'),
        },
    },
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: process.env.VITE_DEV_API_PROXY ?? 'http://localhost:4000',
                changeOrigin: true,
            },
        },
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {
            input: {
                main: resolve(__dirname, 'index.html'),
                workspace: resolve(__dirname, 'workspace.html'),
                widget: resolve(__dirname, 'widget.html'),
            },
        },
    },
});

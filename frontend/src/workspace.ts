import { bootMerklexSurface } from './lib/app-boot';

bootMerklexSurface({
    container: '#workspace',
    persistKey: 'vela-workspace',
    layout: '4',
    cells: {
        btc: { symbol: 'BTCUSDT', timeframe: '60' },
        eth: { symbol: 'ETHUSDT', timeframe: '15' },
        sol: { symbol: 'SOLUSDT', timeframe: '240' },
        bnb: { symbol: 'BNBUSDT', timeframe: 'D' },
    },
});

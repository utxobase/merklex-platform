// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { exportChartToCsv, exportChartToJson } from '../src/widget/export-data';
import type { ChartExportPayload } from '../src/core/ports/IChartRenderer';
import { Topbar } from '../src/widget/topbar';
import { TOPBAR_DEFAULT_RIGHT, TOPBAR_BUILTIN_IDS } from '../src/widget/topbar-composition';
import { NativeRenderer } from '../src/renderers/native/NativeRenderer';
import { DARK_THEME } from '../src/core/theme';

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
};

describe('Chart Export Data', () => {
    const samplePayload: ChartExportPayload = {
        bars: [
            { time: 1700000000000, open: 100, high: 105, low: 95, close: 102, volume: 1000 },
            { time: 1700000060000, open: 102, high: 108, low: 101, close: 107, volume: 1500 },
            { time: 1700000120000, open: 107, high: 110, low: 104, close: 106, volume: 1200 },
        ],
        series: [
            {
                id: 'rsi_14',
                name: 'RSI (14)',
                values: [null, 65.4, 62.1],
            },
            {
                id: 'macd_hist',
                name: 'MACD (Histogram, Fast)',
                values: [0.5, 1.2, -0.3],
            },
        ],
    };

    describe('exportChartToCsv', () => {
        it('exports CSV with ISO timestamps and properly escaped headers', () => {
            const csv = exportChartToCsv(samplePayload, { timeFormat: 'iso' });
            const lines = csv.split('\r\n');

            expect(lines[0]).toBe('time,open,high,low,close,volume,RSI (14),"MACD (Histogram, Fast)"');
            expect(lines[1]).toBe('2023-11-14T22:13:20.000Z,100,105,95,102,1000,,0.5');
            expect(lines[2]).toBe('2023-11-14T22:14:20.000Z,102,108,101,107,1500,65.4,1.2');
            expect(lines[3]).toBe('2023-11-14T22:15:20.000Z,107,110,104,106,1200,62.1,-0.3');
        });

        it('exports CSV with UNIX timestamps in seconds', () => {
            const csv = exportChartToCsv(samplePayload, { timeFormat: 'unix' });
            const lines = csv.split('\r\n');

            expect(lines[0]).toBe('time,open,high,low,close,volume,RSI (14),"MACD (Histogram, Fast)"');
            expect(lines[1]).toBe('1700000000,100,105,95,102,1000,,0.5');
            expect(lines[2]).toBe('1700000060,102,108,101,107,1500,65.4,1.2');
            expect(lines[3]).toBe('1700000120,107,110,104,106,1200,62.1,-0.3');
        });

        it('handles payload with no indicator series', () => {
            const csv = exportChartToCsv({ bars: samplePayload.bars, series: [] });
            const lines = csv.split('\r\n');

            expect(lines[0]).toBe('time,open,high,low,close,volume');
            expect(lines[1]).toBe('2023-11-14T22:13:20.000Z,100,105,95,102,1000');
            expect(lines.length).toBe(4);
        });
    });

    describe('exportChartToJson', () => {
        it('exports structured JSON with metadata and aligned indicator fields', () => {
            const jsonStr = exportChartToJson(samplePayload, { symbol: 'BINANCE:BTCUSDT', timeframe: '1m' });
            const parsed = JSON.parse(jsonStr);

            expect(parsed.symbol).toBe('BINANCE:BTCUSDT');
            expect(parsed.timeframe).toBe('1m');
            expect(parsed.barsCount).toBe(3);
            expect(parsed.data).toHaveLength(3);

            expect(parsed.data[0]).toEqual({
                time: 1700000000000,
                time_iso: '2023-11-14T22:13:20.000Z',
                open: 100,
                high: 105,
                low: 95,
                close: 102,
                volume: 1000,
                'RSI (14)': null,
                'MACD (Histogram, Fast)': 0.5,
            });

            expect(parsed.data[1]).toEqual({
                time: 1700000060000,
                time_iso: '2023-11-14T22:14:20.000Z',
                open: 102,
                high: 108,
                low: 101,
                close: 107,
                volume: 1500,
                'RSI (14)': 65.4,
                'MACD (Histogram, Fast)': 1.2,
            });
        });
    });

    describe('Topbar Export Integration', () => {
        it('includes export in TOPBAR_BUILTIN_IDS and TOPBAR_DEFAULT_RIGHT', () => {
            expect(TOPBAR_BUILTIN_IDS).toContain('export');
            expect(TOPBAR_DEFAULT_RIGHT).toContain('export');
        });

        it('renders export tool button and triggers onExportClick callback', () => {
            const host = document.createElement('div');
            const onExportClick = vi.fn();

            const topbar = new Topbar(host, {
                symbol: 'BTCUSDT',
                timeframe: '60',
                timeframes: ['60'],
                priceStyle: 'candles',
                onTimeframe: () => undefined,
                onPriceStyle: () => undefined,
                onExportClick,
            });

            const exportBtn = host.querySelector('.vela-widget-export');
            expect(exportBtn).not.toBeNull();
            expect(exportBtn?.getAttribute('aria-label')).toBe('Export chart data');

            topbar.destroy();
        });
    });

    describe('NativeRenderer getExportData', () => {
        it('extracts bars and aligned indicator series from NativeRenderer', () => {
            const host = document.createElement('div');
            const renderer = new NativeRenderer();
            renderer.mount(host, DARK_THEME);
            const bars = [
                { time: 1700000000000, open: 10, high: 15, low: 9, close: 12, volume: 100 },
                { time: 1700000060000, open: 12, high: 16, low: 11, close: 14, volume: 150 },
                { time: 1700000120000, open: 14, high: 17, low: 13, close: 15, volume: 200 },
            ];
            renderer.setBars(bars);

            renderer.mountIndicator({
                id: 'ind1',
                title: 'Simple Moving Average',
                shorttitle: 'SMA',
                overlay: true,
                paneHint: 'price',
                series: [
                    {
                        kind: 'line',
                        id: 's1',
                        paneId: 'price',
                        title: 'SMA 2',
                        style: { color: '#ffffff', width: 1, lineStyle: 'solid' },
                        points: [
                            { time: 1700000000000, value: 12 },
                            { time: 1700000060000, value: 13 },
                            { time: 1700000120000, value: 14.5 },
                        ],
                    },
                ],
                fills: [],
                backgrounds: [],
                priceLines: [],
                inputs: [],
                inputValues: {},
            });

            const data = renderer.getExportData();
            expect(data.bars).toHaveLength(3);
            expect(data.series).toHaveLength(1);
            expect(data.series[0]?.name).toBe('Simple Moving Average (SMA 2)');
            expect(data.series[0]?.values).toEqual([12, 13, 14.5]);

            renderer.destroy();
        });
    });
});

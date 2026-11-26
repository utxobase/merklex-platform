// Chart data exporter — formats OHLCV bars and aligned indicator series
// into CSV or JSON, and triggers client file download in the browser.
import type { ChartExportPayload } from '../core/ports/IChartRenderer';

export interface CsvExportOptions {
    /** Whether `time` column uses ISO 8601 strings or Unix epoch seconds. Default `'iso'`. */
    timeFormat?: 'iso' | 'unix';
}

export interface JsonExportMeta {
    symbol?: string;
    timeframe?: string;
}

function escapeCsvCell(val: unknown): string {
    if (val == null) return '';
    const s = String(val);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Format chart bars and indicator outputs as CSV text. */
export function exportChartToCsv(payload: ChartExportPayload, options?: CsvExportOptions): string {
    const timeFormat = options?.timeFormat ?? 'iso';
    const headers = ['time', 'open', 'high', 'low', 'close', 'volume', ...payload.series.map((s) => s.name)];
    const lines: string[] = [headers.map(escapeCsvCell).join(',')];

    for (let i = 0; i < payload.bars.length; i++) {
        const bar = payload.bars[i]!;
        const timeCell = timeFormat === 'unix' ? Math.floor(bar.time / 1000) : new Date(bar.time).toISOString();
        const row = [
            timeCell,
            bar.open,
            bar.high,
            bar.low,
            bar.close,
            bar.volume != null ? bar.volume : '',
            ...payload.series.map((s) => (s.values[i] != null ? s.values[i] : '')),
        ];
        lines.push(row.map(escapeCsvCell).join(','));
    }

    return lines.join('\r\n');
}

/** Format chart bars and indicator outputs as structured JSON. */
export function exportChartToJson(payload: ChartExportPayload, meta?: JsonExportMeta): string {
    const records = payload.bars.map((bar, i) => {
        const item: Record<string, unknown> = {
            time: bar.time,
            time_iso: new Date(bar.time).toISOString(),
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.close,
            volume: bar.volume ?? null,
        };
        for (const s of payload.series) {
            item[s.name] = s.values[i] ?? null;
        }
        return item;
    });

    return JSON.stringify(
        {
            symbol: meta?.symbol ?? '',
            timeframe: meta?.timeframe ?? '',
            barsCount: payload.bars.length,
            data: records,
        },
        null,
        2,
    );
}

/** Trigger client download of text content as a file attachment. */
export function triggerFileDownload(doc: Document, content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    let url: string;
    let shouldRevoke = false;
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        url = URL.createObjectURL(blob);
        shouldRevoke = true;
    } else {
        url = `data:${mimeType};charset=utf-8,${encodeURIComponent(content)}`;
    }
    const a = doc.createElement('a');
    a.href = url;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    if (shouldRevoke) {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

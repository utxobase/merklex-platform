// @vitest-environment jsdom
// Gemini AI right-sidebar panel: registration/order, BYOK localStorage persistence,
// live chart context serialization, multi-turn chat, and REST request contract.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import {
    CLAUDE_MODELS,
    GEMINI_MODELS,
    defaultGenerateClaudeContent,
    defaultGenerateContent,
    defaultGenerateGeminiContent,
    registerGeminiPanel,
    type GeminiRequestParams,
} from '../src/widget/gemini';
import { readPineEditor, registerPineEditorPanel, writePineEditor } from '../src/widget/pine-editor-panel';

function makeMemoryStorage(): Storage {
    const map = new Map<string, string>();
    return {
        get length() {
            return map.size;
        },
        clear() {
            map.clear();
        },
        getItem(k: string) {
            return map.has(k) ? map.get(k)! : null;
        },
        key(index: number) {
            return [...map.keys()][index] ?? null;
        },
        removeItem(k: string) {
            map.delete(k);
        },
        setItem(k: string, v: string) {
            map.set(k, String(v));
        },
    };
}

let memStorage: Storage;
beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

beforeEach(() => {
    memStorage = makeMemoryStorage();
    vi.stubGlobal('localStorage', memStorage);
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    document.head.replaceChildren();
});

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

describe('Gemini AI right-sidebar panel', () => {
    it('mounts in the right sidebar, enforces API key persistence, and sends prompts with live chart context', async () => {
        expect(GEMINI_MODELS.map((m) => m.id)).toEqual([
            'gemini-3.5-flash',
            'gemini-3.5-flash-lite',
            'gemini-4-hydrogen',
        ]);
        // Stale removed 2.x/2.5 storage falls back cleanly to Gemini 3.5 Flash.
        localStorage.setItem('vela-gemini-model-v1', 'gemini-2.5-flash');

        const calls: GeminiRequestParams[] = [];
        disposers.push(
            registerGeminiPanel({
                generateContent: async (params) => {
                    calls.push(params);
                    return [
                        'Look at **Resistance** near `102500`.',
                        '![Chart snapshot](https://example.com/setup.png)',
                        '```mermaid\nflowchart TD\nA[Scan] -->|RSI < 30| B{Signal} -->|Yes| C((Buy))\n```',
                        '```chart\n{"type":"bar","title":"Volume","labels":["Mon","Tue"],"series":[{"name":"BTC","values":[10,25]}]}\n```',
                        '```pine\nindicator("S/R")\n```',
                    ].join('\n\n');
                },
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:BTCUSDT',
            providers: {
                mock: () => ({
                    getBars: async () => [
                        { time: 1_700_000_000_000, open: 100_000, high: 101_000, low: 99_500, close: 100_500, volume: 420 },
                    ],
                }),
            },
        });
        disposers.push(() => ws.destroy());
        await flush();

        // Add a drawing to verify live chart context includes drawing count.
        ws.active.chart.drawings.add('hline', {
            anchors: [{ time: 1_700_000_000_000, price: 100_000 }],
        });

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const geminiBtn = root.querySelector<HTMLButtonElement>('.vela-sidebar [data-section="top"] .vela-sidebar-btn[data-id="gemini"]')!;
        expect(geminiBtn).not.toBeNull();
        // Toolbar icon uses direct strokes with no url(#id) gradient references that break when sibling panels are hidden.
        const btnSvg = geminiBtn.querySelector('svg');
        expect(btnSvg).not.toBeNull();
        expect(btnSvg!.innerHTML).not.toContain('url(#');
        expect(btnSvg!.querySelectorAll('path').length).toBeGreaterThanOrEqual(4);
        geminiBtn.click();
        await flush();

        const panel = root.querySelector<HTMLElement>('.vela-gm')!;
        expect(panel).not.toBeNull();
        expect(panel.querySelector('.vela-gm-ribbon')).not.toBeNull();
        expect(panel.style.getPropertyValue('--_gm-blue')).toBe('#4285f4');
        expect(panel.querySelector<HTMLSelectElement>('.vela-gm-model')!.value).toBe('gemini-3.5-flash');

        const keyBox = panel.querySelector<HTMLElement>('.vela-gm-keybox')!;
        const keyDot = panel.querySelector<HTMLElement>('.vela-gm-dot')!;
        expect(keyBox.hidden).toBe(false);
        expect(keyDot.dataset.ready).toBe('0');

        // Clicking a quick prompt without a key surfaces an error and keeps key drawer open.
        panel.querySelector<HTMLButtonElement>('.vela-gm-prompt')!.click();
        await flush();
        expect(calls).toHaveLength(0);
        const errorEl = panel.querySelector<HTMLElement>('.vela-gm-error')!;
        expect(errorEl.hidden).toBe(false);
        expect(errorEl.textContent).toContain('Enter your Gemini API key first.');

        // Save key -> persists to localStorage, marks dot ready, hides key drawer.
        const keyInput = panel.querySelector<HTMLInputElement>('.vela-gm-keyinput')!;
        keyInput.value = 'AIzaTestUserKey123';
        panel.querySelector<HTMLButtonElement>('.vela-gm-keysave')!.click();
        expect(localStorage.getItem('vela-gemini-api-key-v1')).toBe('AIzaTestUserKey123');
        expect(keyDot.dataset.ready).toBe('1');
        expect(keyBox.hidden).toBe(true);
        expect(errorEl.hidden).toBe(true);

        // Send a prompt with chart context enabled; verify random text color on composer & bubbles.
        const textarea = panel.querySelector<HTMLTextAreaElement>('.vela-gm-textarea')!;
        const initialDraftColor = textarea.style.color;
        expect(initialDraftColor).not.toBe('');
        textarea.value = 'What levels matter here?';
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        panel.querySelector<HTMLButtonElement>('.vela-gm-send')!.click();
        await flush();

        expect(calls).toHaveLength(1);
        expect(calls[0]!.apiKey).toBe('AIzaTestUserKey123');
        expect(calls[0]!.model).toBe('gemini-3.5-flash');
        expect(calls[0]!.model).toBe(GEMINI_MODELS[0].id);
        expect(calls[0]!.messages).toEqual([{ role: 'user', text: 'What levels matter here?' }]);
        expect(calls[0]!.systemInstruction).toContain('BTCUSDT');
        expect(calls[0]!.systemInstruction).toContain('Drawings on chart: 1');

        const msgs = panel.querySelectorAll<HTMLElement>('.vela-gm-msg');
        expect(msgs).toHaveLength(2);
        expect(msgs[0]!.dataset.role).toBe('user');
        expect(msgs[1]!.dataset.role).toBe('model');
        const userBubble = msgs[0]!.querySelector<HTMLElement>('.vela-gm-bubble')!;
        const modelBubble = msgs[1]!.querySelector<HTMLElement>('.vela-gm-bubble')!;
        expect(userBubble.style.color).toBe(initialDraftColor);
        expect(modelBubble.style.color).not.toBe('');
        expect(modelBubble.style.color).not.toBe(userBubble.style.color);
        expect(textarea.style.color).not.toBe(initialDraftColor);

        // Verify images, flowcharts, graphs, inline markdown, and fallback code block rendering.
        expect(msgs[1]!.querySelector('strong')?.textContent).toBe('Resistance');
        expect(msgs[1]!.querySelector('.vela-gm-code-inline')?.textContent).toBe('102500');
        const img = msgs[1]!.querySelector<HTMLImageElement>('.vela-gm-figure .vela-gm-img');
        expect(img?.src).toBe('https://example.com/setup.png');
        expect(msgs[1]!.querySelector('.vela-gm-figcaption')?.textContent).toBe('Chart snapshot');

        const diagrams = msgs[1]!.querySelectorAll<HTMLElement>('.vela-gm-diagram');
        expect(diagrams).toHaveLength(2);
        expect(diagrams[0]!.querySelector('.vela-gm-diagram-badge')?.textContent).toBe('Flowchart');
        expect(diagrams[0]!.querySelector('.vela-gm-svg')?.textContent).toContain('Buy');
        const diagSrc = diagrams[0]!.querySelector<HTMLElement>('.vela-gm-diagram-src')!;
        expect(diagSrc.hidden).toBe(true);
        diagrams[0]!.querySelector<HTMLButtonElement>('.vela-gm-diagram-toggle')!.click();
        expect(diagSrc.hidden).toBe(false);

        expect(diagrams[1]!.querySelector('.vela-gm-diagram-badge')?.textContent).toBe('Volume');
        expect(diagrams[1]!.querySelectorAll('.vela-gm-svg rect').length).toBeGreaterThanOrEqual(2);
        expect(msgs[1]!.querySelector('.vela-gm-pre')?.textContent).toContain('indicator("S/R")');

        // Toggle chart context off and switch to Gemini 4 Hydrogen -> omits systemInstruction and saves model.
        panel.querySelector<HTMLButtonElement>('.vela-gm-ctxchip')!.click();
        const modelSelect = panel.querySelector<HTMLSelectElement>('.vela-gm-model')!;
        expect(GEMINI_MODELS.some((m) => m.id === 'gemini-4-hydrogen')).toBe(true);
        modelSelect.value = 'gemini-4-hydrogen';
        modelSelect.dispatchEvent(new Event('change', { bubbles: true }));
        expect(localStorage.getItem('vela-gemini-model-v1')).toBe('gemini-4-hydrogen');

        textarea.value = 'Explain RSI divergence';
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        panel.querySelector<HTMLButtonElement>('.vela-gm-send')!.click();
        await flush();

        expect(calls).toHaveLength(2);
        expect(calls[1]!.model).toBe('gemini-4-hydrogen');
        expect(calls[1]!.systemInstruction).not.toContain('BTCUSDT');
        expect(calls[1]!.systemInstruction).not.toContain('Active symbol:');
        expect(calls[1]!.messages).toHaveLength(3);

        // New chat button clears messages, restoring the empty-state quick prompts.
        panel.querySelector<HTMLButtonElement>('.vela-gm-barbtn--icon')!.click();
        expect(panel.querySelectorAll('.vela-gm-msg')).toHaveLength(0);
        expect(panel.querySelectorAll('.vela-gm-prompt').length).toBeGreaterThan(0);

        // Remove key clears storage and resets ready indicator.
        panel.querySelector<HTMLButtonElement>('.vela-gm-barbtn')!.click();
        panel.querySelector<HTMLButtonElement>('.vela-gm-keyclear')!.click();
        expect(localStorage.getItem('vela-gemini-api-key-v1')).toBeNull();
        expect(keyDot.dataset.ready).toBe('0');
    });

    it('reads live Pine Editor code into Gemini context and directly types, runs, and opens updated Pine Script in the Pine Editor', async () => {
        const calls: GeminiRequestParams[] = [];
        disposers.push(
            registerPineEditorPanel(),
            registerGeminiPanel({
                apiKey: 'AIzaPineBridgeKey',
                generateContent: async (params) => {
                    calls.push(params);
                    return [
                        'Updated your EMA indicator and typed it directly into the Pine Editor:',
                        '```pine-edit\n//@version=6\nindicator("Gemini EMA 200", overlay=true)\nplot(ta.ema(close, 200))\n```',
                    ].join('\n\n');
                },
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:BTCUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws.destroy());
        await flush();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        // Seed initial code inside Pine Editor
        expect(writePineEditor(root, '//@version=6\nindicator("Starter")\nplot(close)', { name: 'Starter' })).toBe(true);

        // Open Gemini panel and verify Pine chip displays the connected script name
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="gemini"]')!.click();
        await flush();

        const panel = root.querySelector<HTMLElement>('.vela-gm')!;
        const pineChip = panel.querySelector<HTMLButtonElement>('.vela-gm-pinechip')!;
        expect(pineChip.hidden).toBe(false);
        expect(pineChip.textContent).toContain('Starter');

        // Ask Gemini to edit the script -> Gemini receives current Pine code and writes the new script straight back into PineEditor
        const textarea = panel.querySelector<HTMLTextAreaElement>('.vela-gm-textarea')!;
        textarea.value = 'Edit my pine script to plot EMA 200';
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        panel.querySelector<HTMLButtonElement>('.vela-gm-send')!.click();
        await flush();

        expect(calls).toHaveLength(1);
        expect(calls[0]!.systemInstruction).toContain('indicator("Starter")');
        expect(calls[0]!.systemInstruction).toContain('Pine Editor');

        const updatedState = readPineEditor(root)!;
        expect(updatedState.source).toContain('indicator("Gemini EMA 200", overlay=true)');
        expect(updatedState.name).toBe('Gemini EMA 200');
        expect(pineChip.textContent).toContain('Gemini EMA 200');
        expect(panel.querySelector('.vela-gm-pinebadge')?.textContent).toBe('Typed into Pine Editor');

        // Clicking Open Editor on the code card switches the dock open to pineEditor showing Gemini's code
        panel.querySelector<HTMLButtonElement>('.vela-gm-pinebtn--open')!.click();
        await flush();
        expect(root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="pineEditor"]')!.dataset.active).toBe('1');
        expect(root.querySelector<HTMLTextAreaElement>('.vela-pe-textarea')!.value).toContain('ta.ema(close, 200)');
    });

    it('defaultGenerateGeminiContent posts to Google Gemini API, extracts inlineData images, filters thought parts, and surfaces errors', async () => {
        const fetchMock = vi.fn().mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                candidates: [
                    {
                        content: {
                            parts: [
                                { thought: true, text: 'Internal reasoning...' },
                                { text: 'Hello ' },
                                { text: 'Trader!' },
                                { inlineData: { mimeType: 'image/png', data: 'QUJDRA==' } },
                            ],
                        },
                    },
                ],
            }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const out = await defaultGenerateGeminiContent({
            apiKey: 'AIzaMockKey',
            model: 'gemini-4-hydrogen',
            messages: [{ role: 'user', text: 'Hi' }],
            systemInstruction: 'Active symbol: BTCUSDT',
        });

        expect(out).toContain('Hello Trader!');
        expect(out).toContain('![Gemini image](data:image/png;base64,QUJDRA==)');
        expect(fetchMock).toHaveBeenCalledWith(
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
            expect.objectContaining({
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': 'AIzaMockKey',
                },
            }),
        );
        const body = JSON.parse(String(fetchMock.mock.calls[0]![1].body));
        expect(body.systemInstruction).toEqual({ parts: [{ text: 'Active symbol: BTCUSDT' }] });
        expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Hi' }] }]);

        const failFetch = vi.fn().mockResolvedValueOnce({
            ok: false,
            status: 400,
            json: async () => ({ error: { message: 'API key not valid.' } }),
        });
        vi.stubGlobal('fetch', failFetch);

        await expect(
            defaultGenerateGeminiContent({
                apiKey: 'bad',
                model: 'gemini-3.5-flash',
                messages: [{ role: 'user', text: 'Hi' }],
            }),
        ).rejects.toThrow('API key not valid.');
    });

    it('supports simultaneous Gemini + Claude keys, auto-routes REST APIs on model change, and persists chat history', async () => {
        expect(CLAUDE_MODELS.map((m) => m.id)).toEqual([
            'claude-sonnet-5-5',
            'claude-opus-5-5',
            'claude-haiku-5-5',
        ]);

        const calls: GeminiRequestParams[] = [];
        disposers.push(
            registerGeminiPanel({
                generateContent: async (params) => {
                    calls.push(params);
                    return `Reply from ${params.model}`;
                },
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:BTCUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws.destroy());
        await flush();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="gemini"]')!.click();
        await flush();

        const panel = root.querySelector<HTMLElement>('.vela-gm')!;
        const geminiInput = panel.querySelector<HTMLInputElement>('.vela-gm-keyinput')!;
        const claudeInput = panel.querySelector<HTMLInputElement>('.vela-gm-keyinput--claude')!;
        geminiInput.value = 'AIzaDualGeminiKey';
        panel.querySelector<HTMLButtonElement>('.vela-gm-keysave')!.click();
        claudeInput.value = 'sk-ant-DualClaudeKey';
        panel.querySelector<HTMLButtonElement>('.vela-gm-keysave--claude')!.click();

        expect(localStorage.getItem('vela-gemini-api-key-v1')).toBe('AIzaDualGeminiKey');
        expect(localStorage.getItem('vela-claude-api-key-v1')).toBe('sk-ant-DualClaudeKey');

        // Send a Gemini turn first.
        const textarea = panel.querySelector<HTMLTextAreaElement>('.vela-gm-textarea')!;
        textarea.value = 'First session via Gemini';
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        panel.querySelector<HTMLButtonElement>('.vela-gm-send')!.click();
        await flush();

        expect(calls[0]!.apiKey).toBe('AIzaDualGeminiKey');
        expect(calls[0]!.model).toBe('gemini-3.5-flash');

        // Start a second conversation and switch model to Claude -> automatically switches API key & provider.
        panel.querySelector<HTMLButtonElement>('.vela-gm-barbtn--icon')!.click();
        const modelSelect = panel.querySelector<HTMLSelectElement>('.vela-gm-model')!;
        modelSelect.value = 'claude-sonnet-5-5';
        modelSelect.dispatchEvent(new Event('change', { bubbles: true }));

        expect(panel.dataset.provider).toBe('claude');
        expect(textarea.placeholder).toContain('Claude');

        textarea.value = 'Second session via Claude';
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        panel.querySelector<HTMLButtonElement>('.vela-gm-send')!.click();
        await flush();

        expect(calls[1]!.apiKey).toBe('sk-ant-DualClaudeKey');
        expect(calls[1]!.model).toBe('claude-sonnet-5-5');

        // Switch back to Gemini on the next turn -> automatically selects the stored Gemini key again.
        modelSelect.value = 'gemini-4-hydrogen';
        modelSelect.dispatchEvent(new Event('change', { bubbles: true }));
        expect(panel.dataset.provider).toBe('gemini');
        textarea.value = 'Follow-up via Gemini 4';
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        panel.querySelector<HTMLButtonElement>('.vela-gm-send')!.click();
        await flush();
        expect(calls[2]!.apiKey).toBe('AIzaDualGeminiKey');

        // History drawer shows both persisted conversations and restores the chosen session + model.
        panel.querySelector<HTMLButtonElement>('.vela-gm-histbtn')!.click();
        const historyDrawer = panel.querySelector<HTMLElement>('.vela-gm-history')!;
        expect(historyDrawer.hidden).toBe(false);
        const rows = historyDrawer.querySelectorAll<HTMLElement>('.vela-gm-histrow');
        expect(rows).toHaveLength(2);
        expect(rows[1]!.textContent).toContain('First session via Gemini');

        rows[1]!.querySelector<HTMLButtonElement>('.vela-gm-histitem')!.click();
        expect(historyDrawer.hidden).toBe(true);
        expect(modelSelect.value).toBe('gemini-3.5-flash');
        expect(panel.querySelectorAll('.vela-gm-msg')[0]!.textContent).toContain('First session via Gemini');

        // Deleting one session leaves the other, and Clear all wipes history.
        panel.querySelector<HTMLButtonElement>('.vela-gm-histbtn')!.click();
        historyDrawer.querySelectorAll<HTMLButtonElement>('.vela-gm-histdel')[0]!.click();
        expect(historyDrawer.querySelectorAll('.vela-gm-histrow')).toHaveLength(1);
        historyDrawer.querySelector<HTMLButtonElement>('.vela-gm-histclear')!.click();
        expect(localStorage.getItem('vela-ai-history-v1')).toBeNull();
    });

    it('defaultGenerateContent dispatches Claude models to Anthropic Messages API with direct browser access header', async () => {
        const fetchMock = vi.fn().mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                content: [{ type: 'text', text: 'Claude ' }, { type: 'text', text: 'analysis ready.' }],
            }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const out = await defaultGenerateContent({
            apiKey: 'sk-ant-Mock',
            model: 'claude-opus-5-5',
            messages: [
                { role: 'user', text: 'Analyze BTC' },
                { role: 'model', text: 'Bullish' },
                { role: 'user', text: 'Target?' },
            ],
            systemInstruction: 'Active symbol: BTCUSDT',
        });

        expect(out).toBe('Claude analysis ready.');
        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.anthropic.com/v1/messages',
            expect.objectContaining({
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': 'sk-ant-Mock',
                    'anthropic-version': '2023-06-01',
                    'anthropic-dangerous-direct-browser-access': 'true',
                },
            }),
        );
        const body = JSON.parse(String(fetchMock.mock.calls[0]![1].body));
        expect(body.system).toBe('Active symbol: BTCUSDT');
        expect(body.messages).toEqual([
            { role: 'user', content: 'Analyze BTC' },
            { role: 'assistant', content: 'Bullish' },
            { role: 'user', content: 'Target?' },
        ]);

        const claudeFail = vi.fn().mockResolvedValueOnce({
            ok: false,
            status: 401,
            json: async () => ({ error: { message: 'invalid x-api-key' } }),
        });
        vi.stubGlobal('fetch', claudeFail);
        await expect(
            defaultGenerateClaudeContent({
                apiKey: 'bad',
                model: 'claude-sonnet-5-5',
                messages: [{ role: 'user', text: 'Hi' }],
            }),
        ).rejects.toThrow('invalid x-api-key');
    });
});

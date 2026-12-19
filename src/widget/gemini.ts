// AI Assistant — a contributed right-sidebar panel (`registerGeminiPanel`) supporting
// both Google Gemini and Anthropic Claude models with BYOK local keys, automatic API
// routing on model change, persistent conversation history, Pine Editor access, and
// optional live chart context.
import { css } from '@luxalgo/vela-ui/css';
import { iconEl, iconMarkup, registerIcon } from '@luxalgo/vela-ui/icons';
import { t } from '@luxalgo/vela-ui/t';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import { mountMedusaLoadingContent } from '../renderers/native/chrome/MedusaStartupOverlay';
import { injectChromeStyles } from '../ui/chromeStyles';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type WidgetContext } from './contributions';
import { extractPineTitle } from './pine-editor';
import { readPineEditor, writePineEditor } from './pine-editor-panel';
import { timeframeLabel } from './timeframe';

const GOOGLE_BRAND = {
    blue: '#4285f4', // palette-exempt: Google Gemini brand blue
    red: '#ea4335', // palette-exempt: Google Gemini brand red
    yellow: '#fbbc05', // palette-exempt: Google Gemini brand yellow
    green: '#34a853', // palette-exempt: Google Gemini brand green
    violet: '#8e75ff', // palette-exempt: Gemini sparkle violet accent
    glow: 'linear-gradient(90deg, #4285f4 0%, #8e75ff 28%, #ea4335 55%, #fbbc05 78%, #34a853 100%)', // palette-exempt: Google 4-color Gemini glow ribbon
    sparkleGrad: 'linear-gradient(135deg, #4285f4 0%, #8e75ff 45%, #ea4335 80%, #fbbc05 100%)', // palette-exempt: Google Gemini button & emblem gradient
} as const;

const GOOGLE_CHAT_COLORS_DARK = [
    '#8ab4f8', // palette-exempt: Google Blue 300 chat text
    '#f28b82', // palette-exempt: Google Red 300 chat text
    '#fdd663', // palette-exempt: Google Yellow 300 chat text
    '#81c995', // palette-exempt: Google Green 300 chat text
    '#78d9ec', // palette-exempt: Google Cyan 300 chat text
    '#c58af9', // palette-exempt: Google Purple 300 chat text
] as const;

const GOOGLE_CHAT_COLORS_LIGHT = [
    '#1a73e8', // palette-exempt: Google Blue 600 light-bg chat text
    '#d93025', // palette-exempt: Google Red 600 light-bg chat text
    '#b06000', // palette-exempt: Google Amber 800 light-bg chat text
    '#1e8e3e', // palette-exempt: Google Green 600 light-bg chat text
    '#007b83', // palette-exempt: Google Cyan 700 light-bg chat text
    '#8430ce', // palette-exempt: Google Purple 600 light-bg chat text
] as const;

const GOOGLE_SERIES_PALETTE = [
    GOOGLE_BRAND.blue,
    GOOGLE_BRAND.red,
    GOOGLE_BRAND.yellow,
    GOOGLE_BRAND.green,
    GOOGLE_BRAND.violet,
] as const;

const CLAUDE_BRAND = {
    accent: '#d97757', // palette-exempt: Anthropic Claude warm coral accent
    grad: 'linear-gradient(135deg, #d97757 0%, #e69274 52%, #c45b3b 100%)', // palette-exempt: Anthropic Claude button gradient
} as const;

function registerGeminiIcon(): void {
    if (!iconMarkup('gemini')) {
        // Direct Google 4-color paths with no <defs>/id so hidden docks never break URL paint servers.
        registerIcon(
            'gemini',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.6Q8.5 7.5 14.4 8" stroke="#4285f4"/><path d="M14.4 8Q8.5 8.5 8 14.4" stroke="#ea4335"/><path d="M8 14.4Q7.5 8.5 1.6 8" stroke="#fbbc05"/><path d="M1.6 8Q7.5 7.5 8 1.6" stroke="#34a853"/><path d="M8 5.2 10.6 8 8 10.8 5.4 8Z" fill="#4285f4" fill-opacity="0.28"/></svg>', // palette-exempt: Google Gemini 4-color sparkle icon
        );
    }
    if (!iconMarkup('gemini-send')) {
        registerIcon(
            'gemini-send',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 12.5V3.5M4 7.5 8 3.5l4 4"/></svg>',
        );
    }
    if (!iconMarkup('gemini-key')) {
        registerIcon(
            'gemini-key',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="9.5" r="3"/><path d="m7.7 7.3 5.8-5.8M11.5 3.5l2 2M9.8 5.2l1.6 1.6"/></svg>',
        );
    }
    if (!iconMarkup('gemini-copy')) {
        registerIcon(
            'gemini-copy',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.4"/><path d="M10.5 5.5V3.9A1.4 1.4 0 0 0 9.1 2.5H3.9A1.4 1.4 0 0 0 2.5 3.9v5.2a1.4 1.4 0 0 0 1.4 1.4h1.6"/></svg>',
        );
    }
    if (!iconMarkup('gemini-history')) {
        registerIcon(
            'gemini-history',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.5"/><path d="M8 4.8V8l2.2 1.4"/></svg>',
        );
    }
    if (!iconMarkup('gemini-plus')) {
        registerIcon(
            'gemini-plus',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
        );
    }
}

registerGeminiIcon();

export type AiProvider = 'gemini' | 'claude';

const API_KEY_STORAGE = 'vela-gemini-api-key-v1';
const CLAUDE_KEY_STORAGE = 'vela-claude-api-key-v1';
const MODEL_STORAGE = 'vela-gemini-model-v1';
const HISTORY_STORAGE = 'vela-ai-history-v1';

/** Read the user's saved Google Gemini API key from localStorage (if configured). */
export function readStoredGeminiApiKey(): string {
    return readStorage(API_KEY_STORAGE).trim();
}

/** Read the user's preferred Gemini model id, falling back to the default Gemini 3.5 Flash model. */
export function readStoredGeminiModel(): string {
    const stored = readStorage(MODEL_STORAGE).trim();
    return GEMINI_MODELS.some((m) => m.id === stored) ? stored : GEMINI_MODELS[0].id;
}
const MAX_HISTORY_SESSIONS = 40;
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const CLAUDE_ENDPOINT = 'https://api.anthropic.com/v1/messages';
const CLAUDE_API_VERSION = '2023-06-01';

export const GEMINI_MODELS = [
    { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
    { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
] as const;

export const CLAUDE_MODELS = [
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
] as const;

export const AI_MODELS: ReadonlyArray<{ id: string; label: string; provider: AiProvider }> = [
    ...GEMINI_MODELS.map((m) => ({ ...m, provider: 'gemini' as const })),
    ...CLAUDE_MODELS.map((m) => ({ ...m, provider: 'claude' as const })),
];

/** Resolve which AI API provider backs a given model id. */
export function providerForModel(modelId: string): AiProvider {
    if (CLAUDE_MODELS.some((m) => m.id === modelId) || modelId.startsWith('claude-')) {
        return 'claude';
    }
    return 'gemini';
}

const TEXT = {
    title: msg('widget.gemini.title', 'AI Assistant'),
    apiKeyLabel: msg('widget.gemini.apiKeyLabel', 'Gemini API key'),
    apiKeyPlaceholder: msg('widget.gemini.apiKeyPlaceholder', 'Paste your Gemini API key (AIza...)'),
    claudeKeyLabel: msg('widget.gemini.claudeKeyLabel', 'Claude API key'),
    claudeKeyPlaceholder: msg('widget.gemini.claudeKeyPlaceholder', 'Paste your Claude API key (sk-ant-...)'),
    saveKey: msg('widget.gemini.saveKey', 'Save key'),
    clearKey: msg('widget.gemini.clearKey', 'Remove'),
    keyButton: msg('widget.gemini.keyButton', 'API keys'),
    keyHint: msg(
        'widget.gemini.keyHint',
        'Stored locally in this browser. Switching models automatically routes requests to Gemini or Claude.',
    ),
    keyMissing: msg('widget.gemini.keyMissing', 'Add your Gemini or Claude API key to start chatting.'),
    keyMissingClaude: msg('widget.gemini.keyMissingClaude', 'Add your Claude API key to use Claude models.'),
    providerGemini: msg('widget.gemini.providerGemini', 'Gemini'),
    providerClaude: msg('widget.gemini.providerClaude', 'Claude'),
    modelGroupGemini: msg('widget.gemini.modelGroupGemini', 'Google Gemini'),
    modelGroupClaude: msg('widget.gemini.modelGroupClaude', 'Anthropic Claude'),
    modelLabel: msg('widget.gemini.modelLabel', 'Model'),
    newChat: msg('widget.gemini.newChat', 'New chat'),
    historyButton: msg('widget.gemini.historyButton', 'History'),
    historyTitle: msg('widget.gemini.historyTitle', 'Chat history'),
    historyEmpty: msg('widget.gemini.historyEmpty', 'No saved conversations yet.'),
    historyClearAll: msg('widget.gemini.historyClearAll', 'Clear all'),
    historyDelete: msg('widget.gemini.historyDelete', 'Delete chat'),
    historyMessages: msg('widget.gemini.historyMessages', '{count} msgs'),
    chartContext: msg('widget.gemini.chartContext', 'Chart context'),
    chartContextBadge: msg('widget.gemini.chartContextBadge', 'Context: {symbol} · {tf}'),
    emptyTitle: msg('widget.gemini.emptyTitle', 'Ask AI about your chart'),
    emptySub: msg(
        'widget.gemini.emptySub',
        'Connect your Gemini and Claude API keys to analyze price action, indicators, or Pine Script right from the sidebar.',
    ),
    promptSetup: msg('widget.gemini.promptSetup', 'Analyze current setup & key levels'),
    promptIndicators: msg('widget.gemini.promptIndicators', 'Explain active indicators on chart'),
    promptPine: msg('widget.gemini.promptPine', 'Draft a Pine Script v6 indicator idea'),
    diagramSource: msg('widget.gemini.diagramSource', 'Source'),
    flowchartLabel: msg('widget.gemini.flowchartLabel', 'Flowchart'),
    chartLabel: msg('widget.gemini.chartLabel', 'Chart'),
    pineTypeInEditor: msg('widget.gemini.pineTypeInEditor', 'Type into Pine'),
    pineRunOnChart: msg('widget.gemini.pineRunOnChart', 'Run on chart'),
    pineOpenEditor: msg('widget.gemini.pineOpenEditor', 'Open Editor'),
    pineApplied: msg('widget.gemini.pineApplied', 'Typed into Pine Editor'),
    pineChip: msg('widget.gemini.pineChip', 'Pine: {name}'),
    inputPlaceholder: msg('widget.gemini.inputPlaceholder', 'Message {provider}…'),
    send: msg('widget.gemini.send', 'Send'),
    stop: msg('widget.gemini.stop', 'Stop'),
    thinking: msg('widget.gemini.thinking', 'Thinking…'),
    copy: msg('widget.gemini.copy', 'Copy'),
    copied: msg('widget.gemini.copied', 'Copied'),
    you: msg('widget.gemini.you', 'You'),
    gemini: msg('widget.gemini.gemini', 'Gemini'),
    claude: msg('widget.gemini.claude', 'Claude'),
    showKey: msg('widget.gemini.showKey', 'Show key'),
    hideKey: msg('widget.gemini.hideKey', 'Hide key'),
    errorMissingKey: msg('widget.gemini.errorMissingKey', 'Enter your Gemini API key first.'),
    errorMissingClaudeKey: msg('widget.gemini.errorMissingClaudeKey', 'Enter your Claude API key first.'),
    errorEmptyResponse: msg('widget.gemini.errorEmptyResponse', 'The model returned an empty response.'),
    errorRequest: msg('widget.gemini.errorRequest', 'Request failed ({status})'),
} as const;

export const GEMINI_TITLE = TEXT.title;

export interface GeminiMessage {
    role: 'user' | 'model';
    text: string;
    color?: string;
    pineApplied?: boolean;
    provider?: AiProvider;
}

export interface AiChatSession {
    id: string;
    title: string;
    model: string;
    provider: AiProvider;
    updatedAt: number;
    messages: GeminiMessage[];
}

export interface GeminiRequestParams {
    apiKey: string;
    model: string;
    messages: readonly GeminiMessage[];
    systemInstruction?: string;
    signal?: AbortSignal;
}

export interface GeminiPanelOptions {
    /** Optional pre-configured Gemini API key (e.g. from host environment). Users can still override it in the UI. */
    apiKey?: string;
    /** Optional pre-configured Anthropic Claude API key (e.g. from host environment). Users can still override it in the UI. */
    claudeApiKey?: string;
    /** Default model id (defaults to `'gemini-3.5-flash'`). */
    defaultModel?: string;
    /** Optional custom generator for tests or host proxies. */
    generateContent?: (params: GeminiRequestParams) => Promise<string>;
}

const STYLE_ID = 'vela-widget-gemini';
const CSS_TEXT = css`@layer vela.chrome {

.vela-gm {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: radial-gradient(circle at top, color-mix(in srgb, var(--_gm-blue) 12%, ${t.bg}), ${t.bg} 56%);
    color: ${t.fg};
    font-family: ${t.font};
}
.vela-gm[data-provider='claude'] {
    background: radial-gradient(circle at top, color-mix(in srgb, var(--_gm-claude) 13%, ${t.bg}), ${t.bg} 56%);
}
.vela-gm-ribbon {
    flex: none;
    height: 2px;
    background: var(--_gm-glow);
    opacity: 0.92;
}
.vela-gm[data-provider='claude'] .vela-gm-ribbon {
    background: var(--_gm-claude-grad);
}
.vela-gm-bar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 9px 10px;
    border-bottom: 1px solid color-mix(in srgb, ${t.fg.bright} 8%, ${t.border.soft});
    background: color-mix(in srgb, ${t.surface.elev} 80%, transparent);
    backdrop-filter: blur(22px) saturate(1.4);
}
.vela-gm-model {
    flex: 1 1 auto;
    min-width: 0;
    height: 30px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 12%, ${t.border});
    background: color-mix(in srgb, ${t.surface.sunken} 88%, ${t.surface.elev});
    color: ${t.fg.bright};
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: -0.01em;
    cursor: pointer;
    outline: 2px solid transparent;
    transition: border-color ${t.dur.fast} ${t.ease}, background ${t.dur.fast} ${t.ease};
}
.vela-gm-model:hover {
    border-color: color-mix(in srgb, var(--_gm-blue) 45%, ${t.border});
}
.vela-gm-model:focus-visible {
    outline: 2px solid var(--_gm-blue);
    outline-offset: -1px;
    border-color: var(--_gm-blue);
}
.vela-gm[data-provider='claude'] .vela-gm-model:hover {
    border-color: color-mix(in srgb, var(--_gm-claude) 55%, ${t.border});
}
.vela-gm-barbtn {
    all: unset;
    box-sizing: border-box;
    flex: none;
    height: 30px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 11%, ${t.border});
    background: color-mix(in srgb, ${t.surface.elev} 84%, ${t.surface.sunken});
    color: ${t.fg};
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: -0.01em;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-gm-barbtn:hover {
    background: color-mix(in srgb, var(--_gm-blue) 14%, ${t.hover});
    border-color: color-mix(in srgb, var(--_gm-blue) 42%, ${t.border});
    color: ${t.fg.bright};
}
.vela-gm-barbtn:active {
    transform: scale(0.96);
}
.vela-gm-barbtn[data-active='1'] {
    background: color-mix(in srgb, var(--_gm-blue) 22%, ${t.surface.elev});
    border-color: color-mix(in srgb, var(--_gm-blue) 70%, ${t.border});
    color: ${t.fg.bright};
}
.vela-gm-barbtn--icon {
    width: 30px;
    padding: 0;
    justify-content: center;
}
.vela-gm-histbtn {
    width: 30px;
    padding: 0;
    justify-content: center;
}
.vela-gm-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--_gm-red);
    flex: none;
}
.vela-gm-dot[data-ready='1'] {
    background: var(--_gm-green);
}
.vela-gm-keybox {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 9px;
    margin: 8px 10px 0;
    padding: 11px 12px;
    border-radius: ${t.radius.lg};
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 10%, ${t.border.soft});
    background: color-mix(in srgb, ${t.surface.elev} 84%, transparent);
    backdrop-filter: blur(20px) saturate(1.35);
    box-shadow: ${t.shadow};
}
.vela-gm-keybox[hidden] {
    display: none;
}
.vela-gm-keysection {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 9px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border.soft};
    background: color-mix(in srgb, ${t.surface.sunken} 88%, transparent);
    transition: border-color ${t.dur.fast} ${t.ease}, background ${t.dur.fast} ${t.ease};
}
.vela-gm-keysection[data-active='1'] {
    border-color: color-mix(in srgb, var(--_gm-blue) 45%, ${t.border});
    background: color-mix(in srgb, var(--_gm-blue) 7%, ${t.surface.sunken});
}
.vela-gm-keysection[data-provider='claude'][data-active='1'] {
    border-color: color-mix(in srgb, var(--_gm-claude) 52%, ${t.border});
    background: color-mix(in srgb, var(--_gm-claude) 8%, ${t.surface.sunken});
}
.vela-gm-keyhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
}
.vela-gm-keylabel {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: ${t.fg.muted};
}
.vela-gm-keypill {
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 600;
    background: color-mix(in srgb, var(--_gm-green) 16%, transparent);
    color: var(--_gm-green);
}
.vela-gm-keypill[hidden] {
    display: none;
}
.vela-gm-keyrow {
    display: flex;
    align-items: center;
    gap: 6px;
}
.vela-gm-keyinput-wrap {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    height: 32px;
    padding: 0 10px;
    border-radius: 999px;
    border: 1px solid ${t.border};
    background: ${t.surface};
    transition: border-color ${t.dur.fast} ${t.ease};
}
.vela-gm-keyinput-wrap:focus-within {
    border-color: ${t.accent};
}
.vela-gm-keyinput {
    flex: 1 1 auto;
    min-width: 0;
    background: transparent;
    border: none;
    color: ${t.fg.bright};
    font-family: inherit;
    font-size: 12px;
    outline: 2px solid transparent;
}
.vela-gm-keyinput::placeholder {
    color: ${t.fg.muted};
}
.vela-gm-eye {
    all: unset;
    box-sizing: border-box;
    width: 22px;
    height: 22px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: ${t.fg.muted};
    border-radius: 999px;
    cursor: pointer;
}
.vela-gm-eye:hover {
    color: ${t.fg.bright};
    background: ${t.hover};
}
.vela-gm-keysave,
.vela-gm-keyclear {
    all: unset;
    box-sizing: border-box;
    height: 30px;
    padding: 0 12px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: opacity ${t.dur.fast} ${t.ease}, background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-gm-keysave {
    background: var(--_gm-sparkle);
    color: ${t.fg.onFill};
}
.vela-gm-keysave--claude {
    background: var(--_gm-claude-grad);
}
.vela-gm-keysave:hover {
    opacity: 0.92;
}
.vela-gm-keyclear {
    border: 1px solid ${t.border};
    background: ${t.surface};
    color: ${t.fg};
}
.vela-gm-keyclear:hover {
    background: color-mix(in srgb, var(--_gm-red) 14%, ${t.hover});
    border-color: color-mix(in srgb, var(--_gm-red) 45%, ${t.border});
    color: var(--_gm-red);
}
.vela-gm-keysave:active,
.vela-gm-keyclear:active {
    transform: scale(0.96);
}
.vela-gm-keyhint {
    font-size: 11px;
    line-height: 1.4;
    color: ${t.fg.muted};
}
.vela-gm-history {
    flex: none;
    max-height: 230px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 8px 10px 0;
    padding: 10px;
    border-radius: ${t.radius.lg};
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 10%, ${t.border.soft});
    background: color-mix(in srgb, ${t.surface.elev} 84%, transparent);
    backdrop-filter: blur(20px) saturate(1.35);
    box-shadow: ${t.shadow};
}
.vela-gm-history[hidden] {
    display: none;
}
.vela-gm-histhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 2px 4px;
}
.vela-gm-histtitle {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: ${t.fg.muted};
}
.vela-gm-histclear {
    all: unset;
    box-sizing: border-box;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 600;
    color: ${t.fg.muted};
    border: 1px solid ${t.border.soft};
    background: ${t.surface};
    cursor: pointer;
    transition: color ${t.dur.fast} ${t.ease}, background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-gm-histclear:hover {
    color: var(--_gm-red);
    border-color: color-mix(in srgb, var(--_gm-red) 45%, ${t.border});
    background: color-mix(in srgb, var(--_gm-red) 12%, ${t.hover});
}
.vela-gm-histclear:active {
    transform: scale(0.96);
}
.vela-gm-histempty {
    padding: 14px 8px;
    text-align: center;
    font-size: 12px;
    color: ${t.fg.muted};
}
.vela-gm-histlist {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.vela-gm-histrow {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: ${t.radius.md};
    border: 1px solid transparent;
    background: color-mix(in srgb, ${t.surface} 72%, transparent);
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-gm-histrow:hover {
    background: color-mix(in srgb, ${t.hover} 85%, ${t.surface.elev});
    border-color: ${t.border.soft};
}
.vela-gm-histrow[data-active='1'] {
    background: color-mix(in srgb, var(--_gm-blue) 14%, ${t.surface.elev});
    border-color: color-mix(in srgb, var(--_gm-blue) 40%, ${t.border});
}
.vela-gm-histitem {
    all: unset;
    box-sizing: border-box;
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    cursor: pointer;
}
.vela-gm-histitem-title {
    font-size: 12px;
    font-weight: 600;
    color: ${t.fg.bright};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vela-gm-histitem-meta {
    font-size: 10.5px;
    color: ${t.fg.muted};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vela-gm-histdel {
    all: unset;
    box-sizing: border-box;
    width: 24px;
    height: 24px;
    flex: none;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: ${t.fg.muted};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-gm-histdel:hover {
    color: var(--_gm-red);
    background: color-mix(in srgb, var(--_gm-red) 14%, ${t.hover});
}
.vela-gm-histdel:active {
    transform: scale(0.92);
}
.vela-gm-thread {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.vela-gm-empty {
    margin: auto 0;
    padding: 16px 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 10px;
}
.vela-gm-empty-icon {
    width: 48px;
    height: 48px;
    border-radius: ${t.radius.lg};
    background: color-mix(in srgb, var(--_gm-blue) 16%, ${t.surface.elev});
    border: 1px solid color-mix(in srgb, var(--_gm-blue) 36%, ${t.border});
    box-shadow: ${t.shadow};
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.vela-gm-empty-icon svg {
    width: 22px;
    height: 22px;
}
.vela-gm-empty-title {
    font-size: 15px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: ${t.fg.bright};
}
.vela-gm-empty-sub {
    font-size: 12px;
    line-height: 1.5;
    color: ${t.fg.muted};
    max-width: 280px;
}
.vela-gm-prompts {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-top: 6px;
}
.vela-gm-prompt {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    padding: 10px 13px;
    border-radius: ${t.radius.lg};
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 10%, ${t.border.soft});
    border-inline-start-width: 3px;
    border-inline-start-color: var(--_gm-blue);
    background: color-mix(in srgb, ${t.surface.elev} 82%, transparent);
    backdrop-filter: blur(14px);
    color: ${t.fg};
    font-size: 12px;
    font-weight: 500;
    text-align: start;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-gm-prompt:nth-child(2) {
    border-inline-start-color: var(--_gm-yellow);
}
.vela-gm-prompt:nth-child(3) {
    border-inline-start-color: var(--_gm-green);
}
.vela-gm-prompt:hover {
    background: color-mix(in srgb, var(--_gm-blue) 12%, ${t.hover});
    border-color: color-mix(in srgb, var(--_gm-blue) 45%, ${t.border});
    color: ${t.fg.bright};
}
.vela-gm-prompt:active {
    transform: scale(0.985);
}
.vela-gm-msg {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 100%;
}
.vela-gm-msg[data-role='user'] {
    align-items: flex-end;
}
.vela-gm-msg[data-role='model'] {
    align-items: flex-start;
}
.vela-gm-msg-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10.5px;
    font-weight: 600;
    color: ${t.fg.muted};
}
.vela-gm-copy {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 5px;
    border-radius: ${t.radius.sm};
    color: ${t.fg.muted};
    font-size: 10.5px;
    cursor: pointer;
}
.vela-gm-copy:hover {
    background: ${t.hover};
    color: ${t.fg.bright};
}
.vela-gm-copy svg {
    width: 11px;
    height: 11px;
}
.vela-gm-bubble {
    box-sizing: border-box;
    max-width: 100%;
    padding: 10px 13px;
    border-radius: ${t.radius.lg};
    font-size: 12.5px;
    line-height: 1.5;
    overflow-wrap: anywhere;
}
.vela-gm-msg[data-role='user'] .vela-gm-bubble {
    background: color-mix(in srgb, var(--_gm-blue) 15%, ${t.surface.elev});
    border: 1px solid color-mix(in srgb, var(--_gm-blue) 36%, ${t.border});
    border-end-end-radius: ${t.radius.sm};
    color: ${t.fg.bright};
    white-space: pre-wrap;
}
.vela-gm-msg[data-role='model'] .vela-gm-bubble {
    width: 100%;
    background: color-mix(in srgb, ${t.surface.elev} 82%, ${t.surface});
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 9%, ${t.border.soft});
    border-end-start-radius: ${t.radius.sm};
    color: ${t.fg};
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.vela-gm-p {
    margin: 0;
}
.vela-gm-ul {
    margin: 0;
    padding-inline-start: 18px;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.vela-gm-code-inline {
    padding: 1px 4px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.faint};
    font-size: 11.5px;
    color: ${t.fg.bright};
}
.vela-gm-pre {
    margin: 2px 0;
    padding: 8px 10px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
    overflow-x: auto;
    font-size: 11.5px;
    line-height: 1.45;
    color: ${t.fg.bright};
}
.vela-gm-figure {
    margin: 2px 0;
    padding: 6px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid color-mix(in srgb, var(--_gm-blue) 28%, ${t.border.soft});
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.vela-gm-img {
    display: block;
    max-width: 100%;
    max-height: 260px;
    width: auto;
    height: auto;
    margin: 0 auto;
    border-radius: ${t.radius.sm};
    object-fit: contain;
    cursor: pointer;
}
.vela-gm-figure[data-zoom='1'] .vela-gm-img {
    max-height: none;
}
.vela-gm-figcaption {
    font-size: 11px;
    color: ${t.fg.muted};
    text-align: center;
}
.vela-gm-diagram {
    margin: 2px 0;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid color-mix(in srgb, var(--_gm-blue) 32%, ${t.border.soft});
    overflow: hidden;
    display: flex;
    flex-direction: column;
}
.vela-gm-diagram-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 8px;
    border-bottom: 1px solid ${t.border.soft};
    background: color-mix(in srgb, var(--_gm-blue) 8%, ${t.surface});
}
.vela-gm-diagram-badge {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--_gm-blue);
}
.vela-gm-diagram-toggle {
    all: unset;
    box-sizing: border-box;
    padding: 1px 6px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface};
    color: ${t.fg.muted};
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
}
.vela-gm-diagram-toggle:hover {
    color: ${t.fg.bright};
    border-color: var(--_gm-blue);
}
.vela-gm-svg-wrap {
    padding: 8px;
    overflow-x: auto;
}
.vela-gm-svg {
    display: block;
    width: 100%;
    height: auto;
}
.vela-gm-diagram-src {
    margin: 0;
    padding: 8px 10px;
    border-top: 1px solid ${t.border.soft};
    background: ${t.bg};
    font-size: 11px;
    line-height: 1.4;
    color: ${t.fg.muted};
    overflow-x: auto;
}
.vela-gm-diagram-src[hidden] {
    display: none;
}
.vela-gm-pinecard {
    margin: 2px 0;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid color-mix(in srgb, var(--_gm-green) 36%, ${t.border.soft});
    overflow: hidden;
    display: flex;
    flex-direction: column;
}
.vela-gm-pinehead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px;
    padding: 5px 8px;
    border-bottom: 1px solid ${t.border.soft};
    background: color-mix(in srgb, var(--_gm-green) 8%, ${t.surface});
}
.vela-gm-pinebtns {
    display: inline-flex;
    align-items: center;
    gap: 5px;
}
.vela-gm-pinebtn {
    all: unset;
    box-sizing: border-box;
    padding: 2px 7px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface};
    color: ${t.fg};
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-gm-pinebtn:hover {
    background: color-mix(in srgb, var(--_gm-blue) 14%, ${t.hover});
    border-color: var(--_gm-blue);
    color: ${t.fg.bright};
}
.vela-gm-pinebtn--run {
    background: color-mix(in srgb, var(--_gm-green) 16%, ${t.surface});
    border-color: color-mix(in srgb, var(--_gm-green) 45%, ${t.border});
    color: var(--_gm-green);
}
.vela-gm-pinebtn--run:hover {
    background: var(--_gm-green);
    border-color: var(--_gm-green);
    color: ${t.fg.onFill};
}
.vela-gm-pinecard .vela-gm-pre {
    margin: 0;
    border: none;
    border-radius: 0;
}
.vela-gm-pinebadge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--_gm-green) 14%, ${t.surface.sunken});
    border: 1px solid color-mix(in srgb, var(--_gm-green) 42%, ${t.border});
    color: var(--_gm-green);
    font-size: 11px;
    font-weight: 600;
    align-self: flex-start;
}
.vela-gm-pinechip {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 22px;
    max-width: 150px;
    padding: 0 8px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--_gm-green) 38%, ${t.border});
    background: color-mix(in srgb, var(--_gm-green) 10%, ${t.surface.sunken});
    color: ${t.fg.bright};
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
}
.vela-gm-pinechip[hidden] {
    display: none;
}
.vela-gm-pinechip:hover {
    border-color: var(--_gm-green);
}
.vela-gm-status {
    padding: 8px 10px;
    border-radius: ${t.radius.md};
    background: ${t.surface};
    border: 1px solid ${t.border.soft};
    color: ${t.fg.muted};
    font-size: 12px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
}
.vela-gm-error {
    margin: 0 12px 8px;
    padding: 8px 10px;
    border-radius: ${t.radius.md};
    background: color-mix(in srgb, ${t.down} 14%, ${t.surface});
    border: 1px solid color-mix(in srgb, ${t.down} 35%, ${t.border});
    color: ${t.fg.bright};
    font-size: 11.5px;
    line-height: 1.4;
}
.vela-gm-composer {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px 12px;
    border-top: 1px solid color-mix(in srgb, ${t.fg.bright} 8%, ${t.border.soft});
    background: color-mix(in srgb, ${t.surface.elev} 82%, transparent);
    backdrop-filter: blur(22px) saturate(1.4);
}
.vela-gm-ctxrow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px;
}
.vela-gm-ctxchip {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    padding: 0 10px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 10%, ${t.border});
    background: color-mix(in srgb, ${t.surface.sunken} 88%, transparent);
    color: ${t.fg.muted};
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-gm-ctxchip:active {
    transform: scale(0.96);
}
.vela-gm-ctxchip[data-active='1'] {
    background: color-mix(in srgb, var(--_gm-blue) 18%, ${t.surface.elev});
    border-color: color-mix(in srgb, var(--_gm-blue) 45%, ${t.border});
    color: ${t.fg.bright};
}
.vela-gm-inputbox {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    padding-block: 8px;
    padding-inline: 14px 8px;
    border-radius: ${t.radius.lg};
    border: 1px solid color-mix(in srgb, ${t.fg.bright} 12%, ${t.border});
    background: color-mix(in srgb, ${t.surface.sunken} 90%, ${t.surface.elev});
    transition: border-color ${t.dur.fast} ${t.ease}, outline-color ${t.dur.fast} ${t.ease};
}
.vela-gm-inputbox:focus-within {
    border-color: var(--_gm-blue);
    outline: 2px solid color-mix(in srgb, var(--_gm-blue) 22%, transparent);
}
.vela-gm[data-provider='claude'] .vela-gm-inputbox:focus-within {
    border-color: var(--_gm-claude);
    outline: 2px solid color-mix(in srgb, var(--_gm-claude) 24%, transparent);
}
.vela-gm-textarea {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 20px;
    max-height: 120px;
    resize: none;
    background: transparent;
    border: none;
    color: ${t.fg.bright};
    font-family: inherit;
    font-size: 12.5px;
    line-height: 1.45;
    outline: 2px solid transparent;
}
.vela-gm-textarea::placeholder {
    color: ${t.fg.muted};
}
.vela-gm-send {
    all: unset;
    box-sizing: border-box;
    width: 30px;
    height: 30px;
    flex: none;
    border-radius: 999px;
    background: var(--_gm-sparkle);
    color: ${t.fg.onFill};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: opacity ${t.dur.fast} ${t.ease}, background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-gm-send:disabled {
    opacity: 0.38;
    cursor: default;
}
.vela-gm-send:hover:not(:disabled) {
    opacity: 0.94;
}
.vela-gm-send:active:not(:disabled) {
    transform: scale(0.92);
}
.vela-gm[data-provider='claude'] .vela-gm-send {
    background: var(--_gm-claude-grad);
}
.vela-gm-send[data-busy='1'] {
    background: ${t.surface.elev};
    color: ${t.fg.bright};
    border: 1px solid ${t.border.strong};
}

}`;

function resolveStorage(): Storage | null {
    try {
        if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
            return localStorage;
        }
        if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
            return window.localStorage;
        }
    } catch {
        /* ignore restricted storage access */
    }
    return null;
}

function readStorage(key: string): string {
    try {
        return resolveStorage()?.getItem(key) ?? '';
    } catch {
        return '';
    }
}

function writeStorage(key: string, value: string): void {
    try {
        const storage = resolveStorage();
        if (!storage) return;
        if (value) storage.setItem(key, value);
        else storage.removeItem(key);
    } catch {
        /* ignore storage errors */
    }
}

/** Call Google's Gemini REST `generateContent` endpoint with the caller's own API key. */
export async function defaultGenerateGeminiContent(params: GeminiRequestParams): Promise<string> {
    const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(params.model)}:generateContent`;
    const body: Record<string, unknown> = {
        contents: params.messages.map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
        })),
    };
    if (params.systemInstruction) {
        body.systemInstruction = {
            parts: [{ text: params.systemInstruction }],
        };
    }

    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': params.apiKey,
        },
        body: JSON.stringify(body),
        signal: params.signal,
    });

    const json = (await res.json().catch(() => null)) as {
        candidates?: Array<{
            content?: {
                parts?: Array<{
                    text?: string;
                    thought?: boolean;
                    inlineData?: { mimeType?: string; data?: string };
                }>;
            };
        }>;
        error?: { message?: string };
    } | null;

    if (!res.ok) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
    }

    const parts = json?.candidates?.[0]?.content?.parts ?? [];
    const chunks: string[] = [];
    for (const part of parts) {
        if (part.thought) continue;
        if (part.text) chunks.push(part.text);
        const mime = part.inlineData?.mimeType;
        const data = part.inlineData?.data;
        if (mime && /^image\/(png|jpeg|jpg|webp|gif)$/i.test(mime) && data) {
            chunks.push(`\n\n![Gemini image](data:${mime};base64,${data})\n`);
        }
    }
    return chunks.join('').trim();
}

/** Call Anthropic's Claude Messages API directly from the browser with the caller's own API key. */
export async function defaultGenerateClaudeContent(params: GeminiRequestParams): Promise<string> {
    const body: Record<string, unknown> = {
        model: params.model,
        max_tokens: 4096,
        messages: params.messages.map((m) => ({
            role: m.role === 'model' ? 'assistant' : 'user',
            content: m.text,
        })),
    };
    if (params.systemInstruction) {
        body.system = params.systemInstruction;
    }

    const res = await fetch(CLAUDE_ENDPOINT, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': params.apiKey,
            'anthropic-version': CLAUDE_API_VERSION,
            'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify(body),
        signal: params.signal,
    });

    const json = (await res.json().catch(() => null)) as {
        content?: Array<{ type?: string; text?: string }>;
        error?: { message?: string };
    } | null;

    if (!res.ok) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
    }

    const blocks = json?.content ?? [];
    const chunks: string[] = [];
    for (const block of blocks) {
        if (block.type === 'text' && block.text) chunks.push(block.text);
    }
    return chunks.join('').trim();
}

/** Route generation automatically to Google Gemini or Anthropic Claude based on the selected model id. */
export async function defaultGenerateContent(params: GeminiRequestParams): Promise<string> {
    if (providerForModel(params.model) === 'claude') {
        return defaultGenerateClaudeContent(params);
    }
    return defaultGenerateGeminiContent(params);
}

function loadChatHistory(): AiChatSession[] {
    const raw = readStorage(HISTORY_STORAGE);
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return [];
        const out: AiChatSession[] = [];
        for (const item of parsed) {
            if (!item || typeof item !== 'object') continue;
            const s = item as Partial<AiChatSession>;
            if (typeof s.id !== 'string' || !Array.isArray(s.messages) || s.messages.length === 0) continue;
            out.push({
                id: s.id,
                title: typeof s.title === 'string' && s.title ? s.title : 'Chat',
                model: typeof s.model === 'string' && s.model ? s.model : GEMINI_MODELS[0].id,
                provider: s.provider === 'claude' ? 'claude' : 'gemini',
                updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
                messages: s.messages.filter(
                    (m): m is GeminiMessage =>
                        Boolean(m) && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string',
                ),
            });
        }
        return out.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_HISTORY_SESSIONS);
    } catch {
        return [];
    }
}

function saveChatHistory(sessions: readonly AiChatSession[]): void {
    if (sessions.length === 0) {
        writeStorage(HISTORY_STORAGE, '');
        return;
    }
    try {
        writeStorage(HISTORY_STORAGE, JSON.stringify(sessions.slice(0, MAX_HISTORY_SESSIONS)));
    } catch {
        /* ignore storage quota failures */
    }
}

function makeSessionId(): string {
    return `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function pickRandomChatColor(lightBg: boolean, avoid?: string): string {
    const palette = lightBg ? GOOGLE_CHAT_COLORS_LIGHT : GOOGLE_CHAT_COLORS_DARK;
    const pool = avoid ? palette.filter((c) => c !== avoid) : [...palette];
    const choices = pool.length > 0 ? pool : [...palette];
    return choices[Math.floor(Math.random() * choices.length)]!;
}

function isSafeImageUrl(url: string): boolean {
    const trimmed = url.trim();
    if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(trimmed);
}

function svgEl<K extends keyof SVGElementTagNameMap>(
    doc: Document,
    tag: K,
    attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
    const el = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
}

interface FlowNode {
    id: string;
    label: string;
    shape: 'rect' | 'round' | 'circle' | 'diamond';
}

interface FlowEdge {
    from: string;
    to: string;
    label?: string;
    dashed?: boolean;
}

function upsertFlowNode(nodes: Map<string, FlowNode>, rawToken: string): FlowNode | null {
    const token = rawToken.trim().replace(/;$/, '');
    if (!token) return null;
    const match = /^([A-Za-z0-9_-]+)\s*(?:\(\(([^)]+)\)\)|\(\[([^\]]+)\]\)|\[([^\]]+)\]|\{([^}]+)\}|\(([^)]+)\))?$/.exec(token);
    if (!match) return null;
    const id = match[1]!;
    const existing = nodes.get(id);
    if (match[2] !== undefined) {
        const node: FlowNode = { id, label: match[2].trim(), shape: 'circle' };
        nodes.set(id, node);
        return node;
    }
    if (match[3] !== undefined || match[6] !== undefined) {
        const node: FlowNode = { id, label: (match[3] ?? match[6]!).trim(), shape: 'round' };
        nodes.set(id, node);
        return node;
    }
    if (match[4] !== undefined) {
        const node: FlowNode = { id, label: match[4].trim(), shape: 'rect' };
        nodes.set(id, node);
        return node;
    }
    if (match[5] !== undefined) {
        const node: FlowNode = { id, label: match[5].trim(), shape: 'diamond' };
        nodes.set(id, node);
        return node;
    }
    if (existing) return existing;
    const fallback: FlowNode = { id, label: id, shape: 'rect' };
    nodes.set(id, fallback);
    return fallback;
}

function renderFlowchartSvg(doc: Document, source: string): SVGSVGElement | null {
    const lines = source
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('%%'));
    if (lines.length === 0) return null;

    let horizontal = false;
    let startIdx = 0;
    const dirMatch = /^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)\b/i.exec(lines[0]!);
    if (dirMatch) {
        horizontal = /^(LR|RL)$/i.test(dirMatch[1]!);
        startIdx = 1;
    }

    const nodes = new Map<string, FlowNode>();
    const edges: FlowEdge[] = [];
    const arrowRe = /(-\.->|==>|-->)\s*(?:\|([^|]+)\|)?|--\s+([^-]+?)\s+-->/g;

    for (let i = startIdx; i < lines.length; i++) {
        const line = lines[i]!;
        if (/^(subgraph|end|classDef|class|style|linkStyle)\b/i.test(line)) continue;
        arrowRe.lastIndex = 0;
        const matches = [...line.matchAll(arrowRe)];
        if (matches.length === 0) {
            upsertFlowNode(nodes, line);
            continue;
        }
        let cursor = 0;
        let prevNode: FlowNode | null = null;
        for (let mIdx = 0; mIdx < matches.length; mIdx++) {
            const m = matches[mIdx]!;
            const idx = m.index ?? 0;
            const leftChunk = line.slice(cursor, idx).trim();
            if (leftChunk) prevNode = upsertFlowNode(nodes, leftChunk) ?? prevNode;
            const nextStart = idx + m[0].length;
            const nextArrow = matches[mIdx + 1]?.index ?? line.length;
            const rightChunk = line.slice(nextStart, nextArrow).trim();
            const nextNode = rightChunk ? upsertFlowNode(nodes, rightChunk) : null;
            if (prevNode && nextNode) {
                edges.push({
                    from: prevNode.id,
                    to: nextNode.id,
                    label: (m[2] ?? m[3])?.trim(),
                    dashed: m[1] === '-.->',
                });
                prevNode = nextNode;
            }
            cursor = nextArrow;
        }
    }

    if (nodes.size === 0 || (nodes.size === 1 && edges.length === 0 && !dirMatch)) return null;

    const order = [...nodes.keys()];
    const indeg = new Map<string, number>(order.map((id) => [id, 0]));
    const adj = new Map<string, string[]>(order.map((id) => [id, []]));
    for (const e of edges) {
        adj.get(e.from)?.push(e.to);
        indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
    }

    const rank = new Map<string, number>();
    const queue = order.filter((id) => (indeg.get(id) ?? 0) === 0);
    if (queue.length === 0 && order.length > 0) queue.push(order[0]!);
    const seen = new Set<string>(queue);
    for (const id of queue) rank.set(id, 0);

    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head]!;
        const r = rank.get(cur) ?? 0;
        for (const nxt of adj.get(cur) ?? []) {
            rank.set(nxt, Math.max(rank.get(nxt) ?? 0, r + 1));
            if (!seen.has(nxt)) {
                seen.add(nxt);
                queue.push(nxt);
            }
        }
    }
    for (const id of order) {
        if (!rank.has(id)) rank.set(id, 0);
    }

    const layers: string[][] = [];
    for (const id of order) {
        const r = rank.get(id) ?? 0;
        layers[r] ??= [];
        layers[r]!.push(id);
    }

    const nodeW = 128;
    const nodeH = 42;
    const gapMain = 46;
    const gapCross = 24;
    const pad = 16;
    const maxCrossCount = Math.max(1, ...layers.map((l) => l.length));
    const width = horizontal
        ? pad * 2 + layers.length * nodeW + Math.max(0, layers.length - 1) * gapMain
        : pad * 2 + maxCrossCount * nodeW + Math.max(0, maxCrossCount - 1) * gapCross;
    const height = horizontal
        ? pad * 2 + maxCrossCount * nodeH + Math.max(0, maxCrossCount - 1) * gapCross
        : pad * 2 + layers.length * nodeH + Math.max(0, layers.length - 1) * gapMain;

    const coords = new Map<string, { x: number; y: number }>();
    layers.forEach((layer, lIdx) => {
        const span = horizontal
            ? layer.length * nodeH + (layer.length - 1) * gapCross
            : layer.length * nodeW + (layer.length - 1) * gapCross;
        const offsetStart = ((horizontal ? height : width) - span) / 2;
        layer.forEach((id, i) => {
            const x = horizontal
                ? pad + lIdx * (nodeW + gapMain)
                : offsetStart + i * (nodeW + gapCross);
            const y = horizontal
                ? offsetStart + i * (nodeH + gapCross)
                : pad + lIdx * (nodeH + gapMain);
            coords.set(id, { x, y });
        });
    });

    const svg = svgEl(doc, 'svg', {
        class: 'vela-gm-svg',
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        'aria-label': 'Flowchart',
    });

    const markerId = `vela-gm-arrow-${Math.random().toString(36).slice(2, 8)}`;
    const defs = svgEl(doc, 'defs');
    const marker = svgEl(doc, 'marker', {
        id: markerId,
        viewBox: '0 0 10 10',
        refX: '9',
        refY: '5',
        markerWidth: '6',
        markerHeight: '6',
        orient: 'auto-start-reverse',
    });
    marker.appendChild(svgEl(doc, 'path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: GOOGLE_BRAND.blue }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    for (const edge of edges) {
        const a = coords.get(edge.from);
        const b = coords.get(edge.to);
        if (!a || !b) continue;
        const x1 = horizontal ? a.x + nodeW : a.x + nodeW / 2;
        const y1 = horizontal ? a.y + nodeH / 2 : a.y + nodeH;
        const x2 = horizontal ? b.x : b.x + nodeW / 2;
        const y2 = horizontal ? b.y + nodeH / 2 : b.y;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const d = horizontal
            ? `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
            : `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
        svg.appendChild(
            svgEl(doc, 'path', {
                d,
                fill: 'none',
                stroke: GOOGLE_BRAND.blue,
                'stroke-width': '1.6',
                'stroke-opacity': '0.85',
                ...(edge.dashed ? { 'stroke-dasharray': '4 3' } : {}),
                'marker-end': `url(#${markerId})`,
            }),
        );
        if (edge.label) {
            const labelW = Math.min(90, Math.max(32, edge.label.length * 6.5 + 10));
            svg.appendChild(
                svgEl(doc, 'rect', {
                    x: mx - labelW / 2,
                    y: my - 9,
                    width: labelW,
                    height: 18,
                    rx: 6,
                    fill: '#131722', // palette-exempt: edge pill backing inside SVG diagram
                    stroke: GOOGLE_BRAND.blue,
                    'stroke-opacity': '0.5',
                    'stroke-width': '1',
                }),
            );
            const tEl = svgEl(doc, 'text', {
                x: mx,
                y: my + 3.5,
                'text-anchor': 'middle',
                'font-size': '10',
                'font-weight': '600',
                fill: '#e8eaed', // palette-exempt: high-contrast SVG edge label text
            });
            tEl.textContent = edge.label.slice(0, 14);
            svg.appendChild(tEl);
        }
    }

    order.forEach((id, idx) => {
        const node = nodes.get(id)!;
        const pos = coords.get(id)!;
        const accent = GOOGLE_SERIES_PALETTE[idx % GOOGLE_SERIES_PALETTE.length]!;
        const cx = pos.x + nodeW / 2;
        const cy = pos.y + nodeH / 2;

        if (node.shape === 'diamond') {
            svg.appendChild(
                svgEl(doc, 'polygon', {
                    points: `${cx},${pos.y} ${pos.x + nodeW},${cy} ${cx},${pos.y + nodeH} ${pos.x},${cy}`,
                    fill: accent,
                    'fill-opacity': '0.16',
                    stroke: accent,
                    'stroke-width': '1.5',
                }),
            );
        } else if (node.shape === 'circle') {
            svg.appendChild(
                svgEl(doc, 'ellipse', {
                    cx,
                    cy,
                    rx: nodeW / 2,
                    ry: nodeH / 2,
                    fill: accent,
                    'fill-opacity': '0.16',
                    stroke: accent,
                    'stroke-width': '1.5',
                }),
            );
        } else {
            svg.appendChild(
                svgEl(doc, 'rect', {
                    x: pos.x,
                    y: pos.y,
                    width: nodeW,
                    height: nodeH,
                    rx: node.shape === 'round' ? nodeH / 2 : 8,
                    fill: accent,
                    'fill-opacity': '0.15',
                    stroke: accent,
                    'stroke-width': '1.5',
                }),
            );
        }

        const labelText = node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label;
        const textEl = svgEl(doc, 'text', {
            x: cx,
            y: cy + 4,
            'text-anchor': 'middle',
            'font-size': '11',
            'font-weight': '600',
            fill: 'currentColor',
        });
        textEl.textContent = labelText;
        svg.appendChild(textEl);
    });

    return svg;
}

interface ParsedChartSpec {
    type: 'line' | 'area' | 'bar' | 'pie' | 'donut';
    title?: string;
    labels: string[];
    series: Array<{ name: string; values: number[]; color: string }>;
}

function parseChartSpec(rawJson: string): ParsedChartSpec | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(rawJson);
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    const rawType = typeof obj.type === 'string' ? obj.type.toLowerCase() : 'line';
    const type: ParsedChartSpec['type'] =
        rawType === 'bar' || rawType === 'area' || rawType === 'pie' || rawType === 'donut' ? rawType : 'line';
    const title = typeof obj.title === 'string' ? obj.title : undefined;

    if (Array.isArray(obj.data) && obj.data.length > 0) {
        const labels: string[] = [];
        const values: number[] = [];
        for (const row of obj.data) {
            if (!row || typeof row !== 'object') continue;
            const rec = row as Record<string, unknown>;
            const val = Number(rec.value ?? rec.y);
            if (!Number.isFinite(val)) continue;
            labels.push(String(rec.label ?? rec.name ?? rec.x ?? labels.length + 1));
            values.push(val);
        }
        if (values.length === 0) return null;
        return {
            type,
            title,
            labels,
            series: [{ name: title ?? 'Value', values, color: GOOGLE_BRAND.blue }],
        };
    }

    if (!Array.isArray(obj.series) || obj.series.length === 0) return null;
    const series: ParsedChartSpec['series'] = [];
    obj.series.forEach((entry, idx) => {
        if (!entry || typeof entry !== 'object') return;
        const rec = entry as Record<string, unknown>;
        const rawVals = Array.isArray(rec.values) ? rec.values : Array.isArray(rec.data) ? rec.data : null;
        if (!rawVals) return;
        const values = rawVals.map((v) => Number(v)).filter((v) => Number.isFinite(v));
        if (values.length === 0) return;
        series.push({
            name: typeof rec.name === 'string' ? rec.name : `Series ${idx + 1}`,
            values,
            color:
                typeof rec.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(rec.color)
                    ? rec.color
                    : GOOGLE_SERIES_PALETTE[idx % GOOGLE_SERIES_PALETTE.length]!,
        });
    });
    if (series.length === 0) return null;
    const maxLen = Math.max(...series.map((s) => s.values.length));
    const labels = Array.isArray(obj.labels)
        ? obj.labels.map((l) => String(l))
        : Array.from({ length: maxLen }, (_, i) => String(i + 1));
    return { type, title, labels, series };
}

function renderGraphSvg(doc: Document, rawJson: string): { svg: SVGSVGElement; title?: string } | null {
    const spec = parseChartSpec(rawJson);
    if (!spec) return null;

    const width = 320;
    const height = spec.title ? 204 : 184;
    const svg = svgEl(doc, 'svg', {
        class: 'vela-gm-svg',
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        'aria-label': spec.title ?? 'Chart',
    });

    let topY = 12;
    if (spec.title) {
        const tEl = svgEl(doc, 'text', {
            x: 12,
            y: 18,
            'font-size': '11.5',
            'font-weight': '700',
            fill: 'currentColor',
        });
        tEl.textContent = spec.title.slice(0, 42);
        svg.appendChild(tEl);
        topY = 30;
    }

    if (spec.type === 'pie' || spec.type === 'donut') {
        const vals = spec.series[0]!.values.map((v) => Math.max(0, v));
        const total = vals.reduce((a, b) => a + b, 0) || 1;
        const cx = 74;
        const cy = topY + (height - topY) / 2;
        const r = 56;
        let angle = -Math.PI / 2;

        vals.forEach((v, i) => {
            const color = GOOGLE_SERIES_PALETTE[i % GOOGLE_SERIES_PALETTE.length]!;
            const slice = (v / total) * Math.PI * 2;
            if (slice >= Math.PI * 1.999) {
                svg.appendChild(svgEl(doc, 'circle', { cx, cy, r, fill: color, 'fill-opacity': '0.9' }));
            } else if (slice > 0) {
                const x1 = cx + Math.cos(angle) * r;
                const y1 = cy + Math.sin(angle) * r;
                const x2 = cx + Math.cos(angle + slice) * r;
                const y2 = cy + Math.sin(angle + slice) * r;
                const large = slice > Math.PI ? 1 : 0;
                svg.appendChild(
                    svgEl(doc, 'path', {
                        d: `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`,
                        fill: color,
                        'fill-opacity': '0.9',
                    }),
                );
            }
            angle += slice;

            if (i < 6) {
                const ly = topY + 20 + i * 22;
                svg.appendChild(svgEl(doc, 'rect', { x: 148, y: ly - 8, width: 9, height: 9, rx: 2, fill: color }));
                const lbl = svgEl(doc, 'text', { x: 162, y: ly, 'font-size': '10.5', fill: 'currentColor' });
                const pct = Math.round((v / total) * 100);
                lbl.textContent = `${(spec.labels[i] ?? `#${i + 1}`).slice(0, 14)} (${pct}%)`;
                svg.appendChild(lbl);
            }
        });
        if (spec.type === 'donut') {
            svg.appendChild(svgEl(doc, 'circle', { cx, cy, r: 28, fill: '#131722' })); // palette-exempt: donut center cutout inside SVG chart
        }
        return { svg, title: spec.title };
    }

    const padL = 40;
    const padR = 14;
    const padB = spec.series.length > 1 ? 36 : 24;
    const plotW = width - padL - padR;
    const plotH = Math.max(60, height - topY - padB);
    const allVals = spec.series.flatMap((s) => s.values);
    let minVal = Math.min(...allVals);
    let maxVal = Math.max(...allVals);
    if (spec.type === 'bar') minVal = Math.min(0, minVal);
    if (minVal === maxVal) {
        minVal -= 1;
        maxVal += 1;
    }
    const span = maxVal - minVal;
    const mapY = (v: number): number => topY + plotH - ((v - minVal) / span) * plotH;

    for (let g = 0; g <= 3; g++) {
        const gy = topY + (g / 3) * plotH;
        const val = maxVal - (g / 3) * span;
        svg.appendChild(
            svgEl(doc, 'line', {
                x1: padL,
                y1: gy,
                x2: width - padR,
                y2: gy,
                stroke: 'currentColor',
                'stroke-opacity': '0.14',
                'stroke-dasharray': g === 3 ? '' : '3 3',
            }),
        );
        const tick = svgEl(doc, 'text', {
            x: padL - 5,
            y: gy + 3,
            'text-anchor': 'end',
            'font-size': '9.5',
            'fill-opacity': '0.7',
            fill: 'currentColor',
        });
        tick.textContent = Math.abs(val) >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(Math.abs(val) < 10 ? 1 : 0);
        svg.appendChild(tick);
    }

    const count = Math.max(...spec.series.map((s) => s.values.length));
    if (spec.type === 'bar') {
        const groupW = plotW / Math.max(1, count);
        const barW = Math.max(4, Math.min(24, (groupW * 0.72) / spec.series.length));
        const baseY = mapY(0);
        spec.series.forEach((s, sIdx) => {
            s.values.forEach((v, i) => {
                const gx = padL + i * groupW + (groupW - barW * spec.series.length) / 2;
                const y = mapY(v);
                const h = Math.max(2, Math.abs(baseY - y));
                svg.appendChild(
                    svgEl(doc, 'rect', {
                        x: gx + sIdx * barW,
                        y: v >= 0 ? y : baseY,
                        width: Math.max(2, barW - 2),
                        height: h,
                        rx: 3,
                        fill: s.color,
                        'fill-opacity': '0.88',
                    }),
                );
            });
        });
    } else {
        spec.series.forEach((s) => {
            const pts = s.values.map((v, i) => {
                const x = count === 1 ? padL + plotW / 2 : padL + (i / (count - 1)) * plotW;
                return { x, y: mapY(v) };
            });
            const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
            if (spec.type === 'area' && pts.length > 1) {
                const first = pts[0]!;
                const last = pts[pts.length - 1]!;
                const bottom = topY + plotH;
                const d = `M ${first.x} ${bottom} L ${pts.map((p) => `${p.x} ${p.y}`).join(' L ')} L ${last.x} ${bottom} Z`;
                svg.appendChild(svgEl(doc, 'path', { d, fill: s.color, 'fill-opacity': '0.18' }));
            }
            svg.appendChild(
                svgEl(doc, 'polyline', {
                    points: poly,
                    fill: 'none',
                    stroke: s.color,
                    'stroke-width': '2',
                    'stroke-linecap': 'round',
                    'stroke-linejoin': 'round',
                }),
            );
            pts.forEach((p) => {
                svg.appendChild(svgEl(doc, 'circle', { cx: p.x, cy: p.y, r: 2.8, fill: s.color }));
            });
        });
    }

    const labelIdxs = count <= 5 ? Array.from({ length: count }, (_, i) => i) : [0, Math.floor((count - 1) / 2), count - 1];
    for (const i of labelIdxs) {
        const x =
            spec.type === 'bar'
                ? padL + (i + 0.5) * (plotW / Math.max(1, count))
                : count === 1
                  ? padL + plotW / 2
                  : padL + (i / (count - 1)) * plotW;
        const xLbl = svgEl(doc, 'text', {
            x,
            y: topY + plotH + 14,
            'text-anchor': 'middle',
            'font-size': '9.5',
            'fill-opacity': '0.75',
            fill: 'currentColor',
        });
        xLbl.textContent = (spec.labels[i] ?? String(i + 1)).slice(0, 10);
        svg.appendChild(xLbl);
    }

    if (spec.series.length > 1) {
        spec.series.slice(0, 4).forEach((s, i) => {
            const lx = padL + i * 70;
            const ly = height - 6;
            svg.appendChild(svgEl(doc, 'circle', { cx: lx, cy: ly - 3, r: 3.5, fill: s.color }));
            const tEl = svgEl(doc, 'text', { x: lx + 7, y: ly, 'font-size': '9.5', fill: 'currentColor' });
            tEl.textContent = s.name.slice(0, 10);
            svg.appendChild(tEl);
        });
    }

    return { svg, title: spec.title };
}

function appendDiagramCard(
    doc: Document,
    container: HTMLElement,
    badgeLabel: string,
    sourceLabel: string,
    svg: SVGSVGElement,
    rawCode: string,
): void {
    const card = doc.createElement('div');
    card.className = 'vela-gm-diagram';

    const head = doc.createElement('div');
    head.className = 'vela-gm-diagram-head';

    const badge = doc.createElement('span');
    badge.className = 'vela-gm-diagram-badge';
    badge.textContent = badgeLabel;

    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.className = 'vela-gm-diagram-toggle';
    toggle.textContent = sourceLabel;

    head.append(badge, toggle);

    const wrap = doc.createElement('div');
    wrap.className = 'vela-gm-svg-wrap';
    wrap.appendChild(svg);

    const src = doc.createElement('pre');
    src.className = 'vela-gm-diagram-src';
    src.hidden = true;
    src.textContent = rawCode;

    toggle.addEventListener('click', () => {
        src.hidden = !src.hidden;
    });

    card.append(head, wrap, src);
    container.appendChild(card);
}

function appendImageFigure(doc: Document, container: HTMLElement, alt: string, src: string): void {
    const figure = doc.createElement('figure');
    figure.className = 'vela-gm-figure';

    const img = doc.createElement('img');
    img.className = 'vela-gm-img';
    img.src = src;
    img.alt = alt || 'Gemini visual';
    img.loading = 'lazy';
    img.addEventListener('click', () => {
        figure.dataset.zoom = figure.dataset.zoom === '1' ? '0' : '1';
    });
    figure.appendChild(img);

    if (alt.trim()) {
        const cap = doc.createElement('figcaption');
        cap.className = 'vela-gm-figcaption';
        cap.textContent = alt.trim();
        figure.appendChild(cap);
    }

    container.appendChild(figure);
}

function appendInlineFormatted(doc: Document, target: HTMLElement, line: string): void {
    const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*)/g;
    let last = 0;
    for (const match of line.matchAll(tokenRe)) {
        const idx = match.index ?? 0;
        if (idx > last) target.appendChild(doc.createTextNode(line.slice(last, idx)));
        const raw = match[0];
        if (raw.startsWith('`') && raw.endsWith('`')) {
            const code = doc.createElement('code');
            code.className = 'vela-gm-code-inline';
            code.textContent = raw.slice(1, -1);
            target.appendChild(code);
        } else if (raw.startsWith('**') && raw.endsWith('**')) {
            const strong = doc.createElement('strong');
            strong.textContent = raw.slice(2, -2);
            target.appendChild(strong);
        }
        last = idx + raw.length;
    }
    if (last < line.length) target.appendChild(doc.createTextNode(line.slice(last)));
}

function isPineFence(lang: string): boolean {
    return (
        lang === 'pine' ||
        lang === 'pinescript' ||
        lang === 'pine-edit' ||
        lang === 'pine-editor' ||
        lang === 'pine-apply' ||
        lang === 'pine-run'
    );
}

interface PineFenceBlock {
    code: string;
    explicitApply: boolean;
    runOnChart: boolean;
}

function extractPineApplyBlock(prompt: string, reply: string): PineFenceBlock | null {
    const fenceRe = /```([a-zA-Z0-9_-]*)[ \t]*\n([\s\S]*?)```/g;
    let fallback: PineFenceBlock | null = null;
    for (const m of reply.matchAll(fenceRe)) {
        const lang = (m[1] ?? '').toLowerCase();
        if (!isPineFence(lang)) continue;
        const code = m[2]!.replace(/\n$/, '');
        if (!code.trim()) continue;
        const hasRunDirective = /^\s*\/\/\s*@run\b/m.test(code) || lang === 'pine-run';
        const isExplicit = lang === 'pine-edit' || lang === 'pine-editor' || lang === 'pine-apply' || lang === 'pine-run';
        if (isExplicit) {
            return { code, explicitApply: true, runOnChart: hasRunDirective };
        }
        const looksCompletePine = /^\s*(?:\/\/@version=|(?:indicator|study|strategy|library)\s*\()/m.test(code);
        if (looksCompletePine) {
            fallback = {
                code,
                explicitApply: false,
                runOnChart: hasRunDirective || /\b(run|add\s+to\s+chart|apply\s+to\s+chart|plot)\b/i.test(prompt),
            };
        }
    }
    if (fallback && /\b(pine\s*editor|editor|type|insert|apply|put|edit|fix|update|write|rewrite|modify|add\s+to\s+chart)\b/i.test(prompt)) {
        return fallback;
    }
    return null;
}

function renderFormattedText(
    doc: Document,
    container: HTMLElement,
    text: string,
    labels: {
        source: string;
        flowchart: string;
        chart: string;
        pineType: string;
        pineRun: string;
        pineOpen: string;
    },
    onPineAction?: (code: string, mode: 'type' | 'run' | 'open') => void,
): void {
    const fenceRe = /```([a-zA-Z0-9_-]*)[ \t]*\n([\s\S]*?)```/g;
    const imgLineRe = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
    let last = 0;
    const renderPlainSegment = (seg: string): void => {
        const lines = seg.split('\n');
        let list: HTMLUListElement | null = null;
        const flushList = (): void => {
            if (list) {
                container.appendChild(list);
                list = null;
            }
        };
        for (const rawLine of lines) {
            const trimmed = rawLine.trim();
            if (!trimmed) {
                flushList();
                continue;
            }
            const imgMatch = imgLineRe.exec(trimmed);
            if (imgMatch && isSafeImageUrl(imgMatch[2]!)) {
                flushList();
                appendImageFigure(doc, container, imgMatch[1] ?? '', imgMatch[2]!);
                continue;
            }
            const bullet = /^[-*]\s+(.*)$/.exec(trimmed);
            if (bullet) {
                if (!list) {
                    list = doc.createElement('ul');
                    list.className = 'vela-gm-ul';
                }
                const li = doc.createElement('li');
                appendInlineFormatted(doc, li, bullet[1]!);
                list.appendChild(li);
            } else {
                flushList();
                const p = doc.createElement('p');
                p.className = 'vela-gm-p';
                appendInlineFormatted(doc, p, trimmed);
                container.appendChild(p);
            }
        }
        flushList();
    };

    for (const m of text.matchAll(fenceRe)) {
        const idx = m.index ?? 0;
        if (idx > last) renderPlainSegment(text.slice(last, idx));
        const lang = (m[1] ?? '').toLowerCase();
        const code = m[2]!.replace(/\n$/, '');

        if (lang === 'mermaid' || lang === 'flowchart' || lang === 'graph') {
            const svg = renderFlowchartSvg(doc, code);
            if (svg) {
                appendDiagramCard(doc, container, labels.flowchart, labels.source, svg, code);
                last = idx + m[0].length;
                continue;
            }
        }
        if (lang === 'chart' || lang === 'vela-chart' || lang === 'graph-json') {
            const graph = renderGraphSvg(doc, code);
            if (graph) {
                appendDiagramCard(doc, container, graph.title || labels.chart, labels.source, graph.svg, code);
                last = idx + m[0].length;
                continue;
            }
        }

        if (isPineFence(lang) && onPineAction) {
            const card = doc.createElement('div');
            card.className = 'vela-gm-pinecard';

            const head = doc.createElement('div');
            head.className = 'vela-gm-pinehead';

            const badge = doc.createElement('span');
            badge.className = 'vela-gm-diagram-badge';
            badge.textContent = extractPineTitle(code) ?? 'Pine Script';

            const btns = doc.createElement('div');
            btns.className = 'vela-gm-pinebtns';

            const typeBtn = doc.createElement('button');
            typeBtn.type = 'button';
            typeBtn.className = 'vela-gm-pinebtn vela-gm-pinebtn--type';
            typeBtn.textContent = labels.pineType;
            typeBtn.addEventListener('click', () => onPineAction(code, 'type'));

            const runBtn = doc.createElement('button');
            runBtn.type = 'button';
            runBtn.className = 'vela-gm-pinebtn vela-gm-pinebtn--run';
            runBtn.textContent = labels.pineRun;
            runBtn.addEventListener('click', () => onPineAction(code, 'run'));

            const openBtn = doc.createElement('button');
            openBtn.type = 'button';
            openBtn.className = 'vela-gm-pinebtn vela-gm-pinebtn--open';
            openBtn.textContent = labels.pineOpen;
            openBtn.addEventListener('click', () => onPineAction(code, 'open'));

            btns.append(typeBtn, runBtn, openBtn);
            head.append(badge, btns);

            const pre = doc.createElement('pre');
            pre.className = 'vela-gm-pre';
            pre.textContent = code;

            card.append(head, pre);
            container.appendChild(card);
            last = idx + m[0].length;
            continue;
        }

        const pre = doc.createElement('pre');
        pre.className = 'vela-gm-pre';
        pre.textContent = code;
        container.appendChild(pre);
        last = idx + m[0].length;
    }
    if (last < text.length) renderPlainSegment(text.slice(last));
    if (!container.hasChildNodes()) container.textContent = text;
}

class GeminiPanelView {
    private readonly doc: Document;
    private readonly root: HTMLElement;
    private readonly modelSelect: HTMLSelectElement;
    private readonly keyBtn: HTMLButtonElement;
    private readonly keyDot: HTMLElement;
    private readonly keyBtnText: Text;
    private readonly historyBtn: HTMLButtonElement;
    private readonly newChatBtn: HTMLButtonElement;
    private readonly keyBox: HTMLElement;
    private readonly geminiSection: HTMLElement;
    private readonly claudeSection: HTMLElement;
    private readonly keyLabelEl: HTMLElement;
    private readonly geminiActivePill: HTMLElement;
    private readonly keyInput: HTMLInputElement;
    private readonly keyEyeBtn: HTMLButtonElement;
    private readonly keySaveBtn: HTMLButtonElement;
    private readonly keyClearBtn: HTMLButtonElement;
    private readonly claudeLabelEl: HTMLElement;
    private readonly claudeActivePill: HTMLElement;
    private readonly claudeKeyInput: HTMLInputElement;
    private readonly claudeEyeBtn: HTMLButtonElement;
    private readonly claudeSaveBtn: HTMLButtonElement;
    private readonly claudeClearBtn: HTMLButtonElement;
    private readonly keyHintEl: HTMLElement;
    private readonly historyDrawer: HTMLElement;
    private readonly historyTitleEl: HTMLElement;
    private readonly historyClearBtn: HTMLButtonElement;
    private readonly historyListEl: HTMLElement;
    private readonly threadEl: HTMLElement;
    private readonly errorEl: HTMLElement;
    private readonly ctxBtn: HTMLButtonElement;
    private readonly ctxBtnLabel: Text;
    private readonly pineChipBtn: HTMLButtonElement;
    private readonly textarea: HTMLTextAreaElement;
    private readonly sendBtn: HTMLButtonElement;

    private apiKeys: Record<AiProvider, string>;
    private model: string;
    private keyDrawerOpen: boolean;
    private historyDrawerOpen = false;
    private keyVisible = false;
    private claudeKeyVisible = false;
    private includeChartContext = true;
    private sessionId = makeSessionId();
    private historySessions: AiChatSession[] = [];
    private messages: GeminiMessage[] = [];
    private loading = false;
    private loadingDispose: (() => void) | null = null;
    private errorText = '';
    private abortCtrl: AbortController | null = null;
    private draftTextColor: string;
    private readonly generate: (params: GeminiRequestParams) => Promise<string>;

    constructor(
        private readonly ctx: WidgetContext,
        body: HTMLElement,
        opts: GeminiPanelOptions,
    ) {
        this.doc = body.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS_TEXT, this.doc);
        body.style.padding = '0';
        body.style.overflow = 'hidden';

        this.generate = opts.generateContent ?? defaultGenerateContent;
        this.apiKeys = {
            gemini: (readStorage(API_KEY_STORAGE) || opts.apiKey || '').trim(),
            claude: (readStorage(CLAUDE_KEY_STORAGE) || opts.claudeApiKey || '').trim(),
        };
        const storedModel = readStorage(MODEL_STORAGE);
        const validStored = AI_MODELS.some((m) => m.id === storedModel) ? storedModel : '';
        this.model = validStored || opts.defaultModel || GEMINI_MODELS[0].id;
        if (storedModel && !validStored) writeStorage(MODEL_STORAGE, this.model);
        this.historySessions = loadChatHistory();
        this.keyDrawerOpen = !this.activeApiKey();
        this.draftTextColor = this.nextChatColor();

        this.root = this.doc.createElement('div');
        this.root.className = 'vela-gm';
        this.root.dataset.provider = this.activeProvider();
        this.root.style.setProperty('--_gm-blue', GOOGLE_BRAND.blue);
        this.root.style.setProperty('--_gm-red', GOOGLE_BRAND.red);
        this.root.style.setProperty('--_gm-yellow', GOOGLE_BRAND.yellow);
        this.root.style.setProperty('--_gm-green', GOOGLE_BRAND.green);
        this.root.style.setProperty('--_gm-glow', GOOGLE_BRAND.glow);
        this.root.style.setProperty('--_gm-sparkle', GOOGLE_BRAND.sparkleGrad);
        this.root.style.setProperty('--_gm-claude', CLAUDE_BRAND.accent);
        this.root.style.setProperty('--_gm-claude-grad', CLAUDE_BRAND.grad);

        const ribbon = this.doc.createElement('div');
        ribbon.className = 'vela-gm-ribbon';

        // Top controls bar (grouped model selector + API keys toggle + History + New chat)
        const bar = this.doc.createElement('div');
        bar.className = 'vela-gm-bar';

        this.modelSelect = this.doc.createElement('select');
        this.modelSelect.className = 'vela-gm-model';
        this.modelSelect.setAttribute('aria-label', this.t(TEXT.modelLabel));

        const geminiGroup = this.doc.createElement('optgroup');
        geminiGroup.label = this.t(TEXT.modelGroupGemini);
        for (const m of GEMINI_MODELS) {
            const opt = this.doc.createElement('option');
            opt.value = m.id;
            opt.textContent = m.label;
            geminiGroup.appendChild(opt);
        }
        const claudeGroup = this.doc.createElement('optgroup');
        claudeGroup.label = this.t(TEXT.modelGroupClaude);
        for (const m of CLAUDE_MODELS) {
            const opt = this.doc.createElement('option');
            opt.value = m.id;
            opt.textContent = m.label;
            claudeGroup.appendChild(opt);
        }
        this.modelSelect.append(geminiGroup, claudeGroup);

        if (!AI_MODELS.some((m) => m.id === this.model)) {
            const custom = this.doc.createElement('option');
            custom.value = this.model;
            custom.textContent = this.model;
            this.modelSelect.appendChild(custom);
        }
        this.modelSelect.value = this.model;
        this.modelSelect.addEventListener('change', () => {
            this.switchModel(this.modelSelect.value);
        });

        this.keyBtn = this.doc.createElement('button');
        this.keyBtn.type = 'button';
        this.keyBtn.className = 'vela-gm-barbtn';
        this.keyDot = this.doc.createElement('span');
        this.keyDot.className = 'vela-gm-dot';
        this.keyBtnText = this.doc.createTextNode(this.t(TEXT.keyButton));
        this.keyBtn.append(this.keyDot, iconEl('gemini-key', this.doc), this.keyBtnText);
        this.keyBtn.addEventListener('click', () => {
            this.keyDrawerOpen = !this.keyDrawerOpen;
            if (this.keyDrawerOpen) this.historyDrawerOpen = false;
            this.syncKeyDrawer();
            this.syncHistoryDrawer();
        });

        this.newChatBtn = this.doc.createElement('button');
        this.newChatBtn.type = 'button';
        this.newChatBtn.className = 'vela-gm-barbtn vela-gm-barbtn--icon';
        this.newChatBtn.setAttribute('aria-label', this.t(TEXT.newChat));
        this.newChatBtn.title = this.t(TEXT.newChat);
        this.newChatBtn.appendChild(iconEl('gemini-plus', this.doc));
        this.newChatBtn.addEventListener('click', () => this.clearChat());

        this.historyBtn = this.doc.createElement('button');
        this.historyBtn.type = 'button';
        this.historyBtn.className = 'vela-gm-barbtn vela-gm-histbtn';
        this.historyBtn.setAttribute('aria-label', this.t(TEXT.historyButton));
        this.historyBtn.title = this.t(TEXT.historyButton);
        this.historyBtn.appendChild(iconEl('gemini-history', this.doc));
        this.historyBtn.addEventListener('click', () => {
            this.historyDrawerOpen = !this.historyDrawerOpen;
            if (this.historyDrawerOpen) this.keyDrawerOpen = false;
            this.syncKeyDrawer();
            this.syncHistoryDrawer();
        });

        bar.append(this.modelSelect, this.keyBtn, this.newChatBtn, this.historyBtn);

        // Collapsible multi-provider API key configuration drawer (Gemini + Claude)
        this.keyBox = this.doc.createElement('div');
        this.keyBox.className = 'vela-gm-keybox';

        this.geminiSection = this.doc.createElement('div');
        this.geminiSection.className = 'vela-gm-keysection';
        this.geminiSection.dataset.provider = 'gemini';

        const geminiHead = this.doc.createElement('div');
        geminiHead.className = 'vela-gm-keyhead';
        this.keyLabelEl = this.doc.createElement('div');
        this.keyLabelEl.className = 'vela-gm-keylabel';
        this.keyLabelEl.textContent = this.t(TEXT.apiKeyLabel);
        this.geminiActivePill = this.doc.createElement('span');
        this.geminiActivePill.className = 'vela-gm-keypill';
        this.geminiActivePill.textContent = this.t(TEXT.providerGemini);
        geminiHead.append(this.keyLabelEl, this.geminiActivePill);

        const keyRow = this.doc.createElement('div');
        keyRow.className = 'vela-gm-keyrow';
        const keyWrap = this.doc.createElement('div');
        keyWrap.className = 'vela-gm-keyinput-wrap';

        this.keyInput = this.doc.createElement('input');
        this.keyInput.type = 'password';
        this.keyInput.className = 'vela-gm-keyinput';
        this.keyInput.autocomplete = 'off';
        this.keyInput.spellcheck = false;
        this.keyInput.placeholder = this.t(TEXT.apiKeyPlaceholder);
        this.keyInput.value = this.apiKeys.gemini;
        this.keyInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.saveApiKey('gemini');
            }
        });

        this.keyEyeBtn = this.doc.createElement('button');
        this.keyEyeBtn.type = 'button';
        this.keyEyeBtn.className = 'vela-gm-eye';
        this.keyEyeBtn.setAttribute('aria-label', this.t(TEXT.showKey));
        this.keyEyeBtn.appendChild(iconEl('eye', this.doc));
        this.keyEyeBtn.addEventListener('click', () => {
            this.keyVisible = !this.keyVisible;
            this.keyInput.type = this.keyVisible ? 'text' : 'password';
            this.keyEyeBtn.replaceChildren(iconEl(this.keyVisible ? 'eye-off' : 'eye', this.doc));
            this.keyEyeBtn.setAttribute('aria-label', this.t(this.keyVisible ? TEXT.hideKey : TEXT.showKey));
        });
        keyWrap.append(this.keyInput, this.keyEyeBtn);

        this.keySaveBtn = this.doc.createElement('button');
        this.keySaveBtn.type = 'button';
        this.keySaveBtn.className = 'vela-gm-keysave';
        this.keySaveBtn.textContent = this.t(TEXT.saveKey);
        this.keySaveBtn.addEventListener('click', () => this.saveApiKey('gemini'));

        this.keyClearBtn = this.doc.createElement('button');
        this.keyClearBtn.type = 'button';
        this.keyClearBtn.className = 'vela-gm-keyclear';
        this.keyClearBtn.textContent = this.t(TEXT.clearKey);
        this.keyClearBtn.addEventListener('click', () => this.clearApiKey('gemini'));

        keyRow.append(keyWrap, this.keySaveBtn, this.keyClearBtn);
        this.geminiSection.append(geminiHead, keyRow);

        // Claude section inside the same key drawer
        this.claudeSection = this.doc.createElement('div');
        this.claudeSection.className = 'vela-gm-keysection';
        this.claudeSection.dataset.provider = 'claude';

        const claudeHead = this.doc.createElement('div');
        claudeHead.className = 'vela-gm-keyhead';
        this.claudeLabelEl = this.doc.createElement('div');
        this.claudeLabelEl.className = 'vela-gm-keylabel';
        this.claudeLabelEl.textContent = this.t(TEXT.claudeKeyLabel);
        this.claudeActivePill = this.doc.createElement('span');
        this.claudeActivePill.className = 'vela-gm-keypill';
        this.claudeActivePill.textContent = this.t(TEXT.providerClaude);
        claudeHead.append(this.claudeLabelEl, this.claudeActivePill);

        const claudeRow = this.doc.createElement('div');
        claudeRow.className = 'vela-gm-keyrow';
        const claudeWrap = this.doc.createElement('div');
        claudeWrap.className = 'vela-gm-keyinput-wrap';

        this.claudeKeyInput = this.doc.createElement('input');
        this.claudeKeyInput.type = 'password';
        this.claudeKeyInput.className = 'vela-gm-keyinput vela-gm-keyinput--claude';
        this.claudeKeyInput.autocomplete = 'off';
        this.claudeKeyInput.spellcheck = false;
        this.claudeKeyInput.placeholder = this.t(TEXT.claudeKeyPlaceholder);
        this.claudeKeyInput.value = this.apiKeys.claude;
        this.claudeKeyInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.saveApiKey('claude');
            }
        });

        this.claudeEyeBtn = this.doc.createElement('button');
        this.claudeEyeBtn.type = 'button';
        this.claudeEyeBtn.className = 'vela-gm-eye';
        this.claudeEyeBtn.setAttribute('aria-label', this.t(TEXT.showKey));
        this.claudeEyeBtn.appendChild(iconEl('eye', this.doc));
        this.claudeEyeBtn.addEventListener('click', () => {
            this.claudeKeyVisible = !this.claudeKeyVisible;
            this.claudeKeyInput.type = this.claudeKeyVisible ? 'text' : 'password';
            this.claudeEyeBtn.replaceChildren(iconEl(this.claudeKeyVisible ? 'eye-off' : 'eye', this.doc));
            this.claudeEyeBtn.setAttribute('aria-label', this.t(this.claudeKeyVisible ? TEXT.hideKey : TEXT.showKey));
        });
        claudeWrap.append(this.claudeKeyInput, this.claudeEyeBtn);

        this.claudeSaveBtn = this.doc.createElement('button');
        this.claudeSaveBtn.type = 'button';
        this.claudeSaveBtn.className = 'vela-gm-keysave vela-gm-keysave--claude';
        this.claudeSaveBtn.textContent = this.t(TEXT.saveKey);
        this.claudeSaveBtn.addEventListener('click', () => this.saveApiKey('claude'));

        this.claudeClearBtn = this.doc.createElement('button');
        this.claudeClearBtn.type = 'button';
        this.claudeClearBtn.className = 'vela-gm-keyclear vela-gm-keyclear--claude';
        this.claudeClearBtn.textContent = this.t(TEXT.clearKey);
        this.claudeClearBtn.addEventListener('click', () => this.clearApiKey('claude'));

        claudeRow.append(claudeWrap, this.claudeSaveBtn, this.claudeClearBtn);
        this.claudeSection.append(claudeHead, claudeRow);

        this.keyHintEl = this.doc.createElement('div');
        this.keyHintEl.className = 'vela-gm-keyhint';
        this.keyHintEl.textContent = this.t(TEXT.keyHint);

        this.keyBox.append(this.geminiSection, this.claudeSection, this.keyHintEl);

        // Collapsible AI chat history drawer
        this.historyDrawer = this.doc.createElement('div');
        this.historyDrawer.className = 'vela-gm-history';
        this.historyDrawer.hidden = true;
        const histHead = this.doc.createElement('div');
        histHead.className = 'vela-gm-histhead';
        this.historyTitleEl = this.doc.createElement('div');
        this.historyTitleEl.className = 'vela-gm-histtitle';
        this.historyTitleEl.textContent = this.t(TEXT.historyTitle);
        this.historyClearBtn = this.doc.createElement('button');
        this.historyClearBtn.type = 'button';
        this.historyClearBtn.className = 'vela-gm-histclear';
        this.historyClearBtn.textContent = this.t(TEXT.historyClearAll);
        this.historyClearBtn.addEventListener('click', () => this.clearAllHistory());
        histHead.append(this.historyTitleEl, this.historyClearBtn);
        this.historyListEl = this.doc.createElement('div');
        this.historyListEl.className = 'vela-gm-histlist';
        this.historyDrawer.append(histHead, this.historyListEl);

        // Chat message thread
        this.threadEl = this.doc.createElement('div');
        this.threadEl.className = 'vela-gm-thread';

        this.errorEl = this.doc.createElement('div');
        this.errorEl.className = 'vela-gm-error';
        this.errorEl.hidden = true;

        // Bottom composer with chart context toggle
        const composer = this.doc.createElement('div');
        composer.className = 'vela-gm-composer';

        const ctxRow = this.doc.createElement('div');
        ctxRow.className = 'vela-gm-ctxrow';

        this.ctxBtn = this.doc.createElement('button');
        this.ctxBtn.type = 'button';
        this.ctxBtn.className = 'vela-gm-ctxchip';
        this.ctxBtnLabel = this.doc.createTextNode('');
        this.ctxBtn.append(iconEl('gemini', this.doc), this.ctxBtnLabel);
        this.ctxBtn.addEventListener('click', () => {
            this.includeChartContext = !this.includeChartContext;
            this.syncContextChip();
        });

        this.pineChipBtn = this.doc.createElement('button');
        this.pineChipBtn.type = 'button';
        this.pineChipBtn.className = 'vela-gm-pinechip';
        this.pineChipBtn.addEventListener('click', () => {
            this.openPineEditorPanel();
        });

        ctxRow.append(this.ctxBtn, this.pineChipBtn);

        const inputBox = this.doc.createElement('div');
        inputBox.className = 'vela-gm-inputbox';
        this.textarea = this.doc.createElement('textarea');
        this.textarea.className = 'vela-gm-textarea';
        this.textarea.rows = 2;
        this.textarea.placeholder = this.activePlaceholder();
        this.textarea.addEventListener('input', () => {
            this.textarea.style.height = 'auto';
            this.textarea.style.height = `${Math.min(120, Math.max(20, this.textarea.scrollHeight))}px`;
            this.syncComposer();
        });
        this.textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void this.submit();
            }
        });

        this.sendBtn = this.doc.createElement('button');
        this.sendBtn.type = 'button';
        this.sendBtn.className = 'vela-gm-send';
        this.sendBtn.setAttribute('aria-label', this.t(TEXT.send));
        this.sendBtn.appendChild(iconEl('gemini-send', this.doc));
        this.sendBtn.addEventListener('click', () => {
            if (this.loading) this.stopGeneration();
            else void this.submit();
        });

        inputBox.append(this.textarea, this.sendBtn);
        composer.append(ctxRow, inputBox);
        this.textarea.style.color = this.draftTextColor;

        this.root.append(ribbon, bar, this.keyBox, this.historyDrawer, this.threadEl, this.errorEl, composer);
        body.appendChild(this.root);

        this.syncKeyDrawer();
        this.syncHistoryDrawer();
        this.syncContextChip();
        this.renderThread();
        this.syncComposer();
    }

    private activeProvider(): AiProvider {
        return providerForModel(this.model);
    }

    private activeApiKey(provider: AiProvider = this.activeProvider()): string {
        return this.apiKeys[provider];
    }

    private activeProviderName(provider: AiProvider = this.activeProvider()): string {
        return this.t(provider === 'claude' ? TEXT.providerClaude : TEXT.providerGemini);
    }

    private activePlaceholder(): string {
        return this.t(TEXT.inputPlaceholder, { provider: this.activeProviderName() });
    }

    private switchModel(nextModel: string): void {
        this.model = nextModel;
        writeStorage(MODEL_STORAGE, this.model);
        const provider = this.activeProvider();
        this.root.dataset.provider = provider;
        this.textarea.placeholder = this.activePlaceholder();
        this.errorText = '';
        this.syncError();
        if (!this.activeApiKey(provider)) {
            this.keyDrawerOpen = true;
            this.historyDrawerOpen = false;
        }
        this.syncKeyDrawer();
        this.syncHistoryDrawer();
        this.renderThread();
        this.syncComposer();
    }

    relocalize(): void {
        this.modelSelect.setAttribute('aria-label', this.t(TEXT.modelLabel));
        this.keyBtnText.data = this.t(TEXT.keyButton);
        this.newChatBtn.setAttribute('aria-label', this.t(TEXT.newChat));
        this.newChatBtn.title = this.t(TEXT.newChat);
        this.historyBtn.setAttribute('aria-label', this.t(TEXT.historyButton));
        this.historyBtn.title = this.t(TEXT.historyButton);
        this.keyLabelEl.textContent = this.t(TEXT.apiKeyLabel);
        this.keyInput.placeholder = this.t(TEXT.apiKeyPlaceholder);
        this.keySaveBtn.textContent = this.t(TEXT.saveKey);
        this.keyClearBtn.textContent = this.t(TEXT.clearKey);
        this.claudeLabelEl.textContent = this.t(TEXT.claudeKeyLabel);
        this.claudeKeyInput.placeholder = this.t(TEXT.claudeKeyPlaceholder);
        this.claudeSaveBtn.textContent = this.t(TEXT.saveKey);
        this.claudeClearBtn.textContent = this.t(TEXT.clearKey);
        this.geminiActivePill.textContent = this.t(TEXT.providerGemini);
        this.claudeActivePill.textContent = this.t(TEXT.providerClaude);
        this.keyHintEl.textContent = this.t(TEXT.keyHint);
        this.historyTitleEl.textContent = this.t(TEXT.historyTitle);
        this.historyClearBtn.textContent = this.t(TEXT.historyClearAll);
        this.textarea.placeholder = this.activePlaceholder();
        this.syncContextChip();
        this.renderHistoryList();
        this.renderThread();
        this.syncComposer();
    }

    onOpen(): void {
        this.syncContextChip();
        this.syncKeyDrawer();
        const key = this.activeApiKey();
        if (key) setTimeout(() => this.textarea.focus(), 0);
        else setTimeout(() => (this.activeProvider() === 'claude' ? this.claudeKeyInput : this.keyInput).focus(), 0);
    }

    onChart(): void {
        this.syncContextChip();
    }

    destroy(): void {
        this.loadingDispose?.();
        this.loadingDispose = null;
        this.stopGeneration();
        this.root.remove();
    }

    private t(m: MessageLike, values?: MessageArgs): string {
        return textOf(this.ctx.i18n, m, values);
    }

    private saveApiKey(provider: AiProvider = this.activeProvider()): void {
        const input = provider === 'claude' ? this.claudeKeyInput : this.keyInput;
        const storageKey = provider === 'claude' ? CLAUDE_KEY_STORAGE : API_KEY_STORAGE;
        const next = input.value.trim();
        this.apiKeys[provider] = next;
        writeStorage(storageKey, next);
        if (next && this.activeApiKey()) {
            this.keyDrawerOpen = false;
            this.errorText = '';
            this.syncError();
        }
        this.syncKeyDrawer();
        this.renderThread();
        this.syncComposer();
    }

    private clearApiKey(provider: AiProvider = this.activeProvider()): void {
        const input = provider === 'claude' ? this.claudeKeyInput : this.keyInput;
        const storageKey = provider === 'claude' ? CLAUDE_KEY_STORAGE : API_KEY_STORAGE;
        this.apiKeys[provider] = '';
        input.value = '';
        writeStorage(storageKey, '');
        if (provider === this.activeProvider()) {
            this.keyDrawerOpen = true;
        }
        this.syncKeyDrawer();
        this.renderThread();
        this.syncComposer();
    }

    private syncKeyDrawer(): void {
        const provider = this.activeProvider();
        this.keyBox.hidden = !this.keyDrawerOpen;
        this.keyBtn.dataset.active = this.keyDrawerOpen ? '1' : '0';
        this.keyDot.dataset.ready = this.activeApiKey(provider) ? '1' : '0';
        this.geminiSection.dataset.active = provider === 'gemini' ? '1' : '0';
        this.claudeSection.dataset.active = provider === 'claude' ? '1' : '0';
        this.geminiActivePill.hidden = !this.apiKeys.gemini;
        this.claudeActivePill.hidden = !this.apiKeys.claude;
        this.keyClearBtn.hidden = !this.apiKeys.gemini;
        this.claudeClearBtn.hidden = !this.apiKeys.claude;
    }

    private syncHistoryDrawer(): void {
        this.historyDrawer.hidden = !this.historyDrawerOpen;
        this.historyBtn.dataset.active = this.historyDrawerOpen ? '1' : '0';
        if (this.historyDrawerOpen) this.renderHistoryList();
    }

    private persistCurrentSession(): void {
        if (this.messages.length === 0) return;
        const firstUser = this.messages.find((m) => m.role === 'user')?.text ?? 'Chat';
        const title = firstUser.replace(/\s+/g, ' ').trim().slice(0, 56) || 'Chat';
        const next: AiChatSession = {
            id: this.sessionId,
            title,
            model: this.model,
            provider: this.activeProvider(),
            updatedAt: Date.now(),
            messages: this.messages.map((m) => ({ ...m })),
        };
        const rest = this.historySessions.filter((s) => s.id !== this.sessionId);
        this.historySessions = [next, ...rest].slice(0, MAX_HISTORY_SESSIONS);
        saveChatHistory(this.historySessions);
        if (this.historyDrawerOpen) this.renderHistoryList();
    }

    private loadSession(session: AiChatSession): void {
        this.stopGeneration();
        this.sessionId = session.id;
        this.messages = session.messages.map((m) => ({ ...m }));
        if (AI_MODELS.some((m) => m.id === session.model)) {
            this.model = session.model;
            this.modelSelect.value = session.model;
            writeStorage(MODEL_STORAGE, this.model);
            this.root.dataset.provider = this.activeProvider();
            this.textarea.placeholder = this.activePlaceholder();
            this.syncKeyDrawer();
        }
        this.historyDrawerOpen = false;
        this.syncHistoryDrawer();
        this.errorText = '';
        this.syncError();
        this.renderThread();
        this.syncComposer();
    }

    private deleteSession(id: string): void {
        this.historySessions = this.historySessions.filter((s) => s.id !== id);
        saveChatHistory(this.historySessions);
        if (id === this.sessionId) {
            this.sessionId = makeSessionId();
            this.messages = [];
            this.renderThread();
        }
        this.renderHistoryList();
    }

    private clearAllHistory(): void {
        this.historySessions = [];
        saveChatHistory([]);
        this.sessionId = makeSessionId();
        this.renderHistoryList();
    }

    private renderHistoryList(): void {
        const doc = this.doc;
        this.historyListEl.replaceChildren();
        this.historyClearBtn.hidden = this.historySessions.length === 0;
        if (this.historySessions.length === 0) {
            const empty = doc.createElement('div');
            empty.className = 'vela-gm-histempty';
            empty.textContent = this.t(TEXT.historyEmpty);
            this.historyListEl.appendChild(empty);
            return;
        }
        for (const s of this.historySessions) {
            const row = doc.createElement('div');
            row.className = 'vela-gm-histrow';
            row.dataset.active = s.id === this.sessionId ? '1' : '0';

            const itemBtn = doc.createElement('button');
            itemBtn.type = 'button';
            itemBtn.className = 'vela-gm-histitem';
            const titleEl = doc.createElement('span');
            titleEl.className = 'vela-gm-histitem-title';
            titleEl.textContent = s.title;
            const modelInfo = AI_MODELS.find((m) => m.id === s.model);
            const metaEl = doc.createElement('span');
            metaEl.className = 'vela-gm-histitem-meta';
            metaEl.textContent = `${modelInfo?.label ?? s.model} · ${this.t(TEXT.historyMessages, { count: s.messages.length })}`;
            itemBtn.append(titleEl, metaEl);
            itemBtn.addEventListener('click', () => this.loadSession(s));

            const delBtn = doc.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'vela-gm-histdel';
            delBtn.setAttribute('aria-label', this.t(TEXT.historyDelete));
            delBtn.title = this.t(TEXT.historyDelete);
            delBtn.appendChild(iconEl('close', doc));
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.deleteSession(s.id);
            });

            row.append(itemBtn, delBtn);
            this.historyListEl.appendChild(row);
        }
    }

    syncContextChip(): void {
        this.ctxBtn.dataset.active = this.includeChartContext ? '1' : '0';
        this.ctxBtn.setAttribute('aria-pressed', this.includeChartContext ? 'true' : 'false');
        const symbol = this.ctx.symbol || '—';
        const tf = timeframeLabel(this.ctx.timeframe || 'D', this.ctx.i18n);
        this.ctxBtnLabel.data = this.includeChartContext
            ? this.t(TEXT.chartContextBadge, { symbol, tf })
            : this.t(TEXT.chartContext);

        const pineState = readPineEditor(this.ctx.host);
        if (pineState) {
            this.pineChipBtn.hidden = false;
            this.pineChipBtn.textContent = this.t(TEXT.pineChip, { name: pineState.name });
        } else {
            this.pineChipBtn.hidden = true;
        }
    }

    private openPineEditorPanel(): void {
        if (this.ctx.panels?.openId() !== 'pineEditor') {
            this.ctx.togglePanel?.('pineEditor', true);
        }
    }

    private applyCodeToPineEditor(code: string, opts: { runOnChart?: boolean; openPanel?: boolean; focus?: boolean } = {}): boolean {
        const title = extractPineTitle(code) ?? undefined;
        const ok = writePineEditor(this.ctx.host, code, {
            name: title,
            runOnChart: opts.runOnChart,
            focus: opts.focus,
            statusLabel: opts.runOnChart
                ? `Gemini updated & running "${title ?? 'Pine Script'}"`
                : `Gemini typed "${title ?? 'Pine Script'}" into editor`,
        });
        if (ok) {
            this.syncContextChip();
            this.ctx.toast?.(
                opts.runOnChart ? `Running "${title ?? 'Pine Script'}" from Gemini` : `Typed "${title ?? 'Pine Script'}" into Pine Editor`,
                'success',
            );
            if (opts.openPanel) this.openPineEditorPanel();
        }
        return ok;
    }

    private syncError(): void {
        this.errorEl.hidden = !this.errorText;
        this.errorEl.textContent = this.errorText;
    }

    private syncComposer(): void {
        if (this.loading) {
            this.sendBtn.disabled = false;
            this.sendBtn.dataset.busy = '1';
            this.sendBtn.setAttribute('aria-label', this.t(TEXT.stop));
            this.sendBtn.replaceChildren(iconEl('close', this.doc));
            return;
        }
        delete this.sendBtn.dataset.busy;
        this.sendBtn.disabled = !this.textarea.value.trim();
        this.sendBtn.setAttribute('aria-label', this.t(TEXT.send));
        this.sendBtn.replaceChildren(iconEl('gemini-send', this.doc));
    }

    private clearChat(): void {
        this.stopGeneration();
        this.persistCurrentSession();
        this.sessionId = makeSessionId();
        this.messages = [];
        this.errorText = '';
        this.syncError();
        this.renderThread();
        if (this.historyDrawerOpen) this.renderHistoryList();
    }

    private stopGeneration(): void {
        this.abortCtrl?.abort();
        this.abortCtrl = null;
        if (this.loading) {
            this.loading = false;
            this.renderThread();
            this.syncComposer();
        }
    }

    private isLightTheme(): boolean {
        try {
            return this.ctx.chart?.themeId === 'light';
        } catch {
            return false;
        }
    }

    private nextChatColor(avoid?: string): string {
        return pickRandomChatColor(this.isLightTheme(), avoid);
    }

    private buildChartContext(): string {
        const formatGuide =
            'You are Gemini AI embedded in the Vela charting workspace with direct access to its Pine Script Editor. When asked to write, edit, fix, or type Pine Script into the editor, provide the complete script in a ```pine-edit fenced block (or ```pine-run to also run it on the chart). You can also render flowcharts inside ```mermaid blocks (flowchart TD/LR), quantitative charts inside ```chart JSON blocks ({"type":"line"|"area"|"bar"|"pie"|"donut","title":"...","labels":[...],"series":[{"name":"...","values":[...]}]}), and images via Markdown ![alt](url).';
        const pineState = readPineEditor(this.ctx.host);
        const pineSection = pineState
            ? `\n\nPine Editor (open script):\nName: ${pineState.name}\nStatus: ${pineState.status || 'Ready'}\nSource:\n\`\`\`pine\n${pineState.source.slice(0, 12000)}\n\`\`\``
            : '';
        if (!this.includeChartContext) return `${formatGuide}${pineSection}`;
        let chart: WidgetContext['chart'] | undefined;
        try {
            chart = this.ctx.chart;
        } catch {
            chart = undefined;
        }
        const parts: string[] = [
            `Active symbol: ${this.ctx.symbol || 'unknown'}`,
            `Timeframe: ${timeframeLabel(this.ctx.timeframe || 'D', this.ctx.i18n)}`,
            `Price style: ${this.ctx.priceStyle || 'candles'}`,
        ];

        const readout = chart?.renderer.dataWindowReadout?.();
        if (readout?.ohlc) {
            const stamp = [readout.date, readout.time].filter(Boolean).join(' ');
            const vol = readout.ohlc.vol !== undefined ? ` Vol=${readout.ohlc.vol}` : '';
            parts.push(
                `Bar (${stamp || 'latest'}): O=${readout.ohlc.o} H=${readout.ohlc.h} L=${readout.ohlc.l} C=${readout.ohlc.c}${vol}`,
            );
            if (readout.groups.length > 0) {
                const inds = readout.groups
                    .slice(0, 8)
                    .map((g) => `${g.name}: ${g.rows.map((r) => `${r.label}=${r.value}`).join(', ')}`);
                parts.push(`Indicator readouts: ${inds.join(' | ')}`);
            }
        }

        const indicators = chart?.indicators() ?? [];
        if (indicators.length > 0) {
            parts.push(`Active indicators (${indicators.length}): ${indicators.map((i) => i.title).join(', ')}`);
        }

        const drawings = chart?.drawings.all() ?? [];
        if (drawings.length > 0) {
            parts.push(`Drawings on chart: ${drawings.length} (${drawings.slice(0, 6).map((d) => d.type).join(', ')})`);
        }

        return `${formatGuide} Help the trader concisely and accurately using the live chart & Pine Editor snapshot below when relevant.\n\n${parts.join('\n')}${pineSection}`;
    }

    private async submit(overrideText?: string): Promise<void> {
        if (this.loading) return;
        const prompt = (overrideText ?? this.textarea.value).trim();
        if (!prompt) return;

        const provider = this.activeProvider();
        const apiKey = this.activeApiKey(provider);
        if (!apiKey) {
            this.keyDrawerOpen = true;
            this.historyDrawerOpen = false;
            this.syncKeyDrawer();
            this.syncHistoryDrawer();
            this.errorText = this.t(provider === 'claude' ? TEXT.errorMissingClaudeKey : TEXT.errorMissingKey);
            this.syncError();
            (provider === 'claude' ? this.claudeKeyInput : this.keyInput).focus();
            return;
        }

        this.errorText = '';
        this.syncError();
        if (overrideText === undefined) {
            this.textarea.value = '';
            this.textarea.style.height = 'auto';
        }

        const userColor = this.draftTextColor || this.nextChatColor();
        this.draftTextColor = this.nextChatColor(userColor);
        this.textarea.style.color = this.draftTextColor;

        this.messages.push({ role: 'user', text: prompt, color: userColor, provider });
        this.persistCurrentSession();
        this.loading = true;
        this.renderThread();
        this.syncComposer();

        const ctrl = new AbortController();
        this.abortCtrl = ctrl;
        try {
            const reply = await this.generate({
                apiKey,
                model: this.model,
                messages: this.messages.map((m) => ({ role: m.role, text: m.text })),
                systemInstruction: this.buildChartContext(),
                signal: ctrl.signal,
            });
            if (ctrl.signal.aborted) return;
            if (!reply) {
                this.errorText = this.t(TEXT.errorEmptyResponse);
                this.syncError();
            } else {
                const pineAction = extractPineApplyBlock(prompt, reply);
                const pineApplied = pineAction
                    ? this.applyCodeToPineEditor(pineAction.code, { runOnChart: pineAction.runOnChart })
                    : false;
                this.messages.push({
                    role: 'model',
                    text: reply,
                    color: this.nextChatColor(userColor),
                    pineApplied,
                    provider,
                });
                this.persistCurrentSession();
            }
        } catch (err) {
            if (ctrl.signal.aborted) return;
            this.errorText = err instanceof Error ? err.message : this.t(TEXT.errorRequest, { status: 'error' });
            this.syncError();
        } finally {
            if (this.abortCtrl === ctrl) this.abortCtrl = null;
            this.loading = false;
            this.renderThread();
            this.syncComposer();
        }
    }

    private renderThread(): void {
        this.loadingDispose?.();
        this.loadingDispose = null;
        const doc = this.doc;
        this.threadEl.replaceChildren();

        if (this.messages.length === 0 && !this.loading) {
            const empty = doc.createElement('div');
            empty.className = 'vela-gm-empty';

            const iconBox = doc.createElement('div');
            iconBox.className = 'vela-gm-empty-icon';
            iconBox.appendChild(iconEl('gemini', doc));

            const title = doc.createElement('div');
            title.className = 'vela-gm-empty-title';
            title.textContent = this.t(TEXT.emptyTitle);

            const sub = doc.createElement('div');
            sub.className = 'vela-gm-empty-sub';
            const hasKey = Boolean(this.activeApiKey());
            sub.textContent = hasKey
                ? this.t(TEXT.emptySub)
                : this.t(this.activeProvider() === 'claude' ? TEXT.keyMissingClaude : TEXT.keyMissing);

            const prompts = doc.createElement('div');
            prompts.className = 'vela-gm-prompts';
            for (const p of [TEXT.promptSetup, TEXT.promptIndicators, TEXT.promptPine]) {
                const btn = doc.createElement('button');
                btn.type = 'button';
                btn.className = 'vela-gm-prompt';
                const label = this.t(p);
                btn.textContent = label;
                btn.addEventListener('click', () => {
                    void this.submit(label);
                });
                prompts.appendChild(btn);
            }

            empty.append(iconBox, title, sub, prompts);
            this.threadEl.appendChild(empty);
            return;
        }

        for (const msgEntry of this.messages) {
            const item = doc.createElement('div');
            item.className = 'vela-gm-msg';
            item.dataset.role = msgEntry.role;

            const meta = doc.createElement('div');
            meta.className = 'vela-gm-msg-meta';
            const author = doc.createElement('span');
            const msgProvider = msgEntry.provider ?? this.activeProvider();
            author.textContent = this.t(
                msgEntry.role === 'user' ? TEXT.you : msgProvider === 'claude' ? TEXT.claude : TEXT.gemini,
            );
            meta.appendChild(author);

            if (msgEntry.role === 'model') {
                const copyBtn = doc.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'vela-gm-copy';
                const copyLabel = doc.createTextNode(this.t(TEXT.copy));
                copyBtn.append(iconEl('gemini-copy', doc), copyLabel);
                copyBtn.addEventListener('click', () => {
                    void navigator.clipboard?.writeText(msgEntry.text);
                    copyLabel.data = this.t(TEXT.copied);
                    setTimeout(() => {
                        if (copyBtn.isConnected) copyLabel.data = this.t(TEXT.copy);
                    }, 1500);
                });
                meta.appendChild(copyBtn);
            }

            const bubble = doc.createElement('div');
            bubble.className = 'vela-gm-bubble';
            if (msgEntry.color) bubble.style.color = msgEntry.color;
            if (msgEntry.role === 'user') {
                bubble.textContent = msgEntry.text;
            } else {
                renderFormattedText(
                    doc,
                    bubble,
                    msgEntry.text,
                    {
                        source: this.t(TEXT.diagramSource),
                        flowchart: this.t(TEXT.flowchartLabel),
                        chart: this.t(TEXT.chartLabel),
                        pineType: this.t(TEXT.pineTypeInEditor),
                        pineRun: this.t(TEXT.pineRunOnChart),
                        pineOpen: this.t(TEXT.pineOpenEditor),
                    },
                    (code, mode) => {
                        if (mode === 'open') {
                            this.applyCodeToPineEditor(code, { openPanel: true, focus: true });
                        } else if (mode === 'run') {
                            this.applyCodeToPineEditor(code, { runOnChart: true });
                        } else {
                            this.applyCodeToPineEditor(code, { focus: true });
                        }
                    },
                );
                if (msgEntry.pineApplied) {
                    const applied = doc.createElement('div');
                    applied.className = 'vela-gm-pinebadge';
                    applied.textContent = this.t(TEXT.pineApplied);
                    bubble.appendChild(applied);
                }
            }

            item.append(meta, bubble);
            this.threadEl.appendChild(item);
        }

        if (this.loading) {
            const status = doc.createElement('div');
            status.className = 'vela-gm-status';
            status.style.display = 'flex';
            status.style.alignItems = 'center';
            status.style.gap = '10px';
            const loader = doc.createElement('div');
            loader.className = 'vela-gm-loading-logo';
            this.loadingDispose = mountMedusaLoadingContent(loader, {
                channel: 'gemini-loading',
                size: '42px',
                showLabel: false,
                i18n: this.ctx.i18n,
            });
            const label = doc.createElement('span');
            label.textContent = this.t(TEXT.thinking);
            status.append(loader, label);
            this.threadEl.appendChild(status);
        }

        this.threadEl.scrollTop = this.threadEl.scrollHeight;
    }
}

/** Register the Gemini AI side panel on the right sidebar. */
export function registerGeminiPanel(opts: GeminiPanelOptions = {}): () => void {
    const desc: SidePanelDescriptor = {
        id: 'gemini',
        title: TEXT.title,
        icon: 'gemini',
        order: 90,
        width: 360,
        resizable: true,
        minWidth: 280,
        maxWidth: 620,
        mount(ctx: WidgetContext, body: HTMLElement): SidePanelHandle {
            const view = new GeminiPanelView(ctx, body, opts);
            return {
                onChart: () => view.onChart(),
                onOpen: () => {
                    view.relocalize();
                    view.onOpen();
                },
                destroy: () => view.destroy(),
            };
        },
    };
    return registerSidePanel(desc);
}

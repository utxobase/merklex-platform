import { DARK_CHART, LIGHT_CHART, type UiTheme } from '@luxalgo/vela-ui/theme';
import { isDarkColor, mix } from './color';
import type { VelaTheme, ThemeId } from './options';

// The reference dark palette (the design spec's first-run chart cosmetics: surface,
// axis text, subtle grid, candle green/red).
export const DARK_THEME: VelaTheme = DARK_CHART;

export const LIGHT_THEME: VelaTheme = LIGHT_CHART;

/** Pure pitch-black dark theme (`theme: 'black'`). */
export const BLACK_THEME: VelaTheme = {
    background: '#000000',
    textColor: DARK_CHART.textColor,
    gridColor: '#161616',
    borderColor: '#262626',
    upColor: DARK_CHART.upColor,
    downColor: DARK_CHART.downColor,
    fontFamily: DARK_CHART.fontFamily,
};

/** A theme offered by id, next to Dark and Light, in the chart settings' theme choice. */
export interface RegisteredTheme {
    id: string;
    label: string;
    theme: VelaTheme | UiTheme;
}

const registry = new Map<string, RegisteredTheme>();

/** Offer a theme by id: `theme: '<id>'`, `setTheme('<id>')` and the chart settings' theme
 *  choice. Registering an id again replaces it. Returns the unregister function. */
export function registerTheme(entry: RegisteredTheme): () => void {
    if (entry.id === 'dark' || entry.id === 'light' || entry.id === 'black') throw new Error(`registerTheme: "${entry.id}" is a built-in theme`);
    registry.set(entry.id, entry);
    return () => {
        if (registry.get(entry.id) === entry) registry.delete(entry.id);
    };
}

/** The registered themes, in registration order. */
export function registeredThemes(): readonly RegisteredTheme[] {
    return [...registry.values()];
}

const resolved = new WeakMap<UiTheme, VelaTheme>();

/** The chart theme for a theme option. A `createTheme` result resolves to its chart colors
 *  with its settings (one object per theme, so re-resolving it is not a theme change); an
 *  unknown id resolves to the dark theme. */
export function resolveTheme(theme?: ThemeId | VelaTheme | UiTheme): VelaTheme {
    if (!theme || theme === 'dark') return DARK_THEME;
    if (theme === 'light') return LIGHT_THEME;
    if (theme === 'black') return BLACK_THEME;
    if (typeof theme === 'string') {
        const entry = registry.get(theme);
        return entry ? resolveTheme(entry.theme) : DARK_THEME;
    }
    if ('tokens' in theme) {
        let t = resolved.get(theme);
        if (!t) resolved.set(theme, (t = { ...theme.chart, ui: theme.settings }));
        return t;
    }
    return theme;
}

const themeKey = (t: VelaTheme) => JSON.stringify([t.background, t.textColor, t.gridColor, t.borderColor, t.upColor, t.downColor, t.fontFamily, t.ui ?? null]);

/** The id of the registered theme a chart theme is, if any. */
export function registeredThemeIdOf(theme: VelaTheme): string | null {
    const key = themeKey(theme);
    for (const entry of registry.values()) if (themeKey(resolveTheme(entry.theme)) === key) return entry.id;
    return null;
}

export const DEFAULT_THEME_CONTRAST = 50;

/** Normalize a contrast setting to an integer in `0..100` (default {@link DEFAULT_THEME_CONTRAST}). */
export function clampThemeContrast(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_THEME_CONTRAST;
    return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Derive an adjusted {@link VelaTheme} at the requested contrast level (`0..100`, where
 * `50` leaves `theme` untouched, `< 50` softens surfaces/borders/text/grid contrast, and
 * `> 50` deepens dark backgrounds and increases chrome, border, grid, and series contrast).
 */
export function applyThemeContrast(theme: VelaTheme, contrast: number): VelaTheme {
    const c = clampThemeContrast(contrast);
    if (c === DEFAULT_THEME_CONTRAST) return theme;
    const dark = isDarkColor(theme.background);
    const delta = (c - DEFAULT_THEME_CONTRAST) / DEFAULT_THEME_CONTRAST; // -1..+1
    const baseInk = dark ? '#ffffff' : '#000000';
    const baseOpposite = dark ? '#000000' : '#ffffff';

    let background: string;
    let textColor: string;
    let gridColor: string;
    let borderColor: string;
    let upColor: string;
    let downColor: string;
    let fg: string;
    let fgMuted: string;
    let fgBright: string;
    let surfaceElev: string;
    let surfaceOverlay: string;
    let borderStrong: string;

    if (delta > 0) {
        background = dark
            ? mix(theme.background, '#000000', delta * 0.75)
            : mix(theme.background, '#ffffff', delta * 0.65);
        textColor = mix(theme.textColor, baseInk, delta * 0.72);
        gridColor = mix(theme.gridColor, theme.textColor, delta * 0.25);
        borderColor = mix(theme.borderColor, baseInk, delta * 0.34);
        upColor = mix(theme.upColor, baseInk, delta * 0.14);
        downColor = mix(theme.downColor, baseInk, delta * 0.14);
        fg = mix(textColor, baseInk, 0.35 + delta * 0.55);
        fgMuted = mix(textColor, background, 0.28 - delta * 0.2);
        fgBright = baseInk;
        surfaceElev = mix(background, baseInk, 0.03 + delta * 0.08);
        surfaceOverlay = mix(background, baseInk, 0.04 + delta * 0.09);
        borderStrong = mix(borderColor, baseInk, 0.14 + delta * 0.32);
    } else {
        const t = -delta; // 0..1
        background = dark
            ? mix(theme.background, '#808080', t * 0.14)
            : mix(theme.background, '#808080', t * 0.12);
        textColor = mix(theme.textColor, background, t * 0.32);
        gridColor = mix(theme.gridColor, background, t * 0.72);
        borderColor = mix(theme.borderColor, background, t * 0.55);
        upColor = mix(theme.upColor, '#808080', t * 0.24);
        downColor = mix(theme.downColor, '#808080', t * 0.24);
        fg = mix(theme.textColor, background, 0.1 + t * 0.32);
        fgMuted = mix(theme.textColor, background, 0.35 + t * 0.3);
        fgBright = mix(baseInk, background, t * 0.35);
        surfaceElev = mix(background, baseInk, 0.03 * (1 - t * 0.45));
        surfaceOverlay = mix(background, baseInk, 0.04 * (1 - t * 0.45));
        borderStrong = mix(borderColor, baseOpposite, t * 0.25);
    }

    return {
        ...theme,
        background,
        textColor,
        gridColor,
        borderColor,
        upColor,
        downColor,
        ui: {
            ...theme.ui,
            tokens: {
                ...theme.ui?.tokens,
                fg,
                'fg-muted': fgMuted,
                'fg-bright': fgBright,
                'surface-elev': surfaceElev,
                'surface-overlay': surfaceOverlay,
                'border-strong': borderStrong,
            },
        },
    };
}

/** True when two resolved chart themes share identical colors, font, and UI settings. */
export function themesEqual(a: VelaTheme, b: VelaTheme): boolean {
    return a === b || themeKey(a) === themeKey(b);
}

/** Resolve a theme option or resolved theme back to its built-in or registered id. */
export function themeIdOf(theme?: ThemeId | VelaTheme | UiTheme): ThemeId {
    if (!theme) return 'dark';
    if (typeof theme === 'string') return theme;
    const t = resolveTheme(theme);
    const reg = registeredThemeIdOf(t);
    if (reg) return reg;
    if (t.background.trim().toLowerCase() === BLACK_THEME.background) return 'black';
    return isDarkColor(t.background) ? 'dark' : 'light';
}

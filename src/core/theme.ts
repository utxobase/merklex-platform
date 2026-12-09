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

/** 1980s phosphor CRT retro trading terminal theme (`theme: 'retro'`). */
export const RETRO_THEME: VelaTheme = {
    background: '#040b06', // palette-exempt: 1980s CRT phosphor cavity background
    textColor: '#38ff6c', // palette-exempt: 1980s P39 phosphor green ink
    gridColor: '#1b5e2e', // palette-exempt: 1980s CRT phosphor matrix grid
    borderColor: '#38ff6c', // palette-exempt: 1980s CRT green frame border
    upColor: '#38ff6c', // palette-exempt: 1980s phosphor green bullish candle
    downColor: '#ff3c82', // palette-exempt: 1980s arcade magenta bearish candle
    fontFamily: "'IBM Plex Mono', 'Courier New', ui-monospace, monospace",
    terminalStyle: 'retro',
    ui: {
        accent: '#00e5ff', // palette-exempt: 1980s CRT electric cyan accent
        radius: 'none',
        font: "'IBM Plex Mono', 'Courier New', ui-monospace, monospace",
        tokens: {
            'dur-fast': '40ms',
            'dur-med': '90ms',
            fg: '#4dff82', // palette-exempt: 1980s phosphor body text
            'fg-bright': '#9effb8', // palette-exempt: 1980s phosphor highlight ink
            'fg-muted': '#249e48', // palette-exempt: 1980s phosphor muted label
            'fg-faint': '#14662c', // palette-exempt: 1980s phosphor faint label
            'surface-elev': '#07140b', // palette-exempt: 1980s CRT elevated panel surface
            'surface-overlay': '#08180d', // palette-exempt: 1980s CRT overlay surface
            'surface-sunken': '#020704', // palette-exempt: 1980s CRT recessed field surface
            'border-strong': '#2ab550', // palette-exempt: 1980s CRT strong rule
            hover: 'rgba(56, 255, 108, 0.11)',
            'hover-strong': 'rgba(56, 255, 108, 0.22)',
            active: 'rgba(0, 229, 255, 0.20)',
            'selected-bg': '#38ff6c', // palette-exempt: 1980s CRT inverse green chip
            'selected-fg': '#030904', // palette-exempt: 1980s CRT inverse dark text
            'fg-on-fill': '#030904', // palette-exempt: dark phosphor contrast on bright accent
            highlight: '#ffea00', // palette-exempt: 1980s CRT yellow ticker highlight
            shadow: '2px 2px 0 rgba(0, 229, 255, 0.28), inset 1px 1px 0 rgba(56, 255, 108, 0.35)', // palette-exempt: 1980s CRT pixel window bevel
        },
    },
};

/** High-density amber-on-black institutional terminal theme (`theme: 'bloomberg'`). */
export const BLOOMBERG_THEME: VelaTheme = {
    background: '#000000',
    textColor: '#ffb000', // palette-exempt: institutional bright amber terminal ink
    gridColor: '#52380c', // palette-exempt: legible amber matrix gridline
    borderColor: '#ff9e1b', // palette-exempt: institutional amber axis frame border
    upColor: '#00e676', // palette-exempt: terminal bright emerald positive tick
    downColor: '#ff3b30', // palette-exempt: terminal crimson negative tick
    fontFamily: "'Consolas', 'IBM Plex Mono', 'SF Mono', ui-monospace, monospace",
    terminalStyle: 'bloomberg',
    ui: {
        accent: '#ff9e1b', // palette-exempt: institutional amber primary accent
        radius: 'none',
        font: "'Consolas', 'IBM Plex Mono', 'SF Mono', ui-monospace, monospace",
        tokens: {
            'dur-fast': '0ms',
            'dur-med': '45ms',
            fg: '#ffa726', // palette-exempt: institutional amber body text
            'fg-bright': '#ffd180', // palette-exempt: institutional bright amber ink
            'fg-muted': '#b87314', // palette-exempt: muted ochre terminal label
            'fg-faint': '#6e4308', // palette-exempt: dim amber grid caption
            'surface-elev': '#090a0d', // palette-exempt: dense terminal panel surface
            'surface-overlay': '#0d0e12', // palette-exempt: dense terminal popup surface
            'surface-sunken': '#020203', // palette-exempt: sunken amber command input surface
            'border-strong': '#ff8f00', // palette-exempt: high-contrast amber divider
            hover: 'rgba(255, 158, 27, 0.12)',
            'hover-strong': 'rgba(255, 158, 27, 0.22)',
            active: 'rgba(255, 158, 27, 0.20)',
            'selected-bg': '#ff9e1b', // palette-exempt: active amber key fill
            'selected-fg': '#000000',
            'fg-on-fill': '#000000',
            highlight: '#38bdf8', // palette-exempt: institutional blue key highlight
        },
    },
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
    if (theme === 'retro') return RETRO_THEME;
    if (theme === 'bloomberg') return BLOOMBERG_THEME;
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

const themeKey = (t: VelaTheme) => JSON.stringify([t.background, t.textColor, t.gridColor, t.borderColor, t.upColor, t.downColor, t.fontFamily, t.terminalStyle ?? null, t.ui ?? null]);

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
    if (themesEqual(t, RETRO_THEME)) return 'retro';
    if (themesEqual(t, BLOOMBERG_THEME)) return 'bloomberg';
    if (t.background.trim().toLowerCase() === BLACK_THEME.background) return 'black';
    return isDarkColor(t.background) ? 'dark' : 'light';
}

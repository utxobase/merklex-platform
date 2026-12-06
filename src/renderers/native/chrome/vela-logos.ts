// Merklex brand SVGs, used for both the attribution mark and the chart startup emblem.
// The bunny silhouette uses `currentColor` so it tracks the chart's ink on any theme,
// paired with red crown and orbital brush accents matching the mascot artwork.

const BUNNY_BODY_PATH =
    'M37.4 53.5 C36.8 49.0 38.4 45.2 40.6 43.2 C38.5 38.2 33.4 29.8 33.4 24.6 C33.4 20.8 36.2 19.8 38.8 20.6 C42.8 21.8 45.8 31.8 47.0 41.0 C48.8 40.6 52.0 40.5 54.0 40.9 C55.6 31.2 58.6 20.8 62.4 19.8 C65.2 19.2 67.2 21.0 67.0 24.4 C66.8 29.8 62.6 38.2 60.8 42.8 C61.8 43.5 62.7 44.2 63.4 45.0 L51.4 48.6 C49.4 49.2 48.6 49.5 47.6 48.2 C45.2 45.6 40.6 46.2 38.4 50.2 C37.9 51.2 37.6 52.4 37.4 53.5 Z ' +
    'M37.5 56.8 C40.8 59.6 45.8 58.8 48.2 54.2 C49.0 52.6 49.4 51.8 50.8 51.2 L64.2 47.2 C66.0 50.6 66.2 55.0 62.8 58.6 C60.6 60.8 58.2 61.8 56.6 62.2 C58.8 66.8 61.4 73.2 61.6 78.2 C61.8 82.4 59.0 84.6 55.6 84.2 C52.8 83.9 51.2 81.2 51.4 78.6 L49.4 78.6 C49.6 81.3 47.8 83.9 44.8 84.2 C41.4 84.5 38.8 82.0 39.2 77.6 C39.6 72.6 42.2 66.6 44.2 62.2 C41.4 61.4 39.0 59.6 37.5 56.8 Z ' +
    'M53.2 52.8 L60.8 52.2 C61.0 56.4 58.4 58.0 56.2 57.6 C54.0 57.2 53.0 55.2 53.2 52.8 Z ' +
    'M47.8 58.6 Q49.8 58.0 51.6 58.8 Q49.8 60.8 47.8 58.6 Z ' +
    'M46.2 66.2 C46.2 65.4 47.0 64.8 48.0 64.8 L52.8 64.8 C53.8 64.8 54.6 65.4 54.6 66.2 L55.4 76.4 C55.4 77.4 54.6 78.0 53.6 78.0 L47.2 78.0 C46.2 78.0 45.4 77.4 45.4 76.4 Z';

const BUNNY_CROWN_PATH =
    'M44.2 25.0 Q50.5 22.8 56.8 21.8 L56.4 23.5 Q50.2 24.4 43.8 26.7 Z ' +
    'M44.0 23.8 L42.4 16.8 L47.2 19.6 L50.4 10.6 L53.4 18.6 L58.6 13.8 L56.5 21.2 L54.6 21.6 L56.0 16.8 L52.6 20.4 L50.2 14.0 L47.9 21.6 L44.4 19.2 L45.6 23.4 Z';

const BUNNY_ORBIT_PATH =
    'M25.6 63.4 C31.8 56.2 58.0 44.4 78.8 43.2 C84.2 42.9 87.2 44.8 85.4 48.4 C84.8 49.5 83.2 50.8 81.2 52.2 C83.4 48.2 81.4 46.0 75.8 46.0 C58.6 46.0 34.4 56.0 27.6 63.2 Z ' +
    'M84.4 47.8 C85.8 51.6 74.0 60.8 52.8 68.8 C34.8 75.6 18.8 79.4 14.2 77.0 C12.4 76.0 13.4 72.8 18.6 68.8 C17.0 71.2 17.6 72.8 21.8 73.0 C31.0 73.4 48.2 67.6 63.6 60.2 C75.2 54.6 82.8 49.8 84.4 47.8 Z ' +
    'M19.8 77.6 L33.4 74.2 L23.6 78.6 Z M73.0 42.6 L82.6 42.2 L76.0 44.0 Z';

const BUNNY_ACCENT = '#ef1823'; // palette-exempt: bunny mascot crown and orbital ring accent

/** Mascot bunny emblem scaled cleanly to the 24px attribution box. */
export const VELA_MARK_SVG =
    `<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(12 12) scale(0.28) translate(-50 -48)">` +
    `<path fill="currentColor" fill-rule="evenodd" d="${BUNNY_BODY_PATH}"/>` +
    `<path fill="${BUNNY_ACCENT}" d="${BUNNY_CROWN_PATH}"/>` +
    `<path fill="${BUNNY_ACCENT}" d="${BUNNY_ORBIT_PATH}"/>` +
    `</g></svg>`;

/** "Merklex" wordmark shown beside the bunny emblem on hover. */
export const VELA_LETTERS_SVG =
    '<svg viewBox="0 0 68 24" aria-hidden="true"><text x="1" y="17.5" font-size="14.5" font-weight="600" letter-spacing="-0.02em" fill="currentColor" font-family="system-ui,sans-serif">Merklex</text></svg>';

/**
 * Layered bunny mascot SVG (`100x100`) used by the chart startup animation so the bunny,
 * crown, and orbital ring can animate on independent staggered timelines.
 */
export function createBunnyEmblemSvg(): string {
    return (
        `<svg viewBox="0 0 100 100" aria-hidden="true" width="100%" height="100%" style="overflow:visible;display:block">` +
        `<g class="vela-bunny-body" style="transform-box:fill-box;transform-origin:50% 65%">` +
        `<path fill="currentColor" fill-rule="evenodd" d="${BUNNY_BODY_PATH}"/>` +
        `</g>` +
        `<g class="vela-bunny-crown" style="transform-box:fill-box;transform-origin:50% 85%">` +
        `<path fill="${BUNNY_ACCENT}" d="${BUNNY_CROWN_PATH}"/>` +
        `</g>` +
        `<g class="vela-bunny-orbit" style="transform-box:fill-box;transform-origin:50% 56%">` +
        `<path fill="${BUNNY_ACCENT}" d="${BUNNY_ORBIT_PATH}"/>` +
        `</g>` +
        `</svg>`
    );
}

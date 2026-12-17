// Merklex brand SVGs, used for the in-chart bottom-left attribution mark, website chrome,
// and the animated Medusa chart loading / startup overlay.
// Main artwork uses `currentColor` so the mark flips cleanly between white and black inks on
// dark/light themes, paired with crimson snake-eye/tongue accents.

const MEDUSA_ACCENT = '#ef1823'; // palette-exempt: Medusa snake forked tongue and eye glow accent

export interface MedusaSnakeDef {
    id: string;
    origin: string;
    body: string;
    tongue: string;
    eyeCx: number;
    eyeCy: number;
}

// Classical right-facing Medusa face silhouette (forehead, brow crest, nose, parted lips, chin,
// jaw, throat, and draped bust) with carved eye-socket, cheek, and neck-ribbon cutouts (`even-odd`)
// so her profile reads sharply at both small icon sizes and large startup badges.
const MEDUSA_BUST_PATH =
    'M63.5 44.8 C69.8 43.2 75.8 44.4 79.4 46.2 C80.2 46.7 80.2 47.7 79.2 48.6 ' +
    'L83.4 53.8 C83.8 54.4 83.4 55.3 82.2 55.7 L79.8 56.3 ' +
    'C80.8 57.2 82.0 58.3 82.0 59.1 C82.0 59.7 80.8 60.2 79.8 60.4 ' +
    'C81.0 61.1 81.4 62.1 80.5 62.9 L78.8 63.6 ' +
    'C79.8 65.2 79.4 67.3 77.2 68.1 C74.4 69.1 70.6 68.6 66.8 67.2 ' +
    'C67.2 70.8 68.8 75.2 71.0 80.2 C72.6 84.0 71.8 88.2 68.4 91.2 ' +
    'C61.8 91.8 54.4 88.8 49.8 83.2 C45.8 78.2 45.8 71.2 49.6 65.6 ' +
    'C52.8 60.8 55.2 55.6 56.4 50.8 C57.8 46.4 60.2 45.6 63.5 44.8 Z ' +
    // Carved classical eye socket & brow shadow
    'M73.8 48.0 C76.0 47.8 77.8 48.6 78.4 50.0 C77.0 50.4 74.8 50.2 73.2 49.2 Z ' +
    // Sculpted cheekbone / jaw-shadow recess
    'M57.6 52.2 C62.2 52.6 66.4 56.6 68.8 62.6 C64.2 63.2 59.8 61.4 56.8 57.6 C55.6 55.8 55.8 53.6 57.6 52.2 Z ' +
    // Draped collar curve along the lower neck
    'M53.4 70.4 C54.8 75.6 58.6 80.6 64.2 84.2 C65.8 85.2 66.2 86.8 65.2 88.0 ' +
    'C58.8 86.4 54.0 81.8 52.4 76.0 C51.8 74.0 52.2 71.8 53.4 70.4 Z';

// Sweeping serpentine hair strands and temple curl framing the profile face cleanly.
const MEDUSA_HAIR_PATH =
    'M68.6 44.4 C62.4 42.2 57.2 37.8 50.2 36.0 C41.6 33.8 33.2 36.2 28.0 42.8 C25.8 45.8 25.6 49.6 28.2 52.0 ' +
    'C31.0 54.6 35.6 54.0 38.0 50.8 C39.8 48.0 39.0 44.4 36.2 43.2 C34.0 42.2 31.6 43.6 31.4 46.0 ' +
    'C31.2 48.0 33.0 49.4 34.6 48.6 C34.2 50.2 32.0 50.8 30.2 49.4 C28.2 47.8 28.2 44.6 30.4 41.8 ' +
    'C35.2 35.6 43.8 33.8 52.0 36.8 C58.6 39.2 63.6 42.8 68.6 44.4 Z ' +
    'M65.8 46.8 C59.4 45.2 53.8 40.4 45.6 39.2 C37.6 38.0 30.2 41.8 26.6 48.8 C24.4 53.2 26.0 58.6 30.8 60.4 ' +
    'C35.2 62.0 40.2 59.6 42.2 55.2 C40.6 57.4 36.6 58.4 33.2 57.0 C29.8 55.6 28.6 51.6 30.2 48.0 ' +
    'C32.8 42.4 39.4 40.0 46.2 41.4 C53.4 43.0 58.8 46.6 64.4 47.8 Z ' +
    'M61.6 49.6 C55.2 49.6 50.0 52.8 45.6 58.6 C41.4 64.0 35.8 67.6 29.6 66.4 C34.6 65.4 39.2 61.8 42.8 56.6 ' +
    'C47.0 50.6 53.2 47.4 60.6 48.4 Z ' +
    'M57.6 52.8 C52.4 55.0 48.8 59.4 45.8 64.8 C43.4 69.2 39.2 72.8 34.0 73.2 C38.0 71.2 41.4 67.2 43.8 62.2 ' +
    'C46.8 56.0 51.2 52.0 57.0 51.0 Z';

// Crown Fibonacci snake curl framing the top center.
const MEDUSA_SPIRAL_PATH =
    'M44.6 31.2 C39.0 31.2 35.2 27.0 35.8 21.4 C36.4 15.8 41.4 12.4 47.0 13.2 C52.8 14.0 56.0 19.4 54.6 24.8 ' +
    'C53.2 29.6 48.4 31.8 44.2 30.0 C40.8 28.6 39.4 24.8 40.8 21.6 C42.0 19.0 45.2 18.2 47.6 19.6 ' +
    'C49.4 20.6 49.8 23.0 48.4 24.6 C47.2 25.8 45.2 25.6 44.4 24.2 C45.4 24.6 46.4 24.0 46.6 23.0 ' +
    'C46.8 21.8 45.8 20.8 44.4 21.0 C42.6 21.2 41.6 23.0 42.2 24.8 C43.2 27.4 46.4 28.6 49.2 27.2 ' +
    'C52.6 25.4 53.6 20.8 51.2 17.6 C48.4 14.0 42.8 13.8 39.6 17.2 C36.8 20.2 37.2 25.6 41.0 28.4 Z';

// Six distinct striking serpents positioned around the hair crown so each extends cleanly forward.
export const MEDUSA_SNAKES: readonly MedusaSnakeDef[] = [
    {
        id: '1', // Top crest snake facing right
        origin: '32px 24px',
        body:
            'M30.4 26.2 C28.4 19.6 28.8 11.4 33.4 7.0 C36.6 3.8 41.8 3.6 45.6 5.6 L49.8 6.8 ' +
            'L45.4 8.2 L48.8 10.2 L43.4 9.8 C41.2 9.4 38.6 8.8 36.6 10.4 ' +
            'C33.8 12.8 33.8 19.0 35.6 25.4 Z',
        tongue: 'M48.8 8.2 L52.4 8.2 L54.4 6.8 L52.6 8.2 L54.2 9.8 L52.0 8.6 Z',
        eyeCx: 44.0,
        eyeCy: 6.7,
    },
    {
        id: '2', // Upper crown-right striking snake facing right
        origin: '54px 28px',
        body:
            'M54.2 31.4 C50.6 26.0 50.6 18.2 54.8 14.0 C58.0 10.8 63.4 11.2 66.8 13.8 L70.4 15.6 ' +
            'L65.8 16.4 L69.0 19.0 L63.6 17.8 C61.2 17.2 58.6 16.8 57.0 18.8 ' +
            'C55.0 21.4 56.2 26.6 58.8 31.2 Z',
        tongue: 'M69.2 17.2 L72.6 17.8 L74.6 16.6 L72.6 18.0 L74.0 19.6 L72.0 18.2 Z',
        eyeCx: 65.2,
        eyeCy: 14.5,
    },
    {
        id: '3', // Forehead S-curve serpent rising cleanly to the upper-right
        origin: '71px 44px',
        body:
            'M69.8 44.4 C74.4 41.8 77.6 37.6 75.2 32.6 C73.0 28.2 70.8 23.6 73.8 19.2 ' +
            'C76.4 15.4 81.6 15.2 85.4 17.8 L89.2 19.4 L84.8 20.4 L88.0 22.8 L82.6 21.8 ' +
            'C80.2 21.2 78.4 21.6 77.6 23.6 C76.6 26.4 79.0 30.0 80.8 34.2 ' +
            'C82.6 38.8 79.6 43.2 74.8 44.8 Z',
        tongue: 'M88.0 20.8 L91.6 21.2 L93.6 19.8 L91.6 21.4 L93.0 23.2 L91.0 21.8 Z',
        eyeCx: 84.0,
        eyeCy: 18.7,
    },
    {
        id: '4', // Upper-left arching serpent facing left
        origin: '26px 42px',
        body:
            'M25.6 43.6 C19.4 41.8 14.8 37.0 16.0 30.8 C16.8 26.4 19.8 22.4 24.4 20.8 ' +
            'C28.0 19.6 30.4 21.2 29.8 24.2 L23.6 24.6 L20.4 26.8 L17.6 24.2 L21.0 22.6 ' +
            'L17.4 21.6 L21.6 19.6 C25.6 17.8 31.2 18.6 33.4 22.4 C35.0 25.4 33.2 29.0 29.2 29.6 ' +
            'C24.2 30.4 20.8 32.8 21.2 36.2 C21.6 38.8 24.2 40.6 27.6 41.6 Z',
        tongue: 'M17.8 22.8 L14.2 22.4 L12.2 21.0 L14.2 22.6 L12.6 24.2 L14.6 23.0 Z',
        eyeCx: 22.8,
        eyeCy: 21.4,
    },
    {
        id: '5', // Lower-left cascading serpent facing down-left
        origin: '24px 48px',
        body:
            'M24.2 47.4 C18.2 45.2 12.6 47.0 11.4 52.0 C10.4 56.0 12.8 59.8 14.8 63.0 ' +
            'L15.4 67.2 L17.4 63.2 L19.6 66.0 L19.0 60.6 C18.6 58.2 16.4 55.6 16.4 53.0 ' +
            'C16.4 50.6 19.4 49.4 23.8 51.0 Z',
        tongue: 'M16.8 65.8 L17.2 69.2 L18.8 71.0 L17.2 69.4 L15.4 71.2 L16.6 69.0 Z',
        eyeCx: 15.8,
        eyeCy: 61.6,
    },
    {
        id: '6', // Bottom trailing serpent coiling down-right
        origin: '32px 66px',
        body:
            'M34.0 65.2 C27.2 64.2 22.4 68.4 23.2 74.2 C23.8 78.8 28.4 81.4 33.4 81.8 ' +
            'L37.4 83.2 L33.8 84.4 L37.0 86.6 L31.6 85.8 C25.2 84.8 19.2 80.8 18.6 74.2 ' +
            'C18.0 67.4 23.6 61.8 32.0 62.0 Z',
        tongue: 'M36.4 84.6 L39.8 85.6 L41.8 84.6 L39.8 85.8 L41.0 87.6 L39.2 86.0 Z',
        eyeCx: 32.6,
        eyeCy: 82.8,
    },
];

/** Concise vector Medusa bust + snakes emblem scaled cleanly to the 24px bottom-left canvas mark. */
export const VELA_MARK_SVG =
    `<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(12 12) scale(0.225) translate(-50 -48)">` +
    `<path fill="currentColor" fill-rule="evenodd" d="${MEDUSA_BUST_PATH}"/>` +
    `<path fill="currentColor" fill-rule="evenodd" d="${MEDUSA_HAIR_PATH}"/>` +
    `<path fill="currentColor" fill-rule="evenodd" d="${MEDUSA_SPIRAL_PATH}"/>` +
    MEDUSA_SNAKES.map(
        (s) =>
            `<path fill="currentColor" fill-rule="evenodd" d="${s.body}"/>` +
            `<path fill="${MEDUSA_ACCENT}" d="${s.tongue}"/>`,
    ).join('') +
    `</g></svg>`;

/** "Merklex" wordmark shown beside the Medusa emblem on hover. */
export const VELA_LETTERS_SVG =
    '<svg viewBox="0 0 68 24" aria-hidden="true"><text x="1" y="17.5" font-size="14.5" font-weight="600" letter-spacing="-0.02em" fill="currentColor" font-family="system-ui,sans-serif">Merklex</text></svg>';

/**
 * Multi-layered Medusa SVG (`100x100`) giving Medusa's classical face profile clear contrast,
 * while each snake, forked tongue, eye, and crown spiral sits on its own layer for smooth
 * forward-striking animation.
 */
export function createMedusaEmblemSvg(): string {
    const snakesMarkup = MEDUSA_SNAKES.map(
        (s) =>
            `<g class="vela-medusa-snake vela-medusa-snake-${s.id}" style="transform-box:view-box;transform-origin:${s.origin}">` +
            `<path fill="currentColor" fill-rule="evenodd" d="${s.body}"/>` +
            `<circle class="vela-medusa-eye" cx="${s.eyeCx}" cy="${s.eyeCy}" r="1.15" fill="${MEDUSA_ACCENT}"/>` +
            `<path class="vela-medusa-tongue" fill="${MEDUSA_ACCENT}" style="transform-box:fill-box;transform-origin:0% 50%" d="${s.tongue}"/>` +
            `</g>`,
    ).join('');

    return (
        `<svg viewBox="0 0 100 100" aria-hidden="true" width="100%" height="100%" style="overflow:visible;display:block">` +
        `<g class="vela-medusa-aura" style="transform-box:view-box;transform-origin:50px 50px">` +
        `<circle cx="50" cy="50" r="48" fill="none" stroke="${MEDUSA_ACCENT}" stroke-opacity="0.24" stroke-width="1"/>` +
        `</g>` +
        `<g class="vela-medusa-head" style="transform-box:view-box;transform-origin:64px 66px">` +
        `<path class="vela-medusa-bust" fill="currentColor" fill-rule="evenodd" d="${MEDUSA_BUST_PATH}"/>` +
        `<path class="vela-medusa-hair" fill="currentColor" fill-rule="evenodd" d="${MEDUSA_HAIR_PATH}"/>` +
        `</g>` +
        `<g class="vela-medusa-spiral" style="transform-box:view-box;transform-origin:45px 22px">` +
        `<path fill="currentColor" fill-rule="evenodd" d="${MEDUSA_SPIRAL_PATH}"/>` +
        `</g>` +
        snakesMarkup +
        `</svg>`
    );
}

// Keep the Merklex pirate bunny SVG exported for the Easter Bunny easter egg & startup test.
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

/** Layered bunny mascot SVG (`100x100`) used by the Easter Bunny easter egg overlay. */
export function createBunnyEmblemSvg(): string {
    return (
        `<svg viewBox="0 0 100 100" aria-hidden="true" width="100%" height="100%" style="overflow:visible;display:block">` +
        `<g class="vela-bunny-body" style="transform-box:fill-box;transform-origin:50% 65%">` +
        `<path fill="currentColor" fill-rule="evenodd" d="${BUNNY_BODY_PATH}"/>` +
        `</g>` +
        `<g class="vela-bunny-crown" style="transform-box:fill-box;transform-origin:50% 85%">` +
        `<path fill="${MEDUSA_ACCENT}" d="${BUNNY_CROWN_PATH}"/>` +
        `</g>` +
        `<g class="vela-bunny-orbit" style="transform-box:fill-box;transform-origin:50% 56%">` +
        `<path fill="${MEDUSA_ACCENT}" d="${BUNNY_ORBIT_PATH}"/>` +
        `</g>` +
        `</svg>`
    );
}

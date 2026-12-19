// Pure pixel-buffer builders converting Medusa monochrome alpha masks into RGBA
// textures with (R = sculpted luminance / facial shadow, G = crimson snake tongue mask,
// A = silhouette alpha + soft outer shadow halo).

export interface HeadTongueSpec {
    readonly name: string;
    readonly faceRad: number;
    readonly jx: number;
    readonly jy: number;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

// Tuned projection cutoffs along each snake head's forward direction (`faceRad`)
// where the narrow forked tongue emerges from the open jaw.
const TONGUE_CUTOFF_BY_NAME: Readonly<Record<string, number>> = {
    top: 42.0,
    left: 46.5,
    right: 44.0,
    hang: 35.0,
    low: 40.5,
};

function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
    return t * t * (3 - 2 * t);
}

/** Compute normalized `[0..1]` tongue weight at pixel `(px, py)` for a given snake head. */
export function computeSnakeTongueWeight(
    px: number,
    py: number,
    width: number,
    height: number,
    spec: HeadTongueSpec,
    srcR?: number,
    srcG?: number,
): number {
    if (spec.name === 'mid') {
        if (srcR === undefined || srcG === undefined) return 0;
        return clamp01((srcR - srcG) / 140);
    }
    const cutoff = TONGUE_CUTOFF_BY_NAME[spec.name];
    if (cutoff === undefined) return 0;
    const wx = spec.x + ((px + 0.5) * spec.w) / Math.max(1, width);
    const wy = spec.y + ((py + 0.5) * spec.h) / Math.max(1, height);
    const proj = (wx - spec.jx) * Math.cos(spec.faceRad) + (wy - spec.jy) * Math.sin(spec.faceRad);
    return smoothstep(cutoff - 0.8, cutoff + 1.1, proj);
}

/**
 * Convert an RGBA canvas snapshot of a snake head image into:
 * `R` = sculpted luminance (`255`), `G` = forked-tongue crimson mask (`0..255`),
 * `B` = `0`, `A` = source alpha (`0..255`).
 * `'mid'` carries its sculpted forked tongue baked directly in chroma (`R - G`).
 */
export function buildHeadTongueRgba(
    srcRgba: Uint8Array | Uint8ClampedArray,
    width: number,
    height: number,
    spec: HeadTongueSpec,
): Uint8Array {
    const total = width * height;
    const out = new Uint8Array(total * 4);
    const isChromaEncoded = spec.name === 'mid';
    for (let py = 0; py < height; py += 1) {
        const rowOff = py * width;
        for (let px = 0; px < width; px += 1) {
            const idx = (rowOff + px) * 4;
            const srcR = srcRgba[idx] ?? 0;
            const srcG = srcRgba[idx + 1] ?? 0;
            const alpha = isChromaEncoded ? (srcRgba[idx + 3] ?? 0) : srcR;
            if (alpha === 0) continue;
            const tongue = computeSnakeTongueWeight(px, py, width, height, spec, srcR, srcG);
            out[idx] = 255;
            out[idx + 1] = Math.round(tongue * 255);
            out[idx + 2] = 0;
            out[idx + 3] = alpha;
        }
    }
    return out;
}

/** Pass-through RGBA builder for articulated snake necks (`R = 255`, `G = 0`, `A = alpha`). */
export function buildNeckRgba(srcRgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
    const total = width * height;
    const out = new Uint8Array(total * 4);
    for (let i = 0; i < total; i += 1) {
        const idx = i * 4;
        const alpha = srcRgba[idx] ?? 0;
        if (alpha === 0) continue;
        out[idx] = 255;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = alpha;
    }
    return out;
}

/**
 * Convert Medusa's base monochrome mask into a sculpted relief RGBA texture:
 * - Preserves crisp illuminated facial profile contour (brow, eye, nose, lips, chin, jaw) & hair locks.
 * - Carves soft smoked cheek/jaw/under-brow facial shadows (`R` low in cheek interior, high along rims).
 * - Adds a subtle feathered outer drop shadow outside foreground edges (`A` > 0 with low `R`) for 3D depth.
 */
export function buildBaseShadowRgba(srcRgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
    const total = width * height;
    const out = new Uint8Array(total * 4);
    if (total === 0) return out;

    // 2-pass Chamfer 3-4 distance inside foreground + shallow outer halo distance in background
    const INF = 60000;
    const distIn = new Uint16Array(total);
    const distOut = new Uint16Array(total);

    for (let i = 0; i < total; i += 1) {
        const a = srcRgba[i * 4] ?? 0;
        if (a >= 128) {
            distIn[i] = INF;
            distOut[i] = 0;
        } else {
            distIn[i] = 0;
            distOut[i] = INF;
        }
    }

    const sweep = (buf: Uint16Array): void => {
        for (let y = 0; y < height; y += 1) {
            const row = y * width;
            const prevRow = (y - 1) * width;
            for (let x = 0; x < width; x += 1) {
                const i = row + x;
                let v = buf[i]!;
                if (v === 0) continue;
                if (x > 0) v = Math.min(v, buf[i - 1]! + 3);
                if (y > 0) {
                    v = Math.min(v, buf[prevRow + x]! + 3);
                    if (x > 0) v = Math.min(v, buf[prevRow + x - 1]! + 4);
                    if (x + 1 < width) v = Math.min(v, buf[prevRow + x + 1]! + 4);
                }
                buf[i] = v;
            }
        }
        for (let y = height - 1; y >= 0; y -= 1) {
            const row = y * width;
            const nextRow = (y + 1) * width;
            for (let x = width - 1; x >= 0; x -= 1) {
                const i = row + x;
                let v = buf[i]!;
                if (v === 0) continue;
                if (x + 1 < width) v = Math.min(v, buf[i + 1]! + 3);
                if (y + 1 < height) {
                    v = Math.min(v, buf[nextRow + x]! + 3);
                    if (x + 1 < width) v = Math.min(v, buf[nextRow + x + 1]! + 4);
                    if (x > 0) v = Math.min(v, buf[nextRow + x - 1]! + 4);
                }
                buf[i] = v;
            }
        }
    };

    sweep(distIn);
    sweep(distOut);

    const scale = Math.max(width / 881, height / 1178, 0.25);

    for (let y = 0; y < height; y += 1) {
        const uY = (y + 0.5) / height;
        const row = y * width;
        for (let x = 0; x < width; x += 1) {
            const i = row + x;
            const idx = i * 4;
            const rawAlpha = srcRgba[idx] ?? 0;
            const uX = (x + 0.5) / width;

            if (rawAlpha >= 24) {
                const dInPx = distIn[i]! / (3 * scale);
                // Face zone mask (right-lower cheek, brow, nose, lips, chin, under-jaw hollow)
                const faceRegion =
                    smoothstep(0.57, 0.63, uX) *
                    smoothstep(0.415, 0.455, uY) *
                    (1 - smoothstep(0.815, 0.865, uY));

                // Keep crisp bright rim (<= 4.5px) around brow/nose/lips/chin/jawline + temple curls,
                // then feather smoothly into deep sculpted facial shadow across cheek interior
                const contourRim = 1 - smoothstep(3.2, 16.5, dInPx);
                // Slight upper-right key highlight across hairline/brow/nose ridge vs lower-left cheek shadow
                const directional = 0.82 + 0.18 * clamp01(uX * 0.7 - uY * 0.45 + 0.15);
                const hairRimShade = smoothstep(0, 3.0, dInPx) * 0.08 + 0.92;
                const faceShade = 1 - faceRegion * (1 - contourRim) * 0.93;
                const shade = clamp01(faceShade * directional * hairRimShade);

                out[idx] = Math.round(shade * 255);
                out[idx + 1] = 0;
                out[idx + 2] = 0;
                out[idx + 3] = rawAlpha;
            } else {
                // Soft outer drop shadow along contour edges (~6px feather)
                const dOutPx = distOut[i]! / (3 * scale);
                if (dOutPx <= 6.5) {
                    const falloff = 1 - clamp01(dOutPx / 6.5);
                    out[idx] = 0;
                    out[idx + 1] = 0;
                    out[idx + 2] = 0;
                    out[idx + 3] = Math.round(falloff * falloff * 145);
                }
            }
        }
    }

    return out;
}

/**
 * Pass through Medusa's pre-composited RGBA portrait (`base.src`, blending the original
 * hair locks with the sculpted facial profile & shadow relief) into WebGL's `(R = lum, G = 0, A = alpha)` format.
 */
export function buildBaseFaceRgba(srcRgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
    const total = width * height;
    const out = new Uint8Array(total * 4);
    for (let i = 0; i < total; i += 1) {
        const idx = i * 4;
        const alpha = srcRgba[idx + 3] ?? 0;
        if (alpha === 0) continue;
        out[idx] = srcRgba[idx] ?? 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = alpha;
    }
    return out;
}

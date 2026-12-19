// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountMedusaLandingHero, type MedusaHeroHandle } from '../src/widget/medusa-hero';
import {
    createDragonRedParticlesLottieData,
    createGalaxyLottieData,
    evaluateLottieProp,
} from '../src/widget/medusa-lottie';
import { MEDUSA_STRIKE_DATA } from '../src/widget/medusa-strike-data';
import {
    buildBaseFaceRgba,
    buildBaseShadowRgba,
    buildHeadTongueRgba,
    computeSnakeTongueWeight,
} from '../src/widget/medusa-textures';

type RawGlob = (pattern: string | readonly string[], options: { query: string; import: string; eager: true }) => Record<string, string>;

function dispatchPointer(
    target: EventTarget,
    type: string,
    init: { clientX?: number; clientY?: number; button?: number; pointerId?: number; pointerType?: string } = {},
): void {
    const ev = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent & Record<string, unknown>;
    Object.defineProperty(ev, 'clientX', { value: init.clientX ?? 0 });
    Object.defineProperty(ev, 'clientY', { value: init.clientY ?? 0 });
    Object.defineProperty(ev, 'button', { value: init.button ?? 0 });
    Object.defineProperty(ev, 'pointerId', { value: init.pointerId ?? 1 });
    Object.defineProperty(ev, 'pointerType', { value: init.pointerType ?? 'mouse' });
    target.dispatchEvent(ev);
}

describe('medusa landing hero', () => {
    let nowMs = 1000;
    let rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];
    let nextRafId = 1;
    let handle: MedusaHeroHandle | null = null;

    beforeEach(() => {
        nowMs = 1000;
        rafQueue = [];
        nextRafId = 1;
        vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
            const id = nextRafId++;
            rafQueue.push({ id, cb });
            return id;
        });
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
            rafQueue = rafQueue.filter((item) => item.id !== id);
        });
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            value: vi.fn().mockReturnValue({ matches: false }),
        });

        document.body.innerHTML = `
            <main class="hero-shell">
                <section class="stage-pane">
                    <div id="medusa-stage"></div>
                </section>
                <section class="command-pane">
                    <nav class="cards">
                        <a class="card" href="./widget.html"><b class="cyber-glitch" data-glitch="Single chart">Single chart</b></a>
                        <a class="card" href="./workspace.html"><b class="cyber-glitch" data-glitch="MerkleWorkspace">MerkleWorkspace</b></a>
                    </nav>
                </section>
            </main>
        `;

        // Stage sits on the left half; launcher options sit on the right half.
        const stage = document.getElementById('medusa-stage')!;
        vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
            left: 60,
            top: 90,
            width: 560,
            height: 560,
            right: 620,
            bottom: 650,
            x: 60,
            y: 90,
            toJSON: () => ({}),
        } as DOMRect);

        const cards = [...document.querySelectorAll<HTMLAnchorElement>('a.card[href]')];
        cards.forEach((card, idx) => {
            const top = 260 + idx * 140;
            vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({
                left: 680,
                top,
                width: 420,
                height: 110,
                right: 1100,
                bottom: top + 110,
                x: 680,
                y: top,
                toJSON: () => ({}),
            } as DOMRect);
        });
    });

    afterEach(() => {
        handle?.destroy();
        handle = null;
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    function flushFrames(steps: number, stepMs = 20): void {
        for (let i = 0; i < steps; i += 1) {
            nowMs += stepMs;
            const batch = rafQueue.splice(0, rafQueue.length);
            for (const item of batch) item.cb(nowMs);
        }
    }

    it('keeps left Medusa stage, right options pane, WebGL theme tokens, and PWA icons across both templates', () => {
        const landingFiles = (import.meta as unknown as { glob: RawGlob }).glob(
            ['../frontend/index.html', '../playground/index.html'],
            { query: '?raw', import: 'default', eager: true },
        );
        expect(Object.keys(landingFiles)).toHaveLength(2);
        for (const html of Object.values(landingFiles)) {
            expect(html).toContain('id="medusa-stage"');
            expect(html.indexOf('class="stage-pane"')).toBeLessThan(html.indexOf('class="command-pane"'));
            expect(html).toContain('--ink:');
            expect(html).toContain('--mark:');
            expect(html).toContain('href="./widget.html"');
            expect(html).toContain('href="./workspace.html"');
            expect(html).toContain('href="./icons/medusa-64.png"');
            expect(html).toContain('href="./icons/medusa-180.png"');
            expect(html).toContain('href="./manifest.webmanifest"');
            expect(html).toContain('data-glitch="Single chart">Single chart</b>');
            expect(html).toContain('data-glitch="MerkleWorkspace">MerkleWorkspace</b>');
            expect(html).toContain("html[data-medusa-boot='booting']");
            expect(html).not.toContain('class="stage-hint"');
            expect(html).not.toContain('class="eyebrow"');
            expect(html).not.toContain('class="lead"');
            expect(html).not.toContain('class="card-meta"');
            expect(html).not.toContain('class="card-desc"');
            expect(html).not.toContain('id="status-pill"');
        }
    });

    it('glitches Medusa on initial load before transitioning the page to ready', () => {
        const stage = document.getElementById('medusa-stage')!;
        handle = mountMedusaLandingHero(document, { bootDurationMs: 600 });

        expect(document.documentElement.dataset.medusaBoot).toBe('booting');
        expect(stage.dataset.bootState).toBe('booting');

        // Midway through boot (~320ms), Medusa transitions the command pane into glitch reveal
        flushFrames(16, 20);
        expect(document.documentElement.dataset.medusaBoot).toBe('revealing');

        // Completion (~640ms total) settles cleanly to ready
        flushFrames(16, 20);
        expect(document.documentElement.dataset.medusaBoot).toBe('ready');
        expect(stage.dataset.bootState).toBe('ready');
    });

    it('mounts Lottie galaxy backdrop, dragon-red Lottie particles, WebGL #gl, and 2D #fx canvases', () => {
        handle = mountMedusaLandingHero(document);
        const galaxy = document.querySelector<HTMLCanvasElement>('canvas#lottie-galaxy');
        const dragon = document.querySelector<HTMLCanvasElement>('canvas#lottie-dragon-particles');
        expect(galaxy).toBeTruthy();
        expect(dragon).toBeTruthy();
        expect(galaxy!.dataset.lottieRole).toBe('galaxy');
        expect(dragon!.dataset.lottieRole).toBe('dragon-red');
        expect(galaxy!.style.zIndex).toBe('1');
        expect(dragon!.style.zIndex).toBe('34');
        expect(document.querySelector('canvas#gl')).toBeTruthy();
        expect(document.querySelector('canvas#fx')).toBeTruthy();

        const snakes = handle.getSnakes();
        expect(snakes).toHaveLength(6);
        expect(snakes.every((s) => s.state === 'idle')).toBe(true);

        const galaxyData = createGalaxyLottieData();
        expect(galaxyData.v).toBe('5.9.6');
        expect(galaxyData.layers.some((l) => l.meta.role === 'galaxy-nebula')).toBe(true);
        expect(galaxyData.layers.some((l) => l.meta.role === 'galaxy-star')).toBe(true);

        const dragonData = createDragonRedParticlesLottieData();
        expect(dragonData.v).toBe('5.9.6');
        expect(dragonData.layers.length).toBeGreaterThanOrEqual(40);
        for (const layer of dragonData.layers) {
            const fill = layer.shapes.find((s) => s.ty === 'fl');
            expect(fill?.c?.k).toBeDefined();
            const [r, g, b] = fill!.c!.k;
            expect(r).toBeGreaterThanOrEqual(0.7);
            expect(g).toBeLessThanOrEqual(0.3);
            expect(b).toBeLessThanOrEqual(0.25);
        }

        const samplePos = evaluateLottieProp(dragonData.layers[0]!.ks.p, 180);
        expect(samplePos.length).toBeGreaterThanOrEqual(2);
    });

    it('nudges snakes minimally toward the cursor across the screen without over-extending', () => {
        handle = mountMedusaLandingHero(document);
        flushFrames(4, 20);
        const before = handle.getSnakes()[3]!; // 'right' snake facing rightward

        dispatchPointer(window, 'pointermove', { clientX: 980, clientY: 280, pointerType: 'mouse' });
        flushFrames(18, 20);
        const towardRight = handle.getSnakes()[3]!;

        expect(towardRight.state).toBe('idle');
        const shiftRight = towardRight.headX - before.headX;
        expect(shiftRight).toBeGreaterThan(0.4);
        expect(shiftRight).toBeLessThan(18);
    });

    it('lets the user grab, drag, and release an individual snake smoothly', () => {
        handle = mountMedusaLandingHero(document);
        const stage = document.getElementById('medusa-stage')!;
        const initial = handle.getSnakes()[2]!; // 'mid' right-upper snake

        dispatchPointer(stage, 'pointerdown', {
            clientX: initial.headX,
            clientY: initial.headY,
            pointerId: 7,
        });
        expect(handle.getSnakes()[2]!.state).toBe('dragging');
        expect(stage.dataset.draggingSnake).toBe('2');

        dispatchPointer(window, 'pointermove', { clientX: 880, clientY: 160, pointerId: 7 });
        flushFrames(6, 20);
        const dragged = handle.getSnakes()[2]!;
        expect(dragged.headX).toBeGreaterThan(initial.headX + 80);

        dispatchPointer(window, 'pointerup', { clientX: 880, clientY: 160, pointerId: 7 });
        expect(handle.getSnakes()[2]!.state).toBe('idle');
        expect(stage.dataset.draggingSnake).toBeUndefined();
    });

    it('strikes with nearest snakes when tapping anywhere on the screen outside interactive cards', () => {
        handle = mountMedusaLandingHero(document);
        const stage = document.getElementById('medusa-stage')!;
        const commandPane = document.querySelector('.command-pane')!;

        // 1. Tapping inside #medusa-stage triggers 3-snake strike
        dispatchPointer(stage, 'pointerdown', { clientX: 460, clientY: 220, pointerId: 3 });
        nowMs += 40;
        dispatchPointer(window, 'pointerup', { clientX: 460, clientY: 220, pointerId: 3 });
        expect(handle.getSnakes().filter((s) => s.state === 'attack').length).toBe(3);

        // Let all 3 staggered snakes finish their full attack (0.26s stagger + 0.62s strike = 0.88s)
        flushFrames(48, 20);
        expect(handle.getSnakes().every((s) => s.state === 'idle')).toBe(true);

        // 2. Tapping anywhere outside #medusa-stage (right-side .command-pane background) attacks that spot too
        dispatchPointer(commandPane, 'pointerdown', { clientX: 920, clientY: 160, pointerId: 4, pointerType: 'touch' });
        nowMs += 40;
        dispatchPointer(window, 'pointerup', { clientX: 920, clientY: 160, pointerId: 4, pointerType: 'touch' });

        const attacking = handle.getSnakes().filter((s) => s.state === 'attack');
        expect(attacking).toHaveLength(3);
        flushFrames(16, 20);
        expect(handle.getSnakes().some((s) => s.headX > 700)).toBe(true);
    });

    it.each([
        { href: './widget.html', clientY: 315 },
        { href: './workspace.html', clientY: 455 },
    ])('retains click lunge attack and navigation for mode card $href', ({ href, clientY }) => {
        const onNavigate = vi.fn();
        handle = mountMedusaLandingHero(document, { onNavigate, attackDurationMs: 420 });
        const stage = document.getElementById('medusa-stage')!;
        const card = document.querySelector<HTMLAnchorElement>(`a.card[href="${href}"]`)!;

        // Simulate real browser pointerdown + click on card without triggering duplicate background strike
        dispatchPointer(card, 'pointerdown', { clientX: 840, clientY, pointerId: 9 });
        dispatchPointer(window, 'pointerup', { clientX: 840, clientY, pointerId: 9 });
        expect(handle.getSnakes().every((s) => s.state === 'idle')).toBe(true);

        const clickEvent = new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX: 840,
            clientY,
        });
        card.dispatchEvent(clickEvent);

        expect(clickEvent.defaultPrevented).toBe(true);
        expect(card.dataset.striking).toBe('1');
        expect(stage.dataset.strikingSnake).toBeDefined();
        expect(handle.getSnakes().filter((s) => s.state === 'attack').length).toBe(3);
        expect(onNavigate).not.toHaveBeenCalled();

        // Step past impact bite (~320ms) before navigation completes (~420ms)
        flushFrames(17, 20);
        expect(card.classList.contains('is-struck')).toBe(true);
        expect(onNavigate).not.toHaveBeenCalled();

        flushFrames(5, 20);
        expect(onNavigate).toHaveBeenCalledTimes(1);
        expect(onNavigate).toHaveBeenCalledWith(href);
    });

    it('scrambles .cyber-glitch text with Matrix letters during random/hover bursts and mounts the quote marquee', () => {
        vi.useFakeTimers();
        handle = mountMedusaLandingHero(document, { bootDurationMs: 0 });
        const titleEl = document.querySelector<HTMLElement>('a.card[href="./widget.html"] .cyber-glitch')!;
        expect(document.querySelector('#medusa-quote-marquee .vela-qm-track')).toBeTruthy();

        titleEl.closest('a.card')!.dispatchEvent(new Event('pointerenter', { bubbles: true }));
        expect(titleEl.dataset.glitching).toBe('1');

        vi.advanceTimersByTime(600);
        expect(titleEl.dataset.glitching).toBeUndefined();
        expect(titleEl.textContent).toBe('Single chart');
        expect(titleEl.dataset.glitch).toBe('Single chart');
        vi.useRealTimers();
    });

    it('marks crimson tongue pixels on all 6 snake heads and carves sculpted face shadow relief on base mask', () => {
        for (const snake of MEDUSA_STRIKE_DATA.snakes) {
            const J = snake.path[snake.path.length - 1]!;
            const faceRad = (snake.face * Math.PI) / 180;
            const spec = {
                name: snake.name,
                faceRad,
                jx: J[0],
                jy: J[1],
                x: snake.head.x,
                y: snake.head.y,
                w: snake.head.w,
                h: snake.head.h,
            };

            const w = 100;
            const h = 100;
            const src = new Uint8Array(w * h * 4);
            src.fill(255);
            if (snake.name === 'mid') {
                // Simulate mid's chroma-encoded forked tongue in the lower-right mouth gap
                for (let py = 65; py < 85; py += 1) {
                    for (let px = 65; px < 90; px += 1) {
                        const i = (py * w + px) * 4;
                        src[i] = 255;
                        src[i + 1] = 24;
                        src[i + 2] = 34;
                        src[i + 3] = 255;
                    }
                }
            }
            const rgba = buildHeadTongueRgba(src, w, h, spec);

            let redCount = 0;
            let headWhiteCount = 0;
            for (let i = 0; i < w * h; i += 1) {
                const g = rgba[i * 4 + 1]!;
                if (g >= 200) redCount += 1;
                if (g === 0 && rgba[i * 4]! === 255) headWhiteCount += 1;
            }
            expect(redCount).toBeGreaterThan(20);
            expect(headWhiteCount).toBeGreaterThan(200);

            if (snake.name === 'mid') {
                expect(snake.head.w).toBeGreaterThan(60);
                expect(snake.head.h).toBeGreaterThan(42);
                expect(computeSnakeTongueWeight(75, 75, w, h, spec, 255, 24)).toBe(1);
                expect(computeSnakeTongueWeight(75, 50, w, h, spec, 255, 255)).toBe(0);
            } else {
                // Tip far along `faceRad` is masked crimson; neck attachment is head-colored
                const tipX = J[0] + Math.cos(faceRad) * 56;
                const tipY = J[1] + Math.sin(faceRad) * 56;
                const px = Math.min(w - 1, Math.max(0, Math.floor(((tipX - snake.head.x) / snake.head.w) * w)));
                const py = Math.min(h - 1, Math.max(0, Math.floor(((tipY - snake.head.y) / snake.head.h) * h)));
                expect(computeSnakeTongueWeight(px, py, w, h, spec)).toBe(1);
            }
        }

        // Verify base & mid embedded PNG headers encode RGBA colorType=6 at expected sizes
        const readPngHeader = (dataUri: string): { width: number; height: number; colorType: number } => {
            const b64 = dataUri.replace(/^data:image\/png;base64,/, '');
            const raw = atob(b64.slice(0, 48));
            const bin = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i += 1) bin[i] = raw.charCodeAt(i);
            const view = new DataView(bin.buffer);
            return {
                width: view.getUint32(16),
                height: view.getUint32(20),
                colorType: bin[25]!,
            };
        };
        expect(readPngHeader(MEDUSA_STRIKE_DATA.base.src)).toEqual({ width: 881, height: 1178, colorType: 6 });
        expect(readPngHeader(MEDUSA_STRIKE_DATA.snakes[2]!.head.src)).toEqual({ width: 194, height: 136, colorType: 6 });

        // Base portrait face relief pass-through & fallback relief shadow tests
        const bw = 220;
        const bh = 280;
        const baseSrc = new Uint8Array(bw * bh * 4);
        for (let y = 20; y < 250; y += 1) {
            for (let x = 20; x < 205; x += 1) {
                const i = (y * bw + x) * 4;
                baseSrc[i] = 255;
                baseSrc[i + 1] = 255;
                baseSrc[i + 2] = 255;
                baseSrc[i + 3] = 255;
            }
        }
        const passFace = buildBaseFaceRgba(baseSrc, bw, bh);
        expect(passFace[(50 * bw + 60) * 4]!).toBe(255);
        expect(passFace[(50 * bw + 60) * 4 + 3]!).toBe(255);
        expect(passFace[(5 * bw + 5) * 4 + 3]!).toBe(0);

        const outBase = buildBaseShadowRgba(baseSrc, bw, bh);
        const hairLum = outBase[(50 * bw + 60) * 4]!;
        const rimLum = outBase[(170 * bw + 204) * 4]!;
        const midBevelLum = outBase[(170 * bw + 202) * 4]!;
        const cheekHollowLum = outBase[(170 * bw + 165) * 4]!;
        const outerShadowIdx = (170 * bw + 205) * 4;

        expect(hairLum).toBeGreaterThan(200);
        expect(rimLum).toBeGreaterThan(200);
        expect(midBevelLum).toBeGreaterThan(cheekHollowLum);
        expect(midBevelLum).toBeLessThan(rimLum);
        expect(cheekHollowLum).toBeLessThan(60);
        expect(outBase[outerShadowIdx]!).toBe(0);
        expect(outBase[outerShadowIdx + 3]!).toBeGreaterThan(10);
    });

    it('removes #gl, #fx, quote marquee, and Lottie particle canvases cleanly on destroy()', () => {
        handle = mountMedusaLandingHero(document);
        expect(document.querySelector('canvas#lottie-galaxy')).toBeTruthy();
        expect(document.querySelector('canvas#lottie-dragon-particles')).toBeTruthy();
        expect(document.querySelector('#medusa-quote-marquee')).toBeTruthy();
        expect(document.querySelector('canvas#gl')).toBeTruthy();
        expect(document.querySelector('canvas#fx')).toBeTruthy();
        handle.destroy();
        handle = null;
        expect(document.querySelector('canvas#lottie-galaxy')).toBeNull();
        expect(document.querySelector('canvas#lottie-dragon-particles')).toBeNull();
        expect(document.querySelector('#medusa-quote-marquee')).toBeNull();
        expect(document.querySelector('canvas#gl')).toBeNull();
        expect(document.querySelector('canvas#fx')).toBeNull();
    });
});

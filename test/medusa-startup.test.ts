import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    mountMedusaLoadingContent,
    nextMedusaAnimationKind,
    resetMedusaSessionBurst,
    startMedusaAlternatingOverlay,
    startMedusaDrawOverlay,
    startMedusaLoadingPopup,
    startMedusaOutlineOverlay,
    startMedusaStartupOverlay,
} from '../src/renderers/native/chrome/MedusaStartupOverlay';
import { MEDUSA_OUTLINE_DATA } from '../src/renderers/native/chrome/medusaOutlineData';

type RawGlob = (pattern: string | readonly string[], options: { query: string; import: string; eager: true }) => Record<string, string>;
type UrlGlob = (pattern: string | readonly string[], options: { query: string; import: string; eager: true }) => Record<string, string>;

interface FakeNode {
    className: string;
    innerHTML: string;
    textContent: string;
    style: Record<string, string> & { setProperty?: (k: string, v: string) => void };
    attributes: Record<string, string>;
    children: FakeNode[];
    parent: FakeNode | null;
    parentElement: FakeNode | null;
    ownerDocument: unknown;
    width: number;
    height: number;
    clientWidth: number;
    clientHeight: number;
    animate: (keyframes: Keyframe[], options: KeyframeAnimationOptions) => Animation;
    getContext: () => null;
    closest: () => null;
    setAttribute: (name: string, value: string) => void;
    getAttribute: (name: string) => string | null;
    appendChild: (child: FakeNode) => FakeNode;
    append: (...nodes: FakeNode[]) => void;
    remove: () => void;
    querySelector: (selector: string) => FakeNode | null;
    querySelectorAll: (selector: string) => FakeNode[];
}

interface AnimateRecord {
    selector: string;
    keyframes: Keyframe[];
    options: KeyframeAnimationOptions;
    cancelled: boolean;
}

function createFakeHost(reducedMotion = false): {
    host: HTMLElement;
    animations: AnimateRecord[];
    getStartupNode: () => FakeNode | undefined;
    hasStartupOverlay: () => boolean;
} {
    const animations: AnimateRecord[] = [];
    const ownerDoc = {
        defaultView: {
            matchMedia: () => ({ matches: reducedMotion }),
        },
        createElement: (): FakeNode => {
            const node: FakeNode = {
                className: '',
                innerHTML: '',
                textContent: '',
                style: {
                    setProperty(k: string, v: string) {
                        this[k] = v;
                    },
                } as FakeNode['style'],
                attributes: {},
                children: [],
                parent: null,
                parentElement: null,
                ownerDocument: ownerDoc,
                width: 0,
                height: 0,
                clientWidth: 168,
                clientHeight: 182,
                animate(keyframes, options) {
                    const rec: AnimateRecord = {
                        selector: node.className || 'root',
                        keyframes,
                        options,
                        cancelled: false,
                    };
                    animations.push(rec);
                    return {
                        cancel() {
                            rec.cancelled = true;
                        },
                    } as unknown as Animation;
                },
                getContext: () => null,
                closest: () => null,
                setAttribute(name, value) {
                    node.attributes[name] = value;
                },
                getAttribute(name) {
                    return node.attributes[name] ?? null;
                },
                appendChild(child) {
                    child.parent = node;
                    child.parentElement = node;
                    node.children.push(child);
                    return child;
                },
                append(...nodes) {
                    for (const child of nodes) node.appendChild(child);
                },
                remove() {
                    if (!node.parent) return;
                    const idx = node.parent.children.indexOf(node);
                    if (idx !== -1) node.parent.children.splice(idx, 1);
                    node.parent = null;
                    node.parentElement = null;
                },
                querySelector(selector: string) {
                    const targetClass = selector.startsWith('.') ? selector.slice(1) : selector;
                    const directChild = node.children.find((c) => c.className.split(/\s+/).includes(targetClass));
                    if (directChild) return directChild;
                    const hasInTree = (n: FakeNode): boolean =>
                        n.innerHTML.includes(targetClass) || n.children.some(hasInTree);
                    if (!hasInTree(node)) return null;
                    const stub = ownerDoc.createElement();
                    stub.className = targetClass;
                    return stub;
                },
                querySelectorAll(selector: string) {
                    const targetClass = selector.startsWith('.') ? selector.slice(1) : selector;
                    const allHtml = [node.innerHTML, ...node.children.map((c) => c.innerHTML)].join('');
                    const matches = allHtml.match(new RegExp(`class="[^"]*\\b${targetClass}\\b[^"]*"`, 'g')) ?? [];
                    return matches.map((_, i) => {
                        const stub = ownerDoc.createElement();
                        stub.className = `${targetClass}#${i}`;
                        return stub;
                    });
                },
            };
            return node;
        },
    };

    const hostNode: FakeNode = {
        ...ownerDoc.createElement(),
        className: 'vela-wrapper',
    };
    (hostNode as unknown as { ownerDocument: unknown }).ownerDocument = ownerDoc;

    return {
        host: hostNode as unknown as HTMLElement,
        animations,
        getStartupNode: () => hostNode.children.find((c) => c.className === 'vela-medusa-startup'),
        hasStartupOverlay: () => hostNode.children.some((c) => c.className === 'vela-medusa-startup'),
    };
}

describe('MedusaStartupOverlay & loading animation', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('renders 6x6 transparent Medusa cube-dissolve mosaic at large size with staggered cube animations', () => {
        const { host, animations, getStartupNode, hasStartupOverlay } = createFakeHost(false);
        startMedusaStartupOverlay(host);

        const root = getStartupNode();
        expect(root).toBeDefined();
        expect(root?.getAttribute('aria-hidden')).toBe('true');
        expect(root?.getAttribute('data-vela-screenshot')).toBeNull();
        expect(root?.style.pointerEvents).toBe('none');

        const badge = root?.children.find((c) => c.className === 'vela-medusa-badge');
        expect(badge).toBeDefined();
        expect(badge?.style.width).toBe('clamp(96px, min(17.5vw, 27vh), 196px)');
        expect(badge?.style.height).toBe('clamp(96px, min(17.5vw, 27vh), 196px)');
        expect(badge?.style.background).toBe('transparent');
        expect(badge?.style.border).toBe('none');

        const cubes = badge?.children.filter((c) => c.className === 'vela-medusa-cube') ?? [];
        expect(cubes).toHaveLength(36);
        expect(cubes[0]?.style.backgroundImage).toMatch(/^url\("data:image\/png;base64,/);
        expect(cubes[0]?.style.backgroundPosition).toBe('0.0000% 0.0000%');
        expect(cubes[35]?.style.backgroundPosition).toBe('100.0000% 100.0000%');

        expect(animations).toHaveLength(36);
        expect(animations.every((a) => a.selector === 'vela-medusa-cube')).toBe(true);

        vi.advanceTimersByTime(2700);
        expect(hasStartupOverlay()).toBe(false);
        expect(animations.every((a) => a.cancelled)).toBe(true);
    });

    it('alternates loading content one by one across cube dissolve, step-by-step draw, and contour outline wave', () => {
        const { host, animations } = createFakeHost(false);
        const loadingHost = host.ownerDocument.createElement('div');
        loadingHost.className = 'vela-loading';
        host.appendChild(loadingHost);
        const channel = {};

        // 1st loading cycle -> 6x6 cube dissolve mosaic
        const disposeCube = mountMedusaLoadingContent(loadingHost, { channel });
        const badge = (loadingHost as unknown as FakeNode).children.find((c) => c.className === 'vela-medusa-badge');
        expect(badge?.style.width).toBe('clamp(88px, min(15.5vw, 23vh), 172px)');
        expect(badge?.style.height).toBe('clamp(88px, min(15.5vw, 23vh), 172px)');
        expect(badge?.style.background).toBe('transparent');
        expect(badge?.style.border).toBe('none');

        const cubes = badge?.children.filter((c) => c.className === 'vela-medusa-cube') ?? [];
        expect(cubes).toHaveLength(36);
        expect(animations).toHaveLength(36);
        expect(animations.every((a) => a.selector === 'vela-medusa-cube')).toBe(true);

        disposeCube();
        expect(animations.every((a) => a.cancelled)).toBe(true);

        // 2nd loading cycle on same channel -> looping step-by-step stroke-drawing reveal
        const animBeforeDraw = animations.length;
        const disposeDraw = mountMedusaLoadingContent(loadingHost, { channel });
        const drawStage = (loadingHost as unknown as FakeNode).children.find((c) => c.className === 'vela-medusa-draw-stage');
        expect(drawStage).toBeDefined();
        expect(drawStage?.style.width).toBe('clamp(88px, min(15.5vw, 23vh), 172px)');
        expect(drawStage?.innerHTML).toContain('data:image/png;base64,');
        expect(animations.length - animBeforeDraw).toBe(24);
        disposeDraw();
        expect(animations.every((a) => a.cancelled)).toBe(true);

        // 3rd loading cycle -> contour outline + wavy fill + Loading percentage
        const disposeOutline = mountMedusaLoadingContent(loadingHost, { channel });
        const outlineStage = (loadingHost as unknown as FakeNode).children.find((c) => c.className === 'vela-medusa-outline-stage');
        expect(outlineStage).toBeDefined();
        const canvasNode = outlineStage?.children.find((c) => c.className === 'vela-medusa-outline-canvas');
        expect(canvasNode?.style.aspectRatio).toBe('1060 / 1150');
        const labelNode = outlineStage?.children.find((c) => c.className === 'vela-medusa-outline-label');
        expect(labelNode?.getAttribute('role')).toBe('status');
        expect(MEDUSA_OUTLINE_DATA.contours).toHaveLength(23);
        expect(MEDUSA_OUTLINE_DATA.mask).toMatch(/^data:image\/png;base64,/);
        const maskBin = atob(MEDUSA_OUTLINE_DATA.mask.split(',')[1]!);
        expect(maskBin.length).toBeGreaterThan(100_000);
        expect(maskBin.slice(0, 8)).toBe('\x89PNG\r\n\x1a\n');
        expect(maskBin.slice(-12)).toContain('IEND');
        disposeOutline();
        expect((loadingHost as unknown as FakeNode).children.some((c) => c.className === 'vela-medusa-outline-stage')).toBe(false);

        // 4th loading cycle -> back to cube dissolve cleanly
        const disposeCubeAgain = mountMedusaLoadingContent(loadingHost, { channel });
        expect((loadingHost as unknown as FakeNode).children.some((c) => c.className === 'vela-medusa-badge')).toBe(true);
        disposeCubeAgain();
    });

    it('alternates startMedusaAlternatingOverlay cleanly across triggers (cube -> draw -> outline -> cube)', () => {
        const { host } = createFakeHost(false);
        const hostNode = host as unknown as FakeNode;
        const channel = {};

        const first = startMedusaAlternatingOverlay(host, { channel });
        expect(first.kind).toBe('cube');
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-easter-egg')).toBe(true);
        first.destroy();

        const second = startMedusaAlternatingOverlay(host, { channel });
        expect(second.kind).toBe('draw');
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-draw')).toBe(true);
        second.destroy();

        const third = startMedusaAlternatingOverlay(host, { channel });
        expect(third.kind).toBe('outline');
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-outline')).toBe(true);
        third.destroy();

        const fourth = startMedusaAlternatingOverlay(host, { channel });
        expect(fourth.kind).toBe('cube');
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-easter-egg')).toBe(true);
        fourth.destroy();
    });

    it('pops up the 6s Medusa cube-dissolve loading easter egg overlay and cleans up after 6000ms', () => {
        const { host, animations } = createFakeHost(false);
        const hostNode = host as unknown as FakeNode;
        const handle = startMedusaLoadingPopup(host);

        const popup = hostNode.children.find((c) => c.className === 'vela-medusa-easter-egg');
        expect(popup).toBeDefined();
        expect(popup?.getAttribute('aria-hidden')).toBe('true');
        expect(popup?.style.pointerEvents).toBe('none');
        expect(popup?.style.zIndex).toBe('20');

        const badge = popup?.children.find((c) => c.className === 'vela-medusa-badge');
        expect(badge?.style.width).toBe('clamp(88px, min(15.5vw, 23vh), 172px)');
        expect(badge?.style.background).toBe('transparent');
        expect(badge?.children.filter((c) => c.className === 'vela-medusa-cube')).toHaveLength(36);
        expect(animations).toHaveLength(37); // 36 cubes + 1 popup envelope

        vi.advanceTimersByTime(5999);
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-easter-egg')).toBe(true);

        vi.advanceTimersByTime(1);
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-easter-egg')).toBe(false);
        expect(animations.every((a) => a.cancelled)).toBe(true);

        // Destroying early also cleans up cleanly before 6s elapses
        const second = startMedusaLoadingPopup(host);
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-easter-egg')).toBe(true);
        second.destroy();
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-easter-egg')).toBe(false);
        handle.destroy();
    });

    it('uses the short fade path when prefers-reduced-motion is enabled', () => {
        const { host, animations, hasStartupOverlay } = createFakeHost(true);
        startMedusaStartupOverlay(host);
        expect(animations).toHaveLength(1);
        expect(animations[0]?.options.duration).toBeLessThan(400);

        vi.advanceTimersByTime(360);
        expect(hasStartupOverlay()).toBe(false);
    });

    it('progressively draws the Medusa SVG ring, bust, hair, spiral, snakes, and tongues cleanly', () => {
        const { host, animations } = createFakeHost(false);
        const hostNode = host as unknown as FakeNode;
        let doneCalls = 0;
        const handle = startMedusaDrawOverlay(host, { durationMs: 5200, onDone: () => { doneCalls += 1; } });

        const drawRoot = hostNode.children.find((c) => c.className === 'vela-medusa-draw');
        expect(drawRoot).toBeDefined();
        expect(drawRoot?.getAttribute('aria-hidden')).toBe('true');
        expect(drawRoot?.style.pointerEvents).toBe('none');

        const stage = drawRoot?.children.find((c) => c.className === 'vela-medusa-draw-stage');
        expect(stage?.style.background).toBe('transparent');
        expect(stage?.style.border).toBe('none');
        expect(stage?.innerHTML).toContain('pathLength="1000"');
        expect(stage?.innerHTML).toContain('data:image/png;base64,');
        // 11 sequential mask brush paths + 11 guide traces + 1 full-mask fill + 1 stage envelope = 24 animations
        expect(animations).toHaveLength(24);
        const envelope = animations.find((a) => a.selector === 'vela-medusa-draw-stage')!;
        const fillAnim = animations.find((a) => a.selector === 'vela-medusa-draw-fill')!;
        const strokeEndTimes = animations
            .filter((a) => a.selector.startsWith('vela-medusa-draw-maskpath'))
            .map((a) => Number(a.options.delay ?? 0) + Number(a.options.duration ?? 0));
        const fillEndMs = Number(fillAnim.options.delay ?? 0) + Number(fillAnim.options.duration ?? 0);
        const fadeStartOffset = Number(envelope.keyframes[2]?.offset ?? 0);
        const fadeStartMs = fadeStartOffset * Number(envelope.options.duration ?? 0);
        expect(fadeStartMs).toBeGreaterThan(Math.max(...strokeEndTimes, fillEndMs));

        vi.advanceTimersByTime(Number(envelope.options.duration ?? 5200) + 50);
        expect(doneCalls).toBe(1);
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-draw')).toBe(false);
        expect(animations.every((a) => a.cancelled)).toBe(true);

        // Early destroy cancels cleanly without invoking onDone
        let earlyDone = 0;
        const second = startMedusaDrawOverlay(host, { durationMs: 5200, onDone: () => { earlyDone += 1; } });
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-draw')).toBe(true);
        second.destroy();
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-draw')).toBe(false);
        expect(earlyDone).toBe(0);
        handle.destroy();
    });

    it('completes all 23 Medusa outline contours, fills color, waits >= 1s at 100%, then fades and cleans up', () => {
        const { host } = createFakeHost(false);
        const hostNode = host as unknown as FakeNode;
        let doneCalls = 0;
        const handle = startMedusaOutlineOverlay(host, { onDone: () => { doneCalls += 1; } });

        const outlineRoot = hostNode.children.find((c) => c.className === 'vela-medusa-outline');
        expect(outlineRoot).toBeDefined();
        expect(outlineRoot?.getAttribute('aria-hidden')).toBe('true');
        expect(outlineRoot?.style.pointerEvents).toBe('none');

        const stage = outlineRoot?.children.find((c) => c.className === 'vela-medusa-outline-stage');
        const label = stage?.children.find((c) => c.className === 'vela-medusa-outline-label');
        const pct = label?.children.find((c) => c.className === 'vela-medusa-outline-pct');
        expect(pct?.textContent).toBe('0%');

        // Midway through outline draw + fill
        vi.advanceTimersByTime(3800);
        expect(Number.parseInt(pct?.textContent ?? '0', 10)).toBeGreaterThan(80);
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-outline')).toBe(true);

        // Fill completes at 5000ms -> holds 100% for at least 1000ms before fade finishes at 6800ms
        vi.advanceTimersByTime(1250); // t = 5050ms
        expect(pct?.textContent).toBe('100%');
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-outline')).toBe(true);

        vi.advanceTimersByTime(1000); // t = 6050ms -> >=1s wait elapsed, still alive entering fade
        expect(pct?.textContent).toBe('100%');
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-outline')).toBe(true);
        handle.relocalize?.();
        expect(doneCalls).toBe(0);

        vi.advanceTimersByTime(850); // t = 6900ms -> faded out cleanly
        expect(doneCalls).toBe(1);
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-outline')).toBe(false);

        let abortedDone = 0;
        const early = startMedusaOutlineOverlay(host, { durationMs: 6800, onDone: () => { abortedDone += 1; } });
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-outline')).toBe(true);
        early.destroy();
        expect(hostNode.children.some((c) => c.className === 'vela-medusa-outline')).toBe(false);
        expect(abortedDone).toBe(0);
        handle.destroy();
    });

    it('persists alternating cycle across simulated page refreshes and coalesces 4-cell boot bursts', () => {
        const backing = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => (backing.has(k) ? backing.get(k)! : null),
            setItem: (k: string, v: string) => { backing.set(k, String(v)); },
            removeItem: (k: string) => { backing.delete(k); },
        });
        try {
            // Page Load #1: 4 cells mount + start loading in same 250ms burst -> all show cube dissolve
            resetMedusaSessionBurst();
            for (let cell = 0; cell < 4; cell += 1) {
                expect(nextMedusaAnimationKind('chart-frame', { coalesceWindowMs: 250 })).toBe('cube');
            }
            expect(backing.get('vela-medusa-alt-v1:chart-frame')).toBe('cube');

            // Simulated Browser Page Refresh #2 (burst timestamps cleared, localStorage kept) -> drawing
            resetMedusaSessionBurst();
            for (let cell = 0; cell < 4; cell += 1) {
                expect(nextMedusaAnimationKind('chart-frame', { coalesceWindowMs: 250 })).toBe('draw');
            }
            expect(backing.get('vela-medusa-alt-v1:chart-frame')).toBe('draw');

            // Simulated Browser Page Refresh #3 -> outline contour + wave fill
            resetMedusaSessionBurst();
            for (let cell = 0; cell < 4; cell += 1) {
                expect(nextMedusaAnimationKind('chart-frame', { coalesceWindowMs: 250 })).toBe('outline');
            }
            expect(backing.get('vela-medusa-alt-v1:chart-frame')).toBe('outline');

            // Simulated Browser Page Refresh #4 -> back to cube dissolve
            resetMedusaSessionBurst();
            expect(nextMedusaAnimationKind('chart-frame', { coalesceWindowMs: 250 })).toBe('cube');
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('wires PWA web app manifests and Medusa icons across frontend and playground HTML entry points', () => {
        const manifests = (import.meta as unknown as { glob: RawGlob }).glob(
            ['../frontend/public/manifest.webmanifest', '../playground/manifest.webmanifest'],
            { query: '?raw', import: 'default', eager: true },
        );
        const htmlFiles = (import.meta as unknown as { glob: RawGlob }).glob(
            [
                '../frontend/index.html',
                '../frontend/workspace.html',
                '../frontend/widget.html',
                '../playground/index.html',
                '../playground/workspace.html',
                '../playground/widget.html',
            ],
            { query: '?raw', import: 'default', eager: true },
        );
        const iconFiles = (import.meta as unknown as { glob: UrlGlob }).glob(
            ['../frontend/public/icons/*.png', '../playground/icons/*.png'],
            { query: '?url', import: 'default', eager: true },
        );

        expect(Object.keys(manifests)).toHaveLength(2);
        for (const [key, raw] of Object.entries(manifests)) {
            const manifest = JSON.parse(raw) as {
                name: string;
                icons: Array<{ src: string; sizes: string; type: string }>;
            };
            expect(manifest.name).toContain('Merklex');
            expect(manifest.icons.some((ic) => ic.sizes === '192x192')).toBe(true);
            expect(manifest.icons.some((ic) => ic.sizes === '512x512')).toBe(true);
            const dir = key.slice(0, key.lastIndexOf('/'));
            for (const ic of manifest.icons) {
                const resolved = `${dir}/${ic.src.replace(/^\.\//, '')}`;
                expect(iconFiles[resolved], `Missing icon ${resolved}`).toBeTruthy();
            }
        }

        expect(Object.keys(htmlFiles)).toHaveLength(6);
        for (const html of Object.values(htmlFiles)) {
            expect(html).toContain('<link rel="manifest" href="./manifest.webmanifest"');
            expect(html).toContain('./icons/medusa-32.png');
            expect(html).toContain('./icons/medusa-64.png');
            expect(html).toContain('./icons/medusa-180.png');
            expect(html).toContain('./icons/medusa-192.png');
            expect(html).toContain('sizes="167x167"');
            expect(html).toContain('sizes="152x152"');
            expect(html).toContain('type="image/svg+xml"');
        }
    });
});

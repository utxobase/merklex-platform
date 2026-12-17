import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountMedusaLoadingContent, startMedusaLoadingPopup, startMedusaStartupOverlay } from '../src/renderers/native/chrome/MedusaStartupOverlay';

type RawGlob = (pattern: string | readonly string[], options: { query: string; import: string; eager: true }) => Record<string, string>;
type UrlGlob = (pattern: string | readonly string[], options: { query: string; import: string; eager: true }) => Record<string, string>;

interface FakeNode {
    className: string;
    innerHTML: string;
    style: Record<string, string> & { setProperty?: (k: string, v: string) => void };
    attributes: Record<string, string>;
    children: FakeNode[];
    parent: FakeNode | null;
    ownerDocument: unknown;
    animate: (keyframes: Keyframe[], options: KeyframeAnimationOptions) => Animation;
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
                style: {
                    setProperty(k: string, v: string) {
                        this[k] = v;
                    },
                } as FakeNode['style'],
                attributes: {},
                children: [],
                parent: null,
                ownerDocument: ownerDoc,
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
                setAttribute(name, value) {
                    node.attributes[name] = value;
                },
                getAttribute(name) {
                    return node.attributes[name] ?? null;
                },
                appendChild(child) {
                    child.parent = node;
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

    it('mounts large looping Medusa cube-dissolve loading mosaic and cancels cleanly on finish', () => {
        const { host, animations } = createFakeHost(false);
        const loadingHost = host.ownerDocument.createElement('div');
        loadingHost.className = 'vela-loading';
        host.appendChild(loadingHost);

        const dispose = mountMedusaLoadingContent(loadingHost);
        const badge = (loadingHost as unknown as FakeNode).children.find((c) => c.className === 'vela-medusa-badge');
        expect(badge?.style.width).toBe('clamp(88px, min(15.5vw, 23vh), 172px)');
        expect(badge?.style.height).toBe('clamp(88px, min(15.5vw, 23vh), 172px)');
        expect(badge?.style.background).toBe('transparent');
        expect(badge?.style.border).toBe('none');

        const cubes = badge?.children.filter((c) => c.className === 'vela-medusa-cube') ?? [];
        expect(cubes).toHaveLength(36);
        expect(animations).toHaveLength(36);
        expect(animations.every((a) => a.selector === 'vela-medusa-cube')).toBe(true);

        dispose();
        expect(animations.every((a) => a.cancelled)).toBe(true);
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
            expect(html).toContain('./icons/medusa-64.png');
            expect(html).toContain('./icons/medusa-180.png');
            expect(html).toContain('type="image/svg+xml"');
        }
    });
});

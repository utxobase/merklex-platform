import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startBunnyStartupOverlay } from '../src/renderers/native/chrome/BunnyStartupOverlay';

interface FakeNode {
    className: string;
    innerHTML: string;
    style: Record<string, string>;
    attributes: Record<string, string>;
    children: FakeNode[];
    parent: FakeNode | null;
    animate: (keyframes: Keyframe[], options: KeyframeAnimationOptions) => Animation;
    setAttribute: (name: string, value: string) => void;
    getAttribute: (name: string) => string | null;
    appendChild: (child: FakeNode) => FakeNode;
    remove: () => void;
    querySelector: (selector: string) => FakeNode | null;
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
    hasStartupOverlay: () => boolean;
    getStartupNode: () => FakeNode | undefined;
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
                style: {},
                attributes: {},
                children: [],
                parent: null,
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
                remove() {
                    if (!node.parent) return;
                    const idx = node.parent.children.indexOf(node);
                    if (idx !== -1) node.parent.children.splice(idx, 1);
                    node.parent = null;
                },
                querySelector(selector: string) {
                    const targetClass = selector.startsWith('.') ? selector.slice(1) : selector;
                    // Layered emblem markup uses explicit class="vela-bunny-..." attributes.
                    if (!node.innerHTML.includes(`class="${targetClass}"`)) return null;
                    const child = ownerDoc.createElement();
                    child.className = targetClass;
                    return child;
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
        getStartupNode: () => hostNode.children.find((c) => c.className === 'vela-bunny-startup'),
        hasStartupOverlay: () => hostNode.children.some((c) => c.className === 'vela-bunny-startup'),
    };
}

describe('BunnyStartupOverlay', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('mounts a pointer-transparent layered bunny intro on startup and removes it once finished', () => {
        const { host, animations, getStartupNode, hasStartupOverlay } = createFakeHost(false);
        startBunnyStartupOverlay(host);

        const root = getStartupNode();
        expect(root).toBeDefined();
        expect(root?.getAttribute('aria-hidden')).toBe('true');
        expect(root?.getAttribute('data-vela-screenshot')).toBeNull();
        expect(root?.style.pointerEvents).toBe('none');

        const badge = root?.children.find((c) => c.className === 'vela-bunny-badge');
        expect(badge).toBeDefined();
        expect(badge?.innerHTML).toContain('class="vela-bunny-body"');
        expect(badge?.innerHTML).toContain('class="vela-bunny-crown"');
        expect(badge?.innerHTML).toContain('class="vela-bunny-orbit"');
        expect(animations.map((a) => a.selector)).toEqual([
            'vela-bunny-badge',
            'vela-bunny-body',
            'vela-bunny-crown',
            'vela-bunny-orbit',
        ]);

        vi.advanceTimersByTime(1400);
        expect(hasStartupOverlay()).toBe(false);
    });

    it('cancels pending animations and detaches cleanly when destroyed early', () => {
        const { host, animations, hasStartupOverlay } = createFakeHost(false);
        const handle = startBunnyStartupOverlay(host);
        expect(hasStartupOverlay()).toBe(true);

        handle.destroy();
        expect(hasStartupOverlay()).toBe(false);
        expect(animations.every((a) => a.cancelled)).toBe(true);
    });

    it('uses the short fade path when prefers-reduced-motion is enabled', () => {
        const { host, animations, hasStartupOverlay } = createFakeHost(true);
        startBunnyStartupOverlay(host);
        expect(animations).toHaveLength(1);
        expect(animations[0]?.options.duration).toBeLessThan(400);

        vi.advanceTimersByTime(320);
        expect(hasStartupOverlay()).toBe(false);
    });
});

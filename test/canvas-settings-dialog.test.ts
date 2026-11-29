// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { SettingsDialog } from '../src/renderers/native/chrome/SettingsDialog';
import { NativeRenderer } from '../src/renderers/native/NativeRenderer';
import { DARK_THEME } from '../src/core/theme';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
HTMLElement.prototype.scrollIntoView ??= () => {};

describe('SettingsDialog canvas and crosshair controls', () => {
    it('renders expanded canvas and crosshair rows and emits live patches', () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const renderer = new NativeRenderer();
        const patches: unknown[] = [];
        const dialog = new SettingsDialog(host, DARK_THEME);
        dialog.open(renderer.getConfig(), (patch) => {
            patches.push(patch);
            renderer.applyConfig(patch);
        }, undefined, undefined, 'Canvas');

        const requiredIds = [
            'scales.crosshair.opacity',
            'scales.crosshair.label-background',
            'canvas.background.mode',
            'canvas.background.secondary',
            'canvas.background.font-family',
            'canvas.grid.vert-style',
            'canvas.grid.horz-style',
            'canvas.grid.width',
            'canvas.grid.opacity',
        ];
        for (const id of requiredIds) {
            expect(host.querySelector(`[data-sd-id="${id}"]`)).not.toBeNull();
        }

        const modeTrigger = host.querySelector<HTMLButtonElement>('[data-sd-id="canvas.background.mode"] .vela-select-trigger');
        modeTrigger?.click();
        const gradientOpt = document.querySelector<HTMLElement>('[data-value="gradient"]');
        expect(gradientOpt).not.toBeNull();
        gradientOpt?.click();

        expect(patches).toContainEqual({ canvas: { backgroundType: 'gradient' } });
        expect(renderer.getConfig().canvas.backgroundType).toBe('gradient');

        const fontTrigger = host.querySelector<HTMLButtonElement>('[data-sd-id="canvas.background.font-family"] .vela-select-trigger');
        fontTrigger?.click();
        const monoOpt = document.querySelector<HTMLElement>('[data-value*="monospace"]');
        expect(monoOpt).not.toBeNull();
        monoOpt?.click();

        expect(renderer.getConfig().layout.fontFamily).toContain('monospace');

        dialog.close();
        host.remove();
    });
});

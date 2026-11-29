// @vitest-environment jsdom
// Targeted checks for the rounded defaults, button press feedback, card hover lift,
// surface entrance/exit animations, and staggered list items.
import { afterEach, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
if (typeof HTMLElement !== 'undefined') HTMLElement.prototype.scrollIntoView ??= () => {};

import { createButton } from '@luxalgo/vela-ui/button';
import { createCard } from '@luxalgo/vela-ui/card';
import { createDialog } from '@luxalgo/vela-ui/dialog';
import { createDrawer } from '@luxalgo/vela-ui/drawer';
import { createDropdownMenu } from '@luxalgo/vela-ui/dropdown-menu';
import { Popover } from '@luxalgo/vela-ui/popover';
import { Select } from '@luxalgo/vela-ui/select';
import { createTheme } from '@luxalgo/vela-ui/theme';

afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
});

function allCss(): string {
    return [...document.head.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
}

describe('rounded defaults and animation tokens', () => {
    it('ships rounder default radius and smoother duration tokens', () => {
        const theme = createTheme();
        expect(theme.tokens['--vela-radius-sm']).toBe('8px');
        expect(theme.tokens['--vela-radius-md']).toBe('12px');
        expect(theme.tokens['--vela-radius-lg']).toBe('16px');
        expect(theme.tokens['--vela-dur-fast']).toBe('120ms');
        expect(theme.tokens['--vela-dur-med']).toBe('200ms');
    });

    it('gives buttons active press scale and rounded xs corners', () => {
        createButton({ text: 'Save', size: 'xs' });
        const css = allCss();
        expect(css).toContain('transform: scale(0.96)');
        expect(css).toContain('var(--vela-radius-md)');
    });

    it('gives clickable cards a hover lift and shadow transition', () => {
        createCard({ title: 'Pulse', onSelect: () => {} });
        const css = allCss();
        expect(css).toContain('translateY(-2px)');
        expect(css).toContain('var(--vela-shadow)');
    });

    it('defines entrance and exit animations across dialog, drawer, popover, and menu', () => {
        const trigger = document.createElement('button');
        document.body.append(trigger);
        const dialog = createDialog({ title: 'Settings' });
        const drawer = createDrawer({ title: 'Drawer' });
        const pop = new Popover({ trigger, content: document.createTextNode('Hi') });
        pop.show();
        pop.hide();
        dialog.destroy();
        drawer.destroy();

        const css = allCss();
        expect(css).toContain('vela-dialog-out');
        expect(css).toContain('vela-drawer-out');
        expect(css).toContain('vela-popover-in');
        expect(css).toContain('vela-popover-out');
    });

    it('staggers dropdown menu items and select options with --_i indices', () => {
        const trigger = document.createElement('button');
        document.body.append(trigger);
        const menu = createDropdownMenu({
            trigger,
            items: [
                { id: 'a', label: 'Alpha' },
                { id: 'b', label: 'Beta', separatorBefore: true },
                { id: 'c', label: 'Gamma' },
            ],
        });
        menu.open();
        const menuItems = [...document.querySelectorAll<HTMLElement>("[data-slot~='dropdown-menu-item']")];
        expect(menuItems.map((el) => el.style.getPropertyValue('--_i'))).toEqual(['0', '1', '2']);

        const sel = new Select({
            options: [
                { value: '1', label: 'One' },
                { value: '2', label: 'Two' },
            ],
            value: '1',
        });
        document.body.append(sel.el);
        sel.el.querySelector('button')!.click();
        const selectItems = [...document.querySelectorAll<HTMLElement>("[data-slot='select-item']")];
        expect(selectItems.map((el) => el.style.getPropertyValue('--_i'))).toEqual(['0', '1']);

        const css = allCss();
        expect(css).toContain('vela-menu-out');
        expect(css).toContain('vela-menu-item-in');
        expect(css).toContain('vela-select-item-in');

        menu.destroy();
        sel.destroy();
    });
});

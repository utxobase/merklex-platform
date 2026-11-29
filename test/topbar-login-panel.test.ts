// @vitest-environment jsdom
// Topbar login button (left of alerts) and floating credential panel with Sign in / Sign up + Google button.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { TOPBAR_BUILTIN_IDS, TOPBAR_DEFAULT_RIGHT } from '../src/widget/topbar-composition';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const live: VelaWorkspace[] = [];
afterEach(() => {
    for (const ws of live.splice(0)) ws.destroy();
    document.body.innerHTML = '';
    document.head.innerHTML = '';
});

function mountWorkspace(): { host: HTMLElement; ws: VelaWorkspace } {
    const host = document.createElement('div');
    document.body.append(host);
    const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop' });
    live.push(ws);
    return { host, ws };
}

describe('topbar login button and credential panel', () => {
    it('places login left of alerts in TOPBAR_DEFAULT_RIGHT and in the rendered topbar DOM', () => {
        expect(TOPBAR_BUILTIN_IDS).toContain('login');
        const loginIdx = TOPBAR_DEFAULT_RIGHT.indexOf('login');
        const alertsIdx = TOPBAR_DEFAULT_RIGHT.indexOf('alerts');
        expect(loginIdx).toBeGreaterThanOrEqual(0);
        expect(alertsIdx).toBe(loginIdx + 1);

        const { host } = mountWorkspace();
        const rightCluster = host.querySelector<HTMLElement>('.vela-topbar-right')!;
        const loginBtn = rightCluster.querySelector<HTMLButtonElement>('.vela-widget-login')!;
        const alertsBtn = rightCluster.querySelector<HTMLButtonElement>('.vela-widget-alerts')!;
        expect(loginBtn).not.toBeNull();
        expect(alertsBtn).not.toBeNull();
        expect(loginBtn.compareDocumentPosition(alertsBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(loginBtn.textContent).toContain('Log in');
    });

    it('opens floating credential panel with Sign in / Sign up toggle and Google button', () => {
        const { host, ws } = mountWorkspace();
        const loginBtn = host.querySelector<HTMLButtonElement>('.vela-widget-login')!;
        loginBtn.click();

        const popover = host.querySelector<HTMLElement>('.vela-login-popover');
        expect(popover).not.toBeNull();
        expect(popover!.textContent).toContain('Sign in');
        expect(popover!.textContent).toContain("Don't have an account?");
        expect(popover!.textContent).toContain('Use Google account');
        const loginCss = document.getElementById('vela-widget-login-panel')?.textContent ?? '';
        expect(loginCss).toContain('.vela-login-switch');
        expect(loginCss).toContain('width: 100%;');
        expect(loginCss).toContain('flex-wrap: wrap;');

        const googleBtn = popover!.querySelector<HTMLButtonElement>('.vela-login-google')!;
        const googleSvg = googleBtn.querySelector('svg');
        expect(googleSvg).not.toBeNull();
        expect(googleSvg!.innerHTML).toContain('#4285F4');

        // Toggle to Sign up mode
        popover!.querySelector<HTMLButtonElement>('[data-auth-switch="signup"]')!.click();
        expect(popover!.textContent).toContain('Create account');
        expect(popover!.querySelector('input[name="name"]')).not.toBeNull();

        // Sign up via credentials updates topbar button & closes panel
        popover!.querySelector<HTMLInputElement>('input[name="name"]')!.value = 'Maya Lin';
        popover!.querySelector<HTMLInputElement>('input[name="email"]')!.value = 'maya@example.com';
        popover!.querySelector<HTMLInputElement>('input[name="password"]')!.value = 'secret123';
        popover!.querySelector<HTMLButtonElement>('.vela-login-submit')!.click();

        expect(host.querySelector('.vela-login-popover')).toBeNull();
        expect(loginBtn.dataset.signedIn).toBe('1');
        expect(loginBtn.textContent).toContain('Maya Lin');

        // Reopen shows signed-in account summary and allows Sign out
        loginBtn.click();
        const accountPopover = host.querySelector<HTMLElement>('.vela-login-popover')!;
        expect(accountPopover.textContent).toContain('maya@example.com');
        accountPopover.querySelector<HTMLButtonElement>('.vela-login-signout')!.click();
        expect(loginBtn.dataset.signedIn).toBeUndefined();
        expect(loginBtn.textContent).toContain('Log in');

        // Signing in via Google button updates topbar state
        accountPopover.querySelector<HTMLButtonElement>('.vela-login-google')!.click();
        expect(loginBtn.dataset.signedIn).toBe('1');
        expect(loginBtn.textContent).toContain('Google Account');

        // Hiding via ctx.topbar removes the button
        ws.context().topbar.setVisible('login', false);
        expect(loginBtn.dataset.topbarHidden).toBe('1');
    });
});

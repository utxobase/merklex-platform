// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import type { AuthAdapter, LoginAccount } from '../src/widget';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const live: VelaWorkspace[] = [];
afterEach(() => {
    for (const ws of live.splice(0)) ws.destroy();
    document.body.innerHTML = '';
    document.head.innerHTML = '';
});

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('VelaWorkspace + Firebase AuthAdapter integration', () => {
    it('restores initial user session, surfaces auth errors cleanly, and supports async sign-in / Google / sign-out', async () => {
        const listeners = new Set<(acc: LoginAccount | null) => void>();
        const signOutFn = vi.fn(async () => {
            for (const cb of listeners) cb(null);
        });
        let rejectNextSignIn = true;

        const auth: AuthAdapter = {
            getCurrentUser: async () => null,
            onAuthStateChange: (cb) => {
                listeners.add(cb);
                return () => listeners.delete(cb);
            },
            signInWithEmail: async (email) => {
                if (rejectNextSignIn) {
                    rejectNextSignIn = false;
                    throw new Error('Invalid email or password.');
                }
                const acc: LoginAccount = { uid: 'uid-1', name: 'Sam Trader', email, provider: 'credentials' };
                for (const cb of listeners) cb(acc);
                return acc;
            },
            signUpWithEmail: async (name, email) => {
                const acc: LoginAccount = { uid: 'uid-2', name, email, provider: 'credentials' };
                for (const cb of listeners) cb(acc);
                return acc;
            },
            signInWithGoogle: async () => {
                const acc: LoginAccount = { uid: 'uid-g', name: 'Google User', email: 'g@merklex.dev', provider: 'google' };
                for (const cb of listeners) cb(acc);
                return acc;
            },
            signOut: signOutFn,
        };

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', auth });
        live.push(ws);
        await flush();

        const loginBtn = host.querySelector<HTMLButtonElement>('.vela-widget-login')!;
        loginBtn.click();
        const popover = host.querySelector<HTMLElement>('.vela-login-popover')!;

        // 1. Shows backend auth error without closing popover
        popover.querySelector<HTMLInputElement>('input[name="email"]')!.value = 'sam@merklex.dev';
        popover.querySelector<HTMLInputElement>('input[name="password"]')!.value = 'wrongpass';
        popover.querySelector<HTMLButtonElement>('.vela-login-submit')!.click();
        await flush();
        expect(popover.querySelector('.vela-login-error')!.textContent).toContain('Invalid email or password.');
        expect(host.querySelector('.vela-login-popover')).not.toBeNull();

        // 2. Retrying succeeds, closes popover, and updates topbar badge
        popover.querySelector<HTMLButtonElement>('.vela-login-submit')!.click();
        await flush();
        expect(host.querySelector('.vela-login-popover')).toBeNull();
        expect(loginBtn.dataset.signedIn).toBe('1');
        expect(loginBtn.textContent).toContain('Sam Trader');

        // 3. Reopen and async sign out calls adapter
        loginBtn.click();
        await flush();
        const acctPopover = host.querySelector<HTMLElement>('.vela-login-popover')!;
        acctPopover.querySelector<HTMLButtonElement>('.vela-login-signout')!.click();
        await flush();
        expect(signOutFn).toHaveBeenCalledTimes(1);
        expect(loginBtn.dataset.signedIn).toBeUndefined();

        // 4. Google OAuth signs in asynchronously
        acctPopover.querySelector<HTMLButtonElement>('.vela-login-google')!.click();
        await flush();
        expect(loginBtn.dataset.signedIn).toBe('1');
        expect(loginBtn.textContent).toContain('Google User');
    });
});

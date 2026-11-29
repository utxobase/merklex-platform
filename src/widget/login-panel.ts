// Floating credential panel anchored below the topbar login button — lets users sign in,
// switch to creating a new account, or continue with a Google account.
import { createButton } from '@luxalgo/vela-ui/button';
import { css } from '@luxalgo/vela-ui/css';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { createInput } from '@luxalgo/vela-ui/input';
import { Popover } from '@luxalgo/vela-ui/popover';
import { t } from '@luxalgo/vela-ui/t';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageLike, Translator } from '../core/i18n/types';
import { injectChromeStyles } from '../ui/chromeStyles';

const STYLE_ID = 'vela-widget-login-panel';

/** Register the topbar user icon and the Google button emblem cleanly once. */
export function registerLoginIcons(): void {
    if (!iconMarkup('user')) {
        registerIcon('user', svg16('<circle cx="8" cy="5.5" r="2.7"/><path d="M2.8 13.8a5.2 5.2 0 0 1 10.4 0"/>'));
    }
    if (!iconMarkup('google')) {
        /* palette-exempt: official Google G brand icon */
        registerIcon(
            'google',
            '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">' +
                '<path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"/>' + /* palette-exempt: official Google G brand icon */
                '<path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.09A12 12 0 0 0 12 24Z"/>' + /* palette-exempt: official Google G brand icon */
                '<path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.09Z"/>' + /* palette-exempt: official Google G brand icon */
                '<path fill="#EA4335" d="M12 4.76c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.09c.95-2.84 3.6-4.95 6.72-4.95Z"/>' + /* palette-exempt: official Google G brand icon */
                '</svg>',
        );
    }
}

const CSS = css`@layer vela.chrome {

.vela-login-popover {
    width: 320px;
    max-width: calc(100vw - 24px);
    background: ${t.surface.elev};
    border: 1px solid ${t.border.strong};
    border-radius: ${t.radius.lg};
    box-shadow: ${t.shadow.dialog};
    color: ${t.fg};
    font-family: ${t.font};
    font-size: ${t.fontSize.md};
    padding: 16px 18px 18px;
}
.vela-login-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
}
.vela-login-title {
    margin: 0;
    color: ${t.fg.bright};
    font-size: 16px;
    font-weight: 600;
    line-height: 1.3;
}
.vela-login-subtitle {
    margin: 4px 0 0;
    color: ${t.fg.muted};
    font-size: 12px;
    line-height: 1.4;
}
.vela-login-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.vela-login-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.vela-login-label {
    color: ${t.fg.muted};
    font-size: 12px;
    font-weight: 500;
}
.vela-login-error {
    color: ${t.danger};
    font-size: 12px;
    line-height: 1.35;
}
.vela-login-error[hidden] { display: none; }
.vela-login-submit, .vela-login-google, .vela-login-signout {
    width: 100%;
}
.vela-login-google .vela-icon, .vela-login-google svg {
    width: 16px;
    height: 16px;
    flex: none;
}
.vela-login-divider {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 12px 0;
    color: ${t.fg.muted};
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
}
.vela-login-divider::before, .vela-login-divider::after {
    content: '';
    flex: 1 1 auto;
    height: 1px;
    background: ${t.border.soft};
}
.vela-login-switch {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 100%;
    margin-top: 12px;
    font-size: 12.5px;
    line-height: 1.4;
    text-align: center;
    color: ${t.fg.muted};
}
.vela-login-link {
    all: unset;
    color: ${t.accent};
    font-weight: 600;
    cursor: pointer;
    border-radius: ${t.radius.sm};
    padding: 2px 4px;
    white-space: nowrap;
    transition:
        color ${t.dur.fast} ${t.ease},
        background ${t.dur.fast} ${t.ease};
}
.vela-login-link:hover { color: ${t.accent.bright}; background: ${t.hover}; }
.vela-login-link:focus-visible { outline: 2px solid ${t.focus}; outline-offset: 1px; }
.vela-login-account {
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.vela-login-account-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: ${t.radius.md};
    background: ${t.surface.overlay};
    border: 1px solid ${t.border.soft};
}
.vela-login-avatar {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: ${t.hover.strong};
    color: ${t.fg.bright};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    font-size: 18px;
}
.vela-login-avatar .vela-icon { width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; }
.vela-login-account-meta { min-width: 0; flex: 1 1 auto; }
.vela-login-account-name { color: ${t.fg.bright}; font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vela-login-account-email { color: ${t.fg.muted}; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

}`;

const TEXT = {
    signInTitle: msg('widget.login.signInTitle', 'Sign in'),
    signUpTitle: msg('widget.login.signUpTitle', 'Create account'),
    signInSubtitle: msg('widget.login.signInSubtitle', 'Sign in with your account credentials to sync charts.'),
    signUpSubtitle: msg('widget.login.signUpSubtitle', 'Create an account if you do not have one yet.'),
    nameLabel: msg('widget.login.nameLabel', 'Full name'),
    namePlaceholder: msg('widget.login.namePlaceholder', 'Alex Morgan'),
    emailLabel: msg('widget.login.emailLabel', 'Email'),
    emailPlaceholder: msg('widget.login.emailPlaceholder', 'name@example.com'),
    passwordLabel: msg('widget.login.passwordLabel', 'Password'),
    passwordPlaceholder: msg('widget.login.passwordPlaceholder', 'Enter your password'),
    signInAction: msg('widget.login.signInAction', 'Sign in'),
    signUpAction: msg('widget.login.signUpAction', 'Create account'),
    or: msg('widget.login.or', 'or'),
    useGoogle: msg('widget.login.useGoogle', 'Use Google account'),
    noAccountPrompt: msg('widget.login.noAccountPrompt', "Don't have an account?"),
    hasAccountPrompt: msg('widget.login.hasAccountPrompt', 'Already have an account?'),
    switchToSignUp: msg('widget.login.switchToSignUp', 'Sign up'),
    switchToSignIn: msg('widget.login.switchToSignIn', 'Sign in'),
    close: msg('widget.login.close', 'Close'),
    emailRequired: msg('widget.login.emailRequired', 'Enter your email address.'),
    passwordRequired: msg('widget.login.passwordRequired', 'Enter a password (at least 6 characters).'),
    nameRequired: msg('widget.login.nameRequired', 'Enter your name to create an account.'),
    accountTitle: msg('widget.login.accountTitle', 'Account'),
    signedInWithGoogle: msg('widget.login.signedInWithGoogle', 'Signed in with Google'),
    signedInWithEmail: msg('widget.login.signedInWithEmail', 'Signed in'),
    googleUserName: msg('widget.login.googleUserName', 'Google Account'),
    signOut: msg('widget.login.signOut', 'Sign out'),
    authFailed: msg('widget.login.authFailed', 'Authentication failed. Please try again.'),
};

export type AuthMode = 'signin' | 'signup';

export interface LoginAccount {
    uid?: string;
    name: string;
    email: string;
    photoURL?: string | null;
    provider: 'credentials' | 'google';
}

/** Optional external authentication backend (e.g. Firebase Auth) plugged into {@link LoginPanel}. */
export interface AuthAdapter {
    getCurrentUser?(): LoginAccount | null | Promise<LoginAccount | null>;
    onAuthStateChange?(cb: (account: LoginAccount | null) => void): () => void;
    signInWithEmail(email: string, password: string): Promise<LoginAccount>;
    signUpWithEmail(name: string, email: string, password: string): Promise<LoginAccount>;
    signInWithGoogle(): Promise<LoginAccount>;
    signOut(): Promise<void>;
}

export interface LoginPanelOptions {
    host: HTMLElement;
    i18n?: Translator;
    auth?: AuthAdapter;
    onAuthChange?: (account: LoginAccount | null) => void;
    onOpenChange?: (open: boolean) => void;
}

export class LoginPanel {
    private readonly host: HTMLElement;
    private readonly doc: Document;
    private i18n?: Translator;
    private readonly auth?: AuthAdapter;
    private readonly onAuthChange?: (account: LoginAccount | null) => void;
    private readonly onOpenChange?: (open: boolean) => void;
    private popover: Popover | null = null;
    private mode: AuthMode = 'signin';
    private account: LoginAccount | null = null;
    private pending = false;

    constructor(opts: LoginPanelOptions) {
        this.host = opts.host;
        this.doc = opts.host.ownerDocument;
        this.i18n = opts.i18n;
        this.auth = opts.auth;
        this.onAuthChange = opts.onAuthChange;
        this.onOpenChange = opts.onOpenChange;
        registerLoginIcons();
        injectChromeStyles(STYLE_ID, CSS, this.doc);
    }

    get isOpen(): boolean {
        return this.popover?.open === true;
    }

    get currentAccount(): LoginAccount | null {
        return this.account;
    }

    /** Sync externally restored session state (for example on Firebase auth state change). */
    setAccount(account: LoginAccount | null): void {
        this.account = account;
        if (this.popover?.open) this.renderBody(this.popover.el);
    }

    setTranslator(i18n?: Translator): void {
        this.i18n = i18n;
        if (this.popover?.open) this.renderBody(this.popover.el);
    }

    toggle(anchor: HTMLElement): void {
        if (this.popover?.open && this.popover.trigger === anchor) {
            this.close();
            return;
        }
        this.open(anchor);
    }

    open(anchor: HTMLElement): void {
        this.popover?.destroy();
        this.popover = new Popover({
            trigger: anchor,
            host: this.host,
            side: 'bottom',
            align: 'end',
            sideOffset: 6,
            className: 'vela-login-popover',
            content: (body) => this.renderBody(body),
            onClose: () => this.onOpenChange?.(false),
        });
        this.popover.show();
        this.onOpenChange?.(true);
    }

    close(): void {
        this.popover?.hide();
    }

    destroy(): void {
        this.popover?.destroy();
        this.popover = null;
    }

    private t(text: MessageLike): string {
        return textOf(this.i18n, text);
    }

    private renderBody(body: HTMLElement): void {
        body.replaceChildren();
        const header = this.doc.createElement('div');
        header.className = 'vela-login-header';
        const titles = this.doc.createElement('div');
        const h3 = this.doc.createElement('h3');
        h3.className = 'vela-login-title';
        const sub = this.doc.createElement('p');
        sub.className = 'vela-login-subtitle';
        const closeBtn = createButton({
            variant: 'ghost',
            size: 'icon-xs',
            icon: 'close',
            label: this.t(TEXT.close),
            onClick: () => this.close(),
        });
        titles.append(h3, sub);
        header.append(titles, closeBtn.el);
        body.appendChild(header);

        if (this.account) {
            h3.textContent = this.t(TEXT.accountTitle);
            sub.textContent = this.account.provider === 'google' ? this.t(TEXT.signedInWithGoogle) : this.t(TEXT.signedInWithEmail);
            body.appendChild(this.buildAccountView(this.account));
            return;
        }

        h3.textContent = this.t(this.mode === 'signin' ? TEXT.signInTitle : TEXT.signUpTitle);
        sub.textContent = this.t(this.mode === 'signin' ? TEXT.signInSubtitle : TEXT.signUpSubtitle);
        body.appendChild(this.buildAuthForm(body));
    }

    private buildAuthForm(container: HTMLElement): HTMLElement {
        const wrap = this.doc.createElement('div');
        const form = this.doc.createElement('form');
        form.className = 'vela-login-form';
        form.noValidate = true;

        const nameInput = createInput({
            type: 'text',
            name: 'name',
            placeholder: this.t(TEXT.namePlaceholder),
        });
        const emailInput = createInput({
            type: 'email',
            name: 'email',
            placeholder: this.t(TEXT.emailPlaceholder),
            required: true,
        });
        const passwordInput = createInput({
            type: 'password',
            name: 'password',
            placeholder: this.t(TEXT.passwordPlaceholder),
            required: true,
        });

        const addField = (labelText: MessageLike, inputEl: HTMLElement): void => {
            const field = this.doc.createElement('label');
            field.className = 'vela-login-field';
            const lbl = this.doc.createElement('span');
            lbl.className = 'vela-login-label';
            lbl.textContent = this.t(labelText);
            field.append(lbl, inputEl);
            form.appendChild(field);
        };

        if (this.mode === 'signup') addField(TEXT.nameLabel, nameInput.el);
        addField(TEXT.emailLabel, emailInput.el);
        addField(TEXT.passwordLabel, passwordInput.el);

        const errorEl = this.doc.createElement('div');
        errorEl.className = 'vela-login-error';
        errorEl.hidden = true;

        const showError = (err: unknown): void => {
            const msgText = err instanceof Error && err.message.trim() ? err.message : this.t(TEXT.authFailed);
            errorEl.textContent = msgText;
            errorEl.hidden = false;
        };

        let submitBtn!: ReturnType<typeof createButton>;
        let googleBtn!: ReturnType<typeof createButton>;

        const setPending = (busy: boolean): void => {
            this.pending = busy;
            submitBtn.el.disabled = busy;
            googleBtn.el.disabled = busy;
            if (busy) submitBtn.el.setAttribute('aria-busy', 'true');
            else submitBtn.el.removeAttribute('aria-busy');
        };

        const submitAction = (): void => {
            if (this.pending) return;
            const name = nameInput.input.value.trim();
            const email = emailInput.input.value.trim();
            const pass = passwordInput.input.value;
            if (this.mode === 'signup' && !name) {
                errorEl.textContent = this.t(TEXT.nameRequired);
                errorEl.hidden = false;
                nameInput.input.focus();
                return;
            }
            if (!email || !email.includes('@')) {
                errorEl.textContent = this.t(TEXT.emailRequired);
                errorEl.hidden = false;
                emailInput.input.focus();
                return;
            }
            if (pass.length < 6) {
                errorEl.textContent = this.t(TEXT.passwordRequired);
                errorEl.hidden = false;
                passwordInput.input.focus();
                return;
            }
            errorEl.hidden = true;
            if (!this.auth) {
                const fallbackName = email.split('@')[0] || email;
                this.signIn({
                    name: this.mode === 'signup' ? name : fallbackName,
                    email,
                    provider: 'credentials',
                });
                return;
            }
            setPending(true);
            const req = this.mode === 'signup'
                ? this.auth.signUpWithEmail(name, email, pass)
                : this.auth.signInWithEmail(email, pass);
            void req
                .then((account) => {
                    setPending(false);
                    this.signIn(account);
                })
                .catch((err) => {
                    setPending(false);
                    showError(err);
                });
        };

        for (const field of [nameInput.input, emailInput.input, passwordInput.input]) {
            field.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') submitAction();
            });
        }

        submitBtn = createButton({
            variant: 'default',
            size: 'default',
            text: this.t(this.mode === 'signin' ? TEXT.signInAction : TEXT.signUpAction),
            className: 'vela-login-submit',
            onClick: submitAction,
        });
        submitBtn.el.type = 'submit';
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            submitAction();
        });

        form.append(errorEl, submitBtn.el);

        const divider = this.doc.createElement('div');
        divider.className = 'vela-login-divider';
        divider.textContent = this.t(TEXT.or);

        googleBtn = createButton({
            variant: 'outline',
            size: 'default',
            icon: 'google',
            text: this.t(TEXT.useGoogle),
            className: 'vela-login-google',
            onClick: () => {
                if (this.pending) return;
                if (!this.auth) {
                    this.signIn({
                        name: this.t(TEXT.googleUserName),
                        email: 'account@google.com',
                        provider: 'google',
                    });
                    return;
                }
                errorEl.hidden = true;
                setPending(true);
                void this.auth
                    .signInWithGoogle()
                    .then((account) => {
                        setPending(false);
                        this.signIn(account);
                    })
                    .catch((err) => {
                        setPending(false);
                        showError(err);
                    });
            },
        });

        const switcher = this.doc.createElement('div');
        switcher.className = 'vela-login-switch';
        const prompt = this.doc.createElement('span');
        prompt.textContent = this.t(this.mode === 'signin' ? TEXT.noAccountPrompt : TEXT.hasAccountPrompt);
        const switchBtn = this.doc.createElement('button');
        switchBtn.type = 'button';
        switchBtn.className = 'vela-login-link';
        switchBtn.dataset.authSwitch = this.mode === 'signin' ? 'signup' : 'signin';
        switchBtn.textContent = this.t(this.mode === 'signin' ? TEXT.switchToSignUp : TEXT.switchToSignIn);
        switchBtn.addEventListener('click', () => {
            this.mode = this.mode === 'signin' ? 'signup' : 'signin';
            this.renderBody(container);
        });
        switcher.append(prompt, switchBtn);

        wrap.append(form, divider, googleBtn.el, switcher);
        return wrap;
    }

    private buildAccountView(account: LoginAccount): HTMLElement {
        const wrap = this.doc.createElement('div');
        wrap.className = 'vela-login-account';

        const card = this.doc.createElement('div');
        card.className = 'vela-login-account-card';
        const avatar = this.doc.createElement('span');
        avatar.className = 'vela-login-avatar';
        avatar.appendChild(iconEl(account.provider === 'google' ? 'google' : 'user', this.doc));
        const meta = this.doc.createElement('div');
        meta.className = 'vela-login-account-meta';
        const nameEl = this.doc.createElement('div');
        nameEl.className = 'vela-login-account-name';
        nameEl.textContent = account.name;
        const emailEl = this.doc.createElement('div');
        emailEl.className = 'vela-login-account-email';
        emailEl.textContent = account.email;
        meta.append(nameEl, emailEl);
        card.append(avatar, meta);

        const signOutBtn = createButton({
            variant: 'outline',
            size: 'default',
            text: this.t(TEXT.signOut),
            className: 'vela-login-signout',
            onClick: () => {
                if (this.pending) return;
                if (!this.auth) {
                    this.account = null;
                    this.onAuthChange?.(null);
                    if (this.popover?.open) this.renderBody(this.popover.el);
                    return;
                }
                this.pending = true;
                signOutBtn.el.disabled = true;
                void this.auth
                    .signOut()
                    .finally(() => {
                        this.pending = false;
                        signOutBtn.el.disabled = false;
                        this.account = null;
                        this.onAuthChange?.(null);
                        if (this.popover?.open) this.renderBody(this.popover.el);
                    });
            },
        });

        wrap.append(card, signOutBtn.el);
        return wrap;
    }

    private signIn(account: LoginAccount): void {
        this.account = account;
        this.onAuthChange?.(account);
        this.close();
    }
}

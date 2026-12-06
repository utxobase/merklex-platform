// Right-sidebar shortcut button (`registerPlaygroundLink`) navigating to the Merklex playground index.
import { iconMarkup, registerIcon } from '@luxalgo/vela-ui/icons';
import { msg } from '../core/i18n/message';
import { registerWidgetAction, type WidgetContext } from './contributions';

const TEXT = {
    label: msg('widget.playground.label', 'Merklex Playground'),
} as const;

export const PLAYGROUND_ACTION_ID = 'playground';

export interface PlaygroundLinkOptions {
    /** Destination URL (defaults to `./index.html`, the root launcher / playground page). */
    url?: string;
    /** Optional custom navigation hook (useful in tests or SPA routers). */
    onNavigate?: (url: string, ctx: WidgetContext) => void;
    /** Explicit sidebar placement order (defaults to `100`). */
    order?: number;
}

function registerPlaygroundIcon(): void {
    if (!iconMarkup('playground')) {
        registerIcon(
            'playground',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="5" height="5" rx="1.2"/><rect x="9" y="2" width="5" height="5" rx="1.2"/><rect x="2" y="9" width="5" height="5" rx="1.2"/><path d="M10.2 9.5 14 11.8l-3.8 2.2Z" fill="currentColor"/></svg>',
        );
    }
}

registerPlaygroundIcon();

/** Register a right-toolbar action button that opens the Merklex playground page. */
export function registerPlaygroundLink(opts: PlaygroundLinkOptions = {}): () => void {
    registerPlaygroundIcon();
    const url = opts.url ?? './index.html';
    return registerWidgetAction({
        id: PLAYGROUND_ACTION_ID,
        target: 'sidebar',
        label: TEXT.label,
        icon: 'playground',
        order: opts.order ?? 100,
        run: (ctx) => {
            if (opts.onNavigate) {
                opts.onNavigate(url, ctx);
                return;
            }
            const win = ctx.host.ownerDocument.defaultView;
            win?.location?.assign(url);
        },
    });
}

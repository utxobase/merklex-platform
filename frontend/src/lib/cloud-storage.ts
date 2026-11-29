import {
    getActiveSavedLayoutId,
    hydrateMyScripts,
    hydratePriceAlerts,
    hydrateSavedLayouts,
    listMyScripts,
    listPriceAlerts,
    listSavedLayouts,
    onMyScriptsChange,
    onPriceAlertsChange,
    onSavedLayoutsChange,
    type AuthAdapter,
    type WidgetStorage,
} from '@luxalgo/vela/widget';
import type { VelaWorkspace } from '@luxalgo/vela/workspace';
import {
    fetchCloudLayouts,
    fetchCloudUserData,
    fetchCloudWorkspace,
    pushCloudLayouts,
    pushCloudUserData,
    pushCloudWorkspace,
} from './api-client';

const PREFIX = 'vela-play:';

/** Local browser storage backing workspace state immediately, syncing to Postgres when authenticated. */
export function createAppStorage(onRemoteWrite?: (key: string, raw: string) => void): WidgetStorage {
    return {
        get: (key) => window.localStorage.getItem(PREFIX + key),
        set: (key, value) => {
            window.localStorage.setItem(PREFIX + key, value);
            onRemoteWrite?.(key, value);
        },
        remove: (key) => {
            window.localStorage.removeItem(PREFIX + key);
        },
    };
}

/**
 * Coordinates Postgres cloud synchronization for the active Firebase session across
 * workspace state, saved multi-chart layouts, custom scripts, alerts, and watchlists.
 */
export function createCloudSyncCoordinator(scope: string, auth: AuthAdapter) {
    let signedInUid: string | null = null;
    let hydrating = false;
    let wsInstance: VelaWorkspace | null = null;
    let pendingWorkspacePush: ReturnType<typeof setTimeout> | null = null;

    const pushWorkspaceRaw = (key: string, raw: string): void => {
        if (!signedInUid || hydrating) return;
        const targetScope = key || scope;
        if (pendingWorkspacePush) clearTimeout(pendingWorkspacePush);
        pendingWorkspacePush = setTimeout(() => {
            pendingWorkspacePush = null;
            try {
                void pushCloudWorkspace(targetScope, JSON.parse(raw));
            } catch {
                /* ignore invalid JSON */
            }
        }, 450);
    };

    const syncFromCloud = async (): Promise<void> => {
        if (!signedInUid || !wsInstance) return;
        hydrating = true;
        try {
            const [cloudWs, cloudLayouts, cloudScripts, cloudAlerts, cloudWatchlist] = await Promise.all([
                fetchCloudWorkspace(scope),
                fetchCloudLayouts(scope),
                fetchCloudUserData<unknown[]>('my-scripts'),
                fetchCloudUserData<unknown[]>('price-alerts'),
                fetchCloudUserData<unknown>('watchlist'),
            ]);

            if (cloudWs && typeof cloudWs === 'object') {
                wsInstance.applyState(cloudWs);
            } else {
                await pushCloudWorkspace(scope, wsInstance.getState());
            }

            if (cloudLayouts && cloudLayouts.layouts.length > 0) {
                hydrateSavedLayouts(cloudLayouts.layouts, cloudLayouts.activeId, scope);
            } else {
                const localLayouts = listSavedLayouts(scope);
                if (localLayouts.length > 0) {
                    await pushCloudLayouts(scope, {
                        activeId: getActiveSavedLayoutId(scope),
                        layouts: localLayouts,
                    });
                }
            }

            if (Array.isArray(cloudScripts) && cloudScripts.length > 0) {
                hydrateMyScripts(cloudScripts);
            } else {
                const localScripts = listMyScripts();
                if (localScripts.length > 0) await pushCloudUserData('my-scripts', localScripts);
            }

            if (Array.isArray(cloudAlerts) && cloudAlerts.length > 0) {
                hydratePriceAlerts(cloudAlerts);
            } else {
                const localAlerts = listPriceAlerts();
                if (localAlerts.length > 0) await pushCloudUserData('price-alerts', localAlerts);
            }

            if (cloudWatchlist && typeof cloudWatchlist === 'object') {
                window.localStorage.setItem('vela-watchlist', JSON.stringify(cloudWatchlist));
            } else {
                const localWatchlist = window.localStorage.getItem('vela-watchlist');
                if (localWatchlist) {
                    try {
                        await pushCloudUserData('watchlist', JSON.parse(localWatchlist));
                    } catch {
                        /* ignore */
                    }
                }
            }
        } finally {
            hydrating = false;
        }
    };

    const attach = (ws: VelaWorkspace): (() => void) => {
        wsInstance = ws;
        const offLayouts = onSavedLayoutsChange(() => {
            if (!signedInUid || hydrating) return;
            void pushCloudLayouts(scope, {
                activeId: getActiveSavedLayoutId(scope),
                layouts: listSavedLayouts(scope),
            });
        }, scope);
        const offScripts = onMyScriptsChange(() => {
            if (!signedInUid || hydrating) return;
            void pushCloudUserData('my-scripts', listMyScripts());
        });
        const offAlerts = onPriceAlertsChange(() => {
            if (!signedInUid || hydrating) return;
            void pushCloudUserData('price-alerts', listPriceAlerts());
        });
        const offAuth = auth.onAuthStateChange?.((account) => {
            const nextUid = account?.uid ?? null;
            const changed = nextUid !== signedInUid;
            signedInUid = nextUid;
            if (changed && nextUid) {
                void syncFromCloud();
            }
        });
        if (auth.getCurrentUser) {
            void Promise.resolve(auth.getCurrentUser()).then((acc) => {
                if (acc?.uid && acc.uid !== signedInUid) {
                    signedInUid = acc.uid;
                    void syncFromCloud();
                }
            });
        }
        return () => {
            if (pendingWorkspacePush) clearTimeout(pendingWorkspacePush);
            offLayouts();
            offScripts();
            offAlerts();
            offAuth?.();
            wsInstance = null;
        };
    };

    return {
        storage: createAppStorage(pushWorkspaceRaw),
        attach,
    };
}

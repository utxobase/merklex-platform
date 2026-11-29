import { cert, getApp, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { loadEnv } from '../config/env.js';
import type { VerifiedUser } from '../types.js';

function resolveServiceAccount(): ServiceAccount | null {
    const env = loadEnv();
    if (env.firebaseServiceAccountJson) {
        const parsed = JSON.parse(env.firebaseServiceAccountJson) as Record<string, unknown>;
        return {
            projectId: String(parsed.project_id ?? parsed.projectId ?? ''),
            clientEmail: String(parsed.client_email ?? parsed.clientEmail ?? ''),
            privateKey: String(parsed.private_key ?? parsed.privateKey ?? '').replace(/\\n/g, '\n'),
        };
    }
    if (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) {
        return {
            projectId: env.firebaseProjectId,
            clientEmail: env.firebaseClientEmail,
            privateKey: env.firebasePrivateKey,
        };
    }
    return null;
}

export function isFirebaseAdminConfigured(): boolean {
    const env = loadEnv();
    return Boolean(
        env.firebaseServiceAccountJson ||
        (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) ||
        env.firebaseProjectId,
    );
}

function ensureFirebaseAdmin(): void {
    if (getApps().length > 0) return;
    const serviceAccount = resolveServiceAccount();
    if (serviceAccount) {
        initializeApp({ credential: cert(serviceAccount) });
        return;
    }
    const env = loadEnv();
    if (env.firebaseProjectId) {
        initializeApp({ projectId: env.firebaseProjectId });
        return;
    }
    throw new Error('Firebase Admin credentials are not configured');
}

export async function verifyFirebaseToken(idToken: string): Promise<VerifiedUser> {
    ensureFirebaseAdmin();
    const decoded = await getAuth(getApp()).verifyIdToken(idToken);
    const signInProvider = decoded.firebase?.sign_in_provider ?? '';
    return {
        uid: decoded.uid,
        email: decoded.email ?? null,
        name: typeof decoded.name === 'string' ? decoded.name : null,
        photoURL: typeof decoded.picture === 'string' ? decoded.picture : null,
        provider: signInProvider === 'google.com' ? 'google' : 'credentials',
    };
}

import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
    GoogleAuthProvider,
    createUserWithEmailAndPassword,
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut as firebaseSignOut,
    updateProfile,
    type Auth,
    type User,
} from 'firebase/auth';
import type { AuthAdapter, LoginAccount } from '@luxalgo/vela/widget';

function readFirebaseConfig(): FirebaseOptions | null {
    const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
    const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
    const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
    const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();
    if (!apiKey || !authDomain || !projectId || !appId) return null;
    return {
        apiKey,
        authDomain,
        projectId,
        storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
        messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
        appId,
    };
}

export function isFirebaseConfigured(): boolean {
    return readFirebaseConfig() !== null;
}

export function getFirebaseAuth(): Auth | null {
    const cfg = readFirebaseConfig();
    if (!cfg) return null;
    const app = getApps().length > 0 ? getApp() : initializeApp(cfg);
    return getAuth(app);
}

export async function getFirebaseIdToken(): Promise<string | null> {
    const auth = getFirebaseAuth();
    if (!auth) return null;
    await auth.authStateReady();
    if (!auth.currentUser) return null;
    return await auth.currentUser.getIdToken();
}

export function mapFirebaseUser(user: User | null): LoginAccount | null {
    if (!user) return null;
    const isGoogle = user.providerData.some((p) => p?.providerId === 'google.com');
    const email = user.email ?? '';
    const fallbackName = email ? email.split('@')[0] || email : 'Account';
    return {
        uid: user.uid,
        name: user.displayName?.trim() || fallbackName,
        email,
        photoURL: user.photoURL,
        provider: isGoogle ? 'google' : 'credentials',
    };
}

function friendlyFirebaseError(err: unknown): Error {
    const code = typeof (err as { code?: unknown })?.code === 'string' ? (err as { code: string }).code : '';
    switch (code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
            return new Error('Invalid email or password.');
        case 'auth/email-already-in-use':
            return new Error('An account with that email already exists.');
        case 'auth/weak-password':
            return new Error('Password must be at least 6 characters.');
        case 'auth/popup-closed-by-user':
            return new Error('Google sign-in popup was closed before completing.');
        case 'auth/operation-not-allowed':
            return new Error('Enable Email/Password and Google sign-in in Firebase Console.');
        default:
            return err instanceof Error ? err : new Error('Authentication failed.');
    }
}

export function createFirebaseAuthAdapter(): AuthAdapter {
    const requireAuthInstance = (): Auth => {
        const auth = getFirebaseAuth();
        if (!auth) {
            throw new Error('Firebase is not connected yet. Add VITE_FIREBASE_* keys to sign in.');
        }
        return auth;
    };

    return {
        async getCurrentUser() {
            const auth = getFirebaseAuth();
            if (!auth) return null;
            await auth.authStateReady();
            return mapFirebaseUser(auth.currentUser);
        },
        onAuthStateChange(cb) {
            const auth = getFirebaseAuth();
            if (!auth) return () => {};
            return onAuthStateChanged(auth, (user) => {
                cb(mapFirebaseUser(user));
            });
        },
        async signInWithEmail(email, password) {
            const auth = requireAuthInstance();
            try {
                const cred = await signInWithEmailAndPassword(auth, email, password);
                return mapFirebaseUser(cred.user)!;
            } catch (err) {
                throw friendlyFirebaseError(err);
            }
        },
        async signUpWithEmail(name, email, password) {
            const auth = requireAuthInstance();
            try {
                const cred = await createUserWithEmailAndPassword(auth, email, password);
                if (name.trim()) {
                    await updateProfile(cred.user, { displayName: name.trim() });
                }
                return mapFirebaseUser(cred.user)!;
            } catch (err) {
                throw friendlyFirebaseError(err);
            }
        },
        async signInWithGoogle() {
            const auth = requireAuthInstance();
            try {
                const provider = new GoogleAuthProvider();
                provider.setCustomParameters({ prompt: 'select_account' });
                const cred = await signInWithPopup(auth, provider);
                return mapFirebaseUser(cred.user)!;
            } catch (err) {
                throw friendlyFirebaseError(err);
            }
        },
        async signOut() {
            const auth = getFirebaseAuth();
            if (!auth) return;
            await firebaseSignOut(auth);
        },
    };
}

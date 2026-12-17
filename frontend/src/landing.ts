import { mountMedusaLandingHero } from '@luxalgo/vela/widget';
import { fetchApiHealth } from './lib/api-client';
import { createFirebaseAuthAdapter, isFirebaseConfigured } from './lib/firebase';

mountMedusaLandingHero(document);

const statusEl = document.getElementById('status-pill');

async function updateStatus(): Promise<void> {
    if (!statusEl) return;
    const auth = createFirebaseAuthAdapter();
    const [health, user] = await Promise.all([
        fetchApiHealth(),
        auth.getCurrentUser ? Promise.resolve(auth.getCurrentUser()) : Promise.resolve(null),
    ]);

    const parts: string[] = [];
    if (user) {
        parts.push(`Signed in: ${user.name || user.email}`);
    } else {
        parts.push(isFirebaseConfigured() ? 'Firebase Auth ready' : 'Firebase pending setup');
    }
    if (health) {
        parts.push(`API: ${health.database === 'connected' ? 'PostgreSQL connected' : `DB ${health.database}`}`);
    } else {
        parts.push('API offline (local persistence active)');
    }
    statusEl.textContent = parts.join(' · ');
}

void updateStatus();

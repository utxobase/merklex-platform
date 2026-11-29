import dotenv from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../../.env') });
dotenv.config({ path: resolve(__dirname, '../../../.env') });
dotenv.config();

export interface BackendEnv {
    port: number;
    corsOrigins: string[] | '*';
    databaseUrl: string | undefined;
    databaseSsl: boolean;
    firebaseServiceAccountJson: string | undefined;
    firebaseProjectId: string | undefined;
    firebaseClientEmail: string | undefined;
    firebasePrivateKey: string | undefined;
}

export function loadEnv(): BackendEnv {
    const rawCors = process.env.CORS_ORIGIN?.trim();
    const databaseUrl = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || undefined;
    const sslFlag = process.env.DATABASE_SSL?.trim().toLowerCase();
    const databaseSsl =
        sslFlag === 'true' ||
        (sslFlag !== 'false' && Boolean(databaseUrl && (databaseUrl.includes('sslmode=require') || !databaseUrl.includes('localhost'))));

    return {
        port: Number(process.env.PORT) || 4000,
        corsOrigins: !rawCors || rawCors === '*' ? '*' : rawCors.split(',').map((s) => s.trim()).filter(Boolean),
        databaseUrl,
        databaseSsl,
        firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || undefined,
        firebaseProjectId: process.env.FIREBASE_PROJECT_ID?.trim() || undefined,
        firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL?.trim() || undefined,
        firebasePrivateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim() || undefined,
    };
}

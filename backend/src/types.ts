export interface VerifiedUser {
    uid: string;
    email: string | null;
    name: string | null;
    photoURL: string | null;
    provider: 'credentials' | 'google';
}

export interface DbQueryResult<T = Record<string, unknown>> {
    rows: T[];
    rowCount: number | null;
}

export interface DbClient {
    query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<DbQueryResult<T>>;
}

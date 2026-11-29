CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT,
    display_name TEXT,
    photo_url TEXT,
    provider TEXT NOT NULL DEFAULT 'credentials',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspace_states (
    user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    scope TEXT NOT NULL,
    state_json JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_uid, scope)
);

CREATE TABLE IF NOT EXISTS saved_layouts (
    id TEXT NOT NULL,
    user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    scope TEXT NOT NULL,
    name TEXT NOT NULL,
    state_json JSONB NOT NULL,
    meta_json JSONB NOT NULL,
    updated_at BIGINT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (user_uid, scope, id)
);

CREATE INDEX IF NOT EXISTS idx_saved_layouts_user_scope
    ON saved_layouts (user_uid, scope, updated_at DESC);

CREATE TABLE IF NOT EXISTS user_data (
    user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    namespace TEXT NOT NULL,
    payload_json JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_uid, namespace)
);

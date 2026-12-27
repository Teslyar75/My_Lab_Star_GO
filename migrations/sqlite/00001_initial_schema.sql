-- +goose Up
CREATE TABLE IF NOT EXISTS auth_users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL DEFAULT '',
    oauth_provider TEXT,
    oauth_id TEXT,
    is_active BOOLEAN NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_users_oauth
    ON auth_users (oauth_provider, oauth_id)
    WHERE oauth_provider IS NOT NULL AND oauth_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS skins (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    banner_url TEXT NOT NULL DEFAULT '',
    background_url TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT,
    button_style TEXT NOT NULL DEFAULT 'round',
    accent_color TEXT NOT NULL DEFAULT '#1DB954',
    accent_secondary TEXT NOT NULL DEFAULT '#1ed760',
    animation_type TEXT NOT NULL DEFAULT 'none',
    is_public BOOLEAN NOT NULL DEFAULT 1,
    is_preset BOOLEAN NOT NULL DEFAULT 0,
    banners TEXT NOT NULL DEFAULT '{}',
    owner_id TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_skins_preset_name
    ON skins (name)
    WHERE is_preset = 1;

CREATE INDEX IF NOT EXISTS ix_skins_owner_id ON skins (owner_id);

CREATE TABLE IF NOT EXISTS user_profiles (
    id TEXT PRIMARY KEY,
    auth_user_id TEXT NOT NULL UNIQUE REFERENCES auth_users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    avatar_url TEXT,
    bio TEXT NOT NULL DEFAULT '',
    active_skin_id TEXT REFERENCES skins(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_skin_banners (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    skin_id TEXT NOT NULL REFERENCES skins(id) ON DELETE CASCADE,
    slot TEXT NOT NULL CHECK (slot IN ('home', 'search', 'library', 'player')),
    url TEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, skin_id, slot)
);

CREATE INDEX IF NOT EXISTS ix_user_skin_banners_user_id ON user_skin_banners (user_id);
CREATE INDEX IF NOT EXISTS ix_user_skin_banners_skin_id ON user_skin_banners (skin_id);

CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    release_year INTEGER NOT NULL DEFAULT 2024,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    album_id TEXT REFERENCES albums(id) ON DELETE SET NULL,
    duration INTEGER NOT NULL DEFAULT 0,
    file_url TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    genre TEXT NOT NULL DEFAULT '',
    play_count INTEGER NOT NULL DEFAULT 0,
    jamendo_id TEXT UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_tracks_album_id ON tracks (album_id);
CREATE INDEX IF NOT EXISTS ix_tracks_genre ON tracks (genre);
CREATE INDEX IF NOT EXISTS ix_tracks_artist ON tracks (artist);

CREATE TABLE IF NOT EXISTS playlists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    owner_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    is_public BOOLEAN NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_playlists_owner_id ON playlists (owner_id);

CREATE TABLE IF NOT EXISTS playlist_tracks (
    id TEXT PRIMARY KEY,
    playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    added_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (playlist_id, track_id)
);

CREATE INDEX IF NOT EXISTS ix_playlist_tracks_playlist_id ON playlist_tracks (playlist_id, position);

CREATE TABLE IF NOT EXISTS liked_tracks (
    user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, track_id)
);

CREATE INDEX IF NOT EXISTS ix_liked_tracks_user_created ON liked_tracks (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS saved_albums (
    user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, album_id)
);

CREATE INDEX IF NOT EXISTS ix_saved_albums_user_created ON saved_albums (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS listening_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    played_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_listening_history_user_played ON listening_history (user_id, played_at DESC);

CREATE TABLE IF NOT EXISTS jamendo_shown (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES user_profiles(id) ON DELETE CASCADE,
    jamendo_track_id TEXT NOT NULL,
    shown_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_jamendo_shown_user_shown ON jamendo_shown (user_id, shown_at DESC);

-- +goose Down
DROP TABLE IF EXISTS jamendo_shown;
DROP TABLE IF EXISTS listening_history;
DROP TABLE IF EXISTS saved_albums;
DROP TABLE IF EXISTS liked_tracks;
DROP TABLE IF EXISTS playlist_tracks;
DROP TABLE IF EXISTS playlists;
DROP TABLE IF EXISTS tracks;
DROP TABLE IF EXISTS albums;
DROP TABLE IF EXISTS user_skin_banners;
DROP TABLE IF EXISTS user_profiles;
DROP TABLE IF EXISTS skins;
DROP TABLE IF EXISTS auth_users;

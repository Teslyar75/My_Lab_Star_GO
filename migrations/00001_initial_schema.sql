-- +goose Up
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS auth_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL DEFAULT '',
    oauth_provider VARCHAR(32),
    oauth_id VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_users_oauth
    ON auth_users (oauth_provider, oauth_id)
    WHERE oauth_provider IS NOT NULL AND oauth_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS skins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    banner_url VARCHAR(255) NOT NULL DEFAULT '',
    background_url VARCHAR(255) NOT NULL DEFAULT '',
    thumbnail_url VARCHAR(255),
    button_style VARCHAR(32) NOT NULL DEFAULT 'round',
    accent_color VARCHAR(16) NOT NULL DEFAULT '#1DB954',
    accent_secondary VARCHAR(16) NOT NULL DEFAULT '#1ed760',
    animation_type VARCHAR(32) NOT NULL DEFAULT 'none',
    is_public BOOLEAN NOT NULL DEFAULT true,
    is_preset BOOLEAN NOT NULL DEFAULT false,
    banners JSONB NOT NULL DEFAULT '{}'::jsonb,
    owner_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_skins_preset_name
    ON skins (name)
    WHERE is_preset = true;

CREATE TABLE IF NOT EXISTS user_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL UNIQUE REFERENCES auth_users(id) ON DELETE CASCADE,
    username VARCHAR(100) NOT NULL,
    avatar_url VARCHAR(255),
    bio TEXT NOT NULL DEFAULT '',
    active_skin_id UUID REFERENCES skins(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE skins
    ADD CONSTRAINT fk_skins_owner
    FOREIGN KEY (owner_id) REFERENCES user_profiles(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS ix_skins_owner_id ON skins (owner_id);

CREATE TABLE IF NOT EXISTS user_skin_banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    skin_id UUID NOT NULL REFERENCES skins(id) ON DELETE CASCADE,
    slot VARCHAR(16) NOT NULL CHECK (slot IN ('home', 'search', 'library', 'player')),
    url VARCHAR(255) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_user_skin_banners_user_skin_slot UNIQUE (user_id, skin_id, slot)
);

CREATE INDEX IF NOT EXISTS ix_user_skin_banners_user_id ON user_skin_banners (user_id);
CREATE INDEX IF NOT EXISTS ix_user_skin_banners_skin_id ON user_skin_banners (skin_id);

CREATE TABLE IF NOT EXISTS albums (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    image_url VARCHAR(512) NOT NULL DEFAULT '',
    release_year INTEGER NOT NULL DEFAULT 2024,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tracks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    album_id UUID REFERENCES albums(id) ON DELETE SET NULL,
    duration INTEGER NOT NULL DEFAULT 0,
    file_url VARCHAR(512) NOT NULL,
    image_url VARCHAR(512) NOT NULL DEFAULT '',
    genre VARCHAR(100) NOT NULL DEFAULT '',
    play_count INTEGER NOT NULL DEFAULT 0,
    jamendo_id VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_tracks_album_id ON tracks (album_id);
CREATE INDEX IF NOT EXISTS ix_tracks_genre ON tracks (genre);
CREATE INDEX IF NOT EXISTS ix_tracks_artist ON tracks (artist);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tracks_jamendo_id
    ON tracks (jamendo_id)
    WHERE jamendo_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS playlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image_url VARCHAR(512) NOT NULL DEFAULT '',
    owner_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    is_public BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_playlists_owner_id ON playlists (owner_id);

CREATE TABLE IF NOT EXISTS playlist_tracks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    playlist_id UUID NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    track_id UUID NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_playlist_tracks_playlist_track UNIQUE (playlist_id, track_id)
);

CREATE INDEX IF NOT EXISTS ix_playlist_tracks_playlist_id ON playlist_tracks (playlist_id, position);

CREATE TABLE IF NOT EXISTS liked_tracks (
    user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    track_id UUID NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, track_id)
);

CREATE INDEX IF NOT EXISTS ix_liked_tracks_user_created ON liked_tracks (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS saved_albums (
    user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    album_id UUID NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, album_id)
);

CREATE INDEX IF NOT EXISTS ix_saved_albums_user_created ON saved_albums (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS listening_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    track_id UUID NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    played_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_listening_history_user_played ON listening_history (user_id, played_at DESC);

CREATE TABLE IF NOT EXISTS jamendo_shown (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
    jamendo_track_id VARCHAR(64) NOT NULL,
    shown_at TIMESTAMPTZ NOT NULL DEFAULT now()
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
ALTER TABLE skins DROP CONSTRAINT IF EXISTS fk_skins_owner;
DROP TABLE IF EXISTS user_profiles;
DROP TABLE IF EXISTS skins;
DROP TABLE IF EXISTS auth_users;

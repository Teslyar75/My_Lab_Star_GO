-- +goose Up
INSERT INTO skins (
    id, name, description, banner_url, background_url, thumbnail_url,
    button_style, accent_color, accent_secondary, animation_type,
    is_public, is_preset, banners, owner_id
)
VALUES
    ('10000000-0000-4000-8000-000000000001', 'Стандартный', 'Чистый нейтральный дизайн без тематического оформления', '/home-header-bg.png', '/skins/minimalism_bg.webp', NULL, 'round', '#1DB954', '#1ed760', 'none', 1, 1,
     '{"home": "/home-header-bg.png", "search": "/search-header-bg.png", "library": "/library-header-bg.png", "player": "/album-header-bg.png"}', NULL),

    ('10000000-0000-4000-8000-000000000002', 'Классический Spotify', 'Тёмная тема с зелёными акцентами', '/skins/spotify/home.webp', '/skins/cosmos_bg.webp', NULL, 'round', '#1DB954', '#1ed760', 'none', 1, 1,
     '{"home": "/skins/spotify/home.webp", "search": "/skins/spotify/search.webp", "library": "/skins/spotify/library.webp", "player": "/skins/spotify/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000003', 'Неоновая Ночь', 'Киберпанк с неоновыми контурами', '/skins/neon/home.webp', '/skins/cosmos_bg.webp', NULL, 'outline', '#00FFFF', '#FF00FF', 'gradient-blobs', 1, 1,
     '{"home": "/skins/neon/home.webp", "search": "/skins/neon/search.webp", "library": "/skins/neon/library.webp", "player": "/skins/neon/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000004', 'Ретро Волны', 'Синтвейв стиль с пульсирующей анимацией', '/skins/retro/home.webp', '/skins/sunset_bg.webp', NULL, 'pill', '#FF6EC7', '#7B2CBF', 'waveform', 1, 1,
     '{"home": "/skins/retro/home.webp", "search": "/skins/retro/search.webp", "library": "/skins/retro/library.webp", "player": "/skins/retro/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000005', 'Минимализм', 'Чистый дизайн без отвлекающих элементов', '/skins/minimalism/home.webp', '/skins/minimalism_bg.webp', NULL, 'minimal', '#F5F5F5', '#E0E0E0', 'particles', 1, 1,
     '{"home": "/skins/minimalism/home.webp", "search": "/skins/minimalism/search.webp", "library": "/skins/minimalism/library.webp", "player": "/skins/minimalism/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000006', 'Космос', 'Звёздное пространство с фиолетовыми оттенками', '/skins/cosmos/home.webp', '/skins/cosmos_bg.webp', NULL, 'round', '#8B5CF6', '#A78BFA', 'particles', 1, 1,
     '{"home": "/skins/cosmos/home.webp", "search": "/skins/cosmos/search.webp", "library": "/skins/cosmos/library.webp", "player": "/skins/cosmos/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000007', 'Закат', 'Тёплые оранжево-розовые тона', '/skins/sunset/home.webp', '/skins/sunset_bg.webp', NULL, 'pill', '#FF6B6B', '#FFB347', 'gradient-blobs', 1, 1,
     '{"home": "/skins/sunset/home.webp", "search": "/skins/sunset/search.webp", "library": "/skins/sunset/library.webp", "player": "/skins/sunset/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000008', 'Броня гения', 'Красно-золотой tech HUD', '/skins/irontech/home.webp', '/skins/irontech_bg.webp', NULL, 'square', '#C41E3A', '#FFD700', 'particles', 1, 1,
     '{"home": "/skins/irontech/home.webp", "search": "/skins/irontech/search.webp", "library": "/skins/irontech/library.webp", "player": "/skins/irontech/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000009', 'Ночной паутинщик', 'Красно-синий городской пейзаж', '/skins/spider/home.webp', '/skins/spider_bg.webp', NULL, 'outline', '#8B0000', '#4682B4', 'gradient-blobs', 1, 1,
     '{"home": "/skins/spider/home.webp", "search": "/skins/spider/search.webp", "library": "/skins/spider/library.webp", "player": "/skins/spider/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000010', 'Бейкер-стрит', 'Викторианский детектив', '/skins/baker/home.webp', '/skins/baker_bg.webp', NULL, 'round', '#FFBF00', '#8B4513', 'none', 1, 1,
     '{"home": "/skins/baker/home.webp", "search": "/skins/baker/search.webp", "library": "/skins/baker/library.webp", "player": "/skins/baker/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000011', 'Викинги', 'Северные фьорды и драккары', '/skins/vikings/home.webp', '/skins/vikings_bg.webp', NULL, 'square', '#4682B4', '#708090', 'waveform', 1, 1,
     '{"home": "/skins/vikings/home.webp", "search": "/skins/vikings/search.webp", "library": "/skins/vikings/library.webp", "player": "/skins/vikings/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000012', 'Железный трон', 'Средневековый замок', '/skins/thrones/home.webp', '/skins/thrones_bg.webp', NULL, 'minimal', '#2C2C2C', '#8B0000', 'particles', 1, 1,
     '{"home": "/skins/thrones/home.webp", "search": "/skins/thrones/search.webp", "library": "/skins/thrones/library.webp", "player": "/skins/thrones/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000013', 'Звёздный флот', 'Исследование далёких галактик', '/skins/starfleet/home.webp', '/skins/starfleet_bg.webp', NULL, 'pill', '#4169E1', '#1E90FF', 'particles', 1, 1,
     '{"home": "/skins/starfleet/home.webp", "search": "/skins/starfleet/search.webp", "library": "/skins/starfleet/library.webp", "player": "/skins/starfleet/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000014', 'Менталист', 'Тёплый минимализм с чайным настроением', '/skins/mentalist/home.webp', '/skins/mentalist_bg.webp', NULL, 'minimal', '#D4A76A', '#8B7355', 'none', 1, 1,
     '{"home": "/skins/mentalist/home.webp", "search": "/skins/mentalist/search.webp", "library": "/skins/mentalist/library.webp", "player": "/skins/mentalist/player.webp"}', NULL),

    ('10000000-0000-4000-8000-000000000015', 'Косплей', 'Яркие цвета аниме-конвенций', '/skins/cosplay/home.webp', '/skins/cosplay_bg.webp', NULL, 'round', '#FF1493', '#00CED1', 'gradient-blobs', 1, 1,
     '{"home": "/skins/cosplay/home.webp", "search": "/skins/cosplay/search.webp", "library": "/skins/cosplay/library.webp", "player": "/skins/cosplay/player.webp"}', NULL)
ON CONFLICT (name) WHERE is_preset = 1 DO UPDATE SET
    description = EXCLUDED.description,
    banner_url = EXCLUDED.banner_url,
    background_url = EXCLUDED.background_url,
    button_style = EXCLUDED.button_style,
    accent_color = EXCLUDED.accent_color,
    accent_secondary = EXCLUDED.accent_secondary,
    animation_type = EXCLUDED.animation_type,
    banners = EXCLUDED.banners,
    updated_at = CURRENT_TIMESTAMP;

-- +goose Down
DELETE FROM skins WHERE is_preset = 1;

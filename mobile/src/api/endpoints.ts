import { apiClient } from "./client";
import type {
  Album,
  AnimationType,
  AuthResponse,
  BannerSlot,
  ButtonStyle,
  CreatePlaylistPayload,
  GenreCount,
  HistoryItem,
  ImportJamendoPayload,
  JamendoDiscoverResponse,
  JamendoTrack,
  Playlist,
  SearchResponse,
  Skin,
  TokenPair,
  Track,
  UpdatePlaylistPayload,
  UploadFileAsset,
  UserInfo,
} from "../types/api";

export const authApi = {
  register: async (payload: { email: string; password: string; username?: string }) => {
    const { data } = await apiClient.post<AuthResponse>("/auth/register", payload);
    return data;
  },
  login: async (payload: { email: string; password: string }) => {
    const { data } = await apiClient.post<AuthResponse>("/auth/login", payload);
    return data;
  },
  refresh: async (refresh_token: string) => {
    const { data } = await apiClient.post<TokenPair>("/auth/refresh", { refresh_token });
    return data;
  },
  logout: async () => {
    await apiClient.post("/auth/logout");
  },
  me: async () => {
    const { data } = await apiClient.get<UserInfo>("/auth/me");
    return data;
  },
};

export const songsApi = {
  list: async (params?: { limit?: number; offset?: number; genre?: string }) => {
    const { data } = await apiClient.get<Track[]>("/songs", { params });
    return data;
  },
  featured: async () => {
    const { data } = await apiClient.get<Track[]>("/songs/featured");
    return data;
  },
  madeForYou: async () => {
    const { data } = await apiClient.get<Track[]>("/songs/made-for-you");
    return data;
  },
  trending: async () => {
    const { data } = await apiClient.get<Track[]>("/songs/trending");
    return data;
  },
  browseByGenre: async () => {
    const { data } = await apiClient.get<GenreCount[]>("/songs/browse-by-genre");
    return data;
  },
  get: async (id: string) => {
    const { data } = await apiClient.get<Track>(`/songs/${id}`);
    return data;
  },
};

export const albumsApi = {
  list: async () => {
    const { data } = await apiClient.get<Album[]>("/albums");
    return data;
  },
  get: async (id: string) => {
    const { data } = await apiClient.get<Album>(`/albums/${id}`);
    return data;
  },
};

export const playlistsApi = {
  listPublic: async () => {
    const { data } = await apiClient.get<Playlist[]>("/playlists");
    return data;
  },
  listMine: async () => {
    const { data } = await apiClient.get<Playlist[]>("/playlists/me");
    return data;
  },
  get: async (id: string) => {
    const { data } = await apiClient.get<Playlist>(`/playlists/${id}`);
    return data;
  },
  create: async (payload: CreatePlaylistPayload) => {
    const { data } = await apiClient.post<Playlist>("/playlists", payload);
    return data;
  },
  update: async (id: string, payload: UpdatePlaylistPayload) => {
    const { data } = await apiClient.put<Playlist>(`/playlists/${id}`, payload);
    return data;
  },
  delete: async (id: string) => {
    await apiClient.delete(`/playlists/${id}`);
  },
  addTrack: async (playlistId: string, trackId: string) => {
    await apiClient.post(`/playlists/${playlistId}/tracks`, { track_id: trackId });
  },
  removeTrack: async (playlistId: string, trackId: string) => {
    await apiClient.delete(`/playlists/${playlistId}/tracks/${trackId}`);
  },
};

export const libraryApi = {
  listLikes: async () => {
    const { data } = await apiClient.get<Track[]>("/library/likes");
    return data;
  },
  likeTrack: async (trackId: string) => {
    await apiClient.post(`/library/likes/${trackId}`);
  },
  unlikeTrack: async (trackId: string) => {
    await apiClient.delete(`/library/likes/${trackId}`);
  },
  listSavedAlbums: async () => {
    const { data } = await apiClient.get<Album[]>("/library/albums");
    return data;
  },
  saveAlbum: async (albumId: string) => {
    await apiClient.post(`/library/albums/${albumId}`);
  },
  unsaveAlbum: async (albumId: string) => {
    await apiClient.delete(`/library/albums/${albumId}`);
  },
};

export const playerApi = {
  recordPlay: async (trackId: string) => {
    await apiClient.post("/player/play", { track_id: trackId });
  },
  history: async (limit = 50) => {
    const { data } = await apiClient.get<HistoryItem[]>("/player/history", { params: { limit } });
    return data;
  },
};

export const searchApi = {
  search: async (q: string) => {
    const { data } = await apiClient.get<SearchResponse>("/search", { params: { q } });
    return data;
  },
};

export const recommendationsApi = {
  get: async (limit = 12) => {
    const { data } = await apiClient.get<Track[]>("/recommendations", { params: { limit } });
    return data;
  },
};

export const skinsApi = {
  listPresets: async () => {
    const { data } = await apiClient.get<Skin[]>("/skins/presets");
    return data;
  },
  listAll: async () => {
    const { data } = await apiClient.get<Skin[]>("/skins");
    return data;
  },
  getActive: async () => {
    const { data } = await apiClient.get<Skin>("/skins/active");
    return data;
  },
  get: async (id: string) => {
    const { data } = await apiClient.get<Skin>(`/skins/${id}`);
    return data;
  },
  activate: async (id: string) => {
    const { data } = await apiClient.post<Skin>(`/skins/${id}/activate`);
    return data;
  },
  uploadBanner: async (
    skinId: string,
    slot: BannerSlot,
    file: UploadFileAsset,
    onProgress?: (percent: number) => void
  ) => {
    const fd = new FormData();
    fd.append("file", {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
    const { data } = await apiClient.post<Skin>(`/skins/${skinId}/banners/${slot}`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 60000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    });
    return data;
  },
  resetBanner: async (skinId: string, slot: BannerSlot) => {
    const { data } = await apiClient.delete<Skin>(`/skins/${skinId}/banners/${slot}`);
    return data;
  },
  createCustom: async (
    params: {
      name: string;
      description?: string;
      button_style: ButtonStyle;
      animation_type?: AnimationType;
      accent_color?: string;
      accent_secondary?: string;
      files: Partial<Record<BannerSlot, UploadFileAsset>>;
    },
    onProgress?: (percent: number) => void
  ) => {
    const fd = new FormData();
    fd.append("name", params.name);
    if (params.description) fd.append("description", params.description);
    fd.append("button_style", params.button_style);
    if (params.animation_type) fd.append("animation_type", params.animation_type);
    if (params.accent_color) fd.append("accent_color", params.accent_color);
    if (params.accent_secondary) fd.append("accent_secondary", params.accent_secondary);

    const slots: BannerSlot[] = ["home", "search", "library", "player"];
    for (const slot of slots) {
      const f = params.files[slot];
      if (f) {
        fd.append(slot, {
          uri: f.uri,
          name: f.name,
          type: f.type,
        } as unknown as Blob);
      }
    }

    const { data } = await apiClient.post<Skin>("/skins/create-custom", fd, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 90000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    });
    return data;
  },
  deleteCustom: async (id: string) => {
    await apiClient.delete(`/skins/${id}`);
  },
};

export const jamendoApi = {
  search: async (params: { q?: string; tags?: string; limit?: number }) => {
    const { data } = await apiClient.get<JamendoTrack[]>("/jamendo/search", { params });
    return data;
  },
  discover: async (params?: { skin?: string; limit?: number }) => {
    const { data } = await apiClient.get<JamendoDiscoverResponse>("/jamendo/discover", { params });
    return data;
  },
  importTrack: async (payload: ImportJamendoPayload) => {
    const { data } = await apiClient.post<Track>("/jamendo/import", payload);
    return data;
  },
};

export interface TrackPayload {
  title: string;
  artist: string;
  album_id?: string | null;
  duration: number;
  file_url: string;
  image_url: string;
  genre: string;
}

export interface AlbumPayload {
  title: string;
  artist: string;
  image_url: string;
  release_year: number;
}

export interface UploadResponse {
  url: string;
  path: string;
}

export const adminApi = {
  createTrack: async (payload: TrackPayload) => {
    const { data } = await apiClient.post<Track>("/songs", payload);
    return data;
  },
  updateTrack: async (id: string, payload: TrackPayload) => {
    const { data } = await apiClient.put<Track>(`/songs/${id}`, payload);
    return data;
  },
  deleteTrack: async (id: string) => {
    await apiClient.delete(`/songs/${id}`);
  },
  createAlbum: async (payload: AlbumPayload) => {
    const { data } = await apiClient.post<Album>("/albums", payload);
    return data;
  },
  updateAlbum: async (id: string, payload: AlbumPayload) => {
    const { data } = await apiClient.put<Album>(`/albums/${id}`, payload);
    return data;
  },
  deleteAlbum: async (id: string) => {
    await apiClient.delete(`/albums/${id}`);
  },
  upload: async (
    kind: "image" | "audio",
    file: UploadFileAsset,
    onProgress?: (percent: number) => void
  ) => {
    const fd = new FormData();
    fd.append("file", {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
    const { data } = await apiClient.post<UploadResponse>(`/upload/${kind}`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 180000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    });
    return data;
  },
};

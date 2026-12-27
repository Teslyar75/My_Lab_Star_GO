import { Audio, type AVPlaybackStatus } from "expo-av";
import { create } from "zustand";
import { getAccessTokenSync, getServerOrigin } from "../api/client";
import { playerApi } from "../api/endpoints";
import type { JamendoTrack, Track } from "../types/api";
import { resolveMediaUrl } from "../utils/format";

export type RepeatMode = "off" | "all" | "one";

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  positionMillis: number;
  durationMillis: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  error: string | null;

  playTrack: (track: Track, queue?: Track[]) => Promise<void>;
  playJamendoTrack: (track: JamendoTrack, list?: JamendoTrack[]) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  next: (autoAdvance?: boolean) => Promise<void>;
  prev: () => Promise<void>;
  seekTo: (millis: number) => Promise<void>;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  playFromQueue: (index: number) => Promise<void>;
  stopAndClear: () => Promise<void>;
}

let activeSound: Audio.Sound | null = null;
let audioModeConfigured = false;
let loadSequence = 0;

async function ensureAudioMode() {
  if (audioModeConfigured) return;
  try {
    await Audio.setAudioModeAsync({
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
    audioModeConfigured = true;
  } catch {
    // ignore on unsupported environments
  }
}

export function jamendoToTrack(jt: JamendoTrack): Track {
  return {
    id: `jamendo:${jt.id}`,
    title: jt.name,
    artist: jt.artist_name,
    album_id: null,
    duration: jt.duration,
    file_url: jt.audio,
    image_url: jt.image,
    genre: jt.genre || "Jamendo",
    play_count: 0,
    jamendo_id: jt.id,
    created_at: new Date().toISOString(),
  };
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const loadAndPlayTrack = async (track: Track) => {
    const seq = ++loadSequence;
    set({
      currentTrack: track,
      isLoading: true,
      isPlaying: false,
      positionMillis: 0,
      durationMillis: (track.duration || 0) * 1000,
      error: null,
    });

    await ensureAudioMode();

    if (activeSound) {
      const old = activeSound;
      activeSound = null;
      try {
        await old.unloadAsync();
      } catch {
        // ignore
      }
    }

    const audioUrl = resolveMediaUrl(track.file_url, getServerOrigin());
    if (!audioUrl) {
      if (seq === loadSequence) {
        set({ isLoading: false, error: "Аудиофайл трека недоступен" });
      }
      return;
    }

    try {
      const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
        if (seq !== loadSequence) return;
        if (!status.isLoaded) {
          if (status.error) {
            set({ isLoading: false, isPlaying: false, error: status.error });
          }
          return;
        }
        set({
          isPlaying: status.isPlaying,
          isLoading: status.isBuffering && !status.isPlaying,
          positionMillis: status.positionMillis ?? 0,
          durationMillis: status.durationMillis ?? (track.duration || 0) * 1000,
        });
        if (status.didJustFinish && !status.isLooping) {
          void get().next(true);
        }
      };

      const { sound } = await Audio.Sound.createAsync(
        { uri: audioUrl },
        { shouldPlay: true, progressUpdateIntervalMillis: 500 },
        onPlaybackStatusUpdate
      );

      if (seq !== loadSequence) {
        await sound.unloadAsync();
        return;
      }

      activeSound = sound;
      set({ isPlaying: true, isLoading: false });

      if (getAccessTokenSync() && !track.id.startsWith("jamendo:")) {
        playerApi.recordPlay(track.id).catch(() => {});
      }
    } catch (err) {
      if (seq === loadSequence) {
        set({
          isLoading: false,
          isPlaying: false,
          error: err instanceof Error ? err.message : "Ошибка воспроизведения",
        });
      }
    }
  };

  return {
    currentTrack: null,
    queue: [],
    currentIndex: -1,
    isPlaying: false,
    isLoading: false,
    positionMillis: 0,
    durationMillis: 0,
    shuffle: false,
    repeatMode: "off",
    error: null,

    playTrack: async (track: Track, queue?: Track[]) => {
      const nextQueue = queue && queue.length > 0 ? queue : [track];
      const idx = Math.max(
        0,
        nextQueue.findIndex((t) => t.id === track.id)
      );
      set({ queue: nextQueue, currentIndex: idx });
      await loadAndPlayTrack(nextQueue[idx]);
    },

    playJamendoTrack: async (track: JamendoTrack, list?: JamendoTrack[]) => {
      const mapped = jamendoToTrack(track);
      const mappedQueue = list && list.length > 0 ? list.map(jamendoToTrack) : [mapped];
      await get().playTrack(mapped, mappedQueue);
    },

    togglePlayPause: async () => {
      const { currentTrack } = get();
      if (!currentTrack) return;
      if (!activeSound) {
        await loadAndPlayTrack(currentTrack);
        return;
      }
      try {
        const status = await activeSound.getStatusAsync();
        if (!status.isLoaded) {
          await loadAndPlayTrack(currentTrack);
          return;
        }
        if (status.isPlaying) {
          await activeSound.pauseAsync();
          set({ isPlaying: false });
        } else {
          await activeSound.playAsync();
          set({ isPlaying: true });
        }
      } catch {
        await loadAndPlayTrack(currentTrack);
      }
    },

    next: async (autoAdvance = false) => {
      const { queue, currentIndex, shuffle, repeatMode, currentTrack } = get();
      if (queue.length === 0) return;

      if (autoAdvance && repeatMode === "one" && currentTrack) {
        if (activeSound) {
          try {
            await activeSound.setPositionAsync(0);
            await activeSound.playAsync();
            set({ isPlaying: true, positionMillis: 0 });
            return;
          } catch {
            // fallback to reload
          }
        }
        await loadAndPlayTrack(currentTrack);
        return;
      }

      let nextIndex = currentIndex + 1;
      if (shuffle && queue.length > 1) {
        let candidate = currentIndex;
        while (candidate === currentIndex) {
          candidate = Math.floor(Math.random() * queue.length);
        }
        nextIndex = candidate;
      } else if (nextIndex >= queue.length) {
        if (repeatMode === "all" || !autoAdvance) {
          nextIndex = 0;
        } else {
          set({ isPlaying: false });
          return;
        }
      }

      set({ currentIndex: nextIndex });
      await loadAndPlayTrack(queue[nextIndex]);
    },

    prev: async () => {
      const { queue, currentIndex, positionMillis } = get();
      if (queue.length === 0) return;

      if (positionMillis > 3500 && activeSound) {
        try {
          await activeSound.setPositionAsync(0);
          set({ positionMillis: 0 });
          return;
        } catch {
          // ignore
        }
      }

      const prevIndex = currentIndex <= 0 ? queue.length - 1 : currentIndex - 1;
      set({ currentIndex: prevIndex });
      await loadAndPlayTrack(queue[prevIndex]);
    },

    seekTo: async (millis: number) => {
      if (!activeSound) return;
      const clamped = Math.max(0, Math.min(millis, get().durationMillis || millis));
      set({ positionMillis: clamped });
      try {
        await activeSound.setPositionAsync(clamped);
      } catch {
        // ignore
      }
    },

    toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

    cycleRepeat: () =>
      set((s) => ({
        repeatMode:
          s.repeatMode === "off" ? "all" : s.repeatMode === "all" ? "one" : "off",
      })),

    playFromQueue: async (index: number) => {
      const { queue } = get();
      if (index < 0 || index >= queue.length) return;
      set({ currentIndex: index });
      await loadAndPlayTrack(queue[index]);
    },

    stopAndClear: async () => {
      loadSequence++;
      if (activeSound) {
        const old = activeSound;
        activeSound = null;
        try {
          await old.unloadAsync();
        } catch {
          // ignore
        }
      }
      set({
        currentTrack: null,
        queue: [],
        currentIndex: -1,
        isPlaying: false,
        isLoading: false,
        positionMillis: 0,
        durationMillis: 0,
        error: null,
      });
    },
  };
});

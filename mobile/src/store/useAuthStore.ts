import { create } from "zustand";
import {
  clearTokens,
  getServerOrigin,
  initClientStorage,
  saveServerOrigin,
  saveTokens,
  setOnAuthExpired,
} from "../api/client";
import { authApi } from "../api/endpoints";
import type { UserInfo } from "../types/api";
import { extractApiError } from "../utils/format";

interface AuthState {
  user: UserInfo | null;
  isGuest: boolean;
  isInitialized: boolean;
  isLoading: boolean;
  serverOrigin: string;
  error: string | null;

  bootstrap: () => Promise<void>;
  setServerOrigin: (url: string) => Promise<string>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, username: string) => Promise<void>;
  enterGuestMode: () => void;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => {
  setOnAuthExpired(() => {
    set({ user: null, isGuest: false });
  });

  return {
    user: null,
    isGuest: false,
    isInitialized: false,
    isLoading: false,
    serverOrigin: getServerOrigin(),
    error: null,

    bootstrap: async () => {
      set({ isLoading: true, error: null });
      try {
        const { serverOrigin, accessToken } = await initClientStorage();
        set({ serverOrigin });
        if (accessToken) {
          try {
            const me = await authApi.me();
            set({ user: me, isGuest: false, isInitialized: true, isLoading: false });
            return;
          } catch {
            await clearTokens();
          }
        }
        set({ user: null, isInitialized: true, isLoading: false });
      } catch {
        set({ user: null, isInitialized: true, isLoading: false });
      }
    },

    setServerOrigin: async (url: string) => {
      const normalized = await saveServerOrigin(url);
      set({ serverOrigin: normalized, error: null });
      return normalized;
    },

    login: async (email: string, password: string) => {
      set({ isLoading: true, error: null });
      try {
        const res = await authApi.login({ email: email.trim(), password });
        await saveTokens(res.tokens);
        set({ user: res.user, isGuest: false, isLoading: false, error: null });
      } catch (err) {
        const msg = extractApiError(err, "Не удалось войти");
        set({ isLoading: false, error: msg });
        throw new Error(msg);
      }
    },

    register: async (email: string, password: string, username: string) => {
      set({ isLoading: true, error: null });
      try {
        const res = await authApi.register({
          email: email.trim(),
          password,
          username: username.trim() || undefined,
        });
        await saveTokens(res.tokens);
        set({ user: res.user, isGuest: false, isLoading: false, error: null });
      } catch (err) {
        const msg = extractApiError(err, "Не удалось зарегистрироваться");
        set({ isLoading: false, error: msg });
        throw new Error(msg);
      }
    },

    enterGuestMode: () => {
      set({ isGuest: true, user: null, error: null });
    },

    logout: async () => {
      try {
        await authApi.logout();
      } catch {
        // ignore network errors on logout
      }
      await clearTokens();
      set({ user: null, isGuest: false, error: null });
    },

    clearError: () => set({ error: null }),
  };
});

import axios from "axios";

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatMillis(millis: number): string {
  return formatDuration(millis / 1000);
}

export function normalizeServerUrl(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) return "http://localhost:8080";
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `http://${cleaned}`;
  }
  cleaned = cleaned.replace(/\/+$/, "");
  if (cleaned.toLowerCase().endsWith("/api")) {
    cleaned = cleaned.slice(0, -4);
  }
  return cleaned;
}

export function resolveMediaUrl(
  url: string | null | undefined,
  serverOrigin: string
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:") || trimmed.startsWith("file://")) {
    return trimmed;
  }
  const base = normalizeServerUrl(serverOrigin);
  return trimmed.startsWith("/") ? `${base}${trimmed}` : `${base}/${trimmed}`;
}

export function extractApiError(err: unknown, fallback = "Произошла ошибка"): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string; message?: string } | undefined;
    if (data?.error) return data.error;
    if (data?.message) return data.message;
    if (err.code === "ERR_NETWORK" || !err.response) {
      return "Не удалось подключиться к серверу. Проверьте адрес сервера и Wi-Fi.";
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

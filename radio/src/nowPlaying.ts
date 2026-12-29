/**
 * Что сейчас играет. В программе спрашиваем её сервер (/api/radio/nowplaying): браузер
 * метаданные потока не отдаёт. На телефоне читаем начало потока сами.
 */
import { Platform } from "react-native";
import { fetch as streamFetch } from "expo/fetch";
import { isEmbedded } from "./host";
import { readTitle } from "./icy";

/** null — узнать негде (обычная вкладка браузера): опрос прекращаем. */
export async function nowPlaying(url: string): Promise<string | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 10_000);
  try {
    if (Platform.OS === "web") {
      if (!isEmbedded()) return null;
      const r = await fetch(`/api/radio/nowplaying?url=${encodeURIComponent(url)}`, { signal: ac.signal });
      if (r.status === 404) return null;
      return r.ok ? String(((await r.json()) as { title?: string | null }).title ?? "").trim() : "";
    }
    const r = await streamFetch(url, { headers: { "Icy-MetaData": "1" }, signal: ac.signal });
    const metaint = Number(r.headers.get("icy-metaint"));
    if (!r.body || !(metaint > 0 && metaint <= 262_144)) return "";
    const reader = r.body.getReader();
    try {
      return await readTitle(reader, metaint);
    } finally {
      void reader.cancel().catch(() => undefined);
    }
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
    ac.abort();
  }
}

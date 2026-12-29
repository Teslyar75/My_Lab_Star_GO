/** Станции radio-browser.info — те же запросы и порядок, что в stamina/radio/browser.py. Без React Native. */
export type Station = {
  uuid: string;
  name: string;
  url: string;
  favicon: string;
  country: string;
  countrycode: string;
  language: string;
  tags: string;
  bitrate: number;
  codec: string;
};
export type Country = { name: string; code: string };
export type Filter = { name?: string; country?: string; language?: string; tag?: string };
type Raw = Record<string, unknown>;

const HOSTS = ["de1", "de2", "fi1", "at1"].map((h) => `https://${h}.api.radio-browser.info`);
let good = 0;

const text = (v: unknown): string => (typeof v === "string" ? v : "");

export function card(raw: Raw): Station {
  return {
    uuid: text(raw.stationuuid),
    name: text(raw.name).trim() || "—",
    url: text(raw.url_resolved) || text(raw.url),
    favicon: text(raw.favicon),
    country: text(raw.country) || text(raw.countrycode),
    countrycode: text(raw.countrycode).slice(0, 2).toUpperCase(),
    language: text(raw.language),
    tags: text(raw.tags).replace(/,/g, " · ").slice(0, 80),
    bitrate: Number(raw.bitrate) || 0,
    codec: text(raw.codec),
  };
}

/** Браузер на https-странице не откроет http-поток, а HLS без плеера умеют не все. */
export type Limits = { httpsOnly: boolean; noHls: boolean };

export function cards(rows: Raw[], limits: Limits): Station[] {
  const seen = new Set<string>();
  const out: Station[] = [];
  for (const r of rows) {
    const s = card(r);
    if (!s.url || seen.has(s.uuid || s.url)) continue;
    if (limits.httpsOnly && !s.url.startsWith("https://")) continue;
    if (limits.noHls && Number(r.hls) === 1) continue;
    seen.add(s.uuid || s.url);
    out.push(s);
  }
  return out;
}

export async function getJson<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "")).toString();
  let last: unknown = null;
  for (let i = 0; i < HOSTS.length; i++) {
    const n = (good + i) % HOSTS.length;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 9000);
    try {
      const r = await fetch(HOSTS[n] + path + (query ? `?${query}` : ""), { signal: ac.signal });
      if (!r.ok) throw new Error(String(r.status));
      const data = (await r.json()) as T;
      good = n;
      return data;
    } catch (e) {
      last = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw last;
}

export async function topStations(limits: Limits, limit = 120): Promise<Station[]> {
  return cards(await getJson<Raw[]>(`/json/stations/topvote/${limit}`), limits);
}

export async function searchStations(f: Filter, limits: Limits, limit = 120): Promise<Station[]> {
  const rows = await getJson<Raw[]>("/json/stations/search", {
    name: (f.name ?? "").trim(),
    countrycode: f.country ?? "",
    language: f.language ?? "",
    tag: f.tag ?? "",
    order: "clickcount",
    reverse: "true",
    limit: String(limit),
    hidebroken: "true",
    ...(limits.httpsOnly ? { is_https: "true" } : {}),
  });
  return cards(rows, limits);
}

/** Волны скина: закреплённые по имени — первыми, затем остальные по жанрам. */
export function rankWaves(lists: Station[][], pinned: string[], limit = 40): Station[] {
  const seen = new Set<string>();
  const all = lists.flat().filter((s) => !seen.has(s.uuid || s.url) && seen.add(s.uuid || s.url));
  const rank = (s: Station) => {
    const i = pinned.findIndex((p) => s.name.toLowerCase().includes(p.toLowerCase()));
    return i < 0 ? pinned.length : i;
  };
  return all.sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}

export async function skinStations(w: { tags: string[]; pinned: string[]; country?: string }, limits: Limits) {
  const lists = await Promise.all(
    w.tags.slice(0, 4).map((tag) => searchStations({ tag, country: w.country }, limits, 25).catch(() => [])),
  );
  return rankWaves(lists, w.pinned);
}

export async function filterLists(): Promise<{ countries: Country[]; languages: string[]; tags: string[] }> {
  const by = { order: "stationcount", reverse: "true" };
  const [c, l, t] = await Promise.all([
    getJson<Raw[]>("/json/countries", by).catch(() => []),
    getJson<Raw[]>("/json/languages", { ...by, limit: "80" }).catch(() => []),
    getJson<Raw[]>("/json/tags", { ...by, limit: "100" }).catch(() => []),
  ]);
  return {
    countries: c.map((x) => ({ name: text(x.name), code: text(x.iso_3166_1) })).filter((x) => x.name && x.code).slice(0, 120),
    languages: l.map((x) => text(x.name)).filter(Boolean),
    tags: t.filter((x) => Number(x.stationcount) > 5).map((x) => text(x.name)).filter(Boolean),
  };
}

/** Сообщить о прослушивании и узнать свежий адрес потока (как register_click). */
export async function freshUrl(s: Station): Promise<string> {
  if (!s.uuid) return s.url;
  try {
    const r = await getJson<{ url?: string }>(`/json/url/${s.uuid}`);
    return r.url || s.url;
  } catch {
    return s.url;
  }
}

export const stationId = (s: Station): string => s.uuid || s.url;
export const stationSub = (s: Station): string =>
  [s.country, s.tags.slice(0, 40), s.bitrate ? `${s.bitrate} kbps` : ""].filter(Boolean).join(" · ");

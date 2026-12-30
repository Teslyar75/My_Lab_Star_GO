/** Содержание справочника: курсы, статьи, словарик и поиск. Данные собирает tools/build_handbook.py из My_Stamina. */
type Names = Record<string, string>;
export type Article = { id: string; title: string; text: string; module?: string };
export type Course = { id: string; title: Names; lessons: Article[]; extra: Article[]; terms: [term: string, meaning: string][] };
/** version — отпечаток содержания: по нему программа узнаёт устаревшую сборку. */
export type Handbook = { version: string; groups: { title: Names; courses: Course[] }[] };
export type Place = { course: string; article: string };
export type Hit = Place & { title: string; snippet: string; score: number };
export type Term = { course: string; term: string; meaning: string };

export const name = (names: Names, lang: string): string => names[lang] ?? names.en ?? names.ru ?? "";
export const key = (p: Place): string => `${p.course}/${p.article}`;

export class Book {
  readonly data: Handbook;
  readonly courses: Course[];
  private readonly byId: Map<string, Course>;
  private index: { place: Place; title: string; head: string; body: string; plain: string }[] | null = null;

  constructor(data: Handbook) {
    this.data = data;
    this.courses = data.groups.flatMap((g) => g.courses);
    this.byId = new Map(this.courses.map((c) => [c.id, c]));
  }
  course(id: string): Course | undefined { return this.byId.get(id); }
  /** Все статьи курса подряд: уроки, затем «Глубже». */
  articles(id: string): Article[] {
    const c = this.course(id);
    return c ? [...c.lessons, ...c.extra] : [];
  }
  article(p: Place): Article | undefined { return this.articles(p.course).find((a) => a.id === p.article); }
  /** Соседняя статья того же курса; за краем — ничего. */
  near(p: Place, step: 1 | -1): Place | null {
    const all = this.articles(p.course);
    const next = all[all.findIndex((a) => a.id === p.article) + step];
    return next && all.some((a) => a.id === p.article) ? { course: p.course, article: next.id } : null;
  }
  terms(): Term[] {
    return this.courses.flatMap((c) => c.terms.map(([term, meaning]) => ({ course: c.id, term, meaning })))
      .sort((a, b) => a.term.localeCompare(b.term, "ru"));
  }
  /** Каждое слово запроса должно встретиться; совпадение в названии важнее. */
  search(query: string, limit = 40): Hit[] {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!words.length || words.join("").length < 2) return [];
    this.index ??= this.courses.flatMap((c) => this.articles(c.id).map((a) => {
      const text = plain(a.text);
      return { place: { course: c.id, article: a.id }, title: a.title, head: fold(a.title), body: fold(text), plain: text };
    }));
    const hits: Hit[] = [];
    for (const row of this.index) {
      let score = 0;
      for (const w of words) {
        const inHead = row.head.includes(w);
        const at = row.body.indexOf(w);
        if (!inHead && at < 0) { score = 0; break; }
        score += (inHead ? 20 : 0) + (at < 0 ? 0 : Math.min(10, row.body.split(w).length - 1));
      }
      if (score) hits.push({ ...row.place, title: row.title, score, snippet: around(row, words) });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

/** Регистр и «ё» значения не имеют; длина строки не меняется, поэтому места в тексте совпадают. */
export const fold = (s: string): string => s.toLowerCase().replace(/ё/g, "е");

/** Текст без разметки: для поиска и отрывков. */
export const plain = (md: string): string =>
  md.replace(/^```.*$/gm, "").replace(/^\|[-|: ]+\|$/gm, "").replace(/^## /gm, "").replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();

function around(row: { body: string; plain: string }, words: string[]): string {
  const at = Math.max(0, Math.min(...words.map((w) => row.body.indexOf(w)).filter((n) => n >= 0), row.plain.length));
  const from = at >= row.plain.length ? 0 : Math.max(0, at - 40);
  return `${from ? "…" : ""}${row.plain.slice(from, from + 130)}${from + 130 < row.plain.length ? "…" : ""}`;
}

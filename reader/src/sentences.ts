/** Предложения абзаца — для цитат и чтения вслух. Склеенные вместе, они дают исходный текст. */
const SHORT = /(?:^|[\s(«"])(?:[A-ZА-ЯЁІЇЄ]|г|гг|т|д|п|е|др|пр|ул|им|стр|рис|см|тов|проф|mr|mrs|ms|dr|st|vs|etc|no|z|b)\.$/iu;

export function sentences(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const m of text.matchAll(/[.!?…]+["'»”’)\]]*(?=\s|$)/g)) {
    const end = m.index + m[0].length;
    const rest = text.slice(end).trimStart();
    if (m[0] === "." && SHORT.test(text.slice(from, end))) continue;   // «г. Москва», «А. С. Пушкин»
    if (/^(?:[—–-]\s*)?[a-zа-яёіїє]/.test(rest)) continue;                    // «Стой! — крикнул он» не делим
    const next = end + (/^\s*/.exec(text.slice(end))![0].length);
    out.push(text.slice(from, next));
    from = next;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}

/** Язык голоса: алфавит надёжнее подписи книги. */
export function voiceLang(text: string, bookLang: string): string {
  const cyr = (text.match(/[а-яёіїєґ]/gi) ?? []).length, lat = (text.match(/[a-zà-öø-ÿ]/gi) ?? []).length;
  if (cyr > lat) return /[іїєґ]/i.test(text) ? "uk-UA" : "ru-RU";
  const full: Record<string, string> = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT" };
  return full[bookLang.slice(0, 2).toLowerCase()] ?? "en-US";
}

/** Опорные буквы: начало слова жирным, глаз цепляется за него и дочитывает сам. Куски через один: обычный, жирный, обычный…. */
export function bionic(text: string): string[] {
  const out: string[] = [];
  let rest = "";
  for (const part of text.split(/([\p{L}\p{N}]+)/u)) {
    if (/^[\p{L}\p{N}]/u.test(part)) {
      const n = part.length <= 3 ? 1 : Math.ceil(part.length * 0.45);
      if (out.length || rest) out.push(rest);
      else out.push("");
      out.push(part.slice(0, n));
      rest = part.slice(n);
    } else rest += part;
  }
  out.push(rest);
  return out;
}

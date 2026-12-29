/** Название трека из потока (ICY-метаданные) и поиск его на YouTube. Без React Native. */

/** Тот же адрес, что в радиорубке десктопа и веба. */
export const youtubeUrl = (title: string): string =>
  `https://www.youtube.com/results?${new URLSearchParams({ search_query: title })}`;

const BAD = /^[\s\-–—:|.]*$/;

export function titleFromBlock(block: Uint8Array): string {
  let end = block.length;
  while (end > 0 && block[end - 1] === 0) end--;
  const bytes = block.subarray(0, end);
  let s: string;
  try {
    s = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    s = Array.from(bytes, (b) => String.fromCharCode(b)).join(""); // latin-1
  }
  const from = s.indexOf("StreamTitle='");
  if (from < 0) return "";
  const rest = s.slice(from + 13);
  const to = rest.indexOf("';"); // внутри названия бывает апостроф
  const title = (to < 0 ? rest.replace(/'?;?$/, "") : rest.slice(0, to)).trim();
  return BAD.test(title) ? "" : title;
}

type Reader = { read: () => Promise<{ done: boolean; value?: Uint8Array }> };

/** Первый непустой блок метаданных: metaint байт звука, байт длины, текст. */
export async function readTitle(reader: Reader, metaint: number, blocks = 2): Promise<string> {
  let buf = new Uint8Array(0);
  const need = async (n: number): Promise<boolean> => {
    while (buf.length < n) {
      const { done, value } = await reader.read();
      if (done || !value) return false;
      const next = new Uint8Array(buf.length + value.length);
      next.set(buf);
      next.set(value, buf.length);
      buf = next;
    }
    return true;
  };
  for (let i = 0; i < blocks; i++) {
    if (!(await need(metaint + 1))) return "";
    const len = buf[metaint]! * 16;
    if (!(await need(metaint + 1 + len))) return "";
    const title = titleFromBlock(buf.subarray(metaint + 1, metaint + 1 + len));
    if (title) return title;
    buf = buf.slice(metaint + 1 + len);
  }
  return "";
}

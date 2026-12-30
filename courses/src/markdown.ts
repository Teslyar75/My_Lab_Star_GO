/** Разметка статей — та же, что понимают курсы на компьютере: ##, списки, ```код```, таблицы, **жирный**, `код`. */
export type Span = { text: string; kind?: "b" | "i" | "code" };
export type Block =
  | { kind: "h"; spans: Span[] }
  | { kind: "p"; spans: Span[] }
  | { kind: "li"; mark: string; spans: Span[] }
  | { kind: "code"; text: string }
  | { kind: "table"; head: Span[][]; rows: Span[][][] };

export function inline(text: string): Span[] {
  return text.split(/(\*\*.+?\*\*|`[^`]+`|(?<![\p{L}\p{N}*])\*[^*\s](?:[^*]*[^*\s])?\*(?![\p{L}\p{N}*]))/gu).filter(Boolean).map((part): Span => {
    if (/^\*\*.+\*\*$/.test(part)) return { kind: "b", text: part.slice(2, -2).replace(/`/g, "") };
    if (/^`[^`]+`$/.test(part)) return { kind: "code", text: part.slice(1, -1) };
    if (/^\*[^*]+\*$/.test(part)) return { kind: "i", text: part.slice(1, -1) };
    return { text: part };
  });
}

const cells = (row: string): Span[][] => row.split("|").slice(1, -1).map((c) => inline(c.trim()));

export function parse(text: string): Block[] {
  const out: Block[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const item = /^(-|\d+\.) (.*)$/.exec(line);
    if (line.startsWith("```")) {
      const from = i + 1;
      do i += 1; while (i < lines.length && !lines[i]!.startsWith("```"));
      out.push({ kind: "code", text: lines.slice(from, i).join("\n").replace(/\t/g, "    ") });
    } else if (line.startsWith("|")) {
      const rows = [line];
      while (lines[i + 1]?.startsWith("|")) rows.push(lines[(i += 1)]!);
      const [head, ...body] = rows.filter((r) => !/^\|[-|: ]+\|$/.test(r)).map(cells);
      out.push({ kind: "table", head: head ?? [], rows: body });
    } else if (line.startsWith("## ")) out.push({ kind: "h", spans: inline(line.slice(3)) });
    else if (item) out.push({ kind: "li", mark: item[1] === "-" ? "•" : item[1]!, spans: inline(item[2]!) });
    else if (line.trim()) {
      const rows = [line.trim()];
      while (lines[i + 1]?.trim() && !/^(```|## |- |\d+\. |\|)/.test(lines[i + 1]!)) rows.push(lines[(i += 1)]!.trim());
      out.push({ kind: "p", spans: inline(rows.join(" ")) });
    }
  }
  return out;
}

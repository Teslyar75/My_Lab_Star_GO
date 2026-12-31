import { useEffect, useMemo, useReducer } from "react";
import { isEmbedded } from "./host";
import { useReader } from "./store";
import { direct, pairOf, viaHost, Words } from "./translate";

/** Переводчик книги; null — книга на языке интерфейса. */
export function useWords(sample: string, bookLang: string): Words | null {
  const ui = useReader((s) => s.lang);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const pair = pairOf(sample, bookLang, ui);
  const alive = useMemo(() => ({ on: true }), []);
  useEffect(() => { alive.on = true; return () => { alive.on = false; }; }, [alive]);
  return useMemo(() => (pair ? new Words(isEmbedded() ? viaHost : direct, pair, () => { if (alive.on) redraw(); }) : null), [pair?.src, pair?.dst]);
}

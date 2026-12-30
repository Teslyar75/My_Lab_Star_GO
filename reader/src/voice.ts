/** Чтение вслух: по предложениям, чтобы подсвечивать строку и листать за голосом. Голос — системный, без интернета. */
import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BookText } from "./bookModel";
import { onHostMessage, postToHost } from "./host";
import { sentences, voiceLang } from "./sentences";

export type Spoken = { row: number; sent: number };
/** Таймер сна: минуты, конец главы или ничего. */
export type Sleep = number | "end" | null;

export function useVoice(book: BookText | null, bookLang: string, rate: number, lastRow: (row: number) => number) {
  const [at, setAt] = useState<Spoken | null>(null);
  const [sleep, setSleep] = useState<Sleep>(null);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);                       // номер чтения: ответы прежнего не нужны
  const pos = useRef<Spoken | null>(null);
  const until = useRef<{ at: number; row: number } | null>(null);
  const speed = useRef(rate);
  const last = useRef(lastRow);
  last.current = lastRow;

  const stop = useCallback(() => {
    run.current += 1;
    pos.current = null;
    until.current = null;
    setAt(null);
    setSleep(null);
    void Speech.stop();
  }, []);

  const say = useCallback((from: Spoken) => {
    if (!book) return;
    const mine = ++run.current;
    void Speech.stop();
    let { row, sent } = from;
    let list = sentences(book.all[book.shown[row] ?? -1] ?? "");
    const step = () => {
      if (mine !== run.current) return;
      while (sent >= list.length) {
        row += 1;
        sent = 0;
        if (row >= book.shown.length) { stop(); return; }
        list = sentences(book.all[book.shown[row]!]!);
      }
      if (until.current && (Date.now() > until.current.at || row > until.current.row)) { stop(); return; }
      pos.current = { row, sent };
      setAt(pos.current);
      const text = list[sent]!.trim();
      if (!/[\p{L}\p{N}]/u.test(text)) { sent += 1; step(); return; }
      Speech.speak(text, {
        language: voiceLang(book.all[book.shown[row]!]!, bookLang), rate: speed.current,
        onDone: () => { sent += 1; step(); },
        onError: () => { if (mine === run.current) { setFailed(true); stop(); } },
      });
    };
    setFailed(false);
    postToHost("playing");                     // звук играет в одном месте: программа приглушит радио
    // Веб-голос отменяет прошлую фразу не сразу: иначе он съел бы первую новую.
    setTimeout(step, 60);
  }, [book, bookLang, stop]);

  // Сменили темп — повторяем текущее предложение уже с новым.
  useEffect(() => {
    if (speed.current === rate) return;
    speed.current = rate;
    if (pos.current) say(pos.current);
  }, [rate, say]);

  const setTimer = useCallback((v: Sleep) => {
    setSleep(v);
    until.current = v === null ? null
      : v === "end" ? { at: Infinity, row: last.current(pos.current?.row ?? 0) } : { at: Date.now() + v * 60_000, row: Infinity };
  }, []);

  useEffect(() => onHostMessage((m) => { if (m.type === "pause" && pos.current) stop(); }), [stop]);
  useEffect(() => stop, [stop]);
  return { at, sleep, failed, say, stop, setTimer };
}

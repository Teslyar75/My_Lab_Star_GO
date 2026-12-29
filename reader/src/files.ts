/** Тексты книг: файл в памяти телефона, в браузере — IndexedDB. AsyncStorage для книг мал. */
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

const web = Platform.OS === "web";
const dir = () => `${FileSystem.documentDirectory}books/`;

function idb<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("star-reader", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("books");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("books", mode);
      const req = act(tx.objectStore("books"));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });
}

export async function saveBook(id: string, text: string): Promise<void> {
  if (web) {
    await idb("readwrite", (s) => s.put(text, id));
    return;
  }
  await FileSystem.makeDirectoryAsync(dir(), { intermediates: true }).catch(() => undefined);
  await FileSystem.writeAsStringAsync(`${dir()}${id}.txt`, text);
}
export async function loadBook(id: string): Promise<string> {
  return web ? ((await idb<string | undefined>("readonly", (s) => s.get(id))) ?? "") : FileSystem.readAsStringAsync(`${dir()}${id}.txt`);
}
export async function dropBook(id: string): Promise<void> {
  if (web) await idb("readwrite", (s) => s.delete(id));
  else await FileSystem.deleteAsync(`${dir()}${id}.txt`, { idempotent: true });
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0, have = 0, at = 0;
  for (let i = 0; i < clean.length; i++) {
    bits = (bits << 6) | B64.indexOf(clean[i]!);
    if ((have += 6) >= 8) out[at++] = (bits >> (have -= 8)) & 255;
  }
  return out;
}

export type Picked = { name: string; bytes: () => Promise<Uint8Array>; file?: Blob };
/** Файл с устройства; null — передумали. */
export async function pickFile(): Promise<Picked | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
  const a = res.canceled ? null : res.assets[0];
  if (!a) return null;
  const file = (a as { file?: Blob }).file;
  return {
    name: a.name,
    file,
    bytes: async () =>
      file ? new Uint8Array(await file.arrayBuffer()) : fromBase64(await FileSystem.readAsStringAsync(a.uri, { encoding: "base64" })),
  };
}

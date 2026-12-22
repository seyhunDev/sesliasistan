// Sayfalar telefondaki kopyayla açılır (Seyhun 2026-12-09: "son verileri cihazda tutalım, ne değişirse onu güncelleyelim"):
// fastGet, getDoc/getDocs yerine ekranda gösterilecek okumalarda kullanılır. Sunucu 300 ms içinde cevap verirse o, vermezse
// telefondaki kopya (Firestore önbelleği) hemen döner; sunucu cevabı arkadan gelip önbelleğe yazılır. Kopyadan farklıysa
// "sa-fresh" olayı çıkar: açık sayfa (FreshPage) yeniden okur, üstte ince çizgi (SyncLine) görünür.
// Yazmadan önce yapılan okumalarda (silme, sayaç, tekrar kontrolü) kullanılmaz: orada sunucu doğrusu gerekir.
import { getDoc, getDocs } from "firebase/firestore";
import { readCache } from "./fastRead";
import { slim } from "@/lib/warmStart";

const QUICK = 300;
const isQuery = (ref) => ref?.type === "query" || ref?.type === "collection";
const has = (s) => !!s && (s.docs ? s.docs.length > 0 : s.exists());
const sig = (s) => (s?.docs ? slim(s.docs.map((d) => [d.id, d.data()])) : s ? slim([s.exists(), s.data() ?? null]) : "");

// Kopyadan gelen sonuç modüllerin kendi hafızasına yazılmamalı (yeniden okununca tazesi gelsin)
export const fromCopy = (s) => !!s?.metadata?.fromCache;

function fresh() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("sa-fresh"));
}

export async function fastGet(ref) {
  const server = isQuery(ref) ? getDocs(ref) : getDoc(ref);
  const copy = typeof window === "undefined" ? null : await readCache(ref);
  if (!has(copy)) return server;
  const quick = await Promise.race([server.catch(() => null), new Promise((r) => setTimeout(r, QUICK, null))]);
  if (quick) return quick;
  server.then((s) => sig(s) !== sig(copy) && fresh()).catch(() => {});
  return copy;
}

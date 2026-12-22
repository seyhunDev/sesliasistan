// Yarışta sporcu eşleme adla (Seyhun kuralı: yelken numarası değil ad). Büyük/küçük harf, Türkçe harf ve sıra fark etmez.
// İki ad aynı kişi: sözcükler aynı ya da en az iki sözcüklü kısa ad uzunun içinde (listede ikinci ad yazılı olabilir).
import { plainTr } from "./club.js";

export const adWords = (n) => [...new Set(plainTr(n || "").split(" ").filter((w) => w.length > 1))];
export function sameAd(a, b) {
  const [x, y] = a.length <= b.length ? [a, b] : [b, a];
  return x.length > 0 && (x.length >= 2 || y.length === 1) && x.every((w) => y.includes(w));
}
// Listeden satır: önce ad, tutmazsa yelken numarası (rakamları)
export function rowOf(rows, name, sail) {
  const nw = adWords(name);
  const byName = nw.length ? rows.find((r) => r?.name && sameAd(adWords(r.name), nw)) : null;
  if (byName) return byName;
  const d = String(sail || "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return d ? rows.find((r) => String(r?.sail || "").replace(/\D/g, "").replace(/^0+(?=\d)/, "") === d) || null : null;
}

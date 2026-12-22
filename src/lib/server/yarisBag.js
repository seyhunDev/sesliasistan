// Yarış ↔ sporcu bağı (Seyhun 2026-12-07 "numaraları değil ismi önemli … eklendi ise sporcuda bir kod … sürekli tarama yapılmaz"):
// yarışın kayıt listesi (raceLive/{id}/entries/list rows) değişince bir kez çalışır. Listedeki adlar kulübün sporcularıyla (studentName)
// ad anahtarıyla (lib/havuz nameKey: harf sırası ve büyük/küçük harf fark etmez) eşlenir; eşleşenler races/{id}.listeIds olur.
// Elle kayıt (athleteIds: izin yazısı, yolculuk) ayrı kalır, buna hiç dokunulmaz. Liste silinir/değişirse listeIds yeniden yazılır.
// Okuyan: /api/my-races (Yarışlarım, sporcu ana sayfası "Canlı · İzle").
import { nameKey } from "../havuz.js";
import { cleanEntries } from "../roundSay.js";

export const listeKeys = (rows) => new Set(cleanEntries(rows).map((r) => nameKey(r.name)).filter((k) => k.length >= 3));
export const listeIdsOf = (rows, athletes) => {
  const keys = listeKeys(rows);
  return athletes.filter((a) => keys.has(nameKey(a.studentName || a.name))).map((a) => a.id).sort();
};

export async function yarisBagla(db, org, raceId) {
  if (!org || !raceId) return null;
  const o = db.collection("orgs").doc(org);
  const race = o.collection("races").doc(raceId);
  const [r, e, a] = await Promise.all([race.get(), o.collection("raceLive").doc(raceId).collection("entries").doc("list").get(), o.collection("athletes").get()]);
  if (!r.exists) return null;
  const ids = listeIdsOf(e.exists ? e.data().rows : [], a.docs.map((d) => ({ id: d.id, ...d.data() })));
  const old = Array.isArray(r.data().listeIds) ? [...r.data().listeIds].sort() : [];
  if (old.join() !== ids.join()) await race.update({ listeIds: ids });
  return ids.length;
}

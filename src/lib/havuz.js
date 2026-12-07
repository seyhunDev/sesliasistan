// Ortak sporcu havuzu (Seyhun 2026-12-07, örnek VhHRMZDj1XQdzAsC8bnFGf "Yap"): yüklenen her grup, kayıt ve sonuç listesindeki sporcular
// (ad, kulüp, yelken no, sınıf) üst düzey sporcuHavuz/{anahtar} belgesine girer. Aynı ad + aynı kulüp bir kez (anahtar). Kulübü resmi listede
// bulunamayan kayıt clubId "" ile durur, kimseye görünmez. Antrenörün elle eklediği sporcu da girer; by { antrenör uid: sporcu kimliği }
// hangi antrenörlerin eklediğini tutar. Antrenör listesinden silince yalnız bağ kalkar, havuzdan silinmez.
// Okuma ve yazma yalnız sunucudan (/api/havuz, /api/sporcu-ekle); istemci kuralı yok (firestore.rules kapalı). Saf modül.
import { clubKey, plainTr } from "@/lib/club";

export const HAVUZ = "sporcuHavuz";
const S = (v, n = 80) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// Ad anahtarı: harf sırası ve büyük/küçük harf fark etmez ("ARSLAN DENİZ" = "Deniz Arslan")
export const nameKey = (name) => plainTr(name).split(" ").filter(Boolean).sort().join("-").slice(0, 80);
export const havuzKey = (name, clubId) => {
  const n = nameKey(name);
  return n ? `${n}~${clubId || "x"}`.replace(/[^a-z0-9~-]/g, "").slice(0, 140) : "";
};

// Listedeki kulüp yazısı → resmi kulüp kimliği ("DİKİLİ YELKEN VE KANO SK" → dikili-yelken); bulunamazsa ""
export function clubMatch(text, clubs = []) {
  const t = S(text);
  const k = clubKey(t);
  const p = plainTr(t);
  if (!t) return "";
  for (const c of clubs) {
    if (k && (clubKey(c.name) === k || clubKey(c.tyfName) === k)) return c.id;
    if (c.short && plainTr(c.short) === p) return c.id;
  }
  return "";
}

// "DENİZ ARSLAN" → "Deniz Arslan"
export const titleTr = (s) =>
  S(s)
    .toLocaleLowerCase("tr-TR")
    .replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("tr-TR"));

// Listeden gelen satır → havuz kaydı (adı olmayan atılır)
export function poolRow(r, clubs) {
  const name = titleTr(r?.name);
  if (!name || nameKey(name).length < 3) return null;
  const clubText = S(r?.club, 80);
  const clubId = S(r?.clubId, 60) || clubMatch(clubText, clubs);
  const out = { name, nameKey: nameKey(name), clubId, clubText, sail: S(r?.sail, 12).replace(/[^\w ]/g, ""), cls: S(r?.cls, 30) };
  const sex = r?.sex === "K" || r?.sex === "E" ? r.sex : "";
  if (sex) out.sex = sex;
  const born = (String(r?.born ?? "").match(/\b(19|20)\d\d\b/) || [""])[0];
  if (born) out.born = born;
  return { key: havuzKey(name, clubId), row: out };
}

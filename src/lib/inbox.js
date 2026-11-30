// Bildirim kutusu: gönderilen her bildirim kişinin profiline (users/{uid}.inbox) de yazılır. Ana sayfadaki "Bildirimler"
// kartı bu listeyi gösterir; uygulama simgesindeki sayı bu listedeki okunmamışların sayısıdır (ikisi hep aynı).
// Ana sayfa görülünce inboxSeen yazılır: hepsi okundu, sayı sıfırlanır. Saf: sunucu, zamanlayıcı ve uygulama aynısını kullanır.
//   kayıt: { id, tag, title, body, url, at }  — aynı etiketli (aynı kayıt/sohbet) yeni bildirim öncekinin yerine geçer
import { showInbox } from "./notifyRules.js";

export const INBOX_MAX = 30;
export const READ_KEEP = 3 * 864e5; // okunmuş bildirim 3 gün kalır (Seyhun 2026-11-29 "listeyi doldurmasın")

const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

// payload.exp (ISO, isteğe bağlı): bu andan sonra listeden kendiliğinden düşer (ör. plan hatırlatması planın saatinde)
export function inboxAdd(list, payload, now = new Date().toISOString(), seen = "") {
  const tag = clip(payload?.tag, 120);
  const exp = typeof payload?.exp === "string" && payload.exp ? payload.exp : "";
  const item = { id: `${tag || "n"}-${Date.parse(now) || 0}`, tag, title: clip(payload?.title, 120), body: clip(payload?.body, 400), url: clip(payload?.url, 300) || "/", at: now, ...(exp ? { exp } : {}) };
  const rest = inboxPrune(list, { seen, now }).filter((x) => !tag || x.tag !== tag);
  return [item, ...rest].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, INBOX_MAX);
}

// Listede kalmaya gerek olmayanlar kendiliğinden düşer (Seyhun 2026-11-29: "gereksiz olanlar listeyi doldurmasın"):
//   süresi geçen (exp: plan hatırlatması planın saatinde), geçmiş günün özeti (sabah/akşam/haftalık), eski "Yoklama alınmadı"
//   bildirimleri (artık ekranda bir kez uyarı), okunmuş ve 3 günden eski olanlar. Ekran, simgedeki sayı ve sunucu aynısını kullanır.
const dayOf = (iso, tz = "Europe/Istanbul") => new Date(iso).toLocaleDateString("sv-SE", { timeZone: tz });
export function inboxPrune(list, { seen = "", now = new Date().toISOString() } = {}) {
  const today = dayOf(now);
  const t = Date.parse(now);
  return (Array.isArray(list) ? list : []).filter((x) => {
    if (!x) return false;
    if (x.exp && String(x.exp) <= String(now)) return false;
    const tag = String(x.tag || "");
    if (/^att-remind-/.test(tag)) return false;
    const day = tag.match(/^(?:summary|evening|weekly)-(\d{4}-\d{2}-\d{2})/)?.[1];
    if (day && day < today) return false;
    if (!isUnread(x, seen) && t - Date.parse(x.at || 0) > READ_KEEP) return false;
    return true;
  });
}

// Listeden çıkarma (pencerede kaydırıp "Sil" ya da "Tümünü temizle"): ids yoksa hepsi
export const inboxDrop = (list, ids) => (ids ? (Array.isArray(list) ? list : []).filter((x) => x && !ids.includes(x.id)) : []);

// Dokununca gidilecek yer. Eski kayıtlarda adres "/" olabilir: günün/akşamın özeti ve rüzgâr uyarısı Planlar'a,
// haftalık özet Takvim'e, doğum günü Doğum günleri'ne gider. Hâlâ yer yoksa "" (pencerede tam metin açılır).
export function inboxLink(x) {
  const url = String(x?.url || "");
  if (url.startsWith("/?bildirim")) return ""; // gidecek sayfası yok (ör. veliye aidat hatırlatması): tam metni açılır
  if (url && url !== "/") return url;
  const tag = String(x?.tag || "");
  if (/^(summary|evening|wind)-/.test(tag)) return "/plans";
  if (/^weekly-/.test(tag)) return "/calendar";
  if (/^birthday-/.test(tag)) return "/birthdays";
  return "";
}

// Asistan: "bildirimleri temizle", "bildirimleri sil", "zildeki bildirimleri kaldır"
export function inboxClearAsk(s) {
  const t = String(s || "").toLocaleLowerCase("tr-TR").replace(/[.,!?]+/g, " ").replace(/\s+/g, " ").trim();
  return t.split(" ").length <= 7 && /bildirim\p{L}*/u.test(t) && /(temizle|sil|kaldır|boşalt)\p{L}*/u.test(t) && !/ m[iıuü](\s|$)|bildirim(ini|i) (aç|kapat)/u.test(t);
}

// Okunmamış: zil açıldığından (seen) sonra geldi ve kendisi başka yoldan görülmedi (read: sohbeti ya da kaydı açınca)
export const isUnread = (x, seen) => !!x?.at && !x.read && (!seen || String(x.at) > String(seen));

// Bildirimin işi başka yoldan açıldı mı: aynı sohbet/kayıt etiketi, etiketin sonundaki kayıt kimliği (plan-ID, done-task-ID,
// pay-ID…) ya da bildirimin gittiği sayfa (here: yol + sorgu). Seyhun: "mesajı Mesajlar'dan okudum, zildeki bildirim kaldı".
export function inboxMatch(x, { tag, id, here } = {}) {
  const t = String(x?.tag || "");
  if (tag && t === tag) return true;
  if (id && t.endsWith(`-${id}`)) return true;
  if (here) {
    const link = inboxLink(x);
    if (link && link !== "/" && link === here) return true;
  }
  return false;
}

// Eşleşen okunmamış bildirimleri görüldü işaretler. Değişen yoksa aynı listeyi döndürür (yazma gerekmez).
export function inboxSeeOne(list, match, seen, now = new Date().toISOString()) {
  const arr = Array.isArray(list) ? list : [];
  let hit = false;
  const out = arr.map((x) => {
    if (!isUnread(x, seen) || !inboxMatch(x, match)) return x;
    hit = true;
    return { ...x, read: now };
  });
  return hit ? out : list;
}
export const inboxUnread = (list, seen, now) => inboxPrune(list, { seen, ...(now ? { now } : {}) }).filter((x) => isUnread(x, seen));
export const inboxBadge = (list, seen, now) => Math.min(inboxUnread(list, seen, now).length, 99);

// Firestore yönetici SDK'sıyla: kutuya ekler (okuma + yazma tek işlemde, aynı anda gelen iki bildirim birbirini silmez),
// simgede gösterilecek sayıyı döndürür. Hata olursa bildirim yine gider (sayı gönderilmez).
export async function recordInbox(db, uid, payload) {
  try {
    const ref = db.collection("users").doc(uid);
    return await db.runTransaction(async (t) => {
      const u = (await t.get(ref)).data() || {};
      const inbox = inboxAdd(u.inbox, payload, undefined, u.inboxSeen);
      t.update(ref, { inbox });
      return inboxBadge(inbox.filter((x) => showInbox(u, x)), u.inboxSeen); // sporcu tarafı: zilde görünenler (lib/notifyRules)
    });
  } catch (e) {
    console.error("[inbox]", uid, e?.message);
    return undefined;
  }
}

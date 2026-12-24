// Parkur kur (Seyhun 2026-12-22, plan https://claude.ai/artifact/95pKHRRzpgBVxD1kQdwt4P): her şamandıranın koordinatı var.
// Hakem botu yerini belirleyince şamandıralar botun hemen önünde toplu durur; rüzgâr yönü ve şiddeti girilince her birinin HEDEF
// koordinatı hesaplanır (lib/bilgi buildCourse ile aynı şekil), "Yerleştir" ile gerçekçi hızla yerlerine giderler. Her şamandıra
// seçilip elle bir yere gönderilir, durdurulur; hepsi birden durdurulur. Şimdilik hareket ekranda (hesap); ileride şamandıranın
// GPS'i aynı alanları kullanır (gerçek konum cihazdan gelir, komut cihaza gider).
// Kayıt orgs/{org}/bilgi/kur (yalnız komutta yazılır; konum zamandan hesaplanır, saniye saniye yazım yok):
//   bot: { lat, lon, hdg }  hakem botu (start hattının sancak ucu) ve burnunun yönü (yoksa rüzgâr yönü)
//   wind: { deg, kn }       rüzgârın geldiği yön (gerçek kuzey) ve şiddeti
//   type, line, orsa        parkur şekli, start hattı boyu, orsa boyu (orsa null: şiddetten)
//   spd                     şamandıra hızı (knot)
//   sam: { pin|m1|m2|… → { bot: true } | { from, to?, t0?, back? } }
//     bot: botun önünde bekliyor · from: son durduğu yer · to + t0: from'dan to'ya spd ile gidiyor · back: bota dönüyor
import { bearing, dest, dist } from "./raceCourse.js";
import { PK_NAMES, PK_TYPES, buildCourse, markKeys } from "./bilgi.js";

export const KUR_HIZ = [2, 4, 6]; // knot: botla çekilen / motorlu şamandıra için gerçekçi hızlar
export const KUR_HIZ_DEF = 4;
export const NEAR_M = 15; // hedefe bu kadar yakınsa yerinde
export const AHEAD_M = 25; // botun önünde bekleme yeri
const KN_MS = 1852 / 3600;
// Şiddete göre orsa boyu (Seyhun'a önerildi: hafifte kısa, sertte uzun); elle verilirse o
export const orsaFor = (kn) => (kn == null ? 900 : kn < 6 ? 500 : kn <= 12 ? 800 : 1000);
export const orsaOf = (k) => k.orsa || orsaFor(k.wind?.kn);
// Kolay kurulum (Seyhun 2026-12-24, örnek HgcybKsRmo26PECG3woVVa): hazır şekil; "Sadece start + orsa" yalnız pin ve 1.
// reach: trapezde 1'den 2'ye uzaklık (yoksa orsanın %60'ı), gate: alt kapı genişliği (yoksa 40 m; ikisi de buildCourse'la aynı)
export const reachOf = (k) => k.reach || Math.round(orsaOf(k) * 0.6);
export const gateOf = (k) => k.gate || 40;
// Kolay kurulumun adımları (features/parkur/KurAkis): tail = sonda şamandıralar adımı (antrenman parkuru)
export const akisSteps = (type, tail = false) => ["tip", "bot", "wind", "line", "orsa", ...(type === "trapez" ? ["reach"] : type === "ust" ? ["gate"] : []), ...(tail ? ["son"] : [])];
export const kurTypeName = (type) => PK_TYPES.find(([k]) => k === type)?.[1] || type;

const okPt = (p) => (p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && Math.abs(+p.lat) <= 90 && Math.abs(+p.lon) <= 180 ? { lat: +(+p.lat).toFixed(6), lon: +(+p.lon).toFixed(6) } : null);
const num = (v, lo, hi) => (v === null || v === undefined || v === "" || !Number.isFinite(+v) ? null : Math.min(hi, Math.max(lo, +v)));
const deg = (v) => (v == null || !Number.isFinite(+v) ? null : ((Math.round(+v) % 360) + 360) % 360);

function cleanSam(s) {
  if (!s || typeof s !== "object" || s.bot) return { bot: true };
  const from = okPt(s.from);
  if (!from) return { bot: true };
  const to = okPt(s.to);
  const t0 = Number.isFinite(+s.t0) ? +s.t0 : null;
  return to && t0 ? { from, to, t0, ...(s.back ? { back: true } : {}) } : { from };
}

export function cleanKur(d) {
  const o = d && typeof d === "object" ? d : {};
  const bot = okPt(o.bot);
  const w = deg(o.wind?.deg);
  const type = PK_TYPES.some(([k]) => k === o.type) ? o.type : "trapez";
  const sam = {};
  for (const k of markKeys(type)) sam[k] = cleanSam(o.sam?.[k]);
  return {
    bot: bot ? { ...bot, hdg: deg(o.bot.hdg) } : null,
    wind: w == null ? null : { deg: w, kn: num(o.wind.kn, 0, 60) },
    type,
    line: num(o.line, 20, 1000) ?? 120,
    orsa: num(o.orsa, 100, 5000),
    reach: num(o.reach, 50, 3000),
    gate: num(o.gate, 10, 200),
    spd: KUR_HIZ.includes(+o.spd) ? +o.spd : KUR_HIZ_DEF,
    sam,
  };
}

// Kayda giden biçim (cleanKur'un tersi; boş alanlar yazılmaz)
export function kurDoc(k) {
  return {
    bot: k.bot ? { lat: k.bot.lat, lon: k.bot.lon, hdg: k.bot.hdg ?? null } : null,
    wind: k.wind ? { deg: k.wind.deg, kn: k.wind.kn ?? null } : null,
    type: k.type,
    line: k.line,
    orsa: k.orsa ?? null,
    reach: k.reach ?? null,
    gate: k.gate ?? null,
    spd: k.spd,
    sam: k.sam,
  };
}

export const kurKeys = (k) => markKeys(k.type);
export const kurName = (key) => PK_NAMES[key] || key;

// Hedef koordinatlar (rüzgâr ve bot varsa): { pin, m1, … → { lat, lon } }
export function targets(k) {
  if (!k.bot || !k.wind) return {};
  const c = buildCourse({ type: k.type, wind: k.wind.deg, komite: k.bot, line: k.line, orsa: orsaOf(k), reach: k.reach, gate: k.gate });
  return Object.fromEntries(c.pts.filter((p) => p.kind !== "komite").map((p) => [p.k, { lat: p.lat, lon: p.lon }]));
}

// Botun önü: burnun yönünde; burun bilinmiyorsa rüzgâra (parkurun kurulacağı yön), o da yoksa kuzey
export const aheadOf = (k) => (k.bot ? dest(k.bot, k.bot.hdg ?? k.wind?.deg ?? 0, AHEAD_M) : null);

// t anında şamandıra: { pos, st: "botta" | "yolda" | "yerinde" | "durdu" | "bos", left (m), eta (sn), off (hedefe m) }
export function samAt(k, key, t, T = targets(k)) {
  const s = k.sam[key] || { bot: true };
  const tg = T[key] || null;
  const off = (p) => (tg && p ? Math.round(dist(p, tg)) : null);
  if (s.bot) {
    const p = aheadOf(k);
    return { pos: p, st: p ? "botta" : "bos", left: 0, eta: 0, off: off(p) };
  }
  if (s.to && s.t0) {
    const d = dist(s.from, s.to);
    const gone = Math.max(0, ((t - s.t0) / 1000) * k.spd * KN_MS);
    if (gone < d) {
      const p = dest(s.from, bearing(s.from, s.to), gone);
      const pos = { lat: p.lat, lon: p.lon };
      return { pos, st: "yolda", left: Math.round(d - gone), eta: Math.ceil((d - gone) / (k.spd * KN_MS)), off: off(pos), to: s.to, back: !!s.back };
    }
    if (s.back) return samAt({ ...k, sam: { ...k.sam, [key]: { bot: true } } }, key, t, T);
    return { pos: s.to, st: tg && dist(s.to, tg) <= NEAR_M ? "yerinde" : "durdu", left: 0, eta: 0, off: off(s.to) };
  }
  return { pos: s.from, st: tg && dist(s.from, tg) <= NEAR_M ? "yerinde" : "durdu", left: 0, eta: 0, off: off(s.from) };
}

export const allAt = (k, t) => {
  const T = targets(k);
  return Object.fromEntries(kurKeys(k).map((key) => [key, samAt(k, key, t, T)]));
};
export const moving = (k, t) => kurKeys(k).some((key) => samAt(k, key, t).st === "yolda");

// Komutlar: yeni sam döner (k değişmez). t: şimdiki zaman (ms)
const go = (from, to, t, back = false) => (dist(from, to) < 1 ? { from: to } : { from, to, t0: t, ...(back ? { back: true } : {}) });
export function samCmd(k, key, op, t, p = null) {
  const T = targets(k);
  const a = samAt(k, key, t, T);
  const sam = { ...k.sam };
  if (!a.pos) return sam;
  const here = { lat: +a.pos.lat.toFixed(6), lon: +a.pos.lon.toFixed(6) };
  if (op === "durdur") sam[key] = a.st === "botta" ? { bot: true } : { from: here };
  else if (op === "hedef" && T[key]) sam[key] = go(here, T[key], t);
  else if (op === "git" && okPt(p)) sam[key] = go(here, okPt(p), t);
  else if (op === "bota") sam[key] = a.st === "botta" ? { bot: true } : go(here, aheadOf(k), t, true);
  return sam;
}
// Hepsi: yerleştir (yerinde olmayanlar hedefe), durdur (yoldakiler olduğu yerde), bota (hepsi geri)
export function allCmd(k, op, t) {
  let sam = { ...k.sam };
  for (const key of kurKeys(k)) {
    const st = samAt(k, key, t).st;
    if (op === "yerlestir" && st !== "yerinde") sam = { ...sam, [key]: samCmd({ ...k, sam }, key, "hedef", t)[key] };
    if (op === "durdur" && st === "yolda") sam = { ...sam, [key]: samCmd({ ...k, sam }, key, "durdur", t)[key] };
    if (op === "bota") sam = { ...sam, [key]: samCmd({ ...k, sam }, key, "bota", t)[key] };
  }
  return sam;
}

// Hız değişince yoldakiler bulundukları yerden aynı hedefe yeni hızla devam eder
export function withSpeed(k, spd, t) {
  const sam = { ...k.sam };
  for (const key of kurKeys(k)) {
    const a = samAt(k, key, t);
    if (a.st === "yolda") sam[key] = { from: { lat: +a.pos.lat.toFixed(6), lon: +a.pos.lon.toFixed(6) }, to: a.to, t0: t, ...(a.back ? { back: true } : {}) };
  }
  return { ...k, spd, sam };
}

// Süre yazısı: 95 → "1:35"
export const etaText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export const mText = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${m} m`);

// Sesle (isler/bilgi.js, elle yapılanın aynısı): "parkur kur" (sayfayı aç), "şamandıraları yerleştir", "şamandıraları durdur",
// "şamandıraları bota al", "1 numaralı şamandırayı durdur / hedefine gönder", "şamandıra rüzgârı 320 12 knot"
// Söylenen numara → şamandıra (şekle göre: trapezde 3 alt kapı, iniş çıkışta 4 alt kapı, üçgende 2 kanat)
export function keyOf(k, n) {
  if (n === "pin") return "pin";
  const by = { start: { 1: "m1" }, trapez: { 1: "m1", 2: "m2", 3: "g1" }, ust: { 1: "m1", 4: "g1" }, ucgen: { 1: "m1", 2: "m2u", 3: "m3" } }[k.type] || {};
  return by[n] || "";
}
export function kurCommand(s) {
  const t = String(s || "").toLocaleLowerCase("tr").replace(/[.!]+$/, "").replace(/\s+/g, " ").trim();
  if (/^(?:parkur(?:u)? kur(?:ma)?(?: sayfasını)?(?: aç)?|parkur kurmayı aç)$/.test(t)) return { op: "open" };
  if (/^(?:bütün |tüm )?şamandıraları (?:yerleştir|yerlerine gönder|yerine gönder|gönder)$/.test(t)) return { op: "all", cmd: "yerlestir" };
  if (/^(?:bütün |tüm )?şamandıraları (?:durdur|beklet)$/.test(t)) return { op: "all", cmd: "durdur" };
  if (/^(?:bütün |tüm )?şamandıraları (?:bota (?:al|getir|döndür)|geri (?:al|getir|topla)|topla)$/.test(t)) return { op: "all", cmd: "bota" };
  const o = /^(pin|\d)(?: numaralı| nolu| numara)? şamandıra(?:yı)? (durdur|hedefine gönder|yerine gönder|bota (?:al|döndür))$/.exec(t);
  if (o) return { op: "one", n: o[1], cmd: o[2] === "durdur" ? "durdur" : o[2].startsWith("bota") ? "bota" : "hedef" };
  // "şamandıra orsası 800 metre", "şamandıra start hattı 120 metre", "şamandıra parkuru trapez / sadece start ve orsa / iniş çıkış"
  const ol = /^şamandıra (orsa(?:sı|yı)?|start hattı(?:nı)?) (\d{2,4}) ?(?:m|metre)?(?: yap| olsun)?$/.exec(t);
  if (ol) return ol[1].startsWith("orsa") ? { op: "set", patch: { orsa: Math.min(5000, Math.max(100, +ol[2])) } } : { op: "set", patch: { line: Math.min(1000, Math.max(20, +ol[2])) } };
  const sh = /^şamandıra parkuru(?:nu)? (sadece start (?:ve|\+) orsa|start ve orsa|trapez|iniş çıkış|üçgen)(?: yap| olsun)?$/.exec(t);
  if (sh) return { op: "set", patch: { type: sh[1].includes("orsa") ? "start" : sh[1] === "trapez" ? "trapez" : sh[1] === "üçgen" ? "ucgen" : "ust" } };
  const w = /^şamandıra(?:ların)? rüzg[aâ]r(?:ı)? (\d{1,3})(?: derece)?(?:[, ]+(\d{1,2}(?:[.,]\d)?) ?(?:knot|kn|not))?$/.exec(t);
  if (w && +w[1] <= 360) return { op: "wind", deg: +w[1] % 360, kn: w[2] ? +w[2].replace(",", ".") : null };
  return null;
}

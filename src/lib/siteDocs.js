// Yarış sitesindeki belgeler (Seyhun 2026-11-03 "siteye yüklendiğinde hemen alıp kullanmamız gerekiyor"): TYF Yelken Ligi
// İlan Tahtası (yelkenligi.tyf.org.tr/home/noticeboard) sezon › ayak › sınıf sekmelerinde PDF listesi (Yüklenme Zamanı + Dosya Adı).
// Aynı ad birden çok kez yüklenir (PROTESTO.pdf), bu yüzden belgenin anahtarı ad + yükleme zamanıdır.
// Türü adından anlaşılır: renk listesi o günün grupları, sporcu listesi katılımcılar, altın/gümüş/bronz listesi final filoları,
// sonuç (geçici/kesin) sonuç listesi, ek talimat (V2, V3…) en yenisi geçerli, gerisi Belgeler'de PDF olarak durur.
// Saf fonksiyonlar (test: scripts/asistan-test/yerel/yaris.mjs "Yarış sitesi belgeleri").
import { cleanAgenda, programPatch } from "./raceProgram.js";

const plain = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" })[c])
    .replace(/\.pdf$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Türler: kind, ekranda görünen ad. Sıra önemli: ilk eşleşen kazanır ("EK TALİMAT" talimattan, "GEÇİCİ SONUÇ" sonuçtan önce)
export const KINDS = [
  ["groups", "Renk listesi", /\brenk\b|\bgrup listesi\b|\b(mavi|sari|kirmizi|yesil|pembe|turuncu|mor) (grup |sporcu )?liste/],
  ["results", "Sonuçlar", /\bsonuc|\bresults?\b|\bsiralama/],
  ["fleets", "Final grupları", /\baltin\b.*\b(gumus|bronz|liste|lst)\b|\bgumus\b.*\bbronz\b|\bfinal (filo|grup)/],
  ["entries", "Sporcu listesi", /\bsporcu listesi?\b|\bkatilim(ci)? listesi?\b|\bkayit listesi\b|\bentry list\b|\bentries\b/],
  // "EK YARIŞ KURALI NO3" de ek talimat (Seyhun 2026-11-09: toplantı ve ilk start saati onunla değişti, "Belge" sayılıp okunmuyordu)
  ["amend", "Ek talimat", /\bek (yaris )?(talimat|kural)|\bdegisiklik\b|\bamendment\b/],
  ["notice", "Yarış talimatı", /\btalimat|\bilani?\b|\bsailing instructions\b|\bnotice of race\b/],
  ["program", "Program", /\bprogram\b|\bschedule\b/],
];
// src: "results" (sitenin Sonuçlar sayfası): adında tür yoksa ("RS Feva 4 YARIS.pdf") sonuç sayılır; ödül formu değil
export function docKind(name, src = "") {
  const p = plain(name);
  const k = KINDS.find(([, , re]) => re.test(p));
  if (k) return k[0];
  return src === "results" && !/\bodul\b/.test(p) ? "results" : "other";
}
// Tek renkli liste ("8.10.2025 MAVİ SPORCU LİSTESİ"): satırlarda grup yoksa adındaki renk
const COLOR_WORDS = [["mavi", "Mavi"], ["sari", "Sarı"], ["kirmizi", "Kırmızı"], ["yesil", "Yeşil"], ["pembe", "Pembe"], ["turuncu", "Turuncu"], ["mor", "Mor"], ["altin", "Altın"], ["gumus", "Gümüş"], ["bronz", "Bronz"]];
export function colorOf(name) {
  const w = plain(name).split(" ");
  const hit = COLOR_WORDS.filter(([k]) => w.includes(k));
  return hit.length === 1 ? hit[0][1] : "";
}
export const kindLabel = (k) => KINDS.find(([x]) => x === k)?.[1] || "Belge";

// Sonuç listesinin durumu: geçici / kesin (adında yoksa "")
export function resultState(name) {
  const p = plain(name);
  return /\bkesin\b|\bfinal results\b|\bofficial\b/.test(p) ? "kesin" : /\bgecici\b|\bprovisional\b/.test(p) ? "gecici" : "";
}

// Ek talimat sürümü: "EK TALİMAT_V3" → 3, yoksa 1
export function version(name) {
  const p = plain(name);
  const m = p.match(/\bv ?(\d{1,3})\b/) || p.match(/\btalimati? (\d{1,3})$/);
  return m ? +m[1] : 1;
}

// Liste belgesinin geçtiği gün (Seyhun 2026-11-07 "gruplar açıklandı ama göremiyorum"): adında tarih varsa o gün; yoksa yarış
// başlamadan gelen liste ilk yarış günü, yarış günlerinde öğleden sonra (15:00, sitenin saati) gelen liste ertesi gün
export function listDay(name, at = "", start = "") {
  const d = dayOf(name, at);
  if (d) return d;
  const day = String(at || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(start) && day < start) return start;
  if (+String(at).slice(11, 13) < 15) return day;
  return new Date(Date.parse(`${day}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
}

// Liste belgesinin grupları: { day, list: [[yelken, grup]] } ya da null. Renk/final listesinde satırın grubu ya da adındaki renk;
// sporcu listesinde yalnız satırların yarısından çoğunda grup varsa (grup sütunu ya da grup başlıkları)
export function listGroups(rows, d, start = "") {
  const color = d.kind === "entries" ? "" : colorOf(d.name);
  const list = (rows || []).map((r) => [r.sail, r.grp || color]).filter(([s, g]) => s && g);
  if (!list.length || (d.kind === "entries" && list.length < rows.length / 2)) return null;
  const day = listDay(d.name, d.at, start);
  return day ? { day, list } : null;
}

// Adın içindeki gün ("RENK LİSTESİ-04.11.2026", "04-11-2026", "4.11") → "2026-11-04". Yıl yoksa yüklenme gününün yılı.
export function dayOf(name, uploaded = "") {
  const s = String(name || "");
  const y0 = String(uploaded).slice(0, 4) || String(new Date().getFullYear());
  const m = s.match(/(\d{1,2})[.\-_/](\d{1,2})(?:[.\-_/](\d{2,4}))?/);
  if (!m) return "";
  const d = +m[1];
  const mo = +m[2];
  let y = m[3] ? +m[3] : +y0;
  if (y < 100) y += 2000;
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return "";
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Yüklenme zamanı ("03.11.2026 14:05", "2026-11-03 14:05:10") → "2026-11-03T14:05" (Türkiye saati, olduğu gibi)
export function uploadedAt(raw) {
  const s = String(raw || "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4].padStart(2, "0")}:${m[5]}`;
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s+(\d{1,2}):(\d{2})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T${m[4].padStart(2, "0")}:${m[5]}`;
  return "";
}

// Belgenin anahtarı: ad + yüklenme zamanı (Firestore belge kimliği olabilir: yalnız harf, rakam, - _)
export function docKey(name, at) {
  const n = plain(name).replace(/ /g, "-").slice(0, 80);
  return `${String(at || "").replace(/[^0-9]/g, "").slice(0, 12)}_${n}`;
}

// Listeden henüz alınmamışlar (seen: alınmış anahtarlar), eskiden yeniye
export function newDocs(list, seen) {
  const have = new Set(seen || []);
  return (list || [])
    .map((d) => ({ ...d, at: d.at || uploadedAt(d.time), kind: d.kind || docKind(d.name, d.src) }))
    .filter((d) => d.name && d.url && d.at)
    .map((d) => ({ ...d, key: docKey(d.name, d.at) }))
    .filter((d) => !have.has(d.key))
    .sort((a, b) => a.at.localeCompare(b.at));
}

// Ek talimatlardan geçerli olan: en büyük sürüm, eşitse en son yüklenen
export function currentAmend(docs) {
  return (docs || []).filter((d) => (d.kind || docKind(d.name)) === "amend").sort((a, b) => version(a.name) - version(b.name) || String(a.at).localeCompare(String(b.at))).at(-1) || null;
}

// Bildirim yazısı: "1. Ayak Optimist · Renk listesi (4 Kas) geldi"
const MON = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
export function docNote(race, d) {
  const day = d.kind === "groups" ? dayOf(d.name, d.at) : "";
  const extra = day ? ` (${+day.slice(8)} ${MON[+day.slice(5, 7) - 1]})` : d.kind === "results" && resultState(d.name) ? ` (${resultState(d.name) === "kesin" ? "kesin" : "geçici"})` : d.kind === "amend" ? ` V${version(d.name)}` : "";
  return `${race} · ${kindLabel(d.kind)}${extra} geldi`;
}

// Sezon (Seyhun 2026-11-03 "her zaman bulunduğumuz sezon varsayılan olmalı"): Eylül'den itibaren yeni sezon ("2026-2027")
export function seasonOf(day) {
  const y = +String(day).slice(0, 4);
  const m = +String(day).slice(5, 7);
  return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
// Sitedeki sezonlardan varsayılan: bugünün sezonu varsa o, yoksa bugünden sonraki ilk, o da yoksa en yenisi
export function pickSeason(list, day) {
  const all = [...new Set((list || []).filter((s) => /^\d{4}-\d{4}$/.test(s)))].sort();
  const now = seasonOf(day);
  return all.includes(now) ? now : all.find((s) => s > now) || all.at(-1) || now;
}

// Program satırları (talimat, ek talimat; lib/server/raceSiteTake.js)
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const S = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const loose = (t) =>
  String(t || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-zçğıöşü0-9]/g, "");
// Program satırının anlamı (Seyhun 2026-11-09: ek talimat "İlk start" diyor, talimat "Günün ilk start saati (Optimist Genel)";
// ikisi aynı satır, yenisi eskisinin yerine geçmeli, yan yana iki saat çıkmamalı)
export function itemKey(t) {
  const p = plain(t);
  if (/\b(ilk|first)\b.*\b(start|uyari|warning|isaret)/.test(p)) return "ilk-start";
  if (/\bson\b.*\b(start|uyari|isaret)|\blast\b.*\b(start|warning)/.test(p)) return "son-start";
  if (/\b(antrenor|koc|coach)/.test(p) && /\b(toplanti|brifing|briefing|meeting)/.test(p)) return "antrenor-toplantisi";
  if (/\b(kaptan|yarisci|skipper|competitor)/.test(p) && /\b(toplanti|brifing|briefing|meeting)/.test(p)) return "kaptanlar-toplantisi";
  if (/\b(odul|prize)/.test(p)) return "odul-toreni";
  return loose(t);
}
export const cleanSchedule = (a) =>
  (Array.isArray(a) ? a : [])
    .filter((x) => DATE.test(x?.date || "") && S(x?.title, 120))
    .map((x) => ({ date: x.date, time: TIME.test(x?.time || "") ? x.time : "", title: S(x.title, 120) }))
    .slice(0, 40);
// Programa yeni satırlar: aynı gün ve aynı başlıklı satır yenisiyle değişir, olmayan eklenir; tarihe göre sıralı
export function mergeSchedule(old, add) {
  const out = cleanSchedule(old);
  for (const x of cleanSchedule(add)) {
    const i = out.findIndex((y) => y.date === x.date && itemKey(y.title) === itemKey(x.title));
    if (i > -1) out[i] = { ...x, title: out[i].title };
    else out.push(x);
  }
  return out.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).slice(0, 40);
}


// Sitede yeni açılan yarışlar (Seyhun 2026-11-03 "yeni bir yarış eklenirse bildirim gelmeli"): sezonun ayak × sınıfları,
// bilinmeyen sınıf sekmesi (faaliyet kimliği) yeni yarıştır. legs: siteList().legs; known: bilinen kimlikler
export function newRaces(legs, known) {
  const have = new Set(known || []);
  return (legs || []).flatMap((l) => (l.classes || []).filter((c) => c.act && !have.has(c.act)).map((c) => ({ act: c.act, cls: c.cls, leg: l.name })));
}
// Sitede yeni görülen yarışlar (Seyhun 2026-11-09 "yeni yarış eklendiğinde haberimiz olacak mı, gösterebilecek miyiz"): saatlik tarama
// (raceSiteSync.scanNew) ilk gördüğü sınıfları raceSite/_known.news'e { act, at } yazar; liste isteği son `days` gündekileri
// { act: at } olarak döner (+ Yarış penceresinde "Yeni"). now: ms
export function freshActs(news, now = Date.now(), days = 14) {
  const from = now - days * 864e5;
  return Object.fromEntries((Array.isArray(news) ? news : []).filter((x) => x?.act && (Date.parse(x.at) || 0) >= from).map((x) => [x.act, x.at]));
}
// Sınıf ailesi (Seyhun 2026-12-17 "Optimist, ILCA, Feva… seçerek listeleme"): sitenin sekme adı ("OPT.JUNIOR", "ILCA-2",
// "RSFEVA-U17", "TECH293-U15-U17", "420-470-29ER") filtre için tek ada. Bilinmeyen ad olduğu gibi döner.
const FAMILIES = [["Optimist", /^opt/], ["ILCA", /^ilca|laser/], ["RS Feva", /feva/], ["Techno 293", /tech|293/], ["iQFoil", /iqfoil/], ["Wingfoil", /wing/], ["Funslalom", /slalom/], ["420 / 470 / 29er", /^(420|470|29er)/]];
export function classFamily(cls) {
  const p = String(cls || "").toLowerCase().replace(/\s+/g, "");
  return FAMILIES.find(([, re]) => re.test(p))?.[0] || String(cls || "").trim();
}
const legText = (s) => String(s || "").replace(/AYAK/i, "Ayak");
// Bildirim: tek yarış "Sitede yeni yarış: 2. Ayak · OPTIMIST", çok yarış "Sitede 11 yeni yarış" + ayaklar ve sınıflar
export function newRacesNote(list, season) {
  if (!list.length) return null;
  if (list.length === 1) return { title: `Sitede yeni yarış: ${legText(list[0].leg)} · ${list[0].cls}`, body: season };
  const legs = [...new Set(list.map((x) => legText(x.leg)))];
  return { title: `Sitede ${list.length} yeni yarış`, body: `${season} ${legs.join(", ")}: ${list.map((x) => x.cls).slice(0, 8).join(", ")}${list.length > 8 ? "…" : ""}` };
}

// Tek talimatta birden çok kategori (Seyhun 2026-11-07 "talimat tek, içinde Junior ve Senior var; bize Senior lazım"): yapay zekaya
// yarışın kendi kategorisi söylenir (sitedeki sınıf sekmesi: OPT.JUNIOR → Junior, OPTIMIST → ana/Senior). Sınıf yoksa "".
export function focusText(cls) {
  const c = String(cls || "").trim().slice(0, 40);
  if (!c) return "";
  const what = /junior|jr\b/i.test(c) ? `${c} (Junior kategorisi)` : /opt/i.test(c) ? `${c} (Junior değil; ana / Senior kategori)` : c;
  return `Bu yarış yalnız "${what}" kategorisi için. Program, start saatleri, yarış sayısı ve toplantılarda yalnız bu kategoriye ait ya da bütün kategorilere ortak satırları al; başka kategorinin (Junior/Senior, Gelişim, başka sınıf) satırlarını alma.`;
}

// Ek talimatın getirdiği değişiklik (Seyhun 2026-11-04 "ek talimatla saatler, planlar değişiyor"): eski ve yeni program satırları
// karşılaştırılır; "5 Kas İlk start 11:00 → 12:00 · 5 Kas Antrenör toplantısı 09:30 eklendi". Değişen yoksa "".
export function scheduleDiff(old, next) {
  const a = cleanSchedule(old);
  const out = [];
  for (const x of cleanSchedule(next)) {
    const y = a.find((z) => z.date === x.date && itemKey(z.title) === itemKey(x.title));
    const d = `${+x.date.slice(8)} ${MON[+x.date.slice(5, 7) - 1]}`;
    if (!y) out.push(`${d} ${x.title}${x.time ? ` ${x.time}` : ""} eklendi`);
    else if (y.time !== x.time) out.push(`${d} ${x.title} ${y.time || "saatsiz"} → ${x.time || "saatsiz"}`);
  }
  return out.slice(0, 6).join(" · ").slice(0, 300);
}

// Yayın programı (Seyhun 2026-11-04 "Yayın'a PDF yüklemeye gerek kalmasın, siteden aldıklarımızla yapalım"): talimattan ya da ek
// talimattan okunan günler (lib/ai/raceProgramAi.js) raceLive plan alanlarına { daily, times, off, agenda }. full (yarış talimatı):
// bütün program yeniden (programPatch); değilse (ek talimat) yalnız belgede geçen günler değişir, ötekiler kalır. Değişen yoksa null.
export function sitePlan(plan, days, full) {
  const p = plan && typeof plan === "object" ? plan : {};
  const old = { daily: p.daily || "", times: p.times || {}, off: p.off || [], agenda: cleanAgenda(p.agenda) };
  const list = Array.isArray(days) ? days : [];
  if (!list.length) return null;
  if (full || !old.daily) return programPatch(list, p)?.plan || null;
  const times = { ...old.times };
  const off = new Set(old.off);
  const agenda = { ...old.agenda };
  const keys = [...new Set([...Object.keys(old.agenda), ...Object.keys(old.times), ...old.off])].sort();
  for (const d of list) {
    // Ek talimatta günün yalnız değişen maddeleri olabilir: aynı anlamdaki madde (itemKey) yenisiyle değişir, ötekiler kalır
    if (d.items?.length) {
      const had = [...(agenda[d.day] || [])];
      for (const it of d.items) {
        const i = had.findIndex((x) => itemKey(x.text) === itemKey(it.text));
        if (i > -1) had[i] = { ...it, text: had[i].text };
        else had.push(it);
      }
      agenda[d.day] = had.sort((a, b) => String(a.at || "99").localeCompare(String(b.at || "99")));
    }
    if (d.race) {
      off.delete(d.day);
      if (d.at && d.at !== old.daily) times[d.day] = d.at;
      else if (d.at) delete times[d.day];
    } else if (d.day > keys[0] && d.day < keys.at(-1)) {
      // Yarışsız gün yalnız yarış günlerinin arasındaysa "Yarış yok" (kayıt / ödül günü değil)
      off.add(d.day);
      delete times[d.day];
    }
  }
  return { daily: old.daily, times, off: [...off].sort(), agenda: cleanAgenda(agenda) };
}

// Takip'in üstündeki son belge (Seyhun 2026-11-09 "en son gelen bilgi neyse onu yukarıda gösterelim, okudum butonu"): sonuç ve
// liste dışındaki en yeni belge; "Okudum" (kayıtta read) basılınca kalkar, yenisi gelince yine çıkar. Bitmiş yarışta gösterilmez.
const NOT_NEWS = ["results", "groups", "fleets", "entries"];
export function latestNews(docs, race = {}, today = "") {
  const end = race?.endDate || race?.startDate || "";
  if (today && end && end < today) return null;
  const d = (docs || [])
    .filter((x) => !NOT_NEWS.includes(x?.kind || docKind(x?.name)) && x?.state !== "undone")
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  return d && !d.read ? d : null;
}
// Belgenin programda değiştirdiği satırlar (Program'da okunana kadar işaretli): "gün|başlık" → eski saat ("" yeni satır)
export const rowKey = (x) => `${x.date}|${itemKey(x.title)}`;
export function changedRows(before, now) {
  const a = new Map(cleanSchedule(before).map((x) => [rowKey(x), x]));
  const out = {};
  if (!a.size) return out; // ilk program (talimat) değişiklik sayılmaz
  for (const x of cleanSchedule(now)) {
    const y = a.get(rowKey(x));
    if (!y) out[rowKey(x)] = "";
    else if (y.time !== x.time) out[rowKey(x)] = y.time || "saatsiz";
  }
  return out;
}

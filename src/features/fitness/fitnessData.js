"use client";

import { hasPrompt } from "@/lib/fitness/howText";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { afterSent, deleteDoc, setDoc, updateDoc, writeBatch } from "@/lib/firebase/write";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { todayStr } from "@/lib/utils/format";
import { FIT_CAT, cleanProfile, cleanProgram, planDrafts } from "@/lib/fitness/model";
import { introKey } from "@/lib/fitness/forecast";
import { cleanReview, reviewId } from "@/lib/fitness/review";
import { cleanLib, customCatalog, itemsWithLib, libAdd, libAliases, libList, libMediaIds, libNew, progWithLib, sameMedia } from "@/lib/fitness/library";
import { dropAllMedia, dropMedia } from "./fitMedia";
import { fastGet, fromCopy } from "@/lib/firebase/swr";

// Fitness programları: orgs/{orgId}/fitPrograms/{id} (yalnız ana hesap; kural ana hesaba orgs altını zaten açıyor).
// Sporcuya hazırlanan programda for = sporcunun hesabı, forName = adı (boşsa ana hesabın kendi programı). Sporcu programını
// okumaz; antrenmanları kendi planları olarak gelir (people: [sporcu]).
// Programlar tek sorguda okunur, 3 dakika bellekte kalır (sayfa ve asistan paylaşır). Antrenmanlar plan kaydıdır.
const col = (orgId) => collection(db, "orgs", orgId, "fitPrograms");
const TTL = 3 * 60_000;
let cache = { org: "", at: 0, list: null };
export const FIT_SAVED = "sa-fit-saved";
const told = () => window.dispatchEvent(new CustomEvent(FIT_SAVED));

const byNew = (a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
export async function loadPrograms(orgId, { force = false } = {}) {
  if (!force && cache.org === orgId && cache.list && Date.now() - cache.at < TTL) return cache.list;
  const snap = await fastGet(col(orgId));
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data(), ...cleanProgram(d.data()) })).sort(byNew);
  cache = { org: orgId, at: fromCopy(snap) ? 0 : Date.now(), list };
  keep(orgId, list);
  return list;
}

// Son okunan program listesi bu cihazda da saklanır: sayfa açılınca hemen çizilir (önce boş sonra dolu,
// ya da önce tanıtım sonra program gibi zıplama olmaz); okuma bitince güncellenir. Ek okuma yok.
const LS = (orgId) => `sa-fit-progs:${orgId}`;
function keep(orgId, list) {
  try {
    localStorage.setItem(LS(orgId), JSON.stringify(list));
  } catch {}
}
export function peekPrograms(orgId) {
  if (cache.org === orgId && cache.list) return cache.list;
  try {
    const v = JSON.parse(localStorage.getItem(LS(orgId)) || "null");
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
// Etkin program: en son güncellenen etkin program
export const activeOf = (list) => list?.find((p) => p.active) || null;

export async function saveProgram(orgId, uid, prog) {
  const ref = prog.id ? doc(col(orgId), prog.id) : doc(col(orgId));
  const now = new Date().toISOString();
  const clean = cleanProgram(prog);
  const rec = { ...clean, uid, for: prog.for || "", forName: prog.for ? String(prog.forName || "").slice(0, 80) : "", forAge: prog.for ? Math.min(Math.max(+prog.forAge || 0, 0), 99) : 0, sport: prog.for ? String(prog.sport || "").slice(0, 20) : "", forSex: prog.for && (prog.forSex === "e" || prog.forSex === "k") ? prog.forSex : "", active: prog.active !== false, plansAt: prog.plansAt || "", createdAt: prog.createdAt || now, updatedAt: now, ...(prog.for && prog.by?.id ? { by: { id: String(prog.by.id).slice(0, 80), ad: String(prog.by.ad || "").slice(0, 60) } } : {}) };
  // by: programı hazırlayan uzman (Admin › Uzmanlar › Program hazırla, 2026-11-27)
  // Yeni etkin program: aynı kişinin önceki programları etkin olmaktan çıkar (planları silinmez)
  const others = (cache.org === orgId && cache.list ? cache.list : []).filter((p) => p.id !== ref.id && p.active && (p.for || "") === rec.for);
  // merge: sunucunun yazdığı notifiedAt (sporcuya bildirim gitti) silinmesin
  await Promise.all([setDoc(ref, rec, { merge: true }), ...(rec.active ? others.map((p) => updateDoc(doc(col(orgId), p.id), { active: false })) : [])]);
  const out = { id: ref.id, ...rec };
  if (cache.org === orgId && cache.list) {
    // Yalnız aynı kişinin önceki programı etkinlikten çıkar (başka sporcunun programı etkin kalır)
    cache.list = [out, ...cache.list.filter((p) => p.id !== out.id).map((p) => (rec.active && (p.for || "") === rec.for ? { ...p, active: false } : p))].sort(byNew);
    keep(orgId, cache.list);
  }
  told();
  return out;
}

// Planları 400'erli toplu silme (Firestore sınırı 500)
async function dropPlans(orgId, ids) {
  for (let i = 0; i < ids.length; i += 400) {
    const b = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => b.delete(doc(db, "orgs", orgId, "plans", id)));
    await b.commit();
  }
}
const mediaOf = (prog) => (prog?.days || []).flatMap((d) => (d.items || []).flatMap((it) => it.media || []));

// Programı tamamen siler: bütün antrenmanları (geçmiş, yapılan, atlanan dahil; tek sorgu), programın fotoğraf ve videoları
// (başka programda da kullanılmıyorsa) ve programın kendisi. Dönüş: silinen antrenman sayısı
// Hesabı yeniden açılan sporcu (ör. Ayarlar › Hesapları temizle sonrası yeni hesap = yeni uid): eski hesaba bağlı kalan program ve
// antrenmanları (yapılanlar dahil) adı aynı olan tek sporcuya taşınır; yoksa sporcu antrenmanlarını göremez (Seyhun 2026-11-25).
// Yeni hesabın zaten programı varsa ya da aynı adda birden çok sporcu varsa dokunulmaz. Dönüş: taşınan sporcu sayısı.
const low = (s) => String(s || "").trim().toLocaleLowerCase("tr-TR");
export async function relinkPrograms(orgId, progs = [], athletes = []) {
  const live = new Set(athletes.map((a) => a.uid));
  const has = new Set(progs.map((p) => p.for).filter(Boolean));
  const moves = new Map();
  for (const p of progs) {
    if (!p.for || live.has(p.for) || moves.has(p.for) || !low(p.forName)) continue;
    const hit = athletes.filter((a) => low(a.name) === low(p.forName));
    if (hit.length === 1 && !has.has(hit[0].uid)) moves.set(p.for, hit[0]);
  }
  if (!moves.size) return 0;
  const ops = progs.filter((p) => moves.has(p.for)).map((p) => [doc(col(orgId), p.id), { for: moves.get(p.for).uid, forName: moves.get(p.for).name }]);
  for (const [old, a] of moves) {
    const snap = await getDocs(query(collection(db, "orgs", orgId, "plans"), where("fit.for", "==", old)));
    snap.docs.forEach((d) => ops.push([d.ref, { people: [a.uid], "fit.for": a.uid }]));
  }
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    ops.slice(i, i + 400).forEach(([ref, v]) => b.update(ref, v));
    await b.commit();
  }
  if (cache.org === orgId) cache.at = 0;
  return moves.size;
}

export async function deleteProgram(orgId, id) {
  const snap = await getDocs(query(collection(db, "orgs", orgId, "plans"), where("fit.prog", "==", id)));
  await dropPlans(orgId, snap.docs.map((d) => d.id));
  const list = cache.org === orgId && cache.list ? cache.list : [];
  const prog = list.find((p) => p.id === id);
  // Hareketlerim'deki (ya da başka programdaki) fotoğraf/videolar silinmez; kütüphane okunamazsa hiçbiri silinmez
  const lib = await loadLib(orgId).catch(() => null);
  if (lib) {
    const others = new Set([...list.filter((p) => p.id !== id).flatMap(mediaOf).map((m) => m.id), ...libMediaIds(lib)]);
    await Promise.all(mediaOf(prog).filter((m) => !others.has(m.id)).map((m) => dropMedia(orgId, m)));
  }
  await deleteDoc(doc(col(orgId), id));
  if (cache.org === orgId && cache.list) {
    cache.list = cache.list.filter((p) => p.id !== id);
    keep(orgId, cache.list);
  }
  told();
  return snap.size;
}

// Fitness'ı sıfırla: bütün programlar (kendi ve sporcuların), bütün fitness antrenmanları (yapılanlar dahil) ve bütün
// fotoğraf/videolar silinir. Profil (boy, kilo) ve beslenme kalır. Dönüş: { progs, plans, media }
export async function resetFitness(orgId) {
  const [progs, plans] = await Promise.all([getDocs(col(orgId)), getDocs(query(collection(db, "orgs", orgId, "plans"), where("src", "==", "fitness")))]);
  await dropPlans(orgId, plans.docs.map((d) => d.id));
  const media = await dropAllMedia(orgId);
  await deleteDoc(libRef(orgId)).catch(() => {});
  libCache = { org: orgId, lib: cleanLib() };
  libTold();
  for (let i = 0; i < progs.docs.length; i += 400) {
    const b = writeBatch(db);
    progs.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
  cache = { org: orgId, at: Date.now(), list: [] };
  keep(orgId, []);
  told();
  return { progs: progs.size, plans: plans.size, media };
}

const tzName = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
};

// Programı takvime yazar: bu programın bugünden sonraki, yapılmamış planları silinir, programın günleri yeniden yazılır
// (geçmişteki ve sonucu yazılmış antrenmanlara dokunulmaz). plans: cihazdaki planlar (useData; sporcu programında fitOthers).
// Sporcu programında planlar sporcunun (people: [sporcu], fit.for); ana hesabın takviminde görünmez. Dönüş: { added, removed }
export async function syncPlans(orgId, uid, prog, plans, by = {}) {
  const today = todayStr();
  const old = (plans || []).filter((p) => p.fit?.prog === prog.id && p.date >= today && !p.fit?.res?.st);
  const kept = new Set((plans || []).filter((p) => p.fit?.prog === prog.id && p.date >= today && p.fit?.res?.st).map((p) => p.date));
  const drafts = planDrafts(prog, today).filter((d) => !kept.has(d.date));
  const who = prog.for || uid;
  const now = new Date().toISOString();
  const tz = tzName();
  // Firestore toplu yazma sınırı 500: parça parça
  const ops = [...old.map((p) => ["del", p.id]), ...drafts.map((d) => ["set", d])];
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    for (const [k, v] of ops.slice(i, i + 400)) {
      if (k === "del") b.delete(doc(db, "orgs", orgId, "plans", v));
      else {
        const ref = doc(collection(db, "orgs", orgId, "plans"));
        const timed = !!v.time;
        b.set(ref, {
          ownerId: orgId, cat: FIT_CAT, src: "fitness", createdBy: by, createdAt: now, createdByUid: uid, assignees: [], people: [who],
          title: v.title, date: v.date, endDate: "", time: timed ? v.time : "", allDay: !timed, durationMin: v.min || 45, tz,
          timeSource: timed ? "user" : "none", place: "", status: "planned", fit: prog.for ? { ...v.fit, for: prog.for, ...(prog.forSex ? { sex: prog.forSex } : {}), ...(prog.by?.ad ? { by: String(prog.by.ad).slice(0, 60) } : {}) } : v.fit, // by: hazırlayan uzman
        });
      }
    }
    await b.commit();
  }
  await updateDoc(doc(col(orgId), prog.id), { plansAt: now }).catch(() => {});
  if (cache.org === orgId && cache.list) {
    cache.list = cache.list.map((p) => (p.id === prog.id ? { ...p, plansAt: now } : p));
    keep(orgId, cache.list);
  }
  told();
  return { added: drafts.length, removed: old.length };
}

// Programın gelecekteki, yapılmamış planlarını takvimden kaldırır
export async function removePlans(orgId, prog, plans) {
  const today = todayStr();
  const old = (plans || []).filter((p) => p.fit?.prog === prog.id && p.date >= today && !p.fit?.res?.st);
  for (let i = 0; i < old.length; i += 400) {
    const b = writeBatch(db);
    old.slice(i, i + 400).forEach((p) => b.delete(doc(db, "orgs", orgId, "plans", p.id)));
    await b.commit();
  }
  await updateDoc(doc(col(orgId), prog.id), { plansAt: "" }).catch(() => {});
  if (cache.org === orgId && cache.list) {
    cache.list = cache.list.map((p) => (p.id === prog.id ? { ...p, plansAt: "" } : p));
    keep(orgId, cache.list);
  }
  told();
  return old.length;
}

// Yeni program eskisinin yerine geçerken eski programın başlangıçtan sonraki yapılmamış antrenmanları silinir (çakışmasın)
export async function dropFrom(orgId, progId, plans, from) {
  const day = from && from > todayStr() ? from : todayStr();
  const old = (plans || []).filter((p) => progId && p.fit?.prog === progId && p.date >= day && !p.fit?.res?.st);
  for (let i = 0; i < old.length; i += 400) {
    const b = writeBatch(db);
    old.slice(i, i + 400).forEach((p) => b.delete(doc(db, "orgs", orgId, "plans", p.id)));
    await b.commit();
  }
  if (old.length) told();
  return old.length;
}

// Sporcuya "Yeni fitness programın hazır" bildirimi (sunucu programdan okur, bir program için bir kez gönderir)
export async function notifyProgram(id) {
  try {
    await afterSent(() => authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "fitProgram", id }) }));
  } catch {}
}

// Sporcular sekmesindeki "Hatırlat": bugünkü antrenmanını yapmayan sporcuya tek bildirim (sunucu antrenman başına bir kez gönderir).
// Gönderilen cihaz sayısı (0: telefonuna gitmedi), hata olursa false
export async function nudgeFit(orgId, planId) {
  try {
    const r = await authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "fitNudge", id: planId }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return false;
    return Number(j.sent) || 0;
  } catch {
    return false;
  }
}

// Tek seferlik antrenman (programsız gün: "bugün 30 dakika koştum")
export async function addSession(orgId, uid, { date, title = "Fitness", fit }, by = {}) {
  const ref = doc(collection(db, "orgs", orgId, "plans"));
  await setDoc(ref, {
    ownerId: orgId, cat: FIT_CAT, src: "fitness", createdBy: by, createdAt: new Date().toISOString(), createdByUid: uid, assignees: [], people: [uid],
    title, date, endDate: "", time: "", allDay: true, durationMin: fit?.res?.min || 45, tz: tzName(), timeSource: "none", place: "", status: "planned", fit,
  });
  return ref.id;
}

// Profil: users/{uid}.fit (kendi belgesi)
export async function saveProfile(uid, fit) {
  const clean = cleanProfile(fit);
  await updateDoc(doc(db, "users", uid), { fit: clean });
  return clean;
}

// Yapay zeka (/api/fitness): { op, program?, log?, profile?, message }
export async function askFitness(payload) {
  const res = await authFetch("/api/fitness", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ today: todayStr(), lib: libCache.lib ? customCatalog(libCache.lib) : "", ...payload }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Fitness isteği işlenemedi");
  return data;
}

// Asistanın hazırladığı program Fitness sayfasındaki önizlemede açılır (sayfa kapalıysa oturumda bekler)
export const FIT_PREVIEW = "sa-fit-preview";
export function showProgram(prog) {
  try {
    sessionStorage.setItem(FIT_PREVIEW, JSON.stringify(prog));
  } catch {}
  window.dispatchEvent(new CustomEvent(FIT_PREVIEW, { detail: prog }));
}
export function peekProgram() {
  try {
    const raw = sessionStorage.getItem(FIT_PREVIEW);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function takeProgram() {
  try {
    const raw = sessionStorage.getItem(FIT_PREVIEW);
    sessionStorage.removeItem(FIT_PREVIEW);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Tanıtım kartları (/api/fitness-intro): kişiye özel; bu cihazda aynı bilgilerle saklanır, yeniden istenmez.
// Yapay zekaya ulaşılamazsa null (kartlar yerel hesapla gösterilir).
const INTRO = "sa-fit-intro";
export async function askIntro(profile) {
  const key = introKey(profile);
  try {
    const c = JSON.parse(localStorage.getItem(INTRO) || "null");
    if (c?.key === key && c.data?.cards?.length) return c.data;
  } catch {}
  try {
    const res = await authFetch("/api/fitness-intro", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile }), timeout: 25000 });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.cards?.length) return null;
    try {
      localStorage.setItem(INTRO, JSON.stringify({ key, data }));
    } catch {}
    return data;
  } catch {
    return null;
  }
}

// ---- Hareket kütüphanesi (lib/fitness/library.js): orgs/{org}/fitLib/main, tek belge ----
// Okuma sayfa başına bir kez (bellekte kalır); sporcu okumaz, videolar sporcunun antrenmanlarına kopyalanır (spreadLib).
const libRef = (orgId) => doc(db, "orgs", orgId, "fitLib", "main");
let libCache = { org: "", lib: null };
export const FIT_LIB = "sa-fit-lib";
const libTold = () => window.dispatchEvent(new CustomEvent(FIT_LIB));
export const peekLib = (orgId) => (libCache.org === orgId ? libCache.lib : null);
export const libDirty = (orgId) => libCache.org === orgId && !!libCache.dirty;
// Bellekteki kütüphane (hangi kulüp olursa; yapay zekaya hareket adlarını vermek için)
export const libNow = () => libCache.lib;
export async function loadLib(orgId, { force = false } = {}) {
  if (!force && libCache.org === orgId && libCache.lib) return libCache.lib;
  const snap = await getDoc(libRef(orgId));
  const raw = snap.exists() ? snap.data() : {};
  libCache = { org: orgId, lib: cleanLib(raw) };
  // Açıklamasına animasyon talimatı karışmış hareket varsa (2026-11-27) temizlenmiş hali bir kez kaydedilsin (useFitLib)
  libCache.dirty = Object.values(raw.items || {}).some((e) => hasPrompt(e?.how));
  return libCache.lib;
}
// Bellekteki kopya yazma beklenmeden yenilenir: hemen ardından kaydedilen program (adoptProgram) yeni videoyu görsün
export async function saveLib(orgId, lib) {
  const clean = cleanLib(lib);
  const prev = libCache;
  if (libCache.org === orgId) libCache.dirty = false;
  libCache = { org: orgId, lib: clean };
  libTold();
  try {
    await setDoc(libRef(orgId), { ...clean, updatedAt: new Date().toISOString() });
  } catch (e) {
    if (libCache.lib === clean) {
      libCache = prev;
      libTold();
    }
    throw e;
  }
  return clean;
}
// Programın hareketlerini kütüphaneye ekler (yenilere numara), programı kütüphanedeki fotoğraf/videolarla döndürür
// Kütüphanede adı birebir olmayan hareketler önce yapay zekayla eşleştirilir: aynı hareket başka adla yazılmışsa
// (hazır program, PDF) yeni kayıt açılmaz, kütüphanedeki kullanılır (eşleşme alias olarak kalır, bir daha sorulmaz).
export async function adoptProgram(orgId, prog) {
  let cur = await loadLib(orgId).catch(() => null);
  if (!cur) return prog;
  const items = (prog?.days || []).flatMap((d) => d.items || []);
  const fresh = libNew(cur, items);
  if (fresh.length && libList(cur).length) {
    const pairs = await matchNames(cur, fresh.map((it) => it.name)).catch(() => []);
    cur = libAliases(cur, items, pairs);
  }
  const { lib, added } = libAdd(cur, items);
  const changed = added.length || JSON.stringify(lib) !== JSON.stringify(cur);
  const out = changed ? await saveLib(orgId, lib).catch(() => cur) : cur;
  return progWithLib(prog, out);
}

// Yapay zeka eşleştirmesi (/api/fitness-match): yeni adlar → [{ name, key }]; kütüphanedeki farklı adlı kopyalar → [[key…]]
const libRows = (lib) => libList(lib).map((e) => ({ key: e.key, name: e.name }));
async function match(body) {
  const res = await authFetch("/api/fitness-match", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), timeout: 25000 });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "Eşleştirilemedi");
  return d;
}
export const matchNames = async (lib, names) => (await match({ names, lib: libRows(lib) })).pairs || [];
export const similarGroups = async (lib) => (await match({ lib: libRows(lib) })).groups || [];

// Kütüphanedeki fotoğraf/video değişince: o hareketin geçtiği bütün programlar ve bugün ile sonraki
// antrenmanlar (sporcularınki dahil) güncellenir. Yalnız değişen belgeler yazılır. plans: kendi planların + fitOthers.
// Dönüş: { progs, plans } güncellenen sayı
export async function spreadLib(orgId, plans = []) {
  const lib = await loadLib(orgId).catch(() => null);
  if (!lib) return { progs: 0, plans: 0 };
  const today = todayStr();
  const progs = (await loadPrograms(orgId).catch(() => [])).filter((p) => p.days?.some((d) => !sameMedia(d.items, itemsWithLib(d.items, lib))));
  // Bugün ve sonrası (başlanmış antrenman dahil; yalnız hareketlerin fotoğraf/videosu değişir, sonuca dokunulmaz)
  const ps = (plans || []).filter((p) => p.fit?.items?.length && p.date >= today && !sameMedia(p.fit.items, itemsWithLib(p.fit.items, lib)));
  // Belge belge yazılır: listede az önce silinmiş eski bir antrenman varsa yalnız o yazılamaz, gerisi gider
  const ops = [
    ...progs.map((p) => updateDoc(doc(col(orgId), p.id), { days: progWithLib(p, lib).days })),
    ...ps.map((p) => updateDoc(doc(db, "orgs", orgId, "plans", p.id), { "fit.items": itemsWithLib(p.fit.items, lib) })),
  ];
  const res = await Promise.allSettled(ops);
  const bad = res.filter((r) => r.status === "rejected");
  if (bad.length) console.warn("[fitness] video aktarılamayan kayıt", bad.length, bad[0].reason?.code || bad[0].reason?.message);
  if (progs.length && cache.org === orgId && cache.list) {
    cache.list = cache.list.map((p) => (progs.some((x) => x.id === p.id) ? { ...p, days: progWithLib(p, lib).days } : p));
    keep(orgId, cache.list);
  }
  if (ops.length) told();
  return { progs: progs.length, plans: ps.length };
}

// Haftalık değerlendirmeler: orgs/{orgId}/fitReviews/{sporcu}_{pazartesi} (yalnız ana hesap yazar ve okur; review.js)
const revCol = (orgId) => collection(db, "orgs", orgId, "fitReviews");
export async function loadReviews(orgId, forUid) {
  const snap = await fastGet(query(revCol(orgId), where("for", "==", forUid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.week).localeCompare(String(a.week)));
}
export async function saveReview(orgId, rev) {
  const id = reviewId(rev.for, rev.week);
  const now = new Date().toISOString();
  const rec = { ...cleanReview(rev, rev), createdAt: rev.createdAt || now, updatedAt: now };
  await setDoc(doc(revCol(orgId), id), rec);
  return { id, ...rec };
}

"use client";

import { useEffect, useState } from "react";
import { doc } from "firebase/firestore";
import { updateDoc } from "@/lib/firebase/write";
import { db } from "@/lib/firebase/clientApp";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "./access";
import { isPast } from "./RaceList";
import { loadRaces, stepTotal, stepsOf } from "./races";
import { todayStr } from "@/lib/utils/format";

// Ana sayfadaki Yarışlar kartı: sporcu yetkisi olanlarda kendiliğinden görünür, Ayarlar'dan kapatılır (users/{uid}.races = "off").
// Yalnız sporcu yetkisi olanlar (yarışlar kulübün sporcu verisine bağlı).
// Kartta sıradaki yarışın kısa bilgisi de görünür: "Foça · 5 gün · 2 iş" (nextInfo).
// Yaklaşan yarış sayısı oturumda 5 dakika saklanır; yarış yoksa saklanmaz (ilk yarış eklenince sayı hemen gelsin)
let cache = null; // { orgId, at, p }

const AY = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
// "2026-10-17", "2026-10-19" → "17-19 Ekim" (yılsız, kısa; ay farklıysa "30 Eylül-2 Ekim")
export function shortRange(a, b) {
  const x = /^\d{4}-\d{2}-\d{2}$/.test(a || "") ? a.split("-").map(Number) : null;
  if (!x) return "";
  const y = /^\d{4}-\d{2}-\d{2}$/.test(b || "") ? b.split("-").map(Number) : x;
  if (x[1] !== y[1] || x[0] !== y[0]) return `${x[2]} ${AY[x[1] - 1]}-${y[2]} ${AY[y[1] - 1]}`;
  return x[2] === y[2] ? `${x[2]} ${AY[x[1] - 1]}` : `${x[2]}-${y[2]} ${AY[x[1] - 1]}`;
}

const gap = (s) => Math.round((Date.parse(`${s}T12:00:00`) - Date.parse(`${todayStr()}T12:00:00`)) / 864e5);

// Sıradaki yarış: henüz başlamamış en yakın yarış. Bugün başlayan ya da süren yarış "şu an"dır (Şu an kartında plan olarak görünür),
// sıradaki ondan sonraki yarıştır (Seyhun: "sıradaki bir sonraki olmalı"). { id, name (ilçe ya da adın ilk kelimesi), when, left (bitmemiş iş),
// steps (ilk 3 eksik işin adı), title (tam ad), dates ("17-19 Ekim"), count (sporcu sayısı), days (kalan gün) } (ana sayfa yarış kartı)
export function nextInfo(list) {
  const r = list.filter((x) => x.startDate && gap(x.startDate) > 0).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  if (!r) return null;
  const a = gap(r.startDate);
  const when = a > 1 ? `${a} gün` : "yarın";
  return {
    id: r.id,
    name: r.district || String(r.name || "").split(" ")[0] || "Yarış",
    when,
    left: stepsOf(r).length,
    steps: stepsOf(r).slice(0, 3).map((s) => s.label).filter(Boolean),
    total: stepTotal(r),
    start: r.startDate,
    place: r.district || "",
    title: String(r.name || "").trim() || "Yarış",
    dates: shortRange(r.startDate, r.endDate),
    count: r.athleteIds?.length || 0,
    days: a,
  };
}

// Yarış yerinin havası için (ana sayfa, raceWeather.racePlace): seçilen yer, Çevre'deki yarış alanı, ilçe ve il
const wxOf = (r) => ({ spot: r.spot || null, around: r.around?.venue ? { venue: r.around.venue } : null, notice: r.notice?.venue ? { venue: r.notice.venue } : null, district: r.district || "", city: r.city || "" });

function countRaces(orgId) {
  if (!cache || cache.orgId !== orgId || Date.now() - cache.at > 5 * 60e3) {
    const p = loadRaces(orgId)
      .then((list) => {
        const up = list.filter((r) => r.startDate && !isPast(r));
        return { all: list.length, up: up.length, next: nextInfo(list), open: up.map((r) => ({ id: r.id, name: r.name || "", startDate: r.startDate, endDate: r.endDate || "", place: r.district || "", count: r.athleteIds?.length || 0, ...wxOf(r) })) };
      })
      .catch(() => null)
      .then((c) => {
        if (!c?.all && cache?.p === p) cache = null;
        return c;
      });
    cache = { orgId, at: Date.now(), p };
  }
  return cache.p;
}

// Açılış ekranı sürerken okumayı başlatır (DataProvider); ana sayfa aynı isteği (cache.p) kullanır
export function prefetchRaces(profile) {
  if (canSeeAthletes(profile?.email) && profile?.orgId && profile.races !== "off") countRaces(profile.orgId);
}

// Son okunan yarış özeti bu cihazda saklanır: ana sayfa açılınca yarış şeridi (sayaç) ve yarış günü havası beklemeden çizilir,
// grafik önce uzayıp sonra kısalmaz (Seyhun 2026-10-29: "neden sayaç sonradan yükleniyor"). Okuma bitince güncellenir.
const SAVED = "sa-race-home";
function readSaved(orgId) {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) || "null");
    return v?.orgId === orgId && v.c ? v.c : null;
  } catch {
    return null;
  }
}
function save(orgId, c) {
  try {
    localStorage.setItem(SAVED, JSON.stringify({ orgId, c }));
  } catch {
    /* dolu ya da gizli pencere */
  }
}

export function useRaceHome() {
  const { profile } = useAuth();
  const allowed = canSeeAthletes(profile?.email) && !!profile?.orgId;
  const on = allowed && profile?.races !== "off";
  const [n, setN] = useState(() => (on ? readSaved(profile.orgId) : null));

  useEffect(() => {
    if (!on) return;
    let live = true;
    const read = () =>
      countRaces(profile.orgId).then((c) => {
        if (c) save(profile.orgId, c);
        if (live) setN((old) => c || old || {}); // okunamazsa saklanan kalır, yoksa "yükleniyor" biter
      });
    read();
    // Yarış silinince (races.js deleteRace): silinen yarış hemen düşer, saklanan özet ve 5 dakikalık bellek tazelenir
    const gone = (e) => {
      const id = e.detail?.id;
      setN((old) => {
        if (!old || !id) return old;
        const next = { ...old, open: (old.open || []).filter((r) => r.id !== id), next: old.next?.id === id ? null : old.next };
        next.up = next.open.length;
        save(profile.orgId, next);
        return next;
      });
      cache = null;
      read();
    };
    window.addEventListener("sa-race-gone", gone);
    return () => {
      live = false;
      window.removeEventListener("sa-race-gone", gone);
    };
  }, [on, profile?.orgId]);

  return {
    allowed,
    on,
    up: on ? n?.up || 0 : 0,
    next: on ? n?.next || null : null,
    open: on ? n?.open || [] : [],
    loading: on && n === null,
    set: (on) => updateDoc(doc(db, "users", profile.uid), { races: on ? "on" : "off" }),
  };
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHesap } from "@/features/auth/useHesap";
import { useData } from "@/features/data/DataProvider";
import { usePlanOpen } from "@/features/athletes/usePlanOpen";
import { useRaceHome } from "@/features/athletes/raceHome";
import { useTakip } from "@/features/liveScreen/Takip";
import { useWeather } from "@/features/weather/useWeather";
import { nowOf, windName } from "@/features/weather/weather";
import { useWide } from "@/hooks/useWide";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { dayPlans } from "@/lib/homeTiles";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";

// YENİ ANA SAYFA (Seyhun 2026-12-08/09 "ana sayfalar çok karışık… ne önemliyse önceliklenmeli ama diğer konular arka planda kalmamalı";
// etkileşimli örnek https://claude.ai/artifact/5vDXbnBDwJxsNiJeMe8y7W "Yap"): en üstte tek "Şimdi" kartı (o an en önemli şey),
// altında Bugün listesi, gerisi kapalı özet satırları (Fold). Hiçbir özellik silinmedi; yalnız gün cümlesi kalktı (Bugün listesi aynısı).

export const RUZGAR_UYARI = 22; // kn: bu ve üstü kırmızı uyarı kartı

const hOf = (t) => (t && /^\d{1,2}:\d{2}/.test(t) ? +t.split(":")[0] + +t.split(":")[1].slice(0, 2) / 60 : null);
export const takipHref = (profile, id) => {
  const k = profile?.kind;
  return isVeloraAdmin(profile?.email) ? `/yaris?r=${id}` : k === "athlete" || k === "student" || k === "parent" ? `/bilgi?yaris=${id}` : `/yaris/izle?r=${id}`;
};

// Hava özeti (kapalı satır ve uyarı): şu anki rüzgâr, yön, sıcaklık
export function useHavaOzet() {
  const { w } = useWeather();
  const n = nowOf(w);
  if (!n) return null;
  const kn = Math.round(n.wind ?? 0);
  return { kn, gust: n.gust != null ? Math.round(n.gust) : null, dir: n.dir != null ? windName(n.dir) : "", t: n.t != null ? Math.round(n.t) : null, bad: kn >= RUZGAR_UYARI };
}
export const havaText = (o) => (o ? [`${o.kn} kn${o.dir ? ` ${o.dir}` : ""}`, o.t != null ? `${o.t}°` : ""].filter(Boolean).join(" · ") : "");

// Şimdi kartı: sırayla canlı yarış, kuvvetli rüzgâr, çok iş, bugünkü antrenman, fitness, yakın yarış, sıradaki plan; hiçbiri yoksa sade "plan yok"
export function useSimdi({ inbox, onInbox, fit = null }) {
  const h = useHesap();
  const { profile } = useAuth();
  const { plans } = useData();
  const { open: openPlan } = usePlanOpen();
  const takip = useTakip(60e3);
  const race = useRaceHome();
  const hava = useHavaOzet();
  const [now] = useState(() => new Date());
  const today = todayStr();
  const nowH = now.getHours() + now.getMinutes() / 60;
  const admin = isVeloraAdmin(profile?.email);
  const yonet = h.owner || h.coach;

  const live = takip.find((r) => r.live) || takip.find((r) => r.today);
  if (live) return { dot: !!live.live, t: live.name, s: live.live ? `Canlı${live.now ? ` · ${live.now} yarışta` : ""}` : "Bugün", go: admin ? "Yönet" : "İzle", href: takipHref(profile, live.id) };
  if (admin && h.athletes) {
    const r = (race.open || []).find((x) => x?.startDate && x.startDate <= today && (x.endDate || x.startDate) >= today);
    if (r) return { dot: true, t: r.name || "Yarış", s: "Bugün yarış", go: "Yönet", href: `/yaris?r=${r.id}` };
  }
  if (hava?.bad) return { cls: "al", t: `Kuvvetli rüzgâr · ${hava.kn} kn`, s: [hava.dir, hava.gust ? `hamle ${hava.gust} kn` : ""].filter(Boolean).join(" · ") || "Denize çıkmadan bak", go: "Hava", href: "/weather" };
  const n = inbox?.list?.length || 0;
  if (n >= 5) return { cls: "am", t: `${n} iş bekliyor`, s: inbox.list.slice(0, 2).map((x) => x.title).join(" · "), go: "Aç", on: onInbox };
  const list = dayPlans(plans, today);
  const tr = list.find((p) => isTraining(p) && (hOf(p.time) == null || hOf(p.time) + 2.5 > nowH));
  if (tr && yonet) return { t: [tr.time ? tr.time.slice(0, 5) : "", tr.title || "Antrenman"].filter(Boolean).join(" · "), s: tr.place || "Antrenmanı yönet", go: "Başlat", href: "/bilgi/yonet" };
  if (fit && !fit.fin) return { t: `Fitness · ${fit.p.fit?.name || fit.p.title}`, s: [fit.p.time ? fit.p.time.slice(0, 5) : "", fit.n ? `${fit.n} hareket` : ""].filter(Boolean).join(" · "), go: "Başla", on: fit.go };
  if (admin && h.athletes) {
    const r = (race.open || []).filter((x) => x?.startDate && x.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    const d = r ? Math.round((Date.parse(`${r.startDate}T12:00`) - Date.parse(`${today}T12:00`)) / 864e5) : 99;
    if (r && d <= 7) return { t: `${r.name || "Yarış"} · ${d === 1 ? "yarın" : `${d} gün sonra`}`, s: [r.place, r.count ? `${r.count} sporcu` : ""].filter(Boolean).join(" · "), go: "Hazırla", href: `/athletes/races/${r.id}` };
  }
  const nx = list.find((p) => hOf(p.time) != null && hOf(p.time) + 1 > nowH);
  if (nx) return { t: `${nx.time.slice(0, 5)} · ${nx.title || "Plan"}`, s: nx.place || "Sıradaki", go: "Aç", on: () => openPlan(nx) };
  if (tr) return { t: [tr.time ? tr.time.slice(0, 5) : "", tr.title || "Antrenman"].filter(Boolean).join(" · "), s: tr.place || "", go: "Aç", on: () => openPlan(tr) };
  return null;
}

export function Simdi({ card }) {
  const router = useRouter();
  if (!card) return null;
  const go = () => (card.on ? card.on() : card.href && router.push(card.href));
  return (
    <button type="button" className={`kg-now ${card.cls || ""}`} onClick={go} data-press>
      {card.dot && <i className="kg-now-dot" aria-hidden="true" />}
      <span className="kg-now-t">
        {card.t}
        {card.s ? <small>{card.s}</small> : null}
      </span>
      {card.go && <span className="kg-now-go">{card.go}</span>}
    </button>
  );
}

// Kapalı özet satırı: başlık + kısa özet; dokununca açılır, açık/kapalı bu cihazda hatırlanır. iPad'de (wide) varsayılan açık olanlar: wideOpen
export function Fold({ id, title, sum, open: force = false, wideOpen = false, children }) {
  const wide = useWide();
  const key = `sa-kg-fold-${id}`;
  const [own, setOwn] = useState(null);
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v === "1" || v === "0") setOwn(v === "1");
    } catch {}
  }, [key]);
  const open = force || (own ?? (wide && wideOpen));
  const flip = () => {
    const v = !open;
    setOwn(v);
    try {
      localStorage.setItem(key, v ? "1" : "0");
    } catch {}
  };
  return (
    <section className="kg-fold" data-open={open ? "1" : undefined} aria-label={title}>
      <button type="button" className="kg-fold-h" onClick={flip} aria-expanded={open} data-press>
        <span>{title}</span>
        {sum ? <small>{sum}</small> : null}
        <em aria-hidden="true">›</em>
      </button>
      {open && <div className="kg-fold-in">{children}</div>}
    </section>
  );
}

// Yarışlar satırı: takip edilen yarışlar (İzle) ve verilen başka içerik
export function TakipList() {
  const { profile } = useAuth();
  const list = useTakip(60e3);
  return list.map((r) => (
    <Link key={r.id} href={takipHref(profile, r.id)} className="tk-row" data-press>
      <span className="tk-dot" data-live={r.live ? "1" : undefined} aria-hidden="true" />
      <span className="tk-n">
        {r.name}
        <small>{r.live ? "Canlı" : r.today ? "Bugün" : [r.place, r.startDate].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="tk-go">İzle</span>
    </Link>
  ));
}

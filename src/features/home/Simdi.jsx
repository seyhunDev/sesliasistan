"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHesap } from "@/features/auth/useHesap";
import { useData } from "@/features/data/DataProvider";
import { usePlanOpen } from "@/features/athletes/usePlanOpen";
import { useRaceHome } from "@/features/athletes/raceHome";
import { sameRace, useTakip } from "@/features/liveScreen/Takip";
import { useWeather } from "@/features/weather/useWeather";
import { nowOf, windName } from "@/features/weather/weather";
import { useWide } from "@/hooks/useWide";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { useBilgiDoc } from "@/features/bilgi/bilgiStore";
import { kanalLive } from "@/lib/bilgi";
import { dayPlans } from "@/lib/homeTiles";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { useT } from "@/features/i18n/LangProvider";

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
  const T = useT();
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
  // Açık antrenman (Seyhun 2026-12-22): Yönet'ten bitirmeden çıkılınca ana sayfada "Antrenmanı başlat" değil, sürdüğü ve Bitir görünür
  const kanal = useBilgiDoc(yonet ? profile?.orgId || "" : "", "ekran")?.kanal;

  const live = takip.find((r) => r.live) || takip.find((r) => r.today);
  if (live) {
    const own = (race.open || []).find((x) => sameRace(live, x));
    return { dot: !!live.live, t: live.name, s: live.live ? `${T("Canlı")}${live.now ? ` · ${T("{n} yarışta", { n: live.now })}` : ""}` : [T("Bugün"), own?.place].filter(Boolean).join(" · "), go: admin ? "Yönet" : "İzle", href: takipHref(profile, live.id), race: { id: own?.id || live.id, name: live.name, count: own?.count || 0 } };
  }
  if (yonet && kanalLive(kanal, +now)) {
    const at = kanal.at ? new Date(kanal.at) : null;
    const since = at ? `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}` : "";
    return { dot: true, kick: T("Devam ediyor"), t: kanal.name || T("Antrenman"), s: since ? T("{n}'den beri", { n: since }) : "", go: "Devam et", href: "/bilgi/yonet", end: "/bilgi/yonet?bitir=1" };
  }
  if (admin && h.athletes) {
    const r = (race.open || []).find((x) => x?.startDate && x.startDate <= today && (x.endDate || x.startDate) >= today);
    if (r) return { dot: true, t: r.name || T("Yarış"), s: [T("Bugün"), r.place].filter(Boolean).join(" · "), go: "Yönet", href: `/yaris?r=${r.id}`, race: { id: r.id, name: r.name || "", count: r.count || 0 } };
  }
  if (hava?.bad) return { cls: "al", t: `${T("Kuvvetli rüzgâr")} · ${hava.kn} kn`, s: [hava.dir, hava.gust ? `${T("sağanak {n}", { n: hava.gust })} kn` : ""].filter(Boolean).join(" · ") || T("Denize çıkmadan bak"), go: "Hava", href: "/weather" };
  const n = inbox?.list?.length || 0;
  if (n >= 5) return { cls: "am", t: T("{n} iş bekliyor", { n }), s: inbox.list.slice(0, 2).map((x) => x.title).join(" · "), go: "Aç", on: onInbox };
  const list = dayPlans(plans, today);
  const tr = list.find((p) => isTraining(p) && (hOf(p.time) == null || hOf(p.time) + 2.5 > nowH));
  if (tr && yonet) return { t: [tr.time ? tr.time.slice(0, 5) : "", tr.title || T("Antrenman")].filter(Boolean).join(" · "), s: tr.place || T("Antrenmanı yönet"), go: "Başlat", href: "/bilgi/yonet" };
  if (fit && !fit.fin) return { t: `Fitness · ${fit.p.fit?.name || fit.p.title}`, s: [fit.p.time ? fit.p.time.slice(0, 5) : "", fit.n ? T("{n} hareket", { n: fit.n }) : ""].filter(Boolean).join(" · "), go: "Başla", on: fit.go };
  if (admin && h.athletes) {
    const r = (race.open || []).filter((x) => x?.startDate && x.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    const d = r ? Math.round((Date.parse(`${r.startDate}T12:00`) - Date.parse(`${today}T12:00`)) / 864e5) : 99;
    if (r && d <= 7) return { t: `${r.name || T("Yarış")} · ${d === 1 ? T("yarın") : T("{n} gün sonra", { n: d })}`, s: [r.place, r.count ? T("{n} sporcu", { n: r.count }) : ""].filter(Boolean).join(" · "), go: "Hazırla", href: `/athletes/races/${r.id}` };
  }
  const nx = list.find((p) => hOf(p.time) != null && hOf(p.time) + 1 > nowH);
  if (nx) return { t: `${nx.time.slice(0, 5)} · ${nx.title || T("Plan")}`, s: nx.place || T("Sıradaki"), go: "Aç", on: () => openPlan(nx) };
  if (tr) return { t: [tr.time ? tr.time.slice(0, 5) : "", tr.title || T("Antrenman")].filter(Boolean).join(" · "), s: tr.place || "", go: "Aç", on: () => openPlan(tr) };
  return null;
}

// Yarışa bağlı plan (Seyhun 2026-12-10 "yarış ile ilgili her yerde aynı şeyler tekrarlanıyor"): raceId ya da başlığı yarışın adıyla başlıyor
const low = (x) => String(x || "").trim().toLocaleLowerCase("tr-TR");
export const raceLinked = (p, r) => !!r && (p.raceId === r.id || (!!low(r.name) && low(p.title).startsWith(low(r.name))));
const stepTitle = (p, r) => {
  const t = String(p.title || "").trim();
  return low(t).startsWith(low(r.name)) ? t.slice(r.name.trim().length).replace(/^[\s:·–-]+/, "") : t;
};

// Şimdi kartı. Yarış kartında (card.race) o günün adımları kartın içinde (yarışa bağlı planlar: saat + başlık, kayıtlı sporcu sayısı);
// bu planlar Bugün listesinde ayrıca çıkmaz (Seyhun 2026-12-10 "Yap", örnek https://claude.ai/artifact/8eyiZu8Fs1kDRZX8qWGJoy)
export function Simdi({ card, steps = [] }) {
  const T = useT();
  const router = useRouter();
  const { open: openPlan } = usePlanOpen();
  if (!card) return null;
  const go = () => (card.on ? card.on() : card.href && router.push(card.href));
  const rows = card.race ? steps.map((p) => ({ p, t: stepTitle(p, card.race) })).filter((x) => x.t) : [];
  const head = (
    <>
      {card.dot && <i className="kg-now-dot" aria-hidden="true" />}
      <span className="kg-now-t">
        {card.t}
        {card.s ? <small>{card.s}</small> : null}
      </span>
      {card.go && <span className="kg-now-go">{T(card.go)}</span>}
    </>
  );
  if (!card.race || (!rows.length && !card.race.count))
    return (
      <button type="button" className={`kg-now ${card.cls || ""}`} onClick={go} data-press>
        {head}
      </button>
    );
  return (
    <section className={`kg-now kg-now-r ${card.cls || ""}`} aria-label={card.t}>
      <button type="button" className="kg-now-h" onClick={go} data-press>
        {head}
      </button>
      <div className="kg-now-st">
        {rows.map(({ p, t }) => (
          <button key={p.id} type="button" className="kg-now-s" onClick={() => openPlan(p)} data-press>
            <span className="num">{p.time ? p.time.slice(0, 5) : T("Gün boyu")}</span>
            <b>{t}</b>
          </button>
        ))}
        {card.race.count > 0 && (
          <Link href={`/athletes/races/${card.race.id}`} className="kg-now-s" data-press>
            <span>{T("Sporcu")}</span>
            <b>{T("{n} kayıtlı", { n: card.race.count })}</b>
          </Link>
        )}
      </div>
    </section>
  );
}

// Kapalı özet satırı: başlık + kısa özet; dokununca açılır, açık/kapalı bu cihazda hatırlanır. iPad'de (wide) varsayılan açık olanlar: wideOpen
// href: açılmayan satır; dokununca doğrudan o sayfa (Seyhun 2026-12-10 sporcu sayfası "tekrar etmesin")
export function Fold({ id, title, sum, open: force = false, wideOpen = false, defOpen = false, href = "", children }) {
  const T = useT();
  title = T(title);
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
  const open = force || (own ?? (defOpen || (wide && wideOpen)));
  const flip = () => {
    const v = !open;
    setOwn(v);
    try {
      localStorage.setItem(key, v ? "1" : "0");
    } catch {}
  };
  if (href)
    return (
      <section className="kg-fold" aria-label={title}>
        <Link href={href} className="kg-fold-h" data-press>
          <span>{title}</span>
          {sum ? <small>{sum}</small> : null}
          <em aria-hidden="true">›</em>
        </Link>
      </section>
    );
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

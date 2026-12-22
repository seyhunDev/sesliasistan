"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { useHesap } from "@/features/auth/useHesap";
import { useData } from "@/features/data/DataProvider";
import { usePlanOpen } from "@/features/athletes/usePlanOpen";
import { useRaceHome } from "@/features/athletes/raceHome";
import { useOpenInvoices } from "@/features/invoices/openInvoices";
import { sameRace, useTakip } from "@/features/liveScreen/Takip";
import { useWeather, usePlace } from "@/features/weather/useWeather";
import { dayHours, nowOf, windName } from "@/features/weather/weather";
import { H0, H1, useObsRows } from "@/features/weather/WxPanel";
import { useNow } from "@/hooks/useNow";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { invoiceTile } from "@/lib/invoices";
import { isFit } from "@/lib/fitness/model";
import { attHref, clubDues, dayPlans, duesLive, fitDays, fitWeek, lastTraining, readSum, saveSum } from "@/lib/homeTiles";
import { loadAthletes } from "@/features/athletes/data";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { raceLinked, takipHref, useSimdi } from "./Simdi";
import { useMoney } from "./TeamMoney";
import { Vitrin } from "./Vitrin";
import "./deniz.css";
import { useT } from "@/features/i18n/LangProvider";

// DENİZ + KUTULAR · ana hesap ana sayfası (Seyhun 2026-12-17 "canlı, yaratıcı, vizyoner bir ana ekran"; örnek
// https://claude.ai/artifact/8CXPsGMkAKhEoQ8T5uvk9R "A+C karışımı" seçildi, "Tam bir ana sayfa yapılsın").
// Üst bant (SeaCanvas; tek renk geçiş, ufuk/dalga yok; tekne yok, Seyhun 2026-12-17 "yelkene özel animasyona gerek yok"): dalgalar ve rüzgâr çizgileri gerçek rüzgârla (hız, yön), gökyüzü günün saatine göre.
// Üstte büyük rüzgâr rakamı (dokununca Hava), yanında/altında günün tek işi (useSimdi, Başlat turuncu).
// Altta derin deniz zemininde hareketli kutular: Bugün, Bekleyen, Yoklama, Fitness, Aidat (dolan halka), Yarış, Hesaplar, Uygulamalar.
// Bilgisi olmayan kutu çizilmez. Hareket azaltılmışsa (iOS ayarı) deniz durur, sayılar ve halkalar doğrudan gelir.

const hOf = (t) => (t && /^\d{1,2}:\d{2}/.test(t) ? +t.split(":")[0] + +t.split(":")[1].slice(0, 2) / 60 : null);
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const tl = (n) => `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(Math.round(n || 0))} ₺`;

// Şu anki rüzgâr (kn, sağanak, geldiği yön derece ve adı), sıcaklık, yer adı; son 2 saatte istasyon ölçümü varsa rakam ölçülenden.
// rows: bugünün saat saat tahmini, obs: bugünün ölçülenleri (grafik için)
function useDenizHava() {
  const { w } = useWeather();
  const place = usePlace();
  const today = todayStr();
  const obs = useObsRows(today, today).rows;
  const rows = dayHours(w, today) || [];
  const n = nowOf(w);
  // gün doğumu / batımı: bugünün saatlerinde gündüz (day) olan ilk ve son saat
  const dh = rows.filter((r) => r.day).map((r) => +r.hh);
  const rise = dh.length ? Math.min(...dh) : null;
  const set = dh.length ? Math.max(...dh) + 1 : null;
  if (!n) return { place: place?.name || "", rows, obs, rise, set };
  const last = obs.at(-1);
  const real = last && new Date().getHours() - +last.hh <= 2 ? last : null;
  const deg = real?.dir != null ? +real.dir : n.dir != null ? +n.dir : null;
  return {
    kn: Math.round(real ? real.wind : n.wind ?? 0),
    gust: real?.gust != null ? Math.round(real.gust) : n.gust != null ? Math.round(n.gust) : null,
    deg,
    name: deg != null ? windName(deg)[0] : "",
    t: n.t != null ? Math.round(n.t) : null,
    place: place?.name || "",
    real: real ? real.hh : null,
    rows,
    obs,
    rise,
    set,
    cloud: n.code != null && n.code >= 3,
  };
}

// Sayı açılışta sıfırdan yumuşakça sayar (hareket azaltılmışsa doğrudan)
function useCount(n) {
  const [v, setV] = useState(() => (reduced() ? n : 0));
  useEffect(() => {
    if (n == null) return;
    let raf;
    const t0 = reduced() ? -1e9 : performance.now();
    const st = (t) => {
      const p = Math.min(1, (t - t0) / 900);
      setV(Math.round(n * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(st);
    };
    raf = requestAnimationFrame(st);
    return () => cancelAnimationFrame(raf);
  }, [n]);
  return v;
}

// Açılışta 0'dan hedefe dolan değer (halka, çubuk)
function useFill(x) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setV(x)));
    return () => cancelAnimationFrame(id);
  }, [x]);
  return v;
}

// ─── Canlı deniz ───
// Gökyüzü gerçek gün doğumu / batımına ve buluta göre (Seyhun 2026-12-17 "akşam ama arkada turuncu güneş var, düzgün çalışmıyor"):
// gece lacivert + sönük yıldızlar, gündüz açıkta mavi, bulutluda gri-mavi; doğum ve batımda (±45 dk) yumuşak mor-mavi geçiş, turuncu ve güneş yok.
const C = { nTop: "#0a1428", nBot: "#1a2c50", nSea: "#13284a", dTop: "#2e78b4", dBot: "#8fc0e0", dSea: "#1b6fa0", cTop: "#566b83", cBot: "#9aabbd", cSea: "#3d6280", tTop: "#1f2c55", tBot: "#6a6f93" };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const x = hex(a);
  const y = hex(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
};
const mixRgb = (a, b, t) => {
  const p = (c) => (c.startsWith("#") ? hex(c) : c.match(/\d+/g).map(Number));
  const x = p(a);
  const y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
};
function skyAt(hr, rise, set, cloud) {
  const ramp = (x) => Math.min(1, Math.max(0, x));
  const d = hr < (rise + set) / 2 ? ramp((hr - (rise - 0.75)) / 1.5) : ramp((set + 0.75 - hr) / 1.5);
  const tw = 1 - Math.abs(d * 2 - 1);
  const top = cloud ? C.cTop : C.dTop;
  const bot = cloud ? C.cBot : C.dBot;
  const sea = cloud ? C.cSea : C.dSea;
  return {
    d,
    top: mixRgb(mix(C.nTop, top, d), C.tTop, tw * 0.6),
    bot: mixRgb(mix(C.nBot, bot, d), C.tBot, tw * 0.6),
    sea: mix(C.nSea, sea, d),
  };
}

function SeaCanvas({ kn, deg, hour, rise, set, cloud }) {
  const ref = useRef(null);
  const st = useRef({ kn: 6, deg: 135, hour: 12, rise: 7.5, set: 17, cloud: false });
  useEffect(() => {
    st.current = { kn: kn ?? 6, deg: deg ?? 135, hour, rise: rise ?? 7.5, set: set ?? 17, cloud: !!cloud };
  }, [kn, deg, hour, rise, set, cloud]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    let raf = 0;
    let vis = true;
    let last = 0;
    const stars = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random() * 0.5, p: Math.random() * 6, r: 0.5 + Math.random() * 0.9 }));
    const clouds = Array.from({ length: 5 }, (_, i) => ({ x: Math.random(), y: 0.12 + i * 0.07, s: 0.6 + Math.random() * 0.6 }));
    const parts = Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random(), l: 0.5 + Math.random(), p: Math.random() * 6 }));
    const size = () => {
      const r = cv.getBoundingClientRect();
      const d = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(r.width * d));
      cv.height = Math.max(1, Math.round(r.height * d));
    };
    const draw = (t) => {
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (!w) return;
      const s = cv.width / w;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      const { kn: k, deg: dg, hour: hr, rise, set, cloud } = st.current;
      const sk = skyAt(hr, rise, set, cloud);
      // tek renk geçiş (Seyhun 2026-12-17 "üst tarafın arka planı tek renk olsun, açıktan koyuya"): ufuk, dalga, pus yok;
      // gökyüzü renginden aşağıda kutuların derin lacivertine yumuşakça iner
      const hz = h * 0.56;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, sk.top);
      g.addColorStop(1, "#0d3552");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // gece sönük, yavaş parlayan yıldızlar (bulutluda yok)
      if (sk.d < 0.9 && !cloud) {
        for (const z of stars) {
          ctx.fillStyle = `rgba(255,255,255,${(1 - sk.d) * (0.25 + 0.3 * Math.abs(Math.sin(t * 0.6 + z.p)))})`;
          ctx.beginPath();
          ctx.arc(z.x * w, z.y * hz, z.r, 0, 7);
          ctx.fill();
        }
      }
      // bulutluysa rüzgârla kayan yumuşak bulutlar
      if (cloud) {
        for (const c of clouds) {
          const cx = (((c.x + t * (0.004 + k * 0.0006)) % 1.4) - 0.2) * w;
          const cy = c.y * hz;
          const r = w * 0.22 * c.s;
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          rg.addColorStop(0, `rgba(255,255,255,${0.1 + 0.1 * sk.d})`);
          rg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = rg;
          ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
      }
      // rüzgâr çizgileri: gittiği yöne, hızı rüzgârla; sayısı rüzgârla artar
      const a = (((dg + 180) % 360) * Math.PI) / 180;
      const vx = Math.sin(a);
      const vy = -Math.cos(a) * 0.35;
      const nn = Math.hypot(vx, vy) || 1;
      const ux = vx / nn;
      const uy = vy / nn;
      const v = (18 + k * 7) * (w / 400);
      const cnt = Math.min(parts.length, Math.round(10 + k * 2.4));
      ctx.lineCap = "round";
      ctx.lineWidth = 1.4;
      for (let i = 0; i < cnt; i++) {
        const p = parts[i];
        p.x += (ux * v) / 30 / w;
        p.y += (uy * v) / 30 / h;
        if (p.x < -0.1 || p.x > 1.1 || p.y < -0.1 || p.y > 1.1) {
          p.x = ux < 0 ? 1.05 : -0.05;
          p.y = Math.random();
          if (Math.abs(uy) > Math.abs(ux)) {
            p.x = Math.random();
            p.y = uy < 0 ? 1.05 : -0.05;
          }
        }
        const len = (14 + k * 2) * p.l * (w / 400);
        const px = p.x * w;
        const py = p.y * h + Math.sin(t + p.p) * 3;
        ctx.strokeStyle = `rgba(255,255,255,${0.1 + 0.16 * Math.abs(Math.sin(t * 0.8 + p.p))})`;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - ux * len, py - uy * len);
        ctx.stroke();
      }
    };
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (!vis || document.hidden || now - last < 33) return; // ~30 kare/sn yeter, pil için
      last = now;
      draw(now / 1000);
    };
    size();
    const ro = new ResizeObserver(() => {
      size();
      draw(performance.now() / 1000);
    });
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => (vis = e.isIntersecting));
    io.observe(cv);
    if (reduced()) draw(0);
    else raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);
  return <canvas ref={ref} className="dz-sea" aria-hidden="true" />;
}

// ─── Sayfa ───
export function Deniz({ inbox, onInbox }) {
  const T = useT();
  const h = useHesap();
  const now = useNow(60000);
  const hour = now.getHours() + now.getMinutes() / 60;
  const wx = useDenizHava();
  const card = useSimdi({ inbox, onInbox });
  const { plans, members, fitOthers } = useData();
  const today = todayStr();
  const todayList = dayPlans(plans, today);
  const steps = card?.race ? todayList.filter((p) => raceLinked(p, card.race)) : [];
  const skip = new Set(steps.map((p) => p.id));
  // Günün işi kartında gösterilen plan Bugün kutusunda tekrar yok (Seyhun 2026-12-17 "gereksiz tekrar"); başka plan kalmazsa kutu da yok
  const inCard = (p) => !!card?.t && card.t.includes(p.title || "Plan") && (!p.time || card.t.startsWith(p.time.slice(0, 5)));
  const rest = todayList.filter((p) => !skip.has(p.id) && !inCard(p));
  const todayIds = new Set(todayList.map((p) => p.id));
  const waiting = (inbox.list || []).filter((x) => !(x.tag || "").startsWith("summary-") && !((x.tag || "").startsWith("remind-") && todayIds.has(x.tag.slice(7))));
  const fit = useMemo(() => fitDays(plans, fitOthers || [], members, h.profile?.uid), [plans, fitOthers, members, h.profile?.uid]);
  const fw = fitWeek(fit, today);
  const sport = !!h.athletes;
  const admin = isVeloraAdmin(h.profile?.email);
  return (
    <div className="dz">
      <SeaCanvas kn={wx.kn} deg={wx.deg} hour={hour} rise={wx.rise} set={wx.set} cloud={wx.cloud} />
      <section className="dz-top">
        <Hero wx={wx} />
        {(card || rest.length > 0) && (
          <div className="dz-day">
            <Focus card={card} steps={steps} />
            {rest.length > 0 && <Bugun list={rest} nowH={hour} head={!!card} />}
          </div>
        )}
      </section>
      <div className="dz-grid">
        {waiting.length > 0 && <Bekleyen list={waiting} onOpen={onInbox} />}
        {sport && <Yoklama today={today} />}
        {fw.n > 0 && <Fitness fw={fw} today={today} />}
        {sport && h.owner && <Aidat />}
        {sport && <Yaris card={card} admin={admin} today={today} />}
        {admin && <Hesaplar />}
        <section className="dz-t dz-apps" aria-label={T("Uygulamalar")} style={{ "--i": 8 }}>
          <span className="dz-k">{T("Uygulamalar")}</span>
          <Vitrin kare yonet={h.owner || h.coach} profile={h.profile} en={h.owner} />
        </section>
      </div>
    </div>
  );
}

function Hero({ wx }) {
  const T = useT();
  const k = useCount(wx.kn ?? null);
  if (wx.kn == null)
    return (
      <div className="dz-wx">
        <div className="dz-hero dz-sk" aria-hidden="true">
          <i className="dz-sk-big" />
          <i className="dz-sk-l" />
        </div>
      </div>
    );
  return (
    <div className="dz-wx">
      <Link href="/weather" className="dz-hero" data-press aria-label={`${T("Hava")}: ${wx.kn} knot ${wx.name}`}>
        <span className="dz-place">{wx.place ? `${T("Hava")} · ${wx.place}` : T("Hava")}</span>
        <span className="dz-kn num">
          {k}
          <small>kn</small>
        </span>
        {/* yön ve sağanak rakamın altında, küçük, iki satır (Seyhun 2026-12-17 "hamle değil sağanak; grafiğin altına uzuyor") */}
        <span className="dz-wl">
          {wx.deg != null && (
            <svg viewBox="0 0 24 24" width="14" height="14" style={{ transform: `rotate(${wx.deg + 180}deg)` }} aria-hidden="true">
              <path d="M12 20V5M6 11l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {T(wx.name)}
        </span>
        <span className="dz-wl2">{[wx.t != null ? `${wx.t}°` : "", wx.gust != null && wx.gust > wx.kn ? T("sağanak {n}", { n: wx.gust }) : ""].filter(Boolean).join(" · ")}</span>
      </Link>
      {wx.rows.length > 0 && <MiniRuzgar rows={wx.rows} obs={wx.obs} real={wx.real} />}
    </div>
  );
}

// Günün rüzgârı (Seyhun 2026-12-17 "grafiği görmek istiyorum… beklenen ve gerçekleşen; çok detaylı olmasın"): 06–24 arası
// beyaz ince çizgi + yumuşak alan = tahmin, noktalı = sağanak, turuncu çizgi ve noktalar = ölçülen, kesik dikey = şimdi. Dokununca Hava.
function useBoxW() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
function MiniRuzgar({ rows, obs, real }) {
  const T = useT();
  const [ref, W] = useBoxW();
  const now = useNow(60000);
  const H = 116;
  const top0 = 12;
  const bot = H - 20;
  const pts = rows.filter((r) => +r.hh >= H0 && r.wind != null).map((r) => ({ x: +r.hh, w: r.wind, g: r.gust ?? r.wind }));
  const ob = (obs || []).filter((o) => +o.hh >= H0).map((o) => ({ x: +o.hh, w: o.wind }));
  const max = Math.max(10, ...pts.map((p) => p.g), ...ob.map((o) => o.w)) * 1.12;
  const X = (hh) => ((hh - H0) / (H1 - 1 - H0)) * W;
  const Y = (k) => bot - (k / max) * (bot - top0);
  const line = (a, key) => a.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)} ${Y(p[key]).toFixed(1)}`).join(" ");
  const nowH = now.getHours() + now.getMinutes() / 60;
  const peak = pts.reduce((m, p) => (p.w > (m?.w ?? -1) ? p : m), null);
  return (
    <Link href="/weather" className="dz-chart" ref={ref} aria-label={T("Bugünün rüzgârı")}>
      {W > 0 && pts.length > 1 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <defs>
            <linearGradient id="dzA" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".32" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.5, 1].map((f) => (
            <line key={f} x1="0" x2={W} y1={Y(max * f * 0.85)} y2={Y(max * f * 0.85)} stroke="#fff" strokeOpacity=".08" />
          ))}
          <path d={`${line(pts, "w")} L${X(pts.at(-1).x)} ${bot} L${X(pts[0].x)} ${bot}Z`} fill="url(#dzA)" className="dz-ch-a" />
          <path d={line(pts, "g")} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.2" strokeDasharray="2 4" strokeLinecap="round" />
          <path d={line(pts, "w")} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="1.8" strokeLinejoin="round" pathLength="1" className="dz-ch-l" />
          {ob.length > 1 && <path d={line(ob, "w")} fill="none" stroke="#ffb38a" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" pathLength="1" className="dz-ch-l" />}
          {ob.map((o, i) => (
            <circle key={o.x} cx={X(o.x)} cy={Y(o.w)} r={i === ob.length - 1 ? 3.6 : 2} fill="#ffb38a" className={i === ob.length - 1 ? "dz-ch-now" : ""} />
          ))}
          {nowH >= H0 && nowH <= H1 - 1 && <line x1={X(nowH)} x2={X(nowH)} y1={top0 - 6} y2={bot} stroke="#fff" strokeOpacity=".5" strokeDasharray="2 3" />}
          {peak && (
            <text x={Math.min(W - 4, Math.max(14, X(peak.x)))} y={Y(peak.w) - 7} textAnchor="middle" className="dz-ch-pk">
              {Math.round(peak.w)}
            </text>
          )}
          {[6, 12, 18, 23].map((hh) => (
            <text key={hh} x={hh === 6 ? 0 : hh === 23 ? W : X(hh)} y={H - 4} textAnchor={hh === 6 ? "start" : hh === 23 ? "end" : "middle"} className="dz-ch-h">
              {String(hh).padStart(2, "0")}
            </text>
          ))}
        </svg>
      )}
      <span className="dz-ch-lg">
        <i />
        {T("tahmin")}
        {ob.length > 0 && (
          <>
            <i data-o="1" />
            {real ? T("ölçülen {s}", { s: `${real}:00` }) : T("ölçülen")}
          </>
        )}
      </span>
    </Link>
  );
}

// Günün tek işi: canlı yarış, sert rüzgâr, çok iş, antrenman (Başlat), fitness, yakın yarış, sıradaki plan; yoksa "Bugün boş" + Plan
function Focus({ card, steps }) {
  const T = useT();
  const router = useRouter();
  const { open: openPlan } = usePlanOpen();
  if (!card) return null;
  const go = () => (card.on ? card.on() : card.href && router.push(card.href));
  const kick = card.kick || T(card.dot ? "Canlı" : card.cls === "al" ? "Dikkat" : card.cls === "am" ? "Bekleyen" : card.go === "Başlat" ? "Sıradaki antrenman" : "Şimdi");
  const low = (x) => String(x || "").trim().toLocaleLowerCase("tr-TR");
  const rows = card.race
    ? steps
        .map((p) => {
          const t = String(p.title || "").trim();
          return { p, t: low(t).startsWith(low(card.race.name)) ? t.slice(card.race.name.trim().length).replace(/^[\s:·–-]+/, "") : t };
        })
        .filter((x) => x.t)
    : [];
  return (
    <div className={`dz-focus ${card.cls === "al" ? "dz-al" : ""}`}>
      <span className="dz-kick">
        {card.dot && <i className="dz-dot" aria-hidden="true" />}
        {kick}
      </span>
      <b className="dz-ft">{card.t}</b>
      {card.s && <span className="dz-fs">{card.s}</span>}
      {rows.length > 0 && (
        <div className="dz-steps">
          {rows.map(({ p, t }) => (
            <button key={p.id} type="button" onClick={() => openPlan(p)} data-press>
              <span className="num">{p.time ? p.time.slice(0, 5) : T("Gün boyu")}</span>
              <b>{t}</b>
            </button>
          ))}
        </div>
      )}
      {card.go && !card.end && (
        <button type="button" className="dz-btn" data-press onClick={go}>
          {T(card.go === "Başlat" ? "Antrenmanı başlat" : card.go)}
        </button>
      )}
      {card.end && (
        <div className="dz-btns">
          <button type="button" className="dz-btn" data-press onClick={go}>
            {T(card.go)}
          </button>
          <button type="button" className="dz-btn dz-btn-end" data-press onClick={() => router.push(card.end)}>
            {T("Bitir")}
          </button>
        </div>
      )}
    </div>
  );
}

// Bugün: günün diğer planları, üst bölümün içinde kutusuz (Seyhun 2026-12-17 "plan kısmının arka planını yapmayalım"; plan yoksa hiç çıkmaz).
// C · Şimdi büyük (Seyhun 2026-12-20, örnek https://claude.ai/artifact/5uM8uWeETSWuzJAA467cki): üstte günün işi kartı yoksa süren plan
// (yoksa sıradaki) büyük yazıyla öne çıkar: süren planda ilerleme çubuğu, başlangıç, "x dk kaldı", bitiş; diğer planlar altında sade liste.
// Dokununca plan (ana hesapta fitness planı Fitness sayfası).
const hm = (x) => `${String(Math.floor(x)).padStart(2, "0")}:${String(Math.round((x % 1) * 60) % 60).padStart(2, "0")}`;
function Bugun({ list, nowH, head }) {
  const T = useT();
  const { open: openPlan } = usePlanOpen();
  const { owner } = useHesap();
  const router = useRouter();
  const today = todayStr();
  const open = (p) => (owner && isFit(p) ? router.push(`/fitness?sporcular=1&gun=${today}`) : openPlan(p));
  const end = (p) => Math.max(hOf(p.endTime) ?? hOf(p.time) + (p.durationMin ? p.durationMin / 60 : isTraining(p) ? 2 : 1), hOf(p.time) + 0.5);
  const live = (p) => hOf(p.time) != null && nowH >= hOf(p.time) && nowH < end(p);
  const past = (p) => hOf(p.time) != null && nowH >= end(p);
  const lead = head ? null : list.find(live) || list.find((p) => hOf(p.time) != null && hOf(p.time) > nowH) || null;
  const rows = list.filter((p) => p !== lead);
  const left = (m) => (m < 60 ? T("{n} dk", { n: m }) : m % 60 ? T("{h} sa {m} dk", { h: Math.floor(m / 60), m: m % 60 }) : T("{n} sa", { n: m / 60 }));
  return (
    <section className="dz-bugun" aria-label={T("Bugün")}>
      {lead && <Lead p={lead} on={live(lead)} nowH={nowH} end={end(lead)} left={left} onOpen={() => open(lead)} />}
      {rows.length > 0 && (
        <>
          {!lead && <span className="dz-kick">{T(head ? "Bugün ayrıca" : "Bugün")}</span>}
          <div className="dz-pl dz-pl-u">
            {rows.slice(0, 5).map((p) => (
              <button key={p.id} type="button" data-press onClick={() => open(p)} className={live(p) ? "on" : past(p) ? "past" : ""}>
                <span className="num">{p.time ? p.time.slice(0, 5) : T("Gün boyu")}</span>
                <b>{p.title || T("Plan")}</b>
                {p.place && <small>{p.place}</small>}
              </button>
            ))}
            {rows.length > 5 && (
              <Link href="/calendar" className="dz-more">
                {T("+{n} plan", { n: rows.length - 5 })}
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function Lead({ p, on, nowH, end, left, onOpen }) {
  const T = useT();
  const st = hOf(p.time);
  const title = p.title || T("Plan");
  const big = title;
  const kick = on ? [T("Şimdi"), p.place].filter(Boolean).join(" · ") : `${T("Sıradaki")} · ${T("{s} sonra", { s: left(Math.max(1, Math.round((st - nowH) * 60))) })}`;
  const pct = on ? Math.min(100, Math.max(2, ((nowH - st) / (end - st)) * 100)) : 0;
  return (
    <button type="button" className={`dz-lead${on ? " on" : ""}`} data-press onClick={onOpen}>
      <span className="dz-kick">
        {on && <i className="dz-dot" aria-hidden="true" />}
        {kick}
      </span>
      <b className="dz-lt">{big}</b>
      {on ? (
        <>
          <span className="dz-prog" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </span>
          <span className="dz-pt num">
            <span>{p.time.slice(0, 5)}</span>
            <span>{T("{s} kaldı", { s: left(Math.max(1, Math.round((end - nowH) * 60))) })}</span>
            <span>{hm(end)}</span>
          </span>
        </>
      ) : (
        <span className="dz-ls num">{[p.time.slice(0, 5), p.place].filter(Boolean).join(" · ")}</span>
      )}
    </button>
  );
}

function Bekleyen({ list, onOpen }) {
  const T = useT();
  const n = useCount(list.length);
  return (
    <button type="button" className="dz-t" data-press onClick={onOpen} style={{ "--i": 1 }}>
      <span className="dz-k">{T("Bekleyen")}</span>
      <span className="dz-bub" aria-hidden="true">
        <i />
        <i />
      </span>
      <b className="dz-v num">{n}</b>
      <small className="dz-s">{list[0]?.title}</small>
    </button>
  );
}

// Yoklama: bugün alındıysa gelen sayısı; bugün antrenman var ama alınmadıysa "—" ve saati; yoksa son yoklamalı gün
function Yoklama({ today }) {
  const T = useT();
  const { plans } = useData();
  const train = useLastTrainingDz(plans, today);
  const tr = dayPlans(plans, today).find(isTraining);
  const got = train?.date === today;
  const n = useCount(got || !tr ? train?.n ?? 0 : 0);
  if (!got && !tr && !train) return null;
  const href = got || tr ? attHref(today, today) : `/athletes/attendance?gun=${train.date}`;
  return (
    <Link href={href} className="dz-t" data-press style={{ "--i": 2 }}>
      <span className="dz-k">{got || tr ? T("Yoklama · bugün") : `${T("Yoklama")} · ${T(train.when)}`}</span>
      <b className="dz-v num">{got || !tr ? n : "—"}</b>
      <small className="dz-s">{got || !tr ? T("kişi geldi") : tr.time ? T("{s}'te alınacak", { s: tr.time.slice(0, 5) }) : T("alınacak")}</small>
    </Link>
  );
}

function Fitness({ fw, today }) {
  const T = useT();
  const w = useFill(Math.round((fw.done / fw.n) * 100));
  return (
    <Link href={`/fitness?sporcular=1&gun=${today}`} className="dz-t" data-press style={{ "--i": 3 }}>
      <span className="dz-k">{T("Fitness · bu hafta")}</span>
      <b className="dz-v num">
        {fw.done}
        <small>/{fw.n}</small>
      </b>
      <span className="dz-bar">
        <i style={{ width: `${Math.max(w, 2)}%` }} />
      </span>
    </Link>
  );
}

// Aidat: bu ay ödemeyen (onay bekleyen varsa o); halka ödeyenlerle dolar. Herkes ödediyse çizilmez.
function Aidat() {
  const T = useT();
  const orgId = useHesap().profile?.orgId;
  const ym = todayStr().slice(0, 7);
  const [sum, setSum] = useState(() => readSum().dues || null);
  useEffect(() => {
    if (!orgId) return;
    let live = true;
    Promise.all([getDoc(doc(db, "orgs", orgId, "dues", "settings")), getDoc(doc(db, "orgs", orgId, "dues", ym))])
      .then(([c, m]) => {
        const next = duesLive(c.data(), m.data(), ym, readSum().dues);
        if (!live || !next) return;
        saveSum("dues", next);
        setSum(next);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [orgId, ym]);
  const ok = !!clubDues(sum, ym);
  const left = ok ? Math.max(0, sum.count - sum.paidCount) : 0;
  const big = ok ? (sum.pending > 0 ? sum.pending : left) : 0;
  const n = useCount(big);
  const pct = useFill(ok && sum.count ? sum.paidCount / sum.count : 0);
  if (!ok) return null;
  const C = 2 * Math.PI * 24;
  return (
    <Link href="/dues" className="dz-t" data-press style={{ "--i": 4 }}>
      <span className="dz-k">{T("Aidat")}</span>
      <svg className="dz-ring" viewBox="0 0 60 60" aria-hidden="true">
        <circle cx="30" cy="30" r="24" className="bg" />
        <circle cx="30" cy="30" r="24" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 30 30)" />
      </svg>
      <b className="dz-v num">{n}</b>
      <small className="dz-s">{sum.pending > 0 ? T("onay bekliyor") : `${T("ödemedi")} · ${sum.paidCount}/${sum.count}`}</small>
    </Link>
  );
}

// Yarış: Şimdi kartındaki yarış dışında sıradaki yarış (kaç gün, ad); yarın/bugün ise Yarış Yönet; takipte başka yarış varsa satırı
function Yaris({ card, admin, today }) {
  const T = useT();
  const race = useRaceHome();
  const takip = useTakip(60e3);
  const { profile } = useHesap();
  const cur = card?.race || null;
  const open = (race.open || []).filter((x) => x?.startDate && (x.endDate || x.startDate) >= today && x.id !== cur?.id && !sameRace(cur, x));
  const nx = open.sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const d = nx ? Math.max(0, Math.round((Date.parse(`${nx.startDate}T12:00`) - Date.parse(`${today}T12:00`)) / 864e5)) : null;
  const n = useCount(d ?? 0);
  const fill = useFill(d != null ? Math.max(0.04, 1 - Math.min(d, 90) / 90) : 0);
  const tk = takip.find((t) => !sameRace(cur, t) && cur?.id !== t.id && !(nx && sameRace(t, nx)));
  if (!nx && !tk) return null;
  const tom = new Date(Date.parse(`${today}T12:00`) + 864e5).toLocaleDateString("sv-SE");
  const href = nx ? (admin && nx.startDate <= tom ? `/yaris?r=${nx.id}` : `/athletes/races/${nx.id}`) : takipHref(profile, tk.id);
  return (
    <Link href={href} className="dz-t dz-yar" data-press style={{ "--i": 5 }}>
      <span className="dz-k">{T(nx ? "Sıradaki yarış" : tk.live ? "Canlı yarış" : "Takipte")}</span>
      {nx ? (
        <>
          <b className="dz-v num">{d === 0 ? T("Bugün") : d === 1 ? T("Yarın") : n}{d > 1 && <small>{T("gün")}</small>}</b>
          <small className="dz-s">{nx.name || T("Yarış")}</small>
          <span className="dz-bar">
            <i style={{ width: `${fill * 100}%` }} />
          </span>
        </>
      ) : (
        <b className="dz-ft2">{tk.name}</b>
      )}
      {nx && tk && <small className="dz-s dz-tk">{`${T(tk.live ? "Canlı" : "Takipte")} · ${tk.name}`}</small>}
    </Link>
  );
}

// Hesaplar: banka + nakit toplamı (sayarak gelir), altında nakit ve açık fatura; banka yoksa açık faturalar
function Hesaplar() {
  const T = useT();
  const m = useMoney();
  const orgId = useHesap().profile?.orgId;
  const list = useOpenInvoices(orgId, true);
  const inv = list ? invoiceTile(list, todayStr()) : null;
  const nInv = inv ? parseInt(inv.sub, 10) || 1 : 0;
  const total = m.bank ? (m.bank.bankTL || 0) + (m.bank.kasa || 0) : null;
  const v = useCount(total != null ? Math.round(total) : nInv);
  if (m.bank)
    return (
      <Link href="/mail" className="dz-t" data-press style={{ "--i": 6 }}>
        <span className="dz-k">{T("Hesaplar")}</span>
        <b className="dz-v dz-v-m num">{tl(v)}</b>
        <small className="dz-s">
          {T("Nakit")} {tl(m.bank.kasa)}
          {nInv > 0 && <span className={inv?.warn ? "dz-warn" : ""}> · {T("{n} açık fatura", { n: nInv })}</span>}
        </small>
      </Link>
    );
  if (!inv) return null;
  return (
    <Link href="/receipts" className="dz-t" data-press style={{ "--i": 6 }}>
      <span className="dz-k">{T("Fatura")}</span>
      <b className="dz-v num">{v}</b>
      <small className={`dz-s ${inv.warn ? "dz-warn" : ""}`}>{T("açık")} · {inv.big}</small>
    </Link>
  );
}

// Son yoklamalı antrenman (SahneHome useLastTraining ile aynı; SahneHome bu dosyayı içe aktardığı için döngü olmasın diye burada)
function useLastTrainingDz(plans, today) {
  const [t, setT] = useState(() => readSum().train || null);
  useEffect(() => {
    let live = true;
    loadAthletes()
      .then(({ athletes }) => {
        if (!live) return;
        const next = lastTraining(athletes, plans, today);
        saveSum("train", next);
        setT(next);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [plans, today]);
  return t;
}

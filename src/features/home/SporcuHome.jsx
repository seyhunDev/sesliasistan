"use client";

import { TakipSatir } from "@/features/liveScreen/Takip";
import "@/features/liveScreen/takip.css";
import "./sporcu.css";
import "./pano.css";
import "./kagit.css";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHesap } from "@/features/auth/useHesap";
import { useBilgiDoc } from "@/features/bilgi/bilgiStore";
import { useAdd } from "@/features/add/AddProvider";
import { useData } from "@/features/data/DataProvider";
import { monthOf, useMyAttendance } from "@/features/athletes/myAttendance";
import { daysTo, upcoming, useMyRaces } from "@/features/athletes/myRaces";
import { markStart } from "@/features/fitness/guideVoice";
import { Pic } from "@/features/fitness/FitWorkout";
import "@/features/fitness/athleteFit.css";
import { liveHead } from "@/features/liveScreen/fonts";
import { useWeather } from "@/features/weather/useWeather";
import { dayHours, nowOf, windName } from "@/features/weather/weather";
import { WindArrow } from "@/features/weather/WxPanel";
import { useNow } from "@/hooks/useNow";
import { athleteNext, statusOf } from "@/lib/fitness/model";
import { nextChunk, pathStats } from "@/lib/englishChunkStudy";
import { DECK_KEY, cachedDeck } from "@/lib/englishWords";
import { dayPlans } from "@/lib/homeTiles";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { InboxSheet, useInbox } from "./Inbox";
import { DersCard } from "./DersCard";
import { SahneTop, SporcuAdd, SporcuMenu } from "./SporcuMenu";
import { SporcuHava } from "./SahneHome";
import { SailDay } from "./SailDay";
import { OtoKatil } from "./OtoKatil";
import { useStill } from "./Vitrin";
import { lastChunk } from "@/features/words/EnHome";

// SPORCU ANA SAYFASI · "Sahne" (Seyhun 2026-11-25 "tamamen farklı, profesyonel, modern"; A seçti; örnek velora-tarama/sporcu-ana-yeni.html):
// Fitness Sahne ile aynı dil: koyu zemin, dar dev başlıklar (Barlow Condensed), tek vurgu limon sarısı. Telefon önce; iPad'de iki sütun (sporcu.css).
// Günün sırası, bugün ne varsa o üstte (Seyhun 2026-11-25 "fitness varsa fitness öncelikli"; "serbest günde tekne ekranına gerek yok"):
// · fitness varsa en üstte fitness dev kartı; antrenman da varsa hemen altında antrenman dev kartı (içinde Tekne ekranı)
// · yalnız antrenman varsa en üstte antrenman kartı (içinde Tekne ekranı)
// · ikisi de yoksa (serbest gün) dev kart ve Tekne ekranı hiç yok; yarış/İngilizce/kutular yukarı çıkar
// Sonra kayıtlı yarış kendi kartında (kaç gün kaldı büyük; /api/my-races), İngilizce yatay kart, kutular. Bekleyen yok (Seyhun 2026-11-25 "zaten takvim var").
// Üst çubuk: ☰ menü · tarih · ＋ · zil · profil, hepsi aynı yuvarlak düğme; menü ve + Ekle koyu (SporcuMenu.jsx). Asistan yok.
// 2026-11-28 YENİ TASARIM (Seyhun "sporcu ana ekranın da tasarımını yenileyelim"; örnek https://claude.ai/artifact/UuzwkxoGUEy1Q6uabvLj61 v4 onaylandı):
// yönetim paneliyle aynı lacivert ve tek mavi (pano.css .pro; sporcuya özel sp-* kuralları pano.css sonunda).
// Telefonda sıra: fitness (varsa) · Katıl · Velora Sailing senaryosu · İngilizce sıradaki kalıp · Yarışım · kutular.
// iPad'de sol sütun Katıl + kutular + hava, sağ sütun Sailing + İngilizce + Yarışım.
// Katıl kartında yazı yok (Seyhun "her yerde antrenman yazıyor… sadece katıl, güzel bir butonla"): arkada sakin tekne videosu
// (public/vitrin/katil.mp4, Sailing'in tekne çizimleriyle 20 sn döngü), ortada tek düğme. Yönet günü başlattıysa "Katıl", yalnız antrenman varsa "Tekne ekranı".
const pad = (n) => String(n).padStart(2, "0");
const noSub = () => () => {};
const readDeck = () => {
  try {
    return localStorage.getItem(DECK_KEY) || "";
  } catch {
    return "";
  }
};
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const durText = (m) => (!m ? "" : m >= 60 ? `${Math.round((m / 60) * 10) / 10} sa` : `${m} dk`);

export function SporcuHome() {
  const inbox = useInbox();
  const setSheet = inbox.setOpen;
  const [menu, setMenu] = useState(false);
  const [add, setAdd] = useState(false);
  const now = useNow(60000);
  const tr = useTraining(now);
  const fit = useTodayFit();
  // Yönet'te gün başlatıldıysa (kanal açık) Tekne ekranı her gün görünür (Seyhun 2026-11-25 "bugün antrenman olmadığı için katılma düğmesi
  // gözükmüyor"): antrenman kartında "Katıl", antrenman yoksa en üstte ayrı Katıl kartı. Kanal kapanınca kaybolur.
  const { profile } = useAuth();
  const kanal = useBilgiDoc(profile?.orgId || "", "ekran")?.kanal;
  const live = kanal?.open ? kanal : null;
  // Gidecek sayfası olmayan bildirime dokununca (/?bildirim=1) zil penceresi açılır
  useEffect(() => {
    if (!/[?&]bildirim=1/.test(window.location.search)) return;
    setSheet(true);
    window.history.replaceState(null, "", "/");
  }, [setSheet]);
  useEffect(() => {
    document.body.classList.add("sh-body", "sh-pro", "sh-kg");
    return () => document.body.classList.remove("sh-body", "sh-pro", "sh-kg");
  }, []);
  return (
    <>
      <main data-theme="light" className={`sh pro sp kg ${liveHead.variable}`} data-home-sporcu>
        <SahneTop inbox={inbox} onInbox={() => setSheet(true)} onMenu={() => setMenu(true)} onAdd={() => setAdd(true)} />
        <Hello tr={tr} now={now} />
        <SporcuTakip />
        <div className="sp-grid">
          <div className="sp-a">
            {fit && <FitHero fit={fit} />}
            {(live || tr) && <Katil live={!!live} />}
            <Tiles />
            <SporcuHava />
          </div>
          <div className="sp-b">
            <SailDay />
            <EnCard />
            <RaceCard />
          </div>
        </div>
      </main>
      <InboxSheet inbox={inbox} open={inbox.open} onClose={() => setSheet(false)} />
      <SporcuMenu open={menu} onClose={() => setMenu(false)} />
      <SporcuAdd open={add} onClose={() => setAdd(false)} />
      {live && <OtoKatil key={live.id} kanal={live} />}
    </>
  );
}

// Takibe açık yarış (Yarış Yönet › Takip): yalnız sporcunun Yarışlarım'daki yarışları (elle kayıt ya da sporcu listesinde adı; /api/my-races)
function SporcuTakip() {
  const races = useMyRaces();
  const only = useMemo(() => new Set((races || []).map((r) => r.id)), [races]);
  if (!only.size) return null;
  return <TakipSatir only={only} />;
}

// Selam ve tek satır hava (şimdi; bugün antrenman varsa onun saatindeki rüzgâr). Dokununca Hava sayfası.
function Hello({ tr, now }) {
  const { profile } = useHesap();
  const { w } = useWeather();
  const n = nowOf(w);
  const at = tr?.time && dayHours(w, todayStr())?.find((r) => r.hh === tr.time.slice(0, 2));
  const first = (profile?.name || "").trim().split(/\s+/)[0];
  return (
    <>
      <h1 className="sh-hi sh-c">
        {now.getHours() < 12 ? "Günaydın" : now.getHours() < 18 ? "Selam" : "İyi akşamlar"}
        {first ? <em> {first}</em> : null}
      </h1>
      {n && (
        <Link href="/weather" className="sh-wx" aria-label="Hava">
          <WindArrow dir={n.dir} size={16} color="#fff" />
          <b className="num">{Math.round(n.wind ?? 0)} kn</b>
          {n.dir != null && <span>{windName(n.dir)}</span>}
          <i />
          <b className="num">{Math.round(n.t ?? 0)}°</b>
          {at && tr.time > hm(now) && (
            <>
              <i />
              <span>
                {tr.time.slice(0, 5)}
                {"'te "}
                <b className="num">{Math.round(at.wind ?? 0)} kn</b>
              </span>
            </>
          )}
        </Link>
      )}
    </>
  );
}

// Bugünün antrenmanı (fitness hariç): sürmekte ya da sıradaki; yoksa bugünün son antrenmanı
function useTraining(now) {
  const { plans } = useData();
  const today = todayStr();
  return useMemo(() => {
    const day = dayPlans(plans, today).filter((p) => !p.fit && isTraining(p));
    const t = hm(now);
    return day.find((p) => !p.time || (p.endTime || "") > t || p.time >= t) || day.at(-1) || null;
  }, [plans, today, now]);
}

// Bugünün fitness antrenmanı (antrenörün hazırladığı): { p, fin, st, n (hareket), sets, go }; Başla doğrudan adım adım ekranı açar
export function useTodayFit() {
  const { profile } = useHesap();
  const { plans } = useData();
  const { openAdd } = useAdd();
  const today = todayStr();
  const nx = athleteNext(plans, profile?.uid, today);
  if (!nx?.today) return null;
  const p = nx.plan;
  const st = statusOf(p, today);
  const fin = st === "done" || st === "skip";
  const items = p.fit?.items || [];
  return {
    p,
    st,
    fin,
    n: items.length,
    sets: items.reduce((s, it) => s + (+it.sets || 0), 0),
    go: () => {
      if (!fin) markStart(p.id);
      openAdd({ edit: { kind: "plan", id: p.id } });
    },
  };
}
const fitKey = (f) => (f.fin ? (f.st === "done" ? "YAPILDI" : "ATLANDI") : `BUGÜN${f.p.time ? ` · ${f.p.time.slice(0, 5)}` : ""}`);

// Katıl kartı: yazı yok, arkada sakin tekne videosu, ortada tek düğme; bütün kart Tekne ekranını (/bilgi) açar
function Katil({ live }) {
  const still = useStill();
  return (
    <Link href="/bilgi" data-press className="sp-kat" aria-label={live ? "Katıl" : "Tekne ekranı"}>
      {still ? (
        <img className="sp-kat-v" src="/vitrin/katil.jpg" alt="" aria-hidden="true" />
      ) : (
        <video className="sp-kat-v" src="/vitrin/katil.mp4" poster="/vitrin/katil.jpg" autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
      )}
      <span className="sp-kat-go" data-live={live ? "1" : undefined}>
        {live && <i />}
        {live ? "Katıl" : "Tekne ekranı"}
      </span>
    </Link>
  );
}

// Bugün fitness varsa en üstte: "A · Enerji" kartı (Fitness sayfasıyla aynı): turuncu-pembe, ad, kısa satır, ilk hareketlerin fotoğrafları, beyaz büyük Başla
function FitHero({ fit }) {
  const items = (fit.p.fit?.items || []).filter((it) => !["warmup", "stretch"].includes(it.ex));
  const sub = [fit.n && `${fit.n} hareket`, fit.sets && `${fit.sets} set`, durText(fit.p.durationMin)].filter(Boolean).join(" · ");
  return (
    <section className="af-hero sp-fit" aria-label="Bugünün fitness antrenmanı">
      <button type="button" onClick={fit.go} className="block w-full text-left">
        <small className="af-k">{fitKey(fit)} · FITNESS</small>
        <b className="af-c af-nm">{fit.p.fit?.name || fit.p.title}</b>
        {sub && <p className="af-sb">{sub}</p>}
        {!fit.fin && items.length > 0 && (
          <span className="sp-fit-ph" aria-hidden="true">
            {items.slice(0, 4).map((it, i) => (
              <span key={i}>
                {i + 1}
                <Pic it={it} className="absolute inset-0 size-full" />
              </span>
            ))}
            {items.length > 4 && <span className="sp-fit-more">+{items.length - 4}</span>}
          </span>
        )}
      </button>
      <button type="button" data-press onClick={fit.go} className="af-go">
        {!fit.fin && <i aria-hidden="true" />}
        {fit.fin ? "Sonucu aç" : "Başla"}
      </button>
    </section>
  );
}

// Antrenman da varsa: fitness yatay tek kart
export function FitWide({ fit }) {
  return (
    <button type="button" data-press onClick={fit.go} className="sh-wide sh-fit">
      <span className="min-w-0 flex-1">
        <span className="sh-k">FITNESS · {fitKey(fit)}</span>
        <span className="sh-c sh-wide-t">{fit.p.fit?.name || fit.p.title}</span>
        <small>{[fit.n ? `${fit.n} hareket` : "", durText(fit.p.durationMin)].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="sh-wide-b">{fit.fin ? "Sonuç" : "Başla"}</span>
    </button>
  );
}

// İngilizce: sıradaki kalıp büyük, boşluğu birkaç saniyede bir kendiliğinden dolar (ilk üç örnek), altında Türkçesi; sağ üstte bölüm ilerlemesi,
// altta on çizgi ve Başla (doğrudan o kalıp: /english?k=kimlik). Sıradaki = kaldığın kalıp (öğrenilmediyse), yoksa Kalıplar'ın sıradakisi.
// Sporcunun destesi kendi cihazında (wordData: ana hesap dışındakiler localStorage), ana hesabın destesine karışmaz.
const tailOf = (c) => (c.tail ? (/^[?.!,]/.test(c.tail) ? c.tail : ` ${c.tail}`) : ".");
function EnCard() {
  const raw = useSyncExternalStore(noSub, readDeck, () => null); // sunucuda yok; cihazda deste metni
  const v = useMemo(() => {
    if (raw === null) return null;
    const deck = cachedDeck();
    const last = lastChunk();
    const c = last && deck?.chunks?.[last.id]?.st !== "known" ? last : nextChunk(deck, { today: todayStr(), path: "kalip" });
    if (!c) return null;
    return { c, fills: (c.fills || []).slice(0, 3), st: pathStats(deck, c.path || "kalip") };
  }, [raw]);
  if (!v) return null;
  const { c, fills, st } = v;
  const on = st.total ? Math.round((st.done / st.total) * 10) : 0;
  return (
    <Link href={`/english?k=${c.id}`} data-press className="sp-en">
      <span className="sp-en-k">
        <span>İngilizce · sıradaki kalıp</span>
        <em className="num">
          {st.done} / {st.total}
        </em>
      </span>
      <span className="sp-en-s" lang="en">
        {c.head}{" "}
        <span className="sp-sl" data-n={fills.length}>
          {fills.length ? fills.map((f) => <span key={f[0]}>{f[0]}</span>) : <span>…</span>}
        </span>
        {tailOf(c)}
      </span>
      <span className="sp-tr" data-n={fills.length}>
        {fills.length ? fills.map((f) => <span key={f[0]}>{f[2]}</span>) : <span>{c.tr}</span>}
      </span>
      <span className="sp-en-f">
        <span className="sp-dots" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} data-on={i < on ? "1" : undefined} />
          ))}
        </span>
        <span className="vt-go">Başla</span>
      </span>
    </Link>
  );
}

// Kayıtlı yarış (en yakını) kendi kartında: kaç gün kaldı büyük, adı, tarihi, yeri; dokununca Yarışlarım
const DAY = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" });
function RaceCard() {
  const races = useMyRaces();
  const r = upcoming(races)[0];
  if (!r) return null;
  const n = daysTo(r);
  const a = new Date(`${r.startDate}T12:00`);
  const b = new Date(`${r.endDate || r.startDate}T12:00`);
  const dates = r.endDate && r.endDate !== r.startDate ? (a.getMonth() === b.getMonth() ? `${a.getDate()}–${DAY.format(b)}` : `${DAY.format(a)} – ${DAY.format(b)}`) : DAY.format(a);
  return (
    <Link href="/my-races" data-press className="sp-race">
      <span className="sp-cd num">
        {n < 0 ? "ŞİMDİ" : n === 0 ? "BUGÜN" : n}
        {n > 0 && <small>gün</small>}
      </span>
      <span className="min-w-0 flex-1">
        <small>{n < 0 ? "Yarış sürüyor" : "Yarışım"}</small>
        <b>{r.name}</b>
        <small>{[dates, r.place, r.who?.length ? r.who.join(", ") : ""].filter(Boolean).join(" · ")}</small>
      </span>
    </Link>
  );
}

function Tiles() {
  const h = useHesap();
  const { tasks, myUid } = useData();
  const { recs } = useMyAttendance(h.kind);
  const m = recs?.[0] ? monthOf(recs[0]) : null;
  const open = (tasks || []).filter((t) => !t.done && !t.doneBy?.[myUid]).length;
  return (
    <div className="sh-tiles">
      <DersCard tile />
      <Link href="/my-attendance" data-press className="sh-tile">
        <span className="sh-k">{h.kind === "parent" ? "Yoklama" : "Yoklamam"}</span>
        <b className="sh-t num">{m?.rate != null ? `%${m.rate}` : "—"}</b>
        <small className="sh-s">{m?.rate != null ? `Bu ay · ${m.present} geldi` : "Bu ay kayıt yok"}</small>
      </Link>
      <Link href="/tasks" data-press className="sh-tile">
        <span className="sh-k">Görevler</span>
        <b className="sh-t num">{open}</b>
        <small className="sh-s">{open ? "bekliyor" : "hepsi tamam"}</small>
      </Link>
    </div>
  );
}

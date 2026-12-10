"use client";

import { TakipSatir, sameRace } from "@/features/liveScreen/Takip";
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
import { Layout } from "./SahneHome";
import { Fold, Simdi, takipHref, useHavaOzet } from "./Simdi";
import { useTakip } from "@/features/liveScreen/Takip";
import { usePlanOpen } from "@/features/athletes/usePlanOpen";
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
  const parent = profile?.kind === "parent";
  const simdi = <SporcuSimdi fit={fit} live={live} tr={tr} parent={parent} />;
  const folds = (
    <>
      <YarisFold />
      {fit && !parent && (
        <Fold id="sp-fit" title="Fitness" sum={`${fit.p.fit?.name || fit.p.title} · ${fit.fin ? (fit.st === "done" ? "yapıldı" : "atlandı") : "bugün"}`}>
          <FitWide fit={fit} />
        </Fold>
      )}
      <Fold id="sp-ders" title="Dersler" sum="Ders programı">
        <DersCard tile />
      </Fold>
      {!parent && (
        <Fold id="sp-en" title="İngilizce" sum="Sıradaki kalıp">
          <EnCard />
        </Fold>
      )}
      <YoklamaFold parent={parent} />
      {!parent && (
        <Fold id="sp-uyg-a" defOpen title="Uygulamalar" sum="Velora Sailing" wideOpen>
          <SailDay />
        </Fold>
      )}
    </>
  );
  return (
    <>
      <main data-theme="light" className={`sh pro sp kg ${liveHead.variable}`} data-home-sporcu>
        <SahneTop inbox={inbox} onInbox={() => setSheet(true)} onMenu={() => setMenu(true)} onAdd={() => setAdd(true)} />
        <Layout inbox={inbox} onInbox={() => setSheet(true)} folds={folds} simdi={simdi} bugun={<Gorevler />} />
      </main>
      <InboxSheet inbox={inbox} open={inbox.open} onClose={() => setSheet(false)} />
      <SporcuMenu open={menu} onClose={() => setMenu(false)} />
      <SporcuAdd open={add} onClose={() => setAdd(false)} />
      {live && <OtoKatil key={live.id} kanal={live} />}
    </>
  );
}

// YENİ DÜZEN (Seyhun 2026-12-09 "Yap", örnek 5vDXbnBDwJxsNiJeMe8y7W): sporcu/veli için Şimdi kartı. Sırayla:
// kendi yarışı canlı/bugün → büyük Yarış (veli: İzle) · Yönet günü başlattıysa ya da antrenman varsa Katıl videolu kart (veli: çocuğun antrenmanı)
// · kuvvetli rüzgâr · bitmemiş fitness · 7 gün içindeki yarış. Veli sayfasında Velora Sailing ve İngilizce yok (çocuğun hesabında).
function useMyTakip() {
  const races = useMyRaces();
  const takip = useTakip(60e3);
  const mine = new Set((races || []).map((r) => r.id));
  const list = takip.filter((r) => mine.has(r.id));
  return { races, list, cur: list.find((r) => r.live) || list.find((r) => r.today) || null };
}

function SporcuSimdi({ fit, live, tr, parent }) {
  const { profile } = useAuth();
  const { open: openPlan } = usePlanOpen();
  const { races, cur } = useMyTakip();
  const hava = useHavaOzet();
  let card = null;
  if (cur) {
    const s = [cur.name, cur.live && cur.now ? cur.now : cur.live ? "Canlı" : "Bugün"].filter(Boolean).join(" · ");
    card = parent ? { dot: !!cur.live, t: cur.name, s: cur.live ? `Canlı${cur.now ? ` · ${cur.now}` : ""}` : "Bugün", go: "İzle", href: takipHref(profile, cur.id) } : { cls: "big", dot: !!cur.live, t: "Yarış", s, go: "Gir", href: takipHref(profile, cur.id) };
  } else if (!parent && (live || tr)) return <Katil live={!!live} />;
  else if (hava?.bad) card = { cls: "al", t: `Kuvvetli rüzgâr · ${hava.kn} kn`, s: [hava.dir, hava.gust ? `hamle ${hava.gust} kn` : ""].filter(Boolean).join(" · "), go: "Hava", href: "/weather" };
  else if (parent && tr) card = { t: [tr.time ? tr.time.slice(0, 5) : "", tr.title || "Antrenman"].filter(Boolean).join(" · "), s: tr.place || "Bugün antrenman", go: "Aç", on: () => openPlan(tr) };
  else if (!parent && fit && !fit.fin) card = { t: `Fitness · ${fit.p.fit?.name || fit.p.title}`, s: [fit.p.time ? fit.p.time.slice(0, 5) : "", fit.n ? `${fit.n} hareket` : ""].filter(Boolean).join(" · "), go: "Başla", on: fit.go };
  else {
    const r = upcoming(races)[0];
    const n = r ? daysTo(r) : 99;
    if (r && n <= 7) card = { t: `${r.name} · ${n < 0 ? "sürüyor" : n === 0 ? "bugün" : n === 1 ? "yarın" : `${n} gün sonra`}`, s: r.place || "", go: "Gör", href: "/my-races" };
  }
  return <Simdi card={card} />;
}

// Yarışlarım satırı: takibe açık yarışlar (İzle) + en yakın kayıtlı yarış kartı
function YarisFold() {
  const { races, list: all, cur } = useMyTakip();
  // Şimdi kartındaki yarış (cur) burada tekrar yok (Seyhun 2026-12-10)
  const list = all.filter((x) => x !== cur);
  const r = upcoming(races).find((x) => !sameRace(cur, x));
  if (!r && !list.length) return null;
  const tk = list.find((x) => x.live) || list.find((x) => x.today);
  const sum = tk ? `${tk.live ? "Canlı" : "Bugün"} · ${tk.name}` : r ? `${r.name} · ${DAY.format(new Date(`${r.startDate}T12:00`))}` : "";
  return (
    <Fold id="sp-yaris" title="Yarışlarım" sum={sum}>
      {list.length > 0 && <TakipSatir only={new Set(list.map((x) => x.id))} detail={() => "/my-races"} />}
      {r && !list.some((t) => sameRace(t, r)) && <RaceCard race={r} />}
    </Fold>
  );
}

// Yoklama satırı (sporcu: Yoklamam, veli: Yoklama): bu ayın oranı; açınca sayfaya bağlantı
function YoklamaFold({ parent }) {
  const h = useHesap();
  const { recs } = useMyAttendance(h.kind);
  const m = recs?.[0] ? monthOf(recs[0]) : null;
  const t = parent ? "Yoklama" : "Yoklamam";
  return (
    <Fold id="sp-yok" title={t} sum={m?.rate != null ? `Bu ay %${m.rate} · ${m.present} geldi` : "Bu ay kayıt yok"}>
      <Link href="/my-attendance" data-press className="tk-row">
        <span className="tk-n">
          {t}
          <small>{m?.rate != null ? `Bu ay %${m.rate}` : "Bu ay kayıt yok"}</small>
        </span>
        <span className="tk-go">Aç</span>
      </Link>
    </Fold>
  );
}

// Bugün listesinin altında bekleyen görevler (varsa)
function Gorevler() {
  const { tasks, myUid } = useData();
  const open = (tasks || []).filter((t) => !t.done && !t.doneBy?.[myUid]);
  if (!open.length) return null;
  return (
    <Link href="/tasks" data-press className="tk-row">
      <span className="tk-n">
        Görevler
        <small>{open.slice(0, 2).map((t) => t.title).join(" · ")}</small>
      </span>
      <span className="tk-go">{open.length}</span>
    </Link>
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
function RaceCard({ race }) {
  const r = race;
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

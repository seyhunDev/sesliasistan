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
import { weekdayOf } from "@/lib/agenda";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { InboxSheet, useInbox } from "./Inbox";
import { SahneTop, SporcuAdd, SporcuMenu } from "./SporcuMenu";
import { Layout } from "./SahneHome";
import { Fold, Simdi, takipHref, useHavaOzet } from "./Simdi";
import { useTakipState } from "@/features/liveScreen/Takip";
import { usePlanOpen } from "@/features/athletes/usePlanOpen";
import { SailDay } from "./SailDay";
import { OtoKatil } from "./OtoKatil";
import { lastChunk } from "@/features/words/EnHome";
import { useT } from "@/features/i18n/LangProvider";
import { locale, t } from "@/lib/i18n";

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
const durText = (m) => (!m ? "" : m >= 60 ? t("{n} sa", { n: Math.round((m / 60) * 10) / 10 }) : t("{n} dk", { n: m }));

export function SporcuHome() {
  const T = useT();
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
        <Fold id="sp-fit" title="Fitness" sum={`${fit.p.fit?.name || fit.p.title} · ${T(fit.fin ? (fit.st === "done" ? "yapıldı" : "atlandı") : "bugün")}`}>
          <FitWide fit={fit} />
        </Fold>
      )}
      <DersFold />
      <YoklamaFold parent={parent} />
      {!parent && (
        <Fold id="sp-uyg-a" defOpen title="Uygulamalar" sum={`Velora Sailing · ${T("İngilizce")}`} wideOpen>
          <div className="kg-apps">
            <SailDay kare />
            <EnKare />
          </div>
        </Fold>
      )}
    </>
  );
  return (
    <>
      <main data-theme="light" className={`sh pro sp kg dz dzp ${liveHead.variable}`} data-home-sporcu>
        <SahneTop inbox={inbox} onInbox={() => setSheet(true)} onMenu={() => setMenu(true)} onAdd={parent ? () => setAdd(true) : null} />
        {parent ? <Layout inbox={inbox} onInbox={() => setSheet(true)} folds={folds} simdi={simdi} bugun={<Gorevler />} /> : <Sade fit={fit} live={live} tr={tr} />}
      </main>
      <InboxSheet inbox={inbox} open={inbox.open} onClose={() => setSheet(false)} />
      <SporcuMenu open={menu} onClose={() => setMenu(false)} />
      <SporcuAdd open={add} onClose={() => setAdd(false)} />
      {live && <OtoKatil key={live.id} kanal={live} />}
    </>
  );
}

// SADE SPORCU EKRANI (Seyhun 2026-12-10 "çok karışık… hepsini buton yapabiliriz… 8, 13, 17 yaşa uygun"; örnek https://claude.ai/artifact/Rz8bWvzygxCQhBjqj7Cwve "Yap"):
// en üstte günün tek büyük düğmesi (kendi yarışı bugün/canlı → mavi "Yarışa katıl"; kulüp antrenmanı ya da Yönet'te başlamış gün → yeşil "Katıl",
// içinde saat, yer, rüzgâr; ikisi de yoksa "Bugün antrenman yok" + sıradaki). Fitness bugün varsa "Başla". Sonra dört kare: Velora Sailing, İngilizce, Yoklamam, Derslerim.
// Bugün listesi, Bekleyen (eski okunmamış bildirimler "1 May" diye çıkıyordu), Hava satırı, Yarışlarım ve + yok; bildirimler zilde. Veli eski düzende.
const WD = { format: (d) => d.toLocaleDateString(locale(), { weekday: "long" }) };
function Sade({ fit, live, tr }) {
  const T = useT();
  return (
    <div className="sp-sade">
      <Gun live={live} tr={tr} />
      {fit && !fit.fin && (
        <button type="button" data-press onClick={fit.go} className="sp-mid">
          <b>
            Fitness<small>{fit.p.fit?.name || fit.p.title}</small>
          </b>
          <em>{T("Başla")}</em>
        </button>
      )}
      <p className="sp-lab">{T("Uygulamalar")}</p>
      <div className="kg-apps sp-apps">
        <SailDay kare />
        <EnKare />
        <YoklamaKare />
        <DersKare />
      </div>
    </div>
  );
}

function Gun({ live, tr }) {
  const T = useT();
  const { profile } = useAuth();
  const { plans } = useData();
  const { cur, ready } = useMyTakip();
  const hava = useHavaOzet();
  const today = todayStr();
  if (!ready) return <span className="sp-big sp-big-bos" aria-hidden="true" />;
  if (cur)
    return (
      <Link href={takipHref(profile, cur.id)} data-press className="sp-big race">
        <small>{[cur.name, T(cur.live ? "Canlı" : "Bugün")].join(" · ")}</small>
        <b>
          {cur.live && <i aria-hidden="true" />}
          {T("Yarışa katıl")}
        </b>
        {cur.now ? <span>{cur.now}</span> : null}
      </Link>
    );
  if (live || tr) {
    const wind = hava ? `${hava.kn} kn${hava.dir ? ` ${hava.dir}` : ""}` : "";
    return (
      <Link href="/bilgi" data-press className="sp-big">
        <small>{tr ? [T("Kulüp antrenmanı"), tr.time ? tr.time.slice(0, 5) : ""].filter(Boolean).join(" · ") : T("Antrenman başladı")}</small>
        <b>
          {live && <i aria-hidden="true" />}
          {T("Katıl")}
        </b>
        {tr?.place || wind ? <span>{[tr?.place, wind].filter(Boolean).join(" · ")}</span> : null}
      </Link>
    );
  }
  const next = (plans || [])
    .filter((p) => p.date > today && !p.fit && isTraining(p) && p.status !== "cancelled")
    .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")))[0];
  return (
    <div className="sp-quiet">
      <b>{T("Bugün antrenman yok")}</b>
      {next ? <span>{T("Sıradaki:")} {[WD.format(new Date(`${next.date}T12:00`)), next.time ? next.time.slice(0, 5) : ""].filter(Boolean).join(" ")}</span> : null}
    </div>
  );
}

function YoklamaKare() {
  const T = useT();
  const h = useHesap();
  const { recs } = useMyAttendance(h.kind);
  const m = recs?.[0] ? monthOf(recs[0]) : null;
  return (
    <Link href="/my-attendance" data-press className="kg-app">
      <span className="kg-art kg-art-w">
        <em className="num">{m?.rate != null ? `%${m.rate}` : "—"}</em>
      </span>
      <span className="kg-app-t">
        <b>{T("Yoklamam")}</b>
        <small>{m?.rate != null ? T("Bu ay {n} geldi", { n: m.present }) : T("Bu ay kayıt yok")}</small>
      </span>
    </Link>
  );
}

function DersKare() {
  const T = useT();
  const { lessons, myUid } = useData();
  const now = useNow(60000);
  const mine = (lessons || []).filter((l) => l.createdByUid === myUid);
  const t = hm(now);
  const list = mine.filter((l) => l.day === weekdayOf(todayStr())).sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  const cur = list.find((l) => l.start && l.end && l.start <= t && t < l.end);
  const nx = cur || list.find((l) => (l.start || "") > t);
  return (
    <Link href="/schedule" data-press className="kg-app">
      <span className="kg-art kg-art-w">
        <em className="num">{!mine.length ? "+" : nx?.start || "—"}</em>
      </span>
      <span className="kg-app-t">
        <b>{T("Derslerim")}</b>
        <small>{!mine.length ? T("Programını ekle") : nx ? `${cur ? `${T("Şimdi")} ` : ""}${nx.title || ""}` : T("Bugün ders yok")}</small>
      </span>
    </Link>
  );
}

// YENİ DÜZEN (Seyhun 2026-12-09 "Yap", örnek 5vDXbnBDwJxsNiJeMe8y7W): sporcu/veli için Şimdi kartı. Sırayla:
// kendi yarışı canlı/bugün → büyük Yarış (veli: İzle) · Yönet günü başlattıysa ya da antrenman varsa Katıl videolu kart (veli: çocuğun antrenmanı)
// · kuvvetli rüzgâr · bitmemiş fitness · 7 gün içindeki yarış. Veli sayfasında Velora Sailing ve İngilizce yok (çocuğun hesabında).
function useMyTakip() {
  const races = useMyRaces();
  const { list: takip, ready } = useTakipState(60e3);
  const mine = new Set((races || []).map((r) => r.id));
  const list = takip.filter((r) => mine.has(r.id));
  return { races, list, cur: list.find((r) => r.live) || list.find((r) => r.today) || null, ready: ready && races !== null };
}

function SporcuSimdi({ fit, live, tr, parent }) {
  const T = useT();
  const { profile } = useAuth();
  const { open: openPlan } = usePlanOpen();
  const { races, cur, ready } = useMyTakip();
  const hava = useHavaOzet();
  let card = null;
  // Yarış listesi gelmeden Katıl gösterilmez (önce Katıl çıkıp sonra yarışa dönüyordu; Seyhun 2026-12-10): aynı yükseklikte boş yer
  if (!ready && !parent && (live || tr)) return <span className="kg-katil kg-katil-bos" aria-hidden="true" />;
  if (cur && !parent) return <Katil live={!!cur.live} href={takipHref(profile, cur.id)} label={T("Yarışa katıl")} />;
  if (cur) card = { dot: !!cur.live, t: cur.name, s: cur.live ? `${T("Canlı")}${cur.now ? ` · ${cur.now}` : ""}` : T("Bugün"), go: "İzle", href: takipHref(profile, cur.id) };
  else if (!parent && (live || tr)) return <Katil live={!!live} />;
  else if (hava?.bad) card = { cls: "al", t: `${T("Kuvvetli rüzgâr")} · ${hava.kn} kn`, s: [hava.dir, hava.gust ? `${T("sağanak {n}", { n: hava.gust })} kn` : ""].filter(Boolean).join(" · "), go: "Hava", href: "/weather" };
  else if (parent && tr) card = { t: [tr.time ? tr.time.slice(0, 5) : "", tr.title || T("Antrenman")].filter(Boolean).join(" · "), s: tr.place || T("Bugün antrenman"), go: "Aç", on: () => openPlan(tr) };
  else if (!parent && fit && !fit.fin) card = { t: `Fitness · ${fit.p.fit?.name || fit.p.title}`, s: [fit.p.time ? fit.p.time.slice(0, 5) : "", fit.n ? T("{n} hareket", { n: fit.n }) : ""].filter(Boolean).join(" · "), go: "Başla", on: fit.go };
  else {
    const r = upcoming(races)[0];
    const n = r ? daysTo(r) : 99;
    if (r && n <= 7) card = { t: `${r.name} · ${n < 0 ? T("sürüyor") : n === 0 ? T("bugün") : n === 1 ? T("yarın") : T("{n} gün sonra", { n })}`, s: r.place || "", go: "Gör", href: "/my-races" };
  }
  return <Simdi card={card} />;
}

// Yarışlarım satırı: takibe açık yarışlar (İzle) + en yakın kayıtlı yarış kartı
function YarisFold() {
  const T = useT();
  const { races, list: all, cur } = useMyTakip();
  // Şimdi kartındaki yarış (cur) burada tekrar yok (Seyhun 2026-12-10)
  const list = all.filter((x) => x !== cur);
  const r = upcoming(races).find((x) => !sameRace(cur, x));
  if (!r && !list.length) return null;
  const tk = list.find((x) => x.live) || list.find((x) => x.today);
  const sum = tk ? `${T(tk.live ? "Canlı" : "Bugün")} · ${tk.name}` : r ? `${r.name} · ${DAY.format(new Date(`${r.startDate}T12:00`))}` : "";
  return (
    <Fold id="sp-yaris" title="Yarışlarım" sum={sum}>
      {list.length > 0 && <TakipSatir only={new Set(list.map((x) => x.id))} detail={() => "/my-races"} />}
      {r && !list.some((t) => sameRace(t, r)) && <RaceCard race={r} />}
    </Fold>
  );
}

// Yoklama satırı (sporcu: Yoklamam, veli: Yoklama): bu ayın oranı; açınca sayfaya bağlantı
function YoklamaFold({ parent }) {
  const T = useT();
  const h = useHesap();
  const { recs } = useMyAttendance(h.kind);
  const m = recs?.[0] ? monthOf(recs[0]) : null;
  return <Fold id="sp-yok" href="/my-attendance" title={parent ? "Yoklama" : "Yoklamam"} sum={m?.rate != null ? T("Bu ay %{r} · {n} geldi", { r: m.rate, n: m.present }) : T("Bu ay kayıt yok")} />;
}

// Dersler satırı: şu anki ya da sıradaki ders; program yoksa "Ekle". Dokununca Ders programı sayfası.
function DersFold() {
  const T = useT();
  const { lessons, myUid } = useData();
  const now = useNow(60000);
  const mine = (lessons || []).filter((l) => l.createdByUid === myUid);
  const t = hm(now);
  const list = mine.filter((l) => l.day === weekdayOf(todayStr())).sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  const cur = list.find((l) => l.start && l.end && l.start <= t && t < l.end);
  const nx = cur || list.find((l) => (l.start || "") > t);
  const sum = !mine.length ? T("Ekle") : nx ? `${T(cur ? "Şimdi" : "Sıradaki")} ${nx.start || ""} ${nx.title || ""}`.replace(/\s+/g, " ").trim() : T("Bugün ders yok");
  return <Fold id="sp-ders" href="/schedule" title="Dersler" sum={sum} />;
}

// Bugün listesinin altında bekleyen görevler (varsa)
function Gorevler() {
  const T = useT();
  const { tasks, myUid } = useData();
  const open = (tasks || []).filter((t) => !t.done && !t.doneBy?.[myUid]);
  if (!open.length) return null;
  return (
    <Link href="/tasks" data-press className="tk-row">
      <span className="tk-n">
        {T("Görevler")}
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
const fitKey = (f) => (f.fin ? t(f.st === "done" ? "YAPILDI" : "ATLANDI") : `${t("BUGÜN")}${f.p.time ? ` · ${f.p.time.slice(0, 5)}` : ""}`);

// Katıl (Seyhun 2026-12-10 "Yap", örnek XaaG719e4MU94L5W7pg7Mj): kâğıt zeminde tek büyük yeşil düğme, üstünde yazı yok; Tekne ekranını (/bilgi) açar.
// Gün Yönet'te başladıysa "Katıl" (yanıp sönen nokta), yalnız antrenman varsa "Tekne ekranı".
// Yarış günü (kendi yarışı bugün/canlı) aynı düğme "Yarışa katıl" olur ve yarışın Tekne ekranını açar; ayrı "Yarış · Gir" kartı yok.
function Katil({ live, href = "/bilgi", label = "" }) {
  const T = useT();
  return (
    <Link href={href} data-press className="kg-katil" data-live={live ? "1" : undefined}>
      {live && <i aria-hidden="true" />}
      {label || T(live ? "Katıl" : "Tekne ekranı")}
    </Link>
  );
}

// Antrenman da varsa: fitness yatay tek kart
export function FitWide({ fit }) {
  const T = useT();
  return (
    <button type="button" data-press onClick={fit.go} className="sh-wide sh-fit">
      <span className="min-w-0 flex-1">
        <span className="sh-k">FITNESS · {fitKey(fit)}</span>
        <span className="sh-c sh-wide-t">{fit.p.fit?.name || fit.p.title}</span>
        <small>{[fit.n ? T("{n} hareket", { n: fit.n }) : "", durText(fit.p.durationMin)].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="sh-wide-b">{T(fit.fin ? "Sonuç" : "Başla")}</span>
    </button>
  );
}

// İngilizce: sıradaki kalıp büyük, boşluğu birkaç saniyede bir kendiliğinden dolar (ilk üç örnek), altında Türkçesi; sağ üstte bölüm ilerlemesi,
// altta on çizgi ve Başla (doğrudan o kalıp: /english?k=kimlik). Sıradaki = kaldığın kalıp (öğrenilmediyse), yoksa Kalıplar'ın sıradakisi.
// Sporcunun destesi kendi cihazında (wordData: ana hesap dışındakiler localStorage), ana hesabın destesine karışmaz.
const tailOf = (c) => (c.tail ? (/^[?.!,]/.test(c.tail) ? c.tail : ` ${c.tail}`) : ".");
function EnKare() {
  const T = useT();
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
  return (
    <div className="kg-app">
      <Link href={`/english?k=${c.id}`} data-press className="kg-art kg-art-en" aria-label={T("İngilizce, sıradaki kalıp")}>
        <em className="num">
          {st.done} / {st.total}
        </em>
        <span lang="en">
          {c.head}{" "}
          <span className="kg-nw">
            <span className="sp-sl" data-n={fills.length}>
              {fills.length ? fills.map((f) => <span key={f[0]}>{f[0]}</span>) : <span>…</span>}
            </span>
            {tailOf(c)}
          </span>
        </span>
      </Link>
      <Link href={`/english?k=${c.id}`} className="kg-app-t">
        <b>{T("İngilizce")}</b>
        <small>{fills[0]?.[2] || c.tr}</small>
      </Link>
    </div>
  );
}

// Kayıtlı yarış (en yakını) kendi kartında: kaç gün kaldı büyük, adı, tarihi, yeri; dokununca Yarışlarım
const DAY = { format: (d) => d.toLocaleDateString(locale(), { day: "numeric", month: "long" }) };
function RaceCard({ race }) {
  const T = useT();
  const r = race;
  if (!r) return null;
  const n = daysTo(r);
  const a = new Date(`${r.startDate}T12:00`);
  const b = new Date(`${r.endDate || r.startDate}T12:00`);
  const dates = r.endDate && r.endDate !== r.startDate ? (a.getMonth() === b.getMonth() ? `${a.getDate()}–${DAY.format(b)}` : `${DAY.format(a)} – ${DAY.format(b)}`) : DAY.format(a);
  return (
    <Link href="/my-races" data-press className="sp-race">
      <span className="sp-cd num">
        {n < 0 ? T("ŞİMDİ") : n === 0 ? T("BUGÜN") : n}
        {n > 0 && <small>{T("gün")}</small>}
      </span>
      <span className="min-w-0 flex-1">
        <small>{T(n < 0 ? "Yarış sürüyor" : "Yarışım")}</small>
        <b>{r.name}</b>
        <small>{[dates, r.place, r.who?.length ? r.who.join(", ") : ""].filter(Boolean).join(" · ")}</small>
      </span>
    </Link>
  );
}

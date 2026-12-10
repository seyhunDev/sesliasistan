"use client";

import { TakipSatir, sameRace, useTakip } from "@/features/liveScreen/Takip";
import { Fold, Simdi, raceLinked, havaText, useHavaOzet, useSimdi } from "./Simdi";
import "@/features/liveScreen/takip.css";
import "./sporcu.css";
import "./pano.css";
import "./kagit.css";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { useHesap } from "@/features/auth/useHesap";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { useData } from "@/features/data/DataProvider";
import { usePlanOpen } from "@/features/athletes/usePlanOpen";
import { useRaceHome } from "@/features/athletes/raceHome";
import { useOpenInvoices } from "@/features/invoices/openInvoices";
import { liveHead } from "@/features/liveScreen/fonts";
import { HavaKutu } from "@/features/weather/HavaKutu";
import { useNow } from "@/hooks/useNow";
import { invoiceTile } from "@/lib/invoices";
import { isFit } from "@/lib/fitness/model";
import { canReceipts } from "@/lib/kinds";
import { attHref, clubDues, dayPlans, duesLive, fitDays, fitWeek, lastTraining, liveRace, planTone, readSum, saveSum } from "@/lib/homeTiles";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { InboxSheet, useInbox } from "./Inbox";
import { RaceLive } from "./RaceLive";
import { loadAthletes } from "@/features/athletes/data";
import { useMoney } from "./TeamMoney";
import { FitWide, useTodayFit } from "./SporcuHome";
import { ADDS, BIG, SahneTop, SporcuAdd, SporcuMenu } from "./SporcuMenu";
import { Vitrin } from "./Vitrin";
import { useAdd } from "@/features/add/AddProvider";

// ANA HESAP ve NORMAL KULLANICI ana sayfası · "Sahne" (Seyhun 2026-11-25 "benim ana sayfamı da normal kullanıcınınkini de bu sporcu gibi yapalım,
// selamlama olmasın"; örnek velora-tarama/ana-normal-sahne.html). Sporcu sayfasıyla aynı koyu dil (sporcu.css), aynı üst çubuk, menü ve + Ekle.
// Üstte Hava (dev rüzgâr, limon ölçülen, beyaz kesik tahmin, 3 saatlik aralıklar, yağış satırı), küçük gün şeridi, seçili günün planları.
// Ana hesapta altında Kulüp kokpiti (yarış, yoklama, fitness, aidat, hesaplar, Tekne ekranı, Velora Sailing) ve Bekleyen;
// normal kullanıcıda antrenörse Yönet kartı, fitness yatay kart, Bekleyen. Asistan küresi alt çubukta / sol menüde, olduğu gibi.
// YÖNETİM PANELİ (Seyhun 2026-11-28, örnek yonetim-paneli/ornek.html): main.sh.pro (pano.css) lacivert + tek mavi vurgu, üstte özet kutuları (Ozet),
// Velora Sailing ve Yönet görselli vitrin kartı (Vitrin.jsx; kulüp kutularından çıktı). Sporcu sayfası değişmedi.
// Telefon tek sütun; dik iPad'de hava tam genişlik, altında iki sütun; yatay iPad'de solda hava, günler, planlar, sağda kulüp (sporcu.css .sh-g3).
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hOf = (t) => (t && /^\d{1,2}:\d{2}/.test(t) ? +t.split(":")[0] + +t.split(":")[1].slice(0, 2) / 60 : null);

// Ana hesabın büyük kutuları (menü) ve + Ekle seçenekleri; normal kullanıcınınki aşağıda
// İlk kutu (Seyhun 2026-11-30): ana hesapta ve Yönet'i açabilen normal kullanıcıda Yönet; Tekne ekranı yalnız sporcunun menüsünde
const YONET_BIG = { href: "/bilgi/yonet", label: "Antrenmanı yönet", sub: "Süre · yoklama · günlük", cls: "shm-blue" };
const OWNER_BIG = (athletes) => [
  YONET_BIG,
  athletes ? { href: "/athletes", label: "Sporcular", sub: "Liste · yoklama · yarış", cls: "shm-blue" } : BIG[2],
  { ...BIG[1], sub: "Sporcuların programı" },
  BIG[3],
];
// Kayıt olan antrenör (Velora sahibi olmayan ana hesap; sade menü, Seyhun 2026-12-07): Yönet, Sporcular, Velora Sailing, Fitness
const SADE_BIG = (athletes) => [YONET_BIG, athletes ? { href: "/athletes", label: "Sporcular", sub: "Liste · yoklama · yarış", cls: "shm-blue" } : BIG[2], BIG[3], BIG[1]];
const NORMAL_BIG = (yonet) => [yonet ? { ...YONET_BIG, sub: "Sporcularım" } : BIG[0], BIG[1], BIG[2], BIG[3]];
const addsFor = (kind) => [...ADDS.slice(0, 3), canReceipts(kind) ? { href: "/receipts", label: "Fiş", sub: "Fiş · fatura", icon: "receipt", cls: "shm-a-blue" } : ADDS[3]];

// Ortak çerçeve: koyu sahne, üst çubuk, menü, + Ekle, zil penceresi; children(inbox, onInbox)
function SahneFrame({ big, children }) {
  const h = useHesap();
  const inbox = useInbox();
  const setSheet = inbox.setOpen;
  const [menu, setMenu] = useState(false);
  const [add, setAdd] = useState(false);
  // Gidecek sayfası olmayan bildirime dokununca (/?bildirim=1) zil penceresi açılır, bildirimin tam metni orada
  useEffect(() => {
    if (!/[?&]bildirim=1/.test(window.location.search)) return;
    setSheet(true);
    window.history.replaceState(null, "", "/");
  }, [setSheet]);
  useEffect(() => {
    document.body.classList.add("sh-body", "sh-pro", "sh-kg");
    return () => document.body.classList.remove("sh-body", "sh-pro", "sh-kg");
  }, []);
  const onInbox = () => setSheet(true);
  return (
    <>
      <main data-theme="light" className={`sh pro kg ${liveHead.variable}`} data-home-sahne>
        <SahneTop inbox={inbox} onInbox={onInbox} onMenu={() => setMenu(true)} onAdd={() => setAdd(true)} />
        {children(inbox, onInbox)}
      </main>
      <InboxSheet inbox={inbox} open={inbox.open} onClose={() => setSheet(false)} />
      <SporcuMenu open={menu} onClose={() => setMenu(false)} big={big} />
      <SporcuAdd open={add} onClose={() => setAdd(false)} adds={addsFor(h.kind)} />
    </>
  );
}

// B TASARIMI kâğıt görünüm (Seyhun 2026-12-06, kagit.css .kg) + YENİ DÜZEN (Seyhun 2026-12-09 "Yap", örnek https://claude.ai/artifact/5vDXbnBDwJxsNiJeMe8y7W):
// selam; en üstte tek "Şimdi" kartı (Simdi.jsx useSimdi: canlı yarış, kuvvetli rüzgâr, çok iş, antrenman, fitness, yakın yarış, sıradaki plan);
// Bugün (planlar + bekleyen işler); gerisi kapalı özet satırları (Hava, Yarışlar, Kulüp, Fitness, Uygulamalar), dokununca açılır.
// iPad'de iki sütun: solda Şimdi ve Bugün, sağda satırlar (Hava ve Uygulamalar açık gelir).
export function Layout({ inbox, onInbox, folds, fit = null, simdi, bugun = null }) {
  const now = useNow(30000);
  const today = todayStr();
  const [sel, setSel] = useState(today);
  const days = useMemo(() => {
    const base = new Date(`${today}T12:00`);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(d.getDate() + i);
      return ymd(d);
    });
  }, [today]);
  const date = days.includes(sel) ? sel : today;
  const nowH = now.getHours() + now.getMinutes() / 60;
  const card = useSimdi({ inbox, onInbox, fit });
  const hava = useHavaOzet();
  // Bir şey ana sayfada bir kez (Seyhun 2026-12-10): yarışa bağlı bugünkü planlar Şimdi kartının içinde, Bugün'de yok;
  // Bekleyen'de günün özeti ve bugünkü planların hatırlatması yok (ikisi de Bugün listesinde zaten)
  const { plans } = useData();
  const todayList = dayPlans(plans, today);
  const steps = simdi === undefined && card?.race ? todayList.filter((p) => raceLinked(p, card.race)) : [];
  const skip = date === today ? new Set(steps.map((p) => p.id)) : null;
  const todayIds = new Set(todayList.map((p) => p.id));
  const drop = (tag = "") => tag.startsWith("summary-") || (tag.startsWith("remind-") && todayIds.has(tag.slice(7)));
  return (
    <div className="kg-g kg-v2">
      <Hello now={now} />
      <div className="kg-l">
        {simdi === undefined ? <Simdi card={card} steps={steps} /> : simdi}
        <section className="kg-blk">
          <h3 className="kg-lab">{date === today ? "Bugün" : new Date(`${date}T12:00`).toLocaleDateString("tr-TR", { weekday: "long" })}</h3>
          <Plans date={date} nowH={date === today ? nowH : null} skip={skip} />
          <Waiting inbox={inbox} onAll={onInbox} drop={drop} />
          {bugun}
        </section>
      </div>
      <div className="kg-r">
        <Fold id="hava" title="Hava" sum={havaText(hava)} open={!!hava?.bad} wideOpen>
          <HavaKutu date={date} today={today} nowH={nowH} compact days={days} onSel={setSel} />
        </Fold>
        {folds}
      </div>
    </div>
  );
}

// Selam (gün cümlesi kalktı: Bugün listesi aynısını gösteriyor; Seyhun 2026-12-09 örneği)
function Hello({ now }) {
  const { profile } = useHesap();
  const first = (profile?.name || "").trim().split(/\s+/)[0];
  const h = now.getHours();
  return (
    <div className="kg-hello">
      <p className="kg-hi">
        {h < 12 ? "Günaydın" : h < 18 ? "Selam" : "İyi akşamlar"}
        {first ? <em> {first}</em> : null}
      </p>
    </div>
  );
}

// Gün şeridi: 7 gün (telefonda yana kayar), gün adı, tarih, gündüzün rüzgârı dört çubukta, en düşük–en yüksek kn. Dokununca hava ve planlar o güne geçer.
// Seçili günün planları: saat, tür rengi, başlık, yer ya da kişi sayısı; şu an süren plan limon zeminli. Dokununca plan açılır.
// Ana hesapta fitness planı Fitness sayfasında o günün sporcularıyla açılır (Seyhun 2026-11-25 "fitness'a basınca benim fitness'ıma gidiyor, yanlış;
// benimkine de fitness sayfasına gitmeli"); diğer hesaplarda plan kendisi açılır.
function Plans({ date, nowH, skip = null }) {
  const { plans } = useData();
  const { open: openPlan } = usePlanOpen();
  const { openAdd } = useAdd();
  const { owner } = useHesap();
  const router = useRouter();
  const open = (p) => (owner && isFit(p) ? router.push(`/fitness?sporcular=1&gun=${date}`) : openPlan(p));
  const list = dayPlans(plans, date).filter((p) => !skip?.has(p.id));
  const end = (p) => Math.max(hOf(p.endTime) ?? hOf(p.time) + (p.durationMin ? p.durationMin / 60 : isTraining(p) ? 2 : 1), hOf(p.time) + 0.5);
  const live = (p) => nowH != null && hOf(p.time) != null && nowH >= hOf(p.time) && nowH < end(p);
  if (!list.length)
    return (
      <p className="sh-noplan">
        Plan yok
        <button type="button" data-press onClick={() => openAdd({ type: "plan" })} className="sh-noplan-add">
          + Plan
        </button>
      </p>
    );
  return (
    <div className="sh-plans">
      {list.map((p) => {
        const n = p.people?.length || 0;
        return (
          <button key={p.id} type="button" data-press onClick={() => open(p)} className={`sh-pl tone-${planTone(p)} ${live(p) ? "sh-pl-now" : ""}`}>
            <span className="num sh-pl-t">{p.time ? p.time.slice(0, 5) : "Gün boyu"}</span>
            <i />
            <b>{p.title || "Plan"}</b>
            <small>{p.place || (n > 1 ? `${n} kişi` : "")}</small>
          </button>
        );
      })}
    </div>
  );
}

// Sporcu ana sayfasında iPad'de (dik ve yatay) Hava kutusu grafiğiyle ve 7 gün (Seyhun 2026-11-27): ortak HavaKutu + Days, ana sayfadakiyle aynı.
// Telefonda gizli (sporcu.css .sh-ipwx): orada selamın altındaki tek satır hava, dokununca Hava sayfası.
export function SporcuHava() {
  const now = useNow(30000);
  const today = todayStr();
  const [sel, setSel] = useState(today);
  const days = useMemo(() => {
    const base = new Date(`${today}T12:00`);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(d.getDate() + i);
      return ymd(d);
    });
  }, [today]);
  const date = days.includes(sel) ? sel : today;
  const nowH = now.getHours() + now.getMinutes() / 60;
  return (
    <div className="sh-ipwx">
      <HavaKutu date={date} today={today} nowH={date === today ? nowH : null} compact days={days} onSel={setSel} />
    </div>
  );
}

// ─── ANA HESAP ───
export function OwnerSahne() {
  const h = useHesap();
  return (
    <SahneFrame big={isVeloraAdmin(h.profile?.email) ? OWNER_BIG(h.athletes) : SADE_BIG(h.athletes)}>
      {(inbox, onInbox) => (
        <Layout
          inbox={inbox}
          onInbox={onInbox}
          folds={
            <>
              <YarisFold />
              <Kokpit />
              <Fold id="uyg-a" defOpen title="Uygulamalar" sum={h.owner || h.coach ? "Velora Sailing · Antrenmanı yönet" : "Velora Sailing"} wideOpen>
                <Vitrin kare yonet={h.owner || h.coach} profile={h.profile} />
              </Fold>
            </>
          }
        />
      )}
    </SahneFrame>
  );
}

// Kulüp kokpiti: süren yarış (canlı satır) ya da sıradaki yarışın geri sayımı; kutular: yoklama, fitness bu hafta, aidat, hesaplar.
// Bilgisi olmayan kutu çizilmez; hiç kutu yoksa KULÜP başlığı da görünmez (pano.css). Yönet ve Velora Sailing üstte vitrin kartı (Vitrin.jsx, 2026-11-28).
function Kokpit() {
  const h = useHesap();
  const { plans, members, fitOthers } = useData();
  const today = todayStr();
  const fit = useMemo(() => fitDays(plans, fitOthers || [], members, h.profile?.uid), [plans, fitOthers, members, h.profile?.uid]);
  const fw = fitWeek(fit, today);
  const sport = !!h.athletes;
  const admin = isVeloraAdmin(h.profile?.email);
  if (!sport && !fw.n && !admin) return null;
  const sum = [sport ? "Yoklama" : "", fw.n ? `Fitness ${fw.done}/${fw.n}` : "", sport ? "Aidat" : "", admin ? "Hesaplar" : ""].filter(Boolean).join(" · ");
  return (
    <Fold id="kulup" title="Kulüp" sum={sum}>
      <div className="sh-tiles">
        {sport && <AttTile today={today} />}
        {fw.n > 0 && (
          <Link href={`/fitness?sporcular=1&gun=${today}`} data-press className="sh-tile">
            <span className="sh-k">Fitness · bu hafta</span>
            <b className="sh-c sh-kn">
              {fw.done}/{fw.n}
            </b>
            <span className="sh-bar">
              <i style={{ width: `${Math.round((fw.done / fw.n) * 100)}%` }} />
            </span>
          </Link>
        )}
        {sport && <DuesTile />}
        {admin && <MoneyTile />}
      </div>
    </Fold>
  );
}

// Yarışlar satırı: takip edilen yarışlar (İzle), ana hesapta süren yarış ya da sıradaki yarış ve Yarış Yönet girişi
function YarisFold() {
  const h = useHesap();
  const race = useRaceHome();
  const takip = useTakip(60e3);
  const today = todayStr();
  const sport = !!h.athletes;
  const admin = h.owner && isVeloraAdmin(h.profile?.email);
  // Şimdi kartındaki yarış burada tekrar yok (Seyhun 2026-12-10 "aynı şeyler tekrarlanmasın"; useSimdi ile aynı seçim)
  const cur = takip.find((r) => r.live) || takip.find((r) => r.today) || null;
  const todayRace = !cur && admin && sport ? (race.open || []).find((x) => x?.startDate && x.startDate <= today && (x.endDate || x.startDate) >= today) : null;
  const tks = takip.filter((t) => t !== cur);
  // Bir yarış tek satır (Seyhun 2026-12-09): takipteki yarış kendi listemizde varsa satıra dokununca yarış sayfası, sağda İzle / Yönet
  const open = (race.open || []).filter((x) => !sameRace(cur, x) && x.id !== todayRace?.id && !tks.some((t) => sameRace(t, x)));
  if (!tks.length && !(sport && open.length)) return null;
  const live = sport && liveRace(open, today);
  const nx = open.filter((x) => x?.startDate && (x.endDate || x.startDate) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const d = nx ? Math.round((Date.parse(`${nx.startDate}T12:00`) - Date.parse(`${today}T12:00`)) / 864e5) : null;
  const tk = tks.find((r) => r.live) || tks[0];
  const sum = tk ? `${tk.live ? "Canlı" : "Takipte"} · ${tk.name}` : nx ? `${nx.name || "Yarış"} · ${d <= 0 ? "bugün" : d === 1 ? "yarın" : `${d} gün sonra`}` : "";
  const own = (t) => (race.open || []).find((x) => sameRace(t, x));
  const detail = sport ? (t) => (own(t) ? `/athletes/races/${own(t).id}` : null) : null;
  return (
    <Fold id="yaris" title="Yarışlar" sum={sum}>
      {tks.length > 0 && <TakipSatir only={new Set(tks.map((t) => t.id))} detail={detail} />}
      {sport && open.length > 0 && (
        <div className="sh-tiles">
          <div className="sh-span">{live ? <div className="sh-rl">{<RaceLive open={open} />}</div> : <NextRace open={open} today={today} />}</div>
          {admin && <YarisTile open={open} today={today} />}
        </div>
      )}
    </Fold>
  );
}

// Yarış Yönet girişi (Seyhun 2026-12-07 üç model): yarış bugün sürüyorsa ya da yarın başlıyorsa; antrenman Yönet'inden ayrı satır
function YarisTile({ open, today }) {
  const tom = new Date(Date.parse(`${today}T12:00`) + 864e5).toLocaleDateString("sv-SE");
  const r = (open || []).filter((x) => x?.startDate && x.startDate <= tom && (x.endDate || x.startDate) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  if (!r) return null;
  return (
    <Link href={`/yaris?r=${r.id}`} data-press className="sh-tile">
      <span className="sh-k">Yarış Yönet</span>
      <small className="sh-s">
        {r.name || "Yarış"} · {r.startDate > today ? "yarın" : "bugün"}
      </small>
      <b className="sh-c sh-kn">›</b>
    </Link>
  );
}

// Sıradaki yarış: kaç gün kaldı büyük, adı, tarih · yer · sporcu sayısı; dokununca yarışın sayfası
const DAY = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" });
function NextRace({ open, today }) {
  const r = (open || []).filter((x) => x?.startDate && (x.endDate || x.startDate) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  if (!r) return null;
  const n = Math.round((Date.parse(`${r.startDate}T12:00`) - Date.parse(`${today}T12:00`)) / 864e5);
  const a = new Date(`${r.startDate}T12:00`);
  const b = new Date(`${r.endDate || r.startDate}T12:00`);
  const dates = r.endDate && r.endDate !== r.startDate ? (a.getMonth() === b.getMonth() ? `${a.getDate()}–${DAY.format(b)}` : `${DAY.format(a)} – ${DAY.format(b)}`) : DAY.format(a);
  return (
    <Link href={`/athletes/races/${r.id}`} data-press className="sh-race">
      <span className="sh-c sh-race-n">
        {n <= 0 ? "BUGÜN" : n}
        {n > 0 && <small>gün kaldı</small>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="sh-k sh-lime">Sıradaki yarış</span>
        <span className="sh-c sh-race-t">{r.name || "Yarış"}</span>
        <small>{[dates, r.place, r.count ? `${r.count} sporcu` : ""].filter(Boolean).join(" · ")}</small>
      </span>
    </Link>
  );
}

// Yoklama: bugün alındıysa gelen sayısı; bugün antrenman var ama alınmadıysa "—" ve saati; yoksa son yoklamalı gün
function AttTile({ today }) {
  const { plans } = useData();
  const train = useLastTraining(plans, today);
  const tr = dayPlans(plans, today).find(isTraining);
  const got = train?.date === today;
  if (!got && !tr && !train) return null;
  const href = got || tr ? attHref(today, today) : `/athletes/attendance?gun=${train.date}`;
  return (
    <Link href={href} data-press className="sh-tile">
      <span className="sh-k">{got || tr ? "Yoklama · bugün" : `Yoklama · ${train.when}`}</span>
      <b className="sh-c sh-kn">{got || !tr ? train.n : "—"}</b>
      <small className="sh-s">{got || !tr ? "kişi geldi" : tr.time ? `${tr.time.slice(0, 5)}'te alınacak` : "alınacak"}</small>
    </Link>
  );
}

// Aidat: bu ay ödemeyen sayısı (onay bekleyen varsa o); herkes ödediyse çizilmez. Açılışta bu ayın aidat kaydı okunur (2 okuma, HomeSummary gibi)
function DuesTile() {
  const orgId = useHesap().profile?.orgId;
  const today = todayStr();
  const ym = today.slice(0, 7);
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
  const t = clubDues(sum, ym);
  if (!t) return null;
  const left = Math.max(0, sum.count - sum.paidCount);
  const mon = new Date(`${ym}-15T12:00`).toLocaleDateString("tr-TR", { month: "long" });
  return (
    <Link href="/dues" data-press className="sh-tile">
      <span className="sh-k">Aidat · {mon}</span>
      <b className="sh-c sh-kn">{sum.pending > 0 ? sum.pending : left}</b>
      <small className="sh-s">{sum.pending > 0 ? "onay bekliyor" : "ödemedi"}</small>
    </Link>
  );
}

// Hesaplar: kasa (yoksa banka) ve açık fatura sayısı; banka/kasa bilgisi yoksa yalnız açık faturalar
function MoneyTile() {
  const m = useMoney();
  const orgId = useHesap().profile?.orgId;
  const list = useOpenInvoices(orgId, true);
  const inv = list ? invoiceTile(list, todayStr()) : null;
  const nInv = inv ? parseInt(inv.sub, 10) || 1 : 0;
  // Büyük rakam banka + nakit toplamı, altında nakit ayrıca (Seyhun 2026-11-25 "sadece nakit değil, banka artı nakit toplam; altta nakit ayrıca")
  if (m.bank) {
    const tl = (n) => `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(Math.round(n || 0))} ₺`;
    const total = (m.bank.bankTL || 0) + (m.bank.kasa || 0);
    return (
      <Link href="/mail" data-press className="sh-tile">
        <span className="sh-k">Hesaplar · toplam</span>
        <b className="sh-c sh-kn num">{tl(total)}</b>
        <small className="sh-s">
          Nakit {tl(m.bank.kasa)}
          {nInv > 0 && <span className={inv?.warn ? "sh-warn" : ""}> · {nInv} açık fatura</span>}
        </small>
      </Link>
    );
  }
  if (!inv) return null;
  return (
    <Link href="/receipts" data-press className="sh-tile">
      <span className="sh-k">Fatura</span>
      <b className="sh-c sh-kn">{nInv}</b>
      <small className={`sh-s ${inv.warn ? "sh-warn" : ""}`}>açık · {inv.big}</small>
    </Link>
  );
}

// ─── NORMAL KULLANICI ───
// Vitrin (2026-11-28): herkeste Velora Sailing, çalışanda Yönet (kendi alanı) görselli kart. Fitness varsa yatay kart, Bekleyen.
export function NormalSahne() {
  const h = useHesap();
  const fit = useTodayFit();
  return (
    <SahneFrame big={NORMAL_BIG(h.coach || h.athletes)}>
      {(inbox, onInbox) => (
        <Layout
          inbox={inbox}
          onInbox={onInbox}
          fit={fit}
          folds={
            <>
              <YarisFold />
              {fit && (
                <Fold id="fit" title="Fitness" sum={`${fit.p.fit?.name || fit.p.title} · ${fit.fin ? (fit.st === "done" ? "yapıldı" : "atlandı") : "bugün"}`}>
                  <FitWide fit={fit} />
                </Fold>
              )}
              <Fold id="uyg-a" defOpen title="Uygulamalar" sum={h.coach ? "Velora Sailing · Antrenmanı yönet" : "Velora Sailing"} wideOpen>
                <Vitrin kare yonet={h.coach} profile={h.profile} />
              </Fold>
            </>
          }
        />
      )}
    </SahneFrame>
  );
}

// "Bekleyen" (zil penceresindeki "Senin için" listesinin ilk satırları; eski IpadHome.jsx'ten taşındı)
export function Waiting({ inbox, onAll, drop = null }) {
  const list = (inbox.list || []).filter((x) => !drop?.(x.tag));
  if (!list.length) return null;
  return (
    <section className="iph-pn" aria-label="Bekleyen">
      <span className="iph-pt">
        Bekleyen<span className="flex-1" />
        <button type="button" onClick={onAll} className="num">
          {list.length}
        </button>
      </span>
      {list.slice(0, 4).map((x) => (
        <button key={x.id} type="button" data-press onClick={x.onOpen} className="iph-row">
          <span className="min-w-0 flex-1">
            <b className="block truncate">{x.title}</b>
            {x.sub && <small className="block truncate">{x.sub}</small>}
          </span>
          {x.time && <span className="shrink-0 text-[0.75rem] text-mut">{x.time}</span>}
        </button>
      ))}
    </section>
  );
}

// Son yoklamalı antrenman (Kulüp › Yoklama kutusu): kulüp verisinden (loadAthletes, oturumda 3 dk saklanır); son sonuç bu cihazda tutulur
export function useLastTraining(plans, today) {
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

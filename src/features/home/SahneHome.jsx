"use client";

import { Fold, Simdi, raceLinked, havaText, useHavaOzet, useSimdi } from "./Simdi";
import "@/features/liveScreen/takip.css";
import "./sporcu.css";
import "./pano.css";
import "./kagit.css";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useHesap } from "@/features/auth/useHesap";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { useData } from "@/features/data/DataProvider";
import { usePlanOpen } from "@/features/athletes/usePlanOpen";
import { liveHead } from "@/features/liveScreen/fonts";
import { HavaKutu } from "@/features/weather/HavaKutu";
import { useNow } from "@/hooks/useNow";
import { isFit } from "@/lib/fitness/model";
import { canReceipts } from "@/lib/kinds";
import { dayPlans, lastTraining, planTone, readSum, saveSum } from "@/lib/homeTiles";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { InboxSheet, useInbox } from "./Inbox";
import { loadAthletes } from "@/features/athletes/data";
import { ADDS, BIG, SahneTop, SporcuAdd, SporcuMenu } from "./SporcuMenu";
import { Vitrin } from "./Vitrin";
import { Deniz } from "./DenizHome";
import { useAdd } from "@/features/add/AddProvider";
import { useLang } from "@/features/i18n/LangProvider";
import { locale } from "@/lib/i18n";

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
function SahneFrame({ big, children, dz = false }) {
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
      <main data-theme="light" className={`sh pro kg ${dz ? "dz" : ""} ${liveHead.variable}`} data-home-sahne>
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
  const { lang, t: T } = useLang();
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
      <div className="kg-l">
        {simdi === undefined ? <Simdi card={card} steps={steps} /> : simdi}
        <section className="kg-blk">
          <h3 className="kg-lab">{date === today ? T("Bugün") : new Date(`${date}T12:00`).toLocaleDateString(locale(lang), { weekday: "long" })}</h3>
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

// Gün şeridi: 7 gün (telefonda yana kayar), gün adı, tarih, gündüzün rüzgârı dört çubukta, en düşük–en yüksek kn. Dokununca hava ve planlar o güne geçer.
// Seçili günün planları: saat, tür rengi, başlık, yer ya da kişi sayısı; şu an süren plan limon zeminli. Dokununca plan açılır.
// Ana hesapta fitness planı Fitness sayfasında o günün sporcularıyla açılır (Seyhun 2026-11-25 "fitness'a basınca benim fitness'ıma gidiyor, yanlış;
// benimkine de fitness sayfasına gitmeli"); diğer hesaplarda plan kendisi açılır.
function Plans({ date, nowH, skip = null }) {
  const { t: T } = useLang();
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
        {T("Plan yok")}
        <button type="button" data-press onClick={() => openAdd({ type: "plan" })} className="sh-noplan-add">
          {T("+ Plan")}
        </button>
      </p>
    );
  return (
    <div className="sh-plans">
      {list.map((p) => {
        const n = p.people?.length || 0;
        return (
          <button key={p.id} type="button" data-press onClick={() => open(p)} className={`sh-pl tone-${planTone(p)} ${live(p) ? "sh-pl-now" : ""}`}>
            <span className="num sh-pl-t">{p.time ? p.time.slice(0, 5) : T("Gün boyu")}</span>
            <i />
            <b>{p.title || T("Plan")}</b>
            <small>{p.place || (n > 1 ? T("{n} kişi", { n }) : "")}</small>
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
// Deniz + kutular (Seyhun 2026-12-17, DenizHome.jsx): üstte canlı deniz ve günün tek işi, altında hareketli kutular
export function OwnerSahne() {
  const h = useHesap();
  return (
    <SahneFrame dz big={isVeloraAdmin(h.profile?.email) ? OWNER_BIG(h.athletes) : SADE_BIG(h.athletes)}>
      {(inbox, onInbox) => <Deniz inbox={inbox} onInbox={onInbox} />}
    </SahneFrame>
  );
}

// ─── NORMAL KULLANICI ───
// Deniz + kutular (Seyhun 2026-12-17 "normal kullanıcı… ana sayfalarını da"): ana hesapla aynı DenizHome; kutular hesaba göre (Aidat yalnız ana hesapta)
export function NormalSahne() {
  const h = useHesap();
  return (
    <SahneFrame dz big={NORMAL_BIG(h.coach || h.athletes)}>
      {(inbox, onInbox) => <Deniz inbox={inbox} onInbox={onInbox} />}
    </SahneFrame>
  );
}

// "Bekleyen" (zil penceresindeki "Senin için" listesinin ilk satırları; eski IpadHome.jsx'ten taşındı)
export function Waiting({ inbox, onAll, drop = null }) {
  const { t: T } = useLang();
  const list = (inbox.list || []).filter((x) => !drop?.(x.tag));
  if (!list.length) return null;
  return (
    <section className="iph-pn" aria-label={T("Bekleyen")}>
      <span className="iph-pt">
        {T("Bekleyen")}<span className="flex-1" />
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

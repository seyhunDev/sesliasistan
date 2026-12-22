"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BackButton } from "@/components/ui/BackButton";
import { Loading } from "@/components/ui/Loader";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { RaceList } from "@/features/athletes/RaceList";
import { useData } from "@/features/data/DataProvider";
import { racePlanSync, racePlansOf } from "@/features/athletes/raceLinks";
import { doneFor, loadRaces, racesNow } from "@/features/athletes/races";
import { loadSharedAll, shareAll } from "@/features/athletes/sharedRaces";
import { othersOf } from "@/lib/sharedRace";
import { sweepLive } from "@/features/athletes/raceWipe";
import { RaceAddSheet } from "@/features/athletes/RaceAddSheet";
import { liveHead } from "@/features/liveScreen/fonts";
import { TakipBolum, sameRace, useTakip } from "@/features/liveScreen/Takip";
import "@/features/liveScreen/takip.css";
import "@/features/fitness/fitSahne.css";
import "@/features/athletes/raceSahne.css";
import "@/features/athletes/raceListSahne.css";
import { t as tr } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

// Yarışlar (Sahne, Seyhun 2026-11-26): üst çubuk, Sıradaki yarış kartı, Yaklaşan, Geçmiş; yarışa dokununca yarış sayfası.
// Kulüp listesi (Seyhun 2026-12-07): ayrı "Yarış takvimi" yok; başka kulüplerin herkese açık yarışları da burada (dokununca /races/{id})
export default function RacesPage() {
  useT();
  const { user, profile } = useAuth();
  const router = useRouter();
  const allowed = canSeeAthletes(profile?.email);
  useEffect(() => {
    if (profile && !allowed) router.replace("/");
  }, [profile, allowed, router]);
  if (!allowed || !profile?.orgId) return null;
  return <Races orgId={profile.orgId} me={{ uid: user?.uid, email: profile.email || user?.email, name: profile.name || "" }} />;
}

function Races({ orgId, me }) {
  const router = useRouter();
  const [races, setRaces] = useState(() => racesNow(orgId)); // bellekte varsa hemen (geri dönüşte boş ekran yok), arkada tazelenir
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [ver, setVer] = useState(0);
  const [shared, setShared] = useState([]);
  useEffect(() => {
    loadSharedAll().then(setShared, () => {});
  }, [ver]);
  const others = races ? othersOf(shared, races, me.uid) : [];
  // Takipteki yarış listede bir kez (Seyhun 2026-12-09 "yarış iki defa çıkıyor"): üstteki Canlı satırına dokununca yarış sayfası, sağda İzle;
  // aynı yarış aşağıdaki listede tekrar gösterilmez
  const takip = useTakip();
  const ownOf = (t) => (races || []).find((x) => sameRace(t, x)) || others.find((x) => sameRace(t, x));
  const detail = (t) => {
    const x = ownOf(t);
    return x ? (x.other ? `/races/${x.id}` : `/athletes/races/${x.id}`) : null;
  };
  const inTakip = (x) => takip.some((t) => sameRace(t, x));
  const shownRaces = races ? races.filter((x) => !inTakip(x)) : races;
  const shownOthers = others.filter((x) => !inTakip(x));
  useEffect(() => {
    loadRaces(orgId).then(
      (list) => {
        setRaces(list);
        // Kulübün yarışları ortak yarışlara (lib/sharedRace.js; oturumda bir kez, yalnız bağı olmayanlar)
        if (me.uid && me.uid === orgId) shareAll({ orgId, uid: me.uid, email: me.email, name: me.name, races: list });
        // Silinmiş yarışlardan kalan yayın verisi (oturumda bir kez, yalnız ana hesap; raceWipe.js sweepLive)
        if (me.uid && me.uid === orgId) sweepLive();
      },
      (e) => (setRaces((r) => r || []), setError(e?.message || tr("Yarışlar alınamadı."))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, ver]);
  const owner = me.uid === orgId;
  // Yarış planları yarışın asıl günlerine (Seyhun 2026-11-27 "bir kere düzeltelim"): eskiden yolculuk yazılınca plan gidiş–dönüş günlerine
  // uzuyordu. Liste açılınca, ana hesapta, oturumda bir kez: günleri yarıştan farklı olan yarış planları yarışın günlerine çekilir (yolculuk
  // günleri yarış kaydında kalır, bir şey kaybolmaz). Sonrası yarış sayfasındaki eşitlemeyle (raceLinks.racePlanSync) aynı.
  const { plans, updateRecord, isStaff } = useData();
  const swept = useRef(false);
  useEffect(() => {
    if (swept.current || !owner || isStaff || !races?.length || !plans?.length) return;
    swept.current = true;
    for (const r of races) {
      for (const [pid, x] of racePlanSync(r, racePlansOf(r, plans), (t, d) => doneFor(r, t, d))) {
        // Günler ve yapılan işlerin son tarih planları (Seyhun 2026-12-01: önceden Yapıldı denen işler de takvimden kalksın)
        const fix = {};
        if ("date" in x) Object.assign(fix, { date: x.date, endDate: x.endDate });
        if ("done" in x) Object.assign(fix, { done: x.done, doneAt: x.doneAt, doneFrom: x.doneFrom });
        if (Object.keys(fix).length) updateRecord("plan", pid, fix, { name: me.name || "Kullanıcı" });
      }
    }
  }, [owner, isStaff, races, plans, updateRecord, me.name]);

  // Başlık (yarış kart, Seyhun 2026-11-07 "Yarışlar başlığı geri butonun yanında olmalı, diğer sayfalardaki gibi"): Planlar gibi yuvarlak geri,
  // yanında "Yarışlar", sağda beyaz + Yarış. Az kullanılanlar (Geçmiş yarışlar, Yarış takvimi, Siteden ekle) altta açılır "Diğer"de.
  // Üst çubuk (Sahne, Seyhun 2026-11-26): yarış detayı ve Fitness gibi yuvarlak geri, ortada küçük "Yarışlar", sağda limon + (ana hesapta
  // federasyon penceresi RaceAddSheet: TFF'den seç · Talimatla · Elle; diğerlerinde elle yeni yarış)
  const head = (
    <header className="rsh-bar">
      <BackButton href="/" />
      <span className="rsh-mid" />
      {owner ? (
        <button type="button" onClick={() => setAdding(true)} aria-label={tr("Yarış ekle")} data-press className="fs-rb fs-add">
          <Icon name="plus" className="size-5" />
        </button>
      ) : (
        <Link href="/athletes/races/new" aria-label={tr("Yarış ekle")} data-press className="fs-rb fs-add">
          <Icon name="plus" className="size-5" />
        </Link>
      )}
    </header>
  );
  // Takibe açık yarışlar (Yarış Yönet › Takip) listenin en üstünde "Canlı"
  const headAll = (
    <>
      {head}
      <TakipBolum detail={detail} />
    </>
  );

  return (
    <main className={`rz rzc rzla fs rsh rsl dz dzp ${liveHead.variable} mx-auto max-w-[30rem] px-5 pb-[calc(7rem+env(safe-area-inset-bottom))]`}>
      <RaceList races={shownRaces} others={shownOthers} hidden={(races?.length || 0) + others.length - (shownRaces?.length || 0) - shownOthers.length} title head={headAll} onOpen={(r) => router.push(r.other ? `/races/${r.id}` : `/athletes/races/${r.id}`)}>
        {error && <p className="text-center text-[0.875rem] text-rec">{error}</p>}
        {!races && <Loading label="Yarışlar yükleniyor" />}
      </RaceList>
      {owner && <RaceAddSheet site open={adding} onClose={() => setAdding(false)} orgId={orgId} uid={me.uid} races={races} onAdded={() => setVer((n) => n + 1)} />}
    </main>
  );
}

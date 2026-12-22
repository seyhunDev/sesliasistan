"use client";

import { useToast } from "@/components/ui/ToastProvider";
import { linkUrl } from "./bilgiStore";
import { t as tr } from "@/lib/i18n";
import { hhmm, Ic } from "./yonetOrtak";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { todayStr } from "@/lib/utils/format";
import { useState } from "react";
import { usePlace } from "@/features/weather/useWeather";
import { useAuth } from "@/features/auth/AuthProvider";
import { pointName, setPlace } from "@/features/weather/weather";
import { updateDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { HavaKutu } from "@/features/weather/HavaKutu";
import { RegionMap } from "@/features/weather/RegionMap";
import { canliDay, ScAthPanel, scAth, ScGrpPanel, ScProgPanel } from "@/features/liveScreen/sonuclar";
import { agendaView } from "@/lib/raceProgram";
import { dayProgram } from "@/features/liveScreen/program";
import { Sheet } from "@/components/ui/Sheet";

// Kanal penceresi (alt paneldeki küçük kanal adına dokununca): Link, Ekranı aç, Eski kanallar ve izler
export function KanalInfo({ kanal, link, count, onList }) {
  const toast = useToast();
  const url = link ? linkUrl(link) : "";
  const copy = () =>
    navigator.clipboard?.writeText(url).then(
      () => toast("Link kopyalandı"),
      () => toast(url),
    ) ?? toast(url);
  return (
    <div className="flex flex-col gap-3 pb-2">
      <p className="bzy-kinfo">
        <i className="bzy-dot" aria-hidden="true" />
        {tr("Açık · {n} kişi", { n: count })}{kanal?.at ? ` · ${tr("{n}'den beri", { n: hhmm(kanal.at) })}` : ""}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={!url} onClick={copy}>
          <Ic n="link" />
          {tr("Link")}
        </Button>
        <Link href="/bilgi" className="btn btn-secondary" data-press>
          <Ic n="ekran" />
          {tr("Ekranı aç")}
        </Link>
        <Button variant="secondary" className="col-span-2" onClick={onList}>
          <Ic n="kayit" />
          {tr("Eski kanallar ve izler")}
        </Button>
      </div>
    </div>
  );
}

// Hava penceresi (Seyhun 2026-12-12 "Yönet'teki hava neden yanlış yeri gösteriyor? Hava sayfası, ana sayfa gibi olsun; konum, Harita, konum değiştirilebilsin"):
// eskiden yayındaki herhangi bir yarışın yerini (canlı listenin ilki) ya da eski kayıtlı yeri gösteriyordu. Artık ana sayfa ve Hava sayfasıyla aynı
// ortak HavaKutu: kullanıcının konumu ya da seçtiği yer, "Değiştir", gün kareleri; altında Hava sayfasındaki "Harita" (dokunulan nokta yeni yer olur).
export function YonetHava() {
  const today = todayStr();
  const [sel, setSel] = useState(today);
  const place = usePlace();
  const { profile } = useAuth();
  const days = Array.from({ length: 5 }, (_, i) => {
    const d = new Date(`${today}T12:00`);
    d.setDate(d.getDate() + i);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const date = days.includes(sel) ? sel : today;
  const now = new Date();
  const movePoint = async (at) => {
    const got = await pointName(at);
    const saved = setPlace({ ...got, ...at });
    if (profile?.uid) updateDoc(doc(db, "users", profile.uid), { weatherPlace: saved }).catch(() => {});
  };
  return (
    <div className="flex flex-col gap-4">
      <HavaKutu date={date} today={today} nowH={date === today ? now.getHours() + now.getMinutes() / 60 : null} compact days={days} onSel={setSel} />
      {place && <RegionMap place={place} day={date} onPick={movePoint} />}
    </div>
  );
}

// Sonuçlar, Gruplar, Program (canlı ekranla aynı bileşenler, liveScreen/sonuclar.jsx); başlık pencerenin kendi başlığı, yarışın adı altında
export function YarisSheets({ yaris, now, sheet, onClose, onResult, resMsg }) {
  const data = yaris.data;
  if (!data) return null;
  const day = canliDay(data, now);
  const name = data.race?.name || "";
  const hm = new Date(now + 3 * 3600e3).toISOString().slice(11, 16);
  const ag = agendaView(data.plan?.agenda, day, hm);
  const prog = dayProgram(data, day);
  return (
    <>
      <Sheet big open={sheet === "sonuc"} onClose={onClose} title={name ? tr("Sonuçlar · {n}", { n: name }) : tr("Sonuçlar")}>
        <div className="sc-res bare">
          <ScAthPanel data={data} ath={scAth(data, day)} day={day} onResult={onResult} resMsg={resMsg} />
        </div>
      </Sheet>
      <Sheet big open={sheet === "grup"} onClose={onClose} title={name ? tr("Gruplar · {n}", { n: name }) : tr("Gruplar")}>
        <div className="sc-res bare">
          <ScGrpPanel data={data} day={day} />
        </div>
      </Sheet>
      <Sheet big open={sheet === "prog"} onClose={onClose} title={name ? tr("Program · {n}", { n: name }) : tr("Program")}>
        <div className="sc-res bare">{prog.length || ag ? <ScProgPanel prog={prog} ag={ag} /> : <p className="sc-vno">{tr("Program yok")}</p>}</div>
      </Sheet>
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { todayStr } from "@/lib/utils/format";
import { dayPlan, girlPlaces, nextDay, ourPlaces, racePhase } from "@/lib/raceDay";
import { ResultCards, ResultsAdd } from "./ResultCards";
import { loadLive } from "./raceLiveStore";
import { RaceSahneWx } from "./RaceWx";
import { t as tr, locale } from "@/lib/i18n";

// Yarış günü üstü (Seyhun 2026-10-28, yaris-tasarim/harita "Yarış günü: saate göre değişen sayfa"):
//   A yarışlar sürerken: rüzgâr (RaceWx, şimdiki ölçüm/tahmin) üstte, altında Multimedya · Parkur
//   B bugünün sonucu gelince: bizimkilerin sırası ve dünden farkı (↑2), "Tüm sonuçlar" Multimedya › Sonuçlar; rüzgâr altta
//   C gün bitince (son yarış bitip 90 dk ya da 18:00): sonuç kısa, sonra yarın (talimat programından ilk start, toplanma; havası yarına açılır);
//     son günün akşamı yarın yerine dönüş.
// Evre raceDay.js racePhase: sayaçtaki yarışlar (raceLive starts) dakikada bir bakılır, belge iki dakikada bir okunur.
const hm = (iso) => new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
const dm = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });

export function useRacePhase(r, orgId, rid, on) {
  const [now, setNow] = useState(() => new Date());
  const [starts, setStarts] = useState([]);
  useEffect(() => {
    if (!on || !rid) return;
    let live = true;
    let n = 0;
    const read = () => loadLive(orgId, rid).then((l) => live && setStarts(l.starts), () => {});
    read();
    const t = setInterval(() => {
      setNow(new Date());
      if (++n % 2 === 0) read();
    }, 60e3);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [on, orgId, rid]);
  const today = todayStr();
  const mine = starts.filter((x) => x.day === today && !x.void);
  return { phase: racePhase({ r, today, now, starts }), races: mine };
}


// Yarış kartının iki kutusu (Sahne, Seyhun 2026-11-25): Bugün "2 bitti yarış" · Sıradaki "12:30 3. start" (gün bitince Durum, sonuç gelince Sonuçlar)
export function dayStats({ r, phase, races, dayAll }) {
  const today = todayStr();
  const last = today >= (r.endDate || r.startDate);
  const fin = races.filter((x) => x.fin).length;
  const cur = races.at(-1);
  const next = cur && fin < races.length ? cur : null;
  // sayaçta start yoksa sonuç belgesindeki yarış sayısı
  const resN = Math.max(0, ...Object.values(r.results?.rows || {}).map((x) => x?.r?.length || 0));
  const done = races.length ? fin || (next ? 0 : races.length) : resN || "";
  return [
    ["Bugün", done === "" ? "" : tr("{n} bitti", { n: done }), "yarış"],
    next ? ["Sıradaki", hm(next.at), tr("{n}. start", { n: next.n })] : phase === "done" ? ["Durum", dayAll > 1 && !last ? "Gün bitti" : "Bitti", ""] : phase === "results" ? ["Sonuçlar", "Geldi|sonuç", ""] : ["Sıradaki", "", "start"],
  ];
}

// Yarış günü (Sahne, Seyhun 2026-11-25): hava paneli ve harita (RaceSahneWx; gün bitince yarının havası), sitesi bağlı değilse sonuçlar ve
// "+" ile sonuç ekleme; gün bitince yarın ya da dönüş satırı. Bugün · Sıradaki kutuları yarış kartında (dayStats).
export function RaceDayTop({ r, rid, chosen, phase, track = false, onResultsFile = null, orgId = "" }) {
  const today = todayStr();
  const places = track ? [] : ourPlaces(r.results, chosen);
  // Kızlar ayrı ve dokununca genel sonuçlar (Seyhun 2026-12-04 "kızlarda kaçıncı onları da görebilmeliyim; tıkladığımda genel sonuç
  // sıralaması"): Takip'teki gibi KIZLAR bölümü ve "Genel sonuçlar" satırı (Genel · Kızlar · Junior süzgeçli sonuç sayfası)
  const girls = girlPlaces(places);
  const last = today >= (r.endDate || r.startDate);
  const tom = nextDay(today);
  return (
    <div className="rz-dtop">
      <RaceSahneWx key={phase} orgId={orgId} r={{ ...r, id: rid }} day={phase === "done" && !last ? tom : ""} />
      {/* Sonuçlar (sitesi bağlı değilse burada) ve "+" ile sonuç ekleme */}
      {!track && (places.length > 0 || onResultsFile) && (
        <div className="rz-res mt-6">
          <div className="rz-res-h">
            <span>{tr("Sonuçlar")}</span>
            <ResultsAdd onFile={onResultsFile} />
          </div>
          {places.length > 0 && <ResultCards list={phase === "done" ? places.slice(0, 4) : places} short={phase === "done"} />}
          {girls.length > 0 && <ResultCards list={girls} short={phase === "done"} title="KIZLAR" />}
          {places.length > 0 && rid && (
            <div className="rz-list mt-2">
              <Link href={`/athletes/races/${rid}/sonuclar`} data-press="row" className="rz-row">
                <span className="rz-k">{tr("Genel sonuçlar")}</span>
                <Icon name="chev" className="ml-auto size-4 shrink-0 opacity-60" />
              </Link>
            </div>
          )}
        </div>
      )}
      {phase === "done" && !track && <NextRow r={r} />}
    </div>
  );
}

// Gün bitince yarın ya da son gün dönüş, beyaz görünümde tek satır
function NextRow({ r }) {
  const today = todayStr();
  const last = today >= (r.endDate || r.startDate);
  const plan = dayPlan(r, nextDay(today));
  const val = last ? [r.returnDate && dm(r.returnDate), r.returnTime].filter(Boolean).join(" · ") || tr("Yazılmadı") : plan.start ? tr("İlk start {t}", { t: plan.start.time }) : plan.first ? `${plan.first.title} ${plan.first.time}` : dm(nextDay(today));
  return (
    <div className="rz-list">
      <div className="rz-row">
        <span className="rz-k">{tr(last ? "Dönüş" : "Yarın")}</span>
        <span className="rz-v">{val}</span>
      </div>
    </div>
  );
}

// Gün bitince yarın (talimat programından ilk start, toplanma) ya da son gün dönüş (Sonuç sekmesinin üstü de, Seyhun 2026-10-30)
export function NextCard({ r }) {
  const today = todayStr();
  const last = today >= (r.endDate || r.startDate);
  const tom = nextDay(today);
  const plan = dayPlan(r, tom);
  const gap = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5);
  const dayNo = gap(r.startDate, today) + 1;
  const dayAll = gap(r.startDate, r.endDate || r.startDate) + 1;
  return last ? (
    <div className="ck-glass mt-3 rounded-2xl px-4 py-3">
      <small className="block text-[0.8125rem] text-white/65">{tr("Dönüş")}</small>
      <b className="block truncate text-[1.25rem] font-bold">{[r.returnDate && dm(r.returnDate), r.returnTime].filter(Boolean).join(" · ") || "Dönüş saati yazılmadı"}</b>
      {r.departFrom && <small className="block truncate text-[0.8125rem] text-white/65">{r.departFrom}</small>}
    </div>
  ) : (
    <div className="ck-glass mt-3 rounded-2xl px-4 py-3">
      <small className="block text-[0.8125rem] text-white/65">Yarın · {dayNo + 1}. gün{dayNo + 1 === dayAll ? " (son)" : ""}</small>
      <b className="block truncate text-[1.25rem] font-bold">{plan.start ? tr("İlk start {t}", { t: plan.start.time }) : plan.first ? `${plan.first.title} ${plan.first.time}` : dm(tom)}</b>
      {plan.first && plan.first !== plan.start && plan.start && <small className="block truncate text-[0.8125rem] text-white/65">{plan.first.title} {plan.first.time}</small>}
    </div>
  );
}

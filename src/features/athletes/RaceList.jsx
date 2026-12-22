"use client";

import { useState } from "react";
import { todayStr } from "@/lib/utils/format";
import { stepsOf } from "./races";
import { t as tr, locale } from "@/lib/i18n";

// Kısa ay adı seçili dilde (Türkçede OCA, ŞUB… aynı)
const MON = { at: (i) => new Date(2026, i, 15).toLocaleDateString(locale(), { month: "short" }).replace(".", "").slice(0, 3).toLocaleUpperCase(locale()) };
const day = (s) => new Date(`${s}T12:00:00`);
const diff = (s) => Math.round((day(s) - day(todayStr())) / 864e5);

// "12 gün kaldı", "Yarın", "Sürüyor", "Bitti"
export function leftText(r) {
  if (!r.startDate) return tr("Tarih yok");
  const a = diff(r.startDate);
  const b = diff(r.endDate || r.startDate);
  if (a > 1) return tr("{n} gün kaldı", { n: a });
  if (a === 1) return tr("Yarın");
  if (a === 0) return tr("Bugün başlıyor");
  return tr(b >= 0 ? "Sürüyor" : "Bitti");
}
export const isPast = (r) => !!r.startDate && diff(r.endDate || r.startDate) < 0;
export const placeText = (r) => [r.district, r.city].filter(Boolean).join(", ");
export const initials = (n = "") => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toLocaleUpperCase("tr-TR");

// Takvim yaprağı: ay + gün aralığı
export function DateBadge({ r, light }) {
  const s = r.startDate && day(r.startDate);
  const e = r.endDate && r.endDate !== r.startDate ? day(r.endDate) : null;
  return (
    <span className={`flex w-[3.75rem] shrink-0 flex-col items-center justify-center rounded-2xl py-2 ${light ? "bg-white/10 text-white" : "bg-rose-500/10 text-rose-700"}`}>
      <span className="text-[0.625rem] font-bold tracking-[.1em]">{s ? MON.at(s.getMonth()) : "—"}</span>
      <b className="text-[1.0625rem] font-semibold leading-tight tabular-nums">
        {s ? s.getDate() : "?"}
        {e && <span className="text-[0.8125rem] font-medium">–{e.getDate()}</span>}
      </b>
    </span>
  );
}

// Sağdaki kısa süre: "12 gün", "Yarın", "Bugün", "Sürüyor", uzaksa "4 ay"
function soonText(r) {
  if (!r.startDate) return "";
  const a = diff(r.startDate);
  if (a > 59) return tr("{n} ay", { n: Math.round(a / 30) });
  if (a > 1) return tr("{n} gün", { n: a });
  return tr(a === 1 ? "Yarın" : a === 0 ? "Bugün" : "Sürüyor");
}

// Liste satırı (ortak Row): solda gün ve haftanın günü, ortada ad ve yer (eksik varsa sarı), sağda kalan süre
// Geniş ekranda (iPad, Mac; Seyhun 2026-11-05 onayı, yaris-tasarim/ipad) satırın sağı sütun sütun: sporcu · hazırlık · kalan süre
export function WideCols({ a, b, c }) {
  return (
    <span className="flex items-center gap-4 text-[0.875rem] font-normal">
      <span className="w-20 truncate">{a}</span>
      <span className="w-28 truncate">{b}</span>
      <span className="w-16 text-right text-[0.9375rem] font-bold">{c}</span>
    </span>
  );
}
// "19–21 Kas", "27 Eki–1 Kas"
const shortRange = (r) => {
  if (!r.startDate) return "";
  const a = day(r.startDate);
  const b = r.endDate && r.endDate !== r.startDate ? day(r.endDate) : null;
  const m = (d) => MON.at(d.getMonth()).charAt(0) + MON.at(d.getMonth()).slice(1).toLocaleLowerCase(locale());
  if (!b) return `${a.getDate()} ${m(a)}`;
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${m(b)}` : `${a.getDate()} ${m(a)}–${b.getDate()} ${m(b)}`;
};
// En iyi derece: yarışa giden sporcularımızın genel sıralamadaki en iyi yeri (sonuç yoksa 0)
const bestPlace = (r) => {
  const rows = r.results?.rows || {};
  const ps = (r.athleteIds || []).map((id) => rows[id]?.place || 0).filter((x) => x > 0);
  return ps.length ? Math.min(...ps) : 0;
};
const monShort = (d) => MON.at(d.getMonth()).charAt(0) + MON.at(d.getMonth()).slice(1).toLocaleLowerCase(locale());
// Satır (Sahne, Seyhun 2026-11-26 "yarışlar sayfasını yeni uygulama tasarımına uygun yap"): solda dar büyük gün, altında ay; ortada ad,
// altında yer · sporcu; sağda limon kalan gün ("23 GÜN"), eksikte kehribar "Sporcu seç" / "N iş eksik"; geçmişte "3. EN İYİ"
// Başka kulübün herkese açık yarışı (other: sharedRaces belgesi): altında yer · açan kulüp, sağda yalnız kalan süre
function RaceRow({ r, past, onOpen }) {
  const s = r.startDate && day(r.startDate);
  const other = !!r.other;
  const n = other ? 0 : r.athleteIds.length;
  const todo = other ? 0 : stepsOf(r).length;
  const close = r.startDate && diff(r.startDate) <= 7;
  const sub = (other ? [placeText(r), r.byName] : [placeText(r), r.abroad && tr("Yurt dışı"), n && tr("{n} sporcu", { n })]).filter(Boolean).join(" · ") || shortRange(r);
  const best = past && !other ? bestPlace(r) : 0;
  const a = r.startDate ? diff(r.startDate) : null;
  let right = null;
  if (past) right = best ? <span className="rsl-n rsl-best"><b className="rsh-c">{best}.</b><small>{tr("en iyi")}</small></span> : null;
  else if (!n && !other) right = <span className="rsl-warn">{tr("Sporcu seç")}</span>;
  else if (close && todo) right = <span className="rsl-warn">{tr("{n} iş eksik", { n: todo })}</span>;
  else if (a != null && a > 1 && a <= 59) right = <span className="rsl-n"><b className="rsh-c">{a}</b><small>{tr("gün")}</small></span>;
  else if (a != null) right = <span className="rsl-n"><b className="rsh-c">{soonText(r)}</b></span>;
  return (
    <button type="button" onClick={() => onOpen(r)} data-press="row" className="rsl-row">
      <span className={`rsl-day ${past ? "rsl-past" : ""}`}>
        <b className="rsh-c">{s ? s.getDate() : "?"}</b>
        <small>{s ? monShort(s) : "—"}</small>
      </span>
      <span className="rsl-k">
        <b>{r.name || tr("Adsız yarış")}</b>
        {sub && <small>{sub}</small>}
      </span>
      {right}
    </button>
  );
}

// Sıradaki ya da süren yarış (Sahne): yarış detayındaki yarış kartı gibi; tarih · yer, dar büyük ad, sağda limon kalan gün (yarışta kırmızı
// noktalı "Yarışta · 2. gün"); altında üç kutu Sporcu · Evrak · Yapılacak
function NextCard({ r, onOpen }) {
  const a = diff(r.startDate);
  const on = a <= 0 && diff(r.endDate || r.startDate) >= 0;
  const todo = stepsOf(r).length;
  const n = r.athleteIds.length;
  const where = [shortRange(r), placeText(r)].filter(Boolean).join(" · ");
  const cnt = on ? null : a > 1 ? [a, tr("gün kaldı")] : [tr(a === 1 ? "Yarın" : "Bugün"), ""];
  return (
    <button type="button" onClick={() => onOpen(r)} data-press="row" className="rsh-hero rsl-hero" aria-label={tr("Sıradaki yarış: {n}", { n: r.name || "" })}>
      {on ? <span className="rsl-on">{tr("Yarışta · {n}. gün", { n: 1 - a })}</span> : <span className="rsh-k">{tr("Sıradaki")}</span>}
      <b className={`rsh-c rsh-tt ${cnt ? "rsh-pr" : ""}`}>{r.name || tr("Adsız yarış")}</b>
      {where && <span className="rsh-sub">{where}</span>}
      {!r.gizli && <span className="rsl-tag">{tr("Herkese açık")}</span>}
      {cnt && (
        <span className="rsh-cnt">
          <b className={`rsh-c ${cnt[1] ? "" : "rsl-cnt-w"}`}>{cnt[0]}</b>
          {cnt[1] && <small>{cnt[1]}</small>}
        </span>
      )}
      <span className="rsh-now rsl-facts">
        <span>
          <span>{tr("Sporcu")}</span>
          <b className={`rsh-c ${n ? "" : "rsl-amber"}`}>{n || tr("Seç")}</b>
        </span>
        <span>
          <span>{tr("Evrak")}</span>
          <b className="rsh-c">{tr(r.docsAt ? "Hazır" : "Yok")}</b>
        </span>
        <span>
          <span>{tr("Yapılacak")}</span>
          <b className={`rsh-c ${todo ? "rsl-amber" : ""}`}>{todo ? tr("{n} iş", { n: todo }) : tr("Tamam")}</b>
        </span>
      </span>
    </button>
  );
}

// Yarış listesi (Sahne, Seyhun 2026-11-26; CSS raceListSahne.css): üstte çubuk (head), Sıradaki yarış kartı, Yaklaşan; Geçmiş son iki
// yarış ("Tümü" hepsini açar), extra. iPad'de iki sütun.
// Kulüp listesi (Seyhun 2026-12-07, örnek https://claude.ai/artifact/Cu6gXLj8iK3pEXNSKLJyou): title ile büyük "Yarışlar" ve sayılar;
// others: başka kulüplerin herkese açık yarışları (lib/sharedRace.js othersOf) Yaklaşan ve Geçmiş'e karışır, Sıradaki yalnız kulübün yarışı.
const PAST_N = 2;
export function RaceList({ races, others = [], onOpen, head, title = false, extra = null, hidden = 0, children }) {
  const [showPast, setShowPast] = useState(false);
  const list = [...(races || []), ...(races ? others.map((s) => ({ ...s, other: true })) : [])];
  const up = list.filter((r) => !isPast(r)).sort((a, b) => (a.startDate || "9").localeCompare(b.startDate || "9"));
  const past = list.filter(isPast).sort((a, b) => b.startDate.localeCompare(a.startDate));
  const next = up.find((r) => r.startDate && !r.other);
  const rest = up.filter((r) => r !== next);
  const pastShown = showPast ? past : past.slice(0, PAST_N);

  return (
    <>
      <section className="rsl-head pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={tr("Yarışlar")}>
        {head}
        {title && (
          <>
            <h1 className="rsl-title">{tr("Yarışlar")}</h1>
            {races && list.length > 0 && <p className="rsl-sub">{[up.length && tr("{n} yaklaşan", { n: up.length }), past.length && tr("{n} geçmiş", { n: past.length })].filter(Boolean).join(" · ")}</p>}
          </>
        )}
      </section>
      {children}
      {races && !list.length && !hidden && <p className="py-8 text-center text-[0.9375rem] text-mut">{tr("Henüz yarış yok")}</p>}
      <div className="rsl-cols">
        <div>
          {next && (
            <section>
              {!title && <h2 className="rsl-h">{tr("Sıradaki")}</h2>}
              <NextCard r={next} onOpen={onOpen} />
            </section>
          )}
          {races && list.length > 0 && !up.length && <p className="py-6 text-center text-[0.9375rem] text-mut">{tr("Yaklaşan yarış yok")}</p>}
          {rest.length > 0 && (
            <section>
              <h2 className="rsl-h">{tr("Yaklaşan")}</h2>
              <div className="fs-list">
                {rest.map((r) => (
                  <RaceRow key={r.id} r={r} onOpen={onOpen} />
                ))}
              </div>
            </section>
          )}
        </div>
        <div>
          {past.length > 0 && (
            <section>
              <div className="rsl-h">
                <h2>{tr("Geçmiş")}</h2>
                {past.length > PAST_N && (
                  <button type="button" onClick={() => setShowPast((v) => !v)} aria-expanded={showPast} data-press className="rsl-all">
                    {tr(showPast ? "Az" : "Tümü")}
                  </button>
                )}
              </div>
              <div className="fs-list">
                {pastShown.map((r) => (
                  <RaceRow key={r.id} r={r} past onOpen={onOpen} />
                ))}
              </div>
            </section>
          )}
          {extra && <div className="fs-list rsl-extra">{extra}</div>}
        </div>
      </div>
    </>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWeather, usePlace } from "./useWeather";
import { PlacePicker } from "./PlacePicker";
import { dayHours, dirDeg, knColor, nowOf, placeLabel, windName, windTop } from "./weather";
import { rainSpan } from "./WindRibbon";
import { WindArrow, WindChart, rainText, useObsRows } from "./WxPanel";
import { dayWeather } from "@/lib/homeTiles";
import "./havaKagit.css";

// Hava kutusu, kâğıt görünümü (Seyhun 2026-12-08 "ana sayfada hava durumunu herkes için grafik olarak göstermeliyiz, gerçekleşeni de, konuma göre;
// ana sayfa ve Hava sayfası tasarımı yenilensin"; örnek https://claude.ai/artifact/8scn6LYxRJhbb6Hp5sX6RC). Ana sayfa (her hesap türü) ve Hava
// sayfası bu tek bileşeni kullanır: üstte "Konumun · yer" + Değiştir (hava yeri penceresi), ölçülen ya da tahmin rüzgâr büyük ince rakam, yön ve
// sağanak, sıcaklık; altında ortak rüzgâr grafiği (WindChart: yeşil ölçülen, ince tahmin, noktalı sağanak, mavi yağış bandı, 3 saatlik aralıklar),
// en altta tek satır yağış. Hava sayfası kendi w / rows / radar değerlerini (radarla düzeltilmiş) verir, ana sayfa vermez.
export function HavaKutu({ date, today, nowH, w: wIn, rows: rowsIn, radar = null, onOpen, className = "", compact = false, days = null, onSel = null }) {
  const own = useWeather();
  const w = wIn || own.w;
  const router = useRouter();
  const place = usePlace();
  const [pick, setPick] = useState(false);
  const [more, setMore] = useState(false);
  const isToday = date === today;
  const rows = rowsIn || dayHours(w, date) || [];
  const n = nowOf(w);
  const dw = dayWeather(w, rows, date);
  const nowObs = useObsRows(today, today);
  const day = useObsRows(date, today);
  const last = nowObs.rows.at(-1);
  const real = isToday && last && new Date().getHours() - +last.hh <= 2 ? last : null;
  const base = isToday ? n : rows.find((r) => r.hh === "12") || rows[0];
  const cur = base && (real ? { ...base, wind: Math.round(real.wind), gust: real.gust != null ? Math.round(real.gust) : base.gust, dir: real.dir ?? base.dir } : base);
  const rain = rainText(rows, isToday ? nowH : -1, isToday ? radar : null);
  const open = onOpen || (() => (w ? router.push("/weather") : own.refresh(true)));
  // Ana sayfada (compact) kutu kapalı açılır: bugün + 7 gün şeridi; hero dokununca grafik ve yağış açılır (Seyhun 2026-12-08 "çok yer kaplamasın ama bugünü ve haftayı göreyim")
  const shown = !compact || more;
  const dname = isToday ? "" : new Date(`${date}T12:00`).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric" });
  return (
    <section className={`hk ${className}`} data-c={compact ? "1" : undefined} aria-label="Hava">
      <div className="hk-loc">
        <span className="hk-where">
          <i data-auto={place?.auto ? "1" : undefined} aria-hidden="true" />
          {place ? `${place.auto ? "Konumun" : "Seçili yer"} · ${placeLabel(place)}` : ""}
        </span>
        <button type="button" onClick={() => setPick(true)} data-press className="hk-chg">
          Değiştir
        </button>
      </div>
      {cur ? (
        <button type="button" onClick={compact ? () => setMore((v) => !v) : open} className="hk-now" aria-label={compact ? "Hava grafiği" : "Hava ayrıntısı"} aria-expanded={compact ? more : undefined}>
          <span className="hk-live">
            {real ? `Ölçülen ${real.hh}:00` : "Tahmin"}
            {dname ? ` · ${dname}` : ""}
          </span>
          <span className="hk-row">
            <b className="hk-big num">
              {Math.round(cur.wind ?? 0)}
              <small>kn</small>
            </b>
            <span className="hk-info">
              <b>
                <WindArrow dir={cur.dir} size={12} color="currentColor" /> {windName(cur.dir)?.[0] || ""} {dirDeg(cur.dir)}
              </b>
              <span>
                sağanak {Math.round(cur.gust ?? cur.wind ?? 0)}
              </span>
            </span>
            {cur.t != null && (
              <span className="hk-t num">
                <b>{Math.round(cur.t)}°</b>
                {dw ? `${dw.min}° / ${dw.max}°` : ""}
              </span>
            )}
          </span>
        </button>
      ) : (
        <div className="hk-sk" role="status" aria-label="Hava yükleniyor">
          <i className="shimmer hk-sk-a" />
          <i className="shimmer hk-sk-b" />
        </div>
      )}
      {compact && days && <WeekStrip w={w} days={days} date={date} today={today} onSel={onSel} />}
      {shown && rows.length > 0 && <WindChart rows={rows} nowH={isToday ? nowH : null} onOpen={compact ? () => setMore(false) : open} obs={day.rows} radar={isToday ? radar : null} maxKn={windTop(w)} colored />}
      {shown && rows.length > 0 && (
        <p className="hk-lg">
          <span>tahmin</span>
          <span data-k="g">sağanak</span>
          {day.rows.length > 0 && <span data-k="o">ölçülen</span>}
        </p>
      )}
      {shown && rain && <p className="hk-rain">Yağış · {rain}</p>}
      {compact && more && (
        <button type="button" onClick={open} data-press className="hk-pg">
          Hava sayfası
        </button>
      )}
      <PlacePicker open={pick} onClose={() => setPick(false)} />
    </section>
  );
}

// 7 günlük şerit: her hücre günün en güçlü rüzgârına göre renkli ve rakamlı (knColor, tek ölçek), yağmurlu günde mavi nokta; dokununca gün seçilir.
function WeekStrip({ w, days, date, today, onSel }) {
  return (
    <div className="hk-wk" role="tablist" aria-label="Günler">
      {days.map((d) => {
        const rows = (dayHours(w, d) || []).filter((r) => r.hh >= "06" && r.hh <= "21");
        const mx = rows.length ? Math.round(Math.max(...rows.map((r) => r.wind ?? 0))) : null;
        const wet = rows.length > 0 && rainSpan(rows)?.here;
        const x = new Date(`${d}T12:00`);
        return (
          <button key={d} type="button" role="tab" aria-selected={d === date} data-press onClick={() => onSel?.(d)} className={`hk-d ${d === date ? "on" : ""}`}>
            <i style={{ background: mx != null ? knColor(mx) : "#e8eef2" }}>
              {mx ?? "–"}
              {wet && <u aria-label="yağmur" />}
            </i>
            {d === today ? "BUG" : x.toLocaleDateString("tr-TR", { weekday: "short" }).replace(".", "").toLocaleUpperCase("tr-TR").slice(0, 3)}
          </button>
        );
      })}
    </div>
  );
}

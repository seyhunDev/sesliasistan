"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWeather, usePlace } from "./useWeather";
import { PlacePicker } from "./PlacePicker";
import { HourTable } from "./HourTable";
import { dayHours, dirDeg, nowOf, placeLabel, windName, windTop } from "./weather";
import { WindArrow, WindChart, rainText, useObsRows } from "./WxPanel";
import { dayWeather } from "@/lib/homeTiles";
import "./havaKagit.css";

// Hava kutusu, kâğıt görünümü (Seyhun 2026-12-08 "ana sayfada hava durumunu herkes için grafik olarak göstermeliyiz, gerçekleşeni de, konuma göre;
// ana sayfa ve Hava sayfası tasarımı yenilensin"; örnek https://claude.ai/artifact/8scn6LYxRJhbb6Hp5sX6RC). Ana sayfa (her hesap türü) ve Hava
// sayfası bu tek bileşeni kullanır: üstte "Konumun · yer" + Değiştir (hava yeri penceresi), ölçülen ya da tahmin rüzgâr büyük ince rakam, yön ve
// sağanak, sıcaklık; altında ortak rüzgâr grafiği (WindChart: yeşil ölçülen, ince tahmin, noktalı sağanak, mavi yağış bandı, 3 saatlik aralıklar),
// en altta tek satır yağış. Hava sayfası kendi w / rows / radar değerlerini (radarla düzeltilmiş) verir, ana sayfa vermez.
const nextDate = (d) => {
  const x = new Date(`${d}T12:00`);
  x.setDate(x.getDate() + 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

export function HavaKutu({ date, today, nowH, w: wIn, rows: rowsIn, radar = null, onOpen, className = "", tablo = false }) {
  const own = useWeather();
  const w = wIn || own.w;
  const router = useRouter();
  const place = usePlace();
  const [pick, setPick] = useState(false);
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
  const dname = isToday ? "" : new Date(`${date}T12:00`).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric" });
  return (
    <section className={`hk ${className}`} aria-label="Hava">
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
        <button type="button" onClick={open} className="hk-now" aria-label="Hava ayrıntısı">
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
      {rows.length > 0 && <WindChart rows={rows} nowH={isToday ? nowH : null} onOpen={open} obs={day.rows} radar={isToday ? radar : null} maxKn={windTop(w)} />}
      {rows.length > 0 && (
        <p className="hk-lg">
          <span>tahmin</span>
          <span data-k="g">sağanak</span>
          {day.rows.length > 0 && <span data-k="o">ölçülen</span>}
        </p>
      )}
      {rain && <p className="hk-rain">Yağış · {rain}</p>}
      {tablo && rows.length > 0 && <HourTable key={date} rows={rows} next={dayHours(w, nextDate(date))} date={date} tone="acik" flat noChart className="hk-tbl" />}
      <PlacePicker open={pick} onClose={() => setPick(false)} />
    </section>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWeather, usePlace } from "./useWeather";
import { PlacePicker } from "./PlacePicker";
import { dayHours, daySummary, dirDeg, knColor, nowOf, placeLabel, windName, windTop } from "./weather";
import { rainSpan } from "./WindRibbon";
import { WindArrow, WindChart, rainText, useObsRows } from "./WxPanel";
import { dayWeather } from "@/lib/homeTiles";
import "./havaKagit.css";
import { t as tr, locale } from "@/lib/i18n";
import { WX_MODEL_LABEL } from "@/lib/wxModel";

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
  const sum = daySummary(rows, day.rows, isToday);
  const rain = rainText(rows, isToday ? nowH : -1, isToday ? radar : null);
  const open = onOpen || (() => (w ? router.push("/weather") : own.refresh(true)));
  // Ana sayfada (compact) Hava satırı açılınca grafik hemen görünür, altında 3 saatlik sade gösterge ve gün kareleri (Seyhun 2026-12-09 "Yap",
  // örnek https://claude.ai/artifact/Urer8zki5zYt6vzSV5pbpb: Windguru tarzı sade; kareye dokununca grafik o güne geçer)
  const dname = isToday ? "" : new Date(`${date}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric" });
  return (
    <section className={`hk ${className}`} data-c={compact ? "1" : undefined} aria-label={tr("Hava")}>
      <div className="hk-loc">
        <span className="hk-where">
          <i data-auto={place?.auto ? "1" : undefined} aria-hidden="true" />
          {place ? `${tr(place.auto ? "Konumun" : "Seçili yer")} · ${placeLabel(place)}` : ""}
        </span>
        <button type="button" onClick={() => setPick(true)} data-press className="hk-chg">
          {tr("Değiştir")}
        </button>
      </div>
      {cur ? (
        <button type="button" onClick={compact ? () => setMore((v) => !v) : open} className="hk-now" aria-label={tr(compact ? "Hava grafiği" : "Hava ayrıntısı")} aria-expanded={compact ? more : undefined}>
          <span className="hk-tag" data-o={real ? "1" : undefined}>
            {isToday
              ? real
                ? `${tr("ŞİMDİ")} · ${tr("ölçülen")} · ${nowObs.station?.name ? `${nowObs.station.name} ` : ""}${real.hh}:00`
                : `${tr("ŞİMDİ")} · ${tr("tahmin")} · ${WX_MODEL_LABEL}`
              : `${dname} · ${tr("tahmin")} · ${WX_MODEL_LABEL}`}
          </span>
          <span className="hk-row">
            <b className="hk-big num">
              {isToday || !sum ? Math.round(cur.wind ?? 0) : `${sum.lo}–${sum.hi}`}
              <small>{tr("kn")}</small>
            </b>
            <span className="hk-info">
              <b>
                <WindArrow dir={cur.dir} size={12} color="currentColor" /> {tr(windName(cur.dir)?.[0] || "")} {dirDeg(cur.dir)}
              </b>
              <span>
                {tr("sağanak {n}", { n: isToday || !sum ? Math.round(cur.gust ?? cur.wind ?? 0) : sum.gust })}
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
        <div className="hk-sk" role="status" aria-label={tr("Hava yükleniyor")}>
          <i className="shimmer hk-sk-a" />
          <i className="shimmer hk-sk-b" />
        </div>
      )}
      {rows.length > 0 && <WindChart rows={rows} nowH={isToday ? nowH : null} onOpen={open} obs={day.rows} radar={isToday ? radar : null} maxKn={windTop(w)} colored bands={false} />}
      {rows.length > 0 && (
        <p className="hk-lg">
          <span>{`${tr("tahmin")} · ${WX_MODEL_LABEL}`}</span>
          <span data-k="g">{tr("sağanak")}</span>
          {day.rows.length > 0 && <span data-k="o">{tr("ölçülen")}</span>}
        </p>
      )}
      {compact && rows.length > 0 && <HourGauge rows={rows} />}
      {compact && days && <DaySquares w={w} days={days.slice(0, 5)} date={date} today={today} onSel={onSel} />}
      {rain && <p className="hk-rain">Yağış · {rain}</p>}
      {compact && (
        <button type="button" onClick={open} data-press className="hk-pg">
          {tr("Hava sayfası")}
        </button>
      )}
      <PlacePicker open={pick} onClose={() => setPick(false)} />
    </section>
  );
}

// Saatlik sade gösterge (Windguru tarzı): 06–21 arası 3 saatte bir yön oku, rüzgâr (ölçek rengi kutuda), sağanak, sıcaklık
const GH = ["06", "09", "12", "15", "18", "21"];
export function HourGauge({ rows }) {
  const by = Object.fromEntries(rows.map((r) => [r.hh, r]));
  const hs = GH.filter((h) => by[h]);
  if (!hs.length) return null;
  return (
    <div className="hk-gg" style={{ gridTemplateColumns: `3.4rem repeat(${hs.length}, minmax(0, 1fr))` }} aria-label={tr("Saat saat")}>
      <span />
      {hs.map((h) => (
        <span key={h} className="hk-gh">
          {h}
        </span>
      ))}
      <span className="hk-gl">{tr("yön")}</span>
      {hs.map((h) => (
        <span key={h} className="hk-ga">
          <WindArrow dir={by[h].dir} size={13} color="currentColor" />
        </span>
      ))}
      <span className="hk-gl">{tr("rüzgâr")}</span>
      {hs.map((h) => (
        <span key={h} className="hk-gk num" style={{ background: knColor(by[h].wind ?? 0) }}>
          {Math.round(by[h].wind ?? 0)}
        </span>
      ))}
      <span className="hk-gl">{tr("sağanak")}</span>
      {hs.map((h) => (
        <span key={h} className="hk-gv num">
          {by[h].gust != null ? Math.round(by[h].gust) : "–"}
        </span>
      ))}
      <span className="hk-gl">{tr("°C")}</span>
      {hs.map((h) => (
        <span key={h} className="hk-gv num">
          {by[h].t != null ? `${Math.round(by[h].t)}°` : "–"}
        </span>
      ))}
    </div>
  );
}

// Gün kareleri: her karede gün adı, küçük rüzgâr grafiği (alan rengi günün en güçlü rüzgârı, noktalı sağanak), en düşük–en yüksek rüzgâr,
// en güçlü sağanak, en yüksek sıcaklık, yağmurlu günde mavi nokta. Dokununca gün seçilir. scroll: Hava sayfasında yatay kayar (geçmiş günler solda).
const MW = 80;
const MH = 30;
function Mini({ rows, top, hi }) {
  const x = (h) => 2 + ((h - 6) / 15) * (MW - 4);
  const y = (v) => MH - 2 - (Math.min(v ?? 0, top) / top) * (MH - 4);
  const pts = rows.map((r) => [x(+r.hh), y(r.wind), y(r.gust ?? r.wind)]);
  const line = pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join(" ");
  const gust = pts.map(([a, , c], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${c.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${MW} ${MH}`} className="hk-sqc" aria-hidden="true">
      <path d={`${line} L${pts.at(-1)[0].toFixed(1)} ${MH} L${pts[0][0].toFixed(1)} ${MH} Z`} fill={knColor(hi)} opacity=".6" />
      <path d={gust} stroke="#8a877e" strokeWidth="1" strokeDasharray="1.5 2.5" fill="none" />
      <path d={line} stroke="#26262a" strokeWidth="1.3" fill="none" strokeLinejoin="round" />
    </svg>
  );
}
export function DaySquares({ w, days, date, today, onSel, scroll = false, boxRef = null }) {
  const top = Math.max(20, windTop(w) || 0);
  const obsToday = useObsRows(today, today);
  return (
    <>
    <div ref={boxRef} className={`hk-sq ${scroll ? "hk-sq-x" : ""}`} style={scroll ? undefined : { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} aria-label={tr("Günler")}>
      {days.map((d) => {
        const all = dayHours(w, d) || [];
        const rows = all.filter((r) => r.hh >= "06" && r.hh <= "21");
        const sm = daySummary(rows, d === today ? obsToday.rows : [], d === today);
        const lo = sm ? sm.lo : null;
        const hi = sm ? sm.hi : null;
        const g = sm ? sm.gust : null;
        const ts = all.map((r) => r.t).filter((v) => v != null);
        const tmax = ts.length ? Math.round(Math.max(...ts)) : null;
        const wet = rows.length > 0 && rainSpan(rows)?.here;
        const x = new Date(`${d}T12:00`);
        const name = d === today ? tr("Bugün") : x.toLocaleDateString(locale(), { weekday: "short" }).replace(".", "");
        return (
          <button key={d} type="button" aria-pressed={d === date} data-press onClick={() => onSel?.(d)} className={`hk-sqd ${d === date ? "on" : ""} ${d < today ? "old" : ""}`} aria-label={x.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}>
            <span className="hk-sqn">
              <b>{name}</b>
              {wet ? <u aria-label={tr("yağmur")} /> : d !== today && <small className="num">{x.getDate()}</small>}
            </span>
            {rows.length > 1 ? <Mini rows={rows} top={top} hi={hi} /> : <span className="hk-sqc" />}
            <span className="hk-sqw num">
              {lo != null ? `${lo}–${hi}` : "–"}
              <small> {tr("kn")}</small>
            </span>
            <span className="hk-sqs num">
              <span>{g != null ? `${tr("s")} ${g}` : ""}</span>
              <span>{tmax != null ? `${tmax}°` : ""}</span>
            </span>
          </button>
        );
      })}
    </div>
    <p className="hk-src">{`${tr("tahmin")} · ${WX_MODEL_LABEL} · 06–21 · ${tr("bugün: geçen saatler ölçülen")}`}</p>
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { DayNav } from "@/features/weather/DayNav";
import { HourTable } from "@/features/weather/HourTable";
import { useWindObs } from "@/features/weather/useWindObs";
import { RegionMap } from "@/features/weather/RegionMap";
import { NowRain } from "@/features/weather/NowRain";
import { useRainRadar } from "@/features/weather/useRainRadar";
import { radarRows } from "@/features/weather/rainLine";
import { dirDeg, kn, sky, skyLabel, windName } from "@/features/weather/weather";
import { SkyIcon, WindArrow, WindChart, rainText } from "@/features/weather/WxPanel";
import { todayStr } from "@/lib/utils/format";
import "@/features/home/sporcu.css";
import "./raceSahne.css";
import "@/features/weather/havaKagit.css";
import { forecastFrom, lastForecastDay, loadRaceDay, raceDays, wxDays } from "./raceWeather";
import { RacePlaceSheet } from "./RacePlace";
import { saveRaceSpot } from "./races";
import { useToast } from "@/components/ui/ToastProvider";
import { t as tr, locale } from "@/lib/i18n";

// Yarışın havası, hava sayfasıyla aynı tasarım (Seyhun 2026-10-26: "bizim hava durumu sayfamızda kullandığımız tasarımın aynısı"):
// üstte sıcaklık, gök, rüzgâr; altında aynı saat saat tablo (HourTable; yarış yerinin ölçümüyle; Seyhun 2026-11-03 "her yerde ortak tasarım"). Veri loadRaceDay (antrenman günü › Hava ile ortak).

function useDay(r, day, tick = 0) {
  const [got, setGot] = useState({ key: "", rows: null, place: "", err: "" });
  const key = `${r.id}|${day}|${tick}|${r.spot?.lat ?? ""}`;
  useEffect(() => {
    if (!day) return;
    let on = true;
    loadRaceDay(r, day, tick > 0).then(
      (d) => on && setGot({ key, rows: d.rows, place: d.place, at: d.lat != null ? { lat: d.lat, lon: d.lon } : null, err: "" }),
      (e) => on && setGot({ key, rows: null, place: "", err: e?.message || "Hava tahmini alınamadı" }),
    );
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return got.key === key ? got : { rows: null, err: "", loading: true };
}

const nowHH = () => String(new Date().getHours()).padStart(2, "0");

// Sıcaklık · gök · rüzgâr satırı ve grafik (lacivert zeminde)
export function DayChart({ rows: fcRows, day, at, marks = [] }) {
  const today = todayStr();
  const isToday = day === today;
  // Bugün: radar yarışın yerinde yağış görmüyorsa şu anki ve son saatlerin yağmuru gösterilmez (ana sayfa ile aynı); altında turuncu "Şu an" satırı
  const radar = useRainRadar(isToday ? at : null);
  const rows = isToday ? radarRows(fcRows, radar) : fcRows;
  const top = rows.reduce((a, h) => (h.wind > a.wind ? h : a), rows[0]);
  const v = (isToday && rows.find((h) => h.hh === nowHH())) || top;
  const ts = rows.map((h) => h.t).filter((t) => t != null);
  return (
    <>
      <div className="flex items-center gap-3">
        {v.t != null && <span className="shrink-0 text-[2.25rem] font-bold leading-none tracking-[-.04em] tabular-nums">{Math.round(v.t)}°</span>}
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block truncate text-[0.9375rem] font-semibold">{v.code != null ? skyLabel(v.code, v.day) : ""}</b>
          {ts.length > 0 && <small className="block truncate text-[0.8125rem] tabular-nums text-white/65">{Math.round(Math.min(...ts))}° / {Math.round(Math.max(...ts))}°</small>}
        </span>
        <span className="shrink-0 text-right leading-tight">
          <small className="block text-[0.75rem] text-white/65">
            {tr(windName(v.dir)[0])} {dirDeg(v.dir)} · {isToday && v !== top ? tr("şimdi") : tr("en sert {h}:00", { h: top.hh })}
          </small>
          <b className="text-[1.375rem] font-bold tracking-[-.02em] tabular-nums">
            {kn(Math.round(v.wind), Math.round(v.gust))}
            <span className="text-[0.8125rem] font-medium text-white/60"> {tr("kn")}</span>
          </b>
        </span>
      </div>
      <HourTable key={day} rows={rows} date={day} place={at} far marks={marks} className="mt-2.5" />
      {isToday && at && <NowRain place={at} rows={fcRows} radar={radar} />}
    </>
  );
}

// Yüklenirken: DayChart'ın bütün biçimi tek parça (Seyhun 2026-10-31 "hepsi bir bütün olarak loading olmalı… veri gelince o alan büyüyor,
// öyle olmasın"): sıcaklık satırı ve saat saat tablo aynı yerde
// soluk kutular; üstlerinden ince ışık geçer (.ck-shim). Bir gün açıldıktan sonra başka güne geçerken alan son yüksekliğini korur.
export function Wait() {
  return (
    <div role="status" aria-label={tr("Hava yükleniyor")}>
      <div className="flex h-[2.6875rem] items-center gap-3">
        <span className="ck-shim h-9 w-16 rounded-xl" />
        <span className="flex-1 space-y-1.5">
          <span className="ck-shim block h-3.5 w-28 rounded-full" />
          <span className="ck-shim block h-3 w-16 rounded-full" />
        </span>
        <span className="ck-shim h-7 w-20 rounded-xl" />
      </div>
      <div className="ck-shim mt-2.5 h-[12.875rem] w-full rounded-[1.125rem]" />
    </div>
  );
}

// Yarış sayfasının üstünde (lacivert) tek hava yeri (Seyhun 2026-10-26: "hava durumunu birçok yerde gösteriyoruz… günlere göre
// seçebiliyoruz ya, o çok güzel"): yarış günleri gün gün, güne dokununca grafik o güne geçer. Ayrı Hava sekmesi ve Multimedya'daki
// Hava kalktı. Tahmin henüz çıkmadıysa (ilk gün 16 günden ileride) hiç görünmez.
// day: açılışta seçili gün (yarış günü akşamı yarın, RaceDayTop)
// pinned: gün dışarıdan seçilir (Saha, üstteki tek Bugün ▾; Seyhun 2026-10-30); kendi gün düğmesi çizilmez, kaydırınca onDay(±1)
// Gün ‹ Dün · Bugün · Yarın › satırıyla değişir (DayNav; Seyhun 2026-11-04: kaydırmayla gün değişmez, tablo yalnız yana kayar); yarıştan önceki 5 gün de gezilir (wxDays)
// fill: yarış günü sayfası (RaceDayTop) tek ekran; bölge haritası düğme yerine açık önizleme olarak kalan yeri doldurur, dokununca tam ekran
// (Seyhun 2026-11-03: "harita butonunu daha açık kullanalım, sayfa sığsın")
export function RaceWx({ r, day = "", mini = false, pinned = "", onDay = null, marks = [], fill = false }) {
  const today = todayStr();
  const race = raceDays(r);
  const days = wxDays(r, today);
  const first = pinned || race.find((d) => d >= today) || race[race.length - 1] || "";
  const [own, setSel] = useState(race.includes(day) ? day : first);
  const sel = pinned || own;
  // Son açılan günün alan yüksekliği: başka gün yüklenirken alan küçülüp büyümesin (sayfa zıplamasın)
  const area = useRef(null);
  const [tall, setTall] = useState(0);
  // gün değişmeden hemen önce (kaydırma, gün listesi) açık günün yüksekliği alınır; ResizeObserver grafiğin kendi ölçümüyle döngüye giriyordu
  const keep = () => area.current?.dataset.ready === "1" && setTall(Math.round(area.current.offsetHeight));
  const step = (k) => {
    keep();
    if (pinned) return onDay?.(k);
    const i = days.indexOf(sel) + k;
    if (i >= 0 && i < days.length) setSel(days[i]);
  };
  const late = sel && sel > lastForecastDay(today);
  const d = useDay(r, late ? "" : sel);
  // Gerçekleşen rüzgâr en yakın istasyondan (grafikle aynı istek, önbellekten): hangi istasyon ve uzaklığı başlıkta yazar
  const ob = useWindObs(d.at, late ? "" : sel, today, true);
  if (!first || first > lastForecastDay(today)) return null;
  return (
    <section className={fill ? "mt-4 flex flex-1 flex-col" : "mt-4"} aria-label={tr("Yarış havası")}>
      {/* Gün değiştirme (Seyhun 2026-11-04 "bugün seçili, yarın / sonraki gün ileri geri"): tek satır ‹ Dün · Bugün · Yarın ›; kaydırmayla gün değişmez, tablo yalnız yana kayar.
          pinned: gün dışarıdan seçilir (Saha), satır çizilmez */}
      {!pinned && days.length > 1 && <DayNav sel={sel} days={days} today={today} onStep={step} />}
      {/* Seyhun 2026-10-26: gün değişince yüklenirken alan küçülüp sayfa zıplıyordu; her durumda grafikle aynı yükseklik */}
      <div ref={area} data-ready={d.rows?.length && !late ? "1" : "0"} className="flex min-h-[16.25rem] flex-col" style={!d.rows?.length && tall ? { minHeight: tall } : undefined}>
        {late ? (
          <p className="m-auto text-center text-[0.875rem] text-white/70">Tahmin {new Date(`${forecastFrom(sel)}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long" })} tarihinden sonra çıkar.</p>
        ) : d.rows?.length ? (
          <DayChart rows={d.rows} day={sel} at={d.at} marks={marks} />
        ) : d.err ? (
          <p className="m-auto text-center text-[0.875rem] text-white/70">{tr("Hava tahmini alınamadı.")}</p>
        ) : (
          <Wait />
        )}
      </div>
      {/* Bölge haritası (Seyhun 2026-10-28: "yarışların havasında da aynı haritayı görmek istiyorum"): yarış yerinin çevresi, rüzgâr / yağış,
          −2 sa … +24 kaydırıcı ve Oynat, sayfada tablonun altında (inline; tek parmak sayfayı kaydırır). Dokunmak yarışın yerini değiştirmez. */}
      {fill && !late && !d.err && (
        <div className="relative mt-3 flex min-h-[7rem] flex-1 flex-col">
          {d.at ? (
            <RegionMap inline className="flex-1" place={d.at} day={sel} station={ob?.station?.km <= 30 ? ob.station : null} obs={sel === today && ob?.station?.km <= 30 ? ob?.rows : null} />
          ) : (
            <div className="ck-shim flex-1 rounded-[1.125rem]" aria-hidden="true" />
          )}
        </div>
      )}
      {!fill && !d.at && !mini && !late && !d.err && <div className="ck-shim mt-3 h-[18rem] rounded-[1.125rem]" aria-hidden="true" />}
      {!fill && d.at && (
        <div className="mt-3">
          <RegionMap place={d.at} day={sel} station={ob?.station?.km <= 30 ? ob.station : null} obs={sel === today && ob?.station?.km <= 30 ? ob?.rows : null} inline />
        </div>
      )}
    </section>
  );
}

// Yarış detayının havası "Sahne" (Seyhun 2026-11-25 "Yap"; örnek project-files/yaris-detay-sahne/ornek.html): ana sayfadaki hava paneliyle
// aynı (.sh-wxp, ortak WindChart). Üstte ölçülen (bugün, 2 saatten yeni) ya da tahmin rüzgâr dev rakamla, ok, adı, derece, sağanak; sağda sıcaklık.
// Birden çok yarış günü varsa altında gün kutuları (sh-day), dokununca o gün. Grafiğe dokununca saat saat tablo yerinde açılır.
// Sağ üstte sade Yer ve Harita düğmeleri (Seyhun 2026-12-10 "Önerini yap", örnek XtRp2ktNKM3t9prHPkEum5): Yer yer seçme penceresini açar,
// Harita grafiğin yerinde bölge haritasını gösterir (tekrar basınca grafik). Eski Hava yeri / Harita satırları kalktı. day: açılışta seçili gün (yarış günü akşamı yarın).
export function RaceSahneWx({ r: race0, day = "", orgId = "" }) {
  const toast = useToast();
  const [picked, setPicked] = useState(null);
  const [sheet, setSheet] = useState(false);
  const r = picked ? { ...race0, spot: picked } : race0;
  const today = todayStr();
  const race = raceDays(r);
  const lastFc = lastForecastDay(today);
  const first = race.find((x) => x >= today) || race[race.length - 1] || "";
  const [sel, setSel] = useState(day || first);
  const [open, setOpen] = useState({ wx: false, map: false });
  const late = !sel || sel > lastFc;
  const d = useDay(r, late ? "" : sel);
  const isToday = sel === today;
  const ob = useWindObs(isToday || open.map ? d.at : null, late ? "" : sel, today, true);
  const radar = useRainRadar(isToday ? d.at : null);
  if (!first) return null;
  const nowH = new Date().getHours();
  const rows = d.rows?.length ? (isToday ? radarRows(d.rows, radar) : d.rows) : null;
  const obs = isToday ? (ob?.rows || []).filter((o) => o.wind != null && +o.hh <= nowH) : [];
  const near = ob?.station?.km <= 30;
  const last = near ? obs.at(-1) : null;
  const real = last && nowH - +last.hh <= 2 ? last : null;
  const top = rows ? rows.reduce((a, h) => (h.wind > a.wind ? h : a), rows[0]) : null;
  const fc = rows ? (isToday && rows.find((h) => h.hh === nowHH())) || top : null;
  const cur = fc && (real ? { ...fc, wind: real.wind, gust: real.gust ?? fc.gust, dir: real.dir ?? fc.dir } : fc);
  const ts = rows ? rows.map((h) => h.t).filter((t) => t != null) : [];
  const rain = rows ? rainText(rows, isToday ? nowH : -1, isToday ? radar : null) : "";
  const dname = (x) => new Date(`${x}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric" }).replace(".", "");
  const label = real ? tr("Ölçülen {h}:00", { h: real.hh }) : isToday ? tr("Tahmin") : fc && fc === top ? `${tr("Tahmin")} · ${dname(sel)} · ${tr("en sert {h}:00", { h: top.hh })}` : `${tr("Tahmin")} · ${dname(sel)}`;
  const rid0 = !!r.id;
  const guess = !r.spot && !r.around?.venue; // yer ilçeden tahmin edildi: doğru mu diye sorulur
  const pickSpot = (x) => {
    setPicked({ name: x.name, lat: x.lat, lon: x.lon });
    setSheet(false);
    if (orgId && r.id) saveRaceSpot(orgId, r.id, x).catch(() => toast("Yer kaydedilemedi"));
  };
  const flip = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const chips = race.filter((x) => x <= lastFc);
  const mapOk = !late && !!d.at;
  // Tahmin henüz çıkmadıysa yer seçimi yok, yalnız çıkış tarihi (Seyhun 2026-12-18)
  const tools = (rid0 && !late) || mapOk;
  return (
    <section className="rsh-wx" aria-label={tr("Yarış havası")}>
      <div className="sh-wxp">
        {(cur || tools) && (
          <div className="rsh-wx-top">
            <span className="sh-wx-live">
              {cur && !late && (
                <>
                  {real ? <i /> : null}
                  {label}
                  {d.place ? ` · ${d.place}` : ""}
                </>
              )}
            </span>
            {rid0 && !late && (
              <button type="button" onClick={() => setSheet(true)} data-press className={`rsh-wx-b ${guess || d.err ? "rsh-wx-b-ask" : ""}`}>
                {tr("Yer")}
              </button>
            )}
            {mapOk && (
              <button type="button" onClick={() => flip("map")} aria-pressed={open.map} data-press className="rsh-wx-b">
                {tr("Harita")}
              </button>
            )}
          </div>
        )}
        {late ? (
          <p className="rsh-wx-late">
            <span>{tr("Rüzgâr tahmini çıkacak")}</span>
            <b>{new Date(`${forecastFrom(sel)}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long" })}</b>
          </p>
        ) : cur ? (
          <button type="button" onClick={() => flip("wx")} aria-expanded={open.wx} className="sh-wx-now" aria-label={tr("Saat saat hava")}>
            <span className="sh-wx-row">
              <WindArrow dir={cur.dir} size={34} color="var(--sh-lime)" className="sh-wx-ar" />
              <b className="sh-c sh-wx-big">
                {Math.round(cur.wind ?? 0)}
                <small>{tr("KN")}</small>
              </b>
              <span className="sh-wx-info">
                <b>
                  {tr(windName(cur.dir)?.[0] || "")} {dirDeg(cur.dir)}
                </b>
                <span>{tr("sağanak {n}", { n: Math.round(cur.gust ?? cur.wind ?? 0) })}</span>
              </span>
              {cur.t != null && (
                <span className="sh-wx-t">
                  <b className="num">{Math.round(cur.t)}°</b>
                  <small className="num">
                    <SkyIcon code={cur.code} day={cur.day} size="size-4" />
                    {ts.length ? `${Math.round(Math.min(...ts))}° / ${Math.round(Math.max(...ts))}°` : ""}
                  </small>
                </span>
              )}
            </span>
          </button>
        ) : (
          <p className="sh-wx-wait">{tr(d.err ? "Hava tahmini alınamadı" : "Hava yükleniyor…")}</p>
        )}
        {open.map && mapOk ? (
          <div className="rsh-wx-map">
            <RegionMap place={d.at} day={sel} station={near ? ob.station : null} obs={isToday && near ? ob?.rows : null} inline />
          </div>
        ) : (
          rows && <WindChart rows={rows} nowH={isToday ? nowH : null} onOpen={() => flip("wx")} obs={near ? obs : []} radar={isToday ? radar : null} />
        )}
        {rain && <p className="sh-wx-rain">{tr("Yağış")} · {rain}</p>}
        {open.wx && rows && !open.map && (
          <div className="rsh-wx-open">
            <HourTable key={sel} rows={rows} date={sel} place={d.at} far className="mt-1" />
            {isToday && d.at && <NowRain place={d.at} rows={d.rows} radar={radar} />}
          </div>
        )}
      </div>
      {chips.length > 1 && (
        <div className="sh-days rsh-days" role="tablist" aria-label={tr("Yarış günleri")}>
          {chips.map((x) => (
            <DayChip key={x} r={r} day={x} on={x === sel} today={today} onSel={() => setSel(x)} />
          ))}
        </div>
      )}
      <RacePlaceSheet open={sheet} onClose={() => setSheet(false)} r={r} current={d.at} onPick={pickSpot} />
    </section>
  );
}

// Yarış günü kutusu: gün adı, tarih, gündüzün rüzgârı dört çubukta, en düşük–en yüksek kn (ana sayfadaki gün kutusu)
function DayChip({ r, day, on, today, onSel }) {
  const d = useDay(r, day);
  const rows = (d.rows || []).filter((x) => x.hh >= "06" && x.hh <= "21");
  const ws = rows.map((x) => x.wind ?? 0);
  const bars = [6, 10, 14, 18].map((h) => Math.max(0, ...rows.filter((x) => +x.hh >= h && +x.hh < h + 4).map((x) => x.wind ?? 0)));
  const top = Math.max(15, ...bars);
  const x = new Date(`${day}T12:00:00`);
  return (
    <button type="button" role="tab" aria-selected={on} data-press onClick={onSel} className={`sh-day ${on ? "sh-day-on" : ""}`}>
      {day === today ? tr("BUGÜN") : x.toLocaleDateString(locale(), { weekday: "short" }).replace(".", "").toLocaleUpperCase(locale())}
      <b>{x.getDate()}</b>
      {rows.length > 0 && (
        <span className="sh-day-w" aria-hidden="true">
          {bars.map((v, i) => (
            <i key={i} style={{ height: `${Math.max(12, (v / top) * 100)}%` }} />
          ))}
        </span>
      )}
      <span className="num">{ws.length ? `${Math.round(Math.min(...ws))}–${Math.round(Math.max(...ws))} kn` : "—"}</span>
    </button>
  );
}

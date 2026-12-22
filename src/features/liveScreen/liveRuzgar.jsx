"use client";

import { curWind, gustText, expKn, gArrow, dirText, cap, axisInfo, guessAxis } from "./liveYardim";
import { windAhead } from "@/lib/raceRounds";
import { expWind } from "./program";
import { dirShort } from "@/lib/raceLive";
import { useState } from "react";
import { HourTable } from "@/features/weather/HourTable";
import { lineBias, cleanCourse } from "@/lib/raceCourse";

// Beklenen rüzgâr grafiği (Seyhun 2026-11-03 19:12 "güzel bir grafik olsun; bugün bitiyorsa yarına geçsin"): şimdiki saatten 12 saat,
// rüzgâr dolu alan, sağanak kesik çizgi, start anı pembe çizgi, gece yarısından sonrası "Yarın", altta saat saat yön okları
function WindChart({ rows, at }) {
  const W = 400, H = 190, l = 26, r = 8, t = 30, bt = 50;
  const n = rows.length;
  const xs = (i) => l + (i * (W - l - r)) / (n - 1);
  const top = Math.max(10, ...rows.map((x) => Math.max(x.wind || 0, x.gust || 0)));
  const max = Math.ceil((top + 2) / 5) * 5;
  const ys = (v) => t + (H - t - bt) * (1 - v / max);
  const curve = (pts) => pts.reduce((d, [x, y], i) => (i ? `${d} C${(pts[i - 1][0] + x) / 2} ${pts[i - 1][1]} ${(pts[i - 1][0] + x) / 2} ${y} ${x} ${y}` : `M${x} ${y}`), "");
  const k = rows.map((x, i) => [xs(i), ys(x.wind)]);
  const gs = rows.every((x) => x.gust != null) ? rows.map((x, i) => [xs(i), ys(x.gust)]) : null;
  const mi = rows.findIndex((x) => x.tm);
  const mx = mi > 0 ? (xs(mi - 1) + xs(mi)) / 2 : mi === 0 ? l : null;
  // start anı: bugünün saatlerinde kesirli konum
  let sx = null;
  let sk = null;
  let sg = null;
  if (at && /^\d\d:\d\d$/.test(at)) {
    const hf = +at.slice(0, 2) + +at.slice(3) / 60;
    const i = rows.findIndex((x, j) => !x.tm && +x.hh <= hf && (rows[j + 1] ? rows[j + 1].tm || +rows[j + 1].hh > hf : false));
    if (i >= 0) {
      const f = hf - +rows[i].hh;
      sx = xs(i) + (xs(i + 1) - xs(i)) * f;
      sk = Math.round((rows[i].wind + (rows[i + 1].wind - rows[i].wind) * f) * 10) / 10;
      // start'taki sağanak (Seyhun 2026-11-04 "asıl şiddet sağanakta")
      if (rows[i].gust != null && rows[i + 1].gust != null) sg = Math.round(rows[i].gust + (rows[i + 1].gust - rows[i].gust) * f);
    }
  }
  const fs = { fontFamily: "var(--lv-font-c), var(--lv-font), sans-serif", fontWeight: 700 };
  return (
    <svg className="gr-wc" viewBox={`0 0 ${W} ${H}`} aria-label="Beklenen rüzgâr">
      <defs>
        <linearGradient id="gr-wca" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2fd6c3" stopOpacity=".55" />
          <stop offset="1" stopColor="#2fd6c3" stopOpacity=".02" />
        </linearGradient>
      </defs>
      {[5, 10, 15, 20, 25, 30].filter((v) => v < max).map((v) => (
        <g key={v}>
          <line x1={l} x2={W - r} y1={ys(v)} y2={ys(v)} stroke="rgba(255,255,255,.07)" />
          <text x={l - 6} y={ys(v) + 4} textAnchor="end" fontSize="12" fill="rgba(255,255,255,.45)" style={fs}>
            {v}
          </text>
        </g>
      ))}
      {mx != null ? (
        <g>
          <rect x={mx} y={t - 28} width={W - r - mx} height={H - t - bt + 28} fill="rgba(255,255,255,.035)" />
          <line x1={mx} x2={mx} y1={t - 28} y2={H - bt} stroke="rgba(255,255,255,.35)" strokeDasharray="3 4" />
          <text x={sx != null && sx > mx - 30 && sx < mx + 80 ? sx + 32 : mx + 6} y={t - 12} fontSize="12" fill="#fff" letterSpacing="2" style={fs}>
            YARIN
          </text>
        </g>
      ) : null}
      <path className="gr-wca" d={`${curve(k)} L${xs(n - 1)} ${ys(0)} L${xs(0)} ${ys(0)} Z`} fill="url(#gr-wca)" />
      {gs ? <path className="gr-wcl" d={curve(gs)} fill="none" stroke="#ffd23f" strokeWidth="1.8" strokeDasharray="5 4" opacity=".85" pathLength="1" /> : null}
      <path className="gr-wcl" d={curve(k)} fill="none" stroke="#2fd6c3" strokeWidth="3" strokeLinecap="round" pathLength="1" />
      {sx != null ? (
        <g className="gr-wcs">
          <line x1={sx} x2={sx} y1={t - 6} y2={H - bt} stroke="#ff3d77" strokeWidth="2" />
          <rect x={sx - 25} y={t - 26} width="50" height="19" rx="3" fill="#ff3d77" />
          <text x={sx} y={t - 12} textAnchor="middle" fontSize="13" fill="#fff" letterSpacing="1" style={{ ...fs, fontWeight: 800 }}>
            START
          </text>
          <circle cx={sx} cy={ys(sk)} r="4.5" fill="#fff" stroke="#ff3d77" strokeWidth="2.5" />
          <text x={sx > W - 150 ? sx - 9 : sx + 9} y={ys(sk) - 9} textAnchor={sx > W - 150 ? "end" : "start"} fontSize="15" fill="#fff" style={{ ...fs, fontWeight: 800 }}>
            {`${String(sk).replace(".", ",")} kn`}
            {sg != null && sg > sk ? (
              <tspan fill="#ffd23f" fontSize="13">{` · sağanak ${sg} kn`}</tspan>
            ) : null}
          </text>
        </g>
      ) : null}
      {rows.map((x, i) => (
        <g key={`${x.tm ? "y" : "b"}${x.hh}`}>
          {x.dir != null ? (
            <g transform={`translate(${xs(i)} ${H - 30}) rotate(${x.dir + 180}) scale(0.75)`}>
              <path d="M0 -9 L6 6 L0 3 L-6 6 Z" fill="rgba(255,255,255,.75)" />
            </g>
          ) : null}
          {i % 3 === 0 || +x.hh === 0 ? (
            <text x={xs(i)} y={H - 4} textAnchor="middle" fontSize="13" fill={+x.hh === 0 ? "#fff" : "rgba(255,255,255,.55)"} style={fs}>
              {x.hh}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

// rüzgâr: eski tasarım (halkalı ok, büyük kn, yön sağda, sarı sağanak); big: 01'deki grafikli hali
export function ScWind({ data, now, prog, big = false }) {
  const c = curWind(data, null, true, now);
  const rows = big ? windAhead(data, now) : [];
  const at = (prog || []).find((x) => x.state === "next")?.at || "";
  if (!c && rows.length < 2) return null;
  const gu = gustText(c);
  // elle ölçüm varken start'ta beklenen yazılmaz (Seyhun 2026-11-03 17:39: tahmin ile ölçüm çok farklı olabiliyor)
  const ew = c && big && data.plan?.at && !c?.man ? expWind(data.forecast, data.plan.at) : null;
  const ex = ew?.kn != null ? `start'ta ${expKn(ew)}` : "";
  return (
    <div className={`sc-w${big ? " big" : ""}`}>
      {c ? (
        <>
          <div className="sc-src">{c.by || "Şimdi"}</div>
          <div className="sc-wm">
            {gArrow(c.dir)}
            <b>
              {c.kn}
              <em>kn</em>
            </b>
            <span>{dirText(c)}</span>
          </div>
          {gu ? <div className="sc-gu">{cap(gu)}</div> : null}
          {ex ? <div className="sc-gx">{cap(ex)}</div> : null}
        </>
      ) : null}
      {rows.length >= 2 ? (
        <>
          <div className="sc-wh">
            <span>Beklenen</span>
            <span>
              <i className="a" />
              Rüzgâr
            </span>
            {rows.every((x) => x.gust != null) ? (
              <span>
                <i className="b" />
                Sağanak
              </span>
            ) : null}
          </div>
          <WindChart rows={rows} at={at} />
        </>
      ) : null}
    </div>
  );
}

// Telefonda Rüzgâr (Seyhun 2026-11-05 "start bekleniyor yazısı aynı kalır, grafik aşağı doğru açılsın"): süre kartının altından açılan beklenen rüzgâr
export function ScWindDrop({ data, now, at = "" }) {
  const rows = windAhead(data, now);
  if (rows.length < 2) return null;
  return (
    <div className="sc-ckx">
      <div className="sc-wh">
        <span>Beklenen</span>
        <span>
          <i className="a" />
          Rüzgâr
        </span>
        {rows.every((x) => x.gust != null) ? (
          <span>
            <i className="b" />
            Sağanak
          </span>
        ) : null}
      </div>
      <WindChart rows={rows} at={at} />
    </div>
  );
}

// Beklenen ve gerçekleşen rüzgâr (Seyhun 2026-11-06 "beklentiyi, yani grafiği ve gerçekleşeni de gösterelim; isteğe bağlı açalım"): kapalı gelir,
// dokununca bugünün saatleri: beklenen = tahmin (dolu alan), gerçekleşen = istasyon (beyaz çizgi) ve bizim ölçümlerimiz (mavi nokta), şimdi kesik çizgi
const istHour = (ms) => {
  const d = new Date(ms + 3 * 3600e3);
  return { day: d.toISOString().slice(0, 10), h: d.getUTCHours() + d.getUTCMinutes() / 60 };
};

// Tahminde önemli bir şey (Seyhun 2026-11-06 "ana sayfadaki gibi önemli bir şey varsa"): önümüzdeki 4 saatte rüzgâr 5 kn artar ya da azalırsa,
// 18 kn'u geçerse, sağanak 25 kn'u bulursa ya da yön 25° dönerse tek satır; yoksa tahmin hiç gösterilmez. Satıra dokununca grafik açılır.
function windTip(rows, c) {
  const nx = rows.slice(1, 5);
  if (!nx.length) return "";
  const base = c?.kn ?? rows[0].wind;
  const at = (r) => `${r.tm ? "Yarın " : ""}${r.hh}:00`;
  const up = nx.find((r) => r.wind >= base + 5 || (r.wind >= 18 && base < 18));
  if (up) return `${at(up)} rüzgâr ${up.wind} kn'a çıkıyor`;
  const gu = nx.find((r) => r.gust != null && r.gust >= 25 && !(c?.gust >= 25));
  if (gu) return `${at(gu)} sağanak ${gu.gust} kn`;
  const d0 = c?.dir ?? rows[0].dir;
  const tn = d0 == null ? null : nx.find((r) => r.dir != null && Math.abs(((r.dir - d0 + 540) % 360) - 180) >= 25);
  if (tn) {
    const d = ((tn.dir - d0 + 540) % 360) - 180;
    return `${at(tn)} rüzgâr ${Math.abs(Math.round(d))}° ${d > 0 ? "sağa" : "sola"} dönüyor (${dirShort(tn.dir)} ${Math.round(tn.dir)}°)`;
  }
  const dn = base >= 8 ? nx.find((r) => r.wind <= base - 5) : null;
  if (dn) return `${at(dn)} rüzgâr ${dn.wind} kn'a düşüyor`;
  return "";
}

// Tahmin tablosu (Seyhun 2026-11-06 "karma karışık; Windguru gibi gün gün, saat saat; yağmur burada mı çevrede mi nokta atışı"): uygulamanın
// ortak saat saat hava tablosu (HourTable; ana sayfa, hava sayfası, yarış havası aynı): bugün + yarın sütunları, gün adı ayırır, şimdiki saat
// çerçeveli, yağmur yarış yerinin mm'si, geçen saatlerde istasyonun ölçtüğü rüzgâr ayrı "Ölçülen" satırında, start saati çizgi.
const hourRows = (rows, day) =>
  (rows || []).filter((r) => r.wind != null).map((r) => ({ ...r, time: `${day}T${r.hh}:00`, day: +r.hh >= 7 && +r.hh <= 18 }));

export function ScWindDay({ data, now }) {
  const [open, setOpen] = useState(false);
  const tip = windTip(windAhead(data, now), curWind(data, null, true, now));
  const today = istHour(now).day;
  const rows = hourRows(data.forecast?.rows, today);
  if (rows.length < 2) return null;
  const tom = new Date(Date.parse(`${today}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const next = hourRows(data.forecast?.next, tom);
  const ah = windAhead(data, now).map((r) => r.wind);
  const calm = ah.length ? `Sonraki saatler ${Math.min(...ah)}–${Math.max(...ah)} kn` : "";
  const marks = data.plan?.at && data.plan?.day === today ? [{ at: data.plan.at, label: "Start" }] : [];
  return (
    <div className={`sc-wday${open ? " on" : ""}${tip ? "" : " calm"}`}>
      <button type="button" className="sc-wtg" aria-expanded={open} onClick={() => setOpen(!open)}>
        <i>Tahmin</i>
        <span>{tip || calm}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open ? (
        <div className="sc-wdb">
          <HourTable rows={rows} next={next.length ? next : null} date={today} obs={data.forecast?.obs || []} station={data.forecast?.station ? { name: data.forecast.station } : null} nowMs={now} marks={marks} flat />
        </div>
      ) : null}
    </div>
  );
}

// Parkur ve rüzgâr panelinin üstü (Seyhun 2026-11-06 "şu anki ölçümleri asıl göstermemiz lazım"; "önemli bilgiler daha net"): şimdi esen, büyük;
// yanında parkur sayıları bir kez (eksen, rüzgârın eksenden farkı, avantajlı uç); çizimde bu yazılar yok
export function ScWindNow({ data, now, pk = null }) {
  const c = curWind(data, null, true, now);
  const ax = axisInfo(data);
  const g = ax ? null : guessAxis(data);
  const deg = ax ? ax.deg : g != null ? Math.round(g) : null;
  let bias = null;
  try {
    bias = lineBias(cleanCourse(data.course || {}));
  } catch {
    bias = null;
  }
  const sh = ax?.sh;
  const fx = [
    deg != null ? ["Eksen", `${deg}°`] : null,
    sh != null ? ["Fark", Math.abs(sh) < 1 ? "0°" : `${Math.abs(sh)}° ${sh > 0 ? "sağa" : "sola"}`] : null,
    bias?.end ? [bias.end === "pin" ? "Pin" : "Komite", `+${Math.round(bias.deg)}°`] : null,
  ].filter(Boolean);
  if (!c && !fx.length && !pk) return null;
  return (
    <div className={`sc-wnow${c?.man ? " man" : ""}`}>
      {c ? (
        <>
          <span className="ar">{gArrow(c.dir)}</span>
          <b>
            {c.kn}
            <small>kn</small>
          </b>
          <span className="tx">
            <strong>{dirText(c)}</strong>
            {gustText(c) ? <em>{cap(gustText(c))}</em> : null}
            <small>{c.by}</small>
          </span>
        </>
      ) : null}
      {fx.length || pk ? (
        <span className="fx">
          {fx.map(([k, v]) => (
            <span key={k}>
              <small>{k}</small>
              <b>{v}</b>
            </span>
          ))}
          {/* Parkur (Seyhun 2026-11-06 "yukarıda Eksen, Rüzgâr gibi parkur da; tıklayınca alan açılsın, seçeyim, kapansın") */}
          {pk ? (
            pk.onTap ? (
              <button type="button" className="pk" aria-expanded={pk.open} onClick={pk.onTap}>
                <small>Parkur</small>
                <b>{pk.name}</b>
              </button>
            ) : (
              <span>
                <small>Parkur</small>
                <b>{pk.name}</b>
              </span>
            )
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

// tek satır rüzgâr (02 kartının altı)
export function ScWindLine({ data, now }) {
  const c = curWind(data, null, true, now);
  if (!c) return null;
  return (
    <div className="sc-wl">
      {gArrow(c.dir)}
      <b>{`${c.kn} kn`}</b>
      <span>{dirText(c)}</span>
      {gustText(c) ? <em>{gustText(c)}</em> : null}
    </div>
  );
}

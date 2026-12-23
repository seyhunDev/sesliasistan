"use client";

import { useWeather } from "@/features/weather/useWeather";
import { nowOf, windName } from "@/features/weather/weather";
import { t as tr } from "@/lib/i18n";
import { useTimerRun, writeTimer, raceStart, chooseDur } from "@/features/training/Countdown";
import { useState, useRef } from "react";
import { mmss } from "@/lib/raceScore";
import { unnoteStart, noteStart } from "./bilgiStore";
import { createPortal } from "react-dom";
import { hhmm } from "./yonetOrtak";

// Süre paneli (Seyhun 2026-11-22 örnek "Yönet alt kısım 2" onaylandı "Yap"): konuşmadan ayrı, en altta. Start öncesi büyük süre + küçük "4 dk"
// (dokununca 5·4·2·1 açılır, seçince kapanır) ve en altta boydan boya Başlat. Geri sayımda mavi süre + 5·4·1·0, aynı yerde içi süreyle boşalan
// Bitir. Start sonrası akan süre, start saati ve Bitir.
// Süre kutusu (Seyhun 2026-11-28 örnek "Yönet yeni düzen 2" "Yap": çok sık kullanılır, büyük): solda büyük süre, sağda büyük BAŞLAT
// (işlerken DURDUR), altında 1–5 dk tek dokunuşla. Geri sayımda 5·4·1·0, start sonrası start saati.
const DURS = [60, 120, 180, 240, 300];

// Üst cam kapsülün alt satırı (Seyhun 2026-12-23 "bütün tasarım" 6iz2t3xrGKyT7jc6PA8zkv): kaç tekne bağlı · rüzgâr
export function LiveSub({ on, of }) {
  const { w } = useWeather();
  const n = nowOf(w);
  return (
    <span className="num">
      {of ? tr("{a}/{b} bağlı", { a: on, b: of }) : tr("Tekne yok")}
      {n?.wind != null ? ` · ${Math.round(n.wind)} kn ${n.dir != null ? windName(n.dir)[0] : ""}` : ""}
    </span>
  );
}

export function PanelClock({ org, mini = false }) {
  const { t, now, running, rem, up, pre } = useTimerRun();
  const [pick, setPick] = useState(false);
  const hold = useRef({ t: 0, on: false });
  const time = up ? `+${mmss(Math.max(0, Math.floor((now - t.end) / 1000)))}` : mmss(Math.max(0, running ? rem : (t.left ?? t.dur)));
  const stop = () => {
    writeTimer({ dur: t.dur, end: null, left: null, zero: up ? t.end : t.zero, own: "", where: "" });
    if (pre) unnoteStart(org, t.end);
  };
  // 3-2-1 (Seyhun 2026-12-22 "Firebase yüzünden sporcuya geç gidiyor"): süre hemen gönderilir, 3 sn sonra herkeste birlikte akar; arada İptal
  const go = () => raceStart({ onStart: (end) => noteStart(org, end) }, "start", "Bilgi ekranı", "/bilgi/yonet", 3000);
  const flag = rem > 240 ? "5" : rem > 60 ? "4" : "1";
  const left = up || !running ? 0 : Math.max(0, Math.min(100, (rem / (t.dur || 1)) * 100));
  // 3-2-1 ekranın ortasında büyük (Seyhun 2026-12-22 "ortalayarak yapalım"), altında Vazgeç
  const say =
    pre > 0 && typeof document !== "undefined"
      ? createPortal(
          <div className="bzk-321" role="status" aria-live="assertive">
            <b className="num" key={pre}>
              {pre}
            </b>
            <button type="button" onClick={stop} data-press>
              {tr("Vazgeç")}
            </button>
          </div>,
          document.body,
        )
      : null;
  if (mini)
    return (
      <>
        <button type="button" className="bzk-mclk" data-run={running ? "1" : undefined} data-pre={pre ? "1" : undefined} onClick={running ? stop : go} data-press>
          <b className="num">{running && !up ? `−${time}` : time}</b>
          <small>{pre ? tr("Vazgeç") : running ? tr("Durdur") : tr("Başlat")}</small>
        </button>
        {say}
      </>
    );
  // Halka (Seyhun 2026-12-23 "bütün tasarım" 6iz2t3xrGKyT7jc6PA8zkv "Yap"): ortada büyük turuncu daire, dokun = Başlat (3-2-1) / Durdur.
  // Halka işlerken kalan süreyle boşalır. Dakika: halkanın altındaki "2 dk" hapı ya da halkaya basılı tutmak 1–5'i açar; seçilen varsayılan kalır.
  const pct = pre ? 100 : up ? 100 : left;
  return (
    <div className="bzr" data-run={running ? "1" : undefined} data-up={up ? "1" : undefined} data-pre={pre ? "1" : undefined}>
      <div className="bzr-o">
        <svg className="bzr-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle className="bzr-tr" cx="50" cy="50" r="46" />
          {running && <circle className="bzr-arc" cx="50" cy="50" r="46" pathLength="100" style={{ strokeDasharray: `${pct} 100` }} />}
        </svg>
        {!running && (
          <span className="bzr-dots" aria-hidden="true">
            {DURS.map((d, i) => (
              <i key={d} style={{ "--a": `${(i - 2) * 16}deg` }} data-on={t.dur === d ? "1" : undefined} />
            ))}
          </span>
        )}
        <button
          type="button"
          className="bzr-go"
          onPointerDown={() => {
            clearTimeout(hold.current.t);
            hold.current.on = false;
            if (!running) hold.current.t = setTimeout(() => ((hold.current.on = true), setPick(true)), 450);
          }}
          onPointerUp={() => clearTimeout(hold.current.t)}
          onPointerLeave={() => clearTimeout(hold.current.t)}
          onPointerCancel={() => clearTimeout(hold.current.t)}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            if (hold.current.on) return void (hold.current.on = false);
            if (pick) return setPick(false);
            running ? stop() : go();
          }}
          aria-label={pre ? tr("Vazgeç") : running ? tr("Durdur") : tr("Başlat")}
          data-press
        >
          <b className="num">{running && !up ? `−${time}` : time}</b>
          <small>{pre ? tr("Vazgeç") : running ? tr("Durdur") : tr("Başlat")}</small>
        </button>
      </div>
      {!running ? (
        pick ? (
          <div className="bzr-durs" role="group" aria-label={tr("Süre (dakika)")}>
            {DURS.map((d) => (
              <button key={d} type="button" aria-pressed={t.dur === d} onClick={() => (chooseDur(d), setPick(false))} data-press>
                {d / 60}
              </button>
            ))}
          </div>
        ) : (
          <button type="button" className="bzr-pill num" aria-expanded="false" onClick={() => setPick(true)} data-press>
            {tr("{n} dk", { n: Math.round((t.dur || 120) / 60) })}
          </button>
        )
      ) : up ? (
        <small className="bzr-st num">Start {hhmm(t.end)}</small>
      ) : t.dur === 300 ? (
        <span className="bzr-lad" aria-hidden="true">
          {["5", "4", "1", "0"].map((x) => (
            <i key={x} data-on={x === flag ? "1" : undefined}>
              {x}
            </i>
          ))}
        </span>
      ) : (
        <span className="bzr-lad" aria-hidden="true" />
      )}
      {say}
    </div>
  );
}

export const noSub = () => () => {};

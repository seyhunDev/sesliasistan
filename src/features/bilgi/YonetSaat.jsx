"use client";

import { useWeather } from "@/features/weather/useWeather";
import { nowOf, windName } from "@/features/weather/weather";
import { t as tr } from "@/lib/i18n";
import { useTimerRun, writeTimer, raceStart, chooseDur } from "@/features/training/Countdown";
import { mmss } from "@/lib/raceScore";
import { noteStart } from "./bilgiStore";
import { hhmm } from "./yonetOrtak";

// Süre paneli (Seyhun 2026-11-22 örnek "Yönet alt kısım 2" onaylandı "Yap"): konuşmadan ayrı, en altta. Start öncesi büyük süre + küçük "4 dk"
// (dokununca 5·4·2·1 açılır, seçince kapanır) ve en altta boydan boya Başlat. Geri sayımda mavi süre + 5·4·1·0, aynı yerde içi süreyle boşalan
// Bitir. Start sonrası akan süre, start saati ve Bitir.
// Süre kutusu (Seyhun 2026-11-28 örnek "Yönet yeni düzen 2" "Yap": çok sık kullanılır, büyük): solda büyük süre, sağda büyük BAŞLAT
// (işlerken DURDUR), altında 1–5 dk tek dokunuşla. Geri sayımda 5·4·1·0, start sonrası start saati.
const DURS = [60, 120, 180, 240, 300];

export function LiveChip({ on, of }) {
  const { w } = useWeather();
  const n = nowOf(w);
  return (
    <div className="bzy-live" aria-label={tr("Durum")}>
      <span className="num">{of ? tr("{a}/{b} bağlı", { a: on, b: of }) : tr("Tekne yok")}</span>
      {n?.wind != null && (
        <>
          <i>·</i>
          <span className="num">
            {Math.round(n.wind)} kn {n.dir != null ? windName(n.dir)[0] : ""}
          </span>
        </>
      )}
    </div>
  );
}

export function PanelClock({ org, mini = false }) {
  const { t, now, running, rem, up } = useTimerRun();
  const time = up ? `+${mmss(Math.max(0, Math.floor((now - t.end) / 1000)))}` : mmss(Math.max(0, running ? rem : (t.left ?? t.dur)));
  const stop = () => writeTimer({ dur: t.dur, end: null, left: null, zero: up ? t.end : t.zero, own: "", where: "" });
  const go = () => raceStart({ onStart: (end) => noteStart(org, end) }, "start", "Bilgi ekranı", "/bilgi/yonet");
  const flag = rem > 240 ? "5" : rem > 60 ? "4" : "1";
  const left = up || !running ? 0 : Math.max(0, Math.min(100, (rem / (t.dur || 1)) * 100));
  if (mini)
    return (
      <button type="button" className="bzk-mclk" data-run={running ? "1" : undefined} onClick={running ? stop : go} data-press>
        <b className="num">{running && !up ? `−${time}` : time}</b>
        <small>{running ? tr("Durdur") : tr("Başlat")}</small>
      </button>
    );
  return (
    <div className="bzk-clk" data-run={running ? "1" : undefined} data-up={up ? "1" : undefined} style={{ "--p": `${left}%` }}>
      <div className="bzk-clt">
        <b className="num">{running && !up ? `−${time}` : time}</b>
        <button type="button" className="bzk-go" data-stop={running ? "1" : undefined} onClick={running ? stop : go} data-press>
          {running ? tr("Durdur") : tr("Başlat")}
        </button>
      </div>
      {!running ? (
        <div className="bzk-durs" role="group" aria-label={tr("Süre (dakika)")}>
          {DURS.map((d) => (
            <button key={d} type="button" aria-pressed={t.dur === d} onClick={() => chooseDur(d)} data-press>
              {d / 60}
            </button>
          ))}
        </div>
      ) : up ? (
        <small className="bzk-cls num">Start {hhmm(t.end)}</small>
      ) : t.dur === 300 ? (
        <span className="bzy-lad bzk-lad" aria-hidden="true">
          {["5", "4", "1", "0"].map((x) => (
            <i key={x} data-on={x === flag ? "1" : undefined}>
              {x}
            </i>
          ))}
        </span>
      ) : null}
    </div>
  );
}

export const noSub = () => () => {};

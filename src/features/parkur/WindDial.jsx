"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/features/i18n/LangProvider";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { compassReader, angDiff } from "@/lib/compass";
import { startCompass } from "@/lib/nativeIos";
import { askCompass } from "@/features/raceMedia/CompassSight";
import { declination } from "@/lib/bilgi";
import "./kurAkis.css";

// Rüzgâr yönü pusulası (Seyhun 2026-12-24, örnek https://claude.ai/artifact/DuRj5bkasCNwRteGoKyCWy "Yap"): derece yazmadan.
// "Rüzgâr nereden esiyor?": pusulayı parmakla çevir (5°), kenardaki K, KD, D… harfine dokun ya da Telefonla göster (telefonun ucunu
// rüzgârın geldiği yöne tut; iPhone uygulamasında telefonun pusulası gerçek kuzey, tarayıcıda yön olayı + manyetik sapma). Tamam ile kaydedilir.
const SHORT = ["K", "KD", "D", "GD", "G", "GB", "B", "KB"];
const NAMES = ["Kuzey", "Kuzeydoğu", "Doğu", "Güneydoğu", "Güney", "Güneybatı", "Batı", "Kuzeybatı"];
const norm = (d) => ((Math.round(d) % 360) + 360) % 360;
const snap = (d) => norm(Math.round(d / 5) * 5);
export const windShort = (d) => SHORT[Math.round(norm(d) / 45) % 8];
const R = Math.PI / 180;
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

// Küçük pusula (satırda): ok rüzgârın geldiği yönden
export function MiniDial({ deg }) {
  return (
    <svg className="pkw-mini" viewBox="-14 -14 28 28" aria-hidden="true">
      <circle r="12.5" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.5" />
      {deg != null && (
        <g transform={`rotate(${deg})`}>
          <line x1="0" y1="-11" x2="0" y2="7" stroke="#ff6b4a" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M0 10 L-3.5 4.5 L3.5 4.5 Z" fill="#ff6b4a" />
        </g>
      )}
    </svg>
  );
}

function Body({ start, at, onSave, onClose }) {
  const T = useT();
  const [deg, setDeg] = useState(start);
  const [tel, setTel] = useState(false);
  const [noTel, setNoTel] = useState(false);
  const svg = useRef(null);
  const drag = useRef(false);

  // Telefonla göster: telefonun yönü (üst ucu düzken, arka yüzü dikken)
  useEffect(() => {
    if (!tel) return undefined;
    const dec = declination(at?.lat, at?.lon);
    let last = null;
    const stopNative = startCompass((e) => {
      const h = e.true >= 0 ? e.true : e.mag >= 0 ? e.mag + dec : null;
      if (typeof h !== "number") return;
      last = last === null ? h : norm(last + angDiff(h, last) * 0.35);
      setDeg(snap(last));
    });
    const read = compassReader();
    const f = (e) => {
      const h = read(e);
      if (h !== null) setDeg(snap(h + dec));
    };
    if (!stopNative) {
      window.addEventListener("deviceorientation", f, true);
      window.addEventListener("deviceorientationabsolute", f, true);
    }
    return () => {
      stopNative?.();
      window.removeEventListener("deviceorientation", f, true);
      window.removeEventListener("deviceorientationabsolute", f, true);
    };
  }, [tel, at?.lat, at?.lon]);

  const angOf = (e) => {
    const r = svg.current.getBoundingClientRect();
    return norm((Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI);
  };
  const put = (a) =>
    setDeg((d) => {
      const n = snap(a);
      if (n !== d) {
        try {
          navigator.vibrate?.(4);
        } catch {}
      }
      return n;
    });
  const down = (e) => {
    e.stopPropagation(); // pencere aşağı çekilip kapanmasın
    setTel(false);
    const d = e.target.closest?.("[data-d]");
    if (d) return put(+d.dataset.d);
    drag.current = true;
    svg.current.setPointerCapture?.(e.pointerId);
    put(angOf(e));
  };

  return (
    <div className="pkw">
      <div className="pkw-read">
        <b className="num">{deg}°</b>
        <span>{T(NAMES[Math.round(deg / 45) % 8])}</span>
      </div>
      <svg
        ref={svg}
        className="pkw-dial"
        viewBox="-150 -150 300 300"
        role="slider"
        tabIndex={0}
        aria-label={T("Rüzgâr yönü")}
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={deg}
        onPointerDown={down}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onPointerMove={(e) => drag.current && put(angOf(e))}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") (put(deg + 5), e.preventDefault());
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") (put(deg - 5), e.preventDefault());
        }}
      >
        <circle r="138" fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.14)" />
        {TICKS.map((a) => {
          const big = a % 45 === 0;
          const mid = a % 15 === 0;
          const r2 = big ? 120 : mid ? 126 : 131;
          const s = Math.sin(a * R);
          const c = -Math.cos(a * R);
          return <line key={a} x1={s * 138} y1={c * 138} x2={s * r2} y2={c * r2} stroke={`rgba(255,255,255,${big ? 0.7 : mid ? 0.4 : 0.2})`} strokeWidth={big ? 2 : 1} />;
        })}
        {SHORT.map((t, i) => {
          const a = i * 45 * R;
          return (
            <g key={t} data-d={i * 45} className="pkw-l">
              <circle cx={Math.sin(a) * 104} cy={-Math.cos(a) * 104} r="17" fill="transparent" />
              <text x={Math.sin(a) * 104} y={-Math.cos(a) * 104 + 5} textAnchor="middle" fontSize={i % 2 ? 12 : 15} fontWeight={i ? 500 : 700} fill={i ? "rgba(244,246,251,.75)" : "#fff"}>
                {T(t)}
              </text>
            </g>
          );
        })}
        <g transform={`rotate(${deg})`}>
          <path d="M0 -136 L12 -112 L4 -112 L4 40 L-4 40 L-4 -112 L-12 -112 Z" fill="#ff6b4a" transform="rotate(180 0 -48)" />
          <circle cx="0" cy="-128" r="9" fill="#ff6b4a" stroke="#fff" strokeWidth="2" />
        </g>
        <circle r="6" fill="#fff" />
      </svg>
      <div className="pkw-seg">
        <Button variant="secondary" aria-pressed={!tel} onClick={() => setTel(false)}>
          Elle çevir
        </Button>
        <Button
          variant="secondary"
          aria-pressed={tel}
          onClick={async () => {
            if (tel) return setTel(false);
            const ok = await askCompass();
            setNoTel(!ok);
            if (ok) setTel(true);
          }}
        >
          Telefonla göster
        </Button>
      </div>
      <p className="pkw-note">{tel ? T("Telefonun ucunu rüzgârın geldiği yöne tut") : noTel ? T("Pusulaya izin verilmedi") : ""}</p>
      <Button full onClick={() => (onSave(deg), onClose())}>
        Tamam
      </Button>
    </div>
  );
}

// start: son yön, yoksa hava durumundaki rüzgâr, o da yoksa kuzey; at: konum (manyetik sapma için)
export function WindDial({ open, start, at, onSave, onClose }) {
  return (
    <Sheet top open={open} onClose={onClose} title="Rüzgâr nereden esiyor?">
      {open && <Body start={snap(start ?? 0)} at={at} onSave={onSave} onClose={onClose} />}
    </Sheet>
  );
}

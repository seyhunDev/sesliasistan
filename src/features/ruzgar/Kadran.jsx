"use client";

import { useState } from "react";
import { burnaGore } from "@/lib/ruzgarPaket";
import { t as tr } from "@/lib/i18n";

// Tekneye göre kadran: burun yukarıda, turuncu ok rüzgârın geldiği yerden içeri bakar, ortada knot. Beyaz çizgi 2 dakikalık ortalama yön.
const TICKS = Array.from({ length: 36 }, (_, i) => i * 10);

// 350° → 10° geçişinde ok ters taraftan dolanmasın
function useTur(a) {
  const [t, setT] = useState(a);
  if (a == null || t == null) {
    if (t !== a) setT(a);
    return a;
  }
  const fark = ((((a - t) % 360) + 540) % 360) - 180;
  if (Math.abs(fark) > 0.05) {
    setT(t + fark);
    return t + fark;
  }
  return t;
}

export function Kadran({ canli, eski }) {
  const yon = useTur(canli?.yon ?? null);
  const ort = canli?.yon2;
  const b = burnaGore(canli?.yon);
  const oku = canli ? `${canli.hiz.toFixed(1)} ${tr("kn")}${b ? `, ${b.der}° ${tr(b.yan)}` : ""}` : tr("Veri yok");
  return (
    <div className="rz-kad" data-eski={eski || undefined} role="img" aria-label={oku}>
      <svg viewBox="-150 -150 300 300" aria-hidden="true">
        <circle r="138" className="rz-cem" />
        {TICKS.map((a) => (
          <line key={a} x1="0" y1="-138" x2="0" y2={a % 90 === 0 ? -122 : a % 30 === 0 ? -127 : -132} transform={`rotate(${a})`} className={a % 30 === 0 ? "rz-tk rz-tk-b" : "rz-tk"} />
        ))}
        <path d="M0 -104 C30 -70 44 -28 44 18 C44 52 38 80 31 98 L-31 98 C-38 80 -44 52 -44 18 C-44 -28 -30 -70 0 -104 Z" className="rz-tekne" />
        {ort != null && <line x1="0" y1="-146" x2="0" y2="-120" transform={`rotate(${ort})`} className="rz-ort" />}
        {yon != null && (
          <g style={{ transform: `rotate(${yon}deg)` }} className="rz-ok">
            <path d="M0 -84 L17 -128 L0 -118 L-17 -128 Z" />
          </g>
        )}
      </svg>
      <div className="rz-kn">
        <b className="num">{canli ? canli.hiz.toFixed(1).replace(".", ",") : "–"}</b>
        <small>{tr("kn")}</small>
        <span className="num">{b ? `${b.der}° ${tr(b.yan)}` : ""}</span>
      </div>
    </div>
  );
}

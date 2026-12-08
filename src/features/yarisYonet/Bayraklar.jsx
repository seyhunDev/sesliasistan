"use client";

import { PEN_NAME } from "@/lib/raceRounds";
import { flagSvg } from "@/lib/raceSignals";

// Çekili bayraklar (lib/raceLive liveFlags; Seyhun 2026-12-08): sporcu tekne ekranı, antrenör ve kulüp Yarış İzle aynı satırı kullanır.
// Bayrak resmi + kısa ad ("Tehir · Rüzgâr yok") + grup. Yalnız gösterir.
// pens: sporcunun kendi cezası ve sarı bayrağı ({ code, race }); kırmızı / sarı şerit, bayraklardan önce
export function Bayraklar({ list, pens = null, className = "" }) {
  if (!list?.length && !pens?.length) return null;
  return (
    <div className={`bf ${className}`} role="status" aria-label="Çekili bayraklar">
      {(pens || []).map((p) => (
        <span key={p.code} className="bf-i bf-pen" data-sb={p.code === "SB" ? "1" : undefined}>
          <span className="bf-t">
            {p.code === "SB" ? `${p.n || 1}. sarı bayrak` : `${PEN_NAME[p.code] || p.code} · ${p.code}`}
            {p.race && <small>{p.race}</small>}
          </span>
        </span>
      ))}
      {(list || []).map((f) => (
        <span key={`${f.id}-${f.grp}`} className="bf-i">
          <span className="bf-fl" aria-hidden="true">
            {f.flags.map((x) => (
              <i key={x} dangerouslySetInnerHTML={{ __html: flagSvg(x) }} />
            ))}
          </span>
          <span className="bf-t">
            {f.text}
            {f.grp && <small>{f.grp}</small>}
          </span>
        </span>
      ))}
    </div>
  );
}

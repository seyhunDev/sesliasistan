"use client";

import { flagSvg } from "@/lib/raceSignals";

// Çekili bayraklar (lib/raceLive liveFlags; Seyhun 2026-12-08): sporcu tekne ekranı, antrenör ve kulüp Yarış İzle aynı satırı kullanır.
// Bayrak resmi + kısa ad ("Tehir · Rüzgâr yok") + grup. Yalnız gösterir.
export function Bayraklar({ list, className = "" }) {
  if (!list?.length) return null;
  return (
    <div className={`bf ${className}`} role="status" aria-label="Çekili bayraklar">
      {list.map((f) => (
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

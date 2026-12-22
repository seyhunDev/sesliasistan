"use client";

import { primeEn, sayEn, useEnPlaying } from "./WordView";

// Dokununca okunan İngilizce cümle (Seyhun 2026-11-30: ayrı "dinle" düğmesi yok, cümlenin kendisine dokunulur; örnek
// /mnt/project-files/ingilizce-akis/ornek.html). Sonundaki üç küçük çizgi okunurken dalgalanır, okunan kelimeler camgöbeği,
// henüz okunmayanlar soluk. say: okunan metin; parts: [{ t, slot }] (slot turuncu); after: cümlenin sonuna (✓ gibi).
const norm = (t) => String(t || "").replace(/\s+/g, " ").trim();
// Okunuyor mu (bu satır)
export function usePlayingLine(say) {
  const p = useEnPlaying();
  return { on: p.on && p.text === norm(say), p: p.p };
}
// Sondaki üç çizgi
export const Snd = ({ on }) => (
  <span aria-hidden="true" className={`snd ${on ? "on" : ""}`}>
    <i />
    <i />
    <i />
  </span>
);

export function SayLine({ say, parts, after = null, className = "" }) {
  const p = usePlayingLine(say);
  const on = p.on;
  const words = (parts || [{ t: say }]).flatMap((x) => x.t.split(/\s+/).filter(Boolean).map((w) => ({ w, slot: x.slot })));
  const upto = on ? Math.ceil(p.p * words.length) : -1;
  return (
    <button type="button" onClick={() => (primeEn(), sayEn(say))} aria-label={`Dinle: ${say}`} className={`block text-left ${className}`}>
      {words.map((x, i) => (
        <span key={i} className={`transition-colors duration-150 ${on && i < upto ? "text-[#67e8f9]" : x.slot ? "text-[#ffb38a]" : on ? "text-white/45" : ""}`}>
          {i && !/^[?.!,]/.test(x.w) ? " " : ""}
          {x.w}
        </span>
      ))}
      <Snd on={on} />
      {after}
    </button>
  );
}

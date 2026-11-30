"use client";

// Kalıp animasyonu (lib/englishAnims.js): sessiz, kendiliğinden dönen kısa video; dokunuşu engellemez
export function LoopVid({ src, className = "" }) {
  return <video src={src} autoPlay muted loop playsInline preload="auto" aria-hidden="true" disablePictureInPicture className={`pointer-events-none object-cover ${className}`} />;
}

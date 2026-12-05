"use client";

import { useEffect, useRef, useState } from "react";

// Kalıp animasyonu (lib/englishAnims.js): sessiz, kendiliğinden dönen kısa video; dokunuşu engellemez.
// Yüklenirken (Seyhun 2026-12-01) iPhone'un ortadaki oynat tuşu görünmesin diye video oynamaya başlayana kadar gizli;
// altında ilk karenin bulanık küçük önizlemesi (lib/englishAnimPosters.js) durur, video gelince üstüne yumuşakça biner.
// Otomatik oynatma engellenirse (düşük güç modu) önizleme kalır, oynat tuşu yine çıkmaz.
export function LoopVid({ src, poster = "", className = "" }) {
  const ref = useRef(null);
  const [shown, setShown] = useState("");
  const on = shown === src;
  useEffect(() => {
    ref.current?.play?.()?.catch?.(() => {});
  }, [src]);
  return (
    <div aria-hidden="true" className={`pointer-events-none relative overflow-hidden bg-[#f3efe9] ${className}`}>
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="absolute inset-0 size-full scale-110 object-cover blur-md" />
      )}
      <video
        ref={ref}
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        controls={false}
        onPlaying={() => setShown(src)}
        className={`loopvid absolute inset-0 size-full object-cover transition-opacity duration-500 ${on ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

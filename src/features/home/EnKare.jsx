"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { nextChunk, pathStats } from "@/lib/englishChunkStudy";
import { DECK_KEY, cachedDeck } from "@/lib/englishWords";
import { lastChunk } from "@/features/words/EnHome";
import { todayStr } from "@/lib/utils/format";
import { useT } from "@/features/i18n/LangProvider";

// İngilizce kaldığın yer kartı (sporcu ana sayfası; 2026-12-18'den ana hesabın Uygulamalar kutusunda da, Seyhun "kaldığın yerden devam";
// örnek https://claude.ai/artifact/KYLnymoACYN1aSBXQ6XGML). Sıradaki kalıp büyük, boşluğu birkaç saniyede bir kendiliğinden dolar
// (ilk üç örnek), altında Türkçesi; sağ üstte bölüm ilerlemesi; dokununca doğrudan o kalıp (/english?k=kimlik).
// Sıradaki = kaldığın kalıp (öğrenilmediyse), yoksa Kalıplar'ın sıradakisi. Deste cihazdaki kopyadan (wordData keepDeck; ana hesapta da yazılır).
// genis: ana hesap Uygulamalar'ında kart (telefonda iki karenin altında tam genişlik, iPad'de üçüncü sütun), Türkçesi ve Devam kartın içinde.
const noSub = () => () => {};
const readDeck = () => {
  try {
    return localStorage.getItem(DECK_KEY) || "";
  } catch {
    return "";
  }
};
const tailOf = (c) => (c.tail ? (/^[?.!,]/.test(c.tail) ? c.tail : ` ${c.tail}`) : ".");

export function EnKare({ genis = false } = {}) {
  const T = useT();
  const raw = useSyncExternalStore(noSub, readDeck, () => null); // sunucuda yok; cihazda deste metni
  const v = useMemo(() => {
    if (raw === null) return null;
    const deck = cachedDeck();
    const last = lastChunk();
    const c = last && deck?.chunks?.[last.id]?.st !== "known" ? last : nextChunk(deck, { today: todayStr(), path: "kalip" });
    if (!c) return null;
    return { c, fills: (c.fills || []).slice(0, 3), st: pathStats(deck, c.path || "kalip") };
  }, [raw]);
  if (!v) return null;
  const { c, fills, st } = v;
  const href = `/english?k=${c.id}`;
  const line = (
    <span lang="en" className="kg-en-s">
      {c.head}{" "}
      <span className="kg-nw">
        <span className="sp-sl" data-n={fills.length}>
          {fills.length ? fills.map((f) => <span key={f[0]}>{f[0]}</span>) : <span>…</span>}
        </span>
        {tailOf(c)}
      </span>
    </span>
  );
  if (genis)
    return (
      <div className="kg-app kg-app-en">
        <Link href={href} data-press className="kg-art kg-art-en kg-en-w" aria-label={T("İngilizce, kaldığın yerden devam")}>
          <i className="kg-en-k">{T("İngilizce · kaldığın yer")}</i>
          <em className="num">
            {st.done} / {st.total}
          </em>
          {line}
          <span className="sp-tr kg-en-tr" data-n={fills.length}>
            {fills.length ? fills.map((f) => <span key={f[0]}>{f[2] || c.tr}</span>) : <span>{c.tr}</span>}
          </span>
          <span className="kg-en-go">{T("Devam")}</span>
        </Link>
        <Link href={href} className="kg-app-t">
          <b>{T("İngilizce")}</b>
          <small>{fills[0]?.[2] || c.tr}</small>
        </Link>
      </div>
    );
  return (
    <div className="kg-app">
      <Link href={href} data-press className="kg-art kg-art-en" aria-label={T("İngilizce, sıradaki kalıp")}>
        <em className="num">
          {st.done} / {st.total}
        </em>
        {line}
      </Link>
      <Link href={href} className="kg-app-t">
        <b>{T("İngilizce")}</b>
        <small>{fills[0]?.[2] || c.tr}</small>
      </Link>
    </div>
  );
}

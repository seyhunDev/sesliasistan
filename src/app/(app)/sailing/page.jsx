"use client";

import { useEffect, useRef, useState } from "react";
import { goBack } from "@/lib/navTrail";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { SIMULATOR_URL, sailingToken } from "@/lib/externalLinks";

// Velora Sailing Velora'nın içinde gömülü sayfa (Seyhun 2026-11-22: "web açılınca yukarıdaki kısım rahatsız edici… Velora
// uygulamasının içine dahil edebilir miyiz?"). /sanal ile aynı yol: ayrı site (velora-sailing.netlify.app) TAM EKRAN çerçevede,
// sekme çubuğu ve başlık yok. Giriş anahtarı (/api/sailing-giris) adresin # kısmında gider; Sailing onunla Velora hesabıyla açılır.
// Çerçeve güvenli alanın içinde durur (çentik / Dynamic Island / alt çizgi payı Sailing zemini renginde), çünkü çerçevenin içine
// safe-area gelmez ve Sailing telefonda yatay kullanılır. Geri: Sailing çerçevede olduğunu anlar, üst çubuğunda "Velora'ya dön"
// düğmesi gösterir ve { type: "velora-sailing", event: "close" } gönderir; burada ana sayfaya dönülür.
// Kâğıt tasarım (Sailing v1.275, 2026-12-07): güvenli alan payı Sailing'in kâğıt zemini #f4f3ef. Sailing'de asistan yok
// (Seyhun 2026-12-07): Konuş düğmesi kaldırıldı, buradan asistan açılmaz.
const ORIGIN = new URL(SIMULATOR_URL).origin;

// Açılış ekranı (Seyhun 2026-12-16: "önce uzun bir beyaz ekran gösteriliyor… o geçişi de iyi yapalım"): giriş anahtarı alınırken ve
// Sailing yüklenirken boş kâğıt yerine Sailing'in kendi açılış ekranının aynısı (app-shell.js VeloraBoot: ince yeşil halka çizilir,
// V, "Velora Sailing", boş dalga, %0). Sailing çerçevede ilk boyadığında { event: "boot" } gönderir; çerçeve o an görünür ve aynı
// ekran oradan dolarak devam eder (çizim baştan oynamaz). Ölçüler app-shell.js .vboot ile aynı tutulur.
const BOOT_CSS = `
.sb-boot{position:absolute;inset:0;display:grid;place-items:center;color:#26262a;font-family:Inter,system-ui,-apple-system,sans-serif}
.sb-mark{display:flex;flex-direction:column;align-items:center;gap:20px;margin-top:-8vh}
.sb-logo{width:64px;height:64px;overflow:visible}
.sb-ring{stroke-dasharray:189;stroke-dashoffset:189;animation:sbdraw 1s cubic-bezier(.6,0,.3,1) forwards}
.sb-v{stroke-dasharray:60;stroke-dashoffset:60;animation:sbdraw .5s .75s cubic-bezier(.4,0,.2,1) forwards}
.sb-word{margin:0;font-size:1.6rem;font-weight:300;letter-spacing:.01em;line-height:1}
.sb-wave{display:flex;align-items:center;gap:5px;height:34px}
.sb-wave i{display:block;width:2px;height:18%;border-radius:1px;background:#e3e0d8}
.sb-pct{margin:0;min-height:1.2em;font:300 .8rem/1.2 Inter,system-ui,sans-serif;color:#8a877e;font-variant-numeric:tabular-nums}
.sb-up{opacity:0;animation:sbup .5s forwards}
@keyframes sbdraw{to{stroke-dashoffset:0}}
@keyframes sbup{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sb-ring,.sb-v,.sb-up{animation-duration:.01s;animation-delay:0s!important}}`;

function SailingBoot() {
  return (
    <div className="sb-boot" role="status" aria-label="Velora Sailing hazırlanıyor">
      <style>{BOOT_CSS}</style>
      <div className="sb-mark">
        <svg className="sb-logo" viewBox="18 20 64 64" aria-hidden="true">
          <circle className="sb-ring" cx="50" cy="52" r="30" transform="rotate(-90 50 52)" fill="none" stroke="#2f6f5e" strokeWidth="1.6" />
          <path className="sb-v" d="M38.5 40 L50 63 L61.5 40" fill="none" stroke="#2f6f5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="sb-word sb-up" lang="en" style={{ animationDelay: "1s" }}>
          Velora Sailing
        </p>
        <div className="sb-wave sb-up" style={{ animationDelay: "1.2s" }}>
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <p className="sb-pct sb-up" style={{ animationDelay: "1.3s" }}>
          %0
        </p>
      </div>
    </div>
  );
}

export default function Sailing() {
  const router = useRouter();
  const { user } = useAuth();
  const [src, setSrc] = useState("");
  const [ready, setReady] = useState(false);
  const frame = useRef(null);
  useEffect(() => {
    if (user === undefined) return; // oturum henüz bilinmiyor: çerçeve iki kez yüklenmesin
    let on = true;
    // ?s=senaryo kimliği (ana sayfadaki senaryo kartı "İzle"): Sailing o senaryoyu doğrudan açar (#kimlik; anahtarla #t=…&h=kimlik)
    const s = (new URLSearchParams(window.location.search).get("s") || "").replace(/[^\w-]/g, "");
    sailingToken().then((t) => on && setSrc(t ? `${SIMULATOR_URL}#t=${encodeURIComponent(t)}${s ? `&h=${s}` : ""}` : `${SIMULATOR_URL}${s ? `#${s}` : ""}`));
    return () => {
      on = false;
    };
  }, [user]);
  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== ORIGIN || e.data?.type !== "velora-sailing") return;
      if (e.data.event === "boot") setReady(true); // Sailing açılış ekranını çizdi: çerçeve görünür
      if (e.data.event === "close") {
        goBack(router, "/");
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [router]);
  return (
    <main className="fixed inset-0 z-30 bg-[#f4f3ef]">
      <div className="absolute inset-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]">
        <div className="relative size-full">
          {!ready && <SailingBoot />}
          {src && (
            <iframe
              ref={frame}
              src={src}
              title="Velora Sailing"
              allow="fullscreen; screen-wake-lock; microphone"
              onLoad={() => setReady(true)}
              className={`absolute inset-0 size-full border-0 ${ready ? "opacity-100" : "opacity-0"}`}
            />
          )}
        </div>
      </div>
    </main>
  );
}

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
// Çıkış (Sailing v1.316): Sailing'de "Çıkış yap" çerçevede Sailing oturumunu kapatır ve { event: "close" } gönderir → buraya dönülür.
const BOOT_CSS = `
.sb-boot{position:absolute;inset:0;display:grid;place-items:center;color:#26262a;font-family:Inter,system-ui,-apple-system,sans-serif}
.sb-mark{display:flex;flex-direction:column;align-items:center;gap:20px;margin-top:-8vh}
.sb-logo{width:64px;height:64px;overflow:visible}
.sb-ring{stroke-dasharray:189;stroke-dashoffset:189;animation:sbdraw 1s cubic-bezier(.6,0,.3,1) forwards}
.sb-v{stroke-dasharray:60;stroke-dashoffset:60;animation:sbdraw .5s .75s cubic-bezier(.4,0,.2,1) forwards}
.sb-word{margin:0;font-size:1.6rem;font-weight:300;letter-spacing:.01em;line-height:1}
.sb-wave{display:flex;align-items:center;gap:5px;height:34px}
.sb-wave i{display:block;width:2px;height:18%;border-radius:1px;background:#e3e0d8}
.sb-steps{list-style:none;margin:2px 0 0;padding:0;display:grid;gap:10px;width:236px;font:300 .86rem/1.25 Inter,system-ui,sans-serif;color:#8a877e}
.sb-steps li{display:flex;align-items:center;gap:10px;opacity:.5;transition:opacity .3s,color .3s}
.sb-steps li.run,.sb-steps li.done{opacity:1;color:#26262a}
.sb-steps svg{width:16px;height:16px;flex:none;overflow:visible}
.sb-steps .c{fill:none;stroke:#d9d6cc;stroke-width:1.4;transform-origin:8px 8px;transition:fill .25s,stroke .25s}
.sb-steps .run .c{stroke:#2f6f5e;stroke-dasharray:12 30;animation:sbspin .9s linear infinite}
.sb-steps .done .c{fill:#2f6f5e;stroke:#2f6f5e}
.sb-steps .k{fill:none;stroke:#fff;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:12;stroke-dashoffset:12}
.sb-steps .done .k{transition:stroke-dashoffset .35s .12s ease-out;stroke-dashoffset:0}
.sb-up{opacity:0;animation:sbup .5s forwards}
@keyframes sbspin{to{transform:rotate(360deg)}}
@keyframes sbdraw{to{stroke-dashoffset:0}}
@keyframes sbup{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sb-ring,.sb-v,.sb-up{animation-duration:.01s;animation-delay:0s!important}.sb-steps .run .c{animation:none}}`;

// Adımlar (Seyhun 2026-12-17: "giriş yapılıyor gibi yüklemede göstermeliyiz… ne yapıldığını güzelce gösterelim"): ilk ikisi burada,
// Sailing çerçevede aynı satırlarla devam eder (app-shell.js STEPS; yazı ve sıra aynı kalmalı). Dalga burada en çok %30'a kadar
// yavaşça dolar (Sailing BASE = 0.3), boşta sıfırda durmaz.
const STEPS = ["Velora hesabın doğrulanıyor", "Velora Sailing açılıyor", "Giriş yapılıyor"];
const N = 28;
const SHAPE = Array.from({ length: N }, (_, i) => 0.35 + 0.65 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.7)));

function SailingBoot({ phase }) {
  const wave = useRef(null);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let p = 0;
    let raf = 0;
    let at = performance.now();
    let last = phaseRef.current;
    const tick = (now) => {
      if (phaseRef.current !== last) {
        last = phaseRef.current;
        at = now;
      }
      // anahtar alınırken 0 → 0,15; Sailing yüklenirken 0,15 → 0,3 (yaklaşır, hiç durmaz)
      const lo = last === 0 ? 0 : 0.15;
      const want = lo + 0.15 * (1 - Math.exp(-(now - at) / 1200));
      if (want > p) p += (want - p) * 0.12;
      const on = Math.round(p * N);
      const bars = wave.current?.children || [];
      const s = now / 1000;
      for (let i = 0; i < bars.length; i++) {
        const lit = i < on;
        const h = lit ? SHAPE[i] * (reduce ? 1 : 0.6 + 0.4 * Math.sin(s * 6 + i * 0.8)) : 0.18;
        bars[i].style.height = Math.max(14, h * 100) + "%";
        bars[i].style.backgroundColor = lit ? "#2f6f5e" : "#e3e0d8";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const st = [phase === 0 ? "run" : "done", phase === 1 ? "run" : "", ""];
  const text = [phase === 0 ? STEPS[0] : "Velora hesabın doğrulandı", STEPS[1], STEPS[2]];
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
        <div ref={wave} className="sb-wave sb-up" style={{ animationDelay: "1.2s" }}>
          {Array.from({ length: N }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <ol className="sb-steps sb-up" style={{ animationDelay: "1.3s" }}>
          {STEPS.map((_, i) => (
            <li key={i} className={st[i]}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <circle className="c" cx="8" cy="8" r="7" />
                <path className="k" d="M4.9 8.2l2.1 2.1 4.1-4.4" />
              </svg>
              <span>{text[i]}</span>
            </li>
          ))}
        </ol>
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
          {!ready && <SailingBoot phase={src ? 1 : 0} />}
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

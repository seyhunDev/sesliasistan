"use client";

import { useEffect, useRef, useState } from "react";
import { leaveTo } from "@/lib/navTrail";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { SIMULATOR_URL, sailingToken } from "@/lib/externalLinks";

// Velora Sailing Velora'nın içinde gömülü sayfa (Seyhun 2026-11-22: "web açılınca yukarıdaki kısım rahatsız edici… Velora
// uygulamasının içine dahil edebilir miyiz?"). /sanal ile aynı yol: ayrı site (velora-sailing.netlify.app) TAM EKRAN çerçevede,
// sekme çubuğu ve başlık yok. Giriş anahtarı (/api/sailing-giris) adresin # kısmında gider; Sailing onunla Velora hesabıyla açılır.
// Çerçeve güvenli alanın içinde durur (çentik / Dynamic Island / alt çizgi payı Sailing zemini renginde), çünkü çerçevenin içine
// safe-area gelmez ve Sailing telefonda yatay kullanılır. Geri: Sailing çerçevede olduğunu anlar, üst çubuğunda "Velora'ya dön"
// düğmesi gösterir ve { type: "velora-sailing", event: "close" } gönderir; burada ana sayfaya dönülür.
// Deniz tasarım (Sailing v1.335, Seyhun 2026-12-17: "üst taraf kesiliyor, alt taraf kesiliyor, açık renkler kalıyor; renk yukarıdan
// aşağı insin"): çerçeve artık güvenli alanın İÇİNDE değil, ekranın tamamını kaplar. Çerçevenin içine env(safe-area-*) gelmediği için
// paylar burada ölçülür (gizli .sb-safe kutusu) ve { type: "velora-sailing", event: "insets", t, b, l, r } ile Sailing'e gönderilir;
// Sailing (app-shell.js) onları --sat/--sab/--sal/--sar yapar, çentik ve alt çizgi şeridini kendi koyu zemini doldurur.
// Açılış ekranı da Sailing'deki gibi koyu deniz. Sailing'de asistan yok (Seyhun 2026-12-07): buradan asistan açılmaz.
const ORIGIN = new URL(SIMULATOR_URL).origin;

// Açılış ekranı (Seyhun 2026-12-16: "önce uzun bir beyaz ekran gösteriliyor… o geçişi de iyi yapalım"): giriş anahtarı alınırken ve
// Sailing yüklenirken boş kâğıt yerine Sailing'in kendi açılış ekranının aynısı (app-shell.js VeloraBoot: ince yeşil halka çizilir,
// V, "Velora Sailing", boş dalga, %0). Sailing çerçevede ilk boyadığında { event: "boot" } gönderir; çerçeve o an görünür ve aynı
// ekran oradan dolarak devam eder (çizim baştan oynamaz). Ölçüler app-shell.js .vboot ile aynı tutulur.
// Çıkış (Sailing v1.316): Sailing'de "Çıkış yap" çerçevede Sailing oturumunu kapatır ve { event: "close" } gönderir → buraya dönülür.
const BOOT_CSS = `
.sb-boot{position:absolute;inset:0;display:grid;place-items:center;color:#f4f6fb;font-family:Inter,system-ui,-apple-system,sans-serif}
.sb-mark{display:flex;flex-direction:column;align-items:center;gap:20px;margin-top:-8vh}
.sb-logo{width:88px;height:88px;overflow:visible}
.sb-ring{stroke-dasharray:189;stroke-dashoffset:189;animation:sbdraw 1s cubic-bezier(.6,0,.3,1) forwards}
.sb-v{stroke-dasharray:60;stroke-dashoffset:60;animation:sbdraw .5s .75s cubic-bezier(.4,0,.2,1) forwards}
.sb-arc{fill:none;stroke:#ff6b4a;stroke-width:2.2;stroke-linecap:round;stroke-dasharray:189;stroke-dashoffset:189}
.sb-orb{fill:none;stroke:#ff6b4a;stroke-width:2.2;stroke-linecap:round;stroke-dasharray:10 179;opacity:.35;transform-origin:50px 52px;animation:sbspin 1.15s linear infinite}
.sb-word{margin:0;font-size:1.6rem;font-weight:300;letter-spacing:.01em;line-height:1}
.sb-say{margin:0;min-height:1.3em;font:300 .95rem/1.3 Inter,system-ui,sans-serif;color:rgba(225,234,246,.72);white-space:nowrap;transition:opacity .16s,transform .16s}
.sb-say.git{opacity:0;transform:translateY(-4px)}
.sb-say i{display:inline-block;width:1px;height:1em;margin-left:2px;vertical-align:-.15em;background:#ff6b4a;animation:sbcaret 1s steps(1) infinite}
.sb-up{opacity:0;animation:sbup .5s forwards}
@keyframes sbspin{to{transform:rotate(360deg)}}
@keyframes sbcaret{50%{opacity:0}}
@keyframes sbdraw{to{stroke-dashoffset:0}}
@keyframes sbup{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sb-ring,.sb-v,.sb-up{animation-duration:.01s;animation-delay:0s!important}.sb-orb,.sb-say i{animation:none}}`;

// Giriş gösterimi (Seyhun 2026-12-17: "yuvarlak bir şey etrafını dönerken, bir şey dolarken, yazarak gösteriyor… şu an çok
// amatörce"): logonun halkası ilerleme olur (soluk iz, dolan yeşil yay, etrafında dönen kısa parıltı), altında ne yapıldığı harf
// harf yazılır. Burada yay en çok %30'a kadar dolar; Sailing çerçevede (app-shell.js SAY, BASE 0.3) "Velora Sailing açılıyor"
// yazısı ve %30'dan devam eder, "Giriş yapılıyor" → "Hoş geldin, Ad" ile biter. Yazılar ve ölçüler iki kopyada aynı kalmalı.
const SAY = ["Arvoyo hesabın doğrulanıyor", "Arvoyo Sailing açılıyor"];

function SailingBoot({ phase }) {
  const arc = useRef(null);
  const say = useRef(null);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  // dolan yay: anahtar alınırken 0 → 0,15; Sailing yüklenirken 0,15 → 0,3 (yaklaşır, hiç durmaz)
  useEffect(() => {
    let p = 0;
    let raf = 0;
    let at = performance.now();
    let last = phaseRef.current;
    const tick = (now) => {
      if (phaseRef.current !== last) {
        last = phaseRef.current;
        at = now;
      }
      const want = (last === 0 ? 0 : 0.15) + 0.15 * (1 - Math.exp(-(now - at) / 1200));
      if (want > p) p += (want - p) * 0.12;
      if (arc.current) arc.current.style.strokeDashoffset = String(189 * (1 - p));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  // yazı: eskisi kısa bir solmayla gider, yenisi harf harf yazılır
  useEffect(() => {
    const el = say.current;
    const tx = el?.querySelector("span");
    if (!tx) return;
    const t = SAY[phase] || SAY[1];
    let iv = 0;
    const type = () => {
      el.classList.remove("git");
      tx.textContent = "";
      let i = 0;
      iv = setInterval(() => {
        tx.textContent = t.slice(0, ++i);
        if (i >= t.length) clearInterval(iv);
      }, 26);
    };
    let to = 0;
    if (tx.textContent) {
      el.classList.add("git");
      to = setTimeout(type, 170);
    } else type();
    return () => {
      clearInterval(iv);
      clearTimeout(to);
    };
  }, [phase]);
  return (
    <div className="sb-boot" role="status" aria-label="Arvoyo Sailing hazırlanıyor">
      <style>{BOOT_CSS}</style>
      <div className="sb-mark">
        <svg className="sb-logo" viewBox="18 20 64 64" aria-hidden="true">
          <circle className="sb-ring" cx="50" cy="52" r="30" transform="rotate(-90 50 52)" fill="none" stroke="rgba(255,255,255,.16)" strokeWidth="1.6" />
          <circle ref={arc} className="sb-arc" cx="50" cy="52" r="30" transform="rotate(-90 50 52)" />
          <circle className="sb-orb" cx="50" cy="52" r="30" />
          <path className="sb-v" d="M38.5 40 L50 63 L61.5 40" fill="none" stroke="#f4f6fb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="sb-word sb-up" lang="en" style={{ animationDelay: "1s" }}>
          Arvoyo Sailing
        </p>
        <p ref={say} className="sb-say sb-up" aria-live="polite" style={{ animationDelay: "1.1s" }}>
          <span />
          <i />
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
  // Çerçeve adresi YALNIZ BİR KEZ kurulur (Seyhun 2026-12-17: "tek animasyonda, tek seferde… ekran gidip geliyor, sonra öbür giriş
  // yapılıyor gösteriliyor"). Eskiden etki her `user` değişiminde yeniden çalışıyordu: anında açılış kopyası (warm) → gerçek Firebase
  // kullanıcısı geçişinde ikinci anahtar alınıyor, çerçeve yeni adresle baştan yükleniyor, Sailing'in girişi iki kez görünüyordu.
  // Şimdi kopya kullanıcı beklenir (anahtar zaten gerçek oturum ister), gerçek oturum bilinince bir kez istenir.
  const asked = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (user === undefined || user?.warm || asked.current) return; // oturum henüz kesin değil ya da çerçeve zaten kuruldu
    asked.current = true;
    // ?s=senaryo kimliği (ana sayfadaki senaryo kartı "İzle"): Sailing o senaryoyu doğrudan açar (#kimlik; anahtarla #t=…&h=kimlik)
    const s = (new URLSearchParams(window.location.search).get("s") || "").replace(/[^\w-]/g, "");
    sailingToken().then((t) => alive.current && setSrc(t ? `${SIMULATOR_URL}#t=${encodeURIComponent(t)}${s ? `&h=${s}` : ""}` : `${SIMULATOR_URL}${s ? `#${s}` : ""}`));
  }, [user]);
  const safe = useRef(null);
  const sendInsets = () => {
    const w = frame.current?.contentWindow;
    const el = safe.current;
    if (!w || !el) return;
    const cs = getComputedStyle(el);
    const n = (v) => Math.round(parseFloat(v) || 0);
    w.postMessage({ type: "velora-sailing", event: "insets", t: n(cs.paddingTop), b: n(cs.paddingBottom), l: n(cs.paddingLeft), r: n(cs.paddingRight) }, ORIGIN);
  };
  useEffect(() => {
    const again = () => setTimeout(sendInsets, 250); // döndürünce paylar yer değiştirir
    window.addEventListener("resize", again);
    window.addEventListener("orientationchange", again);
    return () => {
      window.removeEventListener("resize", again);
      window.removeEventListener("orientationchange", again);
    };
  }, []);
  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== ORIGIN || e.data?.type !== "velora-sailing") return;
      if (e.data.event === "boot") {
        sendInsets();
        setReady(true); // Sailing açılış ekranını çizdi: çerçeve görünür
      }
      if (e.data.event === "close") {
        // Geri değil doğrudan önceki Velora sayfası (Seyhun 2026-12-18: "çıkış yapınca önce kaydol / giriş ekranı çıkıyor, sonra
        // Velora'ya yönlendiriyor"). Çerçevenin içindeki gezinmeler (senaryo açma vb.) tarayıcı geçmişine girer; router.back önce
        // onları geri alıyordu: çerçeve çıkış yapılmış eski Sailing sayfasına dönüp giriş ekranını gösteriyor, 0,6 sn sonra ana
        // sayfaya gidiliyordu. Sailing bu arada "Velora'ya dönülüyor" örtüsünü gösterir.
        leaveTo(router, "/");
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [router]);
  return (
    <main className="fixed inset-0 z-30 bg-[#0b1424] bg-[linear-gradient(180deg,#1c3463_0,#0d3552_45%,#0b1424_100%)]">
      <div ref={safe} aria-hidden="true" className="pointer-events-none invisible absolute inset-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]" />
      <div className="absolute inset-0">
        <div className="relative size-full">
          {!ready && <SailingBoot phase={src ? 1 : 0} />}
          {src && (
            <iframe
              ref={frame}
              src={src}
              title="Arvoyo Sailing"
              allow="fullscreen; screen-wake-lock; microphone"
              onLoad={() => {
                sendInsets();
                setReady(true);
              }}
              className={`absolute inset-0 size-full border-0 ${ready ? "opacity-100" : "opacity-0"}`}
            />
          )}
        </div>
      </div>
    </main>
  );
}

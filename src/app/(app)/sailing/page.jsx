"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { SIMULATOR_URL, sailingToken } from "@/lib/externalLinks";
import { useAssistant } from "@/features/assistant/AssistantProvider";

// Velora Sailing Velora'nın içinde gömülü sayfa (Seyhun 2026-11-22: "web açılınca yukarıdaki kısım rahatsız edici… Velora
// uygulamasının içine dahil edebilir miyiz?"). /sanal ile aynı yol: ayrı site (velora-sailing.netlify.app) TAM EKRAN çerçevede,
// sekme çubuğu ve başlık yok. Giriş anahtarı (/api/sailing-giris) adresin # kısmında gider; Sailing onunla Velora hesabıyla açılır.
// Çerçeve güvenli alanın içinde durur (çentik / Dynamic Island / alt çizgi payı Sailing zemini renginde), çünkü çerçevenin içine
// safe-area gelmez ve Sailing telefonda yatay kullanılır. Geri: Sailing çerçevede olduğunu anlar, üst çubuğunda "Velora'ya dön"
// düğmesi gösterir ve { type: "velora-sailing", event: "close" } gönderir; burada ana sayfaya dönülür.
// Kâğıt tasarım (Sailing v1.275, 2026-12-07): güvenli alan payı Sailing'in kâğıt zemini #f4f3ef. Sailing ana sayfasının alt
// çubuğundaki "Konuş" { type: "velora-sailing", event: "talk" } gönderir: ana sayfaya dönülür ve asistan dinlemeye başlar.
const ORIGIN = new URL(SIMULATOR_URL).origin;

export default function Sailing() {
  const router = useRouter();
  const { user } = useAuth();
  const { openAssistant } = useAssistant();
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
      if (e.data.event === "close") {
        if (window.history.length > 1) router.back();
        else router.replace("/");
      } else if (e.data.event === "talk") {
        router.replace("/");
        setTimeout(() => openAssistant({ listen: true, dock: true }), 350);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [router, openAssistant]);
  return (
    <main className="fixed inset-0 z-30 bg-[#f4f3ef]">
      <div className="absolute inset-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]">
        {src && (
          <iframe
            ref={frame}
            src={src}
            title="Velora Sailing"
            allow="fullscreen; screen-wake-lock"
            onLoad={() => setReady(true)}
            className={`size-full border-0 transition-opacity duration-200 ${ready ? "opacity-100" : "opacity-0"}`}
          />
        )}
      </div>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import { bootShown, kickBoot, onBoot } from "@/lib/boot";
import { MARK, MARK_BOX } from "@/components/ui/AppLogo";

// İşaretin iki parçası (sol ve sağ yelken): açılışta sırayla yükselir
const [SAIL_L, SAIL_R] = MARK.split(" M").map((d, i) => (i ? `M${d}` : d));

const OUT = 560; // çekilme animasyonu (globals.css › .boot[data-phase=out])
const FLY = 720; // giriş ekranında logonun yerine uçuşu (globals.css › .boot[data-fly])
const WARM_SHOW = 450; // anında açılışta açılış ekranının saydam beklediği süre (globals.css › bootwarm)

// Altta bekleyen sayfada logo yeri varsa ([data-boot-target], giriş ekranı) açılış logosu oraya uçar ve küçülür;
// zemin ve yazılar solar, sayfa logosu uçuş bitince görünür (popüler uygulamalardaki gibi tek logo, kesintisiz).
function flyTo() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  const t = document.querySelector("[data-boot-target]");
  const logo = document.querySelector(".boot-logo");
  if (!t || !logo) return false;
  const a = logo.getBoundingClientRect();
  const b = t.getBoundingClientRect();
  if (!a.width || !b.width) return false;
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  logo.style.setProperty("--fly", `translate(${dx}px, ${dy}px) scale(${b.width / a.width})`);
  document.documentElement.dataset.bootFly = "";
  return true;
}

function setRoot(v) {
  if (v) document.documentElement.dataset.boot = v;
  else delete document.documentElement.dataset.boot;
}

// Uygulamanın tek açılış ekranı: sunucu çiziminde de var (ilk karede boş ekran yok), yükleme aşamaları boyunca
// aynı kalır. Kâğıt zemin, ortada Arvoyo işareti (2026-12-25): iki yelken sırayla aşağıdan yükselir; yükleme sürerken
// işaret hafifçe nefes alır. Bitince büyür, ekran solarken sayfa altından belirir; asistan kubbesi o an yükselir.
export function BootSplash() {
  const [phase, setPhase] = useState("on"); // on | out | off
  const [fly, setFly] = useState(false);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const apply = (on) => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (on) {
        setRoot("on");
        setPhase("on");
        return;
      }
      // Anında açılış: ekran görünmediyse (globals.css › bootwarm, 0,45 sn saydam bekler) çekilme ve sayfa giriş animasyonu yok,
      // sayfa olduğu gibi belirir. Kod geç geldiyse logo görünür olmuştur: o zaman yalnız solarak çekilir.
      if ("warm" in document.documentElement.dataset) {
        setRoot("");
        if (performance.now() < WARM_SHOW) return setPhase("off");
        setPhase("out");
        t1 = setTimeout(() => setPhase("off"), OUT);
        return;
      }
      const flying = flyTo();
      const out = flying ? FLY : OUT;
      setRoot("enter");
      setFly(flying);
      setPhase("out");
      t1 = setTimeout(() => {
        delete document.documentElement.dataset.bootFly;
        setPhase("off");
      }, out);
      t2 = setTimeout(() => setRoot(""), out + 500);
    };
    const off = onBoot(apply);
    if (!bootShown()) apply(false);
    else setRoot("on");
    kickBoot();
    return () => {
      off();
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (phase === "off") return null;
  return (
    <div className="boot" data-phase={phase} data-fly={fly || undefined} role="status" aria-label="Yükleniyor" aria-hidden={phase === "out" || undefined}>
      <div className="boot-bg" />
      <div className="boot-mark">
        {/* Arvoyo işareti (public/brand/velora-glyph.svg ile aynı çizim): sol ve sağ yelken sırayla yükselir */}
        <svg className="boot-logo" viewBox={MARK_BOX} aria-hidden="true">
          <g className="boot-disc">
            <path className="boot-sail" d={SAIL_L} />
            <path className="boot-sail boot-sail2" d={SAIL_R} />
          </g>
        </svg>
        <p className="boot-word">Arvoyo</p>
        <p className="boot-sub">Hazırlanıyor</p>
      </div>
    </div>
  );
}

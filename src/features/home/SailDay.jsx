"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { todayStr } from "@/lib/utils/format";
import { useT } from "@/features/i18n/LangProvider";

// VELORA SAILING SENARYO KARTI (Seyhun 2026-11-28, örnek https://claude.ai/artifact/UuzwkxoGUEy1Q6uabvLj61 v4 onaylandı):
// her gün Velora Sailing'den başka bir senaryo, kendi gerçek animasyonuyla; önce izlenmeyenler. Yalnız senaryonun adı (tek satır, uzunsa …),
// "İzle" doğrudan o senaryoyu açar (/sailing?s=kimlik), "Daha fazlası" Sailing ana sayfası, ↻ başka senaryo. Sporcu, antrenör ve ana hesapta aynı.
// Animasyon Sailing'in kendi kodu: public/vitrin/sail/ (engine, boat-draw, rules, scenarios, thumbs; velora-sailing deposundan kopya,
// yeni senaryolar için o klasör yeniden kopyalanır). Betikler yalnız bu kart açılınca bir kez yüklenir. Hareket azaltılmışsa durağan kare (thumbs.js).
// İzlenenler: Sailing kendi kaydını kendi sitesinde tutar, Velora göremez; Velora bu karttan açılanları cihazda hatırlar (sa-sail-izlenen).
// live: ana sayfa karelerinin gerçek hızda Optimist çizimi (Velora dosyası, Sailing kopyası değil; Seyhun 2026-12-17)
const FILES = ["engine", "boat-draw", "rules", "scenarios", "thumbs", "live"];
const SEEN_KEY = "sa-sail-izlenen";
const DAY_KEY = "sa-sail-gun";
let loading = null;

export function loadSail() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.SCENARIOS && window.SailThumbs && window.SailLive) return Promise.resolve(window.SCENARIOS);
  if (!loading) {
    loading = FILES.reduce(
      (p, f) =>
        p.then(
          () =>
            new Promise((ok, no) => {
              const s = document.createElement("script");
              s.src = `/vitrin/sail/${f}.js`;
              s.onload = ok;
              s.onerror = no;
              document.head.appendChild(s);
            }),
        ),
      Promise.resolve(),
    )
      .then(() => window.SCENARIOS || null)
      .catch(() => {
        loading = null;
        return null;
      });
  }
  return loading;
}

const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* yok */
  }
};
// "A1 · Start çizgisi avantajı (line bias)" → "Start çizgisi avantajı (line bias)"
export const scnTitle = (t) => String(t || "").replace(/^[^·]{1,8}·\s*/, "");
const dayNo = (d) => Math.floor(new Date(`${d}T12:00:00Z`).getTime() / 86400000);

// Bugünün senaryosu: kilitsiz senaryolardan izlenmeyenler (hepsi izlendiyse hepsi), güne göre sırayla; ↻ ile aynı gün içinde ileri
export function pickScenario(list, seen, today, step = 0) {
  const open = (list || []).filter((x) => x && x.id && !x.lock && !x.user);
  if (!open.length) return null;
  const fresh = open.filter((x) => !seen.includes(x.id));
  const pool = fresh.length ? fresh : open;
  const i = (((dayNo(today) + step) % pool.length) + pool.length) % pool.length;
  return pool[i];
}

const PLAY = (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.5 1.5v9l8-4.5z" fill="currentColor" />
  </svg>
);

export function SailDay({ kare = false } = {}) {
  const T = useT();
  const [list, setList] = useState(null);
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState([]);
  const box = useRef(null);
  const today = todayStr();
  useEffect(() => {
    let on = true;
    loadSail().then((l) => {
      if (!on) return;
      const d = read(DAY_KEY, {});
      setSeen(read(SEEN_KEY, []));
      setStep(d.d === today ? +d.i || 0 : 0);
      setList(l || []);
    });
    return () => {
      on = false;
    };
  }, [today]);
  const scn = list ? pickScenario(list, seen, today, step) : null;
  const id = scn?.id || "";
  useEffect(() => {
    const el = box.current;
    if (!el || !id || !window.SailThumbs) return;
    const s = window.SCENARIOS.find((x) => x.id === id);
    el.textContent = "";
    // Kare: senaryo gerçek hızında, hepsi Optimist, iz çizgisi ve hız (live.js; Seyhun 2026-12-17 "gerçekçi olsun")
    if (kare && window.SailLive) {
      let stop = null;
      try {
        stop = window.SailLive.sail(el, s);
      } catch {
        /* çizilemezse boş deniz kalır */
      }
      return () => stop?.();
    }
    try {
      el.appendChild(window.SailThumbs.make(s, { meet: true }));
    } catch {
      /* çizilemezse boş deniz kalır */
    }
    return () => {
      window.SailThumbs.reset();
      el.textContent = "";
    };
  }, [id, kare]);
  const other = () => {
    const n = step + 1;
    setStep(n);
    write(DAY_KEY, { d: today, i: n });
  };
  const watch = () => {
    if (!id) return;
    const s = [id, ...read(SEEN_KEY, []).filter((x) => x !== id)].slice(0, 300);
    write(SEEN_KEY, s);
  };
  if (list && !scn) return null;
  // Kare (B tasarımı, Seyhun 2026-12-06): kartın kendisi animasyon, çerçeve yok; altında ince ad ve senaryonun adı.
  // Kareye ya da ada dokununca Velora Sailing ana sayfası açılır (Seyhun 2026-12-07 "ana sayfasına gitmeli o anki senaryoya değil").
  if (kare)
    return (
      <div className="kg-app">
        <Link href="/sailing" className="kg-art kg-art-sail" aria-label="Velora Sailing">
          <span ref={box} className="kg-thumb" aria-hidden="true" />
        </Link>
        <button type="button" className="kg-other" onClick={other} disabled={!scn} aria-label={T("Başka senaryo")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <Link href="/sailing" className="kg-app-t">
          <b>Velora Sailing</b>
          <small>{scn ? scnTitle(scn.title) : "\u00a0"}</small>
        </Link>
      </div>
    );
  return (
    <div className="vt vt-sail vt-day">
      <div ref={box} className="vt-art vt-thumb" aria-hidden="true" />
      <button type="button" className="vt-other" onClick={other} disabled={!scn} aria-label={T("Başka senaryo")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="vt-in">
        {scn ? <b className="vt-t">{scnTitle(scn.title)}</b> : <b className="vt-t vt-sk" aria-hidden="true" />}
        <span className="vt-acts">
          <Link href={id ? `/sailing?s=${id}` : "/sailing"} data-press className="vt-go" onClick={watch}>
            {PLAY}
            {T("İzle")}
          </Link>
          <Link href="/sailing" className="vt-more">
            {T("Daha fazlası")}
          </Link>
        </span>
      </div>
    </div>
  );
}

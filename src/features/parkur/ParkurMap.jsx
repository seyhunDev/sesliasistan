"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { loadMapLibre } from "@/lib/maplibre";
import { allAt, kurKeys, moving, targets } from "@/lib/parkurKur";
import { PK_NAMES } from "@/lib/bilgi";
import { serverNow } from "@/lib/serverClock";
import { t as tr } from "@/lib/i18n";

// Parkur kur haritası (Seyhun 2026-12-22): koyu harita; hakem botu, şamandıraların hedefi (kesik halka) ve kendisi (turuncu, numaralı).
// Botun önünde bekleyen şamandıralar yan yana dizilir (okunsun diye piksel aralıklı). Yoldaki şamandıra hedefe kesik çizgiyle,
// saniyede birkaç kez yerini değiştirerek gider (konum zamandan hesaplanır, lib/parkurKur samAt). Haritaya dokununca onTap({ lat, lon }).
const DARK = "https://tiles.openfreemap.org/styles/dark";
const LABEL = { pin: "P", m1: "1", m2: "2", m2u: "2", m3: "3", g1: "3s", g2: "3p" };
const label = (type, key) => (type === "ust" && key === "g1" ? "4s" : type === "ust" && key === "g2" ? "4p" : LABEL[key] || "");
const BOAT =
  '<svg viewBox="-12 -20 24 40" aria-hidden="true"><path d="M0,-17 C6,-13 8,-6 8,1 L8,14 C8,16 6,17 4,17 L-4,17 C-6,17 -8,16 -8,14 L-8,1 C-8,-6 -6,-13 0,-17 Z" fill="#f4f6fb" stroke="#0b1424" stroke-width="1.2"/><rect x="-3.5" y="0" width="7" height="5" rx="1" fill="#1b2a3e"/></svg>';

const feat = (a, b, kind) => ({ type: "Feature", properties: { k: kind }, geometry: { type: "LineString", coordinates: [[a.lon, a.lat], [b.lon, b.lat]] } });

export function ParkurMap({ k, sel = "", picking = false, onTap, onSel, api }) {
  const box = useRef(null);
  const map = useRef(null);
  const ml = useRef(null);
  const mk = useRef({ sam: {}, tg: {}, bot: null });
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState(false);
  const cb = useRef({ onTap, onSel });
  useEffect(() => {
    cb.current = { onTap, onSel };
  });
  const kRef = useRef(k);
  const selRef = useRef(sel);
  useEffect(() => {
    kRef.current = k;
    selRef.current = sel;
  });

  useEffect(() => {
    let live = true;
    loadMapLibre()
      .then((lib) => {
        if (!live || !box.current) return;
        ml.current = lib;
        const b = kRef.current?.bot;
        const m = new lib.Map({ container: box.current, style: DARK, center: b ? [b.lon, b.lat] : [26.889, 39.071], zoom: b ? 15 : 12, attributionControl: false, dragRotate: false, touchPitch: false, pitchWithRotate: false });
        m.touchZoomRotate?.disableRotation();
        map.current = m;
        m.on("click", (e) => cb.current.onTap?.({ lat: +e.lngLat.lat.toFixed(6), lon: +e.lngLat.lng.toFixed(6) }));
        m.on("load", () => {
          if (!live) return;
          m.addSource("pk", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          m.addLayer({ id: "pk-line", type: "line", source: "pk", filter: ["==", ["get", "k"], "line"], paint: { "line-color": "#f5c76b", "line-width": 2, "line-dasharray": [2, 1.5] } });
          m.addLayer({ id: "pk-go", type: "line", source: "pk", filter: ["==", ["get", "k"], "go"], paint: { "line-color": "#ff6b4a", "line-width": 2, "line-opacity": 0.8, "line-dasharray": [1.5, 1.5] } });
          m.addLayer({ id: "pk-off", type: "line", source: "pk", filter: ["==", ["get", "k"], "off"], paint: { "line-color": "#ffffff", "line-width": 1.2, "line-opacity": 0.45, "line-dasharray": [1, 2] } });
          setReady(true);
        });
      })
      .catch(() => live && setErr(true));
    return () => {
      live = false;
      map.current?.remove();
      map.current = null;
      mk.current = { sam: {}, tg: {}, bot: null };
    };
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => map.current?.resize());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Her şeyi t anına göre çiz (işaretler bir kez açılır, sonra yalnız yerleri değişir)
  const draw = useRef(() => {});
  useEffect(() => {
    draw.current = (lines = true) => {
    const m = map.current;
    const lib = ml.current;
    const kk = kRef.current;
    if (!m || !lib || !kk) return;
    const t = serverNow();
    const A = allAt(kk, t);
    const T = targets(kk);
    const keys = kurKeys(kk);
    const M = mk.current;
    // hakem botu
    if (kk.bot) {
      if (!M.bot) {
        const d = document.createElement("div");
        d.className = "pkm-bot";
        d.innerHTML = `<span class="pkm-b">${BOAT}</span><span class="pkm-l">${tr("Hakem botu")}</span>`;
        M.bot = new lib.Marker({ element: d }).setLngLat([kk.bot.lon, kk.bot.lat]).addTo(m);
      }
      M.bot.setLngLat([kk.bot.lon, kk.bot.lat]);
      M.bot.getElement().querySelector(".pkm-b").style.transform = `rotate(${kk.bot.hdg ?? kk.wind?.deg ?? 0}deg)`;
    } else if (M.bot) {
      M.bot.remove();
      M.bot = null;
    }
    // hedef halkaları
    for (const key of Object.keys(M.tg)) if (!T[key] || !keys.includes(key)) (M.tg[key].remove(), delete M.tg[key]);
    for (const key of keys) {
      if (!T[key]) continue;
      if (!M.tg[key]) {
        const d = document.createElement("div");
        d.className = "pkm-tg";
        M.tg[key] = new lib.Marker({ element: d }).setLngLat([T[key].lon, T[key].lat]).addTo(m);
      }
      M.tg[key].setLngLat([T[key].lon, T[key].lat]);
      M.tg[key].getElement().dataset.sel = key === selRef.current ? "1" : "";
    }
    // şamandıralar: bottakiler yan yana
    const waiting = keys.filter((key) => A[key].st === "botta");
    for (const key of Object.keys(M.sam)) if (!keys.includes(key) || !A[key]?.pos) (M.sam[key].remove(), delete M.sam[key]);
    for (const key of keys) {
      const a = A[key];
      if (!a.pos) continue;
      if (!M.sam[key]) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "pkm-sam";
        d.addEventListener("click", (e) => {
          e.stopPropagation();
          cb.current.onSel?.(key);
        });
        M.sam[key] = new lib.Marker({ element: d }).setLngLat([a.pos.lon, a.pos.lat]).addTo(m);
      }
      const x = M.sam[key];
      const i = waiting.indexOf(key);
      x.setOffset(i >= 0 ? [(i - (waiting.length - 1) / 2) * 26, -22] : [0, 0]);
      x.setLngLat([a.pos.lon, a.pos.lat]);
      const el = x.getElement();
      el.textContent = label(kk.type, key);
      el.dataset.st = a.st;
      el.dataset.sel = key === selRef.current ? "1" : "";
      el.setAttribute("aria-label", `${tr(PK_NAMES[key] || key)}`);
    }
    if (!lines) return;
    const f = [];
    if (kk.bot && A.pin?.pos && A.pin.st !== "botta") f.push(feat(kk.bot, A.pin.pos, "line"));
    for (const key of keys) {
      const a = A[key];
      if (a.st === "yolda") f.push(feat(a.pos, a.to, "go"));
      else if (key === selRef.current && T[key] && a.pos && a.st !== "yerinde") f.push(feat(a.pos, T[key], "off"));
    }
    m.getSource("pk")?.setData({ type: "FeatureCollection", features: f });
    };
  });

  // Veri ya da seçim değişince çiz; şamandıra yoldayken ~8 kare/sn (çizgiler ~4/sn)
  useEffect(() => {
    if (!ready || !k) return undefined;
    draw.current();
    if (!moving(k, serverNow())) return undefined;
    let last = 0;
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      draw.current(n % 2 === 0);
      if (!moving(kRef.current, serverNow()) && ++last > 2) (draw.current(), clearInterval(id));
    }, 125);
    return () => clearInterval(id);
  }, [k, sel, ready]);

  // İlk açılışta bot ve hedefler sığsın
  const fitted = useRef("");
  const fit = (dur = 400) => {
    const m = map.current;
    const lib = ml.current;
    const kk = kRef.current;
    if (!m || !lib || !kk?.bot) return;
    const pts = [kk.bot, ...Object.values(targets(kk)), ...Object.values(allAt(kk, serverNow())).map((a) => a.pos).filter(Boolean)];
    const b = new lib.LngLatBounds();
    pts.forEach((p) => b.extend([p.lon, p.lat]));
    const w = m.getContainer().clientWidth;
    const h = m.getContainer().clientHeight;
    const pad = w >= 768 ? { top: 90, left: 60, right: Math.min(440, w * 0.45), bottom: 60 } : { top: 80, left: 50, right: 60, bottom: Math.min(h * 0.5, h - 200) + 30 };
    try {
      m.fitBounds(b, { padding: pad, maxZoom: 17, duration: dur });
    } catch {
      m.fitBounds(b, { padding: 20, maxZoom: 17, duration: dur });
    }
  };
  // Hedefler ilk kez çıkınca (rüzgâr girilince) yeniden sığdırılır
  const nT = k ? Object.keys(targets(k)).length : 0;
  useEffect(() => {
    if (!ready || !k?.bot) return;
    const key = nT ? "tg" : "bot";
    if (fitted.current === key) return;
    fitted.current = key;
    fit(key === "bot" ? 0 : 500);
  }, [ready, k, nT]);
  useImperativeHandle(api, () => ({ fit: () => fit(), zoom: (d) => map.current?.easeTo({ zoom: map.current.getZoom() + d, duration: 250 }) }), []);

  return (
    <div ref={box} className="pkm" data-pick={picking ? "1" : undefined} aria-label={tr("Parkur haritası")}>
      {err && <p className="pkm-err">{tr("Harita yüklenemedi")}</p>}
    </div>
  );
}

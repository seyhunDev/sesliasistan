"use client";

import { useState } from "react";
import { WindArrow, useWidth } from "@/features/weather/WxPanel";
import { burnaGore, dilimle } from "@/lib/ruzgarPaket";
import { t as tr, locale } from "@/lib/i18n";

// Gün grafiği: dolgu ortalama şiddet, ince çizgi hamle, altta yön okları (burun yukarıda). Parmakla dokununca o anın değeri başlıkta.
const H = 150;
const UST = 8;
const saat = (t) => new Date(t).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const say = (n) => n.toFixed(1).replace(".", ",");

export function Gecmis({ nok }) {
  const [ref, w] = useWidth();
  return <div ref={ref}>{nok.length ? <Grafik nok={nok} w={w} /> : <p className="rz-bos">{tr("Bu gün kayıt yok")}</p>}</div>;
}

function Grafik({ nok, w }) {
  const [i, setI] = useState(null);
  const d = dilimle(nok, Math.max(20, Math.floor(w / 4)));
  const dolu = d.filter(Boolean);
  const a = dolu[0].t;
  const son = Math.max(dolu.at(-1).son, a + 600000);
  const top = Math.max(10, Math.ceil((Math.max(...dolu.map((p) => p.hamle)) + 1) / 5) * 5);
  const sol = 24;
  const x = (t) => sol + ((t - a) / (son - a)) * (w - sol);
  const y = (v) => UST + (1 - v / top) * (H - UST);
  // Boşluklarda (null) kesilen çizgi parçaları
  const par = d.reduce((l, p) => (p ? l.at(-1).push(p) : l.push([]), l), [[]]).filter((l) => l.length);
  const cizgi = (l, k) => l.map((p, j) => `${j ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p[k]).toFixed(1)}`).join("") + `L${x(l.at(-1).son).toFixed(1)} ${y(l.at(-1)[k]).toFixed(1)}`;
  const sec = i != null ? dolu[Math.min(i, dolu.length - 1)] : null;
  const s = sec || { hiz: nok.reduce((n, p) => n + p.hiz, 0) / nok.length, hamle: Math.max(...nok.map((p) => p.hamle)) };
  const by = sec ? burnaGore(sec.yon) : null;
  const dokun = (e) => {
    const t = a + ((e.clientX - e.currentTarget.getBoundingClientRect().left - sol) / (w - sol)) * (son - a);
    setI(dolu.reduce((en, p, j) => (Math.abs(p.t - t) < Math.abs(dolu[en].t - t) ? j : en), 0));
  };
  const okN = Math.max(2, Math.floor((w - sol) / 44));
  const oklar = Array.from({ length: okN }, (_, j) => {
    const t = a + ((j + 0.5) / okN) * (son - a);
    const p = dolu.find((q) => t >= q.t - 60000 && t <= q.son + 60000);
    return p?.yon != null ? { t, yon: p.yon } : null;
  }).filter(Boolean);
  return (
    <>
      <p className="rz-oz num">
        <span>{sec ? saat(sec.t) : `${saat(a)}–${saat(dolu.at(-1).son)}`}</span>
        <span>
          {tr("Ort.")} <b>{say(s.hiz)}</b>
        </span>
        <span>
          {tr("Hamle")} <b>{say(s.hamle)}</b>
        </span>
        {by && (
          <span>
            {by.der}° {tr(by.yan)}
          </span>
        )}
      </p>
      {w > 0 && (
        <svg width={w} height={H + 46} className="rz-gr" role="img" aria-label={tr("Rüzgâr geçmişi")} onPointerDown={dokun} onPointerMove={dokun} onPointerLeave={() => setI(null)} onPointerUp={(e) => e.pointerType !== "mouse" && setI(null)}>
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line x1={sol} x2={w} y1={y(v)} y2={y(v)} className="rz-iz" />
              <text x={sol - 6} y={y(v) + 4} textAnchor="end">
                {String(v).replace(".", ",")}
              </text>
            </g>
          ))}
          {par.map((l) => (
            <g key={l[0].t}>
              <path d={`${cizgi(l, "hiz")}L${x(l.at(-1).son).toFixed(1)} ${H}L${x(l[0].t).toFixed(1)} ${H}Z`} className="rz-dol" />
              <path d={cizgi(l, "hiz")} className="rz-ci" />
              <path d={cizgi(l, "hamle")} className="rz-ha" />
            </g>
          ))}
          {sec && <line x1={x(sec.t)} x2={x(sec.t)} y1={UST} y2={H} className="rz-se" />}
          {oklar.map((o) => (
            <g key={o.t} transform={`translate(${x(o.t) - 8} ${H + 8})`}>
              <WindArrow dir={o.yon} size={16} color="var(--mut)" />
            </g>
          ))}
          <text x={sol} y={H + 42}>
            {saat(a)}
          </text>
          <text x={w} y={H + 42} textAnchor="end">
            {saat(son)}
          </text>
        </svg>
      )}
    </>
  );
}

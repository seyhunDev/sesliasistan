"use client";

import { useState } from "react";
import { useT } from "@/features/i18n/LangProvider";
import { Button } from "@/components/ui/Button";
import { PK_TYPES } from "@/lib/bilgi";
import { akisSteps, etaText, gateOf, kurTypeName, orsaFor, orsaOf, reachOf } from "@/lib/parkurKur";
import { MiniDial, WindDial, windShort } from "./WindDial";
import "./kurAkis.css";

// Kolay kurulum (Seyhun 2026-12-24 "tek seferde, hazır bir şey… sadece start ve orsa… uzatınca mesafe gösterilsin"; örnek
// https://claude.ai/artifact/HgcybKsRmo26PECG3woVVa "Yap"): önce hazır şekil, sonra her ekranda tek soru. Kaydırıcı oynadıkça
// metre canlı değişir. Antrenmanı yönet › Parkur'da (şamandıraları kendiniz koyarsınız; Seyhun 2026-12-24 "antrenman yönetinde kolay
// parkur kur olacak") kullanılır; ne zaman kaydedileceğine kullanan karar verir.

const KN_MS = 1852 / 3600;
const mil = (m) => (m / 1852).toFixed(2).replace(".", ",");

export { akisSteps };

// − değer + (dokunup yazılır)
export function Step({ label, value, unit, step, min, max, onSave }) {
  const T = useT();
  const [v, setV] = useState(null);
  const fix = (x) => Math.min(max, Math.max(min, Math.round(x)));
  return (
    <div className="pk-step">
      <b>{T(label)}</b>
      <button type="button" className="btn btn-secondary btn-icon" aria-label={T("{n} azalt", { n: T(label) })} onClick={() => onSave(fix((value ?? 0) - step))} data-press>
        −
      </button>
      <input
        className="num"
        inputMode="numeric"
        aria-label={T(label)}
        placeholder="—"
        value={v ?? (value == null ? "" : String(value))}
        onChange={(e) => setV(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
        onBlur={() => {
          if (v != null && v !== "" && v !== String(value ?? "")) onSave(fix(+v));
          setV(null);
        }}
      />
      <small>{unit}</small>
      <button type="button" className="btn btn-secondary btn-icon" aria-label={T("{n} artır", { n: T(label) })} onClick={() => onSave(fix((value ?? 0) + step))} data-press>
        +
      </button>
    </div>
  );
}

function Slide({ q, value, unit, sub, min, max, step, onChange, onEnd }) {
  const T = useT();
  return (
    <>
      <p className="pka-q">{T(q)}</p>
      <div className="pka-big">
        <b className="num">{`${value} ${unit}`}</b>
        {sub && <span>{sub}</span>}
      </div>
      <input className="pka-range" type="range" min={min} max={max} step={step} value={value} aria-label={T(q)} onChange={(e) => onChange(+e.target.value)} onPointerUp={onEnd} onKeyUp={onEnd} />
    </>
  );
}

// d: { type, bot, wind: { deg, kn }, line, orsa, reach, gate, spd? } · step: adım sırası · set(d, step) · bot: hakem botu adımının
// içeriği · showKn: şiddet sorulsun · tail: son adım (şamandıralar, sil) · onFit: harita sığsın · onDone: Bitti
export function KurAkis({ d, step, set, bot, at, wxDir, showKn, tail, onFit, onDone, onClose }) {
  const T = useT();
  const [dial, setDial] = useState(false);
  const steps = akisSteps(d.type, !!tail);
  const s = steps[Math.min(step, steps.length - 1)];
  const last = step >= steps.length - 1;
  const go = (n) => {
    const i = Math.max(0, Math.min(steps.length - 1, step + n));
    set(d, i);
    if (steps[i] === "wind" && !d.wind) setDial(true);
    if (i > 1 && onFit) setTimeout(onFit, 60);
  };
  const ok = s === "bot" ? !!d.bot : s === "wind" ? !!d.wind : true;
  const orsa = orsaOf(d);
  return (
    <div className="pka">
      <div className="pka-dots" aria-hidden="true">
        {steps.map((x, i) => (
          <i key={x} data-on={i === step ? "1" : i < step ? "0" : undefined} />
        ))}
      </div>
      {onClose && (
        <button type="button" className="btn btn-round btn-sm pka-x" aria-label={T("Kapat")} onClick={onClose} data-press>
          ✕
        </button>
      )}

      {s === "tip" && (
        <>
          <p className="pka-q">{T("Hangi parkur?")}</p>
          <div className="pka-pre">
            {PK_TYPES.slice(0, 3).map(([id]) => (
              <Button key={id} variant="secondary" aria-pressed={d.type === id} onClick={() => set({ ...d, type: id }, step)}>
                {T(kurTypeName(id))}
              </Button>
            ))}
          </div>
        </>
      )}
      {s === "bot" && (
        <>
          <p className="pka-q">{T("Hakem botu nerede?")}</p>
          {bot}
        </>
      )}
      {s === "wind" && (
        <>
          <p className="pka-q">{T("Rüzgâr nereden esiyor?")}</p>
          <button type="button" className="pka-wind" onClick={() => setDial(true)} data-press>
            <MiniDial deg={d.wind?.deg ?? null} />
            <b className="num">{d.wind ? `${d.wind.deg}° ${T(windShort(d.wind.deg))}` : T("Pusulayı aç")}</b>
          </button>
          {showKn && <Step label="Şiddet" value={d.wind?.kn ?? null} unit="kn" step={1} min={0} max={60} onSave={(n) => set({ ...d, wind: { deg: d.wind?.deg ?? 0, kn: n }, orsa: null, reach: null }, step)} />}
        </>
      )}
      {s === "line" && <Slide q="Start hattı ne kadar?" value={d.line} unit="m" min={60} max={250} step={10} onChange={(v) => set({ ...d, line: v }, step)} onEnd={onFit} />}
      {s === "orsa" && (
        <Slide
          q="Orsa ne kadar?"
          value={orsa}
          unit="m"
          sub={`${mil(orsa)} ${T("mil")}${d.spd ? ` · ${etaText(Math.round(orsa / (d.spd * KN_MS)))}` : ""}`}
          min={200}
          max={2000}
          step={50}
          onChange={(v) => set({ ...d, orsa: v, reach: null }, step)}
          onEnd={onFit}
        />
      )}
      {s === "orsa" && !d.orsa && showKn && <p className="pka-sub">{T("Rüzgâra göre önerilen")} · {orsaFor(d.wind?.kn)} m</p>}
      {s === "reach" && <Slide q="2 numara ne kadar uzakta?" value={reachOf(d)} unit="m" sub={T("1'den")} min={100} max={1500} step={20} onChange={(v) => set({ ...d, reach: v }, step)} onEnd={onFit} />}
      {s === "gate" && <Slide q="Alt kapı ne kadar geniş?" value={gateOf(d)} unit="m" min={20} max={80} step={5} onChange={(v) => set({ ...d, gate: v }, step)} onEnd={onFit} />}

      {s === "son" && tail}

      <div className="pka-nav">
        <Button variant="secondary" disabled={!step} onClick={() => go(-1)}>
          Geri
        </Button>
        <Button disabled={!ok} onClick={() => (last ? onDone() : go(1))}>
          {last ? T(tail ? "Bitti" : "Kur") : T("Devam")}
        </Button>
      </div>
      <WindDial open={dial} start={d.wind?.deg ?? wxDir ?? null} at={at || d.bot} onClose={() => setDial(false)} onSave={(w) => set({ ...d, wind: { deg: w, kn: d.wind?.kn ?? null } }, step)} />
    </div>
  );
}

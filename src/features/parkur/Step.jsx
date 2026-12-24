"use client";

import { useState } from "react";
import { useT } from "@/features/i18n/LangProvider";
import "./kurAkis.css";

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

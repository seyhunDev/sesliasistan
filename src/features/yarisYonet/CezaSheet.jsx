"use client";

import { Sheet } from "@/components/ui/Sheet";
import { PEN_CODES, PEN_NAME } from "@/lib/raceRounds";

// Tek sporcunun ceza penceresi (Seyhun 2026-12-08 "karmakarışık"; örnek LEvNfdnqCndaktbx2MS7qM "Yap"): üstte numara ve ad,
// büyük kareler (Sarı bayrak + ceza kodları); koda dokun = verildi, pencere kapanır; seçili kod kırmızı; "Cezayı kaldır" siler.
// Sporcu uygulamada olmasa da yarışa yazılır (rounds[start].pen / .sb); uygulamadaysa sarı bayrak ekranına da gider.
export function CezaSheet({ open, onClose, sail, name, sub, code, sb, onCode, onSb }) {
  const pick = (c) => (onCode(c === code ? "" : c), onClose());
  return (
    <Sheet open={open} onClose={onClose} title={`Ceza · ${sail || ""}`}>
      <div className="cz">
        <p className="cz-who">
          <b className="num">{sail}</b>
          <span>{name || "—"}</span>
        </p>
        {sub ? <p className="cz-sub">{sub}</p> : null}
        <div className="cz-gr">
          <button type="button" className="cz-sb" aria-pressed={!!sb} onClick={() => (onSb(!sb), onClose())} data-press>
            {sb ? "Sarı bayrağı kaldır" : "Sarı bayrak"}
          </button>
          {PEN_CODES.map((c) => (
            <button key={c} type="button" aria-pressed={code === c} onClick={() => pick(c)} data-press>
              {c}
              <small>{PEN_NAME[c]}</small>
            </button>
          ))}
        </div>
        {code ? (
          <button type="button" className="cz-rm" onClick={() => (onCode(""), onClose())} data-press>
            Cezayı kaldır
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}

"use client";

import { Sheet } from "@/components/ui/Sheet";
import { PEN_CODES, PEN_NAME } from "@/lib/raceRounds";

// Tek sporcunun ceza penceresi (Seyhun 2026-12-08 "karmakarışık"; örnek LEvNfdnqCndaktbx2MS7qM "Yap"): üstte numara ve ad,
// büyük kareler (Sarı bayrak + ceza kodları); koda dokun = verildi, pencere kapanır; seçili kod kırmızı; "Cezayı kaldır" siler.
// Sporcu uygulamada olmasa da yarışa yazılır (rounds[start].pen / .sb); uygulamadaysa sarı bayrak ekranına da gider.
// Sarı bayrak her dokunuşta yeni sarı ekler (kaçıncı olduğu yazılır), "Geri al" son sarıyı siler; ceza koda dokununca onayla verilir,
// seçili koda yeniden dokunmak kaldırmaz (Seyhun 2026-12-08). Onaylar YarisKontrol'de.
export function CezaSheet({ open, onClose, sail, name, sub, code, sbN = 0, onCode, onSbAdd, onSbUndo }) {
  const pick = (c) => (onClose(), onCode(c));
  return (
    <Sheet open={open} onClose={onClose} title={`Ceza · ${sail || ""}`}>
      <div className="cz">
        <p className="cz-who">
          <b className="num">{sail}</b>
          <span>{name || "—"}</span>
        </p>
        {sub ? <p className="cz-sub">{sub}</p> : null}
        <div className="cz-gr">
          <button type="button" className="cz-sb" onClick={() => (onClose(), onSbAdd())} data-press>
            Sarı bayrak
            <small>{sbN ? `${sbN} sarı var · dokun: ${sbN + 1}. sarı` : "1. sarı"}</small>
          </button>
          {sbN ? (
            <button type="button" className="cz-sbu" onClick={() => (onClose(), onSbUndo())} data-press>
              Son sarıyı geri al
            </button>
          ) : null}
          {PEN_CODES.map((c) => (
            <button key={c} type="button" aria-pressed={code === c} onClick={() => pick(c)} data-press>
              {c}
              <small>{PEN_NAME[c]}</small>
            </button>
          ))}
        </div>
        {code ? (
          <button type="button" className="cz-rm" onClick={() => (onClose(), onCode(""))} data-press>
            Cezayı kaldır
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}

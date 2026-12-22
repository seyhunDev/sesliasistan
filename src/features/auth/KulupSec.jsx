"use client";

import { useState } from "react";
import { ClubPick } from "@/features/clubs/ClubPick";
import { hazirKulup, kulupYazi } from "@/lib/kulupListe";
import { useT } from "@/features/i18n/LangProvider";

// Girişsiz formlarda kulüp satırı (Seyhun 2026-12-07): "Velora'ya katıl" başvurusu ve açık kayıttaki "Hesap oluştur" aynı satırı
// ve aynı ClubPick'i (kâğıt görünüm, kodda hazır liste) kullanır. value: null = seçilmedi, "" = Kulüpsüz, yoksa liste kimliği.
export function KulupSec({ value, onChange }) {
  const [ac, setAc] = useState(false);
  const t = useT();
  return (
    <div>
      <span className="text-[0.8125rem] text-mut">{t("Kulüp")}</span>
      <button type="button" id="kulup-sec" onClick={() => setAc(true)} className="kg-box mt-1.5 flex w-full items-center gap-2 px-3.5 text-left text-[1rem]">
        <span className={`min-w-0 flex-1 truncate ${value === null ? "text-mut" : ""}`}>{value === null ? t("Listeden seç") : kulupYazi(hazirKulup(value))}</span>
        <span aria-hidden="true" className="shrink-0 text-[1.25rem] text-mut">›</span>
      </button>
      {ac && (
        <ClubPick
          kagit
          yerel
          current={value || ""}
          onClose={() => setAc(false)}
          onPick={(id) => {
            onChange(id);
            setAc(false);
          }}
        />
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Btn, Row } from "@/features/settings/ui";
import { useT } from "@/features/i18n/LangProvider";
import { t as tr } from "@/lib/i18n";

// Tanıtım linki (Seyhun 2026-11-29 "sürekli aramak zorunda kalmayayım"): yalnız Velora ana hesabında.
// Kısa tanıtım (public/tanitim/kisa) herkese açık, girişsiz; Kopyala panoya alır, Paylaş telefonun paylaş menüsünü açar.
export const TANITIM_URL = "https://sesliasistan.netlify.app/tanitim/kisa";

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand("copy");
      t.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function TanitimLinkRow() {
  const T = useT();
  const [done, setDone] = useState(null);
  const copy = async () => {
    setDone((await copyText(TANITIM_URL)) ? "Kopyalandı" : "Kopyalanamadı");
    setTimeout(() => setDone(null), 2000);
  };
  // Paylaş menüsü olmayan tarayıcıda (masaüstü) kopyalar
  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: "Arvoyo", url: TANITIM_URL });
    } catch {}
  };
  return (
    <Row
      title="Tanıtım linki"
      right={
        <span className="flex shrink-0 gap-1.5">
          <Btn small kind="line" onClick={copy}>{T(done || "Kopyala")}</Btn>
          <Btn small onClick={share}>{tr("Paylaş")}</Btn>
        </span>
      }
    />
  );
}

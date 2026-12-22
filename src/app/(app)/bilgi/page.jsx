"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BilgiKenar, BilgiScreen } from "@/features/bilgi/BilgiScreen";

// Sporcu bilgi ekranı: tek ekran, dokunulmaz (Seyhun 2026-11-15). ?yaris=<id>: takipteki yarışın ekranı, yalnız izleme
// (pusula + Yarış Yönet'in sayacı; Seyhun 2026-12-08, canlı yayın ekranı yerine)
function Ekran() {
  const yaris = (useSearchParams().get("yaris") || "").replace(/[^\w-]/g, "").slice(0, 80);
  return <BilgiScreen key={yaris} yaris={yaris} />;
}
export default function BilgiPage() {
  return (
    <>
      <BilgiKenar />
      <Suspense>
        <Ekran />
      </Suspense>
    </>
  );
}

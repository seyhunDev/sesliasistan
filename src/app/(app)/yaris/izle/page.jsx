"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { YarisIzle } from "@/features/yarisYonet/YarisIzle";

// Takipteki yarış: antrenör ve kulüp ekranı (yalnız izleme + kendi sporcularıyla konuşma; Seyhun 2026-12-08)
function Izle() {
  const r = (useSearchParams().get("r") || "").replace(/[^\w-]/g, "").slice(0, 80);
  return <YarisIzle key={r} raceId={r} />;
}
export default function YarisIzlePage() {
  return (
    <Suspense>
      <Izle />
    </Suspense>
  );
}

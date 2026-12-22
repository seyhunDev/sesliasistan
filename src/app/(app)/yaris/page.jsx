"use client";

import { Suspense } from "react";
import { YarisYonet } from "@/features/yarisYonet/YarisYonet";

// Yarış Yönet (Seyhun 2026-12-07 üç model, örnek ShUFw9XykoA57ATaJ4VbUi): antrenman Yönet'inden ayrı; ?r=yarış
export default function YarisPage() {
  return (
    <Suspense>
      <YarisYonet />
    </Suspense>
  );
}

"use client";

import { SheetTone } from "@/components/ui/Sheet";
import { ParkurKur } from "@/features/parkur/ParkurKur";

// Parkur kur (Seyhun 2026-12-22): ayrı sayfa; hakem botu + rüzgâr, şamandıralar koordinatlarına gider. Koyu pencereler (SheetTone)
export default function ParkurPage() {
  return (
    <SheetTone.Provider value="sahne">
      <ParkurKur />
    </SheetTone.Provider>
  );
}

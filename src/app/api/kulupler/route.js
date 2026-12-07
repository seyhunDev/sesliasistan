import { NextResponse } from "next/server";
import { HAZIR_KULUPLER } from "@/lib/kulupListe";

// Girişsiz kulüp listesi (Seyhun 2026-12-07): tanıtımdaki "Velora'ya katıl" formu kulübü uygulamadaki aynı listeden seçer.
// Yalnız herkese açık bilgiler: [id, ad, il, ilçe]. Liste kodda (lib/kulupListe.js), veritabanı okunmaz.
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(
    HAZIR_KULUPLER.map((c) => [c.id, c.name, c.city || "", c.district || ""]),
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}

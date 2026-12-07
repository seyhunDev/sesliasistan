import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { VELORA_ADMIN } from "@/lib/sharedRace";

export const runtime = "nodejs";

// TYF sporcu listesi (lib/tyfListe.js, lib/server/tyfSunucu.js; Admin › TYF listesi). Yalnız Velora ana hesabı. POST { op }:
//  "durum" → { at, n, kulup }   "eski" → { kayit: { sicil: {...} } } (fark tarayıcıda hesaplanır)
//  "uygula" { liste: [{ tur, sicil, yeni? }] } (en çok 600) → { n, kulube }
const bad = (error, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  if (String(au.email || "").toLowerCase() !== VELORA_ADMIN) return bad("Yalnız Velora ana hesabı.", 403);
  const { adminReady, adminDb } = await import("@/lib/server/admin");
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const db = adminDb();
  const T = await import("@/lib/server/tyfSunucu");
  const body = await request.json().catch(() => ({}));
  if (body.op === "durum") return NextResponse.json(await T.tyfDurum(db));
  if (body.op === "eski") return NextResponse.json({ kayit: await T.tyfOku(db) });
  if (body.op === "uygula") {
    const liste = Array.isArray(body.liste) ? body.liste.slice(0, 600) : [];
    if (!liste.length) return bad("Onaylanacak değişiklik yok.");
    return NextResponse.json(await T.tyfUygula(db, liste));
  }
  return bad("Bilinmeyen işlem.");
}

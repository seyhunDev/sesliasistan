import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { ownsAthletes } from "@/lib/server/athleteAccess";

export const runtime = "nodejs";

// POST { race }: yarışın kayıt listesi kaydedilince (roundsStore saveEntries/dropEntries) listedeki adları kulübün sporcularıyla eşler
// (lib/server/yarisBag.js) → { n }. Yalnız ana hesap, kendi alanında (orgs/{uid}).
export async function POST(request) {
  const au = await requireUser(request, { free: true });
  if (!au.ok) return unauthorized(au);
  if (!(await ownsAthletes(au))) return NextResponse.json({ error: "Ana hesap gerekir." }, { status: 403 });
  const { adminReady, adminDb } = await import("@/lib/server/admin");
  if (!adminReady()) return NextResponse.json({ n: 0 });
  const body = await request.json().catch(() => ({}));
  const race = String(body.race || "").replace(/[^\w-]/g, "").slice(0, 80);
  const { yarisBagla } = await import("@/lib/server/yarisBag");
  const n = await yarisBagla(adminDb(), au.uid, race).catch(() => null);
  return NextResponse.json({ n });
}

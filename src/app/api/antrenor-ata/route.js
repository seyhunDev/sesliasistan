import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { limitOf } from "@/lib/paket";

export const runtime = "nodejs";

// Antrenöre sporcu ver (kulüp sistemi, Seyhun 2026-12-07; Sporcular › Antrenörler). Ana hesap (kulüp) kendi alanında çağırır.
// POST { coach: antrenörün uid'si, ids: [sporcu kimliği] } → antrenörün sporcuları tam olarak bu liste olur (antrenorlar alanı).
// Paket kulübe bağlı (lib/server/paketSay.js): kulüp hesabında antrenöre verilen sporcu sayısı paket sınırını geçemez → 402.
// antrenorlar alanını istemci yazamaz (firestore.rules); antrenör başına ayrı paket yok.
const bad = (error, status = 400, extra = {}) => NextResponse.json({ error, ...extra }, { status });

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  const { adminReady, adminDb } = await import("@/lib/server/admin");
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const db = adminDb();
  const u = (await db.collection("users").doc(au.uid).get()).data() || {};
  if ((u.role || "owner") !== "owner") return bad("Yalnız kulüp hesabı.", 403);
  const org = u.orgId || au.uid;
  if (org !== au.uid) return bad("Yalnız kulüp hesabı.", 403);
  const body = await request.json().catch(() => ({}));
  const coach = String(body.coach || "");
  const c = coach && (await db.collection("users").doc(coach).get()).data();
  if (!c || c.role !== "staff" || c.orgId !== org || (c.kind && c.kind !== "staff")) return bad("Antrenör bulunamadı.", 404);
  const ids = new Set((Array.isArray(body.ids) ? body.ids : []).map(String).slice(0, 1500));
  const snap = await db.collection("orgs").doc(org).collection("athletes").select("antrenorlar").get();
  const ops = [];
  let atanan = 0;
  for (const d of snap.docs) {
    const eski = (d.get("antrenorlar") || []).filter((x) => typeof x === "string");
    const vardi = eski.includes(coach);
    const olsun = ids.has(d.id);
    const yeni = olsun ? (vardi ? eski : [...eski, coach]) : eski.filter((x) => x !== coach);
    if (yeni.length) atanan++;
    if (vardi !== olsun) ops.push([d.ref, yeni]);
  }
  const admin = String(au.email || "").toLowerCase() === VELORA_ADMIN;
  const limit = u.kulupHesap ? limitOf(u.paket, { admin }) : Infinity;
  const onceki = snap.docs.filter((d) => (d.get("antrenorlar") || []).length).length;
  if (atanan > limit && atanan > onceki) return bad(`${limit} sporcu hakkın doldu.`, 402, { full: true, count: onceki, limit });
  for (let i = 0; i < ops.length; i += 400) {
    const b = db.batch();
    for (const [ref, yeni] of ops.slice(i, i + 400)) b.update(ref, { antrenorlar: yeni });
    await b.commit();
  }
  return NextResponse.json({ n: ops.length, count: atanan, limit: limit === Infinity ? null : limit });
}

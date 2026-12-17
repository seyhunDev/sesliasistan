import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { hazirKulup } from "@/lib/kulupListe";

export const runtime = "nodejs";

// Başvurudan hesap açma (Seyhun 2026-12-07): Admin › Başvurular › "Hesabı aç". Yalnız Velora ana hesabı.
// Kulüp sistemi (2026-12-07, lib/server/kulupHesap.js): yalnız kulüp başvurusuna hesap açılır; antrenör, sporcu ve veli hesabını
// kulüp açar. Kullanıcı adı kulübün kısa adı, şifre üretilir ve şimdilik Admin'de görünür (başvuru kaydında hesap.sifre).
const bad = (error, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  if (String(au.email || "").toLowerCase() !== VELORA_ADMIN) return bad("Yalnız Velora ana hesabı.", 403);
  const { adminReady, adminDb, adminAuth } = await import("@/lib/server/admin");
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!/^[\w-]{4,40}$/.test(id)) return bad("Başvuru yok.");
  const db = adminDb();
  const me = (await db.collection("users").doc(au.uid).get()).data() || {};
  const adminOrg = me.orgId || au.uid;
  const ref = db.collection("orgs").doc(adminOrg).collection("basvurular").doc(id);
  const b = (await ref.get()).data();
  if (!b) return bad("Başvuru bulunamadı.", 404);
  if (b.hesap?.uid) return NextResponse.json({ hesap: b.hesap });
  if (b.rol !== "Kulüp") return bad("Antrenör, sporcu ve veli hesabını kulübü açar.");
  const kulup = b.kulupId ? hazirKulup(b.kulupId) : null;
  if (!kulup) return bad("Başvuruda kulüp listeden seçilmemiş.");
  const { kulupHesapAc } = await import("@/lib/server/kulupHesap");
  const r = await kulupHesapAc(db, adminAuth(), {
    adminOrg,
    club: { id: b.kulupId, name: kulup.name },
    extra: { basvuru: id, yetkili: String(b.ad || "").slice(0, 80), yetkiliMail: String(b.mail || "").slice(0, 120), yetkiliTel: String(b.tel || "").slice(0, 20), ...(b.dil === "en" || b.dil === "tr" ? { lang: b.dil } : {}) },
  });
  if (r.error) return bad(r.error, r.status);
  const hesap = { uid: r.hesap.uid, kullanici: r.hesap.kullanici, sifre: r.hesap.sifre, at: r.hesap.at };
  await ref.update({ hesap, durum: "acildi" });
  return NextResponse.json({ hesap });
}

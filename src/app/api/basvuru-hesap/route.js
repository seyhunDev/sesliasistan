import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { hazirKulup } from "@/lib/kulupListe";

export const runtime = "nodejs";

// Başvurudan hesap açma (Seyhun 2026-12-07): Admin › Başvurular › "Hesabı aç". Yalnız Velora ana hesabı. Antrenör ve kulüp
// başvurusuna kendi alanı olan ana hesap (role owner, orgId = uid) açılır; kullanıcı adı başvurudaki e-posta, şifre burada üretilir.
// Kulüp başvuruda listeden seçildiyse profile yazılır. E-posta Seyhun'un onayıyla doğrulanmış sayılır (DogrulaGate çıkmaz).
// Şifre ŞİMDİLİK başvuru kaydında durur (hesap.sifre; yalnız ana hesap okur) ve Admin'de görünür: Seyhun "şimdilik şifre de
// gözüksün, sonra gizleyeceğiz". Kişi girince "Şifremi unuttum" ile kendi şifresini koyabilir.
const bad = (error, status = 400) => NextResponse.json({ error }, { status });
const HARF = "abcdefghjkmnpqrstuvwxyz";
const sifreUret = () => {
  const h = (n) => Array.from({ length: n }, () => HARF[randomInt(HARF.length)]).join("");
  return `${h(1).toUpperCase()}${h(4)}-${String(randomInt(1000, 10000))}`;
};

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
  const ref = db.collection("orgs").doc(me.orgId || au.uid).collection("basvurular").doc(id);
  const b = (await ref.get()).data();
  if (!b) return bad("Başvuru bulunamadı.", 404);
  if (b.hesap?.uid) return NextResponse.json({ hesap: b.hesap });
  if (!["Antrenör", "Kulüp"].includes(b.rol)) return bad("Sporcu ve veli hesabını antrenörü açar.");
  const email = String(b.mail || "").trim().toLowerCase();
  if (!email) return bad("Başvuruda e-posta yok.");
  const sifre = sifreUret();
  let user;
  try {
    user = await adminAuth().createUser({ email, password: sifre, displayName: b.ad || "", emailVerified: true });
  } catch (e) {
    if (e?.code === "auth/email-already-exists") return bad("Bu e-postayla zaten bir hesap var.", 409);
    return bad("Hesap açılamadı.", 500);
  }
  const kulup = b.kulupId ? hazirKulup(b.kulupId) : null;
  await db
    .collection("users")
    .doc(user.uid)
    .set({
      name: b.ad || "",
      email,
      role: "owner",
      orgId: user.uid,
      sport: "sailing",
      ...(b.kulupId !== undefined ? { clubId: kulup ? b.kulupId : "", clubAsked: true } : {}),
      createdAt: new Date().toISOString(),
      basvuru: id,
    });
  const hesap = { uid: user.uid, kullanici: email, sifre, at: new Date().toISOString() };
  await ref.update({ hesap, durum: "acildi" });
  return NextResponse.json({ hesap });
}

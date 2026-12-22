import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";

export const runtime = "nodejs";

// Kulübün antrenörü (Seyhun 2026-12-08, örnek QDduGESr1FTnLsXZxkHt93 "Yap"): kulüp hesabı (ana hesap, kendi alanı) antrenörünün giriş
// bilgisini görür, yeni şifre verir, adını/telefonunu düzenler, arşivler ve siler. POST { op, uid, … }:
//  "giris" → { login, sifre } (sifre "" = kayıtlı değil: Firebase şifreyi geri çevrilemez saklar; yalnız bu kulübün açtığı/yenilediği
//           şifre antrenorGiris/{uid} belgesinde durur; belge yalnız sunucudan okunur, firestore.rules'ta eşleşme yok = kapalı)
//  "sifre" → { login, sifre } yeni şifre üretilir, girişe ve antrenorGiris'e yazılır
//  "duzenle" { name, phone } → { ok }
//  "arsiv" { on } → { ok } arşivde: giriş kapalı (Auth disabled), sporcuları kalır; on false = geri al
//  "sil" → { ok } kulüpten kalkar (kişi "left", silindi), sporcuları elinden alınır, giriş kapanır; veri silinmez, Admin görür
// Şifreler Seyhun'un kararıyla (2026-12-07, kulüp hesapları) kulübe görünür; başka hiçbir yerde saklanmaz.
const bad = (error, status = 400) => NextResponse.json({ error }, { status });
const cleanName = (s) => String(s || "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 40);

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  const { adminReady, adminDb, adminAuth } = await import("@/lib/server/admin");
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const db = adminDb();
  const me = (await db.collection("users").doc(au.uid).get()).data() || {};
  if ((me.role || "owner") !== "owner" || (me.orgId && me.orgId !== au.uid)) return bad("Yalnız kulüp hesabı.", 403);
  const org = au.uid;
  const body = await request.json().catch(() => ({}));
  const uid = String(body.uid || "").replace(/[^\w-]/g, "").slice(0, 64);
  const op = String(body.op || "");
  const mref = db.collection("orgs").doc(org).collection("members").doc(uid);
  const m = uid ? (await mref.get()).data() : null;
  if (!m || (m.kind && m.kind !== "staff")) return bad("Antrenör bulunamadı.", 404);
  const gref = db.collection("antrenorGiris").doc(uid);
  const login = m.loginName || String(m.email || "").replace(/@.*$/, "");
  const now = new Date().toISOString();

  if (op === "giris") {
    const g = (await gref.get()).data();
    return NextResponse.json({ login, sifre: g?.org === org ? g.sifre || "" : "" });
  }
  if (m.silindi) return bad("Bu antrenör silinmiş.", 410);
  if (op === "sifre") {
    const { sifreUret } = await import("@/lib/server/kulupHesap");
    const sifre = sifreUret();
    try {
      await adminAuth().updateUser(uid, { password: sifre });
    } catch {
      return bad("Şifre değiştirilemedi.", 500);
    }
    await gref.set({ org, login, sifre, at: now });
    return NextResponse.json({ login, sifre });
  }
  if (op === "duzenle") {
    const name = cleanName(body.name);
    const phone = String(body.phone || "").replace(/[^\d+ ]/g, "").trim().slice(0, 20);
    if (!name) return bad("Ad gerekli.");
    await adminAuth().updateUser(uid, { displayName: name }).catch(() => {});
    const b = db.batch();
    b.set(mref, { name, phone, updatedAt: now }, { merge: true });
    b.set(db.collection("users").doc(uid), { name }, { merge: true });
    b.set(db.collection("orgs").doc(org).collection("directory").doc(uid), { name }, { merge: true });
    await b.commit();
    return NextResponse.json({ ok: true });
  }
  if (op === "arsiv") {
    const on = body.on !== false;
    await adminAuth().updateUser(uid, { disabled: on }).catch(() => {});
    await mref.set({ status: on ? "archived" : "active", arsivAt: on ? now : null, updatedAt: now }, { merge: true });
    return NextResponse.json({ ok: true });
  }
  if (op === "sil") {
    const { FieldValue } = await import("firebase-admin/firestore");
    await adminAuth().updateUser(uid, { disabled: true }).catch(() => {});
    const ath = await db.collection("orgs").doc(org).collection("athletes").where("antrenorlar", "array-contains", uid).get();
    const b = db.batch();
    for (const d of ath.docs) b.update(d.ref, { antrenorlar: FieldValue.arrayRemove(uid) });
    b.set(mref, { status: "left", silindi: true, leftAt: now, updatedAt: now }, { merge: true });
    b.set(db.collection("users").doc(uid), { silindi: true }, { merge: true });
    b.set(db.collection("orgs").doc(org).collection("directory").doc(uid), { left: true }, { merge: true });
    b.delete(gref);
    await b.commit();
    return NextResponse.json({ ok: true });
  }
  return bad("Bilinmeyen işlem.");
}

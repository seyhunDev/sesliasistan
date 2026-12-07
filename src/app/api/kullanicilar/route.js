import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { shownLogin } from "@/lib/kinds";

export const runtime = "nodejs";

// Admin › Kullanıcılar (Seyhun 2026-12-07 kulüp sistemi: "kullanıcıları temizlemek için benim adminde ayar olsun"). Yalnız Velora ana hesabı.
// POST { op: "liste" } → { list: [{ uid, name, login, kulup (kulüp hesabıysa kulüp kimliği), clubId, at, sporcu, antrenor }] }
// POST { op: "sil", uid } → hesabı, çalışan/antrenör hesaplarını ve bütün alanını (orgs/{uid}, sporcular dahil) kalıcı siler.
// Velora ana hesabı ve onun alanı asla silinmez. Velora Food (kurye, restoran) ve çalışan hesapları listede yok.
const bad = (error, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  if (String(au.email || "").toLowerCase() !== VELORA_ADMIN) return bad("Yalnız Velora ana hesabı.", 403);
  const { adminReady, adminDb, adminAuth } = await import("@/lib/server/admin");
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const db = adminDb();
  const body = await request.json().catch(() => ({}));
  const me = (await db.collection("users").doc(au.uid).get()).data() || {};
  const adminOrg = me.orgId || au.uid;
  const korunan = (uid) => uid === au.uid || uid === adminOrg;

  if (body.op === "liste") {
    const snap = await db.collection("users").limit(1000).get();
    const owners = snap.docs.filter((d) => (d.data()?.role || "owner") === "owner" && !korunan(d.id));
    const say = async (q) => (await q.count().get().catch(() => null))?.data()?.count ?? 0;
    const list = await Promise.all(
      owners.map(async (d) => {
        const x = d.data() || {};
        return {
          uid: d.id,
          name: x.name || "",
          login: shownLogin(x.email || ""),
          kulup: typeof x.kulupHesap === "string" ? x.kulupHesap : "",
          clubId: typeof x.clubId === "string" ? x.clubId : "",
          at: x.createdAt || "",
          sporcu: await say(db.collection("orgs").doc(d.id).collection("athletes")),
          antrenor: await say(db.collection("users").where("orgId", "==", d.id).where("role", "==", "staff")),
        };
      }),
    );
    list.sort((a, b) => Number(!!b.kulup) - Number(!!a.kulup) || String(b.at).localeCompare(String(a.at)));
    return NextResponse.json({ list });
  }

  if (body.op === "sil") {
    const uid = String(body.uid || "");
    if (!/^[\w-]{6,64}$/.test(uid)) return bad("Kullanıcı yok.");
    if (korunan(uid)) return bad("Bu hesap silinemez.", 403);
    const ref = db.collection("users").doc(uid);
    const x = (await ref.get()).data();
    if (!x) return bad("Kullanıcı bulunamadı.", 404);
    if ((x.role || "owner") !== "owner") return bad("Yalnız ana hesaplar buradan silinir.", 403);
    const authSil = (id) => adminAuth().deleteUser(id).catch((e) => (e?.code === "auth/user-not-found" ? null : Promise.reject(e)));
    const staff = await db.collection("users").where("orgId", "==", uid).get();
    for (const s of staff.docs) {
      if (s.id === uid) continue;
      await authSil(s.id);
      await db.recursiveDelete(db.collection("orgs").doc(`k-${s.id}`)).catch(() => {});
      await s.ref.delete();
    }
    await db.recursiveDelete(db.collection("orgs").doc(uid));
    if (typeof x.kulupHesap === "string" && x.kulupHesap) await db.collection("orgs").doc(adminOrg).collection("kulupHesap").doc(x.kulupHesap).delete().catch(() => {});
    await authSil(uid);
    await ref.delete();
    return NextResponse.json({ ok: true, antrenor: staff.size });
  }
  return bad("Bilinmeyen işlem.");
}

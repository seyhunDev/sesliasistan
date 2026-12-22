import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { VELORA_ADMIN } from "@/lib/sharedRace";

export const runtime = "nodejs";

// Kulüp hesapları (lib/server/kulupHesap.js; Admin › Kulüpler). Yalnız Velora ana hesabı. POST { op }:
//  "liste" → { hesaplar: { [kulüp]: { uid, kullanici, sifre, at, sporcu, antrenor, tyf (TYF listesindeki etkin sporcu) } } }
//  "ac" { clubId, kullanici? } → { hesap }
//  "antrenorler" { clubId } → { rows: [{ ad, login, durum (aktif|arsiv|ayrildi|silindi), at, sporcu }] }
//  "sporcular" { clubId } → { hesap, rows: [{ ad, yil, sinif, lisans, arsiv }] } (Admin'de kulübe dokununca)
//  "anadan" { clubId } → { yeni, birlesen } ana hesabın sporcu listesini kendi kulübünün hesabına kopyalar (kulupHesap.anadanAktar)
//  "aktar" { clubId } → { n } TYF listesindeki ve havuzdaki sporcuları kulübün listesine işler (var olanı günceller)
const bad = (error, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  if (String(au.email || "").toLowerCase() !== VELORA_ADMIN) return bad("Yalnız Velora ana hesabı.", 403);
  const { adminReady, adminDb, adminAuth } = await import("@/lib/server/admin");
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const body = await request.json().catch(() => ({}));
  const db = adminDb();
  const me = (await db.collection("users").doc(au.uid).get()).data() || {};
  const adminOrg = me.orgId || au.uid;
  const K = await import("@/lib/server/kulupHesap");
  const op = String(body.op || "");
  const clubId = String(body.clubId || "").replace(/[^a-z0-9-]/g, "").slice(0, 60);

  if (op === "liste") {
    const snap = await db.collection("orgs").doc(adminOrg).collection("kulupHesap").get();
    const { tyfOku } = await import("@/lib/server/tyfSunucu");
    const tyfSay = {};
    for (const x of Object.values(await tyfOku(db).catch(() => ({})))) if (x.clubId && x.durum !== "cikti") tyfSay[x.clubId] = (tyfSay[x.clubId] || 0) + 1;
    const hesaplar = {};
    await Promise.all(
      snap.docs.map(async (d) => {
        const h = d.data() || {};
        // Bir kez: yarış listelerinden girmiş sporcular silinir (kulupHesap.havuzTemizle, 2026-12-07)
        if (h.uid && !h.havuzTemiz) {
          const n = await K.havuzTemizle(db, h.uid).catch(() => null);
          if (n != null) await d.ref.set({ havuzTemiz: n }, { merge: true }).catch(() => {});
        }
        const say = async (q) => (await q.count().get().catch(() => null))?.data()?.count ?? null;
        const sporcu = h.uid ? await say(db.collection("orgs").doc(h.uid).collection("athletes")) : null;
        const antrenor = h.uid ? await say(db.collection("users").where("orgId", "==", h.uid).where("role", "==", "staff")) : null;
        hesaplar[d.id] = { ...h, sporcu, antrenor, tyf: tyfSay[d.id] || 0 };
      }),
    );
    return NextResponse.json({ hesaplar });
  }
  if (!clubId) return bad("Kulüp yok.");
  if (op === "ac") {
    const { clubsAll } = await import("@/lib/server/havuzSunucu");
    const club = (await clubsAll(db)).find((c) => c.id === clubId);
    if (!club) return bad("Kulüp listede yok.", 404);
    const r = await K.kulupHesapAc(db, adminAuth(), { adminOrg, club, kullanici: body.kullanici });
    return r.error ? bad(r.error, r.status) : NextResponse.json({ hesap: r.hesap });
  }
  if (op === "aktar") {
    const uid = await K.kulupUid(db, clubId);
    if (!uid) return bad("Bu kulübün hesabı yok.", 404);
    const { tyfdenAktar } = await import("@/lib/server/tyfSunucu");
    await K.havuzTemizle(db, uid).catch(() => 0);
    return NextResponse.json({ n: await tyfdenAktar(db, uid, clubId) });
  }
  if (op === "antrenorler") {
    // Kulübün antrenörleri, arşivdekiler ve silinenler dahil (Seyhun 2026-12-08 "ben admin tarafından silinmiş, arşivlenmiş diye göreyim")
    const uid = await K.kulupUid(db, clubId);
    if (!uid) return NextResponse.json({ rows: [] });
    const [mem, ath] = await Promise.all([
      db.collection("orgs").doc(uid).collection("members").where("kind", "==", "staff").get(),
      db.collection("orgs").doc(uid).collection("athletes").select("antrenorlar").get(),
    ]);
    const say = {};
    for (const d of ath.docs) for (const c of d.get("antrenorlar") || []) say[c] = (say[c] || 0) + 1;
    const rows = mem.docs.map((d) => {
      const x = d.data() || {};
      return { ad: x.name || "", login: x.loginName || "", durum: x.silindi ? "silindi" : x.status === "archived" ? "arsiv" : x.status === "left" ? "ayrildi" : "aktif", at: (x.silindi ? x.leftAt : x.arsivAt) || "", sporcu: say[d.id] || 0 };
    });
    const sira = { aktif: 0, arsiv: 1, ayrildi: 2, silindi: 3 };
    return NextResponse.json({ rows: rows.sort((a, b) => sira[a.durum] - sira[b.durum] || a.ad.localeCompare(b.ad, "tr")) });
  }
  if (op === "sporcular") {
    // Kulübün sporcuları: hesabı varsa kulübün kendi listesi, yoksa TYF listesi
    const uid = await K.kulupUid(db, clubId);
    if (uid) {
      const snap = await db.collection("orgs").doc(uid).collection("athletes").select("studentName", "status", "tyfNo", "licenseNo", "dogumYili", "sinif").get();
      const rows = snap.docs.map((d) => {
        const x = d.data() || {};
        return { ad: x.studentName || "", yil: x.dogumYili || "", sinif: x.sinif || "", lisans: !!(x.tyfNo || x.licenseNo), arsiv: x.status === "passive" };
      });
      return NextResponse.json({ hesap: true, rows: rows.filter((r) => r.ad).sort((a, b) => a.arsiv - b.arsiv || a.ad.localeCompare(b.ad, "tr")) });
    }
    const { tyfOku } = await import("@/lib/server/tyfSunucu");
    const tyf = Object.values(await tyfOku(db)).filter((x) => x.clubId === clubId && x.durum !== "cikti");
    const rows = tyf.map((x) => ({ ad: x.ad, yil: x.dogumYili || "", sinif: "", lisans: true, arsiv: false }));
    return NextResponse.json({ hesap: false, rows: rows.sort((a, b) => a.ad.localeCompare(b.ad, "tr")) });
  }
  if (op === "anadan") {
    // Yalnız ana hesabın kendi kulübü (users.clubId): kendi sporcu listesini kulüp hesabına kopyalar
    if (clubId !== me.clubId) return bad("Yalnız kendi kulübüne aktarabilirsin.", 403);
    const uid = await K.kulupUid(db, clubId);
    if (!uid) return bad("Bu kulübün hesabı yok.", 404);
    return NextResponse.json(await K.anadanAktar(db, adminOrg, uid));
  }
  return bad("Bilinmeyen işlem.");
}

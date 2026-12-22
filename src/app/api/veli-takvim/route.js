import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { liveCalendar } from "@/lib/canliTakvim";
import { cleanHide } from "@/lib/veliTakvimi";
import { DIKILI, DIKILI_ID } from "@/lib/club";

export const runtime = "nodejs";

// Canlı veli takvimi (Seyhun 2026-12-01): kulübün sitesindeki /takvim sayfası buradan okur (giriş yok, gizli bağlantı).
// veliTakvim/{token} = { uid, orgId, title, note, fit } (yalnız sunucu yazar, kurallar istemciye kapalı), users/{uid}.veliToken.
// GET ?k=TOKEN → JSON (lib/canliTakvim.js: yalnız antrenman, yarış, tatil, fitness haftası). Her siteden okunur (CORS *).
// CDN 5 dakika saklar (Firestore okuması az kalsın); takvimdeki değişiklik en geç birkaç dakikada sayfaya yansır.
// POST { action: "save", title, note, fit } (yalnız kulüp sahibi) → { token } (yoksa oluşturur, ayarları yazar);
// hide: kapatılan türler (Antrenman, Yarış, Kamp, Toplantı, Tatil). { action: "hide", hide } yalnız var olan linkin seçimini yazar
// (PDF hazırla'da tür açılıp kapanınca; link yoksa oluşturmaz). "new" yenisini verir (eski link çalışmaz), "off" kapatır.
const DAY = 864e5;
const isoIn = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date(ms));
const ok = (t) => /^[A-Za-z0-9_-]{20,40}$/.test(t || "");
const CORS = { "access-control-allow-origin": "*" };
const bad = () => NextResponse.json({ error: "Takvim bağlantısı geçersiz" }, { status: 404, headers: CORS });

export async function GET(request) {
  const k = new URL(request.url).searchParams.get("k");
  if (!ok(k)) return bad();
  try {
    const { adminDb } = await import("@/lib/server/admin");
    const db = adminDb();
    const tok = await db.collection("veliTakvim").doc(k).get();
    if (!tok.exists) return bad();
    const { uid, orgId, title, note, fit, hide } = tok.data();
    const u = (await db.collection("users").doc(uid).get()).data() || {};
    if (u.veliToken !== k || (u.orgId || uid) !== orgId) return bad();
    const now = Date.now();
    const today = isoIn(now);
    const org = db.collection("orgs").doc(orgId);
    // Çok günlü planlar (tatil, yarış) ay başından önce başlayabilir: 60 gün geriden okunur
    const [ps, rs, cs] = await Promise.all([
      org.collection("plans").where("date", ">=", isoIn(now - 60 * DAY)).where("date", "<=", isoIn(now + 370 * DAY)).get(),
      org.collection("races").get(),
      u.clubId && u.clubId !== DIKILI_ID ? db.collection("clubs").doc(u.clubId).get() : null,
    ]);
    const plans = ps.docs.map((d) => ({ ...d.data(), id: d.id }));
    const real = Object.fromEntries(rs.docs.map((d) => [d.id, d.data()]).filter(([, r]) => r.startDate).map(([id, r]) => [id, { startDate: r.startDate, endDate: r.endDate || "" }]));
    const club = u.clubId === DIKILI_ID ? DIKILI : cs?.exists ? cs.data() : null;
    return NextResponse.json(liveCalendar({ plans, today, real, title, note, fit, club, hide }), {
      headers: { ...CORS, "cache-control": "public, max-age=60", "netlify-cdn-cache-control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (e) {
    console.warn("[veli-takvim]", e?.message);
    return NextResponse.json({ error: "Takvim şu an hazırlanamadı" }, { status: 503, headers: CORS });
  }
}

const S = (v, n) => String(v ?? "").trim().slice(0, n);
const cleanFit = (f) =>
  f && Array.isArray(f.days) && f.days.length ? { title: S(f.title, 60), days: f.days.slice(0, 7).map((d) => ({ dow: Math.min(7, Math.max(1, +d.dow || 1)), name: S(d.name, 60), main: !!d.main })) } : null;

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  const b = await request.json().catch(() => ({}));
  try {
    const { adminDb, profileOf } = await import("@/lib/server/admin");
    const p = await profileOf(au.uid);
    if (p.role !== "owner") return NextResponse.json({ error: "Takvim linkini kulüp sahibi paylaşır" }, { status: 403 });
    const db = adminDb();
    const user = db.collection("users").doc(au.uid);
    let token = (await user.get()).data()?.veliToken || "";
    if (b.action === "hide") {
      if (token) await db.collection("veliTakvim").doc(token).set({ hide: cleanHide(b.hide) }, { merge: true });
      return NextResponse.json({ token });
    }
    if (b.action === "off" || b.action === "new") {
      if (token) await db.collection("veliTakvim").doc(token).delete();
      token = "";
      if (b.action === "off") {
        await user.set({ veliToken: "" }, { merge: true });
        return NextResponse.json({ token: "" });
      }
    }
    const data = { uid: au.uid, orgId: p.orgId, title: S(b.title, 40), note: S(b.note, 300), fit: cleanFit(b.fit), hide: cleanHide(b.hide), at: new Date().toISOString() };
    if (!token) {
      token = randomBytes(18).toString("base64url");
      await user.set({ veliToken: token }, { merge: true });
    }
    await db.collection("veliTakvim").doc(token).set(data);
    return NextResponse.json({ token });
  } catch (e) {
    console.warn("[veli-takvim]", e?.message);
    return NextResponse.json({ error: "Takvim linki şu an hazırlanamadı" }, { status: 503 });
  }
}

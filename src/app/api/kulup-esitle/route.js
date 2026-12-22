import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";

export const runtime = "nodejs";

// Kulüp hesabı kendi sporcu listesini eşitler (Seyhun 2026-12-07 "daha önce giriş yapmış kulüpler niye yeni sporcuların hepsini göremiyor?").
// TYF onayı ve havuz kulübe sunucudan işlenir; o iş yarıda kalırsa (sunucu süresi) eksik kalan sporcular burada tamamlanır.
// Sporcular sayfası açılınca çağrılır. TYF listesi değişmediyse ve son eşitleme 30 dakikadan yeniyse hiçbir şey yapmaz.
// POST {} → { n } (eklenen ya da güncellenen sporcu sayısı)
const ARA = 30 * 60e3;

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  const { adminReady, adminDb } = await import("@/lib/server/admin");
  if (!adminReady()) return NextResponse.json({ error: "Sunucu yönetici hesabı yok." }, { status: 503 });
  const db = adminDb();
  const ref = db.collection("users").doc(au.uid);
  const u = (await ref.get()).data() || {};
  const clubId = typeof u.kulupHesap === "string" ? u.kulupHesap : "";
  if (!clubId || u.role !== "owner") return NextResponse.json({ n: 0 });
  const { tyfDurum, tyfdenAktar } = await import("@/lib/server/tyfSunucu");
  const tyf = (await tyfDurum(db)).at;
  const e = u.kulupEsit || {};
  if (e.havuzTemiz && e.tyf === tyf && Date.now() - Date.parse(e.at || 0) < ARA) return NextResponse.json({ n: 0 });
  // Bir kez: yarış listelerinden girmiş fazla sporcular silinir (Seyhun 2026-12-07)
  let sil = 0;
  if (!e.havuzTemiz) {
    const { havuzTemizle } = await import("@/lib/server/kulupHesap");
    sil = await havuzTemizle(db, au.uid).catch(() => 0);
  }
  const n = (await tyfdenAktar(db, au.uid, clubId)) + sil;
  await ref.set({ kulupEsit: { tyf, at: new Date().toISOString(), havuzTemiz: true } }, { merge: true });
  return NextResponse.json({ n });
}

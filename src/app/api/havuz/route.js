import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { ownsAthletes } from "@/lib/server/athleteAccess";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { DOGRULA, dogrulanmadi } from "@/lib/server/dogrula";
import { HAVUZ } from "@/lib/havuz";

export const runtime = "nodejs";

// Ortak sporcu havuzu (lib/havuz.js). POST { op }:
//  "ekle" { rows: [{ name, club, sail, cls, sex, born }], raceId }: yalnız Velora ana hesabı (grup, kayıt, sonuç listesi yükleyince) → { n }
//  "liste": ana hesabın kendi kulübünün kayıtları (users/{uid}.clubId) → { club, rows: [{ key, name, sail, cls, sex, born, mine }] }
//  "yarisSil" { raceId }: yalnız ana hesap; yarışın denemesi silinince o yarıştan gelen kayıtlar (lib/server/havuzSunucu poolDropRace)
//  "birak" { athleteId }: antrenörün bu sporcuyla bağı kalkar (havuzdan silinmez)
const bad = (error, status = 400, extra = {}) => NextResponse.json({ error, ...extra }, { status });

export async function POST(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  const { adminReady, adminDb } = await import("@/lib/server/admin");
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const body = await request.json().catch(() => ({}));
  const db = adminDb();
  const admin = String(au.email || "").toLowerCase() === VELORA_ADMIN;
  const op = String(body.op || "");
  const { poolAdd, poolDropRace, poolUnlink } = await import("@/lib/server/havuzSunucu");

  if (op === "ekle") {
    if (!admin) return bad("Yalnız yarışı yöneten hesap.", 403);
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 1500) : [];
    return NextResponse.json({ n: await poolAdd(db, rows, body.raceId || "") });
  }
  if (op === "yarisSil") {
    if (!admin) return bad("Yalnız yarışı yöneten hesap.", 403);
    return NextResponse.json({ n: await poolDropRace(db, String(body.raceId || "").replace(/[^\w-]/g, "")) });
  }
  // Liste: ana hesap kendi kulübünün kayıtlarını (seçip ekler); çalışan hesabı (normal kullanıcı, Seyhun 2026-12-07 "seçtiği kulübün sporcu
  // listesini görebilmeli") yalnız görür: kendi seçtiği kulüp, yoksa bağlı olduğu ana hesabın kulübü
  if (op === "liste") {
    const own = await ownsAthletes(au);
    const u = (await db.collection("users").doc(au.uid).get()).data() || {};
    if (!own && (u.role !== "staff" || (u.kind && u.kind !== "staff"))) return bad("Ana hesap gerekir.", 403);
    if (!admin && dogrulanmadi(u, au)) return bad(DOGRULA, 403, { dogrula: true });
    // Kulüp hesabı (lib/server/kulupHesap.js) ve onun antrenörleri yalnız kendi kulübünü görür: profildeki seçilebilir clubId değil kulupHesap
    let club = typeof u.kulupHesap === "string" && u.kulupHesap ? u.kulupHesap : typeof u.clubId === "string" ? u.clubId : "";
    if (!own && typeof u.orgId === "string" && u.orgId) {
      const o = (await db.collection("users").doc(u.orgId).get()).data() || {};
      if (typeof o.kulupHesap === "string" && o.kulupHesap) club = o.kulupHesap;
      else if (!club) club = typeof o.clubId === "string" ? o.clubId : "";
    }
    if (!club) return NextResponse.json({ club: "", rows: [], view: !own });
    const snap = await db.collection(HAVUZ).where("clubId", "==", club).limit(600).get();
    const rows = snap.docs
      .map((d) => {
        const x = d.data() || {};
        return { key: d.id, name: x.name || "", sail: x.sail || "", cls: x.cls || "", sex: x.sex || "", born: x.born || "", mine: !!x.by?.[au.uid] };
      })
      .filter((r) => r.name)
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
    return NextResponse.json({ club, rows, view: !own });
  }
  if (!(await ownsAthletes(au))) return bad("Ana hesap gerekir.", 403);
  if (op === "birak") {
    const id = String(body.athleteId || "").replace(/[^\w-]/g, "").slice(0, 60);
    if (!id) return bad("Sporcu yok.");
    return NextResponse.json({ n: await poolUnlink(db, au.uid, id) });
  }
  return bad("Bilinmeyen işlem.");
}

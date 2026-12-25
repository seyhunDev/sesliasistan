import { adminAuth } from "@/lib/server/admin";
import { VELORA_ADMIN } from "@/lib/sharedRace";

// Herkese açık formların (tanıtım başvurusu /api/basvuru, ürün siparişi /api/urun-siparis) kaydının gideceği ana hesap:
// TANITIM_ORG (Netlify, isteğe bağlı) ya da Arvoyo'nun sahibi (VELORA_ADMIN); o yoksa tek ana hesap, birden çoksa izin
// listesindeki ilk e-posta. Herkese açılınca her antrenör de "owner" olur; yalnız role'e bakmak kaydı kaybeder (açılış testi, 2026-11-27).
let org = "";
export async function anaHesap(db) {
  if (org) return org;
  if (process.env.TANITIM_ORG) return (org = process.env.TANITIM_ORG);
  const sahip = await adminAuth().getUserByEmail(VELORA_ADMIN).catch(() => null);
  if (sahip) {
    const p = await db.collection("users").doc(sahip.uid).get();
    if (p.exists && p.data().role === "owner") return (org = p.data().orgId || sahip.uid);
  }
  const snap = await db.collection("users").where("role", "==", "owner").limit(5).get();
  if (snap.size === 1) return (org = snap.docs[0].id);
  const first = (process.env.ALLOWED_EMAILS || "").split(",")[0]?.trim();
  if (first) {
    const u = await adminAuth().getUserByEmail(first).catch(() => null);
    if (u && snap.docs.some((d) => d.id === u.uid)) return (org = u.uid);
  }
  return "";
}

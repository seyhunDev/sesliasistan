// Gizli sayfaların adresle açılmasını kapatır (tarama 2026-12-07): menüde görünmeyen sayfa, adresi yazılınca da açılmaz.
// Saf fonksiyon: izin yoksa gidilecek yer ("/"), varsa "" döner. AppLayout denetler; veri zaten Firestore kuralları ve sunucuda korunur.
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { canReceipts, isAthleteSide } from "@/lib/kinds";

const altinda = (path, kok) => path === kok || path.startsWith(`${kok}/`);

// Yalnız Velora sahibi (Seyhun): yönetim, testler, banka mailleri, Instagram, gelen ödemeler
const ADMIN = ["/settings/admin", "/settings/tests", "/settings/push-test", "/settings/voice-test", "/mail", "/debts", "/posts", "/payments"];
// Yalnız ana hesap (kulüp ya da bireysel sahip): paket, faturalar
const SAHIP = ["/settings/paket", "/invoices"];

export function sayfaIzni(path, p) {
  if (!p || !path) return "";
  if (isVeloraAdmin(p.email)) return "";
  if (ADMIN.some((k) => altinda(path, k))) return "/";
  if (p.role !== "owner" && SAHIP.some((k) => altinda(path, k))) return "/";
  // Antrenörler sayfası yalnız kulüp hesabında
  if (altinda(path, "/kulup/antrenorler") && !(p.role === "owner" && p.kulupHesap)) return "/";
  // Fişler: sporcu, öğrenci, veli açamaz
  if (altinda(path, "/receipts") && (isAthleteSide(p.kind) || !canReceipts(p.kind))) return "/";
  return "";
}

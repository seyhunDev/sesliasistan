// Arvoyo ürün satışı (Seyhun 2026-12-25): konsol, telefon tutucu, rüzgar ölçer ve set. Tanıtım ve sipariş sayfası /urunler
// (public/urunler, düz HTML, 3D modeller "3D Tasarimlar" projesinden). Sipariş formu /api/urun-siparis'e gider; kayıt
// orgs/{ana hesap}/urunSiparisler (yalnız sunucu yazar, ana hesap Ayarlar › Admin › Ürün siparişleri'nden okur ve durumunu değiştirir).
// Ödeme havale/EFT (IBAN Admin › Paketler'deki veloraAyar/odeme) ya da kapıda. Fiyatlar koda yazılmaz: Admin'den girilir
// (veloraAyar/urunler); fiyatı olmayan ürün "Fiyat yakında" görünür ve sipariş edilemez.
// Netlify işlevleri ve testler de içe aktarır: "@/" içe aktarması yok.

import { adHata, telHata } from "./basvuru.js";

export const URUNLER = [
  { id: "konsol", ad: "Konsol" },
  { id: "tutucu", ad: "Telefon tutucu" },
  { id: "ruzgar", ad: "Rüzgar ölçer" },
  { id: "set", ad: "Kokpit Seti" },
];
export const ODEME = { havale: "Havale / EFT", kapida: "Kapıda ödeme" };
export const DURUMLAR = [
  ["yeni", "Yeni"],
  ["odendi", "Ödendi"],
  ["kargoda", "Kargoda"],
  ["teslim", "Teslim edildi"],
  ["iptal", "İptal"],
];
export const MAX_ADET = 20;

const dig = (v) => String(v || "").replace(/\D/g, "");
const yazi = (v, n) => String(v || "").trim().replace(/\s+/g, " ").slice(0, n);

export const tlYaz = (n) => `${Math.round(n).toLocaleString("tr-TR")} ₺`;

// Admin'in girdiği fiyatlar: { konsol: 2490, ... }. Geçersiz ya da 0 olan "yok" sayılır (Fiyat yakında).
export function fiyatTemizle(f = {}) {
  const out = {};
  for (const { id } of URUNLER) {
    const n = Math.round(Number(f?.[id]));
    if (Number.isFinite(n) && n > 0 && n <= 1e6) out[id] = n;
  }
  return out;
}

// Herkese gösterilen katalog: [{ id, ad, fiyat (null: yakında) }]; acik = en az bir ürün satışta
export function katalogOf(fiyatlar = {}) {
  const f = fiyatTemizle(fiyatlar);
  const urunler = URUNLER.map((u) => ({ ...u, fiyat: f[u.id] ?? null }));
  return { urunler, acik: urunler.some((u) => u.fiyat) };
}

// Sipariş kodu: havale açıklamasına yazılır. Karışan harfler (0/O, 1/I) yok.
const HARF = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export function kodUret(rnd = Math.random) {
  let s = "";
  for (let i = 0; i < 6; i++) s += HARF[Math.floor(rnd() * HARF.length)];
  return `ARV-${s}`;
}

// Sunucuda: gelen siparişi temizler, tutarı sunucudaki fiyatlarla hesaplar (tarayıcının gönderdiği fiyata bakılmaz).
// { ok, hatalar: { alan: uyarı }, veri: { ad, tel "+905…", il, ilce, adres, kulup, odeme, kalemler: [{ id, ad, adet, fiyat }], toplam } }
export function siparisTemizle(g = {}, fiyatlar = {}) {
  const hatalar = {};
  const f = fiyatTemizle(fiyatlar);
  const ad = yazi(g.ad, 80);
  const tel = String(g.tel || "");
  const il = yazi(g.il, 40);
  const ilce = yazi(g.ilce, 40);
  const adres = String(g.adres || "").trim().slice(0, 400);
  const kulup = yazi(g.kulup, 80);
  const odeme = ODEME[g.odeme] ? g.odeme : "";
  if (adHata(ad)) hatalar.ad = adHata(ad);
  if (telHata(tel)) hatalar.tel = telHata(tel);
  if (il.length < 2) hatalar.il = "İli yaz.";
  if (ilce.length < 2) hatalar.ilce = "İlçeyi yaz.";
  if (adres.length < 10) hatalar.adres = "Açık adresi yaz: mahalle, sokak, numara.";
  if (!odeme) hatalar.odeme = "Ödeme yolunu seç.";

  const kalemler = [];
  const sepet = g.sepet && typeof g.sepet === "object" ? g.sepet : {};
  for (const u of URUNLER) {
    const adet = Math.floor(Number(sepet[u.id]) || 0);
    if (adet <= 0) continue;
    if (!f[u.id]) {
      hatalar.sepet = `${u.ad} henüz satışta değil.`;
      continue;
    }
    kalemler.push({ id: u.id, ad: u.ad, adet: Math.min(adet, MAX_ADET), fiyat: f[u.id] });
  }
  if (!kalemler.length && !hatalar.sepet) hatalar.sepet = "Sepet boş.";
  const toplam = kalemler.reduce((a, k) => a + k.adet * k.fiyat, 0);
  const ok = !Object.keys(hatalar).length;
  return { ok, hatalar, veri: ok ? { ad, tel: `+90${dig(tel)}`, il, ilce, adres, kulup, odeme, kalemler, toplam } : null };
}

export const durumAd = (d) => (DURUMLAR.find(([k]) => k === d) || DURUMLAR[0])[1];
export const ozetOf = (s) => (s?.kalemler || []).map((k) => `${k.adet} × ${k.ad}`).join(", ");

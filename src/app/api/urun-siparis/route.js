import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, adminReady } from "@/lib/server/admin";
import { anaHesap } from "@/lib/server/anaHesap";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { sendTo } from "@/lib/server/pushSend";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { ibanYazi } from "@/lib/paket";
import { fiyatTemizle, katalogOf, kodUret, ozetOf, siparisTemizle, tlYaz } from "@/lib/urunSiparis";

export const runtime = "nodejs";

// Arvoyo ürün siparişi (lib/urunSiparis.js; Seyhun 2026-12-25 "Form + Havale/EFT"). Sayfa: /urunler (public/urunler).
// GET → { urunler: [{ id, ad, fiyat|null }], acik } herkese açık; fiyatlar veloraAyar/urunler'de (yalnız sunucu okur/yazar).
// POST { ad, tel, il, ilce, adres, kulup, odeme, sepet: { konsol: 1 } } herkese açık → kayıt orgs/{ana hesap}/urunSiparisler,
//   ana hesaba bildirim; cevap { kod, toplam, odeme: { iban, alici } } (havalede açıklamaya kod yazılır). Tutar sunucudaki fiyatla.
// PATCH { fiyatlar: { konsol: 2490 } } yalnız Arvoyo ana hesabı (Ayarlar › Admin › Ürün siparişleri). Siparişin durumu
//   istemciden değişir (ana hesap orgs/{org}/** okur ve günceller; firestore.rules değişmedi).
// Kötüye kullanım: gizli "web" alanı dolu = bot; aynı yerden saatte en çok 5 sipariş; aynı numara 10 dakikada tek kayıt.

const hits = new Map();
function cok(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600e3);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 2000) hits.delete(hits.keys().next().value);
  return list.length > 5;
}
const bad = (error, status = 400, extra = {}) => NextResponse.json({ error, ...extra }, { status });
const KAPALI = "Sipariş şu an alınamıyor, biraz sonra yeniden dene.";

async function ayar(db) {
  const [u, o] = await Promise.all([db.collection("veloraAyar").doc("urunler").get(), db.collection("veloraAyar").doc("odeme").get()]);
  return { fiyatlar: fiyatTemizle(u.exists ? u.data().fiyatlar : {}), odeme: o.exists ? { iban: o.data().iban || "", alici: o.data().alici || "" } : { iban: "", alici: "" } };
}

export async function GET() {
  if (!adminReady()) return NextResponse.json(katalogOf({}));
  const { fiyatlar } = await ayar(adminDb()).catch(() => ({ fiyatlar: {} }));
  return NextResponse.json(katalogOf(fiyatlar), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  if (body.web) return NextResponse.json({ ok: true, kod: "" });
  const ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "?";
  if (cok(ip)) return bad("Çok fazla sipariş gönderildi, biraz sonra yeniden dene.", 429);
  if (!adminReady()) return bad(KAPALI, 503);
  const db = adminDb();
  const { fiyatlar, odeme } = await ayar(db);
  const r = siparisTemizle(body, fiyatlar);
  if (!r.ok) return bad(Object.values(r.hatalar)[0], 400, { hatalar: r.hatalar });
  if (r.veri.odeme === "havale" && !odeme.iban) return bad("Havale şu an alınamıyor, kapıda ödemeyi seç.", 400, { hatalar: { odeme: "Havale şu an kapalı." } });
  const o = await anaHesap(db).catch(() => "");
  if (!o) return bad(KAPALI, 503);
  const col = db.collection("orgs").doc(o).collection("urunSiparisler");
  const once = await col.where("tel", "==", r.veri.tel).limit(5).get();
  const yakin = once.docs.find((d) => Date.now() - (d.data().at?.toMillis?.() || 0) < 600e3);
  const cevap = (d) => NextResponse.json({ ok: true, kod: d.kod, toplam: d.toplam, odeme: d.odeme === "havale" ? { iban: ibanYazi(odeme.iban), alici: odeme.alici } : null });
  if (yakin) return cevap(yakin.data()); // yeniden basma, sayfayı yenileme

  const kod = kodUret();
  await col.add({ ...r.veri, kod, durum: "yeni", at: FieldValue.serverTimestamp() });
  await sendTo(o, { title: `Yeni sipariş: ${tlYaz(r.veri.toplam)}`, body: `${r.veri.ad} · ${ozetOf(r.veri)}`, tag: `siparis-${kod}`, url: "/settings/admin/siparisler", cat: "basvuru" }).catch((e) =>
    console.error("[urun-siparis] bildirim gitmedi:", e?.message),
  );
  return cevap({ ...r.veri, kod });
}

export async function PATCH(req) {
  const au = await requireUser(req);
  if (!au.ok) return unauthorized(au);
  if (String(au.email || "").toLowerCase() !== VELORA_ADMIN) return bad("Yalnız Arvoyo ana hesabı.", 403);
  if (!adminReady()) return bad("Sunucu yönetici hesabı yok.", 503);
  const body = await req.json().catch(() => ({}));
  const fiyatlar = fiyatTemizle(body.fiyatlar);
  await adminDb().collection("veloraAyar").doc("urunler").set({ fiyatlar, at: FieldValue.serverTimestamp() }, { merge: false });
  return NextResponse.json(katalogOf(fiyatlar));
}

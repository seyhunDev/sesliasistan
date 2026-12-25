// T006 rüzgâr ölçerin Bluetooth paketleri (cihazın yazılımı: 3D Tasarimlar projesi, T006, ruzgar_olcer_ble/paket.h; biri değişirse öteki de).
// Yönler teknenin burnundan saat yönünde, görünür rüzgârın geldiği yer. Hızlar kayıtta cm/sn, ekranda knot.
const U = (n) => `7d1f000${n}-6a4b-4c1e-9f0a-52617a676172`;
export const HIZMET = U(1);
export const BILGI = U(2); // oku: sürüm, bayrak (1 sahipli), kimlik (6 bayt), sayı (16 bayt)
export const KOMUT = U(3); // yaz: metin
export const OLAY = U(4); // bildirim: ilk harf A canlı değer, C cevap metni, I kayıt parçası
export const DOSYA = U(5); // cevapsız yaz: yeni yazılım, ilk 4 bayt konum

export const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (s) => Uint8Array.from(String(s).match(/[0-9a-f]{2}/gi) || [], (x) => parseInt(x, 16));
export const metin = (s) => new TextEncoder().encode(s);
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

export const kn = (cms) => (cms / 100) * 1.943844;
const yon = (v) => (v === 65535 ? null : v / 10);

// Cihazın yayınladığı ad: kimliğin son 4 hanesi
export const cihazAdi = (dev) => `Arvoyo-${String(dev).slice(-4).toUpperCase()}`;

export function bilgiOku(b) {
  if (b.length < 24) throw new Error("Bu cihaz tanınmadı");
  return { surum: b[0], sahipli: !!(b[1] & 1), dev: toHex(b.slice(2, 8)), sayi: b.slice(8, 24) };
}

export function canliOku(b) {
  if (b.length < 21 || b[0] !== 65) return null;
  const d = view(b);
  const u = (i) => d.getUint16(i, true);
  return {
    hiz: kn(u(1)),
    yon: yon(u(3)),
    hiz2: kn(u(5)),
    yon2: yon(u(7)),
    hiz10: kn(u(9)),
    hamle10: kn(u(11)),
    sensorYok: !!(b[13] & 1),
    miknatis: !!(b[13] & 2),
    agc: b[14],
    devir: u(15) / 100,
    acik: d.getUint32(17, true),
  };
}

// Bölünerek gelen kayıt parçasını birleştirir: son bölümde bütün baytlar, arada null; sıra bozulursa hata
export function izToplayici() {
  let sira = 0;
  let par = [];
  return (b) => {
    if (b[1] === 0) (sira = 0), (par = []);
    if (b[1] !== sira) throw new Error("Kayıt eksik geldi");
    sira = (sira + 1) & 255;
    par.push(b.slice(3));
    if (!b[2]) return null;
    const o = new Uint8Array(par.reduce((n, p) => n + p.length, 0));
    par.reduce((n, p) => (o.set(p, n), n + p.length), 0);
    par = [];
    return o;
  };
}

export function izOku(b) {
  const d = view(b);
  const o = { dosya: d.getUint32(0, true), bas: d.getUint32(4, true), okunan: d.getUint16(8, true), acilis: Number(d.getBigInt64(10, true)), r: [] };
  for (let i = 18; i + 12 <= b.length; i += 12) {
    const y = d.getUint16(i + 8, true);
    o.r.push({ t: o.acilis + d.getUint32(i, true) * 1000, v: d.getUint16(i + 4, true), g: d.getUint16(i + 6, true), d: y === 65535 ? -1 : y });
  }
  return o;
}

// Firestore belgesi (users/{uid}/ruzgarCihaz/{cihaz}/iz/{t0}): s = t0'dan sonraki saniye, v/g cm/sn, d onda bir derece (-1 yön yok)
export function izBelge(r) {
  const t0 = r[0].t;
  return { t0, s: r.map((x) => Math.round((x.t - t0) / 1000)), v: r.map((x) => x.v), g: r.map((x) => x.g), d: r.map((x) => x.d) };
}
export const belgeNokta = (b) => (b?.s || []).map((s, i) => ({ t: b.t0 + s * 1000, hiz: kn(b.v[i]), hamle: kn(b.g[i]), yon: b.d[i] < 0 ? null : b.d[i] / 10 }));

export const yeniAnahtar = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

// Anahtar havadan bir daha geçmez: cihazın verdiği sayı anahtarla imzalanır
export async function imza(anahtar, sayi) {
  const k = await crypto.subtle.importKey("raw", metin(anahtar), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(new Uint8Array(await crypto.subtle.sign("HMAC", k, sayi)));
}
export const sha256 = async (b) => toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", b)));

// Ortalama yön (359° ile 1° = 0°); yönü olmayanlar sayılmaz
export function ortYon(l) {
  let x = 0;
  let y = 0;
  for (const a of l) if (a != null) (x += Math.cos((a * Math.PI) / 180)), (y += Math.sin((a * Math.PI) / 180));
  return Math.hypot(x, y) < 1e-6 ? null : ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Burna göre: { der: 35, yan: "sancak" }, burunda ve kıçta yan boş
export function burnaGore(a) {
  if (a == null) return null;
  const d = Math.round(a) % 360;
  return d === 0 || d === 180 ? { der: d, yan: "" } : d < 180 ? { der: d, yan: "sancak" } : { der: 360 - d, yan: "iskele" };
}

// Grafik: noktaları en çok n dilime indirir; veri kesilince (3 dakikadan uzun ara) çizgi de kesilsin diye araya null koyar
export function dilimle(nok, n, bosluk = 180000) {
  if (!nok.length) return [];
  const a = nok[0].t;
  const w = Math.max(10000, (nok.at(-1).t - a) / Math.max(1, n));
  const o = [];
  let g = [];
  const kapat = () => {
    if (!g.length) return;
    o.push({ t: g[0].t, son: g.at(-1).t, hiz: g.reduce((s, x) => s + x.hiz, 0) / g.length, hamle: Math.max(...g.map((x) => x.hamle)), yon: ortYon(g.map((x) => x.yon)) });
    g = [];
  };
  for (const p of nok) {
    if (g.length && Math.floor((p.t - a) / w) !== Math.floor((g[0].t - a) / w)) kapat();
    const once = g.at(-1)?.t ?? o.at(-1)?.son;
    if (once && p.t - once > bosluk) kapat(), o.push(null);
    g.push(p);
  }
  kapat();
  return o;
}

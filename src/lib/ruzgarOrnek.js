// Örnek rüzgâr ölçer: cihaz elde yokken sayfayı denemek ve testler için. Gerçek cihazla aynı dili konuşur (lib/ruzgarOturum.js), değerler uydurma.
import { BILGI, DOSYA, OLAY, fromHex, imza, metin, sha256 } from "./ruzgarPaket";

export const ORNEK_DEV = "00000000e6e6";
export const ORNEK = { id: ORNEK_DEV, ad: "Örnek cihaz", anahtar: "0".repeat(32), ornek: true };

// Yumuşak dalgalanan uydurma rüzgâr: 9-16 kn, sancak baş omuzluk civarı
export function ornekRuzgar(t) {
  const s = t / 1000;
  const hiz = 12 + 2 * Math.sin(s / 700) + 1.2 * Math.sin(s / 37) + 0.7 * Math.sin(s / 7);
  return { hiz, hamle: hiz + 1.6 + 1.1 * Math.sin(s / 90), yon: (38 + 14 * Math.sin(s / 400) + 6 * Math.sin(s / 11) + 360) % 360 };
}
export const ornekNoktalar = (a, b, adim = 10000) => Array.from({ length: Math.max(0, Math.floor((b - a) / adim)) }, (_, i) => ({ t: a + i * adim, ...ornekRuzgar(a + i * adim) }));

const cms = (kn) => Math.round((kn / 1.943844) * 100);
export function canliPaket(t) {
  const n = ornekRuzgar(t);
  const d = new DataView(new ArrayBuffer(21));
  d.setUint8(0, 65);
  [n.hiz, null, n.hiz - 0.4, null, n.hiz - 0.8, n.hiz + 3.4].forEach((v, i) => d.setUint16(1 + i * 2, v == null ? Math.round((n.yon - (i > 1 ? 2 : 0) + 360) * 10) % 3600 : cms(v), true));
  d.setUint8(14, 60);
  return new Uint8Array(d.buffer);
}

// ayar: { sahipli, anahtar, kayit: [Uint8Array blob…], ms } testlerde değişir
export function ornekBag(ayar = { sahipli: true, anahtar: ORNEK.anahtar }) {
  let koptuDe;
  const koptu = new Promise((r) => (koptuDe = r));
  const sayi = crypto.getRandomValues(new Uint8Array(16));
  let olay = () => {};
  let girisli = false;
  let dosya = null;
  const cevap = (s) => setTimeout(() => olay(metin(`C${s}`)), 0);
  const zaman = setInterval(() => girisli && olay(canliPaket(Date.now())), ayar.ms || 1000);
  const komut = async (c) => {
    const [ad, d1, d2] = c.split(" ");
    const bitti = (ok) => cevap(`${ad} ${ok ? "ok" : "hata"}`);
    if (ad === "sahip") {
      const ok = !ayar.sahipli;
      if (ok) Object.assign(ayar, { sahipli: true, anahtar: d1 }), (girisli = true);
      return bitti(ok);
    }
    if (ad === "giris") return (girisli = ayar.sahipli && d1 === (await imza(ayar.anahtar, sayi))), bitti(girisli);
    if (!girisli) return cevap("giris gerek");
    if (ad === "durum") return cevap(`durum 3.0 940 1 ${ayar.kayit?.length || 0} 4`);
    if (ad === "iz") {
      const b = ayar.kayit?.[0];
      if (!b) return cevap("iz yok");
      for (let i = 0; i * 179 < b.length; i++) olay(Uint8Array.from([73, i, (i + 1) * 179 >= b.length ? 1 : 0, ...b.slice(i * 179, (i + 1) * 179)]));
      return;
    }
    if (ad === "gitti") return ayar.kayit.shift(), bitti(true);
    if (ad === "birak") return Object.assign(ayar, { sahipli: false, anahtar: "" }), bitti(true), (girisli = false);
    if (ad === "yaz") return (dosya = { b: new Uint8Array(+d1), k: 0, sha: d2 }), bitti(true);
    if (ad === "yazilan") return cevap(`yazilan ${dosya.k}`);
    if (ad === "yazbitti") return (ayar.yazilim = dosya.b), bitti(dosya.k === dosya.b.length && (await sha256(dosya.b)) === dosya.sha);
    bitti(["saat", "sifir", "kalibre"].includes(ad));
  };
  return {
    koptu,
    oku: async (c) => (c === BILGI ? Uint8Array.from([1, ayar.sahipli ? 1 : 0, ...fromHex(ORNEK_DEV), ...sayi]) : new Uint8Array()),
    yaz: async (_, b) => void komut(new TextDecoder().decode(b)),
    yazHizli: async (c, b) => {
      if (c !== DOSYA || !dosya || ayar.dusur?.()) return;
      const k = new DataView(b.buffer).getUint32(0, true);
      if (k === dosya.k) dosya.b.set(b.subarray(4), k), (dosya.k += b.length - 4);
    },
    dinle: async (c, f) => void (c === OLAY && (olay = f)),
    kes: async () => (clearInterval(zaman), koptuDe()),
  };
}

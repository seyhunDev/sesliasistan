// Rüzgâr ölçerle konuşma (bağ: lib/ruzgarBag.js ya da örnek cihaz lib/ruzgarOrnek.js). Komutlar sırayla gider, her biri cevabını bekler.
import { BILGI, DOSYA, KOMUT, OLAY, bilgiOku, canliOku, imza, izOku, izToplayici, metin, sha256 } from "./ruzgarPaket";

export async function oturumAc(bag, { onCanli } = {}) {
  const bilgi = bilgiOku(await bag.oku(BILGI));
  let bekleyen = null; // { ad, ok, no }
  let topla = izToplayici();
  await bag.dinle(OLAY, (b) => {
    if (b[0] === 65) {
      const c = canliOku(b);
      if (c) onCanli?.(c);
    } else if (b[0] === 67) {
      const s = new TextDecoder().decode(b.slice(1));
      // Geç kalan eski cevap yeni komutun cevabı sanılmasın
      if (bekleyen && (s === "giris gerek" || s.startsWith(`${bekleyen.ad} `))) bekleyen.ok(s);
    } else if (b[0] === 73 && bekleyen?.ad === "iz") {
      try {
        const o = topla(b);
        if (o) bekleyen.ok(izOku(o));
      } catch (e) {
        bekleyen.no(e);
      }
    }
  });

  let sira = Promise.resolve();
  const sor = (cumle, ms = 6000) => {
    const is = async () => {
      let z;
      try {
        const cevap = new Promise((ok, no) => {
          bekleyen = { ad: cumle.split(" ")[0], ok, no };
          z = setTimeout(() => no(new Error("Cihaz cevap vermedi")), ms);
          bag.koptu.then(() => no(new Error("Bağlantı koptu")));
        });
        cevap.catch(() => {});
        topla = izToplayici();
        await bag.yaz(KOMUT, metin(cumle));
        return await cevap;
      } finally {
        clearTimeout(z);
        bekleyen = null;
      }
    };
    const p = sira.then(is);
    sira = p.catch(() => {});
    return p;
  };
  const yap = async (cumle, ms) => {
    const c = await sor(cumle, ms);
    if (!c.endsWith(" ok")) throw new Error(c === "giris gerek" ? "Cihaz bu hesabı tanımadı" : "Cihaz kabul etmedi");
  };

  return {
    bilgi,
    // Sahipsiz cihazı bu anahtara bağlar (eski kayıtlar başka sahibinse silinir, biraz sürebilir)
    sahip: (anahtar) => yap(`sahip ${anahtar}`, 20000),
    giris: async (anahtar) => yap(`giris ${await imza(anahtar, bilgi.sayi)}`),
    saat: () => yap(`saat ${Date.now()}`),
    durum: async () => {
      const [, surum, k, sifir, bekler, dolu] = (await sor("durum")).split(" ");
      return { surum, k: k / 1000, sifirlandi: sifir === "1", bekler: +bekler, dolu: +dolu };
    },
    sifirla: () => yap("sifir"),
    kalibre: (kn) => yap(`kalibre ${Math.round(kn * 10)}`),
    birak: () => yap("birak", 20000),
    // Cihazdaki kayıtları boşaltır; kaydet(noktalar) bitmeden cihaza "gitti" denmez, yarıda kalan bir dahaki bağlantıda yeniden gelir
    kayitlariAl: async (kaydet) => {
      let n = 0;
      for (;;) {
        const p = await sor("iz", 20000);
        if (typeof p === "string") return n;
        if (p.r.length) await kaydet(p.r);
        await yap(`gitti ${p.dosya} ${p.bas} ${p.okunan}`);
        n += p.r.length;
      }
    },
    // Yeni yazılım: 4 KB'lik dilimler; her dilimden sonra cihazın aldığı yer sorulur, kayıp varsa oradan sürer
    yazilimYukle: async (b, onYuzde) => {
      await yap(`yaz ${b.length} ${await sha256(b)}`, 20000);
      let k = 0;
      let bos = 0;
      while (k < b.length) {
        for (let i = k; i < Math.min(k + 4096, b.length); i += 176) {
          const p = new Uint8Array(4 + Math.min(176, b.length - i));
          new DataView(p.buffer).setUint32(0, i, true);
          p.set(b.subarray(i, i + 176), 4);
          await bag.yazHizli(DOSYA, p);
        }
        const yeni = +(await sor("yazilan", 10000)).split(" ")[1];
        bos = yeni > k ? 0 : bos + 1;
        if (bos > 5) throw new Error("Yazılım gönderilemedi");
        k = yeni;
        onYuzde?.(Math.floor((100 * k) / b.length));
      }
      await yap("yazbitti", 20000);
    },
  };
}

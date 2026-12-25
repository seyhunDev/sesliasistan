"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { collection, deleteDoc, doc, onSnapshot, query, setDoc as rawSet, where } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { setDoc } from "@/lib/firebase/write";
import { btYolu, cihazaBaglan, secili } from "@/lib/ruzgarBag";
import { oturumAc } from "@/lib/ruzgarOturum";
import { belgeNokta, izBelge } from "@/lib/ruzgarPaket";
import { ORNEK, ornekBag, ornekNoktalar } from "@/lib/ruzgarOrnek";

// Hesaptaki rüzgâr ölçerler (T006): users/{uid}/ruzgarCihaz/{kimlik} = { ad, anahtar, at }; kayıtlar altında iz/{t0} (lib/ruzgarPaket.js izBelge).
// Anahtar yalnız sahibinin hesabında durur; Firestore'un telefondaki kopyası sayesinde teknede internetsiz de okunur.
const yol = (uid, dev) => doc(db, "users", uid, "ruzgarCihaz", dev);

export function useCihazlar(uid) {
  const [l, setL] = useState(null); // null: yükleniyor
  useEffect(() => {
    if (!uid) return undefined;
    return onSnapshot(
      collection(db, "users", uid, "ruzgarCihaz"),
      (s) => setL(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.at || 0) - (b.at || 0))),
      () => setL([]),
    );
  }, [uid]);
  return l;
}

// Anahtar sunucuya ulaşmadan cihaza verilmez: kaybolursa cihaz kimsenin açamadığı bir anahtara bağlı kalır
export function cihazKaydet(uid, dev, d) {
  let z;
  return Promise.race([
    rawSet(yol(uid, dev), d),
    new Promise((_, no) => (z = setTimeout(() => no(new Error("Cihaz eklemek için internet gerekir")), 10000))),
  ]).finally(() => clearTimeout(z));
}
export const cihazAd = (uid, dev, ad) => setDoc(yol(uid, dev), { ad }, { merge: true });
export const cihazSil = (uid, dev) => deleteDoc(yol(uid, dev));

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const gizli = () => document.visibilityState === "hidden";
const KAYIT_ARA = 5 * 60000; // sayfa açıkken cihazdaki kayıtlar bu aralıkla alınır

// Seçili cihaza bağlanır ve sayfa açık kaldıkça bağlı tutar; kopunca kendisi yeniden dener. Sayfa arkaya geçince bağlantı bırakılır
// (cihaz aynı anda tek telefona bağlanır). durum: "ariyor" | "bagli" | "dokun" (tarayıcı bir dokunuş ister) | "engel" (Bluetooth yok) | "hata"
export function useRuzgar(uid, cihaz) {
  const [d, setD] = useState({ durum: "ariyor", hata: "", kod: "", canli: null, an: 0, bilgi: null });
  const [canliNok, setCanliNok] = useState([]); // bu açılıştaki değerler, 10 sn'de bir
  const oturum = useRef(null);
  const tut = useRef(false); // dosya seçerken sayfa gizlense de bağlantı bırakılmaz
  const uyandir = useRef(() => {});
  const { id, anahtar, ornek } = cihaz || {};

  useEffect(() => {
    if (!id) return undefined;
    let dur = false;
    let bag = null;
    let sonNok = 0;
    let tepe = 0; // son noktadan beri en yüksek değer
    const koy = (x) => !dur && setD((o) => ({ ...o, ...x }));
    const uyku = (ms) => Promise.race([bekle(ms), new Promise((r) => (uyandir.current = r))]);

    const onCanli = (c) => {
      const an = Date.now();
      koy({ canli: c, an });
      tepe = Math.max(tepe, c.hiz);
      if (an - sonNok >= 10000 && !dur) {
        sonNok = an;
        const n = { t: an, hiz: c.hiz, hamle: tepe, yon: c.yon };
        tepe = 0;
        setCanliNok((l) => [...l.slice(-8640), n]);
      }
    };
    const kaydet = (r) => {
      const b = izBelge(r);
      return setDoc(doc(db, "users", uid, "ruzgarCihaz", id, "iz", String(b.t0)), b);
    };

    const birTur = async () => {
      bag = ornek ? ornekBag() : await cihazaBaglan(id);
      if (dur) return bag.kes();
      const o = await oturumAc(bag, { onCanli });
      if (o.bilgi.dev !== id) throw new Error("Bu başka bir cihaz");
      // Sıfırlanmış cihaz sahipsizdir, aynı anahtarla geri alınır (kayıtları durur)
      if (o.bilgi.sahipli) await o.giris(anahtar);
      else await o.sahip(anahtar);
      await o.saat();
      koy({ durum: "bagli", hata: "", kod: "", bilgi: await o.durum() });
      oturum.current = o;
      let koptu = false;
      bag.koptu.then(() => (koptu = true));
      while (!koptu && !dur) {
        // Kayıt yazılamazsa (internet, izin) cihazda kalır; canlı veri sürer
        if (!ornek && !tut.current) await o.kayitlariAl(kaydet).catch((e) => console.warn("[rüzgâr] kayıt alınamadı", e?.message));
        await Promise.race([bag.koptu, bekle(KAYIT_ARA)]);
      }
    };

    (async () => {
      while (!dur) {
        if (gizli()) {
          await uyku(60000);
          continue;
        }
        const yolu = ornek ? "" : btYolu();
        if (yolu === "yok" || yolu === "eski") return koy({ durum: "engel" }); // geçmiş yine görülür
        if (yolu === "tarayici" && !secili(id)) {
          koy({ durum: "dokun", hata: "", kod: "" });
          await uyku(3600000);
          continue;
        }
        try {
          await birTur();
          koy({ durum: "ariyor" });
        } catch (e) {
          koy({ durum: "hata", hata: e?.message || "Bağlanamadı", kod: e?.kod || "" });
        }
        oturum.current = null;
        await bag?.kes();
        bag = null;
        if (!dur && !gizli()) await uyku(2000);
      }
    })();

    const gorunum = () => {
      if (!gizli()) uyandir.current();
      else if (!tut.current) bag?.kes();
    };
    document.addEventListener("visibilitychange", gorunum);
    return () => {
      dur = true;
      oturum.current = null;
      document.removeEventListener("visibilitychange", gorunum);
      bag?.kes();
      uyandir.current();
    };
  }, [uid, id, anahtar, ornek]);

  // Bağlıyken ekran kararmasın
  const bagli = d.durum === "bagli";
  useEffect(() => {
    if (!bagli) return undefined;
    let kilit = null;
    let bitti = false;
    const al = () =>
      !gizli() &&
      navigator.wakeLock?.request("screen").then(
        (l) => (bitti ? l.release() : (kilit = l)),
        () => {},
      );
    al();
    document.addEventListener("visibilitychange", al);
    return () => {
      bitti = true;
      document.removeEventListener("visibilitychange", al);
      kilit?.release().catch(() => {});
    };
  }, [bagli]);

  // is(oturum) → cihaza komut; bağlı değilse hata
  const komut = useCallback(async (is) => {
    if (!oturum.current) throw new Error("Cihaz bağlı değil");
    const r = await is(oturum.current);
    const bilgi = await oturum.current?.durum().catch(() => null);
    if (bilgi) setD((o) => ({ ...o, bilgi }));
    return r;
  }, []);
  const yenidenDene = useCallback(() => uyandir.current(), []);
  const bagliTut = useCallback((v) => void (tut.current = v), []);
  return { ...d, canliNok, komut, yenidenDene, bagliTut };
}

// Seçili günün kayıtları (gün: yerel gece yarısı, ms). Belgeler en çok 1 saatlik olduğundan bir önceki saatten başlanır.
export function useGun(uid, cihaz, gun) {
  const [k, setK] = useState({ gun: 0, id: "", l: [] });
  const { id, ornek } = cihaz || {};
  useEffect(() => {
    if (!id || ornek) return undefined;
    const son = gun + 86400000;
    return onSnapshot(
      query(collection(db, "users", uid, "ruzgarCihaz", id, "iz"), where("t0", ">=", gun - 3700000), where("t0", "<", son)),
      (s) => setK({ gun, id, l: s.docs.flatMap((x) => belgeNokta(x.data())).filter((p) => p.t >= gun && p.t < son).sort((a, b) => a.t - b.t) }),
      () => setK({ gun, id, l: [] }),
    );
  }, [uid, id, ornek, gun]);
  const [ornekSon] = useState(() => Date.now());
  if (ornek) {
    const son = ornekSon < gun + 86400000 ? ornekSon : gun + 57600000; // geçmiş günlerde 14-16 arası
    return ornekNoktalar(Math.max(gun, son - 7200000), son);
  }
  return k.gun === gun && k.id === id ? k.l : null;
}

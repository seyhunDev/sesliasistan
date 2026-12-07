// TYF sporcu listesi sunucu işleri (lib/tyfListe.js). Liste üst düzey tyfListe/p0…p7 belgelerinde (sicil'e göre 8 parça, her biri
// { kayit: { sicil: { ad, cinsiyet, dogumYili, bolge, kulup, clubId, lisans, durum } } }) durur: fark için 8 okuma yeter.
// Yalnız sunucu okur ve yazar (firestore.rules'ta eşleşme yok = kapalı). Gerçek kişi verisi: yalnız bu veritabanında.
// Onaylanan değişiklik hesabı olan kulübün sporcu listesine (orgs/{kulüp uid}/athletes) işlenir; hesap sonra açılırsa
// kulupHesap.js tyfdenAktar ile hepsi birden girer.
import { adUyar, sporcuAlanlari } from "@/lib/tyfListe";
import { kulupUid } from "./kulupHesap";

const PARCA = 8;
export const parcaOf = (sicil) => [...String(sicil)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % PARCA;
const ref = (db, i) => db.collection("tyfListe").doc(`p${i}`);

export async function tyfOku(db) {
  const snaps = await Promise.all(Array.from({ length: PARCA }, (_, i) => ref(db, i).get()));
  const kayit = {};
  for (const s of snaps) Object.assign(kayit, s.data()?.kayit || {});
  return kayit;
}

export async function tyfDurum(db) {
  const m = (await db.collection("tyfListe").doc("meta").get()).data() || {};
  return { at: m.at || "", n: m.n || 0, kulup: m.kulup || 0 };
}

const temiz = (y) => ({ ad: y.ad, cinsiyet: y.cinsiyet || "", dogumYili: y.dogumYili || "", bolge: y.bolge || "", kulup: y.kulup || "", clubId: y.clubId || "", lisans: y.lisans || "" });

// Onaylanan değişiklikler: [{ tur, sicil, yeni? }] → { n, kulube }
export async function tyfUygula(db, liste) {
  const { FieldPath, FieldValue } = await import("firebase-admin/firestore");
  const eski = await tyfOku(db);
  const parca = Array.from({ length: PARCA }, () => []); // [FieldPath, değer] çiftleri (sicil rakamla başlar)
  const isler = []; // { sicil, onceki, sonra }
  for (const d of liste) {
    const sicil = String(d?.sicil || "").replace(/[^\w-]/g, "").slice(0, 20);
    if (!sicil) continue;
    const onceki = eski[sicil] && eski[sicil].durum !== "cikti" ? eski[sicil] : null;
    if (d.tur === "cikti") {
      if (!onceki) continue;
      parca[parcaOf(sicil)].push(new FieldPath("kayit", sicil, "durum"), "cikti");
      isler.push({ sicil, onceki, sonra: null });
    } else if (d.yeni?.ad) {
      const sonra = { ...temiz(d.yeni), durum: "aktif" };
      parca[parcaOf(sicil)].push(new FieldPath("kayit", sicil), sonra);
      isler.push({ sicil, onceki, sonra });
    }
  }
  for (let i = 0; i < PARCA; i++) {
    if (!parca[i].length) continue;
    await ref(db, i).set({}, { merge: true });
    await ref(db, i).update(...parca[i]);
  }
  const kulube = await kulupleraUygula(db, isler);
  const yeni = await tyfOku(db);
  const aktif = Object.values(yeni).filter((x) => x.durum !== "cikti");
  await db.collection("tyfListe").doc("meta").set({ at: new Date().toISOString(), n: aktif.length, kulup: aktif.filter((x) => x.clubId).length, guncelleme: FieldValue.increment(1) }, { merge: true });
  return { n: isler.length, kulube };
}

// Kulübün sporcu listesine işle. isler: { sicil, onceki, sonra } (sonra null = listeden çıktı)
async function kulupleraUygula(db, isler) {
  const kulupler = new Set();
  for (const x of isler) {
    if (x.sonra?.clubId) kulupler.add(x.sonra.clubId);
    if (x.onceki?.clubId) kulupler.add(x.onceki.clubId);
  }
  let n = 0;
  for (const clubId of kulupler) {
    const uid = await kulupUid(db, clubId).catch(() => null);
    if (!uid) continue;
    n += await kulupSporcuYaz(db, uid, clubId, isler);
  }
  return n;
}

// Bir kulübün listesine TYF kayıtlarını yazar: aynı sicil varsa günceller, yoksa ad eşleşen (yarış listesinden gelmiş) sporcuya bağlar,
// o da yoksa ekler. Kulübü değişen ya da listeden çıkan sporcu bu kulüpte arşive alınır (silinmez). Kulübün düzelttiği ad ezilmez.
export async function kulupSporcuYaz(db, uid, clubId, isler) {
  const { Timestamp } = await import("firebase-admin/firestore");
  const col = db.collection("orgs").doc(uid).collection("athletes");
  const snap = await col.select("studentName", "tyfNo", "status").get();
  const liste = snap.docs.map((d) => ({ ref: d.ref, ad: d.get("studentName") || "", tyf: d.get("tyfNo") || "", status: d.get("status") || "" }));
  let n = 0;
  let b = db.batch();
  let say = 0;
  const yaz = async (fn) => {
    fn(b);
    n++;
    if (++say >= 400) {
      await b.commit();
      b = db.batch();
      say = 0;
    }
  };
  for (const { sicil, onceki, sonra } of isler) {
    const burada = sonra?.clubId === clubId;
    const vardi = liste.find((a) => a.tyf === sicil);
    if (burada) {
      const alan = sporcuAlanlari({ sicil, ...sonra });
      if (vardi) {
        const ad = onceki && vardi.ad === onceki.ad && sonra.ad !== onceki.ad ? { studentName: sonra.ad } : {};
        await yaz((bt) => bt.update(vardi.ref, { ...alan, ...ad, ...(vardi.status === "passive" && onceki?.clubId !== clubId ? { status: "active" } : {}) }));
        continue;
      }
      const es = liste.find((a) => !a.tyf && adUyar(sonra.ad, a.ad));
      if (es) {
        es.tyf = sicil;
        await yaz((bt) => bt.update(es.ref, alan)); // yarış listesindeki tam ad kalır
        continue;
      }
      const r = col.doc();
      liste.push({ ref: r, ad: sonra.ad, tyf: sicil, status: "active" });
      await yaz((bt) =>
        bt.set(r, { status: "active", currentClassId: "", currentCoachId: "", studentName: sonra.ad, studentBirthDate: null, sailNo: "", sinif: "", kaynak: "tyf", createdAt: Timestamp.now(), ...alan }),
      );
    } else if (vardi && vardi.status !== "passive") {
      vardi.status = "passive";
      await yaz((bt) => bt.update(vardi.ref, { status: "passive" }));
    }
  }
  if (say) await b.commit();
  return n;
}

// Kulüp hesabı açılınca: listedeki bütün kulüp sporcuları
export async function tyfdenAktar(db, uid, clubId) {
  const kayit = await tyfOku(db);
  const isler = Object.entries(kayit)
    .filter(([, x]) => x.clubId === clubId && x.durum !== "cikti")
    .map(([sicil, x]) => ({ sicil, onceki: x, sonra: x }));
  return isler.length ? kulupSporcuYaz(db, uid, clubId, isler) : 0;
}

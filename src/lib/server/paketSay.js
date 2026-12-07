// Ana hesabın sporcu sayısı (paket sınırı; lib/paket.js): orgs/{uid}/athletes belgeleri, arşivdekiler de sayılır.
// Kulüp hesabı (lib/server/kulupHesap.js; Seyhun 2026-12-07 "paketleri kulübe taşı"): yarış listelerinden gelen sporcular
// ücretsiz listede durur; pakette sayılan, kulübün antrenörlerine verdiği sporculardır (antrenorlar dolu). Antrenör ayrı paket saymaz.
export const sayOf = (db, uid, { kulup = false } = {}) => {
  const col = db.collection("orgs").doc(uid).collection("athletes");
  if (kulup) return col.select("antrenorlar").get().then((s) => s.docs.filter((d) => (d.get("antrenorlar") || []).length).length, () => 0);
  return col
    .count()
    .get()
    .then((s) => s.data().count, () => 0);
};

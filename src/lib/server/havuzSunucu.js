// Ortak sporcu havuzu sunucu işleri (lib/havuz.js): resmi kulüp listesi, kayıt ekleme ve antrenör bağı. Yönetici anahtarıyla yazar.
import { DIKILI, DIKILI_ID } from "@/lib/club";
import { DIKILI_GSB, TYF_CLUBS } from "@/lib/clubsTyf";
import { HAVUZ, havuzKey, poolRow } from "@/lib/havuz";

export async function clubsAll(db) {
  const base = [{ id: DIKILI_ID, ...DIKILI, tfId: DIKILI_GSB }, ...TYF_CLUBS.map(([id, tyfName, name]) => ({ id, name, tyfName }))];
  const snap = await db.collection("clubs").get().catch(() => null);
  const extra = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
  const ids = new Set(extra.map((c) => c.id));
  return [...extra, ...base.filter((c) => !ids.has(c.id))];
}

// Listeden toplu ekleme: aynı anahtar varsa yalnız eksik/yeni bilgi yazılır (antrenör bağı ve önceki yarışlar kalır)
export async function poolAdd(db, rows, raceId = "") {
  const { FieldValue } = await import("firebase-admin/firestore");
  const clubs = await clubsAll(db);
  const seen = new Map();
  for (const r of rows || []) {
    const x = poolRow(r, clubs);
    if (x?.key) seen.set(x.key, x.row);
  }
  let n = 0;
  const list = [...seen.entries()];
  for (let i = 0; i < list.length; i += 400) {
    const b = db.batch();
    for (const [key, row] of list.slice(i, i + 400)) {
      const data = { ...row, at: new Date().toISOString() };
      if (!data.sail) delete data.sail;
      if (!data.cls) delete data.cls;
      if (raceId) data.races = FieldValue.arrayUnion(String(raceId).slice(0, 60));
      b.set(db.collection(HAVUZ).doc(key), data, { merge: true });
      n++;
    }
    await b.commit();
  }
  // Hesabı olan kulüplerin sporcu listesine kendiliğinden (lib/server/kulupHesap.js; Seyhun 2026-12-07 kulüp sistemi)
  try {
    const { kuluplereAktar } = await import("./kulupHesap");
    await kuluplereAktar(db, list.map(([, row]) => row.clubId).filter(Boolean));
  } catch {}
  return n;
}

// Antrenör sporcu ekleyince: havuz anahtarı verildiyse o kayda, yoksa ad + kulüple (yoksa açılır) bağ yazılır
export async function poolLink(db, { uid, athleteId, name, clubText = "", clubId = "", sail = "", key = "" }) {
  if (key) {
    const ref = db.collection(HAVUZ).doc(String(key).slice(0, 140));
    if ((await ref.get()).exists) return ref.set({ by: { [uid]: athleteId } }, { merge: true });
  }
  const clubs = clubText && !clubId ? await clubsAll(db) : [];
  const x = poolRow({ name, club: clubText, clubId, sail }, clubs);
  if (!x?.key || !x.row.clubId) return null; // kulübü bilinmeyen elle kayıt havuza girmez
  const data = { ...x.row, by: { [uid]: athleteId }, at: new Date().toISOString() };
  if (!data.sail) delete data.sail;
  if (!data.cls) delete data.cls;
  return db.collection(HAVUZ).doc(x.key || havuzKey(name, clubId)).set(data, { merge: true });
}

// Antrenör sporcuyu listesinden silince yalnız kendi bağı kalkar
export async function poolUnlink(db, uid, athleteId) {
  const { FieldValue } = await import("firebase-admin/firestore");
  const snap = await db.collection(HAVUZ).where(`by.${uid}`, "==", String(athleteId)).limit(20).get();
  for (const d of snap.docs) await d.ref.update({ [`by.${uid}`]: FieldValue.delete() });
  return snap.size;
}

// Yarışın denemesi silinince (Seyhun 2026-12-07 "bu yarışla ilgili yaptığım her şeyi silmek istiyorum"): yalnız bu yarıştan gelen ve
// hiçbir antrenörün bağlamadığı kayıtlar silinir; başka yarışta da geçen ya da bağlanan kayıttan yalnız bu yarış düşer.
export async function poolDropRace(db, raceId) {
  const id = String(raceId || "").slice(0, 60);
  if (!id) return 0;
  const { FieldValue } = await import("firebase-admin/firestore");
  const snap = await db.collection(HAVUZ).where("races", "array-contains", id).limit(2000).get();
  let n = 0;
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = db.batch();
    for (const d of snap.docs.slice(i, i + 400)) {
      const x = d.data() || {};
      const only = (x.races || []).every((r) => r === id) && !Object.keys(x.by || {}).length;
      if (only) b.delete(d.ref);
      else b.update(d.ref, { races: FieldValue.arrayRemove(id) });
      n++;
    }
    await b.commit();
  }
  return n;
}

// Kulüp hesabı (Seyhun 2026-12-07 "önce kulüp kurulur, kulüp kendi antrenörlerini atar"; plan MPw1df6MxSQUgqmw9ZwVpR):
// Velora ana hesabı Admin › Kulüpler'de resmi listedeki kulübe hesap açar. Kulüp hesabı kendi alanı olan ana hesaptır
// (role owner, orgId = uid) ve profilinde kulupHesap = kulüp kimliği durur. Kullanıcı adı kısa ad (…@kullanici.sesliasistan.app),
// şifre burada üretilir. Şifre ŞİMDİLİK Velora ana hesabının alanında orgs/{admin}/kulupHesap/{kulüp} belgesinde durur ve Admin'de
// görünür (Seyhun: "şimdilik şifre de gözüksün, sonra gizleyeceğiz"); clubs/{id} herkese açık olduğu için oraya yazılmaz.
// Hesap açılınca TYF listesindeki kulüp sporcuları kulübün sporcu listesine (orgs/{uid}/athletes) girer (tyfSunucu.js). Yarış listeleri
// (havuz) artık kulübe sporcu eklemez (Seyhun 2026-12-07).
import { randomInt } from "node:crypto";
import { loginEmail, validUsername } from "@/lib/kinds";

const HARF = "abcdefghjkmnpqrstuvwxyz";
export const sifreUret = () => {
  const h = (n) => Array.from({ length: n }, () => HARF[randomInt(HARF.length)]).join("");
  return `${h(1).toUpperCase()}${h(4)}-${String(randomInt(1000, 10000))}`;
};

// Kulüp kimliğinden önerilen kullanıcı adı ("foca-yelken-ve-su-sporlari" → "foca-yelken-ve-su-spor"; en çok 30 harf)
export const kullaniciOner = (clubId) => String(clubId || "").replace(/[^a-z0-9-]/g, "").slice(0, 30).replace(/-+$/, "");

export const hesapRef = (db, adminOrg, clubId) => db.collection("orgs").doc(adminOrg).collection("kulupHesap").doc(clubId);

// Kulübün hesabı olan kullanıcı (yoksa null)
export async function kulupUid(db, clubId) {
  if (!clubId) return null;
  const s = await db.collection("users").where("kulupHesap", "==", clubId).limit(1).get();
  return s.empty ? null : s.docs[0].id;
}

// Hesap aç. club: { id, name }. kullanici: kullanıcı adı ya da e-posta. extra: profile eklenecek alanlar (başvuru kimliği, yetkili).
// Dönüş { hesap } ya da { error, status }
export async function kulupHesapAc(db, auth, { adminOrg, club, kullanici, extra = {} }) {
  if (!club?.id) return { error: "Kulüp yok.", status: 400 };
  const ref = hesapRef(db, adminOrg, club.id);
  const eski = (await ref.get()).data();
  if (eski?.uid) return { hesap: eski };
  if (await kulupUid(db, club.id)) return { error: "Bu kulübün hesabı var.", status: 409 };
  const k = String(kullanici || kullaniciOner(club.id)).trim().toLocaleLowerCase("tr-TR");
  if (k.includes("@") ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k) : !validUsername(k)) return { error: "Kullanıcı adı geçersiz (en az 3 harf; harf, rakam, nokta, tire).", status: 400 };
  const sifre = sifreUret();
  let user;
  try {
    user = await auth.createUser({ email: loginEmail(k), password: sifre, displayName: club.name || "", emailVerified: true });
  } catch (e) {
    if (e?.code === "auth/email-already-exists") return { error: "Bu kullanıcı adıyla bir hesap var.", status: 409 };
    return { error: "Hesap açılamadı.", status: 500 };
  }
  const at = new Date().toISOString();
  await db.collection("users").doc(user.uid).set({
    name: club.name || "",
    email: loginEmail(k),
    role: "owner",
    orgId: user.uid,
    sport: "sailing",
    clubId: club.id,
    clubAsked: true,
    kulupHesap: club.id,
    createdAt: at,
    ...extra,
  });
  const hesap = { uid: user.uid, kullanici: k, sifre, at, ad: club.name || "" };
  await ref.set(hesap);
  // Kulübün sporcuları TYF listesinden (sicil, lisans, doğum yılı; lib/server/tyfSunucu.js). Yarış listeleri artık sporcu eklemez.
  const { tyfdenAktar } = await import("./tyfSunucu");
  const n = await tyfdenAktar(db, user.uid, club.id).catch(() => 0);
  return { hesap: { ...hesap, sporcu: n } };
}

// Ana hesabın kendi sporcu listesi → kulüp hesabının listesi (Seyhun 2026-12-07 "kendi kulübümün lisanslı olmayan sporcularını da
// ekledim… dikili yelkene aktarmak istiyorum"). Ana hesaptaki kayıtlar değişmez, yalnız okunur. Daha önce aktarılan (anaId) ya da
// TYF'den gelmiş aynı sporcu (sicil ya da ad) yeniden açılmaz: kulüpteki kayıtta boş olan alanlar doldurulur, gizli soyad tam adla
// değişir. Gerisi yeni kayıt olur; TYF sicili ve lisansı olmayan sporcu kulüpte "Lisanssız" görünür. Dönüş { yeni, birlesen }
const ANADAN_ATLA = new Set(["antrenorlar", "havuz", "kaynak", "anaId"]);
export async function anadanAktar(db, kaynakOrg, uid) {
  if (!kaynakOrg || !uid || kaynakOrg === uid) return { yeni: 0, birlesen: 0 };
  const { adUyar } = await import("@/lib/tyfListe");
  const kaynak = await db.collection("orgs").doc(kaynakOrg).collection("athletes").get();
  const col = db.collection("orgs").doc(uid).collection("athletes");
  const hedef = (await col.get()).docs.map((d) => ({ ref: d.ref, x: d.data() || {} }));
  const bos = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);
  let yeni = 0;
  let birlesen = 0;
  let b = db.batch();
  let say = 0;
  const ekle = async (fn) => {
    fn(b);
    if (++say >= 400) {
      await b.commit();
      b = db.batch();
      say = 0;
    }
  };
  for (const d of kaynak.docs) {
    const src = Object.fromEntries(Object.entries(d.data() || {}).filter(([k]) => !ANADAN_ATLA.has(k)));
    const ad = String(src.studentName || "").trim();
    if (!ad) continue;
    const es =
      hedef.find((h) => h.x.anaId === d.id) ||
      (src.tyfNo && hedef.find((h) => h.x.tyfNo === src.tyfNo)) ||
      hedef.find((h) => !h.x.anaId && h.x.tyfNo && adUyar(h.x.studentName, ad)) ||
      hedef.find((h) => !h.x.anaId && String(h.x.studentName || "").toLocaleLowerCase("tr-TR") === ad.toLocaleLowerCase("tr-TR"));
    if (es) {
      const eksik = Object.fromEntries(Object.entries(src).filter(([k, v]) => !bos(v) && bos(es.x[k]) && k !== "status"));
      if (String(es.x.studentName || "").includes("*")) eksik.studentName = ad;
      if (!es.x.anaId) eksik.anaId = d.id;
      if (Object.keys(eksik).length) {
        Object.assign(es.x, eksik);
        await ekle((bt) => bt.update(es.ref, eksik));
        birlesen++;
      }
      continue;
    }
    const r = col.doc();
    const data = { ...src, anaId: d.id, kaynak: "ana" };
    hedef.push({ ref: r, x: data });
    await ekle((bt) => bt.set(r, data));
    yeni++;
  }
  if (say) await b.commit();
  return { yeni, birlesen };
}

// Yarış listelerinden (havuz) kulübe girmiş sporcuları siler (Seyhun 2026-12-07 "silelim, fazlalıklar olmasın"): kaynak "yaris" olup TYF
// sicili olmayan ve antrenöre verilmemiş kayıtlar. TYF'den gelen, kulübün elle eklediği ve ana hesaptan kopyalanan kayıtlara dokunmaz.
// Dönüş silinen sayı
export async function havuzTemizle(db, uid) {
  if (!uid) return 0;
  const snap = await db.collection("orgs").doc(uid).collection("athletes").where("kaynak", "==", "yaris").get();
  const sil = snap.docs.filter((d) => !d.get("tyfNo") && !(d.get("antrenorlar") || []).length);
  for (let i = 0; i < sil.length; i += 400) {
    const b = db.batch();
    for (const d of sil.slice(i, i + 400)) b.delete(d.ref);
    await b.commit();
  }
  return sil.length;
}

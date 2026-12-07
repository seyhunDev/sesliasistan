"use client";

// Yarış multimedya sayfasının kaydı (lib/raceLive.js): orgs/{org}/raceLive/{yarışId} belgesi (rüzgâr, startlar, fotoğraf/video künyeleri)
// ve sonuç belgesinden okunan bütün liste orgs/{org}/raceLive/{yarışId}/sheets/{belgeId} (genel sıralama; kulüp, doğum yılı, puan).
// Yarış belgesinden ayrı durur: yarış sayfası kaydedince bu alanlar ezilmez. Fotoğraf ve video Storage'da orgs/{org}/raceMedia/{id}
// (kural storage.rules: yalnız ana hesap). Fotoğraf 2048 px JPEG; video (en çok 2 dk) iPhone'un çektiği gibi (sesli) saklanır, çok büyükse küçültülür (prepRaceMedia).
import { FieldPath, arrayUnion, collection, deleteField, doc, getDoc, getDocs, onSnapshot, runTransaction } from "firebase/firestore";
import { readServer } from "@/lib/firebase/fastRead";
import { deleteDoc, setDoc, updateDoc } from "@/lib/firebase/write";
import { deleteObject, getDownloadURL, getStorage, ref as sref, uploadBytesResumable } from "firebase/storage";
import { app, db } from "@/lib/firebase/clientApp";
import { compressImage } from "@/lib/image";
import { cleanBuoys, cleanDays, cleanLive, cleanMedia, cleanStarts, cleanWind, cleanPlan, mergeOrder, mergeStarts, pickTimer } from "@/lib/raceLive";
import { cleanCards, cleanCourse, cleanObs } from "@/lib/raceCourse";
import { EV_V, cleanCourseShow, cleanEvOne, cleanShowTpl, cleanRounds, cleanScreen, cleanStream, entryPatch } from "@/lib/raceRounds";
import { cleanCamBy, cleanOnAir } from "@/lib/raceCams";
import { cleanSrcLive } from "@/lib/srcLive";
import { isVideoFile, shrinkVideo, videoMeta } from "@/features/fitness/fitMedia";

const VIDEO_SEC = 120;
const VIDEO_MAX = 58 * 1024 * 1024; // storage.rules raceMedia: 60 MB (Seyhun 2026-10-22: "60 MB kalsın, 80 saniyelik kaliteli video yeter")

// Video kalitesi (Seyhun 2026-10-22: "videolar niye kalitesiz, en az 1080p"; Storage sınırı 60 MB kalır): buluta giden kopyanın kalitesi,
// bu telefonda seçilir (Medya › Çekim). hi 1080p (varsayılan): 1920 px en çok 5 Mbit, uzun videoda 60 MB'a sığacak kadar düşer (80 sn'ye kadar
// tam, 2 dk ≈ 3,6 Mbit). lo 720p: 2,5 Mbit. iPhone kamerasının aslı telefonda çekildiği kalitede kalır (İndir).
export const VIDEO_Q = {
  hi: { px: 1920, cloud: 5_000_000, label: "1080p" },
  lo: { px: 1280, cloud: 2_500_000, label: "720p" },
};
const QKEY = "sa-cam-q";
export const readVideoQ = () => {
  try {
    return localStorage.getItem(QKEY) === "lo" ? "lo" : "hi";
  } catch {
    return "hi";
  }
};
export const saveVideoQ = (q) => {
  try {
    localStorage.setItem(QKEY, q);
  } catch {}
};
const live = (orgId, id) => doc(db, "orgs", orgId, "raceLive", id);
const store = () => {
  const s = getStorage(app);
  s.maxUploadRetryTime = 60e3;
  return s;
};
const mpath = (orgId, id) => `orgs/${orgId}/raceMedia/${id}`;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export async function loadLive(orgId, id) {
  const snap = await readServer(live(orgId, id)); // asılı bağlantıda sonsuz beklemez (lib/firebase/fastRead.js)
  return cleanLive(snap.exists() ? snap.data() : {});
}

// Medya sayfası (/media): bütün antrenman (ant-<planId>) ve yarış belgelerinin fotoğraf/video künyeleri. Dönüş [{ id, media }] (boşlar yok)
export async function loadAllMedia(orgId) {
  const snap = await getDocs(collection(db, "orgs", orgId, "raceLive"));
  return snap.docs.map((d) => ({ id: d.id, media: cleanMedia(d.data()?.media) })).filter((x) => x.media.length);
}
export const addWind = (orgId, id, w) => setDoc(live(orgId, id), { wind: arrayUnion(cleanWind([w])[0]) }, { merge: true });
export const saveWind = (orgId, id, list) => setDoc(live(orgId, id), { wind: cleanWind(list) }, { merge: true });
export const saveBuoys = (orgId, id, list) => setDoc(live(orgId, id), { buoys: cleanBuoys(list) }, { merge: true });
export const saveDays = (orgId, id, list) => setDoc(live(orgId, id), { days: cleanDays(list) }, { merge: true });
// Aynı anda iki telefon (Seyhun 2026-11-04): bu telefonun gördüğü son sunucu listesi (useLiveSync noteLive); yazmada sunucudakiyle birleşir
// (lib/raceLive mergeStarts / mergeOrder). İnternet yokken ya da birleştirme olmazsa eskisi gibi bütün liste yazılır.
const known = new Map();
export function noteLive(orgId, id, d) {
  known.set(`${orgId}/${id}`, { starts: cleanStarts(d?.starts), order: cleanPlan(d?.plan).order });
}
const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
async function mergeTx(orgId, id, field, mine, write) {
  const k = `${orgId}/${id}`;
  const base = known.get(k)?.[field];
  if (!base || !online()) return null;
  const out = await Promise.race([
    runTransaction(db, async (tx) => {
      const snap = await tx.get(live(orgId, id));
      const d = snap.exists() ? snap.data() : {};
      const srv = field === "starts" ? cleanStarts(d.starts) : cleanPlan(d.plan).order;
      const m = field === "starts" ? mergeStarts(base, mine, srv) : mergeOrder(base, mine, srv);
      write(tx, m);
      return m;
    }),
    new Promise((_, no) => setTimeout(() => no(new Error("yavaş")), 4000)),
  ]);
  known.set(k, { ...known.get(k), [field]: out });
  return out;
}
export async function saveStarts(orgId, id, list) {
  const mine = cleanStarts(list);
  const out = await mergeTx(orgId, id, "starts", mine, (tx, m) => tx.set(live(orgId, id), { starts: m }, { merge: true })).catch(() => null);
  if (!out) return setDoc(live(orgId, id), { starts: mine }, { merge: true });
}
export const savePlan = (orgId, id, plan) => setDoc(live(orgId, id), { plan: cleanPlan(plan) }, { merge: true });
// Yalnız değişen plan alanları (plan.<alan> bütünüyle): sunucunun siteden yazdığı daily/times/off/agenda ezilmesin
// (yarış sistemi haritası 2026-11-04 riski). Belge yoksa bütün plan yazılır.
export function savePlanKeys(orgId, id, plan, keys) {
  const p = cleanPlan(plan);
  const ks = keys.filter((k) => k in p);
  if (!ks.length) return Promise.resolve();
  const put = (order) => Object.fromEntries(ks.map((k) => [`plan.${k}`, k === "order" && order ? order : p[k]]));
  // bekleyen startlar: sunucudakiyle birleşir (aynı anda iki telefon)
  if (ks.includes("order"))
    return mergeTx(orgId, id, "order", p.order, (tx, m) => tx.update(live(orgId, id), put(m)))
      .catch(() => null)
      .then((out) => (out ? undefined : updateDoc(live(orgId, id), put()).catch(() => savePlan(orgId, id, plan))));
  return updateDoc(live(orgId, id), put()).catch(() => savePlan(orgId, id, plan));
}
// Bütün künye listesi (sporcu etiketi değişince)
export const saveMedia = (orgId, id, list) => setDoc(live(orgId, id), { media: cleanMedia(list) }, { merge: true });

// Seçilen ya da çekilen dosya → saklanacak hâl: { blob, type, kind }. onProg(0..1) küçültme ilerlemesi
// Kurallar (Seyhun 2026-10-20: "iPhone'un kendi kamerası"): fotoğraf 2048 px JPEG; video en çok 2 dakika, iPhone'un çektiği dosya
// olduğu gibi saklanır (ses, kalite ve yön korunur). Storage sınırını (60 MB) aşarsa 1280 px'e sesli küçültülür (video süresi kadar sürer).
export const RAW_MAX = 55 * 1024 * 1024;
export async function prepRaceMedia(file, onProg) {
  if (!isVideoFile(file)) {
    const img = await compressImage(file, 2048, 0.85);
    const bytes = Uint8Array.from(atob(img.base64), (ch) => ch.charCodeAt(0));
    return { blob: new Blob([bytes], { type: "image/jpeg" }), type: "image/jpeg", kind: "photo" };
  }
  const url = URL.createObjectURL(file);
  try {
    const v = await videoMeta(url);
    if (v.duration && isFinite(v.duration) && v.duration > VIDEO_SEC + 1) throw new Error("Video en çok 2 dakika olabilir. Daha kısa çek.");
    const dur = v.duration && isFinite(v.duration) ? Math.round(v.duration) : 0;
    const type = file.type || (/\.mov$/i.test(file.name || "") ? "video/quicktime" : "video/mp4");
    // big: buluta akışa uygun küçük kopyası gider (cloudCopy; yüklemeden hemen önce, sırada). Dosya telefonda hemen izlenir.
    const big = dur ? (file.size * 8) / dur > STREAM_BPS * 1.6 : file.size > 15 * 1024 * 1024;
    return { blob: file, type, kind: "video", dur, big };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Buluttaki video (Seyhun 2026-10-22: "datadan alınan videolar çok yavaş, YouTube gibi gösterirken yüklensin"): iPhone videosu saniyede
// 10-50 Mbit; denizde telefon interneti bunu oynatırken indiremiyor, oynatıcı bekliyordu. Buluta seçilen kalitede kopya gider (VIDEO_Q):
// inerken hemen oynar (MP4 parça parça yazılır), yükleme de kısalır. Aslı telefonda 7 gün (İndir). Küçültme video süresi kadar sürer;
// olmazsa sınırın altındaki aslı gider. onProg(0..1)
const STREAM_BPS = 2_500_000;
export async function cloudCopy(blob, type, onProg) {
  const url = URL.createObjectURL(blob);
  try {
    const v = await videoMeta(url);
    const q = VIDEO_Q[readVideoQ()];
    // Zaten o kalitede ve sınırın altındaysa aslı gider (yeniden kodlamak yalnız bozar)
    if (v.duration > 0 && (blob.size * 8) / v.duration <= q.cloud * 1.3 && blob.size <= RAW_MAX) return { blob, type };
    // 60 MB'a sığsın: süreye göre bit hızı (ses ve kap payı %12)
    const fit = v.duration > 0 ? Math.floor(((VIDEO_MAX * 8) / v.duration) * 0.88) - 128_000 : q.cloud;
    const small = await shrinkVideo(v, onProg, q.px, Math.min(q.cloud, fit), true);
    if (small.size > VIDEO_MAX) throw new Error("büyük");
    return { blob: small, type: small.type };
  } catch (e) {
    if (e.message !== "no-shrink") console.warn("[raceMedia] küçültülemedi", e);
    if (blob.size <= RAW_MAX) return { blob, type };
    throw new Error(/durdu/.test(e.message) ? "Video küçültülürken durdu. Ekran açıkken yeniden denenecek." : "Video çok büyük ve bu telefonda küçültülemedi. Daha kısa çek.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Paylaşmak için sessiz kopya (Seyhun 2026-10-20: "bazılarının sesini kapatmak isteyebilirim"): kayıttaki video sesli kalır.
// Telefon videoyu baştan oynatıp sessiz yeniden kaydeder (video süresi kadar sürer). onProg(0..1)
export async function mutedCopy(blob, onProg) {
  const url = URL.createObjectURL(blob);
  try {
    const v = await videoMeta(url);
    return await shrinkVideo(v, onProg, 1920, 6_000_000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Küçük resim (Seyhun 2026-10-21: "sürekli video yüklemesi olmasın"): listede videonun kendisi yerine ilk karesinden 480 px JPEG.
// Çekilince telefonda hazırlanır, dosyanın yanına `<id>-k` adıyla yüklenir. Olmazsa null (liste eskisi gibi videodan gösterir).
export async function posterOf(blob, kind) {
  const url = URL.createObjectURL(blob);
  try {
    const src = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("zaman")), 15000);
      const ok = (x) => (clearTimeout(t), res(x));
      const no = () => (clearTimeout(t), rej(new Error("açılamadı")));
      if (kind !== "video") {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = no;
        im.src = url;
        return;
      }
      // iPhone kamerasının büyük .mov dosyasında Safari veri yüklemeye başlamıyordu (küçük resim çıkmıyordu; Seyhun 2026-10-22):
      // load() çağrılır, üst bilgi gelince kareye gidilir; 1,5 sn'de kare gelmezse sessiz oynatıp durdurmak yüklemeyi başlatır
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.setAttribute("playsinline", "");
      v.preload = "auto";
      let asked = false;
      const seek = () => {
        if (asked) return;
        asked = true;
        v.onseeked = () => ok(v);
        v.currentTime = Math.min(0.3, (isFinite(v.duration) && v.duration > 0 ? v.duration : 1) / 2);
      };
      v.onloadedmetadata = seek;
      v.onloadeddata = seek;
      v.onerror = no;
      v.src = url;
      v.load();
      setTimeout(() => v.readyState < 2 && v.play().then(() => v.pause(), () => {}), 1500);
    });
    const w0 = src.videoWidth || src.naturalWidth;
    const h0 = src.videoHeight || src.naturalHeight;
    if (!w0 || !h0) return null;
    const k = Math.min(1, 480 / Math.max(w0, h0));
    const c = document.createElement("canvas");
    c.width = Math.round(w0 * k);
    c.height = Math.round(h0 * k);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", 0.72));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const tpath = (orgId, id) => `${mpath(orgId, id)}-k`;
async function putPoster(orgId, mid, poster) {
  if (!poster) return "";
  try {
    const r = sref(store(), tpath(orgId, mid));
    await uploadBytesResumable(r, poster, { contentType: "image/jpeg", cacheControl: "private, max-age=31536000" });
    return await getDownloadURL(r);
  } catch {
    return "";
  }
}

// Yükler ve yarışa yazar; künyeyi döndürür. at: çekildiği an (ISO); extra: start sayacına göre an (lib/raceLive.js momentOf)
export async function addRaceMedia(orgId, id, m, at, onProg, extra = null) {
  const mid = newId();
  const r = sref(store(), mpath(orgId, mid));
  // Küçük resim yüklemeyle aynı anda hazırlanır (önce yapılınca iPhone'da yükleme 10 sn'ye kadar %0'da bekliyordu; Seyhun 2026-10-22)
  const posterP = (m.posterP || posterOf(m.blob, m.kind)).catch(() => null); // posterP: MediaTab çekilir çekilmez başlattı
  // extra.ph: yalnız telefonda (büyük video): dosya yüklenmez, küçük resim ve künye yazılır
  if (!extra?.ph) {
    const task = uploadBytesResumable(r, m.blob, { contentType: m.type, cacheControl: "private, max-age=31536000" });
    await new Promise((res, rej) => task.on("state_changed", (s) => onProg?.(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0), rej, res));
  }
  const thumb = await putPoster(orgId, mid, await posterP);
  const meta = cleanMedia([{ id: mid, kind: m.kind, type: m.type, size: m.blob.size, url: extra?.ph ? "" : await getDownloadURL(r), at, thumb, ...extra }])[0];
  // Kayıt telefondaki Firestore önbelleğine hemen yazılır; sunucunun onayı zayıf bağlantıda uzun sürer, beklenmez (halka %100'de takılı
  // kalıyordu). Yazma arkada tamamlanır.
  const w = setDoc(live(orgId, id), { media: arrayUnion(meta) }, { merge: true });
  w.catch((e) => console.warn("[raceMedia] künye yazılamadı", e));
  await Promise.race([w, new Promise((res) => setTimeout(res, 3000))]);
  return meta;
}

// Telefonda duran videoyu sonradan buluta yükle: dosya künyenin yerine gider, künyede url olur, ph kalkar
export async function cloudMedia(orgId, id, meta, blob, type, onProg) {
  const r = sref(store(), mpath(orgId, meta.id));
  const task = uploadBytesResumable(r, blob, { contentType: type || meta.type, cacheControl: "private, max-age=31536000" });
  await new Promise((res, rej) => task.on("state_changed", (s) => onProg?.(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0), rej, res));
  const url = await getDownloadURL(r);
  const l = await loadLive(orgId, id);
  const next = l.media.map((x) => (x.id === meta.id ? { ...x, url, type: type || x.type, size: blob.size, ph: false } : x));
  await saveMedia(orgId, id, next);
  return cleanMedia(next).find((x) => x.id === meta.id) || null;
}

// rest: kalan liste (arrayRemove birebir aynı nesneyi ister; etiket alanı eklenince eski künyeler eşleşmez)
export async function dropRaceMedia(orgId, id, meta, rest) {
  await setDoc(live(orgId, id), { media: cleanMedia(rest) }, { merge: true });
  await deleteObject(sref(store(), mpath(orgId, meta.id))).catch(() => {});
  if (meta.thumb) await deleteObject(sref(store(), tpath(orgId, meta.id))).catch(() => {});
}

// Küçük resmi olmayan eski kayıt: dosya bir kez indirilir, küçük resim yapılıp yüklenir ve kayda yazılır. Küçük resmin adresini döndürür.
export async function backfillPoster(orgId, id, meta) {
  const res = await fetch(meta.url);
  if (!res.ok) return "";
  const thumb = await putPoster(orgId, meta.id, await posterOf(await res.blob(), meta.kind));
  if (!thumb) return "";
  const l = await loadLive(orgId, id);
  await saveMedia(orgId, id, l.media.map((x) => (x.id === meta.id ? { ...x, thumb } : x)));
  return thumb;
}

// Sonuç belgesinin bütün listesi (genel sıralama)
const sheets = (orgId, id) => collection(db, "orgs", orgId, "raceLive", id, "sheets");
export const saveSheet = (orgId, id, fileId, fleets) => setDoc(doc(sheets(orgId, id), fileId), { fleets, at: new Date().toISOString() });
export const dropSheetDoc = (orgId, id, fileId) => deleteDoc(doc(sheets(orgId, id), fileId)).catch(() => {});
export async function loadSheets(orgId, id) {
  const snap = await getDocs(sheets(orgId, id));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

// Yalnız yarışlar (startlar, dönüşler, cezalar) ve sayaç silinir; gruplar, program, medya, parkur kalır (Yarış Yönet › ⋯ › Yarışları sil)
export async function clearStarts(orgId, id) {
  await setDoc(live(orgId, id), { starts: [], rounds: {}, timer: { ...pickTimer({}), at: Date.now() } }, { mergeFields: ["starts", "rounds", "timer"] });
  const k = `${orgId}/${id}`;
  if (known.has(k)) known.set(k, { ...known.get(k), starts: [] });
}

// Denemeleri sıfırla: patch (lib/raceLive.js resetPatch) belgeye yazılır; media boşaltılıyorsa dosyalar da silinir
export async function resetLive(orgId, id, patch, media = []) {
  // mergeFields: her alan bütünüyle yazılır (rounds ve plan iç içe birleşmez, boşalır); günün grup listeleri de silinir
  // Ekran evreleri (courseShow.ev) sıfırlamada kalır (Seyhun 2026-11-05 "çıkarıyorum, bir dahaki sefer geri gelmiş"); silinen kayda bağlı görüntü düşer
  if (patch.courseShow && !patch.courseShow.ev) {
    const ev = (await getDoc(live(orgId, id)).catch(() => null))?.data()?.courseShow?.ev;
    if (ev && typeof ev === "object") {
      const keep = Object.fromEntries(Object.entries(ev).map(([k, e]) => [k, patch.media && e?.vid?.kind === "rec" ? { ...e, vid: null } : e]));
      patch = { ...patch, courseShow: { ...patch.courseShow, ev: keep } };
    }
  }
  await setDoc(live(orgId, id), patch, { mergeFields: Object.keys(patch) });
  await setDoc(doc(db, "orgs", orgId, "raceLive", id, "entries", "list"), { groups: {} }, { mergeFields: ["groups"] }).catch(() => {});
  // parkur ölçümleri (rüzgâr, konumlar, ayak açıları) silinir; parkur kartları ve seçili parkur kalır
  if (patch.stream) {
    const snap = await getDocs(collection(db, "orgs", orgId, "raceLive", id, "course")).catch(() => null);
    for (const d of snap?.docs || []) {
      const x = d.data() || {};
      await setDoc(d.ref, { ...(x.cards ? { cards: x.cards, sel: x.sel || "", cardAt: x.cardAt || "" } : {}), at: new Date().toISOString() }).catch(() => {});
    }
  }
  if (patch.media) for (const m of media) for (const p of [mpath(orgId, m.id), tpath(orgId, m.id)]) await deleteObject(sref(store(), p)).catch(() => {});
}

// Yarış silinince: fotoğraf/video dosyaları, sonuç listeleri, parkur günleri, kayıt listesi ve canlı kayıt (raceWipe.js çağırır)
export async function dropLive(orgId, id) {
  const l = await loadLive(orgId, id).catch(() => null);
  for (const m of l?.media || []) for (const p of [mpath(orgId, m.id), tpath(orgId, m.id)]) await deleteObject(sref(store(), p)).catch(() => {});
  for (const sub of ["sheets", "course", "entries"]) {
    const snap = await getDocs(collection(db, "orgs", orgId, "raceLive", id, sub)).catch(() => null);
    for (const d of snap?.docs || []) await deleteDoc(d.ref).catch(() => {});
  }
  await deleteDoc(live(orgId, id)).catch(() => {});
}

// Parkur analizi (lib/raceCourse.js): gün gün ayrı belge orgs/{org}/raceLive/{yarış}/course/{gün}; ölçümler arrayUnion ile eklenir
// (iki telefon aynı anda ekleyince biri kaybolmaz), konumlar ve silme tüm belgeyle yazılır
export const courseRef = (orgId, id, day) => doc(db, "orgs", orgId, "raceLive", id, "course", day);
export async function loadCourse(orgId, id, day) {
  const snap = await getDoc(courseRef(orgId, id, day));
  return cleanCourse(snap.exists() ? snap.data() : {});
}
export const addCourseObs = (orgId, id, day, o) => setDoc(courseRef(orgId, id, day), { obs: arrayUnion(cleanObs(o)), at: new Date().toISOString() }, { merge: true });
// Konumla girilen nokta (Seyhun 2026-11-03 "Buradayım"): pts.<ad> yazılır ya da silinir (p null); ölçümlere dokunmaz
export const saveCoursePt = (orgId, id, day, k, p) => setDoc(courseRef(orgId, id, day), { pts: { [k]: p ? { lat: p.lat, lon: p.lon, at: p.at } : deleteField() }, at: new Date().toISOString() }, { merge: true });
// Asistana bir cümlede söylenen birkaç ölçüm (ve orsa uzunluğu) tek yazımda
export const addCourseMany = (orgId, id, day, list, len = null) =>
  setDoc(courseRef(orgId, id, day), { ...(list.length ? { obs: arrayUnion(...list.map(cleanObs)) } : {}), ...(len ? { len } : {}), at: new Date().toISOString() }, { merge: true });
// Parkur kartları: yalnız kartlar ve seçili kart yazılır (ölçümlere dokunmaz)
// kartlar yarış boyu (raceLive.cards, lib/raceCourse.js withRaceCards); gün belgesine de yazılır (eski sürümler okur)
export const saveCards = (orgId, id, day, c) => {
  const k = cleanCards(c);
  const at = new Date().toISOString();
  return Promise.all([setDoc(live(orgId, id), { cards: { cards: k.cards, sel: k.sel, by: k.by, cardAt: at } }, { mergeFields: ["cards"] }), setDoc(courseRef(orgId, id, day), { cards: k.cards, sel: k.sel, by: k.by, cardAt: at }, { merge: true })]);
};
export const saveCourse = (orgId, id, day, c) => setDoc(courseRef(orgId, id, day), { ...cleanCourse(c), at: new Date().toISOString() });

// Canlı ekran (lib/raceRounds.js, Seyhun 2026-11-01): start başına şamandıra dönüşleri, ekranda oynayan kayıt, canlı yayın bağlantısı.
// Herkese açık sayfa bunları /api/canli üzerinden okur (Firestore kuralı değişmedi).
// base: telefonun yazmadan önce bildiği kayıt. Verilirse yalnız değişen noktalar yazılır (iki görevli aynı startın farklı şamandıralarına
// aynı anda yazarken birbirini silmez; Seyhun 2026-11-02 inceleme). Parkur değişince ya da base yoksa startın kaydı bütünüyle değişir.
// Kayıtta legs { "0": { s, t } } (Firestore iç içe diziyi reddeder: eski [[…]] biçimi hiç kaydedilemiyordu).
export function saveRounds(orgId, id, sid, entry, base = null) {
  const p = entryPatch(base, entry);
  if (p.all) return setDoc(live(orgId, id), { rounds: { [sid]: p.doc } }, { mergeFields: [new FieldPath("rounds", sid)] });
  const patch = { ...p.patch };
  if (p.drop.length) patch.pen = { ...(patch.pen || {}), ...Object.fromEntries(p.drop.map((s) => [s, deleteField()])) };
  if (!Object.keys(patch).length) return Promise.resolve();
  return setDoc(live(orgId, id), { rounds: { [sid]: patch } }, { merge: true });
}
export const saveScreen = (orgId, id, s) => setDoc(live(orgId, id), { screen: cleanScreen({ ...s, at: new Date().toISOString() }) }, { merge: true });
// Evre atamaları (ev) ve sabitlenen öğe (pin) burada yazılmaz: eski kopyayla başka ekranın seçimi ezilmesin (saveEvre, savePin alan alan yazar)
export const saveCourseShow = (orgId, id, c) => {
  const { ev: _e, pin: _p, evre: _v, ...rest } = cleanCourseShow(c);
  return setDoc(live(orgId, id), { courseShow: rest }, { merge: true });
};
// Tek evrenin görüntüsü + gösterilecekler + süre (Yayın › Ekran); yalnız courseShow.ev.<evre> değişir
export const saveEvre = (orgId, id, k, e) => setDoc(live(orgId, id), { courseShow: { ev: { [k]: cleanEvOne(e, k) } } }, { mergeFields: [new FieldPath("courseShow", "ev", k)] });
// Sayaç belgeye (/canli Start penceresi; sayacın sahibi Yayın sayfası olduğundan useLiveSync bu sayfada göndermez)
export const saveTimer = (orgId, id, t) => setDoc(live(orgId, id), { timer: { ...pickTimer(t), at: Date.now() } }, { merge: true });
// Senin evre listelerin (bütün yarışlar; raceRounds cleanShowTpl): orgs/{org}/yayinEkran/ev, evre evre yazılır
const showTplRef = (orgId) => doc(db, "orgs", orgId, "yayinEkran", "ev");
export const loadShowTpl = (orgId) => getDoc(showTplRef(orgId)).then((s) => cleanShowTpl(s.exists() ? s.data().ev : null));
export const saveShowTpl = (orgId, k, e) => setDoc(showTplRef(orgId), { ev: { [k]: { v: EV_V, items: e.items, sec: e.sec, side: e.side } } }, { mergeFields: [new FieldPath("ev", k)] });
// Elle seçilen evre; boş = kendiliğinden (yarışın durumuna göre)
export const saveEvreMan = (orgId, id, k) => setDoc(live(orgId, id), { courseShow: { evre: k || "" } }, { merge: true });
// Elle sabitlenen öğe; boş = otomatik (sesle açılan "one" da kalkar)
export const savePin = (orgId, id, item) => setDoc(live(orgId, id), { courseShow: { pin: item || "", ...(item ? {} : { one: "" }), scene: "" } }, { merge: true });
// Ekrandaki yarış (sid boş = en son başlayan) ve kameraların grupları (alan bütün yazılır: çözülen grup silinir)
export const saveOnAir = (orgId, id, o) => setDoc(live(orgId, id), { onAir: cleanOnAir(o) }, { merge: true });
export const saveCamBy = (orgId, id, m) => setDoc(live(orgId, id), { camBy: cleanCamBy(m) }, { mergeFields: ["camBy"] });
// Yayında olan kaynaklar { id: son görülme } (lib/srcLive.js; alan bütün yazılır)
export const saveSrcLive = (orgId, id, m) => setDoc(live(orgId, id), { srcLive: cleanSrcLive(m) }, { mergeFields: ["srcLive"] });
// s: { url, drone } (eski çağrı yalnız bağlantı yazısı verir)
// Görüntü kaynakları (antrenman ekranının Kamera'sı; cleanLive stream'i taşımaz)
export const loadStream = async (orgId, id) => cleanStream((await getDoc(live(orgId, id))).data()?.stream);
export const saveStream = (orgId, id, s) => setDoc(live(orgId, id), { stream: cleanStream(typeof s === "string" ? { url: s } : s) }, { merge: true });
// Dönüşleri canlı dinle (Yayın sayfası: başka telefondan girilen dönüşler hemen görünür; aynı belgeyi useLiveSync de dinler, okuma ortak)
export function watchRounds(orgId, id, cb) {
  return onSnapshot(
    live(orgId, id),
    (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      const d = snap.exists() ? snap.data() : {};
      cb({ rounds: cleanRounds(d.rounds), screen: cleanScreen(d.screen), stream: cleanStream(d.stream), timer: d.timer || null, camBy: cleanCamBy(d.camBy), onAir: cleanOnAir(d.onAir), srcLive: cleanSrcLive(d.srcLive) });
    },
    () => {},
  );
}
export async function loadRoundsOf(orgId, id) {
  const snap = await readServer(live(orgId, id));
  const d = snap.exists() ? snap.data() : {};
  return { ...cleanLive(d), timer: d.timer || null, rounds: cleanRounds(d.rounds), screen: cleanScreen(d.screen), stream: cleanStream(d.stream), courseShow: cleanCourseShow(d.courseShow), camBy: cleanCamBy(d.camBy), onAir: cleanOnAir(d.onAir), srcLive: cleanSrcLive(d.srcLive), cards: d.cards || null };
}

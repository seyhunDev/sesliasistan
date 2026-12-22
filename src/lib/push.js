// Plan hatırlatma bildirimleri (Web Push): izin, bu cihazın aboneliği ve ayarların kaydı.
// Ayarlar users/{uid} belgesinde: reminders { on, lead, tz } ve push { <cihaz>: abonelik }.
import { deleteField, doc, getDoc } from "firebase/firestore";
import { setDoc, updateDoc } from "@/lib/firebase/write";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { isIOS } from "@/lib/speech/detect";
import { isNativeApp, nativePermission, nativePushReady, nativeToken } from "@/lib/nativePush";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

// Android uygulamasında (nativePush.js) Web Push yok, Firebase Cloud Messaging var
export const pushSupported = () =>
  isNativeApp() || (typeof window !== "undefined" && window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window);
// iPhone'da bildirim yalnızca ana ekrana eklenen uygulamada çalışır
export const isStandalone = () => typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true);
export const needsInstall = () => isIOS() && !isStandalone();
export const pushConfigured = () => isNativeApp() || !!KEY;

const toKey = (s) => {
  const raw = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
// Cihaz anahtarı: aboneliğin adresinden kısa bir kimlik
const deviceKey = (endpoint) => {
  let h = 0;
  for (const ch of endpoint) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return `d${(h >>> 0).toString(36)}`;
};
const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Istanbul";
  } catch {
    return "Europe/Istanbul";
  }
};

async function currentSub() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

// Kayıtlı ayar + bu cihaz abone mi
export async function loadReminders(uid) {
  const snap = await getDoc(doc(db, "users", uid)).catch(() => null);
  const data = snap?.exists() ? snap.data() : {};
  let here = false;
  if (isNativeApp()) {
    const tok = (await nativePushReady()) && (await nativePermission(false).catch(() => "")) === "granted" ? await nativeToken().catch(() => "") : "";
    here = !!(tok && data.push?.[deviceKey(tok)]);
  } else if (pushSupported() && Notification.permission === "granted") {
    const sub = await Promise.race([currentSub(), new Promise((r) => setTimeout(() => r(null), 3000))]).catch(() => null);
    here = !!(sub && data.push?.[deviceKey(sub.endpoint)]);
  }
  return { on: !!data.reminders?.on, lead: data.reminders?.lead || 60, here };
}

// Profil alanları: güvenlik kuralı rol ve işletmenin değişmemesini ister, bu yüzden hep mevcut değerler yazılır
const ids = (p) => ({ role: p.role || "owner", orgId: p.orgId || p.uid });

// Bildirimleri aç: izin ister, bu cihazı abone yapar, ayarı kaydeder. p: profil { uid, role, orgId }
// Bu cihazda kullanıcı bildirimleri kapattı mı (izin açık kalsa da yeniden abone yapılmaz)
const OFF = "sa_push_off";
const offHere = () => {
  try {
    return localStorage.getItem(OFF) === "1";
  } catch {
    return false;
  }
};
const setOffHere = (v) => {
  try {
    if (v) localStorage.setItem(OFF, "1");
    else localStorage.removeItem(OFF);
  } catch {}
};

const subEntry = (j) => ({ endpoint: j.endpoint, keys: j.keys, at: new Date().toISOString(), ua: navigator.userAgent.slice(0, 120) });
const fcmEntry = (token) => ({ fcm: token, app: window.Capacitor?.getPlatform?.() === "ios" ? "ios" : "android", at: new Date().toISOString(), ua: navigator.userAgent.slice(0, 120) });

// Uygulama her açılışta: izin verilmişse bu cihazın aboneliğini kontrol eder; yoksa oluşturur, kayıtta yoksa ya da
// değiştiyse yeniden yazar. Ana ekrana yeniden ekleme ya da iPhone'un aboneliği yenilemesi bildirimleri sessizce
// kesiyordu (eski abonelik silinir, yenisi kaydedilmezdi). Sonuç: "ok" | "saved" | "skip"
// Aboneliği başka hesaplardan siler (aynı telefonda önce başka hesapla girildiyse); oturum başına bir kez
const CLAIM = "sa_push_claim";
function claimPush(j) {
  try {
    if (sessionStorage.getItem(CLAIM) === j.endpoint) return;
    sessionStorage.setItem(CLAIM, j.endpoint);
  } catch {}
  authFetch("/api/push-claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: deviceKey(j.endpoint), endpoint: j.endpoint }) }).catch(() => {});
}
// Bu cihazın son bilinen bildirim anahtarı (çıkışta beklemeden silinebilsin; iPhone/Android anahtarı almak saniyeler sürebiliyor)
const DEV = "sa_push_dev";
const remember = (v) => {
  try {
    if (v) localStorage.setItem(DEV, JSON.stringify(v));
  } catch {}
};
const remembered = () => {
  try {
    return JSON.parse(localStorage.getItem(DEV) || "null");
  } catch {
    return null;
  }
};
const devBody = (d) => (d?.fcm ? { key: deviceKey(d.fcm), fcm: d.fcm } : d?.endpoint ? { key: deviceKey(d.endpoint), endpoint: d.endpoint } : null);
const claimCall = (body) => authFetch("/api/push-claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// Giriş yapan hesap bu telefonda bildirimi açmamış olsa da (izin yok, "bu cihazda kapalı") telefon önceki hesaplardan
// çıkarılır: ana hesaptan çıkıp sporcu hesabıyla girilen telefona ana hesabın bildirimleri gelmeye devam ediyordu
// (Seyhun 2026-12-22). Oturum başına bir kez; izin istemez, yeni abonelik açmaz.
const RELEASE = "sa_push_release";
async function releaseHere() {
  try {
    if (sessionStorage.getItem(RELEASE)) return;
    sessionStorage.setItem(RELEASE, "1");
  } catch {}
  let dev = null;
  if (isNativeApp()) {
    const tok = (await nativePushReady()) && (await nativePermission(false).catch(() => "")) === "granted" ? await Promise.race([nativeToken(), new Promise((r) => setTimeout(() => r(""), 5000))]).catch(() => "") : "";
    if (tok) dev = { fcm: tok };
  } else if (pushSupported()) {
    const sub = await Promise.race([currentSub(), new Promise((r) => setTimeout(() => r(null), 3000))]).catch(() => null);
    if (sub) dev = { endpoint: sub.endpoint };
  }
  dev ||= remembered();
  const body = devBody(dev);
  if (body) await claimCall({ ...body, release: true }).catch(() => {});
}

// Android uygulaması: aynı telefonun anahtarını başka hesaplardan siler
function claimFcm(token) {
  try {
    if (sessionStorage.getItem(CLAIM) === token) return;
    sessionStorage.setItem(CLAIM, token);
  } catch {}
  authFetch("/api/push-claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: deviceKey(token), fcm: token }) }).catch(() => {});
}

// Android ve iPhone uygulaması: izin verilmişse (ask: yoksa iste) anahtarı alıp kaydeder
async function syncNative(p, ask, lead) {
  if (!(await nativePushReady())) throw Object.assign(new Error(window.Capacitor?.getPlatform?.() === "ios" ? "Bu iPhone uygulamasında bildirim kurulu değil." : "Bu uygulama sürümünde bildirim yok; yeni APK'yı kur."), { code: "unsupported" });
  const perm = await nativePermission(ask);
  if (perm !== "granted") {
    if (ask) throw Object.assign(new Error("Bildirim izni verilmedi."), { code: "denied" });
    return "skip";
  }
  const token = await nativeToken();
  remember({ fcm: token });
  const key = deviceKey(token);
  const data = (await getDoc(doc(db, "users", p.uid))).data() || {};
  if (!ask && data.push?.[key]?.fcm === token && data.reminders?.on) {
    claimFcm(token);
    return "ok";
  }
  await setDoc(doc(db, "users", p.uid), { ...ids(p), reminders: { on: true, ...(lead ? { lead } : {}), tz: tz() }, push: { [key]: fcmEntry(token) } }, { merge: true });
  claimFcm(token);
  return "saved";
}

export async function syncPush(p) {
  if (p?.uid) releaseHere().catch(() => {});
  if (p?.uid && isNativeApp()) return offHere() ? "skip" : syncNative(p, false).catch(() => "skip");
  if (!p?.uid || !KEY || !pushSupported() || Notification.permission !== "granted" || offHere()) return "skip";
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(KEY) }));
  const j = sub.toJSON();
  remember({ endpoint: j.endpoint });
  const key = deviceKey(j.endpoint);
  const data = (await getDoc(doc(db, "users", p.uid))).data() || {};
  const saved = data.push?.[key];
  if (saved && saved.keys?.p256dh === j.keys?.p256dh && saved.keys?.auth === j.keys?.auth && data.reminders?.on) {
    claimPush(j);
    return "ok";
  }
  await setDoc(doc(db, "users", p.uid), { ...ids(p), reminders: { on: true, tz: tz() }, push: { [key]: subEntry(j) } }, { merge: true });
  claimPush(j);
  return "saved";
}

export async function enableReminders(p, lead) {
  const uid = p.uid;
  if (isNativeApp()) {
    setOffHere(false);
    try {
      sessionStorage.removeItem(CLAIM);
    } catch {}
    await syncNative(p, true, lead);
    return;
  }
  if (!pushSupported()) throw Object.assign(new Error("Bu tarayıcı bildirimleri desteklemiyor."), { code: "unsupported" });
  if (!KEY) throw Object.assign(new Error("Bildirim anahtarı tanımlı değil."), { code: "config" });
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw Object.assign(new Error("Bildirim izni verilmedi."), { code: "denied" });
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(KEY) }));
  const j = sub.toJSON();
  remember({ endpoint: j.endpoint });
  setOffHere(false);
  await setDoc(
    doc(db, "users", uid),
    {
      ...ids(p),
      reminders: { on: true, lead, tz: tz() },
      push: { [deviceKey(j.endpoint)]: subEntry(j) },
    },
    { merge: true },
  );
  try {
    sessionStorage.removeItem(CLAIM);
  } catch {}
  claimPush(j);
}

export async function setLead(p, lead) {
  await setDoc(doc(db, "users", p.uid), { ...ids(p), reminders: { lead, tz: tz() } }, { merge: true });
}

// Bu cihazda kapat (diğer cihazlar etkilenmez); hiç cihaz kalmazsa hatırlatma tamamen kapanır
export async function disableReminders(p) {
  const native = isNativeApp();
  const sub = !native && pushSupported() ? await currentSub().catch(() => null) : null;
  const ref = doc(db, "users", p.uid);
  setOffHere(true);
  if (native) {
    const tok = (await nativePushReady()) ? await nativeToken().catch(() => "") : "";
    if (tok) await updateDoc(ref, { [`push.${deviceKey(tok)}`]: deleteField() }).catch(() => {});
  } else if (sub) {
    await updateDoc(ref, { [`push.${deviceKey(sub.endpoint)}`]: deleteField() }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  const left = Object.keys((await getDoc(ref)).data()?.push || {}).length;
  if (!left) await setDoc(ref, { ...ids(p), reminders: { on: false } }, { merge: true });
}

// Çıkışta: bu cihaz eski hesabın bildirimlerini artık almaz (anahtarı hesaptan silinir; web'de abonelik de kalkar).
// "Bu cihazda kapalı" tercihi değişmez; sonra giren hesap bildirimi açıksa cihaz ona yeniden bağlanır.
export async function forgetDevicePush(uid) {
  if (!uid) return;
  const ref = doc(db, "users", uid);
  // Önce sunucu siler (hızlı, telefonun yazma kuyruğuna bağlı değil): son bilinen anahtar. Sonra aşağıdaki yerel yol da dener.
  const known = devBody(remembered());
  if (known) await claimCall({ ...known, forget: true }).catch(() => {});
  try {
    if (isNativeApp()) {
      const tok = (await nativePushReady()) ? await nativeToken().catch(() => "") : "";
      if (tok) await updateDoc(ref, { [`push.${deviceKey(tok)}`]: deleteField() });
    } else if (pushSupported()) {
      const sub = await currentSub().catch(() => null);
      if (sub) {
        await updateDoc(ref, { [`push.${deviceKey(sub.endpoint)}`]: deleteField() }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
    }
  } catch {}
}

// Bu cihaza deneme bildirimi
export async function testPush() {
  let body;
  if (isNativeApp()) {
    // Neden olmadığı açık söylenir (iPhone kurulumu 2026-10-24: "Bu cihaz abone değil" hangi adımın eksik olduğunu göstermiyordu)
    if (!(await nativePushReady())) throw new Error(window.Capacitor?.getPlatform?.() === "ios" ? "Bu cihaz abone değil: uygulamada Firebase ayarı (GoogleService-Info.plist) yok." : "Bu cihaz abone değil: bu APK bildirimsiz.");
    if ((await nativePermission(false)) !== "granted") throw new Error("Bu cihaz abone değil: bildirim izni yok (Ayarlar › Bildirimler'i aç).");
    const tok = await nativeToken().catch((e) => {
      throw new Error(`Bu cihaz abone değil: anahtar alınamadı (${e?.message || e}).`);
    });
    if (!tok) throw new Error("Bu cihaz abone değil: anahtar boş geldi.");
    body = { fcm: tok };
  } else {
    const sub = await currentSub();
    if (!sub) throw new Error("Bu cihaz abone değil.");
    body = { subscription: sub.toJSON() };
  }
  const res = await authFetch("/api/push-test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Deneme bildirimi gönderilemedi.");
}

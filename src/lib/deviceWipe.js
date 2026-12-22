"use client";

// Cihazda kalan uygulama verisini silme (Seyhun 2026-12-18: "telefona neler yükleniyor, bunlar temizlenmeli").
// İki yerden çağrılır:
// - Çıkış (lib/auth.js logout): bu hesaba ait her şey gider; bir sonraki kişi eski hesabın kopyasını görmez.
// - Ayarlar › Telefondaki veriler › "Hepsini sil" (oturum açıkken): yalnız kopyalar (önbellek) gider, ayarlar kalır.
// Silinmeyen tek şey bu cihazda olup buluta henüz gitmemiş olanlar: yüklenmeyi bekleyen medya, gönderilmemiş yarış evrakı,
// özetlenmemiş toplantı kaydı (silinirse kaybolur). Firestore'un gönderilmemiş yazısı varsa onun kopyası da silinmez.
// Kalıcı liste ve hangi verinin nerede durduğu: notlar/yeni/2026-12-18-cihaz-verisi-temizleme.md

import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { clearKept } from "@/features/raceMedia/pendingStore";
import { dropRaceFile, listRaceFiles } from "@/features/athletes/raceFiles";
import { clearWarm } from "@/lib/warmStart";
import { iosApp, setIosBadge, showTimer, syncAlarms, widgetData } from "@/lib/nativeIos";

// Çıkışta da kalan cihaz tercihleri: dil, açık/koyu, yazı boyu, Velora Sailing'e dönüş adresi
export const KEEP_LOCAL = ["sa-lang", "sa-theme", "sa-size", "velora.sailingReturn", "sa_push_dev"];
// Yalnız bu cihazdaki, henüz gönderilmemiş kayıtlar (yönetimi kendi dosyalarında)
export const KEEP_DBS = ["sa-race-media", "sa-meetings", "sa-race-docs"];
// Firebase oturumu (signOut kendisi temizler) ve Velora'nın Firestore önbelleği (dropFirestoreCache siler; açıkken silinemez)
const FIREBASE_DB = /^(firebaseLocalStorageDb$|firestore\/\[DEFAULT\]\/)/;

// Çıkışta silinecek localStorage anahtarları (KEEP_LOCAL dışındaki hepsi)
export const localToDrop = (keys) => keys.filter((k) => !KEEP_LOCAL.includes(k));
// Çıkışta tümüyle silinecek IndexedDB veritabanları
export const dbsToDrop = (names) => names.filter((n) => n && !KEEP_DBS.includes(n) && !FIREBASE_DB.test(n));

const within = (p, ms) => Promise.race([p.then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), ms))]);

// Firestore'un gönderilmemiş yazısı ≤ms içinde giderse true (çıkıştan önce; sonra izin kalmaz)
export const writesSent = (ms = 5000) => within(waitForPendingWrites(db), ms);

// Firestore'un telefondaki kopyası (en çok 40 MB). Sonra db kullanılamaz: çağıran sayfayı yeniler.
export async function dropFirestoreCache() {
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
    return true;
  } catch {
    return false;
  }
}

// Önbellekler: uygulama dosyaları (sw.js), İngilizce cümle sesleri (en-tts), plan önbelleği, 7 gün tutulan yarış medyası,
// evrak/talimat kopyaları (eklenen ":extra" evrak gönderilmemişse kalır), anında açılış kopyası
export async function dropCopies() {
  try {
    if (typeof caches !== "undefined") for (const k of await caches.keys()) await caches.delete(k);
  } catch {}
  await clearKept();
  for (const r of await listRaceFiles().catch(() => [])) if (!/:extra$/.test(String(r.id))) await dropRaceFile(r.id);
  clearWarm();
}

// Çıkışta: önbellekler + tüm yerel kayıtlar (tercihler hariç) + iPhone widget'ı, kilit ekranı sayacı, alarmlar, simge sayısı
export async function wipeForLogout() {
  await dropCopies();
  try {
    for (const k of localToDrop(Object.keys(localStorage))) localStorage.removeItem(k);
  } catch {}
  try {
    sessionStorage.clear();
  } catch {}
  try {
    const list = (await indexedDB.databases?.()) || [];
    for (const n of dbsToDrop(list.map((d) => d.name))) indexedDB.deleteDatabase(n);
  } catch {}
  widgetData({ plans: [] }); // widget boş görünür (eski hesabın planı, rüzgârı, parası kalmaz)
  showTimer(null);
  if (iosApp()) await within(syncAlarms([]), 3000); // iPhone'da kurulu plan alarmları kalkar
  setIosBadge(0);
}

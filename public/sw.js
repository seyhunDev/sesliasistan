// Sesli Asistan service worker: çevrimdışı açılış + plan hatırlatma bildirimleri.
// Önbellek yalnızca yayında açık (?dev=1 ile kaydedilirse kapalı; geliştirmede eski dosya sorunu olmasın).
const VERSION = "sa-v18";
const PAGES_CACHE = `${VERSION}-pages`;
const STATIC_CACHE = `${VERSION}-static`;
const PAGES = ["/", "/plans", "/tasks", "/notes", "/receipts", "/calendar", "/schedule", "/staff", "/ruzgar", "/login"];
const CACHE_ON = !new URL(self.location).searchParams.has("dev");
const NAV_TIMEOUT = 4000; // kayıtlı kopyası olmayan sayfada ağ bu sürede cevap vermezse çevrimdışı yazısı

// Sayfayı ve içindeki /_next/static dosyalarını önbelleğe alır (diğer sayfalar da internetsiz açılabilsin)
async function cachePage(path) {
  const res = await fetch(path, { cache: "reload", credentials: "same-origin" });
  if (!res.ok || res.redirected) return;
  const pages = await caches.open(PAGES_CACHE);
  await pages.put(path, res.clone());
  const html = await res.text();
  const assets = new Set([...html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)].map((m) => m[0]));
  const stat = await caches.open(STATIC_CACHE);
  await Promise.all(
    [...assets].map(async (u) => {
      if (await stat.match(u)) return;
      const r = await fetch(u).catch(() => null);
      if (r?.ok) await stat.put(u, r);
    }),
  );
}

self.addEventListener("install", (e) => {
  e.waitUntil((CACHE_ON ? Promise.all(PAGES.map((p) => cachePage(p).catch(() => {}))) : Promise.resolve()).then(() => self.skipWaiting()));
});

// İngilizce ses önbelleği "en-tts" (features/words/WordView.jsx) sürümden bağımsızdır, yeni sürümde silinmez
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== "en-tts" && (!k.startsWith(VERSION) || !CACHE_ON)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));

self.addEventListener("fetch", (e) => {
  if (!CACHE_ON) return;
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Değişmeyen dosyalar (adında sürüm var): önce önbellek
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")) {
    e.respondWith(
      caches.open(STATIC_CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Sayfalar (Seyhun 2026-11-04 "Mac'te uygulama açılırken beyaz ekran"): kayıtlı kopya varsa HEMEN o açılır, ağdan gelen yeni
  // sayfa arkada kaydedilir (bir sonraki açılışta o). Eskiden önce ağ bekleniyordu (en çok 4 sn): sunucu yavaş ya da uykudaysa
  // o süre boyunca ekran bomboş (beyaz) kalıyordu. Yeni sürüm yayınlandıysa uygulama yine kendini yeniler (lib/newVersion.js),
  // eski kod parçası bulunamazsa sayfa kopyası silinip sunucudan yeniden açılır (lib/crash.js reloadOnce).
  if (req.mode === "navigate") {
    const path = url.pathname;
    e.respondWith(
      (async () => {
        const pages = await caches.open(PAGES_CACHE);
        const net = fetch(req).then((res) => {
          if (res.ok && !res.redirected) pages.put(path, res.clone());
          return res;
        });
        const hit = await pages.match(path);
        if (hit) {
          e.waitUntil(net.catch(() => {}));
          return hit;
        }
        try {
          return await Promise.race([net.then((r) => r.clone()), timeout(NAV_TIMEOUT)]);
        } catch {
          // Kayıtlı kopya yok: ağ yavaşsa beklemeye devam edilir (eskiden 4 sn'de "İnternet bağlantısı yok" çıkıyordu)
          const late = await net.catch(() => null);
          if (late) return late.clone();
          // Güncellemeden hemen sonra (Seyhun 2026-11-26 "güncelleme sonrası internet kaybı, otomatik bağlanmıyor"): sayfa kopyaları
          // silinip yeniden açılırken ilk istek düşebiliyor. Önce iki kez daha denenir; olmazsa yazı çıkar ve sayfa birkaç saniyede bir
          // siteyi yoklayıp ulaşınca kendiliğinden açılır ("online" olayı internet hiç gitmediyse gelmez, eskiden bekleyip kalıyordu).
          for (const wait of [1200, 2500]) {
            await new Promise((r) => setTimeout(r, wait));
            const again = await fetch(req).catch(() => null);
            if (again?.ok) {
              if (!again.redirected) pages.put(path, again.clone());
              return again;
            }
          }
          return new Response(
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Çevrimdışı</title><body style="font-family:system-ui;background:#0b0b0c;color:#f4f4f5;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px"><div><h1 style="font-size:20px">İnternete bağlanılamadı</h1><p style="color:#a1a1aa">Bağlantı gelince kendiliğinden açılır.</p><button onclick="location.reload()" style="margin-top:12px;padding:12px 24px;border:0;border-radius:999px;background:#d4ff3a;color:#111;font-size:16px">Yeniden dene</button></div><script>var go=0;function t(){if(go||navigator.onLine===false)return;fetch("/manifest.webmanifest?t="+Date.now(),{cache:"no-store"}).then(function(r){if(r.ok){go=1;location.reload()}},function(){})}addEventListener("online",t);document.addEventListener("visibilitychange",function(){document.visibilityState==="visible"&&t()});setInterval(t,3000);setTimeout(t,1000)</script>',
            { headers: { "content-type": "text/html; charset=utf-8" } },
          );
        }
      })(),
    );
  }
});

// ---- Bildirimler ----
// iPhone, push geldiğinde bildirim gösterilmezse (işleyici hata verirse ya da çok uzun sürerse) kendi İngilizce
// standart metnini yazar ("This website has been updated in the background"). Bu yüzden: önce bildirim gösterilir,
// hiçbir adım hata fırlatmaz, yan işler (simge sayısı, "iletildi" onayı) kısa süreyle sınırlıdır.
const FALLBACK = { body: "Yeni bildirimin var" };
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]).catch(() => {});

function readPush(e) {
  try {
    const d = e.data ? e.data.json() : null;
    if (d && typeof d === "object") return d;
  } catch {}
  try {
    const t = e.data?.text();
    if (t) return { body: t };
  } catch {}
  return {};
}

async function onPush(e) {
  const d = readPush(e);
  // İki satır (Seyhun 2026-11-29): kalın başlıkta ne olduğu ("Yeni antrenman"), altında ayrıntı ("Yarın 16:00 · Liman").
  // Telefon üstte yalnız uygulama adını ekler. Android uygulaması (FCM) da aynı biçimde gösterir (lib/fcmMessage.js).
  const flat = (x) => String(x || "").replace(/\s*\n+\s*/g, " · ").replace(/\s+/g, " ").trim();
  const head = flat(d.title);
  const rest = flat(d.body);
  const title = head || rest || FALLBACK.body;
  const opts = {
    body: head ? rest : "",
    lang: "tr",
    tag: d.tag || undefined, // aynı kayıt için tek bildirim (yenisi öncekinin yerine geçer, yığılmaz)
    renotify: !!d.tag, // yerine geçerken de sesle/titreşimle haber ver
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png", // Android'in durum çubuğundaki küçük simge: tek renk, saydam zemin (renkli simge beyaz kare görünüyordu)
    data: { url: d.url || "/" },
    // "Aç" düğmesi: bilgisayarda ve Android tarayıcısında görünür; iPhone web uygulaması düğme göstermez (dokununca yine açılır)
    actions: [{ action: "open", title: "Aç" }],
  };
  try {
    await self.registration.showNotification(title, opts);
  } catch {
    // Seçeneklerden biri bu cihazda desteklenmiyorsa en sade hâliyle yine göster
    await self.registration.showNotification(title, { data: opts.data }).catch(() => {});
  }
  // Uygulama simgesindeki sayı (iPhone'da ana ekrana eklenmiş uygulama, iOS 16.4+)
  try {
    if (typeof d.badge === "number" && self.navigator.setAppBadge)
      await within(d.badge > 0 ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge(), 1500);
  } catch {}
  // Atama bildirimi: telefona ulaştı ("iletildi") onayı
  if (d.ack) {
    try {
      await within(fetch("/api/ack", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(d.ack) }), 4000);
    } catch {}
  }
}

self.addEventListener("push", (e) => {
  e.waitUntil(onPush(e).catch(() => self.registration.showNotification(FALLBACK.body).catch(() => {})));
});

// Bildirime dokununca: açık uygulama varsa ona geç ve sayfayı aç, yoksa uygulamayı o sayfayla aç.
// Önceden navigate() hatası (sayfa bu service worker'a bağlı değilken) yutuluyordu: uygulama öne geliyor ama sayfa değişmiyordu.
// Artık o durumda sayfaya "şu adresi aç" denir (src/lib/openOutside.js listenWorkerOpen).
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
      const c = list.find((x) => "focus" in x);
      if (!c) return self.clients.openWindow(url);
      await c.focus().catch(() => {});
      try {
        if (!c.navigate) throw new Error("navigate yok");
        await c.navigate(url);
      } catch {
        c.postMessage({ sa: "open", url });
      }
    }),
  );
});

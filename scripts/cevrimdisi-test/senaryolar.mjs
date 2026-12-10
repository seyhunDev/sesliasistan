// Çevrimdışı çalışma testi: uygulama bu bilgisayarda açılır, sahte Firebase'e (emülatör) girilir ve internet kesilip açılır.
// Sınananlar: internet varken üstte şerit çıkmaz (yavaş onayda bile); internet yokken kayıt takılmadan telefona yazılır, sakin
// şerit görünür, kayıt sunucuya gitmez; uygulama kapanıp internet gelince kayıt kendiliğinden sunucuya gider; şerit kapanır.
// Sunucudaki durum emülatörden doğrudan okunur (kurallar atlanır, gerçek veriye dokunulmaz). Yapay zekaya istek gitmez.
import { existsSync } from "node:fs";
import { INIT } from "../asistan-ekran-test/taklitler.mjs";
import { seed, FS_HOST, PROJECT } from "../asistan-ekran-test/emulator.mjs";

const K = "çevrimdışı";
const OWNER = "sahip@ornek.local";
const PASS = "test-sifre-123";
const now = new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const { chromium } = await import("playwright-core");
  const tries = [];
  if (process.env.TAM_TEST_CHROME) tries.push({ executablePath: process.env.TAM_TEST_CHROME });
  tries.push({ channel: "chrome" });
  for (const p of ["/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"]) if (existsSync(p)) tries.push({ executablePath: p });
  tries.push({});
  let last;
  for (const t of tries) {
    try {
      return await chromium.launch({ headless: true, ...t });
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`Tarayıcı bulunamadı. ${String(last?.message || "").split("\n")[0]}`);
}

// Şeritte görünen her yazı sayfa açılır açılmaz kaydedilir (window.__net)
const WATCH = `(() => {
  window.__net = [];
  const seen = () => {
    const el = document.querySelector("[data-net-banner]");
    const t = el ? el.textContent.trim() : "";
    const last = window.__net.at(-1);
    if ((last?.t || "") !== t) window.__net.push({ t, at: Date.now() });
  };
  new MutationObserver(seen).observe(document, { subtree: true, childList: true, characterData: true });
})();`;

// Anında açılış: açılış ekranı hiç göründü mü, üstte "yenileri alındı" çizgisi (SyncLine) çıktı mı
const WARM = `(() => {
  window.__boot = false;
  window.__sync = false;
  const seen = () => {
    const b = document.querySelector(".boot");
    if (b && b.dataset.phase === "on" && getComputedStyle(b).display !== "none") window.__boot = true;
    if (document.querySelector(".sync-line")) window.__sync = true;
  };
  new MutationObserver(seen).observe(document, { subtree: true, childList: true, attributes: true });
  document.addEventListener("DOMContentLoaded", seen);
})();`;

// Sunucudaki görevin başlığını değiştirir (başka cihazdan değişiklik gibi; Bearer owner kuralları atlar)
async function setTaskTitle(owner, title) {
  await fetch(`http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/orgs/${owner}/tasks/kopya?updateMask.fieldPaths=title`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "content-type": "application/json" },
    body: JSON.stringify({ fields: { title: { stringValue: title } } }),
  });
}

// Sunucudaki (emülatör) alışveriş maddeleri; Bearer owner kuralları atlar
async function serverItems(owner) {
  const r = await fetch(`http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/orgs/${owner}/shop?pageSize=100`, { headers: { Authorization: "Bearer owner" } });
  const j = await r.json().catch(() => ({}));
  return (j.documents || []).map((d) => d.fields?.text?.stringValue || "");
}

export async function run(server, log = () => {}) {
  const rows = [];
  const push = (grup, say, expect, ok, got) => rows.push({ katman: K, grup, say, expect, ok: !!ok, got: String(got ?? "") });
  const check = async (grup, say, expect, fn) => {
    try {
      const r = await fn();
      const [ok, got] = Array.isArray(r) ? r : [r, r ? "evet" : "hayır"];
      push(grup, say, expect, ok, got);
      return ok;
    } catch (e) {
      push(grup, say, expect, false, `hata: ${String(e.message).split("\n")[0].slice(0, 200)}`);
      return false;
    }
  };

  let ids;
  try {
    ids = await seed({
      users: [{ key: "owner", email: OWNER, password: PASS, name: "Test Sahip", doc: { name: "Test Sahip", email: OWNER, role: "owner", orgId: "{owner}", onboarded: true, introV: 99, tourDone: true, createdAt: now } }],
      docs: [{ path: "orgs/{owner}/tasks/kopya", data: { title: "Kopya görevi", done: false, due: "", createdByUid: "{owner}", assignees: [], people: ["{owner}"], createdAt: now } }],
    });
  } catch (e) {
    push("Hazırlık", "sahte hesap", "yazılır", false, e.message);
    return rows;
  }
  const sha = await fetch(`${server.url}/api/version`).then((r) => r.json()).then((j) => j.sha || "").catch(() => "");

  let browser;
  try {
    browser = await launch();
  } catch (e) {
    rows.push({ katman: K, grup: "Tarayıcı", say: "Chrome açılıyor", expect: "", ok: null, got: `ATLANDI: ${e.message}` });
    return rows;
  }

  let slowWrites = 0; // >0: sunucu yazma onayı bu kadar ms gecikir (zayıf ama var olan bağlantı)
  let stall = 0; // >0: sıradaki bu kadar yazma isteği asılı kalır (iPhone'da arkadan dönünce takılan bağlantı)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "tr-TR", timezoneId: "Europe/Istanbul", serviceWorkers: "block" });
  await ctx.addInitScript(INIT({ sha }));
  await ctx.addInitScript(WATCH);
  await ctx.addInitScript(WARM);
  await ctx.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return route.abort();
    const writeReq = /Firestore\/Write\/channel/.test(u.pathname) && route.request().method() === "POST";
    if (writeReq && stall > 0) {
      stall--;
      await sleep(90000);
      return route.abort().catch(() => {});
    }
    if (slowWrites && writeReq) await sleep(slowWrites);
    if (u.pathname.startsWith("/api/") && u.pathname !== "/api/version") return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    return route.continue();
  });

  const open = async (path) => {
    const page = await ctx.newPage();
    await page.goto(`${server.url}${path}`, { waitUntil: "load", timeout: 120000 });
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => {});
    return page;
  };
  const texts = (page) => page.evaluate(() => window.__net.map((x) => x.t).filter(Boolean));
  const input = (page) => page.locator("form input").first();
  const addItem = async (page, text) => {
    await input(page).fill(text);
    await input(page).press("Enter");
  };
  const shown = (page, text) => page.locator("li", { hasText: text }).count().then((n) => n > 0);
  const until = async (fn, ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await fn().catch(() => false)) return true;
      await sleep(250);
    }
    return false;
  };

  try {
    // Giriş
    let page = await open("/login");
    // İki adımlı giriş: önce e-posta / kullanıcı adı (Devam = Enter), sonra şifre
    const inputs = page.locator("input[name=username]:not([readonly])");
    await inputs.waitFor({ timeout: 30000 });
    await inputs.fill(OWNER);
    await inputs.press("Enter");
    await page.locator("input[name=password]").fill(PASS);
    await page.locator("input[name=password]").press("Enter");
    await page.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60000 });

    // 0) Anında açılış: ikinci açılışta açılış ekranı yok, ekran telefondaki kopyayla çizilir; sunucuda değişiklik varsa
    // üstte ince çizgi görünür ve yenisi ekrana gelir; değişiklik yoksa çizgi çıkmaz
    let G = "Anında açılış";
    const task = (p, t) => p.getByText(t, { exact: true }).first().isVisible().catch(() => false);
    await page.goto(`${server.url}/tasks`, { waitUntil: "load" });
    await check(G, "ilk açılışta görev", "listede", () => until(() => task(page, "Kopya görevi"), 30000));
    await check(G, "telefona kopya yazılır", "profil + veriler", () =>
      until(() => page.evaluate(() => !!localStorage.getItem("sa-warm-me") && /Kopya görevi/.test(localStorage.getItem("sa-warm-data") || "")), 8000),
    );
    await page.close();
    const w1 = await open("/tasks");
    await check(G, "yeniden açılınca yükleme beklenmez", "telefondaki kopyayla açılır", async () => {
      await until(() => task(w1, "Kopya görevi"), 20000);
      const r = await w1.evaluate(() => ({ boot: window.__boot, warm: "warm" in document.documentElement.dataset }));
      // Açılış ekranı 2026-11-04'ten beri kod geç gelirse 0,45 sn sonra logoyla belirir (globals.css bootwarm); asıl ölçü:
      // hiçbir yükleme aşaması ekranı tutmadı (Splash tutsaydı data-warm'ı kaldırırdı)
      return [r.warm, JSON.stringify(r)];
    });
    await sleep(5000);
    await check(G, "değişiklik yokken üst çizgi", "çıkmaz", async () => {
      const v = await w1.evaluate(() => window.__sync);
      return [!v, v ? "çıktı" : "yok"];
    });
    await w1.close();
    await setTaskTitle(ids.owner, "Yeni başlık");
    const w2 = await open("/tasks");
    await check(G, "sunucuda değişiklik varken", "üstte çizgi çıkar, yeni başlık gelir", async () => {
      const ok = await until(async () => (await task(w2, "Yeni başlık")) && (await w2.evaluate(() => window.__sync)), 20000);
      const r = await w2.evaluate(() => ({ warm: "warm" in document.documentElement.dataset, sync: window.__sync }));
      return [ok && r.warm, JSON.stringify(r)];
    });
    // Kalınan sayfa (lib/place.js): uygulama arkadan dönüşte siteyi ana sayfadan baştan açarsa kalınan sayfa açılır;
    // yeni pencerede (uygulama tamamen kapanıp açılınca) ana sayfa açılır
    await check(G, "arkadan dönüşte ana sayfadan yüklenince", "kalınan sayfa (/tasks) açılır", async () => {
      await w2.goto(`${server.url}/`, { waitUntil: "load" });
      await until(async () => new URL(w2.url()).pathname === "/tasks", 8000);
      return [new URL(w2.url()).pathname === "/tasks", new URL(w2.url()).pathname];
    });
    await w2.close();
    await check(G, "tamamen kapatılıp açılınca", "ana sayfa açılır", async () => {
      const w3 = await open("/");
      await sleep(2000);
      const p = new URL(w3.url()).pathname;
      await w3.close();
      return [p === "/", p];
    });
    page = await open("/shopping");

    // 1) İnternet varken: boşta, uygulamaya dönüşte ve kayıtta şerit çıkmaz
    G = "İnternet varken";
    await page.goto(`${server.url}/shopping`, { waitUntil: "load" });
    await input(page).waitFor({ timeout: 30000 });
    await page.evaluate(() => (window.__net = []));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await addItem(page, "Süt");
    await check(G, "kayıt sunucuya gider", "Süt sunucuda", () => until(async () => (await serverItems(ids.owner)).includes("Süt"), 10000));
    await sleep(15000);
    await check(G, "15 sn boyunca üstte şerit", "hiç çıkmaz", async () => {
      const t = await texts(page);
      return [t.length === 0, t.join(" | ") || "yok"];
    });

    // 2) Bağlantı yavaş (onay 5 sn gecikiyor) ama var: "Bağlantı zayıf" çıkmaz
    G = "Yavaş bağlantı";
    slowWrites = 5000;
    await page.evaluate(() => (window.__net = []));
    await addItem(page, "Ekmek");
    await check(G, "kayıt ekranda hemen", "Ekmek listede", () => until(() => shown(page, "Ekmek"), 3000));
    await check(G, "kayıt gecikmeli de olsa gider", "Ekmek sunucuda", () => until(async () => (await serverItems(ids.owner)).includes("Ekmek"), 20000));
    await sleep(2000);
    await check(G, "üstte şerit", "çıkmaz", async () => {
      const t = await texts(page);
      return [t.length === 0, t.join(" | ") || "yok"];
    });
    slowWrites = 0;

    // 2b) Bağlantı asılı kaldı (internet var): şerit hiç çıkmaz (2026-12-10), bağlantı yenilenir, kayıt gider
    G = "Takılan bağlantı";
    await page.evaluate(() => (window.__net = []));
    stall = 1;
    await addItem(page, "Pirinç");
    await check(G, "kayıt gider (bağlantı kendiliğinden yenilenir)", "Pirinç sunucuda", () => until(async () => (await serverItems(ids.owner)).includes("Pirinç"), 40000));
    await sleep(1500);
    await check(G, "'kayıtların gönderiliyor' şeridi", "hiç çıkmaz", async () => {
      const t = await texts(page);
      return [t.length === 0, t.join(" | ") || "yok"];
    });
    stall = 0;

    // 3) İnternet yok: kayıt takılmadan telefona yazılır, sakin şerit, sunucuya gitmez
    G = "İnternet yok";
    await page.evaluate(() => (window.__net = []));
    await ctx.setOffline(true);
    await check(G, "şerit (kısa kopma sayılmaz)", "2,5 sn sonra 'İnternet yok'", async () => {
      await sleep(1000);
      const early = await texts(page);
      const ok = await until(async () => (await texts(page)).some((t) => t.startsWith("İnternet yok")), 6000);
      return [early.length === 0 && ok, `1. sn: ${early.join(" | ") || "yok"} · sonra: ${(await texts(page)).join(" | ")}`];
    });
    await addItem(page, "Yumurta");
    await addItem(page, "Peynir");
    await check(G, "kayıtlar ekranda hemen", "Yumurta ve Peynir listede", () => until(async () => (await shown(page, "Yumurta")) && (await shown(page, "Peynir")), 4000));
    await check(G, "kutu yeniden yazılabilir (takılmadı)", "giriş boş ve açık", async () => {
      const v = await input(page).inputValue();
      return [v === "" && (await input(page).isEditable()), `"${v}"`];
    });
    await check(G, "şerit bekleyen kaydı söyler", "telefonda, bağlantı gelince gönderilecek", () =>
      until(async () => (await texts(page)).some((t) => /telefonda, bağlantı gelince gönderilecek/.test(t)), 4000),
    );
    await check(G, "sunucuda", "henüz yok", async () => {
      const s = await serverItems(ids.owner);
      return [!s.includes("Yumurta") && !s.includes("Peynir"), s.join(", ")];
    });

    // 4) Uygulama kapanır, internet gelir, yeniden açılınca kayıtlar kendiliğinden gider
    G = "Bağlantı gelince";
    await page.close();
    await ctx.setOffline(false);
    const again = await open("/shopping");
    await check(G, "kapatılıp açılınca kayıtlar sunucuya gider", "Yumurta ve Peynir sunucuda", () =>
      until(async () => {
        const s = await serverItems(ids.owner);
        return s.includes("Yumurta") && s.includes("Peynir");
      }, 30000),
    );
    await check(G, "aynı kayıt iki kez", "yazılmaz", async () => {
      const s = await serverItems(ids.owner);
      return [s.filter((x) => x === "Yumurta").length === 1 && s.filter((x) => x === "Peynir").length === 1, s.join(", ")];
    });

    // 5) Uygulama açıkken kopup gelince: şerit yalnız "İnternet yok" der, internet gelince kapanır ("gönderildi" yok)
    G = "Açıkken kopup gelince";
    await input(again).waitFor({ timeout: 30000 });
    await again.evaluate(() => (window.__net = []));
    await ctx.setOffline(true);
    await sleep(3500);
    await addItem(again, "Zeytin");
    await sleep(1000);
    await ctx.setOffline(false);
    await check(G, "kayıt gider", "Zeytin sunucuda", () => until(async () => (await serverItems(ids.owner)).includes("Zeytin"), 30000));
    await check(G, "şerit", "yalnız 'İnternet yok', sonra kapanır", async () => {
      const ok = await until(async () => {
        const log = await again.evaluate(() => window.__net);
        return log.some((x) => x.t) && log.every((x) => !x.t || x.t.startsWith("İnternet yok")) && !log.at(-1).t;
      }, 10000);
      return [ok, (await again.evaluate(() => window.__net.map((x) => x.t || "(kapalı)"))).join(" → ")];
    });

    // 6) Firestore iç hatası (telefonda IndexedDB bozulması, INTERNAL ASSERTION b815): uygulama bir kez kendini yeniler
    G = "Önbellek iç hatası";
    await again.evaluate(() => (window.__mark = 1));
    await again.evaluate(() => console.error("FIRESTORE (12.19.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815) test"));
    await check(G, "uygulama kendini yeniler", "sayfa 5 sn içinde yenilenir", () => until(() => again.evaluate(() => window.__mark !== 1), 8000));
    await check(G, "yenilenince kayıt", "çalışır", async () => {
      await input(again).waitFor({ timeout: 30000 });
      await addItem(again, "Bal");
      return until(async () => (await serverItems(ids.owner)).includes("Bal"), 15000);
    });
    await again.evaluate(() => (window.__mark = 2));
    await again.evaluate(() => console.error("FIRESTORE INTERNAL ASSERTION FAILED: ikinci"));
    await sleep(4500);
    await check(G, "2 dakika içinde ikinci kez", "yenilemez (döngü yok)", () => again.evaluate(() => window.__mark === 2));

    // 7) iPhone (tek sekmeli önbellek): internetsiz kayıt bağlantı gelince gider
    G = "iPhone";
    const ip = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "tr-TR", timezoneId: "Europe/Istanbul", serviceWorkers: "block", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148" });
    await ip.addInitScript(INIT({ standalone: true, sha }));
    await ip.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return route.abort();
      if (u.pathname.startsWith("/api/") && u.pathname !== "/api/version") return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      return route.continue();
    });
    const pp = await ip.newPage();
    await pp.goto(`${server.url}/login`, { waitUntil: "load", timeout: 120000 });
    // İki adımlı giriş: önce e-posta / kullanıcı adı (Devam = Enter), sonra şifre
    const pi = pp.locator("input[name=username]:not([readonly])");
    await pi.waitFor({ timeout: 30000 });
    await pi.fill(OWNER);
    await pi.press("Enter");
    await pp.locator("input[name=password]").fill(PASS);
    await pp.locator("input[name=password]").press("Enter");
    await pp.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60000 });
    await pp.goto(`${server.url}/shopping`, { waitUntil: "load" });
    await input(pp).waitFor({ timeout: 30000 });
    await ip.setOffline(true);
    await addItem(pp, "Limon");
    await check(G, "internetsiz kayıt ekranda", "Limon listede", () => until(() => shown(pp, "Limon"), 4000));
    await ip.setOffline(false);
    await check(G, "bağlantı gelince", "Limon sunucuda", () => until(async () => (await serverItems(ids.owner)).includes("Limon"), 30000));
    await ip.close();

    // 6b) Yeni sürüm uygulama arkadayken kendiliğinden yenilendi: iPhone arkadaki sayfanın bağlantısını keser, Firestore asılı
    // kalır. Uygulama öne gelince bağlantı kendiliğinden yenilenmeli (Seyhun 2026-11-26 "güncellemeden sonra internet gidiyor")
    G = "Arkada güncellenince";
    let hang = false;
    const bg = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "tr-TR", timezoneId: "Europe/Istanbul", serviceWorkers: "block" });
    await bg.addInitScript(INIT({ sha }));
    // Görünürlük taklidi: sayfa "arkada" açılır (window.__vis), test öne getirir
    await bg.addInitScript(`(() => {
      if (sessionStorage.getItem("t-bg") === "1") window.__vis = "hidden";
      const get = () => window.__vis || "visible";
      Object.defineProperty(Document.prototype, "visibilityState", { configurable: true, get });
      Object.defineProperty(Document.prototype, "hidden", { configurable: true, get: () => get() === "hidden" });
    })();`);
    await bg.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return route.abort();
      if (hang && /google\.firestore\.v1\.Firestore\//.test(u.pathname)) {
        await sleep(90000);
        return route.abort().catch(() => {});
      }
      if (u.pathname.startsWith("/api/") && u.pathname !== "/api/version") return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      return route.continue();
    });
    const bp = await bg.newPage();
    await bp.goto(`${server.url}/login`, { waitUntil: "load", timeout: 120000 });
    const bi = bp.locator("input[name=username]:not([readonly])");
    await bi.waitFor({ timeout: 30000 });
    await bi.fill(OWNER);
    await bi.press("Enter");
    await bp.locator("input[name=password]").fill(PASS);
    await bp.locator("input[name=password]").press("Enter");
    await bp.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60000 });
    await bp.goto(`${server.url}/shopping`, { waitUntil: "load" });
    await input(bp).waitFor({ timeout: 30000 });
    // Yeni sürüm: sayfa arkadayken yeniden yüklenir, bu sırada bağlantı asılı kalır
    await bp.evaluate(() => sessionStorage.setItem("t-bg", "1"));
    hang = true;
    await bp.reload({ waitUntil: "load" });
    await input(bp).waitFor({ timeout: 30000 });
    await bp.evaluate(() => sessionStorage.removeItem("t-bg"));
    await addItem(bp, "Kahve");
    await sleep(20000);
    await check(G, "arkadayken", "kayıt henüz sunucuda yok (bağlantı asılı)", async () => !(await serverItems(ids.owner)).includes("Kahve"));
    hang = false; // öne gelince ağ açık, ama arkadayken açılan istekler asılı kalır
    await bp.evaluate(() => {
      window.__vis = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await check(G, "öne gelince bağlantı kendiliğinden yenilenir", "Kahve 8 sn içinde sunucuda", () => until(async () => (await serverItems(ids.owner)).includes("Kahve"), 8000));
    await bg.close();

    // 6c) Yeni sürüm göz önünde yüklendi (sayfa geçişi) ve Firestore bağlantısı açılırken asılı kaldı; kullanıcı hiçbir şey
    // yazmıyor. Eskiden kimse fark etmiyordu: sayfa telefondaki kopyada kalıyordu, kapatıp açmak gerekiyordu (Seyhun 2026-12-10).
    // Artık bağlantı bekçisi (netWatch.js watchLink) sunucudan cevap gelmeyince bağlantıyı kendisi yeniler.
    G = "Göz önünde güncellenince";
    let hang2 = false;
    const fg = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "tr-TR", timezoneId: "Europe/Istanbul", serviceWorkers: "block" });
    await fg.addInitScript(INIT({ sha }));
    await fg.addInitScript(WATCH);
    await fg.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return route.abort();
      if (hang2 && /google\.firestore\.v1\.Firestore\//.test(u.pathname)) {
        await sleep(90000);
        return route.abort().catch(() => {});
      }
      if (u.pathname.startsWith("/api/") && u.pathname !== "/api/version") return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      return route.continue();
    });
    const fp = await fg.newPage();
    await fp.goto(`${server.url}/login`, { waitUntil: "load", timeout: 120000 });
    const fi = fp.locator("input[name=username]:not([readonly])");
    await fi.waitFor({ timeout: 30000 });
    await fi.fill(OWNER);
    await fi.press("Enter");
    await fp.locator("input[name=password]").fill(PASS);
    await fp.locator("input[name=password]").press("Enter");
    await fp.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60000 });
    await fp.goto(`${server.url}/shopping`, { waitUntil: "load" });
    await input(fp).waitFor({ timeout: 30000 });
    hang2 = true;
    await fp.reload({ waitUntil: "load" });
    await input(fp).waitFor({ timeout: 30000 });
    // Bağlantı 12 sn boyunca kurulamıyor: bekçi en geç 8 sn'de bağlantıyı yenilemeye başlar
    await sleep(12000);
    await check(G, "bağlantı kurulamazken", "bekçi bağlantıyı kendisi yeniler", async () => {
      const k = await fp.evaluate(() => (typeof window.__saKicks === "function" ? window.__saKicks() : -1));
      return [k >= 1, `yenileme: ${k}`];
    });
    hang2 = false; // ağ düzeldi, ama açılışta başlayan istekler asılı
    await fetch(`http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/orgs/${ids.owner}/shop/sunucu-cay`, {
      method: "PATCH",
      headers: { Authorization: "Bearer owner", "content-type": "application/json" },
      body: JSON.stringify({ fields: { text: { stringValue: "Çay" }, list: { stringValue: "family" }, done: { booleanValue: false }, by: { stringValue: ids.owner }, at: { stringValue: new Date().toISOString() } } }),
    });
    await check(G, "kullanıcı hiçbir şey yapmadan bağlantı geri gelir", "sunucudaki yeni madde 25 sn içinde ekranda", () => until(() => shown(fp, "Çay"), 25000));
    await check(G, "sonunda", "sunucuyla bağlı", () => until(() => fp.evaluate(() => window.__saLinked === true), 10000));
    await check(G, "üstte şerit", "çıkmaz", async () => {
      const t = await fp.evaluate(() => window.__net.map((x) => x.t).filter(Boolean));
      return [t.length === 0, t.join(" | ") || "yok"];
    });
    await fg.close();
  } catch (e) {
    push("Akış", "senaryo", "biter", false, String(e.message).split("\n")[0].slice(0, 300));
  } finally {
    await browser.close().catch(() => {});
  }
  log(`    Çevrimdışı: ${rows.filter((r) => r.ok).length}/${rows.length} geçti`);
  return rows;
}

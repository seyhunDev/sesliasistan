// RÜZGÂR ÖLÇER EKRAN TESTİ: npm run test:ruzgar-ekran
// /ruzgar sayfası bu bilgisayarda, sahte Firebase'le (emülatör) ve sahte Bluetooth eklentisiyle (lib/ruzgarOrnek.js cihazı) açılır:
// cihaz ekle, kendiliğinden bağlan, canlı değer, kayıtların hesaba yazılması, kopma, ikinci hesap, hesaptan çıkarma, kurallar.
// Gerçek cihaza ve gerçek veriye bağlanmaz. Java ve Chrome gerekir. RESIM=<klasör> verilirse ekran görüntüleri oraya yazılır.
import { existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { startEmulator, seed, CLIENT_ENV, AUTH_HOST, FS_HOST, PROJECT } from "../asistan-ekran-test/emulator.mjs";
import { startServer } from "../tam-test/sunucu.mjs";

const PASS = "test-sifre-123";
const A = "sahip@ornek.local";
const B = "baska@ornek.local";
const oku = (p) => readFileSync(new URL(`../../src/lib/${p}`, import.meta.url), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, "");

// Tarayıcıya konan sahte Capacitor: BluetoothLe eklentisinin kullanılan işlevleri. Cihazın durumu localStorage'da durmaz, window.CIHAZ'dadır.
const SAHTE = `(() => {
${oku("ruzgarPaket.js")}
${oku("ruzgarOrnek.js")}
const parca = (dosya, t0, n) => { const b = new Uint8Array(18 + n * 12); const d = new DataView(b.buffer); d.setUint32(0, dosya, true); d.setUint16(8, n, true); d.setBigInt64(10, BigInt(t0), true);
  for (let i = 0; i < n; i++) { const r = ornekRuzgar(t0 + i * 10000); const o = 18 + i * 12; d.setUint32(o, i * 10, true); d.setUint16(o + 4, cms(r.hiz), true); d.setUint16(o + 6, cms(r.hamle), true); d.setUint16(o + 8, Math.round(r.yon * 10) % 3600, true); } return b; };
const ilk = JSON.parse(sessionStorage.getItem("cihaz") || "null") || window.__ILK || { sahipli: false, anahtar: "" };
const C = (window.CIHAZ = { ms: 300, menzil: true, kayit: [], ...ilk });
if (ilk.saat) C.kayit = [parca(1, Date.now() - ilk.saat * 3600000, 360), parca(2, Date.now() - 3600000, 350)];
const L = {}; let bag = null; const ID = "AA:BB";
const at = (ad, v) => (L[ad] || []).forEach((f) => f(v));
const BT = {
  initialize: async () => {}, isEnabled: async () => ({ value: true }),
  addListener: async (ad, f) => { (L[ad] ||= []).push(f); return { remove: async () => { L[ad] = L[ad].filter((x) => x !== f); } }; },
  requestLEScan: async () => { setTimeout(() => C.menzil && at("onScanResult", { device: { deviceId: ID }, localName: cihazAdi(ORNEK_DEV) }), 200); }, stopLEScan: async () => {},
  connect: async () => { if (!C.menzil) throw new Error("yok"); bag = ornekBag(C); bag.koptu.then(() => at("disconnected|" + ID)); },
  disconnect: async () => { await bag?.kes(); },
  read: async (o) => ({ value: toHex(await bag.oku(o.characteristic)) }),
  write: async (o) => { await bag.yaz(o.characteristic, fromHex(o.value)); sessionStorage.setItem("cihaz", JSON.stringify({ sahipli: C.sahipli, anahtar: C.anahtar })); },
  writeWithoutResponse: async (o) => bag.yazHizli(o.characteristic, fromHex(o.value)),
  startNotifications: async (o) => bag.dinle(o.characteristic, (b) => at(["notification", ID, o.service, o.characteristic].join("|"), { value: toHex(b) })),
};
C.kop = () => { C.menzil = false; bag.kes(); };
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: { BluetoothLe: BT } };
})();`;

let kalan = 0;
let hataNo = 0;
let acik = null; // hata olursa resmi çekilecek sayfa
const kontrol = async (ad, f) => {
  let ok = false;
  let not = "";
  try {
    ok = (await f()) !== false;
  } catch (e) {
    not = String(e.message).split("\n").slice(0, 3).join(" ");
    if (acik) await resim(acik, `hata-${++hataNo}`);
  }
  if (!ok) kalan++;
  console.log(`  ${ok ? "✓" : "✗"} ${ad}${not ? ` (${not})` : ""}`);
};
const resim = (p, ad) => (process.env.RESIM ? p.screenshot({ path: `${process.env.RESIM}/${ad}.png` }) : null);

let emu;
let server;
let browser;
try {
  emu = await startEmulator({ log: console.log });
  const kisi = (key, email, name) => ({ key, email, password: PASS, name, doc: { name, email, role: "owner", orgId: `{${key}}`, sport: "sailing", onboarded: true, introV: 99, tourDone: true, clubAsked: true, createdAt: new Date().toISOString(), lang: "tr" } });
  const ids = await seed({ users: [kisi("a", A, "Test Sahip"), kisi("b", B, "Test Başka")], docs: [] });
  server = await startServer({ log: console.log, env: CLIENT_ENV });
  const yol = [process.env.TAM_TEST_CHROME, "/opt/pw-browsers/chromium/chrome-linux/chrome"].find((p) => p && existsSync(p));
  browser = await chromium.launch(yol ? { executablePath: yol } : { channel: "chrome" }).catch(() => chromium.launch());

  const sayfa = async (email, { ilk, sahte = true, width = 390, height = 844 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: "tr-TR", timezoneId: "Europe/Istanbul", serviceWorkers: "block", hasTouch: true });
    if (sahte) await ctx.addInitScript(`window.__ILK = ${JSON.stringify(ilk || null)};${SAHTE}`);
    await ctx.route("**/*", (r) => (/^(localhost|127\.0\.0\.1)$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
    const p = await ctx.newPage();
    p.hatalar = [];
    if (process.env.RESIM) p.on("console", (m) => ["error", "warning"].includes(m.type()) && !/ERR_FAILED|503|Service Worker/.test(m.text()) && console.log("    konsol:", m.text().slice(0, 300)));
    p.on("pageerror", (e) => p.hatalar.push(e.message));
    await p.goto(`${server.url}/login`, { timeout: 120000 });
    const ad = p.locator("input[name=username]:not([readonly])");
    await ad.fill(email);
    await ad.press("Enter");
    await p.locator("input[name=password]").fill(PASS);
    await p.locator("input[name=password]").press("Enter");
    await p.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60000 });
    await p.waitForTimeout(1000);
    await p.goto(`${server.url}/ruzgar`, { timeout: 120000 });
    await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    return p;
  };
  const jeton = async (email) =>
    (await (await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: PASS, returnSecureToken: true }) })).json()).idToken;
  const belge = async (yolu, email, init = {}) => fetch(`http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/users/${ids.a}/ruzgarCihaz${yolu}`, { ...init, headers: { authorization: `Bearer ${await jeton(email)}`, "content-type": "application/json" } });
  const DEV = "/00000000e6e6";

  const p = await sayfa(A, { ilk: { sahipli: false, anahtar: "", saat: 3 } });
  acik = p;
  await kontrol("cihaz yokken: Cihaz ekle ve örnek veri", async () => {
    await p.getByRole("button", { name: "Cihaz ekle" }).waitFor({ timeout: 60000 });
    await resim(p, "1-bos");
  });
  await kontrol("örnek veri: sayfada örnek olduğu yazar", async () => {
    await p.getByRole("button", { name: "Örnek veriyle bak" }).click();
    await p.getByText("Örnek veri, gerçek değil").waitFor({ timeout: 15000 });
    await p.waitForTimeout(1500);
    await resim(p, "2-ornek");
    await p.getByRole("button", { name: "Geri" }).or(p.getByRole("link", { name: "Geri" })).first().click();
    await p.getByRole("button", { name: "Cihaz ekle" }).waitFor();
  });
  await kontrol("cihaz eklenir, canlı veri kendiliğinden gelir", async () => {
    await p.getByRole("button", { name: "Cihaz ekle" }).click();
    await p.getByText("Arvoyo-E6E6").waitFor();
    await resim(p, "3-ekle");
    await p.getByText("Arvoyo-E6E6").click();
    await p.getByText("Canlı", { exact: true }).waitFor({ timeout: 30000 });
  });
  await kontrol("cihazdaki kayıtlar hesaba yazılır ve grafikte görünür", async () => {
    await p.waitForFunction(() => window.CIHAZ.kayit.length === 0, null, { timeout: 20000 });
    await p.locator(".rz-gr .rz-ci").first().waitFor();
    await p.waitForTimeout(1500);
    await resim(p, "4-canli");
    return (await (await belge(`${DEV}/iz`, A)).json()).documents.length === 2;
  });
  await kontrol("yön sıfırlama ve şiddet ayarı cihaza gider", async () => {
    await p.getByRole("button", { name: "Cihaz ayarları" }).click();
    await p.waitForTimeout(500);
    await resim(p, "5-ayar");
    await p.getByText("Yönü sıfırla").click();
    await p.getByRole("button", { name: "Sıfırla", exact: true }).click();
    await p.getByText("Yön sıfırlandı").waitFor();
    await p.getByText("Şiddeti ayarla").first().click();
    await p.getByLabel("Öbür ölçerin son 1 dakika ortalaması (kn)").fill("12,5");
    // Kapalı pencerelerin (ekranın altında duran) Kaydet düğmeleri de sayılır: açık olan sonuncu
    await p.getByRole("button", { name: "Kaydet", exact: true }).last().click();
    await p.getByText("Şiddet ayarlandı").waitFor();
  });
  await kontrol("sayfa yeniden açılınca dokunmadan bağlanır", async () => {
    await p.reload();
    await p.getByText("Canlı", { exact: true }).waitFor({ timeout: 30000 });
  });
  await kontrol("cihaz uzaklaşınca verinin yaşı yazar, yaklaşınca yeniden bağlanır", async () => {
    await p.evaluate(() => window.CIHAZ.kop());
    await p.getByText(/\d+ sn önce/).waitFor({ timeout: 15000 });
    await resim(p, "6-koptu");
    await p.evaluate(() => (window.CIHAZ.menzil = true));
    await p.getByText("Canlı", { exact: true }).waitFor({ timeout: 30000 });
  });
  await kontrol("başka hesap eklenmiş cihazı alamaz", async () => {
    const q = await sayfa(B, { ilk: { sahipli: true, anahtar: "f".repeat(32) } });
    await q.getByRole("button", { name: "Cihaz ekle" }).click({ timeout: 60000 });
    await q.getByText("Arvoyo-E6E6").click();
    await q.getByText("Bu cihaz başka bir hesaba ekli").waitFor();
    await q.context().close();
  });
  await kontrol("kurallar: anahtarı ve kayıtları yalnız sahibi okur, bozuk belge yazılmaz", async () => {
    const kod = async (...a) => (await belge(...a)).status;
    const yaz = (f) => ({ method: "PATCH", body: JSON.stringify({ fields: f }) });
    const iyi = { ad: { stringValue: "x" }, anahtar: { stringValue: "a".repeat(32) }, at: { integerValue: 1 } };
    const s = [await kod(DEV, A), await kod(DEV, B), await kod(`${DEV}/iz`, B), await kod("/00000000aaaa", B, yaz(iyi)), await kod("/00000000aaaa", A, yaz({ ...iyi, anahtar: { stringValue: "kısa" } })), await kod("/olmaz", A, yaz(iyi)), await kod("/00000000aaaa", A, yaz(iyi))];
    if (s.join() !== "200,403,403,403,403,403,200") throw new Error(s.join());
    await belge("/00000000aaaa", A, { method: "DELETE" });
  });
  await kontrol("tarayıcıda Bluetooth yoksa ne yapılacağı yazar", async () => {
    const q = await sayfa(A, { sahte: false });
    const v = await q.evaluate(() => !!navigator.bluetooth);
    await (v ? q.getByRole("button", { name: "Bağlan", exact: true }) : q.getByText("Bu tarayıcıda Bluetooth yok, Arvoyo uygulamasından aç")).waitFor({ timeout: 60000 });
    await resim(q, "7-tarayici");
    await q.context().close();
  });
  await kontrol("geniş ekran", async () => {
    await p.setViewportSize({ width: 1180, height: 820 });
    await p.waitForTimeout(800);
    await resim(p, "8-ipad");
    await p.setViewportSize({ width: 390, height: 844 });
  });
  await kontrol("hesaptan çıkarınca cihaz sahipsiz kalır, sayfa başa döner", async () => {
    await p.getByRole("button", { name: "Cihaz ayarları" }).click();
    await p.getByRole("button", { name: "Hesaptan çıkar" }).click();
    await p.getByRole("button", { name: "Çıkar", exact: true }).click();
    await p.getByRole("button", { name: "Cihaz ekle" }).waitFor();
    return p.evaluate(() => window.CIHAZ.sahipli === false);
  });
  await kontrol("sayfada hata yok", () => {
    if (p.hatalar.length) throw new Error(p.hatalar.join(" | "));
  });
} finally {
  await browser?.close();
  await server?.stop();
  await emu?.stop();
}
console.log(kalan ? `${kalan} kontrol kaldı` : "Hepsi geçti");
process.exit(kalan ? 1 : 0);

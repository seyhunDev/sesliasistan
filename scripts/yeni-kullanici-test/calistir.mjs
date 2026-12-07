// YENİ KULLANICI UÇTAN UCA TESTİ: npm run test:yeni-kullanici
// Seyhun 2026-11-27: "normal kullanıcı girişi, özelliklerin kullanımı, sporcu seçimi, havaleyle paket; baştan sona test".
// Bu bilgisayarda sahte Firebase (emülatör, Java gerekir) ve uygulama açılır; gerçek veriye dokunulmaz, yapay zekaya istek gitmez.
// Bir insan gibi tıklanır:
//  1. Velora ana hesabı (admin) kaydolur, Admin › Paketler'de havale bilgisini (IBAN, alıcı) girer.
//  2. Yeni antrenör kaydolur: Kayıt ol › Sailing › form; tanıtım (Sessiz başla, Atla), "Velora'da ayrıca" › Başla; kulüp kayıt formunda listeden (Foça).
//  3. Ana sayfa: para kutusu ve güncelleme notu yok; Ayarlar: Paketim 0 / 3, uygulamanın harcamaları yok.
//  4. Takvim: + Plan › ad › Kaydet → günde 1 kayıt.
//  5. Sporcular: 3 sporcu eklenir; 4.'de "3 sporcu hakkın doldu"; sunucu 4.'yü reddeder (402); istemci Firestore'a doğrudan
//     sporcu ve paket yazamaz (kurallar, 403).
//  6. Bir sporcuya uygulama hesabı açılır; o sporcu kendi kullanıcı adı ve şifresiyle girer, sporcu karşılamasını görür.
//  7. Paket: 10 sporcu › havale bilgisi (IBAN, tutar, açıklama kodu) › Ödemeyi yaptım.
//  8. Admin › Paketler: onay bekleyen ödemede Onayla → paket açılır.
//  9. Antrenör: Paketim 3 / 10; 4. sporcu eklenir.
// Açılış öncesi eklenenler (2026-11-27 "herkese açmadan önce hangi testler"):
// 11. /tanitim, /tanitim/kisa, /tanitim/simulator ve video açılır. 12. "Velora'ya katıl" formu → Admin › Başvurular.
// Admin › Açılış işaretleri kaydedilir. 13. Antrenör Yönet ("Günü başlat") ve Fitness › Hazır programlar açılır. 14. İkinci antrenör birincinin sporcularını, takvimini
// görmez; kurallar başkasının verisini okutmaz/yazdırmaz. 15. Admin yalnız Velora sahibinde; sporcu ana hesap alanlarına giremez.
// Ayrıca: kayıttan sonra "E-postanı doğrula" (doğrulanmadan sunucu sporcu almaz) ve girişte "Şifremi unuttum".
// Seçenek --gorunur: tarayıcı ekranda açılır. Ekran görüntüleri: scripts/yeni-kullanici-test/sonuc/ (depoya girmez).
import { existsSync, mkdirSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";

const { startEmulator, AUTH_HOST, FS_HOST, PROJECT } = await import("../asistan-ekran-test/emulator.mjs");
const { startServer } = await import("../tam-test/sunucu.mjs");
const VELORA_ADMIN = (await import("node:fs")).readFileSync(new URL("../../src/lib/sharedRace.js", import.meta.url), "utf8").match(/VELORA_ADMIN\s*=\s*"([^"]+)"/)[1];

const OUT = new URL("./sonuc/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIFRE = "Deneme1234";
const ANTRENOR = { ad: "Deniz Antrenör", email: "antrenor@ornek.local" };
const IBAN = "TR12 0001 0000 0000 0000 0000 01";
const rows = [];
const ok = (adim, kosul, got = "") => {
  rows.push({ adim, ok: !!kosul, got });
  console.log(`  ${kosul ? "✓" : "✗"} ${adim}${!kosul && got ? `  → ${String(got).slice(0, 300)}` : ""}`);
  return !!kosul;
};
const NOISE = /WebSocket|firebase|firestore|identitytoolkit|securetoken|googleapis|ERR_|Failed to load resource|net::|WebChannel|installations|messaging|React DevTools|\[HMR\]|\[Fast Refresh\]|service ?worker|sw\.js|402|tunnel/i;
// Ana hesabın Admin sayfalarında önceden var olan geliştirme uyarısı (Kulüpler sayfasında da çıkıyor; 2026-11-27 açık iş)
const BILINEN = /unique "key" prop[\s\S]*OuterLayoutRouter/;

async function launch() {
  const { chromium } = await import("playwright-core");
  const tries = [];
  if (process.env.TAM_TEST_CHROME) tries.push({ executablePath: process.env.TAM_TEST_CHROME });
  for (const p of ["/opt/pw-browsers/chromium", "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"]) if (existsSync(p)) tries.push({ executablePath: p });
  tries.push({ channel: "chrome" }, {});
  let last;
  for (const t of tries) {
    try {
      return await chromium.launch({ headless: !process.argv.includes("--gorunur"), ...t });
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`Tarayıcı bulunamadı. ${String(last?.message || "").split("\n")[0]}`);
}

// Emülatörde giriş anahtarı (kurallar denemesi için) ve Firestore'a doğrudan istek
async function idToken(email, password = SIFRE) {
  const r = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const j = await r.json();
  return { token: j.idToken, uid: j.localId };
}
// Emülatörün "gönderdiği" e-postalar (doğrulama, şifre sıfırlama)
const oobKodlar = async () => (await (await fetch(`http://${AUTH_HOST}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()).oobCodes || [];
const fsUrl = (path) => `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`;

const T0 = Date.now();
console.log("YENİ KULLANICI UÇTAN UCA TESTİ (sahte Firebase)");
let emu = null;
let server = null;
let browser = null;
let kul = "";
let sif = "";
try {
  emu = await startEmulator({ log: console.log });
  console.log("    Uygulama açılıyor (ilk derleme 1-3 dakika sürebilir)…");
  const key = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
  server = await startServer({
    log: console.log,
    env: {
      NEXT_PUBLIC_TEST_EMULATOR: `${AUTH_HOST},${FS_HOST}`,
      NEXT_PUBLIC_ALLOW_SIGNUP: "1",
      FIREBASE_CLIENT_EMAIL: `deneme@${PROJECT}.iam.gserviceaccount.com`,
      FIREBASE_PRIVATE_KEY: key,
      FIRESTORE_EMULATOR_HOST: FS_HOST,
      FIREBASE_AUTH_EMULATOR_HOST: AUTH_HOST,
      GCLOUD_PROJECT: PROJECT,
    },
  });
  const U = server.url;
  browser = await launch();
  const hatalar = [];
  const yeni = async (ad) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => hatalar.push(`${ad}: ${e.message.slice(0, 200)}`));
    p.on("console", (m) => m.type() === "error" && !NOISE.test(m.text()) && !BILINEN.test(m.text()) && hatalar.push(`${ad} [${new URL(p.url()).pathname}]: ${m.text().slice(0, 5000)}`));
    // Kullanım kaydı izni penceresi her an çıkabilir: "Hayır, teşekkürler" ile kapatılır
    await p.addLocatorHandler(p.getByRole("button", { name: "Hayır, teşekkürler" }), (b) => b.click());
    let n = 0;
    p.shot = (s) => p.screenshot({ path: `${OUT}${ad}-${String(++n).padStart(2, "0")}-${s}.png` }).catch(() => {});
    return p;
  };
  const metin = async (p) => (await p.locator("body").innerText()).replace(/\s+/g, " ");
  const bekle = (p, ms) => p.waitForTimeout(ms);
  // Yalnız ekranda görünen yazı: kapalı pencereler (inert, ekran dışında) sayılmaz
  const gorunen = (p) => p.evaluate(() => {
    const st = document.createElement("style");
    st.textContent = "[inert],[aria-hidden=true]{display:none!important}";
    document.head.append(st);
    const t = document.body.innerText.replace(/\s+/g, " ");
    st.remove();
    return t;
  });

  // Kayıt ol: giriş › Kayıt ol › Sailing › form
  // Kulüp, "Velora'ya katıl" formundaki aynı satırdan (KulupSec › ClubPick) listeden seçilir; "" = Kulüpsüz devam et
  async function kulupSec(p, kulup) {
    await p.locator("#kulup-sec").click({ timeout: 30000 });
    const kg = p.getByRole("dialog", { name: "Kulüp seçimi" });
    if (kulup) {
      await kg.locator("#kulup-ara").fill(kulup);
      await kg.getByRole("button", { name: new RegExp(kulup) }).first().click();
    } else await kg.getByRole("button", { name: "Kulüpsüz devam et" }).click();
    await kg.waitFor({ state: "detached", timeout: 10000 });
  }
  async function kaydol(p, ad, email, kulup = "") {
    await p.goto(`${U}/login`, { waitUntil: "domcontentloaded", timeout: 180000 });
    await p.getByRole("link", { name: "Kayıt ol" }).click({ timeout: 180000 }); // ilk derleme uzun sürebilir
    await p.getByRole("button", { name: /Sailing/ }).click({ timeout: 30000 });
    await p.getByLabel("Ad soyad").fill(ad, { timeout: 30000 });
    await p.getByLabel("E-posta").fill(email);
    await p.locator('input[type="password"]').first().fill(SIFRE);
    await kulupSec(p, kulup);
    await p.getByRole("button", { name: "Hesap oluştur" }).click();
    await p.waitForURL((u) => !/\/(login|register)/.test(u.pathname), { timeout: 60000 });
  }
  async function girisYap(p, kim, sifre) {
    await p.goto(`${U}/login`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await p.getByLabel("E-posta ya da kullanıcı adı").fill(kim, { timeout: 60000 });
    await p.getByRole("button", { name: "Devam" }).click();
    await p.locator("input[name=password]").fill(sifre);
    await p.locator('button[type="submit"]').click();
    await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 });
  }
  // İlk açılış: tanıtım › Velora'da ayrıca › (kulüp sorusu)
  async function ilkAcilis(p, kulup) {
    const fr = p.locator('iframe[title="Velora tanıtımı"]');
    await fr.waitFor({ timeout: 30000 }).catch(() => {});
    if (await fr.count()) {
      const f = p.frameLocator('iframe[title="Velora tanıtımı"]');
      await f.locator("#k-sessiz").click({ timeout: 30000 });
      await f.locator("#skip").click();
      await p.getByRole("dialog", { name: "Velora'da ayrıca" }).getByRole("button", { name: "Başla", exact: true }).click({ timeout: 20000 });
    }
    const kg = p.getByRole("dialog", { name: "Kulüp seçimi" });
    await kg.waitFor({ timeout: 45000 }).catch(() => {});
    const var_ = (await kg.count()) > 0;
    if (var_) {
      if (kulup) {
        await kg.locator("#kulup-ara").fill(kulup);
        await kg.getByRole("button", { name: new RegExp(kulup) }).first().click();
      } else await kg.getByRole("button", { name: "Kulüpsüz devam et" }).click();
      await kg.waitFor({ state: "detached", timeout: 20000 }).catch(() => {});
    }
    return var_;
  }

  // 1. Admin: kayıt + havale bilgisi
  console.log("\n  1. Velora ana hesabı: havale bilgisi");
  const a = await yeni("admin");
  await kaydol(a, "Velora Admin", VELORA_ADMIN, "Dikili");
  await ilkAcilis(a, "Dikili");
  await a.goto(`${U}/settings/admin/paketler`, { waitUntil: "domcontentloaded" });
  await a.locator("#paket-iban").fill(IBAN, { timeout: 60000 });
  await a.locator("#paket-alici").fill("Deneme Alıcı");
  await a.locator("div", { has: a.locator("#paket-iban") }).last().getByRole("button", { name: "Kaydet", exact: true }).click();
  await bekle(a, 2500);
  await a.shot("havale-bilgisi");
  ok("Admin › Paketler açılır, IBAN kaydedilir", /Kaydedildi|Havale bilgisi/.test(await metin(a)));

  // 2. Antrenör kaydı ve ilk açılış
  console.log("\n  2. Yeni antrenör: kayıt ve ilk açılış");
  const p = await yeni("antrenor");
  await kaydol(p, ANTRENOR.ad, ANTRENOR.email, "Foça Yelken");
  ok("Kayıt olunca ana sayfaya girer", new URL(p.url()).pathname === "/", p.url());

  // E-posta doğrulama: bağlantıya dokunana kadar uygulama bekler, sunucu sporcu almaz
  const dg = p.getByRole("dialog", { name: "E-posta doğrulama" });
  await dg.waitFor({ timeout: 45000 }).catch(() => {});
  await p.shot("eposta-dogrula");
  ok("Kayıttan sonra 'E-postanı doğrula' ekranı", (await dg.count()) > 0);
  const kod1 = (await oobKodlar()).find((c) => c.email === ANTRENOR.email && c.requestType === "VERIFY_EMAIL");
  ok("Doğrulama e-postası gönderildi", !!kod1);
  {
    const { token } = await idToken(ANTRENOR.email);
    const r = await fetch(`${U}/api/sporcu-ekle`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ fields: { studentName: "Erken Sporcu" } }) });
    ok("Doğrulanmadan sunucu sporcu almaz (403)", r.status === 403, r.status);
  }
  await dg.getByRole("button", { name: "Doğruladım" }).click().catch(() => {});
  await bekle(p, 1500);
  ok("Bağlantıya dokunmadan 'Doğruladım' yetmez", /Henüz doğrulanmadı/.test(await metin(p)));
  if (kod1) await fetch(kod1.oobLink);
  await dg.getByRole("button", { name: "Doğruladım" }).click().catch(() => {});
  await dg.waitFor({ state: "detached", timeout: 20000 }).catch(() => {});
  ok("Bağlantıdan sonra 'Doğruladım' ile uygulama açılır", (await dg.count()) === 0);

  const sordu = await ilkAcilis(p, "Foça Yelken");
  ok("Kulüp kayıt formunda listeden seçilir (Foça), sonra yeniden sorulmaz", !sordu);
  await bekle(p, 2000);
  await p.shot("ana-sayfa");
  const ana = await metin(p);
  ok("Ana sayfada Hesaplar para kutusu yok", !/Hesaplar · toplam/.test(ana), ana.slice(0, 200));
  ok("Ana sayfada güncelleme notu yok", !/Güncellendi ·/.test(ana));
  // Velora Sailing kartı 2026-11-28'den beri yalnız günün senaryosunu yazar (SailDay.jsx); kart /sailing'e gider
  ok("Ana sayfada Yönet ve Velora Sailing kartı var", /YÖNET/i.test(ana) && (await p.locator('a[href^="/sailing"]').count()) > 0, ana.slice(0, 300));

  // 3. Ayarlar
  console.log("\n  3. Ayarlar");
  await p.goto(`${U}/settings`, { waitUntil: "domcontentloaded" });
  await p.getByRole("link", { name: "Paketim" }).waitFor({ timeout: 60000 }).catch(() => {});
  const ay = await metin(p);
  await p.shot("ayarlar");
  ok("Ayarlar › Paketim: Ücretsiz · 3 sporcu, 0 / 3", /(Ücretsiz|ÜCRETS[İI]Z) · 3 sporcu/i.test(ay) && /0 \/ 3/.test(ay), ay.slice(0, 200));
  ok("Uygulamanın harcamaları ve Geliştirici yok", !/Google Gemini/.test(ay) && !/Geliştirici/.test(ay));

  // 4. Takvim: plan ekle
  console.log("\n  4. Takvim");
  await p.goto(`${U}/calendar`, { waitUntil: "domcontentloaded" });
  await p.getByRole("button", { name: "+ Plan" }).click({ timeout: 60000 });
  const d = p.getByRole("dialog").last();
  await d.locator("input[type=text], input:not([type]), textarea").first().fill("Optimist antrenmanı");
  await d.getByRole("button", { name: "Kaydet", exact: true }).click();
  await bekle(p, 2500);
  await p.shot("takvim");
  ok("Takvime plan eklenir", /1 KAYIT/i.test(await metin(p)) && /Optimist/.test(await metin(p)));

  // 5. Sporcular: 3 ücretsiz, 4.'de sınır
  console.log("\n  5. Sporcular ve sınır");
  await p.goto(`${U}/athletes`, { waitUntil: "domcontentloaded" });
  await p.getByText("Henüz sporcu yok").waitFor({ timeout: 60000 }).catch(() => {});
  ok("Boş listede 'Henüz sporcu yok'", /Henüz sporcu yok/.test(await metin(p)));
  const ekle = async (ad) => {
    await p.getByRole("button", { name: /Sporcu/ }).first().click();
    const f = p.getByPlaceholder("Ad soyad", { exact: true });
    if (!(await f.isVisible({ timeout: 5000 }).catch(() => false))) return false;
    await f.fill(ad);
    await p.getByRole("button", { name: "Ekle", exact: true }).click();
    await p.getByText(`${ad} eklendi`).waitFor({ timeout: 20000 });
    await bekle(p, 1500);
    return true;
  };
  let eklendi = 0;
  for (const ad of ["Ayşe Deniz", "Mert Rüzgar", "Ela Yelken"]) if (await ekle(ad).catch(() => false)) eklendi++;
  ok("3 sporcu eklenir", eklendi === 3, eklendi);
  await p.getByRole("button", { name: /Sporcu/ }).first().click();
  const dolu = p.getByRole("dialog", { name: /3 sporcu hakkın doldu/ });
  await dolu.waitFor({ timeout: 10000 }).catch(() => {});
  await p.shot("hak-doldu");
  ok("4. sporcuda '3 sporcu hakkın doldu' penceresi", (await dolu.count()) > 0 || /3 sporcu hakkın doldu/.test(await metin(p)));
  await p.getByRole("button", { name: "Vazgeç" }).last().click().catch(() => {});

  const { token, uid } = await idToken(ANTRENOR.email);
  const r402 = await fetch(`${U}/api/sporcu-ekle`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ fields: { studentName: "Kaçak Sporcu" } }) });
  ok("Sunucu 4. sporcuyu reddeder (402)", r402.status === 402, r402.status);
  const rFs = await fetch(fsUrl(`orgs/${uid}/athletes`), { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ fields: { studentName: { stringValue: "Kaçak" } } }) });
  ok("Kurallar: istemci Firestore'a doğrudan sporcu yazamaz", rFs.status === 403, rFs.status);
  const rPk = await fetch(`${fsUrl(`users/${uid}`)}?updateMask.fieldPaths=paket`, { method: "PATCH", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ fields: { paket: { mapValue: { fields: { size: { integerValue: "20" } } } } } }) });
  ok("Kurallar: kullanıcı kendine paket yazamaz", rPk.status === 403, rPk.status);

  // 6. Sporcuya uygulama hesabı, sporcu girişi
  console.log("\n  6. Sporcuya uygulama hesabı");
  await p.getByRole("button", { name: "Uygulamaya ekle" }).click();
  await p.locator("li", { hasText: "Ayşe Deniz" }).first().click();
  await p.getByRole("button", { name: /sporcuya hesap aç/ }).click();
  const hs = p.getByRole("dialog").last();
  await hs.locator('button[type="submit"]').click({ timeout: 20000 });
  await p.getByText("Hesap açıldı").waitFor({ timeout: 30000 }).catch(() => {});
  await p.shot("hesap-acildi");
  const hm = await metin(p);
  kul = hm.match(/Kullanıcı adı ([a-z0-9.]+)/)?.[1];
  sif = hm.match(/Şifre ([A-Za-z0-9]{6,})/)?.[1];
  ok("Sporcuya hesap açılır (kullanıcı adı ve şifre gösterilir)", !!(kul && sif), hm.slice(0, 200));
  await p.getByRole("button", { name: "Tamam" }).click().catch(() => {});
  if (kul && sif) {
    const s = await yeni("sporcu");
    await girisYap(s, kul, sif);
    await s.getByText(/Hoş geldin, Ayşe/).waitFor({ timeout: 30000 }).catch(() => {});
    await s.shot("sporcu-giris");
    ok("Sporcu kendi hesabıyla girer, karşılamayı görür", /Hoş geldin, Ayşe/.test(await metin(s)));
    await s.context().close();
  }

  // 7. Paket seç, havale, Ödemeyi yaptım
  console.log("\n  7. Paket ve havale");
  await p.goto(`${U}/settings/paket`, { waitUntil: "domcontentloaded" });
  await p.getByRole("radio", { name: /10 sporcu/ }).click({ timeout: 60000 });
  await p.getByRole("button", { name: "10 sporcuya geç" }).click();
  await p.getByText("Havale bilgisi").waitFor({ timeout: 20000 }).catch(() => {});
  const hv = await metin(p);
  await p.shot("havale");
  ok("Havale bilgisi: tutar 149 ₺, IBAN, alıcı, açıklama kodu", /149 ₺/.test(hv) && hv.includes(IBAN) && /Deneme Alıcı/.test(hv) && /VLR-[A-Z0-9]{6}/.test(hv), hv.slice(0, 300));
  await p.getByRole("button", { name: "Ödemeyi yaptım" }).click();
  await p.getByText(/onay bekliyor/).first().waitFor({ timeout: 20000 }).catch(() => {});
  ok("Ödemeyi yaptım › 'onay bekliyor'", /onay bekliyor/.test(await metin(p)));

  // 8. Admin onayı
  console.log("\n  8. Admin onayı");
  await a.goto(`${U}/settings/admin/paketler`, { waitUntil: "domcontentloaded" });
  await a.getByText("Onay bekleyen ödemeler").waitFor({ timeout: 60000 }).catch(() => {});
  const am = await metin(a);
  await a.shot("onay-bekleyen");
  ok("Admin'de onay bekleyen ödeme: antrenör, 149 ₺, kod", /Onay bekleyen ödemeler|ONAY BEKLEYEN ÖDEMELER/.test(am) && am.includes(ANTRENOR.ad) && /149 ₺/.test(am), am.slice(0, 300));
  ok("Admin kullanıcı listesinde antrenörün kulübü ve 3 / 3 sporcu", /Foça/.test(am) && /3 \/ 3/.test(am));
  await a.getByRole("button", { name: "Onayla" }).click();
  await a.getByText("Paket açıldı").waitFor({ timeout: 20000 }).catch(() => {});
  await bekle(a, 2000);
  ok("Onaylanınca listede 3 / 10", /3 \/ 10/.test(await metin(a)));

  // 9. Antrenör: yeni paket, 4. sporcu
  console.log("\n  9. Paket açıldı");
  await p.goto(`${U}/settings`, { waitUntil: "domcontentloaded" });
  await p.getByRole("link", { name: "Paketim" }).waitFor({ timeout: 60000 }).catch(() => {});
  await bekle(p, 1500);
  ok("Ayarlar › Paketim: 10 sporcu, 3 / 10, 7 hak", /10 sporcu/i.test(await metin(p)) && /3 \/ 10/.test(await metin(p)) && /7 hak kaldı/.test(await metin(p)));
  await p.goto(`${U}/athletes`, { waitUntil: "domcontentloaded" });
  await p.getByText("Ela Yelken").waitFor({ timeout: 60000 }).catch(() => {});
  await bekle(p, 3000); // profil (paket) güncellensin
  ok("4. sporcu artık eklenir", await ekle("Kaan Dalga").catch(() => false));
  await p.shot("sporcular-son");

  // 10. Şifremi unuttum
  console.log("\n  10. Şifremi unuttum");
  const q = await yeni("sifre");
  await q.goto(`${U}/login`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await q.getByLabel("E-posta ya da kullanıcı adı").fill(ANTRENOR.email, { timeout: 60000 });
  await q.getByRole("button", { name: "Devam" }).click();
  await q.getByRole("button", { name: "Şifremi unuttum" }).click({ timeout: 30000 });
  await q.getByText("E-postanı kontrol et").waitFor({ timeout: 20000 }).catch(() => {});
  await q.shot("sifremi-unuttum");
  ok("'Şifremi unuttum' › 'E-postanı kontrol et'", /E-postanı kontrol et/.test(await metin(q)));
  const kod2 = (await oobKodlar()).find((c) => c.email === ANTRENOR.email && c.requestType === "PASSWORD_RESET");
  ok("Şifre sıfırlama e-postası gönderildi", !!kod2);

  // 11. Tanıtım sayfaları (herkese açık, girişsiz)
  console.log("\n  11. Tanıtım sayfaları");
  for (const yol of ["/tanitim", "/tanitim/kisa", "/tanitim/simulator"]) {
    const r = await fetch(`${U}${yol}`);
    const h = r.ok ? await r.text() : "";
    ok(`${yol} açılır (200, video var)`, r.status === 200 && /<video|\.mp4/.test(h), r.status);
  }
  {
    const r = await fetch(`${U}/tanitim/gun-t.mp4`, { headers: { range: "bytes=0-1023" } });
    ok("Tanıtım videosu iner (gun-t.mp4)", r.status === 200 || r.status === 206, r.status);
    await r.arrayBuffer().catch(() => {});
  }

  // 12. "Velora'ya katıl" formu → Admin › Başvurular. Antrenör de "owner" olduğu için başvuru Velora sahibine gitmeli.
  console.log("\n  12. Velora'ya katıl formu");
  {
    const r = await fetch(`${U}/api/basvuru`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rol: "Antrenör", ad: "Ali Veli", tel: "0532", mail: "x@ornek.com", kulup: "Didim Yelken" }) });
    ok("Hatalı telefonla başvuru reddedilir (400)", r.status === 400, r.status);
  }
  const t = await yeni("tanitim");
  await t.goto(`${U}/tanitim`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await bekle(t, 1500);
  await t.shot("tanitim");
  await t.evaluate(() => {
    const f = document.querySelector(".jn form");
    f.ad.value = "Selin Rüzgar";
    f.tel.value = "532 765 43 21";
    f.mail.value = "selin@ornek.com";
    [...f.querySelectorAll(".rl button")].find((b) => b.textContent.trim() === "Kulüp")?.click();
  });
  // Kulüp uygulamadaki aynı listeden seçilir (yazı yetmez)
  // (form son slaytta, ekranda görünmeyebilir: tarayıcıda doğrudan)
  await t.evaluate(() => {
    const i = document.querySelector("#j-kl");
    i.value = "Didim";
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await t.waitForFunction(() => [...document.querySelectorAll("#j-kll button[data-id]")].some((b) => /Didim/i.test(b.textContent)), null, { timeout: 20000 }).catch(() => {});
  await t.evaluate(() => [...document.querySelectorAll("#j-kll button[data-id]")].find((b) => /Didim/i.test(b.textContent))?.click());
  ok("Tanıtım › Kulüp listeden seçilir", /Didim/i.test(await t.locator("#j-kl").inputValue()));
  await t.evaluate(() => document.querySelector(".jn form").requestSubmit());
  await t.getByText("Başvurun alındı").waitFor({ timeout: 20000, state: "attached" }).catch(() => {});
  ok("Tanıtım › Başvur › 'Başvurun alındı'", /Başvurun alındı/.test(await t.content()));
  await t.context().close();
  await a.goto(`${U}/settings/admin`, { waitUntil: "domcontentloaded" });
  await a.getByText("Selin Rüzgar").first().waitFor({ timeout: 60000 }).catch(() => {});
  await a.shot("basvurular");
  const bm = await metin(a);
  ok("Admin › Başvurular'da başvuru görünür (ad, kulüp)", /Selin Rüzgar/.test(bm) && /Didim/.test(bm), bm.slice(0, 300));

  // Başvurudan hesap aç (2026-12-07): kullanıcı adı = e-posta, şifre üretilir ve Admin'de görünür; kişi onunla girer
  if (!(await a.getByRole("button", { name: "Hesabı aç" }).count())) await a.getByText("Selin Rüzgar").first().click().catch(() => {});
  await a.getByRole("button", { name: "Hesabı aç" }).first().click({ timeout: 30000 });
  await a.getByRole("dialog").getByRole("button", { name: "Hesabı aç" }).click({ timeout: 20000 });
  await a.getByRole("button", { name: "Giriş bilgilerini kopyala" }).waitFor({ timeout: 180000 }).catch(() => {}); // ilk istekte sayfa derlenir
  await a.shot("basvuru-hesap");
  const hmB = await metin(a);
  const sifreB = (hmB.match(/Şifre ([A-Z][a-z]{4}-\d{4})/) || [])[1];
  ok("Başvuru › Hesabı aç: kullanıcı adı ve şifre görünür", /selin@ornek\.com/.test(hmB) && !!sifreB, hmB.slice(0, 300));
  if (sifreB) {
    const s2 = await yeni("selin");
    await girisYap(s2, "selin@ornek.com", sifreB).catch(() => {});
    ok("Açılan hesapla giriş yapılır", !new URL(s2.url()).pathname.startsWith("/login"), s2.url());
    await s2.context().close();
  }

  // Admin › Açılış: işaret kaydedilir, sayfa yenilenince durur
  await a.goto(`${U}/settings/admin`, { waitUntil: "domcontentloaded" });
  await a.getByRole("link", { name: /Açılış/ }).click({ timeout: 60000 });
  const iban = a.getByRole("checkbox", { name: /IBAN ve alıcı adı girildi/ });
  await iban.click({ timeout: 60000 });
  await bekle(a, 2000);
  await a.reload({ waitUntil: "domcontentloaded" });
  await a.getByRole("checkbox", { name: /IBAN ve alıcı adı girildi/ }).waitFor({ timeout: 60000 }).catch(() => {});
  await bekle(a, 1500);
  await a.shot("acilis");
  ok("Admin › Açılış: işaret kaydedilir, yenileyince durur", (await a.getByRole("checkbox", { name: /IBAN ve alıcı adı girildi/ }).getAttribute("aria-checked").catch(() => "")) === "true");

  // 13. Yönet ve Fitness (antrenör)
  console.log("\n  13. Yönet ve Fitness");
  await p.goto(`${U}/bilgi/yonet`, { waitUntil: "domcontentloaded" });
  await p.getByText("Günü başlat").first().waitFor({ timeout: 60000 }).catch(() => {});
  await p.shot("yonet");
  ok("Yönet açılır ('Günü başlat')", /Günü başlat|GÜNÜ BAŞLAT/.test(await metin(p)));
  await p.goto(`${U}/fitness`, { waitUntil: "domcontentloaded" });
  const hz = p.getByRole("button", { name: "Hazır programlar" }).first();
  await hz.waitFor({ timeout: 60000 }).catch(() => {});
  let hzAcik = false;
  if (await hz.count()) {
    await hz.click().catch(() => {});
    await bekle(p, 1500);
    hzAcik = (await p.getByRole("dialog").count()) > 0;
  }
  await p.shot("hazir-programlar");
  ok("Fitness › Hazır programlar açılır", hzAcik);
  await p.keyboard.press("Escape").catch(() => {});

  // 14. Veri ayrılığı: ikinci antrenör birincinin hiçbir verisini görmez (ekranda ve kurallarda)
  console.log("\n  14. İki hesabın verisi ayrı");
  const B = { ad: "Ege Antrenör", email: "ikinci@ornek.local" };
  const b = await yeni("antrenor2");
  await kaydol(b, B.ad, B.email);
  const kodB = (await oobKodlar()).find((c) => c.email === B.email && c.requestType === "VERIFY_EMAIL");
  if (kodB) await fetch(kodB.oobLink);
  const dgB = b.getByRole("dialog", { name: "E-posta doğrulama" });
  await dgB.getByRole("button", { name: "Doğruladım" }).click({ timeout: 45000 }).catch(() => {});
  await dgB.waitFor({ state: "detached", timeout: 20000 }).catch(() => {});
  await ilkAcilis(b, "");
  await b.goto(`${U}/athletes`, { waitUntil: "domcontentloaded" });
  await b.getByText("Henüz sporcu yok").waitFor({ timeout: 60000 }).catch(() => {});
  const bs = await metin(b);
  await b.shot("sporcular");
  ok("İkinci antrenör: sporcu listesi boş, birincinin sporcuları yok", /Henüz sporcu yok/.test(bs) && !/Ayşe Deniz|Mert Rüzgar|Kaan Dalga/.test(bs), bs.slice(0, 200));
  await b.goto(`${U}/calendar`, { waitUntil: "domcontentloaded" });
  await b.getByRole("button", { name: "+ Plan" }).waitFor({ timeout: 60000 }).catch(() => {});
  await bekle(b, 2000);
  ok("İkinci antrenör: takviminde birincinin planı yok", !/Optimist antrenmanı/.test(await metin(b)));
  const tb = await idToken(B.email);
  const ta = { token, uid };
  const adm = await idToken(VELORA_ADMIN);
  const oku = async (kim, yol) => (await fetch(fsUrl(yol), { headers: { authorization: `Bearer ${kim.token}` } })).status;
  ok("Kurallar: 2. antrenör 1.'nin sporcularını okuyamaz", (await oku(tb, `orgs/${ta.uid}/athletes`)) === 403);
  ok("Kurallar: 2. antrenör 1.'nin planlarını okuyamaz", (await oku(tb, `orgs/${ta.uid}/plans`)) === 403);
  ok("Kurallar: 1. antrenör 2.'nin planlarını okuyamaz", (await oku(ta, `orgs/${tb.uid}/plans`)) === 403);
  ok("Kurallar: antrenör ana hesabın başvurularını okuyamaz", (await oku(ta, `orgs/${adm.uid}/basvurular`)) === 403);
  ok("Kurallar: antrenör ana hesabın sporcularını okuyamaz", (await oku(ta, `orgs/${adm.uid}/athletes`)) === 403);
  {
    const r = await fetch(fsUrl(`orgs/${ta.uid}/plans`), { method: "POST", headers: { authorization: `Bearer ${tb.token}`, "content-type": "application/json" }, body: JSON.stringify({ fields: { title: { stringValue: "Sızma" } } }) });
    ok("Kurallar: 2. antrenör 1.'nin takvimine yazamaz", r.status === 403, r.status);
  }
  {
    const r = await fetch(`${fsUrl(`users/${tb.uid}`)}?updateMask.fieldPaths=role&updateMask.fieldPaths=orgId`, { method: "PATCH", headers: { authorization: `Bearer ${tb.token}`, "content-type": "application/json" }, body: JSON.stringify({ fields: { orgId: { stringValue: ta.uid }, role: { stringValue: "staff" } } }) });
    ok("Kurallar: kendini başkasının ekibine yazamaz", r.status === 403, r.status);
  }
  await b.context().close();

  // 15. Yetki: Admin yalnız Velora sahibinde; sporcu ana hesap alanlarına giremez
  console.log("\n  15. Yetki");
  await p.goto(`${U}/settings/admin`, { waitUntil: "domcontentloaded" });
  await bekle(p, 4000);
  ok("Antrenörde Admin sayfası boş (Başvurular yok)", !/Başvurular|Selin Rüzgar/.test(await metin(p)));
  ok("Antrenör Ayarlar'ında Admin satırı yok", await (async () => {
    await p.goto(`${U}/settings`, { waitUntil: "domcontentloaded" });
    await p.getByRole("link", { name: "Paketim" }).waitFor({ timeout: 60000 }).catch(() => {});
    return !(await p.getByRole("link", { name: /^Admin/ }).count());
  })());
  if (kul && sif) {
    const { loginEmail } = await import("../../src/lib/kinds.js");
    const sp = await idToken(loginEmail(kul), sif);
    ok("Kurallar: sporcu antrenörün sporcu listesini okuyamaz", (await oku(sp, `orgs/${ta.uid}/athletes`)) === 403);
    ok("Kurallar: sporcu ana hesabın başvurularını okuyamaz", (await oku(sp, `orgs/${adm.uid}/basvurular`)) === 403);
    {
      const r = await fetch(`${fsUrl(`users/${sp.uid}`)}?updateMask.fieldPaths=role`, { method: "PATCH", headers: { authorization: `Bearer ${sp.token}`, "content-type": "application/json" }, body: JSON.stringify({ fields: { role: { stringValue: "owner" } } }) });
      ok("Kurallar: sporcu kendini ana hesap yapamaz", r.status === 403, r.status);
    }
    const s = await yeni("sporcu2");
    await girisYap(s, kul, sif);
    await s.getByText(/Hoş geldin, Ayşe/).waitFor({ timeout: 30000 }).catch(() => {});
    const sm = await metin(s);
    ok("Sporcu ana sayfasında Yönet, Hesaplar, Admin yok", !/YÖNET|Hesaplar · toplam|Admin/i.test(sm.replace(/Velora/g, "")), sm.slice(0, 200));
    await s.goto(`${U}/settings/admin`, { waitUntil: "domcontentloaded" });
    await bekle(s, 4000);
    ok("Sporcu Admin sayfasını göremez", !/Başvurular|Selin Rüzgar/.test(await metin(s)));
    await s.context().close();
  }

  // 16. Giriş kontrolleri (kontrol listesi 2026-11-29: ekran telefona sığar, yanlış şifre, şifre sıfırlama bağlantısı, veli, çıkış)
  console.log("\n  16. Giriş kontrolleri");
  {
    const g = await yeni("giris");
    const sigar = async (yol, dugme) => {
      await g.goto(`${U}${yol}`, { waitUntil: "domcontentloaded", timeout: 120000 });
      const d = g.getByRole("button", { name: dugme }).first();
      await d.waitFor({ timeout: 60000 }).catch(() => {});
      const yana = await g.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      const kutu = await d.boundingBox().catch(() => null);
      return { yana, gorunur: !!kutu && kutu.y + kutu.height <= 844 };
    };
    const gs = await sigar("/login", "Devam");
    await g.shot("giris-ekrani");
    ok("Giriş ekranı telefona sığar (yana kaymaz, Devam görünür)", !gs.yana && gs.gorunur, JSON.stringify(gs));
    await g.getByRole("link", { name: "Kayıt ol" }).click({ timeout: 30000 });
    await g.getByRole("button", { name: /Sailing/ }).click({ timeout: 30000 });
    const kb = await g.getByRole("button", { name: "Hesap oluştur" }).boundingBox({ timeout: 30000 }).catch(() => null);
    const kyana = await g.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    await g.shot("kayit-ekrani");
    ok("Kayıt ekranı telefona sığar (yana kaymaz, Hesap oluştur görünür)", !kyana && !!kb && kb.y + kb.height <= 844, JSON.stringify({ kyana, kb }));

    // Yanlış şifre: anlaşılır hata, girişte kalır, düğme yeniden basılabilir
    await g.goto(`${U}/login`, { waitUntil: "domcontentloaded" });
    await g.getByLabel("E-posta ya da kullanıcı adı").fill(ANTRENOR.email, { timeout: 60000 });
    await g.getByRole("button", { name: "Devam" }).click();
    await g.locator("input[name=password]").fill("Yanlis9999");
    await g.locator('button[type="submit"]').click();
    await g.getByText("E-posta veya şifre hatalı.").waitFor({ timeout: 20000 }).catch(() => {});
    await g.shot("yanlis-sifre");
    ok("Yanlış şifrede 'E-posta veya şifre hatalı.', girişte kalır", /E-posta veya şifre hatalı\./.test(await metin(g)) && new URL(g.url()).pathname === "/login" && (await g.locator('button[type="submit"]').isEnabled()));
    // Bilinmeyen kullanıcı adı da aynı hatayı verir (hesap var mı belli edilmez)
    await g.goto(`${U}/login`, { waitUntil: "domcontentloaded" });
    await g.getByLabel("E-posta ya da kullanıcı adı").fill("olmayan.kisi", { timeout: 60000 });
    await g.getByRole("button", { name: "Devam" }).click();
    await g.locator("input[name=password]").fill("Yanlis9999");
    await g.locator('button[type="submit"]').click();
    await g.getByText("E-posta veya şifre hatalı.").waitFor({ timeout: 20000 }).catch(() => {});
    ok("Olmayan kullanıcı adında da aynı hata (hesap belli edilmez)", /E-posta veya şifre hatalı\./.test(await metin(g)));

    // Şifre sıfırlama bağlantısı: e-postadaki kodla yeni şifre konur (Firebase'in sayfası), yeni şifreyle girilir, eskisi geçmez
    const YENI = "Yeni5678";
    const kodR = (await oobKodlar()).filter((c) => c.email === ANTRENOR.email && c.requestType === "PASSWORD_RESET").pop();
    const rs = kodR ? await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ oobCode: kodR.oobCode, newPassword: YENI }) }) : { status: 0 };
    ok("Sıfırlama bağlantısıyla yeni şifre konur", rs.status === 200, rs.status);
    const eski = await idToken(ANTRENOR.email, SIFRE);
    ok("Eski şifre artık geçmez", !eski.token);
    let girdi = false;
    try {
      await girisYap(g, ANTRENOR.email, YENI);
      girdi = new URL(g.url()).pathname === "/";
    } catch {}
    await g.shot("yeni-sifreyle-giris");
    ok("Yeni şifreyle giriş yapılır, ana sayfa açılır", girdi, g.url());

    // Çıkış: Ayarlar › Çıkış yap → giriş ekranı; geri tuşu uygulamaya sokmaz
    await g.goto(`${U}/settings`, { waitUntil: "domcontentloaded" });
    await g.getByText("Çıkış yap", { exact: true }).last().click({ timeout: 60000 });
    await g.waitForURL((u) => u.pathname.startsWith("/login"), { timeout: 30000 }).catch(() => {});
    ok("Ayarlar › Çıkış yap giriş ekranına döner", new URL(g.url()).pathname.startsWith("/login"), g.url());
    await g.goBack().catch(() => {});
    await bekle(g, 4000);
    ok("Çıkıştan sonra geri tuşu uygulamayı açmaz", new URL(g.url()).pathname.startsWith("/login") || /Devam/.test(await metin(g)), g.url());
    await g.goto(`${U}/athletes`, { waitUntil: "domcontentloaded" });
    await g.waitForURL((u) => u.pathname.startsWith("/login"), { timeout: 30000 }).catch(() => {});
    ok("Çıkıştan sonra iç sayfa adresi girişe yönlenir", new URL(g.url()).pathname.startsWith("/login"), g.url());
    await g.context().close();

    // Veli: antrenör sporcunun velisine hesap açar; veli girer, kendi ekranını görür
    if (kul && sif) {
      const { loginEmail } = await import("../../src/lib/kinds.js");
      const sp = await idToken(loginEmail(kul), sif);
      const ta2 = await idToken(ANTRENOR.email, YENI);
      const vr = await fetch(`${U}/api/staff`, { method: "POST", headers: { authorization: `Bearer ${ta2.token}`, "content-type": "application/json" }, body: JSON.stringify({ children: [sp.uid], name: "Leyla Deniz", kind: "parent", login: "leyla.deniz", password: SIFRE, auto: true }) });
      const vj = await vr.json().catch(() => ({}));
      ok("Antrenör veliye hesap açar", vr.ok && !!vj.member?.login, `${vr.status} ${JSON.stringify(vj).slice(0, 200)}`);
      if (vj.member?.login) {
        const v = await yeni("veli");
        let vg = false;
        try {
          await girisYap(v, vj.member.login, SIFRE);
          vg = true;
        } catch {}
        ok("Veli kendi kullanıcı adıyla girer", vg, v.url());
        // İlk girişte "Velora'da ayrıca" tanıtımı: Başla
        const tan = v.getByRole("dialog", { name: "Velora'da ayrıca" });
        await tan.waitFor({ timeout: 20000 }).catch(() => {});
        if (await tan.count()) await tan.getByRole("button", { name: "Başla", exact: true }).click({ timeout: 20000 }).catch(() => {});
        await v.getByText("Yoklama", { exact: true }).first().waitFor({ timeout: 45000 }).catch(() => {});
        await bekle(v, 2000);
        await v.shot("veli-ana");
        const vm = await gorunen(v);
        ok("Veli ana sayfasında Yoklama kutusu var (Yoklamam değil)", /Yoklama/.test(vm) && !/Yoklamam/.test(vm), vm.slice(0, 200));
        const yasak = vm.replace(/Velora/g, "").match(/YÖNET|Hesaplar · toplam|Admin|Mesajlar/i);
        ok("Veli ana sayfasında Yönet, Hesaplar, Admin, Mesajlar yok", !yasak, yasak && vm.slice(Math.max(0, yasak.index - 150), yasak.index + 100));
        const vk = await idToken(loginEmail(vj.member.login), SIFRE);
        ok("Kurallar: veli antrenörün sporcu listesini okuyamaz", (await oku(vk, `orgs/${ta.uid}/athletes`)) === 403);
        await v.context().close();
      }
    }
  }

  // 17. Ana sayfa (kontrol listesi 2026-11-29): her hesap türünde ana sayfa, alt çubuk, Menü (Tümü), yana kayma; iPad; "… gibi gör"
  console.log("\n  17. Ana sayfa");
  {
    // İlk açılış pencerelerini geç (tanıtım, "Velora'da ayrıca", kulüp sorusu), ana sayfa hazır olana kadar
    const hazir = async (p) => {
      const son = Date.now() + 60000;
      while (Date.now() < son) {
        if (await p.locator('iframe[title="Velora tanıtımı"]').count()) {
          const f = p.frameLocator('iframe[title="Velora tanıtımı"]');
          await f.locator("#k-sessiz").click({ timeout: 5000 }).catch(() => {});
          await f.locator("#skip").click({ timeout: 5000 }).catch(() => {});
        }
        const ay = p.getByRole("dialog", { name: "Velora'da ayrıca" });
        if (await ay.count()) await ay.getByRole("button", { name: "Başla", exact: true }).click({ timeout: 5000 }).catch(() => {});
        const kg = p.getByRole("dialog", { name: "Kulüp seçimi" });
        if (await kg.count()) await kg.getByRole("button", { name: "Kulüpsüz devam et" }).click({ timeout: 5000 }).catch(() => {});
        const hg = p.getByRole("dialog", { name: "Hoş geldin" });
        if (await hg.count()) {
          p.hosgeldin = (await hg.innerText().catch(() => "")).replace(/\s+/g, " ");
          await hg.getByRole("button", { name: /Şimdi değil|Başla/ }).first().click({ timeout: 5000 }).catch(() => {});
        }
        // Kapalı pencereler DOM'da kalır (inert, ekran dışında): yalnız görünen açık pencere sayılır
        const acik = await p.locator('[role="dialog"][aria-modal="true"]:not([inert])').evaluateAll((els) => els.some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; }));
        if (!acik && (await p.getByRole("button", { name: "Menü" }).first().isVisible().catch(() => false))) {
          // Kulüp sorusu tanıtımdan birkaç saniye sonra gelebilir: sakin kalana kadar bekle
          if (p.sakin && Date.now() - p.sakin > 3000) return true;
          p.sakin ||= Date.now();
        } else p.sakin = 0;
        await bekle(p, 700);
      }
      return false;
    };
    const sekmeler = async (p) => (await p.locator('nav[aria-label="Sekmeler"] a').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    const yana = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    const menuMetni = async (p) => {
      await p.getByRole("button", { name: "Menü" }).first().click({ timeout: 20000 });
      const m = p.getByRole("dialog", { name: "Menü" });
      await m.waitFor({ timeout: 20000 }).catch(() => {});
      await bekle(p, 800); // açılış geçişi bitsin
      await p.shot("menu");
      const t = (await m.innerText().catch(() => "")).replace(/\s+/g, " ");
      await m.getByRole("button", { name: "Kapat" }).click().catch(() => {});
      await m.waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
      return t;
    };
    const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    // Hesaplar: ana hesap (Velora sahibi), yeni antrenör (kendi ana hesabı), çalışan (normal), sporcu, veli
    const ta3 = await idToken(ANTRENOR.email, "Yeni5678");
    const cr = await fetch(`${U}/api/staff`, { method: "POST", headers: { authorization: `Bearer ${ta3.token}`, "content-type": "application/json" }, body: JSON.stringify({ name: "Can Çalışan", kind: "staff", login: "can.calisan", password: SIFRE, auto: true }) });
    const cj = await cr.json().catch(() => ({}));
    ok("Antrenör çalışana hesap açar", cr.ok && !!cj.member?.login, `${cr.status} ${JSON.stringify(cj).slice(0, 200)}`);
    const HESAP = [
      { ad: "ana", kim: VELORA_ADMIN, sifre: SIFRE, tabs: ["Ana sayfa", "Takvim", "Mesajlar", "Görevler"], para: true },
      { ad: "antrenor3", kim: ANTRENOR.email, sifre: "Yeni5678", tabs: ["Ana sayfa", "Takvim", "Mesajlar", "Görevler"], para: false },
      cj.member?.login && { ad: "calisan", kim: cj.member.login, sifre: SIFRE, tabs: ["Ana sayfa", "Takvim", "Mesajlar", "İngilizce"], para: false },
      kul && sif && { ad: "sporcu3", kim: kul, sifre: sif, tabs: ["Ana sayfa", "Takvim", "Fitness", "İngilizce"], para: false, sporcu: true },
      kul && sif && { ad: "veli2", kim: "leyla.deniz", sifre: SIFRE, tabs: ["Ana sayfa", "Takvim", "İngilizce"], para: false, sporcu: true },
    ].filter(Boolean);
    for (const H of HESAP) {
      const p3 = await yeni(H.ad);
      try {
        await girisYap(p3, H.kim, H.sifre);
      } catch {}
      const hz = await hazir(p3);
      await bekle(p3, 2500);
      await p3.shot("ana-sayfa");
      ok(`${H.ad}: ana sayfa açılır`, hz && new URL(p3.url()).pathname === "/", p3.url());
      ok(`${H.ad}: ana sayfa yana kaymaz`, !(await yana(p3)));
      const sk = await sekmeler(p3);
      ok(`${H.ad}: alt çubuk ${H.tabs.join(", ")}`, esit(sk, H.tabs), sk.join(", "));
      const asistan = (await p3.getByRole("button", { name: "Asistan" }).count()) > 0;
      if (H.ad === "sporcu3") ok(`${H.ad}: asistan düğmesi yok`, !asistan);
      else if (!H.sporcu) ok(`${H.ad}: asistan düğmesi var`, asistan);
      const mt = await menuMetni(p3);
      ok(`${H.ad}: Menü açılır, gruplar var`, /GÜNLÜK|Günlük/.test(mt) && /Fitness|KİŞİSEL|Kişisel/.test(mt), mt.slice(0, 200));
      // Hesaplar (banka, Gmail) yalnız Velora sahibinde; Fiş / Fatura her ana hesapta (kendi fişleri)
      const hesaplar = /Hesaplar/.test(mt);
      ok(`${H.ad}: Menü'de Hesaplar ${H.para ? "var" : "yok"}`, hesaplar === H.para, mt.slice(0, 300));
      if (H.ad === "calisan" || H.sporcu) ok(`${H.ad}: Menü'de Fiş / Fatura yok`, !/Fiş \/ Fatura/.test(mt), mt.slice(0, 300));
      if (H.ad === "sporcu3") ok("sporcu3: karşılama ekranında Mesajlar yok", !!p3.hosgeldin && !/Mesajlar/.test(p3.hosgeldin), p3.hosgeldin || "karşılama görülmedi");
      if (H.sporcu) ok(`${H.ad}: Menü'de Yönet, Admin, Mesajlar yok`, !/Yönet|Admin|Mesajlar/.test(mt), mt.slice(0, 300));
      if (H.ad === "ana") {
        const at = await gorunen(p3);
        ok("ana: Hava ve gün şeridi görünür", /BUGÜN/.test(at) && /Hava|°/.test(at), at.slice(0, 200));
        // "… gibi gör": Normal kullanıcı düzeni, şerit, Geri dön
        await p3.goto(`${U}/settings`, { waitUntil: "domcontentloaded" });
        await p3.getByText("Normal kullanıcı gibi gör").click({ timeout: 60000 });
        await p3.waitForURL((u) => u.pathname === "/", { timeout: 30000 }).catch(() => {});
        await p3.getByText("Normal kullanıcı gibi görüyorsun").waitFor({ timeout: 30000 }).catch(() => {});
        await bekle(p3, 1500);
        await p3.shot("gibi-gor-normal");
        const gs = await sekmeler(p3);
        ok("ana: 'Normal kullanıcı gibi gör' şerit ve normal alt çubuk", /Normal kullanıcı gibi görüyorsun/.test(await metin(p3)) && esit(gs, HESAP.find((x) => x.ad === "calisan")?.tabs || gs), gs.join(", "));
        await p3.getByRole("button", { name: "Geri dön" }).click({ timeout: 20000 }).catch(() => {});
        await bekle(p3, 1500);
        ok("ana: Geri dön ile kendi düzeni", !/gibi görüyorsun/.test(await metin(p3)) && esit(await sekmeler(p3), H.tabs));
        await p3.goto(`${U}/settings`, { waitUntil: "domcontentloaded" });
        await p3.getByText("Sporcu gibi gör").click({ timeout: 60000 });
        await p3.getByText("Sporcu gibi görüyorsun").waitFor({ timeout: 30000 }).catch(() => {});
        await bekle(p3, 1500);
        await p3.shot("gibi-gor-sporcu");
        const ss = await sekmeler(p3);
        ok("ana: 'Sporcu gibi gör' şerit ve sporcu alt çubuğu", /Sporcu gibi görüyorsun/.test(await metin(p3)) && esit(ss, ["Ana sayfa", "Takvim", "Fitness", "İngilizce"]), ss.join(", "));
        await p3.getByRole("button", { name: "Geri dön" }).click({ timeout: 20000 }).catch(() => {});
        await bekle(p3, 1000);
        // iPad yatay: sol menü, alt çubuk yok; dikey: alt çubuk
        await p3.setViewportSize({ width: 1180, height: 820 });
        await p3.goto(`${U}/`, { waitUntil: "domcontentloaded" });
        await hazir(p3).catch(() => {});
        await bekle(p3, 2500);
        await p3.shot("ipad-yatay");
        const sol = await p3.locator("nav.sidenav").isVisible().catch(() => false);
        ok("iPad yatay: sol menü görünür, yana kaymaz", sol && !(await yana(p3)));
        await p3.setViewportSize({ width: 820, height: 1180 });
        await bekle(p3, 1500);
        await p3.shot("ipad-dikey");
        ok("iPad dikey: alt çubuk görünür, yana kaymaz", (await p3.locator('nav[aria-label="Sekmeler"]').isVisible().catch(() => false)) && !(await yana(p3)));
      }
      await p3.context().close();
    }
  }

  // 18. Günlük (kontrol listesi 2026-11-29): görev, not, plan, arşiv, doğum günü; ekle, düzenle, bitir, sil, Geri al
  console.log("\n  18. Günlük");
  {
    const g = await yeni("gunluk");
    await girisYap(g, ANTRENOR.email, "Yeni5678");
    const gt = () => gorunen(g);
    const vis = (s) => g.getByText(s).filter({ visible: true }).first();
    // Görev
    await g.goto(`${U}/tasks`, { waitUntil: "domcontentloaded" });
    await g.getByRole("button", { name: "Görev", exact: true }).first().click({ timeout: 60000 });
    const yg = g.getByRole("dialog", { name: "Yeni görev" });
    await yg.getByPlaceholder(/Ne yapılmalı/).fill("Yelkenleri kontrol et");
    await yg.getByRole("button", { name: "Bugün", exact: true }).click();
    await yg.getByRole("button", { name: "Kaydet", exact: true }).click();
    await bekle(g, 2000);
    ok("Görevler: görev eklenir (Bugün)", /BUGÜN ?1 Yelkenleri kontrol et/.test(await gt()), (await gt()).slice(0, 200));
    await g.getByRole("button", { name: "Yapıldı olarak işaretle" }).first().click();
    await bekle(g, 1500);
    ok("Görevler: bitirilir ('1 yapıldı')", /1 yapıldı/.test(await gt()) && /Açık görev yok/.test(await gt()));
    await g.getByRole("button", { name: /Geri al/ }).first().click({ timeout: 5000 }).catch(() => {});
    await bekle(g, 1500);
    ok("Görevler: bitirme Geri al ile döner", /Yelkenleri kontrol et/.test(await gt()) && /1 açık/.test(await gt()));
    await g.getByRole("button", { name: /Yelkenleri kontrol et/ }).first().click();
    await g.getByRole("button", { name: "Sil", exact: true }).last().click({ timeout: 10000 });
    await bekle(g, 1200);
    ok("Görevler: silinir, 'Geri al' çıkar", /Görev silindi/.test(await gt()) && /Görev yok/.test(await gt()));
    await g.getByRole("button", { name: /Geri al/ }).first().click({ timeout: 5000 }).catch(() => {});
    await bekle(g, 1500);
    ok("Görevler: silme Geri al ile döner", /Yelkenleri kontrol et/.test(await gt()));

    // Not
    await g.goto(`${U}/notes/new`, { waitUntil: "domcontentloaded" });
    await g.getByPlaceholder("Başlık", { exact: true }).fill("Tekne bakımı", { timeout: 60000 });
    await g.getByPlaceholder("Yaz", { exact: true }).fill("Dümen pimi");
    await bekle(g, 1500);
    await g.getByRole("link", { name: "Geri" }).first().click();
    await bekle(g, 2500);
    ok("Notlar: not yazılır, Geri ile kaydedilir", /Tekne bakımı/.test(await gt()));
    await vis("Tekne bakımı").click();
    await g.getByPlaceholder("Yaz", { exact: true }).fill("Dümen pimi, halat", { timeout: 20000 });
    await bekle(g, 1500);
    await g.getByRole("link", { name: "Geri" }).first().click();
    await bekle(g, 2500);
    await vis("Dümen pimi, halat").waitFor({ timeout: 15000 }).catch(() => {});
    ok("Notlar: düzenleme listede görünür", /Dümen pimi, halat/.test(await gt()), (await gt()).slice(0, 200));
    await g.reload({ waitUntil: "domcontentloaded" });
    await vis("Tekne bakımı").waitFor({ timeout: 30000 }).catch(() => {});
    await bekle(g, 1500);
    await g.shot("not-duzenleme");
    ok("Notlar: düzenleme yenileyince de kalır (kaydedildi)", /Dümen pimi, halat/.test(await gt()), (await gt()).slice(0, 200));
    await vis("Tekne bakımı").click();
    await g.getByRole("button", { name: "Tamamla" }).click({ timeout: 20000 });
    await bekle(g, 2500);
    ok("Notlar: Tamamla ile listeden çıkar", !/Tekne bakımı/.test(await gt()));
    await g.goto(`${U}/archive`, { waitUntil: "domcontentloaded" });
    await vis("Tekne bakımı").waitFor({ timeout: 30000 }).catch(() => {});
    ok("Arşiv: tamamlanan not arşivde (Notlar 1)", /Tekne bakımı/.test(await gt()) && /Notlar 1/.test(await gt()), (await gt()).slice(0, 200));
    await g.getByPlaceholder("Arşivde ara").fill("bakım");
    await bekle(g, 1000);
    ok("Arşiv: arama bulur", /Tekne bakımı/.test(await gt()));
    await g.getByPlaceholder("Arşivde ara").fill("olmayan kelime");
    await bekle(g, 1000);
    ok("Arşiv: olmayanı bulmaz", !/Tekne bakımı/.test(await gt()));

    // Plan: saatle ekle, Planlar'da görün, aç, sil, Geri al
    await g.goto(`${U}/calendar`, { waitUntil: "domcontentloaded" });
    await g.getByRole("button", { name: "+ Plan" }).click({ timeout: 60000 });
    const yp = g.getByRole("dialog", { name: "Yeni plan" });
    await yp.locator("input, textarea").first().fill("Sabah antrenmanı");
    await yp.getByRole("button", { name: "10:00", exact: true }).click();
    await yp.getByRole("button", { name: "Kaydet", exact: true }).click();
    await bekle(g, 2500);
    ok("Takvim: plan saatle eklenir (10:00)", /10:00 Sabah antrenmanı/.test(await gt()));
    await g.goto(`${U}/plans`, { waitUntil: "domcontentloaded" });
    await vis("Sabah antrenmanı").waitFor({ timeout: 30000 }).catch(() => {});
    ok("Planlar: plan görünür", /Sabah antrenmanı/.test(await gt()));
    await vis("Sabah antrenmanı").click();
    const pl = g.locator('[role="dialog"][aria-label="Plan"]:not([inert])').first();
    await pl.waitFor({ timeout: 20000 }).catch(() => {});
    const plAd = await pl.locator("input, textarea").first().inputValue().catch(() => "");
    ok("Plan açılır (ad, bugün, saat 10:00)", /Sabah antrenmanı/.test(plAd) && /Bugün/.test(await pl.innerText().catch(() => "")) && /10:00/.test(await pl.innerText().catch(() => "")), plAd);
    await g.shot("plan");
    await pl.getByRole("button", { name: "Planı sil" }).click({ timeout: 20000 });
    await bekle(g, 1500);
    ok("Plan silinir, 'Geri al' çıkar", !/Sabah antrenmanı/.test((await gt()).replace(/Geri al.*$/, "")) && /Geri al/.test(await gt()), (await gt()).slice(0, 200));
    await g.getByRole("button", { name: /Geri al/ }).first().click({ timeout: 5000 }).catch(() => {});
    await bekle(g, 2000);
    ok("Plan: silme Geri al ile döner", /Sabah antrenmanı/.test(await gt()));

    // Doğum günü
    await g.goto(`${U}/birthdays`, { waitUntil: "domcontentloaded" });
    await bekle(g, 2000);
    ok("Doğum günleri: boşken 'Doğum günü eklenmedi'", /Doğum günü eklenmedi/.test(await gt()));
    await g.goto(`${U}/calendar`, { waitUntil: "domcontentloaded" });
    await g.getByRole("button", { name: "Doğum günü ekle" }).click({ timeout: 60000 });
    const dg = g.getByRole("dialog", { name: "Doğum günü ekle" });
    await dg.getByPlaceholder(/Ayşe Teyze/).fill("Ayşe Teyze");
    await dg.getByRole("button", { name: "Kaydet", exact: true }).click();
    await bekle(g, 2000);
    await g.goto(`${U}/birthdays`, { waitUntil: "domcontentloaded" });
    await vis("Ayşe Teyze").waitFor({ timeout: 30000 }).catch(() => {});
    await g.shot("dogum-gunu");
    ok("Doğum günü eklenir, listede görünür", /Ayşe Teyze/.test(await gt()), (await gt()).slice(0, 200));
    for (const y of ["/calendar", "/plans", "/tasks", "/notes", "/archive", "/birthdays"]) {
      await g.goto(`${U}${y}`, { waitUntil: "domcontentloaded" });
      await bekle(g, 1500);
      if (await g.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) ok(`${y} yana kaymaz`, false);
    }
    ok("Günlük sayfaları yana kaymaz", true);
    await g.context().close();
  }

  // 19. Kulüp ve sporcular (kontrol listesi 2026-11-29): sayfalar, yoklama, sporcu ayrıntısı ve düzenleme, aidat, envanter;
  // sporcu Yoklamam ve veli yoklaması aynı kaydı görür
  console.log("\n  19. Kulüp ve sporcular");
  {
    const k = await yeni("kulup");
    await girisYap(k, ANTRENOR.email, "Yeni5678");
    const kt = () => gorunen(k);
    const kay = () => k.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    const bozuk = [];
    for (const y of ["/athletes", "/athletes/attendance", "/bilgi/yonet", "/training", "/athletes/races", "/races", "/media", "/dues", "/inventory", "/bilgi"]) {
      const r = await k.goto(`${U}${y}`, { waitUntil: "domcontentloaded" });
      await bekle(k, 2500);
      const t = await kt();
      if (!r || r.status() >= 400 || /Bir şeyler ters gitti|Application error|404/.test(t) || (await kay())) bozuk.push(y);
    }
    ok("Kulüp sayfaları açılır, yana kaymaz (10 sayfa)", !bozuk.length, bozuk.join(", "));

    // Yoklama: Ayşe geldi, Mert yok; yenileyince durur
    await k.goto(`${U}/athletes/attendance`, { waitUntil: "domcontentloaded" });
    const sat = (n) => k.getByRole("listitem").filter({ hasText: n });
    await sat("Ayşe Deniz").getByRole("button", { name: "Geldi" }).click({ timeout: 60000 });
    await sat("Mert Rüzgar").getByRole("button", { name: "Yok" }).click();
    await bekle(k, 2000);
    ok("Yoklama: işaretlenir ('2 / … işaretli', 1 sporcu gelmedi)", /2 \/ \d+ işaretli/.test(await kt()) && /1 sporcu gelmedi/.test(await kt()), (await kt()).slice(0, 200));
    await k.reload({ waitUntil: "domcontentloaded" });
    await bekle(k, 4000);
    const basili = await sat("Ayşe Deniz").getByRole("button", { name: "Geldi" }).getAttribute("aria-pressed").catch(() => "");
    ok("Yoklama: yenileyince işaretler durur", basili === "true" && /2 \/ \d+ işaretli/.test(await kt()), basili);
    await k.shot("yoklama");

    // Sporcu ayrıntısı: devam, düzenle-kaydet
    await k.goto(`${U}/athletes`, { waitUntil: "domcontentloaded" });
    await k.getByRole("link", { name: /Ayşe Deniz/ }).first().click({ timeout: 60000 });
    await k.waitForURL(/\/athletes\/[^/]+$/, { timeout: 30000 }).catch(() => {});
    await bekle(k, 3000);
    ok("Sporcu ayrıntısı: bugünkü yoklama görünür (DEVAM, 1 Geldi)", /DEVAM/i.test(await kt()) && /1 Geldi/.test(await kt()), ((await kt()).match(/DEVAM.{0,80}/i) || [""])[0]);
    await k.getByRole("button", { name: "Düzenle" }).click({ timeout: 30000 });
    const ed = k.locator('[role="dialog"][aria-label="Sporcuyu düzenle"]:not([inert])');
    await ed.getByPlaceholder("Veli ad soyad").fill("Zeynep Deniz", { timeout: 20000 });
    await ed.getByRole("button", { name: "Kaydet", exact: true }).click();
    await bekle(k, 2000);
    await k.reload({ waitUntil: "domcontentloaded" });
    await k.getByText("Zeynep Deniz").filter({ visible: true }).first().waitFor({ timeout: 30000 }).catch(() => {});
    ok("Sporcu düzenlenir, yenileyince kalır (veli adı)", /Zeynep Deniz/.test(await kt()));

    // Aidat: ödeme yaz, listede ve sporcuda görünür
    await k.goto(`${U}/dues`, { waitUntil: "domcontentloaded" });
    await k.getByRole("button", { name: "Ödeme" }).first().click({ timeout: 60000 });
    await k.locator('[role="dialog"][aria-label="Sporcu seç"]:not([inert])').getByText("Ayşe Deniz").click({ timeout: 20000 });
    const od = k.locator('[role="dialog"][aria-label="Ayşe Deniz · ödeme ekle"]:not([inert])');
    await od.getByLabel(/Tutar/).fill("500", { timeout: 20000 });
    await od.getByRole("button", { name: "Kaydet", exact: true }).click();
    await bekle(k, 2500);
    await k.reload({ waitUntil: "domcontentloaded" });
    await bekle(k, 4000);
    ok("Aidat: ödeme yazılır, yenileyince 'Son ödeme' görünür", /Ayşe Deniz Son ödeme/.test(await kt()), (await kt()).slice(0, 200));

    // Envanter: ilk açılışta iki hazır envanter, çift değil (kontrol listesi: yeni hesapta ikişer çıkıyordu)
    await k.goto(`${U}/inventory`, { waitUntil: "domcontentloaded" });
    await k.getByText(/\d+ envanter/).first().waitFor({ timeout: 30000 }).catch(() => {});
    await bekle(k, 2000);
    await k.reload({ waitUntil: "domcontentloaded" });
    await k.getByText(/\d+ envanter/).first().waitFor({ timeout: 30000 }).catch(() => {});
    ok("Envanter: 2 hazır envanter, çift değil", /(^| )2 envanter/.test(await kt()), ((await kt()).match(/\d+ envanter/) || [""])[0]);
    await k.context().close();

    // Sporcu Yoklamam ve veli: aynı kayıt
    if (kul && sif) {
      const s = await yeni("sporcu-yoklama");
      await girisYap(s, kul, sif);
      await s.goto(`${U}/my-attendance`, { waitUntil: "domcontentloaded" });
      await s.getByText(/SON ANTRENMANLAR/i).first().waitFor({ timeout: 30000 }).catch(() => {});
      await bekle(s, 1500);
      ok("Sporcu › Yoklamam: bugün 'Geldi'", /1 geldi/i.test(await gorunen(s)) && /Geldi 1/.test(await gorunen(s)), (await gorunen(s)).slice(0, 200));
      await s.context().close();
      const v = await yeni("veli-yoklama");
      await girisYap(v, "leyla.deniz", SIFRE);
      await v.goto(`${U}/my-attendance`, { waitUntil: "domcontentloaded" });
      await v.getByText(/SON ANTRENMANLAR/i).first().waitFor({ timeout: 30000 }).catch(() => {});
      await bekle(v, 1500);
      await v.shot("veli-yoklama");
      ok("Veli: çocuğun yoklaması görünür (1 geldi)", /1 geldi/i.test(await gorunen(v)), (await gorunen(v)).slice(0, 200));
      await v.context().close();
    }
  }

  ok("Sayfa hatası yok", !hatalar.length, hatalar.map((h) => h.slice(0, 200)).slice(0, 5).join(" | "));
  if (hatalar.length) (await import("node:fs")).writeFileSync(`${OUT}hatalar.txt`, hatalar.join("\n\n"));
} catch (e) {
  ok("Test tamamlandı", false, e.message.split("\n")[0]);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await server.stop();
  if (emu) await emu.stop();
}
const kalan = rows.filter((r) => !r.ok);
console.log(`\n${rows.length - kalan.length}/${rows.length} geçti · ${Math.round((Date.now() - T0) / 1000)} sn${kalan.length ? `\nKALAN:\n${kalan.map((r) => `  ✗ ${r.adim}`).join("\n")}` : ""}`);
process.exit(kalan.length ? 1 : 0);

// SİMÜLATÖR: uygulamanın akışlarını gerçek uygulamayla oynatır ve kaydeder (video + adım listesi).
//   node scripts/simulator/calistir.mjs [akış adı …] [--cihaz telefon|ipad|hepsi] [--cikis klasör]
// Akışlar scripts/simulator/akislar/*.mjs (adım adım: git, dokun, yaz, bekle; her adımın bir yazısı).
// Çıktı: <akış>-<cihaz>.mp4 ve <akış>.json (adımların saniyesi ve yazısı; oynatıcı sayfası ve video düzenleme için).
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { kur, seed, SIFRE } from "./kur.mjs";
import { havaOrnek } from "./hava-ornek.mjs";
import { ornekKulup } from "./ornek-kulup.mjs";

const arg = process.argv.slice(2);
const opt = (k, d) => (arg.includes(k) ? arg[arg.indexOf(k) + 1] : d);
const OUT = opt("--cikis", new URL("./cikti/", import.meta.url).pathname).replace(/\/?$/, "/");
const CIHAZ = { telefon: { width: 390, height: 844, isMobile: true, hasTouch: true }, ipad: { width: 1180, height: 820, isMobile: true, hasTouch: true } };
const cihazlar = opt("--cihaz", "telefon") === "hepsi" ? Object.keys(CIHAZ) : [opt("--cihaz", "telefon")];
const AK = new URL("./akislar/", import.meta.url).pathname;
const adlar = arg.filter((a, i) => !a.startsWith("--") && !arg[i - 1]?.startsWith("--"));
const akislar = (adlar.length ? adlar : readdirSync(AK).filter((f) => f.endsWith(".mjs")).map((f) => f.slice(0, -4))).sort();
mkdirSync(OUT, { recursive: true });

// Dokunma izi (yalnız kayıtta; uygulamaya eklenmez)
const IZ = `addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='nextjs-portal{display:none!important}.__sim-iz{position:fixed;z-index:2147483647;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.45);box-shadow:0 0 0 2px rgba(0,0,0,.25),0 6px 16px rgba(0,0,0,.25);pointer-events:none;animation:__simiz .65s ease-out forwards}@keyframes __simiz{0%{transform:scale(.6);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(1.45);opacity:0}}';document.head.appendChild(st)})`;

async function tarayici() {
  const { chromium } = await import("playwright-core");
  for (const p of ["/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", "/opt/pw-browsers/chromium/chrome-linux64/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"]) if (existsSync(p)) return chromium.launch({ executablePath: p });
  try {
    return await chromium.launch({ channel: "chrome" });
  } catch {
    return chromium.launch();
  }
}

function hedef(p, h) {
  if (typeof h === "string") return p.locator(h).first();
  const kok = h.icinde ? p.getByRole("dialog", { name: h.icinde }) : p;
  if (h.rol) return kok.getByRole(h.rol, { name: h.ad, exact: h.tam ?? false }).first();
  if (h.etiket) return kok.getByLabel(h.etiket, { exact: true }).first();
  if (h.metin) return kok.getByText(h.metin, { exact: h.tam ?? false }).first();
  if (h.css) return kok.locator(h.css).first();
  throw new Error("hedef? " + JSON.stringify(h));
}

async function oynat(U, browser, ad, akis, cihaz) {
  const ctx = await browser.newContext({ viewport: { width: CIHAZ[cihaz].width, height: CIHAZ[cihaz].height }, isMobile: CIHAZ[cihaz].isMobile, hasTouch: CIHAZ[cihaz].hasTouch, deviceScaleFactor: 2, locale: "tr-TR", timezoneId: "Europe/Istanbul", serviceWorkers: "block", geolocation: { latitude: 37.37, longitude: 27.27 }, permissions: ["geolocation"] });
  await ctx.addInitScript(IZ);
  await ctx.addInitScript(() => localStorage.setItem("sa-fit-sessiz", "1"));
  await ctx.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "api.open-meteo.com") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(havaOrnek()), headers: { "access-control-allow-origin": "*" } });
    if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1" && !u.hostname.endsWith("gstatic.com")) return r.abort();
    return r.continue();
  });
  let p = await ctx.newPage();
  p.on("pageerror", (e) => console.log(`    ! ${e.message.slice(0, 160)}`));
  await p.addLocatorHandler(p.getByRole("button", { name: "Hayır, teşekkürler" }), (b) => b.click());
  const W = (ms) => new Promise((r) => setTimeout(r, ms));
  // Önceden giriş (kayda girmez)
  if (akis.hesap) {
    await p.goto(`${U}/login`, { waitUntil: "domcontentloaded", timeout: 180000 });
    await p.getByLabel("E-posta ya da kullanıcı adı").fill(akis.hesap, { timeout: 180000 });
    await p.getByRole("button", { name: "Devam" }).click();
    await p.locator("input[name=password]").fill(SIFRE);
    await p.locator('button[type="submit"]').click();
    await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 });
    await W(5000);
    for (const yol of akis.isit || []) await p.goto(U + yol, { waitUntil: "load", timeout: 180000 }).then(() => W(2500)); // ilk derleme kayda girmesin
  }
  // Kayıt yeni sekmede başlar (önceki sekmenin geçmişi ve sayfası taşınmaz; uygulama soğuk açılır)
  if (akis.hesap) {
    const eski = p;
    p = await ctx.newPage();
    await eski.close();
    p.on("pageerror", (e) => console.log(`    ! ${e.message.slice(0, 160)}`));
    await p.addLocatorHandler(p.getByRole("button", { name: "Hayır, teşekkürler" }), (b) => b.click());
  }
  const dir = `${OUT}.kare/${ad}-${cihaz}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(p);
  const kareler = [];
  const t0 = Date.now();
  cdp.on("Page.screencastFrame", (e) => {
    const f = `${dir}${String(kareler.length).padStart(5, "0")}.jpg`;
    writeFileSync(f, Buffer.from(e.data, "base64"));
    kareler.push({ f, t: (Date.now() - t0) / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, everyNthFrame: 1 });
  const adimlar = [];
  for (const a of akis.adimlar) {
    if (a.cihaz && a.cihaz !== cihaz) continue;
    adimlar.push({ t: +((Date.now() - t0) / 1000).toFixed(2), yazi: a.yazi || "" });
    try {
      if (a.git) {
        // Yeni sayfa yüklenince ekran kaydı yeniden başlatılır (Chrome yükleme sonrası kare göndermeyi bırakabiliyor)
        await p.goto(U + a.git, { waitUntil: "commit", timeout: 120000 });
        await cdp.send("Page.stopScreencast").catch(() => {});
        await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, everyNthFrame: 1 });
      }
      if (a.dokun) {
        const l = hedef(p, a.dokun);
        await l.waitFor({ timeout: 30000 });
        await l.scrollIntoViewIfNeeded().catch(() => {});
        const b = await l.boundingBox();
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        await p.evaluate(([x, y]) => { const d = document.createElement("div"); d.className = "__sim-iz"; d.style.left = x + "px"; d.style.top = y + "px"; document.body.appendChild(d); setTimeout(() => d.remove(), 700); }, [x, y]);
        await W(260);
        await p.mouse.click(x, y);
      }
      if (a.yaz) {
        const l = hedef(p, a.yaz.hedef);
        await l.click({ timeout: 30000 });
        for (const ch of a.yaz.metin) await p.keyboard.type(ch).then(() => W(65));
      }
      if (a.kaydir) await p.mouse.wheel(0, a.kaydir);
      if (a.bekleMetin) await p.getByText(a.bekleMetin).first().waitFor({ timeout: 30000 });
    } catch (e) {
      console.log(`    ✗ "${a.yazi}": ${String(e.message).split("\n")[0].slice(0, 200)}`);
      adimlar.at(-1).hata = String(e.message).split("\n")[0].slice(0, 200);
    }
    await W(a.bekle ?? 1600);
    if (process.env.SIM_IZ) console.log(`    · ${a.yazi} → ${new URL(p.url()).pathname}`);
  }
  await W(600);
  await cdp.send("Page.stopScreencast");
  const son = (Date.now() - t0) / 1000;
  await ctx.close();
  // Kareler gerçek zamanlarıyla videoya (değişmeyen ekran = uzun kare)
  const ls = kareler.map((k, i) => `file '${k.f}'\nduration ${Math.max(0.001, (kareler[i + 1]?.t ?? son) - k.t).toFixed(3)}`).join("\n") + `\nfile '${kareler.at(-1)?.f}'\n`;
  writeFileSync(`${dir}liste.txt`, ls);
  const mp4 = `${OUT}${ad}-${cihaz}.mp4`;
  const ilk = kareler[0]?.t || 0;
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${dir}liste.txt`, "-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "22", "-movflags", "+faststart", mp4], { encoding: "utf8" });
  if (r.status) console.log(r.stderr.slice(-500));
  rmSync(dir, { recursive: true, force: true });
  return { cihaz, video: `${ad}-${cihaz}.mp4`, sure: +(son - ilk).toFixed(1), adimlar: adimlar.map((x) => ({ ...x, t: +Math.max(0, x.t - ilk).toFixed(2) })) };
}

const s = await kur();
let browser;
try {
  await seed(ornekKulup());
  browser = await tarayici();
  for (const ad of akislar) {
    const akis = (await import(`${AK}${ad}.mjs`)).default;
    console.log(`\n  ▶ ${akis.ad}`);
    const sonuc = { ad: akis.ad, kim: akis.kim || "", tarih: new Date().toISOString(), kayitlar: [] };
    for (const c of cihazlar) {
      const k = await oynat(s.url, browser, ad, akis, c);
      console.log(`    ${c}: ${k.sure} sn, ${k.adimlar.length} adım${k.adimlar.some((x) => x.hata) ? " (hatalı adım var)" : ""}`);
      sonuc.kayitlar.push(k);
    }
    writeFileSync(`${OUT}${ad}.json`, JSON.stringify(sonuc, null, 1));
  }
} finally {
  await browser?.close().catch(() => {});
  await s.stop();
}
process.exit(0);

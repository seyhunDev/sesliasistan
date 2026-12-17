// Simülatör oynatıcı sayfası: cikti/*.json + videolardan tek sayfa (cikti/index.html). Artifact olarak yayınlanır.
//   node scripts/simulator/sayfa.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const OUT = new URL("./cikti/", import.meta.url).pathname;
const PLAN = JSON.parse(readFileSync(new URL("./plan.json", import.meta.url), "utf8"));
const akislar = readdirSync(OUT).filter((f) => f.endsWith(".json")).sort().map((f) => ({ id: f.slice(0, -5), ...JSON.parse(readFileSync(OUT + f, "utf8")) }));
const veri = JSON.stringify({ akislar, plan: PLAN }).replace(/</g, "\\u003c");
const html = readFileSync(new URL("./sayfa.html", import.meta.url), "utf8").replace("__VERI__", veri);
writeFileSync(OUT + "index.html", html);
console.log(`cikti/index.html (${akislar.length} akış)`);

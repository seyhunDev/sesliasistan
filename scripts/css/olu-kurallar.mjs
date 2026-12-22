// ÖLÜ CSS KURALLARI (2026-12-22, yapı temizliği): src altındaki CSS'te, sınıflarından biri hiçbir JS/JSX dosyasında (src, public,
// mobil) geçmeyen kuralları bulur. Böyle bir kural hiçbir öğeye uyamaz; silinince görünüm değişmez.
// Kullanım: node scripts/css/olu-kurallar.mjs .            (yalnız sayar)
//           node scripts/css/olu-kurallar.mjs . --write    (siler)
// Sınıf adı `ad-${x}` ya da "ad-" + x ile kuruluyorsa "ad-" ile başlayanlar canlı sayılır. :not() içi bakılmaz; :is/:where/:has
// içinde yalnız bütün seçenekler ölüyse ölü sayılır.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
const ROOT = (await import("node:path")).resolve(process.argv[2] || "."); const WRITE = process.argv.includes("--write");
const req = createRequire(ROOT + "/package.json"); const postcss = req("postcss");
const files = execSync(`cd ${ROOT} && git ls-files 'src/**/*.js' 'src/**/*.jsx' 'src/**/*.mjs' 'src/*.js' 'public/**/*.js' 'public/**/*.html' 'mobil/**/*.html'`).toString().trim().split("\n");
const words = new Set(); const prefixes = new Set(); let big = "";
for (const f of files) { const s = readFileSync(ROOT + "/" + f, "utf8"); big += "\n" + s;
  for (const m of s.matchAll(/[A-Za-z_][\w-]*/g)) words.add(m[0]);
  for (const m of s.matchAll(/([A-Za-z_][\w-]*-)\$\{/g)) prefixes.add(m[1]);
  for (const m of s.matchAll(/([A-Za-z_][\w-]*-)["'`]\s*\+/g)) prefixes.add(m[1]); }
const P = [...prefixes];
const alive = (c) => words.has(c) || (/[^\w-]/.test(c) && big.includes(c)) || P.some((p) => c.startsWith(p));
const splitSel = (sel) => { const out = []; let d = 0, cur = ""; for (const ch of sel) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()).filter(Boolean); };
const cls = (s) => [...s.matchAll(/\.((?:[A-Za-z_]|\\.)(?:[\w-]|\\.)*)/g)].map((x) => x[1].replace(/\\/g, ""));
const dead = (sel) => {
  let s = sel.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, "");
  let groupDead = false;
  s = s.replace(/:(is|where|has)\((?:[^()]|\([^()]*\))*\)/g, (m) => { const alts = splitSel(m.slice(m.indexOf("(") + 1, -1)); if (alts.every((a) => cls(a).some((c) => !alive(c)))) groupDead = true; return ""; });
  return groupDead || cls(s).some((c) => !alive(c));
};
const css = execSync(`cd ${ROOT} && git ls-files 'src/**/*.css'`).toString().trim().split("\n");
let before = 0, after = 0, rr = 0, rs = 0;
for (const f of css) {
  const src = readFileSync(ROOT + "/" + f, "utf8"); before += src.split("\n").length;
  const root = postcss.parse(src);
  const removed = new Set();
  root.walkRules((r) => {
    if (r.parent?.type === "atrule" && /keyframes/.test(r.parent.name)) return;
    const sels = splitSel(r.selector); const keep = sels.filter((s) => !dead(s));
    if (!keep.length) { removed.add(r); rr++; }
    else if (keep.length < sels.length) { rs += sels.length - keep.length; r.selector = keep.join(",\n"); }
  });
  for (const r of removed) { const prev = r.prev(); if (prev?.type === "comment" && !/\n\s*\n/.test(r.raws.before || "")) removed.add(prev); }
  for (const n of removed) n.remove();
  let again = true; while (again) { again = false; root.walkAtRules((a) => { if (/^(media|supports|container|layer)$/.test(a.name) && a.nodes && !a.nodes.some((n) => n.type !== "comment")) { a.remove(); again = true; } }); }
  let out = root.toString().replace(/\n{3,}/g, "\n\n");
  after += out.split("\n").length;
  if (WRITE && out !== src) writeFileSync(ROOT + "/" + f, out);
}
console.log({ before, after, rulesRemoved: rr, selectorsRemoved: rs });

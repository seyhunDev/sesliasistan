// Kayıt listesinden grup önerisi ve söylenen gruplara bölme (Seyhun 2026-12-10, Yosun Cup: "Optimist, Optimist Junior, Bambino; 3 grup").
// Listede renk ya da final grubu yoksa ama sınıflar ayrıysa her sınıf bir grup olur (fleetOf). "Değiştir"de yazılan ya da asistana
// söylenen grup adları önce sınıf ve kategori işaretinden eşlenir (matchGroups); eşlenemeyen olursa yapay zeka böler (/api/race-groups).
import { fleetOf, grpName } from "./roundScore";

const plain = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[c])
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Gruplar: [{ g, n }] (listedeki sırayla) ve { yelken: grup }
const tally = (map, names) => names.map((g) => ({ g, n: Object.values(map).filter((x) => x === g).length }));

// Öneri: satırlarda grup yoksa ve en az iki ayrı sınıf grubu varsa { groups, map }; yoksa null
export function classGroups(rows) {
  const list = rows || [];
  if (list.length < 4 || list.some((r) => r.grp)) return null;
  const map = {};
  for (const r of list) {
    const g = fleetOf(r.cls);
    if (!g) return null;
    map[r.sail] = g;
  }
  const names = [...new Set(Object.values(map))];
  return names.length > 1 ? { groups: tally(map, names), map } : null;
}

// "Bu yarışta Optimist, Optimist Junior ve Bambino olacak, 3 grup" → ["Optimist", "Optimist Junior", "Bambino"]
export function groupNamesOf(text) {
  const t = String(text || "")
    .replace(/\b\d+\s*grup\w*/giu, " ")
    .replace(/(bu yarış\p{L}*|yarışta|gruplar\p{L}*|grubu|grup|olacak\p{L}*|olsun|var|vardır|şöyle|şunlar|:)/giu, " ");
  const out = [];
  for (const part of t.split(/,|;|\/|\bve\b|\bile\b|\n/iu)) {
    const w = part.replace(/\s+/g, " ").trim();
    if (!w) continue;
    // virgülsüz söylenen ("optimist junior bambino"): en uzun tanınan kelime öbekleri
    const ws = w.split(" ");
    for (let i = 0; i < ws.length; ) {
      let n = Math.min(3, ws.length - i);
      while (n > 0 && !grpName(ws.slice(i, i + n).join(" "))) n--;
      const g = n ? grpName(ws.slice(i, i + n).join(" ")) : "";
      if (g && !out.includes(g)) out.push(g);
      i += n || 1;
    }
  }
  return out;
}

// Grup adlarını satırlara eşle: adın kendine özgü kelimesi (junior, bambino) sınıfta ya da kategoride geçiyorsa o; geçmiyorsa sınıfı
// adın aynısı olan; renk grupları sınıftan çıkarılamaz. ok: herkes bir gruba düştü ve her grupta en az bir kişi var
export function matchGroups(rows, names) {
  const base = new Set(["optimist", "opt", "ilca", "laser"]);
  const keys = names.map((g) => plain(g).split(" ").filter((w) => w && !base.has(w)));
  const map = {};
  for (const r of rows || []) {
    const hay = ` ${plain(`${r.cls || ""} ${r.cat || ""}`)} `;
    const own = fleetOf(r.cls);
    const hit = names.filter((g, i) => keys[i].length && keys[i].every((w) => hay.includes(` ${w} `)));
    const g = hit.length === 1 ? hit[0] : names.find((x) => x === own) || "";
    if (g) map[r.sail] = g;
  }
  const groups = tally(map, names);
  return { groups, map, ok: (rows || []).every((r) => map[r.sail]) && groups.every((x) => x.n > 0) };
}

"use client";

// Sesle şamandıra dönüşü (lib/roundSay.js): yarışın kayıt listesi ve yapay zeka çağrıları.
// Kayıt listesi orgs/{org}/raceLive/{yarış}/entries/list belgesinde { rows: [{ sail, name, club, cls }], at } (yalnız ana hesap; kural değişmedi).
// Dönüşlerin kendisi canlı ekranın kaydında (raceLiveStore.saveRounds, lib/raceRounds.js).
import { FieldPath, deleteField, doc } from "firebase/firestore";
import { readServer } from "@/lib/firebase/fastRead";
import { setDoc } from "@/lib/firebase/write";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { compressImage } from "@/lib/image";
import { cleanEntries, cleanOps } from "@/lib/roundSay";
import { cleanGroups } from "@/lib/roundScore";
import { groupNamesOf, matchGroups } from "@/lib/fleetSplit";
import { kindOf } from "@/features/athletes/raceNotice";
import { pdfPages } from "@/lib/pdfText";
import { chunkLines, linesOf, tableOf } from "@/lib/pdfLines";

const ref = (orgId, id) => doc(db, "orgs", orgId, "raceLive", id, "entries", "list");
// { rows: kayıt listesi, groups: { gün: [[yelken, grup]] } } (grup listesi günü günü; lib/roundScore.js)
export async function loadEntryDoc(orgId, id) {
  const snap = await readServer(ref(orgId, id));
  const d = snap.exists() ? snap.data() : {};
  return { rows: cleanEntries(d.rows), groups: cleanGroups(d.groups) };
}
export const loadEntries = (orgId, id) => loadEntryDoc(orgId, id).then((d) => d.rows);
// Liste değişince sunucu adları kulübün sporcularıyla bir kez eşler (races/{id}.listeIds; lib/server/yarisBag.js). Hata yazmayı bozmaz.
export const bagla = (id) => authFetch("/api/yaris-bagla", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ race: id }) }).catch(() => null);
export const saveEntries = (orgId, id, rows) =>
  setDoc(ref(orgId, id), { rows: cleanEntries(rows).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== "grp"))), at: new Date().toISOString() }, { merge: true }).then((x) => (bagla(id), x));
// Günün grup listesi: o günün eskisi tümüyle değişir. Kayıtta { yelken: grup } (eski [[yelken, grup]] biçimini Firestore reddediyordu)
export const saveGroups = (orgId, id, day, list) => {
  const g = Object.fromEntries(cleanGroups({ [day]: list })[day] || []);
  return setDoc(ref(orgId, id), { groups: { [day]: g } }, { mergeFields: [new FieldPath("groups", day)] });
};
// Kayıt (sporcu) listesini sil (Seyhun 2026-12-07 "deneme amaçlı sporcu listesi ekledim, silemiyorum"): gruplar da gider
export const dropEntries = (orgId, id) => setDoc(ref(orgId, id), { rows: [], groups: {}, at: new Date().toISOString() }, { mergeFields: ["rows", "groups", "at"] }).then((x) => (bagla(id), x));
// Grup listesini sil (Seyhun 2026-12-07 "denemeler yapıyorum, eklediklerimi silebilmeliyim"): gün verilirse yalnız o gün, yoksa bütün günler
export const dropGroups = (orgId, id, day = "") =>
  day ? setDoc(ref(orgId, id), { groups: { [day]: deleteField() } }, { merge: true }) : setDoc(ref(orgId, id), { groups: {} }, { mergeFields: ["groups"] });

const MAX = 4 * 1024 * 1024;
const toBase64 = (file) =>
  new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(",")[1]);
    fr.onerror = () => rej(new Error("Dosya okunamadı"));
    fr.readAsDataURL(file);
  });
const isSheet = (f) => /\.(xlsx?|csv|ods)$/i.test(f?.name || "") || /spreadsheet|excel|csv/.test(f?.type || "");

async function askEntries(body) {
  const res = await authFetch("/api/race-entries", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), timeout: 65000 });
  const p = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(p.error || "Liste okunamadı, tekrar dene.");
  return cleanEntries(p.rows);
}
// PDF, fotoğraf ya da Excel → kayıt listesi satırları (yapay zeka okur)
export async function readEntryFile(file) {
  if (isSheet(file)) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer());
    const text = wb.SheetNames.map((n) => `# ${n}\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`).join("\n").slice(0, 60000);
    return askEntries({ text });
  }
  const kind = await kindOf(file);
  if (kind === "pdf") {
    // Yazılı PDF: sütun başlıkları (Y.NO, AD SOYAD, D.TARİHİ…) tanınırsa yapay zekasız okunur; tanınmazsa yazı parça parça
    // (aynı anda 4) yapay zekaya gider; taranmış (yazısız) PDF eskisi gibi tek seferde
    const pages = await pdfPages(file).catch(() => []);
    const table = cleanEntries(tableOf(pages));
    if (table.length >= 3) return table;
    const lines = pages.flatMap(linesOf);
    if (lines.length >= 15) {
      const parts = chunkLines(lines);
      const out = [];
      for (let i = 0; i < parts.length; i += 4) out.push(...(await Promise.all(parts.slice(i, i + 4).map((text) => askEntries({ text })))).flat());
      return cleanEntries(out);
    }
    if (file.size > MAX) throw new Error("PDF 4 MB'tan büyük. Liste sayfalarını ayrı PDF yap ya da fotoğrafını yükle.");
    return askEntries({ mimeType: "application/pdf", data: await toBase64(file) });
  }
  if (kind === "image") {
    const img = await compressImage(file, 2400, 0.85);
    return askEntries({ mimeType: img.mimeType, data: img.base64 });
  }
  if (kind === "text") return askEntries({ text: (await file.text()).slice(0, 60000) });
  throw new Error("PDF, fotoğraf ya da Excel seç.");
}
// Yazılan ya da söylenen satırlar ("1234 Ali Kaya Dikili") → kayıt listesi satırları
export const readEntryText = (text) => askEntries({ text: String(text || "").slice(0, 60000) });

// Söylenen → komutlar (lib/roundSay.js applySay uygular)
export async function sayOps({ text, leg, known, route, k }) {
  const res = await authFetch("/api/round-say", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, leg, known, route, k }), timeout: 20000 });
  const p = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(p.error || "Anlaşılamadı");
    e.status = res.status;
    throw e;
  }
  return cleanOps(p.ops);
}

// Söylenen gruplara böl (Seyhun 2026-12-10): önce sınıf ve kategori işaretinden (lib/fleetSplit), olmazsa yapay zeka (/api/race-groups).
// Dönen { groups: [{ g, n }], map: { yelken: grup }, left: gruba girmeyen sayısı }
export async function splitGroups(rows, say) {
  const names = groupNamesOf(say);
  const local = names.length ? matchGroups(rows, names) : null;
  if (local?.ok) return { groups: local.groups, map: local.map, left: 0 };
  const res = await authFetch("/api/race-groups", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ say, rows: rows.map((r) => ({ sail: r.sail, cls: r.cls, cat: r.cat, born: r.born, sex: r.sex })) }),
    timeout: 65000,
  });
  const p = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(p.error || "Gruplara bölünemedi, tekrar dene.");
  const map = Object.fromEntries((p.rows || []).map((r) => [r.sail, r.grp]));
  const groups = (p.groups || []).map((g) => ({ g, n: Object.values(map).filter((x) => x === g).length })).filter((x) => x.n);
  if (!groups.length) throw new Error("Gruplara bölünemedi, tekrar dene.");
  return { groups, map, left: rows.filter((r) => !map[r.sail]).length };
}

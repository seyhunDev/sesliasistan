// TYF sporcu listesi (Seyhun 2026-12-07; plan https://claude.ai/artifact/Xvn11A9uq5JWPLqiyHjFuL). Federasyon sitesinden alınan
// Excel (Sicil No, Ad Soyad, Cinsiyet, Doğum Tarihi, Bölge Adı, Kulüp Adı, Lisans No) Admin › TYF listesi'nden yüklenir.
// Sicil No kalıcı anahtar. Soyadlar sitede gizli ("MEHMET TÜ*****"), doğumun yalnız yılı var: kulüp sonra tamamlar.
// Yeniden yüklemede fark (yeni, değişen, çıkan) gösterilir, Seyhun onaylar. Saf modül (testlerde de kullanılır).
import { clubMatch, titleTr } from "./havuz.js";

const S = (v, n = 80) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const ALANLAR = ["ad", "cinsiyet", "dogumYili", "bolge", "kulup", "clubId", "lisans"];
export const ALAN_ADI = { ad: "Ad", cinsiyet: "Cinsiyet", dogumYili: "Doğum yılı", bolge: "Bölge", kulup: "Kulüp", clubId: "Kulüp", lisans: "Lisans no" };

// Excel satırları (dizi dizisi) → [{ sicil, ad, cinsiyet "K"|"E"|"", dogumYili, bolge, kulup, clubId, lisans }]
// Başlık satırı "Sicil No" ile bulunur; sütunlar başlık adıyla.
export function tyfSatirlar(rows, clubs = []) {
  const bi = rows.findIndex((r) => Array.isArray(r) && r.some((c) => /sicil/i.test(String(c || ""))));
  if (bi < 0) return [];
  const h = rows[bi].map((c) => String(c || "").toLocaleLowerCase("tr-TR"));
  const col = (re) => h.findIndex((c) => re.test(c));
  const ix = { sicil: col(/sicil/), ad: col(/ad soyad|adı soyadı|ad$/), cins: col(/cinsiyet/), dog: col(/doğum/), bolge: col(/bölge/), kulup: col(/kulüp/), lisans: col(/lisans/) };
  if (ix.sicil < 0 || ix.ad < 0) return [];
  const out = new Map();
  for (const r of rows.slice(bi + 1)) {
    const sicil = S(r?.[ix.sicil], 20).replace(/[^\w-]/g, "");
    const ad = titleTr(r?.[ix.ad]);
    if (!sicil || !ad) continue;
    const c = S(r?.[ix.cins], 10).toLocaleUpperCase("tr-TR");
    const kulup = S(r?.[ix.kulup], 100);
    const ferdi = /FERD|YABANCI/i.test(kulup);
    out.set(sicil, {
      sicil,
      ad,
      cinsiyet: c.startsWith("K") ? "K" : c.startsWith("E") ? "E" : "",
      dogumYili: (String(r?.[ix.dog] ?? "").match(/(19|20)\d\d/) || [""])[0],
      bolge: titleTr(r?.[ix.bolge]),
      kulup,
      clubId: ferdi ? "" : clubMatch(kulup, clubs),
      lisans: S(r?.[ix.lisans], 30),
    });
  }
  return [...out.values()];
}

// Fark: eski { sicil: kayıt } (durum "cikti" olanlar listede yok sayılır), yeni satırlar →
// [{ sicil, tur: "yeni"|"degisti"|"cikti", yeni?, eski?, alanlar?: [değişen alan] }]
export function tyfFark(eski, yeni) {
  const out = [];
  const gordu = new Set();
  for (const y of yeni) {
    gordu.add(y.sicil);
    const e = eski[y.sicil];
    if (!e || e.durum === "cikti") {
      out.push({ sicil: y.sicil, tur: "yeni", yeni: y });
      continue;
    }
    const alanlar = ALANLAR.filter((k) => k !== "kulup" && String(e[k] || "") !== String(y[k] || ""));
    if (alanlar.length) out.push({ sicil: y.sicil, tur: "degisti", yeni: y, eski: e, alanlar });
  }
  for (const [sicil, e] of Object.entries(eski)) if (e.durum !== "cikti" && !gordu.has(sicil)) out.push({ sicil, tur: "cikti", eski: e });
  return out;
}

// Kulüp listesindeki sporcu kaydı (orgs/{kulüp}/athletes) için TYF alanları
export const sporcuAlanlari = (t) => ({
  tyfNo: t.sicil,
  licenseNo: t.lisans || "",
  dogumYili: t.dogumYili || "",
  ...(t.cinsiyet ? { studentGender: t.cinsiyet === "K" ? "Kız" : "Erkek" } : {}),
});

// Gizli soyadlı TYF adı yarış listesindeki tam adla aynı kişi mi ("Mehmet Tü*****" ~ "Mehmet Türk"): ad aynı, soyad başı tutar
export function adUyar(tyfAd, tamAd) {
  const low = (s) => S(s).toLocaleLowerCase("tr-TR").replace(/\*+/g, "*").split(" ").filter(Boolean);
  const a = low(tyfAd);
  const b = low(tamAd);
  if (a.length < 2 || b.length < 2) return false;
  const son = a.at(-1);
  if (!son.includes("*")) return a.join(" ") === b.join(" ");
  const bas = son.replace(/\*.*/, "");
  return a.slice(0, -1).join(" ") === b.slice(0, -1).join(" ") && b.at(-1).startsWith(bas);
}

// İKİ DİL (Seyhun 2026-12-17 "uygulama iki dilli olsun, Türkçe + İngilizce"): tek çeviri sistemi.
// Anahtar Türkçe yazının kendisidir: t("Giriş yap") Türkçede aynen, İngilizcede en.js sözlüğündeki karşılığı döner;
// sözlükte yoksa Türkçe kalır (sayfa sayfa geçiş bozulmadan yapılır). Değişken: t("{n} kişi", { n: 3 }).
// React'te useT() / useLang() (features/i18n/LangProvider.jsx); React dışında (hata yazıları) buradaki t().
// Dil sırası: kullanıcı kaydı users/{uid}.lang › bu cihazdaki seçim (localStorage sa-lang) › bölge (detectLang).
import EN from "./en.js";

export const LANGS = ["tr", "en"];
export const LANG_NAMES = { tr: "Türkçe", en: "English" };
export const KEY = "sa-lang";
const DICT = { en: EN };

export const okLang = (l) => (LANGS.includes(l) ? l : "");

// Bölgeye göre: telefonun dili Türkçe ya da bölgesi Türkiye (en-TR) ya da saat dilimi İstanbul ise Türkçe, değilse İngilizce
export function detectLang(langs, tz) {
  try {
    if (langs === undefined && typeof navigator !== "undefined") langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    if (tz === undefined) tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {}
  if ((langs || []).some((l) => /^tr(\b|-)|-tr$/i.test(String(l || "")))) return "tr";
  if (tz === "Europe/Istanbul" || tz === "Asia/Istanbul" || tz === "Turkey") return "tr";
  return "en";
}

// Bu cihazda kullanıcının seçtiği dil ("" = seçmedi)
export function localLang() {
  try {
    return okLang(localStorage.getItem(KEY));
  } catch {
    return "";
  }
}
export function saveLocalLang(l) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
}

// Ekrandaki dil (LangProvider günceller); React dışındaki t() bunu kullanır
let current = "tr";
export const getLang = () => current;
export function setCurrentLang(l) {
  current = okLang(l) || "tr";
  if (typeof document !== "undefined") document.documentElement.lang = current;
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : s);

// Aynı Türkçe yazı iki anlamda geçiyorsa anahtarın sonuna küçük bir bağlam eklenir: "Ara|telefon" (İngilizce "Call", aramadaki "Ara" "Search").
// Türkçede ve çevirisi yoksa bağlam atılır.
const bare = (s) => s.replace(/\|[a-zçğıöşü]+$/, "");
export function translate(lang, text, vars) {
  if (typeof text !== "string") return text;
  const d = DICT[lang];
  return fill((d && d[text]) || bare(text), vars);
}

export const t = (text, vars) => translate(current, text, vars);
// Hep Türkçe (Seyhun 2026-12-18): İngilizce çalışma sayfaları Türkçe konuşanlar için; dil İngilizce olsa da Türkçe kalır
export const trOnly = (text, vars) => translate("tr", text, vars);

// Tarih ve sayı biçimi için yerel ayar (toLocaleDateString, Intl): Türkçe "tr-TR", İngilizce "en-GB" (gün ay sırası, 24 saat)
export const locale = (l = current) => (l === "en" ? "en-GB" : "tr-TR");

// Çeviri var mı (test ve geçiş planı için)
export const hasEn = (text) => Object.prototype.hasOwnProperty.call(EN, text);

// Sayfa çizilmeden önce <html lang> (layout.jsx <head>): seçim ya da bölge
export const LANG_SCRIPT = `try{var l=localStorage.getItem("${KEY}");if(l!=="tr"&&l!=="en"){var n=navigator.languages||[navigator.language],z="";try{z=Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){}l=([].some.call(n,function(x){return/^tr(\\b|-)|-tr$/i.test(x||"")})||/Istanbul|^Turkey$/.test(z))?"tr":"en"}document.documentElement.lang=l}catch(e){}`;

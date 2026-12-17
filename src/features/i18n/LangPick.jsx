"use client";

import { LANGS, LANG_NAMES } from "@/lib/i18n";
import { useLang } from "./LangProvider";

// Dil seçimi (giriş ve kayıt ekranının altında): iki ad yan yana, seçili olan koyu. Ayarlar'daki satır Groups.jsx LangRow.
export function LangPick({ className = "" }) {
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label="Dil · Language" className={`flex justify-center gap-5 text-[0.875rem] ${className}`}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`py-1.5 transition active:scale-95 ${lang === l ? "font-semibold text-fg" : "text-mut"}`}>
          {LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

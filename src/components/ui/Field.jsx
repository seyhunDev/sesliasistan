"use client";

import { useState } from "react";
import { useT } from "@/features/i18n/LangProvider";

const input =
  "h-12 w-full rounded-xl border border-transparent bg-bg px-3.5 text-base text-fg outline-none transition placeholder:text-mut/70 focus:border-acc focus:bg-card";

// Etiketli yazı alanı. hint: alanın altında küçük açıklama
export function Field({ label, hint, placeholder, ...p }) {
  const t = useT();
  return (
    <label className="block">
      <span className="text-[0.8125rem] font-medium text-mut">{t(label)}</span>
      <input {...p} placeholder={t(placeholder)} className={`mt-1.5 ${input}`} />
      {hint && <span className="mt-1 block text-[0.75rem] text-mut">{t(hint)}</span>}
    </label>
  );
}

// Şifre alanı: "Göster / Gizle" düğmeli
export function PasswordField({ label, hint, ...p }) {
  const [show, setShow] = useState(false);
  const t = useT();
  return (
    <label className="block">
      <span className="text-[0.8125rem] font-medium text-mut">{t(label || "Şifre")}</span>
      <span className="relative mt-1.5 block">
        <input {...p} type={show ? "text" : "password"} className={`${input} pr-20`} />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? t("Şifreyi gizle") : t("Şifreyi göster")}
          className="absolute inset-y-0 right-1.5 my-auto h-9 rounded-lg px-3 text-[0.8125rem] font-medium text-mut transition active:bg-line"
        >
          {show ? t("Gizle") : t("Göster")}
        </button>
      </span>
      {hint && <span className="mt-1 block text-[0.75rem] text-mut">{t(hint)}</span>}
    </label>
  );
}

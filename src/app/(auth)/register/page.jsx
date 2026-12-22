"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SportPick } from "@/sports/SportPick";
import { sportName } from "@/sports";
import { Button } from "@/components/ui/Button";
import { Field, PasswordField } from "@/components/ui/Field";
import { authErrorMessage, register } from "@/lib/auth";
import { goToSailing, sailingBusy, useSailingReturn } from "@/lib/sailingReturn";
import { Basvuru } from "@/features/auth/Basvuru";
import { KulupSec } from "@/features/auth/KulupSec";
import { useLang } from "@/features/i18n/LangProvider";

// B kâğıt görünüm (2026-12-06, features/auth/kagit-auth.css): kart yok, form doğrudan zeminde
const CARD = "text-fg";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sport, setSport] = useState(""); // önce "Hangi spor?" (src/sports), sonra form
  const [kulupId, setKulupId] = useState(null); // Velora'ya katıl formundaki aynı kulüp seçimi (KulupSec; null = seçilmedi)
  const router = useRouter();
  const { lang, t } = useLang();
  // Velora Sailing'den gelen (?sailing=…, Seyhun 2026-11-24): kayıt kapalı olsa da açık, spor yelken seçili gelir,
  // kayıt bitince geldiği Sailing sayfasına döner. Profilde via:"sailing" → Sailing'de rolü "kayitli" (sahip değil).
  const sailing = useSailingReturn();

  // "Kayıt ol" = kulüp başvurusu (Seyhun 2026-12-07 kulüp sistemi: bireysel kayıt yok; hesabı Velora ana hesabı Admin › Başvurular'dan
  // kulüp hesabı olarak açar, antrenörleri kulüp ekler). Yalnız Velora Sailing'den gelen kayıt (?sailing=…) kendi hesabını açar.
  if (!sailing) return <Basvuru />;

  if (!sport && !sailing) return <SportPick onDone={setSport} onBack={() => router.push("/login")} />;

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError(t("Şifre en az 6 karakter olmalı."));
    if (!sailing && kulupId === null) return setError(t("Kulübünü listeden seç."));
    setBusy(true);
    if (sailing) sailingBusy(true);
    try {
      // Kulüp kayıtta seçildiyse ClubGate bir daha sormaz (clubAsked)
      await register(name, email, password, sport || "sailing", { lang, ...(sailing ? { via: "sailing" } : { clubId: kulupId || "", clubAsked: true }) });
      if (sailing) {
        sailingBusy(false);
        await goToSailing();
      }
    } catch (err) {
      sailingBusy(false);
      setError(authErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={CARD}>
      {!sailing && (
        <button type="button" onClick={() => setSport("")} className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-accbg px-3 py-1 text-[0.8125rem] font-semibold text-acc">
          {sportName(sport)} · {t("Değiştir")}
        </button>
      )}
      <h1 className="kg-h1">{t("Hesap oluştur")}</h1>
      <p className="kg-sub">{t("Birkaç bilgiyle hemen başla.")}</p>

      <div className="mt-6 space-y-4">
        <Field label={t("Ad soyad")} autoComplete="name" autoCapitalize="words" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        <Field label={t("E-posta")} type="email" autoComplete="email" inputMode="email" placeholder="ornek@eposta.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <PasswordField autoComplete="new-password" hint={t("En az 6 karakter")} value={password} onChange={(e) => setPassword(e.target.value)} required />
        {!sailing && <KulupSec value={kulupId} onChange={setKulupId} />}
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-rec/10 px-3.5 py-2.5 text-[0.875rem] text-rec">{error}</p>}

      <Button type="submit" loading={busy} className="mt-5">{t("Hesap oluştur")}</Button>

      <p className="kg-alt mt-5">
        {t("Zaten hesabın var mı?")} <Link href="/login">{t("Giriş yap")}</Link>
      </p>
    </form>
  );
}

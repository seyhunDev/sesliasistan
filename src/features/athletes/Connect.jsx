"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useAuth } from "@/features/auth/AuthProvider";
import { dikiliAuth } from "./dikili";
import { forget } from "./data";
import { t as tr } from "@/lib/i18n";

// Sporcu projesinde (dikili) açık oturum; null = giriş yok, undefined = henüz bilinmiyor
export function useDikiliUser() {
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(dikiliAuth(), (u) => setUser(u)), []);
  return user;
}

export async function disconnect() {
  forget();
  await signOut(dikiliAuth());
}

const authError = (code) =>
  ({
    "auth/invalid-credential": tr("E-posta ya da şifre yanlış."),
    "auth/wrong-password": tr("E-posta ya da şifre yanlış."),
    "auth/user-not-found": tr("Bu e-postayla kulüp hesabı yok."),
    "auth/invalid-email": tr("Geçerli bir e-posta yaz."),
    "auth/too-many-requests": tr("Çok fazla deneme yapıldı. Biraz sonra tekrar dene."),
    "auth/network-request-failed": tr("Bağlantı yok. İnternetini kontrol et."),
  })[code] || tr("Giriş yapılamadı.");

// Kulüp uygulamasının hesabıyla bir kez giriş (oturum bu cihazda kalır)
export function DikiliLogin({ onDone, denied }) {
  const { profile } = useAuth();
  const user = useDikiliUser();
  const [email, setEmail] = useState(profile?.email || "");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await signInWithEmailAndPassword(dikiliAuth(), email.trim(), pass);
      forget();
      onDone?.();
    } catch (x) {
      setMsg(authError(x.code));
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    if (!email.trim()) return setMsg(tr("Önce e-postanı yaz."));
    try {
      await sendPasswordResetEmail(dikiliAuth(), email.trim());
      setMsg(tr("Şifre yenileme bağlantısı e-postana gönderildi."));
    } catch (x) {
      setMsg(authError(x.code));
    }
  };

  // Giriş var ama kurallar izin vermiyor
  if (denied && user) {
    return (
      <section className="mt-4 rounded-2xl bg-card px-4 py-4 text-[0.875rem] shadow-[0_1px_3px_rgba(38,40,44,.05)]">
        <b className="block font-semibold text-rec">{tr("Bu hesabın sporcuları görme izni yok.")}</b>
        <p className="mt-1 text-mut">{user.email} ile bağlısın. Kulüp uygulamasında yönetici olan hesapla bağlan.</p>
        <button onClick={() => disconnect()} data-press className="btn btn-secondary btn-sm mt-3 w-full">
          {tr("Başka hesapla bağlan")}
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 rounded-2xl bg-card px-4 py-4 shadow-[0_1px_3px_rgba(38,40,44,.05)]">
      <b className="block text-[1rem] font-semibold">{tr("Kulüp hesabına bağlan")}</b>
      <p className="mt-1 text-[0.8125rem] leading-snug text-mut">
        {tr("Sporcular Dikili kulüp uygulamasında duruyor. O uygulamada kullandığın e-posta ve şifreyle bir kez bağlan; bu cihazda hatırlanır.")}
      </p>
      <input
        type="email"
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={tr("E-posta")}
        className="mt-3 h-11 w-full rounded-xl bg-bg px-3.5 text-[0.9375rem] outline-none"
      />
      <input
        type="password"
        autoComplete="current-password"
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        placeholder={tr("Şifre")}
        className="mt-2 h-11 w-full rounded-xl bg-bg px-3.5 text-[0.9375rem] outline-none"
      />
      {msg && <p className={`mt-2 text-[0.8125rem] ${msg === tr("Şifre yenileme bağlantısı e-postana gönderildi.") ? "text-ok" : "text-rec"}`}>{msg}</p>}
      <button type="submit" disabled={busy || !email || !pass} data-press className="btn btn-primary mt-3 w-full">
        {busy ? tr("Bağlanıyor…") : tr("Bağlan")}
      </button>
      <button type="button" onClick={reset} data-press className="btn btn-text btn-sm mt-2 w-full text-mut">
        {tr("Şifremi unuttum")}
      </button>
    </form>
  );
}

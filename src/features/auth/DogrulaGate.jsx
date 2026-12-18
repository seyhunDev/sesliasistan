"use client";

import { useState } from "react";
import "./kagit-auth.css";
import { useAuth } from "@/features/auth/AuthProvider";
import { dogrulamaGonder, logout } from "@/lib/auth";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { t as tr } from "@/lib/i18n";

// E-posta doğrulama (2026-11-27, kayıt herkese açılmadan önce): kayıtla açılan hesap (profile.dogrula) e-postasındaki bağlantıya
// dokunana kadar uygulama bu ekranda bekler. Sunucu da doğrulanmamış hesaptan sporcu ve paket isteği almaz (lib/server/dogrula.js).
// Eski hesaplar, sporcu ve çalışan hesapları etkilenmez. Tam ekran, koyu "Sahne" dili (ClubPick ile aynı).
export function DogrulaGate() {
  const { user, profile } = useAuth();
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  // user.warm: anında açılış kopyası (doğrulama bilgisi yok); gerçek oturum gelince karar verilir
  if (ok || !user || user.warm || !profile?.dogrula || user.emailVerified || isVeloraAdmin(user.email)) return null;

  const is = async (k, f) => {
    if (busy) return;
    setBusy(k);
    setMsg("");
    try {
      await f();
    } catch {
      setMsg(tr("Olmadı. Biraz sonra tekrar dene."));
    } finally {
      setBusy("");
    }
  };
  const kontrol = () =>
    is("kontrol", async () => {
      await user.reload();
      if (user.emailVerified) {
        await user.getIdToken(true); // sunucu doğrulanmış anahtarı görsün
        setOk(true);
      } else setMsg(tr("Henüz doğrulanmadı. E-postadaki bağlantıya dokun."));
    });
  const gonder = () => is("gonder", async () => (await dogrulamaGonder(user), setMsg(tr("Yeni bağlantı gönderildi."))));

  return (
    <div className="kg-ilk fixed inset-0 z-[80] flex flex-col" role="dialog" aria-modal="true" aria-label={tr("E-posta doğrulama")}>
      {/* B kâğıt görünüm (Seyhun 2026-12-09 "eski tasarımları yenilemeliyiz"; features/auth/kagit-auth.css .kg-ilk) */}
      <div className="mx-auto flex w-full max-w-[27.5rem] flex-1 flex-col px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))]">
        <h1 className="kg-h1 text-[2.25rem]">{tr("E-postanı doğrula")}</h1>
        <p className="kg-sub mt-4">
          <b className="font-medium text-fg">{user.email}</b> {tr("adresine bir bağlantı gönderdik. Bağlantıya dokun, sonra buraya dön.")}
        </p>
        {msg && (
          <p role="status" className="mt-4 text-[0.9375rem] text-acc">
            {msg}
          </p>
        )}
        <div className="mt-auto space-y-2.5">
          <button type="button" data-press disabled={!!busy} onClick={kontrol} className="kg-go w-full active:scale-[.98] disabled:opacity-60">
            {busy === "kontrol" ? "…" : tr("Doğruladım")}
          </button>
          <button type="button" data-press disabled={!!busy} onClick={gonder} className="h-12 w-full rounded-[.8125rem] border border-line bg-card text-[0.9375rem] text-fg active:scale-[.98] disabled:opacity-60">
            {busy === "gonder" ? "…" : tr("Tekrar gönder")}
          </button>
          <button type="button" disabled={!!busy} onClick={() => logout()} className="h-11 w-full text-[0.9375rem] text-mut">
            {tr("Çıkış yap")}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { buttonClass } from "@/components/ui/buttonClass";
import { useEffect, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { LoadFail } from "@/components/ui/LoadFail";
import { ListLoading } from "@/components/ui/Loader";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { liveHead } from "@/features/liveScreen/fonts";
import { BASLANGIC, DURUM, PAKETLER, UCRETSIZ, fiyatOf, ibanYazi, paketGecerli } from "@/lib/paket";
import { istekIptal, odemeYaptim, paketGetir, paketIste } from "./paketApi";
import { PaketSayac } from "./PaketKart";
import { t as tr } from "@/lib/i18n";

// Ayarlar › Paketim (örnek https://claude.ai/artifact/55qoArYjYQCeJpyLvbmgCP, Seyhun 2026-11-27 "Yap"): Aylık / Yıllık, paketler,
// seçince havale bilgisi (IBAN, alıcı, tutar, açıklama kodu) ve "Ödemeyi yaptım". Onay Admin › Paketler'den; onaylanınca paket açılır.
const tl = (n) => `${n.toLocaleString("tr-TR")} ₺`;
const tarihYaz = (g) => (g ? new Date(`${g}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "");

export function PaketSayfasi() {
  const { profile } = useAuth();
  const toast = useToast();
  const [v, setV] = useState(null);
  const [hata, setHata] = useState(false);
  const [period, setPeriod] = useState("ay");
  const [sec, setSec] = useState(10);
  const [bekle, setBekle] = useState(false);
  const [n, setN] = useState(0);

  useEffect(() => {
    let on = true;
    paketGetir().then(
      (x) => on && (setV(x), setHata(false), x.istek && (setSec(x.istek.size), setPeriod(x.istek.period))),
      () => on && setHata(true),
    );
    return () => {
      on = false;
    };
  }, [n]);

  const is = async (f, ok) => {
    setBekle(true);
    try {
      const r = await f();
      setV((x) => ({ ...x, istek: r.istek ?? null, ...(r.odeme ? { odeme: r.odeme } : {}), ...(r.kod ? { kod: r.kod } : {}) }));
      if (ok) toast(ok);
    } catch (e) {
      toast(e.message);
    } finally {
      setBekle(false);
    }
  };

  if (profile && profile.role !== "owner") return null;
  const limit = v ? (v.limit == null ? Infinity : v.limit) : null;
  const paket = v?.paket && paketGecerli(v.paket) ? v.paket : null;
  const ist = v?.istek;
  return (
    <main className={`sahne-pg dz dzp ${liveHead.variable} wide mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]`}>
      <section className="pb-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="flex items-center gap-2.5">
          <BackButton href="/settings" />
          <h1 className="sahne-t truncate text-[2rem]">{tr("Paketim")}</h1>
        </header>
      </section>
      {hata ? (
        <LoadFail onRetry={() => (setHata(false), setN((x) => x + 1))} />
      ) : !v ? (
        <ListLoading height="20rem" />
      ) : (
        <div className="space-y-4">
          <PaketSayac count={v.count} limit={limit} paket={paket} kulup={!!v.kulup} />
          {limit === Infinity && !paket ? null : ist ? (
            <Havale v={v} ist={ist} bekle={bekle} odedim={() => is(odemeYaptim, "Bildirildi, onay bekliyor")} iptal={() => is(istekIptal, "İstek geri alındı")} />
          ) : (
            <>
              <div className="grid grid-cols-2 rounded-xl border border-line bg-card p-[3px] text-[0.8125rem] font-semibold" role="tablist">
                {[
                  ["ay", tr("Aylık")],
                  ["yil", tr("Yıllık · 2 ay bedava")],
                ].map(([k, ad]) => (
                  <button key={k} type="button" role="tab" aria-selected={period === k} onClick={() => setPeriod(k)} className={`rounded-[9px] py-2 ${period === k ? "bg-fg text-bg" : "text-mut"}`}>
                    {ad}
                  </button>
                ))}
              </div>
              <div className="space-y-2" role="radiogroup" aria-label={tr("Paketler")}>
                <Secenek n={UCRETSIZ} ad={BASLANGIC} alt={!paket ? tr("Şu anki paketin") : ""} fiyat="0 ₺" on={false} />
                {PAKETLER.map((p) => (
                  <Secenek
                    key={p.size}
                    n={p.size}
                    ad={`${p.size} sporcu`}
                    alt={paket?.size === p.size ? `Şu anki paketin · ${tarihYaz(paket.until)} bitiyor` : ""}
                    fiyat={tl(fiyatOf(p.size, period))}
                    per={period === "yil" ? tr("/ yıl") : tr("/ ay")}
                    on={sec === p.size}
                    onClick={() => setSec(p.size)}
                  />
                ))}
              </div>
              <button type="button" data-press disabled={bekle} onClick={() => is(() => paketIste(sec, period))} className={buttonClass({ variant: "primary" })}>
                {bekle ? "…" : paket?.size === sec ? tr("Paketi yenile") : tr("Paketi yükselt")}
              </button>
            </>
          )}
        </div>
      )}
    </main>
  );
}

function Secenek({ n, ad, alt, fiyat, per, on, onClick }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={!onClick}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left ${on ? "border-acc bg-acc/10" : "border-line bg-card"} ${onClick ? "active:scale-[.99]" : ""}`}
    >
      <span className="sahne-t w-10 text-[1.6rem]">{n}</span>
      <span className="min-w-0 flex-1">
        <b className="block text-[0.9375rem] font-semibold">{ad}</b>
        {alt && <small className="block truncate text-[0.8125rem] text-mut">{alt}</small>}
      </span>
      <span className="text-right text-[0.9375rem] font-bold tabular-nums">
        {fiyat}
        {per && <small className="block text-[0.75rem] font-medium text-mut">{per}</small>}
      </span>
    </button>
  );
}

// Havale bilgisi: seçilen paket, tutar, IBAN, alıcı, açıklama kodu; "Ödemeyi yaptım" ya da onay bekleniyor
function Havale({ v, ist, bekle, odedim, iptal }) {
  const toast = useToast();
  const kopya = async (t, ad) => {
    try {
      await navigator.clipboard.writeText(t);
      toast(`${ad} kopyalandı`);
    } catch {
      toast(t);
    }
  };
  const tutar = tl(fiyatOf(ist.size, ist.period));
  const satirlar = [
    [tr("Paket"), tr("{n} sporcu · {m}", { n: ist.size, m: ist.period === "yil" ? tr("Yıllık") : tr("Aylık") })],
    [tr("Tutar"), tutar, true],
    [tr("IBAN"), v.odeme?.iban ? ibanYazi(v.odeme.iban) : "", true],
    [tr("Alıcı"), v.odeme?.alici || "", true],
    [tr("Açıklama"), v.kod, true],
  ].filter(([, d]) => d);
  return (
    <div className="space-y-3">
      <p className="px-1 text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-mut">{ist.durum === "odendi" ? DURUM.odendi : "Havale bilgisi"}</p>
      <div className="divide-y divide-line overflow-hidden rounded-[1.25rem] border border-line bg-card">
        {satirlar.map(([ad, d, k]) => (
          <div key={ad} className="flex min-h-[3rem] items-center gap-3 px-4 py-2">
            <span className="w-20 shrink-0 text-[0.875rem] text-mut">{ad}</span>
            <span className="min-w-0 flex-1 break-words text-[0.9375rem] font-semibold tabular-nums">{d}</span>
            {k && (
              <button type="button" onClick={() => kopya(ad === "IBAN" ? v.odeme.iban : d, ad)} className="shrink-0 text-[0.8125rem] font-semibold text-acc">
                {tr("Kopyala")}
              </button>
            )}
          </div>
        ))}
        {!v.odeme?.iban && <p className="px-4 py-3 text-[0.875rem] text-mut">{tr("IBAN henüz eklenmedi. Biraz sonra tekrar bak.")}</p>}
      </div>
      {ist.durum === "odendi" ? (
        <p className="px-1 text-[0.9375rem] text-mut">{tr("Ödemen kontrol edilince paketin açılır.")}</p>
      ) : (
        <>
          <p className="px-1 text-[0.875rem] text-mut">Açıklamaya {v.kod} yaz.</p>
          <button type="button" data-press disabled={bekle || !v.odeme?.iban} onClick={odedim} className={buttonClass({ variant: "primary" })}>
            {bekle ? "…" : tr("Ödemeyi yaptım")}
          </button>
        </>
      )}
      <button type="button" disabled={bekle} onClick={iptal} className={buttonClass({ variant: "secondary" })}>
        {ist.durum === "odendi" ? tr("İsteği geri al") : tr("Başka paket seç")}
      </button>
    </div>
  );
}

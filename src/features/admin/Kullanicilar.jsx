"use client";

import { useCallback, useEffect, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { LoadFail } from "@/components/ui/LoadFail";
import { ListLoading } from "@/components/ui/Loader";
import { SheetTone } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { liveHead } from "@/features/liveScreen/fonts";
import { hazirKulup } from "@/lib/kulupListe";
import { VELORA_ADMIN } from "@/lib/sharedRace";

// Admin › Kullanıcılar (Seyhun 2026-12-07 kulüp sistemi): kulüp hesapları ve eski bireysel (kendi kayıt olmuş) hesaplar. Sil: hesap,
// antrenör hesapları ve bütün verisi (sporcular dahil) kalıcı silinir; her silmede sorulur. Velora ana hesabı listede yok (/api/kullanicilar).
async function api(body) {
  const { authFetch } = await import("@/lib/authFetch");
  const r = await authFetch("/api/kullanicilar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Olmadı, tekrar dene.");
  return j;
}

export function KullanicilarSayfasi() {
  const { profile, user } = useAuth();
  const email = String(user?.email || profile?.email || "").toLowerCase();
  if (profile?.role !== "owner" || email !== VELORA_ADMIN) return null;
  return (
    <main className={`sahne-pg dz dzp ${liveHead.variable} wide mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]`}>
      <SheetTone.Provider value="sahne">
        <Kullanicilar />
      </SheetTone.Provider>
    </main>
  );
}

function Kullanicilar() {
  const toast = useToast();
  const confirm = useConfirm();
  const [list, setList] = useState(null);
  const [hata, setHata] = useState(false);
  const yukle = useCallback(() => api({ op: "liste" }).then((j) => setList(j.list || []), () => setHata(true)), []);
  useEffect(() => {
    yukle();
  }, [yukle]);

  const kendi = (list || []).filter((u) => !u.kulup);
  const silBir = async (u) => {
    await api({ op: "sil", uid: u.uid });
    setList((l) => l.filter((x) => x.uid !== u.uid));
  };
  const sil = (u) =>
    confirm({
      title: `${u.name || u.login} silinsin mi?`,
      text: `Hesap${u.antrenor ? `, ${u.antrenor} antrenör hesabı` : ""} ve bütün verisi${u.sporcu ? ` (${u.sporcu} sporcu dahil)` : ""} kalıcı olarak silinir.`,
      yes: "Sil",
      run: async () => {
        try {
          await silBir(u);
          toast("Silindi");
        } catch (e) {
          toast(e.message);
          throw e;
        }
      },
    });
  const topluSil = () =>
    confirm({
      title: `Kendi kayıt olan ${kendi.length} hesap silinsin mi?`,
      text: "Hesapları, antrenör hesapları ve bütün verileri (sporcular dahil) kalıcı olarak silinir. Kulüp hesapları kalır.",
      yes: `${kendi.length} hesabı sil`,
      run: async () => {
        let n = 0;
        for (const u of kendi) {
          try {
            await silBir(u);
            n++;
          } catch {}
        }
        toast(n === kendi.length ? `${n} hesap silindi` : `${n} hesap silindi, kalanı silinemedi`);
      },
    });

  const ust = (
    <section className="pb-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <header className="flex items-center gap-2.5">
        <BackButton href="/settings/admin" />
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className="sahne-t truncate text-[2rem]">Kullanıcılar</h1>
          <p className="mt-1 truncate text-[0.8125rem] text-mut">{list ? `${list.length} hesap` : "Hesaplar"}</p>
        </div>
      </header>
    </section>
  );
  if (hata)
    return (
      <>
        {ust}
        <LoadFail onRetry={() => (setHata(false), yukle())} />
      </>
    );
  if (!list)
    return (
      <>
        {ust}
        <ListLoading height="16rem" />
      </>
    );
  return (
    <>
      {ust}
      <ul className="divide-y divide-line border-y border-line">
        {list.map((u) => (
          <li key={u.uid} className="flex min-h-[3.25rem] items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] font-medium">{u.name || u.login}</span>
              <span className="block truncate text-[0.8125rem] text-mut">
                {[u.kulup ? "Kulüp hesabı" : "Kendi kaydı", u.kulup && `${u.antrenor} antrenör`, `${u.sporcu} sporcu`, !u.kulup && u.clubId && hazirKulup(u.clubId)?.name].filter(Boolean).join(" · ")}
              </span>
            </span>
            <button type="button" onClick={() => sil(u)} className="shrink-0 px-2 py-1 text-[0.875rem] font-semibold text-rec">
              Sil
            </button>
          </li>
        ))}
        {!list.length && <li className="py-4 text-[0.9375rem] text-mut">Başka hesap yok.</li>}
      </ul>
      {kendi.length > 1 && (
        <button type="button" onClick={topluSil} className="mt-5 h-11 w-full rounded-xl border border-line text-[0.9375rem] font-semibold text-rec active:scale-[0.98]">
          Kendi kayıt olanları sil ({kendi.length})
        </button>
      )}
    </>
  );
}

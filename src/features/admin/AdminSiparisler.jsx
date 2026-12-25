"use client";

import { buttonClass } from "@/components/ui/buttonClass";
import { useCallback, useEffect, useState } from "react";
import { collection, doc, getDocs, limit, orderBy, query, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { BackButton } from "@/components/ui/BackButton";
import { LoadFail } from "@/components/ui/LoadFail";
import { ListLoading } from "@/components/ui/Loader";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { liveHead } from "@/features/liveScreen/fonts";
import { telGoster } from "@/lib/basvuru";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { DURUMLAR, ODEME, URUNLER, durumAd, ozetOf, tlYaz } from "@/lib/urunSiparis";

// Admin › Ürün siparişleri (yalnız Arvoyo ana hesabı; Seyhun 2026-12-25 "Form + Havale/EFT"): /urunler sayfasından gelen
// siparişler (orgs/{org}/urunSiparisler, sunucu yazar), dokununca adres ve durum (Ödendi, Kargoda…); en üstte ürün fiyatları
// (boş = sitede "Fiyat yakında", sipariş kapalı). Havale IBAN'ı Admin › Paketler'deki ile aynı.
const inputCls = "h-11 w-full rounded-xl border border-line bg-[#1f1f22] px-3.5 text-[0.9375rem] text-fg outline-none placeholder:text-mut/70 focus:border-acc";
const Liste = ({ children }) => <div className="divide-y divide-line overflow-hidden rounded-[1.25rem] border border-line bg-card">{children}</div>;
const tarih = (ts) => ts?.toDate?.()?.toLocaleDateString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) || "";

async function fiyatlar(method, body) {
  const res = await (method === "GET" ? fetch("/api/urun-siparis", { cache: "no-store" }) : authFetch("/api/urun-siparis", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Olmadı, tekrar dene.");
  return j;
}

export function AdminSiparisler() {
  const { profile, user } = useAuth();
  const email = String(user?.email || profile?.email || "").toLowerCase();
  if (profile?.role !== "owner" || email !== VELORA_ADMIN) return null;
  return (
    <main className={`sahne-pg dz dzp ${liveHead.variable} wide mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]`}>
      <Siparisler org={profile.orgId} />
    </main>
  );
}

function Siparisler({ org }) {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [hata, setHata] = useState(false);
  const [acik, setAcik] = useState("");
  const yukle = useCallback(async () => {
    try {
      const s = await getDocs(query(collection(db, "orgs", org, "urunSiparisler"), orderBy("at", "desc"), limit(100)));
      setList(s.docs.map((d) => ({ id: d.id, ...d.data() })));
      setHata(false);
    } catch (e) {
      console.warn("[siparisler]", e?.code || e?.message);
      setHata(true);
    }
  }, [org]);
  useEffect(() => {
    Promise.resolve().then(yukle);
  }, [yukle]);

  const durum = async (s, d) => {
    setList((l) => l.map((x) => (x.id === s.id ? { ...x, durum: d } : x)));
    try {
      await updateDoc(doc(db, "orgs", org, "urunSiparisler", s.id), { durum: d });
    } catch {
      toast("Kaydedilemedi.");
      yukle();
    }
  };

  const yeni = list?.filter((s) => s.durum === "yeni").length || 0;
  return (
    <>
      <section className="pb-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="flex items-center gap-2.5">
          <BackButton href="/settings/admin" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="sahne-t truncate text-[2rem]">Ürün siparişleri</h1>
            <p className="mt-1 truncate text-[0.8125rem] text-mut">{list ? `${list.length} sipariş${yeni ? ` · ${yeni} yeni` : ""}` : "Konsol, tutucu, rüzgar ölçer"}</p>
          </div>
        </header>
      </section>
      <div className="space-y-6">
        <Fiyatlar />
        {hata ? (
          <LoadFail onRetry={yukle} />
        ) : !list ? (
          <ListLoading height="12rem" />
        ) : !list.length ? (
          <p className="px-1 text-[0.9375rem] text-mut">Henüz sipariş yok.</p>
        ) : (
          <Liste>
            {list.map((s) => (
              <div key={s.id}>
                <button type="button" onClick={() => setAcik(acik === s.id ? "" : s.id)} aria-expanded={acik === s.id} className="flex min-h-[3.5rem] w-full items-center gap-3 px-4 py-2 text-left active:bg-white/5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem] font-medium">{s.ad}</span>
                    <span className="block truncate text-[0.8125rem] text-mut">{[ozetOf(s), tarih(s.at)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[0.9375rem] font-semibold tabular-nums">{tlYaz(s.toplam || 0)}</span>
                    <span className={`block text-[0.75rem] ${s.durum === "yeni" ? "text-acc" : "text-mut"}`}>{durumAd(s.durum)}</span>
                  </span>
                </button>
                {acik === s.id && (
                  <div className="space-y-3 px-4 pb-4 text-[0.875rem]">
                    <p className="text-mut">
                      {s.kod} · {ODEME[s.odeme] || ""}
                      <br />
                      <a href={`tel:${s.tel}`} className="text-fg underline">{telGoster(s.tel)}</a>
                      <br />
                      {s.adres}, {s.ilce} / {s.il}
                      {s.kulup ? <><br />{s.kulup}</> : null}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {DURUMLAR.filter(([k]) => k !== "yeni").map(([k, l]) => (
                        <button key={k} type="button" onClick={() => durum(s, s.durum === k ? "yeni" : k)} className={buttonClass({ variant: s.durum === k ? "primary" : "secondary" })}>
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </Liste>
        )}
      </div>
    </>
  );
}

function Fiyatlar() {
  const toast = useToast();
  const [f, setF] = useState(null);
  const [bekle, setBekle] = useState(false);
  useEffect(() => {
    fiyatlar("GET").then(
      (k) => setF(Object.fromEntries(k.urunler.map((u) => [u.id, u.fiyat ? String(u.fiyat) : ""]))),
      () => setF(Object.fromEntries(URUNLER.map((u) => [u.id, ""]))),
    );
  }, []);
  if (!f) return null;
  const kaydet = async () => {
    setBekle(true);
    try {
      const k = await fiyatlar("PATCH", { fiyatlar: Object.fromEntries(Object.entries(f).map(([id, v]) => [id, Number(String(v).replace(/\D/g, ""))])) });
      toast(k.acik ? "Fiyatlar kaydedildi, sipariş açık" : "Kaydedildi, fiyat yok: sipariş kapalı");
    } catch (e) {
      toast(e.message);
    } finally {
      setBekle(false);
    }
  };
  return (
    <div className="space-y-2">
      <p className="px-1 text-[0.8125rem] font-semibold text-mut">Fiyatlar (₺)</p>
      <div className="grid grid-cols-2 gap-2">
        {URUNLER.map((u) => (
          <label key={u.id} className="block">
            <span className="mb-1 block px-1 text-[0.8125rem] text-mut">{u.ad}</span>
            <input id={`fiyat-${u.id}`} inputMode="numeric" value={f[u.id]} onChange={(e) => setF((x) => ({ ...x, [u.id]: e.target.value.replace(/\D/g, "").slice(0, 6) }))} placeholder="Yakında" className={inputCls} />
          </label>
        ))}
      </div>
      <button type="button" disabled={bekle} onClick={kaydet} className={buttonClass({ variant: "primary", full: true })}>
        {bekle ? "…" : "Fiyatları kaydet"}
      </button>
    </div>
  );
}

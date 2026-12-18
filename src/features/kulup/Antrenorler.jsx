"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AddButton } from "@/components/ui/AddButton";
import { BackButton } from "@/components/ui/BackButton";
import { ListLoading } from "@/components/ui/Loader";
import { Sheet, SheetActions, SheetTone } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { ProfilePhoto, setPhoto } from "@/features/people/ProfilePhoto";
import { squarePhoto } from "@/features/people/personPhoto";
import { compressImage } from "@/lib/image";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { forget, isActive, loadAthletes, useDikili } from "@/features/athletes/data";
import { LimitSheet } from "@/features/paket/LimitSheet";
import { useData } from "@/features/data/DataProvider";
import { loginMessage, suggestUsername, validUsername } from "@/lib/kinds";
import { t as tr } from "@/lib/i18n";

// Kulübün antrenörleri (Seyhun 2026-12-07 kulüp sistemi; plan MPw1df6MxSQUgqmw9ZwVpR): kulüp hesabı antrenör ekler (ad, kullanıcı adı,
// şifre; /api/staff çalışan hesabı, tür staff) ve sporcularını atar (/api/antrenor-ata; sporcu belgesinde antrenorlar = [uid]; paket kulübe bağlı). Antrenör kendi adı ve
// şifresiyle girer, Sporcularım'da yalnız ona verilen sporcuları görür (firestore.rules athletes okuma).
const low = (s) => String(s || "").toLocaleLowerCase("tr-TR");
const inputCls = "h-11 w-full rounded-xl border border-line bg-card px-3.5 text-[0.9375rem] outline-none focus:border-acc";
const HARF = "abcdefghjkmnpqrstuvwxyz";
const sifreUret = () => {
  const r = (n) => Array.from({ length: n }, () => HARF[Math.floor(Math.random() * HARF.length)]).join("");
  return `${r(1).toUpperCase()}${r(4)}-${1000 + Math.floor(Math.random() * 9000)}`;
};

export function AntrenorlerSayfasi() {
  const { profile } = useAuth();
  const router = useRouter();
  const ok = profile?.role === "owner" && canSeeAthletes(profile?.email);
  useEffect(() => {
    if (profile && !ok) router.replace("/");
  }, [profile, ok, router]);
  if (!ok) return null;
  return (
    <SheetTone.Provider value="sahne">
      <Suspense fallback={null}>
        <Antrenorler />
      </Suspense>
    </SheetTone.Provider>
  );
}

// Liste ve antrenör sayfası (Seyhun 2026-12-08, örnek QDduGESr1FTnLsXZxkHt93): telefonda ?a=<uid> antrenörün sayfası, iPad'de
// solda liste sağda seçili antrenör. Arşivdekiler listenin altında kapalı; silinenler kulüpte görünmez (Admin › Kulüpler'de görünür).
function Antrenorler() {
  const { members } = useData();
  const router = useRouter();
  const sec = useSearchParams().get("a") || "";
  const { data, err, reload } = useDikili("list", loadAthletes);
  const [ekle, setEkle] = useState(false);
  const [arsivAc, setArsivAc] = useState(false);
  const [dolu, setDolu] = useState(0); // paket sınırı (lib/paket.js)
  const staff = members.filter((m) => m.kind === "staff" && !m.silindi && m.account !== false).sort((a, b) => String(a.name).localeCompare(String(b.name), "tr"));
  const coaches = staff.filter((m) => m.status !== "left" && m.status !== "archived");
  const arsiv = staff.filter((m) => m.status === "archived");
  const athletes = (data?.athletes || []).filter(isActive);
  const say = (uid) => athletes.filter((a) => a.antrenorlar.includes(uid)).length;
  const coach = sec ? staff.find((m) => m.uid === sec) || null : null;
  const git = (uid) => router.push(uid ? `/kulup/antrenorler?a=${uid}` : "/kulup/antrenorler");

  const liste = (
    <>
      <section className="pb-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="flex items-center gap-2.5">
          <BackButton href="/athletes" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="sahne-t truncate text-[2rem]">{tr("Antrenörler")}</h1>
            <p className="mt-1 truncate text-[0.8125rem] text-mut">{coaches.length ? tr("{n} antrenör", { n: coaches.length }) : tr("Kulübün antrenörleri")}</p>
          </div>
          <AddButton onClick={() => setEkle(true)} label="Antrenör ekle">
            {tr("Antrenör")}
          </AddButton>
        </header>
      </section>
      {err && <p className="py-4 text-[0.9375rem] text-rec">{err.text}</p>}
      {!data && !err && <ListLoading height="12rem" />}
      {data && (
        <>
          <ul className="divide-y divide-line border-y border-line">
            {coaches.map((c) => {
              const n = say(c.uid);
              return (
                <li key={c.uid}>
                  <button type="button" onClick={() => git(c.uid)} data-press="row" className={`flex min-h-[3.25rem] w-full items-center gap-3 py-2 text-left ${sec === c.uid ? "md:-mx-2 md:rounded-xl md:bg-black/[.05] md:px-2" : ""}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem] font-medium">{c.name}</span>
                      <span className="block truncate text-[0.8125rem] text-mut">{c.loginName || ""}</span>
                    </span>
                    <span className="shrink-0 text-[0.8125rem] text-mut">{n ? tr("{n} sporcu", { n: n }) : tr("Sporcu verilmedi")}</span>
                    <span aria-hidden="true" className="text-mut md:hidden">›</span>
                  </button>
                </li>
              );
            })}
            {!coaches.length && <li className="py-4 text-[0.9375rem] text-mut">{tr("Henüz antrenör yok.")}</li>}
          </ul>
          {arsiv.length > 0 && (
            <>
              <button type="button" onClick={() => setArsivAc((v) => !v)} className="mt-3 block w-full py-2 text-center text-[0.875rem] font-semibold text-acc">
                {arsivAc ? tr("Arşivi gizle") : tr("Arşiv ({n})", { n: arsiv.length })}
              </button>
              {arsivAc && (
                <ul className="divide-y divide-line border-y border-line opacity-70">
                  {arsiv.map((c) => (
                    <li key={c.uid}>
                      <button type="button" onClick={() => git(c.uid)} data-press="row" className="flex min-h-[3.25rem] w-full items-center gap-3 py-2 text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.9375rem] font-medium">{c.name}</span>
                          <span className="block truncate text-[0.8125rem] text-mut">{tr("Arşivde · giriş kapalı")}</span>
                        </span>
                        <span aria-hidden="true" className="text-mut">›</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </>
  );

  return (
    <main className="sahne-pg dz dzp mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))] md:max-w-[64rem]">
      <div className="md:grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:gap-8">
        <div className={coach ? "hidden md:block" : ""}>{liste}</div>
        <div className={coach ? "" : "hidden md:block"}>
          {coach ? (
            <AntrenorDetay key={coach.uid} coach={coach} athletes={athletes} geri={() => git("")} yenile={reload} onFull={(l) => setDolu(l || 3)} />
          ) : (
            <p className="pt-24 text-center text-[0.9375rem] text-mut">{coaches.length ? tr("Bir antrenör seç.") : ""}</p>
          )}
        </div>
      </div>
      <YeniAntrenor open={ekle} kapat={() => setEkle(false)} acildi={(uid) => (setEkle(false), git(uid))} />
      <LimitSheet open={!!dolu} limit={dolu} kulup onClose={() => setDolu(0)} />
    </main>
  );
}

const api = async (body) => {
  const { authFetch } = await import("@/lib/authFetch");
  const r = await authFetch("/api/kulup-antrenor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || tr("Olmadı, tekrar dene."));
  return j;
};

// Antrenörün sayfası: fotoğraf, ad, telefon (Düzenle), giriş bilgileri (yalnız kulübe; api/kulup-antrenor), sporcuları (Çıkar, + Sporcu ver),
// ⋯ Yeni şifre ver, Arşivle / Arşivden çıkar, Sil
function AntrenorDetay({ coach, athletes, geri, yenile, onFull }) {
  const { profile } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [giris, setGiris] = useState(null); // { login, sifre }
  const [menu, setMenu] = useState(false);
  const [duzen, setDuzen] = useState(false);
  const [ver, setVer] = useState(false);
  const [bekle, setBekle] = useState(false);
  const arsivde = coach.status === "archived";
  const onun = athletes.filter((a) => a.antrenorlar.includes(coach.uid)).sort((a, b) => a.studentName.localeCompare(b.studentName, "tr"));
  useEffect(() => {
    let alive = true;
    api({ op: "giris", uid: coach.uid }).then(
      (j) => alive && setGiris(j),
      () => alive && setGiris({ login: coach.loginName || "", sifre: "" }),
    );
    return () => {
      alive = false;
    };
  }, [coach.uid, coach.loginName]);
  const is = async (fn, ok) => {
    setBekle(true);
    try {
      await fn();
      if (ok) toast(ok);
    } catch (e) {
      toast(e.message);
    } finally {
      setBekle(false);
    }
  };
  const yeniSifre = () => is(async () => setGiris(await api({ op: "sifre", uid: coach.uid })), "Yeni şifre verildi");
  const kopya = async () => {
    const t = loginMessage({ name: coach.name, login: giris.login, password: giris.sifre, site: `${location.origin}/login` });
    try {
      await navigator.clipboard.writeText(t);
      toast("Giriş bilgileri kopyalandı");
    } catch {
      toast(t);
    }
  };
  const cikar = (id) =>
    is(async () => {
      const r = await (await import("@/lib/authFetch")).authFetch("/api/antrenor-ata", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ coach: coach.uid, ids: onun.filter((a) => a.id !== id).map((a) => a.id) }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || tr("Kaydedilemedi"));
      forget();
      yenile();
    }, tr("Çıkarıldı"));
  const arsivle = () => is(async () => api({ op: "arsiv", uid: coach.uid, on: !arsivde }), arsivde ? tr("Arşivden çıkarıldı") : tr("Arşivlendi"));
  const sil = () =>
    confirm({
      title: tr("{n} silinsin mi?", { n: coach.name }),
      text: tr("Kulübün listesinden kalkar, sporcuları elinden alınır, giriş yapamaz."),
      yes: tr("Sil"),
      run: async () => {
        await api({ op: "sil", uid: coach.uid });
        forget();
        yenile();
        toast("Silindi");
        geri();
      },
    });
  const satir = (a, b, soluk) => (
    <div className="flex items-center justify-between gap-3 border-b border-line py-3 text-[0.9375rem]">
      <span className="text-mut">{a}</span>
      <span className={`min-w-0 truncate tabular-nums ${soluk ? "text-mut" : "font-medium"}`}>{b}</span>
    </div>
  );
  return (
    <div className="pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <header className="flex items-center gap-2.5 md:hidden">
        <BackButton onClick={geri} />
        <span className="flex-1" />
        <button type="button" onClick={() => setMenu(true)} aria-label={tr("Antrenör işlemleri")} data-press className="grid size-10 place-items-center rounded-full bg-black/[.05] text-[1.125rem] font-bold text-mut">⋯</button>
      </header>
      <div className="mt-4 flex items-center gap-4 md:mt-[4.25rem]">
        <ProfilePhoto orgId={profile?.orgId || profile?.uid} uid={coach.uid} name={coach.name} photo={coach.photo} photoPath={coach.photoPath} size="size-16" text="text-[1.25rem]" />
        <div className="min-w-0 flex-1 leading-tight">
          <h2 className="sahne-t truncate text-[1.75rem]">{coach.name}</h2>
          <p className="mt-1 truncate text-[0.8125rem] text-mut">{[arsivde && tr("Arşivde"), coach.phone, tr("{n} sporcu", { n: onun.length })].filter(Boolean).join(" · ")}</p>
          <button type="button" onClick={() => setDuzen(true)} className="mt-1 text-[0.875rem] font-semibold text-acc">{tr("Düzenle")}</button>
        </div>
        <button type="button" onClick={() => setMenu(true)} aria-label={tr("Antrenör işlemleri")} data-press className="hidden size-10 place-items-center rounded-full bg-black/[.05] text-[1.125rem] font-bold text-mut md:grid">⋯</button>
      </div>
      <div className="md:grid md:grid-cols-2 md:gap-8">
        <section>
          <p className="mb-1.5 mt-6 text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-mut">{tr("Giriş bilgileri")}</p>
          <div className="border-t border-line">
            {satir(tr("Kullanıcı adı"), giris?.login ?? coach.loginName ?? "")}
            {satir(tr("Şifre"), !giris ? "…" : giris.sifre || tr("Kayıtlı değil"), !giris?.sifre)}
          </div>
          {giris?.sifre ? (
            <button type="button" onClick={kopya} data-press className="btn btn-primary mt-3 w-full">{tr("Giriş bilgilerini kopyala")}</button>
          ) : (
            giris && !arsivde && <button type="button" disabled={bekle} onClick={yeniSifre} data-press className="btn btn-primary mt-3 w-full">{tr("Yeni şifre ver")}</button>
          )}
        </section>
        <section>
          <p className="mb-1.5 mt-6 text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-mut">Sporcuları · {onun.length}</p>
          <ul className="divide-y divide-line border-y border-line">
            {onun.map((a) => (
              <li key={a.id} className="flex min-h-[3.25rem] items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem]">{a.studentName}</span>
                  {(a.dogumYili || a.sinif) && <span className="block truncate text-[0.8125rem] text-mut">{[a.dogumYili, a.sinif].filter(Boolean).join(" · ")}</span>}
                </span>
                <button type="button" disabled={bekle} onClick={() => cikar(a.id)} className="shrink-0 px-1 py-2 text-[0.8125rem] font-semibold text-rec">{tr("Çıkar")}</button>
              </li>
            ))}
            {!onun.length && <li className="py-3 text-[0.9375rem] text-mut">{tr("Sporcu verilmedi.")}</li>}
          </ul>
          <button type="button" onClick={() => setVer(true)} data-press className="btn btn-secondary mt-3 w-full">{tr("+ Sporcu ver")}</button>
        </section>
      </div>
      <Sheet open={menu} onClose={() => setMenu(false)} title={coach.name}>
        <ul className="divide-y divide-line">
          {[
            !arsivde && [tr("Yeni şifre ver"), yeniSifre],
            [arsivde ? tr("Arşivden çıkar") : tr("Arşivle"), arsivle],
            [tr("Sil"), sil, true],
          ]
            .filter(Boolean)
            .map(([l, fn, red]) => (
              <li key={l}>
                <button type="button" onClick={() => (setMenu(false), fn())} data-press="row" className={`block w-full py-3.5 text-left text-[1rem] font-medium ${red ? "text-rec" : ""}`}>
                  {l}
                </button>
              </li>
            ))}
        </ul>
        <p className="pb-2 pt-3 text-[0.8125rem] text-mut">{tr("Arşivlenen antrenör giriş yapamaz, sporcuları kalır. Silinen antrenör kulübün listesinden kalkar, sporcuları elinden alınır.")}</p>
      </Sheet>
      {duzen && <Duzenle coach={coach} kapat={() => setDuzen(false)} />}
      {ver && <SporcuVer coach={coach} athletes={athletes} kapat={() => setVer(false)} bitti={yenile} onFull={onFull} />}
    </div>
  );
}

function Duzenle({ coach, kapat }) {
  const toast = useToast();
  const [ad, setAd] = useState(coach.name || "");
  const [tel, setTel] = useState(coach.phone || "");
  const [bekle, setBekle] = useState(false);
  const kaydet = async () => {
    if (!ad.trim()) return toast("Ad soyad yaz");
    setBekle(true);
    try {
      await api({ op: "duzenle", uid: coach.uid, name: ad.trim(), phone: tel.trim() });
      toast("Kaydedildi");
      kapat();
    } catch (e) {
      toast(e.message);
      setBekle(false);
    }
  };
  return (
    <Sheet open onClose={kapat} title="Antrenörü düzenle" footer={<SheetActions onCancel={kapat} onYes={kaydet} yes={bekle ? "Kaydediliyor…" : "Kaydet"} disabled={bekle} />}>
      <div className="space-y-4 pb-2">
        <div className="space-y-1.5">
          <label htmlFor="ant-d-ad" className="block text-[0.8125rem] font-medium text-mut">{tr("Ad soyad")}</label>
          <input id="ant-d-ad" className={inputCls} value={ad} onChange={(e) => setAd(e.target.value)} autoComplete="off" maxLength={40} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ant-d-tel" className="block text-[0.8125rem] font-medium text-mut">{tr("Telefon")}</label>
          <input id="ant-d-tel" className={inputCls} value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="off" maxLength={20} />
        </div>
      </div>
    </Sheet>
  );
}

// Antrenör ekle: fotoğraf (isteğe bağlı), ad, telefon, kullanıcı adı, üretilen şifre. Açılınca antrenörün sayfasına gidilir (giriş bilgileri orada).
function YeniAntrenor({ open, kapat, acildi }) {
  const { profile } = useAuth();
  const toast = useToast();
  const [ad, setAd] = useState("");
  const [tel, setTel] = useState("");
  const [kullanici, setKullanici] = useState("");
  const [elle, setElle] = useState(false);
  const [sifre, setSifre] = useState(sifreUret);
  const [foto, setFoto] = useState(""); // 400×400 JPEG data adresi
  const [bekle, setBekle] = useState(false);
  const login = elle ? kullanici : suggestUsername(ad);
  const sifirla = () => {
    setAd("");
    setTel("");
    setKullanici("");
    setElle(false);
    setSifre(sifreUret());
    setFoto("");
  };
  const kapa = () => (sifirla(), kapat());
  const sec = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      setFoto(await squarePhoto((await compressImage(f, 1200, 0.85)).dataUrl));
    } catch {
      toast("Fotoğraf açılamadı");
    }
  };
  const ac = async () => {
    if (!ad.trim()) return toast("Ad soyad yaz");
    if (!validUsername(login)) return toast("Kullanıcı adı en az 3 harf olmalı");
    if (sifre.length < 6) return toast("Şifre en az 6 karakter olmalı");
    setBekle(true);
    try {
      const { authFetch } = await import("@/lib/authFetch");
      const r = await authFetch("/api/staff", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: ad.trim(), kind: "staff", login, password: sifre, auto: true, ...(tel.trim() ? { phone: tel.trim() } : {}) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || tr("Hesap açılamadı."));
      if (j.exists) throw new Error(tr("Bu kişinin zaten hesabı var."));
      const uid = j.member?.uid;
      if (foto && uid) await setPhoto(profile?.orgId || profile?.uid, uid, foto).catch(() => toast("Fotoğraf kaydedilemedi"));
      toast("Antrenör eklendi");
      sifirla();
      acildi(uid);
    } catch (e) {
      toast(e.message);
    } finally {
      setBekle(false);
    }
  };
  return (
    <Sheet open={open} onClose={kapa} title="Yeni antrenör" footer={<SheetActions onCancel={kapa} onYes={ac} yes={bekle ? "Açılıyor…" : "Ekle"} disabled={bekle} />}>
      <div className="space-y-4 pb-2">
        <label className="flex cursor-pointer items-center gap-3">
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" className="size-14 rounded-full object-cover" />
          ) : (
            <span className="grid size-14 place-items-center rounded-full bg-black/[.06] text-[1.5rem] text-mut">+</span>
          )}
          <span className="text-[0.9375rem] font-semibold text-acc">{foto ? tr("Fotoğrafı değiştir") : tr("Fotoğraf ekle")}</span>
          <input type="file" accept="image/*" onChange={sec} className="sr-only" />
        </label>
        <div className="space-y-1.5">
          <label htmlFor="ant-ad" className="block text-[0.8125rem] font-medium text-mut">{tr("Ad soyad")}</label>
          <input id="ant-ad" className={inputCls} value={ad} onChange={(e) => setAd(e.target.value)} autoComplete="off" maxLength={40} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ant-tel" className="block text-[0.8125rem] font-medium text-mut">{tr("Telefon")}</label>
          <input id="ant-tel" className={inputCls} value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="off" maxLength={20} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ant-kullanici" className="block text-[0.8125rem] font-medium text-mut">{tr("Kullanıcı adı")}</label>
          <input id="ant-kullanici" className={inputCls} value={login} onChange={(e) => (setElle(true), setKullanici(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, "")))} autoComplete="off" autoCapitalize="none" maxLength={30} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ant-sifre" className="block text-[0.8125rem] font-medium text-mut">{tr("Şifre")}</label>
          <input id="ant-sifre" className={inputCls} value={sifre} onChange={(e) => setSifre(e.target.value)} autoComplete="off" autoCapitalize="none" maxLength={40} />
        </div>
      </div>
    </Sheet>
  );
}

// Antrenöre sporcu ver: işaretli sporcuların antrenorlar listesine antrenörün uid'si girer, işareti kalkanlardan çıkar
function SporcuVer({ coach, athletes, kapat, bitti, onFull }) {
  const toast = useToast();
  const [sec, setSec] = useState(() => new Set(coach ? athletes.filter((a) => a.antrenorlar.includes(coach.uid)).map((a) => a.id) : []));
  const [q, setQ] = useState("");
  const [bekle, setBekle] = useState(false);
  const list = useMemo(() => {
    const t = low(q).trim();
    return athletes
      .filter((a) => !t || low(a.studentName).includes(t) || String(a.sailNo || "").includes(t))
      .sort((a, b) => Number(sec.has(b.id)) - Number(sec.has(a.id)) || a.studentName.localeCompare(b.studentName, "tr"));
    // sıralama açılıştaki seçime göre kalsın (dokundukça satır kaymasın)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athletes, q]);
  if (!coach) return null;
  const flip = (id) =>
    setSec((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  // Sunucudan (/api/antrenor-ata): paket kulübe bağlı, antrenöre verilen sporcu sayısı sınırı geçerse 402 → LimitSheet
  const kaydet = async () => {
    setBekle(true);
    try {
      const { authFetch } = await import("@/lib/authFetch");
      const r = await authFetch("/api/antrenor-ata", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ coach: coach.uid, ids: [...sec] }) });
      const j = await r.json().catch(() => ({}));
      if (j.full) return onFull?.(j.limit);
      if (!r.ok) throw new Error(j.error || tr("Kaydedilemedi"));
      forget();
      toast(j.n ? "Kaydedildi" : "Değişiklik yok");
      bitti?.();
      kapat();
    } catch (e) {
      toast(e.message || "Kaydedilemedi");
    } finally {
      setBekle(false);
    }
  };
  return (
    <Sheet open onClose={kapat} title={tr("{n} · sporcuları", { n: coach.name })} footer={<SheetActions onCancel={kapat} onYes={kaydet} yes={bekle ? "Kaydediliyor…" : tr("Kaydet ({n})", { n: sec.size })} disabled={bekle} />}>
      <div className="space-y-3 pb-2">
        <input type="search" className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Sporcu ara")} autoComplete="off" />
        <ul className="divide-y divide-line">
          {list.map((a) => (
            <li key={a.id}>
              <label className="flex min-h-12 items-center gap-3 py-2 text-[0.9375rem]">
                <input type="checkbox" checked={sec.has(a.id)} onChange={() => flip(a.id)} className="size-5 accent-[var(--acc)]" />
                <span className="min-w-0 flex-1 truncate">{a.studentName}</span>
                <span className="shrink-0 text-[0.8125rem] text-mut">{[a.sinif, a.sailNo].filter(Boolean).join(" · ")}</span>
              </label>
            </li>
          ))}
          {!list.length && <li className="py-3 text-[0.9375rem] text-mut">{athletes.length ? tr("Bulunamadı.") : tr("Kulübün sporcu listesi boş.")}</li>}
        </ul>
      </div>
    </Sheet>
  );
}

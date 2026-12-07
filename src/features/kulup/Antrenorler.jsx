"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AddButton } from "@/components/ui/AddButton";
import { BackButton } from "@/components/ui/BackButton";
import { ListLoading } from "@/components/ui/Loader";
import { Sheet, SheetActions, SheetTone } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { forget, isActive, loadAthletes, useDikili } from "@/features/athletes/data";
import { LimitSheet } from "@/features/paket/LimitSheet";
import { useData } from "@/features/data/DataProvider";
import { loginMessage, suggestUsername, validUsername } from "@/lib/kinds";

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
      <Antrenorler />
    </SheetTone.Provider>
  );
}

function Antrenorler() {
  const { members } = useData();
  const { data, err, reload } = useDikili("list", loadAthletes);
  const [ekle, setEkle] = useState(false);
  const [acik, setAcik] = useState(null); // antrenör
  const [dolu, setDolu] = useState(0); // paket sınırı (lib/paket.js)
  const coaches = members.filter((m) => m.kind === "staff" && m.status !== "left" && m.account !== false).sort((a, b) => String(a.name).localeCompare(String(b.name), "tr"));
  const athletes = (data?.athletes || []).filter(isActive);
  const say = (uid) => athletes.filter((a) => a.antrenorlar.includes(uid)).length;

  return (
    <main className="sahne-pg mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
      <section className="pb-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="flex items-center gap-2.5">
          <BackButton href="/athletes" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="sahne-t truncate text-[2rem]">Antrenörler</h1>
            <p className="mt-1 truncate text-[0.8125rem] text-mut">{coaches.length ? `${coaches.length} antrenör` : "Kulübün antrenörleri"}</p>
          </div>
          <AddButton onClick={() => setEkle(true)} label="Antrenör ekle">
            Antrenör
          </AddButton>
        </header>
      </section>
      {err && <p className="py-4 text-[0.9375rem] text-rec">{err.text}</p>}
      {!data && !err && <ListLoading height="12rem" />}
      {data && (
        <ul className="divide-y divide-line border-y border-line">
          {coaches.map((c) => {
            const n = say(c.uid);
            return (
              <li key={c.uid}>
                <button type="button" onClick={() => setAcik(c)} className="flex min-h-[3.25rem] w-full items-center gap-3 py-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem] font-medium">{c.name}</span>
                    <span className="block truncate text-[0.8125rem] text-mut">{c.loginName || ""}</span>
                  </span>
                  <span className="shrink-0 text-[0.8125rem] text-mut">{n ? `${n} sporcu` : "Sporcu verilmedi"}</span>
                  <span aria-hidden="true" className="text-mut">›</span>
                </button>
              </li>
            );
          })}
          {!coaches.length && <li className="py-4 text-[0.9375rem] text-mut">Henüz antrenör yok.</li>}
        </ul>
      )}
      <YeniAntrenor open={ekle} kapat={() => setEkle(false)} />
      <SporcuVer key={acik?.uid || "yok"} coach={acik} athletes={athletes} kapat={() => setAcik(null)} bitti={reload} onFull={(l) => setDolu(l || 3)} />
      <LimitSheet open={!!dolu} limit={dolu} kulup onClose={() => setDolu(0)} />
    </main>
  );
}

function YeniAntrenor({ open, kapat }) {
  const toast = useToast();
  const [ad, setAd] = useState("");
  const [kullanici, setKullanici] = useState("");
  const [elle, setElle] = useState(false);
  const [sifre, setSifre] = useState(sifreUret);
  const [bekle, setBekle] = useState(false);
  const [acilan, setAcilan] = useState(null);
  const login = elle ? kullanici : suggestUsername(ad);
  const kapa = () => {
    setAd("");
    setKullanici("");
    setElle(false);
    setSifre(sifreUret());
    setAcilan(null);
    kapat();
  };
  const ac = async () => {
    if (!ad.trim()) return toast("Ad soyad yaz");
    if (!validUsername(login)) return toast("Kullanıcı adı en az 3 harf olmalı");
    if (sifre.length < 6) return toast("Şifre en az 6 karakter olmalı");
    setBekle(true);
    try {
      const { authFetch } = await import("@/lib/authFetch");
      const r = await authFetch("/api/staff", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: ad.trim(), kind: "staff", login, password: sifre, auto: true }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Hesap açılamadı.");
      setAcilan({ name: j.member?.name || ad.trim(), login: j.member?.login || login, sifre });
      toast("Antrenör eklendi");
    } catch (e) {
      toast(e.message);
    } finally {
      setBekle(false);
    }
  };
  const kopya = async () => {
    const t = loginMessage({ name: acilan.name, login: acilan.login, password: acilan.sifre, site: `${location.origin}/login` });
    try {
      await navigator.clipboard.writeText(t);
      toast("Giriş bilgileri kopyalandı");
    } catch {
      toast(t);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={kapa}
      title={acilan ? acilan.name : "Yeni antrenör"}
      footer={acilan ? <SheetActions onCancel={kapa} cancel="Kapat" onYes={kopya} yes="Giriş bilgilerini kopyala" /> : <SheetActions onCancel={kapa} onYes={ac} yes={bekle ? "Açılıyor…" : "Ekle"} disabled={bekle} />}
    >
      {acilan ? (
        <div className="space-y-2 pb-2 text-[0.9375rem]">
          <p className="flex justify-between gap-3"><span className="text-mut">Kullanıcı adı</span><b className="font-medium">{acilan.login}</b></p>
          <p className="flex justify-between gap-3"><span className="text-mut">Şifre</span><b className="font-medium">{acilan.sifre}</b></p>
        </div>
      ) : (
        <div className="space-y-4 pb-2">
          <div className="space-y-1.5">
            <label htmlFor="ant-ad" className="block text-[0.8125rem] font-medium text-mut">Ad soyad</label>
            <input id="ant-ad" className={inputCls} value={ad} onChange={(e) => setAd(e.target.value)} autoComplete="off" maxLength={40} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="ant-kullanici" className="block text-[0.8125rem] font-medium text-mut">Kullanıcı adı</label>
            <input id="ant-kullanici" className={inputCls} value={login} onChange={(e) => (setElle(true), setKullanici(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, "")))} autoComplete="off" autoCapitalize="none" maxLength={30} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="ant-sifre" className="block text-[0.8125rem] font-medium text-mut">Şifre</label>
            <input id="ant-sifre" className={inputCls} value={sifre} onChange={(e) => setSifre(e.target.value)} autoComplete="off" autoCapitalize="none" maxLength={40} />
          </div>
        </div>
      )}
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
      if (!r.ok) throw new Error(j.error || "Kaydedilemedi");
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
    <Sheet open onClose={kapat} title={`${coach.name} · sporcuları`} footer={<SheetActions onCancel={kapat} onYes={kaydet} yes={bekle ? "Kaydediliyor…" : `Kaydet (${sec.size})`} disabled={bekle} />}>
      <div className="space-y-3 pb-2">
        <input type="search" className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sporcu ara" autoComplete="off" />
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
          {!list.length && <li className="py-3 text-[0.9375rem] text-mut">{athletes.length ? "Bulunamadı." : "Kulübün sporcu listesi boş."}</li>}
        </ul>
      </div>
    </Sheet>
  );
}

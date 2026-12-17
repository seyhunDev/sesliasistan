"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { ListLoading } from "@/components/ui/Loader";
import { SheetTone } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { liveHead } from "@/features/liveScreen/fonts";
import { HAZIR_KULUPLER, hazirKulup } from "@/lib/kulupListe";
import { VELORA_ADMIN } from "@/lib/sharedRace";
import { ALAN_ADI, tyfFark, tyfSatirlar } from "@/lib/tyfListe";

// Admin › TYF listesi (Seyhun 2026-12-07; plan https://claude.ai/artifact/Xvn11A9uq5JWPLqiyHjFuL): TYF sitesinden alınan Excel
// yüklenir, tarayıcıda okunur (lib/xlsxOku.js), kayıtlı listeyle fark çıkar: Yeni, Değişen, Çıkan. Seyhun hepsini ya da seçtiklerini
// onaylar; onaylanan sunucuda (/api/tyf) listeye ve hesabı olan kulübün sporcu listesine işlenir. Onaylanmayan uygulanmaz.
async function api(body) {
  const { authFetch } = await import("@/lib/authFetch");
  const r = await authFetch("/api/tyf", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Olmadı, tekrar dene.");
  return j;
}
const TUR = { yeni: "Yeni", degisti: "Değişti", cikti: "Çıktı" };
const ET = { yeni: "bg-accbg text-acc", degisti: "bg-[#f4ead6] text-[#9a6a12]", cikti: "bg-[#f6e1dc] text-rec" };
const kulupAdi = (id, yazi) => hazirKulup(id)?.name || yazi || "Kulüpsüz";
const GOSTER = 150;

export function TyfSayfasi() {
  const { profile, user } = useAuth();
  const email = String(user?.email || profile?.email || "").toLowerCase();
  if (profile?.role !== "owner" || email !== VELORA_ADMIN) return null;
  return (
    <main className={`sahne-pg dz dzp ${liveHead.variable} wide mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]`}>
      <SheetTone.Provider value="sahne">
        <Tyf />
      </SheetTone.Provider>
    </main>
  );
}

function Tyf() {
  const toast = useToast();
  const input = useRef(null);
  const [durum, setDurum] = useState(null);
  const [fark, setFark] = useState(null); // null | "okunuyor" | [...]
  const [sekme, setSekme] = useState("");
  const [q, setQ] = useState("");
  const [sec, setSec] = useState(() => new Set());
  const [is, setIs] = useState(""); // ilerleme yazısı

  const durumAl = () => api({ op: "durum" }).then(setDurum, () => setDurum({ n: 0 }));
  useEffect(() => {
    durumAl();
  }, []);

  const yukle = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setFark("okunuyor");
    try {
      const { xlsxSatirlar } = await import("@/lib/xlsxOku");
      const satirlar = tyfSatirlar(await xlsxSatirlar(await f.arrayBuffer()), HAZIR_KULUPLER);
      if (!satirlar.length) throw new Error("Dosyada Sicil No ve Ad Soyad sütunları bulunamadı.");
      const { kayit } = await api({ op: "eski" });
      const d = tyfFark(kayit || {}, satirlar);
      setFark(d);
      setSec(new Set(d.map((x) => x.sicil)));
      setSekme("");
      if (!d.length) toast("Değişiklik yok, liste aynı");
    } catch (err) {
      setFark(null);
      toast(err.message || "Dosya okunamadı");
    }
  };

  const liste = useMemo(() => (Array.isArray(fark) ? fark : []), [fark]);
  const say = (t) => liste.filter((x) => x.tur === t).length;
  const gorunen = useMemo(() => {
    const k = q.trim().toLocaleLowerCase("tr-TR");
    return liste.filter((x) => (!sekme || x.tur === sekme) && (!k || String((x.yeni || x.eski).ad).toLocaleLowerCase("tr-TR").includes(k) || x.sicil.includes(k) || kulupAdi((x.yeni || x.eski).clubId, (x.yeni || x.eski).kulup).toLocaleLowerCase("tr-TR").includes(k)));
  }, [liste, sekme, q]);

  const uygula = async (secilen) => {
    const gonder = liste.filter((x) => secilen.has(x.sicil)).map((x) => ({ tur: x.tur, sicil: x.sicil, ...(x.yeni ? { yeni: x.yeni } : {}) }));
    if (!gonder.length) return toast("Seçili değişiklik yok");
    let n = 0;
    let kulube = 0;
    try {
      for (let i = 0; i < gonder.length; i += 500) {
        setIs(`Kaydediliyor… ${i} / ${gonder.length}`);
        const j = await api({ op: "uygula", liste: gonder.slice(i, i + 500) });
        n += j.n || 0;
        kulube += j.kulube || 0;
      }
      toast(`${n} değişiklik kaydedildi${kulube ? ` · ${kulube} kulüp kaydı güncellendi` : ""}`);
      const kalan = liste.filter((x) => !secilen.has(x.sicil));
      setFark(kalan.length ? kalan : null);
      setSec(new Set());
      durumAl();
    } catch (e) {
      toast(`${n} kaydedildi, kalanı olmadı: ${e.message}`);
    } finally {
      setIs("");
    }
  };

  const flip = (s) =>
    setSec((x) => {
      const n = new Set(x);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });
  const tarih = durum?.at ? new Date(durum.at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "";
  const pill = (t, ad, n) => (
    <button key={t || "hepsi"} type="button" onClick={() => setSekme(t)} aria-pressed={sekme === t} className={`h-8 shrink-0 rounded-full border px-3 text-[0.8125rem] ${sekme === t ? "border-acc bg-acc text-[color:var(--on-acc,#fff)]" : "border-line"}`}>
      {ad} {n}
    </button>
  );
  const ayrinti = (x) => {
    if (x.tur === "yeni") return [kulupAdi(x.yeni.clubId, x.yeni.kulup), x.yeni.dogumYili].filter(Boolean).join(" · ");
    if (x.tur === "cikti") return `Listede yok artık · ${kulupAdi(x.eski.clubId, x.eski.kulup)}`;
    return x.alanlar
      .map((k) => (k === "clubId" ? `Kulüp: ${kulupAdi(x.eski.clubId, x.eski.kulup)} → ${kulupAdi(x.yeni.clubId, x.yeni.kulup)}` : `${ALAN_ADI[k]}: ${x.eski[k] || "—"} → ${x.yeni[k] || "—"}`))
      .join(" · ");
  };

  return (
    <>
      <section className="pb-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="flex items-center gap-2.5">
          <BackButton href="/settings/admin" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="sahne-t truncate text-[2rem]">TYF listesi</h1>
            <p className="mt-1 truncate text-[0.8125rem] text-mut">Federasyon sporcu listesi</p>
          </div>
        </header>
      </section>
      <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={yukle} />

      {fark === null && (
        <>
          {!durum ? (
            <ListLoading height="6rem" />
          ) : (
            <ul className="divide-y divide-line border-y border-line text-[0.9375rem]">
              <li className="flex justify-between gap-3 py-3"><span className="text-mut">Son yükleme</span><span>{tarih || "Yok"}</span></li>
              <li className="flex justify-between gap-3 py-3"><span className="text-mut">Sporcu</span><span className="tabular-nums">{durum.n || 0}</span></li>
              <li className="flex justify-between gap-3 py-3"><span className="text-mut">Kulübü olan</span><span className="tabular-nums">{durum.kulup || 0}</span></li>
            </ul>
          )}
          <button type="button" onClick={() => input.current?.click()} className="mt-5 h-11 w-full rounded-xl bg-acc text-[0.9375rem] font-semibold text-[color:var(--on-acc,#fff)] active:scale-[0.98]">
            Excel yükle
          </button>
        </>
      )}
      {fark === "okunuyor" && <ListLoading height="12rem" />}
      {Array.isArray(fark) && (
        <>
          <div className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
            {pill("", "Hepsi", liste.length)}
            {pill("yeni", "Yeni", say("yeni"))}
            {pill("degisti", "Değişen", say("degisti"))}
            {pill("cikti", "Çıkan", say("cikti"))}
          </div>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad, sicil ya da kulüp ara" className="mb-2 h-11 w-full rounded-xl border border-line bg-card px-3.5 text-[0.9375rem] outline-none focus:border-acc" />
          <ul className="divide-y divide-line border-y border-line">
            {gorunen.slice(0, GOSTER).map((x) => (
              <li key={x.sicil}>
                <label className="flex min-h-12 items-center gap-3 py-2">
                  <input type="checkbox" checked={sec.has(x.sicil)} onChange={() => flip(x.sicil)} className="size-5 shrink-0 accent-[var(--acc)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem]">{(x.yeni || x.eski).ad}</span>
                    <span className="block text-[0.75rem] text-mut">{ayrinti(x)}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${ET[x.tur]}`}>{TUR[x.tur]}</span>
                </label>
              </li>
            ))}
            {!gorunen.length && <li className="py-4 text-[0.9375rem] text-mut">Bulunamadı.</li>}
          </ul>
          {gorunen.length > GOSTER && <p className="py-2 text-[0.8125rem] text-mut">ve {gorunen.length - GOSTER} değişiklik daha (aramayla bul)</p>}
          <div className="sticky bottom-0 -mx-5 mt-4 space-y-2 bg-bg px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
            <button type="button" disabled={!!is} onClick={() => uygula(new Set(liste.map((x) => x.sicil)))} className="h-11 w-full rounded-xl bg-acc text-[0.9375rem] font-semibold text-[color:var(--on-acc,#fff)] active:scale-[0.98] disabled:opacity-60">
              {is || `Hepsini onayla (${liste.length})`}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!!is} onClick={() => uygula(sec)} className="h-10 rounded-xl border border-line text-[0.875rem] font-semibold text-acc disabled:opacity-60">
                Seçilenleri onayla ({sec.size})
              </button>
              <button type="button" disabled={!!is} onClick={() => (setFark(null), setSec(new Set()))} className="h-10 rounded-xl border border-line text-[0.875rem] disabled:opacity-60">
                Vazgeç
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

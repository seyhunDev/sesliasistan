"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/AuthProvider";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { t as tr } from "@/lib/i18n";

// Yarış takibi (Seyhun 2026-12-07 örnek FTra1aLDZYuPLVmjj1RHtm): Yarış Yönet › ⋯ › Takip açılan yarışlar herkesin ana sayfasında ve
// Yarışlar'ın üstünde. İzle (Seyhun 2026-12-08, örnek 9q2sBpkUqu1t8yueENhNFx): yarışı yöneten → Yarış Yönet; sporcu → tekne ekranı
// /bilgi?yaris= (kanal, mesaj, bas-konuş + yarışın süresi); veli → aynı adres, yalnız izleme; antrenör ve kulüp → /yaris/izle (Sporcularım | Gruplar | Sonuçlar). Veri /api/canli?takip=1 (sunucu, kural değişmez; 10 sn önbellek).
const memo = new Map(); // sorgu → { t, list }
export function useTakip(ms = 60e3) {
  return useTakipState(ms).list;
}
// ready: ilk liste geldi mi (ana sayfa Şimdi kartı yüklenmeden "Katıl" gösterip sonra yarışa atlamasın; Seyhun 2026-12-10)
export function useTakipState(ms = 60e3) {
  const key = "";
  const [list, setList] = useState(() => memo.get(key)?.list ?? null);
  useEffect(() => {
    let on = true;
    const load = () =>
      fetch("/api/canli?takip=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { list: [] }))
        .then((j) => {
          memo.set(key, { t: Date.now(), list: j.list || [] });
          if (on) setList(j.list || []);
        })
        .catch(() => on && setList((x) => x || []));
    const hit = memo.get(key);
    if (!hit || Date.now() - hit.t > 10e3) load();
    const i = setInterval(() => !document.hidden && load(), ms);
    return () => ((on = false), clearInterval(i));
  }, [ms]);
  return { list: list || [], ready: list !== null };
}
export const takipForget = () => memo.clear();
const sub = (r) => (r.live ? `${tr("Canlı")}${r.now ? ` · ${tr("{n} yarışta", { n: r.now })}` : ""}` : r.today ? tr("Bugün") : [r.place, r.startDate].filter(Boolean).join(" · "));

// Aynı yarış mı (takip satırı ↔ kendi yarış listesi): aynı kimlik ya da aynı ad + başlangıç günü (başka kulübün kendi kaydı)
const low = (x) => String(x || "").trim().toLocaleLowerCase("tr-TR");
export const sameRace = (t, r) => !!(t && r) && (t.id === r.id || (low(t.name) && low(t.name) === low(r.name) && (t.startDate || "") === (r.startDate || "")));

// Ana sayfa: selamın altında satır(lar). only: yalnız bu yarış kimlikleri (sporcu: Yarışlarım'daki yarışlar, /api/my-races)
// detail(r): yarışın kendi sayfası varsa adresi; o zaman satıra dokununca yarış sayfası, sağdaki İzle canlı ekran (Seyhun 2026-12-09
// "yarış iki defa çıkıyor… bir tane yarış, içinde izle butonu")
export function TakipSatir({ only = null, detail = null }) {
  const all = useTakip(60e3);
  const list = only ? all.filter((r) => only.has(r.id)) : all;
  if (!list.length) return null;
  return (
    <div className="tk-home">
      <TakipSatirlar list={list} detail={detail} />
    </div>
  );
}
// Yarışlar listesinin üstü: "Canlı" bölümü (listedeki aynı yarış aşağıda tekrar gösterilmez; satıra dokununca yarış sayfası)
export function TakipBolum({ detail = null }) {
  const list = useTakip();
  if (!list.length) return null;
  return (
    <section className="tk-sec" aria-label={tr("Canlı yarışlar")}>
      <p className="tk-lab">{tr("Canlı")}</p>
      <TakipSatirlar list={list} detail={detail} />
    </section>
  );
}
function TakipSatirlar({ list, detail = null }) {
  const { profile } = useAuth();
  const k = profile?.kind;
  const admin = isVeloraAdmin(profile?.email);
  const href = (id) => (admin ? `/yaris?r=${id}` : k === "athlete" || k === "student" || k === "parent" ? `/bilgi?yaris=${id}` : `/yaris/izle?r=${id}`);
  const go = tr(admin ? "Yönet" : "İzle");
  return list.map((r) => {
    const d = detail?.(r) || null;
    const body = (
      <>
        <span className="tk-dot" data-live={r.live ? "1" : undefined} aria-hidden="true" />
        <span className="tk-n">
          {r.name}
          <small>{sub(r)}</small>
        </span>
      </>
    );
    if (!d)
      return (
        <Link key={r.id} href={href(r.id)} className="tk-row" data-press>
          {body}
          <span className="tk-go">{go}</span>
        </Link>
      );
    return (
      <div key={r.id} className="tk-row">
        <Link href={d} className="tk-in" data-press>
          {body}
        </Link>
        <Link href={href(r.id)} className="tk-go" data-press>
          {go}
        </Link>
      </div>
    );
  });
}

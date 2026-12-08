"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/AuthProvider";
import { isVeloraAdmin } from "@/lib/hesapGorunum";

// Yarış takibi (Seyhun 2026-12-07 örnek FTra1aLDZYuPLVmjj1RHtm): Yarış Yönet › ⋯ › Takip açılan yarışlar herkesin ana sayfasında ve
// Yarışlar'ın üstünde. İzle (Seyhun 2026-12-08, örnek 9q2sBpkUqu1t8yueENhNFx): yarışı yöneten → Yarış Yönet; sporcu → tekne ekranı
// /bilgi?yaris= (kanal, mesaj, bas-konuş + yarışın süresi); veli → aynı adres, yalnız izleme; antrenör ve kulüp → /yaris/izle (Sporcularım | Gruplar | Sonuçlar). Veri /api/canli?takip=1 (sunucu, kural değişmez; 10 sn önbellek).
const memo = new Map(); // sorgu → { t, list }
export function useTakip(ms = 60e3) {
  const key = "";
  const [list, setList] = useState(() => memo.get(key)?.list || []);
  useEffect(() => {
    let on = true;
    const load = () =>
      fetch("/api/canli?takip=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { list: [] }))
        .then((j) => {
          memo.set(key, { t: Date.now(), list: j.list || [] });
          if (on) setList(j.list || []);
        })
        .catch(() => {});
    const hit = memo.get(key);
    if (!hit || Date.now() - hit.t > 10e3) load();
    const i = setInterval(() => !document.hidden && load(), ms);
    return () => ((on = false), clearInterval(i));
  }, [ms]);
  return list;
}
export const takipForget = () => memo.clear();
const sub = (r) => (r.live ? `Canlı${r.now ? ` · ${r.now} yarışta` : ""}` : r.today ? "Bugün" : [r.place, r.startDate].filter(Boolean).join(" · "));

// Ana sayfa: selamın altında satır(lar). only: yalnız bu yarış kimlikleri (sporcu: Yarışlarım'daki yarışlar, /api/my-races)
export function TakipSatir({ only = null }) {
  const all = useTakip(60e3);
  const list = only ? all.filter((r) => only.has(r.id)) : all;
  if (!list.length) return null;
  return (
    <div className="tk-home">
      <TakipSatirlar list={list} />
    </div>
  );
}
// Yarışlar listesinin üstü: "Canlı" bölümü
export function TakipBolum() {
  const list = useTakip();
  if (!list.length) return null;
  return (
    <section className="tk-sec" aria-label="Canlı yarışlar">
      <p className="tk-lab">Canlı</p>
      <TakipSatirlar list={list} />
    </section>
  );
}
function TakipSatirlar({ list }) {
  const { profile } = useAuth();
  const k = profile?.kind;
  const href = (id) => (isVeloraAdmin(profile?.email) ? `/yaris?r=${id}` : k === "athlete" || k === "student" || k === "parent" ? `/bilgi?yaris=${id}` : `/yaris/izle?r=${id}`);
  return list.map((r) => (
    <Link key={r.id} href={href(r.id)} className="tk-row" data-press>
      <span className="tk-dot" data-live={r.live ? "1" : undefined} aria-hidden="true" />
      <span className="tk-n">
        {r.name}
        <small>{sub(r)}</small>
      </span>
      <span className="tk-go">İzle</span>
    </Link>
  ));
}

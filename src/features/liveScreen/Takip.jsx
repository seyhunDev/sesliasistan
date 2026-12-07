"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// Yarış takibi (Seyhun 2026-12-07 örnek FTra1aLDZYuPLVmjj1RHtm): Yarış Yönet › ⋯ › Takip açılan yarışlar herkesin ana sayfasında ve
// Yarışlar'ın üstünde; İzle → canlı ekran (/canli/<id>, yalnız izleme). Veri /api/canli?takip=1 (sunucu, kural değişmez; 10 sn önbellek).
const memo = new Map(); // sorgu → { t, list }
// sail verilirse yalnız kayıt listesinde o yelken numarası olan yarışlar (sporcu ana sayfası); "-" = numara yok, hiçbiri
export function useTakip(ms = 60e3, sail = "") {
  const key = sail ? `&sail=${encodeURIComponent(sail)}` : "";
  const [st, setSt] = useState(() => ({ key, list: memo.get(key)?.list || [] }));
  useEffect(() => {
    if (sail === "-") return undefined;
    let on = true;
    const load = () =>
      fetch(`/api/canli?takip=1${key}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { list: [] }))
        .then((j) => {
          memo.set(key, { t: Date.now(), list: j.list || [] });
          if (on) setSt({ key, list: j.list || [] });
        })
        .catch(() => {});
    const hit = memo.get(key);
    if (!hit || Date.now() - hit.t > 10e3) load();
    const i = setInterval(() => !document.hidden && load(), ms);
    return () => ((on = false), clearInterval(i));
  }, [ms, key, sail]);
  return sail === "-" || st.key !== key ? [] : st.list;
}
export const takipForget = () => memo.clear();
const sub = (r) => (r.live ? `Canlı${r.now ? ` · ${r.now} yarışta` : ""}` : r.today ? "Bugün" : [r.place, r.startDate].filter(Boolean).join(" · "));

// Ana sayfa: selamın altında satır(lar)
export function TakipSatir({ sail = "" }) {
  const list = useTakip(60e3, sail);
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
  return list.map((r) => (
    <Link key={r.id} href={`/canli/${r.id}`} className="tk-row" data-press>
      <span className="tk-dot" data-live={r.live ? "1" : undefined} aria-hidden="true" />
      <span className="tk-n">
        {r.name}
        <small>{sub(r)}</small>
      </span>
      <span className="tk-go">İzle</span>
    </Link>
  ));
}

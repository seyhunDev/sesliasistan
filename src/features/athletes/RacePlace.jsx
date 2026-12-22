"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { pointName } from "@/features/weather/RegionMap";
import { t as tr } from "@/lib/i18n";

// Yarışın havası hangi yerin? (Seyhun 2026-12-03 "yarış Yalıkavak'taysa Yalıkavak'ı göstermeli; bulamıyorsa bana sorsun; şu anki konumu da kullanabilmeli")
// Aday yerler: yarış alanı / ilanın yeri, ilçe, il (Open-Meteo konum arama) ve yazılarak arama; "Konumumu kullan" telefonun konumunu alır.
// Seçilen yer yarışa kaydedilir (spot, saveRaceSpot) ve hava hemen o yere geçer.
const S = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

async function search(name) {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name, count: "5", language: "tr", format: "json" })}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) return [];
  return ((await res.json()).results || []).map((x) => ({ name: [x.name, x.admin1].filter(Boolean).join(", "), lat: x.latitude, lon: x.longitude }));
}

export function RacePlaceSheet({ open, onClose, r, current, onPick }) {
  const names = [...new Set([r?.around?.venue?.q, r?.around?.venue?.name, r?.notice?.venue, r?.district, r?.city].map(S).filter(Boolean))].slice(0, 4);
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const key = names.join("|");
  useEffect(() => {
    if (!open) return;
    let on = true;
    setMsg("");
    Promise.all(names.map((n) => search(n).catch(() => []))).then((all) => {
      if (!on) return;
      const seen = new Set();
      setList(all.flat().filter((x) => (seen.has(`${x.lat.toFixed(2)},${x.lon.toFixed(2)}`) ? false : seen.add(`${x.lat.toFixed(2)},${x.lon.toFixed(2)}`))));
    });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);
  const find = async (e) => {
    e.preventDefault();
    const n = S(q);
    if (!n) return;
    setBusy("q");
    setList(await search(n).catch(() => []));
    setBusy("");
  };
  const here = () => {
    if (!navigator.geolocation) return setMsg(tr("Konum bu cihazda kullanılamıyor"));
    setBusy("g");
    setMsg("");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const at = { lat: p.coords.latitude, lon: p.coords.longitude };
        const got = await pointName(at);
        setBusy("");
        onPick({ name: got.name, ...at });
      },
      () => {
        setBusy("");
        setMsg(tr("Konum alınamadı, izin verildi mi?"));
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  };
  return (
    <Sheet open={open} onClose={onClose} title="Yarışın yeri">
      <div className="grid gap-3 pb-2">
        <button type="button" onClick={here} disabled={busy === "g"} data-press className="btn btn-primary w-full">
          {busy === "g" ? tr("Konum alınıyor…") : tr("Konumumu kullan")}
        </button>
        {msg && <p className="text-[0.8125rem] text-[var(--rec,#ff6b6b)]">{msg}</p>}
        <form onSubmit={find} className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Yer ara (örn. Yalıkavak)")} aria-label={tr("Yer ara")} className="min-w-0 flex-1 rounded-xl bg-fill px-3 py-2.5 text-[0.9375rem]" />
          <button type="submit" disabled={busy === "q"} data-press className="btn btn-secondary">{tr("Ara")}</button>
        </form>
        <ul className="grid gap-1">
          {list.map((x) => {
            const on = current && Math.abs(current.lat - x.lat) < 0.005 && Math.abs(current.lon - x.lon) < 0.005;
            return (
              <li key={`${x.lat},${x.lon}`}>
                <button type="button" onClick={() => onPick(x)} data-press="row" className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[0.9375rem]">
                  <span className="min-w-0 truncate">{x.name}</span>
                  {on && <b className="text-[0.75rem] text-[var(--acc)]">{tr("Seçili")}</b>}
                </button>
              </li>
            );
          })}
          {!list.length && <li className="px-3 py-2 text-[0.875rem] text-mut">{tr("Yer bulunamadı, yukarıdan ara")}</li>}
        </ul>
      </div>
    </Sheet>
  );
}

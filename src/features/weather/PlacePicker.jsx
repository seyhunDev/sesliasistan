"use client";

import { useEffect, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { db } from "@/lib/firebase/clientApp";
import { getPlace, goAutoPlace, isAutoPlace, placeLabel, searchPlaces, setPlace } from "./weather";
import { t as tr } from "@/lib/i18n";

// Hava yeri penceresi (Seyhun 2026-12-08 "konumu kullanalım ama kullanıcı yer seçimini değiştirebilmeli"): "Konumumu kullan" (varsayılan, hava
// cihaz konumuna göre kendini günceller), il/ilçe arama ve son seçilen yerler. Elle seçilen yer sabit kalır (setPlace auto: false) ve profile
// yazılır (başka cihaza da geçer); "Konumumu kullan" profilde otomatiğe döner.
const RKEY = "sa-place-recent";
const recent = () => {
  try {
    const r = JSON.parse(localStorage.getItem(RKEY) || "[]");
    return Array.isArray(r) ? r.filter((p) => Number.isFinite(+p?.lat) && Number.isFinite(+p?.lon) && p.name).slice(0, 4) : [];
  } catch {
    return [];
  }
};
const remember = (p) => {
  try {
    const rest = recent().filter((x) => x.name !== p.name);
    localStorage.setItem(RKEY, JSON.stringify([{ name: p.name, region: p.region || "", lat: +p.lat, lon: +p.lon }, ...rest].slice(0, 4)));
  } catch {}
};

export function PlacePicker({ open, onClose }) {
  const toast = useToast();
  const { profile } = useAuth();
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [state, setState] = useState("idle");
  const [busy, setBusy] = useState(false);
  // Açıkken her çizimde okunur (localStorage, ucuz): seçili yer ve son seçilenler hep güncel
  const cur = open ? { ...getPlace(), auto: isAutoPlace() } : null;
  const last = open ? recent() : [];
  const close = () => {
    setQ("");
    setList([]);
    onClose();
  };
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return;
    const c = new AbortController();
    const id = setTimeout(() => {
      setState("loading");
      searchPlaces(t, c.signal)
        .then((r) => {
          setList(r);
          setState("idle");
        })
        .catch((e) => e.name !== "AbortError" && setState("error"));
    }, 350);
    return () => {
      clearTimeout(id);
      c.abort();
    };
  }, [q]);
  const save = (patch) => profile?.uid && updateDoc(doc(db, "users", profile.uid), patch).catch(() => {});
  const mine = async () => {
    setBusy(true);
    await goAutoPlace();
    setBusy(false);
    save({ weatherPlace: { auto: true } });
    toast("Hava konumuna göre");
    close();
  };
  const pick = (p) => {
    const saved = setPlace({ name: p.name, region: p.region, lat: p.lat, lon: p.lon }, false);
    remember(saved);
    save({ weatherPlace: saved });
    toast(`${tr("Hava")}: ${placeLabel(saved)}`);
    close();
  };
  const shown = q.trim().length >= 2 ? list : last.filter((p) => !cur || p.name !== cur.name);
  return (
    <Sheet open={open} onClose={close} title="Hava yeri">
      <div className="grid gap-3 pb-2">
        <button type="button" onClick={mine} disabled={busy} data-press className="btn btn-primary w-full">
          {tr(busy ? "Konum alınıyor…" : "Konumumu kullan")}
        </button>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          type="search"
          placeholder={tr("Yer ara (örn. Yalıkavak)")}
          aria-label={tr("Yer ara")}
          className="h-11 min-w-0 rounded-xl bg-fill px-3 text-base outline-none placeholder:text-mut"
        />
        {cur && q.trim().length < 2 && (
          <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-[0.9375rem]">
            <span className="min-w-0">
              <span className="block truncate">{placeLabel(cur)}</span>
              <small className="block text-[0.75rem] text-mut">{tr(cur.auto ? "Konumun · otomatik güncellenir" : "Seçtiğin yer")}</small>
            </span>
            <b className="shrink-0 text-[0.75rem] font-medium text-acc">{tr("Seçili")}</b>
          </div>
        )}
        {state === "loading" && q.trim().length >= 2 && <p className="px-1 text-[0.8125rem] text-mut">{tr("Aranıyor…")}</p>}
        {state === "error" && <p className="px-1 text-[0.8125rem] text-rec">{tr("Yer aranamadı, bağlantını kontrol et.")}</p>}
        {state === "idle" && q.trim().length >= 2 && !shown.length && <p className="px-1 text-[0.8125rem] text-mut">{tr("Sonuç yok.")}</p>}
        <ul className="grid">
          {shown.map((p) => (
            <li key={`${p.lat},${p.lon}`} className="border-t border-line">
              <button type="button" onClick={() => pick(p)} data-press="row" className="flex min-h-12 w-full items-center justify-between gap-2 text-left text-[0.9375rem]">
                <span className="min-w-0 truncate">{placeLabel(p)}</span>
                {q.trim().length < 2 && <small className="shrink-0 text-[0.75rem] text-mut">{tr("Son seçilen")}</small>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

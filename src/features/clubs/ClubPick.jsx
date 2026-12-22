"use client";

import { useEffect, useMemo, useState } from "react";
import { liveHead } from "@/features/liveScreen/fonts";
import { searchClubs } from "@/lib/club";
import { BASE_CLUBS, loadClubs } from "./clubs";
import { t as tr } from "@/lib/i18n";

// "Kulübün?" (Seyhun 2026-11-27): resmi kulüp listesinden seç ya da "Kulüpsüz devam et". Serbest ad yazılmaz.
// Kayıttan sonra ve kulübü sorulmamış eski hesaplara bir kez (ClubGate), yarış evrakında kulüp yoksa ve Ayarlar'dan.
// onPick(id) — kulüpsüzde "". Tam ekran, ana sayfanın koyu "Sahne" dili (limon vurgu, ince çizgili liste).
// Liste okunamazsa Dikili yine görünür (BASE_CLUBS), altta sade "Liste açılamadı · Tekrar dene".
// kagit: giriş/kayıt ekranlarının B kâğıt görünümü (kagit-auth.css değişkenleri). yerel: girişsiz ekranlar (Kayıt ol / başvuru,
// 2026-12-07) Firestore'u okuyamaz; kodda hazır liste (BASE_CLUBS: 265 TYF kulübü + Dikili) kullanılır.
const KOYU = {
  kok: "bg-[#0b0b0c] text-white", geri: "bg-[#1f1f22] text-white", vurgu: "text-[#d4ff3a]",
  ara: "border-[#26262b] bg-[#17171a] text-white placeholder:text-[#71717a] focus:border-[#d4ff3a]",
  cizgi: "border-[#1f1f22]", mut: "text-[#a1a1aa]", ok: "text-[#71717a]", iskelet: "bg-white/[.03]",
  alt: "bg-[#1f1f22] text-white rounded-2xl h-[3.375rem] text-[1.0625rem] font-bold", baslik: "sahne-t text-[2.5rem]", ad: "font-semibold",
};
const KAGIT = {
  kok: "bg-[var(--bg)] text-[var(--fg)]", geri: "bg-[var(--fill)] text-[var(--fg)]", vurgu: "text-[var(--acc)]",
  ara: "border-[var(--line)] bg-[var(--card)] text-[var(--fg)] placeholder:text-[var(--mut2)] focus:border-[var(--acc)]",
  cizgi: "border-[var(--line)]", mut: "text-[var(--mut)]", ok: "text-[var(--mut2)]", iskelet: "bg-black/[.03]",
  alt: "border border-[var(--line)] bg-[var(--card)] text-[var(--fg)] rounded-[.8125rem] h-[3.25rem] text-[1rem] font-medium",
  baslik: "kg-h1 !text-[2rem]", ad: "font-normal",
};

export function ClubPick({ onPick, onClose, current = "", kagit = false, yerel = false }) {
  const t = kagit ? KAGIT : KOYU;
  const [list, setList] = useState(() => (yerel ? BASE_CLUBS : null));
  const [fail, setFail] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [n, setN] = useState(0);

  useEffect(() => {
    let on = true;
    if (yerel) return;
    loadClubs({ fresh: n > 0 })
      .then((l) => on && (setList(l), setFail(false)))
      .catch(() => on && (setList(BASE_CLUBS), setFail(true)));
    return () => {
      on = false;
    };
  }, [n, yerel]);
  const shown = useMemo(() => searchClubs(list || [], q), [list, q]);

  const pick = async (id) => {
    if (busy) return;
    setBusy(id || "-");
    try {
      await onPick(id);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className={`${liveHead.variable} fixed inset-0 z-[70] flex flex-col ${t.kok}`} role="dialog" aria-modal="true" aria-label={tr("Kulüp seçimi")}>
      <div className="mx-auto flex min-h-0 w-full max-w-[27.5rem] flex-1 flex-col px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))]">
        <div className="flex shrink-0 items-center gap-3">
          {onClose && (
            <button type="button" data-press className={`grid size-11 shrink-0 place-items-center rounded-full ${t.geri} active:scale-95`} aria-label={tr("Kapat")} onClick={onClose}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
          )}
          <h1 className={t.baslik}>
            {tr("Kulübün?") === "Kulübün?" ? <>Kulüb<span className={t.vurgu}>ün</span>?</> : tr("Kulübün?")}
          </h1>
        </div>
        <input
          id="kulup-ara"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr("Kulüp, il ya da ilçe ara")}
          autoComplete="off"
          className={`mt-5 h-12 w-full shrink-0 rounded-2xl border px-4 text-[1rem] outline-none ${t.ara}`}
        />
        <div className="-mx-6 mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-6">
          {!list ? (
            <div className="space-y-px pt-2">{[0, 1, 2, 3].map((i) => <div key={i} className={`h-[3.75rem] animate-pulse border-b ${t.cizgi} ${t.iskelet}`} />)}</div>
          ) : !shown.length ? (
            <p className={`py-4 text-[0.9375rem] ${t.mut}`}>{tr("Bu adla kulüp yok.")}</p>
          ) : (
            <ul>
              {shown.map((c) => {
                const sel = current === c.id;
                return (
                  <li key={c.id} className={`border-b ${t.cizgi} last:border-0`}>
                    <button type="button" disabled={!!busy} onClick={() => pick(c.id)} aria-pressed={sel} className="flex min-h-[3.75rem] w-full items-center gap-3 py-2.5 text-left active:opacity-70 disabled:opacity-60">
                      <span className="min-w-0 flex-1">
                        <b className={`line-clamp-2 block text-[1rem] leading-snug ${t.ad}`}>{c.name}</b>
                        {(c.district || c.city) && <small className={`block truncate text-[0.875rem] ${t.mut}`}>{[c.district, c.city].filter(Boolean).join(", ")}</small>}
                      </span>
                      {sel ? (
                        <span className={`shrink-0 text-[0.875rem] font-bold ${t.vurgu}`}>{tr("Seçili")}</span>
                      ) : busy === c.id ? (
                        <span className={`shrink-0 ${t.mut}`}>…</span>
                      ) : (
                        <span aria-hidden="true" className={`shrink-0 text-[1.25rem] ${t.ok}`}>›</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {fail && (
            <p className={`py-3 text-[0.875rem] ${t.mut}`}>
              Liste açılamadı.{" "}
              <button type="button" className={`font-semibold ${t.vurgu}`} onClick={() => (setList(null), setN((x) => x + 1))}>
                {tr("Tekrar dene")}
              </button>
            </p>
          )}
        </div>
        <button
          type="button"
          data-press
          disabled={!!busy}
          onClick={() => pick("")}
          className={`mt-4 w-full shrink-0 transition active:scale-[.98] disabled:opacity-60 ${t.alt}`}
        >
          {busy === "-" ? "…" : tr("Kulüpsüz devam et")}
        </button>
      </div>
    </div>
  );
}

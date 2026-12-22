"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { createAthlete } from "@/features/athletes/data";
import { poolList } from "./havuz";
import { t as tr } from "@/lib/i18n";

// "Lisanslı sporcular" (Seyhun 2026-12-07 ortak havuz; ad 2026-12-11: yarış listelerinden gelenler lisanslı, listede olmayanın henüz lisansı yok): kulübünü seçmiş antrenör, yarış listelerinden gelen kulüp sporcularını görür,
// seçip kendi listesine ekler (paket sınırı sunucuda; eksik bilgileri sonra sporcu sayfasında tamamlar). Satır yalnız listede yeni sporcu varsa görünür.
export function KulupSporcu({ clubId, onAdded, onFull }) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!clubId) return;
    let on = true;
    poolList().then(
      (j) => on && setRows(j.rows || []),
      () => on && setRows([]),
    );
    return () => {
      on = false;
    };
  }, [clubId, n]);

  const fresh = (rows || []).filter((r) => !r.mine);
  if (!clubId || !fresh.length) return null;
  const flip = (k) =>
    setSel((s) => {
      const x = new Set(s);
      if (x.has(k)) x.delete(k);
      else x.add(k);
      return x;
    });
  const add = async () => {
    setBusy(true);
    let done = 0;
    for (const r of fresh.filter((x) => sel.has(x.key))) {
      try {
        await createAthlete({ studentName: r.name, sailNo: r.sail, studentGender: r.sex === "K" ? "Kız" : r.sex === "E" ? "Erkek" : "" }, r.key);
        done++;
      } catch (e) {
        if (e?.code === "paket-dolu") {
          setBusy(false);
          setOpen(false);
          onFull?.(e.limit);
          break;
        }
        toast(e?.message || "Eklenemedi");
        break;
      }
    }
    setBusy(false);
    if (done) {
      toast(`${done} sporcu eklendi. Eksik bilgileri sporcunun sayfasından tamamla.`);
      setSel(new Set());
      setOpen(false);
      setN((x) => x + 1);
      onAdded?.();
    }
  };
  return (
    <>
      <button type="button" className="btn btn-secondary mt-2 h-10 w-full text-[0.9375rem]" onClick={() => setOpen(true)} data-press>
        Lisanslı sporcular · {fresh.length}
      </button>
      <Sheet open={open} onClose={() => !busy && setOpen(false)} title="Lisanslı sporcular">
        <div className="grid gap-3 pb-2">
          <ul className="divide-y divide-line">
            {fresh.map((r) => (
              <li key={r.key}>
                <button type="button" aria-pressed={sel.has(r.key)} onClick={() => flip(r.key)} className="flex w-full items-center gap-3 py-2.5 text-left" data-press>
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full ring-2 text-[0.8rem] ${sel.has(r.key) ? "bg-acc text-white ring-acc" : "ring-line"}`}>{sel.has(r.key) ? "✓" : ""}</span>
                  <span className="min-w-0 flex-1 truncate text-[0.9375rem]">{r.name}</span>
                  <span className="shrink-0 text-[0.8125rem] text-mut tabular-nums">{[r.sail, r.cls].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setSel(new Set(fresh.map((r) => r.key)))} data-press>
              {tr("Tümü")}
            </button>
            <button type="button" className="btn btn-primary flex-1" disabled={!sel.size || busy} onClick={add} data-press>
              {busy ? tr("Ekleniyor…") : sel.size ? tr("{n} sporcu ekle", { n: sel.size }) : tr("Sporcu seç")}
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

// Çalışan hesabı (normal kullanıcı; kendi sporcu listesi yok): kulübün sporcuları yalnız görülür, ad · yelken no · sınıf. Arama var.
export function KulupListe() {
  const [d, setD] = useState(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    let on = true;
    poolList().then(
      (j) => on && setD({ rows: j.rows || [], club: j.club || "" }),
      (e) => on && setD({ rows: [], club: "", err: e?.message || tr("Liste alınamadı") }),
    );
    return () => {
      on = false;
    };
  }, []);
  if (!d) return <p className="px-1 py-6 text-[0.875rem] text-mut">{tr("Lisanslı sporcular yükleniyor…")}</p>;
  if (d.err) return <p className="px-1 py-6 text-[0.875rem] text-rec">{d.err}</p>;
  if (!d.club) return <p className="px-1 py-6 text-[0.875rem] text-mut">{"Kulüp seçilmemiş. Ayarlar'dan kulübünü seç."}</p>;
  const k = q.trim().toLocaleLowerCase("tr");
  const rows = k ? d.rows.filter((r) => r.name.toLocaleLowerCase("tr").includes(k) || String(r.sail).includes(k)) : d.rows;
  return (
    <section>
      <label className="mb-2 flex h-11 items-center gap-2 rounded-xl border border-line px-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Sporcu ara")} className="min-w-0 flex-1 bg-transparent text-[1rem] outline-none" />
      </label>
      <p className="mb-1 px-1 text-[0.75rem] text-mut">Lisanslı sporcular · {d.rows.length}</p>
      {!rows.length && <p className="px-1 py-4 text-[0.875rem] text-mut">{d.rows.length ? "Bulunamadı." : "Henüz sporcu yok."}</p>}
      <div>
        {rows.map((r) => (
          <div key={r.key} className="flex min-h-12 items-center gap-3 border-b border-line px-1 py-2 text-[0.9375rem]">
            <span className="w-14 flex-none tabular-nums text-mut">{r.sail || "—"}</span>
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <span className="text-[0.75rem] text-mut">{r.cls}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/ToastProvider";
import { useData } from "@/features/data/DataProvider";
import { DIRS, RATINGS, TOPICS, attLine, canLog, cleanLog, logLine } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { Missing } from "@/features/training/LogDetails";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { presentNames, syncAttendance } from "@/features/training/logAi";
import { t as tr } from "@/lib/i18n";

// Antrenman planının ekranında: "Antrenman günlüğü" (rüzgâr, yön, çalışılan konular, süre, nasıl geçti, not).
// Plan kaydının log alanına yazılır; kişilere bildirim gitmez. Ay özeti Sporcular › Antrenman günlüğü.
// Sesle/yazıyla doldurmak için ayrı kutu yok: ana asistan (alttaki kubbe) bu plana yazar ("günlüğe yaz: …").
// Katılanlar yoklamayla eşleşir (sporcu yetkisi olanda): form açılınca o günün yoklamasında gelenler gelir,
// kaydedince yazılan katılanlar yoklamada "geldi" olur.
// Ayrıntılar (katılanlar, deniz, sonraki antrenman, diğer) de buradan düzenlenir; boş temel alanlar "Eksik" görünür.
// Antrenman sayfasında pencere içinde açık başlar (startOpen); kaydedince ya da vazgeçince onDone.
const asText = (v) => (Array.isArray(v) ? v.join(", ") : v || "");
export function TrainingLog({ rec, by, startOpen = false, onDone }) {
  const { updateRecord, members } = useData();
  const { profile } = useAuth();
  const racer = canSeeAthletes(profile?.email);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(() => ({ wind: "", dir: "", topics: [], min: rec.durationMin || "", rating: null, note: "", ...(rec.log || {}) }));
  useEffect(() => {
    if (startOpen) openForm();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!canLog(rec, todayStr())) return null;
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (t) => set("topics", f.topics.includes(t) ? f.topics.filter((x) => x !== t) : [...f.topics, t]);


  async function openForm() {
    setOpen(true);
    if (!racer || (Array.isArray(f.athletes) ? f.athletes.length : f.athletes)) return;
    const names = await presentNames(rec.date);
    if (names.length) setF((p) => (p.athletes?.length ? p : { ...p, athletes: names }));
  }

  async function save() {
    let log = cleanLog(f);
    let said = "";
    if (log && racer) {
      const j = await syncAttendance(log, rec.date, { orgId: profile?.orgId || profile?.uid, members });
      log = j.log;
      said = attLine({ marked: j.marked, unknown: j.unknown });
    }
    await updateRecord("plan", rec.id, { log }, by);
    setOpen(false);
    onDone?.();
    toast(log ? `${tr("Günlük kaydedildi")}${said ? `. ${said}` : ""}` : "Günlük silindi");
  }

  if (!open) {
    return (
      <button type="button" onClick={openForm} className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left shadow-[0_1px_3px_rgba(38,40,44,.05)] active:scale-[.99]">
        <Icon name="book" className={`size-5 shrink-0 ${rec.log ? "text-acc" : "text-mut"}`} />
        <span className="min-w-0 flex-1">
          <b className="block text-[0.9375rem] font-medium">{tr("Antrenman günlüğü")}</b>
          <small className="block truncate text-[0.8125rem] text-mut">{rec.log ? logLine(rec.log) || "Not yazıldı" : "Rüzgâr, çalışılan konular, not"}</small>
          {rec.log && <Missing log={rec.log} />}
        </span>
        <Icon name="chev" className="size-4 text-mut" />
      </button>
    );
  }

  const chip = (on) => `rounded-full px-3 py-1.5 text-[0.8125rem] font-medium active:scale-95 ${on ? "bg-acc text-white" : "bg-bg"}`;
  return (
    <div className={startOpen ? "pb-2" : "mt-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_rgba(38,40,44,.05)]"}>
      {!startOpen && (
        <div className="flex items-center justify-between">
          <p className="text-[0.9375rem] font-semibold">{tr("Antrenman günlüğü")}</p>
          <Link href="/training" className="text-[0.8125rem] font-semibold text-acc">{tr("Tümü")}</Link>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl bg-bg px-3">
          <Icon name="wind" className="size-4 text-mut" />
          <input inputMode="numeric" value={f.wind ?? ""} onChange={(e) => set("wind", e.target.value)} placeholder={tr("Rüzgâr")} className="h-10 w-full bg-transparent text-[0.9375rem] outline-none" />
          <span className="text-[0.8125rem] text-mut">{tr("kn")}</span>
        </label>
        <label className="flex flex-1 items-center gap-2 rounded-xl bg-bg px-3">
          <Icon name="clock" className="size-4 text-mut" />
          <input inputMode="numeric" value={f.min ?? ""} onChange={(e) => set("min", e.target.value)} placeholder={tr("Süre")} className="h-10 w-full bg-transparent text-[0.9375rem] outline-none" />
          <span className="text-[0.8125rem] text-mut">{tr("dk")}</span>
        </label>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {DIRS.map((d) => (
          <button key={d} type="button" onClick={() => set("dir", f.dir === d ? "" : d)} className={chip(f.dir === d)}>{tr(d)}</button>
        ))}
      </div>
      <p className="mt-3 text-[0.8125rem] font-semibold text-mut">{tr("Çalışılanlar")}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {[...TOPICS, ...f.topics.filter((t) => !TOPICS.includes(t))].map((t) => (
          <button key={t} type="button" onClick={() => toggle(t)} className={chip(f.topics.includes(t))}>{tr(t)}</button>
        ))}
      </div>
      <div className="mt-3 flex gap-1.5">
        {RATINGS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => set("rating", f.rating === k ? null : k)} className={`flex-1 ${chip(f.rating === k)}`}>{tr(l)}</button>
        ))}
      </div>
      <p className="mt-3 text-[0.8125rem] font-semibold text-mut">{tr("Ayrıntılar")}</p>
      <div className="mt-1.5 space-y-1.5">
        {[
          ["athletes", "Katılanlar (virgülle)"],
          ["boats", "Sınıf (Optimist, ILCA…)"],
          ["sea", "Deniz (düz, dalgalı…)"],
          ["place", "Yer"],
          ["next", "Sonraki antrenmanda"],
        ].map(([k, ph]) => (
          <input key={k} value={asText(f[k])} onChange={(e) => set(k, e.target.value)} placeholder={tr(ph)} className="h-10 w-full rounded-xl bg-bg px-3 text-[0.9375rem] outline-none" />
        ))}
        {(f.details || []).map((d, i) => (
          <div key={`${d.k}-${i}`} className="flex items-center gap-2 rounded-xl bg-bg px-3 py-2 text-[0.875rem]">
            <span className="min-w-0 flex-1"><b className="font-medium">{d.k}:</b> {d.v}</span>
            <button type="button" aria-label={tr("Sil")} onClick={() => set("details", f.details.filter((_, j) => j !== i))} className="text-mut active:scale-95">
              <Icon name="x" className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <textarea value={f.note} onChange={(e) => set("note", e.target.value)} rows={3} placeholder={tr("Not: kim ne yaptı, sonraki antrenmanda ne çalışılacak…")} className="mt-3 w-full resize-none rounded-xl bg-bg px-3 py-2.5 text-[0.9375rem] leading-snug outline-none" />
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={save} data-press className="btn btn-primary flex-1">{tr("Kaydet")}</button>
        <button type="button" onClick={() => (setOpen(false), onDone?.())} aria-label={tr("Vazgeç")} data-press className="btn btn-icon text-mut">
          <Icon name="x" className="size-5" />
        </button>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { low, Row, input } from "./raceEditorOrtak";
import { isActive } from "./data";
import { initials, placeText } from "./RaceList";
import { t as tr } from "@/lib/i18n";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { Label, card } from "@/components/ui/Page";
import { useToast } from "@/components/ui/ToastProvider";
import { DOC_TEXT } from "./EditAthlete";
import { EXPIRY } from "@/lib/expiry";
import { ourPlaces, girlPlaces } from "@/lib/raceDay";
import { rangeText } from "./raceDocs";
import { tl } from "./budget";
import { ResultsAdd } from "./ResultCards";
import Link from "next/link";

// Sporcu seçimi (aktif sporcular; arama)
// Kafile (Seyhun 2026-12-07 "ona tıklanınca ekleme çıkarma yapıldığı anlaşılmıyor"; örnek MA1rzRVH3aVuvk5vT7w1fz): üstte Kafilede (yanında Çıkar),
// altında Diğer sporcular (yanında Ekle). Sıra pencere açılınca bir kez kurulur: dokununca satır yer değiştirmez, düğme Ekle/Çıkar olur.
export function Pick({ open, athletes, value, onClose, onChange, cls = {} }) {
  const [q, setQ] = useState("");
  const sel = new Set(value);
  const term = low(q).trim();
  const [ust, setUst] = useState(() => new Set(value));
  const [acik, setAcik] = useState(open);
  if (open !== acik) {
    setAcik(open);
    if (open) setUst(new Set(value));
  }
  const list = athletes.filter((a) => (isActive(a) || sel.has(a.id)) && (!term || low(a.studentName).includes(term)));
  const toggle = (id) => onChange(sel.has(id) ? value.filter((x) => x !== id) : [...value, id]);
  const row = (a) => (
    <li key={a.id} className="flex items-center gap-3 py-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-acc/10 text-[0.6875rem] font-semibold text-acc">{initials(a.studentName)}</span>
      <span className="min-w-0 flex-1 break-words text-[0.9375rem]">
        {a.studentName}
        {cls[a.currentClassId] && <small className="block text-[0.8125rem] text-mut">{cls[a.currentClassId]}</small>}
      </span>
      <button type="button" onClick={() => toggle(a.id)} aria-pressed={sel.has(a.id)} data-press className={sel.has(a.id) ? "rsk-rem" : "rsk-add"}>
        {tr(sel.has(a.id) ? "Çıkar" : "Ekle")}
      </button>
    </li>
  );
  const inTeam = list.filter((a) => ust.has(a.id));
  const rest = list.filter((a) => !ust.has(a.id));
  return (
    <Sheet open={open} onClose={onClose} title={`${tr("Kafile")} · ${tr("{n} sporcu", { n: value.length })}`}>
      <label className="flex h-11 items-center gap-2 rounded-xl bg-bg px-3">
        <Icon name="search" className="size-[1.125rem] shrink-0 text-mut" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Sporcu ara")} inputMode="search" className="min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-mut" />
      </label>
      {inTeam.length > 0 && (
        <>
          <Label>{tr("Kafilede")}</Label>
          <ul className="divide-y divide-line">{inTeam.map(row)}</ul>
        </>
      )}
      {rest.length > 0 && (
        <>
          <Label>{inTeam.length ? "Diğer sporcular" : "Sporcular"}</Label>
          <ul className="divide-y divide-line">{rest.map(row)}</ul>
        </>
      )}
      <button type="button" onClick={onClose} className="sticky bottom-0 mt-3 h-12 w-full rounded-xl bg-acc text-[0.9375rem] font-semibold text-white">
        {tr("Tamam")}
      </button>
    </Sheet>
  );
}

// Belgede gereken bilgileri sporcu kartına yazar (bir kez girilir, sonraki yarışlarda hazır gelir)
const BASIC = [
  ["studentTc", "T.C. kimlik no", "numeric"],
  ["parentName", "Veli ad soyad"],
  ["parentPhone", "Veli telefonu", "tel"],
];

export function DocFields({ a, onSave, onClose, onSaved }) {
  const toast = useToast();
  const fields = [...BASIC.slice(0, 1), ...DOC_TEXT, ...BASIC.slice(1)];
  const startDate = a.studentBirthDate ? a.studentBirthDate.slice(0, 10) : "";
  const [f, setF] = useState(() => ({ ...Object.fromEntries([...fields, ...EXPIRY].map(([k]) => [k, a[k] || ""])), studentGender: a.studentGender || "", studentBirthDate: startDate }));
  const [busy, setBusy] = useState(false);
  const patch = Object.fromEntries(
    Object.keys(f)
      .filter((k) => (k === "studentBirthDate" ? f[k] !== startDate : f[k].trim() !== (a[k] || "")))
      .map((k) => [k, f[k].trim()]),
  );
  const save = async () => {
    for (const k of ["studentTc", "parentTc"]) if (f[k] && !/^\d{11}$/.test(f[k].trim())) return toast("T.C. kimlik no 11 haneli olmalı");
    if (!Object.keys(patch).length) return onClose();
    setBusy(true);
    try {
      await onSave(a, patch);
      toast("Kaydedildi");
      onSaved();
    } catch (e) {
      toast(e?.message || "Kaydedilemedi");
      setBusy(false);
    }
  };
  return (
    <div className="pb-2">
      {!a.studentSchool && a.studentSchoolAndClass && <p className="mb-2 text-[0.75rem] text-mut">Okul adı boşsa belgeye “{a.studentSchoolAndClass}” yazılır.</p>}
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-bg">
        {fields.map(([k, label, mode]) => (
          <Row key={k} label={label} className={f[k] ? "" : "bg-amber-500/5"}>
            <input
              value={f[k]}
              onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))}
              inputMode={mode}
              maxLength={k === "studentTc" || k === "parentTc" ? 11 : 200}
              className={input}
            />
          </Row>
        ))}
        <Row label="Cinsiyet" className={f.studentGender ? "" : "bg-amber-500/5"}>
          <select value={f.studentGender} onChange={(e) => setF((p) => ({ ...p, studentGender: e.target.value }))} className={input}>
            <option value="">—</option>
            <option value="Erkek">{tr("Erkek")}</option>
            <option value="Kız">{tr("Kız")}</option>
          </select>
        </Row>
        <Row label="Doğum tarihi" className={f.studentBirthDate ? "" : "bg-amber-500/5"}>
          <input type="date" value={f.studentBirthDate} onChange={(e) => setF((p) => ({ ...p, studentBirthDate: e.target.value }))} className={input} />
        </Row>
        {EXPIRY.map(([k, label]) => (
          <Row key={k} label={tr("{n} bitişi", { n: tr(label) })}>
            <input type="date" value={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} className={input} />
          </Row>
        ))}
      </div>
      <div className="sticky bottom-0 -mx-5 mt-4 grid grid-cols-2 gap-2 bg-card px-5 pt-2">
        <button type="button" onClick={onClose} data-press className="btn btn-secondary">
          {tr("Vazgeç")}
        </button>
        <button type="button" onClick={save} disabled={busy} data-press className="btn btn-primary">
          {tr(busy ? "Kaydediliyor…" : Object.keys(patch).length ? "Kaydet" : "Kapat")}
        </button>
      </div>
    </div>
  );
}

// Biten yarışın özeti (Seyhun: "tamamlanan yarışta hazırlıkları göstermeye gerek yok; kaç gün sürdü, kimler katıldı,
// sonuçları, bütçe durumu"; yapılmadan kalan işler bilgi olarak, istenirse yine yapıldı işaretlenir)
export function RaceDone({ r, chosen, money, steps, doneCount, onTab, onMark, resHref, track = false, onResultsFile = null }) {
  const from = r.startDate, to = r.endDate || r.startDate;
  const days = from ? Math.round((new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 864e5) + 1 : 0;
  const placed = ourPlaces(r.results, chosen);
  // Bizim kızların kızlardaki sırası da (Seyhun 2026-12-04): "Deniz 4. · Ece 7. · Kızlarda Ece 2."
  const girls = girlPlaces(placed);
  const paid = chosen.filter((a) => r.budget?.paid?.[a.id]).length;
  const stats = [
    [days ? tr("{n} gün", { n: days }) : "–", from ? rangeText(from, to) : tr("Tarih yok")],
    [String(chosen.length), "sporcu katıldı"],
    [money.lines.length ? tl(money.total) : "–", "bütçe"],
  ];
  return (
    <>
      <Label>{tr("YARIŞ BİTTİ")}</Label>
      <div className={`${card} grid grid-cols-3 divide-x divide-line`}>
        {stats.map(([big, small]) => (
          <div key={small} className="min-w-0 px-2 py-3 text-center">
            <b className="block break-words text-[1.0625rem] font-semibold tabular-nums">{big}</b>
            <span className="block break-words text-[0.75rem] text-mut">{tr(small)}</span>
          </div>
        ))}
      </div>

      {/* Sonuçların yeri yarışın sonuç sayfası /sonuclar (2026-11-01): burada bizimkilerin sırası tek satır; sitesi bağlı yarışta sonuçlar
          Takip'te, burada tekrar yazılmaz (Seyhun 2026-11-08 "iki defa sonuçları gösteriyoruz") */}
      {!track && (
        <Label
          right={
            <span className="flex items-center gap-2">
              {r.results?.fleet ? tr("{n} tekne", { n: r.results.fleet }) : ""}
              <ResultsAdd onFile={onResultsFile} />
            </span>
          }
        >
          {tr("SONUÇLAR")}
        </Label>
      )}
      {track ? null : resHref ? (
        <Link href={resHref} className={`${card} flex min-h-[2.875rem] items-center gap-3 px-4 py-2.5 active:bg-bg`}>
          <span className={`min-w-0 flex-1 break-words text-[0.9375rem] ${placed.length ? "font-medium" : "text-mut"}`}>{placed.length ? [...placed.map((x) => `${x.name.split(" ")[0]} ${x.place}.`), ...girls.map((x) => `${tr("Kızlarda")} ${x.name.split(" ")[0]} ${x.place}.`)].join(" · ") : tr(chosen.length ? "Sonuç yok" : "Sporcu eklenmemiş")}</span>
          <span className="shrink-0 text-[0.875rem] font-semibold text-acc">{tr(placed.length ? "Tümü" : "PDF yükle")}</span>
          <Icon name="chev" className="size-4 shrink-0 text-mut/60" />
        </Link>
      ) : (
        <p className={`${card} px-4 py-3 text-[0.875rem] text-mut`}>{tr("Sonuç yok")}</p>
      )}

      <Label>{tr("BÜTÇE")}</Label>
      <button type="button" onClick={() => onTab("budget")} className={`${card} block w-full divide-y divide-line overflow-hidden text-left`}>
        {money.lines.length ? (
          [
            ["Toplam", tl(money.total)],
            chosen.length > 0 && [money.varies ? "Ortak pay" : "Sporcu başı", tl(money.perAthlete)],
            chosen.length > 0 && ["Ödeyen", tr("{a} / {b} sporcu", { a: paid, b: chosen.length }), paid < chosen.length],
          ]
            .filter(Boolean)
            .map(([k, v, warn]) => (
              <span key={k} className="flex items-center justify-between px-4 py-2.5 text-[0.9375rem]">
                <span className="text-mut">{tr(k)}</span>
                <b className={`font-semibold tabular-nums ${warn ? "text-amber-700" : ""}`}>{v}</b>
              </span>
            ))
        ) : (
          <span className="block px-4 py-3 text-[0.875rem] text-mut">{tr("Bütçe çıkarılmamış.")}</span>
        )}
      </button>

      {steps.length > 0 && (
        <>
          <Label right={doneCount ? tr("{n} yapıldı", { n: doneCount }) : ""}>{tr("YAPILMADAN KALANLAR")}</Label>
          <ul className={`${card} divide-y divide-line overflow-hidden`}>
            {steps.map((s) => (
              <li key={s.key} className="flex items-center gap-1 pl-1 pr-4">
                <button type="button" onClick={() => onMark(s)} aria-label={`${tr(s.label)}: ${tr("yapıldı")}`} data-press className="btn btn-icon shrink-0">
                  <span className="size-[1.375rem] rounded-full border-2 border-line" />
                </button>
                <span className="min-w-0 flex-1 py-3 text-[0.9375rem] leading-snug text-mut">{s.label}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 px-1 text-[0.75rem] text-mut">{tr("Yarış bitti, bunlar bilgi için duruyor. Yaptıysan daireye dokun.")}</p>
        </>
      )}
    </>
  );
}

// Yeni yarış: başka kulübün (ya da ana hesabın) eklediği yarışlardan seç; talimat, tarih ve yer hazır gelir (lib/sharedRace.js)
export function SharedPick({ list, onPick }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 5);
  return (
    <>
      <h2 className="mt-6 px-1 text-[1.375rem] font-semibold leading-tight">{tr("Ortak yarışlardan seç")}</h2>
      <ul className={`${card} mt-3 divide-y divide-line overflow-hidden`}>
        {shown.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s)} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <span className="min-w-0 flex-1">
                <b className="block break-words text-[0.9375rem] font-semibold">{s.name}</b>
                <span className="block break-words text-[0.8125rem] text-mut">{[placeText(s), rangeText(s.startDate, s.endDate), s.noticeFile && "Talimat var"].filter(Boolean).join(" · ")}</span>
              </span>
              <Icon name="chev" className="size-4 shrink-0 text-mut/60" />
            </button>
          </li>
        ))}
      </ul>
      {list.length > 5 && !all && (
        <button type="button" onClick={() => setAll(true)} data-press className="btn btn-text btn-sm mt-1 w-full text-acc">
          Tümü ({list.length})
        </button>
      )}
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BackButton } from "@/components/ui/BackButton";
import { useToast } from "@/components/ui/ToastProvider";
import { useData } from "@/features/data/DataProvider";
import { mirrorChanges } from "@/features/athletes/mirror";
import { AbsentNotice } from "@/features/athletes/AbsentNotice";
import { byId, isActive, loadAthletes, message, saveAttendance, useDikili } from "@/features/athletes/data";
import { missing, useNameIndex } from "@/features/athletes/names";
import { RollRows, RollView, ST, shift } from "@/features/athletes/RollView";
import { setAttDay } from "@/features/athletes/assistAttendance";
import { NamesSheet } from "@/features/athletes/NamesSheet";
import { todayStr } from "@/lib/utils/format";
import { Loading } from "@/components/ui/Loader";
import { Sheet } from "@/components/ui/Sheet";
import { locale, t as tr } from "@/lib/i18n";

// Yoklama: gün seç, dokunarak işaretle ya da ana asistana söyle ("Ali, Zeynep geldi, Emre izinli, kalanlar gelmedi").
// Asistan bu ekranda yoklamayı ekrandaki güne yazar (setAttDay); kaydedince "sa-att-saved" ile ekran güncellenir.
// Her işaret kulüp projesine anında yazılır (kulüp uygulamasıyla aynı alan: attendance_YYYY."MM-DD").
// Sayfa (Seyhun 2026-10-22 "sade yoklama"): baştan sona lacivert; üstte geri, başlık, ⋯; son 7 gün kutuları (ana sayfadaki gibi),
// tek ince özet çizgisi, sporcular. Hepsi geldi, Kalanlar yok, sınıflar, ay raporu ve ses adları ⋯ penceresinde.
// inSheet: antrenman sayfasındaki pencerede (başlık ve ses adları yok, gün dışarıdan); onSaved(gün, değişiklikler)
export function RollPanel({ inSheet = false, day = "", onSaved }) {
  const toast = useToast();
  const { data, err, reload } = useDikili("list", loadAthletes);
  const today = todayStr();
  const gun = useSearchParams().get("gun"); // bildirimden: o günün yoklaması (?gun=YYYY-MM-DD)
  const [date, setDate] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(day || gun || "") && (day || gun) <= today ? day || gun : today));
  const [cls, setCls] = useState("");
  const [local, setLocal] = useState({}); // "tarih|id" -> durum | null (bu oturumda yapılan işaretler)
  const { members, myUid } = useData(); // uygulamada hesabı olan sporcuların yoklama kopyası için
  const { idx, save } = useNameIndex();
  const [names, setNames] = useState(false); // ses adları penceresi
  const [menu, setMenu] = useState(false); // ⋯ penceresi: toplu işaret, sınıf, ay raporu, ses adları

  const classes = byId(data?.classes);
  const active = (data?.athletes || []).filter(isActive);
  const usedClasses = (data?.classes || []).filter((c) => active.some((a) => a.currentClassId === c.id));
  const list = active.filter((a) => !cls || a.currentClassId === cls).sort((a, b) => a.studentName.localeCompare(b.studentName, "tr"));
  const lack = missing(idx, active);
  const stateOf = (a, d = date) => {
    const k = `${d}|${a.id}`;
    return k in local ? local[k] : a.att?.[d.slice(0, 4)]?.[d.slice(5)] || null;
  };

  // changes: { id: durum | null }
  async function apply(d, changes, note) {
    const keys = Object.keys(changes);
    if (!keys.length) return;
    const prev = local;
    setLocal((l) => ({ ...l, ...Object.fromEntries(keys.map((id) => [`${d}|${id}`, changes[id]])) }));
    try {
      await saveAttendance(d, changes);
      mirrorChanges(myUid, members, d, changes); // sporcu kendi yoklamasını uygulamada görsün
      onSaved?.(d, changes);
      if (note) toast(note);
    } catch (e) {
      setLocal(prev);
      toast(message(e));
    }
  }
  const tap = (a, s) => apply(date, { [a.id]: stateOf(a) === s ? null : s });
  const unmarked = list.filter((a) => !stateOf(a));
  const bulk = (s) => {
    const target = s === "present" ? list : unmarked;
    apply(date, Object.fromEntries(target.map((a) => [a.id, s])), `${tr("{n} sporcu", { n: target.length })}: ${tr(ST[s].label).toLocaleLowerCase(locale())}`);
  };

  // Ana asistan gün söylenmezse ekrandaki güne, sınıf seçiliyse yalnız o sınıfa yazar
  useEffect(() => {
    setAttDay(date, cls);
    return () => setAttDay("");
  }, [date, cls]);
  // Ana asistan yoklamayı kaydedince (ya da geri alınca) ekran o güne geçer ve işaretler görünür
  useEffect(() => {
    const on = (e) => {
      const { date: d, changes } = e.detail || {};
      if (!d || !changes) return;
      setLocal((l) => ({ ...l, ...Object.fromEntries(Object.keys(changes).map((id) => [`${d}|${id}`, changes[id]])) }));
      setDate(d);
    };
    window.addEventListener("sa-att-saved", on);
    return () => window.removeEventListener("sa-att-saved", on);
  }, []);

  if (!inSheet) {
    const n = (k) => list.filter((a) => stateOf(a) === k).length;
    const ok = data && !err;
    const done = list.length - unmarked.length;
    const pct = (k) => `${list.length ? (n(k) / list.length) * 100 : 0}%`;
    // Son 7 gün (bugün sağda); bildirimden daha eski bir gün açıldıysa şerit o günü de gösterir
    const last = date < shift(today, -6) ? shift(date, 3) : today;
    const days = Array.from({ length: 7 }, (_, i) => shift(last, i - 6));
    const marked = (d) => active.some((a) => stateOf(a, d));
    const pill0 = "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[0.8125rem] font-semibold";
    const glass = "bg-fill data-[pressed]:translate-y-px";
    const close = (f) => () => {
      setMenu(false);
      f();
    };
    return (
      <main className="sahne-pg yk-kg dz dzp mx-auto max-w-[30rem] px-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
        <section className="-mx-5 px-5 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={tr("Yoklama")}>
          <header className="flex items-center gap-2.5">
            <BackButton href="/" />
            <h1 className="min-w-0 flex-1 truncate text-center text-[1.0625rem] font-medium">{tr("Yoklama")}</h1>
            {ok && (
              <button type="button" onClick={() => setMenu(true)} data-press aria-label={tr("Yoklama seçenekleri")} className="btn btn-round relative size-10">
                <Icon name="more" className="size-5" />
                {lack.length > 0 && <span className="absolute -right-1 -top-1 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-rec px-1 text-[0.625rem] font-semibold text-white">{lack.length}</span>}
              </button>
            )}
          </header>

          {ok && (
            <nav aria-label={tr("Günler")} className="mt-4 grid grid-cols-7 gap-1">
              {days.map((d) => {
                const dt = new Date(`${d}T12:00:00`);
                const on = d === date;
                return (
                  <button key={d} type="button" data-press disabled={d > today} aria-pressed={on} onClick={() => setDate(d)} className={`flex flex-col items-center gap-1 rounded-[0.875rem] py-2 disabled:opacity-35 ${on ? "bg-fg text-bg" : ""}`}>
                    <small className={`text-[0.75rem] capitalize ${on ? "opacity-75" : "text-mut"}`}>{d === today ? tr("Bugün") : dt.toLocaleDateString(locale(), { weekday: "short" }).replace(".", "")}</small>
                    <b className="text-[1.375rem] font-light leading-none tracking-[-.02em] tabular-nums">{dt.getDate()}</b>
                    <span className={`size-1.5 rounded-full ${marked(d) ? (on ? "bg-[#9fd3c3]" : "bg-ok") : ""}`} />
                  </button>
                );
              })}
            </nav>
          )}
        </section>

        {err ? (
          <button onClick={reload} className="w-full rounded-[1.25rem] border border-line bg-card px-4 py-4 text-left text-[0.875rem]">
            <b className="block font-semibold text-rec">{err.text}</b>
            <span className="text-mut">{tr("Tekrar denemek için dokun")}</span>
          </button>
        ) : !data ? (
          <Loading label="Sporcular yükleniyor" />
        ) : (
          <>
            <div className="mb-2.5 flex items-center gap-2.5 px-0.5 text-[0.875rem] text-mut">
              <span className="shrink-0">
                <b className="font-medium tabular-nums text-fg">{done}</b> / {list.length} işaretli{cls && ` · ${classes[cls] || ""}`}
              </span>
              <span className="flex h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
                <span className="h-full bg-ok" style={{ width: pct("present") }} />
                <span className="h-full bg-rec" style={{ width: pct("absent") }} />
                <span className="h-full bg-amber-500" style={{ width: pct("excused") }} />
              </span>
            </div>
            <RollRows plain list={list} classes={classes} cls={cls} stateOf={stateOf} onTap={tap} />
            <AbsentNotice key={date} absent={list.filter((a) => stateOf(a) === "absent")} date={date} today={today} members={members} />
          </>
        )}

        <Sheet open={menu} onClose={() => setMenu(false)} title="Yoklama">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={close(() => bulk("present"))} disabled={!list.length} data-press className={`${glass} h-11 rounded-xl text-[0.9375rem] font-semibold disabled:opacity-40`}>
              {tr("Hepsi geldi")}
            </button>
            <button type="button" onClick={close(() => bulk("absent"))} disabled={!unmarked.length} data-press className={`${glass} h-11 rounded-xl text-[0.9375rem] font-semibold disabled:opacity-40`}>
              {tr("Kalanlar yok")}
            </button>
          </div>
          {usedClasses.length > 1 && (
            <>
              <p className="mb-2 mt-4 px-0.5 text-[0.75rem] font-semibold uppercase tracking-wide text-mut">{tr("Sınıf")}</p>
              <div className="flex flex-wrap gap-2">
                {[{ id: "", name: tr("Tümü") }, ...usedClasses].map((c) => (
                  <button key={c.id || "all"} type="button" onClick={close(() => setCls(c.id))} aria-pressed={cls === c.id} data-press className={`${pill0} ${cls === c.id ? "border-fg bg-fg text-bg" : "border-line"}`}>
                    {c.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-[1.25rem] border border-line bg-card">
            <li>
              <Link href="/athletes/attendance/report" data-press className="flex items-center gap-2 px-4 py-3.5 text-[0.9375rem] font-semibold">
                <span className="flex-1">{tr("Ay raporu")}</span>
                <Icon name="chev" className="size-4 text-mut" />
              </Link>
            </li>
            <li>
              <button type="button" onClick={close(() => setNames(true))} data-press className="flex w-full items-center gap-2 px-4 py-3.5 text-left text-[0.9375rem] font-semibold">
                <span className="flex-1">{tr("Ses adları")}</span>
                {lack.length > 0 && <span className="rounded-full bg-rec px-2 py-0.5 text-[0.75rem] font-semibold text-white">{tr("{n} eksik", { n: lack.length })}</span>}
                <Icon name="chev" className="size-4 text-mut" />
              </button>
            </li>
          </ul>
        </Sheet>

        <NamesSheet open={names} onClose={() => setNames(false)} idx={idx} save={save} athletes={active} classes={classes} />
      </main>
    );
  }

  return (
    <main className="pb-2">
      {err ? (
        <button onClick={reload} className="mt-4 w-full rounded-2xl bg-card px-4 py-4 text-left text-[0.875rem]">
          <b className="block font-semibold text-rec">{err.text}</b>
          <span className="text-mut">{tr("Tekrar denemek için dokun")}</span>
        </button>
      ) : !data ? (
        <Loading label="Sporcular yükleniyor" />
      ) : (
        <RollView
          date={date}
          today={today}
          onDate={setDate}
          list={list}
          classes={classes}
          usedClasses={usedClasses}
          cls={cls}
          onCls={setCls}
          stateOf={stateOf}
          onTap={tap}
          onBulk={bulk}
          after={<AbsentNotice key={date} absent={list.filter((a) => stateOf(a) === "absent")} date={date} today={today} members={members} />}
        />
      )}
    </main>
  );
}

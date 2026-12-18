"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { BackButton } from "@/components/ui/BackButton";
import { ListHead, Row, RowList } from "@/components/ui/Row";
import { Empty } from "@/components/ui/Page";
import { useNow } from "@/hooks/useNow";
import { Screen } from "@/components/ui/Screen";
import { Sheet } from "@/components/ui/Sheet";
import { useDock } from "@/features/home/TabBar";
import { useToast } from "@/components/ui/ToastProvider";
import { useData } from "@/features/data/DataProvider";
import { SCHEDULE_KEY, askSchedule, takeSchedule } from "@/features/schedule/assistSchedule";
import { weekdayOf } from "@/lib/agenda";
import { compressImage } from "@/lib/image";
import { cap, todayStr } from "@/lib/utils/format";
import { Loader } from "@/components/ui/Loader";
import { t as tr, locale } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

const DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const SHORT = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const field = "h-12 w-full rounded-xl bg-bg px-3.5 text-base text-fg outline-none focus:bg-card focus:ring-1 focus:ring-acc";
const byTime = (a, b) => (a.start || "").localeCompare(b.start || "");
const span = (l) => (l.end ? `${l.start}–${l.end}` : l.start);

// Ders programı: haftalık tekrarlanan dersler. Ekleme: tek tek, fotoğrafla ya da ana asistana söyleyerek ("salı 13:00 fizik B-204");
// yapay zeka önizler, sen kaydedersin. Sayfanın kendi dinleyicisi yok: söylenen ana asistana gider (AssistantSheet `runSchedule`).
// Yeni tasarım (2026-11-03): lacivert üstte ad, ⋯ (Fotoğraftan, Tüm programı sil), "+ Ders", bugünün şu anki/sıradaki dersi büyük ve Pzt–Paz gün düğmeleri;
// altta seçili günün dersleri tek liste.
export default function SchedulePage() {
  useT();
  const { lessons, saveLessons, updateLesson, clearLessons, removeWithUndo, myUid } = useData();
  const toast = useToast();
  const [day, setDay] = useState(() => weekdayOf(todayStr()));
  const [edit, setEdit] = useState(null); // { id? , ...ders } | null
  const [preview, setPreview] = useState(null); // { lessons, message } | null
  const [busy, setBusy] = useState(""); // "photo" | "text" | ""
  const [askClear, setAskClear] = useState(false); // "Tüm programı sil" onayı
  const [more, setMore] = useState(false); // ⋯ penceresi
  const fileRef = useRef(null);
  const now = useNow();
  const mine = lessons.filter((l) => l.createdByUid === myUid);

  async function run(payload, kind) {
    setBusy(kind);
    try {
      const r = await askSchedule({ ...payload, current: mine.map(({ title, day: d, start, end, place, teacher }) => ({ title, day: d, start, end, place, teacher })) });
      if (!r.lessons.length) toast(r.message || tr("Ders bulamadım"));
      else setPreview(r);
    } catch (e) {
      toast(e.message);
    }
    setBusy("");
  }

  // Ana asistanın hazırladığı program: önizleme açılır (sayfa kapalıyken hazırlandıysa açılınca)
  useEffect(() => {
    const show = (r) => r?.lessons?.length && setPreview(r);
    show(takeSchedule());
    const on = (e) => {
      takeSchedule();
      show(e.detail);
    };
    window.addEventListener(SCHEDULE_KEY, on);
    return () => window.removeEventListener(SCHEDULE_KEY, on);
  }, []);

  async function onPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const img = await compressImage(file, 1800, 0.8); // tablo yazıları okunabilsin
      run({ image: img.base64, mimeType: img.mimeType }, "photo");
    } catch (err) {
      toast(err.message || tr("Fotoğraf açılamadı"));
    }
  }

  function pickPhoto() {
    fileRef.current?.click();
  }
  const newLesson = () => setEdit({ title: "", day, start: "09:00", end: "09:45", place: "", teacher: "" });
  // Ana sayfadaki Ders programı kartının "Elle ekle"si (?yeni=1; Seyhun 2026-11-25): yeni ders penceresi açık gelir
  useEffect(() => {
    if (!/[?&]yeni=1/.test(window.location.search)) return;
    window.history.replaceState(null, "", "/schedule");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEdit({ title: "", day: weekdayOf(todayStr()), start: "09:00", end: "09:45", place: "", teacher: "" });
  }, []);

  const list = lessons.filter((l) => l.day === day).sort(byTime);
  const counts = SHORT.map((_, i) => lessons.filter((l) => l.day === i + 1).length);
  const today = weekdayOf(todayStr());

  const nowHM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const todays = lessons.filter((l) => l.day === today).sort(byTime);
  const cur = todays.find((l) => l.start <= nowHM && (l.end || l.start) > nowHM);
  const nxt = todays.find((l) => l.start > nowHM);
  const live = (l) => day === today && l.start <= nowHM && (l.end || l.start) > nowHM;
  useDock({
    create: [
      ["plus", tr("Ders ekle"), tr("Tek tek gir"), newLesson],
      ["camera", tr("Fotoğraftan"), tr("Programın fotoğrafı"), pickPhoto],
      ...(mine.length ? [["trash", tr("Tüm programı sil"), tr("Bütün dersleri kaldır"), () => setAskClear(true)]] : []),
    ],
  });

  const show = cur || nxt;
  return (
    <main className="sahne-pg dz dzp split mx-auto max-w-[30rem] px-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
      <section className="ck -mx-5 px-5 pb-9 pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={tr("Ders programı")}>
        <header className="flex items-center gap-2.5">
          <BackButton href="/" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="truncate text-[1.375rem] font-bold tracking-[-.02em]">{tr("Ders programı")}</h1>
            <p className="truncate text-[0.8125rem] text-white/65">{lessons.length ? tr("Haftada {n} ders", { n: lessons.length }) : tr("Ders yok")}</p>
          </div>
          <button type="button" onClick={() => setMore(true)} aria-label={tr("Diğer")} data-press className="btn btn-round size-10">
            <Icon name="more" className="size-5" />
          </button>
          <button type="button" onClick={newLesson} data-press className="btn btn-primary btn-sm shrink-0 gap-1">
            <Icon name="plus" className="size-4" />
            {tr("Ders")}
          </button>
        </header>

        {/* Bugün: şu anki ya da sıradaki ders (dokununca açılır) */}
        <div className="mt-5">
          <small className="text-[0.75rem] font-bold tracking-[.06em] text-white/60">{`${tr("BUGÜN")} · ${tr(SHORT[today - 1]).toLocaleUpperCase(locale())}`}</small>
          {show ? (
            <button type="button" onClick={() => setEdit(show)} className="mt-0.5 flex w-full items-center gap-3 text-left active:opacity-80">
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[1.625rem] font-bold leading-tight tracking-[-.02em]">{show.title}</b>
                <small className="block truncate text-[0.875rem] text-white/75">{[span(show), show.place, show.teacher].filter(Boolean).join(" · ")}</small>
              </span>
              <span className="shrink-0 rounded-full bg-white px-2 py-px text-[0.6875rem] font-extrabold text-deep">{cur ? tr("ŞU AN") : tr("SIRADAKİ")}</span>
            </button>
          ) : (
            <b className="mt-0.5 block truncate text-[1.625rem] font-bold leading-tight tracking-[-.02em]">{todays.length ? tr("Dersler bitti") : tr("Ders yok")}</b>
          )}
        </div>

        {/* Pzt–Paz: dokununca o gün; altında o günün ders sayısı */}
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {SHORT.map((s, i) => {
            const on = day === i + 1;
            const isToday = i + 1 === today;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setDay(i + 1)}
                aria-pressed={on}
                aria-label={`${tr(DAYS[i])}: ${tr("{n} ders", { n: counts[i] })}`}
                data-press
                className={`raised flex flex-col items-center gap-0.5 rounded-xl border py-2 ${on ? (isToday ? "act-main" : "ck-sel") : isToday ? "ck-tout" : ""}`}
              >
                <span className="text-[0.75rem] font-semibold">{tr(s)}</span>
                <span className="text-[0.9375rem] font-bold tabular-nums">{counts[i] || "–"}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="split-cols relative -mx-5 -mt-6 space-y-6 rounded-t-[1.75rem] bg-bg px-5 pt-5">
        {busy ? (
          <RowList>
            <div className="flex min-h-[3.5rem] items-center gap-3 py-2.5 text-[0.875rem] font-semibold text-mut">
              <Loader size="sm" />
              {busy === "photo" ? tr("Fotoğraf okunuyor…") : tr("Program hazırlanıyor…")}
            </div>
          </RowList>
        ) : list.length ? (
          <section>
            <ListHead title={`${tr(DAYS[day - 1])}${day === today ? ` · ${tr("Bugün")}` : ""}`} count={list.length} />
            <RowList>
              {list.map((l) => (
                <button key={l.id} type="button" onClick={() => setEdit(l)} data-press="row" className="flex min-h-[3.5rem] w-full items-center gap-3 border-t border-line py-2.5 text-left first:border-t-0">
                  <span className="w-12 shrink-0 whitespace-nowrap">
                    <b className={`block text-[0.9375rem] font-bold tabular-nums ${live(l) ? "text-acc" : ""}`}>{l.start}</b>
                    <small className="block text-[0.75rem] tabular-nums text-mut">{l.end || ""}</small>
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[0.9375rem] font-semibold">{l.title}</b>
                    {(l.place || l.teacher) && <small className="block truncate text-[0.8125rem] text-mut">{[l.place, l.teacher].filter(Boolean).join(" · ")}</small>}
                  </span>
                  {live(l) ? <span className="shrink-0 rounded-full bg-accbg px-2 py-0.5 text-[0.75rem] font-semibold text-acc">{tr("Şu an")}</span> : <Icon name="chev" className="size-4 shrink-0 text-mut" />}
                </button>
              ))}
            </RowList>
          </section>
        ) : lessons.length ? (
          <Empty icon="book" title={tr("{n} ders yok", { n: tr(DAYS[day - 1]) })} />
        ) : (
          /* Hiç ders yok: iki yol (sesle ekleme ana asistanla, sayfada ayrı giriş yok) */
          <section>
            <ListHead title="Program ekle" />
            <RowList>
              <Row onClick={pickPhoto} title="Fotoğraftan" />
              <Row onClick={newLesson} title="Tek tek ekle" />
            </RowList>
          </section>
        )}
      </div>

      {/* ⋯: seyrek işler */}
      <Sheet open={more} onClose={() => setMore(false)} title="Ders programı">
        <RowList>
          <Row onClick={() => (setMore(false), pickPhoto())} title="Fotoğraftan ekle" />
        </RowList>
        {mine.length > 0 && !busy && (
          <button type="button" onClick={() => (setMore(false), setAskClear(true))} data-press className="btn btn-danger mt-3 w-full">
            {tr("Tüm programı sil")}
          </button>
        )}
      </Sheet>

      {edit && (
        <LessonSheet
          lesson={edit}
          onClose={() => setEdit(null)}
          onSave={(l, days) => {
            if (edit.id) updateLesson(edit.id, l);
            else saveLessons(days.map((d) => ({ ...l, day: d })));
            toast(edit.id ? tr("Ders güncellendi") : days.length > 1 ? tr("{n} güne eklendi", { n: days.length }) : tr("Ders eklendi"));
            setEdit(null);
          }}
          onDelete={
            edit.id
              ? () => {
                removeWithUndo("lesson", edit.id);
                setEdit(null);
              }
              : null
          }
        />
      )}

      <Sheet open={askClear} onClose={() => setAskClear(false)} title="Tüm programı sil">
        <p className="text-[0.9375rem] text-mut">Haftalık programındaki {mine.length} dersin hepsi silinecek. Hemen ardından “Geri al” diyebilirsin.</p>
        <div className="flex gap-2.5 pb-2 pt-4">
          <button type="button" onClick={() => setAskClear(false)} data-press className="btn btn-secondary flex-1">
            {tr("Vazgeç")}
          </button>
          <button
            type="button"
            onClick={() => {
              clearLessons();
              setAskClear(false);
            }}
            data-press className="btn btn-danger flex-1"
          >
            {tr("Hepsini sil")}
          </button>
        </div>
      </Sheet>

      <Screen open={!!preview} onClose={() => setPreview(null)} title="Ders programı önizleme">
        {preview && (
          <Preview
            data={preview}
            hasOld={mine.length > 0}
            onClose={() => setPreview(null)}
            onSave={(list, replace) => {
              const n = saveLessons(list, { replace });
              toast(tr("{n} ders kaydedildi", { n: n }));
              setPreview(null);
            }}
          />
        )}
      </Screen>
    </main>
  );
}

// Tek ders: ekle (birden çok gün seçilebilir) ya da düzenle
function LessonSheet({ lesson, onClose, onSave, onDelete }) {
  const [f, setF] = useState(lesson);
  const [days, setDays] = useState([lesson.day]);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const isNew = !lesson.id;
  function save() {
    const title = cap(String(f.title || "").trim());
    if (!title) return;
    if (!f.start) return;
    onSave({ title, start: f.start, end: f.end && f.end > f.start ? f.end : "", place: f.place.trim(), teacher: f.teacher.trim(), ...(isNew ? {} : { day: f.day }) }, isNew ? days : [f.day]);
  }
  return (
    <Sheet open onClose={onClose} title={isNew ? tr("Ders ekle") : tr("Ders")}>
      <div className="space-y-3.5 pb-2">
        <input value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder={tr("Ders adı, ör. Matematik")} autoCapitalize="words" className={field} autoFocus={isNew} />
        <div>
          <label className="mb-1.5 block text-[0.8125rem] font-medium text-mut">{isNew ? tr("Günler (birden çok seçebilirsin)") : tr("Gün")}</label>
          <div className="grid grid-cols-7 gap-1">
            {SHORT.map((s, i) => {
              const d = i + 1;
              const on = isNew ? days.includes(d) : f.day === d;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => (isNew ? setDays((x) => (x.includes(d) ? (x.length > 1 ? x.filter((y) => y !== d) : x) : [...x, d].sort())) : set({ day: d }))}
                  className={`rounded-xl py-2 text-[0.8125rem] font-medium transition active:scale-95 ${on ? "bg-acc text-white" : "bg-bg text-fg"}`}
                >
                  {tr(s)}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex-1">
            <span className="mb-1.5 block text-[0.8125rem] font-medium text-mut">{tr("Başlangıç")}</span>
            <input type="time" value={f.start} onChange={(e) => set({ start: e.target.value })} className={`${field} tabular-nums`} />
          </label>
          <label className="flex-1">
            <span className="mb-1.5 block text-[0.8125rem] font-medium text-mut">{tr("Bitiş")}</span>
            <input type="time" value={f.end} onChange={(e) => set({ end: e.target.value })} className={`${field} tabular-nums`} />
          </label>
        </div>
        <div className="flex gap-2">
          <input value={f.place} onChange={(e) => set({ place: e.target.value })} placeholder={tr("Derslik")} className={field} />
          <input value={f.teacher} onChange={(e) => set({ teacher: e.target.value })} placeholder={tr("Öğretmen")} autoCapitalize="words" className={field} />
        </div>
        <div className="flex gap-2.5 pt-1">
          {onDelete && (
            <button type="button" onClick={onDelete} data-press className="btn btn-danger flex-1">
              {tr("Sil")}
            </button>
          )}
          <button type="button" onClick={save} disabled={!String(f.title || "").trim() || !f.start} data-press className="btn btn-primary flex-[1.6]">
            {tr("Kaydet")}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

// Yapay zekanın çıkardığı program: gün gün liste, istemediğin dersi çıkar, sonra kaydet
function Preview({ data, hasOld, onClose, onSave }) {
  const [list, setList] = useState(data.lessons.map((l, i) => ({ ...l, _k: i })));
  const [replace, setReplace] = useState(hasOld);
  const byDay = DAYS.map((name, i) => ({ name, items: list.filter((l) => l.day === i + 1).sort(byTime) })).filter((g) => g.items.length);
  return (
    <>
      <header className="flex shrink-0 items-center justify-between px-5 py-3">
        <h2 className="text-xl font-bold tracking-tight">{tr("Önizleme")}</h2>
        <button onClick={onClose} aria-label={tr("Kapat")} data-press className="btn btn-round btn-sm text-mut">
          <Icon name="x" className="size-[1.125rem]" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <div className="flex items-start gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-acc text-white"><Icon name="spark" className="size-3.5" /></span>
          <p className="rounded-2xl rounded-tl-md bg-card px-3.5 py-2.5 text-[0.9375rem] leading-snug ring-1 ring-line">{data.message}</p>
        </div>
        {byDay.map((g) => (
          <section key={g.name} className="mt-5">
            <h3 className="px-1 text-[0.8125rem] font-semibold text-mut">{tr(g.name)}</h3>
            <ul className="mt-1.5 divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-[0_1px_3px_rgba(38,40,44,.05)]">
              {g.items.map((l) => (
                <li key={l._k} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-[5.75rem] shrink-0 text-[0.8125rem] font-semibold tabular-nums text-acc">{span(l)}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[0.9375rem] font-medium">{l.title}</b>
                    {(l.place || l.teacher) && <small className="block truncate text-[0.8125rem] text-mut">{[l.place, l.teacher].filter(Boolean).join(" · ")}</small>}
                  </span>
                  <button onClick={() => setList((x) => x.filter((y) => y._k !== l._k))} aria-label={tr("Çıkar")} data-press className="btn btn-icon btn-sm size-8 shrink-0 text-mut">
                    <Icon name="x" className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {hasOld && (
          <label className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3 text-[0.875rem]">
            <span>
              <b className="block font-medium">{tr("Eski programı değiştir")}</b>
              <small className="text-mut">{tr("Kapalıysa bu dersler mevcut programa eklenir")}</small>
            </span>
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="size-5 accent-[var(--acc)]" />
          </label>
        )}
      </div>
      <footer className="flex shrink-0 gap-2.5 bg-bg px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
        <button
          onClick={() => onSave(list.map(({ _k, ...l }) => l), replace)}
          disabled={!list.length}
          data-press className="btn btn-primary flex-1"
        >
          Kaydet ({list.length} ders)
        </button>
      </footer>
    </>
  );
}

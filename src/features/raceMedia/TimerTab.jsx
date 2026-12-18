"use client";

import { useState } from "react";
import { Label, card } from "@/components/ui/Page";
import { Sheet } from "@/components/ui/Sheet";
import { Countdown, useTimerRun } from "@/features/training/Countdown";
import { mmss } from "@/lib/raceScore";
import { saveBuoys } from "@/features/athletes/raceLiveStore";
import { raceDays } from "@/features/athletes/raceWeather";
import { COURSES, FLAGS, VOIDS, addBuoy, atOf, dropBuoy, finishRace, nextBuoy, upSec, dirShort, dropRace, hm, newStart, raceName, raceTime, raceTitle, renumber, startsOn } from "@/lib/raceLive";
import { Button } from "@/components/ui/Button";
import { FinishTap } from "@/features/training/TrainFlow";
import { raceFinish, readTimer } from "@/features/training/Countdown";
import { t as T, locale } from "@/lib/i18n";

// Süre (Seyhun 2026-10-18): yarış akışı (useRaceFlow: Başlat · İptal · Yarışı bitir, sebep sorma, Geri al). Yarışlar bütün seri boyunca
// numaralanır (2. gün 4. yarıştan devam eder); adı, saatleri ve iptal durumu dokununca değişir. Yarış günü sayfa bu sekmeyle açılır.
// Düzen (Seyhun 2026-10-19 onayı, örnek yaris-tasarim/multimedya/sure-yeni-2.png): sayaca dokununca başlar; altta Start · Şamandıra ·
// Finish kareleri; altında seçili günün yarışları liste (2026-10-28). Alt şeritte ana düğme (Başlat · Durdur · Devam · Bitir; rüzgâr Hava sekmesinde, çekim alttaki Kayıt ile; Seyhun 2026-10-22).
// Sayaç dizisi: 5 dk açılır; başlatınca, 4:00 ve 1:00 kala, son 10 sn her saniye, 0'da uzun bip.
const dayLabel = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", weekday: "short" });

// Büyük sayaç lacivert üstte (RaceMedia Shell top), listesi ve kareler açık alanda
// rec: ana düğmenin yanında Kayıt (Start sekmesi, Seyhun 2026-10-30)
export function TimerHead({ race, live, rf, rec = null }) {
  const tr = useTimerRun();
  const cur = tr.t.end != null || tr.t.left != null ? live.starts.find((x) => x.id === rf.ridOf(tr.t)) : null;
  return <Countdown dark mode="start" race={rf.flow} title={cur ? raceName(cur) : ""} where={race?.name || "Yarış"} bottom rec={rec} />;
}

// Start sekmesi (Seyhun 2026-10-30, yaris-yapi "Süre ve Medya birleşir"): günün yarışları listesi; her yarışın çekimleri kendi satırında
// (MediaTab list ile). useStartList satırları, Yarış ekle'yi, Start · Şamandıra · Finish karelerini ve düzenleme penceresini verir.
export function TimerTab(props) {
  const L = useStartList(props);
  return (
    <>
      {L.marks}
      <Label right={L.today.length || ""}>{T("Yarışlar")}</Label>
      <ul className={`${card} divide-y divide-line overflow-hidden`}>
        {L.empty}
        {[...L.today].reverse().map((s) => (
          <li key={s.id}>{L.row(s)}</li>
        ))}
        <li>{L.add}</li>
      </ul>
      {L.sheet}
    </>
  );
}

export function useStartList({ orgId, race, day, live, onChange, rf, ours = [] }) {
  const tr = useTimerRun();
  const timer = tr.t;
  const [edit, setEdit] = useState(null); // düzenlenen yarış
  const { flow, ridOf, save, undo } = rf;
  const cur = timer.end != null || timer.left != null ? live.starts.find((x) => x.id === ridOf(timer)) : null; // durmuş geri sayım da (Devam bekler)
  const rdays = raceDays(race);
  const add = () => {
    const now = new Date();
    const s = newStart(live.starts, atOf(day, `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`), live.wind, null, rdays);
    if (s) setEdit({ ...s, fresh: true });
  };
  // Kareye dokununca o yarışın startından beri geçen süre yazılır (8 sn "Geri al")
  const mark = (b) => {
    if (!cur || timer.end == null) return;
    const sec = upSec(timer.end, Date.now());
    const before = live.starts;
    save(live.starts.map((x) => (x.id === cur.id ? { ...x, marks: { ...x.marks, [b]: sec } } : x)));
    undo(`${b} · ${mmss(sec)}`, before);
  };
  const setBuoys = (next) => onChange({ buoys: next }, () => saveBuoys(orgId, race.id, next));
  const state = (s) => (s.void ? "" : s.fin ? T("{n} sürdü", { n: raceTime(s) }) : cur?.id === s.id ? (tr.up ? T("yarışta") : T("geri sayım")) : "");

  const today = startsOn(live.starts, day);
  // Bitiren kim? (yeni akış, Seyhun 2026-11-01): bu yarıştaki sporcularımız; dokununca sıra ve süre start satırına (fins) yazılır,
  // hepsi dokununca yarış biter
  const people = ours.map((a) => ({ id: a.id, name: a.studentName || a.name || "" })).filter((a) => a.name);
  const asRace = (s) => ({ id: s.id, name: raceName(s), startAt: Date.parse(s.at), finishes: s.fins || [] });
  const withFins = (id, fins, list = live.starts) => list.map((x) => (x.id === id ? { ...x, fins } : x));
  const finishAll = (x) => {
    const t = readTimer();
    const before = live.starts;
    const next = finishRace(withFins(cur.id, x.finishes), cur.id, stamp(), rdays);
    save(next);
    if (ridOf(t) === cur.id) raceFinish(null);
    const s = next.find((o) => o.id === cur.id);
    undo(`${raceName(s)} bitti${raceTime(s) ? ` · ${raceTime(s)}` : ""}`, before, t);
  };

  return {
    today,
    marks:
      !!cur && tr.up && !cur.void ? (
        <>
          {people.length > 0 && <FinishTap race={asRace(cur)} people={people} onSave={(x) => save(withFins(cur.id, x.finishes))} onAll={finishAll} />}
          <Marks buoys={live.buoys} s={cur} on onMark={mark} onBuoys={setBuoys} />
        </>
      ) : null,
    empty: today.length ? null : <li className="px-4 py-3 text-[0.875rem] text-mut">Bu gün yarış yok. Sıradaki: {flow.label}</li>,
    row: (s) => (
      <button type="button" onClick={() => setEdit(s)} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <b className={`block text-[0.9375rem] font-semibold ${s.void ? "text-mut" : ""}`}>{raceTitle(s)}</b>
          {(cdText(s) || s.fins?.length || s.course || s.flag || s.note || Object.keys(s.marks).length > 0) && (
            <span className="block truncate text-[0.8125rem] text-mut">{[cdText(s), finLine(s), s.course, s.flag, s.fins?.length ? "" : markLine(live.buoys, s), s.note].filter(Boolean).join(" · ")}</span>
          )}
        </span>
        <span className="shrink-0 text-right text-[0.875rem] text-mut tabular-nums">
          {[hm(s.at), s.kn != null && s.dir != null ? `${dirShort(s.dir)} ${s.kn} kn` : ""].filter(Boolean).join(" · ")}
          {state(s) && <small className={`block text-[0.75rem] ${s.fin ? "" : "font-semibold text-acc"}`}>{state(s)}</small>}
        </span>
      </button>
    ),
    add: (
      <button type="button" onClick={add} data-press="row" className="w-full px-4 py-3 text-left text-[0.9375rem] font-semibold text-acc">
        {T("Yarış ekle")}
      </button>
    ),
    sheet: (
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit ? raceTitle(edit) : ""}>
        {edit && (
          <StartForm
            s={edit}
            onSave={(x) => {
              const { fresh, ...rest } = x;
              save(renumber(fresh ? [...live.starts, rest] : live.starts.map((o) => (o.id === x.id ? rest : o)), rdays));
              setEdit(null);
            }}
            onDrop={
              edit.fresh
                ? null
                : () => {
                    const before = live.starts;
                    save(dropRace(live.starts, edit.id, rdays));
                    undo(`${raceName(edit)} silindi`, before);
                    setEdit(null);
                  }
            }
          />
        )}
      </Sheet>
    ),
  };
}

function StartForm({ s, onSave, onDrop }) {
  const [x, setX] = useState({ ...s, time: hm(s.at), finTime: s.fin ? hm(s.fin) : "" });
  const put = (k) => (v) => setX((o) => ({ ...o, [k]: o[k] === v ? "" : v }));
  const chip = (on) => `h-9 rounded-full px-3.5 text-[0.875rem] font-medium active:scale-95 ${on ? "bg-acc text-white" : "bg-bg"}`;
  return (
    <div className="pb-2">
      <label className="flex items-center justify-between gap-3 border-b border-line py-3 text-[0.9375rem]">
        <span className="shrink-0 text-mut">{T("Ad")}</span>
        <input value={x.name} placeholder={`${s.n}. yarış`} onChange={(e) => setX((o) => ({ ...o, name: e.target.value }))} className="min-w-0 flex-1 bg-transparent text-right font-semibold outline-none placeholder:text-fg2" />
      </label>
      <label className="flex items-center justify-between border-b border-line py-3 text-[0.9375rem]">
        <span className="text-mut">{T("Bitiş saati")}</span>
        <input type="time" value={x.finTime} onChange={(e) => setX((o) => ({ ...o, finTime: e.target.value }))} className="bg-transparent text-right font-semibold tabular-nums outline-none" />
      </label>
      <label className="flex items-center justify-between border-b border-line py-3 text-[0.9375rem]">
        <span className="text-mut">{T("Start saati")}</span>
        <input type="time" value={x.time} onChange={(e) => setX((o) => ({ ...o, time: e.target.value }))} className="bg-transparent text-right font-semibold tabular-nums outline-none" />
      </label>
      <p className="mb-2 mt-4 text-[0.875rem] font-semibold text-fg2">{T("Parkur")}</p>
      <div className="flex flex-wrap gap-2">
        {COURSES.map((c) => (
          <button key={c} type="button" onClick={() => put("course")(c)} className={chip(x.course === c)}>{c}</button>
        ))}
      </div>
      <p className="mb-2 mt-4 text-[0.875rem] font-semibold text-fg2">{T("İptal")}</p>
      <div className="flex flex-wrap gap-2">
        {VOIDS.map((c) => (
          <button key={c} type="button" onClick={() => put("void")(c)} className={chip(x.void === c)}>{c}</button>
        ))}
      </div>
      <p className="mb-2 mt-4 text-[0.875rem] font-semibold text-fg2">{T("Bayrak")}</p>
      <div className="flex flex-wrap gap-2">
        {FLAGS.map((c) => (
          <button key={c} type="button" onClick={() => put("flag")(c)} className={chip(x.flag === c)}>{c}</button>
        ))}
      </div>
      <p className="mb-2 mt-4 text-[0.875rem] font-semibold text-fg2">{T("Not")}</p>
      <textarea value={x.note} onChange={(e) => setX((o) => ({ ...o, note: e.target.value }))} rows={2} className="w-full rounded-xl bg-bg px-3 py-2.5 text-[0.9375rem] outline-none focus:ring-1 focus:ring-acc" />
      <button type="button" onClick={() => onSave({ ...x, at: atOf(x.day, x.time), fin: x.finTime ? atOf(x.day, x.finTime) : "", time: undefined, finTime: undefined })} data-press className="btn btn-primary mt-4 h-14 w-full">
        {T("Kaydet")}
      </button>
      {onDrop && (
        <button type="button" onClick={onDrop} data-press className="btn btn-danger mt-2 w-full">
          {T("Sil")}
        </button>
      )}
    </div>
  );
}

// Parkur noktaları: dokununca startan beri geçen süre; sıradaki çerçeveli. + / − şamandıra ekler, çıkarır.
// Yalnız açılmış yarış startı geçmişken görünür (Seyhun 2026-10-21: "Yarışta göster"; düz startta boş duruyordu).
// Start · Şamandıra · Finish kareleri: kareye dokununca startan beri geçen süre yazılır
export function Marks({ buoys, s, on, onMark, onBuoys }) {
  const next = on ? nextBuoy(buoys, s) : "";
  const small = "grid flex-1 place-items-center rounded-[0.625rem] border border-line bg-card text-[1.0625rem] text-fg2 active:bg-bg disabled:opacity-40";
  return (
    <div className="mt-3 flex gap-1.5">
      <div className="grid min-w-0 flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${buoys.length}, minmax(0, 1fr))` }}>
        {buoys.map((b) => {
          const v = s?.marks?.[b];
          return (
            <button
              key={b}
              type="button"
              disabled={!on || v != null}
              onClick={() => onMark(b)}
              className={`flex h-14 min-w-0 flex-col items-center justify-center rounded-[0.875rem] border px-0.5 active:translate-y-px disabled:active:translate-y-0 ${v != null ? "border-accbg bg-accbg" : b === next ? "border-2 border-acc bg-card" : "border-line bg-card"}`}
            >
              <small className="max-w-full truncate text-[0.6875rem] text-mut">{b.replace("Şamandıra ", buoys.length > 4 ? "Ş" : "Şamandıra ")}</small>
              <b className="text-[0.9375rem] font-semibold tabular-nums">{v != null ? mmss(v) : "–"}</b>
            </button>
          );
        })}
      </div>
      <div className="flex w-9 shrink-0 flex-col gap-1.5">
        <button type="button" aria-label={T("Şamandıra ekle")} disabled={buoys.length >= 8} onClick={() => onBuoys(addBuoy(buoys))} className={small}>+</button>
        <button type="button" aria-label={T("Şamandıra çıkar")} disabled={buoys.length <= 2} onClick={() => onBuoys(dropBuoy(buoys))} className={small}>−</button>
      </div>
    </div>
  );
}
// Kaç dakikalık startla (geri sayımın başladığı an → start anı; Seyhun 2026-11-01)
const cdText = (s) => {
  const m = s.cd && s.at ? Math.round((Date.parse(s.at) - Date.parse(s.cd)) / 60000) : 0;
  return m > 0 && m <= 60 ? `${m} dk start` : "";
};
const stamp = () => Date.now();
const finLine = (s) => (s.fins || []).map((f, i) => `${i + 1} ${String(f.name).split(" ")[0]}`).join(" · ");
const markLine = (buoys, s) =>
  buoys
    .filter((b) => s.marks?.[b] != null)
    .map((b) => `${b.replace("Şamandıra ", "Ş")} ${mmss(s.marks[b])}`)
    .join(" ");

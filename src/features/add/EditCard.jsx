"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { leftLabel } from "@/lib/agenda";
import { addDays, cap, short, todayStr } from "@/lib/utils/format";
import { Picker, RemindChips, TIMES, addDaysFrom, chip, dayLabel, remindText, saturday } from "./DraftCard";
import { ALARM_OPTS, okAlarm } from "@/lib/planAlarm";
import { iosApp } from "@/lib/nativeIos";
import { locale, t as tr } from "@/lib/i18n";

const D = (s) => new Date(`${s}T00:00`);
// "14:05" (bugün), "dün 18:20", "27 Eyl 09:10"
export function stamp(iso) {
  const t = new Date(iso);
  const hm = t.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  const day = (x) => new Date(x).toDateString();
  if (day(t) === day(Date.now())) return hm;
  if (day(t) === day(Date.now() - 864e5)) return `${tr("dün")} ${hm}`;
  return `${t.toLocaleDateString(locale(), { day: "numeric", month: "short" })} ${hm}`;
}
// Alarm: "Yok", "Saatinde", "30 dk önce" (seçili dilde; lib/planAlarm alarmText Türkçe, sesle aynı)
const alarmT = (v) => (!okAlarm(v) ? tr("Yok") : v === 0 ? tr("Saatinde") : tr("{x} önce", { x: tr(ALARM_OPTS.find((o) => o.min === v)?.label || (v % 60 ? `${v} dk` : `${v / 60} saat`)) }));
const spanDays = (a, b) => Math.round((D(b) - D(a)) / 864e5) + 1;

// Başlık alanı: yazdıkça uzar (tek satıra sıkışmaz)
function Grow({ value, onChange, className, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} value={value} onChange={onChange} className={`block w-full resize-none overflow-hidden bg-transparent outline-none ${className}`} {...rest} />;
}

// Açık/kapalı anahtarı (Önemli)
const Toggle = ({ on }) => (
  <span className={`relative block h-6 w-10 shrink-0 rounded-full transition ${on ? "bg-acc" : "bg-line"}`}>
    <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.125rem]" : "left-0.5"}`} />
  </span>
);

// Ayrıntı satırı: solda simge + ad, sağda değer; dokununca yalnızca bu satırın seçenekleri açılır
function Row({ icon, label, value, tone, open, onToggle, children }) {
  const expandable = !!onToggle;
  return (
    <li className="border-b border-line">
      <button
        type="button"
        onClick={onToggle}
        disabled={!expandable}
        data-press="row" className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 text-left transition disabled:active:bg-transparent"
      >
        {icon && <Icon name={icon} className="size-5 shrink-0 text-mut" />}
        <span className="shrink-0 text-[0.9375rem]">{tr(label)}</span>
        <span className={`ml-auto min-w-0 truncate text-right text-[0.9375rem] ${tone || "text-mut"}`}>{tr(value)}</span>
        {expandable && <Icon name="chev" className={`size-4 shrink-0 text-mut/70 transition-transform ${open ? "rotate-90" : ""}`} />}
      </button>
      {open && <div className={`animate-pop px-4 pb-3.5 ${icon ? "pl-12" : ""}`}>{children}</div>}
    </li>
  );
}

// Tarih seçenekleri: hızlı günler + takvim (+ isteğe bağlı kaldır)
function DayChips({ value, onPick, onClear }) {
  const quick = [["Bugün", todayStr()], ["Yarın", addDays(1)], ["Cumartesi", saturday()]];
  const custom = value && !quick.some(([, v]) => v === value);
  return (
    <div className="flex flex-wrap gap-1.5">
      {quick.map(([l, v]) => (
        <button key={l} type="button" onClick={() => onPick(v)} className={chip(value === v)}>
          {tr(l)}
        </button>
      ))}
      <Picker type="date" value={value} onChange={(v) => v && onPick(v)} className={chip(custom)}>
        {custom ? dayLabel(value).replace(/^(Bugün|Yarın|Today|Tomorrow) · /, "") : tr("Tarih seç")}
      </Picker>
      {onClear && value && (
        <button type="button" onClick={onClear} data-press className="btn btn-danger btn-sm shrink-0">
          {tr("Kaldır")}
        </button>
      )}
    </div>
  );
}

// Kaydı düzenleme: büyük başlık, altında tek satırlık ayrıntılar (iPhone Hatırlatıcılar / Takvim gibi).
// d: taslak, onChange(patch). meta: "Ali ekledi · dün". done/onToggleDone: yalnızca görev.
// assign: ana hesabın çalışanları (boşsa "Çalışan ekle"), çalışan hesabında null (satır gösterilmez).
// acks: kayıtlı sorumluların durumu [{ uid, name, key, label, at }] (ana hesapta gösterilir)
// remindFails: plana özel hatırlatması gitmeyenler [{ uid, name, why }] (ana hesapta), onRemindResend: yeniden dene
export function EditCard({ d, meta, planTitle, done, noteState, cancelled, repeat, onToggleDone, assign, onAddStaff, onChange, acks = [], onResend, remindFails = [], onRemindResend }) {
  const [open, setOpen] = useState(""); // açık satır
  const toggle = (k) => () => setOpen((o) => (o === k ? "" : k));
  const put = (patch, close = true) => {
    onChange(patch);
    if (close) setOpen("");
  };
  const today = todayStr();
  const multi = !!d.endDate;
  const names = (d.assignees || []).map((u) => assign?.find((m) => m.uid === u)?.name).filter(Boolean);

  const rel = (v) => (v && v >= today ? leftLabel(v, today, tr) : "");

  // Sorumlu satırı ve sorumluların durumu: not ve diğer kayıtlarda aynı
  const whoRow = (icon) => assign && assign.length > 0 && (
    <Row
      icon={icon}
      label="Sorumlu"
      value={names.length ? names.join(", ") : "Genel"}
      tone={names.length ? "font-medium text-acc" : undefined}
      open={open === "who"}
      onToggle={toggle("who")}
    >
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => put({ assignees: [], _general: true }, false)} className={chip(!names.length)}>
          {tr("Genel")}
        </button>
        {assign.map((m) => {
          const on = (d.assignees || []).includes(m.uid);
          return (
            <button
              key={m.uid}
              type="button"
              aria-pressed={on}
              onClick={() => put({ assignees: on ? d.assignees.filter((u) => u !== m.uid) : [...(d.assignees || []), m.uid], _general: false }, false)}
              className={`${chip(on)} inline-flex items-center gap-1`}
            >
              {on && <Icon name="check" className="size-3.5" />}
              {m.name}
              {m.account === false && <span className="text-[0.75rem] font-normal opacity-70">{tr("· hesapsız")}</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[0.8125rem] text-mut">
        {tr("Birden fazla kişi seçebilirsin; seçilenler bu kaydı kendi listesinde görür.")}
        {assign.some((m) => m.account === false) && ` ${tr("Hesapsız kişilerin uygulaması yok, onlara bildirim gitmez.")}`}
      </p>
    </Row>
  );
  const who = whoRow("users");
  const ackList = acks.length > 0 && (
    <div className="mt-3 rounded-2xl bg-card px-4 py-2.5 shadow-[0_1px_3px_rgba(38,40,44,.05)]">
    {acks.map((a) => (
      <p key={a.uid} className="flex items-center gap-2 py-1 text-[0.875rem]">
        <Icon
          name={a.key === "fail" ? "x" : a.key === "sent" || a.key === "pending" || a.key === "done" ? "check" : "checks"}
          className={`size-4 shrink-0 [stroke-width:2.5] ${a.key === "done" ? "text-ok" : a.key === "read" ? "text-sky-600" : a.key === "fail" ? "text-rose-600" : a.key === "pending" ? "text-line" : "text-mut"}`}
        />
        <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
        <span className={`shrink-0 text-[0.8125rem] ${a.key === "done" ? "font-semibold text-ok" : a.key === "read" ? "font-medium text-sky-700" : a.key === "fail" ? "font-medium text-rose-600 dark:text-rose-400" : "text-mut"}`}>
          {tr(a.label)}
          {a.at && a.key !== "fail" ? ` · ${stamp(a.at)}` : ""}
        </span>
      </p>
    ))}
    {acks.some((a) => a.key === "fail") && (
      <div className="border-t border-line pt-2 pb-1">
        {acks
          .filter((a) => a.key === "fail")
          .map((a) => (
            <p key={a.uid} className="py-0.5 text-[0.8125rem] leading-snug text-mut">
              <span className="font-medium text-fg">{a.name.split(" ")[0]}:</span> {tr(a.why)}
            </p>
          ))}
        {onResend && (
          <button type="button" onClick={onResend} data-press className="btn btn-text btn-sm mt-1.5 text-acc">
            {tr("Yeniden gönder")}
          </button>
        )}
      </div>
    )}
  </div>
  );

  const remindList = remindFails.length > 0 && (
    <div className="mt-3 rounded-2xl bg-card px-4 py-2.5 shadow-[0_1px_3px_rgba(38,40,44,.05)]">
      <p className="flex items-center gap-2 py-1 text-[0.875rem] font-medium text-rose-600 dark:text-rose-400">
        <Icon name="bell" className="size-4 shrink-0" />
        {tr("Hatırlatma gitmedi")}
      </p>
      {remindFails.map((a) => (
        <p key={a.uid} className="py-0.5 text-[0.8125rem] leading-snug text-mut">
          <span className="font-medium text-fg">{a.name.split(" ")[0]}:</span> {tr(a.why)}
        </p>
      ))}
      {onRemindResend && (
        <button type="button" onClick={onRemindResend} data-press className="btn btn-text btn-sm mt-1.5 text-acc">
          {tr("Yeniden gönder")}
        </button>
      )}
    </div>
  );

  const addStaffRow = assign && !assign.length && onAddStaff && (
    <li className="border-b border-line">
      <button type="button" onClick={onAddStaff} data-press="row" className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 text-left">
        <Icon name="users" className="size-5 shrink-0 text-mut" />
        <span className="text-[0.9375rem]">{tr("Sorumlu")}</span>
        <span className="ml-auto text-[0.9375rem] font-medium text-acc">{tr("Kişi ekle")}</span>
      </button>
    </li>
  );

  // Plan: ne, ne zaman, nerede tek kartta (büyük başlık, altında tarih/süre/saat/yer satırları);
  // altında küçük bilgi satırı (iptal, her hafta, kategori, kim ekledi); sorumlu ve bağlı kayıt ayrı kartta
  if (d.type === "plan")
    return (
      <div className="pb-2">
        <div className="overflow-hidden rounded-2xl bg-card shadow-[0_1px_3px_rgba(38,40,44,.05)]">
          <div className="px-4 pb-3 pt-3.5">
            <Grow
              value={d.title}
              onChange={(e) => onChange({ title: cap(e.target.value) })}
              placeholder={tr("Başlık")}
              autoCapitalize="sentences"
              enterKeyHint="done"
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
              className={`text-[1.375rem] font-semibold leading-snug tracking-tight placeholder:text-mut/60 ${cancelled ? "text-mut line-through" : "text-fg"}`}
            />
          </div>
          <ul className="border-t border-line [&>li:last-child]:border-b-0">
            <Row
              icon="cal"
              label={multi ? "Başlangıç" : "Tarih"}
              value={d.date ? dayLabel(d.date) : "Seçilmedi"}
              tone={d.date ? "text-fg" : "font-medium text-amber-700"}
              open={open === "date"}
              onToggle={toggle("date")}
            >
              <DayChips value={d.date} onPick={(v) => put({ date: v, ...(d.endDate && v > d.endDate ? { endDate: "" } : {}) })} />
              {rel(d.date) && <p className="mt-2 text-[0.8125rem] text-mut">{rel(d.date)}</p>}
            </Row>
            <Row
              icon="flag"
              label="Süre"
              value={multi ? tr("{n} gün · {d} bitiyor", { n: spanDays(d.date, d.endDate), d: short(d.endDate) }) : "Tek gün"}
              tone={multi ? "text-fg" : undefined}
              open={open === "span"}
              onToggle={d.date ? toggle("span") : undefined}
            >
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => put({ endDate: "" })} className={chip(!multi)}>
                  {tr("Tek gün")}
                </button>
                {[2, 3, 7].map((n) => {
                  const end = addDaysFrom(d.date, n - 1);
                  return (
                    <button key={n} type="button" onClick={() => put({ endDate: end, time: "", allDay: true })} className={chip(d.endDate === end)}>
                      {n} gün
                    </button>
                  );
                })}
                <Picker type="date" value={d.endDate} onChange={(v) => v && v > d.date && put({ endDate: v, time: "", allDay: true })} className={chip(false)}>
                  {tr("Bitiş seç")}
                </Picker>
              </div>
            </Row>
            {!multi && (
              <Row icon="clock" label="Saat" value={d.time || "Tüm gün"} tone={d.time ? "text-fg tabular-nums" : undefined} open={open === "time"} onToggle={toggle("time")}>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => put({ time: "", allDay: true })} className={chip(!d.time)}>
                    {tr("Tüm gün")}
                  </button>
                  {TIMES.map((t) => (
                    <button key={t} type="button" onClick={() => put({ time: t, allDay: false })} className={`${chip(d.time === t)} tabular-nums`}>
                      {t}
                    </button>
                  ))}
                  <Picker type="time" value={d.time} onChange={(v) => v && put({ time: v, allDay: false }, false)} className={chip(d.time && !TIMES.includes(d.time))}>
                    <span className="tabular-nums">{d.time && !TIMES.includes(d.time) ? d.time : "Diğer"}</span>
                  </Picker>
                </div>
              </Row>
            )}
            {d.date && (
              <Row icon="bell" label="Hatırlat" value={remindText(d.remind ?? null)} tone={d.remind ? "text-fg" : undefined} open={open === "remind"} onToggle={toggle("remind")}>
                <RemindChips value={d.remind ?? null} onPick={(v) => onChange({ remind: v })} />
                <p className="mt-2 text-[0.8125rem] text-mut">{tr("Sorumlulara ve sana bildirim gider.")}</p>
              </Row>
            )}
            {d.date && (iosApp() || okAlarm(d.alarm)) && (
              <Row icon="clock" label="Alarm" value={alarmT(d.alarm)} tone={okAlarm(d.alarm) ? "text-fg" : undefined} open={open === "alarm"} onToggle={toggle("alarm")}>
                <div className="flex flex-wrap gap-1.5">
                  {ALARM_OPTS.map((o) => (
                    <button key={String(o.min)} type="button" onClick={() => onChange({ alarm: o.min })} className={chip((okAlarm(d.alarm) ? d.alarm : null) === o.min)}>
                      {tr(o.label)}
                    </button>
                  ))}
                </div>
              </Row>
            )}
            <li className="border-b border-line">
              <label className="flex min-h-[3.25rem] items-center gap-3 px-4">
                <Icon name="pin" className="size-5 shrink-0 text-mut" />
                <span className="shrink-0 text-[0.9375rem]">{tr("Yer")}</span>
                <input
                  value={d.place}
                  onChange={(e) => onChange({ place: e.target.value })}
                  placeholder={tr("Ekle")}
                  autoCapitalize="words"
                  enterKeyHint="done"
                  className="min-w-0 flex-1 bg-transparent text-right text-[0.9375rem] text-fg outline-none placeholder:text-mut"
                />
              </label>
            </li>
            <li className="border-b border-line">
              <button type="button" role="switch" aria-checked={!!d.important} onClick={() => onChange({ important: !d.important })} data-press="row" className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 text-left">
                <Icon name="star" className="size-5 shrink-0 text-mut" />
                <span className="flex-1 text-[0.9375rem]">{tr("Önemli")}</span>
                <Toggle on={!!d.important} />
              </button>
            </li>
          </ul>
        </div>
        {(meta || (d.cat && d.cat !== "Genel") || cancelled || repeat) && (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[0.8125rem] text-mut">
            {cancelled && <span className="rounded-full bg-rec/10 px-2 py-0.5 text-[0.75rem] font-semibold text-rec">{tr("İptal edildi")}</span>}
            {repeat && (
              <span className="inline-flex items-center gap-1 font-medium text-fg/80">
                <Icon name="repeat" className="size-3.5" />
                {repeat}
              </span>
            )}
            {d.cat && d.cat !== "Genel" && <span className="rounded-full bg-acc/10 px-2 py-0.5 text-[0.75rem] font-medium text-acc">{tr(d.cat)}</span>}
            {meta && <span>{meta}</span>}
          </p>
        )}
        {repeat && <p className="mt-1 px-1 text-[0.75rem] text-mut">{tr("Değişiklik yalnız bu plana uygulanır.")}</p>}
        {((assign && assign.length > 0) || (assign && onAddStaff) || planTitle) && (
          <ul className="mt-4 overflow-hidden rounded-2xl bg-card shadow-[0_1px_3px_rgba(38,40,44,.05)] [&>li:last-child]:border-b-0">
            {who}
            {addStaffRow}
            {planTitle && <Row icon="cal" label="Bağlı plan" value={planTitle} tone="text-fg" />}
          </ul>
        )}
        {ackList}
        {remindList}
      </div>
    );

  // Not: başlık ve metin tek kartta (metin alanı geniş, boş yere dokununca yazılır); altında tek bilgi satırı
  // (durum, kategori, kim ekledi / ne zaman). Sabit olduğu alttaki düğmede görünür, burada tekrarlanmaz. Simge yok.
  if (d.type === "note")
    return (
      <div className="pb-2">
        <div
          onClick={(e) => e.target === e.currentTarget && e.currentTarget.querySelectorAll("textarea")[1]?.focus()}
          className="min-h-[16rem] cursor-text rounded-2xl bg-card px-4 pb-4 pt-3.5 shadow-[0_1px_3px_rgba(38,40,44,.05)]"
        >
          <Grow
            value={d.title}
            onChange={(e) => onChange({ title: cap(e.target.value) })}
            placeholder={tr("Başlık")}
            autoCapitalize="sentences"
            enterKeyHint="done"
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
            className="text-[1.375rem] font-semibold leading-snug tracking-tight text-fg placeholder:text-mut/60"
          />
          <Grow
            value={d.body}
            onChange={(e) => onChange({ body: e.target.value })}
            placeholder={tr("Ayrıntı ekle")}
            autoCapitalize="sentences"
            className="mt-2 min-h-[1.75rem] text-[1.0625rem] leading-relaxed text-fg/85 placeholder:text-mut/60"
          />
        </div>
        {(meta || (d.cat && d.cat !== "Genel") || noteState) && (
          <p className="mt-2 px-1 text-[0.8125rem] text-mut">{[noteState, d.cat && d.cat !== "Genel" ? tr(d.cat) : "", meta].filter(Boolean).join(" · ")}</p>
        )}
        {((assign && assign.length > 0) || planTitle) && (
          <ul className="mt-4 overflow-hidden rounded-2xl bg-card shadow-[0_1px_3px_rgba(38,40,44,.05)] [&>li:last-child]:border-b-0">
            {whoRow(null)}
            {planTitle && <Row label="Bağlı plan" value={planTitle} tone="text-fg" />}
          </ul>
        )}
        {ackList}
      </div>
    );

  return (
    <div className="pb-4">
      {/* Başlık */}
      <div className="flex items-start gap-3 pt-1">
        {d.type === "task" && (
          <button
            type="button"
            onClick={onToggleDone}
            aria-label={done ? "Yeniden aç" : "Yapıldı olarak işaretle"}
            className={`mt-1 grid size-7 shrink-0 place-items-center rounded-full border-2 transition active:scale-90 ${done ? "border-ok bg-ok text-on-ok" : "border-mut/50 text-transparent"}`}
          >
            <Icon name="check" className="size-4 [stroke-width:3]" />
          </button>
        )}
        <Grow
          value={d.title}
          onChange={(e) => onChange({ title: cap(e.target.value) })}
          placeholder={tr("Başlık")}
          autoCapitalize="sentences"
          enterKeyHint="done"
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
          className={`text-[1.5rem] font-semibold leading-tight tracking-tight placeholder:text-mut/60 ${done ? "text-mut line-through" : "text-fg"}`}
        />
      </div>
      {meta && <p className={`mt-1.5 text-[0.8125rem] text-mut ${d.type === "task" ? "pl-10" : ""}`}>{meta}</p>}

      {/* Ayrıntılar */}
      <ul className="mt-5 overflow-hidden rounded-2xl bg-card shadow-[0_1px_3px_rgba(38,40,44,.05)] [&>li:last-child]:border-b-0">

        {d.type === "task" && (
          <Row
            icon="cal"
            label="Son tarih"
            value={d.date ? dayLabel(d.date) : "Yok"}
            tone={d.date ? (d.date < today && !done ? "font-medium text-rec" : "text-fg") : undefined}
            open={open === "date"}
            onToggle={toggle("date")}
          >
            <DayChips value={d.date} onPick={(v) => put({ date: v })} onClear={() => put({ date: "" })} />
          </Row>
        )}

        {who}
        {addStaffRow}

        {planTitle && <Row icon="cal" label="Bağlı plan" value={planTitle} tone="text-fg" />}
      </ul>

      {ackList}
    </div>
  );
}

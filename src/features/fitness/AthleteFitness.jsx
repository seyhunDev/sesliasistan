"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { BackButton } from "@/components/ui/BackButton";
import { Row, RowList } from "@/components/ui/Row";
import { useAuth } from "@/features/auth/AuthProvider";
import { useData } from "@/features/data/DataProvider";
import { useAdd } from "@/features/add/AddProvider";
import { todayStr } from "@/lib/utils/format";
import { STATUS, addDays, dowOf, itemLine, monthStats, myFit, records, statusOf, weekStats } from "@/lib/fitness/model";
import { HistoryCard, MonthCard, ProgressCard } from "./FitDashboard";
import { DOW } from "./FitDark";
import { Pic } from "./FitWorkout";
import { markStart } from "./guideVoice";
import { Sheet } from "@/components/ui/Sheet";
import { UzmanIstek } from "./UzmanIstek";
import { uzmanSurer } from "@/lib/fitness/uzmanIstek";
import { liveHead } from "@/features/liveScreen/fonts";
import "./athleteFit.css";
import { t as tr, locale } from "@/lib/i18n";

const kisaGun = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });
const shortDay = (d) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
const durText = (m) => (!m ? "" : m >= 60 ? tr("{n} sa", { n: Math.round((m / 60) * 10) / 10 }) : tr("{n} dk", { n: m }));

// Sporcunun Fitness sayfası (salt okunur). Tasarım "A · Enerji" (Seyhun 2026-11-29, örnek artifact VKJuemi6R5wg73rkUrQpnk):
// koyu zemin, bugünün antrenmanı turuncu-pembe dev kartta, beyaz büyük Başla; altında 7 gün yuvarlağı, bugünün hareketleri fotoğraflı
// kartlar; en altta iki küçük kutu: Gelişimim (dokununca Sıradaki + gelişim ve geçmiş açılır) ve Uzmanla çalış / Uzmanın.
// Programı antrenör hazırlar, sporcu yapar ve sonucu yazar. Veri cihazdaki planlardan (ek okuma yok).
const WARM = ["warmup", "stretch"];
const began = (p) => p.fit?.res?.ex?.some((e) => e.sets?.some((s) => s.ok));

// Bu haftanın 7 günü: ✓ yaptı limon, ✕ yapmadı kırmızı, – atladı, turuncu halka bugün, rakam sıradaki, nokta antrenmansız
function WeekDots({ days, today, onOpen }) {
  const mon = addDays(today, 1 - dowOf(today));
  return (
    <div className="af-wk">
      {DOW.map((dn0, i) => {
        const dn = tr(dn0);
        const date = addDays(mon, i);
        const d = days.find((x) => x.date === date);
        const st = d ? (date === today && d.st !== "done" && d.st !== "skip" ? "today" : d.st) : "none";
        return (
          <button key={date} type="button" disabled={!d} data-st={st} data-now={date === today ? "1" : undefined} aria-label={d ? `${dn} ${d.name} · ${tr(STATUS[d.st])}` : dn} onClick={() => d && onOpen(d)}>
            <em>{!d ? "·" : d.st === "done" ? <Icon name="check" className="size-4 [stroke-width:3.2]" /> : d.st === "missed" ? "✕" : d.st === "skip" ? "–" : +date.slice(8)}</em>
            <small>{dn}</small>
          </button>
        );
      })}
    </div>
  );
}

export function AthleteFitness() {
  const { profile } = useAuth();
  const { plans } = useData();
  const { openAdd } = useAdd();
  const [more, setMore] = useState(false);
  const [uzman, setUzman] = useState(false);
  const today = todayStr();
  const mine = myFit(plans, profile.uid);
  const open = (p) => openAdd({ edit: { kind: "plan", id: p.id } });

  const week = weekStats(mine, today);
  const todays = mine.filter((p) => p.date === today);
  const plan = todays[0];
  const st = plan && statusOf(plan, today);
  const fin = st === "done" || st === "skip";
  const items = (plan?.fit?.items || []).filter((it) => !WARM.includes(it.ex));
  const sets = items.reduce((t, it) => t + (+it.sets || 1), 0);
  const upcoming = [...todays.slice(1), ...mine.filter((p) => p.date > today).slice(0, 5)];
  const history = mine.filter((p) => p.date < today || p.fit?.res?.st).reverse().slice(0, 12);
  const recs = records(mine);
  const month = monthStats(mine, today.slice(0, 7), today);
  const next = !plan && mine.find((p) => p.date > today);
  const sub = !plan
    ? next
      ? tr("Sıradaki: {n}", { n: shortDay(next.date) })
      : ""
    : st === "done"
      ? [tr("Yaptın"), plan.fit?.res?.min && tr("{n} dk", { n: plan.fit.res.min })].filter(Boolean).join(" · ")
      : st === "skip"
        ? tr("Atladın")
        : [items.length && tr("{n} hareket", { n: items.length }), sets && tr("{n} set", { n: sets }), durText(plan.durationMin)].filter(Boolean).join(" · ");
  const key = !plan ? tr("BUGÜN") : st === "done" ? tr("YAPILDI") : st === "skip" ? tr("ATLANDI") : `${tr("BUGÜN")}${plan.time ? ` · ${plan.time.slice(0, 5)}` : ""}`;
  const uz = uzmanSurer(profile.fitUzman, today);

  return (
    <main data-theme="dark" className={`navy fit-dark af dz dzp ${liveHead.variable} relative mx-auto min-h-dvh max-w-[30rem] px-5 pb-[calc(var(--stage-h,6rem)+2rem)]`}>
      <div className="flex items-center gap-2.5 pb-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <BackButton href="/" className="-my-0.5 touch-manipulation" />
        <h1 className="af-c min-w-0 flex-1 truncate text-[2rem]">{tr("Fitness")}</h1>
      </div>

      {!mine.length ? (
        <section className="af-hero af-rest">
          {/* Program yoksa yalnız bu yazı (Seyhun 2026-11-29); antrenör/uzman program atayınca aşağıdaki görünüm gelir */}
          <b className="af-c af-nm">{tr("Henüz bir program eklenmemiş")}</b>
        </section>
      ) : (
        <>
          <section className={`af-hero ${plan ? "" : "af-rest"}`} aria-label={tr("Bugünün antrenmanı")}>
            <small className="af-k">{key}</small>
            <b className="af-c af-nm">{plan ? plan.fit?.name || plan.title : tr("Dinlenme günü")}</b>
            {sub && <p className="af-sb">{sub}</p>}
            {plan && (
              <button
                type="button"
                data-press
                className="af-go"
                onClick={() => {
                  // Başla/Devam: adım adım ekran hemen açılır (hiç set yapılmadıysa önce sesli giriş)
                  if (!fin) markStart(plan.id);
                  open(plan);
                }}
              >
                {!fin && <i aria-hidden="true" />}
                {fin ? tr("Sonucu aç") : began(plan) ? tr("Devam et") : tr("Başla")}
              </button>
            )}
          </section>

          {week.planned > 0 && <WeekDots days={week.days} today={today} onOpen={open} />}

          {plan && !fin && items.length > 0 && (
            <section className="mt-6">
              <div className="af-lh">
                <b className="af-c">{tr("Bugünkü hareketler")}</b>
                <span>{items.length}</span>
              </div>
              <div className="af-cards">
                {items.map((it, i) => (
                  <button key={i} type="button" className="af-cd" onClick={() => open(plan)}>
                    <span className="af-ph">
                      <span className="af-c af-big" aria-hidden="true">{i + 1}</span>
                      <Pic it={it} className="absolute inset-0 size-full" />
                      <span className="af-n">{i + 1}</span>
                    </span>
                    <b>{it.name}</b>
                    <s>{itemLine(it, tr)}</s>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="af-tl">
            <button type="button" data-press aria-expanded={more} onClick={() => setMore(!more)}>
              <b>{tr("Gelişimim")}</b>
              <span>{month.done ? tr("Bu ay {n} antrenman", { n: month.done }) : upcoming.length ? tr("Sıradaki {n}", { n: upcoming.length }) : tr("Geçmiş")}</span>
            </button>
            {uz ? (
              <div>
                <b className="truncate">{profile.fitUzman.ad}</b>
                <span>{`${tr("Uzmanın")}${profile.fitUzman.bit ? ` · ${kisaGun(profile.fitUzman.bit)}` : ""}`}</span>
              </div>
            ) : (
              <button type="button" data-press onClick={() => setUzman(true)}>
                <b>{tr("Uzmanla çalış")}</b>
                <span>{tr("Program iste")}</span>
              </button>
            )}
          </div>

          {more && (
            <section className="mt-5">
              {upcoming.length > 0 && (
                <RowList>
                  {upcoming.map((p) => (
                    <Row key={p.id} onClick={() => open(p)} title={p.fit?.name || p.title} sub={[p.date === today ? tr(STATUS[statusOf(p, today)]) : shortDay(p.date), p.time].filter(Boolean).join(" · ")} />
                  ))}
                </RowList>
              )}
              {(recs.length > 0 || history.length > 0) && (
                <>
                  <ProgressCard recs={recs} plans={mine} />
                  <MonthCard month={month} today={today} />
                  <HistoryCard list={history} today={today} onOpen={open} />
                </>
              )}
            </section>
          )}
        </>
      )}
      {/* Uzmanla çalış (Seyhun 2026-11-27): sporcu bir uzman antrenörden program ister; program yokken de görünür */}
      {!mine.length && (
        <div className="af-tl">
          {uz ? (
            <div>
              <b className="truncate">{profile.fitUzman.ad}</b>
              <span>{tr("Uzmanın")}</span>
            </div>
          ) : (
            <button type="button" data-press onClick={() => setUzman(true)}>
              <b>{tr("Uzmanla çalış")}</b>
              <span>{tr("Program iste")}</span>
            </button>
          )}
        </div>
      )}
      <Sheet open={uzman} onClose={() => setUzman(false)} title="Uzmanla çalış">
        {uzman && <UzmanIstek orgId={profile.orgId} spor="yelken" />}
      </Sheet>
    </main>
  );
}

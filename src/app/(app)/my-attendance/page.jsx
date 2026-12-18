"use client";

import "@/features/home/sporcu.css";
import "@/features/athletes/yoklamaSahne.css";
import { useEffect, useState } from "react";
import { BackLink } from "@/components/ui/BackLink";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Loading } from "@/components/ui/Loader";
import { useKind } from "@/features/auth/useKind";
import { monthOf, useMyAttendance } from "@/features/athletes/myAttendance";
import { liveHead } from "@/features/liveScreen/fonts";
import { isAthleteSide } from "@/lib/kinds";
import { attPeriod } from "@/lib/attendancePeriod";
import { todayStr } from "@/lib/utils/format";
import { t as tr, locale } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

const LABEL = { present: "Geldi", absent: "Gelmedi", excused: "İzinli" };
// Seçili dilde (locale() her çizimde okunur)
const dtf = (o) => ({ format: (d) => new Intl.DateTimeFormat(locale(), o).format(d) });
const MONTH = dtf({ month: "long", year: "numeric" });
const MON = dtf({ month: "short" });
const WDAY = dtf({ weekday: "long" });
// İlk açılışta son 6 antrenman, "Daha fazla göster" her basışta 10 tane daha (Seyhun 2026-11-25).
// Yoklamanın hepsi tek belgede (athleteAtt/{uid}): okuma tek, sınır yalnız ekrana çizilen satır sayısı.
const FIRST = 6;
const STEP = 10;
const dayOf = (d) => new Date(`${d}T12:00:00`);

// Dönemin halkası: geldi / gelmedi / izinli dilimleri, ortada geldiği gün sayısı (Seyhun 2026-11-25: büyük yüzde yok, motivasyon düşürmesin).
// Kayıt yoksa boş gri halka; hepsi geldi ise tek parça limon halka. Dilimler pathLength=100 ile yüzde olarak çizilir.
function Ring({ m }) {
  const total = m.present + m.absent + m.excused;
  let at = 0;
  const parts = total ? ["present", "absent", "excused"].filter((s) => m[s]).map((s) => {
    const len = (m[s] / total) * 100;
    const p = { s, len, at };
    at += len;
    return p;
  }) : [];
  const gap = parts.length > 1 ? 1.5 : 0;
  return (
    <div className="ya-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="50" pathLength="100" className="ya-ring-bg" />
        {parts.map((p) => (
          <circle key={p.s} cx="60" cy="60" r="50" pathLength="100" data-s={p.s}
            strokeDasharray={`${Math.max(p.len - gap, 0.5)} ${100 - Math.max(p.len - gap, 0.5)}`} strokeDashoffset={-p.at} />
        ))}
      </svg>
      <span className="ya-ring-in">
        <b className="sh-c num">{m.present}</b>
        <small>{tr("geldi")}</small>
      </span>
    </div>
  );
}

const PERIODS = [
  ["m", "Ay", 1],
  ["y1", "1 yıl", 12],
  ["y2", "2 yıl", 24],
];

// Aylık sütunlar: her ay bir sütun, geldi / gelmedi / izinli üst üste (gün sayısı, yüzde değil). Bu ayın sütunu çizgili.
// 12 ayda ay adı, 24 ayda yalnız Ocak'ın altında yıl.
function Bars({ p, wide }) {
  const h = (v) => (p.max ? `${(v / p.max) * 100}%` : "0%");
  const last = p.months.length - 1;
  return (
    <div className="ya-chart" data-wide={wide ? "" : undefined}>
      <div className="ya-bars">
        {p.months.map((m, i) => (
          <div key={m.ym} className="ya-bar" data-now={i === last ? "" : undefined} title={`${MONTH.format(dayOf(`${m.ym}-15`))}: ${tr("{n} geldi, {m} gelmedi, {k} izinli", { n: m.present, m: m.absent, k: m.excused })}`}>
            {["present", "absent", "excused"].map((s) => (
              <span key={s} data-s={s} style={{ height: h(m[s]) }} />
            ))}
          </div>
        ))}
      </div>
      <div className="ya-ax">
        {p.months.map((m) => (
          <span key={m.ym}>{wide ? (m.ym.endsWith("-01") ? m.ym.slice(0, 4) : "") : MON.format(dayOf(`${m.ym}-15`))}</span>
        ))}
      </div>
    </div>
  );
}

// Bir sporcunun yoklaması (Sahne): üstte Ay · 1 yıl · 2 yıl, halka (dönemin toplamı) ve grafik; altında son antrenmanlar.
function Card({ rec }) {
  const [n, setN] = useState(FIRST);
  const [per, setPer] = useState("m");
  const days = Object.entries(rec.att || {}).sort((a, b) => b[0].localeCompare(a[0]));
  const ym = todayStr().slice(0, 7);
  const count = PERIODS.find((x) => x[0] === per)[2];
  const p = attPeriod(rec.att, ym, count);
  const m = p.total;
  const month = per === "m" ? days.filter(([d]) => d.startsWith(ym)).reverse() : [];
  return (
    <div className="ya-two">
      <div className="ya-col">
        <div className="ya-seg" role="group" aria-label={tr("Dönem")}>
          {PERIODS.map(([k, t]) => (
            <button key={k} type="button" data-press aria-pressed={per === k} onClick={() => setPer(k)}>
              {tr(t)}
            </button>
          ))}
        </div>
        <section className="ya-hero">
          <div className="ya-sum">
            <Ring m={m} />
            <div className="ya-leg">
              <span className="ya-k">{per === "m" ? MONTH.format(dayOf(`${ym}-15`)) : tr("Son {n} ay", { n: count })}</span>
              {["present", "absent", "excused"].map((s) => (
                <span key={s} className="ya-lr" data-s={s}>
                  <i />
                  <small>{tr(LABEL[s])}</small>
                  <b className="num">{m[s]}</b>
                </span>
              ))}
            </div>
          </div>
          {per === "m" ? (
            month.length > 0 && (
              <div className="ya-chart">
                <div className="ya-days">
                  {month.map(([d, v]) => (
                    <span key={d} data-s={v} title={tr(LABEL[v] || v)} className="num">
                      {dayOf(d).getDate()}
                    </span>
                  ))}
                </div>
              </div>
            )
          ) : (
            <Bars p={p} wide={count > 12} />
          )}
        </section>
      </div>
      <div className="ya-col">
        <h2 className="ya-sec m-0">{tr("Son antrenmanlar")}</h2>
        {days.length === 0 ? (
          <p className="ya-none">{tr("Henüz yoklama kaydı yok.")}</p>
        ) : (
          <>
            <ul className="ya-ls">
              {days.slice(0, n).map(([d, v]) => (
                <li key={d}>
                  <span className="ya-dt">
                    <b className="sh-c num">{dayOf(d).getDate()}</b>
                    <small>{MON.format(dayOf(d))}</small>
                  </span>
                  <span className="ya-wd">{WDAY.format(dayOf(d))}</span>
                  <span className="ya-tg" data-s={v}>{tr(LABEL[v] || v)}</span>
                </li>
              ))}
            </ul>
            {days.length > n && (
              <button type="button" data-press className="ya-more" onClick={() => setN((x) => x + STEP)}>
                {tr("Daha fazla göster")}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// Yoklamam: sporcu kendi yoklamasını, veli bağlı olduğu sporcuların yoklamasını görür (salt okunur).
// Yalnızca sporcu, öğrenci ve veli açar; diğerleri (ana hesap, çalışan, aile) ana sayfaya yönlenir.
export default function MyAttendance() {
  useT();
  const kind = useKind();
  const router = useRouter();
  const allowed = isAthleteSide(kind);
  useEffect(() => {
    if (kind && !allowed) router.replace("/");
  }, [kind, allowed, router]);
  if (!allowed) return null;
  return <Attendance kind={kind} />;
}

function Attendance({ kind }) {
  const { recs, err } = useMyAttendance(kind);
  const parent = kind === "parent";
  // Koyu zemin sayfanın altına da (ana sayfadaki gibi body.sh-body)
  useEffect(() => {
    document.body.classList.add("sh-body");
    return () => document.body.classList.remove("sh-body");
  }, []);

  return (
    <main data-theme="dark" className={`sh ya-sh dz dzp ${liveHead.variable}`}>
      <header className="sh-top">
        <BackLink href="/" aria-label={tr("Geri")} data-press className="sh-rb">
          <Icon name="back" className="size-5" />
        </BackLink>
        <h1 className="sh-date m-0">{parent ? tr("Yoklama") : tr("Yoklamam")}</h1>
        <span className="w-10 shrink-0" />
      </header>
      {!recs ? (
        <Loading className="py-10" />
      ) : recs.length ? (
        <div className="ya-g">
          {recs.map((r) => (
            <div key={r.id} className="ya-col">
              {parent && <h2 className="sh-c ya-kid">{r.name}</h2>}
              <Card rec={r} />
            </div>
          ))}
        </div>
      ) : (
        <p className="ya-none mt-10 text-center">{err || tr("Henüz yoklama bilgisi yok.")}</p>
      )}
    </main>
  );
}

// Canlı veli takvimi (Seyhun 2026-12-01; örnek project-files/veli-takvim-sayfa/ornek.html): kulübün sitesinde
// (dikiliyelken.com/takvim?k=…) açılan, herkesin giriş yapmadan baktığı takvimin verisi. Sunucu (api/veli-takvim) üretir.
// Yalnız velinin göreceği şeyler girer: antrenman, yarışın kendisi, tatil (resmi + takvimdeki "Tatil" planları), fitness haftası.
// Kişisel planlar, görevler, notlar, kişi adları girmez. Saf modül (testlerde de kullanılır).
import { holidaysIn } from "./tatiller.js";
import { audLabel } from "./kimler.js";
import { cleanHide, isRacePlan, parentEvents, parentTrainings, realDates, shiftDay, shownEvents, trainLabel } from "./veliTakvimi.js";

const hm = (t) => (/^\d{1,2}:\d{2}/.test(t || "") ? t.slice(0, 5).padStart(5, "0") : "");
const S = (v, n = 80) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const ymPlus = (ym, n) => {
  const [y, m] = ym.split("-").map(Number);
  const k = y * 12 + m - 1 + n;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`;
};
const isHolPlan = (p) => (p?.cat || p?.category) === "Tatil" && p.status !== "cancelled" && !!p.date;

// Aylar: bu aydan başlar, antrenman ya da yarış olan son aya kadar (en az 3, en çok 12 ay)
export function liveMonths(plans = [], today, real = {}) {
  const first = today.slice(0, 7);
  let last = ymPlus(first, 2);
  const max = ymPlus(first, 11);
  for (const p of plans) {
    if (p.status === "cancelled" || !p.date) continue;
    const r = isRacePlan(p, plans) ? realDates(p, real) : null;
    const end = (r ? r.endDate || r.date : p.date).slice(0, 7);
    const ev = ["Kamp", "Toplantı"].includes(p.cat || p.category);
    const e2 = ev && p.endDate > p.date ? p.endDate.slice(0, 7) : end;
    if ((r || ev || parentTrainings([p], [p.date.slice(0, 7)]).length || isHolPlan(p)) && e2 > last && e2 <= max) last = e2;
  }
  const out = [];
  for (let m = first; m <= last; m = ymPlus(m, 1)) out.push(m);
  return out;
}

// Tatiller: resmi + kendi "Tatil" planların (aynı güne düşerse adlar birleşir)
export function liveHolidays(plans = [], from, to) {
  const map = new Map(holidaysIn(from, to).map((h) => [h.date, { date: h.date, name: h.name, ...(h.half ? { half: true } : {}) }]));
  for (const p of plans.filter(isHolPlan)) {
    const end = p.endDate && p.endDate >= p.date ? p.endDate : p.date;
    for (let d = p.date < from ? from : p.date; d <= end && d <= to; d = shiftDay(d, 1)) {
      const name = S(p.title, 40) || "Tatil";
      const o = map.get(d);
      map.set(d, o ? { date: d, name: o.name.includes(name) ? o.name : `${o.name} · ${name}` } : { date: d, name });
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Sayfanın bütün verisi
export function liveCalendar({ plans = [], today, real = {}, title = "", note = "", fit = null, club = null, hide: hide0 = [] }) {
  // Kapatılan türler (PDF hazırla'da seçilir, linkle saklanır) sayfaya hiç gönderilmez
  const hide = cleanHide(hide0);
  const months = liveMonths(plans, today, real);
  const from = `${months[0]}-01`;
  const to = shiftDay(`${ymPlus(months.at(-1), 1)}-01`, -1);
  const trainings = (hide.includes("Antrenman") ? [] : parentTrainings(plans, months)).map((p) => ({
    date: p.date,
    time: hm(p.time),
    end: hm(p.endTime),
    title: S(p.title) || "Antrenman",
    place: S(p.place),
    aud: trainLabel(p.aud),
  }));
  // Yarış, kamp, toplantı (kind; Seyhun 2026-12-17): sitede kendi renginde. Alan adı eski sayfayla uyumlu kalsın diye "races"
  const races = shownEvents(parentEvents(plans, months, null, real), hide).map((r) => ({ from: r.date, to: r.endDate || r.date, kind: r.kind, time: r.kind === "Toplantı" ? hm(r.time) : "", title: S(r.title) || r.kind, place: S(r.place), aud: r.aud ? audLabel(r.aud) : "" }));
  const groups = [...new Set(trainings.map((t) => t.aud))];
  return {
    today,
    title: S(title, 40),
    note: S(note, 300),
    club: club ? { name: S(club.name), web: S(club.web), phone: S(club.phone, 30) } : null,
    months,
    groups: [...groups.filter((g) => g === "Antrenman"), ...groups.filter((g) => g !== "Antrenman").sort((a, b) => a.localeCompare(b, "tr"))],
    trainings,
    races,
    holidays: hide.includes("Tatil") ? [] : liveHolidays(plans, from, to),
    fit: fit?.days?.length ? { title: S(fit.title, 60), days: fit.days.map((d) => ({ dow: d.dow, name: S(d.name, 60), main: !!d.main })) } : null,
  };
}

// Yoklamam dönemleri (Seyhun 2026-11-29): Ay · 1 yıl · 2 yıl. Saf hesap, veri tek belgedeki `att` haritası ({ "YYYY-AA-GG": "present" | "absent" | "excused" }).

// ym ("YYYY-AA") dahil geriye n ay, eskiden yeniye
export function monthsBack(ym, n) {
  const [y, m] = ym.split("-").map(Number);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

// Ay ay sayılar ve toplam: { months: [{ ym, present, absent, excused }], total: { present, absent, excused }, max }
export function attPeriod(att = {}, ym, n) {
  const yms = monthsBack(ym, n);
  const idx = Object.fromEntries(yms.map((k, i) => [k, i]));
  const months = yms.map((k) => ({ ym: k, present: 0, absent: 0, excused: 0 }));
  for (const [d, v] of Object.entries(att || {})) {
    const i = idx[d.slice(0, 7)];
    if (i != null && months[i][v] != null) months[i][v]++;
  }
  const total = { present: 0, absent: 0, excused: 0 };
  for (const m of months) for (const s of Object.keys(total)) total[s] += m[s];
  const max = Math.max(0, ...months.map((m) => m.present + m.absent + m.excused));
  return { months, total, max };
}

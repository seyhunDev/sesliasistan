// Örnek kulüp verisi (yalnız örnek adlar; gerçek kişi yok). Her akış bu tohumla başlar.
import { SIFRE } from "./kur.mjs";
const ymd = (d) => d.toISOString().slice(0, 10);
export const ANTRENOR = { email: "antrenor@ornek.local", ad: "Deniz Kaya" };
export function ornekKulup(now = new Date()) {
  const gun = (k) => ymd(new Date(now.getTime() + k * 864e5));
  const who = { ownerId: "{owner}", createdByUid: "{owner}", assignees: [], people: ["{owner}"], createdAt: now, createdBy: { name: ANTRENOR.ad }, src: "manual", cat: "Genel" };
  const plan = (id, title, date, time, place = "Didim") => ({ path: `orgs/{owner}/plans/${id}`, data: { ...who, title, date, endDate: "", time, allDay: !time, durationMin: time ? 90 : null, tz: "Europe/Istanbul", timeSource: time ? "user" : "none", place, status: "planned" } });
  const sporcu = (id, ad, yelken, sinif = "Optimist") => ({ path: `orgs/{owner}/athletes/${id}`, data: { studentName: ad, sailNo: yelken, boatClass: sinif, status: "active", currentClassId: "", currentCoachId: "", createdAt: now } });
  return {
    users: [{ key: "owner", email: ANTRENOR.email, password: SIFRE, name: ANTRENOR.ad, doc: { name: ANTRENOR.ad, email: ANTRENOR.email, role: "owner", orgId: "{owner}", sport: "sailing", onboarded: true, introV: 99, tourDone: true, clubAsked: true, createdAt: now } }],
    docs: [
      sporcu("s1", "Deniz Ak", "1302"), sporcu("s2", "Ece Yıldız", "1287"), sporcu("s3", "Ada Su", "305"),
      plan("p1", "Optimist antrenmanı", gun(0), "16:00"), plan("p2", "ILCA antrenmanı", gun(1), "15:30"), plan("p3", "Kulüp toplantısı", gun(2), "19:00", "Kulüp evi"),
      { path: "orgs/{owner}/notes/n1", data: { ...who, title: "Yelken bezleri", body: "Kışlık bezleri depoya kaldır", tags: [], planId: null } },
      { path: "orgs/{owner}/tasks/t1", data: { ...who, title: "Botların bakımı", due: gun(0), done: false, doneAt: null, planId: null } },
    ],
  };
}

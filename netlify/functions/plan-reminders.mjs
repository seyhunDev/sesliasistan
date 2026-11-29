// Plan hatırlatmaları ve günlük özet: Netlify bunu 5 dakikada bir çalıştırır.
// Hatırlatması açık kullanıcıların yaklaşan planlarına bakar, zamanı gelenler için telefona bildirim gönderir.
// Gerekli ortam değişkenleri: FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY (hizmet hesabından), NEXT_PUBLIC_FIREBASE_PROJECT_ID,
// NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
import webpush from "web-push";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, Filter, getFirestore } from "firebase-admin/firestore";
import { dueReminders, heardOf, localNow, planRemind, reminderText, remindKey, remindRecipients } from "../../src/lib/reminders.js";
import { due, eveningText, morningText } from "../../src/lib/summary.js";
import { WIND_KN, birthdayText, isMonday, weeklyText, windAlert, windRows, windUrl } from "../../src/lib/notifyExtra.js";
import { mailDigestText } from "../../src/lib/bankSheet.js";
import { movementsOf } from "../../src/lib/mailBoard.js";
import { MAIL_ROWS, sheetsFromRaw, xlsxOf } from "../../src/lib/mailParse.js";
import { duesText, runAutoDues } from "../../src/lib/duesAuto.js";
import { invoiceText, runAutoInvoices } from "../../src/lib/invoices.js";
import { garantiText, runGaranti } from "../../src/lib/garanti.js";
import { garantiAi } from "../../src/lib/ai/garantiAi.js";
import { ownerText, pastDue, unpaidRoster } from "../../src/lib/duesRemind.js";
import { cleanEmail, cleanKey } from "../../src/lib/pemKey.js";
import { recordInbox } from "../../src/lib/inbox.js";
import { sendDevice } from "../../src/lib/server/sendDevice.js";
import { watch, watchTime } from "../../src/lib/server/watchdog.js";
import { testDue } from "../../src/lib/pushTest.js";
import { missTest, sendTest } from "../../src/lib/server/pushTestSend.js";
import { attRemindDue, attRemindText, sunsetHM } from "../../src/lib/attRemind.js";
import { allowNotify, planCat } from "../../src/lib/notifyRules.js";

// Sporcuya hazırlanan fitness antrenmanı (fit.for başka kişi): ana hesaba hatırlatma/özet gitmez, yalnız sporcuya
const others = (p, uid) => !!p.fit?.for && p.fit.for !== uid;

// Bildirim kutusuna yazar (ana sayfadaki "Bildirimler") ve simgedeki sayıyı ekler (lib/inbox)
const withBadge = async (db, uid, msg) => JSON.stringify({ ...msg, badge: await recordInbox(db, uid, msg) });

export const config = { schedule: "*/5 * * * *" };

// Okuma tasarrufu: bildirimle ilgili kullanıcılar her çalışmada tek sorguyla bir kez okunur (önceden 7 ayrı sorgu,
// aynı kişi her birinde yeniden okunuyordu). Kulübün plan/görev sorguları da çalışma boyunca paylaşılır.
const NOTIFY_FIELDS = ["summaryAt", "eveningAt", "birthdayAt", "windAt", "weeklyAt", "duesAt", "attAt", "pushTestAt"];
const hasAt = (d, k) => typeof d[k] === "string" && d[k] > "";
async function notifyUsers(db) {
  const users = db.collection("users");
  try {
    const s = await users
      .where(Filter.or(Filter.where("reminders.on", "==", true), Filter.where("mailPending", "==", true), ...NOTIFY_FIELDS.map((k) => Filter.where(k, ">", ""))))
      .get();
    return s.docs;
  } catch (e) {
    // VEYA sorgusu reddedilirse eski yol: alan başına ayrı sorgu
    console.warn("[reminders] tek sorgu olmadı:", e.message);
    const snaps = await Promise.all([users.where("reminders.on", "==", true), users.where("mailPending", "==", true), ...NOTIFY_FIELDS.map((k) => users.where(k, ">", ""))].map((q) => q.get()));
    return [...new Map(snaps.flatMap((x) => x.docs).map((d) => [d.id, d])).values()];
  }
}
// Aynı sorgu bir çalışmada bir kez: anahtar -> Promise<QuerySnapshot>
function shared() {
  const m = new Map();
  return (key, q) => {
    if (!m.has(key)) m.set(key, q.get());
    return m.get(key);
  };
}

const addDays = (date, n) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function sendDueReminders() {
  const env = process.env;
  const pub = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = env.VAPID_PRIVATE_KEY;
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY || !projectId || !pub || !priv) {
    console.warn("[reminders] ayar eksik: FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY / VAPID anahtarları");
    return new Response("ayar eksik", { status: 200 });
  }
  if (!getApps().length) {
    // Özel anahtar tek satır ("\n" ile) ya da çok satır girilmiş olabilir
    initializeApp({ credential: cert({ projectId, clientEmail: cleanEmail(env.FIREBASE_CLIENT_EMAIL), privateKey: cleanKey(env.FIREBASE_PRIVATE_KEY) }) });
  }
  const db = getFirestore();
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:bildirim@sesliasistan.app", pub, priv);

  // Çalıştığı görünsün (Ayarlar › Testler › Bildirim testi): başlangıç ve bitiş zamanı; bitiş yoksa yarıda kalmıştır
  const beat = db.collection("system").doc("scheduler");
  await beat.set({ start: new Date().toISOString() }, { merge: true }).catch(() => {});
  // Nöbet (lib/server/watchdog.js): yarım saatte bir yarış sitesi taramasına bakar
  if (watchTime(5)) await watch(db, "raceSite", { recordInbox, sendDevice }).catch((e) => console.warn("[nöbet]", e.message));
  const all = await notifyUsers(db);
  const q = shared();
  let sent = 0;
  for (const u of all.filter((x) => x.data().reminders?.on === true)) {
    const { reminders = {}, push = {}, role, orgId } = u.data();
    const subs = Object.entries(push);
    if (!subs.length) continue;
    const lead = Number(reminders.lead) || 60;
    const tz = reminders.tz || "Europe/Istanbul";
    const today = localNow(tz).date;
    // Bugünden 2 gün sonrasına kadar olan planlar ("1 gün önce" hatırlatması için yarın ve öbür gün).
    // Çalışan yalnızca kendisini ilgilendiren (people listesinde olduğu) planlar için bildirim alır.
    const oid = orgId || u.id;
    const snap = await q(`near:${oid}:${today}`, db.collection("orgs").doc(oid).collection("plans").where("date", ">=", today).where("date", "<=", addDays(today, 2)));
    // Sporcuya yalnız antrenman ve kendi fitness planı (lib/notifyRules)
    const plans = snap.docs
      .map((d) => ({ ...d.data(), id: d.id }))
      .filter((p) => p.status !== "cancelled" && !p.done && planRemind(p) === null && (role !== "staff" || (p.people || []).includes(u.id) || heardOf(p).includes(u.id)) && !others(p, u.id) && allowNotify(u.data(), planCat(p)));
    for (const p of dueReminders(plans, { lead, tz, uid: u.id })) {
      const payload = await withBadge(db, u.id, reminderText(p, lead, { tz }));
      await Promise.all(
        subs.map(async ([key, sub]) => {
          try {
            await sendDevice(sub, payload, { TTL: 3600 });
            sent++;
          } catch (e) {
            // Telefon aboneliği bitmiş (uygulama silinmiş / izin kaldırılmış): kaydı temizle
            if (e.statusCode === 404 || e.statusCode === 410) await u.ref.update({ [`push.${key}`]: FieldValue.delete() });
            else console.error("[reminders] gönderilemedi:", e.statusCode, e.body || e.message);
          }
        }),
      );
      await snap.docs.find((d) => d.id === p.id).ref.update({ [`reminded.${u.id}`]: remindKey(p, lead) });
    }
  }
  const own = await sendPlanReminders(db, all, q).catch((e) => (console.error("[plana özel hatırlatma]", e.message), 0));
  const summaries = await sendSummaries(db, all, q).catch((e) => (console.error("[summary]", e.message), 0));
  const mails = await sendMailDigests(db, all).catch((e) => (console.error("[mail]", e.message), 0));
  const extras = await sendExtras(db, all, q).catch((e) => (console.error("[extras]", e.message), 0));
  const dues = await sendDuesRemind(db, all).catch((e) => (console.error("[aidat hatırlatma]", e.message), 0));
  const att = await sendAttRemind(db, all, q).catch((e) => (console.error("[yoklama hatırlatma]", e.message), 0));
  const tests = await sendPushTests(db, all).catch((e) => (console.error("[bildirim testi]", e.message), 0));
  console.log(`[reminders] ${all.length} kullanıcı, ${sent} bildirim, ${own} plana özel, ${summaries} özet, ${mails} mail, ${extras} ek, ${dues} aidat, ${att} yoklama, ${tests} deneme`);
  await beat.set({ end: new Date().toISOString(), line: `${all.length} kişi, ${sent + own} hatırlatma, ${tests} deneme` }, { merge: true }).catch(() => {});
  return new Response(`ok ${sent} ${own} ${summaries} ${mails} ${extras} ${dues} ${att} ${tests}`);
}

// Bildirim testi (lib/pushTest): zamanı gelen deneme kayıtları. Hatırlatma denemesi gerçek hatırlatma kuralıyla,
// 30 sn denemeleri bekleyen işlev göndermediyse burada gider. Kişi belgesi zaten okundu (pushTestAt), ek okuma yok.
async function sendPushTests(db, all) {
  let n = 0;
  const now = new Date();
  for (const u of all) {
    const tests = u.data().pushTests;
    if (!u.data().pushTestAt || !tests) continue;
    for (const [id, t] of Object.entries(tests)) {
      const due = testDue(t, now);
      if (due === "gone") await missTest(db, u.id, id, tests);
      else if (due) n += await sendTest(db, u.id, id, "zamanlayıcı", now);
    }
  }
  return n;
}

// Plana özel hatırlatma (plan formundaki "Hatırlat"): kişinin kendi hatırlatma ayarından bağımsız, planın sorumlularına
// ve ana hesaba gider. Plan sorgusu yukarıdakiyle paylaşılır (ek okuma yok); yalnız hatırlatılacak kişi bildirim kullanıcıları
// arasında değilse onun belgesi okunur. Gitmezse nedeni planda (remindFail.<kişi>) durur, plan ekranında görünür.
async function sendPlanReminders(db, all, q) {
  let n = 0;
  const byId = new Map(all.map((d) => [d.id, d]));
  const orgs = [...new Set(all.map((d) => d.data().orgId || d.id))];
  for (const oid of orgs) {
    const tz0 = byId.get(oid)?.data().reminders?.tz || "Europe/Istanbul";
    const today = localNow(tz0).date;
    const snap = await q(`near:${oid}:${today}`, db.collection("orgs").doc(oid).collection("plans").where("date", ">=", today).where("date", "<=", addDays(today, 2)));
    for (const doc of snap.docs) {
      const p = { ...doc.data(), id: doc.id };
      const lead = planRemind(p);
      if (!lead || p.status === "cancelled" || p.done) continue;
      for (const uid of remindRecipients(p, oid)) {
        let u = byId.get(uid);
        const tz = u?.data().reminders?.tz || tz0;
        if (!dueReminders([p], { lead, tz, uid }).length) continue;
        if (!u) {
          u = await db.collection("users").doc(uid).get();
          if (u.exists) byId.set(uid, u);
        }
        const d = u.exists ? u.data() : null;
        // Bu kişi bu planın türünü almıyor (veliye antrenman, sporcuya yarış planı…): gönderilmez, "gitmedi" de yazılmaz
        if (d && !allowNotify(d, planCat(p))) {
          await doc.ref.update({ [`reminded.${uid}`]: remindKey(p, lead), [`remindFail.${uid}`]: FieldValue.delete() });
          continue;
        }
        const subs = Object.entries(d?.push || {});
        let ok = 0;
        let why = !d ? "account" : !subs.length ? "device" : "";
        if (subs.length) {
          const payload = await withBadge(db, uid, reminderText(p, lead, { tz }));
          let err = "";
          await Promise.all(
            subs.map(async ([key, sub]) => {
              try {
                await sendDevice(sub, payload, { TTL: 3600 });
                ok++;
              } catch (e) {
                if (e.statusCode === 404 || e.statusCode === 410) await u.ref.update({ [`push.${key}`]: FieldValue.delete() });
                else err = String(e.statusCode || e.message || "hata");
              }
            }),
          );
          if (!ok) why = err ? "error" : "device";
        }
        n += ok;
        await doc.ref.update({
          [`reminded.${uid}`]: remindKey(p, lead),
          [`remindFail.${uid}`]: ok ? FieldValue.delete() : { why, at: Date.now() },
        });
      }
    }
  }
  return n;
}

// Günlük özetler: sabah (o gün, istenirse yarın da) ve akşam (ertesi gün); her biri günde bir kez
async function sendSummaries(db, all, q) {
  let n = 0;
  // Sporcu ve veli günlük özet almaz (lib/notifyRules)
  for (const u of all.filter((x) => (hasAt(x.data(), "summaryAt") || hasAt(x.data(), "eveningAt")) && allowNotify(x.data(), "summary"))) {
    const d = u.data();
    const subs = Object.entries(d.push || {});
    if (!subs.length) continue;
    const tz = d.reminders?.tz || "Europe/Istanbul";
    const today = localNow(tz).date;
    const nowHM = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    const morning = due(d.summaryAt, d.summarySent, today, nowHM);
    const evening = due(d.eveningAt, d.eveningSent, today, nowHM);
    if (!morning && !evening) continue;
    const oid = d.orgId || u.id;
    const org = db.collection("orgs").doc(oid);
    const staff = d.role === "staff";
    const mine = (x) => (!staff || (x.people || []).includes(u.id)) && !others(x, u.id);
    const [p, t] = await Promise.all([
      q(`plans:${oid}:${today}`, org.collection("plans").where("date", ">=", addDays(today, -14))),
      q(`tasks:${oid}`, org.collection("tasks").where("done", "==", false)),
    ]);
    const data = { plans: p.docs.map((x) => x.data()).filter((x) => mine(x) && x.status !== "cancelled" && !x.done), tasks: t.docs.map((x) => x.data()).filter(mine), today, uid: u.id, name: d.name };
    const send = async (msg, tag) => {
      const payload = await withBadge(db, u.id, { ...msg, tag, url: "/plans" });
      await Promise.all(
        subs.map(async ([key, sub]) => {
          try {
            await sendDevice(sub, payload, { TTL: 3 * 3600 });
            n++;
          } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 410) await u.ref.update({ [`push.${key}`]: FieldValue.delete() });
          }
        }),
      );
    };
    if (morning) {
      await send(morningText({ ...data, withTomorrow: !!d.summaryTomorrow }), `summary-${today}`);
      await u.ref.update({ summarySent: today });
    }
    if (evening) {
      await send(eveningText(data), `evening-${today}`);
      await u.ref.update({ eveningSent: today });
    }
  }
  return n;
}

// Ek bildirimler (Ayarlar › Günlük özetler): doğum günü, rüzgâr uyarısı, pazartesi haftalık özet; her biri günde bir kez
const DIKILI = { lat: 39.0717, lon: 26.8886 };
async function sendExtras(db, all, q) {
  // Sporcu ve veli bunları almaz (lib/notifyRules)
  const users = all.filter((x) => ["birthdayAt", "windAt", "weeklyAt"].some((k) => hasAt(x.data(), k)) && allowNotify(x.data(), "extra"));
  const winds = new Map(); // konum -> bugünün saatleri (her çalışmada bir kez indirilir)
  let n = 0;
  for (const u of users) {
    const d = u.data();
    const subs = Object.entries(d.push || {});
    if (!subs.length) continue;
    const tz = d.reminders?.tz || "Europe/Istanbul";
    const today = localNow(tz).date;
    const nowHM = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    const bday = due(d.birthdayAt, d.birthdaySent, today, nowHM);
    const wind = due(d.windAt, d.windSent, today, nowHM);
    const weekly = isMonday(today) && due(d.weeklyAt, d.weeklySent, today, nowHM);
    if (!bday && !wind && !weekly) continue;
    const orgId = d.orgId || u.id;
    const org = db.collection("orgs").doc(orgId);
    const staff = d.role === "staff";
    const mine = (x) => (!staff || (x.people || []).includes(u.id)) && !others(x, u.id);
    const send = async (msg, tag, url = "/") => {
      const payload = await withBadge(db, u.id, { ...msg, tag, url });
      await Promise.all(
        subs.map(async ([key, sub]) => {
          try {
            await sendDevice(sub, payload, { TTL: 3 * 3600 });
            n++;
          } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 410) await u.ref.update({ [`push.${key}`]: FieldValue.delete() });
          }
        }),
      );
    };
    if (bday) {
      // Doğum günleri kişiye özel: yalnız kişinin kendi eklediği kayıtlar
      const s = await org.collection("birthdays").where("createdByUid", "==", u.id).get();
      const msg = birthdayText(s.docs.map((x) => x.data()), today);
      if (msg) await send(msg, `birthday-${today}`, "/birthdays");
      await u.ref.update({ birthdaySent: today });
    }
    if (wind || weekly) {
      const [p, t] = await Promise.all([
        q(`plans:${orgId}:${today}`, org.collection("plans").where("date", ">=", addDays(today, -14))),
        weekly ? q(`tasks:${orgId}`, org.collection("tasks").where("done", "==", false)) : null,
      ]);
      const plans = p.docs.map((x) => ({ ...x.data(), id: x.id })).filter((x) => mine(x) && x.status !== "cancelled" && !x.done);
      if (wind) {
        const place = d.weatherPlace && Number.isFinite(+d.weatherPlace.lat) ? d.weatherPlace : DIKILI;
        const key = `${(+place.lat).toFixed(2)},${(+place.lon).toFixed(2)}`;
        if (!winds.has(key)) {
          const res = await fetch(windUrl(place), { signal: AbortSignal.timeout(10000) }).catch(() => null);
          winds.set(key, res?.ok ? windRows(await res.json(), today) : null);
        }
        const rows = winds.get(key);
        if (rows) {
          const msg = windAlert({ rows, plans, today, kn: Number(d.windKn) || WIND_KN });
          if (msg) await send(msg, `wind-${today}`, msg.url || "/plans");
          await u.ref.update({ windSent: today });
        }
      }
      if (weekly) {
        const tasks = t.docs.map((x) => x.data()).filter(mine);
        await send(weeklyText({ plans, tasks, today, uid: u.id, name: d.name }), `weekly-${today}`, "/calendar");
        await u.ref.update({ weeklySent: today });
      }
    }
  }
  return n;
}

// Aidat hatırlatması (ana hesap): son ödeme günü geçince ertesi sabah bir kez "Aidat: N sporcu ödemedi" (duesRemind.js).
// Okuma: günde en çok bir kez aidat ayarı, ayda bir kez ay kaydı. Velilere kendiliğinden gitmez; ana hesap Aidatlar'dan gönderir.
async function sendDuesRemind(db, all) {
  let n = 0;
  for (const u of all.filter((x) => hasAt(x.data(), "duesAt") && (x.data().role === "owner" || !x.data().orgId || x.data().orgId === x.id))) {
    const d = u.data();
    const subs = Object.entries(d.push || {});
    if (!subs.length) continue;
    const tz = d.reminders?.tz || "Europe/Istanbul";
    const today = localNow(tz).date;
    const ym = today.slice(0, 7);
    const nowHM = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    if (d.duesSent === ym || !due(d.duesAt, d.duesChecked, today, nowHM)) continue;
    await u.ref.update({ duesChecked: today });
    const dues = db.collection("orgs").doc(u.id).collection("dues");
    const cfg = (await dues.doc("settings").get()).data();
    if (!cfg?.fee || !pastDue(today, cfg)) continue;
    const msg = ownerText(unpaidRoster(cfg, (await dues.doc(ym).get()).data() || {}, ym), ym);
    if (msg) {
      const payload = await withBadge(db, u.id, { ...msg, tag: `dues-remind-${ym}`, url: "/dues" });
      await Promise.all(
        subs.map(async ([key, sub]) => {
          try {
            await sendDevice(sub, payload, { TTL: 6 * 3600 });
            n++;
          } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 410) await u.ref.update({ [`push.${key}`]: FieldValue.delete() });
          }
        }),
      );
    }
    await u.ref.update({ duesSent: ym });
  }
  return n;
}

// Yoklama hatırlatması (ana hesap; Ayarlar › Günlük özetler › Yoklama hatırlatması, users.attAt "on"): bugün antrenman varsa
// ve bugünün yoklaması bu uygulamada girilmediyse (users.attLast, uygulama yazar) antrenman bitince, bitiş saati yoksa gün batımında
// bir kez bildirim (lib/attRemind.js). Okuma: bugünün planları, diğer bildirimlerle paylaşılan sorgu.
async function sendAttRemind(db, all, q) {
  let n = 0;
  for (const u of all.filter((x) => x.data().attAt === "on" && (x.data().role === "owner" || !x.data().orgId || x.data().orgId === x.id))) {
    const d = u.data();
    const subs = Object.entries(d.push || {});
    if (!subs.length) continue;
    const tz = d.reminders?.tz || "Europe/Istanbul";
    const today = localNow(tz).date;
    if (d.attRemindSent === today || d.attLast === today) continue;
    const nowHM = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    const org = db.collection("orgs").doc(u.id);
    const snap = await q(`plans:${u.id}:${today}`, org.collection("plans").where("date", ">=", addDays(today, -14)));
    const plans = snap.docs.map((x) => x.data());
    const place = d.weatherPlace && Number.isFinite(+d.weatherPlace.lat) ? { lat: +d.weatherPlace.lat, lon: +d.weatherPlace.lon } : DIKILI;
    if (!attRemindDue({ plans, today, nowHM, sunset: sunsetHM(today, place, tz), sent: d.attRemindSent, taken: d.attLast })) continue;
    const msg = attRemindText(plans, today);
    const payload = await withBadge(db, u.id, msg);
    await Promise.all(
      subs.map(async ([key, sub]) => {
        try {
          await sendDevice(sub, payload, { TTL: 4 * 3600 });
          n++;
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) await u.ref.update({ [`push.${key}`]: FieldValue.delete() });
        }
      }),
    );
    await u.ref.update({ attRemindSent: today });
  }
  return n;
}

// Gelen banka mailleri (Gmail betiği doğrudan veritabanına yazar, users.mailPending'i işaretler): son mailden 8 dakika sonra hepsi tek bildirimde (sabah 11'deki 3 hesap özeti gibi).
// Betik Gmail'e 5 dakikada bir baktığı için bekleme bundan uzun: aynı anda gelenler ayrı bildirime bölünmez.
const MAIL_QUIET = 8 * 60e3;
async function sendMailDigests(db, all) {
  let n = 0;
  for (const u of all.filter((x) => x.data().mailPending === true)) {
    const d = u.data();
    if (Date.now() - Date.parse(d.mailLastAt || 0) < MAIL_QUIET) continue;
    const snap = await db.collection("orgs").doc(u.id).collection("mails").where("notified", "==", false).get();
    if (!snap.empty) {
      // Excel ekleri tabloya çevrilir, ham ek silinir (/api/mail/push ile aynı)
      const mails = await Promise.all(
        snap.docs.map(async (x) => {
          const m = x.data();
          if (!m.raw?.length) return m;
          const read = sheetsFromRaw(m.raw, xlsxOf(await import("xlsx")), MAIL_ROWS);
          const sheets = read.length || !m.sheets ? read : m.sheets;
          await x.ref.update({ sheets, raw: FieldValue.delete() }).catch(() => {});
          return { ...m, sheets };
        }),
      );
      // Sporcu aidatı geldiyse kendiliğinden yazılır; bildirim aidatı söyler (duesAuto.js)
      const io = {
        get: async (path) => (await db.doc(path).get()).data() || null,
        set: (path, fields) => db.doc(path).set(fields, { merge: true }),
      };
      const dues = duesText(await runAutoDues(io, u.id, mails).catch((e) => (console.error("[aidat]", e.message), null)));
      // Açık faturaya uyan giden ödeme varsa fatura ödendi yazılır (invoices.js)
      const inv = invoiceText(await runAutoInvoices(io, u.id, movementsOf(mails)).catch((e) => (console.error("[fatura]", e.message), null)));
      // Garanti kart harcaması mailleri ödeme bekleyen fiş olur (garanti.js)
      const withIds = snap.docs.map((x, i) => ({ id: x.id, ...mails[i] }));
      const card = garantiText(await runGaranti({ ...io, ai: garantiAi }, u.id, withIds, d.cardScope).catch((e) => (console.error("[garanti]", e.message), null)));
      const tag = snap.docs[0].id;
      const payload = await withBadge(
        db,
        u.id,
        dues
          ? { ...dues, ...(inv || card ? { body: [dues.body, inv?.title, card?.title].filter(Boolean).join(" · ") } : {}), tag: `dues-${tag}`, url: "/dues" }
          : inv
            ? { ...inv, ...(card ? { body: `${inv.body} · ${card.title}` } : {}), tag: `inv-${tag}`, url: "/invoices" }
            : card
              ? { ...card, tag: `card-${tag}`, url: "/receipts" }
              : { ...mailDigestText(mails), tag: `mail-${tag}`, url: "/mail" },
      );
      await Promise.all(
        Object.entries(d.push || {}).map(async ([key, sub]) => {
          try {
            await sendDevice(sub, payload, { TTL: 6 * 3600 });
            n++;
          } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 410) await u.ref.update({ [`push.${key}`]: FieldValue.delete() });
          }
        }),
      );
      const batch = db.batch();
      snap.docs.forEach((x) => batch.update(x.ref, { notified: true }));
      await batch.commit();
    }
    // Bu arada yeni mail geldiyse (belge değiştiyse) işaret kalır, bir sonraki turda gönderilir
    await u.ref.update({ mailPending: false }, { lastUpdateTime: u.updateTime }).catch(() => {});
  }
  return n;
}

export default sendDueReminders;

// Bildirim testi: ana hesap, çalışan, sporcu, veli ve aile hesaplarına giden bildirimler (npm run test:bildirim).
// Gerçek sunucu kodu (/api/notify, pushSend, bildirim kutusu, 5 dakikalık zamanlayıcı) sahte Firestore ve sahte
// telefonlarla çalışır (taklit-sunucu.mjs). Hiçbir yere bağlanmaz, gerçek veriye dokunmaz, kimseye bildirim gitmez.
// Senaryolar insanların gerçek davranışına göre: görev verme, birinin kayıt eklemesi, mesajlaşma, sessize alma,
// sohbet açıkken yazma, iptal, tamamlama, yoklama, aidat, fitness programı, fiş, uygulamayı silen telefon, yanlış anahtar,
// aynı telefonu iki hesapta kullanma, hesabı ya da telefonu olmayan kişi, hatırlatmanın iki kez gitmemesi.
import { suite } from "./ortak.mjs";

// Sahte ortam değerleri (gerçek anahtar değil; yalnız "ayar var mı" denetimi geçsin diye)
Object.assign(process.env, {
  FIREBASE_CLIENT_EMAIL: "test@ornek.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test-proje",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "test-acik-anahtar",
  VAPID_PRIVATE_KEY: "test-ozel-anahtar",
});

const F = (globalThis.__fake ||= { store: new Map(), sent: [], fail: {}, apps: [] });
const { ts, clone } = await import("../taklit-sunucu.mjs");
const { POST } = await import("@/app/api/notify/route");
const inbox = await import("@/lib/inbox");
const sched = (await import("../../../netlify/functions/plan-reminders.mjs")).default;

const { group } = suite("bildirim");
const quiet = (fn) => async (...a) => {
  const e = console.error, l = console.log;
  console.error = console.log = () => {};
  try {
    return await fn(...a);
  } finally {
    console.error = e;
    console.log = l;
  }
};
const call = quiet(async (uid, body) => (await POST({ uid, json: async () => body })).body);
const run = quiet(async () => (await sched()).text());
const get = (p) => F.store.get(p);
const put = (p, d) => F.store.set(p, clone(d));
const to = (e) => F.sent.filter((x) => x.to === e);
const sentTo = (e) => to(e).length;
const nowIso = () => new Date().toISOString();

// Kişiler: ana hesap Seyhun; Ali çalışan; Mete sporcu (Android telefon); Ayşe veli; Eda aile; Kaan çalışan (telefon kaydı yok);
// "ikinci" ana hesabın telefonunu kullanan deneme hesabı; "yok" uygulamada hesabı olmayan kişi.
function reset() {
  F.store.clear();
  F.sent.length = 0;
  for (const k of Object.keys(F.fail)) delete F.fail[k];
  const staff = (name, kind, push) => ({ role: "staff", orgId: "own", name, kind, push });
  put("users/own", { role: "owner", name: "Seyhun", reminders: { on: true, lead: 60 }, push: { "k-own": { endpoint: "e-own", keys: {} } } });
  put("users/ali", staff("Ali", "staff", { "k-ali": { endpoint: "e-ali", keys: {} } }));
  put("users/mete", staff("Mete", "athlete", { "k-mete": { fcm: "t-mete", app: "android" } }));
  put("users/veli", staff("Ayşe", "parent", { "k-veli": { endpoint: "e-veli", keys: {} } }));
  put("users/es", staff("Eda", "family", { "k-es": { endpoint: "e-es", keys: {} } }));
  put("users/kisi", staff("Kaan", "staff", {}));
  put("users/ikinci", staff("Deneme", "staff", { "k-own": { endpoint: "e-own", keys: {} } }));
  for (const [id, kind] of [["ali", "staff"], ["mete", "athlete"], ["veli", "parent"], ["es", "family"], ["kisi", "staff"]]) put(`orgs/own/members/${id}`, { kind });
}

const rows = {}; // grup adı → [[söz, beklenen, değer, denetim]]
const add = (g, say, desc, got, ok = (x) => x === true) => (rows[g] ||= []).push([say, desc, got, ok]);
const plan = (id, d) => put(`orgs/own/plans/${id}`, { title: "Antrenman", date: "2026-10-20", time: "10:00", createdByUid: "own", createdAt: nowIso(), ...d });

// ---------------- Görev / plan verme ----------------
{
  const G = "Görev verme (ana hesap → çalışan, sporcu)";
  reset();
  plan("p1", { assignees: ["ali"], people: ["ali"] });
  let r = await call("own", { kind: "plan", id: "p1" });
  add(G, "Seyhun Ali'ye antrenman planı verdi", "Ali'nin telefonuna 1 bildirim, Seyhun'a gitmez", sentTo("e-ali") === 1 && sentTo("e-own") === 0 && r.sent === 1);
  add(G, "bildirim metni", "\"Yeni antrenman\", plana dokununca açılır", /Yeni antrenman/.test(JSON.stringify(to("e-ali")[0]?.payload)) && to("e-ali")[0]?.payload.url === "/?open=plan:p1");
  add(G, "plan kaydı", "notified.ali ve ack.ali.s yazıldı (iletildi)", !!get("orgs/own/plans/p1").notified?.ali && !!get("orgs/own/plans/p1").ack?.ali?.s);
  add(G, "Ali'nin zili", "Ali'nin bildirim kutusunda görünür", (get("users/ali").inbox || []).length === 1);
  r = await call("own", { kind: "plan", id: "p1" });
  add(G, "plan yeniden kaydedildi", "Ali'ye ikinci kez gitmez", r.sent === 0 && sentTo("e-ali") === 1);

  F.sent.length = 0;
  put("orgs/own/tasks/t1", { title: "Tekneleri yıka", due: "2026-10-20", createdByUid: "own", createdAt: nowIso(), assignees: ["mete"] });
  r = await call("own", { kind: "task", id: "t1" });
  add(G, "Seyhun sporcu Mete'ye görev verdi", "sporcuya görev bildirimi gitmez, nedeni Seyhun'a yazılır (kural)", !F.sent.some((x) => x.to === "t-mete") && r.sent === 0 && r.fail?.[0]?.why === "rule" && !(get("users/mete").inbox || []).length);

  F.sent.length = 0;
  put("orgs/own/notes/n1", { title: "Malzeme listesi", createdByUid: "own", createdAt: nowIso(), assignees: ["es"] });
  r = await call("own", { kind: "note", id: "n1" });
  add(G, "Seyhun eşine (aile) not verdi", "Eda'ya gider", sentTo("e-es") === 1 && r.sent === 1);

  F.sent.length = 0;
  plan("p2", { assignees: ["ali", "es"] });
  r = await call("own", { kind: "plan", id: "p2" });
  add(G, "iki kişiye birden verildi", "ikisine de gider", sentTo("e-ali") === 1 && sentTo("e-es") === 1 && r.sent === 2);

  r = await call("ali", { kind: "plan", id: "p1" });
  add(G, "Ali başkasının planı için bildirim istedi", "yetki yok (403)", r.error === "Yetki yok");
}

// ---------------- Çalışanın, sporcunun eklediği kayıt ----------------
{
  const G = "Kişinin eklediği kayıt (ana hesaba)";
  reset();
  put("orgs/own/tasks/t2", { title: "Römork lastiği", createdByUid: "ali", createdAt: nowIso() });
  let r = await call("ali", { kind: "task", id: "t2" });
  const p = to("e-own")[0]?.payload;
  add(G, "Ali görev ekledi", "Seyhun'a \"… ekledi\" bildirimi", r.sent === 1 && /ekledi/.test(`${p?.title} ${p?.body}`));
  r = await call("ali", { kind: "task", id: "t2" });
  add(G, "Ali aynı görevi yeniden kaydetti", "Seyhun'a ikinci kez gitmez", r.sent === 0 && sentTo("e-own") === 1);
  put("orgs/own/tasks/t3", { title: "Eski görev", createdByUid: "ali", createdAt: new Date(Date.now() - 10 * 60e3).toISOString() });
  r = await call("ali", { kind: "task", id: "t3" });
  add(G, "Ali 10 dakika önce eklediği görevi düzenledi", "\"yeni kayıt\" bildirimi gitmez", r.sent === 0);
  put("orgs/own/plans/p3", { title: "Antrenman", createdByUid: "mete", createdAt: nowIso() });
  r = await call("mete", { kind: "plan", id: "p3" });
  add(G, "sporcu Mete plan ekledi", "Seyhun'a gider", r.sent === 1);
}

// ---------------- Telefona gitmeyen bildirim ----------------
{
  const G = "Gitmeyen bildirim ve nedeni";
  reset();
  plan("p1", { assignees: ["yok", "kisi", "ikinci"] });
  const r = await call("own", { kind: "plan", id: "p1" });
  const why = Object.fromEntries((r.fail || []).map((x) => [x.u, x.why]));
  add(G, "uygulamada hesabı olmayan kişiye görev", "neden: hesap yok (account)", why.yok === "account", (x) => x);
  add(G, "telefonunda bildirim açık olmayan Kaan", "neden: cihaz yok (device)", why.kisi === "device");
  add(G, "Seyhun'un telefonunu kullanan deneme hesabı", "Seyhun'un telefonuna gitmez, neden: aynı telefon (same)", why.ikinci === "same" && sentTo("e-own") === 0);
  add(G, "plan ekranı", "Kaan için ack.kisi.x yazıldı (\"Bildirim gitmedi\")", get("orgs/own/plans/p1").ack?.kisi?.x?.why === "device" && !get("orgs/own/plans/p1").notified?.kisi);

  reset();
  F.fail["e-ali"] = 410;
  plan("p2", { assignees: ["ali"] });
  let r2 = await call("own", { kind: "plan", id: "p2" });
  add(G, "Ali uygulamayı silmiş (abonelik bitmiş)", "telefon kaydı silinir, gitmedi yazılır", !get("users/ali").push?.["k-ali"] && r2.fail?.[0]?.why === "device");

  reset();
  F.fail["e-es"] = 403;
  plan("p3", { assignees: ["es"] });
  r2 = await call("own", { kind: "plan", id: "p3" });
  add(G, "VAPID anahtarı uyuşmuyor", "neden \"anahtar\" diye yazılır, telefon kaydı silinmez", r2.fail?.[0]?.why === "error" && /anahtar/i.test(r2.fail?.[0]?.msg || "") && !!get("users/es").push?.["k-es"]?.err);

  delete F.fail["e-es"];
  r2 = await call("own", { kind: "plan", id: "p3", retry: true });
  add(G, "Yeniden gönder (anahtar düzeldi)", "gider, \"gitmedi\" işareti kalkar", r2.sent === 1 && !get("orgs/own/plans/p3").ack?.es?.x && !!get("orgs/own/plans/p3").ack?.es?.s);
  r2 = await call("own", { kind: "plan", id: "p3", retry: true });
  add(G, "Yeniden gönder'e ikinci kez basıldı", "giden kişiye tekrar gitmez", r2.sent === 0);
}

// ---------------- Mesajlar ----------------
{
  const G = "Mesajlar";
  reset();
  const msg = (cid, mid, by, text, ago = 0) => put(`orgs/own/chats/${cid}/messages/${mid}`, { by, text, at: ts(Date.now() - ago) });
  put("orgs/own/chats/dm1", { type: "dm", members: ["own", "ali"] });
  msg("dm1", "m1", "own", "Yarın 9'da iskelede ol");
  let r = await call("own", { event: "chat", chat: "dm1", mid: "m1" });
  const p = to("e-ali")[0]?.payload;
  add(G, "Seyhun Ali'ye yazdı", "Ali'ye gider, başlık \"Seyhun\", altında mesaj", r.sent === 1 && p?.title === "Seyhun" && /iskelede/.test(p?.body) && sentTo("e-own") === 0);

  F.sent.length = 0;
  put("orgs/own/chats/athletes", { type: "group" });
  msg("athletes", "m2", "own", "Cumartesi antrenman 10:00");
  r = await call("own", { event: "chat", chat: "athletes", mid: "m2" });
  add(G, "Sporcular grubuna yazıldı", "Ali (antrenör) alır; sporcu Mete, veli Ayşe (Mesajlar sporcu tarafında gizli) ve aile Eda almaz", sentTo("e-ali") === 1 && !F.sent.some((x) => x.to === "t-mete") && sentTo("e-veli") === 0 && sentTo("e-es") === 0);
  add(G, "grup bildirim metni", "başlık \"Seyhun · Sporcular\"", to("e-ali")[0]?.payload.title === "Seyhun · Sporcular" && /10:00/.test(to("e-ali")[0]?.payload.body));

  F.sent.length = 0;
  put("orgs/own/chats/team", { type: "group" });
  msg("team", "m3", "own", "Toplantı 18:00");
  r = await call("own", { event: "chat", chat: "team", mid: "m3" });
  add(G, "Ekip grubuna yazıldı", "yalnız çalışanlar (Ali) alır", sentTo("e-ali") === 1 && sentTo("e-veli") === 0 && sentTo("e-es") === 0 && !F.sent.some((x) => x.to === "t-mete"));

  F.sent.length = 0;
  put("orgs/own/chats/family", { type: "group" });
  msg("family", "m4", "es", "Akşam yemeği 8'de");
  r = await call("es", { event: "chat", chat: "family", mid: "m4" });
  add(G, "Eda Aile grubuna yazdı", "Seyhun alır, Eda'nın kendisine gitmez", sentTo("e-own") === 1 && sentTo("e-es") === 0);

  F.sent.length = 0;
  put("orgs/own/chats/athletes", { type: "group", muted: { veli: true } });
  msg("athletes", "m5", "own", "Yağmur var, iptal");
  await call("own", { event: "chat", chat: "athletes", mid: "m5" });
  add(G, "veli Ayşe grubu sessize almış", "Ayşe'ye gitmez, diğerlerine gider", sentTo("e-veli") === 0 && sentTo("e-ali") === 1);

  F.sent.length = 0;
  put("users/ali", { ...get("users/ali"), viewing: { key: "chat-dm1", at: nowIso() } });
  msg("dm1", "m6", "own", "Geliyor musun?");
  await call("own", { event: "chat", chat: "dm1", mid: "m6" });
  add(G, "Ali o an sohbeti açmış okuyor", "Ali'ye bildirim gitmez", sentTo("e-ali") === 0);
  put("users/ali", { ...get("users/ali"), viewing: { key: "chat-dm1", at: new Date(Date.now() - 5 * 60e3).toISOString() } });
  msg("dm1", "m7", "own", "Cevap ver");
  await call("own", { event: "chat", chat: "dm1", mid: "m7" });
  add(G, "Ali 5 dakika önce sohbetten çıkmış", "Ali'ye gider", sentTo("e-ali") === 1);

  msg("dm1", "m8", "own", "Eski mesaj", 10 * 60e3);
  r = await call("own", { event: "chat", chat: "dm1", mid: "m8" });
  add(G, "eski mesaj için yeniden bildirim istendi", "gönderilmez", r.skipped === "mesaj yok");
  msg("dm1", "m9", "ali", "Ben yazdım");
  r = await call("own", { event: "chat", chat: "dm1", mid: "m9" });
  add(G, "Seyhun Ali'nin mesajı için bildirim istedi", "gönderilmez (mesaj onun değil)", r.skipped === "mesaj yok");
  put("orgs/own/chats/dm2", { type: "dm", members: ["own", "veli"] });
  msg("dm2", "m10", "ali", "Merhaba");
  r = await call("ali", { event: "chat", chat: "dm2", mid: "m10" });
  add(G, "Ali üyesi olmadığı sohbete bildirim istedi", "yetki yok (403)", r.error === "Yetki yok");
}

// ---------------- Kayıt değişti, iptal, tamamlandı, silindi ----------------
{
  const G = "Değişiklik, iptal, tamamlama, silme";
  reset();
  plan("p1", { people: ["ali"], assignees: ["ali"], updatedAt: nowIso(), time: "11:00" });
  let r = await call("own", { kind: "plan", id: "p1", event: "changed" });
  add(G, "Seyhun antrenmanı 11'e aldı", "Ali'ye \"değişti\" bildirimi, Seyhun'a gitmez", r.sent === 1 && sentTo("e-own") === 0);
  F.sent.length = 0;
  plan("p2", { people: ["ali", "mete", "veli"], updatedAt: nowIso(), status: "cancelled", cancelReason: "wind" });
  r = await call("own", { kind: "plan", id: "p2", event: "changed" });
  add(G, "rüzgâr yüzünden antrenman iptal", "Ali ve sporcu Mete'ye \"iptal\" bildirimi, veli Ayşe'ye gitmez", r.sent === 2 && /iptal/i.test(JSON.stringify(to("e-ali")[0]?.payload)) && F.sent.some((x) => x.to === "t-mete") && sentTo("e-veli") === 0);
  plan("p3", { people: ["ali"], updatedAt: new Date(Date.now() - 10 * 60e3).toISOString() });
  r = await call("own", { kind: "plan", id: "p3", event: "changed" });
  add(G, "değişiklik 10 dakika önceydi", "gönderilmez", r.skipped === "değişiklik yok");
  r = await call("veli", { kind: "plan", id: "p1", event: "changed" });
  add(G, "veli başkasının planını değiştirdi diye bildirim istedi", "yetki yok (403)", r.error === "Yetki yok");

  F.sent.length = 0;
  put("orgs/own/tasks/t1", { title: "Motor yağı", createdByUid: "own", assignees: ["ali"], doneBy: { ali: nowIso() } });
  r = await call("ali", { kind: "task", id: "t1", event: "done" });
  add(G, "Ali görevi tamamladı", "Seyhun'a \"tamamlandı\" gider, Ali'ye gitmez", r.sent === 1 && sentTo("e-own") === 1 && sentTo("e-ali") === 0);
  r = await call("veli", { kind: "task", id: "t1", event: "done" });
  add(G, "ilgisi olmayan veli \"tamamlandı\" dedi", "yetki yok (403)", r.error === "Yetki yok");

  F.sent.length = 0;
  r = await call("own", { kind: "plan", id: "p1", event: "deleted" });
  const r2 = await call("ali", { kind: "plan", id: "p1", event: "deleteReq" });
  add(G, "plan silindi / Ali silme isteği gönderdi", "kimseye bildirim gitmez (Seyhun'un kuralı)", F.sent.length === 0 && !!r.skipped && !!r2.skipped);
  r = await call("own", { kind: "plan", id: "p1", event: "reply" });
  add(G, "eski uygulama kayda mesaj bildirimi istedi", "gönderilmez (kayıtta mesaj yok)", F.sent.length === 0 && !!r.skipped);
}

// ---------------- Sporcu ve veli: yoklama, aidat, fitness ----------------
{
  const G = "Sporcu ve veli bildirimleri";
  reset();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  put("orgs/own/athleteAtt/m1", { name: "Deniz", athleteId: "a1", parents: ["veli"], att: { [today]: "absent" } });
  let r = await call("own", { event: "absent", date: today, ids: ["m1"] });
  add(G, "Deniz antrenmana gelmedi, veliye haber", "veli Ayşe'ye gider", r.sent === 1 && sentTo("e-veli") === 1);
  r = await call("own", { event: "absent", date: today, ids: ["m1"] });
  add(G, "Seyhun düğmeye ikinci kez bastı", "aynı gün ikinci kez gitmez", r.sent === 0 && sentTo("e-veli") === 1);
  r = await call("ali", { event: "absent", date: today, ids: ["m1"] });
  add(G, "çalışan Ali velilere haber vermek istedi", "yalnız ana hesap (403)", r.error === "Yetki yok");

  F.sent.length = 0;
  const ym = today.slice(0, 7);
  put("orgs/own/dues/settings", { fee: 1500, roster: [{ id: "a1", studentName: "Deniz Şahin" }, { id: "a2", studentName: "Can Kaya" }] });
  put(`orgs/own/dues/${ym}`, { paid: { a2: [{ amt: 1500, via: "eft", date: today }] } });
  put("orgs/own/athleteAtt/m2", { name: "Can", athleteId: "a2", parents: ["veli"] });
  r = await call("own", { event: "dues", ym, ids: ["m1", "m2"] });
  add(G, "aidat hatırlatması (Deniz ödemedi, Can ödedi)", "yalnız Deniz için veliye gider", r.sent === 1 && /Deniz/.test(JSON.stringify(to("e-veli")[0]?.payload)));
  r = await call("own", { event: "dues", ym, ids: ["m1"] });
  add(G, "aidat hatırlatmasına ikinci kez basıldı", "aynı ay ikinci kez gitmez", r.sent === 0);

  F.sent.length = 0;
  put("orgs/own/fitPrograms/f1", { for: "mete", title: "Kuvvet programı" });
  r = await call("own", { event: "fitProgram", id: "f1" });
  add(G, "Seyhun Mete'ye fitness programı hazırladı", "Mete'nin telefonuna gider", r.sent === 1 && F.sent.some((x) => x.to === "t-mete"));
  r = await call("own", { event: "fitProgram", id: "f1" });
  add(G, "program yeniden kaydedildi", "Mete'ye ikinci kez gitmez", r.skipped === "gönderildi");
  r = await call("mete", { event: "fitProgram", id: "f1" });
  add(G, "sporcu kendine program bildirimi istedi", "yalnız ana hesap (403)", r.error === "Yetki yok");

  r = await call("ali", { event: "attTaken", date: today });
  add(G, "çalışan Ali bugünün yoklamasını aldı", "ana hesaba \"alındı\" yazılır (hatırlatma gelmez)", r.ok === true && get("users/own").attLast === today);
  F.store.set("users/own", { ...get("users/own"), attLast: "" });
  r = await call("ali", { event: "attTaken", date: "2020-01-01" });
  add(G, "eski bir günün yoklaması kaydedildi", "\"alındı\" yazılmaz", r.skipped === "bugün değil" && get("users/own").attLast === "");
}

// ---------------- Fişler ----------------
{
  const G = "Fiş bildirimleri";
  reset();
  put("orgs/own/receipts/r1", { merchant: "Migros", total: 245.9, createdByUid: "ali", createdAt: nowIso(), payStatus: "pending" });
  let r = await call("ali", { receiptId: "r1", event: "new" });
  add(G, "Ali fiş ekledi (ödeme bekliyor)", "Seyhun'a gider", r.sent === 1 && sentTo("e-own") === 1);
  put("orgs/own/receipts/r2", { merchant: "Shell", total: 1000, createdByUid: "own", createdAt: nowIso(), payStatus: "paid" });
  r = await call("own", { receiptId: "r2", event: "new" });
  add(G, "Seyhun kendi fişini ekledi", "kimseye gitmez", !!r.skipped);
  F.sent.length = 0;
  put("orgs/own/receipts/r1", { ...get("orgs/own/receipts/r1"), payStatus: "paid" });
  r = await call("own", { receiptId: "r1" });
  add(G, "Seyhun Ali'nin fişini ödedi", "Ali'ye \"ödendi\" gider", r.sent === 1 && sentTo("e-ali") === 1);
  r = await call("ali", { receiptId: "r1" });
  add(G, "Ali fişi ödendi diye bildirim istedi", "yalnız ana hesap (403)", r.error === "Yalnızca ana hesap");
}

// ---------------- Bildirim kutusu (zil) ve simge sayısı ----------------
{
  const G = "Bildirim kutusu (zil) ve simge sayısı";
  let list = [];
  const t = (m) => new Date(Date.UTC(2026, 9, 14, 8, m)).toISOString();
  list = inbox.inboxAdd(list, { title: "Görev", tag: "task-1" }, t(0));
  list = inbox.inboxAdd(list, { title: "Mesaj", tag: "chat-a" }, t(1));
  list = inbox.inboxAdd(list, { title: "Mesaj 2", tag: "chat-a" }, t(2));
  add(G, "aynı sohbetten iki mesaj geldi", "zilde tek satır (son mesaj)", list.length === 2 && list[0].title === "Mesaj 2");
  add(G, "hiç açılmadı", "simgede 2", inbox.inboxBadge(list, "") === 2);
  add(G, "zil açıldı (görüldü)", "simge 0", inbox.inboxBadge(list, t(3)) === 0);
  list = inbox.inboxAdd(list, { title: "Yeni", tag: "task-9" }, t(4));
  add(G, "açtıktan sonra bir bildirim daha geldi", "simgede 1", inbox.inboxBadge(list, t(3)) === 1);
  // Seyhun: "mesaj geldi, Mesajlar'dan açıp okudum, zildeki bildirim kaldı" (zili açmadan, işi başka yoldan görünce)
  let k = [];
  k = inbox.inboxAdd(k, { title: "Ali Kaya", body: "Yarın gel", tag: "chat-c1", url: "/messages?c=c1" }, t(0));
  k = inbox.inboxAdd(k, { title: "Yeni görev: Motor", tag: "task-T1", url: "/?open=task:T1" }, t(1));
  k = inbox.inboxAdd(k, { title: "Fiş ödendi", tag: "paid-R1", url: "/receipts/R1" }, t(2));
  let s1 = inbox.inboxSeeOne(k, { tag: "chat-c1" }, "", t(5));
  add(G, "mesajı zile dokunmadan Mesajlar'dan okudu", "o bildirim görüldü, simge 3 → 2", inbox.inboxBadge(k, "") === 3 && inbox.inboxBadge(s1, "") === 2 && !inbox.inboxUnread(s1, "").some((x) => x.tag === "chat-c1"));
  s1 = inbox.inboxSeeOne(s1, { id: "T1" }, "", t(6));
  add(G, "görevi Görevler listesinden açtı", "görev bildirimi de görüldü, simge 1", inbox.inboxBadge(s1, "") === 1);
  s1 = inbox.inboxSeeOne(s1, { here: "/receipts/R1" }, "", t(7));
  add(G, "fişin sayfasına başka yoldan gitti", "fiş bildirimi de görüldü, simge 0", inbox.inboxBadge(s1, "") === 0);
  add(G, "başka bir sohbeti açtı", "bildirim değişmez, yazma gerekmez", inbox.inboxSeeOne(k, { tag: "chat-c2" }, "", t(5)) === k);
  const k2 = inbox.inboxAdd(s1, { title: "Ali Kaya", body: "Bir şey daha", tag: "chat-c1", url: "/messages?c=c1" }, t(8));
  add(G, "okuduktan sonra aynı sohbetten yeni mesaj geldi", "yeniden okunmamış, simge 1", inbox.inboxBadge(k2, "") === 1);
  add(G, "zil açıldıktan sonra sohbeti okudu", "zaten görülmüş, yazma gerekmez", inbox.inboxSeeOne(k2, { tag: "chat-c1" }, t(9), t(10)) === k2);

  let big = [];
  for (let i = 0; i < 40; i++) big = inbox.inboxAdd(big, { title: `B${i}`, tag: `t-${i}` }, t(10 + i));
  add(G, "40 bildirim birikti", `zil en çok ${inbox.INBOX_MAX} tutar, en yenisi üstte`, big.length === inbox.INBOX_MAX && big[0].title === "B39");

  reset();
  put("users/ali", { ...get("users/ali"), inbox: [], inboxSeen: "" });
  for (const id of ["p1", "p2"]) plan(id, { assignees: ["ali"] });
  await call("own", { kind: "plan", id: "p1" });
  await call("own", { kind: "plan", id: "p2" });
  const last = to("e-ali").at(-1)?.payload;
  add(G, "Ali'ye iki plan verildi", "zilde 2 satır, telefondaki simge sayısı 2", (get("users/ali").inbox || []).length === 2 && last?.badge === 2);
  plan("p3", { assignees: ["yok"] });
  await call("own", { kind: "plan", id: "p3" });
  add(G, "hesabı olmayan kişiye plan verildi", "olmayan hesaba zil yazılmaz", !get("users/yok"));
}

// ---------------- Zamanlayıcı: plan hatırlatmaları ----------------
{
  const G = "Plan hatırlatmaları (5 dakikalık zamanlayıcı)";
  reset();
  const at = (min) => {
    const d = new Date(Date.now() + min * 60e3);
    const date = d.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
    const time = d.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hour12: false });
    return { date, time };
  };
  put("users/ali", { ...get("users/ali"), reminders: { on: true, lead: 60 } });
  put("orgs/own/plans/pA", { title: "Toplantı", ...at(40) });
  put("orgs/own/plans/pB", { title: "Antrenman", people: ["ali"], ...at(45) });
  put("orgs/own/plans/pC", { title: "İptal antrenman", status: "cancelled", ...at(40) });
  put("orgs/own/plans/pD", { title: "Tekne yükleme", remind: 30, people: ["kisi", "yok"], ...at(20) });
  put("orgs/own/plans/pF", { title: "Mete fitness", fit: { for: "mete" }, ...at(40) });
  put("orgs/own/plans/pG", { title: "Ali'siz plan", ...at(300) });
  await run();
  const tags = (e) => to(e).map((x) => x.payload.tag);
  add(G, "40 dakika sonra toplantı (1 saat önce hatırlat)", "Seyhun'a hatırlatma gider", tags("e-own").includes("remind-pA"));
  add(G, "Ali'nin de olduğu antrenman", "Seyhun ve Ali'ye gider", tags("e-own").includes("remind-pB") && tags("e-ali").includes("remind-pB"));
  add(G, "Ali'nin olmadığı toplantı", "çalışan Ali'ye gitmez", !tags("e-ali").includes("remind-pA"));
  add(G, "iptal edilen antrenman", "hatırlatma gitmez", !F.sent.some((x) => x.payload?.tag === "remind-pC"));
  add(G, "planda \"Hatırlat: 30 dk\" (20 dk kaldı)", "Seyhun'a bir kez gider", tags("e-own").filter((x) => x === "remind-pD").length === 1);
  const fail = get("orgs/own/plans/pD").remindFail || {};
  add(G, "plandaki Kaan'ın telefonu kayıtlı değil", "planda \"Hatırlatma gitmedi\" (device)", fail.kisi?.why === "device");
  add(G, "plandaki kişinin hesabı yok", "planda \"Hatırlatma gitmedi\" (account)", fail.yok?.why === "account");
  add(G, "Mete'nin fitness antrenmanı", "Seyhun'a hatırlatılmaz", !tags("e-own").includes("remind-pF"));
  add(G, "5 saat sonraki plan", "henüz gitmez", !F.sent.some((x) => x.payload?.tag === "remind-pG"));
  const n = F.sent.length;
  await run();
  add(G, "zamanlayıcı 5 dakika sonra yine çalıştı", "aynı hatırlatma ikinci kez gitmez", F.sent.length === n);

  put("users/kisi", { ...get("users/kisi"), push: { "k-kisi": { endpoint: "e-kisi", keys: {} } } });
  const r = await call("own", { kind: "plan", id: "pD", event: "remind" });
  add(G, "Kaan bildirimleri açtı, Seyhun \"Yeniden gönder\"e bastı", "Kaan'a gider, \"gitmedi\" yalnız hesapsız kişide kalır", r.sent === 1 && sentTo("e-kisi") === 1 && !get("orgs/own/plans/pD").remindFail?.kisi && !!get("orgs/own/plans/pD").remindFail?.yok);
}

// ---------------- Sporcuya yalnız antrenman, fitness ve mesaj; veliye devamsızlık, aidat ve mesaj (lib/notifyRules) ----------------
{
  const G = "Kim neyi alır (sporcu, veli)";
  reset();
  // İkinci sporcu Deniz (öğrenci), hesapsız sporcu, ayrılmış sporcu
  put("users/deniz", { role: "staff", orgId: "own", name: "Deniz", kind: "student", push: { "k-deniz": { endpoint: "e-deniz", keys: {} } } });
  put("orgs/own/members/deniz", { kind: "student", account: true });
  put("orgs/own/members/hesapsiz", { kind: "athlete", account: false });
  put("users/gitti", { role: "staff", orgId: "own", name: "Gitti", kind: "athlete", push: { "k-gitti": { endpoint: "e-gitti", keys: {} } } });
  put("orgs/own/members/gitti", { kind: "athlete", status: "left" });
  const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  const mete = () => F.sent.filter((x) => x.to === "t-mete");
  const rules = await import("@/lib/notifyRules");

  plan("t1", { title: "Antrenman", cat: "Antrenman", date: day(1), time: "16:00", place: "Liman" });
  let r = await call("own", { kind: "plan", id: "t1" });
  add(G, "Seyhun yarına antrenman ekledi", "sporcu Mete ve öğrenci Deniz'e gider; veli, çalışan, aile, ayrılan sporcu almaz", mete().length === 1 && sentTo("e-deniz") === 1 && sentTo("e-veli") === 0 && sentTo("e-ali") === 0 && sentTo("e-es") === 0 && sentTo("e-gitti") === 0 && sentTo("e-own") === 0);
  add(G, "antrenman bildirimi metni", "\"Yeni antrenman\" · \"Yarın 16:00 · Liman\"", to("e-deniz")[0]?.payload.title === "Yeni antrenman" && to("e-deniz")[0]?.payload.body === "Yarın 16:00 · Liman" && to("e-deniz")[0]?.payload.url === "/?open=plan:t1" && !("cat" in (to("e-deniz")[0]?.payload || {})));
  add(G, "sporcunun zili", "Deniz'in bildirim kutusuna yazılır, sorumlu yapılmaz", (get("users/deniz").inbox || []).length === 1 && !get("orgs/own/plans/t1").assignees && !!get("orgs/own/plans/t1").notified?.deniz);
  r = await call("own", { kind: "plan", id: "t1" });
  add(G, "aynı antrenman yeniden kaydedildi", "sporculara ikinci kez gitmez", mete().length === 1 && sentTo("e-deniz") === 1);

  F.sent.length = 0;
  plan("t2", { title: "Akşam idmanı", cat: "Genel", date: day(0), time: "23:59" });
  await call("own", { kind: "plan", id: "t2" });
  add(G, "adında \"idman\" geçen Genel plan", "antrenman sayılır, sporculara gider", mete().length === 1 && sentTo("e-deniz") === 1);

  F.sent.length = 0;
  plan("t3", { title: "Antrenman", cat: "Antrenman", date: day(-1) });
  plan("t4", { title: "Antrenman", cat: "Antrenman", date: day(2), createdAt: new Date(Date.now() - 10 * 60e3).toISOString() });
  plan("t5", { title: "Antrenman", cat: "Antrenman", date: day(2), status: "cancelled" });
  for (const id of ["t3", "t4", "t5"]) await call("own", { kind: "plan", id });
  add(G, "dünkü, 10 dk önce eklenmiş ya da iptal antrenman", "sporculara \"yeni antrenman\" gitmez", mete().length === 0 && sentTo("e-deniz") === 0);

  F.sent.length = 0;
  put("users/mete", { ...get("users/mete"), push: {} });
  plan("t6", { title: "Antrenman", cat: "Antrenman", date: day(1), createdByUid: "deniz", people: ["deniz"] });
  r = await call("deniz", { kind: "plan", id: "t6" });
  add(G, "öğrenci Deniz kendine antrenman ekledi", "diğer sporculara gitmez, Seyhun'a \"Deniz yeni plan ekledi\"", sentTo("e-own") === 1 && /Deniz yeni plan ekledi/.test(to("e-own")[0]?.payload.title) && F.sent.length === 1);
  put("users/mete", { ...get("users/mete"), push: { "k-mete": { fcm: "t-mete", app: "android" } } });

  F.sent.length = 0;
  plan("y1", { title: "Ege Kupası", cat: "Yarış", date: day(3), assignees: ["mete", "ali"], people: ["mete", "ali"] });
  r = await call("own", { kind: "plan", id: "y1" });
  add(G, "yarış planı Mete'ye ve Ali'ye verildi", "Ali alır; Mete almaz, nedeni \"kural\" diye yazılır", sentTo("e-ali") === 1 && mete().length === 0 && r.fail?.[0]?.u === "mete" && r.fail?.[0]?.why === "rule" && get("orgs/own/plans/y1").ack?.mete?.x?.why === "rule");
  const { pushWhy } = await import("@/lib/people");
  add(G, "Seyhun'a gösterilen neden", "\"Sporcuya yalnız antrenman ve fitness…\"", /^Sporcuya yalnız antrenman ve fitness bildirimi/.test(pushWhy({ why: "rule" })));

  F.sent.length = 0;
  plan("y1", { ...get("orgs/own/plans/y1"), updatedAt: nowIso(), time: "09:00" });
  r = await call("own", { kind: "plan", id: "y1", event: "changed" });
  add(G, "yarış planı değişti", "Ali alır, Mete almaz", sentTo("e-ali") === 1 && mete().length === 0);

  F.sent.length = 0;
  plan("t1", { ...get("orgs/own/plans/t1"), people: ["own", "mete", "deniz", "veli"], updatedAt: nowIso(), time: "17:00" });
  await call("own", { kind: "plan", id: "t1", event: "changed" });
  add(G, "antrenman 17:00'ye alındı", "sporculara \"değişti\" gider, veliye gitmez", mete().length === 1 && sentTo("e-deniz") === 1 && sentTo("e-veli") === 0);

  F.sent.length = 0;
  put("orgs/own/fitPrograms/f1", { for: "mete", title: "Kuvvet" });
  r = await call("own", { event: "fitProgram", id: "f1" });
  add(G, "Mete'ye fitness programı", "Mete alır", r.sent === 1 && mete().length === 1);

  F.sent.length = 0;
  put("orgs/own/chats/dm2", { type: "dm", members: ["own", "mete"] });
  put("orgs/own/chats/dm2/messages/m1", { by: "own", text: "Yarın 9'da limandayız", at: ts(Date.now()) });
  r = await call("own", { event: "chat", chat: "dm2", mid: "m1" });
  add(G, "Seyhun Mete'ye mesaj yazdı", "Mete almaz (mesajlar sporcu tarafında kapalı, Seyhun 2026-11-25)", r.sent === 0 && mete().length === 0);

  F.sent.length = 0;
  put("orgs/own/tasks/k1", { title: "Yelkenleri kurut", createdByUid: "own", createdAt: nowIso(), assignees: ["veli"] });
  r = await call("own", { kind: "task", id: "k1" });
  add(G, "veliye görev verildi", "veliye gitmez (kural)", sentTo("e-veli") === 0 && r.fail?.[0]?.why === "rule");

  F.sent.length = 0;
  put("orgs/own/athleteAtt/a1", { name: "Mete", parents: ["veli", "mete"], att: { [day(0)]: "absent" } });
  r = await call("own", { event: "absent", date: day(0), ids: ["a1"] });
  add(G, "Mete antrenmana gelmedi", "veli Ayşe alır; sporcunun kendisine devamsızlık gitmez", sentTo("e-veli") === 1 && mete().length === 0);

  add(G, "kural tablosu", "sporcu: antrenman, fitness; veli: devamsızlık, aidat (mesaj yok); çalışan ve aile hepsi; türsüz bildirim sporcuya gitmez",
    rules.allowNotify({ role: "staff", kind: "athlete" }, "training") && rules.allowNotify({ role: "staff", kind: "athlete" }, "fitness") && !rules.allowNotify({ role: "staff", kind: "athlete" }, "chat") && !rules.allowNotify({ role: "staff", kind: "parent" }, "chat") &&
    !rules.allowNotify({ role: "staff", kind: "athlete" }, "plan") && !rules.allowNotify({ role: "staff", kind: "athlete" }, "task") && !rules.allowNotify({ role: "staff", kind: "athlete" }, "summary") && !rules.allowNotify({ role: "staff", kind: "athlete" }, undefined) &&
    rules.allowNotify({ role: "staff", kind: "parent" }, "absent") && !rules.allowNotify({ role: "staff", kind: "parent" }, "training") &&
    rules.allowNotify({ role: "staff", kind: "staff" }, "plan") && rules.allowNotify({ role: "staff" }, undefined) && rules.allowNotify({ role: "owner" }, undefined) &&
    rules.planCat({ title: "Sabah antrenmanı", cat: "Genel" }) === "training" && rules.planCat({ title: "Antrenman", fit: { for: "mete" } }) === "fitness" && rules.planCat({ title: "Toplantı" }) === "plan");

  // Zamanlayıcı: hatırlatmalar ve özetler
  reset();
  F.sent.length = 0;
  const at = (min) => {
    const d = new Date(Date.now() + min * 60e3);
    return { date: d.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }), time: d.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hour12: false }) };
  };
  const nowHM = at(0).time;
  // Özet saati şimdi (2 saatlik pencere içinde); karşılaştırma için çalışan Ali de açık
  put("users/mete", { ...get("users/mete"), reminders: { on: true, lead: 60 }, summaryAt: nowHM, eveningAt: nowHM, weeklyAt: nowHM });
  put("users/veli", { ...get("users/veli"), reminders: { on: true, lead: 60 }, summaryAt: nowHM });
  put("users/ali", { ...get("users/ali"), summaryAt: nowHM });
  put("orgs/own/plans/sA", { title: "Antrenman", cat: "Antrenman", remind: 60, people: ["mete", "veli"], ...at(40) });
  put("orgs/own/plans/sB", { title: "Kulüp toplantısı", remind: 60, people: ["mete", "veli"], ...at(40) });
  put("orgs/own/plans/sC", { title: "Sabah antrenmanı", people: ["mete", "veli"], ...at(45) });
  put("orgs/own/plans/sD", { title: "Mete fitness", cat: "Fitness", fit: { for: "mete" }, people: ["mete"], ...at(45) });
  await run();
  const mt = F.sent.filter((x) => x.to === "t-mete").map((x) => JSON.stringify(x.payload));
  add(G, "antrenman hatırlatması (planda Hatırlat)", "Mete'ye gider, veliye gitmez, veli için \"gitmedi\" yazılmaz", mt.some((x) => x.includes("remind-sA")) && !to("e-veli").some((x) => x.payload.tag === "remind-sA") && !get("orgs/own/plans/sA").remindFail?.veli && !!get("orgs/own/plans/sA").reminded?.veli);
  add(G, "toplantı hatırlatması", "sporcuya ve veliye gitmez", !mt.some((x) => x.includes("remind-sB")) && !to("e-veli").some((x) => x.payload.tag === "remind-sB") && !get("orgs/own/plans/sB").remindFail?.mete);
  add(G, "kendi hatırlatması açık sporcu", "antrenman ve kendi fitness'ı hatırlatılır; veliye antrenman hatırlatılmaz", mt.some((x) => x.includes("remind-sC")) && mt.some((x) => x.includes("remind-sD")) && !to("e-veli").some((x) => x.payload.tag === "remind-sC"));
  add(G, "sabah/akşam özeti", "çalışan Ali alır; sporcuya ve veliye gitmez", to("e-ali").some((x) => /^summary-/.test(x.payload.tag || "")) && !mt.some((x) => /summary-|evening-|weekly-/.test(x)) && !to("e-veli").some((x) => /summary-/.test(x.payload.tag || "")) && !get("users/mete").summarySent && !get("users/veli").summarySent);
}

// ---------------- Antrenmanın tüm yolu (sporcu sorumlu değil, "yeni antrenman" ile haber aldı) ----------------
// Seyhun 2026-11-29 "sporcuya hangi bildirimler gidiyor": sporcu antrenmanı öğrendiyse değişikliğini, iptalini ve
// hatırlatmasını da almalı. Önceden yalnız plandaki kişiler (people) alıyordu; sporcular oraya yazılmadığı için iptal gitmiyordu.
{
  const G = "Antrenmanın tüm yolu (sporcu)";
  reset();
  const at = (min) => {
    const d = new Date(Date.now() + min * 60e3);
    return { date: d.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }), time: d.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hour12: false }) };
  };
  const mete = () => F.sent.filter((x) => x.to === "t-mete");
  plan("w1", { title: "Antrenman", cat: "Antrenman", place: "Liman", remind: 60, ...at(50) });
  await call("own", { kind: "plan", id: "w1" });
  add(G, "Seyhun 50 dk sonrasına antrenman ekledi", "Mete \"yeni antrenman\" alır", mete().length === 1 && !!get("orgs/own/plans/w1").notified?.mete);
  F.sent.length = 0;
  await run();
  add(G, "planda \"Hatırlat: 1 saat\"", "Mete'ye hatırlatma gider, veliye ve Ali'ye gitmez", mete().some((x) => JSON.stringify(x.payload).includes("remind-w1")) && !to("e-veli").length && !to("e-ali").some((x) => x.payload.tag === "remind-w1"));
  F.sent.length = 0;
  plan("w1", { ...get("orgs/own/plans/w1"), updatedAt: nowIso(), time: "23:30" });
  await call("own", { kind: "plan", id: "w1", event: "changed" });
  add(G, "saat değişti", "Mete \"değişti\" alır", mete().length === 1 && /değişti/.test(JSON.stringify(mete()[0]?.payload)));
  F.sent.length = 0;
  plan("w1", { ...get("orgs/own/plans/w1"), updatedAt: nowIso(), status: "cancelled", cancelReason: "wind" });
  await call("own", { kind: "plan", id: "w1", event: "changed" });
  add(G, "rüzgâr yüzünden iptal", "Mete \"iptal\" alır, veliye ve Ali'ye gitmez", mete().length === 1 && /iptal/i.test(JSON.stringify(mete()[0]?.payload)) && !to("e-veli").length && !to("e-ali").length);

  reset();
  put("users/mete", { ...get("users/mete"), reminders: { on: true, lead: 60 } });
  plan("w2", { title: "Antrenman", cat: "Antrenman", ...at(45) });
  await call("own", { kind: "plan", id: "w2" });
  F.sent.length = 0;
  await run();
  add(G, "kendi hatırlatması açık sporcu, sorumlu olmadığı antrenman", "hatırlatma gider", mete().some((x) => JSON.stringify(x.payload).includes("remind-w2")));
  plan("w3", { title: "Kulüp toplantısı", ...at(45), notified: { mete: nowIso() } });
  F.sent.length = 0;
  await run();
  add(G, "haber aldığı ama antrenman olmayan plan", "sporcuya hatırlatılmaz", !mete().some((x) => JSON.stringify(x.payload).includes("remind-w3")));
}

// ---------------- Telefonda görünüm: başlık + ayrıntı (Seyhun 2026-11-29 "daha profesyonel") ----------------
{
  const G = "Telefonda iki satır";
  const fs = await import("node:fs");
  const sw = fs.readFileSync("public/sw.js", "utf8");
  const { fcmMessage } = await import("@/lib/fcmMessage");
  const NT = await import("@/lib/notifyText");
  const m = fcmMessage("t", { title: "Yeni antrenman", body: "Yarın 16:00 · Liman" });
  add(G, "iPhone/web bildirimi", "başlık ve ayrıntı ayrı satır (birleştirilmez)", /const title = head \|\| rest \|\| FALLBACK\.body/.test(sw) && /body: head \? rest : ""/.test(sw));
  add(G, "Android/iPhone uygulaması (FCM)", "başlık ve ayrıntı ayrı", m.notification.title === "Yeni antrenman" && m.notification.body === "Yarın 16:00 · Liman");
  add(G, "Android küçük simge", "tek renk saydam simge (badge-96.png)", /badge: "\/icons\/badge-96\.png"/.test(sw) && fs.existsSync("public/icons/badge-96.png"));
  const t = "2026-11-29";
  add(G, "metin örnekleri", "iptal, değişti, hatırlatma, görev, mesaj", NT.cancelledText({ title: "Antrenman", date: t, time: "16:00", reason: "rüzgâr" }, t).body === "Bugün 16:00 · Neden: rüzgâr" &&
    NT.changedText({ kind: "plan", title: "Antrenman", date: "2026-11-30", time: "11:00", place: "İskele" }, t).title === "Antrenman değişti" &&
    NT.reminderTextOf({ title: "Antrenman", time: "16:00", place: "Liman" }, 60).title === "Antrenman 1 saat sonra" &&
    NT.assignedText({ kind: "plan", title: "Toplantı", date: "2026-11-30", time: "10:00" }, t).title === "Yeni plan" &&
    NT.assignedText({ kind: "plan", title: "Optimist", cat: "Antrenman", date: "2026-11-30", time: "10:00" }, t).body === "Optimist · Yarın 10:00" &&
    NT.chatText({ from: "Ali Kaya", group: "Ekip", text: "Tamam" }).title === "Ali · Ekip");
}

// ---------------- Türü yazılı olmayan bildirim kalmasın ----------------
{
  const G = "Her bildirimin türü var";
  const fs = await import("node:fs");
  const files = ["src/app/api/notify/route.js", "src/app/api/paket/route.js", "src/app/api/basvuru/route.js", "src/lib/server/callUsage.js"];
  const bad = files.flatMap((f) => fs.readFileSync(f, "utf8").split("\n").filter((l) => /sendTo\(/.test(l) && /title/.test(l) && !/cat:|\.\.\.msg|reminderText/.test(l)).map((l) => `${f}: ${l.trim().slice(0, 60)}`));
  add(G, "sunucudan giden her bildirim", "payload.cat yazılı (sporcuya yanlış gitmesin)", bad.length === 0 || bad, (x) => x === true);
}

// ---------------- Zil listesi sade (2026-11-29): gereksizler kendiliğinden düşer, yoklama uyarısı bildirim değil ----------------
{
  const G = "Zil listesi sade";
  const NB = await import("@/lib/inbox");
  const AR = await import("@/lib/attRemind");
  const RM = await import("@/lib/reminders");
  const now = "2026-11-29T18:00:00.000Z"; // İstanbul 21:00
  const old = (h) => new Date(Date.parse(now) - h * 3600e3).toISOString();
  const list = [
    { id: "a", tag: "summary-2026-11-28", title: "Günün özeti", at: old(30) },
    { id: "b", tag: "summary-2026-11-29", title: "Günün özeti", at: old(10) },
    { id: "c", tag: "remind-p1", title: "Antrenman 1 saat sonra", at: old(12), exp: old(11) },
    { id: "d", tag: "remind-p2", title: "Toplantı 1 saat sonra", at: old(0.5), exp: new Date(Date.parse(now) + 1800e3).toISOString() },
    { id: "e", tag: "att-remind-2026-11-29", title: "Yoklama alınmadı", at: old(7) },
    { id: "f", tag: "plan-x", title: "Yeni plan", at: old(24 * 4) },
    { id: "g", tag: "chat-dm", title: "Ali: merhaba", at: old(24 * 4), read: old(24 * 4) },
    { id: "h", tag: "plan-y", title: "Okunmamış eski", at: old(24 * 4) },
  ];
  const seen = old(24 * 3.5); // zil 3,5 gün önce açıldı: f, g, h okunmuş ve 3 günden eski
  const kept = NB.inboxPrune(list, { seen, now }).map((x) => x.id).join("");
  add(G, "dünün özeti, saati geçen hatırlatma, eski yoklama bildirimi, 3 günden eski okunmuşlar", "listeden düşer; bugünün özeti ve saati gelmemiş hatırlatma kalır", kept === "bd", (x) => x === true);
  add(G, "simgedeki sayı (zil hiç açılmadı)", "düşenler sayılmaz, okunmamış eskiler sayılır", NB.inboxBadge(list, "", now) === 4);
  const r = RM.reminderText({ id: "p9", title: "Antrenman", date: "2026-11-30", time: "10:00" }, 60, { now: new Date("2026-11-30T06:00:00Z") });
  add(G, "plan hatırlatmasının süresi", "planın saatinde listeden düşer", r.exp === "2026-11-30T07:00:00.000Z");
  let l = NB.inboxAdd([], { tag: "mail-ozet", title: "İş Bankası: 3 hesap özeti", body: "1" }, old(48));
  l = NB.inboxAdd(l, { tag: "mail-ozet", title: "İş Bankası: 3 hesap özeti", body: "2" }, now);
  add(G, "hesap özeti iki kez geldi", "tek satır, yenisi", l.length === 1 && l[0].body === "2");

  reset();
  put("users/own", { ...get("users/own"), attAt: "on", attLast: "" });
  const nowHM = new Date().toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hour12: false });
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  put("orgs/own/plans/aA", { title: "Antrenman", cat: "Antrenman", date: today, time: "00:00", durationMin: 1, allDay: false });
  await run();
  add(G, "zamanlayıcı, yoklama alınmamış antrenman bitti (" + nowHM + ")", "\"Yoklama alınmadı\" bildirimi gitmez, zile yazılmaz", !F.sent.some((x) => /att-remind/.test(JSON.stringify(x.payload))) && !(get("users/own").inbox || []).some((x) => /^att-remind/.test(x.tag)));
  const plans = [{ title: "Antrenman", cat: "Antrenman", date: "2026-11-29", time: "10:00", durationMin: 90 }];
  const due = (o) => AR.attNoteDue({ plans, today: "2026-11-29", nowHM: "12:00", ...o });
  add(G, "ekrandaki uyarı", "antrenman bitti, yoklama yok: bir kez; gösterildiyse ya da yoklama alındıysa yok; bitmeden yok", !!due({}) && !due({ shown: "2026-11-29" }) && !due({ taken: "2026-11-29" }) && !AR.attNoteDue({ plans, today: "2026-11-29", nowHM: "11:00" }));
}

// ---------------- Sporcunun zili (2026-11-30): Yapılacaklar yok, yalnız ona özel satırlar ----------------
{
  const G = "Sporcunun zili";
  const R = await import("@/lib/notifyRules");
  const ath = { role: "staff", kind: "athlete" };
  const par = { role: "staff", kind: "parent" };
  const rows = ["plan-p1", "remind-p1", "fit-f1", "fitn-p2", "task-t1", "summary-2026-11-30", "mail-ozet", "absent-a1-2026-11-30", "chat-dm1", "receipt-x"].map((tag) => ({ tag }));
  const shown = (u) => rows.filter((x) => R.showInbox(u, x)).map((x) => x.tag.split("-")[0]).join(",");
  add(G, "sporcunun zilinde", "yalnız antrenman (plan, hatırlatma) ve fitness", shown(ath) === "plan,remind,fit,fitn");
  add(G, "velinin zilinde", "yalnız devamsızlık", shown(par) === "absent");
  add(G, "ana hesap", "hepsi", rows.every((x) => R.showInbox({ role: "owner" }, x)));
  reset();
  put("users/mete", { ...get("users/mete"), inbox: [{ id: "x", tag: "task-t9", title: "Eski görev", at: nowIso() }] });
  put("orgs/own/fitPrograms/f2", { for: "mete", title: "Kuvvet" });
  await call("own", { event: "fitProgram", id: "f2" });
  const fcm = F.sent.find((x) => x.to === "t-mete");
  add(G, "sporcuya fitness bildirimi gitti, zilde eski görev satırı var", "simgedeki sayı yalnız fitness'ı sayar (1)", /"badge":"?1"?/.test(JSON.stringify(fcm?.payload || {})));
  const src = (await import("node:fs")).readFileSync(new URL("../../../src/features/home/Inbox.jsx", import.meta.url), "utf8");
  add(G, "Senin için penceresi", "sporcu tarafında Yapılacaklar yok, zil süzülür", /const actions = side \? \[\] : todo;/.test(src) && /showInbox\(profile, x\)/.test(src));
}

// ---------------- Bildirim testi (Ayarlar › Testler › Bildirim testi) ----------------
{
  const G = "Bildirim testi (deneme kayıtları)";
  const pt = await import("@/lib/pushTest");
  const api = await import("@/app/api/push-tests/route");
  const ack = (await import("@/app/api/ack/route")).POST;
  const { ackSig } = await import("@/lib/server/pushSend");
  reset();
  const own = () => get("users/own");
  const inbox0 = (own().inbox || []).length;
  const r = quiet(async () => (await api.POST({ uid: "own", json: async () => ({ kind: "task" }) })).body)();
  const id = (await r).id;
  const t = own().pushTests?.[id];
  add(G, "\"Yeni görev\" 30 sn düğmesine basıldı", "deneme kaydı yalnız kişinin belgesinde, 30 sn sonrası için", !!t && Math.abs(Date.parse(t.due) - Date.parse(t.at) - 30e3) < 2000 && own().pushTestAt === t.due);
  add(G, "deneme metni", "gerçek görev metni", t?.title === "Yeni görev" && /^Motor yağını al/.test(t?.body));
  await run();
  add(G, "zaman gelmeden zamanlayıcı çalıştı", "henüz gitmez", !F.sent.some((x) => /^test-/.test(x.payload?.tag || "")));
  put("users/own", { ...own(), pushTests: { [id]: { ...t, due: new Date(Date.now() - 1000).toISOString() } } });
  await run();
  const s = F.sent.filter((x) => x.payload?.tag === `test-${id}`);
  add(G, "30 sn geçti, zamanlayıcı çalıştı", "telefona bir kez gider, \"zamanlayıcı\" yazılır, bekleyen kalmaz", s.length === 1 && s[0].to === "e-own" && own().pushTests[id].via === "zamanlayıcı" && !own().pushTestAt);
  add(G, "zil ve simgedeki sayı", "gerçek gibi zile yazılır, simgedeki sayı gider", (own().inbox || []).length === inbox0 + 1 && own().inbox[0].tag === `test-${id}` && s[0].payload.badge === 1);
  await run();
  add(G, "zamanlayıcı yine çalıştı", "ikinci kez gitmez", F.sent.filter((x) => x.payload?.tag === `test-${id}`).length === 1);
  const a = s[0].payload.ack;
  await quiet(ack)({ json: async () => a });
  add(G, "telefon bildirimi aldı (onay)", "\"Ulaştı\" zamanı yazılır", !!own().pushTests[id].got);
  const before = own().pushTests[id].got;
  await quiet(ack)({ json: async () => ({ ...a, s: ackSig("own", "pushTests", id, "ali") }) });
  await quiet(ack)({ json: async () => ({ ...a, i: "baska" }) });
  add(G, "imzası tutmayan onay", "kabul edilmez", own().pushTests[id].got === before && !own().pushTests.baska);

  // 1 saat önce hatırlatması: plan ~1 saat 1 dk sonra; hatırlatma zamanı gelince gerçek kuralla gider
  F.sent.length = 0;
  const rm = pt.newTest("remind", { id: "r1", now: new Date(Date.now() - 150e3) });
  put("users/own", { ...own(), pushTests: { r1: rm }, pushTestAt: rm.due });
  const fresh = pt.newTest("remind", { id: "r2" });
  add(G, "\"1 saat önce\" denemesi oluşturuldu", "planın saati 61-62 dk sonra, hatırlatma 30-120 sn içinde", (() => { const w = (Date.parse(fresh.due) - Date.now()) / 1000; return w >= 25 && w <= 120; })());
  add(G, "hatırlatma zamanından önce", "gitmez", pt.testDue(fresh) === false);
  await run();
  const rs = F.sent.find((x) => x.payload?.tag === "test-r1");
  add(G, "hatırlatma zamanı geldi, zamanlayıcı çalıştı", "\"Antrenman 1 saat sonra\" · saat · Liman gider", !!rs && rs.payload.title === "Antrenman 1 saat sonra" && /Liman$/.test(rs.payload.body) && own().pushTests.r1.via === "zamanlayıcı");
  const gone = pt.newTest("remind", { id: "r3", now: new Date(Date.now() - 2 * 3600e3) });
  put("users/own", { ...own(), pushTests: { ...own().pushTests, r3: gone }, pushTestAt: gone.due });
  await run();
  add(G, "plan saati geçti, hatırlatma gitmemişti", "kayda nedeni yazılır, gönderilmez", !!own().pushTests.r3.err && !F.sent.some((x) => x.payload?.tag === "test-r3"));

  put("users/own", { ...own(), pushTests: { ...own().pushTests, eski: { kind: "task", at: new Date(Date.now() - 4 * 3600e3).toISOString(), due: "x", sent: "x" } } });
  await quiet(async () => api.POST({ uid: "own", json: async () => ({ kind: "chat" }) }))();
  add(G, "3 saatten eski deneme", "yeni deneme açılınca silinir", !own().pushTests.eski);
  const rid = (await quiet(async () => (await api.POST({ uid: "own", json: async () => ({ kind: "receipt" }) })).body)()).id;
  F.sent.length = 0;
  await quiet(async () => api.POST({ uid: "own", json: async () => ({ run: rid }) }))();
  add(G, "uygulama açık, 30 sn dolmadan sayfa göndermek istedi", "erken gitmez", !F.sent.some((x) => x.payload?.tag === `test-${rid}`));
  put("users/own", { ...own(), pushTests: { ...own().pushTests, [rid]: { ...own().pushTests[rid], due: new Date(Date.now() - 6000).toISOString() } } });
  await quiet(async () => api.POST({ uid: "own", json: async () => ({ run: rid }) }))();
  await quiet(async () => api.POST({ uid: "own", json: async () => ({ run: rid }) }))();
  add(G, "30 sn geçti, gitmemişti, uygulama açık", "sayfa ister, bir kez gider (yol \"uygulama\")", F.sent.filter((x) => x.payload?.tag === `test-${rid}`).length === 1 && own().pushTests[rid].via === "uygulama");
  const beat = get("system/scheduler") || {};
  add(G, "zamanlayıcı çalıştı", "başlangıç ve bitiş saati yazılır (sayfada \"Zamanlayıcı\" satırı)", !!beat.start && !!beat.end && beat.end >= beat.start);
  const gb = (await quiet(async () => api.GET({ uid: "own" }))()).body;
  add(G, "Bildirim testi sayfası açıldı", "zamanlayıcının son çalışması okunur", gb.end === beat.end);
  put("users/own", { ...own(), inbox: [{ id: "g1", tag: "plan-p9", title: "Gerçek", at: new Date().toISOString() }, ...(own().inbox || [])] });
  await quiet(async () => api.DELETE({ uid: "own" }))();
  add(G, "zilde gerçek bildirim de vardı", "temizlemede gerçek bildirim kalır", own().inbox.some((x) => x.id === "g1"));
  add(G, "\"Kaydı temizle\"", "tüm deneme kayıtları ve zildeki deneme bildirimleri silinir", !own().pushTests && !own().pushTestAt && !(own().inbox || []).some((x) => x.tag.startsWith("test-")));
  add(G, "gerçek planlar", "denemeler plan listesine yazılmaz", ![...F.store.keys()].some((k) => k.startsWith("orgs/own/plans/")));
}

// ---------------- Simgedeki sayı (iPhone uygulaması) ----------------
{
  const G = "Simgedeki sayı (iPhone uygulaması)";
  const { badgeMessage, fcmMessage } = await import("@/lib/fcmMessage");
  const badge = (await import("@/app/api/badge/route")).POST;
  reset();
  put("users/own", { ...get("users/own"), push: { w: { endpoint: "e-own", keys: {} }, i: { fcm: "t-ios", app: "ios" }, a: { fcm: "t-and", app: "android" } } });
  const now = Date.now();
  const at = (s) => new Date(now - s * 1000).toISOString();
  put("users/own", { ...get("users/own"), inbox: [{ id: "1", tag: "a", at: at(10) }, { id: "2", tag: "b", at: at(20) }, { id: "3", tag: "c", at: at(30) }], inboxSeen: at(25) });
  F.sent.length = 0;
  let r = (await quiet(badge)({ uid: "own" })).body;
  const ios = F.sent.filter((x) => x.to === "t-ios");
  add(G, "zilde 2 görülmemiş bildirim var, uygulama sayıyı bildirdi", "iPhone'a yalnız sayı (2) gider, yazı ve ses yok", r.count === 2 && ios.length === 1 && ios[0].payload.apns.payload.aps.badge === 2 && !ios[0].payload.notification && !ios[0].payload.apns.payload.aps.sound);
  add(G, "aynı hesapta Android ve tarayıcı da var", "yalnız iPhone uygulamasına gider", F.sent.length === 1);
  put("users/own", { ...get("users/own"), inboxSeen: at(0) });
  F.sent.length = 0;
  r = (await quiet(badge)({ uid: "own" })).body;
  add(G, "Seyhun zile baktı (hepsi görüldü)", "simgedeki sayı 0 yapılır", r.count === 0 && F.sent[0]?.payload.apns.payload.aps.badge === 0);
  add(G, "sayı istemciden alınmaz", "sunucu zilden hesaplar", badgeMessage("t", -3).apns.payload.aps.badge === 0 && badgeMessage("t", 5000).apns.payload.aps.badge === 999);
  // Önceki hata: iPhone uygulamasında navigator.setAppBadge yok, sayıyı indiren hiçbir yol yoktu
  const fs = await import("node:fs");
  const dp = fs.readFileSync("src/features/data/DataProvider.jsx", "utf8");
  const sw = fs.readFileSync("mobil/ios/App/App/VeloraPlugin.swift", "utf8");
  add(G, "uygulama açıkken zil görüldü (iPhone uygulaması)", "sayıyı uygulama yazar, eski uygulamada sunucu", /iosBadgeKind\(\)/.test(dp) && /setIosBadge\(n\)/.test(dp) && /\/api\/badge/.test(dp) && /name: "badge"/.test(sw) && /setBadgeCount/.test(sw));
  add(G, "yeni bildirim (sayı 3)", "iPhone bildiriminde de simge sayısı 3", fcmMessage("t", { title: "x", badge: 3 }).apns.payload.aps.badge === 3);
}

// ---------------- Aynı telefonda hesap değiştirme (çıkış / başka hesapla giriş) ----------------
// Seyhun 2026-12-22: "ana hesaptan çıktım, sporcu hesabıyla girdim, ana hesabın bildirimleri o telefona gelmeye devam ediyor"
{
  const G = "Telefonda hesap değiştirme";
  const { POST: claim } = await import("@/app/api/push-claim/route");
  const claimAs = quiet(async (uid, body) => (await claim({ uid, json: async () => body })).body);
  const tel = "https://web.push.apple.com/telefon-b";
  reset();
  put("users/own", { ...get("users/own"), push: { "k-own": { endpoint: "e-own", keys: {} }, db1: { endpoint: tel, keys: {} } } });
  put("users/mete", { ...get("users/mete"), push: {} });
  let r = await claimAs("mete", { key: "db1", endpoint: tel });
  add(G, "eski yol: sporcu hesabında bu telefon kayıtlı değil", "ana hesaptan silinmezdi (hatanın nedeni)", r.removed === 0 && !!get("users/own").push.db1);
  r = await claimAs("mete", { key: "db1", endpoint: tel, release: true });
  add(G, "sporcu Mete o telefonla girdi (bildirimi açmamış olsa da)", "telefon ana hesaptan çıkarılır, ana hesabın diğer telefonu kalır", r.removed === 1 && !get("users/own").push.db1 && !!get("users/own").push["k-own"]);
  plan("p9", { assignees: ["own"] });
  F.sent.length = 0;
  await call("ali", { kind: "plan", id: "p9" });
  add(G, "sonra ana hesaba bildirim gitti", "o telefona gitmez", !F.sent.some((x) => x.to === tel));
  put("users/own", { ...get("users/own"), push: { ...get("users/own").push, db1: { endpoint: tel, keys: {} } } });
  r = await claimAs("own", { key: "db1", endpoint: tel, forget: true });
  add(G, "ana hesaptan çıkış", "sunucu telefonu ana hesaptan hemen siler", r.removed === 1 && !get("users/own").push.db1);
  r = await claimAs("own", { key: "db1", endpoint: "http://kotu" , release: true });
  add(G, "geçersiz adres", "reddedilir", r.error === "Geçersiz abonelik");
  const fs = await import("node:fs");
  const push = fs.readFileSync("src/lib/push.js", "utf8");
  const wipe = fs.readFileSync("src/lib/deviceWipe.js", "utf8");
  add(G, "her girişte (oturum başına bir kez)", "telefon önceki hesaplardan çıkarılır, izin sorulmaz", /if \(p\?\.uid\) releaseHere\(\)/.test(push) && /release: true/.test(push));
  add(G, "çıkışta telefon anahtarı", "hatırlanır, silinmez (sonraki girişte de bulunur)", /"sa_push_dev"/.test(wipe) && /forget: true/.test(push));
}

// ---------------- Bildirime dokununca sayfa açılır (takılmadan) ----------------
// Seyhun 2026-11-20 "mesaj bildirimine tıklayınca ekran dönüp kalıyor": geçiş takılırsa sayfa tam yüklemeyle açılır (lib/openOutside.js)
{
  const G = "Bildirime dokununca açılış";
  const { insidePath, samePlace, arrived, NAV_WAIT } = await import("@/lib/openOutside");
  const B = "https://sesliasistan.netlify.app/plans";
  add(G, "mesaj bildirimi (/messages?c=abc)", "uygulama içi yol olarak açılır", insidePath("/messages?c=abc", B) === "/messages?c=abc");
  add(G, "bildirimde tam adres", "aynı siteyse yola çevrilir", insidePath("https://sesliasistan.netlify.app/dues", B) === "/dues");
  add(G, "başka site ya da /api adresi", "açılmaz", insidePath("https://ornek.com/x", B) === null && insidePath("/api/notify", B) === null);
  add(G, "adressiz bildirim", "ana sayfa", insidePath("", B) === "/" && insidePath(undefined, B) === "/");
  add(G, "zaten o sohbetteyken", "yeniden açılmaz", samePlace("/messages?c=a", "/messages?c=a") && !samePlace("/messages?c=b", "/messages?c=a"));
  add(G, "geçiş oldu, ana sayfa adresi sadeleştirdi (/?open=… → /)", "tam yükleme yapılmaz", arrived("/?open=task:1", "/", ["/"]));
  add(G, "geçiş 4 sn'de olmadı (adres hiç değişmedi)", "sayfa tam yüklemeyle açılır", !arrived("/messages?c=a", "/plans", []) && NAV_WAIT <= 5000);
  const fs = await import("node:fs");
  const pwa = fs.readFileSync("src/features/pwa/Pwa.jsx", "utf8");
  const ios = fs.readFileSync("src/features/ios/IosBridge.jsx", "utf8");
  const sw = fs.readFileSync("public/sw.js", "utf8");
  add(G, "uygulama bildirimi, widget, sayaç", "hepsi aynı takılmayan yoldan açılır", /wireNativePush\(\(url\) => openOutside\(router, url\)\)/.test(pwa) && /listenWorkerOpen\(router\)/.test(pwa) && !/router\.push\(/.test(ios));
  add(G, "web bildirimi, sayfa service worker'a bağlı değil", "sayfaya \"aç\" mesajı gider (önceden hiçbir şey olmuyordu)", /postMessage\(\{ sa: "open", url \}\)/.test(sw));
}

for (const [g, cases] of Object.entries(rows)) group(g)(cases.map(([say, desc, got, ok]) => [say, { desc, fn: () => got, ok }]));

// Bildirim metinleri: başlıkta ne olduğu, altında ayrıntı (Seyhun 2026-11-29 "bildirimler daha profesyonel görünsün").
//   Başlık "Yeni antrenman", ayrıntı "Yarın 16:00 · Liman"; "Antrenman iptal edildi", "Bugün 16:00 · Neden: rüzgâr".
//   iPhone ve Android iki satır gösterir (public/sw.js, lib/fcmMessage.js); zil penceresinde de başlık + alt satır.
//   Üstteki uygulama adı (Velora) işletim sisteminindir, metne yazılmaz. Önceki kural (2026-10-20, tek cümle) kalktı.
import { isTraining } from "./notifyRules.js";

const TZ = "Europe/Istanbul";
const MON = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// Başlık kısa, ayrıntı biraz uzun olabilir
export const say = (title, body = "") => ({ title: cut(clean(title), 80), body: cut(clean(body), 300) });
// Ayrıntı parçaları "·" ile: "Yarın 16:00 · Liman"
export const dot = (...a) => a.flat().map(clean).filter(Boolean).join(" · ");
const low = (s) => String(s || "").toLocaleLowerCase("tr-TR");
// Adı yalnız "Antrenman" olan plan: ayrıntıda tekrar yazılmaz
const plain = (t) => /^antre?nman$/i.test(clean(t));

// Saatin bulunma eki, okunuşuna göre: 16:00'da (on altı), 11:00'de (on bir), 10:15'te (on beş), 09:40'ta (kırk)
const SUFFIX = ["da", "de", "de", "te", "te", "te", "da", "de", "de", "da"]; // sıfır bir iki üç dört beş altı yedi sekiz dokuz
const TENS = { 1: "da", 2: "de", 3: "da", 4: "ta", 5: "de" }; // on yirmi otuz kırk elli
function spoken(n) {
  return n % 10 ? SUFFIX[n % 10] : n ? TENS[n / 10] : "da";
}
export function atTime(hm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm || "");
  if (!m) return hm || "";
  const h = +m[1];
  const min = +m[2];
  return `${hm}'${min ? spoken(min) : h ? spoken(h) : "da"}`;
}

export const todayIn = (tz = TZ) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
// "Bugün", "Yarın", "Dün" ya da "3 Eki"
export function dayLabel(date, today = todayIn()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return "";
  const diff = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 864e5);
  if (diff === 0) return "Bugün";
  if (diff === 1) return "Yarın";
  if (diff === -1) return "Dün";
  return `${+date.slice(8, 10)} ${MON[+date.slice(5, 7) - 1]}`;
}
// Gönderen adı: yalnız ad ("Ali Kaya" → "Ali")
const who = (name) => String(name || "").trim().split(/\s+/)[0] || "";
// Ayrıntıdaki zaman: "Yarın 16:00", "3 Eki", "Bugün"
const whenOf = (date, time, today) => [dayLabel(date, today), time].filter(Boolean).join(" ");
// Son gün: "Son gün yarın", "Son gün 3 Eki"
const until = (due, today) => (due && dayLabel(due, today) ? `Son gün ${dayLabel(due, today).replace(/^(Bugün|Yarın|Dün)$/, (w) => low(w))}` : "");
const kindOfPlan = ({ title, cat }) => (isTraining({ title, cat }) ? "antrenman" : "plan");
const cap = (s) => (s ? s[0].toLocaleUpperCase("tr-TR") + s.slice(1) : s);

// Birine görev/plan/not verildi (ya da sporcuya yeni antrenman): "Yeni antrenman" · "Yarın 16:00 · Liman"
// Fatura görevi: tutar da ("Fatura öde · 1.250 TL · Son gün 15 Eki")
export function assignedText({ kind, title, date, time, due, place, pay, from, cat }, today = todayIn()) {
  const t = clean(title);
  if (kind === "plan") {
    const k = kindOfPlan({ title: t, cat });
    return say(`Yeni ${k}`, dot(plain(t) ? "" : t, whenOf(date, time, today), place));
  }
  if (kind === "task") return say("Yeni görev", dot(t, pay, until(due, today)));
  return say("Yeni not", dot(t, who(from)));
}

// Kişi (çalışan, sporcu…) yeni kayıt ekledi: ana hesaba. "Ali yeni görev ekledi" · "Yelken tamiri · Son gün bugün"
const KIND_ADD = { plan: "plan", task: "görev", note: "not" };
export function addedText({ kind, title, date, time, due, place, from }, today = todayIn()) {
  const t = clean(title);
  const extra = kind === "plan" ? [whenOf(date, time, today), place] : kind === "task" ? [until(due, today)] : [];
  return say(`${who(from) || "Biri"} yeni ${KIND_ADD[kind] || "kayıt"} ekledi`, dot(t, extra));
}

// Plan hatırlatması: "Antrenman 1 saat sonra" · "16:00 · Liman"; "Antrenman yarın" · "16:00 · Liman"; tüm gün "Tüm gün · Liman"
export function reminderTextOf(plan, lead) {
  const t = clean(plan.title) || "Plan";
  if (!plan.time) return say(`${t} ${lead >= 1440 ? "yarın" : "bugün"}`, dot("Tüm gün", plan.place));
  if (lead >= 1440) return say(`${t} yarın`, dot(plan.time, plan.place));
  return say(`${t} ${lead >= 60 ? `${lead / 60} saat` : `${lead} dk`} sonra`, dot(plan.time, plan.place));
}

const KIND_TR = { plan: "Plan", task: "Görev", note: "Not" };
// Atanan kişi işi bitirdi: "Görev tamamlandı" · "Motor yağı · Ali"
const DONE = { plan: "Plan gerçekleşti", task: "Görev tamamlandı", note: "Not okundu" };
export const doneText = ({ kind, title, from }) => say(DONE[kind] || "Tamamlandı", dot(title, who(from)));

// Çalışan kendi kaydı için silme isteği gönderdi: "Ali silmek istiyor" · "Motor yağı"
export const deleteReqText = ({ title, from }) => say(`${who(from) || "Biri"} silmek istiyor`, title);

// Fiş ödendi: "Fişin ödendi" · "Marin Yedek Parça · 1.460 ₺"
export const paidText = ({ merchant, amount }) => say("Fişin ödendi", dot(merchant || "Fiş", amount));

// Deneme
export const testText = () => say("Bildirimler açık", "Bu telefona bildirim gelecek.");

// Kayıt değişti: "Antrenman değişti" · "Yarın 11:00 · İskele"; görev "Motor yağı değişti" · "Son gün yarın"
export function changedText({ kind, title, date, time, due, place }, today = todayIn()) {
  const t = clean(title) || KIND_TR[kind] || "Kayıt";
  const w = kind === "plan" ? dot(whenOf(date, time, today), place) : kind === "task" ? until(due, today) : "";
  return say(`${t} değişti`, w);
}
// Kayıt silindi: "Antrenman kaldırıldı" · "Yarın 10:00"
export function deletedText({ kind, title, date, time }, today = todayIn()) {
  const t = clean(title) || KIND_TR[kind] || "Kayıt";
  return say(`${t} kaldırıldı`, kind === "plan" ? whenOf(date, time, today) : "");
}
// Plan iptal edildi: "Antrenman iptal edildi" · "Bugün 16:00 · Neden: rüzgâr"
export function cancelledText({ title, date, time, reason }, today = todayIn()) {
  const t = clean(title) || "Plan";
  return say(`${t} iptal edildi`, dot(whenOf(date, time, today), reason && `Neden: ${reason}`));
}
// Çalışan/aile fiş ekledi, ödeme bekliyor (ana hesaba): "Ödeme bekleyen fiş" · "Marin Yedek Parça · 1.460 ₺ · Elif"
export const receiptNewText = ({ merchant, amount, from }) => say("Ödeme bekleyen fiş", dot(merchant || "Fiş", amount, who(from)));

// Mesaj: başlıkta gönderen (grupta "Ali · Ekip"), altında mesaj
export const chatText = ({ from, group, text }) => say(dot(who(from) || "Biri", group), text);
// Fitness
export const fitProgramText = (title) => say("Yeni fitness programı", dot(title || "Antrenman programı", "Açmak için dokun"));
export const fitNudgeText = (name) => say("Bugünkü antrenmanın bekliyor", name ? `${name} henüz yapılmadı` : "");

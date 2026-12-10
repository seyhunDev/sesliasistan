// Asistan yönlendirmesi: söylenen cümle hangi işe gider? (inceleme adım 5: "önce anla, sonra yap")
// Saf işlev: cümle + bağlam → sıralı aday işler. AssistantSheet `run()` adayları sırayla dener (bir iş "bu benim değil"
// derse sonrakine geçer), testler (yerel/yonlendirme.mjs) aynı işlevi sınar; böylece test ile uygulama ayrışamaz.
// Bekleyen sorular (yarış sorusu, kişi, onay, günlük, taslak, kart) burada değil: onlar run()'da bu adaylardan önce
// (EARLY dışındakiler taslak/kart cevabından sonra) çözülür.
import { reportAsk } from "@/lib/assistReport";
import { testsAsk } from "@/features/tests/testWords";
import { chatOpAsk, chatReadAllAsk, isEnd, isNoMore, msgArchAsk, msgDeleteAsk, undoLast } from "@/lib/assistantLocal";
import { wantsLog, bareLog, isLogAnswer } from "@/lib/trainingLog";
import { wantsEvent } from "@/features/events/eventWords";
import { wantsInventory } from "@/features/inventory/invWords";
import { athleteIn, fitLocal, guideWord, wantsFitness } from "@/lib/fitness/words";
import { seaAsk } from "@/lib/sea";
import { bulkCommand, bulkListCommand, parentsCommand } from "@/lib/topluAntrenman";
import { camsAsk } from "@/lib/cams";
import { fold } from "@/lib/fitness/exercises";
import { wantsFood } from "@/lib/fitness/food";
import { foodOrderAsk } from "@/yemek/voice";
import { SAMPLE_PLACES } from "@/yemek/sample";
import { bodyCommand } from "@/lib/athleteBody";
import { wantsPost, wantsPostOpen } from "@/features/posts/postModel";
import { raceAsk, wantsRaceOpen, findRace, raceJobHere, wantsRaceText } from "@/features/athletes/raceNav";
import { wantsPerson } from "@/features/people/assistPerson";
import { localNavigate } from "@/lib/nav";
import { wantsSchedule } from "@/features/schedule/scheduleWords";
import { parseBirthday } from "@/lib/birthdayParse";
import { invoiceCommand } from "@/lib/invoices";
import { payeeAsk } from "@/lib/payee";
import { shopCommand } from "@/features/shop/shopWords";
import { wantsAttendance } from "@/features/athletes/access";
import { messageFirst, isQuestion, wantsNote } from "@/lib/steps";
import { localCommand, localCreate } from "@/lib/commands";
import { matchesWant, readyCreateRow } from "@/lib/brain/readyData";
import { todayStr } from "@/lib/utils/format";
import { absentNotifyCommand, athleteCommand, athleteOpenCommand, personOpenCommand, birthdayDeleteCommand, callCommand, cashCommand, duesCommand, groupCreateCommand, hotelAddCommand, incomeCommand, invoiceTaskCommand, personDeleteCommand, raceHereCommand, receiptPayCommand, receiptScopeCommand, shopClearCommand } from "@/lib/assistMore";
import { matchPerson } from "@/lib/names";
import { isPronoun } from "@/lib/convoContext";
import { versionAsk } from "@/lib/buildInfo";
import { updateAsk } from "@/lib/newVersion";
import { inboxClearAsk } from "@/lib/inbox";
import { resultsAsk } from "@/lib/resultSheet";
import { debtAsk, debtCommand } from "@/lib/debts";
import { wordCommand } from "@/lib/englishWords";
import { grpCommand, timerCommand, windCommand } from "@/lib/raceLive";
import { penCommand, roundCommand, routeCommand, screenCommand } from "@/lib/raceRounds";
import { bilgiCommand } from "@/lib/bilgi";
import { COURSE_WORD, courseAsk, courseCommand, courseRelative, courseUndo } from "@/lib/raceCourse";
import { trainCommand, raceToday } from "@/lib/trainVoice";
import { attQueryAsk } from "@/lib/attQuery";
import { clubAsk } from "@/lib/clubAsk";
import { infoAsk } from "@/lib/infoAsk";
import { contactScanCommand } from "@/lib/contactQr";
import { chatPlanAsk } from "@/lib/chatPlan";

// Soru gibi (soru cümlesi ya da "göster", "listele", "özetle"): yerel akışlara cevap sayılmaz
export const QUESTION = { test: (s) => isQuestion(s) || /(?<![\p{L}])(ne var|göster\p{L}*|listele\p{L}*|özetle\p{L}*)(?![\p{L}])/u.test(String(s || "").toLocaleLowerCase("tr-TR")) };

// Var olan kaydı değiştiren istek (sil, iptal, ertele, tamamla…): tür sayfasında da yeni kayıt sanılmaz (prefer'e girmez)
export const CHANGE = { test: (s) => /(?<![\p{L}])(sil|siler|silin|sile|silelim|kaldır\p{L}*|iptal|ertele\p{L}*|tamamla\p{L}*|bitti|bitir\p{L}*|yapıldı|değiştir\p{L}*|güncelle\p{L}*|kaydır\p{L}*|öne al\p{L}*)(?![\p{L}])/u.test(String(s || "").toLocaleLowerCase("tr-TR")) };

// Taslak yokken yalnız "kaydet": yapay zekaya gitmez (kaydetmeden "kaydettim" diyebiliyordu)
export const BARE_SAVE = /^(kaydet|kaydeder misin|kaydedebilirsin|kaydet gitsin|onayla)[\s.!]*$/i;

// Bekleyen taslak/kart cevabından ÖNCE denenen işler (antrenman günlüğü, etkinlik, envanter kendi akışlarında kalır)
// Yapay zeka önce: Hazır cevaplar (c.quick, lib/quickMode.js) kapalıyken soru ve kayıt cümleleri yerel kurallarla
// cevaplanmaz; yerelde yalnız cihaz işleri kalır. yonlendirme.js'deki hızlı özet de aynı düğmeye bağlı.
const DEVICE = new Set(["receipt", "meeting", "navigate"]);
export const EARLY = new Set(["close", "report", "tests", "logBare", "log", "event", "inventory", "foodOrder", "food", "fitness"]);

// Son eklenen işlerin (assistMore.js) hangisi: test ve öğrenme kaydı için ad; uygulamada runMore kendisi seçer
export function moreKind(s, c = {}) {
  const { owner, racer, path = "", names = [] } = c;
  const onRace = /^\/athletes\/races\/[\w-]+$/.test(path) && !/\/new$/.test(path);
  // "Bugünkü antrenmana kimler katıldı", "Ali dün geldi mi": yoklamadan cevap (plan değil)
  if (racer && attQueryAsk(s, c.today || "2000-01-01")) return "attQuery";
  // "kaç sporcumuz var", "sıradaki yarış ne zaman", "yaklaşan doğum günleri", "Ali'nin velisi kim", "Ali kaç yaşında"
  const ca = clubAsk(s);
  if (ca && (ca.kind === "birthdays" || racer)) return "clubAsk";
  // "ödenmemiş faturalar neler", "bu ay ne kadar harcadık", "okunmamış mesajım var mı"
  const ia = infoAsk(s, c.today || "2000-01-01");
  if (ia && (ia.kind !== "invoices" || owner)) return "infoAsk";
  if (owner && bilgiCommand(s)) return "bilgi";
  // Canlı ekran (isler/canliEkran.js): şamandıra dönüşü, parkur sırası, ekranda gösterme; az önce yazılan dönüşü "geri al"
  if (owner && racer && (routeCommand(s) || roundCommand(s) || screenCommand(s) || grpCommand(s) || penCommand(s) || (c.roundJust && courseUndo(s)))) return "liveScreen";
  // Antrenman sesle (isler/antrenmanSes.js; Yönet'in süresi): "2 dakika başlat", "sayacı bitir", "antrenmanı kaydet"; yarış günü Yönet dışında Yayın'ın
  if (owner && racer && trainCommand(s) && (path.startsWith("/bilgi/yonet") || (!path.startsWith("/athletes/races/") && !raceToday(c.races || [], c.today || "2000-01-01")))) return "trainVoice";
  if (racer && timerCommand(s)) return "raceTimer";
  if (owner && racer && c.courseJust && courseUndo(s)) return "raceCourse"; // parkura az önce yazılanı "geri al" / "yanlış"
  if (owner && racer && courseCommand(s)?.list.length > 1) return "raceCourse"; // "rüzgar kuzeybatı 12 knot, eksen 320" parkura
  // Parkur sekmesi açık (c.onCourse; uygulamada isler/yarisMedya courseView): soru, göreli cümle, rüzgâr ve sayılı/parkur sözlü her cümle parkura
  if (owner && racer && c.onCourse && (courseCommand(s) || courseAsk(s, {}) || courseRelative(s, {}) || COURSE_WORD.test(s.toLocaleLowerCase("tr-TR")) || /\d/.test(s))) return "raceCourse";
  if (owner && racer && windCommand(s)) return "raceWind";
  if (owner && racer && courseCommand(s)) return "raceCourse";
  if (onRace && racer && raceHereCommand(s)) return "raceHere";
  if (path === "/yaris" && racer && raceHereCommand(s)?.op === "groups") return "raceHere";
  if (owner && receiptPayCommand(s)) return "receiptPay";
  if (owner && receiptScopeCommand(s)) return "receiptScope";
  if (owner && racer && absentNotifyCommand(s)) return "absent";
  if (shopClearCommand(s)) return "shopClear";
  if (birthdayDeleteCommand(s)) return "bdayDelete";
  if (owner && personDeleteCommand(s)) return "personDelete";
  if (owner && contactScanCommand(s)) return "contactScan";
  if (groupCreateCommand(s)) return "groupCreate";
  if (onRace && racer && hotelAddCommand(s)) return "hotel";
  const bc = owner && racer ? bodyCommand(s) : null;
  if (bc && (bc.explicit || bc.op === "ask" || matchPerson(bc.name, names))) return "athleteBody";
  const po = owner && personOpenCommand(s);
  if (po && matchPerson(po.name, names)) return "personOpen";
  const ao = racer && athleteOpenCommand(s);
  if (ao && matchPerson(ao.name, names)) return "athleteOpen";
  if (owner && invoiceTaskCommand(s)) return "invoiceTask";
  const cc = callCommand(s);
  if (cc?.hotel && onRace) return "call";
  if (cc && !cc.hotel && matchPerson(cc.who, names)) return "call";
  if (owner && racer && duesCommand(s)) return "dues";
  if (owner && (cashCommand(s) || incomeCommand(s, c.today))) return "income";
  const ac = owner && racer ? athleteCommand(s) : null;
  if (ac && (ac.op === "add" || ac.explicit || matchPerson(ac.name, names) || (isPronoun(ac.name) && c.memo?.athlete))) return "athlete";
  return "";
}

// c: { owner (ana hesap), isStaff, racer (sporcu/yarış yetkisi), athleteSide (sporcu/veli/öğrenci), att (yoklama yetkisi),
//      guide (adım adım antrenman ekranı açık), myFit (sporcunun kendi fitness planı var), myFitToday (bugün var),
//      fitPeople (ana hesap: fitness planı olan sporcular [{ uid, name }]),
//      path, today, races, raceNames, names (kişi adları), logHere, invPage, fitHere (Fitness sayfası ya da açık fitness planı), foodHere (Fitness › Beslenme), foodRecent (az önce sesle yemek önerildi), attHere, curRace, onPost, drafts (taslak var), pending (onay kartı var),
//      chatHere (sohbet ekranı açık), askedMore, invAsk, askTo, prefer, skipRace, shop (alışveriş listesi var), focus (açık kayıt/sohbet), memo (sohbet hafızası), plans, tasks, notes }
// Dönen: [{ id, ...veri }] uygulanacak sırayla; son aday her zaman { id: "ai" }
export function routesOf(s, c = {}) {
  const out = [];
  const add = (id, data) => out.push({ id, ...data });
  const mf = messageFirst(s);
  const { owner, isStaff, racer, athleteSide, path = "", today = "" } = c;
  const nav = (x) => localNavigate(x, { names: c.names || [] });
  // Parkura az önce sesle yazılan yanlışsa: "geri al", "yanlış", "sil" (3 dk içinde; isler/yarisMedya courseJust) son eklenen kayıt silmeden önce
  if (owner && racer && c.courseJust && courseUndo(s)) add("more", { kind: "raceCourse" });
  // Canlı ekrana az önce yazılan dönüş: "geri al" (3 dk; liveScreen/liveActions roundJust); "ekranda 1. yarışın startını göster" yarışı açmaz
  if (owner && racer && c.roundJust && courseUndo(s)) add("more", { kind: "liveScreen" });
  const scr = owner && racer && screenCommand(s);
  if (scr) add("more", { kind: "liveScreen" });
  // Bilgi ekranı (isler/bilgi.js): "bilgi ekranına yaz: …" Mesajlar'a değil ekrana gider
  if (owner && bilgiCommand(s)) add("more", { kind: "bilgi" });
  // Toplu antrenman ve veli takvimi (yalnız ana hesap): "Aralık ve Ocak hafta sonlarına 10:30'da antrenman ekle" (isler/topluAntrenman.js)
  const bc = !mf && owner && !isStaff && !c.drafts ? bulkCommand(s, today || todayStr()) : null;
  const bl = !bc && !mf && owner && !isStaff && !c.drafts ? bulkListCommand(s) : null;
  if (bl) add("bulkList");
  if (bc) add("bulkTrain", { bc });
  const pc = !mf && owner && !isStaff && !bc ? parentsCommand(s, today || todayStr()) : null;
  if (pc) add("parentsCal", { pc });
  // Adım adım antrenman ekranı açık: "tamam", "sonraki", "bu hareketi atla" ekrandaki antrenmanı yürütür
  if (c.guide && guideWord(s)) add("guide");
  if ((isEnd(s) && !mf) || (c.askedMore && isNoMore(s))) add("close");
  if (!mf && updateAsk(s)) add("appUpdate");
  if (!mf && versionAsk(s)) add("version");
  // "Rapor oluştur": bugün asistana söylenenlerin raporu (lib/assistReport.js), Asistan raporu sayfası açılır
  if (reportAsk(s)) add("report");
  // "Testleri çalıştır" / "testleri aç": Testler sayfası (ana hesap), çalıştırınca telefondaki testlerin hepsi başlar
  const ta = owner && !mf ? testsAsk(s) : null;
  if (ta) add("tests", { run: ta === "run" });
  if (!mf && inboxClearAsk(s)) add("inboxClear");
  // Ana hesap: "Ali ile konuşmayı arşivle", "Ali'yle sohbeti herkes için sil" (silme onaylı; ChatProvider archive/deleteChat)
  const co = owner && !c.drafts ? chatOpAsk(s) : null;
  if (co) add("chatOp", { co });
  if (!c.drafts && chatReadAllAsk(s)) add("chatReadAll");
  // "Ali'nin attığı programı planlara ekle", "son dosyayı plana ekle": mesajdaki dosyadan plan (isler/mesajPlan.js)
  const cp = !c.drafts && !athleteSide ? chatPlanAsk(s) : null;
  if (cp) add("chatPlan", { cp });
  // Fitness sayfasında ya da açık fitness planında "bugünkü antrenmanı yaptım" fitness'tır, yelken günlüğü değil
  const fitFirst = c.fitHere && owner && !isStaff && wantsFitness(s, true);
  if (!mf && !athleteSide && !fitFirst && wantsLog(s) && bareLog(s)) add("logBare");
  if (!mf && !athleteSide && !fitFirst && (wantsLog(s) || (c.logHere && isLogAnswer(s) && !trainCommand(s)))) add("log"); // Antrenman sayfasında "2 dakika başlat" günlük değil
  if (!mf && !isStaff && wantsEvent(s)) add("event");
  if (!mf && !isStaff && wantsInventory(s, !!c.invPage) && !nav(s)) add("inventory");
  // "Mete'nin kilosu 52" sporcunun ölçümüdür: Fitness sayfasında da beslenme/fitness'a gitmez
  const bodyFirst = owner && racer && bodyCommand(s)?.explicit;
  // Beslenme fitness'tan önce: Fitness sayfasında "öğlen tavuk pilav yedim", "kilom 82" yemek/kilo kaydıdır
  // Yemek siparişi (ana hesap, Velora Yemek): "yemek siparişi ver", "sen seç sipariş ver", "Pizza Rüzgar'dan karışık söyle";
  // öneriden sonra "ilkini ver" (c.foodRecent). "pizza yedim" siparişe girmez, beslenme kaydıdır
  // "pizza söyle" mesaj gibi görünür: kimseye değilse ("Ali'ye söyle…" değil) ve "söyle" sondaysa siparişe
  // Market sesle yok (Seyhun 2026-10-25: market Velora Sanal'da, ana sayfadaki düğmeden açılır); "marketten süt al" alışveriş listesine gider
  const foMsg = mf && !/'(y?[ae]|n[ae])(?![\p{L}])/u.test(s) && /s[oö]yle\p{L}*[\s.!]*$/u.test(s);
  const fo = (!mf || foMsg) && owner && !isStaff ? foodOrderAsk(s, SAMPLE_PLACES, !!c.foodRecent) : null;
  if (fo) add("foodOrder", { fo });
  if (!fo && !mf && !bodyFirst && owner && !isStaff && wantsFood(s, !!c.foodHere) && !nav(s)) add("food");
  // Ana hesap: "sporcular bugün antrenman yaptı mı" her yerde. Sporcu (antrenörün hazırladığı programı varsa):
  // "bugünkü antrenmanım ne", "antrenmana başla", "bu hafta kaç antrenman yaptım"; yaptım/atladım bugün fitness antrenmanı varsa
  const fl = !mf ? fitLocal(s) : null;
  const myFitOp = isStaff && c.myFit && fl && (["today", "start", "stats"].includes(fl.op) || (c.myFitToday && ["done", "skip"].includes(fl.op)));
  // Ana hesap: "Ali bu hafta kaç antrenman yaptı" (Ali'nin fitness planı varsa)
  const fitWho = owner && !isStaff && c.fitPeople?.length && athleteIn(s, c.fitPeople) && /\b(antrenman|idman|fitness)\w*/.test(fold(s)) && /\b(yapt|yapmis|yapmadi|kac\b|durum)/.test(fold(s));
  if (!mf && !bodyFirst && ((owner && !isStaff && (wantsFitness(s, !!c.fitHere) || fl?.op === "athletes" || fitWho)) || (isStaff && c.myFit && (myFitOp || wantsFitness(s, !!c.fitHere)))) && !nav(s)) add("fitness");
  if (!c.drafts && !c.pending && BARE_SAVE.test(s)) add("bareSave");
  // "Atatürk Kupası'nın görselini aç": yarışın kayıtlı gönderisi açılır (yarış sayfası değil)
  if (!mf && owner && !isStaff && racer && wantsPostOpen(s)) add("postOpen");
  if (!mf && !isStaff && !c.onPost && wantsPost(s)) add("post");
  const ra = !mf && owner && racer ? resultsAsk(s) : null;
  if (ra) add("results", { ra });
  if (racer && !scr && (raceAsk(s) || (wantsRaceOpen(s) && /yarış|regat/i.test(s) && findRace(s, c.races || [], today)))) add("raceOpen");
  if (wantsPerson(s) && !(owner && contactScanCommand(s)) && !(owner && racer && athleteCommand(s)?.op === "add")) add("person");
  // Halka açık kameralar: "kameraları aç", "Ayvalık kameralarını göster" (isler/kamera.js); tekil "kamerayı aç" fiş kamerasıdır
  const cq = !mf && !athleteSide ? camsAsk(s) : null;
  if (cq) add("cams", { cq });
  const po = owner && personOpenCommand(s);
  const n = !(racer && athleteOpenCommand(s)) && !(po && matchPerson(po.name, c.names || [])) && nav(s);
  if (n) add("navigate", { nav: n });
  // Borçlar (yalnız ana hesap): "Ali'ye 500 lira borç verdim", "Ali borcunu ödedi", "kime ne kadar borç verdim"
  const dq = owner && !isStaff ? debtAsk(s) : null;
  const dc = !dq && !mf && owner && !isStaff ? debtCommand(s) : null;
  if (dq || dc) add("debt", { dq, dc });
  // İngilizce kelime çalışma: "resilient kelimesini ekle, bana çalıştır", "X kelimesini öğrendim", "çalıştığım kelimeler neler"
  const wc = !mf && !athleteSide ? wordCommand(s) : null;
  if (wc) add("words", { wc });
  // Deniz trafiği: "yanaşan gemi var mı", "limanda kaç gemi var", "Sahil Güvenlik nerede" (isler/deniz.js)
  const sq = !mf && !athleteSide ? seaAsk(s) : null;
  if (sq) add("sea", { sq });
  if (c.onPost) add("postEdit");
  if (!mf && wantsSchedule(s, path === "/schedule")) add("schedule");
  const bday = !mf && !wantsNote(s) && !/(sil|kaldır)\p{L}*[\s.!]*$/u.test(s) && !/\?\s*$|ne zaman|kaçında|hangi gün|kaç yaş|(?<![\p{L}])(kim|kimin|kimler|kimlerin|yaklaş\p{L}*|var mı|neler)(?![\p{L}])/iu.test(s) && parseBirthday(s);
  if (bday) add("birthday", { bday });
  // "Son mesajımı sil": açık sohbette (yoksa en son mesaj attığın sohbette) onay sorulup silinir
  const ma = !c.drafts ? msgArchAsk(s) : null;
  if (ma) add("msgArch", { ma });
  const md = !c.drafts && !ma ? msgDeleteAsk(s) : null;
  if (md) add("msgDelete", { md });
  const undo = !c.drafts && undoLast(s);
  if (undo) add("undo", { undo });
  const ia = c.invAsk;
  const ic = !isStaff && !c.drafts && !mf && !isQuestion(s) ? invoiceCommand(s) || (ia && !QUESTION.test(s) && s.split(" ").length <= 6 ? { ...ia, t: s } : null) : null;
  if (ic) add("invoice", { ic, asked: !!ia });
  const pq = !isStaff && owner && !c.drafts ? payeeAsk(s, today) : null;
  if (pq) add("payee", { pq });
  if (!mf && !c.drafts) add("more", { kind: moreKind(s, c) });
  const sc = c.shop ? shopCommand(s) : null;
  if (sc) add("shopping", { sc });
  if (c.askTo && !QUESTION.test(s)) add("askTo");
  if (!mf && c.att && wantsAttendance(s, !!c.attHere)) add("attendance");
  if (racer && !mf && !c.skipRace && (wantsRaceText(s, c.raceNames || []) || (c.curRace && raceJobHere(s)))) add("race");
  if (c.prefer && !c.drafts && !QUESTION.test(s) && !mf && !CHANGE.test(s)) add("prefer");
  const toFocus = !!c.focus && /(^|\s)(yaz|söyle|cevap ver|yanıtla|yanıt ver|gönder|ilet|haber ver)(\s*[:,]|[.!]?\s*$|\s)/i.test(s);
  // Yapay zeka önce (Seyhun 2026-10-21: "uygulama içinde cevaplar doğru olmuyor, kesinlikle yapay zekaya
  // göndermeliyiz"): kayıt, tamamlama, özet gibi işleri yapay zeka anlar; yerelde yalnız cihaz işleri kalır
  // (fiş kamerası, toplantı kaydı, sayfa açma). Hazır kalıplar (src/data/hazir-kaliplar.json) yalnız Hazır cevaplar açıkken.
  // Öğrenilen hazır kalıplar (yapay zekanın öğrenme kaydı, brain/aiPatterns.js) da yalnız Hazır cevaplar açıkken
  const rc = c.quick && !toFocus && !mf && !c.drafts ? readyCreate(s, today || undefined) || learnedCreate(s, c.learned, today || undefined) : null;
  const lc = rc || (!toFocus && localCommand(s, { plans: c.plans || [], tasks: c.tasks || [], notes: c.notes || [] }, undefined, { aiFirst: true }));
  const cmd = lc && (c.quick || DEVICE.has(lc.type)) ? lc : null;
  if (cmd) add("local", { cmd });
  add("ai", { toFocus });
  return out;
}

// Hazır kalıp kaydı: { type: "create", items, ready: true } ya da null
export function readyCreate(s, today = todayStr()) {
  const row = readyCreateRow(s);
  if (!row) return null;
  const cmd = localCreate(s, today);
  return matchesWant(cmd, row.want, today) ? { ...cmd, ready: true } : null;
}

// Öğrenilen kalıp kaydı: cümle hazır bir kalıba uyuyorsa kayıt kural motoruyla çıkarılır; türü kalıbın türü olmalı,
// kalıbın başlığı varsa başlıkta geçmeli (tutmazsa yapay zekaya gider). learned: store.js learnedReady
const KIND_OF = { "create:plan": "plan", "create:task": "task", "create:note": "note" };
export function learnedCreate(s, learned, today = todayStr()) {
  const hit = typeof learned === "function" ? learned(s) : null;
  if (!hit) return null;
  const cmd = localCreate(s, today);
  const items = cmd?.type === "create" ? cmd.items || [] : [];
  if (items.length !== 1 || items[0].type !== KIND_OF[hit.row.l]) return null;
  const want = fold(hit.slots["başlık"] || "");
  if (want && !fold(items[0].title || items[0].body || "").includes(want)) return null;
  return { ...cmd, ready: true, learned: hit.row.key };
}

// İlk aday (yapay zekasız tahmin): testler ve öğrenme için. "more" adayında yalnız tanınan iş sayılır.
export function routeOf(s, c = {}) {
  for (const r of routesOf(s, c)) {
    if (r.id === "more") {
      if (r.kind) return r.kind;
      continue;
    }
    if (r.id === "shopping") return r.sc.op === "add" || r.sc.op === "read" ? "shopping" : "shopping(mark)";
    if (r.id === "local") return r.cmd.type === "receipt" ? "receiptCam" : r.cmd.type === "meeting" ? "meeting" : r.cmd.type === "navigate" ? "navigate" : `local:${r.cmd.type}`;
    if (r.id === "logBare") return "log";
    if (r.id === "debt") return r.dq ? "debt(ask)" : `debt(${r.dc.op})`;
    if (r.id === "words") return `words(${r.wc.op})`;
    if (r.id === "sea") return `sea(${r.sq.q})`;
    return r.id;
  }
  return "ai";
}

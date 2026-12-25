"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { todayStr } from "@/lib/utils/format";
import { useAuth } from "@/features/auth/AuthProvider";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { useTakip } from "@/features/liveScreen/Takip";
import { Label, Seg, card } from "@/components/ui/Page";
import { Sheet } from "@/components/ui/Sheet";
import { PdfViewer } from "@/components/ui/PdfViewer";
import { useToast } from "@/components/ui/ToastProvider";
import { jobDone, jobFail, startJob } from "@/lib/jobs";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { raceExpired } from "@/lib/expiry";
import { withResults } from "@/lib/raceResults";
import { COACH_DOCS, COACH_FIELDS, DOCS, DOC_DEFAULT, cleanDocs, buildRaceDocs, cleanCoach, clubInfo, coachMissing, hotelInfo, loadFonts, missing, phoneMissing, rangeText, splitPages } from "./raceDocs";
import { raceNames } from "./raceNames";
import { applyNotice, kindOf, noticeDiff, readNotice, readNoticeText } from "./raceNotice";
import { dropNoticeFile, loadNoticeFile, noticeName, noticePdf, saveNoticeFile } from "./noticeFile";
import { NoticeDetails, NoticeUpload } from "./NoticeView";
import { MailTo } from "@/features/mail/MailTo";
import { openFile, printFile, shareFile } from "./fileActions";
import { BudgetView } from "./BudgetView";
import { tl, totals } from "./budget";
import { BUDGET_ONLY, buildAthleteSheet, sheetParts } from "./athleteSheet";
import { RaceSahneWx } from "./RaceWx";
import { Fold, RaceBarMid } from "./raceUi";
import { RaceAdd } from "./RaceAddSheet";
import { ContactLinks } from "./ContactLinks";
import { FORM_DOCS, FORM_NAMES, TaskLinks, isFinal } from "./TaskLinks";
import { takeRaceDraft } from "./raceDraft";
import { CLUB } from "@/lib/club";
import { ClubPick } from "@/features/clubs/ClubPick";
import { chooseClub } from "@/features/clubs/clubs";
import { RaceDayTop, dayStats, useRacePhase } from "./RaceDayTop";
import { RACE_KEY } from "@/features/posts/postModel";
import { loadPosts } from "@/features/posts/posts";
import { racePlanSync, racePlansOf, racePostOf } from "./raceLinks";
import { dropExtras, dropRaceFile, getExtras, getRaceFile, saveExtras, saveRaceFile } from "./raceFiles";
import { RACE_FILE_MAX, dropRaceStored, loadRaceFile, moveLocalExtras, uploadRaceFile } from "./raceStore";
import { cleanDone, racesNow, DOC_FIELDS, docsHash, cleanSkips, cleanTodos, doneFor, doneSteps, hiddenCount, raceHotels, shiftDay, stepsOf, todoKey, tripRows } from "./races";
import { initials, placeText } from "./RaceList";
import { fromShared } from "@/lib/sharedRace";
import { canShare } from "./sharedRaces";
import { t as tr, locale } from "@/lib/i18n";
import { SECS, partFiles, T, input, DOC_INFO, docPerson, withHotels, daysTo, shortDay, Pair, Row, Group, Check } from "./raceEditorOrtak";
import { SharedPick, RaceDone, Pick, DocFields } from "./RaceEditorParcalar";
import { RaceEvrak, RaceSporcular, RaceYaris, RaceYolculuk } from "./RaceBolumler";


 
  // site: Takip (?sec=site); belge: siteden gelen belgelerin tamamı

export function RaceEditor({ sec = "", uid = "", head = null, title = "", alert = null, sharedList = [], orgId, start, athletes, classes = [], athletesErr, onRetryAthletes, onSave, onDelete, plans = [], onOpenPlan, menu = false, onMenu, onPlan, onNoticePlan, onSyncPlan, onSaveAthlete, onMail, mailTo, onMailTo, coach: savedCoach, onCoach, siteDocs = null, siteNew = 0, onResultsFile = null }) {
  const { isOwner, profile: me } = useAuth(); // Canlı ekran yalnız ana hesapta
  // Kulüp ve antrenör (Velora sahibi olmayan; Seyhun 2026-12-07 "artık yayın diye bir şeyimiz yok"): ⋯ içinde Yayın ve Siteden bağla yok;
  // Yarış Yönet'te takibe açılmış aynı yarış (ad + başlangıç günü) varsa yalnız "Takip" → canlı ekran
  const admin = isVeloraAdmin(me?.email);
  const takipler = useTakip(5 * 60e3);
  // Kulübü seçilmemişse evrak hazırlanırken bir kez sorulur (antet ve katılım formu; Seyhun 2026-11-27). Kulüpsüz de geçilebilir.
  const [clubAsk, setClubAsk] = useState(false);
  const clubAsked = useRef(false);
  const router = useRouter();
  const toast = useToast();
  const confirmIt = useConfirm();
  const [r, setR] = useState(start);
  const [noticeInfo, setNoticeInfo] = useState(false);
  // Yeni yarış önce tek soruyla başlar: talimat var mı? (talimatla ya da elle ad, tarih, yer) → sonra sayfa
  const [begun, setBegun] = useState(!!start.id);
  // Tek ⋯ (Seyhun 2026-10-30, yaris-yapi): multimedya sayfasının ⋯ menüsünden gelen bölüm ?sec= ile açılır (prep, people, docs, trip, budget, edit, del)
  const [sec0] = useState(sec);
  // Sitesi bağlı yarış yarış günü dışında Takip ile açılır (Seyhun 2026-11-05)
  // Hazırlık her zaman "sum" (yeni görünüm 2026-11-06: yarış günü de sekmeler sayfada; eski ?sec=prep bağlantıları Hazırlık'ı açar)
  // Sade (Seyhun 2026-11-09 "Yap", örnek yaris-tasarim öneri): yarış günü ve sonrası Takip, yarıştan önce Hazırlık açılır
  // tab: tek sayfada kayılacak bölüm (eski sekme adları; 2026-12-07); açılışta ?sec= varsa o bölüm
  const [tab, setTab] = useState(() => (SECS.includes(sec0) ? sec0 : "sum"));
  const [edit, setEdit] = useState(sec0 === "edit"); // yarışın adı, tarihi, yeri (başlık kartına dokununca)
  // Sekmeye ya da yarış bilgisi penceresine git
  const go = (t) => (t === "edit" ? setEdit(true) : setTab(t));
  const [pick, setPick] = useState(false);
  const [allPeople, setAllPeople] = useState(false);
  const [docsMore, setDocsMore] = useState(false); // Evrak › Belgeler ve ayarlar
  // Yarış › Takip / Belgeler (sitesi bağlı yarış): yarış günü ve sonrası Takip açık gelir
  const [trk, setTrk] = useState(() => (siteDocs && (sec0 === "site" || sec0 === "belge" || (start.startDate && todayStr() >= start.startDate)) ? (sec0 === "belge" ? "belge" : "site") : ""));
  const [fix, setFix] = useState(null); // bilgisi tamamlanacak sporcu
  // Seçili belgeler yarışta saklanır (yeni yarışta hepsi, kulüp izin yazısı kapalı)
  const [startDocs] = useState(() => cleanDocs(start.docs));
  const [docs, setDocs] = useState(() => startDocs || DOC_DEFAULT);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null); // hazırlanan PDF
  const [stale, setStale] = useState(false); // hazır evrak bir bilgi değişince geçersiz oldu (yeniden hazırlanmalı)
  const [mailText, setMailText] = useState(""); // hazır PDF'in mail metni
  const [made, setMade] = useState(null); // { at, pages } hazırlanma zamanı (bu cihazda saklı)
  // Bu cihazdaki kopyaya bakıldı mı (Seyhun 2026-10-26: "hiçbir değişiklik olmadan evrak yenilemesi istiyor"): bakılana kadar "yenile" denmez
  const [checked, setChecked] = useState(false);
  const [parts, setParts] = useState([]); // her belge ayrı PDF: [{ key, title, file, pages }]
  const [extras, setExtras] = useState([]); // eski düzen: yalnız bu telefonda kalan eklenen evrak [{ id, name, type, blob, at }] (Firebase'e gönderilir)
  // Hazır PDF bu cihazda saklıdır; sayfaya dönünce yeniden hazırlamak gerekmez
  useEffect(() => {
    let live = true;
    getRaceFile(start.id).then((f) => {
      if (live) setChecked(true);
      if (!live || !f?.blob) return;
      setFile(new File([f.blob], f.name, { type: "application/pdf" }));
      if (Array.isArray(f.docs) && f.docs.length && !startDocs) setDocs(cleanDocs(f.docs));
      setMailText(f.mailText || "");
      setMade({ at: f.at, pages: f.pages });
      setParts((f.parts || []).map((x) => partFiles(f.name, x)));
    });
    getExtras(start.id).then((l) => live && setExtras(l));
    return () => void (live = false);
  }, [start.id, startDocs]);
  const [known] = useState(raceNames); // daha önce yazılmış yarış adları (öneri)

  // Belgeyi değiştiren alanlar hazır PDF'i geçersiz kılar (cihazdaki kopya da silinir)
  const dropFile = () => {
    if (file) setStale(true);
    setFile(null);
    setMade(null);
    setParts([]);
    dropRaceFile(id.current);
  };
  // Belge seçimi: yarışa da yazılır (sonraki açılışta aynı seçim gelir)
  const pickDoc = (k, on) => {
    dropFile();
    const next = DOCS.map(([x]) => x).filter((x) => (x === k ? on : docs.includes(x)));
    setDocs(next);
    setR((p) => ({ ...p, docs: next }));
  };
  // Yalnız değer gerçekten değişince (aynı sporcuyu yeniden eklemek, aynı oteli seçmek evrakı bozmaz)
  const same = (a, b) => (Array.isArray(a) ? a.join() === (b || []).join() : (a ?? "") === (b ?? ""));
  // Evrak tarihi elle seçildiyse ilk hazırlamada bugünle değişmez (Seyhun 2026-12-07 "evrak tarihini belirleyerek")
  const dateSet = useRef(false);
  const set = (k) => (v) => {
    if (k === "letterDate") dateSet.current = true;
    if (!same(v, latest.current[k])) dropFile();
    setR((p) => {
      const n = { ...p, [k]: v };
      // Elle çıkarılan sporcu yarış listesinden yeniden eklenmesin (races.js cikan); yeniden seçilen listeden düşer
      if (k === "athleteIds") {
        const gitti = (p.athleteIds || []).filter((id) => !v.includes(id));
        n.cikan = [...new Set([...(p.cikan || []).filter((id) => !v.includes(id)), ...gitti])];
      }
      // İzin aralığı varsayılan olarak yarıştan bir gün önce başlar, bir gün sonra biter
      if (k === "startDate" && (!p.leaveStart || p.leaveStart === shiftDay(p.startDate, -1))) n.leaveStart = shiftDay(v, -1);
      if (k === "endDate" && (!p.leaveEnd || p.leaveEnd === shiftDay(p.endDate, 1))) n.leaveEnd = shiftDay(v, 1);
      return n;
    });
  };
  const put = (k, v) => setR((p) => ({ ...p, [k]: v }));
  // Yolculuk alanları belgeye girmez (hazır PDF bozulmaz)
  const tripField = (k, ph, type = "text") => <input type={type} value={r[k] || ""} onChange={(e) => put(k, e.target.value)} placeholder={T(ph)} className={`${input} appearance-none`} />;
  const field = (k, ph, type = "text") => <input type={type} value={r[k]} onChange={(e) => set(k)(e.target.value)} placeholder={T(ph)} className={input} />;
  // Kulüp yazısı alanı: boşsa yarıştaki değer görünür (tarihlerde değer olarak)
  const club = clubInfo(r);
  const hotel = hotelInfo(r);
  // Otel izninde Yolculuk'taki oteller seçilir (dokununca otel adı olur)
  const hotels = [...new Set(raceHotels(r).map((h) => String(h?.name || "").trim()).filter(Boolean))].slice(0, 6);
  const clubDate = (k, v) => <input type="date" value={r[k] || v || ""} onChange={(e) => set(k)(e.target.value)} className={input} />;
  // Sporcu başına izin tarihi (Seyhun 2026-12-07): ortak tarihten farklıysa yazılır, aynıya dönünce silinir
  const leaveDate = (id, k, v) => {
    dropFile();
    setR((p) => {
      const all = { ...(p.clubLeave || {}) };
      const x = { ...(all[id] || {}), [k]: v };
      const c = clubInfo(p);
      if (x[k] === c[k]) x[k] = "";
      if (x.from || x.to) all[id] = x;
      else delete all[id];
      return { ...p, clubLeave: all };
    });
  };

  const byId = new Map(athletes.map((a) => [a.id, a]));
  const chosen = r.athleteIds.map((id) => byId.get(id)).filter(Boolean);
  const lost = r.athleteIds.length - chosen.length;
  const incomplete = chosen.filter((a) => missing(a, docs).length);
  const noPhone = phoneMissing(chosen, docs);
  // TYF formları: sporcunun tekne sınıfı (ILCA 4…) kulüp uygulamasındaki sınıfından; sınıf başına ayrı form
  const className = Object.fromEntries(classes.map((c) => [c.id, c.name]));
  const forDocs = chosen.map((a) => ({ ...a, boatClass: className[a.currentClassId] || "" }));
  const autoClasses = [...new Set(forDocs.map((a) => a.boatClass).filter(Boolean))];
  const groupCount = (r.entryClass || "").trim() ? 1 : Math.max(1, new Set(forDocs.map((a) => a.boatClass)).size);
  // Belge satırındaki kısa bilgi
  const docSub = (k, part) => {
    const n = chosen.length;
    const pg = part?.pages ? `${tr("{n} sayfa", { n: part.pages })} · ` : "";
    if (k === "parent") return `${pg}${tr("{n} sporcu, her biri ayrı", { n })}`;
    if (k === "club") return `${pg}${tr("{n} sporcu · her sporcunun okuluna", { n })}`;
    if (k === "hotel") return `${part ? "" : `${tr("1 sayfa")} · `}${pg}${tr("{n} veli imzalar", { n })}`;
    if ((k === "coach" || k === "entry") && groupCount > 1) return `${pg}${tr("{n} form · her sınıfa ayrı", { n: groupCount })}`;
    return part ? (part.pages ? tr("{n} sayfa", { n: part.pages }) : tr("Hazır")) : tr(DOC_INFO[k][1]);
  };
  // Antrenör bilgileri hesapta saklanır (her yarışta aynı); yazdıkça kısa süre sonra kaydedilir
  const [coach, setCoach] = useState(() => cleanCoach(savedCoach));
  const coachDirty = useRef(false);
  const coachLast = useRef(coach);
  const [coachSaved, setCoachSaved] = useState(false);
  const setCoachField = (k) => (v) => {
    if (!same(v, coach[k])) dropFile();
    coachDirty.current = true;
    setCoach((c) => ({ ...c, [k]: v }));
  };
  useEffect(() => {
    coachLast.current = coach;
    if (!coachDirty.current || !onCoach) return;
    const t = setTimeout(() => {
      coachDirty.current = false;
      setCoachSaved(false);
      Promise.resolve(onCoach(cleanCoach(coach))).then((ok) => ok !== false && setCoachSaved(true));
    }, 800);
    return () => clearTimeout(t);
  }, [coach, onCoach]);
  // Evrak hazır mı, eski mi (Seyhun 2026-11-12 "belgeler hazırlandıysa ve değişiklik olmadıysa tekrar hazırla butonu gösterilmesin"):
  // hazırlarken belgeye giren bilgilerin özeti yarışa yazılır (docsKey); şimdiki özet farklıysa evrak eski. Başka cihazda hazırlanıp
  // değişmediyse de hazır sayılır (PDF bu cihazda yoksa "Aç" onu burada yeniden üretir, buton "hazırla" demez).
  const docsKeyNow = docsHash([DOC_FIELDS.map((k) => r[k] ?? ""), docs, forDocs.map(docPerson), coach]);
  const docsOld = r.docsKey ? !!r.docsAt && r.docsKey !== docsKeyNow : stale;
  const docsReady = !!file || (!!r.docsAt && !docsOld && (!!r.docsKey || !checked));
  useEffect(() => () => void (coachDirty.current && onCoach?.(cleanCoach(coachLast.current))), [onCoach]);
  // Başka cihazda (ya da bu cihazda başka sayfada) kaydedilen bilgi gelince alanlar güncellenir (yazarken değil)
  const savedKey = JSON.stringify(cleanCoach(savedCoach));
  useEffect(() => {
    if (!coachDirty.current) setCoach(JSON.parse(savedKey));
  }, [savedKey]);
  const tyf = docs.includes("coach") || docs.includes("entry");
  const coachOn = docs.some((k) => COACH_DOCS.includes(k));
  const coachLack = coachOn ? coachMissing(coach, docs) : [];
  // Seçili belgelerde boş kalacak antrenör alanları (sarı görünür)
  // Bilgiler tamamsa antrenör bölümü kapalı gelir (her yarışta yeniden sorulmuyor gibi görünsün diye), Düzenle ile açılır
  const [coachOpen, setCoachOpen] = useState(false); // antrenör formu alttan pencerede (2026-11-04; sayfada uzun liste olmasın)
  const coachLackKeys = coachOn ? COACH_FIELDS.map(([k]) => k).filter((k) => coachMissing({ ...coach, [k]: "" }, docs).length > coachLack.length) : [];
  const expired = chosen.filter((a) => raceExpired(a, r).length); // yarışın son günü itibarıyla süresi geçmiş belge
  const fixList = chosen.filter((a) => incomplete.includes(a) || expired.includes(a));
  const coachRef = useRef(null);
  const budgetRef = useRef(null);
  const tripRef = useRef(null);
  const docsRef = useRef(null);
  // Hazırlık'ın içindeki bölüme kayar: "budget" Bütçe'ye, "trip" Yolculuk'a, "docs" Evrak'a (⋯, asistan, Sporcular › Evraka git)
  // Tek sayfa (2026-12-07): eski sekme bağlantıları (?sec=, Evraka git, asistan) o bölüme kayar; Bütçe açılır, Takip/Belgeler Yarış'ta açılır
  const peopleRef = useRef(null);
  const raceRef = useRef(null);
  const todoRef = useRef(null);
  const [openK, setOpenK] = useState(null); // hazırlık akışında açık adım (null: sıradaki)
  useEffect(() => {
    if (tab === "sum") return;
    if (tab === "budget") setFold("budget");
    // Akışta bitmemiş adım: o adım açılır, bölüm içinde görünür (?sec=, asistan, Evraka git)
    if (["notice", "people", "docs", "plan", "trip", "budget", "todo"].includes(tab)) setOpenK(tab);
    if (tab === "site" || tab === "belge") setTrk(tab);
    const ref = { budget: budgetRef, trip: tripRef, docs: docsRef, people: peopleRef, site: raceRef, belge: raceRef, todo: todoRef, plan: raceRef }[tab];
    const t = setTimeout(() => (ref?.current?.scrollIntoView({ behavior: "smooth", block: "start" }), setTab("sum")), 80);
    return () => clearTimeout(t);
  }, [tab]);
  // Yetkili adı eksikken Eksikler'de yazılır; yazarken kutu yer değiştirmesin diye bu açılışta orada kalır
  const [signerAsk] = useState(() => !(start.signer || "").trim());

  // Değişiklikler kendiliğinden kaydedilir (yarış adı yazıldıktan sonra); kayıtlar sırayla gider, çift kayıt olmaz.
  // Sayfadan çıkarken bekleyen değişiklik de yazılır.
  const id = useRef(start.id || null);
  const [rid, setRid] = useState(start.id || ""); // ekranda kullanılan kimlik (yeni yarış ilk kayıttan sonra)
  // Ortak yarış başka kulübünse Herkese açık anahtarı gösterilmez (sharedRaces.js canShare)
  const [canPub, setCanPub] = useState(false);
  useEffect(() => {
    if (!r.shared) return;
    let live = true;
    canShare(r.shared).then((x) => live && setCanPub(x), () => {});
    return () => void (live = false);
  }, [r.shared]);
  const queue = useRef(Promise.resolve());
  const latest = useRef(r);
  const dirty = useRef(false);
  // Sayfanın bildiği son kayıt: kaydederken yalnız bundan farklı alanlar yazılır (başka yerin yazdığı alan geri yazılmaz)
  const base = useRef(start.id ? start : null);
  const save = useCallback(() => {
    const data = latest.current;
    dirty.current = false;
    queue.current = queue.current.then(async () => {
      const was = id.current ? base.current : null;
      id.current = await onSave(data, id.current, was);
      base.current = { ...data, id: id.current };
      setRid(id.current || "");
    });
    return queue.current;
  }, [onSave]);
  const first = useRef(true);
  useEffect(() => {
    latest.current = r;
    if (first.current) {
      first.current = false;
      return;
    }
    if (!r.name.trim()) return;
    dirty.current = true;
    const t = setTimeout(() => save().catch(() => toast("Yarış kaydedilemedi")), 800);
    return () => clearTimeout(t);
  }, [r, save, toast]);
  useEffect(() => () => void (dirty.current && save().catch(() => {})), [save]);
  // Asistan bu yarışı değiştirdiyse (sporcu, not, tarih, bütçe) sayfa yeniden kaydetmeden güncellenir
  useEffect(() => {
    const on = (e) => {
      const n = e.detail;
      if (!n?.id || n.id !== id.current) return;
      const p = latest.current;
      if (n.startDate !== p.startDate || n.endDate !== p.endDate || n.athleteIds.join() !== p.athleteIds.join()) dropFile();
      first.current = !dirty.current; // asistanın değişikliği kaydedildi; sayfada bekleyen değişiklik varsa birlikte yazılır
      const got = { athleteIds: n.athleteIds, note: n.note, city: n.city, district: n.district, startDate: n.startDate, endDate: n.endDate, leaveStart: n.leaveStart, leaveEnd: n.leaveEnd, budget: n.budget, results: n.results, notice: n.notice === undefined ? p.notice : n.notice };
      if (base.current) base.current = { ...base.current, ...got }; // başka yerde kaydedildi: sayfa bunları yeniden yazmaz
      setR({ ...p, ...got });
    };
    window.addEventListener("sa-race-saved", on);
    return () => window.removeEventListener("sa-race-saved", on);
  });

  const pages =
    (docs.includes("school") ? 1 : 0) + (docs.includes("kafile") ? 1 : 0) + (docs.includes("travel") ? 1 : 0) + (docs.includes("parent") ? chosen.length : 0) + (docs.includes("adult") ? 1 : 0) + (docs.includes("club") ? chosen.length : 0) + (docs.includes("hotel") ? 1 : 0) + (docs.includes("coach") ? groupCount : 0) + (docs.includes("entry") ? groupCount : 0);
  const ready = [
    [r.abroad ? "Yarış adı, ülke, şehir, başlangıç tarihi" : "Yarış adı, il, ilçe, başlangıç tarihi", !!(r.name.trim() && r.city.trim() && r.district.trim() && r.startDate), "edit"],
    ["Kulüp yetkilisinin adı", !!r.signer.trim(), "docs"],
    [chosen.length ? `${chosen.length} sporcu seçildi` : "Sporcu seçilmedi", chosen.length > 0, "people"],
    [incomplete.length ? `${incomplete.length} sporcunun bilgisi eksik (belgede boş kalır)` : "Sporcu bilgileri tamam", !incomplete.length, "people", true],
    ...(noPhone.length ? [[`Veli telefonu eksik: ${noPhone.map((a) => a.studentName).join(", ")} (veli izin belgesine yazılır)`, false, "phone"]] : []),
    ...(expired.length ? [[`${expired.length} sporcunun lisans, sağlık raporu ya da sigortası yarışta geçersiz`, false, "people", true]] : []),
    ...(coachLack.length ? [[`Antrenör bilgisi eksik: ${coachLack.join(", ")} (formda boş kalır)`, false, "docs", true]] : []),
  ];

  const lacks = (ready[0][1] ? 0 : 1) + (chosen.length ? 0 : 1) + (r.signer.trim() ? 0 : 1) + fixList.length + (coachLack.length ? 1 : 0);

  const make = async () => {
    if (!CLUB.id && !clubAsked.current) {
      clubAsked.current = true;
      setClubAsk(true);
      return;
    }
    const bad = ready.find(([, ok, , soft]) => !ok && !soft);
    if (bad && bad[2] === "phone") {
      setFix(noPhone[0]);
      return toast(tr("{n}: veli telefonunu yaz", { n: noPhone[0].studentName }));
    }
    if (bad) {
      go(bad[2]);
      return toast(bad[2] === "people" ? "En az bir sporcu seç" : tr("Eksik: {x}", { x: tr(bad[0]).toLocaleLowerCase(locale()) }));
    }
    if (!docs.length) return toast("En az bir belge seç");
    setBusy(true);
    // Üstteki iş göstergesinde (lib/jobs.js): sayfadan çıkılsa da hazırlanırken ve bitince görünür
    const job = startJob({ name: tr("{n} evrakı", { n: r.name.trim() || tr("Yarış") }), steps: [tr("Hazırlanıyor")] });
    try {
      // Evrak tarihi tüm belgelerde aynı: ilk hazırlamada (docsAt yok) bugün yazılır, "Yenile"de değişmez (sonra elle değiştirilebilir).
      // Eski yarışlardaki tarih yarışın açıldığı gündü; ilk hazırlamada o da bugüne çekilir.
      const dated = { ...(r.docsAt ? { ...r, letterDate: r.letterDate || todayStr() } : { ...r, letterDate: (dateSet.current && r.letterDate) || todayStr(), docsAt: new Date().toISOString() }), docsKey: docsKeyNow };
      if (dated.letterDate !== r.letterDate || dated.docsAt !== r.docsAt || dated.docsKey !== r.docsKey) {
        latest.current = dated;
        first.current = true; // kaydı aşağıda yapıyoruz, tekrar kaydedilmesin
        setR(dated);
      }
      await save();
      const docR = { ...dated, endDate: dated.endDate || dated.startDate };
      const bytes = await buildRaceDocs(docR, forDocs, await loadFonts(), docs, coach);
      const name = `${r.name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "yaris"}-evrak.pdf`;
      const text = [
        `${r.name.trim()} · ${rangeText(r.startDate, r.endDate || r.startDate)}${placeText(r) ? ` · ${placeText(r)}` : ""}`,
        "",
        `Belgeler: ${DOCS.filter(([k]) => docs.includes(k)).map(([, t]) => t).join(", ")}`,
        `Sporcular (${chosen.length}): ${chosen.map((a) => a.studentName).join(", ")}`,
        "",
        "Arvoyo ile hazırlandı.",
      ].join("\n");
      // Her belge ayrıca tek başına (listede ayrı açılır, paylaşılır)
      const fonts = await loadFonts();
      const each = [];
      for (const [k, title] of DOCS.filter(([k]) => docs.includes(k))) {
        const b = await buildRaceDocs(docR, forDocs, fonts, [k], coach);
        // Veli izni ve kulüp izin yazısı sporcu başına bir sayfa: her sporcunun sayfası ayrıca paylaşılabilir
        const people = k === "parent" || k === "club" ? (await splitPages(b)).map((one, i) => ({ id: chosen[i]?.id || String(i), name: chosen[i]?.studentName || `${i + 1}. sporcu`, blob: new Blob([one], { type: "application/pdf" }) })) : [];
        each.push({ key: k, title, blob: new Blob([b], { type: "application/pdf" }), pages: k === "parent" || k === "club" ? chosen.length : k === "coach" || k === "entry" ? groupCount : 1, people });
      }
      const at = new Date().toISOString();
      setFile(new File([bytes], name, { type: "application/pdf" }));
      setStale(false);
      setMailText(text);
      setMade({ at, pages });
      setParts(each.map((x) => partFiles(name, x)));
      await queue.current.catch(() => {});
      if (id.current) saveRaceFile({ id: id.current, blob: new Blob([bytes], { type: "application/pdf" }), name, docs, pages, at, mailText: text, parts: each });
      setTab("docs");
      if (!r.checks?.docs) put("checks", { ...r.checks, docs: true });
      jobDone(job, { text: `${tr("Hazır")} · ${tr("{n} sayfa", { n: pages })}` });
    } catch (e) {
      jobFail(job, { text: e?.message || tr("Belgeler hazırlanamadı") });
    }
    setBusy(false);
  };
  // Mail: kendine ve/veya kayıtlı adreslere (Gmail betiği birkaç dakika içinde gönderir)
  const [mailing, setMailing] = useState(false);
  const [mailPick, setMailPick] = useState(false);
  const mail = async ({ self, to }) => {
    setMailPick(false);
    setMailing(true);
    try {
      const ready = await onMail({ subject: `${r.name.trim()} evrakı`, text: mailText, file, self, to });
      toast(ready ? "Mail sıraya alındı, birkaç dakika içinde gider" : "Sıraya alındı. Gitmesi için Mail ayarlarından betiği bir kez yeniden kopyala");
    } catch (e) {
      toast(e?.message || "Mail sıraya alınamadı");
    }
    setMailing(false);
  };
  const share = (f = file) => shareFile(f);
  // Kesin kayıt formları (antrenör kayıt + katılım bildirim) tek PDF; bilgiler değişmedikçe aynı dosya kullanılır.
  // Telefonda paylaşım dokunuştan hemen sonra istenir: hazırlama uzun sürüp izin düşerse dosya hazır kalır, ikinci basışta gider.
  const [forms, setForms] = useState(null); // { key, file }
  const [formBusy, setFormBusy] = useState("");
  const formAct = async (kind) => {
    if (!chosen.length) return go("people"), toast("En az bir sporcu seç");
    let f = forms?.key === docsKeyNow ? forms.file : null;
    if (!f) {
      setFormBusy(kind);
      try {
        const docR = { ...r, letterDate: r.letterDate || todayStr(), endDate: r.endDate || r.startDate };
        const bytes = await buildRaceDocs(docR, forDocs, await loadFonts(), FORM_DOCS, coach);
        const slug = r.name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "yaris";
        f = new File([bytes], `${slug}-kesin-kayit.pdf`, { type: "application/pdf" });
        setForms({ key: docsKeyNow, file: f });
      } catch (e) {
        toast(e?.message || "Formlar hazırlanamadı");
      }
      setFormBusy("");
      if (!f) return;
    }
    if (kind === "print") return printFile(f);
    if (!navigator.canShare?.({ files: [f] })) return openFile(f, true);
    try {
      await navigator.share({ files: [f], title: f.name });
    } catch (e) {
      if (e?.name === "NotAllowedError") toast("Formlar hazır, Gönder'e yeniden bas");
    }
  };
  const [signOpen, setSignOpen] = useState(false);
  const [openPart, setOpenPart] = useState(null); // sporcuları açık belge (veli izni, kulüp izni)
  // Evrak uygulama içinde açılır (üstte kapat düğmesi); yeni sekmede açılınca uygulamaya dönüş yoktu
  const [docView, setDocView] = useState(null);
  const openPdf = (f = file) => setDocView(f);
  // Elle evrak ekleme (PDF, fotoğraf…): Firebase Storage'a yüklenir, yarışta künyesi durur (her cihazdan açılır; raceStore.js)
  const pickExtra = useRef(null);
  const [upload, setUpload] = useState(null); // yükleme sürerken 0..1
  const addFiles = (metas) => setR((p) => ({ ...p, files: [...(p.files || []).filter((f) => !metas.some((m) => m.id === f.id)), ...metas] }));
  const addExtras = async (list) => {
    await queue.current.catch(() => {});
    if (!id.current) return toast("Önce yarış adını yaz");
    const ok = [...list].filter((f) => f.size <= RACE_FILE_MAX);
    if (ok.length < list.length) toast("20 MB'tan büyük dosya eklenmedi");
    if (!ok.length) return;
    const metas = [];
    setUpload(0);
    try {
      for (const [i, f] of ok.entries()) metas.push(await uploadRaceFile(orgId, f, f.name || "evrak", (p) => setUpload((i + p) / ok.length)));
    } catch (e) {
      console.warn("[race] evrak yüklenemedi", e);
      toast(metas.length ? tr("{n} evrak eklendi, kalanı yüklenemedi", { n: metas.length }) : "Evrak yüklenemedi. İnterneti kontrol et.");
    }
    setUpload(null);
    if (!metas.length) return;
    addFiles(metas);
    if (metas.length === ok.length) toast(metas.length > 1 ? tr("{n} evrak eklendi", { n: metas.length }) : "Evrak eklendi");
  };
  const removeStored = (x) =>
    confirmIt({
      title: tr('"{n}" silinsin mi?', { n: x.name }),
      run: async () => {
        await dropRaceStored(orgId, x);
        setR((p) => ({ ...p, files: (p.files || []).filter((f) => f.id !== x.id) }));
      },
    });
  // Kayıtlı evrakı aç/paylaş: dosya bu cihazda yoksa indirilir; indirilemezse adresi açılır
  const storedFile = async (x, then) => {
    const f = await loadRaceFile(x);
    if (f) return then(f);
    window.open(x.url, "_blank");
  };
  const removeExtra = (x) =>
    confirmIt({
      title: tr('"{n}" silinsin mi?', { n: x.name }),
      run: async () => {
        const next = extras.filter((e) => e.id !== x.id);
        setExtras(next);
        await saveExtras(id.current, next);
      },
    });
  // Eski düzen: yalnız bu telefonda kalan evrakı Firebase'e gönderir
  const sendLocal = async () => {
    await queue.current.catch(() => {});
    if (!id.current) return;
    setUpload(0);
    try {
      const out = await moveLocalExtras(orgId, id.current, setUpload);
      if (out.added[id.current]) addFiles(out.added[id.current]);
      setExtras(await getExtras(id.current));
      toast(out.left ? tr("{n} evrak gönderildi, {m} gönderilemedi", { n: out.moved, m: out.left }) : tr("{n} evrak Firebase'e gönderildi", { n: out.moved }));
    } catch (e) {
      console.warn("[race] gönderilemedi", e);
      toast("Gönderilemedi. İnterneti kontrol et.");
    }
    setUpload(null);
  };
  // Instagram gönderisi: yarış bilgisi ve seçili sporcuların yalnız adı ve sınıfı gönderi sayfasına cihaz içinde geçer (ek okuma yok)
  const toPost = () => {
    const cls = Object.fromEntries(classes.map((c) => [c.id, c.name]));
    const list = withResults(chosen.map((a) => ({ name: a.studentName, cls: cls[a.currentClassId] || "" })), chosen.map((a) => a.id), r.results);
    try {
      sessionStorage.setItem(RACE_KEY, JSON.stringify({ id: rid, name: r.name, district: r.district, city: r.city, startDate: r.startDate, endDate: r.endDate, athleteIds: r.athleteIds, athletes: list, notice: { classes: r.notice?.classes || [], organizer: r.notice?.organizer || "" } }));
    } catch {}
  };
  const toPlan = async () => {
    if (!r.name.trim() || !r.startDate) return toast("Önce yarış adı ve başlangıç tarihi");
    if (await onPlan({ ...r, id: id.current || "" })) {
      put("planAdded", true);
      toast("Planlara eklendi");
    }
  };
  // Yarış talimatı: okunur, yarışa uygulanır (yeni yarışta ad, tarih, yer de talimattan gelir)
  const [reading, setReading] = useState(false);
  // f: dosya ya da yapıştırılan metin
  // Talimatın kendisi de PDF olarak saklanır (her cihazdan açılır). Yarışta talimat zaten varsa yeni okunanla
  // karşılaştırılır; fark varsa önce kullanıcıya gösterilir (ask), aynıysa yalnız dosya saklanır.
  const [ask, setAsk] = useState(null); // { n, pdf, diffs }
  const loadNotice = async (f) => {
    setReading(true);
    try {
      const text = typeof f === "string";
      const kind = text ? "text" : await kindOf(f);
      const [n, pdf] = await Promise.all([text ? readNoticeText(f) : readNotice(f), noticePdf(f, kind).catch(() => null)]);
      const had = !!latest.current.notice;
      const diffs = had ? noticeDiff(latest.current, n) : [];
      if (diffs.length) setAsk({ n, pdf, diffs });
      else await takeNotice(n, pdf, had ? "same" : "new");
    } catch (e) {
      toast(e?.message || "Talimat okunamadı");
    }
    setReading(false);
  };
  // "+ Yarış" penceresinden gelen iş (raceDraft): talimat okunur ya da elle yazılan bilgilerle yarış başlar
  const drafted = useRef(false);
  useEffect(() => {
    if (start.id || drafted.current) return;
    drafted.current = true;
    const d = takeRaceDraft();
    if (d?.notice) loadNotice(d.notice);
    else if (d?.fields) (setR((p) => ({ ...p, ...d.fields })), setBegun(true), setTab("sum"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // mode: new (ilk talimat), update (farkları gördü, bilgileri güncelle), keep (yalnız dosyayı sakla), same (bilgiler aynı)
  const takeNotice = async (n, pdf, mode) => {
    if (mode === "new" || mode === "update") {
      dropFile();
      setR((p) => applyNotice(p, n, mode === "update"));
      setTab("sum");
    } else if (n.hotels?.length) setR((p) => withHotels(p, n)); // bilgiler aynı olsa da oteller (oda fiyatları) yenilenir
    const saved = pdf ? await keepNoticeFile(pdf, n.name) : false;
    const msg = {
      new: n.name || latest.current.name ? "Talimat okundu" : "Talimat okundu, yarış adını yaz",
      update: "Talimat güncellendi",
      keep: "Talimat dosyası kaydedildi, bilgiler değişmedi",
      same: "Talimat dosyası kaydedildi, bilgiler aynı",
    }[mode];
    toast(saved || !pdf ? msg : `${tr(msg)}; ${tr("dosya kaydedilemedi, tekrar yükle")}`);
  };
  const keepNoticeFile = async (pdf, name) => {
    try {
      const old = latest.current.noticeFile;
      const meta = await saveNoticeFile(orgId, pdf, noticeName({ name: latest.current.name || name }));
      put("noticeFile", meta);
      if (old?.id) dropNoticeFile(orgId, old);
      return true;
    } catch {
      return false;
    }
  };
  // Talimat uygulama içinde açılır (PdfViewer); yeni sekme iPhone'da dosya indikten sonra engelleniyordu
  const [viewer, setViewer] = useState(false);
  const noticeOpen = () => r.noticeFile && setViewer(true);
  const noticeFileMeta = r.noticeFile;
  // Eski talimatta oda fiyatları yok: kayıtlı dosya yeniden okunur, yalnız oteller yenilenir
  const [roomsBusy, setRoomsBusy] = useState(false);
  const rereadRooms = async () => {
    setRoomsBusy(true);
    try {
      const n = await readNotice(await loadNoticeFile(orgId, noticeFileMeta));
      if (!n.hotels?.some((h) => h.rooms?.length)) toast("Talimatta oda fiyatı bulunamadı");
      else {
        setR((p) => withHotels(p, n));
        toast("Oda fiyatları eklendi");
      }
    } catch (e) {
      toast(e?.message || "Talimat okunamadı");
    }
    setRoomsBusy(false);
  };
  const loadViewer = useCallback(() => loadNoticeFile(orgId, noticeFileMeta), [orgId, noticeFileMeta]);
  // Talimat menüsü (başlığın altındaki talimat satırının ayar düğmesi): aç, yenisini yükle, kaldır
  const [noticeMenu, setNoticeMenu] = useState(false);
  const dropNotice = () =>
    confirmIt({
      title: "Yarış talimatı kaldırılsın mı?",
      text: "Talimattan gelen işler ve bilgiler silinir; yarışın adı, tarihi, yeri kalır.",
      yes: "Kaldır",
      run: async () => {
        const old = latest.current.noticeFile;
        if (old?.id) await Promise.resolve(dropNoticeFile(orgId, old)).catch(() => {});
        setR((p) => ({ ...p, notice: null, noticeFile: null }));
        setNoticeMenu(false);
        toast("Talimat kaldırıldı");
      },
    });
  const noticePlan = async () => {
    if (!r.name.trim()) return toast("Önce yarış adı");
    const n = await onNoticePlan({ ...r, id: id.current || "" });
    if (n > 0) {
      put("notice", { ...r.notice, planned: true });
      toast(tr("{n} son tarih planlara eklendi", { n }));
    } else toast("Planlara eklenemedi");
  };

  useEffect(() => {
    if (!sec0) return;
    const u = new URL(window.location.href);
    u.searchParams.delete("sec");
    window.history.replaceState(window.history.state, "", u.pathname + u.search);
    if (sec0 === "del") remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Silme onayı alttan pencere; "Sil"e basınca silme bitene kadar düğmede dönen halka, sonra sayfa kapanır (Seyhun 2026-11-04)
  const remove = () => {
    if (!id.current) return;
    confirmIt({
      title: tr('"{n}" silinsin mi?', { n: r.name }),
      text: "Sporcu kartları etkilenmez.",
      yes: "Yarışı sil",
      run: async () => {
        dirty.current = false;
        await queue.current.catch(() => {});
        dropRaceFile(id.current);
        dropExtras(id.current);
        for (const f of latest.current.files || []) dropRaceStored(orgId, f);
        dropNoticeFile(orgId, latest.current.noticeFile);
        for (const m of latest.current.results?.files || []) dropNoticeFile(orgId, m);
        await onDelete(id.current);
      },
    });
  };

  // Veli bilgi notu: seçili her sporcuya tek sayfa (yolculuk, program, konaklama, sporcu payı)
  const [sheetIds, setSheetIds] = useState(null); // null: hepsi
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // kapatılan bölümler false; seçim bu cihazda saklanır (yarış sayfası veriler gelince çizildiği için ilk çizimde okunabilir)
  const [sheetShow, setSheetShow] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sa-sheet-show") || "{}") || {};
    } catch {
      return {};
    }
  });
  const toggleShow = (k) => {
    const next = { ...sheetShow, [k]: sheetShow[k] === false };
    setSheetShow(next);
    try {
      localStorage.setItem("sa-sheet-show", JSON.stringify(next));
    } catch {}
  };
  const sheetList = sheetIds ? chosen.filter((a) => sheetIds.includes(a.id)) : chosen;
  const makeSheet = async (list = sheetList, money = false) => {
    if (!list.length) return toast("En az bir sporcu seç");
    setSheetBusy(true);
    try {
      const bytes = await buildAthleteSheet(latest.current, list, await loadFonts(), chosen.length, money ? BUDGET_ONLY : sheetShow);
      const base = `${(latest.current.name || "yaris").trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "yaris"}`;
      const who = list.length === 1 ? `-${list[0].studentName.replace(/[^\p{L}\p{N}]+/gu, "-")}` : "";
      setDocView(new File([bytes], `${base}${who}-${money ? "butce" : "bilgi-notu"}.pdf`, { type: "application/pdf" }));
    } catch (e) {
      toast(e?.message || "Bilgi notu hazırlanamadı");
    }
    setSheetBusy(false);
  };
  // Asistan: "Ali'nin bilgi notunu hazırla" → sekme açılır, sporcular seçilir, PDF hazırlanır
  const sheetAsk = useRef(null);
  useEffect(() => {
    const on = (e) => {
      const d = e.detail || {};
      if (d.id && d.id !== id.current) return;
      // "Ali'nin bütçesini gönder": Bütçe sekmesi açılır, yalnız bütçe payı hazırlanır (Paylaş ile gönderilir)
      if (d.only === "budget") setTab("budget");
      else {
        setTab("docs");
        setSheetOpen(true);
        setSheetIds(d.ids?.length ? d.ids : null);
      }
      sheetAsk.current = { ids: d.ids?.length ? d.ids : "all", money: d.only === "budget" };
    };
    window.addEventListener("sa-race-sheet", on);
    return () => window.removeEventListener("sa-race-sheet", on);
  }, []);
  useEffect(() => {
    if (!sheetAsk.current || !chosen.length) return;
    const { ids, money } = sheetAsk.current;
    sheetAsk.current = null;
    makeSheet(ids === "all" ? chosen : chosen.filter((a) => ids.includes(a.id)), money);
  });
  const parts4 = sheetParts(r, chosen.length);

  const steps = stepsOf(r);
  const doneList = doneSteps(r);
  // Özet'teki durum satırları: [sekme, simge, ad, kısa durum, uyarı mı]
  const trip = tripRows(r);
  const money = totals(r.budget, chosen.length, chosen.map((a) => a.id));
  const hotelCount = raceHotels(r).length;
  const stat = [
    ["people", "users", "Sporcu", !chosen.length ? "Sporcu seçilmedi" : incomplete.length ? `${chosen.length} sporcu · ${incomplete.length} bilgi eksik` : `${chosen.length} sporcu · bilgiler tamam`, chosen.length > 0 && !incomplete.length, chosen.length ? "Sporcu bilgilerini tamamla" : "Sporcuları ekle"],
    ["docs", "receipt", "Evrak", file ? `Hazır · ${made?.pages || pages} sayfa` : docsOld ? "Eski, yenilenmeli" : docsReady ? "Hazır" : r.docsAt ? "Bu cihazda yok" : "Hazırlanmadı", docsReady, docsOld ? "Evrakı yenile" : docsReady ? "Evrakı aç" : "Evrakı hazırla"],
    ["trip", "nav", "Yolculuk", trip.length ? [trip[0][1], hotelCount && `${hotelCount} otel`].filter(Boolean).join(" · ") : "Çıkış girilmedi", trip.length > 0, "Yolculuğu yaz"],
    ["budget", "wallet", "Bütçe", money.lines.length ? (chosen.length ? `${money.varies ? "Ortak pay" : "Sporcu başı"} ${tl(money.perAthlete)}` : `Toplam ${tl(money.total)}`) : "Kalem yok", money.lines.length > 0, "Bütçeyi çıkar"],
  ];
  const hidden = hiddenCount(r);
  // Yarış bitti mi: Özet'te hazırlık yerine yarışın özeti (süre, katılanlar, sonuçlar, bütçe) görünür
  const over = !!(r.endDate || r.startDate) && (r.endDate || r.startDate) < todayStr();
  // Yurt içi ↔ yurt dışı: yurt dışında il yerine ülke, ilçe yerine şehir yazılır
  const setAbroad = (on) =>
    setR((p) => (!!p.abroad === on ? p : { ...p, abroad: on, city: on && !p.district.trim() ? "" : !on && !p.city.trim() ? "İzmir" : p.city }));
  // Tek liste, işaretleme yok: yapılan ya da gerekmeyen iş × ile çıkarılır (elle eklenen silinir), geri alınabilir
  const dropStep = ({ key, group }) => {
    const back = { todos: latest.current.todos, skips: latest.current.skips, checks: latest.current.checks };
    setR((p) => {
      const checks = { ...p.checks };
      delete checks[key];
      return group === "own" ? { ...p, todos: (p.todos || []).filter((t) => todoKey(t.title) !== key), checks } : { ...p, skips: cleanSkips([...(p.skips || []), key]), checks };
    });
    toast("Listeden çıkarıldı", { action: { label: "Geri al", onClick: () => setR((p) => ({ ...p, ...back })) } });
  };
  // Yapıldı / geri al: iş listede kalır, soluk ve ✓ (bilgi notunda da "Yapıldı" yazar)
  const markStep = ({ key }, on) => setR((p) => ({ ...p, done: on ? cleanDone([...(p.done || []), key]) : cleanDone(p.done).filter((k) => k !== key) }));
  // Çıkarılanları geri getir (eski işaretlemeler de; "Evrakları hazırla" belgeler hazırsa çıkmış kalır)
  const restoreSteps = () => setR((p) => ({ ...p, skips: [], checks: p.checks?.docs && file ? { docs: true } : {} }));
  // Elle iş ekleme (her yarışa ayrı)
  const [todo, setTodo] = useState("");
  const [todoDate, setTodoDate] = useState("");
  const addTodo = () => {
    const title = todo.trim();
    if (!title) return;
    if (steps.some((x) => x.label.toLocaleLowerCase("tr-TR") === title.toLocaleLowerCase("tr-TR"))) return toast("Bu iş listede var");
    put("todos", cleanTodos([...(r.todos || []), { title, date: todoDate }]));
    setTodo("");
    setTodoDate("");
  };
  const dueOpen = (r.notice?.deadlines || []).filter((d) => d.date && daysTo(d.date) >= 0).length;
  // Yarış kartı: plan, son tarihler, gönderi (Seyhun 2026-10-20: "gönderisi hazırlandıysa o gönderiyi gösterelim"; "plandaysa planda gösterelim")
  const links = racePlansOf({ ...r, id: rid }, plans);
  // Yarışın planı yarışı izler (tek kural, raceLinks.js): ad ya da tarih değişince plan ve son tarih planları da değişir; eski planlara yarış kimliği
  // yazılır. Yazarken her harfte değil, durunca (1,5 sn) yazılır; yalnız kimlik eklenecekse hemen.
  const sync = rid && onSyncPlan ? racePlanSync({ ...r, id: rid }, links, (t, d) => doneFor(r, t, d)) : [];
  const syncKey = JSON.stringify(sync);
  useEffect(() => {
    const list = JSON.parse(syncKey);
    if (!list.length) return;
    const onlyId = list.every(([, x]) => Object.keys(x).join() === "raceId");
    const t = setTimeout(() => list.forEach(([pid, x]) => onSyncPlan(pid, x)), onlyId ? 0 : 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey]);
  const inPlan = links.main || (r.planAdded && !plans.length ? {} : null);
  // Gönderiler yarış açılınca bir kez okunur (yalnız kayıtlı yarışta; okunamazsa "Gönderi hazırla" görünür)
  const [posts, setPosts] = useState(null);
  useEffect(() => {
    if (!rid) return;
    let live = true;
    loadPosts(orgId).then(
      (list) => live && setPosts(list),
      () => live && setPosts([]),
    );
    return () => {
      live = false;
    };
  }, [orgId, rid]);
  const post = posts && racePostOf({ ...r, id: rid }, posts);
  // Hazırlık: Sporcu, Evrak, Yolculuk, Bütçe (dokununca o sekme); Yapılacaklar: talimattan gelen ve elle eklenen işler tek listede
  const stepSrc = { notice: "talimattan", own: "Diğer iş", abroad: "Yurt dışı", docs: "Evrak" };
  const order = ["notice", "docs", "abroad", "own"];
  const todoList = steps.filter((x) => x.key !== "docs").sort((x, y) => order.indexOf(x.group) - order.indexOf(y.group));
  const doneTasks = doneList.filter((x) => x.key !== "docs");
  const [showDone, setShowDone] = useState(false);
  // Yolculuk sekmesinde açık satır (Gidiş, Dönüş, Otel, Yarış alanı, Bütçe); aynı anda bir tane
  const [fold, setFold] = useState("");
  const flipFold = (k) => setFold((f) => (f === k ? "" : k));
  // Yarış kartının satırı: sol ad, sağda durum (ya da mor işlem), altında kısa bilgi
  // Tek satır (Seyhun 2026-10-26: "çok yer kaplıyor, liste gibi"): solda başlık, ortada değer, sağda kısa ek bilgi
  // Yarış satırı (Seyhun 2026-12-18 "iPad'de çok bozuk", örnek 8Mt1sHRQ74FdeAVBUrHuBj "Yap"): ad, altında kısa bilgi, sağda durum;
  // yapılacak iş (act) turuncu. Gönderinin küçük resmi solda.
  const linkRow = ({ k, title, main, sub, act, onClick, href, right, thumb }) => {
    const post = k === "post" && !act; // hazır gönderi: başlığı altta, "Hazırlandı · tarih" sağda
    const status = act ? main : post ? sub : right || (sub ? main : "");
    const info = post ? main : act ? right || sub || "" : right ? sub || main : sub || main;
    const body = (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {thumb && <img src={thumb} alt="" className="rk-th" />}
        <span className="rk-tx">
          <b>{T(title)}</b>
          {info && <small>{T(info)}</small>}
        </span>
        {status && <span className={`rk-v ${act ? "or" : status === "Planda" ? "ok" : ""}`}>{T(status)}</span>}
        {!act && <span className="rk-ch" aria-hidden="true" />}
      </>
    );
    return (
      <li key={k}>
        {href ? (
          <Link href={href} onClick={onClick} className="rk-row">
            {body}
          </Link>
        ) : (
          <button type="button" onClick={onClick} className="rk-row">
            {body}
          </button>
        )}
      </li>
    );
  };
  // "25–28 Eki · çıkış 07:00" (ay farklıysa "30 Eki–2 Kas")
  const span = (a, b) => (!b || b === a ? shortDay(a) : a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)}–${shortDay(b)}` : `${shortDay(a)}–${shortDay(b)}`);
  const planSub = (p) => [p.date && span(p.date, p.endDate), p.time && tr("çıkış {t}", { t: p.time })].filter(Boolean).join(" · ");
  const raceRows = [
    // Sitesi bağlı yarış (eski Takip ve Belgeler sekmeleri): satıra dokununca altında açılır
    siteDocs && rid && { k: "site", title: "Takip", main: trk === "site" ? "Kapat" : siteNew ? tr("{n} yeni", { n: siteNew }) : "Sonuçlar, duyurular", act: !!siteNew && trk !== "site", onClick: () => setTrk((v) => (v === "site" ? "" : "site")) },
    siteDocs && rid && { k: "belge", title: "Belgeler", main: trk === "belge" ? "Kapat" : "Siteden gelenler", onClick: () => setTrk((v) => (v === "belge" ? "" : "belge")) },
    inPlan
      ? { k: "plan", title: "Plan", main: "Planda", sub: links.main ? planSub(links.main) : "", onClick: () => (links.main ? onOpenPlan?.(links.main.id) : toast("Yarış planlarda")) }
      : { k: "plan", title: "Plan", main: "Plana ekle", act: true, onClick: toPlan },
    dueOpen > 0 &&
      (r.notice?.planned || links.deadlines.length
        ? { k: "due", title: "Son tarihler", main: "Planda", sub: tr("{n} son tarih", { n: links.deadlines.length || dueOpen }), href: "/plans" }
        : { k: "due", title: "Son tarihler", main: "Plana ekle", act: true, right: tr("{n} tarih", { n: dueOpen }), onClick: noticePlan }),
    rid &&
      (post
        ? { k: "post", title: "Instagram", main: post.headline || post.race?.name || "Gönderi", sub: ["Hazırlandı", post.at && shortDay(new Date(post.at).toLocaleDateString("sv-SE"))].filter(Boolean).join(" · "), thumb: post.thumb || "", href: `/posts/${post.id}` }
        : { k: "post", title: "Instagram", main: "Gönderi hazırla", act: true, href: "/posts/new", onClick: toPost }),
    // Talimat tek satır (2026-10-28): aç, bilgiler, değiştir, sil aynı pencerede; yoksa "Talimat yükle"
    r.notice
      ? { k: "notice", title: "Talimat", main: r.noticeFile ? "PDF · program, ücret" : "Program, ücret, iletişim", onClick: () => setNoticeInfo(true) }
      : { k: "notice", title: "Talimat", main: "Talimat yükle", act: true, onClick: () => setNoticeMenu(true) },
  ].filter(Boolean);
  // İş satırı (Seyhun 2026-11-13 "kesik gösterilmesin, tam gösterilsin"): ad ve not tam, alt alta; notta telefon varsa Ara, adres varsa Harita
  const taskRow = (s) => {
    const left = s.date ? daysTo(s.date) : null;
    return (
      <li key={s.key} className="flex flex-wrap items-start gap-1 pl-1 sm:flex-nowrap">
        <button type="button" onClick={() => markStep(s, true)} aria-label={`${tr(s.label)}: ${tr("yapıldı")}`} data-press className="btn btn-icon mt-0.5 shrink-0">
          <span className="size-[1.375rem] rounded-full border-2 border-line" />
        </button>
        <span className="min-w-0 flex-1 py-2.5">
          <span className="block break-words text-[0.9375rem] font-medium leading-snug">{tr(s.label)}</span>
          {s.detail && <span className="mt-0.5 block break-words text-[0.8125rem] leading-snug text-mut">{s.detail}</span>}
          {!s.detail && isFinal(s.label) && !r.abroad && <span className="mt-0.5 block break-words text-[0.8125rem] leading-snug text-mut">{FORM_NAMES}</span>}
          {s.detail && <ContactLinks text={s.detail} place={placeText(r)} />}
        </span>
        {left !== null && left <= 14 ? (
          <span className={`mt-3 shrink-0 rounded-lg px-2 py-0.5 text-[0.6875rem] font-semibold tabular-nums ${left < 0 ? "bg-bg text-mut" : left <= 7 ? "bg-rec/10 text-rec" : "bg-amber-500/15 text-amber-700"}`}>
            {left < 0 ? tr("Geçti") : left === 0 ? tr("Bugün") : tr("{n} gün", { n: left })}
          </span>
        ) : (
          <span className="mt-3 shrink-0 text-[0.8125rem] text-mut">{s.date ? shortDay(s.date) : s.detail ? "" : T(stepSrc[s.group])}</span>
        )}
        <TaskLinks label={s.label} abroad={r.abroad} busy={formBusy} onSend={() => formAct("send")} onPrint={() => formAct("print")} />
        <button type="button" onClick={() => dropStep(s)} aria-label={`${tr(s.label)}: ${tr("listeden çıkar")}`} data-press className="btn btn-icon btn-sm mt-1.5 shrink-0 text-mut/60">
          <Icon name="x" className="size-3.5" />
        </button>
      </li>
    );
  };
  const doneRow = (s) => (
    <li key={s.key} className="flex items-center gap-1 pl-1 pr-4">
      <button type="button" onClick={() => markStep(s, false)} aria-label={`${s.label}: yapılmadı`} data-press className="btn btn-icon shrink-0">
        <span className="grid size-[1.375rem] place-items-center rounded-full bg-ok text-on-ok">
          <Icon name="check" className="size-3.5" />
        </span>
      </button>
      <span className="min-w-0 flex-1 py-3 text-[0.9375rem] leading-snug text-mut line-through decoration-mut/40">{s.label}</span>
    </li>
  );
  const addRow = (
    <li key="add" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-2">
      <Icon name="plus" className="size-5 shrink-0 text-acc" />
      <input
        value={todo}
        onChange={(e) => setTodo(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && addTodo()}
        placeholder={tr("İş ekle")}
        className="h-9 min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-mut/60"
      />
      {todo.trim() && (
        <span className="flex w-full items-center gap-2 pb-1 pl-7">
          <span className="text-[0.8125rem] text-mut">{tr("Son tarih")}</span>
          <input type="date" value={todoDate} onChange={(e) => setTodoDate(e.target.value)} aria-label={tr("Son tarih (isteğe bağlı)")} className="h-9 min-w-0 flex-1 rounded-lg bg-bg px-2 text-[0.8125rem]" />
          <button type="button" onClick={addTodo} data-press className="btn btn-primary btn-sm shrink-0">
            {tr("Ekle")}
          </button>
        </span>
      )}
    </li>
  );
  // Lacivert üst (yeni tasarım 2026-10-21; Seyhun: "sekme butonları önemli, ön planda olsun"): kalan gün ve hazırlık çubuğu,
  // Multimedya · Talimat, altında büyük sekme düğmeleri (her birinde kısa durum; eksikse sarı). Özet'teki eski Hazırlık listesi bu düğmelere geçti.
  const left = r.startDate ? daysTo(r.startDate) : null;
  // Seyhun 2026-10-26: "Hazırlık tamam 3/4, niye?" Sayılan dört bölüm (Sporcu, Evrak, Yolculuk, Bütçe); Plan, Not ve çıkarılan işler sayılmaz.
  // Eksik bölüm adıyla yazılır, "tamam" yalnız işler bitip dört bölüm de tamamsa.
  // Yarış günü (Seyhun 2026-10-26: "önemli olan hava durumu ve multimedya, o ikisini ön planda tutmalıyız"): başlangıçtan bitişe
  // üstte büyük Multimedya ve günün rüzgârı; Özet yerine "Bugün" (kalan iş kısa notta, dokununca açılır)
  const today = todayStr();
  const raceDay = !over && !!r.startDate && today >= r.startDate;
  const dayAll = raceDay ? Math.round((new Date(`${r.endDate || r.startDate}T12:00:00`) - new Date(`${r.startDate}T12:00:00`)) / 864e5) + 1 : 0;
  // Yarış günü üstü günün evresine göre (RaceDayTop: A rüzgâr · B sonuçlar · C gün bitti + yarın)
  const { phase, races: dayRaces } = useRacePhase(r, orgId, rid, raceDay);
  // iPad yatay ve Mac (sol menü, Seyhun 2026-11-05 "iPad için daha özel bir tasarım"): solda lacivert (başlık, hava, harita, Yayına git),
  // sağda sekmeler ve sekmenin içi (CSS split); Takip (sonuçlar) hep görünür
  const prep = true; // Hazırlık bölümleri hep açık (tek sayfa, 2026-12-07)
  // Üst (Seyhun 2026-12-07 sade detay; örnek MA1rzRVH3aVuvk5vT7w1fz): koyu yarış kartı yerine kâğıt başlık (tarih · yer, ince büyük ad, kalan gün
  // ya da "Yarışta · N. gün"); yarış günü altında Bugün (dayStats satırları) ve RaceDayTop (rüzgâr, sonuçlar, Kızlar, Genel sonuçlar)
  const now = raceDay && rid ? dayStats({ r, phase, races: dayRaces, dayAll }).filter(([k, v]) => k !== "Bugün" && v !== "" && v != null) : null;
  // "Bugün · N bitti · yarış" satırı yok (Seyhun 2026-12-12 "buna gerek var mı, kaldır"; sayı sayaç yoksa sonuç belgesinin yarış sayısıydı)
  // Yarıştan önce hazırlık akışı (aşağıda); bölümler ya akışın içinde ya alttaki Yarış dosyasında
  const flowOn = !!rid && !over && !raceDay;
  const peopleSec = (
        <RaceSporcular allPeople={allPeople} athletes={athletes} athletesErr={athletesErr} chosen={chosen} docs={docs} lost={lost} onRetryAthletes={onRetryAthletes} peopleRef={peopleRef} r={r} setAllPeople={setAllPeople} setFix={setFix} setPick={setPick} />
  );
  const todoSec = (
            <div ref={todoRef} className="scroll-mt-4">
              <Label right={todoList.length ? tr("{n} iş", { n: todoList.length }) : ""}>{tr("Yapılacaklar")}</Label>
              <ul className={`${card} divide-y divide-line overflow-hidden`}>
                {todoList.map(taskRow)}
                {addRow}
                {doneTasks.length > 0 && (
                  <li>
                    <button type="button" onClick={() => setShowDone((v) => !v)} data-press="row" className="flex w-full items-center justify-between px-4 py-3 text-left text-[0.8125rem] text-mut">
                      Yapılanlar ({doneTasks.length})
                      <Icon name="chev" className={`size-4 shrink-0 text-mut/60 transition ${showDone ? "rotate-90" : ""}`} />
                    </button>
                  </li>
                )}
                {showDone && doneTasks.map(doneRow)}
              </ul>
              {hidden > 0 && (
                <button type="button" onClick={restoreSteps} data-press className="btn btn-text btn-sm mt-2 text-acc">
                  Çıkarılanları geri getir ({hidden})
                </button>
              )}
            </div>
  );
  const docsSec = (
        <RaceEvrak addExtras={addExtras} autoClasses={autoClasses} busy={busy} chosen={chosen} club={club} clubDate={clubDate} coach={coach} coachLack={coachLack} coachLackKeys={coachLackKeys} coachOn={coachOn} coachOpen={coachOpen} coachRef={coachRef} coachSaved={coachSaved} docSub={docSub} docs={docs} docsMore={docsMore} docsOld={docsOld} docsReady={docsReady} docsRef={docsRef} dropFile={dropFile} extras={extras} field={field} file={file} fixList={fixList} hotel={hotel} hotels={hotels} lacks={lacks} leaveDate={leaveDate} made={made} mailing={mailing} make={make} noticeOpen={noticeOpen} onMail={onMail} openPart={openPart} openPdf={openPdf} pages={pages} parts={parts} pickDoc={pickDoc} pickExtra={pickExtra} r={r} ready={ready} removeExtra={removeExtra} removeStored={removeStored} sendLocal={sendLocal} set={set} setCoachField={setCoachField} setCoachOpen={setCoachOpen} setDocView={setDocView} setDocsMore={setDocsMore} setEdit={setEdit} setFix={setFix} setMailPick={setMailPick} setOpenPart={setOpenPart} setR={setR} setSheetOpen={setSheetOpen} setSignOpen={setSignOpen} setTab={setTab} share={share} signOpen={signOpen} signerAsk={signerAsk} storedFile={storedFile} tyf={tyf} upload={upload} />
  );
  const tripSec = (
        <RaceYolculuk flipFold={flipFold} fold={fold} put={put} r={r} rereadRooms={rereadRooms} roomsBusy={roomsBusy} tripField={tripField} tripRef={tripRef} />
  );
  const budgetSec = (
          <div ref={budgetRef} className="scroll-mt-4">
            <div className="h-6" />
            <Fold label="Bütçe" value={[money.total ? tl(money.total) : "", chosen.length ? tr("{a}/{b} ödedi", { a: chosen.filter((a) => r.budget?.paid?.[a.id]).length, b: chosen.length }) : ""].filter(Boolean).join(" · ") || "Yok"} open={fold === "budget" || tab === "budget"} onToggle={() => (tab === "budget" ? setTab("trip") : flipFold("budget"))}>
              <BudgetView r={r} athletes={chosen} onChange={(b) => put("budget", b)} />
            </Fold>
          </div>
  );
  // Yarış alanı kendi satırı (Yolculuk'tan çıktı; Seyhun 2026-12-18): küçük harita, alan adı; dokununca çevre ekranı (AroundView) altında açılır
  const areaName = r.around?.venue?.name || r.notice?.venue || "";
  const raceSec = (
        <RaceYaris areaName={areaName} chosen={chosen} flipFold={flipFold} flowOn={flowOn} fold={fold} linkRow={linkRow} onResultsFile={onResultsFile} orgId={orgId} put={put} r={r} raceRef={raceRef} raceRows={raceRows} rid={rid} setTrk={setTrk} siteDocs={siteDocs} trk={trk} />
  );
  // Hazırlık akışı (Seyhun 2026-12-17 "yarış detayına bir mantık getirelim"; örnek 4zsz7973PW6hPhreZYiWv2 "Yap") ve tek mantık (Seyhun
  // 2026-12-17 "altta aynı şeyler tekrar var"; örnek NiV7rj8nFSAgGKxnJyFksc "Yap"): yarıştan önce ÜSTTE yapılacaklar, 7 adım; sıradaki adım
  // yerinde açık durur, işi orada yapılır (bölümün kendisi adımın içinde). ALTTA "Yarış dosyası": yalnız biten adımların bölümleri
  // (sporcular, evrak, yolculuk, bütçe) ve Yarış satırları (plan/son tarih/talimat "ekle" satırları olmadan). Yapılacaklar yalnız akışta.
  // Plan = yarış + talimattaki son tarihler takvime. Yarış günü ve sonrasında akış yok, sayfa eskisi gibi.
  const planDone = !!inPlan && (!dueOpen || !!r.notice?.planned || links.deadlines.length > 0);
  const planAll = async () => {
    if (!inPlan) await toPlan();
    if (dueOpen && !r.notice?.planned && !links.deadlines.length) await noticePlan();
  };
  const btn = (label, fn) => (
    <button type="button" onClick={fn} data-press className="rak-go">
      {T(label)}
    </button>
  );
  const flow = [
    { k: "notice", t: "Talimat", sub: r.notice ? (r.noticeFile ? "Yüklendi" : "Okundu") : "Program, son tarihler, ücret", ok: !!r.notice, body: btn("Talimat yükle", () => setNoticeMenu(true)), open: () => setNoticeInfo(true) },
    { k: "people", t: "Sporcular", sub: chosen.length ? tr("{n} sporcu", { n: chosen.length }) : r.notice?.classes?.length ? `${tr("Talimat")}: ${r.notice.classes.join(", ")}` : "Kafileye sporcu ekle", ok: chosen.length > 0, body: peopleSec },
    { k: "docs", t: "Bilgiler ve evrak", sub: !chosen.length ? "Eksik bilgi, izin belgeleri" : fixList.length ? tr("{n} sporcuda eksik", { n: fixList.length }) : docsReady ? "Evrak hazır" : "Evrak hazırlanmadı", ok: chosen.length > 0 && !fixList.length && docsReady, body: docsSec },
    { k: "plan", t: "Plan", sub: planDone ? "Takvimde" : dueOpen ? tr("Yarış ve {n} son tarih takvime", { n: dueOpen }) : "Yarış takvime", ok: planDone, body: btn("Takvime ekle", planAll), open: () => (links.main ? onOpenPlan?.(links.main.id) : go("plan")) },
    { k: "trip", t: "Yolculuk ve otel", sub: trip.length ? [trip[0][1], hotelCount && tr("{n} otel", { n: hotelCount })].filter(Boolean).join(" · ") : "Gidiş, dönüş, otel", ok: !!r.departDate, body: tripSec },
    { k: "budget", t: "Bütçe", sub: money.lines.length ? `${tr("Sporcu başı")} ${tl(money.perAthlete)}` : "Kişi başı pay", ok: money.lines.length > 0, body: budgetSec },
    { k: "todo", t: "Yapılacaklar", sub: todoList.length ? tr("{n} iş kaldı", { n: todoList.length }) : "Hepsi yapıldı", ok: !todoList.length, body: todoSec, keep: true },
  ];
  const flowOk = Object.fromEntries(flow.map((x) => [x.k, x.ok]));
  const flowDone = flow.filter((x) => x.ok).length;
  const nextI = flow.findIndex((x) => !x.ok);
  const openNow = openK ?? flow[nextI]?.k ?? "";
  // Alttaki Yarış dosyasında bölüm var mı (başlık yalnız o zaman)
  const dosya = flowOk.people || flowOk.docs || flowOk.trip || flowOk.budget;
  const akis = flowOn && (
    <div className="rak">
      <div className="rak-prog" aria-hidden="true">
        <i style={{ width: `${(flowDone / flow.length) * 100}%` }} />
      </div>
      <div className="rak-pl">
        <span>{tr("Hazırlık")}</span>
        <span>
          {flowDone}/{flow.length}
        </span>
      </div>
      <ol className="rak-steps">
        {flow.map((x, i) => {
          // Biten adım açılmaz (içeriği altta, dosyada): dokununca oraya kayar ya da işi açar; Yapılacaklar her zaman açılır
          const inline = !x.ok || x.keep;
          const on = inline && openNow === x.k;
          const tap = () => (inline ? setOpenK(on ? "" : x.k) : x.open ? x.open() : go(x.k));
          return (
            <li key={x.k} className={`${x.ok ? "ok" : i === nextI ? "now" : ""}${on ? " on" : ""}`}>
              <button type="button" onClick={tap} aria-expanded={inline ? on : undefined} data-press="row">
                <span className="rak-dot">{x.ok ? "✓" : i + 1}</span>
                <span className="rak-tx">
                  <b>{T(x.t)}</b>
                  <small>{T(x.sub)}</small>
                </span>
                {i === nextI && <span className="rak-r">{tr("Şimdi")}</span>}
              </button>
              {on && <div className="rak-ex">{x.body}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
  const top = (
    <section className="rsk-top pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={r.name || tr("Yarış")}>
      {/* Üst çubuk A (Seyhun 2026-12-08): ad, tarih · yer ve kalan gün çubukta; ayrı büyük başlık yok */}
      {head?.(<RaceBarMid r={r} />)}
      {/* Yarış havası başlığın altında hep açık (Seyhun 2026-12-08 "yarış detayında hava durumumuz vardı, ne oldu?"; sade detayda Hava satırına
          gizlenmişti): yarıştan önce yarış günlerinin tahmini ve harita, yarış günü Bugün'de (RaceDayTop) */}
      {akis}
      {rid && !over && !raceDay && (
        <div className="mt-4">
          <RaceSahneWx orgId={orgId} r={{ ...r, id: rid }} />
        </div>
      )}
      {now && (
        <>
          <Label>{tr("Bugün")}</Label>
          {now.length > 0 && (
            <div className="rz-list mb-3">
              {now.map(([k, v, x]) => (
                <div key={k} className="rz-row">
                  <span className="rz-k">{tr(k)}</span>
                  <span className="rz-v">{[v, x].filter(Boolean).map(T).join(" · ")}</span>
                </div>
              ))}
            </div>
          )}
          <RaceDayTop orgId={orgId} r={r} rid={rid} chosen={chosen} phase={phase} track={!!siteDocs} onResultsFile={onResultsFile} />
        </>
      )}
    </section>
  );
  const navy = (body) => (
    <section className="rsk-top pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={r.name || tr("Yarış")}>
      {head?.(<RaceBarMid r={{ ...r, name: r.name || title || "Yarış" }} />)}
      {body}
    </section>
  );
  const light = "rzc-body bg-bg pb-4";
  const secWrap = (body) => (
    <div className={`${light} race-body`}>
      {body}
    </div>
  );

  if (!begun) {
    const form = !!r.notice;
    return (
      <>
        {navy(null)}
        <div className={light}>
        {!form ? (
          <>
            {sharedList.length > 0 && !reading && <SharedPick list={sharedList} onPick={(s) => (setR((p) => ({ ...p, ...fromShared(s) })), setBegun(true), setTab("sum"))} />}
            {/* Üç yol (Seyhun 2026-11-09 "TFF'den seç, manuel, talimatla"; "+ Yarış" penceresiyle aynı gövde, RaceAddSheet.RaceAdd) */}
            <div className="ra-page mt-2">
              <RaceAdd
                site={isOwner}
                orgId={orgId}
                uid={uid}
                races={racesNow(orgId) || []}
                busy={reading}
                onNotice={loadNotice}
                onManual={(f) => (setR((p) => ({ ...p, ...f })), setBegun(true), setTab("sum"))}
              />
            </div>
          </>
        ) : (
          <>
            <h2 className="mt-6 px-1 text-[1.375rem] font-semibold leading-tight">{tr("Talimattan okundu")}</h2>
            <Seg value={r.abroad ? "out" : "in"} onChange={(v) => setAbroad(v === "out")} options={[["in", "Yurt içi"], ["out", "Yurt dışı"]]} className="mt-4" />
            <Group className="mt-3">
              <Row label="Yarış adı">
                <input value={r.name} onChange={(e) => set("name")(e.target.value)} placeholder={tr("D’Azur Optimist Regatta")} list="race-names" autoComplete="off" className={input} />
                <datalist id="race-names">
                  {known.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </Row>
              <Pair>
                <Row label="Başlangıç">{field("startDate", "", "date")}</Row>
                <Row label="Bitiş">{field("endDate", "", "date")}</Row>
              </Pair>
              <Pair>
                <Row label={r.abroad ? "Ülke" : "İl"}>{field("city", r.abroad ? "Fransa" : "İzmir")}</Row>
                <Row label={r.abroad ? "Şehir" : "İlçe"}>{field("district", r.abroad ? "Cannes" : "Çeşme")}</Row>
              </Pair>
            </Group>
            <button
              type="button"
              disabled={!r.name.trim()}
              onClick={() => (setBegun(true), setTab("sum"))}
              data-press className="btn btn-primary mt-5 w-full"
            >
              {tr("Devam")}
              <Icon name="chev" className="size-4" />
            </button>
          </>
        )}
        </div>
      </>
    );
  }

  // Herkese açık anahtarı (Seyhun 2026-12-07): kulübün kendi yarışında (başka kulübün ortak yarışına bağlıysa yok)
  const pubOk = isOwner && !!rid && (!r.shared || canPub);
  const takip = !admin && r.name ? takipler.find((t) => t.startDate === r.startDate && t.name.trim().toLocaleLowerCase("tr-TR") === r.name.trim().toLocaleLowerCase("tr-TR")) : null;
  return (
    <>
      {/* Sağ üstteki ⋯ (Seyhun 2026-10-20: "editleme, silme… bir ayarlar butonuyla ulaşabildiğimiz şeyler olmalı") */}
      <Sheet open={menu} onClose={() => onMenu?.(false)} title="Yarış">
        {/* Yayın ⋯ içinde (Seyhun 2026-11-09 "yayın butonuna şimdilik gerek yok, başka bir yerde buton olarak kullan"); Canlı başlıkta */}
        {pubOk && (
          <div className={`${card} mb-3 flex items-center gap-3 px-4 py-3`}>
            <span className="min-w-0 flex-1 text-[1rem] font-medium">{tr("Herkese açık")}</span>
            <button type="button" role="switch" aria-checked={!r.gizli} aria-label={tr("Herkese açık")} onClick={() => setR((p) => ({ ...p, gizli: !p.gizli }))} className={`relative h-7 w-12 shrink-0 rounded-full transition ${r.gizli ? "bg-line" : "bg-acc"}`}>
              <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${r.gizli ? "left-0.5" : "left-[1.375rem]"}`} />
            </button>
          </div>
        )}
        <ul className={`${card} divide-y divide-line overflow-hidden`}>
          {[
            // Yayın yerine Yarış Yönet (Seyhun 2026-12-07 "yayın butonu artık yönet olsun"); Yayın kurulumu Yarış Yönet ⋯ içinde
            // Yarışı yönet yalnız burada (Seyhun 2026-12-09 "ana sayfada değil sade ayarlarda"); sayfanın altındaki düğme kalktı
            isOwner && start.id && admin && ["Yarışı yönet", () => router.push(`/yaris?r=${start.id}`)],
            !admin && takip && ["Takip", () => router.push(`/canli/${takip.id}`)],
            ["Bilgileri düzenle", () => setEdit(true)],
            // Kendi açtığın yarışı sitedeki yarışa bağla (Seyhun 2026-11-07 "hem kendim oluşturabilmeliyim hem siteden ekleyebilmeliyim"); yalnız Velora sahibi
            isOwner && admin && start.id && !r.site?.act && ["Siteden bağla", () => router.push(`/athletes/races/site?into=${start.id}`)],
          ]
            .filter(Boolean)
            .map(([l, fn, red]) => (
              <li key={l}>
                <button type="button" data-press="row" onClick={() => (onMenu?.(false), fn())} className={`block w-full px-4 py-3.5 text-left text-[1rem] font-medium ${red ? "text-rec" : ""}`}>
                  {T(l)}
                </button>
              </li>
            ))}
        </ul>
        {start.id && (
          <div className={`${card} mt-3 overflow-hidden`}>
            <button type="button" data-press="row" onClick={() => (onMenu?.(false), remove())} className="block w-full px-4 py-3.5 text-left text-[1rem] font-medium text-rec">
              {tr("Yarışı sil")}
            </button>
          </div>
        )}
      </Sheet>

      {/* Veli bilgi notu (2026-10-28: ayrı Veli sekmesi kalktı, Evrak'ta bir satır; içi bu pencerede) */}
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Veli bilgi notu">
          <Label right={chosen.length ? `${sheetList.length}/${chosen.length}` : ""}>{tr("SPORCULAR")}</Label>
          {!chosen.length ? (
            <button type="button" onClick={() => (setSheetOpen(false), setTab("people"))} className={`${card} flex w-full items-center gap-3 px-4 py-3.5 text-left`}>
              <Icon name="users" className="size-5 shrink-0 text-acc" />
              <span className="flex-1 text-[0.9375rem] font-semibold">{tr("Önce sporcuları ekle")}</span>
              <Icon name="chev" className="size-4 shrink-0 text-mut/60" />
            </button>
          ) : (
            <ul className={`${card} divide-y divide-line overflow-hidden`}>
              <li>
                <button type="button" onClick={() => setSheetIds(sheetIds ? null : [])} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <Check on={!sheetIds} tone="acc" />
                  <b className="flex-1 text-[0.9375rem] font-semibold">{tr("Hepsi")}</b>
                </button>
              </li>
              {chosen.map((a) => {
                const on = !sheetIds || sheetIds.includes(a.id);
                const toggle = () => {
                  const cur = sheetIds || chosen.map((x) => x.id);
                  const next = on ? cur.filter((x) => x !== a.id) : [...cur, a.id];
                  setSheetIds(next.length === chosen.length ? null : next);
                };
                return (
                  <li key={a.id}>
                    <button type="button" onClick={toggle} data-press="row" className="flex w-full items-center gap-3 px-4 py-2.5 text-left">
                      <Check on={on} tone="acc" />
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-acc/10 text-[0.6875rem] font-semibold text-acc">{initials(a.studentName)}</span>
                      <span className="min-w-0 flex-1 break-words text-[0.9375rem]">{a.studentName}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <Label>{tr("NOTTA NELER OLSUN")}</Label>
          <ul className={`${card} divide-y divide-line overflow-hidden`}>
            {parts4.map(([title, sub, ok, to, key]) => {
              const on = ok && sheetShow[key] !== false;
              return (
                <li key={key} className="flex items-center">
                  <button type="button" onClick={() => ok && toggleShow(key)} disabled={!ok} data-press="row" className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left">
                    <Check on={on} tone="acc" />
                    <span className="min-w-0 flex-1">
                      <b className={`block text-[0.9375rem] font-semibold ${on ? "" : "text-mut"}`}>{title}</b>
                      <span className="block break-words text-[0.8125rem] text-mut">{sub}</span>
                    </span>
                  </button>
                  {!ok && to !== "sum" && (
                    <button type="button" onClick={() => (setSheetOpen(false), to === "notice" ? setNoticeMenu(true) : setTab(to))} data-press className="btn btn-text btn-sm shrink-0 text-acc">
                      {tr(to === "notice" ? "Talimat" : "Ekle")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 px-1 text-[0.75rem] text-mut">{tr("İşaretli bölümler notta görünür. Son tarihler bilgi içindir, 7 gün ve daha az kalanlar vurgulanır.")}</p>

          <button type="button" onClick={() => (setSheetOpen(false), makeSheet())} disabled={sheetBusy || !sheetList.length} data-press className="btn btn-primary mt-5 w-full">
            {sheetBusy ? tr("Hazırlanıyor…") : `${tr("Bilgi notunu hazırla")} · ${tr("{n} sayfa", { n: sheetList.length })}`}
          </button>
      </Sheet>

      <Sheet open={noticeInfo && !!r.notice} onClose={() => setNoticeInfo(false)} title="Yarış talimatı">
        <ul className={`${card} divide-y divide-line overflow-hidden`}>
          {[
            r.noticeFile && ["Talimatı aç", noticeOpen],
            ["Değiştir", () => setNoticeMenu(true)],
            ["Sil", dropNotice, true],
          ]
            .filter(Boolean)
            .map(([l, fn, red]) => (
              <li key={l}>
                <button type="button" data-press="row" onClick={() => (setNoticeInfo(false), fn())} className={`block w-full px-4 py-3.5 text-left text-[1rem] font-medium ${red ? "text-rec" : ""}`}>
                  {T(l)}
                </button>
              </li>
            ))}
        </ul>
        {r.notice && <NoticeDetails n={r.notice} />}
      </Sheet>

      <Sheet open={noticeMenu} onClose={() => setNoticeMenu(false)} title="Yarış talimatı">
        <NoticeUpload
          busy={reading}
          onFile={(f) => (setNoticeMenu(false), loadNotice(f))}
          onText={(t) => (setNoticeMenu(false), loadNotice(t))}
          title={!r.notice ? "Talimat yükle" : r.noticeFile ? "Değiştir" : "Talimat dosyasını yükle"}
          sub={!r.notice ? "Ad, tarih, program, son tarihler, ücret ve oteller kendiliğinden dolar." : r.noticeFile ? "Yeni talimatı yükle; fark varsa gösteririm." : "Bilgiler okundu ama dosya saklanmamış. Aynı talimatı yükle, saklayayım."}
        />
      </Sheet>

      <Sheet open={edit} onClose={() => setEdit(false)} title="Yarış bilgisi">
        <Seg value={r.abroad ? "out" : "in"} onChange={(v) => setAbroad(v === "out")} options={[["in", "Yurt içi"], ["out", "Yurt dışı"]]} />
        <Group className="mt-3">
          <Row label="Yarış adı">
            <input value={r.name} onChange={(e) => set("name")(e.target.value)} placeholder={tr("D’Azur Optimist Regatta")} list="race-names" autoComplete="off" className={input} />
            <datalist id="race-names">
              {known.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Row>
          <Pair>
            <Row label="Başlangıç">{field("startDate", "", "date")}</Row>
            <Row label="Bitiş">{field("endDate", "", "date")}</Row>
          </Pair>
          <Pair>
            <Row label={r.abroad ? "Ülke" : "İl"}>{field("city", r.abroad ? "Fransa" : "İzmir")}</Row>
            <Row label={r.abroad ? "Şehir" : "İlçe"}>{field("district", r.abroad ? "Cannes" : "Çeşme")}</Row>
          </Pair>
          <Row label="Federasyon">{field("federation", "Yelken")}</Row>
        </Group>
        {r.abroad && <p className="mt-2 px-1 text-[0.75rem] text-mut">{tr("Yapılacaklara Türkiye’de yapılacaklar eklenir (pasaport, vize, izinler, sigorta, nakliye…).")}</p>}
        <button type="button" onClick={() => setEdit(false)} data-press className="btn btn-primary mt-4 w-full">
          {tr("Tamam")}
        </button>
      </Sheet>

      {top}
      {secWrap(<>
        {alert}
      {/* Tek sayfa (Seyhun 2026-12-07 "çok karışık, çok tekrar var"; örnek MA1rzRVH3aVuvk5vT7w1fz "Yap"): sekmeler yok; solda (iPad) Sporcular ve
          Yapılacaklar, sağda Evrak, Yolculuk ve Yarış (hava, Takip, talimat, plan, not). Telefonda alt alta. */}
        <div className="rsh-colA">
          {over && <RaceDone r={r} chosen={chosen} money={money} steps={steps} doneCount={doneList.length} onTab={setTab} onMark={(st) => markStep(st, true)} resHref={rid ? `/athletes/races/${rid}/sonuclar` : ""} track={!!siteDocs} onResultsFile={onResultsFile} />}
          {flowOn && dosya && <h2 className="rak-dosya">{tr("Yarış dosyası")}</h2>}
          {(!flowOn || flowOk.people) && peopleSec}
          {!flowOn && !over && todoSec}
        </div>
        <div className="rsh-colB">
          {(!flowOn || flowOk.docs) && docsSec}
          {(!flowOn || flowOk.trip) && tripSec}
          {(!flowOn || flowOk.budget) && budgetSec}
          {raceSec}
        </div>
      </>)}

      <div>
      <Sheet open={!!ask} onClose={() => setAsk(null)} title="Talimat farklı">
        {ask && (
          <>
            <p className="text-[0.875rem] leading-relaxed text-mut">{tr("Yüklediğin talimat daha önce okunan bilgiden farklı:")}</p>
            <ul className={`${card} mt-3 divide-y divide-line overflow-hidden`}>
              {ask.diffs.map((d) => (
                <li key={d} className="flex items-start gap-2.5 px-4 py-2.5 text-[0.875rem] leading-snug">
                  <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <span className="min-w-0 flex-1">{d}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 space-y-2">
              <button type="button" onClick={() => (setAsk(null), takeNotice(ask.n, ask.pdf, "update"))} data-press className="btn btn-primary w-full">
                {tr("Bilgileri güncelle")}
              </button>
              <button type="button" onClick={() => (setAsk(null), takeNotice(ask.n, ask.pdf, "keep"))} data-press className="btn btn-secondary w-full text-acc">
                {tr("Yalnız dosyayı sakla")}
              </button>
              <button type="button" onClick={() => setAsk(null)} data-press className="btn btn-text btn-sm w-full text-mut">
                {tr("Vazgeç")}
              </button>
            </div>
          </>
        )}
      </Sheet>
      {onMail && <MailTo open={mailPick} onClose={() => setMailPick(false)} saved={mailTo} onSaved={onMailTo} onSend={mail} />}
      <Pick open={pick} athletes={athletes} cls={className} value={r.athleteIds} onClose={() => setPick(false)} onChange={(ids) => set("athleteIds")(ids)} />
      <Sheet open={!!fix} onClose={() => setFix(null)} title={fix ? fix.studentName : ""}>
        {fix && (
          <DocFields
            key={fix.id}
            a={fix}
            onSave={onSaveAthlete}
            onClose={() => setFix(null)}
            onSaved={() => {
              setFix(null);
              dropFile();
            }}
          />
        )}
      </Sheet>
      {docView && <PdfViewer title={docView.name} load={() => Promise.resolve(docView)} onClose={() => setDocView(null)} />}
      {viewer && r.noticeFile && <PdfViewer title={r.noticeFile.name || "Yarış talimatı"} load={loadViewer} onClose={() => setViewer(false)} />}
      {clubAsk && (
        <ClubPick
          onClose={() => setClubAsk(false)}
          onPick={async (id) => {
            await chooseClub(me?.uid, id).catch(() => {});
            setClubAsk(false);
            make();
          }}
        />
      )}
      </div>
    </>
  );
}



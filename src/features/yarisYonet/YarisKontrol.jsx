"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { raceDays } from "@/features/athletes/raceWeather";
import { loadCourse, loadRoundsOf, savePlanKeys, saveRounds, saveTimer, watchRounds } from "@/features/athletes/raceLiveStore";
import { finishSteps, orderWithout, startBlock, startedRow, yayinPath } from "@/features/broadcast/startFlow";
import { PenSheet } from "@/features/broadcast/PenSheet";
import { CezaSheet } from "./CezaSheet";
import { useLiveSync } from "@/features/raceMedia/useLiveSync";
import { VoidSheet, useRaceFlow } from "@/features/raceMedia/useRaceFlow";
import { RoundsScreen } from "@/features/rounds/RoundsScreen";
import { audio, keepDur, raceCancel, raceFinish, raceStart, readTimer, useTimerRun, writeTimer } from "@/features/training/Countdown";
import { AP_WHY, apLower, apRaise, cleanLive, cleanPlan, dayOf, dayTime, dropRace, finishRace, grpHold, grpRelease, heldGrps, nextRaceNo, openWin, orangeUp, raceName, rollPlan, winLeft, zeroRace } from "@/lib/raceLive";
import { cleanCourse, withRaceCards } from "@/lib/raceCourse";
import { PREP_PICK, prepName, sbCount } from "@/lib/raceRounds";
import { flagSvg, signalOf } from "@/lib/raceSignals";
import { groupColor, groupMap, groupsOn } from "@/lib/roundScore";

// Yarış Yönet › Yönet alt paneli (Seyhun 2026-12-07 örnek VhHRMZDj1XQdzAsC8bnFGf "Yap"): seçili grubun süresi ve Başlat, bayraklar
// (AP tehir, X ferdi geri çağırma, Genel geri çağırma, N abandone, hazırlık bayrağı), Konuş · Ceza · Dönüş · Bitiş.
// Kurallar ve yazmalar Yayın › Süre ve /canli Start ile aynı (broadcast/startFlow, raceMedia/useRaceFlow, training/Countdown, lib/raceLive):
// aynı canlı kayıt (orgs/{org}/raceLive/{yarış}), sayacın sahibi yine yarışın Yayın sayfası (tek sayaç). Canlı ekran ve sporcu ekranı bunu okur.
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, Math.floor(s)) % 60).padStart(2, "0")}`;
const nowMs = () => Date.now();
const countingNow = (t, now) => t?.mode === "start" && ((t.end != null && t.end > now) || t.left != null);

export function YarisKontrol({ orgId, race, today, grp, cls, groups, entries, onStatus, chips = [], onSel, who = null, onWho, saha = null, inApp, onApp, onGrp, onSp, spText = "", children }) {
  const toast = useToast();
  const ask = useConfirm();
  const raceId = race.id;
  const own = yayinPath(raceId);
  const rdays = raceDays(race);
  const [live, setLive] = useState(() => cleanLive({}));
  const [rounds, setRounds] = useState({});
  const [course, setCourse] = useState(() => cleanCourse({}));
  const [penOpen, setPenOpen] = useState(false);
  const [voice, setVoice] = useState(false);
  const [apOpen, setApOpen] = useState(false);
  const [nOpen, setNOpen] = useState(false);
  const [finOpen, setFinOpen] = useState(null);
  const [msgOpen, setMsgOpen] = useState(false);
  const [ayar, setAyar] = useState(false);
  const [whoSet, setWhoSet] = useState(false); // sporcu ayarları (Uygulamaya ekle; Seyhun 2026-12-08)
  const [msgText, setMsgText] = useState("");
  const [kime, setKime] = useState(null); // yarış öncesi: "D" | "AP" bayrağı kime
  const [saat, setSaat] = useState(null);
  const [sira, setSira] = useState(null); // start sırası penceresi { list, cek } // ilk start saati penceresi (yazılan saat)
  const [clock, setClock] = useState(0);
  const [ready, setReady] = useState(false); // yarış belgesi yüklendi (eski sayaç temizliği ancak startlar bilinince)
  useEffect(() => {
    const f = () => setClock(Date.now());
    const a = setTimeout(f, 0);
    const i = setInterval(f, 1000);
    return () => (clearTimeout(a), clearInterval(i));
  }, []);
  const fail = useCallback(() => toast("Kaydedilemedi. İnterneti kontrol et."), [toast]);

  useEffect(() => {
    let on = true;
    loadRoundsOf(orgId, raceId).then((d) => {
      if (!on) return;
      setRounds(d.rounds);
      setLive(cleanLive(d));
      setReady(true);
      loadCourse(orgId, raceId, today).then((c) => on && setCourse(cleanCourse(withRaceCards(c, d.cards))), () => {});
    }, () => {});
    return () => {
      on = false;
    };
  }, [orgId, raceId, today]);
  useEffect(() => watchRounds(orgId, raceId, (d) => setRounds(d.rounds)), [orgId, raceId]);
  useLiveSync({ orgId, raceId, setLive });

  const change = useCallback(
    (patch, job) => {
      setLive((l) => cleanLive({ ...l, ...(typeof patch === "function" ? patch(l) : patch) }));
      Promise.resolve(job?.()).catch(fail);
    },
    [fail],
  );
  const onZero = useCallback(
    (end, t) =>
      change((l) => {
        if (Date.now() - end > 20 * 60e3 || t?.mode !== "start" || !t.rid || t.own !== own) return {};
        const next = zeroRace(l.starts, t.rid, end, l.wind, rdays);
        return next === l.starts ? {} : { starts: next };
      }),
    [change, rdays, own],
  );
  const tr = useTimerRun({ onZero });
  const plan = live.plan.day && live.plan.day < today ? rollPlan(live.plan, today) : live.plan;
  const order = plan.order;
  // Seçili grubun programdaki satırı; yoksa Başlat'ta eklenir
  const idx = order.findIndex((o) => (o.grp || "") === (grp || "") && (!cls || !o.cls || o.cls === cls));
  const row = idx >= 0 ? order[idx] : { cls: cls || plan.cls || "Optimist", grp: grp || "", prep: plan.prep || "U" };
  const pick = useRef(0);
  // Sırayla başlatmada (turuncu bayrak) seçili olmayan grubun satırı ve adı (Seyhun 2026-12-10)
  const pickRow = useRef(null);
  const rf = useRaceFlow({ orgId, raceId, live, onChange: change, rdays, today, nextGrp: () => (pickRow.current ? pickRow.current.grp || "" : grp || "") });

  const changePlan = (patch) => {
    const next = cleanPlan({ ...plan, ...patch });
    setLive((l) => ({ ...l, plan: next }));
    const keys = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(live.plan[k]));
    return savePlanKeys(orgId, raceId, next, keys).catch(fail);
  };
  const push = () => saveTimer(orgId, raceId, readTimer()).catch(() => {});
  const t = tr.t;
  const now = Math.max(tr.now || 0, clock);
  // Bu yarışta karşılığı olmayan (silinmiş, iptal ya da bitmiş starta ait) eski sayaç sayılmaz (Seyhun 2026-12-10 ekranı "bekliyor"da kaldı,
  // Başlat basılmıyordu, yarış öncesi ekranı da çıkmıyordu)
  const tRid = t.mode === "start" ? rf.ridOf(t) : "";
  const tS = tRid ? live.starts.find((x) => x.id === tRid) || null : null;
  const counting0 = t.mode === "start" && (t.left != null || (tr.running && !tr.up));
  // Yarışta duran geri sayım yok (Seyhun 2026-12-10 "durdur hiç yapılmaz"; durdurup uygulamayı kapatınca Başlat kilitleniyordu):
  // duran (left) yarış sayacı da sayılmaz, aşağıda startıyla birlikte silinir
  const pausedT = t.mode === "start" && t.left != null && t.end == null;
  const staleT = counting0 && (!tS || !!tS.void || !!tS.fin || pausedT);
  const counting = counting0 && !staleT;
  const cdId = counting ? tRid : "";
  const gOf = (s) => rounds[s.id]?.grp || s.grp || "";
  const cdS = cdId ? live.starts.find((x) => x.id === cdId) || null : null;
  const cdMine = !!cdS && gOf(cdS) === (grp || "");
  // bu grubun süren yarışı (start verilmiş, bitmemiş)
  const runS = live.starts.filter((x) => x.day === today && !x.fin && !x.void && Date.parse(x.at) <= now && gOf(x) === (grp || "")).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
  const lastS = live.starts.filter((x) => !x.void && gOf(x) === (grp || "")).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
  const upHere = (id) => tr.up && t.mode === "start" && rf.ridOf(t) === id;

  const flow = {
    ...rf.flow,
    onStart: (end, rid, prevT) => {
      rf.flow.onStart(end, rid, prevT);
      const r = pickRow.current || order[pick.current] || row;
      startedRow({ orgId, raceId, rid, row: r, rounds, course }).catch(() => {});
      changePlan({ order: pick.current >= 0 && order[pick.current] ? orderWithout(order, pick.current) : order, warn: "" });
    },
  };
  // g grubunun startını başlat (seçili grup ya da sıradaki grup; sıradaki seçili değilse onun satırı kullanılır)
  const startFor = (g, quiet = false) => {
    if (plan.status === "ap") return quiet ? null : toast("Tehir çekili. Önce AP'yi indir.");
    const i = order.findIndex((o) => (o.grp || "") === g);
    const c = chips.find((x) => x.g === g);
    const r = i >= 0 ? order[i] : g === (grp || "") ? row : { cls: c?.cls || cls || plan.cls || "Optimist", grp: g, prep: plan.prep || "U" };
    if (staleT) writeTimer({ dur: t.dur || 300, end: null, left: null, zero: t.zero ?? null });
    const no = startBlock(readTimer(), r, nowMs());
    if (no) return quiet ? null : toast(no);
    pick.current = i;
    pickRow.current = g === (grp || "") ? null : r;
    raceStart(flow, "start", race.name || "Yarış", own);
    pickRow.current = null;
    push();
    if (g !== (grp || "")) onSel?.(g);
  };
  const start = () => startFor(grp || "");
  const cancel = () => {
    raceCancel(rf.flow, own);
    push();
  };
  // Baştan başlat: geri sayım hemen tam süreyle yeniden akar (durmuş sayaç bırakmaz)
  const resetCd = () => {
    audio();
    const end = Date.now() + (t.dur || 300) * 1000;
    writeTimer({ ...t, end, left: null, own: t.own || own });
    rf.flow.onShift(end, t.rid);
    push();
  };
  // Süre (Seyhun 2026-12-07 "1 dk görünüyor, 5 yapamıyorum"): duran sayaç bu telefonda saklanan seçili süreyle açılır (Countdown write),
  // o yüzden seçim de saklanır; durmuş geri sayımda kalan süre de yeni süre olur
  const setDur = (sec) => {
    keepDur(sec);
    const t0 = readTimer();
    writeTimer(t0.left != null ? { ...t0, dur: sec, left: sec } : { ...t0, dur: sec });
    push();
  };
  const putPrep = (p) => {
    if (idx >= 0) changePlan({ prep: p, order: order.map((o, k) => (k === idx ? { ...o, prep: p } : o)) });
    else changePlan({ prep: p, order: [...order, { ...row, prep: p }] });
  };
  // Bayraklar (Seyhun 2026-12-07 örnek QVia27LPjHMCPg8NPLa8vk "Yap"): Tehir ve Abandone bir grup ya da hepsi için; yalın, H üstünde, A üstünde
  const sigNow = (id, g = "") => ({ sig: { id, at: new Date().toISOString(), grp: g } });
  const pendingIds = (g = null) => live.starts.filter((x) => x.day === today && !x.fin && !x.void && Date.parse(x.at) > Date.now() && (g == null || gOf(x) === g)).map((x) => x.id);
  const runningIds = (g = null) => live.starts.filter((x) => x.day === today && !x.fin && !x.void && Date.parse(x.at) <= Date.now() && (g == null || gOf(x) === g)).map((x) => x.id);
  const back = (rid) => {
    const s = live.starts.find((x) => x.id === rid);
    const e = rounds[rid] || {};
    return s ? { cls: e.cls || "", grp: e.grp || s.grp || "", prep: e.prep || plan.prep || "" } : null;
  };
  const stopCount = () => {
    const t0 = readTimer();
    if (t0.mode === "start" && (t0.end != null || t0.left != null)) writeTimer({ dur: t0.dur, end: null, left: null, zero: t0.zero });
  };
  // Geri sayımı bitir (start verilmedi): sayaç sıfırlanır, start kaydı silinir, grup sıraya geri döner
  const dropCd = (id) => {
    stopCount();
    if (id && live.starts.some((x) => x.id === id && !x.fin && !x.void)) {
      const b = back(id);
      rf.save(dropRace(live.starts, id, rdays));
      if (b) changePlan({ order: [b, ...order] });
    }
    push();
  };
  // Açılışta duran yarış sayacı kalmışsa (eski Durdur, ya da başka ekranda durdurulmuş) startıyla birlikte temizlenir
  const pausedRid = ready && pausedT && tS && !tS.fin && !tS.void ? tS.id : "";
  // Karşılığı olmayan eski yarış sayacı (duran, ya da biten/iptal edilen starta ait) telefondan da silinir: üstteki süre (iPhone
  // canlı etkinlik, ada) duran "4:42" gibi kalmasın (Seyhun 2026-12-10)
  const junkT = ready && staleT && !pausedRid && (pausedT || !!tS);
  const dropRef = useRef(null);
  useEffect(() => {
    dropRef.current = dropCd;
  });
  useEffect(() => {
    if (!pausedRid) return;
    dropRef.current(pausedRid);
    toast("Duran geri sayım kapatıldı. Başlat ile yeniden başlat.");
  }, [pausedRid, toast]);
  useEffect(() => {
    if (!junkT) return;
    const t0 = readTimer();
    writeTimer({ dur: t0.dur, end: null, left: null, zero: t0.zero ?? null });
    saveTimer(orgId, raceId, readTimer()).catch(() => {});
  }, [junkT, orgId, raceId]);
  const apOn = plan.status === "ap";
  const held = heldGrps(order);
  const hhmm = (ms) => new Date(ms).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  // grubun tehirinin çekildiği saat (hepsine çekiliyse genel tehir)
  const apAt = (g) => {
    const on = (apOn ? plan.ap?.on : "") || held.find((h) => h.grp === g)?.ap.on || "";
    return on ? hhmm(Date.parse(on)) : "";
  };
  const tomorrow = new Date(Date.parse(`${today}T12:00`) + 864e5).toLocaleDateString("sv-SE");
  const dayDone = () => ({ day: today, status: "done", orange: "", ap: null, next: plan.next || { day: tomorrow, at: dayTime(plan, tomorrow) || plan.at } });
  // g: grup adı ya da "" (hepsi); kind: "AP" | "AP/H" | "AP/A"
  const postpone = (g, kind) => {
    const land = kind === "AP/H";
    const end = kind === "AP/A";
    const t0 = readTimer();
    const trid = countingNow(t0, nowMs()) ? rf.ridOf(t0) : "";
    const ids = pendingIds(g || null);
    if (trid && !ids.includes(trid) && (!g || gOf(live.starts.find((x) => x.id === trid) || {}) === g)) ids.unshift(trid);
    if (trid && ids.includes(trid)) stopCount();
    let next = live.starts;
    for (const x of ids) next = dropRace(next, x, rdays);
    const backs = ids.map(back).filter(Boolean);
    if (next !== live.starts) rf.save(next);
    push();
    if (g) {
      // A üstünde: grubun bugünkü startları programdan çıkar
      if (end) return changePlan({ day: today, order: order.filter((o) => o.grp !== g), ...sigNow(kind, g) });
      // grubun sırada satırı yoksa eklenir (yoksa tehir hiçbir satıra yazılmaz; Seyhun 2026-12-11 "tehir istediğim gibi çalışmıyor")
      const base = [...backs, ...order];
      const c = chips.find((x) => x.g === g);
      if (!base.some((o) => o.grp === g)) base.push({ cls: c?.cls || cls || plan.cls || "Optimist", grp: g, prep: plan.prep || "U" });
      return changePlan({ day: today, order: grpHold(base, g, { why: AP_WHY[0], land, down: "" }) });
    }
    if (end) return changePlan({ order: [...backs, ...order], ...dayDone(), ...sigNow(kind) });
    return changePlan({ day: today, order: [...backs, ...order], ...apRaise(plan, nowMs(), 0, AP_WHY[0], land, false, 0) });
  };
  const lowerAll = () => changePlan({ day: today, ...apLower(nowMs(), readTimer().dur || 300, "", plan.ap?.land, false), ...(signalOf(plan.sig?.id)?.kind === "ap" ? { sig: null } : {}) });
  const lowerGrp = (g) => changePlan({ order: grpRelease(order, g) });
  // kind: "N" | "N/H" | "N/A"
  const abandon = (g, kind) => {
    const s = signalOf(kind);
    const ids = runningIds(g || null);
    if (!ids.length) return toast("Devam eden yarış yok.");
    const t0 = readTimer();
    if (t0.mode === "start" && ids.includes(rf.ridOf(t0))) writeTimer({ dur: t0.dur, end: null, left: null, zero: t0.end });
    rf.voidNow(ids, "Abandone");
    push();
    return changePlan({ order: [...ids.map(back).filter(Boolean), ...order], ...(s?.end && !g ? dayDone() : {}), ...(s?.land || s?.end ? sigNow(kind, g) : {}) });
  };
  const flagShow = (id, title) => ask({ title: `${title} çekilsin mi?`, yes: "Çek", danger: false, run: () => changePlan(sigNow(id, grp || "")) });
  const generalRecall = () => {
    if (!lastS || lastS.day !== today || lastS.fin) return toast("Start verilmiş yarış yok.");
    return ask({
      title: "Genel geri çağırma?",
      text: `${[grp, raceName(lastS)].filter(Boolean).join(" · ")} sayılmaz; aynı numarayla yeniden başlar.`,
      yes: "Çek",
      run: () => {
        const t0 = readTimer();
        if (t0.mode === "start" && rf.ridOf(t0) === lastS.id) writeTimer({ dur: t0.dur, end: null, left: null, zero: t0.end });
        const b = back(lastS.id);
        rf.voidNow([lastS.id], "Genel geri çağırma");
        push();
        return changePlan({ order: [...(b ? [{ ...b, prep: "" }] : []), ...order] });
      },
    });
  };
  // Bitiş: istenen yarış hemen biter (ilk bitişten 15 dk sonra kendiliğinden de biter)
  const finishNow = (sid) => {
    setFinOpen(null);
    if (!sid) return;
    if (upHere(sid)) raceFinish(rf.flow, own);
    else rf.save(finishRace(live.starts, sid, Date.now(), rdays));
    push();
  };
  // Finiş penceresi kendiliğinden (Yayın › Süre ile aynı kural): ilk finişte pencere açılır, süre bitince yarış biter, bitirmeyene bir kez DNF
  const tick = useRef(null);
  useEffect(() => {
    tick.current = () => {
      const nowMs = Date.now();
      let next = live.starts;
      let stop = false;
      for (const x of finishSteps({ starts: live.starts, rounds, groups, today, now: nowMs })) {
        if (x.k === "open") next = openWin(next, x.s.id, x.at);
        else if (x.k === "end") (next = finishRace(next, x.s.id, nowMs, rdays)), (stop = stop || upHere(x.s.id));
        else {
          next = next.map((y) => (y.id === x.s.id ? { ...y, dnf: true } : y));
          if (x.pen) {
            const prev = rounds[x.s.id] || { route: [], legs: [] };
            saveRounds(orgId, raceId, x.s.id, { ...prev, pen: x.pen }, prev).catch(() => {});
          }
        }
      }
      if (stop) {
        writeTimer({ dur: t.dur, end: null, left: null, zero: t.end });
        push();
      }
      if (next !== live.starts) rf.save(next);
    };
  });
  useEffect(() => {
    const i = setInterval(() => tick.current?.(), 5000);
    return () => clearInterval(i);
  }, []);

  // Durum karelere: bitirenler (sırası) ve cezalılar
  const curS = runS || lastS;
  const ent = curS ? rounds[curS.id] : null;
  useEffect(() => {
    const k = (ent?.route || []).lastIndexOf("F");
    const fin = k >= 0 ? ent.legs?.[k] || [] : [];
    onStatus?.({ fin: Object.fromEntries(fin.map((s, i) => [s, i + 1])), pen: ent?.pen || {}, sb: rounds[lastS?.id]?.sb || {}, sbN: sbCount(live.starts, rounds) });
  }, [ent, onStatus, rounds, lastS, live.starts]);

  // Ceza: bu grubun son startına (PenSheet, Yayın'daki aynı pencere)
  const penS = lastS;
  const penOf = penS ? rounds[penS.id]?.pen || {} : {};
  const members = grp ? Object.entries(groupMap(groupsOn(groups, penS?.day || today))).filter(([, g]) => g === grp).map(([s]) => s) : null;
  const setPen = async (sail, code) => {
    if (!penS) return;
    const prev = rounds[penS.id] || { route: [], legs: [] };
    const next = { ...(prev.pen || {}) };
    if (code) next[sail] = code;
    else delete next[sail];
    try {
      await saveRounds(orgId, raceId, penS.id, { ...prev, pen: next }, prev);
      setRounds((r) => ({ ...r, [penS.id]: { ...prev, pen: next } }));
    } catch {
      fail();
    }
  };
  // Sarı bayrak (Seyhun 2026-12-08): yarışa yazılır (uygulamada olmasa da; Cezalar, antrenör/kulüp görür); uygulamadaysa ekranına da gider
  // Sarı bayrak (Seyhun 2026-12-08): her verişte yeni sarı eklenir (kaçıncı sarı sayılır), "Geri al" son sarıyı siler; ikisi de onay ister.
  // Yarışa yazılır (uygulamada olmasa da); uygulamadaysa ekranına yeniden gider.
  const sbAll = sbCount(live.starts, rounds);
  const sbN = (sail) => sbAll[sail] || 0;
  const nameOf = (row) => [row.sail, row.title || row.name || ""].filter(Boolean).join(" · ");
  const writeSb = async (sid, sail, n) => {
    const prev = rounds[sid] || { route: [], legs: [] };
    const next = { ...(prev.sb || {}) };
    if (n > 0) next[sail] = n;
    else delete next[sail];
    await saveRounds(orgId, raceId, sid, { ...prev, sb: next }, prev);
    setRounds((r) => ({ ...r, [sid]: { ...prev, sb: next } }));
  };
  const sbAdd = (row) => {
    if (!penS) return toast("Henüz start yok.");
    const k = sbN(row.sail) + 1;
    return ask({
      title: `${k}. sarı bayrak verilsin mi?`,
      text: nameOf(row),
      yes: "Ver",
      danger: false,
      run: async () => {
        try {
          await writeSb(penS.id, row.sail, (rounds[penS.id]?.sb?.[row.sail] || 0) + 1);
          saha?.sbSet(row, true);
          toast(`${row.sail} · ${k}. sarı bayrak`);
        } catch {
          fail();
        }
      },
    });
  };
  const sbUndo = (row) => {
    const k = sbN(row.sail);
    if (!k) return;
    const st = [...live.starts].filter((x) => !x.void && rounds[x.id]?.sb?.[row.sail]).sort((a, b) => b.at.localeCompare(a.at))[0];
    if (!st) return;
    return ask({
      title: `${k}. sarı bayrak geri alınsın mı?`,
      text: nameOf(row),
      yes: "Geri al",
      run: async () => {
        try {
          await writeSb(st.id, row.sail, (rounds[st.id]?.sb?.[row.sail] || 1) - 1);
          if (k === 1) saha?.sbSet(row, false);
          toast("Sarı bayrak geri alındı");
        } catch {
          fail();
        }
      },
    });
  };
  // Ceza: koda dokununca onay; seçili koda yeniden dokunmak cezayı kaldırmaz ("Cezayı kaldır" ayrı, onaylı)
  const penAsk = (row, code) => {
    const old = penOf[row.sail] || "";
    if (code === old) return;
    return ask({
      title: code ? `${code} verilsin mi?` : `${old} kaldırılsın mı?`,
      text: [nameOf(row), code && old ? `${old} yerine` : ""].filter(Boolean).join(" · "),
      yes: code ? "Ver" : "Kaldır",
      danger: !code,
      run: () => setPen(row.sail, code),
    });
  };

  // Grup kartı: her grup bir satır (yarış no, süre, durum); seçili grup açık
  const infoOf = (g) => {
    const cd = !!cdS && gOf(cdS) === g;
    const run = live.starts.filter((x) => x.day === today && !x.fin && !x.void && Date.parse(x.at) <= now && gOf(x) === g).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
    const hold = apOn || held.some((x) => x.grp === g);
    if (cd) {
      const paused = t.left != null;
      return { k: "cd", paused, s: cdS, sec: paused ? t.left : tr.rem, time: `−${mmss(paused ? t.left : tr.rem)}`, state: paused ? "durdu" : "geri sayım", name: raceName(cdS) };
    }
    if (run) {
      const sec = upHere(run.id) ? -tr.rem : (now - Date.parse(run.at)) / 1000;
      const wl = winLeft(run, now);
      return { k: "run", s: run, sec, time: mmss(sec), state: wl != null ? `bitişe ${mmss(wl)}` : "yarışta", name: raceName(run), win: wl != null };
    }
    const n = `${nextRaceNo(live.starts, today, rdays, g)}. yarış`;
    // Tehir: çekildiği saat de görünür (Seyhun 2026-12-10)
    if (hold) return { k: "ap", time: "", state: apAt(g) ? `tehir ${apAt(g)}` : "tehir", name: n };
    return { k: "idle", time: mmss(t.dur || 300), state: g === grp && busyOther ? "bekliyor" : "sırada", name: n };
  };
  const busyOther = counting && !cdMine;
  const cur = infoOf(grp || "");
  const raceRows = live.starts.filter((x) => x.day === today && !x.fin && !x.void && Date.parse(x.at) <= now).sort((a, b) => a.at.localeCompare(b.at));
  const gName = (g) => (g ? `${g}` : "Grupsuz");
  const kimeOf = (gs) => [...new Set(gs)].filter((g) => g !== undefined);
  const apGroups = kimeOf(chips.map((c) => c.g));

  // Turuncu bayrak ve start sırası (Seyhun 2026-12-10, örnek B3RdJ2w43vMkjF6Hsr6dSG): önce turuncu bayrak; çekildikten 5 dk sonra ilk
  // grubun işareti, her grubun startı sıradakinin işareti (5 dk ara). Otomatik (plan.seq "") ya da Manuel ("el"). Tur: turuncudan beri
  // her grubun start sayısı; en az startı olan gruplar bu turda sırada. Sıra Yönet'teki grup sırası (chips).
  const oMs = orangeUp(plan, today) ? Date.parse(plan.orange) : 0;
  const auto = plan.seq !== "el";
  // Start sırası (Seyhun 2026-12-10 "turuncudan sonra start sıralaması gösterilsin, onaylansın, değiştirilebilsin"): plan.sira; yoksa grup sırası
  const rank = (g) => {
    const i = plan.sira.indexOf(g);
    return i < 0 ? 100 + chips.findIndex((c) => c.g === g) : i;
  };
  const ochips = [...chips].sort((a, b) => rank(a.g) - rank(b.g));
  const seqG = ochips.map((c) => c.g);
  const since = (g) => live.starts.filter((x) => x.day === today && !x.void && gOf(x) === g && (!oMs || Date.parse(x.at) >= oMs)).sort((a, b) => a.at.localeCompare(b.at));
  const nOf = seqG.map((g) => since(g).length);
  const nMin = nOf.length ? Math.min(...nOf) : 0;
  const fresh = nOf.every((n) => n === nMin); // bu turda kimse başlamadı
  const anyRun = live.starts.some((x) => x.day === today && !x.fin && !x.void);
  // Saatler: başlamış grup kendi startı; sıradaki bir öncekinin startından 5 dk sonra (ilk grup turuncudan 10 dk sonra ya da şimdiden 5 dk sonra)
  const plan5 = [];
  seqG.forEach((g, i) => {
    const own0 = nOf[i] > nMin ? since(g).at(-1) : null;
    const base = i === 0 ? (oMs && nMin === 0 ? Math.max(oMs + 10 * 60e3, now + 5 * 60e3) : now + 5 * 60e3) : plan5[i - 1] + 5 * 60e3;
    plan5.push(own0 ? Date.parse(own0.at) : base);
  });
  const firstWarn = oMs ? oMs + 5 * 60e3 : 0;
  const waitFirst = !!oMs && nMin === 0 && fresh && !counting;
  const stage = !oMs && !counting && !anyRun ? "pre" : waitFirst && auto ? "wait" : "card";
  // Otomatik: ilk işaret turuncudan 5 dk sonra; sonra bir grubun startı (sayaç sıfır) sıradakinin işaretini başlatır. Yalnız 2 dk içinde
  // (sayfa sonradan açılınca eski sıra başlamasın); aynı adım bir kez.
  const fired = useRef("");
  useEffect(() => {
    if (!oMs || !auto || apOn || counting || !seqG.length) return;
    const n = nowMs();
    let g = null;
    let key = "";
    if (fresh && nMin === 0) {
      if (n >= firstWarn && n - firstWarn < 120e3) (g = seqG[0]), (key = `${plan.orange}|0`);
    } else if (!fresh) {
      const i = nOf.findIndex((x) => x === nMin);
      const p = i > 0 ? since(seqG[i - 1]).at(-1) : null;
      const pAt = p ? Date.parse(p.at) : 0;
      if (p && n >= pAt && n - pAt < 120e3) (g = seqG[i]), (key = `${p.id}|${i}`);
    }
    if (g == null || fired.current === key) return;
    fired.current = key;
    if ((readTimer().dur || 300) !== 300) setDur(300);
    startFor(g, true);
  });
  const raiseOrange = () => (chips.length > 1 ? setSira({ list: seqG, cek: true }) : changePlan({ day: today, orange: new Date().toISOString() }));
  const saveSira = () => {
    const { list, cek } = sira;
    setSira(null);
    return changePlan({ sira: list, ...(cek ? { day: today, orange: new Date().toISOString() } : {}) });
  };
  const moveSira = (i, d) => setSira((x) => {
    const l = [...x.list];
    const j = i + d;
    if (j < 0 || j >= l.length) return x;
    [l[i], l[j]] = [l[j], l[i]];
    return { ...x, list: l };
  });
  const lowerOrange = () => ask({ title: "Turuncu bayrak insin mi?", yes: "İndir", run: () => changePlan({ orange: "" }) });
  const setSeq = (v) => changePlan({ seq: v });
  // Yarış öncesi (Seyhun 2026-12-10, örnek V8oUyqsGY8fkaMpNpEeAmG "Yap"): günün ilk start saati ve ona geri sayım; yarış öncesi bayraklar
  // büyük düğmeler. D ve Tehir bir gruba ya da hepsine; çekili bayrağın düğmesi koyu kenarlı, aynı düğme indirir.
  const atMs = plan.at ? Date.parse(`${today}T${plan.at}:00`) : 0;
  const atLeft = atMs ? Math.ceil((atMs - now) / 1000) : 0;
  const hms = (x) => (x >= 3600 ? `${Math.floor(x / 3600)}:${String(Math.floor((x % 3600) / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}` : mmss(x));
  const dOn = plan.dflag && dayOf(plan.dflag.at) === today ? plan.dflag.g : [];
  const apGs = apOn ? [""] : held.map((x) => x.grp);
  const glabel = (g) => (g ? chips.find((c) => c.g === g)?.label || g : "Hepsi");
  const gList = (gs) => gs.map(glabel).join(", ");
  const kimeGs = chips.filter((c) => c.g);
  const toggleD = (g) => {
    const next = g === "" ? (dOn.includes("") ? [] : [""]) : dOn.includes(g) ? dOn.filter((x) => x !== g) : [...dOn.filter((x) => x !== ""), g];
    return changePlan({ dflag: next.length ? { at: new Date().toISOString(), g: next } : null });
  };
  const toggleAP = (g) => {
    if (!g) return apOn ? lowerAll() : postpone("", "AP");
    if (apOn) return toast("Önce hepsinin tehirini indir.");
    if (held.some((x) => x.grp === g)) return lowerGrp(g);
    const c = chips.find((x) => x.g === g);
    const base = order.some((o) => o.grp === g) ? order : [...order, { cls: c?.cls || cls || plan.cls || "Optimist", grp: g, prep: plan.prep || "U" }];
    return changePlan({ day: today, order: grpHold(base, g, { why: AP_WHY[0], land: false, down: "" }) });
  };
  const pickFlag = (k) => (kimeGs.length > 1 ? setKime(k) : k === "D" ? toggleD("") : toggleAP(""));
  const landOn = apOn && !!plan.ap?.land;
  const noneOn = plan.status === "done" && plan.sig?.id === "AP/A";
  const yOn = plan.sig?.id === "Y" && dayOf(plan.sig.at) === today;
  const preFlags = [
    { id: "turuncu", name: "Turuncu", sub: "İlk işarete 5 dk", run: raiseOrange },
    { id: "D", name: "D", sub: dOn.length ? gList(dOn) : "Denize çıkış", on: dOn.length > 0, run: () => pickFlag("D") },
    { id: "AP", name: "Tehir", sub: apGs.length && !landOn ? gList(apGs) : "Hepsi ya da grup", on: apGs.length > 0 && !landOn, run: () => pickFlag("AP") },
    { id: "AP/H", art: "H", name: "Tehir · kıyıda", sub: "AP üzeri H", on: landOn, run: () => (landOn ? ask({ title: "Tehir insin mi?", yes: "İndir", run: lowerAll }) : ask({ title: "Kıyıda tehir çekilsin mi?", yes: "Çek", danger: false, run: () => postpone("", "AP/H") })) },
    { id: "AP/A", art: "A", name: "Bugün yarış yok", sub: "AP üzeri A", on: noneOn, run: () => (noneOn ? ask({ title: "Bugün yarış yok insin mi?", yes: "İndir", run: () => changePlan({ status: "", sig: null }) }) : ask({ title: "Bugün yarış yok çekilsin mi?", text: "Bugünkü startlar programdan çıkar.", yes: "Çek", run: () => postpone("", "AP/A") })) },
    { id: "Y", name: "Can yeleği", sub: "Y", on: yOn, run: () => changePlan(yOn ? { sig: null } : sigNow("Y")) },
  ];
  const putAt = (v, every) => (setSaat(null), changePlan({ day: today, at: v, ...(every ? { daily: v } : { times: { ...plan.times, [today]: v } }) }));
  const seqTog = (
    <div className="yk2-tog" role="group" aria-label="Start sırası">
      <button type="button" aria-pressed={auto} onClick={() => setSeq("")} data-press>
        Otomatik
      </button>
      <button type="button" aria-pressed={!auto} onClick={() => setSeq("el")} data-press>
        Manuel
      </button>
    </div>
  );
  const selI = seqG.indexOf(grp || "");
  const selC = chips[selI] || null;
  const nGroups = kimeOf(raceRows.map(gOf));
  // Tehir belirgin (Seyhun 2026-12-11 örnek F3Jj4B1TLr2aX2MZkcN9qD "Yap"): bayrak, çekildiği saat, geçen süre, tek dokunuşla iner.
  // Hepsine tehir: kartın üstünde kırmızı şerit; grup tehiri: kart kırmızı kutu
  const apInfo = (g) => {
    const h = apOn ? plan.ap : held.find((x) => x.grp === g)?.ap;
    if (!h) return null;
    const on = h.on ? Date.parse(h.on) : 0;
    return { land: !!h.land, at: on ? hhmm(on) : "", sec: on ? Math.max(0, Math.floor((now - on) / 1000)) : null, art: h.land ? "AP/H" : "AP" };
  };
  const apArt = (id) => (signalOf(id)?.flags || [id]).map((f) => <span key={f} dangerouslySetInnerHTML={{ __html: flagSvg(f) || "" }} />);
  const apAll = apOn ? apInfo("") : null;
  const apMine = !apOn && cur.k === "ap" ? apInfo(grp || "") : null;
  return (
    <>
      {apAll && (
        <div className="yk-apband" role="status">
          <span className="yk-apf">{apArt(apAll.art)}</span>
          <span className="yk-apt">
            <b>Tehir · Hepsi{apAll.land ? " · kıyıya" : ""}</b>
            <small className="num">{[apAll.at && `${apAll.at}'ten beri`, apAll.sec != null && hms(apAll.sec)].filter(Boolean).join(" · ")}</small>
          </span>
          <button type="button" onClick={() => ask({ title: "Tehir insin mi?", text: "Bütün gruplar sıraya döner.", yes: "İndir", danger: false, run: lowerAll })} data-press>
            İndir
          </button>
        </div>
      )}
      <section className={`yk-card yk2 yk2-${stage}${apAll ? " yk2-dim" : ""}`} aria-label="Gruplar ve süre">
        {stage === "pre" ? (
          <>
            <div className="yk2-eb">
              <span>{plan.at ? `İlk start ${plan.at}` : "İlk start"}</span>
              <button type="button" onClick={() => setSaat(plan.at || "11:00")} data-press>
                {plan.at ? "Değiştir" : "Saat yaz"}
              </button>
            </div>
            <b className={`yk2-clock num${plan.at ? "" : " yk2-faint"}`}>{!plan.at ? "--:--" : atLeft > 0 ? hms(atLeft) : plan.at}</b>
            <p className="yk2-under">{!plan.at ? "Saat yazılınca geri sayar" : atLeft > 0 ? "ilk starta" : "start saati"}</p>
          </>
        ) : stage === "wait" ? (
          <>
            <div className="yk2-eb">
              <i className="yk2-osq" aria-hidden="true" />
              <span>Turuncu bayrak {hhmm(oMs)}</span>
              {chips.length > 1 && (
                <button type="button" onClick={() => setSira({ list: seqG, cek: false })} data-press>
                  Sıra
                </button>
              )}
              <button type="button" onClick={lowerOrange} data-press>
                İndir
              </button>
            </div>
            <b className="yk2-clock num">{mmss((firstWarn - now) / 1000)}</b>
            <p className="yk2-under">{gName(seqG[0])} işaretine</p>
            <div className="yk2-acts">
              {seqTog}
              <button type="button" className="btn btn-primary yk-go" onClick={() => startFor(seqG[0])} disabled={apOn} data-press>
                Şimdi başlat
              </button>
            </div>
          </>
        ) : (
          <>
            {oMs ? (
              <div className="yk2-eb yk2-or">
                <i className="yk2-osq" aria-hidden="true" />
                <span>Turuncu bayrak {hhmm(oMs)}</span>
                {chips.length > 1 && (
                  <button type="button" onClick={() => setSira({ list: seqG, cek: false })} data-press>
                    Sıra
                  </button>
                )}
                <button type="button" onClick={lowerOrange} data-press>
                  İndir
                </button>
              </div>
            ) : null}
            <div className="yk2-eb">
              <i style={{ background: groupColor(grp || "") || "#b3b0a6" }} aria-hidden="true" />
              <span>
                {selC?.label || gName(grp)} · {cur.name}
              </span>
              {cur.k !== "run" && cur.k !== "ap" && row.prep && <span className="yk-flag" title={prepName(row.prep)} dangerouslySetInnerHTML={{ __html: flagSvg(row.prep) || "" }} />}
              <button type="button" onClick={() => setAyar(true)} data-press>
                Ayarlar
              </button>
            </div>
            {apMine ? (
              <div className="yk-apbox" role="status">
                <div className="yk-aph">
                  <span className="yk-apf">{apArt(apMine.art)}</span>
                  <span>
                    <b>Tehir · {gName(grp)}</b>
                    <small>{apMine.land ? "Kıyıya dönün" : "Denizde bekleyin"}</small>
                  </span>
                </div>
                {apMine.sec != null && <b className="yk-apclk num">{hms(apMine.sec)}</b>}
                {apMine.at && <p className="yk-apu">{`${apMine.at}'te çekildi`}</p>}
                <button type="button" className="btn yk-apdown" onClick={() => lowerGrp(grp || "")} data-press>
                  Tehiri indir
                </button>
              </div>
            ) : (
              <>
            <b className={`yk2-clock num${cur.k === "cd" && !cur.paused ? " yk2-cd" : ""}`}>{cur.k === "ap" ? "Tehir" : cur.time}</b>
            <p className="yk2-under">
              {cur.k === "cd" ? `start ${hhmm(Date.parse(cur.s.at))}` : cur.state}
              {cur.k === "idle" && oMs && auto && selI >= 0 ? ` · start ${hhmm(plan5[selI])}` : ""}
            </p>
            <div className="yk2-acts">
              {oMs ? seqTog : null}
              {/* Geri sayımda Durdur yok (Seyhun 2026-12-10 "hiçbir zaman durdur yapılmaz"): ya Tehir çekilir ya biter */}
              {cur.k === "cd" && !cur.paused && (
                <>
                  <button type="button" className="btn btn-secondary yk-go yk-apbtn" onClick={() => setApOpen(true)} data-press>
                    Tehir
                  </button>
                  <button type="button" className="btn btn-secondary yk-go" onClick={() => ask({ title: "Geri sayım bitirilsin mi?", text: "Sayaç sıfırlanır, yarış başlamaz.", yes: "Bitir", run: () => dropCd(cdId) })} data-press>
                    Bitir
                  </button>
                </>
              )}
              {cur.k === "run" && (
                <button type="button" className="btn btn-secondary yk-go" onClick={() => setFinOpen(cur.s.id)} data-press>
                  Bitir
                </button>
              )}
              {cur.k === "idle" && (
                <>
                  <button type="button" className="btn btn-secondary yk-go yk-apbtn" onClick={() => setApOpen(true)} data-press>
                    Tehir
                  </button>
                  <button type="button" className="btn btn-primary yk-go" onClick={start} disabled={busyOther} data-press>
                    Başlat
                  </button>
                </>
              )}
            </div>
              </>
            )}
          </>
        )}
        {/* Turuncu inikken bayraklar her zaman (Seyhun 2026-12-10); süren yarış varsa kartı üstte kalır */}
        {!oMs && (
          <div className="yk2-fl">
            {preFlags.map((f) => (
              <button key={f.id} type="button" className="yk2-fb" aria-pressed={f.on ? "true" : "false"} onClick={f.run} data-press>
                <span className="yk2-fs" dangerouslySetInnerHTML={{ __html: flagSvg(f.art || f.id) || "" }} />
                <b>{f.name}</b>
                <small>{f.sub}</small>
              </button>
            ))}
          </div>
        )}
        {(chips.length > 1 || stage !== "card") && (
          <div className="yk2-tl">
            {ochips.map((c, i) => {
              const x = infoOf(c.g);
              const tags = stage === "pre" ? [dOn.includes("") || dOn.includes(c.g) ? "D" : "", apOn || held.some((h) => h.grp === c.g) ? (apAt(c.g) ? `Tehir ${apAt(c.g)}` : "Tehir") : ""].filter(Boolean) : [];
              const right = stage === "pre" ? tags.join(" · ") : x.k === "cd" ? `start ${hhmm(Date.parse(x.s.at))}` : x.k === "run" ? (x.win ? x.state : `yarışta ${x.time}`) : x.k === "ap" ? x.state : oMs && auto && nOf[i] === nMin ? hhmm(plan5[i]) : x.state;
              return (
                <button key={c.g || "-"} type="button" className="yk2-st" aria-current={c.g === (grp || "") && stage === "card" ? "true" : undefined} style={{ "--c": groupColor(c.g) || "#b3b0a6" }} onClick={() => onSel(c.g)} data-press>
                  <span>
                    {c.label}
                    {stage === "pre" ? "" : ` · ${x.name}`}
                  </span>
                  <b className={`num${stage === "pre" ? (tags.some((x) => x.startsWith("Tehir")) ? " yk-r" : tags.length ? " yk-d" : "") : x.k === "cd" || x.win ? " yk-g" : x.k === "ap" ? " yk-r" : ""}`}>{right}</b>
                </button>
              );
            })}
          </div>
        )}
      </section>
      {children}
      {saha && (saha.ptt.rec || saha.ptt.arm) ? (
        <div className="yk yk-rec" aria-live="polite">
          <p>
            <span>{saha.ptt.rec ? `Konuşuyorsun · ${saha.tname}` : "Mikrofon açılıyor…"}</span>
            {saha.ptt.rec && <b className="num">{saha.recTime}</b>}
          </p>
          <div className="yk-ac yk-ac2">
            <button type="button" className="yk-talk" onClick={(e) => saha.talk(e)} disabled={!saha.ptt.rec} data-press>
              Bitir
            </button>
            <button type="button" onClick={saha.ptt.cancel} data-press>
              Vazgeç
            </button>
          </div>
        </div>
      ) : who ? (
        <div className="yk" aria-label={`${who.sail} için`}>
          <div className="yk-who">
            <button type="button" className="yk-wn" onClick={() => onGrp?.(who)} data-press>
              <b>
                {who.sail} · {who.title}
              </b>
              <span>{[who.cls, who.grp ? `${who.grp} grup` : "", inApp?.(who.sail) ? "" : "uygulamada değil", who.pen, sbN(who.sail) ? `${sbN(who.sail)} sarı` : ""].filter(Boolean).join(" · ")}</span>
            </button>
            <button type="button" className="yk-x yk-gear" onClick={() => setWhoSet(true)} aria-label="Sporcu ayarları" data-press>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
              </svg>
            </button>
            <button type="button" className="yk-x" onClick={() => onWho?.(null)} aria-label="Hepsine dön" data-press>
              ✕
            </button>
          </div>
          {/* Büyük kare düğmeler (Seyhun 2026-12-08 "daha büyük butonlar, kare, kolay tıklayayım"); Uygulamaya ekle ayar simgesinde */}
          <div className={`yk-ac yk-big${inApp?.(who.sail) ? "" : " yk-big3"}`}>
            <button type="button" className="yk-talk" onClick={(e) => saha?.talk(e, who)} data-press>
              Konuş
            </button>
            <button type="button" onClick={() => (penS ? setPenOpen(who.sail) : toast("Henüz start yok."))} data-press>
              Ceza
            </button>
            <button type="button" onClick={() => sbAdd(who)} data-press>
              Sarı bayrak{sbN(who.sail) ? ` · ${sbN(who.sail)}` : ""}
            </button>
            {inApp?.(who.sail) && (
              <button type="button" onClick={() => (curS ? setVoice(true) : toast("Henüz start yok."))} data-press>
                Dönüş
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="yk yk-one">
          {/* Sporcular (Seyhun 2026-12-10): konuşma ayrı pencerede; önce online, sonra offline, Hepsiyle konuş orada */}
          <button type="button" className="yk-all" onClick={onSp} data-press>
            {spText || "Sporcular"}
          </button>
        </div>
      )}
      <Sheet open={ayar} onClose={() => setAyar(false)} title={`Ayarlar · ${[grp || "Grupsuz", cur.name].join(" · ")}`}>
        <div className="yk-set-sh">
          {cur.k === "cd" && (
            <>
              <p className="yk-kk">Geri sayım</p>
              <div className="yk-ops yk-ops2">
                <button type="button" onClick={() => (setAyar(false), resetCd())} data-press>
                  Baştan başlat
                </button>
                <button type="button" onClick={() => (setAyar(false), cancel())} data-press>
                  İptal
                </button>
              </div>
            </>
          )}
          <p className="yk-kk">Turuncu bayrak</p>
          <div className="yk-ops">
            <button type="button" onClick={() => (setAyar(false), oMs ? lowerOrange() : raiseOrange())} data-press>
              {oMs ? `İndir · ${hhmm(oMs)}` : "Çek"}
            </button>
          </div>
          <p className="yk-kk">Kanal</p>
          {saha?.ch ? (
            <div className="yk-kanal">
              <span>
                Açık · {saha.inCh} sporcu{saha.kanalName ? ` · ${saha.kanalName}` : ""}
              </span>
              <button type="button" onClick={() => ask({ title: "Kanal kapansın mı?", text: "Sporcuların ekranı kanaldan çıkar; ses ve mesaj gitmez.", run: saha.closeIt })} data-press>
                Kapat
              </button>
            </div>
          ) : (
            <div className="yk-ops">
              <button type="button" onClick={() => saha?.openIt()} data-press>
                Kanalı aç
              </button>
            </div>
          )}
          <p className="yk-kk">Süre</p>
          <div className="yk-durl">
            {[1, 2, 3, 4, 5, 10].map((m) => (
              <button key={m} type="button" aria-pressed={(t.dur || 300) === m * 60} onClick={() => setDur(m * 60)} data-press>
                {m} dk
              </button>
            ))}
          </div>
          <p className="yk-kk">Hazırlık bayrağı</p>
          <div className="yk-prepl">
            {PREP_PICK.map((p) => (
              <button key={p} type="button" aria-pressed={row.prep === p} onClick={() => putPrep(p)} data-press>
                <span dangerouslySetInnerHTML={{ __html: flagSvg(p) || "" }} />
                {prepName(p)}
              </button>
            ))}
          </div>
          <p className="yk-kk">Bayraklar</p>
          <div className="yk-ops yk-ops2">
            <button type="button" onClick={() => (setAyar(false), setApOpen(true))} data-press>
              Tehir
            </button>
            <button type="button" onClick={() => (setAyar(false), setNOpen(true))} data-press>
              Abandone
            </button>
            <button type="button" onClick={() => (setAyar(false), flagShow("X", "X · ferdi geri çağırma"))} data-press>
              X · ferdi
            </button>
            <button type="button" onClick={() => (setAyar(false), generalRecall())} data-press>
              Genel geri çağırma
            </button>
          </div>
          <p className="yk-kk">Yarış</p>
          <div className="yk-ops yk-ops2">
            <button type="button" onClick={() => (setAyar(false), curS ? setVoice(true) : toast("Henüz start yok."))} data-press>
              Dönüş
            </button>
            <button type="button" onClick={() => (setAyar(false), raceRows.length ? setFinOpen(runS?.id || raceRows[0].id) : toast("Devam eden yarış yok."))} data-press>
              Bitiş
            </button>
            <button type="button" onClick={() => (setAyar(false), setMsgOpen(true))} data-press>
              Mesaj
            </button>
          </div>
        </div>
      </Sheet>
      <Sheet open={!!kime} onClose={() => setKime(null)} title={kime === "D" ? "D bayrağı kime?" : "Tehir kime?"}>
        <div className="yk-set-sh">
          <div className="yk-ops yk2-kime">
            {[{ g: "", label: "Hepsi" }, ...kimeGs].map((c) => {
              const on = kime === "D" ? dOn.includes(c.g) : apGs.includes(c.g);
              return (
                <button key={c.g || "-"} type="button" aria-pressed={on} onClick={() => (setKime(null), kime === "D" ? toggleD(c.g) : toggleAP(c.g))} data-press>
                  {c.g ? <i style={{ background: groupColor(c.g) || "#b3b0a6" }} aria-hidden="true" /> : null}
                  <span>{c.g ? c.label : <b>Hepsi</b>}</span>
                  {on ? <small>İndir</small> : null}
                </button>
              );
            })}
          </div>
        </div>
      </Sheet>
      <Sheet open={!!sira} onClose={() => setSira(null)} title="Start sırası">
        <div className="yk-set-sh">
          <div className="yk2-sira">
            {(sira?.list || []).map((g, i) => (
              <div key={g || "-"}>
                <b className="num">{i + 1}</b>
                <i style={{ background: groupColor(g) || "#b3b0a6" }} aria-hidden="true" />
                <span>{chips.find((c) => c.g === g)?.label || gName(g)}</span>
                <button type="button" onClick={() => moveSira(i, -1)} disabled={i === 0} aria-label="Yukarı" data-press>
                  ↑
                </button>
                <button type="button" onClick={() => moveSira(i, 1)} disabled={i === (sira?.list.length || 0) - 1} aria-label="Aşağı" data-press>
                  ↓
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-primary yk2-sira-ok" onClick={saveSira} data-press>
            {sira?.cek ? "Onayla ve turuncuyu çek" : "Kaydet"}
          </button>
        </div>
      </Sheet>
      <Sheet open={saat != null} onClose={() => setSaat(null)} title="İlk start saati">
        <div className="yk-set-sh">
          <input className="yk2-time" type="time" value={saat || ""} onChange={(e) => setSaat(e.target.value)} aria-label="Saat" />
          <div className="yk-ops yk-ops2">
            <button type="button" onClick={() => /^\d\d:\d\d$/.test(saat || "") && putAt(saat, false)} data-press>
              Bugün
            </button>
            <button type="button" onClick={() => /^\d\d:\d\d$/.test(saat || "") && putAt(saat, true)} data-press>
              Her gün
            </button>
          </div>
        </div>
      </Sheet>
      <Sheet open={whoSet && !!who} onClose={() => setWhoSet(false)} title={who ? `${who.sail} · ${who.title}` : "Sporcu"}>
        <div className="yk-set-sh">
          <p className="yk-kk">Uygulama</p>
          <div className="yk-ops">
            {who && inApp?.(who.sail) ? (
              <button type="button" className="yk-app" disabled data-press>
                Uygulamada
                <small>Sporcu uygulamaya ekli</small>
              </button>
            ) : (
              <button type="button" className="yk-app" onClick={() => (setWhoSet(false), onApp?.(who))} data-press>
                Uygulamaya ekle
                <small>Sporcu hesabı açılır, giriş bilgisi paylaşılır</small>
              </button>
            )}
          </div>
        </div>
      </Sheet>
      <Sheet open={msgOpen} onClose={() => setMsgOpen(false)} title={who ? `Mesaj · ${who.sail}` : `Mesaj · ${grp ? `${grp} grubu` : "Hepsi"}`}>
        <form
          className="yk-msg"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!msgText.trim() || !saha) return;
            if (await saha.msg(msgText, who)) (setMsgText(""), setMsgOpen(false));
          }}
        >
          <textarea value={msgText} onChange={(e) => setMsgText(e.target.value)} maxLength={200} rows={3} />
          <button type="submit" className="btn btn-primary" disabled={!msgText.trim()} data-press>
            Gönder
          </button>
        </form>
      </Sheet>
      <FlagSheet
        open={apOpen}
        onClose={() => setApOpen(false)}
        key={`ap${grp}${apOpen}`}
        title="Tehir"
        groups={apGroups}
        defGrp={grp || ""}
        held={apOn ? [{ g: "", label: "Hepsi tehirde" }] : held.map((h) => ({ g: h.grp, label: `${h.grp} tehirde` }))}
        onLower={(g) => (g ? lowerGrp(g) : lowerAll())}
        opts={[
          ["AP", "AP · Tehir", "Denizde bekleyin"],
          ["AP/H", "AP üstünde H", "Kıyıya dönün"],
          ["AP/A", "AP üstünde A", "Bugün yarış yok"],
        ]}
        yes="Tehir çek"
        onYes={(g, k) => postpone(g, k)}
      />
      <FlagSheet
        open={nOpen}
        onClose={() => setNOpen(false)}
        title="Abandone"
        groups={nGroups}
        defGrp={nGroups.includes(grp || "") && nGroups.length > 1 ? grp || "" : ""}
        opts={[
          ["N", "N · Abandone", "Start alanına dönün"],
          ["N/H", "N üstünde H", "Kıyıya dönün"],
          ["N/A", "N üstünde A", "Bugün başka yarış yok"],
        ]}
        yes="Abandone et"
        onYes={(g, k) => abandon(g, k)}
        empty="Devam eden yarış yok."
      />
      <Sheet open={!!finOpen} onClose={() => setFinOpen(null)} title="Bitiş">
        <div className="yk-fin">
          {raceRows.map((s) => {
            const wl = winLeft(s, now);
            const fins = ((rounds[s.id]?.route || []).lastIndexOf("F") >= 0 && rounds[s.id].legs?.[rounds[s.id].route.lastIndexOf("F")]?.length) || 0;
            return (
              <button key={s.id} type="button" aria-pressed={finOpen === s.id} onClick={() => setFinOpen(s.id)} data-press>
                <i style={{ background: groupColor(gOf(s)) || "#b3b0a6" }} aria-hidden="true" />
                <span>
                  {[gOf(s), raceName(s)].filter(Boolean).join(" · ")}
                  <small>{wl != null ? `ilk bitiş geldi · bitişe ${mmss(wl)}` : `yarışta ${mmss((now - Date.parse(s.at)) / 1000)}${fins ? "" : " · bitiren yok"}`}</small>
                </span>
              </button>
            );
          })}
          <button type="button" className="btn btn-primary" onClick={() => finishNow(finOpen)} data-press>
            Şimdi bitir
          </button>
          <p className="yk-kk">İlk bitişten 15 dk sonra kendiliğinden biter; bitirmeyen DNF.</p>
        </div>
      </Sheet>
      <VoidSheet ask={rf.ask} onChoose={(r) => (rf.choose(r), push())} />
      <CezaSheet
        open={typeof penOpen === "string"}
        onClose={() => setPenOpen(false)}
        sail={typeof penOpen === "string" ? penOpen : ""}
        name={who && who.sail === penOpen ? who.title : ""}
        sub={penS ? [raceName(penS), grp || "", saha?.devOf(penOpen) ? "" : "uygulamada değil"].filter(Boolean).join(" · ") : ""}
        code={typeof penOpen === "string" ? penOf[penOpen] || "" : ""}
        sbN={typeof penOpen === "string" ? sbN(penOpen) : 0}
        onCode={(c) => penAsk(who && who.sail === penOpen ? who : { sail: penOpen }, c)}
        onSbAdd={() => sbAdd(who && who.sail === penOpen ? who : { sail: penOpen })}
        onSbUndo={() => sbUndo(who && who.sail === penOpen ? who : { sail: penOpen })}
      />
      <PenSheet key={String(penOpen)} open={penOpen === true} onClose={() => setPenOpen(false)} title={penS ? `Ceza · ${[typeof penOpen === "string" ? penOpen : grp, raceName(penS)].filter(Boolean).join(" · ")}` : "Ceza"} entries={entries} members={typeof penOpen === "string" ? [penOpen] : members} pen={penOf} onSet={setPen} />
      <RoundsScreen open={voice} onClose={() => setVoice(false)} orgId={orgId} raceId={raceId} startId={curS?.id || ""} />
    </>
  );
}

// Tehir / Abandone penceresi: Kime (bir grup ya da hepsi) + bayrak; onayla çekilir. held: tehirde olanlar (İndir)
function FlagSheet({ open, onClose, title, groups, defGrp = "", held = [], onLower, opts, yes, onYes, empty = "" }) {
  const [g, setG] = useState(defGrp);
  const [k, setK] = useState(opts[0][0]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const go = async () => {
    setBusy(true);
    try {
      await onYes(g, k);
      onClose();
      toast(`${opts.find((o) => o[0] === k)?.[1] || title} · ${g ? `${g} grup` : "hepsi"}`);
    } catch {
      toast("Kaydedilemedi. İnterneti kontrol et.");
    }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={() => !busy && onClose()} title={title}>
      <div className="yk-fs">
        {held.map((h) => (
          <div key={h.g || "-"} className="yk-held">
            <span>{h.label}</span>
            <button type="button" onClick={() => (onLower(h.g), onClose())} data-press>
              İndir
            </button>
          </div>
        ))}
        {empty && !groups.length ? (
          <p className="yk-kk">{empty}</p>
        ) : (
          <>
            <p className="yk-kk">Kime</p>
            <div className="yk-kime">
              {groups.filter(Boolean).map((x) => (
                <button key={x} type="button" aria-pressed={g === x} onClick={() => setG(x)} data-press>
                  <i style={{ background: groupColor(x) || "#b3b0a6" }} aria-hidden="true" />
                  {x}
                </button>
              ))}
              <button type="button" aria-pressed={g === ""} onClick={() => setG("")} data-press>
                Hepsi
              </button>
            </div>
            <p className="yk-kk">Bayrak</p>
            <div className="yk-ops">
              {opts.map(([id, name, sub]) => (
                <button key={id} type="button" aria-pressed={k === id} onClick={() => setK(id)} data-press>
                  <span className="yk-flags">
                    {(signalOf(id)?.flags || [id]).map((f) => (
                      <span key={f} dangerouslySetInnerHTML={{ __html: flagSvg(f) || "" }} />
                    ))}
                  </span>
                  <span>
                    {name}
                    <small>{sub}</small>
                  </span>
                </button>
              ))}
            </div>
            <button type="button" className={`btn ${title === "Tehir" ? "yk-apdown" : "btn-primary"}`} disabled={busy} onClick={go} data-press>
              {busy ? "Çekiliyor…" : yes}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

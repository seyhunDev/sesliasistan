"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Sheet } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { raceDays } from "@/features/athletes/raceWeather";
import { loadCourse, loadRoundsOf, savePlanKeys, saveRounds, saveTimer, watchRounds } from "@/features/athletes/raceLiveStore";
import { finishSteps, orderWithout, startBlock, startedRow, yayinPath } from "@/features/broadcast/startFlow";
import { PenSheet } from "@/features/broadcast/PenSheet";
import { useLiveSync } from "@/features/raceMedia/useLiveSync";
import { VoidSheet, useRaceFlow } from "@/features/raceMedia/useRaceFlow";
import { RoundsScreen } from "@/features/rounds/RoundsScreen";
import { raceCancel, raceFinish, raceStart, readTimer, useTimerRun, writeTimer } from "@/features/training/Countdown";
import { AP_WHY, apLower, apRaise, cleanLive, cleanPlan, dropRace, finishRace, nextRaceNo, openWin, raceName, rollPlan, winLeft, zeroRace } from "@/lib/raceLive";
import { cleanCourse, withRaceCards } from "@/lib/raceCourse";
import { PREP_PICK, prepName } from "@/lib/raceRounds";
import { flagSvg, signalOf } from "@/lib/raceSignals";
import { groupMap, groupsOn } from "@/lib/roundScore";

// Yarış Yönet › Yönet alt paneli (Seyhun 2026-12-07 örnek VhHRMZDj1XQdzAsC8bnFGf "Yap"): seçili grubun süresi ve Başlat, bayraklar
// (AP tehir, X ferdi geri çağırma, Genel geri çağırma, N abandone, hazırlık bayrağı), Konuş · Ceza · Dönüş · Bitiş.
// Kurallar ve yazmalar Yayın › Süre ve /canli Start ile aynı (broadcast/startFlow, raceMedia/useRaceFlow, training/Countdown, lib/raceLive):
// aynı canlı kayıt (orgs/{org}/raceLive/{yarış}), sayacın sahibi yine yarışın Yayın sayfası (tek sayaç). Canlı ekran ve sporcu ekranı bunu okur.
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, Math.floor(s)) % 60).padStart(2, "0")}`;
const countingNow = (t, now) => t?.mode === "start" && ((t.end != null && t.end > now) || t.left != null);

export function YarisKontrol({ orgId, race, today, grp, cls, groups, entries, onStatus }) {
  const toast = useToast();
  const ask = useConfirm();
  const raceId = race.id;
  const own = yayinPath(raceId);
  const rdays = raceDays(race);
  const [live, setLive] = useState(() => cleanLive({}));
  const [rounds, setRounds] = useState({});
  const [course, setCourse] = useState(() => cleanCourse({}));
  const [prepOpen, setPrepOpen] = useState(false);
  const [penOpen, setPenOpen] = useState(false);
  const [voice, setVoice] = useState(false);
  const [clock, setClock] = useState(0);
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
  const rf = useRaceFlow({ orgId, raceId, live, onChange: change, rdays, today, nextGrp: () => grp || "" });

  const changePlan = (patch) => {
    const next = cleanPlan({ ...plan, ...patch });
    setLive((l) => ({ ...l, plan: next }));
    const keys = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(live.plan[k]));
    return savePlanKeys(orgId, raceId, next, keys).catch(fail);
  };
  const push = () => saveTimer(orgId, raceId, readTimer()).catch(() => {});
  const t = tr.t;
  const now = Math.max(tr.now || 0, clock);
  const counting = t.mode === "start" && (t.left != null || (tr.running && !tr.up));
  const cdId = counting ? rf.ridOf(t) : "";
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
      const r = order[pick.current] || row;
      startedRow({ orgId, raceId, rid, row: r, rounds, course }).catch(() => {});
      changePlan({ order: pick.current >= 0 && order[pick.current] ? orderWithout(order, pick.current) : order, warn: "" });
    },
  };
  const start = () => {
    if (plan.status === "ap") return toast("Tehir çekili. Önce AP'yi indir.");
    const no = startBlock(readTimer(), row, Date.now());
    if (no) return toast(no);
    pick.current = idx;
    raceStart(flow, "start", race.name || "Yarış", own);
    push();
  };
  const cancel = () => {
    raceCancel(rf.flow, own);
    push();
  };
  const endRace = () => {
    if (!runS) return toast("Bu grubun süren yarışı yok.");
    return ask({
      title: `${raceName(runS)} bitsin mi?`,
      text: grp ? `${grp} grup` : "",
      yes: "Bitir",
      danger: false,
      run: () => {
        if (upHere(runS.id)) raceFinish(rf.flow, own);
        else rf.save(finishRace(live.starts, runS.id, Date.now(), rdays));
        push();
      },
    });
  };
  const putPrep = (p) => {
    setPrepOpen(false);
    if (idx >= 0) changePlan({ prep: p, order: order.map((o, k) => (k === idx ? { ...o, prep: p } : o)) });
    else changePlan({ prep: p, order: [...order, { ...row, prep: p }] });
  };
  // Bayraklar: her biri onaylı (Seyhun 2026-11-03 "bayrakları tıklayarak yapalım, hepsinde onay")
  const sigNow = (id, g = "") => ({ sig: { id, at: new Date().toISOString(), grp: g } });
  const pendingIds = () => live.starts.filter((x) => x.day === today && !x.fin && !x.void && Date.parse(x.at) > Date.now()).map((x) => x.id);
  const back = (rid) => {
    const s = live.starts.find((x) => x.id === rid);
    const e = rounds[rid] || {};
    return s ? { cls: e.cls || "", grp: e.grp || s.grp || "", prep: e.prep || plan.prep || "" } : null;
  };
  const stopCount = () => {
    const t0 = readTimer();
    if (t0.mode === "start" && (t0.end != null || t0.left != null)) writeTimer({ dur: t0.dur, end: null, left: null, zero: t0.zero });
  };
  const apOn = plan.status === "ap";
  const flagAP = () =>
    ask({
      title: apOn ? "Tehir insin mi?" : "Tehir (AP) çekilsin mi?",
      text: apOn ? "Sonra Başlat ile geri sayımı sen başlatırsın." : "Geri sayımı süren ve bekleyen bütün startlar durur, programa döner.",
      yes: apOn ? "İndir" : "AP çek",
      danger: false,
      run: () => {
        if (apOn) return changePlan({ day: today, ...apLower(Date.now(), readTimer().dur || 300, "", plan.ap?.land, false), ...(signalOf(plan.sig?.id)?.kind === "ap" ? { sig: null } : {}) });
        const ids = pendingIds();
        const t0 = readTimer();
        const rid = countingNow(t0, Date.now()) ? rf.ridOf(t0) : "";
        if (rid && !ids.includes(rid)) ids.unshift(rid);
        stopCount();
        const backs = ids.map(back).filter(Boolean);
        let next = live.starts;
        for (const x of ids) next = dropRace(next, x, rdays);
        if (next !== live.starts) rf.save(next);
        push();
        return changePlan({ day: today, order: [...backs, ...order], ...apRaise(plan, Date.now(), 0, AP_WHY[0], false, true, 0) });
      },
    });
  const flagShow = (id, title) =>
    ask({ title: `${title} çekilsin mi?`, yes: "Çek", danger: false, run: () => changePlan(sigNow(id, grp || "")) });
  const flagVoid = (kind) => {
    // Genel: bu grubun son startı; N: bu grubun süren yarışı (yoksa günün süren bütün yarışları)
    const ids = kind === "fs" ? (lastS && lastS.day === today ? [lastS.id] : []) : runS ? [runS.id] : live.starts.filter((x) => x.day === today && !x.fin && !x.void && Date.parse(x.at) <= Date.now()).map((x) => x.id);
    if (!ids.length) return toast(kind === "fs" ? "Start verilmiş yarış yok." : "Devam eden yarış yok.");
    return ask({
      title: kind === "fs" ? "Genel geri çağırma?" : "Abandone (N)?",
      text: "Yarış sayılmaz; aynı numarayla programın başına döner.",
      yes: "Çek",
      run: () => {
        const t0 = readTimer();
        if (t0.mode === "start" && ids.includes(rf.ridOf(t0))) writeTimer({ dur: t0.dur, end: null, left: null, zero: t0.end });
        const backs = ids.map(back).filter(Boolean).map((b) => (kind === "fs" ? { ...b, prep: "" } : b));
        rf.voidNow(ids, kind === "fs" ? "Genel geri çağırma" : "Abandone");
        push();
        return changePlan({ order: [...backs, ...order] });
      },
    });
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
    onStatus?.({ fin: Object.fromEntries(fin.map((s, i) => [s, i + 1])), pen: ent?.pen || {} });
  }, [ent, onStatus]);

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

  const no = nextRaceNo(live.starts, today, rdays, grp || "");
  const sec = cdMine ? (t.left != null ? t.left : tr.rem) : runS ? (upHere(runS.id) ? -tr.rem : (now - Date.parse(runS.at)) / 1000) : t.dur || 300;
  const wl = runS ? winLeft(runS, now) : null;
  const state = apOn ? "tehir" : cdMine ? "geri sayım" : runS ? (wl != null ? `finiş penceresi ${mmss(wl)}` : "yarışta") : "hazırlık";
  const busyOther = counting && !cdMine;
  return (
    <>
      <div className="yk" aria-label="Start ve bayraklar">
        <div className="yk-clk">
          <b className={`num${cdMine ? " yk-cd" : ""}`}>{(cdMine ? "−" : "") + mmss(sec)}</b>
          <span>
            {runS ? raceName(runS) : `${no}. yarış`}
            <br />
            {state}
          </span>
          {cdMine ? (
            <button type="button" className="btn btn-secondary yk-go" onClick={cancel} data-press>
              İptal
            </button>
          ) : (
            <button type="button" className="btn btn-primary yk-go" onClick={start} disabled={busyOther} data-press>
              Başlat
            </button>
          )}
        </div>
        <div className="yk-fl">
          <button type="button" aria-pressed={apOn} onClick={flagAP} data-press>
            AP
          </button>
          <button type="button" onClick={() => flagShow("X", "X · ferdi geri çağırma")} data-press>
            X
          </button>
          <button type="button" onClick={() => flagVoid("fs")} data-press>
            Genel
          </button>
          <button type="button" onClick={() => flagVoid("void")} data-press>
            N
          </button>
          <button type="button" className="yk-prep" onClick={() => setPrepOpen(true)} aria-label={`Hazırlık: ${prepName(row.prep) || "seç"}`} data-press>
            {row.prep ? <span dangerouslySetInnerHTML={{ __html: flagSvg(row.prep) || "" }} /> : "Bayrak"}
          </button>
        </div>
        <div className="yk-ac">
          <Link href={`/bilgi/yonet?yaris=${raceId}`} className="yk-talk" data-press>
            Konuş
          </Link>
          <button type="button" onClick={() => (penS ? setPenOpen(true) : toast("Henüz start yok."))} data-press>
            Ceza
          </button>
          <button type="button" onClick={() => (curS ? setVoice(true) : toast("Henüz start yok."))} data-press>
            Dönüş
          </button>
          <button type="button" onClick={endRace} data-press>
            Bitiş
          </button>
        </div>
      </div>
      <Sheet open={prepOpen} onClose={() => setPrepOpen(false)} title="Hazırlık bayrağı">
        <div className="yk-prepl">
          {PREP_PICK.map((p) => (
            <button key={p} type="button" aria-pressed={row.prep === p} onClick={() => putPrep(p)} data-press>
              <span dangerouslySetInnerHTML={{ __html: flagSvg(p) || "" }} />
              {prepName(p)}
            </button>
          ))}
        </div>
      </Sheet>
      <VoidSheet ask={rf.ask} onChoose={(r) => (rf.choose(r), push())} />
      <PenSheet open={penOpen} onClose={() => setPenOpen(false)} title={penS ? `Ceza · ${[grp, raceName(penS)].filter(Boolean).join(" · ")}` : "Ceza"} entries={entries} members={members} pen={penOf} onSet={setPen} />
      <RoundsScreen open={voice} onClose={() => setVoice(false)} orgId={orgId} raceId={raceId} startId={curS?.id || ""} />
    </>
  );
}

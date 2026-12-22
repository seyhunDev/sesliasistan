"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PdfViewer } from "@/components/ui/PdfViewer";
import { syncClock } from "@/lib/serverClock";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { bilgiOrg } from "@/lib/kinds";
import { Button } from "@/components/ui/Button";
import { BackLink } from "@/components/ui/BackLink";
import { useToast } from "@/components/ui/ToastProvider";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { Sheet } from "@/components/ui/Sheet";
import { LIVE_MS, PEN, SEEN_WAIT, SHOW, SHOW_DEF, buildCourse, deliveryOf, KAPAN_UYARI, kanalLeft, kanalStale, membersOf } from "@/lib/bilgi";
import { Switch } from "@/features/settings/ui";
import { MsgList } from "./BilgiMesaj";
import { closeKanal, kanalUntil, arsivKanal, deleteKanal, ensureKanal, loadLog, loadPusula, markLog, reopenKanal, saveBilgi, sendKalip, sendMsg, sendSes, sendSesPart, finishSes, cancelSes, syncLink, useBilgi, useKaliplar, useKanallar, useTekneler, setCeza, sendNot, logEv, sesYazi, yaziHata, loadGunKaydi } from "./bilgiStore";
import { DayStart, KalipKayit, KalipRow, KalipSheets, kalipEntry, ToolsSheet, VideoTags, VideoTile, dayKey, dayLabel, kanalDay, useRepeat } from "./YonetParts";
import { saveYonetVideo } from "./yonetVideo";
import { setShooting } from "@/features/raceMedia/shooting";
import { TekneMap } from "./TekneMap";
import { usePtt } from "./usePtt";
import { Wave } from "./Wave";
import { IzPanel, KanalList, useIz } from "./BilgiIz";
import { AntrenmanSheets } from "./BilgiAntrenman";
import { useCanliRace } from "@/features/liveScreen/sonuclar";
import { addResults, importToast } from "@/features/athletes/resultsImport";
import { loadRace } from "@/features/athletes/races";
import { loadAthletes } from "@/features/athletes/data";
import { hasCamera } from "@/lib/nativeIos";
import "./bilgi.css";
import { t as tr } from "@/lib/i18n";
import { ParkurEdit } from "./YonetParkur";
import { useGelenPlay } from "./useGelenPlay";
import { Ic, clock } from "./yonetOrtak";
import { sailName, talkSt, LastSent, RecBar, sailNo, Kareler, AthSheet, SporcuSheet } from "./YonetKareler";
import { rowSt, allSt, Tekneler, SentList, CompassList, sessionsOf } from "./YonetListeler";
import { KanalInfo, YarisSheets, YonetHava } from "./YonetPencereler";
import { noSub, LiveChip, PanelClock } from "./YonetSaat";
export { sessionsOf } from "./YonetListeler";




export function BilgiAdmin() {
  const { profile } = useAuth();
  // Bugünün antrenmanından gelindi (Seyhun 2026-11-17 "antrenmanı oradan yöneteceğim"): ?ant=plan id, ?ad=antrenmanın adı.
  // Kanal adı antrenmanın adıyla hazır gelir; soldaki Antrenman düğmesi Yoklama, Günlük ve "Antrenman olarak kaydet" penceresini açar (BilgiAntrenman.jsx)
  const q = useSearchParams();
  const ant = (q.get("ant") || "").replace(/[^\w-]/g, "").slice(0, 60);
  const antAd = (q.get("ad") || "").trim().slice(0, 30);
  const toast = useToast();
  // Ana hesap kulübün alanını, antrenör kendi alanını (orgs/k-{uid}, Seyhun 2026-11-24) yönetir. Antrenörde kulübün yarışı ve
  // antrenman kaydı (yoklama, günlük) yok: onlar kulübün verisi.
  const org = bilgiOrg(profile);
  const club = profile?.role === "owner";
  const b = useBilgi(org);
  const [text, setText] = useState("");
  const [label, setLabel] = useState(null);
  const [state, setState] = useState(null);
  const [log, setLog] = useState(null);
  const [pus, setPus] = useState(null);
  const boats = useTekneler(org);
  const [now, setNow] = useState(() => Date.now());
  const [toSel, setToSel] = useState([]);
  const [last, setLast] = useState(null);
  const marked = useRef("");
  const [sheet, setSheet] = useState("");
  const [typing, setTyping] = useState(false);
  const mapApi = useRef(null);
  // Parkur adımı (pencere kapanıp haritada yerleştirince aynı adıma dönülür) ve haritada yerleştirme (nişan haritanın ortasında)
  const [pkStep, setPkStep] = useState(null);
  const [pick, setPick] = useState(null);
  const startPick = (label, pt, save) => {
    setPick({ label, save });
    setSheet("");
    if (pt) mapApi.current?.go(pt);
  };
  const endPick = () => (setPick(null), setSheet("parkur"));
  const ask = useConfirm();
  // Canlı'nın Sonuçlar, Gruplar, Program'ı (Seyhun 2026-11-19 örnek onaylandı): o günün yarışı; pencere açıkken 20 sn, kapalıyken 2 dk'da bir
  // Yarış araçları (Sonuçlar, Gruplar, Program) yalnız Seyhun'da; diğer antrenörlerin Yönet'i yalnız antrenman (Seyhun 2026-12-07)
  // Antrenmanı yönet yarıştan ayrı (Seyhun 2026-12-07 "antrenman yönette yarışlarla bağlantı kalmasın, ayrı bir uygulama"): yarış
  // seçilmez, yarış araçları yok; yarış Yarış Yönet'te (/yaris). Kapalı kanca: yaris.data hep boş.
  const yaris = useCanliRace(false, 120e3, "");
  const [resMsg, setResMsg] = useState("");
  const addRes = (file) => {
    setResMsg(tr("Okunuyor…"));
    (async () => {
      const race = await loadRace(org, yaris.id);
      if (!race) return setResMsg(tr("Yarış bulunamadı"));
      const { athletes } = await loadAthletes();
      const { got } = await addResults({ orgId: org, race, athletes: athletes || [], file });
      setResMsg(importToast(got) || tr("Sonuçlar eklendi"));
      yaris.reload();
    })().catch((e) => setResMsg(e?.message ? tr("Okunamadı: {n}", { n: e.message }) : tr("Okunamadı. İnterneti kontrol et.")));
  };
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const reload = () => org && loadLog(org).then(setLog, () => {});
  useEffect(() => {
    if (!org) return;
    loadLog(org).then(setLog, () => {});
    loadPusula(org).then(setPus, () => {});
  }, [org]);

  // Yönet açılınca linkin kopyası ana belgeden tazelenir (kopya eksik/eskiyse sporcu linki "Kanal açık değil" der)
  const linkKey = b?.link || "";
  useEffect(() => {
    if (org && linkKey) syncLink(org).catch(() => {});
  }, [org, linkKey]);

  const kanal = b?.kanal || null;
  // Kendiliğinden kapanma (Seyhun 2026-11-28): süre dolunca kanal kapanır; 5 dk kala uzat/vazgeç, son 1 dk ortada geri sayım (✕ gizler)
  const kLeft = kanalLeft(kanal, now);
  const [kHide, setKHide] = useState({ u: 0, w: false, c: false });
  const kh = kHide.u === kanal?.until ? kHide : { u: kanal?.until, w: false, c: false };
  const kShut = useRef("");
  // Gün değişince açık kanal kendiliğinden biter (Seyhun 2026-12-14): dünden açık kalan, "Kapalı" seçilmiş olsa da kapanır
  const kOld = kanalStale(kanal, now);
  useEffect(() => {
    if (!kOld && (kLeft == null || kLeft > 0)) return;
    if (!kanal?.id || kShut.current === `${kanal.id}:${kanal.until}`) return;
    kShut.current = `${kanal.id}:${kanal.until}`;
    closeKanal(org, kanal.id).catch(() => {});
  }, [kLeft, kOld, kanal?.id, kanal?.until, org]);
  const kUzat = () => kanalUntil(org, (kanal.until || Date.now()) + 3600e3).catch(() => {});
  const ch = kanal?.open ? kanal.id : "";
  const ctx = { label: b?.label || "", state: b?.state || "", course: b?.course || "", ch, by: profile?.name || "" };
  // Kanallar (Seyhun 2026-11-17): liste, tekrar aç, sil (Geri al'lı, verisiyle), izi geri oynat
  const kanallar = useKanallar(org);
  const [hidden, setHidden] = useState([]);
  const [izK, setIzK] = useState(null);
  // Sunucu saati farkı (lib/serverClock): açılışta ve öne gelince ölçülür (anlık sesler yalnız gönderildiği an çalar)
  useEffect(() => {
    syncClock();
    const v = () => document.visibilityState === "visible" && syncClock();
    document.addEventListener("visibilitychange", v);
    return () => document.removeEventListener("visibilitychange", v);
  }, []);
  // Gün kaydı (Seyhun 2026-11-26): Günler › ⋯ › Gün kaydı; belge PDF olarak açılır, Paylaş ile kaydedilir/gönderilir
  const [gunK, setGunK] = useState(null);
  const gunId = gunK?.id || "";
  const loadGun = useCallback(async () => {
    const [{ gunRows }, { buildGunKaydiPdf }, { loadFonts }] = await Promise.all([
      import("@/lib/gunKaydi"),
      import("./gunKaydiPdf"),
      import("@/features/athletes/raceDocs"),
    ]);
    const [d, fonts] = await Promise.all([loadGunKaydi(org, gunId), loadFonts()]);
    return buildGunKaydiPdf(gunRows(d), fonts);
  }, [org, gunId]);
  const [kbusy, setKbusy] = useState(false);
  const [antK, setAntK] = useState(null); // kapanınca kaydetme özeti için kapanan kanal
  const [antUsed, setAntUsed] = useState(false);
  // Asistan "antrenmanı kaydet" (isler/antrenmanSes.js): ?kaydet=1 açık kanalı, yoksa son kanalı kaydetme penceresinde açar
  const [bitirQ, setBitirQ] = useState(() => q.get("bitir") === "1");
  const [kaydetQ, setKaydetQ] = useState(() => q.get("kaydet") === "1" && profile?.role === "owner");
  if (kaydetQ && kanallar && b !== undefined) {
    setKaydetQ(false);
    const k = kanal?.open ? kanal : kanallar[0];
    if (k) {
      setAntK(k);
      setSheet("kaydet");
    }
  }
  const iz = useIz(org, izK?.id || "", !!izK && !(kanal?.open && kanal.id === izK.id));
  const kaliplar = useKaliplar(org);
  const [mini, setMini] = useState(false);
  const app = useSyncExternalStore(noSub, hasCamera, () => false);
  useEffect(() => {
    if (org && kanal?.open && kanal.id && kanallar && !kanallar.some((x) => x.id === kanal.id)) ensureKanal(org, kanal).catch(() => {});
  }, [org, kanal, kanallar]);
  const kRun = async (fn, err) => {
    setKbusy(true);
    await fn().catch(() => toast(err));
    setKbusy(false);
  };
  const arcK = (k, on = true) =>
    arsivKanal(org, k.id, on).then(
      () => toast(on ? tr('"{n}" arşive atıldı', { n: k.name }) : tr('"{n}" arşivden çıktı', { n: k.name }), on ? { action: { label: tr("Geri al"), onClick: () => arsivKanal(org, k.id, false).catch(() => {}) } } : {}),
      () => toast("Olmadı, tekrar dene."),
    );
  const delK = (k) => {
    let undone = false;
    const wasOpen = !!kanal?.open && kanal.id === k.id;
    setHidden((h) => [...h, k.id]);
    toast(tr('"{n}" silindi', { n: k.name }), {
      action: {
        label: "Geri al",
        onClick: () => {
          undone = true;
          setHidden((h) => h.filter((x) => x !== k.id));
        },
      },
      duration: 6000,
    });
    setTimeout(async () => {
      if (undone) return;
      if (wasOpen) await closeKanal(org, "").catch(() => {});
      await deleteKanal(org, k.id).catch(() => toast("Silinemedi"));
      setHidden((h) => h.filter((x) => x !== k.id));
      reload();
    }, 6500);
  };
  const members = membersOf(boats, ch, now);
  // Kime: seçili sporcular (kanalda açık olanlar); hiçbiri seçili değilse Hepsi
  const sel = members.filter((m) => toSel.includes(m.id));
  const nm = (m) => m.name || m.sail || "Sporcu";
  const to = sel.length ? { dev: sel.map((m) => m.id).join(","), name: sel.length > 2 ? `${sel.length} kişi` : sel.map(nm).join(", ") } : null;
  const talk = useGelenPlay(org, ctx, () => reload());
  // Parça parça (Seyhun 2026-11-25): konuşurken 2,5 sn'de bir gider, sporcu ekranı sırayla çalar
  const ptt = usePtt({
    send: (blob, dur, to) => sendSes(org, blob, dur, ctx, to),
    onSent: (x) => got(x),
    max: 60,
    live: {
      part: (blob, seq, end, id, to, dur) => sendSesPart(org, { id, seq, end, blob, dur, to }),
      finish: (id, dur, to) => finishSes(org, ctx, id, dur, to),
      cancel: (id) => cancelSes(org, id),
    },
  });
  const got = (x) => {
    setLast((o) => ({ ...(o && o.at === x.at ? o : {}), ...x }));
    if (x.ok != null) reload();
    if (x.kind === "ses" && x.ok && x.blob && x.logId && !x.kalip) yaziOf(x);
  };
  // Giden sesin yazısı (Seyhun 2026-11-28): yalnız burada görünür; "Yanlış" ile ses + yazı bildirilir
  const yaziDone = useRef(new Set());
  const yaziOf = (x) => {
    if (yaziDone.current.has(x.logId)) return;
    yaziDone.current.add(x.logId);
    const put = (patch) => setLast((o) => (o && o.logId === x.logId ? { ...o, ...patch } : o));
    put({ yazi: null });
    sesYazi(x.blob, members.map((m) => m.name).filter(Boolean)).then(
      (t) => (put({ yazi: t || "" }), t && markLog(org, x.logId, { yazi: t }).then(reload)),
      () => put({ yazi: "" }),
    );
  };
  const yaziBad = () => {
    const x = last;
    if (!x?.logId || x.hata) return;
    setLast((o) => (o && o.logId === x.logId ? { ...o, hata: true } : o));
    yaziHata(org, { logId: x.logId, yazi: x.yazi, blob: x.blob, dur: x.dur, to: x.to }, ctx).then(
      () => toast("Bildirildi · ses ve yazı kaydedildi"),
      () => (setLast((o) => (o && o.logId === x.logId ? { ...o, hata: false } : o)), toast("Bildirilemedi, tekrar dene.")),
    );
  };
  const sendText = async (t, dest) => {
    const at = clock();
    got({ kind: "msg", text: t, to: dest, at, ok: null });
    const r = await sendMsg(org, t, ctx, dest).catch(() => ({ ok: false }));
    got({ kind: "msg", text: t, to: dest, at, ...r, ok: !!r.ok });
    return r.ok;
  };
  const send = async () => {
    const t = text;
    setText("");
    if (!(await sendText(t, to))) setText((x) => x || t);
  };
  const again = async () => {
    if (!last) return;
    if (last.kind === "ses" && last.blob) {
      const at = clock();
      got({ ...last, at, ok: null, id: "" });
      const r = await sendSes(org, last.blob, last.dur, ctx, last.to).catch(() => ({ ok: false }));
      got({ ...last, at, ...r, ok: !!r.ok });
    } else if (last.text) sendText(last.text, last.to);
  };
  const dl0 = last ? deliveryOf({ id: last.id, at: last.at, to: last.to?.dev || "", ok: last.ok }, boats, ch, now) : null;
  // Sonuç belli olunca (hepsi gördü ya da 15 sn geçti) günlüğe yazılır
  const dl = last?.id ? deliveryOf({ id: last.id, at: last.at, to: last.to?.dev || "", ok: last.ok }, boats, ch, now) : null;
  const done = !!dl && !!last?.logId && (dl.state === "seen" || (now - last.at > SEEN_WAIT && dl.state !== "wait"));
  useEffect(() => {
    if (!done || !dl || marked.current === last.id) return;
    marked.current = last.id;
    markLog(org, last.logId, { st: dl.state, seen: dl.seen, of: dl.of });
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveText = (k, v) => {
    const cur = b?.[k] ?? "";
    if (v != null && v.trim() !== cur) saveBilgi(org, { [k]: v.trim() }).catch(() => toast("Kaydedilemedi"));
  };

  const course = buildCourse(b?.parkur);
  const chBoats = (boats || []).filter((x) => !ch || x.ch === ch);
  // Haritada yalnız açık (son 90 sn'de haber veren) tekneler (Seyhun 2026-11-25): çıkan, uygulamayı kapatan ya da arka plana atanın eski
  // konumu donup kalmaz; listede "Offline" yazar
  const ceza = b?.ceza || {};
  const athTag = (m) => m?.name || m?.sail || "";
  const shot = (tags) => (f) => {
    setShooting(null);
    if (!f) return toast("Video kaydedilemedi. Fotoğraflar iznini kontrol et.");
    setSheet("");
    setVid({ file: f, tags: tags.filter(Boolean) });
  };
  const saveVid = (tags) => {
    const job = vid;
    setVid(null);
    if (!job) return;
    toast("Video galeriye ekleniyor…");
    saveYonetVideo(org, kday || dayKey(now), job.file, tags).then(
      (m) => (logEv(org, { kind: "video", tags: tags || [], dur: Math.round(m?.dur || 0) }, ctx), toast(`Video galeride · ${dayLabel(kday || dayKey(now))}`)),
      (e) => toast(e?.message ? tr("Video galeriye eklenemedi: {n}", { n: e.message }) : tr("Video galeriye eklenemedi. Fotoğraflar'da duruyor.")),
    );
  };
  const liveBoats = chBoats.filter((x) => now - (x.t || 0) < LIVE_MS).map((x) => (ceza[x.id] ? { ...x, pen: PEN[ceza[x.id].k].short, penK: ceza[x.id].k } : x));
  const holdOn = (id) => {
    const h = holdT.current;
    h.fired = false;
    clearTimeout(h.t);
    if (id)
      h.t = setTimeout(() => {
        h.fired = true;
        setSheet(`sp:${id}`);
      }, 550);
  };
  const holdOff = () => clearTimeout(holdT.current.t);
  // Kareye dokun: kayıt başlar (kare kırmızı); bir daha dokun: gider. Kayıt sürerken hangi kareye dokunulursa dokunulsun kayıt biter ve gider.
  const hot = ptt.rec ? { key: ptt.rec.key, st: ptt.rec.cancel ? "cancel" : "rec" } : ptt.arm ? { key: ptt.arm.key, st: "arm" } : null;
  const hotName = !hot || hot.key === "all" ? tr("Hepsi") : nm(members.find((m) => m.id === hot.key) || {});
  const talkTo = (e, m) => {
    if (holdT.current.fired) return void (holdT.current.fired = false);
    if (ptt.rec || ptt.arm) return ptt.flip(e, m ? m.id : "all", null);
    setToSel(m ? [m.id] : []);
    ptt.flip(e, m ? m.id : "all", m ? { dev: m.id, name: nm(m) } : null);
  };
  // Sporcu penceresi (2026-12-22): kutuya dokununca açılır; konuşma sürerken dokunuş kaydı bitirir (eskisi gibi)
  const [athId, setAthId] = useState("");
  const tapAth = (e, m) => {
    if (holdT.current.fired) return void (holdT.current.fired = false);
    if (!m || ptt.rec || ptt.arm) return talkTo(e, m);
    setToSel([m.id]);
    setAthId(m.id);
  };
  // Gönderilen ceza/sarı bayrak: panelde 5 sn "Geri al" şeridi (üstteki kesik bildirim yerine)
  const [penDone, setPenDone] = useState(null); // { id, v, prev, name, at }
  const undoPen = () => {
    const d = penDone;
    setPenDone(null);
    if (!d) return;
    const bt = chBoats.find((x) => x.id === d.id);
    setCeza(org, d.id, d.prev || null).then(
      () => logEv(org, d.prev ? { kind: "ceza", k: d.prev, to: sailName(bt), dev: d.id, back: true } : { kind: "ceza-off", k: d.v, to: sailName(bt), dev: d.id }, ctx),
      () => toast("Kaldırılamadı, tekrar dene."),
    );
  };
  // Cezayı tek dokunuşla kaldır (Seyhun 2026-11-25 "2-3 adımda kaldırabiliyorum"): panel düğmesi ya da haritadaki rozet; 5 sn Geri al
  const unPen = (id, auto = false) => {
    const c = ceza[id];
    if (!c) return;
    const bt = chBoats.find((x) => x.id === id);
    const ev = { k: c.k, to: sailName(bt), dev: id };
    setCeza(org, id, null).then(
      () => (
        logEv(org, { kind: "ceza-off", ...ev, ...(auto ? { auto: true } : {}) }, ctx),
        // 5 sn sonra kendiliğinden kalkış sessiz (Seyhun 2026-12-22 "yukarıda geri al çıkıyor, yazı kesik")
        !auto &&
        toast(tr("{n} · {m} kaldırıldı", { n: athTag(bt) || tr("Sporcu"), m: PEN[c.k].name }), {
          action: { label: "Geri al", onClick: () => setCeza(org, id, c.k, true).then(() => logEv(org, { kind: "ceza", ...ev, back: true }, ctx), () => {}) },
        })
      ),
      () => toast("Kaldırılamadı, tekrar dene."),
    );
  };
  // Ceza (Seyhun 2026-11-26): 5 sn sonra ceza kendiliğinden kalkar. Haritadaki büyük ceza karesi kaldırıldı (Seyhun 2026-12-05
  // "kime ceza verildiğini kırmızı yapıyoruz, ekstra büyük kareye gerek yok"); sporcu karesi/teknesi kırmızı kalır (Geri al ile geri gelir ve artık kendiliğinden kalkmaz).
  // Sporcu ekranı 10 sn'lik tam ekranını yine de bitirir.
  const penGone = useRef(new Set());
  useEffect(() => {
    for (const [id, c] of Object.entries(ceza)) {
      const key = `${id}:${c?.at}`;
      if (!PEN[c?.k] || c.keep || now - c.at < 5e3 || penGone.current.has(key)) continue;
      penGone.current.add(key);
      unPen(id, true);
    }
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  // Hazır kalıplar kapalı durur (Seyhun 2026-11-26 "el dokunabiliyor, bir anda gidilebiliyor"): "Kalıplar" ile açılır,
  // birini gönderince ya da 10 sn dokunulmazsa kapanır (tekrar sürüyorsa açık kalır)
  const [kOpen, setKOpen] = useState(0);
  // Alt panel sayfası: "" | "ceza" | "kalip" (Seyhun 2026-11-26 "o an zaten sadece ceza vereceğiz")
  const [pg, setPg] = useState("");
  const openPg = (p) => (setMini(false), setTyping(false), setKOpen(0), setPg(p));

  const repeat = useRepeat(org, kaliplar, ctx, got);
  const kShow = !!repeat.rep;
  const sendK = async (k) => {
    const at = clock();
    got({ ...kalipEntry(k), to, at, ok: null });
    const r = await sendKalip(org, kaliplar, k, ctx, to).catch(() => ({ ok: false }));
    got({ ...kalipEntry(k), to, at, ...r, ok: !!r.ok });
  };
  // "Kalıp yap": bas-konuşla giden son ses 30 sn boyunca kalıp olarak saklanabilir
  const canKalip = last?.kind === "ses" && !!last.blob && !last.kalip && last.ok === true && now - last.at < 30e3;
  const kday = kanal?.open ? kanalDay((kanallar || []).find((x) => x.id === kanal.id) || kanal) : "";
  const pnl = useRef(null);
  // Yönet videosu (Seyhun 2026-11-25): çekilince etiket penceresi; seçili sporcular hazır etiket; kaydedince o günün galerisine yüklenir
  const [vid, setVid] = useState(null); // { file, tags }
  // Video etiketinde sporcular: bugün kanala katılanlar + kulübün etkin sporcuları (video ekranı açılınca bir kez yüklenir)
  const [clubAth, setClubAth] = useState(null);
  useEffect(() => {
    if (!vid || clubAth) return;
    loadAthletes().then(
      ({ athletes }) => setClubAth((athletes || []).filter((a) => a.status === "active" && a.studentName).map((a) => a.studentName.trim())),
      () => setClubAth([]),
    );
  }, [vid, clubAth]);
  const vidPeople = [...new Set([...chBoats.map(athTag), ...(clubAth || []).sort((a, b) => a.localeCompare(b, "tr"))].filter(Boolean))];
  // Sporcu adına basılı tutunca (550 ms) o sporcunun penceresi (ceza); kısa dokunuş yalnız seçer
  const holdT = useRef({ t: 0, fired: false });
  useEffect(() => {
    const el = pnl.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => el.closest(".bzy-app")?.style.setProperty("--pnl", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const swipe = useRef(0);
  if (!org) return <main className="p-6 text-mut">{tr("Bu sayfa ana hesapta ve antrenörde açılır.")}</main>;

  // Harita düzeni (Seyhun 2026-11-22 örnekler "Yönet harita düzeni" + "Yönet alt panel" onaylandı "Yap"): harita bütün ekran. Kanal kapalıyken
  // yalnız Kanal aç kartı. Açıkken üstte yalnız geri; solda araçlar (en altta onaylı Kapat), sağda yakınlaştır/uzaklaştır/sığdır/video;
  // altta süre paneli (küçük kanal adı → Link, Ekranı aç, Eski kanallar; süre; boydan boya Başlat), üstünde sağda ayrı konuşma (örnek "Yönet alt kısım 2").
  const open = !!kanal?.open;
  const antOnTop = club && (!!ant || !yaris.data);
  const tools = [
    ...(yaris.data
      ? [
          ["sonuc", tr("Sonuçlar")],
          ["grup", tr("Gruplar")],
          ["prog", tr("Program")],
        ]
      : []),
    ...(antOnTop ? [["ant", tr("Antrenman")]] : []),
    ["parkur", tr("Parkur")],
    ["ekran", tr("Ekran")],
    ["hava", tr("Hava")],
    ["mesaj", tr("Mesajlar")],
    ["rota", tr("Rotalar")],
    ["kayit", tr("Kayıtlar")],
  ];
  const closeAsk = () => {
    let err = false;
    return ask({
      title: tr("Gün bitsin mi?"),
      text: tr("Sporcuların ekranı durur. Rotalar ve kayıtlar saklanır."),
      yes: tr("Günü bitir"),
      run: () => closeKanal(org, kanal.id).catch((e) => ((err = true), Promise.reject(e))),
    }).then((ok) => {
      if (err) return toast("Kapatılamadı");
      // Antrenmanda kapanınca "Antrenman olarak kaydet?" (Seyhun 2026-11-23); yarış gününde sorulmaz
      if (ok && antOn) setAntK(kanal), setSheet("kaydet");
    });
  };
  // Günü bitir (Seyhun 2026-11-28 "çok fazla aksiyon istiyor"): üst çubukta sabit "Bitir". Antrenmanda tek pencere: özet + "Bitir ve kaydet"
  // (2 dokunuş; eskiden ⋯ › Günü bitir › onay › Kaydet = 4). Yarış gününde Bitir + onay.
  const endDay = () => {
    if (!antOn) return closeAsk();
    setAntUsed(true);
    setSheet("bitir");
  };
  // Ana sayfadan Bitir (?bitir=1, Seyhun 2026-12-22): açık gün varsa Bitir penceresi bir kez açılır
  if (bitirQ && b !== undefined) {
    setBitirQ(false);
    if (kanal?.open) queueMicrotask(endDay);
  }
  const endOnly = () =>
    closeKanal(org, kanal.id).then(
      () => true,
      () => (toast("Kapatılamadı"), false),
    );
  const tst = talkSt(ptt, last, dl0, now, to);
  // Antrenman (BilgiAntrenman.jsx): yarış günü değilse ya da antrenmandan gelindiyse; kanal kaydı listeden (starts, end, plan)
  const antOn = club && (!!ant || !yaris.data);
  // Sporcular (kulüp listesi) yalnız Antrenman penceresi ilk açılınca okunur; sonra iç pencereler (Yoklama, Günlük) için açık kalır
  if (!antUsed && (sheet === "ant" || sheet === "kaydet" || sheet === "bitir")) setAntUsed(true);
  const antBase = sheet === "kaydet" && antK ? antK : kanal;
  const antDoc = antBase?.id ? { ...antBase, ...(kanallar?.find((x) => x.id === antBase.id) || {}) } : null;
  const pickTool = (k) => {
    if (k === "rota") return setSheet(""), setIzK(kanal);
    setSheet(k);
  };
  const names = [...new Set([antAd, yaris.data?.race?.name?.slice(0, 30), "Antrenman"].filter(Boolean))];
  return (
    <main className="bzy-app dz dzp" aria-label={tr("Bilgi ekranı yönetimi")} data-open={open && !izK ? "1" : undefined} data-mini={mini ? "1" : undefined}>
      <TekneMap boats={izK ? iz.boats : liveBoats} tracks={izK ? iz.tracks : null} course={course.has ? course : null} talk={izK ? "" : talk?.dev || ""} full api={mapApi} onPen={izK ? null : unPen} me={!izK} pick={!!pick} />
      {izK && <IzPanel k={izK} iz={iz} onClose={() => setIzK(null)} />}
      {!izK && talk && !liveBoats.some((x) => x.id === talk.dev && Number.isFinite(x.lat)) && (
        <div className="bzy-talk" role="status">
          {talk.who}
          <Wave />
        </div>
      )}
      {/* Ekran belgesi gelmeden Günü başlat gösterilmez (gün açıkken bir an görünüp kaybolmasın, Seyhun 2026-11-26) */}
      {!izK && !open && b !== undefined && (
        <>
          <BackLink href="/" className="btn btn-round bzy-fab bzy-back" aria-label={tr("Geri")} data-press>
            <Ic n="back" />
          </BackLink>
          <div className="bzy-veil" />
          <DayStart key={kanal?.id || "yok"} org={org} kanal={kanal} kanallar={kanallar} names={names} onList={() => setSheet("kanallar")} onIz={(k) => setIzK(k)} hidden={hidden} onDel={delK} onArc={arcK} onLog={setGunK} />
        </>
      )}
      {!izK && open && (
        <>
          <div className="bzy-tb">
            <BackLink href="/" className="btn btn-round bzy-fab" aria-label={tr("Geri")} data-press>
              <Ic n="back" />
            </BackLink>
            <button type="button" className="bzy-dayb" onClick={() => setSheet("kanal")} data-press>
              <i className="bzy-dot" aria-hidden="true" />
              <b>{kanal.name}</b>
              <span className="num">
                {kday === dayKey(now) ? "" : `${dayLabel(kday)} · `}
                {tr("{n} kişi", { n: members.length })}
              </span>
            </button>
            <button type="button" className="btn btn-round bzy-fab" aria-label={tr("Araçlar")} onClick={() => setSheet("araclar")} data-press>
              <Ic n="more" />
            </button>
          </div>
          {/* Haritada tek satır durum (Yönet ikinci tur, Seyhun 2026-12-07): kaç tekne bağlı · rüzgâr */}
          <LiveChip on={members.length} of={chBoats.length} />
          <div className="bzy-rr">
            <button type="button" className="btn btn-round bzy-fab" aria-label={mini ? "Haritayı küçült" : "Haritayı büyüt"} onClick={() => (setMini((x) => !x), setPg(""))} data-press>
              {mini ? "⤡" : "⤢"}
            </button>
            <button type="button" className="btn btn-round bzy-fab" aria-label={tr("Tekneleri sığdır")} onClick={() => mapApi.current?.fit()} data-press>
              <Ic n="fit" />
            </button>
          </div>
          <div className="bzy-bot" ref={pnl}>
            {(dl0?.state === "fail" || dl0?.state === "part") && <LastSent last={last} boats={boats} ch={ch} now={now} onAgain={again} onDrop={() => (last?.logId && dl0 && markLog(org, last.logId, { st: dl0.state, seen: dl0.seen, of: dl0.of, drop: true }), setLast(null))} />}
            <section className="bzy-pnl" aria-label={tr("Konuşma ve süre")}>
              <button
                type="button"
                className="bzy-grab"
                aria-label={mini ? tr("Paneli büyüt") : tr("Haritayı büyüt")}
                aria-expanded={!mini}
                onPointerDown={(e) => (swipe.current = e.clientY)}
                onPointerUp={(e) => {
                  const dy = e.clientY - swipe.current;
                  setMini((m) => (Math.abs(dy) < 12 ? !m : dy > 0));
                }}
              />
              {/* Yönet C (Seyhun 2026-12-06 örnek Mgx1pHNZu2TNXBbhh1rDP8): üstte ince süre, altında Konuş · Ceza · Kalıp sekmeleri (+ Yaz, Video) */}
              {!mini && penDone && now - penDone.at < 5e3 && (
                <div className="bzk-undo" data-k={penDone.v || "off"} role="status">
                  <i />
                  <span>{penDone.v ? tr("{n} · {m} verildi", { n: penDone.name, m: PEN[penDone.v].name }) : tr("{n} · ceza kaldırıldı", { n: penDone.name })}</span>
                  <button type="button" onClick={undoPen} data-press>
                    {tr("Geri al")}
                  </button>
                </div>
              )}
              {!mini && <PanelClock org={org} />}
              {!mini && (ptt.rec || ptt.arm) && <RecBar ptt={ptt} name={hotName} now={now} />}
              {!mini && !(ptt.rec || ptt.arm) && (
                <div className="bzy-tabs">
                  <div className="bzy-seg3" role="tablist" aria-label={tr("Panel")}>
                    {[
                      ["", tr("Konuş")],
                      ["kalip", tr("Kalıp")],
                    ].map(([k, l]) => (
                      <button key={k || "konus"} type="button" role="tab" aria-selected={pg === k} data-k={k || undefined} disabled={k === "ceza" && !members.length} onClick={() => (k ? openPg(k) : setPg(""))} data-press>
                        {l}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="bzy-tbi" aria-pressed={typing} onClick={() => (setPg(""), setTyping((x) => !x))} aria-label={tr("Yazarak mesaj")} data-press>
                    <Ic n="kb" />
                  </button>
                  <VideoTile app={app} onDone={shot(sel.map(athTag))} />
                </div>
              )}
              {!pg && !mini && last?.kind === "ses" && last.yazi !== undefined && now - (last.at || 0) < 120e3 && (
                <div className="bzy-yazi" aria-live="polite">
                  {last.yazi === null ? <span className="bzy-yw">{tr("Yazıya çevriliyor…")}</span> : last.yazi ? <q>{last.yazi}</q> : <span className="bzy-yw">{tr("Yazıya çevrilemedi")}</span>}
                  {last.yazi !== null && (
                    <button type="button" className="bzy-ybad" disabled={!!last.hata} onClick={yaziBad} data-press>
                      {last.hata ? tr("Bildirildi") : tr("Yanlış")}
                    </button>
                  )}
                </div>
              )}
              {!pg && !(ptt.rec || ptt.arm) && <div className="bzy-kl">
                {tst ? (
                  <span className="bzy-tst" data-k={tst[0] || undefined} aria-live="polite">
                    {tst[1]}
                  </span>
                ) : (
                  <span className="bzy-tst" />
                )}
                {canKalip && (
                  <button type="button" className="bzy-kyap" onClick={() => setSheet("kyap")} data-press>
                    {tr("Kalıp yap")}
                  </button>
                )}
              </div>}
              {!mini && !pg && typing && (
                <form
                  className="bzy-typ"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!text.trim()) return;
                    setTyping(false);
                    await send();
                  }}
                >
                  <input
                    className="bzy-in"
                    autoFocus
                    value={text}
                    maxLength={200}
                    onChange={(e) => setText(e.target.value)}
                    onBlur={() => !text.trim() && setTimeout(() => setTyping(false), 150)}
                    placeholder={tr("Mesaj · {n}", { n: to?.name || tr("Hepsi") })}
                    aria-label={tr("Mesaj")}
                    enterKeyHint="send"
                  />
                  <button type="submit" className="btn btn-primary btn-round bzy-snd" disabled={!text.trim()} aria-label={tr("Gönder")} data-press>
                    <Ic n="send" />
                  </button>
                </form>
              )}
              {/* Yeni düzen (Seyhun 2026-11-28 örnek 2 "Yap"): büyük Süre, Hepsi, sayıya göre sporcu kareleri; küçültünce tek sıra */}
              {mini ? (
                <div className="bzk-mini">
                  <PanelClock org={org} mini />
                  <div className="bzk-strip">
                    <button type="button" className="bzk-k bzk-all" data-hot={hot?.key === "all" ? hot.st : undefined} onClick={(e) => talkTo(e, null)} data-press>
                      <b>{tr("Hepsi")}</b>
                    </button>
                    {members.map((m) => (
                      <button key={m.id} type="button" className="bzk-k" data-hot={hot?.key === m.id ? hot.st : undefined} onClick={(e) => talkTo(e, m)} data-press>
                        <b className="num">{sailNo(m)}</b>
                        <small>{m.name || m.sail || tr("Sporcu")}</small>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                !pg && <Kareler list={[...members, ...chBoats.filter((x) => !members.some((m) => m.id === x.id))]} now={now} ceza={ceza} hot={hot} stOf={(m) => rowSt(last, m, now)} hold={{ on: holdOn, off: holdOff }} onTap={tapAth} fixed pick={athId} all={{ st: allSt(dl0, last) && !last?.to ? allSt(dl0, last) : null }} />
              )}
              {pg === "kalip" && !mini && (
                <KalipRow page list={kaliplar} rep={repeat.rep} now={now} onSend={(k) => (setPg(""), sendK(k))} onHold={(k) => setSheet(`ktek:${k.id}`)} onStop={repeat.stop} onAll={() => setSheet("kkayit")} />
              )}
              {!mini && !pg && kShow && (
                <KalipRow list={kaliplar} rep={repeat.rep} now={now} onSend={(k) => (setKOpen(0), sendK(k))} onHold={(k) => setSheet(`ktek:${k.id}`)} onStop={repeat.stop} onAll={() => (setKOpen(0), setSheet("kaliplar"))} onClose={() => setKOpen(0)} />
              )}
            </section>
          </div>
        </>
      )}
      {open && kLeft != null && kLeft > 0 && kLeft <= KAPAN_UYARI && !(kLeft > 60e3 ? kh.w : kh.c) && (
        <div className="bzy-kapan" role="alert" data-son={kLeft <= 60e3 ? "1" : undefined}>
          {kLeft > 60e3 ? (
            <>
              <b>Gün {Math.ceil(kLeft / 60e3)} dk sonra kapanacak</b>
              <div className="bzy-kapb">
                <button type="button" className="on" onClick={kUzat} data-press>
                  1 saat uzat
                </button>
                <button type="button" onClick={() => setKHide({ ...kh, w: true })} data-press>
                  {tr("Vazgeç")}
                </button>
              </div>
            </>
          ) : (
            <>
              <button type="button" className="bzy-kapx" aria-label={tr("Gizle")} onClick={() => setKHide({ ...kh, c: true })} data-press>
                ✕
              </button>
              <small>{tr("Gün kapanıyor")}</small>
              <b className="num">{Math.ceil(kLeft / 1000)}</b>
              <button type="button" className="bzy-kapu" onClick={kUzat} data-press>
                1 saat uzat
              </button>
            </>
          )}
        </div>
      )}
      <ToolsSheet
        open={sheet === "araclar"}
        onClose={() => setSheet("")}
        tools={tools}
        Ic={Ic}
        onPick={pickTool}
        onEnd={() => (setSheet(""), endDay())}
      />
      <KalipSheets org={org} list={kaliplar} view={sheet} onView={setSheet} src={canKalip || sheet === "kyap" ? last : null} to={to} members={members.length} onSend={sendK} repeat={repeat} onSaved={() => setLast((o) => (o ? { ...o, kalip: "saved" } : o))} />
      {antUsed && club && <AntrenmanSheets org={org} view={sheet} onView={setSheet} k={antDoc} boats={boats} ant={ant} onEnd={endOnly} />}
      <AthSheet key={athId || "yok"} org={org} m={athId ? chBoats.find((x) => x.id === athId) || members.find((x) => x.id === athId) || null : null} cur={ceza[athId]} ctx={ctx} ptt={ptt} now={now} onClose={() => setAthId("")} onSent={setPenDone} />
      <SporcuSheet org={org} id={sheet.startsWith("sp:") ? sheet.slice(3) : ""} boat={chBoats.find((x) => `sp:${x.id}` === sheet)} cur={ceza[sheet.slice(3)]} ctx={ctx} onClose={() => setSheet("")} onVideo={(bt) => shot([athTag(bt)])} onNot={(i) => setSheet(`not:${i}`)} />
      {/* Görünür giriş (Seyhun 2026-11-25 "ceza çalışmıyor"): basılı tutmayı bilmeyen için; tek sporcu seçiliyse doğrudan onun penceresi */}
      <Sheet open={sheet === "ceza"} onClose={() => setSheet("")} title="Ceza · sporcu seç">
        <div className="bzy-cezal">
          {members.map((m) => (
            <button key={m.id} type="button" onClick={() => setSheet(`sp:${m.id}`)} data-press>
              <span>{[m.sail, m.name].filter(Boolean).join(" · ") || tr("Sporcu")}</span>
              {ceza[m.id] ? <em className="bzy-pen" data-k={ceza[m.id].k}>{PEN[ceza[m.id].k].short}</em> : null}
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={sheet.startsWith("not:")} onClose={() => setSheet("")} title={`${tr("Sesli not")} · ${athTag(chBoats.find((x) => `not:${x.id}` === sheet)) || tr("Sporcu")}`}>
        {sheet.startsWith("not:") && (
          <KalipKayit
            org={org}
            max={60}
            save={(blob, dur) => {
              const bt = chBoats.find((x) => `not:${x.id}` === sheet);
              return sendNot(org, bt, blob, dur, kday || dayKey(now)).then((r) => (logEv(org, { kind: "not", dur: Math.round(dur), to: sailName(bt), dev: bt?.id || "" }, ctx), r));
            }}
            onDone={() => (setSheet(""), toast("Not gönderildi"))}
          />
        )}
      </Sheet>
      <VideoTags job={vid} onSave={saveVid} people={vidPeople} />
      <Sheet open={sheet === "kanal"} onClose={() => setSheet("")} title={kanal?.name || "Kanal"}>
        <KanalInfo kanal={kanal} link={b?.link || ""} count={members.length} onList={() => setSheet("kanallar")} />
      </Sheet>
      <Sheet big open={sheet === "kanallar"} onClose={() => setSheet("")} title="Günler">
        <KanalList
          org={org}
          list={kanallar}
          cur={kanal}
          hidden={hidden}
          busy={kbusy}
          onIz={(k) => (setSheet(""), setIzK(k))}
          onOpen={(k) => kRun(() => reopenKanal(org, k, kanal), "Açılamadı")}
          onClose={(k) => kRun(() => closeKanal(org, k.id), "Kapatılamadı")}
          onDel={delK}
          onArc={arcK}
          onLog={(k) => (setSheet(""), setGunK(k))}
        />
      </Sheet>
      {gunK && <PdfViewer title="Gün kaydı" load={loadGun} onClose={() => setGunK(null)} />}
      <YarisSheets yaris={yaris} now={now} sheet={sheet} onClose={() => setSheet("")} onResult={addRes} resMsg={resMsg} />
      <Sheet big open={sheet === "hava"} onClose={() => setSheet("")} title="Hava">
        {sheet === "hava" && <YonetHava />}
      </Sheet>
      <Sheet open={sheet === "parkur"} onClose={() => (setSheet(""), setPkStep(null))} title="Parkur">
        <ParkurEdit
          org={org}
          pk={b?.parkur}
          step={pkStep ?? (b?.parkur?.komite ? 4 : 0)}
          setStep={setPkStep}
          onPick={startPick}
          onDone={() => (setSheet(""), setPkStep(null))}
          extra={
            <input
              className="bzy-in"
              value={state ?? b?.state ?? ""}
              maxLength={80}
              placeholder={tr("Durum")}
              onChange={(e) => setState(e.target.value)}
              onBlur={() => saveText("state", state)}
              aria-label={tr("Parkur durumu")}
            />
          }
        />
      </Sheet>
      {pick && (
        <div className="bzy-pickbar glass" role="dialog" aria-label={`${pick.label}: haritada yerleştir`}>
          <b>{pick.label}</b>
          <span>{tr("Haritayı kaydır, nişanı getir")}</span>
          <div className="bzy-row">
            <Button variant="secondary" onClick={endPick}>
              {tr("Vazgeç")}
            </Button>
            <Button
              onClick={() => {
                const q = mapApi.current?.center();
                if (q) pick.save(q);
                endPick();
              }}
            >
              {tr("Buraya koy")}
            </Button>
          </div>
        </div>
      )}
      <Sheet open={sheet === "ekran"} onClose={() => setSheet("")} title="Ekran">
        <input
          className="bzy-in"
          value={label ?? b?.label ?? ""}
          maxLength={40}
          placeholder={tr("Grup")}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={() => saveText("label", label)}
          aria-label={tr("Start yazısı")}
        />
        <h2 className="bzy-h mt-4">{tr("Start sonrası ekranda")}</h2>
        <div className="bzy-list">
          {SHOW.map(([k, name]) => {
            const v = (b?.show || SHOW_DEF)[k];
            return (
              <div key={k} className="bzy-li items-center justify-between">
                <b>{name}</b>
                <Switch on={v} label={name} onChange={(x) => saveBilgi(org, { show: { [k]: x } }).catch(() => toast("Kaydedilemedi"))} />
              </div>
            );
          })}
        </div>
      </Sheet>
      <Sheet big open={sheet === "mesaj"} onClose={() => setSheet("")} title="Mesajlar">
        <MsgList org={org} b={b} log={log} now={now} onChange={reload} />
      </Sheet>
      <Sheet big open={sheet === "kayit"} onClose={() => setSheet("")} title="Kayıtlar">
        <div className="flex flex-col gap-6">
          <Tekneler boats={boats} ch={ch} now={now} />
          <SentList rows={log} />
          <CompassList rows={pus} />
          {!log?.length && !sessionsOf(pus).length && !chBoats.length && <p className="text-mut">{tr("Kayıt yok")}</p>}
        </div>
      </Sheet>
    </main>
  );
}



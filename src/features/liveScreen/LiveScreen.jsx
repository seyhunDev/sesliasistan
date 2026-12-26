"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { liveUrl, sourcesOf } from "@/lib/raceCams";
import { livePhase } from "@/lib/raceLive";
import { windAhead, screenUrl, ytSrc } from "@/lib/raceRounds";
import { groupMap, groupsOn } from "@/lib/roundScore";
import { BoatLive } from "@/features/tracking/BoatLive";
import { BoatCtl } from "@/features/tracking/BoatCtl";
import { fleetOf } from "@/lib/boatPlay";
import { useDemo } from "./demo";
import { dayProgram } from "./program";
import { useInAppBack } from "./InAppBack";
import "./liveScreen.css";
import "./sahne.css";
import { BG_PHOTO } from "./bgPhoto";
import { scBoards } from "./sonuclar";
import { seeDay, autoOn, autoRecs, useFade, LOAD_MS, FADE_MS, noSub, Sea, boatStart, sceneRoute, courseSvg, useData, BG_DEF, useLocalTimer, useNow, GONE_MS, useStored, PRE_KEY, LoadSkel, trDay, clockState, DemoBar } from "./liveYardim";
import { Races, FullList } from "./liveSonuclar";
import { scPick, viewCams, viewPos, Sahne, ScView } from "./sahneGorunum";
export { PRE_KEY, Sea, endScenes, sceneAt, sceneRoute } from "./liveYardim";


 
 
// Zemin (Seyhun 2026-11-01 "koyuluktan açıklığa, yarış parkuru havası"): üstte açık deniz mavisi, altta koyu lacivert; arkada soluk bir
// parkur (şamandıralar, kesik rota, start hattı) ve dalga dokusu. Yazılar öne çıksın diye hepsi çok soluk.
// Zemin: açıktan koyuya deniz, çok soluk dalga deseni; parkur çizgisi kaldırıldı (Seyhun 2026-11-01 "dandik parkur gibi")
// Video yokken arkada soluk yarış fotoğrafı (Seyhun 2026-11-02 "video yoksa arkada güzel bir yarış fotoğrafı, soluk"); dosya yoksa
// yalnız deniz rengi kalır (CSS arka planı, kırık resim görünmez). Video gelince video, duraklatılınca da o video görünür.
// Seyhun 2026-11-02 seçti (sail-world.com Optimist fotoğrafı; sunucumuza indirilemedi, tarayıcı doğrudan oradan yükler)
// adres bgPhoto.js içinde (yarış detayının iPad arka planı da kullanır, bu büyük dosyayı yüklemeden)
export { BG_PHOTO };


function Backdrop({ data, isCur, entry, today = "", photo = "" }) {
  const scr = isCur ? data.screen || {} : {};
  // canlı yayın ya da drone; ekrandaki yarışın grubuna kamera bağlıysa o kamera (lib/raceCams.js)
  const yt = ytSrc(liveUrl(screenUrl(scr, data.stream), scr, data.stream, data.camBy, entry));
  const autos = autoOn(data, isCur, entry, today) ? autoRecs(data, today) : [];
  const [ai, setAi] = useState(0);
  const auto = autos.length ? autos[ai % autos.length] : null;
  const rec = scr.kind === "rec" ? (data.media || []).find((m) => m.id === scr.mid) : auto;
  const on = !!(yt || rec);
  const st = useFade(on, 900);
  const vref = useRef(null);
  const loop = auto ? autos.length < 2 : !!scr.loop;
  const key = yt ? `y:${yt}` : rec ? `r:${rec.id}:${loop ? 1 : 0}` : "";
  const [layers, setLayers] = useState([]); // {k, yt, rec, loop, s: "load" | "in" | "out"}
  const [seen, setSeen] = useState("");
  if (key !== seen) {
    setSeen(key);
    if (key) {
      const nl = { k: key, yt, rec, loop };
      setLayers((ls) => (ls.some((l) => l.k === key) ? ls : [...ls.filter((l) => l.s !== "load"), { ...nl, s: st && ls.length ? "load" : "in" }]));
    }
  }
  if (!on && !st && layers.length) setLayers([]);
  const ready = (k) => setLayers((ls) => (ls.some((l) => l.k === k && l.s === "load") ? ls.map((l) => (l.k === k ? { ...l, s: "in" } : l.s === "in" ? { ...l, s: "out" } : l)) : ls));
  const loadK = layers.find((l) => l.s === "load")?.k || "";
  const outN = layers.filter((l) => l.s === "out").length;
  useEffect(() => {
    if (!loadK) return undefined;
    const t = setTimeout(() => ready(loadK), LOAD_MS);
    return () => clearTimeout(t);
  }, [loadK]);
  useEffect(() => {
    if (!outN) return undefined;
    const t = setTimeout(() => setLayers((ls) => ls.filter((l) => l.s !== "out")), FADE_MS + 200);
    return () => clearTimeout(t);
  }, [outN]);
  // Duraklatılınca tekrar videosu durur, sürdürülünce devam eder (canlı yayın iframe'i yalnız karartılır)
  useEffect(() => {
    const v = vref.current;
    if (!v) return;
    if (scr.pause) v.pause();
    else v.play?.().catch?.(() => {});
  }, [scr.pause, on]);
  // Tanı (Seyhun 2026-11-03: Yayın'da seçilen video canlı ekranda görünmüyor, tekneler görünüyor): /canli/<yarış>?tani=1 ekranda ne geldiğini yazar
  const tani = useSyncExternalStore(noSub, () => /[?&]tani=1/.test(window.location.search), () => false);
  if (photo) return <Sea photo={photo.replace(/#bulanik$/, "")} blur={photo.endsWith("#bulanik")} />; // kendi ekranımda seçtiğim arka plan fotoğrafı: yayın açılmaz
  return (
    <>
      {tani ? (
        <pre style={{ position: "fixed", left: 8, right: 8, top: 8, zIndex: 99, maxHeight: "60vh", overflow: "auto", background: "rgba(0,0,0,0.85)", color: "#9f9", font: "11px/1.4 monospace", padding: 8, borderRadius: 8, whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
          {JSON.stringify({ isCur, screen: data.screen, raw: screenUrl(scr, data.stream), yt, rec: rec ? rec.id : null, on, st, layers: layers.map((l) => `${l.k}:${l.s}`), sources: (data.stream?.sources || []).map((x) => `${x.id} ${x.url}`), url: data.stream?.url, drone: data.stream?.drone, camBy: data.camBy, entry: entry ? { cls: entry.cls, grp: entry.grp } : null }, null, 1)}
        </pre>
      ) : null}
      <Sea photo={on ? "" : BG_PHOTO} />
      {/* Canlı tekne konumları (Seyhun 2026-11-03): Yayın › Video › Canlı konum; seçilen grup (yoksa ekrandaki yarışın grubu), renk listesindeki
          tekneler (şimdilik örnek izlerle, start anı, döngüde) */}
      {scr.kind === "boats" ? (
        <div className="lv-boats" aria-hidden="true">
          <BoatLive grp={scr.grp || entry?.grp || ""} course={data.course || null} fleet={fleetOf(data.entries, groupMap(groupsOn(data.groups, today)))} startAt={boatStart(data, scr.grp || entry?.grp || "", today)} ctl />
        </div>
      ) : null}
      {st && layers.length ? (
        <div className={`lv-bg ${st}`} aria-hidden="true">
          {layers.map((l) => {
            // dikey telefon videosu (h > w) kırpılmaz: ortada tam boy, iki yanı bulanık kopyası (Seyhun 2026-11-01 "dikey ve yatay video güzel gösterilsin")
            const tall = !!(l.rec?.w && l.rec.h > l.rec.w);
            return (
              <div key={l.k} className={`lv-bgl ${l.s}${tall ? " tall" : ""}`}>
                {tall && l.rec?.kind === "video" ? <video className="lv-bgblur" src={l.rec.url} autoPlay muted playsInline loop /> : null}
                {l.yt ? (
                  <iframe title="Canlı yayın" src={l.yt} allow="autoplay; encrypted-media; picture-in-picture" onLoad={() => ready(l.k)} />
                ) : l.rec?.kind === "video" ? (
                  <video ref={l.s === "in" ? vref : undefined} src={l.rec.url} poster={l.rec.thumb || undefined} autoPlay muted playsInline loop={l.loop} onCanPlay={() => ready(l.k)} onEnded={auto && l.s === "in" ? () => setAi((i) => i + 1) : undefined} />
                ) : l.rec ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.rec.url} alt="" onLoad={() => ready(l.k)} />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {on && scr.pause ? (
        <div className="lv-pause" role="status">
          <div className="lv-pausec">
            <span className="lv-pulse" aria-hidden="true" />
            <b>Yayına ara verildi</b>
            <span>Görüntü düzeltiliyor, birazdan sürer</span>
          </div>
        </div>
      ) : null}
    </>
  );
}


 



  

   
 
  
 

export function LiveScreen({ id, y = "" }) {
  const demoOn = id === "ornek";
  const real = useData(demoOn ? "" : id, y);
  const demo = useDemo(demoOn);
  const { data: data0, err, skew } = demoOn ? { data: demo.data, err: "", skew: real.skew } : real;
  const [list, setList] = useState(false);
  const [full, setFull] = useState(""); // "race" | "all": tam liste penceresi
  const [vCam, setVCam] = useState(""); // izleyicinin seçtiği kamera (kaynak id), boşsa yayının gösterdiği
  // Yayın masası, Start, kendi videolarım ve kaynak yönetimi kalktı (Seyhun 2026-12-07 "canlı yayını tamamen kaldıralım"; yarış Yarış Yönet'te):
  // bu ekran yalnız izleme (Yarış Takip)
  const [boatX, setBoatX] = useState(""); // X ile bu ekranda kapatılan yayındaki tekne konumu ("b:<grup>")
  const [barHide, setBarHide] = useState(false); // alt düğmeler gizli
  const inApp = useInAppBack(); // uygulama içinden açıldı (link ile açılanda null)
  // Düğmeler, seçimler, listeye dokunma yalnız uygulama içinde "Ekrana aç" ile açılan ekranda (Seyhun 2026-11-05 "herkese açık linkte ve Yayın'daki
  // önizlemede kontrol olmayacak, sadece gösterilecek"); çerçevede (Yayın önizlemesi) hiç yok
  const top = useSyncExternalStore(noSub, () => window.self === window.top, () => false);
  const own = !!inApp && top;
  // kendi ekranım açılınca canlı yayın kendiliğinden açılmaz: arkada bulanık fotoğraf (Seyhun 2026-11-06 "canlı yayın direkt verilmesin");
  // Ekranda › Yayınla aynı ya da bir kaynak seçince yayın gelir, kapatınca anında bu fotoğrafa döner
  const [vInit, setVInit] = useState(false);
  if (own && !vInit) {
    setVInit(true);
    if (!vCam) setVCam(BG_DEF);
  }
  const locT = useLocalTimer(skew, id, own && !demoOn && !y, data0?.timer || null);
  // parkur seçimi (ScCrsPick): yazılana kadar ekranda hemen görünür; sunucudaki cardAt yenilenince sunucununki
  const [crsReq, setCrsReq] = useState(null); // { k: kartlar, n, at }
  const crsOv = crsReq && data0 && !((data0.course?.cardAt || "") >= crsReq.at) ? crsReq.k : null;
  const data = useMemo(() => (data0 && (locT || crsOv) ? { ...data0, ...(locT ? { timer: locT } : {}), ...(crsOv ? { course: { ...data0.course, ...crsOv } } : {}) } : data0), [data0, locT, crsOv]);
  const [vTab, setVTab] = useState(""); // alt çubukta açık olan: cam, pos, course, wind, rank, start (boş = kapalı)
  const vView = ["rank", "wind", "course"].includes(vTab) ? vTab : ""; // izleyicinin açtığı Sıralama / Rüzgâr / Parkur
  const [rkTab, setRkTab] = useState(0); // izleyicinin Sıralama sekmesi (Genel, Kızlar…)
  const [rkAuto, setRkAuto] = useState(false); // Oto: sekmeler kendiliğinden geçer
  const nowMs = useNow(skew, own ? 250 : 1000); // evre ve bekleme sayacı için saat (sunucuyla eşlenmiş)
  const router = useRouter();
  // Yarış silinmiş ya da ekranı kapalı (Seyhun 2026-11-01 "sildiğimde linki de kullanılamasın"): paylaşılan link genel sayfaya (/canli) gider
  const gone = !data && err === "yok";
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => router.replace("/canli"), GONE_MS);
    return () => clearTimeout(t);
  }, [gone, router]);
  // listeden gelen yarışın adı (yüklenirken yazılır)
  const preName = useStored(!data && id ? PRE_KEY(id) : "")?.name || "";
  if (!data) {
    return (
      <div className="lv">
        {gone || err ? <Sea /> : <div className="lv-sea lv-plain" aria-hidden="true" />}
        <div className="lv-page">
          {gone ? (
            <div className="lv-msg lv-gone">
              <b>Bu yarış kaldırıldı</b>
              <span>Açık yarışların sayfasına geçiliyor.</span>
              <Link href="/canli" className="lv-btn">
                Açık yarışlar
              </Link>
            </div>
          ) : err ? (
            <div className="lv-msg">Bağlanılamadı, yeniden deneniyor.</div>
          ) : (
            <LoadSkel name={preName} />
          )}
        </div>
      </div>
    );
  }
  const starts = data.starts || [];
  const sel = (y && starts.find((x) => x.id === y)) || starts.find((x) => x.id === data.cur) || null;
  // Canlı görünüm: önceki yarış seçilmediyse (henüz start kaydı yokken de sayaç ve ekrandaki yayın görünür; Seyhun 2026-11-01 "süre başlattım gösterilmiyor");
  // aynı anda süren öbür grubun startı da canlıdır (bugün, bitmemiş)
  const isCur = !y || (!!sel && (sel.id === data.cur || (!sel.fin && !sel.void && sel.day === trDay(nowMs))));
  const entry = sel ? data.rounds?.[sel.id] : null;
  // Başlat'la yarış kaydı açılır, start saati 0'da yazılır: geri sayım sürerken yarış henüz başlamadı (start dizisi şeridi görünür)
  const tm = data.timer;
  const preStart = isCur && !!sel && tm?.mode === "start" && (!tm.rid || tm.rid === sel.id) && ((tm.end != null && tm.end > nowMs) || tm.left != null) && (!sel.at || Date.parse(sel.at) > nowMs);
  const ongoing = isCur && sel && !sel.fin && !sel.void && !preStart;
  // Evre (lib/raceLive.js livePhase): bekleme (start saatine geri sayım) · yarış (sayaç ya da bugünkü start) · gün özeti
  const today = seeDay(data, nowMs);
  const phase = isCur ? livePhase({ plan: data.plan, starts, timer: data.timer, today, now: nowMs }) : "race";
  const csel = phase === "race" ? sel : null;
  // sayaç başka grubun startını sayıyorsa (ekranda Sarı yarışta, Mavi geri sayımda) ekrandaki yarışın saati sayaçtan okunmaz
  const ctimer = phase === "race" && (!data.timer?.rid || !sel || data.timer.rid === sel.id) ? data.timer : null;
  const cs = clockState({ sel: csel, isCur, timer: ctimer, now: nowMs, entry, data, today });
  // Parkur: yarış öncesi (bekleme ya da start'a geri sayım) otomatik; açıkken arka plan bulanık (lv-bc.course)
  const counting = phase !== "summary" && ((cs.rem != null && cs.rem > 0) || cs.label === "Durdu");
  // Genel sıralama yarışta sağda, alttan yukarı sabit alanda, kaydırılır (Seyhun 2026-11-02 "genel sıralama varsa sağ tarafta")
  const prog = isCur ? dayProgram(data, today) : [];
  // Senaryo 2 (Seyhun 2026-11-03 09:16 "ilk starta geri sayım ile start geri sayımı farklı olmalı"): yalnız start dizisi (Yayın sayacı start modunda); ilk starta geri sayım (1 saatten az, turuncu dahil) senaryo 1 düzeninde kalır; tehir, "yarış yok", süren yarış ve
  // yarın hariç. Videosuz StartHero, videolu NearBand; sıralama, çipler, kayan kartlar ve alt şerit yok
  // Start'tan sonra da aynı düzen (Seyhun 2026-11-03 "geri sayım bittiğinde gösterilen ekran diğerlerinden çok farklı olmasın"): sayaç
  // ileri sayar, sağdaki panel sıralama → parkur → rüzgâr → sıradaki
  const racing = !!(ongoing && phase === "race");
  // Start geri sayımı (Seyhun 2026-11-03 şerit onayı): Yayın sayacı start modunda sayarken "run"; dizide tehir "ap" (plan.ap.seq); son start
  // genel geri ise (30 dk içinde, yeni dizi başlayana kadar) "fs". Hepsi SeqHero / SeqBand
  const tSeq = (data.timer?.end != null || data.timer?.left != null) && data.timer?.mode === "start" && counting;
  const lastToday = starts.filter((x) => x.day === today).at(-1) || null;
  const fsLast = lastToday?.void === "Genel geri çağırma" && (!lastToday.fin || nowMs - Date.parse(lastToday.fin) < 30 * 60e3) ? lastToday : null;
  const st = data.plan.status;
  const seqMode = !isCur || phase === "summary" || ongoing ? "" : st === "ap" ? (data.plan.ap?.seq != null ? "ap" : "") : st === "none" || /Yarın/.test(cs.label) ? "" : tSeq ? "run" : fsLast ? "fs" : "";
  const near = isCur && phase !== "summary" && (!!seqMode || (racing && !["ap", "none"].includes(st) && !/Yarın/.test(cs.label)));
  // start'tan önce (geri sayımda) yok; Yayın › Video › Genel sıralama ya da sesle "geneli kaldır" ile kapanır (Seyhun 2026-11-02)
  // Senaryo 5 (Seyhun 2026-11-03): yarış bitti ya da abandone, sıradaki start henüz sayılmıyor → bekleme düzeni (WaitHero / SidePanel)
  const between = phase === "race" && isCur && !!sel && !!(sel.fin || sel.void) && !ongoing && !near && !counting;
  // Yayın grafiği (Seyhun 2026-11-03 14:41): canlı görünümde videolu ve videosuz aynı düzen
  const apDown = st !== "ap" && !!data.plan.warn && nowMs < Date.parse(data.plan.warn);
  const mode = !isCur ? "between" : phase === "summary" ? "summary" : seqMode ? "seq" : st === "ap" || apDown ? "ap" : racing ? "race" : between ? "between" : st === "none" && data.plan.day === today ? "none" : "wait";
  // evrenin görüntüsü ve sıradaki öğesi (Yayın › Ekran › evre)
  const pk = scPick({ data, sel, entry, cs, prog, today, now: nowMs, mode, seqMode, fsLast });
  // izleyicinin seçimi (Seyhun 2026-11-05 "kullanıcı seçebilsin"): kendi telefonunda grubun kamerası ve Sıralama / Rüzgâr / Parkur;
  // seçmezse yayın odasının gösterdiği
  const cams = viewCams(data);
  const pos = viewPos(data, today);
  // vCam: kaynak id (kamera) ya da "b:<grup>" (o grubun canlı konumu)
  const posOn = vCam.startsWith("b:") && pos.some((x) => `b:${x.grp}` === vCam);
  const camOn = posOn || cams.some((x) => x.src === vCam) ? vCam : "";
  // Arka plan fotoğrafı (Seyhun 2026-11-06 "yayını izlemek zorunda değilim; arka planda fotoğraf kalabilir, onu seçebilirim"): "ph:<adres>"
  const phOn = vCam.startsWith("ph:") ? vCam.slice(3) : "";
  // kendi seçimim (uygulama içinde) öncelikli
  const mine = own;
  // yayından gelen tekne konumu X ile kapatıldıysa (yalnız bu ekranda, yayındaki değişene kadar) arkası boş kalır
  const airBoat = pk.sd.screen?.kind === "boats" ? `b:${pk.sd.screen.grp || ""}` : "";
  const sd = mine && phOn ? { ...pk.sd, screen: { kind: "" } } : mine && posOn ? { ...pk.sd, screen: { kind: "boats", grp: vCam.slice(2), zoom: 100 } } : mine && camOn ? { ...pk.sd, screen: { kind: "src", src: camOn } } : mine && airBoat && boatX === airBoat ? { ...pk.sd, screen: { kind: "" } } : pk.sd;
  const vid = mine && phOn ? false : mine && camOn ? true : pk.vid;
  const onLabel = vCam === BG_DEF ? "Yayın kapalı" : phOn ? "Fotoğraf" : posOn ? `${pos.find((x) => `b:${x.grp}` === vCam)?.name || "Tekneler"} konumu` : camOn ? sourcesOf(data.stream).find((x) => x.id === camOn)?.name || "Kamera" : "Yayınla aynı";
  const pickCam = (k) => setVCam(k);
  const bgPhotos = [BG_PHOTO, ...(data?.media || []).filter((m) => m.kind !== "video" && m.url).map((m) => m.url)].slice(0, 8);
  const boatOn = mine && sd.screen?.kind === "boats";
  const boatMode = boatOn ? { onClose: () => (posOn ? pickCam("") : setBoatX(airBoat)) } : null;
  const vwOn = vView === "rank" ? scBoards(sd).length > 0 : vView === "course" ? !!courseSvg(sd, sceneRoute(sd, mode === "race" ? sel : null, true, mode === "race" ? "race" : "wait")) : vView === "wind" ? windAhead(sd, nowMs).length >= 2 : false;
  // Rüzgâr sahne değiştirmez: süre kartının altından grafik açılır
  // açılan bölüm kartın altında; ortada aynı şey ikinci kez çıkmasın
  const same = vwOn && ((vView === "rank" && pk.sc === "03") || (vView === "course" && pk.sc === "05") || (vView === "wind" && pk.sc === "01" && pk.item === "wind"));
  // geçmiş yarış (?y=, Seyhun 2026-11-05 eski düzen kalktı): o yarışın sıralaması
  // yayın kapalıyken / fotoğraf arkadayken ortada sahne dönmez (Seyhun 2026-11-06 "yayın kapalı olmasına rağmen arka planda rüzgâr dönüyor; rüzgâra
  // tıklayarak ulaşacağım"): yalnız süre kartı; Rüzgâr / Parkur / Sıralama alt çubuktan açılır
  const still = mine && !!phOn;
  const { sc, item } = !isCur && scBoards(sd).length ? { sc: "03", item: "rank" } : same || still ? { sc: "01", item: "time" } : pk;
  const { evre } = pk;
  return (
    <div className={`lv lv-bc lv-grx${vid ? " video" : ""}${vid && sd.screen?.pause ? " pause" : ""} ${phase}`}>
      <Backdrop data={sd} isCur={isCur} entry={entry} today={today} photo={mine ? phOn : ""} />
      <div className="lv-page lv-ov">
        <Sahne data={sd} past={!isCur} sel={sel} entry={entry} cs={cs} prog={prog} today={today} now={nowMs} mode={mode} seqMode={seqMode} fsLast={fsLast} sc={sc} item={item} evre={evre} still={still} onAth={own ? () => setVTab("ath") : null} onFull={own ? setFull : null} bar={own ? <ScView data={data} sel={sel} mode={mode} now={nowMs} prog={prog} cams={cams} pos={pos} cam={phOn ? vCam : camOn} photos={bgPhotos} defCam={BG_DEF} onCam={pickCam} open={vTab} onOpen={setVTab} rk={vwOn && vView === "rank" ? { tab: rkTab, setTab: setRkTab, auto: rkAuto, setAuto: setRkAuto } : null} onFull={setFull} ctl={sd.screen?.kind === "boats" ? <BoatCtl groups={pos} grp={sd.screen.grp || ""} onGrp={(g) => (setBoatX(""), pickCam(`b:${g}`))} /> : null} boat={boatMode} hide={barHide} onHide={setBarHide} label={onLabel} onCards={demoOn ? (k) => setCrsReq({ k, n: Date.now(), at: new Date().toISOString() }) : null} /> : null} />
      </div>
      {demoOn ? <DemoBar ctl={demo.ctl} /> : null}
      {list ? <Races id={id} starts={starts} cur={data.cur} sel={sel} fleets={data.fleets} rounds={data.rounds} entries={data.entries} onClose={() => setList(false)} /> : null}
      {full ? <FullList kind={full} data={data} sel={sel} isCur={isCur} id={id} onClose={() => setFull("")} /> : null}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { chunkState, chunkStats, dueChunks, exDone, fillText, markTr, patternText } from "@/lib/englishChunkStudy";
import { preloadEn, primeEn, sayEn, stopEn } from "./WordView";
import { WordTalk } from "./WordTalk";
import { roleOf } from "@/lib/englishPaths";
import { picScene } from "@/lib/englishPics";
import { chunkVid } from "@/lib/englishAnims";
import { chunkPoster } from "@/lib/englishAnimPosters";
import { hearSay } from "./wordData";
import { useEnMic } from "./useEnMic";
import { cachedPic, drawing, loadPic, makePic } from "./chunkPics";
import { Altyazi, pillLabel, SpeakPill } from "./Altyazi";
import { LoopVid } from "./LoopVid";
import { SayLine } from "./SayLine";
import { enHead } from "./fonts";
import { Loader } from "@/components/ui/Loader";

// Kalıp bloklama (Seyhun 2026-11-02: "kalıplarla kelimeleri öğreneceğim… tek tek kelime öğrenmek istemiyorum").
// Akış (Seyhun 2026-11-30, örnek /mnt/project-files/ingilizce-akis/ornek.html onaylandı; Değiştir ve Kur kalktı), dört adım:
// 1 Başla: kalıp, Türkçesi, sabit kısım + değişen kısım blokları. 2 Örnekler: 8 örneğin hepsi Devam ile tek tek (cümleye dokununca
// okunur, 🎤 ile söylenirse doğruysa ✓; son 3 örnekte önce Türkçesi, İngilizcesi söyleyince ya da Göster'le açılır;
// Devam cümle bir kez söylenmeden (son 3'te: ya da Göster) açılmaz, mikrofon/bakma sürerken kapalı; biten örnek destede `cex`,
// kalıp yeniden açılınca "Devam et · 5/8" ile kaldığı örnekten başlar (Seyhun 2026-12-01, örnek ingilizce-ornekler/ornek.html)). 3 Hatırla
// (Altyazı: yalnız resim, kişi söyler; tekrar takvimi buradan: yanlış ya da Göster → yarın). 4 Konuş (yapay zeka, WordTalk).
// Ses yalnız dokununca çalar (Başlayalım, Devam, cümleye dokunma); açılışta kendiliğinden konuşmaz.
// Renkler: kalıp bloğu camgöbeği, değişen parça logonun pembe-turuncusu.
const GRAD = "bg-[linear-gradient(135deg,#ff3d77,#ff9a4d)]";
const SLOT = `${GRAD} text-white shadow-[0_8px_22px_-8px_rgba(255,61,119,.7)]`;
const BLOCK = "bg-[#67e8f9]/13 text-[#e6fbff] shadow-[inset_0_0_0_1.5px_rgba(103,232,249,.35)]";
const GO = `!h-[3.25rem] !rounded-full !border-0 ${GRAD} !px-8 !font-bold !text-white !shadow-[0_10px_24px_-10px_rgba(255,61,119,.8)]`;
const STEPS = ["Başla", "Örnekler", "Hatırla", "Konuş"];
const DAY_MS = 86400000;

function Steps({ at, className = "" }) {
  return (
    <div aria-label={`Adım ${at + 1}/${STEPS.length}: ${STEPS[at]}`} className={`relative flex gap-1.5 ${className}`}>
      {STEPS.map((s, i) => (
        <i key={s} className={`h-[3px] flex-1 rounded-full ${i <= at ? GRAD : "bg-white/15"}`} />
      ))}
    </div>
  );
}

// Türkçe cümle: parçanın Türkçesi turuncu
function TrLine({ text, part, className = "" }) {
  const m = markTr(text, part);
  return (
    <p className={className}>
      {m ? (
        <>
          {m[0]}
          <b className="font-semibold text-[#ffb38a]">{m[1]}</b>
          {m[2]}
        </>
      ) : (
        text
      )}
    </p>
  );
}

// Kalıbın resmi: bellekte ya da Firestore'da; yoksa ana hesapta bir kez çizilir. Çizilemezse yer kaplamaz.
// Kalıbın animasyonu varsa (lib/englishAnims.js) resim hiç yüklenmez, vid döner.
export function usePic(orgId, id) {
  const vid = chunkVid(id);
  const [img, setImg] = useState(() => cachedPic(id));
  const [fail, setFail] = useState(false);
  const has = !vid && !!picScene(id); // yalnız sahnesi yazılmış kalıplar çizilir (yeni bölümlerde resim yok)
  useEffect(() => {
    if (!has) return;
    let live = true;
    const on = (e) => e.detail === id && setImg(cachedPic(id));
    window.addEventListener("sa-en-pic", on);
    if (orgId && cachedPic(id) === undefined)
      loadPic(orgId, id).then((x) => {
        if (!live) return;
        setImg(x);
        if (!x && !drawing(id)) makePic(orgId, id).catch(() => live && setFail(true));
      });
    return () => {
      live = false;
      window.removeEventListener("sa-en-pic", on);
    };
  }, [orgId, id, has]);
  return { vid, poster: vid ? chunkPoster(id) : "", img: has ? img : null, wait: has && !!orgId && !img && !fail };
}

export function Pic({ pic, className = "" }) {
  if (pic.vid) return <LoopVid src={pic.vid} poster={pic.poster} className={`aspect-square w-full rounded-[1.5rem] ${className}`} />;
  if (pic.img) return <img src={pic.img} alt="" className={`aspect-square w-full rounded-[1.5rem] object-cover ${className}`} />;
  if (pic.wait) return <div aria-label="Resim hazırlanıyor" className={`aspect-square w-full animate-pulse rounded-[1.5rem] bg-white/6 ${className}`} />;
  return null;
}

const tailOf = (c) => (c.tail && !/^[?.!,]/.test(c.tail) ? c.tail : "");
const puncOf = (c) => (c.tail ? (/^[?.!,]/.test(c.tail) ? c.tail : "") : "");

function dueSay(due, today) {
  const n = Math.round((new Date(`${due}T12:00:00`) - new Date(`${today}T12:00:00`)) / DAY_MS);
  return n <= 1 ? "Yarın yeniden soracağım." : `${n} gün sonra yeniden soracağım.`;
}

// Kalıbın parçaları: sabit kısım, değişen kısım (kuraldaki "+" sonrası), varsa sondaki sözcük; kuralın ayracı kısa not
function partsOf(c) {
  const [, ...rest] = String(c.rule || "").split(" + ");
  const slot = rest.join(" + ");
  return { slot: slot.replace(/\s*\(.*?\)\s*/g, " ").trim(), note: (slot || c.rule || "").match(/\(([^)]*)\)/)?.[1] || (rest.length ? "" : c.rule) };
}
// Örnek cümlenin parçaları (değişen kısım turuncu)
const lineOf = (c, f) => [{ t: c.head }, { t: f[0], slot: true }, { t: tailOf(c) || puncOf(c) || "." }];

// 8 nokta: yeşil doğru söylendi, beyaz şu anki
function Dots({ n, at, ok }) {
  return (
    <div aria-hidden="true" className="flex gap-[5px]">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={`size-[7px] rounded-full ${ok.has(i) ? "bg-[#3ddc84]" : i === at ? "bg-white" : "bg-white/20"}`} />
      ))}
    </div>
  );
}

// Örnekler ve "örnekler tamam" ekranı: Hatırla gibi bütün ekran (resim ya da düz koyu zemin)
function Frame({ pic, solid, at, mid, onClose, children, foot }) {
  return (
    <div role="dialog" aria-label={STEPS[at]} className={`${enHead.variable} fixed inset-0 z-[54] flex flex-col overflow-hidden bg-[#0d0f14] text-white`}>
      {!solid && (
        <>
          <div aria-hidden="true" className="absolute inset-0">
            {pic.vid ? (
              <LoopVid src={pic.vid} poster={pic.poster} className="size-full" />
            ) : pic.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pic.img} alt="" className="size-full object-cover" />
            ) : (
              <div className={`size-full bg-[radial-gradient(70%_45%_at_70%_40%,#f08a5d_0%,rgba(240,138,93,0)_70%),linear-gradient(180deg,#2a1f45,#5a3560_55%,#1d1830)] ${pic.wait ? "animate-pulse" : ""}`} />
            )}
          </div>
          <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55)_0%,rgba(0,0,0,0)_22%,rgba(0,0,0,.2)_40%,rgba(0,0,0,.92)_72%)]" />
        </>
      )}
      <header className="relative flex items-center justify-between px-3 pt-[calc(0.5rem+env(safe-area-inset-top))] text-white/80">
        <button type="button" onClick={onClose} aria-label="Kapat" className="grid size-11 place-items-center rounded-full">
          <Icon name="x" className="size-5" />
        </button>
        <b className="font-[family-name:var(--en-font)] text-[0.9375rem] font-bold tabular-nums tracking-[.06em]">{mid}</b>
        <span className="w-11" />
      </header>
      <Steps at={at} className="px-5 pt-2" />
      <div className={`relative mx-auto flex w-full max-w-[48rem] flex-1 flex-col gap-3 px-5 pb-4 md:px-10 ${solid ? "justify-center" : "justify-end"}`}>{children}</div>
      <footer className="relative mx-auto flex w-full max-w-[48rem] items-center gap-3 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-10">{foot}</footer>
    </div>
  );
}

// Örneklerdeki yuvarlak mikrofon: durumu kendisi gösterir (hazır · açılıyor · dinliyor, sesle büyür · bakıyor)
function MicDot({ st, lvRef, onClick }) {
  const label = st === "rec" ? "Bitti, gönder" : pillLabel(st);
  return (
    <button
      ref={lvRef}
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-busy={st === "open" || st === "wait"}
      className={`relative grid size-[3.6rem] shrink-0 place-items-center rounded-full transition-colors active:scale-[.96] ${st === "rec" ? "bg-[#ff3d5a]" : "bg-white/12"}`}
    >
      {st === "rec" && (
        <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[#ff3d5a]/35 transition-transform duration-75" style={{ transform: "scale(calc(1 + var(--lv, 0) * .5))" }} />
      )}
      {st === "open" || st === "wait" ? <Loader size="sm" className="relative text-white" label={label} /> : <Icon name={st === "rec" ? "up" : "mic"} className="relative size-6" />}
    </button>
  );
}

// c: kalıp; deck; today; topic: üstte görünen konu; onSave(right) → Promise; onNext(): sıradaki kalıp; onOpen(id): başka kalıp;
// onMenu(): ⋯; onSkip(): Geç. Hatırla bitince sonuç kaydedilir (sayfa kalıbı sabitler, sıradaki kalıba kendiliğinden geçmez) ve
// dördüncü adım Konuş açılır (Atla ile doğrudan sonuç); konuşma kapanınca sonuç ekranı.
// onBack(): bölüm sayfasına (yoksa ana sayfa); title: bölümün adı (2026-11-26 bölümler)
// onExDone(k): k örnek bitti (destede kaydedilir; kalıp yeniden açılınca kaldığı örnekten başlar, Seyhun 2026-12-01)
export function ChunkStudy({ c, deck, today, topic, orgId, onSave, onExDone, onNext, onOpen, onMenu, onSkip, onBack, title = "Kalıplar" }) {
  const [done0] = useState(() => Math.min(exDone(deck, c.id), c.fills.length)); // açılışta kaç örnek bitmişti
  const [phase, setPhase] = useState("intro"); // intro · ex · exdone · recall · talk · done
  const [ei, setEi] = useState(0); // örnek sırası
  const [ok, setOk] = useState(() => new Set(Array.from({ length: done0 }, (_, i) => i))); // doğru söylenen (ve önceden biten) örnekler
  const [tried, setTried] = useState(() => new Set()); // söylenen (ya da Göster ile açılan) örnekler: Devam ancak o zaman açılır
  const [open, setOpen] = useState(() => new Set()); // son örneklerde açılan İngilizceler
  const [exHeard, setExHeard] = useState(null); // örnekte: { i, ok, heard } | { i, err }
  const [miss, setMiss] = useState(false);
  const [saved, setSaved] = useState(null); // { right }
  const [heard, setHeard] = useState(null); // Hatırla: { ok, heard } | { shown: true }
  const [listening, setListening] = useState(false);
  const pic = usePic(orgId, c.id);
  const say0 = fillText(c, c.fills[0]);
  const n = c.fills.length;
  const hideFrom = Math.max(1, n - 3); // son 3 örnek: önce Türkçesi

  const stats = useMemo(() => chunkStats(deck, today), [deck, today]);
  const due = useMemo(() => dueChunks(deck, today).filter((x) => x.id !== c.id).slice(0, 3), [deck, today, c.id]);

  const finish = async (right, talk) => {
    setSaved({ right });
    if (talk) primeEn();
    setPhase(talk ? "talk" : "done");
    await onSave(right);
  };
  const lvRef = useRef(null);
  const micAct = useRef(null); // 30 sn dolunca o anki ekranın mikrofon işi
  const mic = useEnMic({ onFail: (m) => (phase === "ex" ? setExHeard({ i: ei, err: m }) : setHeard({ err: m })), onLong: () => micAct.current?.(), levelRef: lvRef });
  // Dokun → dinler, yine dokun → yapay zeka bakar. Açılırken, dururken ve bakarken dokunuş yok sayılır.
  const listen = async (target, onStart, onDone, onErr) => {
    if (listening || mic.state === "opening" || mic.state === "stopping") return;
    if (!mic.on) {
      primeEn();
      onStart();
      return mic.start();
    }
    setListening(true);
    try {
      const blob = await mic.stop();
      if (!blob) return onErr("Sesini duyamadım. Bas, cümleyi söyle, sonra yeniden bas.");
      onDone(await hearSay(target, blob));
    } catch (e) {
      onErr(e.message || "Dinleyemedim, tekrar dene.");
    } finally {
      setListening(false);
    }
  };
  const tapMic = () => {
    micAct.current = tapMic;
    return listen(
      say0,
      () => setHeard(null),
      (r) => {
        setHeard(r);
        if (!r.ok) setMiss(true);
        sayEn(say0);
      },
      (err) => setHeard({ err }),
    );
  };
  const again = () => {
    setHeard(null);
    tapMic();
  };
  const show = () => {
    mic.cancel();
    setMiss(true);
    setHeard({ shown: true });
    sayEn(say0);
  };
  const st = listening || mic.state === "stopping" ? "wait" : mic.state === "opening" ? "open" : mic.rec ? "rec" : "idle";

  // Örnekler
  const exEn = (i) => fillText(c, c.fills[i]);
  const reveal = (i) => setOpen((s) => new Set([...s, i]));
  // Sonuç geldiğinde kişi başka örneğe geçmişse eski cümle okunmaz (Seyhun 2026-12-01: "ekranda diğerinin Türkçesi, sesde öncekinin İngilizcesi")
  const atRef = useRef(-1);
  useEffect(() => {
    atRef.current = phase === "ex" ? ei : -1;
  }, [phase, ei]);
  const exMic = () => {
    const i = ei;
    micAct.current = exMic;
    return listen(
      exEn(i),
      () => setExHeard(null),
      (r) => {
        if (atRef.current !== i) return;
        setTried((s) => new Set([...s, i]));
        setExHeard({ i, ok: r.ok, heard: r.heard });
        if (r.ok) setOk((s) => new Set([...s, i]));
        if (i >= hideFrom) reveal(i);
        if (!r.ok || i >= hideFrom) sayEn(exEn(i));
      },
      (err) => (setExHeard({ i, err }), setTried((s) => new Set([...s, i]))),
    );
  };
  const goEx = (i) => {
    mic.cancel();
    stopEn();
    primeEn();
    setExHeard(null);
    if (phase !== "ex") preloadEn(c.fills.slice(i).map((f) => fillText(c, f))); // örneklerin sesi önceden gelir, Devam'da beklemeden okunur
    if (phase === "ex" && i > ei) onExDone?.(Math.min(i, n)); // geçilen örnek kaydedilir
    if (i >= n) return setPhase("exdone");
    setEi(i);
    setPhase("ex");
    if (i < hideFrom) sayEn(exEn(i));
  };
  const toIntro = () => (mic.cancel(), stopEn(), setPhase("intro"));

  if (phase === "ex") {
    const f = c.fills[ei];
    const hidden = ei >= hideFrom && !open.has(ei);
    const h = exHeard?.i === ei ? exHeard : null;
    const label = pillLabel(st);
    return (
      <Frame
        pic={pic}
        at={1}
        mid={`${ei + 1}/${n}`}
        onClose={toIntro}
        foot={
          hidden ? (
            <>
              <button type="button" onClick={() => (mic.cancel(), primeEn(), reveal(ei), setTried((s) => new Set([...s, ei])), sayEn(exEn(ei)))} className="h-16 shrink-0 whitespace-nowrap rounded-full bg-white/12 px-6 text-[1.0625rem] font-semibold text-white/85 active:scale-[.97] md:h-[4.5rem]">
                Göster
              </button>
              <SpeakPill st={st} label={label} lvRef={lvRef} onClick={exMic} />
            </>
          ) : (
            <>
              <MicDot st={st} lvRef={lvRef} onClick={exMic} />
              <button
                type="button"
                onClick={() => goEx(ei + 1)}
                disabled={st !== "idle" || !tried.has(ei)}
                className={`h-[3.6rem] flex-1 whitespace-nowrap rounded-full text-[1.0625rem] font-bold active:scale-[.98] disabled:opacity-40 ${ok.has(ei) ? "bg-[#3ddc84] text-[#06210f]" : "bg-white text-[#111]"}`}
              >
                Devam
              </button>
            </>
          )
        }
      >
        <div key={ei} className="flex animate-[pop_.25s_ease-out] flex-col gap-3">
          {hidden ? (
            <>
              <p className="text-balance font-[family-name:var(--en-font)] text-[1.5rem] font-extrabold leading-[1.15] md:text-[2.2rem]">{f[2]}</p>
              <p aria-hidden="true" className="w-fit select-none rounded-lg bg-white/14 font-[family-name:var(--en-font)] text-[1.75rem] font-extrabold leading-[1.15] text-transparent md:text-[2.6rem]">
                {exEn(ei)}
              </p>
            </>
          ) : (
            <>
              <SayLine
                say={exEn(ei)}
                parts={lineOf(c, f)}
                after={ok.has(ei) && <Icon name="check" className="ml-2 inline size-[0.8em] align-[-0.05em] text-[#3ddc84]" />}
                className="text-balance font-[family-name:var(--en-font)] text-[1.75rem] font-extrabold leading-[1.15] tracking-[-.01em] [text-shadow:0_2px_18px_rgba(0,0,0,.6)] md:text-[2.6rem]"
              />
              {h && !h.ok && (h.err || h.heard) && <p className="text-[0.95rem] font-semibold leading-snug text-[#ff8a7a]">{h.err || `Sen: ${h.heard}`}</p>}
              <TrLine text={f[2]} part={f[1]} className="text-[1rem] leading-snug text-white/62 md:text-[1.2rem]" />
            </>
          )}
          {hidden && h?.err && <p className="text-[0.95rem] font-semibold leading-snug text-[#ff8a7a]">{h.err}</p>}
          <Dots n={n} at={ei} ok={ok} />
        </div>
      </Frame>
    );
  }

  if (phase === "exdone")
    return (
      <Frame
        solid
        at={1}
        mid={`2/${STEPS.length}`}
        onClose={toIntro}
        foot={
          <button type="button" onClick={() => (setHeard(null), setPhase("recall"))} className="h-[3.6rem] flex-1 rounded-full bg-[#3ddc84] text-[1.0625rem] font-bold text-[#06210f] active:scale-[.98]">
            Hatırla
          </button>
        }
      >
        <b className="font-[family-name:var(--en-font)] text-[2rem] font-extrabold leading-[1.1]">{n} örnek tamam</b>
        <Dots n={n} at={-1} ok={ok} />
      </Frame>
    );

  if (phase === "recall") {
    const answered = heard && (heard.shown || typeof heard.ok === "boolean");
    const wrong = answered && !heard.ok && !heard.shown;
    const skip = () => (mic.cancel(), finish(!miss, false));
    const talk = () => (mic.cancel(), finish(!miss, true));
    return <Altyazi {...{ pic, say0, tr: c.fills[0][2], heard, answered, wrong, st, lvRef, onMic: wrong ? again : tapMic, onClose: toIntro, onShow: show, onSkip: skip, onTalk: talk }} />;
  }

  if (phase === "talk") return <WordTalk w={{ en: patternText(c), tr: c.tr, kind: "phrase", role: roleOf(c) }} onClose={() => setPhase(saved ? "done" : "intro")} />;

  const top = (left, mid, right) => (
    <header className="relative flex items-center justify-between gap-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-[0.875rem] text-white/50">
      {left}
      <span className="min-w-0 truncate">{mid}</span>
      {right}
    </header>
  );
  const back = onBack ? <BackButton onClick={onBack} className="opacity-60" /> : <BackButton href="/" className="opacity-60" />;
  const menuBtn = (
    <Button variant="icon" size="sm" aria-label="Konular ve listeler" onClick={onMenu} className="!text-white/50">
      <Icon name="more" className="size-5" />
    </Button>
  );

  if (phase === "done" && saved) {
    const cs = chunkState(deck, c.id);
    return (
      <>
        {top(back, <b className="font-semibold text-white/88">{title}</b>, menuBtn)}
        <Steps at={3} className="pt-4" />
        <section aria-label="Sonuç" className="relative flex flex-1 flex-col justify-center py-6">
          <b className={`bg-clip-text text-[3.25rem] font-extrabold leading-none tracking-[-.03em] text-transparent ${GRAD}`}>{saved.right ? "Kalıp tamam" : "Az kaldı"}</b>
          <p className="mt-3 text-[1.0625rem] leading-snug text-white/65">
            {saved.right ? `Bu kalıpla ${n} yeni ifade öğrendin. ` : "Hatırlarken karıştı. "}
            {cs?.st === "known" ? "Artık öğrendiklerinde." : cs?.due ? dueSay(cs.due, today) : ""}
          </p>
          <div className="mt-6 grid grid-cols-3 gap-2.5">
            {[
              [stats.known + stats.study, "kalıp"],
              [stats.words, "ifade"],
              [`${stats.days} gün`, "üst üste"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-[1.1rem] bg-white/6 p-3.5">
                <b className="block text-[1.5rem] font-bold tabular-nums">{v}</b>
                <small className="text-[0.8125rem] text-white/50">{l}</small>
              </div>
            ))}
          </div>
          {due.length > 0 && (
            <>
              <h2 className="mb-1 mt-8 text-[0.78rem] font-semibold tracking-[.06em] text-white/42">BUGÜN TEKRAR</h2>
              {due.map((x) => (
                <button key={x.id} type="button" onClick={() => onOpen(x.id)} className="flex w-full items-baseline justify-between gap-3 border-b border-white/7 py-3 text-left">
                  <b className="min-w-0 truncate text-[1rem] font-semibold">
                    {x.head} <span className="text-[#ffb38a]">…</span>
                    {x.tail ? ` ${x.tail}`.replace(/\s+([?.!,])/, "$1") : ""}
                  </b>
                  <span className="shrink-0 text-[0.875rem] text-white/45">{x.tr}</span>
                </button>
              ))}
            </>
          )}
        </section>
        <footer className="relative flex items-center justify-between gap-3">
          <Button variant="text" onClick={() => (primeEn(), setPhase("talk"))} className="!px-0 !text-white/50">
            Konuş
          </Button>
          <Button variant="secondary" full={false} onClick={onNext} className={GO}>
            Sıradaki kalıp
          </Button>
        </footer>
      </>
    );
  }

  // 1 Başla: kalıp (dokununca okunur), Türkçesi, bloklar, varsa kısa not
  const tail = tailOf(c);
  const punc = puncOf(c);
  const { slot, note } = partsOf(c);
  const pat = `${c.head}${tail ? ` ${tail}` : ""}`;
  return (
    <>
      {top(back, <span className="tabular-nums">{`1/${STEPS.length}`}</span>, menuBtn)}
      <Steps at={0} className="pt-3" />
      <section aria-label="Başla" className={`${enHead.variable} relative flex flex-1 flex-col justify-center gap-4 py-6`}>
        <Pic pic={pic} className="mb-2 max-w-[11rem]" />
        <SayLine
          say={pat}
          parts={[{ t: c.head }, { t: "…", slot: true }, ...(tail ? [{ t: tail }] : punc ? [{ t: punc.trim() }] : [])]}
          className="text-balance font-[family-name:var(--en-font)] text-[2rem] font-extrabold leading-[1.12] tracking-[-.01em] md:text-[2.75rem]"
        />
        <p className="text-[1.0625rem] leading-snug text-white/62">{c.tr}</p>
        {slot && (
          <div className="flex flex-wrap items-center gap-1.5 text-[1rem] font-semibold">
            <span className={`rounded-xl px-3 py-2 ${BLOCK}`}>{c.head}</span>
            <span className="text-white/45">+</span>
            <span className={`rounded-xl px-3 py-2 ${SLOT}`}>{slot}</span>
          </div>
        )}
        {note && <p className="text-[0.9375rem] leading-snug text-white/70">{note}</p>}
      </section>
      <footer className="relative flex items-center justify-between gap-3">
        <Button variant="text" onClick={onSkip} className="!px-0 !text-white/50">
          Geç
        </Button>
        <Button variant="secondary" full={false} onClick={() => goEx(done0)} className={`whitespace-nowrap ${GO}`}>
          {done0 >= n ? "Hatırla" : done0 > 0 ? `Devam et · ${done0 + 1}/${n}` : "Başlayalım"}
        </Button>
      </footer>
    </>
  );
}

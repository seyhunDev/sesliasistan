"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { chunkState, chunkStats, dueChunks, exDoneList, fillText, markTr, patternText } from "@/lib/englishChunkStudy";
import { loadProgress, prepareEn, primeEn, sayEn, stopEn } from "./WordView";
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
import { MARK_DISC, MARK_V } from "@/components/ui/AppLogo";
import { trOnly as tr } from "@/lib/i18n";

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
    <div aria-label={tr("Adım {n}/{m}: {k}", { n: at + 1, m: STEPS.length, k: tr(STEPS[at]) })} className={`relative flex gap-1.5 ${className}`}>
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
  if (pic.wait) return <div aria-label={tr("Resim hazırlanıyor")} className={`aspect-square w-full animate-pulse rounded-[1.5rem] bg-white/6 ${className}`} />;
  return null;
}

const tailOf = (c) => (c.tail && !/^[?.!,]/.test(c.tail) ? c.tail : "");
const puncOf = (c) => (c.tail ? (/^[?.!,]/.test(c.tail) ? c.tail : "") : "");

function dueSay(due, today) {
  const n = Math.round((new Date(`${due}T12:00:00`) - new Date(`${today}T12:00:00`)) / DAY_MS);
  return n <= 1 ? tr("Yarın yeniden soracağım.") : tr("{n} gün sonra yeniden soracağım.", { n: n });
}

// Kalıbın parçaları: sabit kısım, değişen kısım (kuraldaki "+" sonrası), varsa sondaki sözcük; kuralın ayracı kısa not
function partsOf(c) {
  const [, ...rest] = String(c.rule || "").split(" + ");
  const slot = rest.join(" + ");
  return { slot: slot.replace(/\s*\(.*?\)\s*/g, " ").trim(), note: (slot || c.rule || "").match(/\(([^)]*)\)/)?.[1] || (rest.length ? "" : c.rule) };
}
// Örnek cümlenin parçaları (değişen kısım turuncu)
const lineOf = (c, f) => [{ t: c.head }, { t: f[0], slot: true }, { t: tailOf(c) || puncOf(c) || "." }];

// 8 nokta: yeşil doğru söylendi, turuncu atlandı (yeniden gelecek), beyaz şu anki
function Dots({ n, at, ok, skip }) {
  return (
    <div aria-hidden="true" className="flex gap-[5px]">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={`size-[7px] rounded-full ${ok.has(i) ? "bg-[#3ddc84]" : i === at ? "bg-white" : skip?.has(i) ? "bg-[#ffa94d]" : "bg-white/20"}`} />
      ))}
    </div>
  );
}

// Örnekler ve "örnekler tamam" ekranı: Hatırla gibi bütün ekran (resim ya da düz koyu zemin)
export function Frame({ pic, solid, at, mid, onClose, children, foot }) {
  return (
    <div role="dialog" aria-label={at == null ? mid : tr(STEPS[at])} className={`${enHead.variable} fixed inset-0 z-[54] flex flex-col overflow-hidden bg-[#0d0f14] text-white`}>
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
        <button type="button" onClick={onClose} aria-label={tr("Kapat")} className="grid size-11 place-items-center rounded-full">
          <Icon name="x" className="size-5" />
        </button>
        <b className="font-[family-name:var(--en-font)] text-[0.9375rem] font-bold tabular-nums tracking-[.06em]">{mid}</b>
        <span className="w-11" />
      </header>
      {at != null && <Steps at={at} className="px-5 pt-2" />}
      <div className={`relative mx-auto flex w-full max-w-[48rem] flex-1 flex-col gap-3 px-5 pb-4 md:px-10 ${solid ? "justify-center" : "justify-end"}`}>{children}</div>
      <footer className="relative mx-auto flex w-full max-w-[48rem] items-center gap-3 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-10">{foot}</footer>
    </div>
  );
}


// Velora English yüklemesi (Seyhun 2026-12-01; animasyon 2026-12-02 onaylı örnek /mnt/project-files/ingilizce-ornekler/yukleme.html):
// limon halka dönerek çizilir, V'li daire yerine oturur, altında "Velora English"; ses dalgası ilerleme çubuğudur: örneklerin sesi
// indikçe (WordView.loadProgress) soldan sağa sarıya boyanır ve titreşir, altında yüzde; hepsi inince dalga kabarır, ekran açılır.
const WAVE_N = 28;
const WAVE_SHAPE = Array.from({ length: WAVE_N }, (_, i) => 0.35 + 0.65 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.7)));
export function EnLoad() {
  const wave = useRef(null);
  const pct = useRef(null);
  const [out, setOut] = useState(false);
  useEffect(() => {
    let p = 0;
    let done = 0;
    let raf = 0;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const tick = (now) => {
      const want = loadProgress();
      p += (want - p) * 0.12;
      if (want === 1 && p > 0.99) p = 1;
      const on = Math.round(p * WAVE_N);
      const s = now / 1000;
      const bars = wave.current?.children || [];
      for (let i = 0; i < bars.length; i++) {
        const lit = i < on;
        let h = lit ? WAVE_SHAPE[i] * (reduce ? 1 : 0.6 + 0.4 * Math.sin(s * 6 + i * 0.8)) : 0.18;
        if (done) h = Math.min(1, WAVE_SHAPE[i] * (1 + Math.max(0, 1 - (now - done) / 400) * 0.8));
        bars[i].style.height = `${Math.max(14, h * 100)}%`;
        bars[i].style.backgroundColor = lit ? "#ffe14d" : "rgba(255,255,255,.16)";
      }
      if (pct.current) pct.current.textContent = done ? tr("Hazır") : `${Math.round(p * 100)}%`;
      wave.current?.setAttribute("aria-valuenow", String(Math.round(p * 100)));
      if (!done && p === 1) {
        done = now;
        setTimeout(() => setOut(true), 150);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div role="status" aria-label={tr("Velora English hazırlanıyor")} className={`${enHead.variable} fixed inset-0 z-[55] grid place-items-center bg-[#0b0b0c] text-[#f4f4f5]`}>
      <div className={`-mt-[8vh] flex flex-col items-center gap-[18px] transition-[opacity,transform] duration-[450ms] ${out ? "scale-[1.06] opacity-0" : ""}`}>
        <svg viewBox="18 18 64 68" width={92} height={98} aria-hidden="true">
          <defs>
            <mask id="enl-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
              <rect width="100" height="100" fill="#fff" />
              <path d={MARK_V} fill="#000" />
            </mask>
          </defs>
          <circle {...MARK_DISC} transform="rotate(-90 50 52)" className="enl-ring" fill="none" stroke="#d4ff3a" strokeWidth="2.4" />
          <g className="enl-disc">
            <circle {...MARK_DISC} fill="#d4ff3a" mask="url(#enl-cut)" />
          </g>
        </svg>
        <p className="enl-up flex items-baseline gap-2 text-[1.75rem] font-semibold [animation-delay:1s]">
          Velora <b className="font-[family-name:var(--en-font)] font-extrabold text-[#ffe14d]">English</b>
        </p>
        <div ref={wave} role="progressbar" aria-label={tr("Sesler hazırlanıyor")} aria-valuemin={0} aria-valuemax={100} className="enl-up flex h-[34px] items-center gap-[3px] [animation-delay:1.2s]">
          {WAVE_SHAPE.map((_, i) => (
            <i key={i} className="block h-[18%] w-1 rounded-[3px] bg-white/16 transition-[background-color] duration-200" />
          ))}
        </div>
        <p ref={pct} className="enl-up min-h-[1.2em] text-[0.75rem] font-bold tracking-[.16em] text-[#a1a1aa] tabular-nums [animation-delay:1.3s]">
          0%
        </p>
      </div>
    </div>
  );
}

// Türkçesi gösterilen örnekte ipucu (Seyhun 2026-12-02, örnek /mnt/project-files/ingilizce-ornekler/ipucu.html): gri boş kutu yerine
// sağda soru baloncuğu; basınca kalıbın İngilizce başı küçük balonda (yerleşim kaymaz), cümlenin tamamı değil.
const hintOf = (item) => String(item.parts?.[0]?.t || item.en.split(" ").slice(0, 3).join(" ")).trim();

// Örnek çalıştırma (Örnekler ve Pratik aynı parçayı kullanır; Seyhun 2026-12-01 "butonlar aynı olmalı", örnek
// /mnt/project-files/ingilizce-ornekler/akis-2.html onaylandı). Her örnek açılınca okunur (önce Türkçesi olanlar okunmaz).
// Söylenecekken yalnız Konuş; doğruysa yeşil Devam; yanlışsa doğrusu yazılır ve okunur, Konuş ya da Atla. Atlanan tamamlanmış
// sayılmaz (turuncu nokta): sıra bitince atlananlar "Tekrar · N kaldı" ile yeniden gelir; hepsi doğru söylenince onFinish.
// items: [{ key, en, tr, part, parts, hidden, pic? }]; done: önceden biten key'ler; onDone(key): doğru söylendi.
export function ExampleRun({ items, done: done0, pic: pic0, at = null, label = "", onClose, onDone, onFinish }) {
  const n = items.length;
  const [done, setDone] = useState(() => new Set(done0));
  const [skipped, setSkipped] = useState(() => new Set());
  const [order, setOrder] = useState(() => items.filter((x) => !done0.has(x.key)).map((x) => x.key));
  const [pos, setPos] = useState(0);
  const [pass, setPass] = useState(1);
  const [res, setRes] = useState(null); // { ok, heard } | { err }
  const [listening, setListening] = useState(false);
  const [tipAt, setTipAt] = useState(""); // ipucunun açık olduğu örnek (tok)
  const lvRef = useRef(null);
  const micAct = useRef(null);
  const mic = useEnMic({ onFail: (m) => setRes({ err: m }), onLong: () => micAct.current?.(), levelRef: lvRef });
  const key = order[pos];
  const item = items.find((x) => x.key === key) || items[0];
  // Sonuç geldiğinde kişi başka örneğe geçmişse eski cümle okunmaz
  const atRef = useRef("");
  const tok = `${pass}:${pos}`;
  useEffect(() => {
    atRef.current = tok;
  }, [tok]);
  // Açılan örnek hemen okunur (önce Türkçesi olan hariç)
  useEffect(() => {
    if (item && !item.hidden) sayEn(item.en);
  }, [tok]); // eslint-disable-line react-hooks/exhaustive-deps

  const st = listening || mic.state === "stopping" ? "wait" : mic.state === "opening" ? "open" : mic.rec ? "rec" : "idle";
  const speak = async () => {
    micAct.current = speak;
    if (listening || mic.state === "opening" || mic.state === "stopping") return;
    if (!mic.on) {
      primeEn();
      setRes(null);
      return mic.start();
    }
    const t = tok;
    const en = item.en;
    setListening(true);
    try {
      const blob = await mic.stop();
      if (atRef.current !== t) return;
      if (!blob) return setRes({ err: tr("Sesini duyamadım. Bas, cümleyi söyle, sonra yeniden bas.") });
      const r = await hearSay(en, blob);
      if (atRef.current !== t) return;
      setRes({ ok: r.ok, heard: r.heard });
      if (!r.ok || item.hidden) sayEn(en);
    } catch (e) {
      if (atRef.current === t) setRes({ err: e.message || tr("Dinleyemedim, tekrar dene.") });
    } finally {
      setListening(false);
    }
  };
  const go = (doneNow) => {
    mic.cancel();
    stopEn();
    primeEn();
    setRes(null);
    if (pos + 1 < order.length) return setPos(pos + 1);
    const left = items.filter((x) => !doneNow.has(x.key)).map((x) => x.key);
    if (!left.length) return onFinish?.(doneNow);
    setOrder(left);
    setPos(0);
    setPass((p) => p + 1);
  };
  const next = () => {
    const d = new Set([...done, key]);
    setDone(d);
    setSkipped((s) => new Set([...s].filter((k) => k !== key)));
    onDone?.(key);
    go(d);
  };
  const skip = () => {
    setSkipped((s) => new Set([...s, key]));
    go(done);
  };
  if (!item) return null;
  const right = res?.ok === true;
  const wrong = res?.ok === false;
  const show = !item.hidden || right || wrong;
  const tip = tipAt === tok; // ipucu balonu yalnız açıldığı örnekte
  const idx = items.indexOf(item);
  const left = order.length - pos;
  return (
    <Frame
      pic={item.pic || pic0}
      at={at}
      mid={pass > 1 ? tr("Tekrar") : `${label ? `${tr(label)} · ` : ""}${idx + 1}/${n}`}
      onClose={() => (mic.cancel(), stopEn(), onClose?.())}
      foot={
        right ? (
          <button type="button" onClick={next} className="h-16 flex-1 whitespace-nowrap rounded-full bg-[#3ddc84] text-[1.0625rem] font-bold text-[#06210f] active:scale-[.98] md:h-[4.5rem]">
            {tr("Devam")}
          </button>
        ) : (
          <>
            {(wrong || res?.err) && st === "idle" && (
              <button type="button" onClick={skip} className="h-16 shrink-0 whitespace-nowrap rounded-full bg-white/12 px-6 text-[1.0625rem] font-semibold text-white/85 active:scale-[.97] md:h-[4.5rem]">
                {tr("Atla")}
              </button>
            )}
            <SpeakPill st={st} label={pillLabel(st)} lvRef={lvRef} onClick={speak} />
          </>
        )
      }
    >
      <div key={`${tok}`} className="flex animate-[pop_.25s_ease-out] flex-col gap-3">
        {pass > 1 && <span className="w-fit rounded-full bg-[#ffa94d]/16 px-3 py-1 text-[0.75rem] font-bold tracking-[.06em] text-[#ffa94d]">{tr("TEKRAR · {n} KALDI", { n: left })}</span>}
        {wrong && <p className="text-[0.95rem] font-semibold leading-snug text-[#ff8a7a]">Sen: {res.heard}</p>}
        {show ? (
          <>
            <SayLine
              say={item.en}
              parts={item.parts}
              after={right && <Icon name="check" className="ml-2 inline size-[0.8em] align-[-0.05em] text-[#3ddc84]" />}
              className="text-balance font-[family-name:var(--en-font)] text-[1.75rem] font-extrabold leading-[1.15] tracking-[-.01em] [text-shadow:0_2px_18px_rgba(0,0,0,.6)] md:text-[2.6rem]"
            />
            <TrLine text={item.tr} part={item.part} className="text-[1rem] leading-snug text-white/62 md:text-[1.2rem]" />
          </>
        ) : (
          <>
            <div className="relative flex items-start gap-3">
              <p className="min-w-0 flex-1 text-balance font-[family-name:var(--en-font)] text-[1.5rem] font-extrabold leading-[1.15] md:text-[2.2rem]">{item.tr}</p>
              <button
                type="button"
                onClick={() => setTipAt(tip ? "" : tok)}
                aria-label={tip ? tr("İpucunu kapat") : tr("İpucu")}
                aria-expanded={tip}
                className={`mt-0.5 grid size-10 shrink-0 place-items-center rounded-full active:scale-95 ${tip ? "bg-[#ffe14d] text-[#1a1505]" : "bg-white/14 text-white"}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="size-[1.15rem]" aria-hidden="true">
                  <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
                  <path d="M9.8 9.6a2.3 2.3 0 0 1 4.4 1c0 1.5-2.2 1.9-2.2 3.1M12 16.6h.01" />
                </svg>
              </button>
              {tip && (
                <span role="status" className="absolute bottom-[calc(100%+0.625rem)] right-0 max-w-full whitespace-nowrap rounded-[14px] bg-white px-3 py-2 font-[family-name:var(--en-font)] text-[1rem] font-bold text-[#111] shadow-[0_6px_20px_rgba(0,0,0,.35)] after:absolute after:-bottom-1.5 after:right-3.5 after:size-3 after:rotate-45 after:rounded-[2px] after:bg-white md:text-[1.15rem]">
                  <b className="text-[#0b7285]">{hintOf(item)}</b> …{/\?\s*$/.test(item.en) ? "?" : ""}
                </span>
              )}
            </div>
          </>
        )}
        {res?.err && <p className="text-[0.95rem] font-semibold leading-snug text-[#ff8a7a]">{tr(res.err)}</p>}
        <Dots n={n} at={idx} ok={new Set([...done].map((k) => items.findIndex((x) => x.key === k)))} skip={new Set([...skipped].map((k) => items.findIndex((x) => x.key === k)))} />
      </div>
    </Frame>
  );
}

// c: kalıp; deck; today; topic: üstte görünen konu; onSave(right) → Promise; onNext(): sıradaki kalıp; onOpen(id): başka kalıp;
// onMenu(): ⋯; onSkip(): Geç. Hatırla bitince sonuç kaydedilir (sayfa kalıbı sabitler, sıradaki kalıba kendiliğinden geçmez) ve
// dördüncü adım Konuş açılır (Atla ile doğrudan sonuç); konuşma kapanınca sonuç ekranı.
// onBack(): bölüm sayfasına (yoksa ana sayfa); title: bölümün adı (2026-11-26 bölümler)
// onExDone(list): doğru söylenen örneklerin sırası (destede kaydedilir; kalıp yeniden açılınca kalanlardan başlar, Seyhun 2026-12-01)
export function ChunkStudy({ c, deck, today, topic, orgId, onSave, onExDone, onNext, onOpen, onMenu, onSkip, onBack, title = tr("Kalıplar") }) {
  const n = c.fills.length;
  const [done, setDone] = useState(() => new Set(exDoneList(deck, c.id).filter((i) => i < n))); // doğru söylenen örnekler
  const [phase, setPhase] = useState("intro"); // intro · load · ex · exdone · recall · talk · done
  const [miss, setMiss] = useState(false);
  const [saved, setSaved] = useState(null); // { right }
  const [heard, setHeard] = useState(null); // Hatırla: { ok, heard } | { err }
  const [listening, setListening] = useState(false);
  const pic = usePic(orgId, c.id);
  const say0 = fillText(c, c.fills[0]);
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
  const mic = useEnMic({ onFail: (m) => setHeard({ err: m }), onLong: () => micAct.current?.(), levelRef: lvRef });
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
  const st = listening || mic.state === "stopping" ? "wait" : mic.state === "opening" ? "open" : mic.rec ? "rec" : "idle";

  // Örnekler: Velora English yüklemesi (sesler ve animasyon iner), sonra ilk örnek açılır ve hemen okunur
  const items = useMemo(() => c.fills.map((f, i) => ({ key: i, en: fillText(c, f), tr: f[2], part: f[1], parts: lineOf(c, f), hidden: i >= hideFrom })), [c, hideFrom]);
  const live = useRef(true);
  useEffect(() => () => void (live.current = false), []);
  const start = () => {
    mic.cancel();
    stopEn();
    primeEn();
    if (done.size >= n) return setPhase("exdone");
    setPhase("load");
    prepareEn(items.filter((x) => !done.has(x.key)).map((x) => x.en), pic.vid).then(() => live.current && setPhase("ex"));
  };
  const toIntro = () => (mic.cancel(), stopEn(), setPhase("intro"));

  if (phase === "load") return <EnLoad />;

  if (phase === "ex")
    return (
      <ExampleRun
        items={items}
        done={done}
        pic={pic}
        at={1}
        onClose={toIntro}
        onDone={(k) => {
          const next = new Set([...done, k]);
          setDone(next);
          onExDone?.([...next].sort((x, y) => x - y));
        }}
        onFinish={() => setPhase("exdone")}
      />
    );

  if (phase === "exdone")
    return (
      <Frame
        solid
        at={1}
        mid={`2/${STEPS.length}`}
        onClose={toIntro}
        foot={
          <button type="button" onClick={() => (setHeard(null), setPhase("recall"))} className="h-[3.6rem] flex-1 whitespace-nowrap rounded-full bg-[#3ddc84] text-[1.0625rem] font-bold text-[#06210f] active:scale-[.98]">
            {tr("Hatırla")}
          </button>
        }
      >
        <b className="font-[family-name:var(--en-font)] text-[2rem] font-extrabold leading-[1.1]">{n} örnek tamam</b>
        <Dots n={n} at={-1} ok={done} />
      </Frame>
    );

  if (phase === "recall") {
    const answered = heard && typeof heard.ok === "boolean";
    const wrong = answered && !heard.ok;
    const skip = () => (mic.cancel(), finish(false, false)); // atlanan kalıp yarın yeniden gelir
    const talk = () => (mic.cancel(), finish(!miss, true));
    return <Altyazi {...{ pic, say0, tr: c.fills[0][2], heard, answered, wrong, st, lvRef, onMic: wrong ? again : tapMic, onClose: toIntro, onSkip: skip, onTalk: talk }} />;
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
    <Button variant="icon" size="sm" aria-label={tr("Konular ve listeler")} onClick={onMenu} className="!text-white/50">
      <Icon name="more" className="size-5" />
    </Button>
  );

  if (phase === "done" && saved) {
    const cs = chunkState(deck, c.id);
    return (
      <>
        {top(back, <b className="font-semibold text-white/88">{title}</b>, menuBtn)}
        <Steps at={3} className="pt-4" />
        <section aria-label={tr("Sonuç")} className="relative flex flex-1 flex-col justify-center py-6">
          <b className={`bg-clip-text text-[3.25rem] font-extrabold leading-none tracking-[-.03em] text-transparent ${GRAD}`}>{saved.right ? tr("Kalıp tamam") : tr("Az kaldı")}</b>
          <p className="mt-3 text-[1.0625rem] leading-snug text-white/65">
            {saved.right ? tr("Bu kalıpla {n} yeni ifade öğrendin. ", { n: n }) : tr("Hatırlarken karıştı. ")}
            {cs?.st === "known" ? tr("Artık öğrendiklerinde.") : cs?.due ? dueSay(cs.due, today) : ""}
          </p>
          <div className="mt-6 grid grid-cols-3 gap-2.5">
            {[
              [stats.known + stats.study, tr("kalıp")],
              [stats.words, tr("ifade")],
              [tr("{n} gün", { n: stats.days }), tr("üst üste")],
            ].map(([v, l]) => (
              <div key={l} className="rounded-[1.1rem] bg-white/6 p-3.5">
                <b className="block text-[1.5rem] font-bold tabular-nums">{v}</b>
                <small className="text-[0.8125rem] text-white/50">{l}</small>
              </div>
            ))}
          </div>
          {due.length > 0 && (
            <>
              <h2 className="mb-1 mt-8 text-[0.78rem] font-semibold tracking-[.06em] text-white/42">{tr("BUGÜN TEKRAR")}</h2>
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
            {tr("Konuş")}
          </Button>
          <Button variant="secondary" full={false} onClick={onNext} className={GO}>
            {tr("Sıradaki kalıp")}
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
      <section aria-label={tr("Başla")} className={`${enHead.variable} relative flex flex-1 flex-col justify-center gap-4 py-6`}>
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
          {tr("Geç")}
        </Button>
        <Button variant="secondary" full={false} onClick={start} className={`whitespace-nowrap ${GO}`}>
          {done.size >= n ? tr("Hatırla") : done.size > 0 ? tr("Devam et · {n}/{m}", { n: done.size + 1, m: n }) : tr("Başlayalım")}
        </Button>
      </footer>
    </>
  );
}

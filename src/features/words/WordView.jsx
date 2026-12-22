"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";
import { release, silentWav } from "@/features/speech/TtsProvider";
import { authFetch } from "@/lib/authFetch";
import { playbackMark } from "@/lib/speech/playback";
import { trOnly as tr } from "@/lib/i18n";

// Şu an okunan satır (Seyhun 2026-11-30: "seslendirme animasyonları belli olması lazım"): { text, p (0..1), on }.
// SayLine çalarken çizgileri dalgalandırır, okunan kelimeyi renklendirir.
let now = { text: "", p: 0, on: false };
const subs = new Set();
const put = (x) => {
  now = { ...now, ...x };
  subs.forEach((f) => f());
};
let raf = 0;
function follow(a, id) {
  cancelAnimationFrame(raf);
  const tick = () => {
    if (id !== job) return;
    if (a.paused) return put({ on: false }); // bitti ya da durduruldu
    if (a.duration > 0) put({ p: Math.min(1, a.currentTime / a.duration) });
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
const sub = (f) => (subs.add(f), () => subs.delete(f));
const OFF = { text: "", p: 0, on: false };
// Okunan satır: { text, p, on }; sunucuda (SSR) hep kapalı
export const useEnPlaying = () => useSyncExternalStore(sub, () => now, () => OFF);

// Telefonun İngilizce sesi (sunucu sesi yoksa ya da gelmezse)
function device(text) {
  try {
    const s = window.speechSynthesis;
    if (!s || !text) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 0.9;
    const v = s.getVoices().find((x) => /^en[-_]US/i.test(x.lang)) || s.getVoices().find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    const id = job;
    u.onboundary = (e) => id === job && put({ p: Math.min(1, (e.charIndex + (e.charLength || 1)) / text.length) });
    u.onend = u.onerror = () => id === job && put({ on: false, p: 1 });
    s.speak(u);
  } catch {
    put({ on: false });
  }
}

// İngilizce satırı okur (Seyhun 2026-10-26: "İngilizce her şeyi duyabiliyor olmamız lazım, tıklayarak"): önce sunucudaki
// doğal İngilizce ses (/api/tts lang "en": Gemini-TTS, olmazsa Chirp; satırlar sunucuda saklanır, cache: true), aynı satır ikinci kez sorulmaz (bellekte); anahtar yoksa ya da
// 8 sn'de gelmezse telefonun sesi. iPhone'da ses öğesi dokunuş anında sessiz sesle açılır, sonra gelen ses çalabilir.
let el = null;
let server = true;
let job = 0;
const got = new Map();
// Dokunuşta çağrılır: ses öğesi iPhone'da açılır, sonradan (yapay zeka cevabı gelince) okunan ses çalabilir
export function primeEn() {
  if (el || typeof Audio === "undefined") return;
  el = new Audio();
  el.src = silentWav();
  el.play().catch(() => {});
}
// Mikrofon açılmadan önce: okunan İngilizce susar, yolda olan okuma da çalmaz (kayda girmesin; iPhone'da çalma biter bitmez
// açılan mikrofon ses vermeyebiliyor, bu yüzden susturma anı işaretlenir, mikrofon kısa bir an bekler)
export function stopEn() {
  job += 1;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* yok */
  }
  if (el && !el.paused) {
    el.pause();
    playbackMark();
  }
  if (now.on) put({ on: false });
}
// Sırada okunacak satırların sesini önceden ister (Seyhun 2026-12-01 "seslendirme gecikmeli geliyor"): sayEn aynı satırda beklemez
export function preloadEn(texts) {
  if (!server || typeof window === "undefined") return;
  for (const x of texts || []) {
    const t = clean(x);
    if (t && !got.has(t)) fetchEn(t);
  }
}
// Velora English yüklemesi (Seyhun 2026-12-01): örneklerin sesi ve kalıbın animasyonu inene kadar bekler (en çok 8 sn, en az 1,3 sn
// marka görünsün), sonra ilk örnek bekletmeden okunur. Hata olursa da açılır; okunurken yeniden istenir.
// İlerleme (0-1): yükleme ekranındaki ses dalgası (ChunkStudy.EnLoad) her karede buradan okur (Seyhun 2026-12-02 "dolduğunu
// göstersin"); en az 1,3 sn (logo çizimi biter), hepsi inince 0,45 sn "Hazır" (dalga kabarır, ekran açılır).
let loadP = 0;
export const loadProgress = () => loadP;
export function prepareEn(texts, vid = "") {
  if (typeof window === "undefined") return Promise.resolve();
  loadP = 0;
  preloadEn(texts);
  const waits = (texts || []).map((x) => got.get(clean(x))).filter(Boolean).map((p) => p.catch(() => {}));
  if (vid)
    waits.push(
      new Promise((ok) => {
        const v = document.createElement("video");
        v.muted = true;
        v.preload = "auto";
        v.playsInline = true;
        v.oncanplaythrough = v.onloadeddata = v.onerror = () => ok();
        v.src = vid;
        v.load();
      }),
    );
  let n = 0;
  const all = waits.length;
  waits.forEach((w) => w.then(() => (n += 1, (loadP = Math.max(loadP, n / all)))));
  const min = new Promise((ok) => setTimeout(ok, 1300));
  const max = new Promise((ok) => setTimeout(ok, 8000));
  return Promise.all([min, Promise.race([Promise.all(waits), max])]).then(() => {
    loadP = 1;
    return new Promise((ok) => setTimeout(ok, 450));
  });
}
const clean = (text) => String(text || "").replace(/\s+/g, " ").trim().slice(0, 400);
// Cihazdaki kalıcı ses önbelleği (Seyhun 2026-12-18 "yeniden açınca ses gelmiyor"): önceden okunan sesler yalnız bellekteydi,
// uygulama kapanınca gidiyor, her açılışta sunucudan yeniden isteniyordu (yavaşsa 8 sn sonra telefonun sesine düşüyor, iPhone'da
// dokunuşsuz o da çalmıyordu). Artık her İngilizce satırın sesi Cache Storage'da ("en-tts", service worker yeni sürümde silmez)
// saklanır: bir kez inen cümle bir daha sunucuya gitmeden ve internetsiz okunur. En çok EN_MAX satır, eskiler atılır.
export const EN_CACHE = "en-tts";
const EN_MAX = 1500;
const keyOf = (t) => `/__en-tts/${encodeURIComponent(t)}`;
async function fromDevice(t) {
  try {
    const c = await caches.open(EN_CACHE);
    const r = await c.match(keyOf(t));
    return r ? URL.createObjectURL(await r.blob()) : null;
  } catch {
    return null;
  }
}
async function toDevice(t, blob) {
  try {
    const c = await caches.open(EN_CACHE);
    await c.put(keyOf(t), new Response(blob, { headers: { "content-type": blob.type || "audio/mpeg" } }));
    const keys = await c.keys();
    for (const k of keys.slice(0, Math.max(0, keys.length - EN_MAX))) await c.delete(k);
  } catch {
    /* depolama yok ya da dolu: yalnız bu oturumda bellekte kalır */
  }
}
function fetchEn(t) {
  const url = fromDevice(t).then((hit) => {
    if (hit) return hit;
    const ctrl = new AbortController();
    // Sunucu sesi ilk kez üretiyorsa (Gemini) 8 sn yetmeyebiliyordu; 15 sn bekler
    const timer = setTimeout(() => ctrl.abort(), 15000);
    return authFetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: t, lang: "en", rate: 0.95, cache: true }), signal: ctrl.signal })
      .then(async (r) => {
        if (r.status === 501) server = false;
        if (!r.ok) throw new Error(String(r.status));
        const blob = await r.blob();
        toDevice(t, blob);
        return URL.createObjectURL(blob);
      })
      .finally(() => clearTimeout(timer));
  });
  got.set(t, url);
  if (got.size > 80) got.delete(got.keys().next().value);
  url.catch(() => got.delete(t));
  return url;
}
export function sayEn(text) {
  const t = clean(text);
  if (!t || typeof window === "undefined") return;
  const id = ++job;
  put({ text: t, p: 0, on: true });
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* yok */
  }
  if (!server || typeof Audio === "undefined") return device(t);
  if (!el) {
    el = new Audio();
    const s = silentWav();
    el.src = s;
    el.play().catch(() => {});
  } else el.pause();
  const a = el;
  const url = got.get(t) || fetchEn(t);
  url.then(
    (u) => {
      if (id !== job) return;
      a.onended = () => (playbackMark(), release(a), id === job && put({ on: false, p: 1 }));
      a.src = u;
      a.play().then(
        () => follow(a, id),
        () => device(t),
      );
    },
    () => id === job && device(t),
  );
}

// Kelime ya da cümle: İngilizcesi (dinle), türü, Türkçesi, örnek cümle ve Türkçesi (dokununca okunur).
// Kelime kartı (WordCard) ve İngilizce sayfası aynı görünümü kullanır; cümlede yazı biraz küçük, alt satıra iner.
export function WordView({ w }) {
  const phrase = w.kind === "phrase" || w.type === "cümle";
  return (
    <>
      <div className="mt-1 flex items-center gap-2">
        <b className={`min-w-0 font-bold leading-tight tracking-tight ${phrase ? "text-[1.1875rem]" : "truncate text-[1.375rem]"}`}>{w.en}</b>
        <button type="button" onClick={() => sayEn(w.en)} aria-label={tr("Dinle")} className="grid size-8 shrink-0 place-items-center rounded-full bg-acc/10 text-acc">
          <Icon name="volume" className="size-4" />
        </button>
        {!phrase && <span className="ml-auto shrink-0 rounded-md bg-line/70 px-1.5 text-[0.6875rem] font-semibold text-mut">{w.type}</span>}
      </div>
      <p className="mt-0.5 text-[0.9375rem] font-semibold text-acc">{w.tr}</p>
      {w.ex && (
        <button type="button" onClick={() => sayEn(w.ex)} className="mt-2.5 block w-full border-l-2 border-acc/40 pl-3 text-left">
          <span className="block text-[0.9375rem] italic leading-snug">{w.ex}</span>
          <span className="mt-0.5 block text-[0.8125rem] leading-snug text-mut">{w.exTr}</span>
        </button>
      )}
    </>
  );
}

"use client";

import { useSyncExternalStore, useMemo, useState, useEffect, useRef } from "react";
import { fillData } from "./sonuclar";
import { bestOffset, raceTime, planStartMs, apText, raceName, dirShort } from "@/lib/raceLive";
import { groupColor } from "@/lib/roundScore";
import { flagSvg } from "@/lib/raceSignals";
import { BG_PHOTO } from "./bgPhoto";
import { useInAppBack } from "./InAppBack";
import { VeloraGlyph } from "@/components/ui/AppLogo";
import { ytSrc, screenUrl, whoBySail, shortName, whoOf, officialFor, manualFinish, standings, nowPos, gapAt, markName } from "@/lib/raceRounds";
import { liveUrl } from "@/lib/raceCams";
import { selCard, cleanCourse, ORSA_M, cardType } from "@/lib/raceCourse";
import { expWind } from "./program";
import { sceneSvg } from "@/lib/courseScene";
import { cardOf } from "@/lib/courseCard";
import Link from "next/link";

// Herkese açık canlı yarış ekranı (/canli/<yarış>, Seyhun 2026-11-01; yayın görünümü 2026-11-02 SailGP örneği, project-files/samandira-donus/yayin4).
// Arka plan tam ekran: ekranda canlı yayın ya da tekrar varsa video, yoksa deniz zemini. Üstüne köşelerde ince paneller (Backdrop, Panel…):
// sol üst günün yarışının sıralaması (sıra, yelken, kısa ad, kulüp kısaltması; dokununca şamandıra şamandıra tam tablo), üst orta yarış adı + mesaj
// ("2. şamandıra lideri", tehir), sağ üst parkur, sol alt rüzgâr, alt orta sayaç ve bayraklar, sağ alt sıradaki start + genel ilk 5.
// Üç evre (lib/raceLive.js livePhase): yarış öncesi (bugünün startları, ilk start'a geri sayım, günün rüzgâr tahmini), yarış, gün sonu (yarışlar, birinciler, genel).
// Grup grup yarışta (Mavi, Sarı…) startın grubu ve aynı yarışın diğer grupları. Resmî sonuç (PDF) gelince liste ondan. Önceki yarışlar ?y=<start>.
const POLL = 4000;

export const GONE_MS = 6000;

// kaldırılan yarışın linki bu kadar sonra /canli sayfasına geçer
const pad = (n) => String(n).padStart(2, "0");

const clockOf = (sec) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
};

export const hmOf = (iso) => (iso ? new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "");

export const dayText = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) : "");

export const trDay = (ms) => new Date(ms + 3 * 3600e3).toISOString().slice(0, 10);

// Türkiye günü (sunucudaki gibi)
// Ekranın günü: sunucu "yeni güne geçer" saatinden sonra yarını gönderir (data.see)
export const seeDay = (data, ms) => (data?.see && data.see > trDay(ms) ? data.see : trDay(ms));

// Sunucudan gelen her alan eksik olabilir (Seyhun 2026-11-02 çökme "reading 'status'"): ekranın okuduğu alanlar boş değerle doldurulur

// Logo kaldırıldı (Seyhun 2026-11-01 "herkese açık sayfadaki logoyu da kaldır"); başlık en solda
// Son veri bu tarayıcıda saklanır (Seyhun 2026-11-03 "loading mantığı yanlış"): yarış yeniden açılınca ekran hemen son haliyle gelir,
// arkadan tazelenir; ilk açılışta yalnız yarışın adı (listeden) ve ince yükleme çizgisi, sahte yerleşim yok
const cacheKey = (id) => `lv-data:${id}`;

export const PRE_KEY = (id) => `lv-pre:${id}`;

const subNoop = () => () => {};

// sessionStorage'daki kayıt (sunucuda boş; etki içinde setState yok)
export function useStored(key) {
  const raw = useSyncExternalStore(
    subNoop,
    () => {
      try {
        return key ? sessionStorage.getItem(key) : null;
      } catch {
        return null;
      }
    },
    () => null,
  );
  return useMemo(() => {
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [raw]);
}

const dropStore = (k) => {
  try {
    sessionStorage.removeItem(k);
  } catch {
    /* özel pencere */
  }
};

const writeStore = (k, v) => {
  try {
    sessionStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* yer yok, özel pencere: önbelleksiz sürer */
  }
};

export function useData(id, y) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [gone, setGone] = useState(false);
  const skew = useClockSync(!!id);
  useEffect(() => {
    if (!id) return undefined; // örnek yarış (/canli/ornek) sunucuya sormaz
    let on = true;
    let t = 0;
    const load = async () => {
      clearTimeout(t);
      if (document.hidden) return (t = setTimeout(load, POLL));
      try {
        const res = await fetch(`/api/canli?id=${encodeURIComponent(id)}${y ? `&y=${encodeURIComponent(y)}` : ""}`, { cache: "no-store" });
        const j = await res.json().catch(() => ({}));
        if (!on) return;
        // Yarım/boş yanıt (yayın sırasında eski sürüm, kesilen bağlantı) ekranı çökertmez: race yoksa hata sayılır, plan her zaman dolu
        if (res.ok && j?.race) {
          setData(fillData(j));
          setGone(false);
          setErr("");
          if (!y) writeStore(cacheKey(id), j);
        } else if (res.status === 404 && j?.error === "yok") {
          // Yarış silinmiş ya da ekranı kapalı (Seyhun 2026-11-03 "sildim ama link hâlâ çalışıyor"): tarayıcıdaki son kopya da
          // silinir, ekranda eski veri kalmaz; "Bu yarış kaldırıldı" sayfası çıkar
          dropStore(cacheKey(id));
          setData(null);
          setGone(true);
          setErr("yok");
        } else setErr(j?.error || "fail");
      } catch {
        if (on) setErr((e) => e || "net");
      }
      if (on) t = setTimeout(load, POLL);
    };
    load();
    const vis = () => !document.hidden && load();
    document.addEventListener("visibilitychange", vis);
    return () => {
      on = false;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [id, y]);
  // sunucu yanıtı gelene kadar önbellekteki son veri
  const cached = useStored(id && !y ? cacheKey(id) : "");
  const fromCache = useMemo(() => (cached?.race ? fillData(cached) : null), [cached]);
  return { data: gone ? null : data || fromCache, err, skew };
}

// Saat eşleme (Seyhun 2026-11-02 "sayılar şaşıyor, 57 56 57 55"): eskiden her 4 sn'lik veri yanıtındaki sunucu saati farkı
// yeniden alınıyordu; yanıt CDN önbelleğinden 2-4 sn eski gelebildiği için fark her seferinde değişiyor, sayaç geri gidiyordu.
// Şimdi yayın saatleri gibi (NTP): önbelleksiz ayrı saat isteği (?saat=1), 3 deneme, en kısa gidiş-dönüşlü olanın ortası alınır;
// 10 dakikada bir tazelenir, ufak farkta (< 0,5 sn) dokunulmaz. Sayaç cihaz saatine değil tekdüze saate (performance.now) bağlı:
// cihazın saati değişse de geri gitmez. Start, bitiş gibi anlar veriyle bir kez gelir; saniyeler cihazda sayılır.
const mono = () => (typeof performance !== "undefined" && performance.timeOrigin ? performance.timeOrigin + performance.now() : Date.now());

function useClockSync(on) {
  const off = useRef(0);
  const synced = useRef(false);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    let t = 0;
    const sync = async () => {
      const samples = [];
      for (let i = 0; i < 3 && live; i++) {
        try {
          const t0 = mono();
          const res = await fetch(`/api/canli?saat=1&r=${Math.random().toString(36).slice(2)}`, { cache: "no-store" });
          const j = await res.json();
          samples.push({ t0, t1: mono(), server: +j.now });
        } catch {
          /* ağ yoksa eski fark kalır */
        }
      }
      const b = bestOffset(samples);
      if (live && b && (!synced.current || Math.abs(b.off - off.current) >= 500)) off.current = b.off;
      if (b) synced.current = true;
      if (live) t = setTimeout(sync, synced.current ? 10 * 60e3 : 15e3);
    };
    sync();
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [on]);
  return off;
}

// Uygulama içinde bu telefonun sayacı (Seyhun 2026-11-05 "başlatıyorum, yukarıdaki geri sayım daha geç başlıyor; kendi içimizde gecikmesiz"):
// Yayın / Start penceresi sayacı telefonda yazar (training/Countdown "sa-sayac"), buluta sonra gider. Bu yarışın sayacıysa ve buluttakinden eski
// değilse ekran onu kullanır; saat sunucu saatine çevrilir (skew). Herkese açık linkte hep buluttaki
const LOC_KEY = "sa-sayac";

const locSub = (f) => {
  window.addEventListener(LOC_KEY, f);
  window.addEventListener("storage", f);
  return () => (window.removeEventListener(LOC_KEY, f), window.removeEventListener("storage", f));
};

const locRaw = () => {
  try {
    return localStorage.getItem(LOC_KEY) || "";
  } catch {
    return "";
  }
};

export function useLocalTimer(skew, id, on, remote) {
  const raw = useSyncExternalStore(locSub, locRaw, () => "");
  const k = skew.current || 0;
  return useMemo(() => {
    if (!on || !raw || !id) return null;
    let t = null;
    try {
      t = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!t || t.own !== `/athletes/races/${id}/yayin` || t.mode !== "start") return null;
    if ((remote?.at || 0) > (t.at || 0) + 5000) return null; // başka cihaz sonradan değiştirdi: buluttaki geçerli
    const sh = (x) => (typeof x === "number" ? x + k : x ?? null);
    return { ...remote, ...t, end: sh(t.end), zero: sh(t.zero), at: t.at };
  }, [raw, id, on, remote, k]);
}

export function useNow(skew, ms = 250) {
  const [now, setNow] = useState(() => mono());
  useEffect(() => {
    const t = setInterval(() => setNow(mono()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return Math.round(now + (skew.current || 0));
}

// Sayaç: start öncesi geri sayım, startan sonra geçen süre, bitince yarışın süresi
// Start dizisindeki bayraklar (Seyhun 2026-11-01): Uyarı'da sınıf bayrağı (Optimist, ILCA 4…), Hazırlık'ta seçilen bayrak (P, I, Z, U, Kara).
// Son dakikada hazırlık bayrağı iner (soluklaşır), startla sınıf bayrağı iner.
// Panel girip çıkarken yumuşak geçiş (Seyhun 2026-11-02 "animasyonla geçiş"): açılınca "in", kapanınca ms boyunca "out", sonra kaldırılır
export function useFade(on, ms = 500) {
  const [gone, setGone] = useState(!on);
  const [prev, setPrev] = useState(on);
  if (on !== prev) {
    setPrev(on);
    if (on) setGone(false);
  }
  useEffect(() => {
    if (on) return undefined;
    const t = setTimeout(() => setGone(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return on ? "in" : gone ? "" : "out";
}

// Sınıf bayrağı (Seyhun 2026-11-02 "mavi grupsa mavi bayrağın üstünde Optimist işareti"): grup renginde zemin, ortada sınıfın işareti
// (beyaz daire içinde; gerçek sınıf işaretleri gelene kadar sade yelken + sınıf kısaltması). Grup yoksa beyaz zemin.
const CLASS_SHORT = (cls) => (/^opti/i.test(cls) ? "OPTİ" : /^ilca\s*(\d)/i.test(cls) ? `ILCA ${/^ilca\s*(\d)/i.exec(cls)[1]}` : String(cls || "").slice(0, 5).toUpperCase());

// Bayrak zemininde okunur yazı/işaret rengi: açık zeminde (sarı, beyaz) koyu, koyuda beyaz
export const inkOn = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return "#fff";
  const n = parseInt(m[1], 16);
  const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? "#111" : "#fff";
};

export function Flag({ kind, cls, down, grp }) {
  const c = `lv-flag${down ? " down" : ""}`;
  if (kind === "cls")
    return (
      <span className={`${c} cls${grp ? " g" : ""}${/^opti/i.test(cls) ? " opti" : ""}`} style={{ background: grp ? groupColor(grp) : "#fff", color: inkOn(grp ? groupColor(grp) : "#fff") }}>
        {/^opti/i.test(cls) ? (
          // Optimist sınıf işareti (Seyhun 2026-11-02 gönderdi, yayin-tasarim/sinif/optimist-isaret.png): halka ve içinden aşağı uzanan I; grup renginin üstünde
          <svg viewBox="10 0 40 40" aria-label="Optimist">
            <circle cx="30" cy="15.4" r="11.2" fill="none" stroke="currentColor" strokeWidth="2.6" />
            <path d="M27.1 14.6 L32.9 14.6 Q31.35 15.4 31.3 16.9 L31.3 35.2 Q31.35 36.6 32.9 37.4 L27.1 37.4 Q28.65 36.6 28.7 35.2 L28.7 16.9 Q28.65 15.4 27.1 14.6 Z" fill="currentColor" />
          </svg>
        ) : (
          <b>{CLASS_SHORT(cls)}</b>
        )}
      </span>
    );
  // İşaret bayrakları (AP, FS, N, P, I, U, Z, Kara…): her yerde Yayın › Bayrak penceresindekiyle aynı çizim (lib/raceSignals flagSvg;
  // Seyhun 2026-11-04 "bayrak butonundaki tehir bayrağını kullanalım, başka yerde farklı olmasın")
  const art = flagSvg(kind);
  return art ? <span className={`${c} art${/^(AP|FS|n\d)$/.test(kind) ? " pen" : ""}`} dangerouslySetInnerHTML={{ __html: art }} /> : null;
}

// Geçersiz startın bayrağı (Seyhun 2026-11-02 "genel geri bayrağı, tehir bayrağı görseli"): Tehir → AP, Genel geri çağırma → 1. tekrar, İptal → N
export const voidFlag = (v) => (/tehir/i.test(v || "") ? "AP" : /genel/i.test(v || "") ? "FS" : /abandone|iptal|İptal/i.test(v || "") ? "N" : "");

// Sayaç: ekranın alt ortasında şerit (SailGP örneğindeki "EVENT WINNER" kutusu gibi): üstte evre ve start saati, ortada büyük sayı,
// altında bayraklar (sınıf, hazırlık) ve dakika adımları. Bekleme evresinde ilk start'a, yarışta start'a / start'tan beri, biten yarışta süre.
export function clockState({ sel, isCur, timer, now, entry, data, today }) {
  let label = "";
  let value = "--:--";
  let rem = null;
  let right = sel?.at ? `Start ${hmOf(sel.at)}` : "";
  const running = timer?.end != null && timer.mode === "start";
  if (isCur && running && now < timer.end) {
    rem = (timer.end - now) / 1000;
    label = "Start'a";
    value = clockOf(Math.ceil(rem));
    right = `Start ${hmOf(new Date(timer.end).toISOString())}`;
  } else if (isCur && timer?.end == null && timer?.left != null && timer.mode === "start") {
    rem = timer.left;
    label = "Durdu";
    value = clockOf(timer.left);
  } else if (isCur && running && !sel?.at) {
    // 0'dan sonra start kaydı henüz yazılmadıysa da sayaçtan ileri sayar, durdurulana kadar (Seyhun 2026-11-01 "geri sayım bitince ileri devam etsin")
    label = "Start'tan beri";
    value = clockOf(Math.min(4 * 3600, (now - timer.end) / 1000));
    right = `Start ${hmOf(new Date(timer.end).toISOString())}`;
    rem = 0;
  } else if (sel?.void) {
    label = sel.void;
    value = "—";
    right = sel.fin ? `${voidShort(sel.void)} ${hmOf(sel.fin)}` : ""; // eski start saati değil (Seyhun 2026-11-02)
  } else if (sel?.fin) {
    label = "Süre";
    value = raceTime(sel) || "--:--";
    right = `${right} · Bitti`;
  } else if (sel?.at) {
    const at = Date.parse(sel.at);
    if (now < at) {
      rem = (at - now) / 1000;
      label = "Start'a";
      value = clockOf(Math.ceil(rem));
    } else {
      label = "Start'tan beri";
      value = clockOf(Math.min(4 * 3600, (now - at) / 1000));
      rem = 0;
    }
  } else if (data) {
    // yarış evresinde start kaydı ve sayaç yoksa: planın ilk start saatine
    const plan = data.plan;
    const ms = planStartMs(plan, today);
    const pick = plan.status === "done" && plan.next ? plan.next : { day: plan.day, at: plan.at };
    const nextDay = pick.day > today;
    const apDown = plan.status === "ap" && plan.ap?.down ? Date.parse(plan.ap.down) : 0;
    if (apDown && apDown > now) {
      // Tehir süresi belliyse inişine geri sayım (Seyhun 2026-11-03 "bir saatlik tehirse bir saat geri sayımda göstermeliyiz")
      rem = (apDown - now) / 1000;
      label = "Tehir inişine";
      value = clockOf(Math.ceil(rem));
      right = apText(plan);
    } else if (ms && ms > now) {
      rem = (ms - now) / 1000;
      label = plan.status === "ap" ? "Ertelenen start'a" : nextDay ? "Yarın ilk start'a" : "İlk start'a";
      value = clockOf(Math.ceil(rem));
      right = plan.status === "ap" ? apText(plan) : `${nextDay ? dayText(pick.day) : "Bugün"} ${pick.at}`;
    } else label = plan.status === "ap" ? "Start ertelendi" : "Start bekleniyor";
  }
  return { label: label || "Start bekleniyor", value, rem, right };
}

// kendi ekranımın varsayılan arkası: aynı fotoğraf bulanık (Backdrop "ph:" + bulanık işareti)
export const BG_DEF = `ph:${BG_PHOTO}#bulanik`;

// Yükleniyor (Seyhun 2026-11-03 "o loading tasarımı yanlış, daha doğru mantıkla"): eski iskelet (sahte sıralama paneli, CANLI rozeti) yarış
// başlamamışken yanlış bir ekran vaat ediyordu. Şimdi: düz zemin, sol üstte geri ve yarışın adı (listeden geldiyse hemen), üstte ince kayan
// çizgi; başka bir şey yok. Daha önce açıldıysa veri önbellekten anında gelir, bu ekran hiç görünmez.
export function LoadSkel({ name = "" }) {
  const inApp = useInAppBack();
  return (
    <div className="lv-skel" role="status" aria-label="Yükleniyor">
      <i className="lv-loadline" />
      <div className="lv-topl">
        {inApp ? (
          <button type="button" className="lv-back lv-backc" aria-label="Geri" onClick={inApp}>
            ‹
          </button>
        ) : null}
      </div>
      {/* Velora yükleme işareti (Seyhun 2026-11-04 "eski kalmış loading alanı yeni Velora tasarımıyla"): ortada V daire, çevresinde dönen ince
          mavi halka, altında yarışın adı (listeden geldiyse hemen) ve "Yayına bağlanılıyor" */}
      <div className="lv-lbrand">
        <span className="ring">
          <VeloraGlyph size={56} />
        </span>
        {name ? <b>{name}</b> : null}
        <small>Yayına bağlanılıyor</small>
      </div>
    </div>
  );
}

export function Sea({ photo = "", blur = false }) {
  return (
    <div className={`lv-sea${photo ? " photo" : ""}${blur ? " blur" : ""}`} aria-hidden="true">
      {photo ? <div className="lv-photo" style={{ backgroundImage: `url(${photo})` }} /> : null}
      <svg viewBox="0 0 1600 900" preserveAspectRatio="none">
        <defs>
          <pattern id="lvw" width="220" height="46" patternUnits="userSpaceOnUse">
            <path d="M0 19 Q40 4 80 19 T160 19" fill="none" stroke="#bfe6f7" strokeWidth="1.6" opacity=".5" />
            <path d="M0 34 Q40 19 80 34 T160 34" fill="none" stroke="#bfe6f7" strokeWidth=".8" opacity=".3" />
          </pattern>
          <radialGradient id="lvm" cx="55%" cy="35%" r="75%">
            <stop offset="0" stopColor="#fff" stopOpacity=".9" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="lvk">
            <rect width="1600" height="900" fill="url(#lvm)" />
          </mask>
        </defs>
        <rect width="1600" height="900" fill="url(#lvw)" mask="url(#lvk)" />
      </svg>
    </div>
  );
}

export const Dot = ({ g }) => (g ? <span className="lv-dot" style={{ background: groupColor(g) || "var(--lv-mut)" }} aria-hidden="true" /> : null);

// Aynı yarışın diğer grupları (Mavi 3. yarış, Sarı 3. yarış…: aynı gün, aynı yarış numarası) ve aynı anda süren öbür startlar
// (Seyhun 2026-11-02 inceleme: Mavi sürerken Sarı start alınca Mavi ekrandan düşmesin)
export const grpOf = (data, x) => x?.grp || data.rounds?.[x?.id]?.grp || "";

// ---- Yayın görünümü (Seyhun 2026-11-02, SailGP örneği: project-files/samandira-donus/yayin4) ----
// Arka plan tam ekran: ekranda canlı yayın ya da tekrar varsa video (yumuşak açılır, kenarlar koyulaşır), yoksa deniz zemini.
// Üstüne köşelerde ince paneller: sol üst sıralama (sıra, yelken, kısa ad, kulüp kısaltması), üst orta yarış adı ve mesaj,
// sağ üst parkur, sol alt rüzgâr, alt orta sayaç, sağ alt sıradaki start + genel sıralama. Üç evre: yarış öncesi, yarış, gün sonu.
// Arka plan görüntüsü ve geçiş (Seyhun 2026-11-03 "video yüklenirken hemen yayına alma; önce arka planda yüklensin, sonra profesyonel geçiş"):
// yeni kaynak görünmez katmanda yüklenir (iframe/video/resim hazır olunca ya da en geç LOAD_MS sonra), sonra eskisiyle çapraz geçişle öne gelir
export const LOAD_MS = 8000;

export const FADE_MS = 1100;

export const noSub = () => () => {};

// Canlı yayın yokken arka plan (Seyhun 2026-11-04 "her zaman canlı yayın yapamayacağım; arkada ne gösterelim"): bugünün kayıtları sırayla
// (yalnız bugünün), köşede "Tekrar"; kayıt da yoksa yarış yerinin fotoğrafı yavaşça yakınlaşır (Ken Burns)
const AUTO_MAX = 6;

const dayIst = (t) => {
  const ms = typeof t === "number" ? t : Date.parse(t || "");
  return Number.isFinite(ms) ? new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }) : "";
};

export function autoRecs(data, today) {
  const vids = (data.media || []).filter((m) => m.kind === "video" && m.url);
  // yalnız bugünün kayıtları (Seyhun 2026-11-06 "olması gereken neyse"): eski günlerin videoları canlı sanılmasın; bugün kayıt yoksa fotoğraf
  return vids.filter((m) => dayIst(m.at) === today).slice(-AUTO_MAX);
}

// ekranda canlı görüntü ya da elle seçilen kayıt yoksa (tekne haritası da değilse) kendiliğinden tekrar açılır mı
export function autoOn(data, isCur, entry, today) {
  const scr = isCur ? data.screen || {} : {};
  if (scr.kind === "boats" || scr.kind === "rec") return false;
  // elle "Yayından çıkar / Ekrandan kaldır" dendiyse kayıtlar kendiliğinden sırayla oynamaz (Seyhun 2026-11-06 "listenin bitmesi bekleniyor, anında kesilsin")
  if (scr.off) return false;
  if (ytSrc(liveUrl(screenUrl(scr, data.stream), scr, data.stream, data.camBy, entry))) return false;
  return autoRecs(data, today).length > 0;
}

// Tekne konumunun canlı anı: bugün o grubun son startı (2026-11-06); yoksa oynatıcı klibi baştan oynatır
export function boatStart(data, grp, today) {
  const st = (data.starts || []).filter((x) => x.day === today && x.at && !x.void && (!grp || x.grp === grp)).at(-1);
  const ms = st ? Date.parse(st.at) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

const whoMap = (data) => ({ ...whoBySail(data.fleets), ...Object.fromEntries((data.entries || []).map((r) => [r.sail, { name: r.name, club: r.club }])) });

// Ekranın altındaki yazı (Seyhun 2026-11-02 "olimpiyat yayınlarındaki gibi"): Yayın › Video › Ekranda yazı; altında sınıf · grup · yarış
// ---- Sade yayın ekranı (Seyhun 2026-11-02 "her yerde bir şey yazıyor, daha sade, bilgi ekranı, alt tarafta") ----
// Son rüzgâr ölçümü (parkur rüzgâr kayıtları + eski canlı rüzgâr); önceki yarışta startındaki
function lastWind(data, sel, isCur) {
  const obs = (data.course?.obs || []).filter((o) => o.kind === "wind").map((o) => ({ at: o.at, dir: o.deg, kn: o.kn, gust: o.gust ?? null, range: o.range || null }));
  const upto = !isCur && sel ? sel.fin || sel.at : "";
  const all = [...(data.wind || []), ...obs].filter((x) => x.dir != null && (!upto || x.at <= upto)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  // parkurda / Yayın'dan elle girilen ölçümler (istasyon değil): şeritte "Manuel" yazar
  const last = all.at(-1);
  return { w: !isCur && sel?.dir != null ? { at: sel.at, dir: sel.dir, kn: sel.kn, gust: null, man: true } : last ? { ...last, man: true } : last, obs };
}

// ---- Yayın tasarımı (Seyhun 2026-11-02 onay, project-files/samandira-donus/tasarim7) ----
const grpText = (g) => (g ? `${g} grup` : "");

// Yarış öncesi (video yokken) bekleme ekranı (Seyhun 2026-11-02 bekleme.png onay, "birbirine karışıyor"): ekran ikiye bölünür.
// Solda durum hep sabit: ne bekleniyor (Start'a / Yeni start bekleniyor / Start ertelendi), büyük süre, hangi yarış ve grup,
// bayraklı durum kutusu (Abandone · 3. yarış, Genel geri, Tehir). Sağda vitrin: parkur → rüzgâr → program, üstte hangisi; arasız döner.
// Telefonda durum üstte, vitrin altında. Alttaki program kartları kalktı (program vitrinde).
export const voidShort = (v) => (v === "Genel geri çağırma" ? "Genel geri" : v === "İptal" ? "Abandone" : v);

// Start saati geçti ama geri sayım yok: son start abandone/genel geri (vd, saati at) ya da programdaki tahmini saat geçti. Yoksa null
function waitTurn(data, today, cs, now) {
  const plan = data.plan;
  if (cs.rem || plan.status === "ap" || plan.status === "none" || plan.status === "done") return null;
  const last = (data.starts || []).filter((x) => x.day === today).at(-1);
  if (last?.void && last.void !== "Tehir" && (!last.fin || now - Date.parse(last.fin) < 3 * 3600e3)) return { vd: last.void, at: last.fin ? hmOf(last.fin) : "" };
  const ms = planStartMs(plan, today);
  return ms && now > ms ? { vd: "", at: "" } : null;
}

export function holdState(data, today, cs, now) {
  const plan = data.plan;
  const none = plan.status === "none" && plan.day === today;
  const last = (data.starts || []).filter((x) => x.day === today).at(-1);
  const vd = last?.void && (!last.fin || now - Date.parse(last.fin) < 3 * 3600e3) ? last.void : "";
  let box = null;
  // İniş ve uyarı işareti saati yazılmaz (Seyhun 2026-11-03); bayrak + sebep
  if (plan.status === "ap") box = { flag: "AP", head: "Tehir", sub: apText(plan) };
  else if (plan.warn && now < Date.parse(plan.warn)) box = { flag: "AP", head: "Tehir indi", sub: "Start yakında" };
  else if (vd) {
    const grp = last.grp || data.rounds?.[last.id]?.grp || "";
    const head = [vd === "Genel geri çağırma" ? "Genel geri" : vd, raceName(last)].filter(Boolean).join(" · ");
    const why = vd === "Tehir" ? "Start ertelendi" : "Yarış sayılmadı, yeniden start verilecek";
    box = { flag: voidFlag(vd), head, sub: [last.fin ? `${hmOf(last.fin)}` : "", grp ? `${grp} grup` : "", why].filter(Boolean).join(" · ") };
  }
  const late = !cs.rem && !vd && waitTurn(data, today, cs, now);
  const kick = none ? "Bugün yarış yok" : cs.rem ? cs.label : plan.status === "ap" ? "Start ertelendi" : vd ? "Yeni start için uyarı işareti bekleniyor" : late ? "Uyarı işareti bekleniyor" : "Start bekleniyor";
  return { none, box, kick };
}

// bugünün son startı abandone / genel geri ise (3 saat içinde) o start, yoksa null
export const voidLast = (data, today, now) => {
  const last = (data.starts || []).filter((x) => x.day === today).at(-1);
  return last?.void && (!last.fin || now - Date.parse(last.fin) < 3 * 3600e3) ? last : null;
};

// ---- Senaryo 6, gün bitti (Seyhun 2026-11-03): diğer adımlarla aynı düzen, hiçbir şey dönmez. Solda "Gün bitti" ve yarının ilk startı;
// ortada bugünün yarışları (her biri ilk üç) ve genel sıralamanın ilk beşi; sağda yarının beklenen rüzgârı ve saat saat tahmin. Videoda alt bantta.
export function nextText(plan, today) {
  const nx = plan.next;
  if (!nx?.day) return { big: "Yarış bitti", sub: "" };
  const tom = new Date(Date.parse(`${today}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const d = nx.day === tom ? "Yarın" : `${wdText(nx.day)} ${dayText(nx.day)}`;
  return { big: [d, nx.at].filter(Boolean).join(" "), sub: nx.at ? "İlk start" : "Sıradaki yarış günü" };
}

// Erken start yapanlar (OCS, UFD, BFD): yelken no ve ad; yoksa boş
const EARLY = ["OCS", "UFD", "BFD"];

export function earlyOf(data, rid) {
  const pen = (rid && data.rounds?.[rid]?.pen) || {};
  const who = { ...whoBySail(data.fleets), ...Object.fromEntries((data.entries || []).map((r) => [r.sail, { name: r.name, club: r.club }])) };
  return Object.entries(pen)
    .filter(([, c]) => EARLY.includes(c))
    .map(([sail, c]) => ({ sail, c, name: shortName(whoOf(who, sail)?.name || "") }));
}

// Tek panel: her 8 sn'de sıradaki bilgi kayarak gelir; altında noktalar hangisinde olduğunu gösterir
// Her panelin kendi süresi var: parkur animasyonu bir kez tamamlanana kadar kalır (Seyhun 2026-11-03 "parkur animasyonu tamamlanmadan
// geçiyor; bir kere tamamlansın"), saatlik tablo biraz daha uzun, diğerleri 8 sn
export const SCENE_T = 12;

// sn, courseSvg sailT
export const wdText = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("tr-TR", { weekday: "short" });

// Gün sonu (Seyhun 2026-11-02, iki taslaktan sonra "karman çorman; Gün bitti sahnesi olmasın; modern geçiş, yayın gibi"):
// yayın grafikleri gibi kartlar; her kart soldan sağa açılarak gelir (clip-path), süresi bitince sağa kapanarak gider.
// Sahneler: Bugün rüzgâr (esen / beklenen, sütunlar) → yarış yarış podyum (geçici) → Genel ilk 10 (geçici, Tümü) → Yarın.
// Sol üstte küçük künye (yarış · gün · Gün sonu), altta hikâye çizgisi.
export function endScenes({ wind, races, all, next }) {
  return [...(wind ? [{ k: "wind", d: 10000 }] : []), ...races.map((id) => ({ k: "race", id, d: 8000 })), ...(all ? [{ k: "all", d: 12000 }] : []), ...(next ? [{ k: "next", d: 9000 }] : [])];
}

export function sceneAt(scenes, now) {
  const T = scenes.reduce((a, x) => a + x.d, 0);
  if (!T) return { i: -1, p: 0 };
  let t = now % T;
  for (let i = 0; i < scenes.length; i++) {
    if (t < scenes[i].d) return { i, p: t / scenes[i].d };
    t -= scenes[i].d;
  }
  return { i: 0, p: 0 };
}

export const sceneRoute = (data, sel, isCur, phase) => {
  const r = phase === "race" && isCur && sel ? data.rounds?.[sel.id]?.route || [] : [];
  return r.length ? r : selCard(cleanCourse(data.course || {})).route;
};

// Gösterim (Seyhun 2026-11-02): yarış öncesi 30 sn'de bir 12 sn kendiliğinden (Yayın'dan kapatılabilir), Yayın'dan "Parkuru göster" ile 15 sn;
// kartsız, arka plan (video ya da deniz/fotoğraf) bulanıklaşır, parkur sağda; bitince bulanıklık kalkar
// Ölçüm yokken de parkur sahnesi kurulur (Seyhun 2026-11-03 "hiç verisi yoksa rüzgârı tam kuzey 0 kabul ederek yine parkuru kuralım; önemli
// olan yarış parkurunun ne olduğunu göstermek"): eksen 0°, rüzgâr ve hat yok, bütün noktalar tahmini; veri girilince gerçek kart
// Eksen ölçülmemişse start saatindeki tahmin rüzgârının yönü "tahmin" olarak kullanılır (Seyhun 2026-11-03 "ölçülmedi yerine tahmin"), o da yoksa 0°
export const guessAxis = (data) => expWind(data.forecast, data.plan?.at || "")?.dir ?? null;

export const axisText = (data) => {
  const ax = axisInfo(data);
  if (ax) return `${ax.deg}° ${dirShort(ax.deg)}`;
  const g = guessAxis(data);
  return g != null ? `${Math.round(g)}° ${dirShort(g)} · tahmin` : "Ölçülmedi";
};

const defaultCard = (crs, data) => ({ axis: data ? (guessAxis(data) ?? 0) : 0, wind: null, range: null, kn: null, line: null, reach: null, orsa: crs.len?.orsa || ORSA_M, type: cardType(selCard(crs)), est: { komite: true, pin: true, m1: true, m2: true, m3: true, m4: true } });

export const courseSvg = (data, route, o = {}) => {
  try {
    const crs = cleanCourse(data.course || {});
    return sceneSvg(cardOf(crs) || defaultCard(crs, data), route, { pre: "lv", sail: true, sailT: SCENE_T, ...o });
  } catch {
    return "";
  }
};

// Parkur ekseni (komitenin parkuru attığı yön) ve son rüzgârın eksenden farkı (+ sağa); ölçüm yoksa null
export const axisInfo = (data) => {
  try {
    const k = cardOf(cleanCourse(data.course || {}));
    if (!k || k.axis == null) return null;
    const sh = k.wind == null ? null : ((((Math.round(k.wind) - Math.round(k.axis)) % 360) + 540) % 360) - 180;
    return { deg: Math.round(k.axis), sh };
  } catch {
    return null;
  }
};

export const shiftText = (sh) => (sh == null ? "" : Math.abs(sh) < 1 ? "Rüzgâr eksende" : `Rüzgâr eksenden ${Math.abs(sh)}° ${sh > 0 ? "sağa" : "sola"}`);

const trOf = (iso) => new Date(Date.parse(iso) + 3 * 3600e3).toISOString();

// Rüzgâr gösterimi (Seyhun 2026-11-02 ruzgar-yeni.png onay, "çocuklar bile anlayabilmeli, ne bekleniyordu ne gerçekleşti"):
// üstte iki kutu (şimdi esen + o saatte beklenen ve fark; start'ta beklenen), altta saat saat sütunlar: geçmiş saatler dolu
// (gerçekleşen: istasyon mavi, manuel girilen turuncu; üstünde o saatte beklenen beyaz kesik çizgi), gelecek saatler kesik kenarlı
// soluk (tahmin); start saati ve sonrası geniş ve canlı, öncesi dar ve soluk (Seyhun 2026-11-02); şimdi çizgisi, start çizgisi
// Şimdiki rüzgâr: son 1 saatte elle girilen ölçüm (parkurda, Yayın'dan), yoksa istasyonun son saati. man: elle girildi
export function curWind(data, sel, isCur, now) {
  const { w: mine } = lastWind(data, sel, isCur);
  const fc = data.forecast;
  const tr = new Date(now + 3 * 3600e3);
  const fresh = mine?.kn != null && mine.at && now - Date.parse(mine.at) < 3600e3;
  const c = curWind0(mine, fc, tr, fresh);
  if (!c) return null;
  // ölçülende sağanak yoksa (istasyon çoğu saat yazmaz) bu saatin tahmini sağanağı (Seyhun 2026-11-04 "asıl şiddet sağanakta")
  const fg = (fc?.rows || []).find((r) => r.hh === tr.toISOString().slice(11, 13))?.gust;
  return { ...c, fg: fg != null ? fg : null };
}

function curWind0(mine, fc, tr, fresh) {
  const so = (fc?.obs || []).filter((o) => o.wind != null).at(-1);
  if (fresh) return { kn: mine.kn, dir: mine.dir, gust: mine.gust ?? null, range: mine.range || null, hh: tr.toISOString().slice(11, 13), man: true, by: `Parkur verisi ${trOf(mine.at).slice(11, 16)}` };
  // İstasyon "sakin" (SYNOP 00000: 0 kn, yön yok) bildirince ekranda oksuz "0 kn" kalıyordu (Seyhun 2026-11-04 "rüzgâr sıfır, yön, ok yok"):
  // o zaman bu saatin tahmini yazılır (ok, yön, kaynak "Tahmin"); tahmin de yoksa "Sakin"
  if (so && !so.wind && so.dir == null) {
    const hh = tr.toISOString().slice(11, 13);
    const f = (fc?.rows || []).find((r) => r.hh === hh && r.wind != null);
    if (f && f.wind > 0) return { kn: f.wind, dir: f.dir ?? null, gust: f.gust ?? null, range: null, hh, man: false, by: `Tahmin ${hh}:00` };
  }
  return so ? { kn: so.wind, dir: so.dir, gust: so.gust ?? null, range: null, hh: so.hh, man: false, by: `${fc.station || "İstasyon"} ${so.hh}:00` } : null;
}

// yön yazısı: ok yoksa sakin (0 kn) ya da değişken
export const dirText = (w) => (w?.dir != null ? `${dirShort(w.dir)} ${degText(w)}` : w?.kn === 0 ? "Sakin" : w?.kn != null ? "Değişken" : "");

// sağanak yazısı: ölçülen varsa o, yoksa bu saatin tahmini; rüzgârdan büyük değilse yazılmaz
export const gustText = (c) => (c?.gust != null && c.gust > (c.kn ?? 0) ? `sağanak ${c.gust} kn` : c?.fg != null && c.fg > (c.kn ?? 0) ? `tahmini sağanak ${c.fg} kn` : "");

// beklenen (tahmin) rüzgâr + sağanağı: "12 kn · sağanak 18"
export const cap = (t) => (t ? t[0].toLocaleUpperCase("tr-TR") + t.slice(1) : t);

export const expKn = (w) => (w?.kn != null ? `${w.kn} kn${w.gust != null && w.gust > w.kn ? ` · sağanak ${w.gust} kn` : ""}` : "");

const degText = (w) => (w?.range ? `${w.range[0]}–${w.range[1]}°` : w?.dir != null ? `${Math.round(w.dir)}°` : "");

// Örnek yarışın oynatıcısı (yalnız /canli/ornek): adım adı, ‹ ›, durdur, baştan
export function DemoBar({ ctl }) {
  return (
    <div className="lv-demo">
      <span>{`Örnek · ${ctl.step + 1}/${ctl.n} · ${ctl.name}`}</span>
      <button type="button" onClick={ctl.prev} aria-label="Önceki adım">
        ‹
      </button>
      <button type="button" onClick={ctl.toggle}>
        {ctl.play ? "Durdur" : "Oynat"}
      </button>
      <button type="button" onClick={ctl.next} aria-label="Sonraki adım">
        ›
      </button>
      <button type="button" onClick={ctl.restart}>
        Baştan
      </button>
      {/* Tekne animasyonu (Seyhun 2026-11-03, features/tracking/BoatRace): hazır veri setinden start */}
      <Link href="/canli/ornek/konum">Tekneler</Link>
    </div>
  );
}

// ---- Yayın grafiği (Seyhun 2026-11-03 14:41 "yap", örnek yayin-tasarim/yayin-grafik/): videolu ve videosuz aynı düzen. Arka planda yayın
// varsa video, yoksa bulanık fotoğraf. Üst ortada süre; sol üstte yalnız sonuç varken sonuçlar; sağ üstte duruma göre tek kart (program,
// start dizisi bayrakları, tehir, genel geri / abandone, gün sonu); parkur Yayın › Ekranda göster › Parkur ile elle açılır; sol altta
// rüzgâr; sağ altta yarışın adı. Alt orta boş. Hepsi aynı anda çıkmaz: kartlar duruma göre gelir.
export const gWhat = (x) => [x?.name, grpText(x?.grp)].filter(Boolean).join(" · ");

export const gArrow = (dir) => (
  <svg className="gr-arr" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="22" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.4" />
    {dir != null ? (
      <g transform={`rotate(${dir + 180} 24 24)`}>
        <path d="M24 7 L31 25 L24 20 L17 25 Z" fill="#fff" />
        <line x1="24" y1="20" x2="24" y2="40" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      </g>
    ) : null}
  </svg>
);

// bir yarışın sıralaması: resmî sonuç yoksa şamandıra dönüşleri (lidere fark), cezalılar sonda kodlarıyla
export function raceRows(data, sel) {
  const entry = data.rounds?.[sel?.id] || { route: [], legs: [] };
  const who = whoMap(data);
  const g = sel?.n ? officialFor(data.fleets, sel.n, manualFinish(entry), sel.grp || entry.grp || "")[0] : null;
  if (g) return { rows: g.rows.map((r) => ({ p: r.place || r.code, sail: r.sail.replace(/^\D+/, "") || r.sail, name: shortName(r.name) || "", gap: "" })), head: "Resmî sonuç", n: g.rows.length };
  const st = standings(entry);
  const top = st[0];
  const pos = nowPos(entry);
  const route = entry.route || [];
  const fin = pos >= 0 && route[pos] === "F" && pos === route.length - 1;
  const rows = st.map((x, i) => {
    const gap = x.pen ? null : x.pos === top?.pos && i ? gapAt(entry, x.pos, x.ranks[x.pos] - 1) : null;
    return { p: x.pen || i + 1, pen: !!x.pen, sail: x.sail, name: shortName(whoOf(who, x.sail)?.name || ""), gap: !i && !x.pen ? (st.length > 1 ? "Lider" : "") : gap ? `+${Math.floor(gap / 60)}:${String(gap % 60).padStart(2, "0")}` : "" };
  });
  const n = pos >= 0 ? (entry.legs?.[pos] || []).length : 0;
  return { rows, head: pos >= 0 ? (fin ? "Finiş" : markName(route[pos])) : "Sıralama", tag: n ? `${n} tekne ${fin ? "bitirdi" : "döndü"}` : "", n: rows.length };
}

// uzun program (3 yarış × 3 grup) kısalır (Seyhun 2026-11-03 18:25): bitenler tek satırda sayı, önümüzdeki en çok 4 start, kalanı "+N start daha"
const PROG_MAX = 4;

export function progRows(prog) {
  const done = prog.filter((x) => x.state === "done").length;
  const up = prog.filter((x) => x.state !== "done");
  const rows = up.length ? up.slice(0, PROG_MAX) : prog.slice(-1);
  const more = up.length - rows.length;
  const foot = [done && up.length ? `${done} start bitti` : "", more > 0 ? `+${more} start daha${up[up.length - 1]?.at ? ` · son ${up[up.length - 1].at}` : ""}` : ""].filter(Boolean).join(" · ");
  return { rows, foot };
}

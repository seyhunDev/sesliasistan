"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { goBack } from "@/lib/navTrail";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { sunsetHM } from "@/lib/attRemind";
import { clockOffset, isLive, syncClock } from "@/lib/serverClock";
import { FRESH_MS, MSG_SHOW_MS, PEN, kanalLive, PEN_BIG_MS, SHOW_DEF, isFor, beepOf, buildCourse, dirName, normDeg, pFlag, screenMode, seqMarks, startView, declination, quatHeading, tiltHeading, windRel } from "@/lib/bilgi";
import { CourseMap } from "./CourseMap";
import { deviceId, kalipSes, notSes, useNotlar, offPos, readWho, savePusula, saveTekneKim, saveWho, sendGelen, sendIz, sendPos, useBilgi, useBilgiDoc, usePublic, useTekneKim } from "./bilgiStore";
import { usePtt } from "./usePtt";
import { sayDevice, sayWith } from "@/lib/speech/ttsClient";
import { Wave } from "./Wave";
import { mineOf, useCanliRace } from "@/features/liveScreen/sonuclar";
import { groupColor } from "@/lib/roundScore";
import { liveHead } from "@/features/liveScreen/fonts";
import { Bayraklar } from "@/features/yarisYonet/Bayraklar";
import { nameKey } from "@/lib/havuz";
import "@/features/yarisYonet/bayraklar.css";
import "./bilgi.css";
import { t as tr } from "@/lib/i18n";

// Sporcu bilgi ekranı (Seyhun 2026-11-15, örnek 4): başlıksız tek ekran, dokunulmaz. Üstte en büyük pusula derecesi (telefonun
// baktığı yön) + kayan şerit, ortada parkur, start sürerken altta mavi süre, sağ altta küçük soluk saat (rüzgâr şimdilik 0) ve gelen mesaj (sesli okunur) / bas-konuş ses. İlk açılışta bir kez "Başlat":
// telefon pusula izni, ses ve ekranın açık kalması için dokunuş ister.
// Örnek 5 (Seyhun 2026-11-15): startın son 1 dakikasında yalnız büyük süre (bipli), start olunca ortada büyük pusula + altta küçük
// akan süre; start sonrası ekranda ne görüneceği Yönet'ten (show: pusula, süre, parkur, rüzgâr, saat).
const pad = (n) => String(n).padStart(2, "0");

function useTick(ms) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

// Telefonun baktığı yön, eğim düzeltmeli (lib/bilgi tiltHeading): öne/arkaya yatırınca değişmez, yalnız sağa sola dönünce değişir.
// Android: deviceorientationabsolute (alpha kuzeye göre). iPhone: alpha keyfi başlar; telefon düze yakınken webkitCompassHeading ile
// fark (ofset) bulunur, sonra eğim düzeltmeli yön + ofset. Ölçüm titremesin diye yön birim vektörüyle yumuşatılır.
const DEAD = 4;
const screenAngle = () => (typeof screen !== "undefined" && screen.orientation ? screen.orientation.angle || 0 : Number(window.orientation) || 0);
let MYPOS = null; // son GPS konumu (sapma hesabı için)
function useHeading(on) {
  const [h, setH] = useState(null);
  const last = useRef({ t: 0, h: null, x: 0, y: 0, off: null });
  useEffect(() => {
    if (!on) return;
    const L = last.current;
    const take = (mag, e) => {
      if (mag == null || !Number.isFinite(mag)) return;
      const deg = mag + declination(MYPOS?.lat, MYPOS?.lon); // manyetikten gerçek kuzeye
      const r = (deg * Math.PI) / 180;
      L.x = L.x * 0.85 + Math.sin(r) * 0.15;
      L.y = L.y * 0.85 + Math.cos(r) * 0.15;
      const v = normDeg((Math.atan2(L.x, L.y) * 180) / Math.PI);
      SENS = {
        h: v,
        roll: Number.isFinite(e?.gamma) ? Math.round(e.gamma) : null,
        pitch: Number.isFinite(e?.beta) ? Math.round(e.beta) : null,
        t: Date.now(),
      };
      const now = Date.now();
      // Ölü bölge (Seyhun 2026-11-15): 2-3 derecelik oynamada sayı değişmez, 4 derece ve üstü değişimde gösterilir (kayıt ham kalır)
      if (now - L.t < 150 || (L.h != null && Math.abs(((v - L.h + 540) % 360) - 180) < DEAD)) return;
      L.t = now;
      L.h = v;
      setH(v);
    };
    const abs = (e) => take(tiltHeading(e.alpha, e.beta, e.gamma, screenAngle()), e);
    const ios = (e) => {
      const t = tiltHeading(e.alpha, e.beta, e.gamma, screenAngle());
      if (e.webkitCompassHeading != null && Number.isFinite(e.webkitCompassHeading)) {
        if (t != null && Math.abs(e.beta) < 35 && Math.abs(e.gamma) < 35) L.off = normDeg(e.webkitCompassHeading + screenAngle() - t);
        return take(t != null && L.off != null ? t + L.off : e.webkitCompassHeading + screenAngle(), e);
      }
      if (e.absolute) take(t, e);
    };
    const events = () => {
      if ("ondeviceorientationabsolute" in window) window.addEventListener("deviceorientationabsolute", abs);
      else window.addEventListener("deviceorientation", ios);
    };
    // Android: önce AbsoluteOrientationSensor (dörtlük; dik telefonda da doğru). Yoksa, izin verilmezse ya da 2 sn'de okuma
    // gelmezse eski açı olayına dönülür. iPhone'da bu sensör yok, webkitCompassHeading yolu sürer.
    let sensor = null;
    let fell = false;
    let wait = 0;
    const fall = () => {
      if (fell) return;
      fell = true;
      clearTimeout(wait);
      try {
        sensor?.stop();
      } catch {}
      sensor = null;
      events();
    };
    const iosLike = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!iosLike && typeof window.AbsoluteOrientationSensor === "function") {
      try {
        sensor = new window.AbsoluteOrientationSensor({ frequency: 20, referenceFrame: "device" });
        sensor.addEventListener("reading", () => {
          clearTimeout(wait);
          const q = quatHeading(sensor?.quaternion, screenAngle());
          if (q) take(q.h, q);
        });
        sensor.addEventListener("error", fall);
        sensor.start();
        wait = setTimeout(fall, 2000);
      } catch {
        fall();
      }
    } else fall();
    return () => {
      clearTimeout(wait);
      try {
        sensor?.stop();
      } catch {}
      sensor = null;
      fell = true;
      window.removeEventListener("deviceorientationabsolute", abs);
      window.removeEventListener("deviceorientation", ios);
    };
  }, [on]);
  return h;
}

// Gündüz beyaz zemin (güneşte net), güneş batınca lacivert (Seyhun 2026-11-15). Yer: Dikili; doğuş, güneş öğlesinin batışa göre simetriği
const HERE = { lat: 39.07, lon: 26.89 };
const mOf = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export function isNight(d = new Date()) {
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const set = mOf(sunsetHM(day, HERE));
  const n = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
  const B = ((2 * Math.PI) / 365) * (n - 81);
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // zaman denklemi (dk)
  const noon = 12 * 60 + (180 - HERE.lon * 4) - eot;
  const rise = 2 * noon - set;
  const m = d.getHours() * 60 + d.getMinutes();
  return m >= set || m < rise;
}

// Son sensör değeri (yön, yatış, baş-kıç); kayıt saniyede bir buradan alır
let SENS = { h: null, roll: null, pitch: null, t: 0 };

// Pusula kaydı (Seyhun 2026-11-15 "kafaya açma, orsalama açılarını anlamak için"): ekran açıkken saniyede bir [sn, yön, yatış, baş-kıç],
// 60 örnekte bir (ve ekrandan çıkınca) tek belge yazılır: saatte ~60 yazma, okuma yok
function useRecord(on, org, uid, name) {
  useEffect(() => {
    if (!on || !org || !uid) return;
    let buf = [];
    let t0 = 0;
    const flush = () => {
      if (buf.length < 5) return;
      savePusula(org, {
        uid,
        name: name || "",
        at: t0,
        pts: buf.flat(),
        n: buf.length,
      }).catch(() => {});
      buf = [];
    };
    const id = setInterval(() => {
      const s = SENS;
      if (s.h == null || Date.now() - s.t > 3000) return;
      if (!buf.length) t0 = Date.now();
      buf.push([Math.round((Date.now() - t0) / 1000), s.h, s.roll ?? 0, s.pitch ?? 0]);
      if (buf.length >= 60) flush();
    }, 1000);
    const hide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", hide);
      flush();
    };
  }, [on, org, uid, name]);
}

// Ekran kaymasın (Seyhun 2026-11-15, iPhone'da yukarı aşağı oynuyordu): sayfa kaydırma ve lastik esneme kapalı, sürükleme yok
function useLock() {
  useEffect(() => {
    const el = document.documentElement;
    el.classList.add("bz-lock");
    const stop = (e) => e.touches?.length < 2 && e.cancelable && e.preventDefault();
    document.addEventListener("touchmove", stop, { passive: false });
    return () => {
      el.classList.remove("bz-lock");
      document.removeEventListener("touchmove", stop);
    };
  }, []);
}

// Tekne konumu: ekran açıkken GPS izlenir, 10 sn'de bir yazılır; tekne durgunsa (10 m'den az kıpırdadı) 45 sn'de bir.
// (Seyhun 2026-11-15 "Firebase'e yük, masraf": 5/30 sn'den 10/45 sn'ye; hareketli teknede saatte 360 yazma)
// Belge: bilgiTekne/{cihaz} { org, k (açık link anahtarı), sail, name, lat, lon, spd (kn), hdg, acc, t, uid }
const metres = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371e3;
};
// Kanaldaki varlık + konum (tek belge bilgiTekne/{cihaz}): GPS varsa 10 sn'de bir (durgunsa 45 sn), yoksa 45 sn'de bir konumsuz.
// seen: ekranın gösterdiği/çaldığı son mesaj ya da ses (Yönet'te "Görüldü"); değişince hemen yazılır.
function usePresence(on, who, org, k, uid, ch, seen) {
  const st = useRef({ seen: "", kick: null, off: null });
  useEffect(() => {
    if (!on || !org || !who || !ch) return;
    const S0 = st.current;
    const dev = deviceId();
    if (!dev) return;
    let fix = null;
    let sent = null;
    let gone = false;
    const write = () => {
      if (gone) return;
      const c = fix && Date.now() - fix.timestamp < 20000 ? fix.coords : null;
      const pt = c ? { lat: +c.latitude.toFixed(6), lon: +c.longitude.toFixed(6) } : { lat: null, lon: null };
      const d = {
        org,
        k: k || "",
        ch,
        sail: who.sail || "",
        name: who.name || "",
        ...pt,
        spd: c && Number.isFinite(c.speed) ? Math.round(c.speed * 19.44) / 10 : null,
        hdg: c && Number.isFinite(c.heading) ? Math.round(c.heading) : null,
        acc: c ? Math.round(c.accuracy || 0) : null,
        t: Date.now(),
        uid: uid || "",
        seen: S0.seen || "",
      };
      sent = { ...pt, t: d.t, seen: d.seen };
      sendPos(dev, d).catch(() => (sent = null));
    };
    S0.kick = write;
    const w = navigator.geolocation?.watchPosition(
      (p) => (fix = p),
      () => {},
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    write();
    // İz: 5 sn'de bir nokta (taze konum varsa), 12 nokta (1 dk) olunca ya da ekran kapanınca tek belge
    let iz = [];
    let t0 = 0;
    const flushIz = () => {
      if (!iz.length) return;
      sendIz({ org, k: k || "", ch, dev, sail: who.sail || "", name: who.name || "", uid: uid || "", t0, pts: iz.flat() }).catch(() => {});
      iz = [];
    };
    // Arka plana atılınca / kapanınca (Seyhun 2026-11-25): telefon artık konum gönderemez, Yönet'te hemen Offline olsun, eski konum
    // haritada kalmasın. Öne gelince hemen yeniden yazılır. Kapanış yazısı gitmezse Yönet 90 sn sonra (LIVE_MS) yine kapalı sayar.
    const offDoc = () => ({ org, k: k || "", ch, sail: who.sail || "", name: who.name || "", uid: uid || "", seen: S0.seen || "" });
    const hide = () => {
      if (gone) return;
      if (document.visibilityState === "hidden") {
        flushIz();
        sent = null;
        offPos(dev, offDoc()).catch(() => {});
      } else write();
    };
    const bye = () => !gone && offPos(dev, offDoc()).catch(() => {});
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", bye);
    const id = setInterval(() => {
      const c = fix && Date.now() - fix.timestamp < 20000 ? fix.coords : null;
      if (c && Date.now() - fix.timestamp < 10000) {
        if (!iz.length) t0 = Date.now();
        iz.push([Math.round((Date.now() - t0) / 1000), +c.latitude.toFixed(6), +c.longitude.toFixed(6), Number.isFinite(c.speed) ? Math.round(c.speed * 19.44) / 10 : -1]);
        if (iz.length >= 12) flushIz();
      }
      const age = sent ? Date.now() - sent.t : Infinity;
      if (c && sent?.lat != null && metres(sent, { lat: c.latitude, lon: c.longitude }) < 10 && age < 45000) return;
      if (!c && age < 45000) return;
      if (age < 9500) return;
      write();
    }, 5000);
    const stop = () => {
      gone = true;
      if (w != null) navigator.geolocation.clearWatch(w);
      clearInterval(id);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", bye);
      flushIz();
    };
    // Çıkış düğmesi: önce her şey durur (GPS, iz, yazma), sonra tek "kapalı" yazısı; yazı en çok 3 sn beklenir
    S0.off = () => {
      if (gone) return Promise.resolve();
      stop();
      return Promise.race([offPos(dev, offDoc()).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    };
    return () => {
      S0.kick = null;
      S0.off = null;
      // Sayfadan başka yolla çıkılsa (Android geri, kanal kapandı) da konum bırakılmaz
      if (!gone) (stop(), offPos(dev, offDoc()).catch(() => {}));
    };
  }, [on, who, org, k, uid, ch]);
  useEffect(() => {
    if (!seen || st.current.seen === seen) return;
    st.current.seen = seen;
    st.current.kick?.();
  }, [seen]);
  return () => st.current.off?.() || Promise.resolve();
}

const dayKey = (ms) => new Date(ms).toDateString();
function meRead(k) {
  try {
    return (k && localStorage.getItem(k)) || "";
  } catch {
    return "";
  }
}
function meWrite(k, v) {
  try {
    if (v === "null") localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {}
}
// Saklı satır yalnız aynı gün geçerli
function meParse(v, ms) {
  try {
    const x = v ? JSON.parse(v) : null;
    return x && x.d === dayKey(ms) ? x : null;
  } catch {
    return null;
  }
}
const noSub = () => () => {};
const whoRaw = () => {
  try {
    return localStorage.getItem("sa-bilgi-kim") || "";
  } catch {
    return "";
  }
};

// Başlat: yelken no + isim (bu telefonda saklı). Kayıtlıysa yalnız Başlat ve Değiştir
// why: link yoksa/eskiyse "none", okunamadıysa "err" (Seyhun 2026-11-17: hepsi "Kanal açık değil" diyordu, sebep anlaşılmıyordu)
const WHY = {
  none: "Bu link geçersiz ya da eski. Antrenöründen yeni linki iste.",
  err: "Bağlanılamadı. İnterneti kontrol edip sayfayı yenile.",
};
// Kapat (Seyhun 2026-11-23 "katıl ve başlat, değiştir açılıyor, geri ya da X yok, öyle kalıyor"): sol üstte X. Değiştir açıkken X değiştirmeyi
// bırakır; değilse ekrandan çıkar (uygulamada geri; linkte yalnız geri gidilecek sayfa varsa görünür).
// Hesapla girişte (acct; Seyhun 2026-11-25) sorulmaz: isim hesabın adı, yelken no kayıtlıysa gösterilir; yoksa yalnız yelken no yazılır
// (hesaba kaydedilir, sonraki açılışta sorulmaz). Değiştirmek Ayarlar › Tekne ekranı'ndan.
// Koruyucu mod (Seyhun 2026-11-25): kılıf kenarları kapatınca ekran içeri alınır; seçim bu telefonda saklı ("" kapalı, s/m/l)
const KOR_KEY = "sa-bilgi-koruyucu";
const KOR = [
  ["", "Kapalı"],
  ["s", "Az"],
  ["m", "Orta"],
  ["l", "Çok"],
];
function korSub(cb) {
  window.addEventListener("storage", cb);
  window.addEventListener("sa-koruyucu", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("sa-koruyucu", cb);
  };
}
function korGet() {
  try {
    const v = localStorage.getItem(KOR_KEY) || "";
    return KOR.some(([k]) => k === v) ? v : "";
  } catch {
    return "";
  }
}
function korSet(v) {
  try {
    if (v) localStorage.setItem(KOR_KEY, v);
    else localStorage.removeItem(KOR_KEY);
  } catch {}
  window.dispatchEvent(new Event("sa-koruyucu"));
}
// Kılıfın altında kalan kenar şeridi (ekranın dışında, sayfa düzeyinde): siyah, dokunuşları yutar
export function BilgiKenar() {
  const kor = useKoruyucu();
  if (!kor) return null;
  const no = (e) => e.preventDefault();
  return <div className="bz-kenar" aria-hidden="true" onPointerDown={no} onClick={no} onContextMenu={no} />;
}
function useKoruyucu() {
  return useSyncExternalStore(korSub, korGet, () => "");
}
function KorPick() {
  const v = useKoruyucu();
  return (
    <>
      <div className="bz-kor-t" id="bz-kor-t">
        {tr("Koruyucu mod")}
      </div>
      <div className="bz-seg" role="group" aria-labelledby="bz-kor-t">
        {KOR.map(([k, t]) => (
          <button key={k || "off"} type="button" aria-pressed={v === k} onClick={() => korSet(k)}>
            {tr(t)}
          </button>
        ))}
      </div>
    </>
  );
}

// Yarış ekranına giriş: tek dokunuş (iPhone pusula izni ve ekranın açık kalması dokunuş ister)
function IzleCard({ race, onGo, onClose }) {
  return (
    <div className="bz-go">
      <button type="button" className="btn btn-round bz-x" onClick={onClose} aria-label={tr("Kapat")} data-press>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {race === undefined ? null : race === null ? (
        <div className="bz-card bz-none" role="status">
          <b>{tr("Yarış takipte değil")}</b>
          <span>{tr("Yarış takibe açılınca burada izlenir.")}</span>
        </div>
      ) : (
        <div className="bz-card">
          <div className="bz-ch">{race.name || "Yarış"}</div>
          <span className="bz-izl">{race.label || "Pusula ve yarış süresi"}</span>
          <button type="button" className="btn btn-primary" onClick={onGo} data-press>
            {tr("İzle")}
          </button>
        </div>
      )}
    </div>
  );
}

function StartCard({ onGo, onClose, kanal, why = "", acct = null, uid = "" }) {
  // Saklı kimlik ilk çizimden sonra okunur (sunucu çizimiyle uyuşsun): sunucuda null
  const raw = useSyncExternalStore(noSub, whoRaw, () => null);
  const who = raw ? readWho() : null;
  const [editing, setEditing] = useState(false);
  const edit = editing || (raw !== null && !who);
  const [sail, setSail] = useState("");
  const [name, setName] = useState("");
  // Ana sayfa Katıl ?oto=1 ile gelir (Seyhun 2026-12-22 "kart bir an görünüyor, böyle olmaz"): kimlik hazırsa kart hiç çizilmez, doğrudan katılır
  const [otoQ] = useState(() => typeof window !== "undefined" && /[?&]oto=1/.test(window.location.search));
  const go = (oto = false) => {
    if (acct) {
      const s = acct.sail || sail.trim();
      if (!s) return;
      if (!acct.sail && uid) saveTekneKim(uid, { sail: s, name: acct.name }).catch(() => {});
      return onGo({ sail: s, name: acct.name }, oto);
    }
    if (edit) {
      if (!sail.trim() && !name.trim()) return;
      saveWho({ sail, name });
      onGo(readWho(), oto);
    } else onGo(who, oto);
  };
  const change = () => {
    setSail(who?.sail || "");
    setName(who?.name || "");
    setEditing(true);
  };
  // Otomatik katılma (Seyhun 2026-12-07; ana sayfa OtoKatil.jsx /bilgi?oto=1 açar): kimlik hazırsa (hesapta yelken no ya da bu telefonda
  // saklı kimlik) dokunmadan katılır; yelken no yoksa bu form kalır. Bir kez çalışır, adres ?oto'dan temizlenir.
  const ready = kanal?.open && raw !== null && (acct ? acct.ready : true);
  const autoOk = acct ? !!acct.sail : !!who && !edit;
  useEffect(() => {
    if (!ready || !/[?&]oto=1/.test(window.location.search)) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (!autoOk) return;
    const t = setTimeout(() => go(true), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, autoOk]);
  const close = editing && who ? () => setEditing(false) : onClose;
  const x = close ? (
    <button type="button" className="btn btn-round bz-x" onClick={close} aria-label={editing && who ? "Vazgeç" : "Kapat"} data-press>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  ) : null;
  if (raw === null || kanal === undefined || (acct && !acct.ready) || (otoQ && kanal?.open && autoOk)) return <div className="bz-go">{x}</div>;
  if (!kanal?.open)
    return (
      <div className="bz-go">
        {x}
        <div className="bz-card bz-none" role="status">
          {tr(WHY[why]) || (
            <>
              <b>{tr("Kanal açık değil")}</b>
              <span>{tr("Antrenörün kanalı açtığında bu ekran kendiliğinden hazır olur.")}</span>
            </>
          )}
        </div>
      </div>
    );
  return (
    <div className="bz-go">
      {x}
      <form
        className="bz-card"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <div className="bz-ch">{kanal.name}</div>
        {acct ? (
          <>
            {acct.sail ? (
              <div className="bz-who">
                <b className="num">{acct.sail}</b>
                <span>{acct.name}</span>
              </div>
            ) : (
              <>
                <div className="bz-who">
                  <span>{acct.name}</span>
                </div>
                <label>
                  {tr("Yelken no")}
                  <input className="num" value={sail} maxLength={12} inputMode="text" autoCapitalize="characters" onChange={(e) => setSail(e.target.value)} />
                </label>
              </>
            )}
            <KorPick />
            <button type="submit" className="btn btn-primary" disabled={!acct.sail && !sail.trim()}>
              {tr("Katıl ve başlat")}
            </button>
          </>
        ) : edit ? (
          <>
            <label>
              {tr("Yelken no")}
              <input className="num" value={sail} maxLength={12} inputMode="text" autoCapitalize="characters" onChange={(e) => setSail(e.target.value)} />
            </label>
            <label>
              {tr("İsim")}
              <input value={name} maxLength={30} autoCapitalize="words" onChange={(e) => setName(e.target.value)} />
            </label>
          </>
        ) : (
          <div className="bz-who">
            <b className="num">{who.sail}</b>
            <span>{who.name}</span>
          </div>
        )}
        {!acct && <KorPick />}
        {!acct && (
          <button type="submit" className="btn btn-primary" disabled={edit && !sail.trim() && !name.trim()}>
            {tr("Katıl ve başlat")}
          </button>
        )}
        {!acct && !edit && (
          <button type="button" className="bz-chg" onClick={change}>
            {tr("Değiştir")}
          </button>
        )}
      </form>
    </div>
  );
}

function useWake(on) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock = null;
    let off = false;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock
        .request("screen")
        .then((l) => (off ? l.release() : (lock = l)))
        .catch(() => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

// Bip sesi (Web Audio): bağlam "Başlat" dokunuşunda açılır. one: kısa bip, two: çift bip, long: uzun bip
let ACTX = null;
function tone(at, len) {
  const c = ACTX;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "square";
  o.frequency.value = 1500;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.5, at + 0.01);
  g.gain.setValueAtTime(0.5, at + len - 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + len + 0.02);
}
function beep(kind) {
  if (!ACTX) return;
  // iPhone sessiz düğmesi açıkken de duyulsun: bip anında ses oturumu "playback" (mikrofon açılırken micReset "auto"ya döndürür)
  try {
    const s = navigator.audioSession;
    if (s && s.type === "auto") s.type = "playback";
  } catch {}
  if (ACTX.state !== "running") ACTX.resume().catch(() => {});
  const t = ACTX.currentTime + 0.02;
  if (kind === "long") tone(t, 1);
  else if (kind === "two") (tone(t, 0.12), tone(t + 0.2, 0.12));
  else if (kind === "go") (tone(t, 0.12), tone(t + 0.18, 0.12), tone(t + 0.36, 0.3));
  else tone(t, 0.15);
}
// Süre başlayınca (Seyhun 2026-11-26 "sporcu anlasın süre başladığını"): geri sayım ilk 3 sn içinde görülürse üç kısa bip
function useBeeps(on, left, dur) {
  const prev = useRef(null);
  useEffect(() => {
    const k = prev.current == null && left != null && dur && left >= dur - 3 ? "go" : beepOf(prev.current, left);
    prev.current = left;
    if (on && k) beep(k);
  }, [on, left, dur]);
}

// Ses öğesi tek: ekran tek, dokunuşla açılan öğe sonra gelen kayıtları çalar
let AUDIO = null;
function audioEl() {
  if (!AUDIO) AUDIO = new Audio();
  return AUDIO;
}

// Gelen mesaj sesli okunur, bas-konuş kaydı çalınır. Ekran açılmadan önceki (taze olmayan) mesaj/ses çalınmaz.
// Hazır kalıp (Seyhun 2026-11-25): ses belgesinde yalnız kalıp kimliği gelir; ses loadKalip ile bir kez indirilir
function useVoice(on, msg, ses, loadKalip) {
  const [talk, setTalk] = useState(false);
  const seen = useRef({ msg: null, ses: null });
  useEffect(() => {
    if (!msg?.id || seen.current.msg === msg.id) return;
    const first = seen.current.msg === null;
    seen.current.msg = msg.id;
    // Anlık: yalnız gönderildiği an (20 sn, sunucu saatiyle) sesli okunur; sayfa sonradan açılınca/bağlanınca eskisi okunmaz
    if (first && !isLive(msg.at, 5000)) return;
    if (!on || !isLive(msg.at)) return;
    // Doğal ses (Gemini, lib/speech/ttsClient.js); giriş yoksa ya da 5 sn'de gelmezse cihaz sesi
    const opts = { style: "asistan", timeoutMs: 5000, onStart: () => setTalk(true), onEnd: () => setTalk(false) };
    if (AUDIO) sayWith(AUDIO, msg.text, opts);
    else sayDevice(msg.text, opts);
  }, [on, msg]);
  // Parça parça bas-konuş (Seyhun 2026-11-25): ses belgesi konuşma sürerken her parçayla güncellenir (seq, son parçada end).
  // Parçalar sırayla kuyruktan çalınır; gelmeyen parça 3 sn beklenip atlanır; "cancel" gelirse çalan konuşma durur.
  const q = useRef({ id: null });
  useEffect(() => {
    const key = ses?.id ? `${ses.id}|${ses.seq ?? ""}|${ses.cancel ? 1 : ""}` : null;
    if (!key || seen.current.ses === key) return;
    const first = seen.current.ses === null;
    seen.current.ses = key;
    const a = AUDIO;
    if (ses.cancel) {
      if (q.current.id === ses.id) {
        clearTimeout(q.current.t);
        q.current = { id: null };
        a?.pause();
        setTalk(false);
      }
      return;
    }
    if (first && !isLive(ses.at, 5000)) return;
    if (!on || !a || !isLive(ses.at)) return;
    if (ses.seq != null) {
      let c = q.current;
      if (c.id !== ses.id) {
        clearTimeout(c.t);
        c = q.current = { id: ses.id, next: ses.prevSeq ?? ses.seq, parts: new Map(), last: null, playing: false, t: 0 };
      }
      if (ses.seq >= c.next) c.parts.set(ses.seq, ses.data);
      if (ses.prevSeq != null && ses.prevData && ses.prevSeq >= c.next && !c.parts.has(ses.prevSeq)) c.parts.set(ses.prevSeq, ses.prevData);
      if (ses.end) c.last = ses.seq;
      const pump = () => {
        if (q.current !== c || c.playing) return;
        clearTimeout(c.t);
        if (c.last != null && c.next > c.last) {
          q.current = { id: c.id };
          return setTalk(false);
        }
        const data = c.parts.get(c.next);
        if (!data) {
          // Sıradaki parça gelmedi: 3 sn bekle, sonra ilk gelmiş parçaya geç (yoksa bekleyiş sürer)
          c.t = setTimeout(() => {
            const later = [...c.parts.keys()].filter((n) => n > c.next).sort((x, y) => x - y)[0];
            if (later == null) return;
            c.next = later;
            pump();
          }, 3000);
          return;
        }
        c.parts.delete(c.next);
        c.playing = true;
        let over = false;
        const done = () => {
          if (over || q.current !== c) return;
          over = true;
          c.playing = false;
          c.next++;
          pump();
        };
        a.onplaying = () => setTalk(true);
        a.onpause = null;
        a.onended = a.onerror = done;
        a.src = `data:${ses.type || "audio/mp4"};base64,${data}`;
        a.play().catch(done);
      };
      pump();
      return;
    }
    clearTimeout(q.current.t);
    q.current = { id: null };
    const play = (data, type) => {
      a.src = `data:${type || "audio/mp4"};base64,${data}`;
      a.onplaying = () => setTalk(true);
      a.onended = a.onerror = a.onpause = () => setTalk(false);
      a.play().catch(() => setTalk(false));
    };
    if (ses.data) play(ses.data, ses.type);
    else if (ses.kalip && loadKalip) loadKalip(ses.kalip).then((x) => x?.data && seen.current.ses === key && play(x.data, x.type || ses.type));
  }, [on, ses]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tarayıcı sesi yalnız dokunuştan sonra çalar: aynı ses öğesi dokunuşta bir kez sessizce çalınır, sonra gelen kayıtlar onunla çalar
  // Ses açıldı mı döner: dokunuşsuz (otomatik katılma) iPhone sesi açmayabilir, o zaman ekranda "Sesi aç" çıkar
  const unlock = async () => {
    let ok = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !ACTX) ACTX = new AC();
      ACTX?.resume().catch(() => {});
    } catch {}
    try {
      const a = AUDIO || (AUDIO = new Audio());
      a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
      ok = await a.play().then(
        () => true,
        () => false,
      );
    } catch {
      ok = false;
    }
    try {
      if ("speechSynthesis" in window) speechSynthesis.speak(new SpeechSynthesisUtterance(""));
    } catch {}
    return ok;
  };
  return [talk, unlock];
}

// Ceza uyarısı (Seyhun 2026-11-25): Yönet ceza verince ilk 10 sn tam ekran (arkası bulanık, geri sayım), asistan sesiyle okunur;
// sonra üstte şerit olarak kalır, Yönet kaldırana kadar. Tam ekrana dokununca hemen şeride iner.
// Konuş kutusu (Seyhun 2026-11-26 "Yönet'teki gibi kare, hissedilsin"): haritayla aynı boyda kare; dokun başla, tekrar dokun gönder.
// Durumlar yazıyla ve renkle: Dokun, konuş · Mikrofon açılıyor · Konuşuyor 0:05 (ses çubukları) · Gönderiliyor · Gönderildi ✓
function TalkTile({ ptt, now }) {
  const rec = ptt.rec;
  const sec = rec ? Math.max(0, Math.floor((now - rec.t0) / 1000)) : 0;
  const ok = !rec && ptt.done && now - ptt.done.at < 2500;
  const st = rec ? "rec" : ptt.arm ? "arm" : ptt.sending ? "send" : ok ? "ok" : "";
  const left = ptt.max - sec;
  const label = { rec: `${tr("Konuşuyor")} · ${Math.floor(sec / 60)}:${pad(sec % 60)}`, arm: tr("Mikrofon açılıyor"), send: tr("Gönderiliyor"), ok: tr("Gönderildi") }[st] || tr("Dokun, konuş");
  return (
    <>
      {rec && (
        <button type="button" className="bz-ttx" onClick={ptt.cancel} data-press>
          {tr("✕ Vazgeç")}
        </button>
      )}
      <button
      type="button"
      className="bz-ptt bz-tt"
      data-st={st || undefined}
      aria-label={rec ? tr("Bitir ve gönder") : tr("Konuş")}
      aria-pressed={!!rec}
      onPointerDown={(e) => ptt.flip(e, "y", null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <small aria-live="polite">{label}</small>
      {rec ? (
        <span className="bz-tkl" aria-hidden="true">
          {[0.5, 0.85, 1, 0.75, 0.55].map((f, i) => (
            <i key={i} style={{ height: `${0.375 + Math.min(1, ptt.lvl * f * 1.6) * 1.5}rem` }} />
          ))}
        </span>
      ) : st === "ok" ? (
        <b>✓</b>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      )}
      <em>{rec ? (left <= 10 ? tr("{n} sn kaldı", { n: left }) : tr("Gönder")) : tr("Antrenöre")}</em>
      {rec && (
        <span className="bz-send" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M3.4 20.4 21 12 3.4 3.6v6.6L15 12 3.4 13.8z" />
          </svg>
        </span>
      )}
    </button>
    </>
  );
}

const PEN_SAID = "sa-bilgi-pen-said";
function penSaid(at) {
  try {
    if (sessionStorage.getItem(PEN_SAID) === String(at)) return true;
    sessionStorage.setItem(PEN_SAID, String(at));
  } catch {}
  return false;
}
const SB_BIG_MS = 6e3;
function PenAlert({ pen, now }) {
  const [seen, setSeen] = useState(null);
  if (pen?.at && seen?.at !== pen.at) setSeen({ at: pen.at, k: pen.k, until: now + (pen.k === "sb" ? SB_BIG_MS : PEN_BIG_MS) });
  // Antrenör cezayı 5 sn sonra kaldırır (2026-11-26); tam ekran yine de 10 sn'sini bitirir, sonra şerit çıkmaz
  const big = seen && now < seen.until ? seen : null;
  const p = PEN[pen?.k] || (big && PEN[big.k]);
  // Ceza gelince yalnız sesli söylenir, bip yok (Seyhun 2026-11-28 "o sesi kaldır, bir ceza dönüşü demesi yeter"); aynı ceza bir kez okunur
  useEffect(() => {
    if (!pen?.at || !PEN[pen.k] || Date.now() - pen.at > 120e3 || penSaid(pen.at)) return;
    const text = PEN[pen.k].say;
    const opts = { style: "asistan", timeoutMs: 5000 };
    if (AUDIO) sayWith(AUDIO, text, opts);
    else sayDevice(text, opts);
  }, [pen?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return null;
  const left = big ? Math.ceil((big.until - now) / 1000) : 0;
  if (left > 0)
    return (
      <button type="button" className="bz-penb" data-k={big.k} onClick={() => setSeen((x) => x && { ...x, until: 0 })} aria-live="assertive">
        {big.k === "sb" ? (
          <svg className="bz-pfl" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M12 4v40" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M14 7h24l-5 8 5 8H14z" fill="currentColor" />
          </svg>
        ) : (
          <small>{tr("Antrenör")}</small>
        )}
        {/* Ad büyük, açıklama altında; derece ve Fransızca yok (Seyhun 2026-11-29). Sarı bayrak: tam sarı ekran, 6 sn (2026-12-22) */}
        <b className="pn">{p.name}</b>
        {big.k === "sb" ? <i>{tr("2 ceza dönüşü yap")}</i> : p.deg ? <i>{p.deg}</i> : null}
        <em className="num">{left}</em>
      </button>
    );
  return (
    <div className="bz-pens" data-k={pen.k} role="status">
      <span>{p.name}</span>
      {p.deg ? <i>{p.deg}</i> : null}
    </div>
  );
}

// Antrenörün sesli notları (Seyhun 2026-11-25): Yönet'te bu sporcuya bırakılan notlar; sağ üstte "Notlar" (bugünkü sayısı), dokununca liste, dinle
const todayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
function Notlar({ org, pub, dev, now }) {
  const list = useNotlar(org, pub, dev);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState("");
  if (!list.length) return null;
  const today = todayKey(now);
  const n = list.filter((x) => x.day === today).length;
  const play = async (x) => {
    if (playing === x.id) {
      AUDIO?.pause();
      return setPlaying("");
    }
    setPlaying(x.id);
    const a = audioEl();
    const d = await notSes(org, pub, x.id);
    if (!d?.data) return setPlaying("");
    a.src = `data:${d.type || x.type || "audio/mp4"};base64,${d.data}`;
    a.onended = a.onerror = a.onpause = () => setPlaying((p) => (p === x.id ? "" : p));
    a.play().catch(() => setPlaying(""));
  };
  return (
    <>
      <button type="button" className="bz-notb" onClick={() => setOpen(true)} data-press>
        Notlar{n ? <b className="num">{n}</b> : null}
      </button>
      {open && (
        <div className="bz-notl" role="dialog" aria-label={tr("Antrenörün notları")}>
          <div className="bz-notl-in">
            <div className="bz-notl-h">
              <b>{tr("Antrenörün notları")}</b>
              <button type="button" onClick={() => (AUDIO?.pause(), setOpen(false))} aria-label={tr("Kapat")} data-press>
                ✕
              </button>
            </div>
            {list.map((x) => (
              <button key={x.id} type="button" className="bz-notr" data-on={playing === x.id ? "1" : undefined} onClick={() => play(x)} data-press>
                <i aria-hidden="true">{playing === x.id ? "❚❚" : "▶"}</i>
                <span>{x.day === today ? "Bugün" : new Date(`${x.day}T12:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}</span>
                <small className="num">
                  {new Date(x.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} · {x.dur} sn
                </small>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Tape({ h }) {
  const W = 300;
  const px = 3.2;
  const L = {
    0: "K",
    45: "KD",
    90: "D",
    135: "GD",
    180: "G",
    225: "GB",
    270: "B",
    315: "KB",
  };
  const ticks = [];
  if (h != null)
    for (let d = Math.ceil((h - 50) / 5) * 5; d <= h + 50; d += 5) {
      const x = W / 2 + (d - h) * px;
      const dd = ((d % 360) + 360) % 360;
      const maj = dd % 15 === 0;
      ticks.push(<line key={`l${d}`} x1={x} x2={x} y1={maj ? 6 : 12} y2={20} style={{ stroke: maj ? "var(--bz-tick)" : "var(--bz-tick2)" }} strokeWidth="1.4" />);
      if (dd % 45 === 0)
        ticks.push(
          <text key={`t${d}`} x={x} y="32" className="bz-tl">
            {L[dd]}
          </text>,
        );
      else if (maj)
        ticks.push(
          <text key={`t${d}`} x={x} y="32" className="bz-tn">
            {dd}
          </text>,
        );
    }
  return (
    <svg className="bz-tape" viewBox={`0 0 ${W} 34`} preserveAspectRatio="none" aria-hidden="true">
      {ticks}
      <path d={`M${W / 2 - 6} 0 L${W / 2 + 6} 0 L${W / 2} 8 Z`} style={{ fill: "var(--bz-acc)" }} />
      <line x1={W / 2} x2={W / 2} y1="0" y2="22" style={{ stroke: "var(--bz-acc)" }} strokeWidth="2" />
    </svg>
  );
}

// Rüzgâr göstergesi (Seyhun 2026-11-15): halkanın üstü teknenin burnu; mavi ok rüzgârın geldiği yerden içeri. Yanında rüzgâr yönü
// ve burna göre açısı ("27° iskeleden"). Rüzgâr Yönet › Parkur'da girilir
function WindDial({ wind, head }) {
  if (wind == null) return null;
  const r = windRel(wind, head);
  return (
    <div className="bz-wind">
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        <circle r="44" className="bz-wr" />
        <path d="M0 -44 L0 -35" className="bz-wb" />
        {r && (
          <g transform={`rotate(${r.rel})`}>
            <path d="M0 -47 L0 -13" className="bz-wa" />
            <path d="M-9 -23 L0 -11 L9 -23" className="bz-wa" />
          </g>
        )}
      </svg>
      <div className="bz-wt">
        <b className="num">{wind}°</b>
        {r && (
          <span>
            {r.side ? (
              <>
                <em className="num">{r.deg}°</em> {r.side}
              </>
            ) : r.rel === 0 ? (
              tr("tam burundan")
            ) : (
              tr("tam kıçtan")
            )}
          </span>
        )}
      </div>
    </div>
  );
}

// Teknenin kendi konumu (ekranda harita için) ve son 10 dk izi (5 sn'de bir nokta). err: konum alınamıyorsa kısa sebep
// (Seyhun 2026-11-15 Android'de harita/konum boş kaldı: hata sessizce yutuluyordu). Yüksek doğruluk 20 sn'de konum vermezse
// (içeride GPS tutmaz, Google servisi olmayan telefon) düşük doğrulukla (ağ) da denenir.
const noGeo = () => !navigator.geolocation || window.isSecureContext === false;
const GEO_ERR = { 1: "Konum izni verilmedi", 2: "Konum bulunamadı, telefonda konum açık mı?", 3: "Konum bekleniyor…" };
// İzin yoksa kullanıcı uğraşmasın (Seyhun 2026-11-15): "Konum iznini ver" düğmesi izni yeniden ister; telefon artık sormuyorsa
// (kalıcı red) o cihaza göre nereden açılacağı tek satırla yazılır.
function geoHelp() {
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const app = !!window.Capacitor?.isNativePlatform?.();
  if (app && ios) return tr("iPhone Ayarlar › Velora › Konum › Uygulamayı Kullanırken");
  if (app) return tr("Telefon Ayarlar › Uygulamalar › Velora › İzinler › Konum › İzin ver");
  if (ios) return tr("iPhone Ayarlar › Gizlilik › Konum Servisleri açık olsun; Safari'de adres çubuğundaki aA › Web Sitesi Ayarları › Konum › İzin Ver");
  return tr("Adres çubuğunun solundaki simge › İzinler › Konum › İzin ver, sonra sayfayı yenile");
}
function useMyPos(on) {
  const [pos, setPos] = useState({ me: null, trail: [], err: "", denied: false, help: "" });
  const [run, setRun] = useState(0);
  // Düğme: izni dokunuşla yeniden ister; verilirse izleme baştan başlar, yine red gelirse ayar yolu gösterilir
  const ask = () => {
    try {
      navigator.geolocation.getCurrentPosition(
        () => {
          setPos((o) => ({ ...o, err: "", denied: false, help: "" }));
          setRun((n) => n + 1);
        },
        (e) => setPos((o) => (e?.code === 1 ? { ...o, help: geoHelp() } : { ...o, err: tr(GEO_ERR[e?.code] || "Konum alınamadı"), denied: false })),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
      );
    } catch {}
  };
  useEffect(() => {
    if (!on) return;
    if (noGeo()) return;
    let last = 0;
    let got = false;
    const ok = (p) => {
      got = true;
      const me = { lat: p.coords.latitude, lon: p.coords.longitude };
      // GPS rota (yalnız hareket hâlinde, >1 kn): pusula sensörü yoksa yön buradan gösterilir
      const cog = Number.isFinite(p.coords.heading) && p.coords.speed > 0.5 ? Math.round(p.coords.heading) : null;
      MYPOS = me;
      const t = Date.now();
      setPos((o) => {
        const add = t - last > 5000;
        if (add) last = t;
        return { me, cog, err: "", trail: add ? [...o.trail.filter((x) => t - x.t < 600e3), { ...me, t }] : o.trail };
      });
    };
    const bad = (e) => !got && setPos((o) => ({ ...o, err: tr(GEO_ERR[e?.code] || "Konum alınamadı"), denied: e?.code === 1 }));
    const w1 = navigator.geolocation.watchPosition(ok, bad, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    let w2 = null;
    const slow = setTimeout(() => {
      if (!got) w2 = navigator.geolocation.watchPosition(ok, bad, { enableHighAccuracy: false, maximumAge: 30000, timeout: 30000 });
    }, 20000);
    return () => {
      clearTimeout(slow);
      navigator.geolocation.clearWatch(w1);
      if (w2 != null) navigator.geolocation.clearWatch(w2);
    };
  }, [on, run]);
  const none = useSyncExternalStore(noSub, noGeo, () => false);
  return none ? { ...pos, err: tr("Bu tarayıcı konum vermiyor, linki Chrome ya da Safari'de aç"), ask } : { ...pos, ask };
}

function GeoAsk({ pos }) {
  return (
    <span className="bz-geo">
      <button type="button" className="bz-geo-b" onClick={pos.ask}>
        {tr("Konum iznini ver")}
      </button>
      {pos.help && <span className="bz-geo-h">{pos.help}</span>}
    </span>
  );
}

// pub: herkese açık linkle (/ekran/{anahtar}) girişsiz açılış; veri kopya belgeden, pusula kaydı yok, geri düğmesi yok
// Yarış ekranı (Seyhun 2026-12-08 "yarış özelinde pusula, saat başlatılınca saat"): takipteki yarışın sayacı (/api/canli?sure=1),
// 1 sn'de bir. Yalnız izleme: kanal, ses, mesaj, ceza, harita yok; sayacı yalnız Yarış Yönet başlatır.
// Sporcunun kendi cezası (Seyhun 2026-12-08): yelken no ya da adıyla eşleşen; en çok bir ceza + sarı bayrak
function myPens(list, who, pname) {
  if (!Array.isArray(list) || !list.length) return null;
  const sail = String(who?.sail || "");
  const keys = new Set([who?.name, pname].filter(Boolean).map(nameKey).filter((k) => k.length >= 3));
  const mine = list.filter((x) => (sail && x.sail === sail) || (x.name && keys.has(nameKey(x.name))));
  const pen = mine.find((x) => x.code !== "SB");
  const sb = mine.find((x) => x.code === "SB");
  return [pen, sb].filter(Boolean);
}

// n, s: sporcunun adı ve yelken numarası; verilirse sunucu sporcunun grubunu (my) ve grupların sürelerini (gs) da döner
const mmssL = (x) => `${Math.floor(Math.max(0, x) / 60)}:${String(Math.max(0, x) % 60).padStart(2, "0")}`;
function useYarisSure(id, n = "", s = "") {
  const [v, setV] = useState({ id: "", d: undefined });
  useEffect(() => {
    if (!id) return;
    let on = true;
    const me = n || s ? `&n=${encodeURIComponent(n)}&s=${encodeURIComponent(s)}` : "";
    const load = () =>
      fetch(`/api/canli?id=${encodeURIComponent(id)}&sure=1${me}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : r.status === 404 ? { gone: true } : null))
        .then((j) => on && j && setV({ id, d: j.gone ? null : { timer: j.timer || null, label: j.label || "", grp: j.grp || "", my: j.my || "", gs: Array.isArray(j.gs) ? j.gs : [], name: j.name || "", flags: Array.isArray(j.flags) ? j.flags : [], pens: Array.isArray(j.pens) ? j.pens : [], show: SHOW_DEF } }))
        .catch(() => {});
    load();
    const i = setInterval(() => !document.hidden && load(), 1000);
    return () => ((on = false), clearInterval(i));
  }, [id, n, s]);
  return v.id === id ? v.d : undefined;
}

export function BilgiScreen({ pub = "", yaris = "" }) {
  const router = useRouter();
  const { profile } = useAuth();
  // Sporcu (öğrenci) yarışta kendi tekne ekranında kalır (kanal, mesaj, ceza, bas-konuş); yalnız süre Yarış Yönet'in sayacı (Seyhun 2026-12-08 örnek 1).
  // Diğerleri (veli) yalnız izler: pusula + süre.
  const sp = profile?.kind === "athlete" || profile?.kind === "student";
  const izle = !!yaris && !sp;
  const org = pub || izle ? "" : profile?.orgId || "";
  const own = useBilgi(org);
  const ownSes = useBilgiDoc(org, "ses");
  const [pb, pses, porg, pwhy] = usePublic(pub);
  const [who, setWho] = useState(null);
  const ry = useYarisSure(yaris, sp ? who?.name || profile?.name || "" : "", sp ? who?.sail || "" : "");
  // Kendi grubunun süresi (Seyhun 2026-12-10, örnek 3DapDUfkjdHx6ncMUr6SBc): büyük süre, sıra ve sesler yalnız sporcunun grubu için.
  // Ortak sayaç onun grubundaysa o (durdur/devam dahil); değilse grubun bugünkü son startından. Diğer gruplar altta küçük.
  const myG = sp && ry?.my ? ry.gs.find((x) => x.g === ry.my) || null : null;
  const myTimer = !myG ? null : ry.grp === ry.my && ry.timer ? ry.timer : myG.k === "cd" || myG.k === "run" ? { mode: "start", dur: 300, end: myG.at, left: null } : null;
  const myLabel = myG ? [myG.g, myG.k === "cd" || myG.k === "run" ? myG.no : ""].filter(Boolean).join(" · ") : "";
  const ownRy = myG ? { timer: myTimer, label: myLabel } : ry?.timer ? { timer: ry.timer, label: ry.label } : null;
  const b = izle ? ry : yaris ? (own && ownRy ? { ...own, timer: ownRy.timer, label: ownRy.label || own.label } : own) : pub ? pb : own;
  const ses = izle ? null : pub ? pses : ownSes;
  const [on, setOn] = useState(false);
  // Sunucu saati farkı (lib/serverClock): açılışta ve öne gelince ölçülür (anlık sesler yalnız gönderildiği an çalar)
  useEffect(() => {
    syncClock();
    const v = () => document.visibilityState === "visible" && syncClock();
    document.addEventListener("visibilitychange", v);
    return () => document.removeEventListener("visibilitychange", v);
  }, []);
  // Antrenör düğmesi (Seyhun 2026-12-22): sürekli açık harita ve Konuş kutusu yerine tek düğme; basınca Konuş | Harita seçilir
  const [pn, setPn] = useState("");
  const koc = useBilgiDoc(pn === "harita" ? org : "", "koc");
  const kor = useKoruyucu();
  const now = useTick(250);
  const h = useHeading(on);
  useRecord(on, org, profile?.uid, profile?.name);
  useWake(on);
  useLock();
  // Kanal: yalnız açık kanala katılınca çalışır; kanal kapanır ya da yenisi açılırsa ekran yeniden katılma kartına döner
  // Süresi dolan kanal (kendiliğinden kapanma) Yönet kapatmasa da kapalı sayılır
  const kanal0 = b === undefined ? undefined : b?.kanal || null;
  const kanal = kanal0?.open && !kanalLive(kanal0, now) ? { ...kanal0, open: false } : kanal0;
  const [joined, setJoined] = useState("");
  // Bir kez katılan ekran (Seyhun 2026-11-25 "kanal hep aynı, günler ayrı") Yönet yeni günü başlatınca kendiliğinden o güne geçer
  const active = on && !!kanal?.open && !!joined;
  const dev = useSyncExternalStore(noSub, deviceId, () => "");
  const forMe = (x) => x && isFor(x.to, dev);
  const myMsg = forMe(b?.msg) ? b.msg : null;
  const mySes = forMe(ses) ? ses : null;
  const fresh = [myMsg, mySes].filter((x) => x?.id && now - x.at < FRESH_MS).sort((x, y) => y.at - x.at)[0];
  const goOff = usePresence(active, who, pub ? porg : org, pub, profile?.uid, kanal?.id || "", active ? fresh?.id || "" : "");
  // Hesapla girişte kimlik hesaptan (isim + kayıtlı yelken no); girişsiz linkte bu telefonda saklı olan
  const acct = useTekneKim(profile);
  const [talk, unlock] = useVoice(active, myMsg, mySes, (id) => kalipSes(org, pub, id));
  const pos = useMyPos(active);
  const { data: mine } = useCanliRace(active && !!who?.sail, 60e3);
  // Sporcudan Yönet'e bas-konuş (Seyhun 2026-11-17, örnek C): altta ortada mikrofon; basılı tut, konuş, bırakınca Yönet'e gider
  // Yönet'teki gibi aç/kapa (Seyhun 2026-11-26): dokun başlasın, tekrar dokun gönder; en çok 60 sn
  const ptt = usePtt({ send: (blob, sec) => sendGelen(dev, { org: pub ? porg : org, k: pub, ch: kanal?.id || "", sail: who?.sail, name: who?.name, uid: profile?.uid }, blob, sec), max: 60 });

  // Tek dokunuş: pusula izni (iPhone), sesin açılması ve ekranın açık kalması tarayıcının dokunuş istediği işler
  // Otomatik katılmada (dokunuşsuz) iPhone sesi ya da pusulayı açmazsa üstte tek "Sesi aç" düğmesi; dokununca ikisi de açılır
  const [sesAc, setSesAc] = useState(false);
  const izin = async () => {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") return (await DeviceOrientationEvent.requestPermission()) === "granted";
    } catch {
      return false;
    }
    return true;
  };
  const start = async (w, oto = false) => {
    setWho(w);
    setJoined(kanal?.id || "");
    const pus = await izin();
    // Konum izni dokunuşla istensin (bazı tarayıcılar dokunuşsuz isteği göstermiyor)
    try {
      navigator.geolocation?.getCurrentPosition(
        () => {},
        () => {},
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
      );
    } catch {}
    const ses = await unlock();
    if (oto && (!ses || !pus)) setSesAc(true);
    // Tam ekran yalnız tarayıcıda: uygulamada (iPhone kabuğu, ana ekran uygulaması) iOS üstte site adresli "tam ekran" şeridi gösteriyordu
    // (Seyhun 2026-11-15); uygulama zaten tam ekran
    const app = !!window.Capacitor?.isNativePlatform?.() || window.navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches;
    if (!app)
      try {
        await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
      } catch {}
    setOn(true);
  };
  const canBack = useSyncExternalStore(noSub, () => window.history.length > 1, () => false);
  const leave = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    goBack(router, "/");
  };
  // Çıkış (Seyhun 2026-11-25, geri düğmesinin yerine): iki dokunuş (denizde yanlışlıkla çıkılmasın: ilki "Çıkılsın mı?", 3 sn içinde
  // ikincisi çıkar). GPS, iz, pusula kaydı, ses ve ekran kilidi durur; Yönet'te tekne hemen Offline, konumu gösterilmez.
  const [bye, setBye] = useState(0);
  useEffect(() => {
    if (!bye) return;
    const t = setTimeout(() => setBye(0), 3000);
    return () => clearTimeout(t);
  }, [bye]);
  const exit = async () => {
    if (bye !== 1) return setBye(1);
    setBye(2);
    try {
      speechSynthesis?.cancel();
    } catch {}
    try {
      AUDIO?.pause();
    } catch {}
    await goOff();
    setOn(false);
    setJoined("");
    setBye(0);
    if (!pub || canBack) leave();
  };

  const d = new Date(now);
  // Her zaman gündüz/kâğıt görünüm (Seyhun 2026-12-06 "Her zaman kâğıt"; eskiden gece koyu)
  // Yönet'in yazdığı süre sunucu saatiyle (srv): bu telefonun saat farkı eklenir (Seyhun 2026-12-22 "sporcuda geç başlıyor")
  const sv = startView(b?.timer, now + (b?.timer?.srv ? clockOffset() : 0));
  const dur = b?.timer?.dur ?? 300;
  const seq = sv.phase === "down" && dur === 300 ? seqMarks(sv.left) : null;
  // Mesaj (kalıp dahil) 15 sn görünür, sonra kaybolur; sabitlenen de ekranda kalmaz (Seyhun 2026-11-28 "her zaman bir süre sonra kaybolmalı")
  const msg = myMsg && now - myMsg.at < MSG_SHOW_MS ? myMsg : null;
  const mode = screenMode(sv);
  const show = b?.show || SHOW_DEF;
  useBeeps(on, sv.phase === "down" || sv.phase === "up" ? sv.left : null, sv.phase === "down" ? dur : 0);
  // Pusula sensörü yoksa (masaüstü, izin yok) hareket hâlinde GPS rotası; o da yoksa sade boş durum, "---" değil (Seyhun 2026-12-17)
  const hh = h ?? pos.cog ?? null;
  const compass = (
    <div className="bz-cmp">
      {hh == null ? (
        <div className="bz-hd bz-hd0 num" aria-label={tr("Pusula bekleniyor")}>–</div>
      ) : (
        <div className="bz-hd num">{hh}°</div>
      )}
      <div className="bz-dn num">{hh == null ? "Pusula" : dirName(hh)}</div>
      <Tape h={hh} />
    </div>
  );
  const course = buildCourse(b?.parkur);
  const wind = <WindDial wind={course.up} head={hh} />;
  // Harita köşede küçük (Seyhun 2026-11-18 örnek B "pusula ortada büyük, konum ek bilgi"): dokununca tam ekran, tekrar dokununca küçülür
  // Yarışta (Seyhun 2026-12-10 "navigasyonu ve antrenöre konuşu kaldıralım"): pusula, rüzgâr oku, harita ve Konuş kutusu yok;
  // bayraklar, kendi grup süresi, diğer gruplar ve saat kalır
  const nav = !yaris;
  const showMap = nav && !izle && active && pn === "harita";
  const mapNote = pos.me ? "" : pos.denied ? <GeoAsk pos={pos} /> : pos.err || tr("Konum bekleniyor…");
  // Haritada yalnız sen ve antrenör (son 10 dk konumu); diğer sporcular yok
  const kocB = koc && Number.isFinite(koc.lat) && now - (koc.t || 0) < 600e3 ? [{ id: "koc", lat: koc.lat, lon: koc.lon, sail: tr("Antrenör") }] : [];
  const map = (
    <div className="bz-rt big" role="button" tabIndex={0} aria-label={tr("Haritayı kapat")} onClick={(e) => !e.target.closest("button") && setPn("")}>
      <CourseMap course={course} me={pos.me} head={hh} trail={pos.trail} boats={kocB} className="bz-map" note={mapNote} />
      <button type="button" className="bz-mx" onClick={() => setPn("")} aria-label={tr("Kapat")} data-press>
        ✕
      </button>
    </div>
  );
  const csLine = b?.state ? <div className="bz-cs">{b.state}</div> : null;
  const otherGs = myG ? ry.gs.filter((x) => x.g !== myG.g && x.k) : [];
  const others = otherGs.length ? (
    <div className="bz-og">
      {otherGs.map((x) => (
        <div key={x.g}>
          <span>
            {x.g} · {x.k === "cd" ? tr("start") : x.k === "run" ? tr("yarışta") : tr("tehir")}
          </span>
          {x.k !== "ap" && <b className="num">{x.k === "cd" ? mmssL(Math.ceil((x.at - now) / 1000)) : mmssL(Math.floor((now - x.at) / 1000))}</b>}
        </div>
      ))}
    </div>
  ) : null;
  const myWait = myG && !myTimer ? (myG.k === "ap" ? tr("tehir") : tr("sırada")) : "";
  // Kendi sırası, grubu, grubunun startı (Seyhun 2026-11-19 örnek onaylandı): o günün yarışından, yelken numarasıyla; yalnız start öncesi
  // Veri gelene kadar bu telefonda saklı son satır gösterilir; alan sonradan "tık" diye gelmez (Seyhun 2026-11-26)
  const meKey = who?.sail ? `sa-bilgi-me-${who.sail}` : "";
  const meSaved = useSyncExternalStore(noSub, () => meRead(meKey), () => "");
  const meFresh = mine ? mineOf(mine, who?.sail, now) : null;
  const meJson = mine ? JSON.stringify(meFresh && { ...meFresh, d: dayKey(now) }) : "";
  useEffect(() => {
    if (meKey && meJson) meWrite(meKey, meJson);
  }, [meKey, meJson]);
  const me = mine ? meFresh : meParse(meSaved, now);
  const meLine =
    me && (me.p !== "" || me.g || me.at) ? (
      <div className="bz-me num">
        {me.p !== "" && (
          <span>
            <small>{tr("Genel")}</small>
            <b>
              {`${me.p}${/^\d+$/.test(String(me.p)) ? "." : ""}`}
              {me.n ? <em>/{me.n}</em> : null}
            </b>
          </span>
        )}
        {me.g && (
          <span>
            <small>{me.gday === "Bugün" ? tr("Grup") : me.gday}</small>
            <b>
              <i style={{ background: groupColor(me.g) || "#ffd23f" }} aria-hidden="true" />
              {me.g}
            </b>
          </span>
        )}
        {me.at && (
          <span>
            <small>{me.now ? tr("Yarışta") : tr("Start")}</small>
            <b>{me.at}</b>
          </span>
        )}
      </div>
    ) : null;

  return (
    <main className={`bz dz dzp ${liveHead.variable}${kor ? ` bz-kor bz-kor-${kor}` : ""}${active && nav ? " bz-pton" : ""} bz-day bz-m-${mode}${mode === "pre" && sv.phase !== "none" ? " bz-cnt" : ""}`} data-bilgi>
      {active && (
        <button type="button" className="bz-out" data-ask={bye ? "1" : undefined} onClick={exit} disabled={bye === 2} data-press>
          {bye === 2 ? tr("Çıkılıyor…") : bye ? tr("Çıkılsın mı?") : tr("Çıkış")}
        </button>
      )}
      {active && <PenAlert pen={b?.ceza?.[dev]} now={now} />}
      {talk && (
        <span className="bz-talk" role="status">
          {tr("Yönet")}
          <Wave />
        </span>
      )}
      {active && nav && (pn === "konus" || ptt.rec || ptt.arm || ptt.sending) && (
        <>
          {!ptt.rec && (
            <button type="button" className="bz-tcx" onClick={() => setPn("")} aria-label={tr("Kapat")} data-press>
              ✕
            </button>
          )}
          <TalkTile ptt={ptt} now={now} />
        </>
      )}
      {active && nav && !(pn === "konus" || ptt.rec || ptt.arm || ptt.sending) && (
        <button type="button" className="bz-tt bz-ant" onClick={() => setPn("menu")} aria-haspopup="dialog" data-press>
          <small>{tr("Antrenör")}</small>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 20c1-3.5 3.8-5.5 7-5.5s6 2 7 5.5" />
          </svg>
        </button>
      )}
      {active && nav && pn === "menu" && (
        <div className="bz-anm-dim" onClick={(e) => e.target === e.currentTarget && setPn("")}>
          <div className="bz-anm" role="dialog" aria-label={tr("Antrenör")}>
            <button type="button" onClick={() => setPn("konus")} data-press>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
              {tr("Konuş")}
            </button>
            <button type="button" onClick={() => setPn("harita")} data-press>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />
              </svg>
              {tr("Harita")}
            </button>
            <button type="button" className="bz-anx" onClick={() => setPn("")} data-press>
              {tr("Vazgeç")}
            </button>
          </div>
        </div>
      )}
      {mode === "last" && (
        <div className="bz-last">
          <div className="bz-lm num">{sv.txt}</div>
          {b?.label && <div className="bz-ll">{b.label}</div>}
        </div>
      )}
      {mode === "race" && (
        <>
          {/* Start sonrası (Seyhun 2026-11-15): üst yarı büyük pusula (+ rüzgâr), alt yarı harita; en altta solda akan süre, sağda saat */}
          <div className="bz-top">
            {nav && show.pusula && compass}
            {nav && show.ruzgar && wind}
            {show.parkur && csLine}
          </div>
          {others}
          {(show.sure || show.saat) && (
            <div className="bz-foot num">
              <span>
                {show.sure && sv.txt}
                {show.sure && b?.label && <small>{b.label}</small>}
              </span>
              {show.saat && (
                <span className="bz-fclk" aria-label={tr("Saat")}>
                  {pad(d.getHours())}:{pad(d.getMinutes())}
                </span>
              )}
            </div>
          )}
        </>
      )}
      {mode === "pre" && (
        <>
          {nav && compass}
          {nav && wind}
          {csLine}
          {meLine}
          {sv.phase === "none" && myWait && (
            <div className="bz-tm bz-wt">
              <div className="bz-cd num">{myG.g}</div>
              <div className="bz-ln">{myWait}</div>
            </div>
          )}
          {others}
          {sv.phase !== "none" && (
            <div className="bz-tm">
              {seq && (
                <div className="bz-seq">
                  {seq.map((x) => (
                    <div key={x.m} className={x.on ? "on" : x.done ? "done" : ""}>
                      {x.m}
                    </div>
                  ))}
                </div>
              )}
              <div className="bz-cd num">{sv.txt}</div>
              {(b?.label || pFlag(sv.left, dur)) && (
                <div className="bz-ln">
                  {b?.label && <span>{b.label}</span>}
                  {pFlag(sv.left, dur) && (
                    <span className="bz-flag">
                      <i />{tr("P")}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {msg && (
        <div className="bz-msg" role="status">
          <time className="num">
            {pad(new Date(msg.at).getHours())}:{pad(new Date(msg.at).getMinutes())}
          </time>
          <p>
            {msg.to && <em>{tr("Sana")}</em>}
            {msg.text}
          </p>
        </div>
      )}
      {mode !== "race" && (
        <span className="bz-clk num" aria-label={tr("Saat")}>
          {pad(d.getHours())}:{pad(d.getMinutes())}
        </span>
      )}
      {showMap && map}
      {dev && !izle && <Notlar org={org} pub={pub} dev={dev} now={now} />}
      {active && sesAc && (
        <button
          type="button"
          data-press
          className="bz-sesac"
          onClick={async () => {
            await izin();
            await unlock();
            setSesAc(false);
          }}
        >
          {tr("Sesi aç")}
        </button>
      )}
      {izle && on && (
        <button type="button" className="bz-out" onClick={leave} data-press>
          {tr("Çıkış")}
        </button>
      )}
      {yaris && (izle ? on : active) && <Bayraklar list={ry?.flags} className="bf-bz" pens={izle ? null : myPens(ry?.pens, who, profile?.name)} />}
      {izle && !on && <IzleCard race={b} onGo={() => izin().then(() => setOn(true))} onClose={leave} />}
      {!izle && !active && <StartCard onGo={start} onClose={!pub || canBack ? leave : null} kanal={kanal} why={pub ? pwhy : ""} acct={acct} uid={profile?.uid || ""} />}
    </main>
  );
}

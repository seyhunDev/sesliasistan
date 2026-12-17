"use client";

import { useEffect, useState } from "react";
import { doc } from "firebase/firestore";
import { updateDoc } from "@/lib/firebase/write";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { MicTest } from "@/features/permissions/PermissionsCard";
import { openOnboarding } from "@/features/onboarding/Onboarding";
import { RATES, SAMPLE, useTts } from "@/features/speech/TtsProvider";
import { voiceHelp, voiceLabel, voiceQuality } from "@/lib/speech/speakText";
import { GOOGLE_VOICES } from "@/lib/speech/googleVoices";
import { usePermissions } from "@/hooks/usePermissions";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { PERM_LABEL, PERM_NAMES, appAllowed, permissionHelp, setAppAllowed } from "@/lib/permissions";
import { disableReminders, enableReminders, loadReminders, needsInstall, pushConfigured, pushSupported, setLead, testPush } from "@/lib/push";
import { LEADS } from "@/lib/reminders";
import { WIND_KN, WIND_KNS } from "@/lib/notifyExtra";
import { SIZES, applySize } from "@/lib/textSize";
import { LANGS, LANG_NAMES } from "@/lib/i18n";
import { useLang } from "@/features/i18n/LangProvider";
import { THEMES, applyTheme, readTheme } from "@/lib/theme";
import { getPlace, placeLabel, searchPlaces, setPlace } from "@/features/weather/weather";
import { Badge, Btn, Chips, Mini, Row, Switch } from "./ui";
import { useRaceHome } from "@/features/athletes/raceHome";
import { canSeeAthletes } from "@/features/athletes/access";
import { saveTekneKim, useTekneKim } from "@/features/bilgi/bilgiStore";
import { WA_GROUP_MAX, WA_GROUP_NAMES, cleanWaGroups, cleanWaLink } from "@/lib/waGroups";
import { t as tr } from "@/lib/i18n";

// Ayarlar sayfasının satırları. Sayfa bunları Genel, Bildirimler, Asistan, Hesap olarak dizer; seyrek kullanılanlar
// (bağlantılar, veri, testler) alttan açılan pencerelerde durur. Ayrıntı dokununca satırın altında açılır.

const saveUser = (uid, patch) => updateDoc(doc(db, "users", uid), patch);

// Dokununca altı açılan satır (az kullanılan ayarlar için)
// bare: yalnız içerik (başlığı olan bir pencerede, Testler › Araçlar)
export function Fold({ children, bare, ...row }) {
  const [open, setOpen] = useState(false);
  if (bare) return <div className="-mx-4">{children}</div>;
  return (
    <Row {...row} open={open} onClick={() => setOpen((v) => !v)}>
      {open && <div className="fade-in">{children}</div>}
    </Row>
  );
}

// ---- Yazı boyutu (seçince hemen uygulanır, her cihazda aynı) ----
export function SizeRow() {
  const { profile } = useAuth();
  const toast = useToast();
  const [size, setSize] = useState(profile?.textSize || "");
  const pick = (v) => {
    const prev = size;
    setSize(v);
    applySize(v);
    saveUser(profile.uid, { textSize: v }).catch(() => {
      setSize(prev);
      applySize(prev);
      toast("Kaydedilemedi, tekrar dene");
    });
  };
  return (
    <Fold title="Yazı boyutu" sub={SIZES.find(([v]) => v === size)?.[1]} right={<Mini pct={((Math.max(0, SIZES.findIndex(([v]) => v === size)) + 1) / SIZES.length) * 100} />}>
      <Chips value={size} options={SIZES} onChange={pick} />
    </Fold>
  );
}

// ---- Dil (lib/i18n): seçince hemen uygulanır, kullanıcı kaydına yazılır (her cihazda aynı) ----
export function LangRow() {
  const { lang, setLang } = useLang();
  return (
    <Fold title="Dil" sub={LANG_NAMES[lang]}>
      <Chips value={lang} options={LANGS.map((l) => [l, LANG_NAMES[l]])} onChange={setLang} />
    </Fold>
  );
}

// ---- Görünüm: açık / koyu (yalnız bu cihazda; otomatikte telefonun ayarını izler) ----
export function ThemeRow() {
  const [theme, setTheme] = useState(readTheme); // sunucu yalnız açılış ekranını çizer, ayarlar tarayıcıda açılır
  const pick = (v) => {
    setTheme(v);
    applyTheme(v);
  };
  return (
    <Fold title="Görünüm" sub={THEMES.find(([v]) => v === theme)?.[1]}>
      <Chips value={theme} options={THEMES} onChange={pick} />
    </Fold>
  );
}

// ---- Sesli yanıt ----
// Açıkken altında ses, hız ve "Dene" çıkar. En doğal ses iPhone'da indirilen Premium/Gelişmiş Türkçe sestir.
export function VoiceRow() {
  const tts = useTts();
  if (!tts.supported) return null;
  const best = tts.voices.find((v) => voiceQuality(v) > 0);
  const using = tts.voices.find((v) => v.voiceURI === tts.voiceUri) || best;
  return (
    <Row title="Sesli yanıt" right={<Switch on={tts.enabled} onChange={() => tts.toggle()} label="Sesli yanıt" />}>
      {tts.enabled && (
        <div className="fade-in space-y-2.5 px-4 pb-3.5">
          {tts.voices.length > 0 && (
            <label className="flex items-center gap-2 text-[0.8125rem] text-mut">
              {tr("Ses")}
              <select
                value={tts.voiceUri}
                onChange={(e) => tts.setVoice(e.target.value)}
                className="min-w-0 flex-1 rounded-full bg-bg px-3 py-1.5 text-[0.8125rem] font-medium text-fg"
              >
                <option value="">{tts.cloud ? tr("Otomatik (Google sesi)") : `${tr("Otomatik")}${best ? ` (${voiceLabel(best)})` : ""}`}</option>
                {tts.voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>{voiceLabel(v)}</option>
                ))}
              </select>
            </label>
          )}
          {/* Google sesi: dokununca seçilir ve örnek cümle o sesle okunur (Seyhun, 2026-10-19) */}
          {tts.cloud && !tts.voiceUri && (
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr("Google sesi")}>
              {GOOGLE_VOICES.map(([id, label], i) => {
                const on = (tts.gvoice || GOOGLE_VOICES[0][0]) === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      tts.setGVoice(i === 0 ? "" : id);
                      tts.speak(SAMPLE, undefined, { cache: true });
                    }}
                    className={`rounded-full px-3 py-1.5 text-[0.875rem] font-medium transition active:scale-95 ${on ? "bg-acc text-white" : "border border-line bg-card text-fg"}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {RATES.map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => tts.setRate(v)}
                className={`rounded-full px-3 py-1.5 text-[0.875rem] font-medium transition active:scale-95 ${tts.rate === v ? "bg-acc text-white" : "border border-line bg-card text-fg"}`}
              >
                {label}
              </button>
            ))}
            <Btn kind="line" small className="ml-auto" onClick={() => tts.speak(SAMPLE, undefined, { cache: true })}>
              {tr("Dinle")}
            </Btn>
          </div>
          {!(tts.cloud && !tts.voiceUri) && (!using || voiceQuality(using) < 3 || using.localService === false) && (
            <p className="text-[0.75rem] leading-snug text-mut">
              {!tts.voices.length ? `${tr("Bu cihazda Türkçe ses bulunamadı.")} ` : ""}
              {tr("Daha doğal ses için")} {typeof navigator !== "undefined" && voiceHelp(navigator.userAgent, navigator.maxTouchPoints)}
            </p>
          )}
        </div>
      )}
    </Row>
  );
}

// ---- Güçlü sürüm ----
export function PowerRow() {
  const { profile } = useAuth();
  const toast = useToast();
  const [strong, setStrong] = useState(profile?.aiPower === "strong");
  const flip = (v) => {
    setStrong(v);
    try {
      localStorage.setItem("sa-ai-power", v ? "strong" : "");
    } catch {}
    saveUser(profile.uid, { aiPower: v ? "strong" : "standard" }).catch(() => {
      setStrong(!v);
      toast("Kaydedilemedi, tekrar dene");
    });
  };
  return (
    <Row
      title="Güçlü yapay zeka"
      right={<Switch on={strong} onChange={flip} label="Güçlü yapay zeka" />}
    />
  );
}

// ---- Bildirimler: durum tek yerde (aç/kapat satırı, hatırlatma süresi, deneme aynı durumu kullanır) ----
export function useNotifications() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [st, setSt] = useState(null); // { on, lead, here }
  const [env, setEnv] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let live = true;
    loadReminders(user.uid).then((s) => {
      if (!live) return;
      setSt(s);
      setEnv({
        supported: pushSupported(),
        configured: pushConfigured(),
        install: needsInstall(),
        blocked: typeof Notification !== "undefined" && Notification.permission === "denied",
      });
    });
    return () => {
      live = false;
    };
  }, [user]);

  const on = !!st?.here;
  async function toggle() {
    setBusy(true);
    try {
      if (on) {
        await disableReminders(profile);
        setSt((s) => ({ ...s, here: false }));
        toast("Bu cihazda bildirimler kapandı");
      } else {
        await enableReminders(profile, st?.lead || 60);
        setSt((s) => ({ ...s, on: true, here: true }));
        toast("Bildirimler açıldı");
      }
    } catch (e) {
      toast(e.message || "Bir sorun oluştu");
    }
    setBusy(false);
  }
  const pickLead = (lead) => {
    setSt((s) => ({ ...s, lead }));
    setLead(profile, lead).catch(() => toast("Kaydedilemedi, tekrar dene"));
  };
  const test = () => testPush().then(() => toast("Deneme bildirimi gönderildi"), (e) => toast(e.message));

  // Bildirim açılamıyorsa sebebi (satırın altında)
  let problem = "";
  if (env?.install) problem = "Önce ana ekrana ekle: Paylaş › Ana Ekrana Ekle";
  else if (env && !env.supported) problem = "Bu tarayıcı desteklemiyor";
  else if (env && !env.configured) problem = "Bildirim anahtarı tanımlı değil";
  else if (env?.blocked) problem = "Tarayıcıda engelli; site ayarlarından aç";
  const disabled = busy || !st || !env?.supported || !env?.configured || !!env?.blocked;
  return { st, on, toggle, pickLead, test, problem, disabled };
}

export function NotifyRow({ n }) {
  return (
    <Row
      title="Bu telefonda bildirim"
      note={n.problem}
      right={<Switch on={n.on} onChange={n.toggle} label="Bildirimler" disabled={n.disabled} />}
    />
  );
}

export function NotifyMoreRow({ n }) {
  if (!n.on) return null;
  return (
    <Fold title="Plan hatırlatması" sub={LEADS.find((l) => l.min === n.st?.lead)?.label || "1 saat önce"}>
      <Chips value={n.st?.lead} options={LEADS.map((l) => [l.min, l.label])} onChange={n.pickLead} />
    </Fold>
  );
}

// ---- Günlük özetler: sabah (bugün, istenirse yarın) ve akşam (yarın); bildirim + ana ekran kartı ----
const range = (from, to) =>
  Array.from({ length: (to - from) * 2 + 1 }, (_, k) => {
    const m = from * 60 + k * 30;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  });
export const MORNING = range(5, 12); // 05:00 – 12:00
export const EVENING = range(16, 23.5); // 16:00 – 23:30

function Check({ on, onChange, label }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={() => onChange(!on)} className="flex min-w-0 items-center gap-2 text-left">
      <span className={`grid size-5 shrink-0 place-items-center rounded-md transition ${on ? "bg-acc text-white" : "ring-2 ring-line"}`}>
        {on && <Icon name="check" className="size-3.5 [stroke-width:3]" />}
      </span>
      <span className="truncate text-[0.875rem]">{tr(label)}</span>
    </button>
  );
}

// Bir özet türü: simge, ad, açıklama, anahtar; açıkken saat seçimi
function SummaryItem({ title, desc, at, times, onAt, children }) {
  return (
    <div className="px-3 py-2.5">
      <div className="flex h-10 items-center gap-3">
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block truncate text-[0.9375rem] font-semibold">{tr(title)}</b>
          <small className="block truncate text-[0.75rem] text-mut">{tr(desc)}</small>
        </span>
        <Switch on={!!at} onChange={(v) => onAt(v ? times.default : "")} label={title} />
      </div>
      {at && (
        <div className="mt-2 flex h-9 items-center gap-3">
          <select value={at} onChange={(e) => onAt(e.target.value)} aria-label={`${tr(title)} · ${tr("saat")}`} className="h-9 shrink-0 rounded-lg bg-bg px-2.5 text-[0.9375rem] font-semibold tabular-nums">
            {(times.list.includes(at) ? times.list : [at, ...times.list]).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          {children}
        </div>
      )}
    </div>
  );
}

export function SummaryRow() {
  const { profile } = useAuth();
  const toast = useToast();
  const [sum, setSum] = useState({
    summaryAt: profile?.summaryAt || "",
    summaryTomorrow: !!profile?.summaryTomorrow,
    eveningAt: profile?.eveningAt || "",
    weeklyAt: profile?.weeklyAt || "",
    birthdayAt: profile?.birthdayAt || "",
    windAt: profile?.windAt || "",
    windKn: profile?.windKn || WIND_KN,
    attAt: profile?.attAt ?? "",
    mailOn: !profile?.mailMute,
  });
  const canAtt = profile?.role === "owner" && canSeeAthletes(profile?.email);
  const canMail = profile?.role === "owner";
  const put = (patch) => {
    const prev = sum;
    setSum((x) => ({ ...x, ...patch }));
    saveUser(profile.uid, patch).catch(() => {
      setSum(prev);
      toast("Kaydedilemedi, tekrar dene");
    });
  };
  const status =
    [sum.summaryAt && `${tr("Sabah")} ${sum.summaryAt}`, sum.eveningAt && `${tr("Akşam")} ${sum.eveningAt}`, sum.weeklyAt && tr("Haftalık"), sum.birthdayAt && tr("Doğum günü"), sum.windAt && tr("Rüzgâr"), canAtt && sum.attAt && tr("Yoklama"), canMail && sum.mailOn && tr("Hesap özeti")]
      .filter(Boolean)
      .join(" · ") || tr("Kapalı");
  // Satırda kısa: ilk özet + kaç tane daha
  const parts = status.split(" · ");
  const short = parts.length > 1 ? `${parts[0]} +${parts.length - 1}` : parts[0];
  return (
    <Fold title="Günlük özetler" sub={short}>
      <div className="mx-4 mb-3.5 divide-y divide-line rounded-xl border border-line">
        <SummaryItem
          title="Sabah özeti"
          desc="Bugünün işleri ve gecikenler"
          at={sum.summaryAt}
          times={{ list: MORNING, default: "08:00" }}
          onAt={(v) => put({ summaryAt: v })}
        >
          <Check on={sum.summaryTomorrow} onChange={(v) => put({ summaryTomorrow: v })} label="Yarını da ekle" />
        </SummaryItem>
        <SummaryItem
          title="Akşam özeti"
          desc="Yarının planları ve görevleri"
          at={sum.eveningAt}
          times={{ list: EVENING, default: "20:00" }}
          onAt={(v) => put({ eveningAt: v })}
        />
        <SummaryItem
          title="Haftalık özet"
          desc="Pazartesi: haftanın planları ve görevleri"
          at={sum.weeklyAt}
          times={{ list: MORNING, default: "08:00" }}
          onAt={(v) => put({ weeklyAt: v })}
        />
        <SummaryItem
          title="Doğum günleri"
          desc="O gün doğum günü olanlar"
          at={sum.birthdayAt}
          times={{ list: MORNING, default: "08:30" }}
          onAt={(v) => put({ birthdayAt: v })}
        />
        <SummaryItem
          title="Rüzgâr uyarısı"
          desc="Antrenman ya da yarış saatinde eşik aşılırsa"
          at={sum.windAt}
          times={{ list: MORNING, default: "07:30" }}
          onAt={(v) => put({ windAt: v })}
        >
          <select value={sum.windKn} onChange={(e) => put({ windKn: Number(e.target.value) })} aria-label={tr("Rüzgâr eşiği")} className="h-9 shrink-0 rounded-lg bg-bg px-2.5 text-[0.9375rem] font-semibold tabular-nums">
            {WIND_KNS.map((k) => (
              <option key={k} value={k}>
                {k} kn
              </option>
            ))}
          </select>
        </SummaryItem>
        {canAtt && (
          <div className="flex h-[3.75rem] items-center gap-3 px-3">
            <span className="min-w-0 flex-1 leading-tight">
              <b className="block truncate text-[0.9375rem] font-semibold">{tr("Yoklama hatırlatması")}</b>
              <small className="block truncate text-[0.75rem] text-mut">{tr("Antrenman bitince yoklama girilmediyse ekranda bir kez")}</small>
            </span>
            <Switch on={!!sum.attAt} onChange={(v) => put({ attAt: v ? "on" : "" })} label="Yoklama hatırlatması" />
          </div>
        )}
        {canMail && (
          <div className="flex h-[3.75rem] items-center gap-3 px-3">
            <span className="min-w-0 flex-1 leading-tight">
              <b className="block truncate text-[0.9375rem] font-semibold">{tr("Hesap özeti")}</b>
              <small className="block truncate text-[0.75rem] text-mut">{tr("Banka maili gelince bildirim")}</small>
            </span>
            <Switch on={sum.mailOn} onChange={(v) => (setSum((x) => ({ ...x, mailOn: v })), put({ mailMute: !v }))} label="Hesap özeti" />
          </div>
        )}
      </div>
    </Fold>
  );
}

// ---- İzinler: mikrofon, kamera (uygulama içi aç/kapat + tarayıcı durumu), mikrofon testi ----
const PERM_ICON = { camera: "camera", microphone: "mic" };
const STATE = {
  granted: ["İzin verildi", "ok"],
  denied: ["Engelli", "warn"],
  prompt: ["Henüz sorulmadı", "mut"],
  ask: ["Kullanırken sorar", "mut"],
  missing: ["Cihaz yok", "mut"],
  unsupported: ["Desteklenmiyor", "mut"],
  error: ["Hata", "warn"],
};

export function PermissionsRow() {
  const toast = useToast();
  const { perms, request } = usePermissions();
  const [allowed, setAllowed] = useState(() => Object.fromEntries(PERM_NAMES.map((k) => [k, appAllowed(k)])));
  const [testing, setTesting] = useState(false);

  async function flip(k, on) {
    setAppAllowed(k, on);
    setAllowed((a) => ({ ...a, [k]: on }));
    if (on && (perms[k] === "prompt" || perms[k] === "ask" || perms[k] === "error")) {
      const r = await request([k]);
      toast(r[k] === "granted" ? "İzin verildi" : "İzin verilmedi");
    } else toast(on ? `${PERM_LABEL[k]} açıldı` : `${PERM_LABEL[k]} uygulamada kapatıldı`);
  }

  const denied = PERM_NAMES.filter((k) => allowed[k] && perms[k] === "denied");
  const open = PERM_NAMES.filter((k) => allowed[k] && perms[k] === "granted").map((k) => tr(PERM_LABEL[k]));
  const summary = denied.length ? tr("{x} engelli", { x: tr(PERM_LABEL[denied[0]]) }) : open.join(" · ") || tr("Sorulmadı");
  return (
    <Fold title="İzinler" sub={summary}>
      <ul className="space-y-2 px-4 pb-3.5">
        {PERM_NAMES.map((k) => {
          const [label, tone] = allowed[k] ? STATE[perms[k]] || ["…", "mut"] : ["Kapalı", "mut"];
          return (
            <li key={k} className="flex items-center gap-3 rounded-xl bg-bg px-3 py-2.5">
              <Icon name={PERM_ICON[k]} className="size-5 shrink-0 text-mut" />
              <span className="min-w-0 flex-1">
                <b className="block text-[0.9375rem] font-medium">{tr(PERM_LABEL[k])}</b>
                <span className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-mut">
                  {tr(k === "camera" ? "Fiş fotoğrafı için" : "Konuşmak için")}
                  <Badge tone={tone}>{label}</Badge>
                </span>
              </span>
              <Switch on={allowed[k]} onChange={(v) => flip(k, v)} label={tr("{x} kullanımı", { x: tr(PERM_LABEL[k]) })} />
            </li>
          );
        })}
        {denied.length > 0 && <li className="px-1 text-[0.8125rem] leading-snug text-rec">{`${PERM_LABEL[denied[0]]} tarayıcıda engelli. ${permissionHelp(denied[0])}`}</li>}
        {allowed.microphone && (
          <li>
            <Btn kind="line" onClick={() => setTesting((v) => !v)}>
              {testing ? "Testi kapat" : "Mikrofonu dene"}
            </Btn>
            {testing && (
              <div className="mt-2">
                <MicTest />
              </div>
            )}
          </li>
        )}
      </ul>
    </Fold>
  );
}

// ---- Hava durumu konumu: il/ilçe ara, seç (cihazda ve profilde saklanır; diğer cihazlara da geçer) ----
export function WeatherPlaceRow() {
  const toast = useToast();
  const { profile } = useAuth();
  const [cur, setCur] = useState(() => (typeof window === "undefined" ? null : getPlace()));
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [state, setState] = useState("idle"); // idle | loading | error

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return;
    const c = new AbortController();
    const id = setTimeout(() => {
      setState("loading");
      searchPlaces(t, c.signal)
        .then((r) => {
          setList(r);
          setState("idle");
        })
        .catch((e) => e.name !== "AbortError" && setState("error"));
    }, 350);
    return () => {
      clearTimeout(id);
      c.abort();
    };
  }, [q]);

  async function pick(p) {
    const saved = setPlace({ name: p.district ? `${p.name}` : p.name, region: p.region, lat: p.lat, lon: p.lon });
    setCur(saved);
    setQ("");
    setList([]);
    toast(`Hava durumu: ${placeLabel(saved)}`);
    if (profile?.uid) saveUser(profile.uid, { weatherPlace: saved }).catch(() => {});
  }

  const shown = q.trim().length >= 2 ? list : [];
  return (
    <Fold title="Hava konumu" sub={cur ? placeLabel(cur) : "…"}>
      <div className="px-4 pb-3.5">
        <label className="flex h-11 items-center gap-2 rounded-xl bg-bg px-3">
          <Icon name="search" className="size-4 text-mut" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            type="search"
            placeholder={tr("İlçe ya da il yaz (ör. Urla, Bodrum)")}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-mut"
          />
        </label>
        {state === "loading" && <p className="mt-2 px-1 text-[0.8125rem] text-mut">{tr("Aranıyor…")}</p>}
        {state === "error" && <p className="mt-2 px-1 text-[0.8125rem] text-rec">{tr("Konum aranamadı. Bağlantını kontrol et.")}</p>}
        {state === "idle" && q.trim().length >= 2 && !shown.length && <p className="mt-2 px-1 text-[0.8125rem] text-mut">{tr("Sonuç yok.")}</p>}
        {shown.length > 0 && (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl bg-bg">
            {shown.map((p) => (
              <li key={`${p.lat},${p.lon}`}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    pick(p);
                  }}
                  data-press="row" className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
                >
                  <Icon name="pin" className="size-4 shrink-0 text-acc" />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[0.9375rem] font-medium">{p.name}</b>
                    <small className="block truncate text-[0.75rem] text-mut">{[p.district, p.region].filter(Boolean).join(" · ")}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Fold>
  );
}

// ---- Örnek veri (yalnızca ana hesap): önce tüm verileri sil, sonra örnek kişi ve kayıtlar oluştur ----
async function demoCall(body) {
  const res = await authFetch("/api/demo", { method: "POST", timeout: 65000, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "İşlem yapılamadı");
  return data;
}

export function DemoDataRow({ bare }) {
  const toast = useToast();
  const [step, setStep] = useState(""); // "" | wipe | busy
  const [word, setWord] = useState("");
  const [mails, setMails] = useState(false); // mailleri de sil
  const [accounts, setAccounts] = useState(true);
  const [result, setResult] = useState(null); // örnek veri sonucu: { password, accounts: [{ name, login }] }

  async function wipe() {
    setStep("busy");
    try {
      const r = await demoCall({ action: "wipe", confirm: word.trim().toLocaleUpperCase("tr-TR"), keepMails: !mails });
      toast(`Silindi: ${r.accounts} hesap ve tüm kayıtlar`);
      setWord("");
      setResult(null);
    } catch (e) {
      toast(e.message);
    }
    setStep("");
  }
  async function seed() {
    setStep("busy");
    try {
      const r = await demoCall({ action: "seed", accounts });
      setResult(r);
      toast(`Örnek veri oluşturuldu: ${r.counts.people} kişi, ${r.counts.records} kayıt`);
    } catch (e) {
      toast(e.message);
    }
    setStep("");
  }
  const busy = step === "busy";
  return (
    <Fold title="Örnek veri" bare={bare}>
      <div className="space-y-3 px-4 pb-3.5">
        <p className="text-[0.8125rem] leading-snug text-mut">
          {tr("Silme: kişiler ve hesapları, planlar, görevler, notlar, fişler, doğum günleri, dersler ve sohbetler. Senin hesabın, ayarların ve sporcu verisi kalır.")}
        </p>
        {step === "wipe" ? (
          <div className="space-y-2.5 rounded-xl bg-rec/[.06] p-3 ring-1 ring-rec/30">
            <b className="block text-[0.875rem] font-semibold text-rec">{tr("Geri alınamaz. Onay için SİL yaz:")}</b>
            <input
              value={word}
              onChange={(e) => setWord(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              autoCapitalize="characters"
              className="h-11 w-full rounded-xl bg-card px-3 text-base outline-none ring-1 ring-line focus:ring-rec"
              placeholder="SİL"
            />
            <label className="flex items-center gap-2 text-[0.8125rem]">
              <input type="checkbox" checked={mails} onChange={(e) => setMails(e.target.checked)} className="size-4 accent-[#c2410c]" />
              {tr("Banka/mail bildirimlerini de sil")}
            </label>
            <div className="flex gap-2">
              <Btn kind="line" onClick={() => setStep("")}>
                {tr("Vazgeç")}
              </Btn>
              <Btn kind="danger" onClick={wipe} disabled={word.trim().toLocaleUpperCase("tr-TR") !== "SİL"}>
                {tr("Tümünü sil")}
              </Btn>
            </div>
          </div>
        ) : (
          <Btn kind="danger" onClick={() => setStep("wipe")} disabled={busy}>
            {tr("Tüm verileri sil")}
          </Btn>
        )}
        <div className="rounded-xl bg-bg p-3">
          <p className="text-[0.8125rem] leading-snug text-mut">
            {tr("Örnek: Sanver İmamoğulları, Ali Kök ve 3 örnek çalışan; aileden Pınar Ezgi Yıldız. Planlar, görevler, notlar, fişler (ödeme bekleyenler dahil), doğum günleri, dersler ve sohbetler.")}
          </p>
          <label className="mt-2 flex items-center gap-2 text-[0.8125rem]">
            <input type="checkbox" checked={accounts} onChange={(e) => setAccounts(e.target.checked)} className="size-4 accent-deep" />
            {tr("Kişilere uygulama hesabı aç (kullanıcı adıyla)")}
          </label>
          <Btn onClick={seed} disabled={busy} className="mt-2.5">
            {busy ? "Bekleyin…" : "Örnek veri oluştur"}
          </Btn>
        </div>
        {result?.accounts?.length > 0 && (
          <div className="rounded-xl bg-card p-3 text-[0.8125rem] ring-1 ring-line">
            <b className="block font-semibold">{tr("Giriş bilgileri (hepsinde şifre:")} <span className="tabular-nums">{result.password}</span>)</b>
            <ul className="mt-1.5 space-y-0.5">
              {result.accounts.map((a) => (
                <li key={a.login} className="flex justify-between gap-2">
                  <span className="truncate">{a.name}</span>
                  <b className="font-semibold">{a.login}</b>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-mut">{tr("Şifreleri Kişiler sayfasından tek tek değiştirebilirsin.")}</p>
          </div>
        )}
      </div>
    </Fold>
  );
}

// ---- Şifremi değiştir (herkes): mevcut şifreyle doğrular, yenisini kaydeder ----
export function PasswordRow() {
  const toast = useToast();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    if (next.length < 6) return toast("Yeni şifre en az 6 karakter olmalı");
    setBusy(true);
    try {
      const { EmailAuthProvider, reauthenticateWithCredential, updatePassword } = await import("firebase/auth");
      const { auth } = await import("@/lib/firebase/clientApp");
      const u = auth.currentUser;
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, cur));
      await updatePassword(u, next);
      setCur("");
      setNext("");
      toast("Şifren değiştirildi");
    } catch (err) {
      toast(/wrong-password|invalid-credential/.test(err?.code || "") ? "Mevcut şifre yanlış" : "Şifre değiştirilemedi");
    }
    setBusy(false);
  }
  return (
    <Fold title="Şifremi değiştir">
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="space-y-2.5 px-4 pb-3.5">
        <input type="password" autoComplete="current-password" placeholder={tr("Mevcut şifre")} value={cur} onChange={(e) => setCur(e.target.value)} required className="h-11 w-full rounded-xl bg-bg px-3 text-base outline-none ring-1 ring-line focus:ring-acc" />
        <input type="password" autoComplete="new-password" placeholder={tr("Yeni şifre (en az 6 karakter)")} value={next} onChange={(e) => setNext(e.target.value)} required className="h-11 w-full rounded-xl bg-bg px-3 text-base outline-none ring-1 ring-line focus:ring-acc" />
        <Btn type="submit" disabled={busy || !cur || next.length < 6}>
          {busy ? "Bekleyin…" : "Şifreyi değiştir"}
        </Btn>
      </form>
    </Fold>
  );
}

// Tekne ekranı kimliği (Seyhun 2026-11-25): bilgi ekranında sorulmaz; isim hesabın adı, yelken no sporcu kaydından. Buradan değiştirilir
// (users.bilgiKim; boş bırakılan alan hesaptaki/kayıttaki değere döner).
export function TekneKimRow() {
  const toast = useToast();
  const { profile } = useAuth();
  const kim = useTekneKim(profile);
  const [sail, setSail] = useState(null);
  const [name, setName] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!kim) return null;
  const s = sail ?? kim.sail;
  const n = name ?? kim.name;
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveTekneKim(profile.uid, { sail: s, name: n });
      setSail(null);
      setName(null);
      toast("Kaydedildi");
    } catch {
      toast("Kaydedilemedi, tekrar dene");
    }
    setBusy(false);
  }
  const box = "h-11 w-full rounded-xl bg-bg px-3 text-base outline-none ring-1 ring-line focus:ring-acc";
  return (
    <Fold title="Tekne ekranı" sub={[kim.sail, kim.name].filter(Boolean).join(" · ") || "…"}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="space-y-2.5 px-4 pb-3.5">
        <input aria-label={tr("Yelken no")} placeholder={tr("Yelken no")} value={s} maxLength={12} autoCapitalize="characters" onChange={(e) => setSail(e.target.value)} className={`num ${box}`} />
        <input aria-label={tr("İsim")} placeholder={tr("İsim")} value={n} maxLength={30} autoCapitalize="words" onChange={(e) => setName(e.target.value)} className={box} />
        <Btn type="submit" disabled={busy || (sail === null && name === null)}>
          {busy ? "Bekleyin…" : "Kaydet"}
        </Btn>
      </form>
    </Fold>
  );
}

// Testler › Tanıtım ve karşılama: tanıtım slaytlarını şimdi göster ya da karşılamayı baştan başlat.
// Ana hesap herkes için sıfırlar (kişiler uygulamayı açınca görür), diğer hesaplar yalnız kendisi için.
export function IntroRow({ bare }) {
  const toast = useToast();
  const { profile } = useAuth();
  const owner = profile?.role === "owner";
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  async function reset() {
    setBusy(true);
    try {
      const res = await authFetch("/api/tour-reset", { method: "POST" });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || "Sıfırlanamadı");
      toast(r.all ? `Sıfırlandı: ${r.count} hesap karşılamayı baştan görecek` : "Sıfırlandı: karşılama baştan başlıyor");
      setAsk(false);
    } catch (e) {
      toast(e.message);
    }
    setBusy(false);
  }
  return (
    <Fold title="Tanıtım ve karşılama" bare={bare}>
      <div className="space-y-2.5 px-4 pb-3.5">
        <p className="text-[0.8125rem] leading-snug text-mut">
          {tr(owner
            ? "Sıfırlayınca senin ve kişilerinin tanıtım slaytları, sesli karşılama ve “Şimdi sen dene” baştan görünür."
            : "Sıfırlayınca tanıtım slaytları, sesli karşılama ve “Şimdi sen dene” baştan görünür.")}
        </p>
        {ask ? (
          <div className="flex gap-2">
            <Btn kind="line" onClick={() => setAsk(false)}>
              {tr("Vazgeç")}
            </Btn>
            <Btn onClick={reset} disabled={busy}>
              {busy ? "Sıfırlanıyor…" : owner ? "Herkes için sıfırla" : "Sıfırla"}
            </Btn>
          </div>
        ) : (
          <div className="flex gap-2">
            <Btn kind="line" onClick={openOnboarding}>
              {tr("Tanıtımı göster")}
            </Btn>
            <Btn kind="line" onClick={() => setAsk(true)}>
              {tr("Sıfırla")}
            </Btn>
          </div>
        )}
      </div>
    </Fold>
  );
}

// ---- Yarışlar ana sayfada: yalnız sporcu yetkisi olanlarda (bkz. raceHome.js) ----
export function RacesRow() {
  const race = useRaceHome();
  const toast = useToast();
  const [on, setOn] = useState(null);
  if (!race.allowed) return null;
  const cur = on ?? race.on;
  const flip = (v) => {
    setOn(v);
    race.set(v).catch(() => {
      setOn(!v);
      toast("Kaydedilemedi, tekrar dene");
    });
  };
  return (
    <Row
      title="Ana sayfada yarışlar"
      right={<Switch on={cur} onChange={flip} label="Ana sayfada yarışlar" />}
    />
  );
}

// Süren yarışın ana sayfa Multimedya kısayolu (RaceLive; users.raceLive "off" = gizli). Ana sayfadaki ⋯ › "Hiç gösterme" kapatır, burada açılır
export function RaceLiveRow() {
  const race = useRaceHome();
  const { profile } = useAuth();
  const toast = useToast();
  const [on, setOn] = useState(null);
  if (!race.allowed) return null;
  const cur = on ?? profile?.raceLive !== "off";
  const flip = (v) => {
    setOn(v);
    saveUser(profile.uid, { raceLive: v ? "on" : "off" }).catch(() => {
      setOn(!v);
      toast("Kaydedilemedi, tekrar dene");
    });
  };
  return <Row title="Ana sayfada yarış kısayolu" right={<Switch on={cur} onChange={flip} label="Ana sayfada yarış kısayolu" />} />;
}

// Hesaplar sayfasında "Banka defteri" kartı (yalnız ana hesap): kapalıyken gizli (users.ledgerCard; Seyhun, 2026-10-05)
export function LedgerRow() {
  const { profile } = useAuth();
  const toast = useToast();
  const [on, setOn] = useState(null);
  if (profile?.role !== "owner") return null;
  const cur = on ?? !!profile.ledgerCard;
  const flip = (v) => {
    setOn(v);
    saveUser(profile.uid, { ledgerCard: v }).catch(() => {
      setOn(!v);
      toast("Kaydedilemedi, tekrar dene");
    });
  };
  return (
    <Row
      title="Banka defteri kartı"
      right={<Switch on={cur} onChange={flip} label="Banka defteri kartı" />}
    />
  );
}

// ---- WhatsApp grupları: grubun davet bağlantısı kaydedilir (users.waGroups [{name, link}]); asistan o gruba
// gönderilen mesajda WhatsApp grubunu doğrudan açar, metni panoya kopyalar (WhatsApp'ta gruba metin bağlantısı yok) ----
export function WaGroupsRow() {
  const { profile } = useAuth();
  const toast = useToast();
  const [list, setList] = useState(null);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  if (!profile?.uid) return null;
  const cur = list ?? cleanWaGroups(profile.waGroups);
  const save = (next) => {
    const prev = cur;
    setList(next);
    return saveUser(profile.uid, { waGroups: next }).catch(() => {
      setList(prev);
      toast("Kaydedilemedi, tekrar dene");
    });
  };
  const add = () => {
    const l = cleanWaLink(link);
    if (!name.trim()) return toast("Grubun adını yaz (ör. Sporcular)");
    if (!l) return toast("Bağlantı chat.whatsapp.com/… olmalı");
    const next = cleanWaGroups([{ name: name.trim(), link: l }, ...cur.filter((g) => g.name.trim().toLocaleLowerCase("tr-TR") !== name.trim().toLocaleLowerCase("tr-TR"))]);
    save(next).then(() => {
      setName("");
      setLink("");
      toast(`${name.trim()} WhatsApp grubu kaydedildi`);
    });
  };
  return (
    <Fold icon="whatsapp" tone="ok" title="WhatsApp grupları" sub={cur.length ? cur.map((g) => g.name).join(", ") : "Grup bağlantısı ekle"}>
      <div className="px-4 pb-3.5">
        {cur.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl bg-bg">
            {cur.map((g) => (
              <li key={g.name} className="flex items-center gap-2 px-3 py-2.5">
                <Icon name="whatsapp" className="size-4 shrink-0 text-ok" />
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[0.9375rem] font-medium">{g.name}</b>
                  <small className="block truncate text-[0.75rem] text-mut">{g.link.replace("https://", "")}</small>
                </span>
                <a href={g.link} target="_blank" rel="noreferrer" className="rounded-lg px-2 py-1 text-[0.8125rem] font-semibold text-acc active:opacity-60">{tr("Aç")}</a>
                <button type="button" aria-label={`${g.name} sil`} onClick={() => save(cur.filter((x) => x !== g))} data-press className="btn btn-icon btn-sm size-8 text-mut">
                  <Icon name="x" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {cur.length < WA_GROUP_MAX && (
          <div className="mt-2 grid gap-2">
            <div className="flex flex-wrap gap-1.5">
              {WA_GROUP_NAMES.filter((n) => !cur.some((g) => g.name === n)).map((n) => (
                <button key={n} type="button" onClick={() => setName(n)} className={`rounded-full px-3 py-1.5 text-[0.8125rem] font-medium ring-1 ring-line active:scale-95 ${name === n ? "bg-acc text-white ring-acc" : "bg-card"}`}>
                  {n}
                </button>
              ))}
            </div>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Grup adı (uygulamadaki grupla aynı: Sporcular, Aile, Ekip…)")} className="h-11 min-w-0 rounded-xl bg-bg px-3 text-base outline-none placeholder:text-mut" />
            <input value={link} onChange={(e) => setLink(e.target.value)} type="url" inputMode="url" placeholder="https://chat.whatsapp.com/…" className="h-11 min-w-0 rounded-xl bg-bg px-3 text-base outline-none placeholder:text-mut" />
            <button type="button" onClick={add} data-press className="btn btn-primary h-11">{tr("Grubu ekle")}</button>
          </div>
        )}
        <p className="mt-2 px-1 text-[0.75rem] leading-snug text-mut">
          {"Bağlantı: WhatsApp › grup › grup bilgisi › Bağlantıyla davet et › Bağlantıyı kopyala. Asistan bu ada gönderdiği mesajda WhatsApp grubunu doğrudan açar ve metni kopyalar; grupta yazı alanına basılı tutup Yapıştır de, gönder. Bağlantıyı bilen gruba katılabilir, kimseyle paylaşma."}
        </p>
      </div>
    </Fold>
  );
}

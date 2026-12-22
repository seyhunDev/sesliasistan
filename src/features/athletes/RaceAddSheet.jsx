"use client";

// Yarış ekleme (Seyhun 2026-11-09 "TFF'den seç, manuel, talimatla"; örnek e3-*.png, yp-*.png "Yap"): "+ Yarış" penceresi (Sheet) ve
// /athletes/races/new sayfası AYNI gövdeyi (RaceAdd) gösterir: üstte TFF'den seç · Talimatla · Elle.
// - TFF'den seç: sezon seçici, ayak ayak sınıflar; "Ekle" yarışı siteden alır (siteTake.startTake, arka planda), eklenmişte "Eklendi";
//   son 14 günde sitede ilk görülenlerde "Yeni" (siteListLive yanıtındaki fresh, saatlik tarama).
// - Talimatla: Dosya seç · Metin yapıştır (NoticeRows); ad, tarih, yer talimattan dolar.
// - Elle: ad, tarih, il, ilçe (yurt dışında ülke, şehir).
// Pencerede Talimatla/Elle işi yeni yarış sayfasına aktarılır (raceDraft), orada talimat okunur ya da yarış başlar.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/ui/Sheet";
import { LoadFail } from "@/components/ui/LoadFail";
import { ListLoading } from "@/components/ui/Loader";
import { useToast } from "@/components/ui/ToastProvider";
import { RACE_SOURCES, keepSource, savedSource, sourceOf } from "./raceSources";
import { loadAthletes } from "./data";
import { classFamily } from "@/lib/siteDocs";
import { useT } from "@/features/i18n/LangProvider";
import { locale } from "@/lib/i18n";
import { clearTask, startTake, useSiteTasks } from "./siteTake";
import { RaceSeg } from "./raceUi";
import { NoticeRows } from "./NoticeView";
import { raceNames } from "./raceNames";
import { setRaceDraft } from "./raceDraft";
import { t as tr } from "@/lib/i18n";

const ayak = (s) => String(s || "").replace(/AYAK/i, "Ayak");
const dm = (at) => new Date(`${String(at).slice(0, 10)}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });

// site: Listeden seç sekmesi (2026-12-17'den beri yarış ekleyebilen her hesapta; sunucu /api/race-site çalışanı geri çevirir)
export function RaceAddSheet({ site = false, open, onClose, orgId, uid, races, onAdded }) {
  const router = useRouter();
  // Talimatla / Elle: yeni yarış sayfası açılır, iş orada sürer
  const toNew = (d) => (setRaceDraft(d), onClose(), router.push("/athletes/races/new"));
  return (
    <Sheet open={open} onClose={onClose} title="Yarış ekle" navy>
      <RaceAdd site={site} live={open} orgId={orgId} uid={uid} races={races} onAdded={onAdded} onGo={onClose} onNotice={(f) => toNew({ notice: f })} onManual={(f) => toNew({ fields: f })} />
    </Sheet>
  );
}

// Ortak gövde. site: TFF listesi gösterilsin mi (ana hesap); busy: talimat okunuyor
export function RaceAdd({ site = false, live = true, orgId, uid, races, onAdded, onGo, onNotice, onManual, busy = false }) {
  const t = useT();
  const [tab, setTab] = useState(site ? "tff" : "tal");
  const tabs = [site && ["tff", t("Listeden seç")], ["tal", "Talimatla"], ["el", "Elle"]].filter(Boolean);
  return (
    <div className="ra">
      <RaceSeg tabs={tabs} value={tab} onChange={setTab} className="mt-1" />
      {tab === "tff" && <SiteList live={live} orgId={orgId} uid={uid} races={races} onAdded={onAdded} onGo={onGo} />}
      {tab === "tal" && <NoticeRows busy={busy} onFile={onNotice} onText={onNotice} />}
      {tab === "el" && <Manual onDone={onManual} />}
    </div>
  );
}

// Listeden seç (Seyhun 2026-12-17, örnek ERCqH4vfvYUjY2fikvaKBF "Yap"): sağ üstte ülke (Türkiye seçili, raceSources), sezon,
// sınıf çipleri (sitedeki sekmeler aileye toplanır, siteDocs.classFamily; açılışta son seçim ya da sporcuların sınıfı), ayaklar
// "Yaklaşan" ve "Geçen" (sonuç belgesi gelmiş ayak geçmiştir). Tek sınıf kalan ayak tek satır. Altta listenin son alınma saati (at).
const CLS_KEY = "velora:yaris-sinif";
const keptCls = () => {
  try {
    return localStorage.getItem(CLS_KEY) || "";
  } catch {
    return "";
  }
};
const hm = (at) => {
  const d = new Date(at);
  if (Number.isNaN(+d)) return "";
  const z = d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  return String(at).slice(0, 10) === new Date().toISOString().slice(0, 10) ? z : `${dm(at)} ${z}`;
};
const pastLeg = (leg) => leg.classes.some((c) => c.docs.some((d) => d.src === "results"));

function SiteList({ live, orgId, uid, races, onAdded, onGo }) {
  const t = useT();
  const router = useRouter();
  const toast = useToast();
  const tasks = useSiteTasks();
  const [src, setSrc] = useState(savedSource);
  const [menu, setMenu] = useState(false);
  const [season, setSeason] = useState("");
  const [data, setData] = useState(null);
  const [fail, setFail] = useState(false);
  const [retry, setRetry] = useState(0);
  const [cls, setCls] = useState(keptCls);
  const [mine, setMine] = useState("");
  useEffect(() => {
    if (!live) return;
    return sourceOf(src).live(season, { onData: setData, onSeason: setSeason, onFail: () => setFail(true) });
  }, [live, src, season, retry]);
  // Seçim yoksa sporcuların en çok olan sınıfı
  useEffect(() => {
    if (cls) return;
    let on = true;
    loadAthletes()
      .then(({ athletes }) => {
        const n = {};
        for (const a of athletes) if (a.sinif && a.status !== "passive") n[classFamily(a.sinif)] = (n[classFamily(a.sinif)] || 0) + 1;
        const top = Object.entries(n).sort((x, y) => y[1] - x[1])[0];
        if (on && top) setMine(top[0]);
      })
      .catch(() => {});
    return () => void (on = false);
  }, [cls]);
  const pick = (name) => {
    if (name === season) return;
    setData(null);
    setFail(false);
    setSeason(name);
  };
  const pickSrc = (id) => {
    setMenu(false);
    if (id === src) return;
    keepSource(id);
    setData(null);
    setFail(false);
    setSeason("");
    setSrc(id);
  };
  const families = useMemo(() => [...new Set((data?.legs || []).flatMap((l) => l.classes.map((c) => classFamily(c.cls))))], [data]);
  const want = cls || mine;
  const sel = want && families.includes(want) ? want : "";
  const choose = (f) => {
    setCls(f || "-");
    try {
      localStorage.setItem(CLS_KEY, f || "-");
    } catch {}
  };
  const go = (id) => (onGo?.(), router.push(`/athletes/races/${id}?sec=site`));
  const add = (leg, c) => {
    clearTask(c.act);
    startTake({
      orgId, uid, races: races || [], season: data.season, leg, c,
      onDone: (id, name) => (onAdded?.(), toast(`${name || c.cls} eklendi`, { action: { label: "Aç", onClick: () => router.push(`/athletes/races/${id}?sec=site`) } })),
    });
  };
  const have = (act) => (races || []).find((r) => r.site?.act === act);
  const fresh = data?.fresh || {};
  const legs = (data?.legs || []).map((l) => ({ ...l, past: pastLeg(l), shown: sel ? l.classes.filter((c) => classFamily(c.cls) === sel) : l.classes })).filter((l) => l.shown.length);
  const one = (leg, c, head) => {
    const had = have(c.act);
    const task = tasks[c.act];
    const busy = task && !task.done && !task.error;
    const id = had?.id || (task?.done && task.raceId);
    const info = task?.error ? task.error : c.docs.length ? t("{n} belge · son {d}", { n: c.docs.length, d: dm(c.docs[0].at) }) : t("Belge yok");
    return (
      <div key={c.act} className={head ? "ra-lh" : "ra-r"}>
        <div className="min-w-0 flex-1">
          <b>
            {head ? ayak(leg.name) : c.cls}
            {!id && fresh[c.act] && <span className="ra-new">{t("Yeni")}</span>}
          </b>
          <small>{head ? `${c.cls} · ${info}` : info}</small>
        </div>
        {id ? (
          <button type="button" onClick={() => go(id)} data-press className="ra-ok">
            {t("Eklendi ✓")}
          </button>
        ) : (
          <button type="button" onClick={() => add(leg, c)} disabled={busy} data-press className="ra-add">
            {t("Ekle")}
          </button>
        )}
      </div>
    );
  };
  const card = (leg) => (
    <section key={leg.n} className={`ra-leg${leg.past ? " ra-past" : ""}`}>
      {leg.shown.length === 1 ? (
        one(leg, leg.shown[0], true)
      ) : (
        <>
          <div className="ra-lh">
            <div className="min-w-0 flex-1">
              <b>{ayak(leg.name)}</b>
              <small>{t("{n} sınıf", { n: leg.shown.length })}</small>
            </div>
          </div>
          {leg.shown.map((c) => one(leg, c, false))}
        </>
      )}
    </section>
  );
  const up = legs.filter((l) => !l.past);
  const past = legs.filter((l) => l.past);
  return (
    <>
      <div className="ra-top mt-3">
        <div className="tk-days">
          {(data?.seasons || []).length > 1 &&
            data.seasons.map((s) => (
              <button key={s.name} type="button" role="tab" aria-selected={s.name === season} onClick={() => pick(s.name)} data-press>
                {s.name}
              </button>
            ))}
        </div>
        <div className="ra-ulke">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} data-press>
            {t(sourceOf(src).name)} ▾
          </button>
          {menu && (
            <div className="ra-menu" role="menu">
              {RACE_SOURCES.map((s) => (
                <button key={s.id} type="button" role="menuitemradio" aria-checked={s.id === src} onClick={() => pickSrc(s.id)}>
                  {t(s.name)}
                  {s.id === src && <span>✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {families.length > 1 && (
        <div className="ra-chips">
          {["", ...families].map((f) => (
            <button key={f || "-"} type="button" aria-pressed={f === sel} onClick={() => choose(f)} data-press>
              {f || t("Tümü")}
            </button>
          ))}
        </div>
      )}
      {fail && <LoadFail onRetry={() => (setFail(false), setRetry((n) => n + 1))} />}
      {!data && !fail && <ListLoading label="Yarışlar yükleniyor" className="mt-3" />}
      {data && !legs.length && <p className="py-6 text-center text-[0.9375rem] text-mut">{t("Bu sezonda yarış yok")}</p>}
      <div className="list-in" key={`${data?.season || ""}-${sel}`}>
        {up.length > 0 && <h3 className="ra-h">{t("Yaklaşan")}</h3>}
        {up.map(card)}
        {past.length > 0 && <h3 className="ra-h">{t("Geçen")}</h3>}
        {past.map(card)}
        {data?.at && <p className="ra-at">{t("Son alınma · {z}", { z: hm(data.at) })}</p>}
      </div>
    </>
  );
}

// Elle: ad, tarih, yer (yurt dışında ülke ve şehir)
function Manual({ onDone }) {
  const [known] = useState(raceNames);
  const [f, setF] = useState({ name: "", startDate: "", endDate: "", abroad: false, city: "İzmir", district: "" });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const abroad = (on) => setF((p) => ({ ...p, abroad: on, city: on && p.city === "İzmir" ? "" : !on && !p.city.trim() ? "İzmir" : p.city }));
  return (
    <div className="ra-form">
      <RaceSeg tabs={[["in", "Yurt içi"], ["out", "Yurt dışı"]]} value={f.abroad ? "out" : "in"} onChange={(v) => abroad(v === "out")} className="mt-3" />
      <label className="ra-f">
        <span>{tr("Yarışın adı")}</span>
        <input value={f.name} onChange={set("name")} list="ra-names" autoComplete="off" />
        <datalist id="ra-names">
          {known.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </label>
      <div className="ra-2">
        <label className="ra-f">
          <span>{tr("Başlangıç")}</span>
          <input type="date" value={f.startDate} onChange={set("startDate")} />
        </label>
        <label className="ra-f">
          <span>{tr("Bitiş")}</span>
          <input type="date" value={f.endDate} onChange={set("endDate")} />
        </label>
      </div>
      <div className="ra-2">
        <label className="ra-f">
          <span>{tr(f.abroad ? "Ülke" : "İl")}</span>
          <input value={f.city} onChange={set("city")} />
        </label>
        <label className="ra-f">
          <span>{tr(f.abroad ? "Şehir" : "İlçe")}</span>
          <input value={f.district} onChange={set("district")} />
        </label>
      </div>
      <button type="button" disabled={!f.name.trim()} onClick={() => onDone({ ...f, name: f.name.trim() })} data-press className="ra-big">
        {tr("Yarışı ekle")}
      </button>
    </div>
  );
}

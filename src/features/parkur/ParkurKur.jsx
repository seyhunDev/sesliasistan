"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useT } from "@/features/i18n/LangProvider";
import { bilgiOrg } from "@/lib/kinds";
import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { PK_NAMES, PK_TYPES, fmtPt, parsePt } from "@/lib/bilgi";
import { serverNow } from "@/lib/serverClock";
import { KUR_HIZ, withSpeed, allAt, allCmd, cleanKur, etaText, kurKeys, mText, moving, orsaFor, orsaOf, samCmd } from "@/lib/parkurKur";
import { saveKur, useKur } from "./kurStore";
import { ParkurMap } from "./ParkurMap";
import { MiniDial, WindDial, windShort } from "./WindDial";
import { useWeather } from "@/features/weather/useWeather";
import { nowOf } from "@/features/weather/weather";
import "./parkur.css";

// Parkur kur sayfası (Seyhun 2026-12-22 "parkur kurma işi ayrı bir sayfada"): hakem botu, rüzgâr yönü ve şiddeti; şamandıralar botun
// önünde bekler, Yerleştir ile gerçekçi hızla (lib/parkurKur KUR_HIZ) hedeflerine gider. Şamandıraya dokununca seçilir: Hedefe,
// Yönlendir (haritada gideceği yere dokun), Durdur, Bota. Hepsini durdur. Ek ayarlar ⋯ içinde. Şimdilik hareket ekranda (hesap);
// GPS'li şamandıra gelince aynı kayıt kullanılır.

const here = () =>
  new Promise((ok) =>
    typeof navigator !== "undefined" && navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) => ok({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), hdg: Number.isFinite(p.coords.heading) && (p.coords.speed ?? 0) > 0.5 ? Math.round(p.coords.heading) : null }),
          () => ok(null),
          { enableHighAccuracy: true, timeout: 15000 },
        )
      : ok(null),
  );

// − değer + (dokunup yazılır)
function Step({ label, value, unit, step, min, max, onSave }) {
  const T = useT();
  const [v, setV] = useState(null);
  const fix = (x) => Math.min(max, Math.max(min, Math.round(x)));
  return (
    <div className="pk-step">
      <b>{T(label)}</b>
      <button type="button" className="btn btn-secondary btn-icon" aria-label={T("{n} azalt", { n: T(label) })} onClick={() => onSave(fix((value ?? 0) - step))} data-press>
        −
      </button>
      <input
        className="num"
        inputMode="numeric"
        aria-label={T(label)}
        placeholder="—"
        value={v ?? (value == null ? "" : String(value))}
        onChange={(e) => setV(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
        onBlur={() => {
          if (v != null && v !== "" && v !== String(value ?? "")) onSave(fix(+v));
          setV(null);
        }}
      />
      <small>{unit}</small>
      <button type="button" className="btn btn-secondary btn-icon" aria-label={T("{n} artır", { n: T(label) })} onClick={() => onSave(fix((value ?? 0) + step))} data-press>
        +
      </button>
    </div>
  );
}

const ST = { botta: "Botta", yolda: "Yolda", yerinde: "Yerinde", durdu: "Durdu", bos: "—" };

export function ParkurKur() {
  const T = useT();
  const toast = useToast();
  const ask = useConfirm();
  const { profile } = useAuth();
  const org = bilgiOrg(profile);
  const saved = useKur(org);
  // Kaydedince hemen görünür; kayıttan yeni hal gelince o geçerli
  const [mine, setMine] = useState(null);
  const k = mine && mine.base === saved ? mine.k : saved || null;
  const [sel, setSel] = useState("");
  const [mode, setMode] = useState(""); // "bot": haritada botun yeri · "git": seçili şamandıranın gideceği yer
  const [typing, setTyping] = useState(false);
  const [coord, setCoord] = useState("");
  const [more, setMore] = useState(false);
  const [dial, setDial] = useState(false);
  const { w } = useWeather();
  const wxDir = nowOf(w)?.dir ?? null;
  const mapApi = useRef(null);
  // yoldayken liste saniyede bir tazelenir
  const [, tick] = useState(0);
  const mov = !!k && moving(k, serverNow());
  useEffect(() => {
    if (!mov) return undefined;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [mov]);

  const save = (next) => {
    const c = cleanKur(next);
    setMine({ base: saved, k: c });
    return saveKur(org, c).catch(() => toast("Kaydedilemedi"));
  };
  if (!k) return <main className="pk dz dzp" aria-busy="true" />;

  const t = serverNow();
  const A = allAt(k, t);
  const keys = kurKeys(k);
  const ready = !!k.bot && !!k.wind;
  const anyMoving = keys.some((x) => A[x].st === "yolda");
  const cmdAll = (op) => save({ ...k, sam: allCmd(k, op, serverNow()) });
  const cmdOne = (key, op, p) => save({ ...k, sam: samCmd(k, key, op, serverNow(), p) });
  const setBot = (p) => p && save({ ...k, bot: { lat: p.lat, lon: p.lon, hdg: p.hdg ?? k.bot?.hdg ?? null } });

  const onTap = (p) => {
    if (mode === "bot") setBot(p);
    else if (mode === "git" && sel) cmdOne(sel, "git", p);
    else return;
    setMode("");
  };
  const status = (a) => {
    if (a.st === "yolda") return `${T(a.back ? "Bota dönüyor" : "Yolda")} · ${etaText(a.eta)}`;
    if (a.st === "durdu" && a.off != null) return `${T("Durdu")} · ${mText(a.off)}`;
    return T(ST[a.st]);
  };

  return (
    <main className="pk dz dzp" aria-label={T("Parkur kur")}>
      <ParkurMap k={k} sel={sel} picking={!!mode} api={mapApi} onTap={onTap} onSel={(key) => (setSel((x) => (x === key ? "" : key)), setMode(""))} />
      <div className="pk-top">
        <BackLink href="/bilgi/yonet" className="btn btn-round" aria-label={T("Geri")} data-press>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </BackLink>
        <h1>
          {T("Parkur kur")} <span className="pk-beta">Beta</span>
        </h1>
        <button type="button" className="btn btn-round" aria-label={T("Sığdır")} onClick={() => mapApi.current?.fit()} data-press>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
        <button type="button" className="btn btn-round" aria-label={T("Diğer")} onClick={() => setMore(true)} data-press>
          ⋯
        </button>
      </div>
      {mode && (
        <div className="pk-pick" role="status">
          {T(mode === "bot" ? "Hakem botunun yerine dokun" : "Gideceği yere dokun")}
          <button type="button" className="btn btn-text btn-sm" onClick={() => setMode("")} data-press>
            {T("Vazgeç")}
          </button>
        </div>
      )}

      <section className="pk-pn">
        <div className="pk-sec">
          <div className="pk-hd">
            <b>{T("Hakem botu")}</b>
            <span className="num">{k.bot ? fmtPt(k.bot) : "—"}</span>
          </div>
          <div className="pk-ways">
            <Button variant="secondary" size="sm" onClick={async () => {
                const p = await here();
                if (!p) return toast("Konum alınamadı");
                return setBot(p);
              }}>
              Konumum
            </Button>
            <Button variant="secondary" size="sm" aria-pressed={mode === "bot"} onClick={() => setMode((x) => (x === "bot" ? "" : "bot"))}>
              Haritada
            </Button>
            <Button variant="secondary" size="sm" aria-pressed={typing} onClick={() => (setCoord(fmtPt(k.bot)), setTyping((x) => !x))}>
              Koordinat
            </Button>
          </div>
          {typing && (
            <div className="pk-in">
              <input className="num" inputMode="decimal" value={coord} placeholder="39.07120, 26.88400" onChange={(e) => setCoord(e.target.value)} aria-label={T("Hakem botu koordinatı")} />
              <Button
                size="sm"
                onClick={() => {
                  const p = parsePt(coord);
                  if (!p) return toast("Koordinat okunamadı");
                  setTyping(false);
                  return setBot(p);
                }}
              >
                Kaydet
              </Button>
            </div>
          )}
        </div>

        <div className="pk-sec pk-wind">
          <button type="button" className="pk-wbtn" onClick={() => setDial(true)} data-press>
            <b>{T("Rüzgâr")}</b>
            <span>
              <MiniDial deg={k.wind?.deg ?? null} />
              <span className="num">{k.wind ? `${k.wind.deg}° ${T(windShort(k.wind.deg))}` : "—"}</span>
            </span>
          </button>
          <Step label="Şiddet" value={k.wind?.kn ?? null} unit="kn" step={1} min={0} max={60} onSave={(n) => save({ ...k, wind: { deg: k.wind?.deg ?? 0, kn: n } })} />
          <p className="pk-sub">
            {T("Orsa")} {mText(orsaOf(k))}
          </p>
        </div>

        <ul className="pk-list" aria-label={T("Şamandıralar")}>
          {keys.map((key) => {
            const a = A[key];
            const on = sel === key;
            return (
              <li key={key} data-sel={on ? "1" : undefined}>
                <button type="button" className="pk-row" aria-expanded={on} onClick={() => (setSel(on ? "" : key), setMode(""))} data-press>
                  <span>{T(PK_NAMES[key])}</span>
                  <span className="pk-st" data-st={a.st}>
                    {status(a)}
                  </span>
                </button>
                {on && (
                  <div className="pk-acts">
                    <Button size="sm" variant="secondary" disabled={!ready || a.st === "yerinde"} onClick={() => cmdOne(key, "hedef")}>
                      Hedefe
                    </Button>
                    <Button size="sm" variant="secondary" aria-pressed={mode === "git"} disabled={!k.bot} onClick={() => setMode((x) => (x === "git" ? "" : "git"))}>
                      Yönlendir
                    </Button>
                    <Button size="sm" variant="secondary" disabled={a.st !== "yolda"} onClick={() => cmdOne(key, "durdur")}>
                      Durdur
                    </Button>
                    <Button size="sm" variant="secondary" disabled={a.st === "botta" || !k.bot} onClick={() => cmdOne(key, "bota")}>
                      Bota
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="pk-main">
          <Button disabled={!ready || keys.every((x) => A[x].st === "yerinde" || A[x].st === "yolda")} onClick={() => cmdAll("yerlestir")}>
            Yerleştir
          </Button>
          <Button variant="secondary" disabled={!anyMoving} onClick={() => cmdAll("durdur")}>
            Hepsini durdur
          </Button>
        </div>
      </section>

      <WindDial open={dial} start={k.wind?.deg ?? wxDir} at={k.bot} onClose={() => setDial(false)} onSave={(d) => save({ ...k, wind: { deg: d, kn: k.wind?.kn ?? null } })} />
      <Sheet open={more} onClose={() => setMore(false)} title="Parkur">
        <div className="pk-more">
          <p className="pk-lbl">{T("Şekil")}</p>
          <div className="pk-chips">
            {PK_TYPES.map(([id, n]) => (
              <Button key={id} size="sm" variant="secondary" aria-pressed={k.type === id} onClick={() => save({ ...k, type: id })}>
                {n}
              </Button>
            ))}
          </div>
          <p className="pk-lbl">{T("Şamandıra hızı")}</p>
          <div className="pk-chips">
            {KUR_HIZ.map((h) => (
              <Button key={h} size="sm" variant="secondary" aria-pressed={k.spd === h} onClick={() => save(withSpeed(k, h, serverNow()))}>
                {`${h} kn`}
              </Button>
            ))}
          </div>
          <p className="pk-lbl">{T("Orsa boyu")}</p>
          <div className="pk-chips">
            <Button size="sm" variant="secondary" aria-pressed={!k.orsa} onClick={() => save({ ...k, orsa: null })}>
              {`${T("Otomatik")} · ${mText(orsaFor(k.wind?.kn))}`}
            </Button>
            {[500, 800, 1000, 1500].map((m) => (
              <Button key={m} size="sm" variant="secondary" aria-pressed={k.orsa === m} onClick={() => save({ ...k, orsa: m })}>
                {mText(m)}
              </Button>
            ))}
          </div>
          <p className="pk-lbl">{T("Start hattı")}</p>
          <div className="pk-chips">
            {[80, 100, 120, 150, 200].map((m) => (
              <Button key={m} size="sm" variant="secondary" aria-pressed={k.line === m} onClick={() => save({ ...k, line: m })}>
                {`${m} m`}
              </Button>
            ))}
          </div>
          <div className="pk-end">
            <Button variant="secondary" disabled={!k.bot} onClick={() => (setMore(false), cmdAll("bota"))}>
              Hepsini bota al
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                ask({
                  title: T("Parkur silinsin mi?"),
                  text: T("Hakem botu, rüzgâr ve şamandıraların yerleri silinir."),
                  yes: T("Parkuru sil"),
                  run: () => (setMore(false), setSel(""), save({})),
                })
              }
            >
              Parkuru sil
            </Button>
          </div>
        </div>
      </Sheet>
    </main>
  );
}

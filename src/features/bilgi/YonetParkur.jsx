"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { t as tr } from "@/lib/i18n";
import { fmtPt, parsePt, buildCourse, markKeys, PK_TYPES, PK_NAMES } from "@/lib/bilgi";
import { Button } from "@/components/ui/Button";
import { saveBilgi } from "./bilgiStore";
import { useConfirm } from "@/components/ui/ConfirmProvider";

// Bilgi ekranı yönetimi (yalnız ana hesap): mesaj (ekranda görünür ve sesli okunur), bas-konuş, start sayacı (ortak sayaç), parkur.
// Bütün sporcular için tek ekran (Seyhun 2026-11-15 "genel yönetimden yönetilebiliyor olsun"; antrenmanda da yarışta da).

function Seg({ value, items, onPick }) {
  return (
    <div className="bzy-seg">
      {items.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>
          {l}
        </button>
      ))}
    </div>
  );
}

// Telefonun konumu bir kez ("Konumum": hakem botundaysan ya da şamandıranın yanındaysan)
const here = () =>
  new Promise((ok) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) => ok({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) }),
          () => ok(null),
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
        )
      : ok(null),
  );

// Sayı alanı: yazarken yerel, bırakınca kaydedilir
function NumIn({ value, onSave, label, unit }) {
  const [v, setV] = useState(null);
  return (
    <label className="bzy-fr">
      <b>{label}</b>
      <input
        className="num"
        inputMode="numeric"
        value={v ?? (value == null ? "" : String(value))}
        onChange={(e) => setV(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
        onBlur={() => {
          if (v != null && v !== String(value ?? "")) onSave(v === "" ? null : +v);
          setV(null);
        }}
      />
      <span>{unit}</span>
    </label>
  );
}

// Parkur (Seyhun 2026-11-15): rüzgâr + hakem botu girilince şamandıralar kendiliğinden yerleşir (lib/bilgi buildCourse); her biri elle
// düzeltilebilir. Adım adım kurma (Seyhun 2026-11-27 örnek 9quvtj9qsA6sx7wBJEodEC "İkisi de"): 1 Rüzgâr, 2 Start hattı, 3 Hakem botu,
// 4 Pin, 5 Şamandıralar; her adımda tek iş. Konum için üç yol hep aynı: Konumum, Haritada yerleştir (onPick: pencere kapanır, haritanın
// ortasındaki nişan), Koordinat yaz.
const PK_STEPS = ["Rüzgâr", "Start hattı", "Hakem botu", "Pin", "Şamandıralar"];

const WIND_CH = [
  [0, "K"],
  [45, "KD"],
  [90, "D"],
  [135, "GD"],
  [180, "G"],
  [225, "GB"],
  [270, "B"],
  [315, "KB"],
];

const LINE_CH = [80, 100, 120, 150];

// Büyük sayı: − / + ve dokunup yazma
function BigNum({ value, unit, step, min, max, onSave, label }) {
  const [v, setV] = useState(null);
  const clamp = (x) => (unit === "°" ? ((x % 360) + 360) % 360 : Math.min(max, Math.max(min, x)));
  return (
    <div className="bzy-pkbig">
      <button type="button" aria-label={`${label} azalt`} onClick={() => onSave(clamp((value ?? 0) - step))} data-press>
        −
      </button>
      <label>
        <input
          className="num"
          inputMode="numeric"
          aria-label={label}
          value={v ?? (value == null ? "" : String(value))}
          placeholder="—"
          onChange={(e) => setV(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
          onBlur={() => {
            if (v != null && v !== "" && v !== String(value ?? "")) onSave(clamp(+v));
            setV(null);
          }}
        />
        <small>{unit}</small>
      </label>
      <button type="button" aria-label={`${label} artır`} onClick={() => onSave(clamp((value ?? 0) + step))} data-press>
        +
      </button>
    </div>
  );
}

// Konum: Konumum, Haritada yerleştir, Koordinat yaz (hakem botu, pin, şamandıra için aynı)
function PtWays({ label, pt, onSave, onPick, primary }) {
  const toast = useToast();
  const [typing, setTyping] = useState(false);
  const [v, setV] = useState("");
  const save = (q) => {
    if (!q) return toast("Koordinat okunamadı");
    onSave(q);
    setTyping(false);
  };
  return (
    <div className="bzy-pkways">
      <button type="button" className={primary ? "on" : ""} onClick={async () => save(await here())} data-press>
        {tr("Konumum")}
      </button>
      <button type="button" onClick={() => onPick(label, pt, save)} data-press>
        {tr("Haritada yerleştir")}
      </button>
      <button type="button" aria-expanded={typing} onClick={() => (setV(fmtPt(pt)), setTyping((x) => !x))} data-press>
        {tr("Koordinat yaz")}
      </button>
      {typing && (
        <div className="bzy-pkin">
          <input className="bzy-in num" value={v} inputMode="decimal" placeholder="39.07120, 26.88400" onChange={(e) => setV(e.target.value)} aria-label={`${label} koordinatı`} />
          <Button onClick={() => save(parsePt(v))}>{tr("Kaydet")}</Button>
        </div>
      )}
    </div>
  );
}

export function ParkurEdit({ org, pk, step, setStep, onPick, onDone, extra }) {
  const toast = useToast();
  const p = pk || { type: "trapez", wind: null, komite: null, line: 120, orsa: 900, marks: {} };
  const c = buildCourse(p);
  const put = (patch) =>
    saveBilgi(org, { parkur: patch }).then(
      () => true,
      () => (toast("Kaydedilemedi"), false),
    );
  const at = (k) => c.pts.find((x) => x.k === k) || null;
  const ask = useConfirm();
  const [mk, setMk] = useState("");
  // Sıfırla / sil (Seyhun 2026-11-16): elle düzeltilen şamandıralar tek dokunuşla otomatiğe döner; Parkuru sil bütün parkuru belgeden kaldırır
  const nManual = markKeys(p.type).filter((k) => p.marks?.[k]).length;
  const any = !!(pk && (pk.komite || pk.wind != null || Object.values(pk.marks || {}).some(Boolean)));
  const wipe = () =>
    ask({
      title: tr("Parkur silinsin mi?"),
      text: tr("Hakem botu, rüzgâr ve bütün şamandıra konumları silinir; ekranlarda parkur kaybolur. Yeniden baştan kurabilirsin."),
      yes: tr("Parkuru sil"),
      run: () =>
        saveBilgi(org, { parkur: null }).then(
          () => (toast("Parkur silindi"), setStep(0)),
          (e) => {
            toast("Silinemedi");
            throw e;
          },
        ),
    });
  const pin = at("pin");
  const last = step === PK_STEPS.length - 1;
  return (
    <div className="bzy-pk">
      <div className="bzy-pksteps" role="tablist" aria-label={tr("Parkur adımları")}>
        {PK_STEPS.map((n, i) => (
          <button key={n} type="button" role="tab" aria-selected={i === step} aria-label={`${i + 1}. ${tr(n)}`} data-st={i < step ? "done" : i === step ? "cur" : ""} onClick={() => setStep(i)} />
        ))}
      </div>
      <p className="bzy-pksn">
        {step + 1} / {PK_STEPS.length} · {tr(PK_STEPS[step])}
      </p>
      {step === 0 && (
        <>
          <h3 className="bzy-pkq">{tr("Rüzgâr nereden esiyor?")}</h3>
          <BigNum label={tr("Rüzgâr")} unit="°" step={5} value={p.wind} onSave={(v) => put({ wind: v })} />
          <div className="bzy-pkch">
            {WIND_CH.map(([d, n]) => (
              <button key={d} type="button" aria-pressed={p.wind === d} onClick={() => put({ wind: d })} data-press>
                {n} {d}°
              </button>
            ))}
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <h3 className="bzy-pkq">{tr("Start hattı ne kadar?")}</h3>
          <BigNum label={tr("Start hattı")} unit="m" step={10} min={20} max={2000} value={p.line} onSave={(v) => put({ line: v })} />
          <div className="bzy-pkch">
            {LINE_CH.map((m) => (
              <button key={m} type="button" aria-pressed={p.line === m} onClick={() => put({ line: m })} data-press>
                {m} m
              </button>
            ))}
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <h3 className="bzy-pkq">{tr("Hakem botu nerede?")}</h3>
          <PtWays label={tr("Hakem botu")} pt={p.komite} primary onSave={(q) => put({ komite: q })} onPick={onPick} />
          <div className="bzy-pkval">
            <span>{tr("Şu an")}</span>
            <b className="num">{p.komite ? fmtPt(p.komite) : "—"}</b>
          </div>
        </>
      )}
      {step === 3 && (
        <>
          <h3 className="bzy-pkq">{tr("Pin")}</h3>
          <div className="bzy-pkval">
            <span>{p.marks?.pin ? tr("Elle") : tr("Otomatik")}</span>
            <b className="num" data-auto={p.marks?.pin ? undefined : "1"}>
              {pin ? fmtPt(pin) : tr("Önce rüzgâr ve hakem botu")}
            </b>
          </div>
          <PtWays label="Pin" pt={pin} onSave={(q) => put({ marks: { pin: q } })} onPick={onPick} />
          {p.marks?.pin && (
            <Button variant="secondary" onClick={() => put({ marks: { pin: null } })}>
              {tr("Otomatiğe dön")}
            </Button>
          )}
        </>
      )}
      {last && (
        <>
          <Seg value={p.type} items={PK_TYPES} onPick={(k) => put({ type: k })} />
          <div className="bzy-list">
            <NumIn label="1 numaraya" unit="m" value={p.orsa} onSave={(v) => put({ orsa: v ?? 900 })} />
          </div>
          {c.has ? (
            <div className="bzy-list bzy-pkmk">
              {markKeys(p.type)
                .filter((k) => k !== "pin")
                .map((k) => {
                  const q = at(k);
                  return (
                    <div key={k} className="bzy-pkr">
                      <button type="button" className="bzy-fr" aria-expanded={mk === k} onClick={() => setMk((x) => (x === k ? "" : k))}>
                        <b>{PK_NAMES[k]}</b>
                        <span className={`num${p.marks?.[k] ? "" : " auto"}`}>{q ? fmtPt(q) : "—"}</span>
                      </button>
                      {mk === k && (
                        <div className="bzy-ptin">
                          <PtWays label={PK_NAMES[k]} pt={q} onSave={(x) => (put({ marks: { [k]: x } }), setMk(""))} onPick={onPick} />
                          {p.marks?.[k] && (
                            <Button variant="secondary" onClick={() => (put({ marks: { [k]: null } }), setMk(""))}>
                              {tr("Otomatiğe dön")}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ) : (
            <p className="bzy-pksn">{tr("Şamandıralar rüzgâr ve hakem botu girilince yerleşir.")}</p>
          )}
          {extra}
          {(nManual > 0 || any) && (
            <div className="bzy-row bzy-pkact">
              {nManual > 0 && (
                <Button variant="secondary" onClick={() => put({ marks: null }).then((ok) => ok && toast("Şamandıralar otomatiğe döndü"))}>
                  {tr("Şamandıraları sıfırla")}
                </Button>
              )}
              {any && (
                <Button variant="danger" onClick={wipe}>
                  {tr("Parkuru sil")}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      <div className="bzy-pknav">
        <Button variant="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>
          {tr("Geri")}
        </Button>
        <Button onClick={() => (last ? onDone() : setStep(step + 1))}>{last ? tr("Bitti") : tr("İleri")}</Button>
      </div>
    </div>
  );
}

"use client";

import { useToast } from "@/components/ui/ToastProvider";
import { useState, useRef, useEffect } from "react";
import { t as tr } from "@/lib/i18n";
import { fmtPt, parsePt, cleanParkur, buildCourse, markKeys, PK_NAMES } from "@/lib/bilgi";
import { Button } from "@/components/ui/Button";
import { useWeather } from "@/features/weather/useWeather";
import { nowOf } from "@/features/weather/weather";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { saveBilgi } from "./bilgiStore";
import { KurAkis } from "@/features/parkur/KurAkis";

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

// Parkur (Seyhun 2026-11-15): rüzgâr + hakem botu girilince şamandıralar kendiliğinden yerleşir (lib/bilgi buildCourse); her biri elle
// düzeltilebilir. Adım adım kurma (Seyhun 2026-11-27 örnek 9quvtj9qsA6sx7wBJEodEC "İkisi de"): 1 Rüzgâr, 2 Start hattı, 3 Hakem botu,
// 4 Pin, 5 Şamandıralar; her adımda tek iş. Konum için üç yol hep aynı: Konumum, Haritada yerleştir (onPick: pencere kapanır, haritanın
// ortasındaki nişan), Koordinat yaz.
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

// Antrenmanı yönet › Parkur: kolay kurulum (Seyhun 2026-12-24 "antrenman yönetinde kolay parkur kur olacak"; örnek
// HgcybKsRmo26PECG3woVVa): hazır şekil (Sadece start + orsa, Trapez, İniş çıkış), hakem botu, rüzgâr pusulası, start hattı, orsa,
// trapezde 2 numara, iniş çıkışta kapı; kaydırınca metre canlı. Son adım: şamandıraları elle düzelt, durum, sıfırla, sil.
// Kaydırıcı bırakılınca (0,4 sn) yazılır; ekranlar parkuru o an görür.
const pkOf = (pk) => {
  const p = cleanParkur(pk);
  return { type: p.type, bot: p.komite, wind: p.wind == null ? null : { deg: p.wind, kn: null }, line: p.line, orsa: p.orsa, reach: p.reach, gate: p.gate };
};

const pkPatch = (d) => ({ type: d.type, komite: d.bot || null, wind: d.wind ? d.wind.deg : null, line: d.line, orsa: d.orsa || 900, reach: d.reach ?? null, gate: d.gate ?? null });

export function ParkurEdit({ org, pk, step, setStep, onPick, onDone, extra }) {
  const toast = useToast();
  const { w: wx } = useWeather();
  const wxDir = nowOf(wx)?.dir ?? null;
  const ask = useConfirm();
  const put = (patch) =>
    saveBilgi(org, { parkur: patch }).then(
      () => true,
      () => (toast("Kaydedilemedi"), false),
    );
  // Taslak: kaydırırken anında görünür, durunca yazılır; kayıttan yeni hal gelince o geçerli
  const [mine, setMine] = useState(null);
  const d = mine && mine.base === pk ? mine.d : pkOf(pk);
  const wait = useRef(null);
  useEffect(() => () => wait.current?.(), []);
  const set = (nd, st) => {
    setMine({ base: pk, d: nd });
    if (st !== step) setStep(st);
    clearTimeout(wait.current?.id);
    const run = () => ((wait.current = null), put(pkPatch(nd)));
    const id = setTimeout(run, 400);
    wait.current = Object.assign(() => (clearTimeout(id), run()), { id });
  };
  const p = cleanParkur(pk);
  const c = buildCourse(pk);
  const at = (k) => c.pts.find((x) => x.k === k) || null;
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
          () => (toast("Parkur silindi"), setMine(null), setStep(0)),
          (e) => {
            toast("Silinemedi");
            throw e;
          },
        ),
    });
  const tail = (
    <>
      {c.has ? (
        <div className="bzy-list bzy-pkmk">
          {markKeys(p.type).map((k) => {
            const q = at(k);
            return (
              <div key={k} className="bzy-pkr">
                <button type="button" className="bzy-fr" aria-expanded={mk === k} onClick={() => setMk((x) => (x === k ? "" : k))}>
                  <b>{tr(PK_NAMES[k])}</b>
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
  );
  return (
    <div className="bzy-pk">
      <KurAkis
        d={d}
        step={step}
        set={set}
        wxDir={wxDir}
        bot={
          <>
            <PtWays label={tr("Hakem botu")} pt={d.bot} primary onSave={(q) => set({ ...d, bot: q }, step)} onPick={onPick} />
            {d.bot && <p className="bzy-pksn num">{fmtPt(d.bot)}</p>}
          </>
        }
        tail={tail}
        onDone={() => (wait.current?.(), onDone())}
      />
    </div>
  );
}

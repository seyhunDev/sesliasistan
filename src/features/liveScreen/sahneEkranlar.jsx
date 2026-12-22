"use client";

import { curWind, earlyOf, Flag, raceRows, gWhat, hmOf, sceneRoute, courseSvg, axisInfo, axisText, shiftText, dirText, gustText, guessAxis, nextText, expKn } from "./liveYardim";
import { windAhead, clubName, recTitle, markLabel } from "@/lib/raceRounds";
import { SC_TAB, ScTime, ScProg, ScSig, useEdge, cardSig, ScWho, SC_PAGE_S, SC_PAGE, SC_GEN, catMarks } from "./sahneParcalar";
import { ScWind, ScWindLine } from "./liveRuzgar";
import { useState, useRef, useLayoutEffect } from "react";
import { groupColor, onlyCat } from "@/lib/roundScore";
import { winLeft, FIN_WIN, raceName, momentRace, momentRaceName, dirShort } from "@/lib/raceLive";
import { signalOf } from "@/lib/raceSignals";
import { scBoards } from "./sonuclar";
import { cleanCourse, selCard, CARD_TYPES, lineBias, cardKey, cardFor, cleanCards, CARD_IDS } from "@/lib/raceCourse";
import { routeText, cleanRoute } from "@/lib/courseScene";
import { expWind } from "./program";

// 01: ortada tek kart; Süre · Program · Rüzgâr sırayla (start dizisi, tehir, abandone ve genel geride yalnız Süre)
export function Sc01({ t, data, prog, now, today, lock, ap = false, only = "" }) {
  // Genel sıralama artık burada sekme değil, ayrıntılı 03 sahnesi araya girer (Seyhun 2026-11-04 "sıralamayı daha detaylı, uzun liste").
  // Tehirde Süre sekmesi yalnız tehir inişi sayılırken; tehir saatin altındaki rozette (ScAp)
  // only: Yayın › Ekran'da evreye atanan öğe (Süre, Program ya da Rüzgâr); sıra Yayın'da, kart kendi içinde dönmez
  const have0 = only ? [only] : [ap && t.tx ? "" : "time", prog.some((x) => x.state !== "done") ? "prog" : "", curWind(data, null, true, now) || windAhead(data, now).length >= 2 ? "wind" : ""].filter(Boolean);
  const have = have0.length ? have0 : ["time"];
  const k = only || (lock ? "time" : have[Math.floor(now / 1000 / SC_TAB) % have.length]);
  const NAME = { time: "Süre", prog: "Program", wind: "Rüzgâr" };
  return (
    <div className="sc-c1">
      <div className="sc-cb" key={k}>
        {k === "time" ? <ScTime t={t} big /> : k === "prog" ? <ScProg prog={prog} /> : <ScWind data={data} now={now} prog={prog} big />}
        {k === "time" ? <ScSig data={data} today={today} /> : null}
      </div>
      {have.length > 1 && !lock ? (
        <div className="sc-tabs" style={{ gridTemplateColumns: `repeat(${have.length}, 1fr)` }}>
          {have.map((x) => (
            <span key={x} className={x === k ? "on" : ""}>
              {NAME[x]}
              {x === k ? <i key={`${k}${Math.floor(now / 1000 / SC_TAB)}`} style={{ animationDuration: `${SC_TAB}s` }} /> : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// 02: sol üstte tek kart; geri sayımda o an çekili bayrak, yarışta erken çıkanlar; şamandıra dönüşünden sonra sağ üstte ilk 3 (60 sn)
// Süre kartı, sade (Seyhun 2026-11-04 "daha minimal; ilk starta yazısına gerek yok; geri sayım olduğunu hissettirelim, ileri geri farklı"):
// üstte tek satır yarış · sınıf · grup · start saati; büyük süre önünde − (geri) ya da + (ileri), geri sayım sarı-turuncu değil mavi tonda,
// ileri beyaz; altında dakikanın saniyeleri ince çubuk (geride erir, ileride dolar); bayrak, erken çıkan, işaret, rüzgâr birer satır
const SC_CK0 = new Map();

// geri sayımın bu ekranda ilk görülen kalan süresi (start başına; kart yeniden kurulunca kaybolmasın)
const SC_WIND = 20;

// sn: rüzgâr bu kadar saniyede bir açılır
const SC_WON = 6;

// sn: açık kalır
// Açılıp kapanan satır (Seyhun 2026-11-06 "her şeyi aynı anda göstermek zorunda değiliz; açılır kapanır olsun, animasyonlar güzel"):
// on olunca yukarıdan açılır, kapanırken son içeriği gösterir (useLast), boyu sıfıra iner
function ScXp({ on, children }) {
  return (
    <div className={`sc-xp${on ? " on" : ""}`} aria-hidden={on ? undefined : true}>
      <div>{children}</div>
    </div>
  );
}

// son dolu değer (satır kapanırken içi boşalmasın); değer içeriğine göre karşılaştırılır
function useLast(v) {
  const k = v == null ? null : JSON.stringify(v);
  const [st, setSt] = useState({ k, v });
  if (k != null && k !== st.k) setSt({ k, v });
  return v ?? st.v;
}

// kartın evresi: üstteki etiket ve renk (Seyhun 2026-11-06 "yarış öncesi, start öncesi, start sırası, starttan sonra, tehir, abandone… her birine göre")
function ckEvre(t, mode, fw, rem) {
  if (mode === "summary") return ["Gün bitti", ""];
  if (mode === "none") return null;
  if (t.flag === "FS") return ["Genel geri", "r"];
  if (mode === "ap" || t.flag === "AP") return ["Tehir", "r"];
  if (t.tone === "r") return ["Abandone", "r"];
  if (mode === "seq") return ["Start dizisi", "b"];
  if (mode === "race") return fw != null ? ["Finiş", "o"] : ["Yarışta", ""];
  if (mode === "between") return ["Bitti", ""];
  if (t.orange || (rem != null && rem <= 600)) return ["Start öncesi", "o"];
  return ["Yarış öncesi", ""];
}

// Süre kartı (Seyhun 2026-11-05/06, örnek /mnt/project-files/sure-gostergesi/evreler-ornek.html): kutusuz, sol üst köşeden içeri silinen gölge;
// üstte evre etiketi + grup · sınıf · yarış; büyük süre, yanında start saati; start dizisinde 5 · 4 · 1 · 0 basamakları; bayrak, erken çıkan,
// işaret, finiş penceresi gerekince açılır; rüzgâr, sıradaki, son dönüş tek satırda sırayla döner
export function ScClock({ t, data, sel, mode, now, today, noWind = false, drop = null }) {
  const ea = mode === "race" && sel && now - Date.parse(sel.at) < 15 * 60e3 ? earlyOf(data, sel.id) : [];
  const num = !t.tx && /^\d{1,2}(:\d\d){1,2}$/.test(String(t.tm || ""));
  const up = mode === "race" || mode === "between";
  // geri sayım çubuğu sayacın tamamına göre erir: start dizisinde dizinin süresi, beklerken bu ekranın o start'a saymaya başladığı an
  const rem = num ? String(t.tm).split(":").reduce((a, x) => a * 60 + Number(x), 0) : null;
  const tk = `${t.at || ""}|${t.who?.cls || ""}|${t.who?.grp || ""}`;
  if (rem != null && !up && mode !== "seq" && !(SC_CK0.get(tk) >= rem)) SC_CK0.set(tk, rem);
  const dur = data.timer?.dur || 300;
  const tot = rem == null || up ? 0 : mode === "seq" ? Math.max(rem, dur) : SC_CK0.get(tk) || rem;
  const g = t.who?.grp || "";
  const gc = g ? groupColor(g) || "#ffd23f" : "";
  // kartın boyu sahneye yazılır (--sc-ckh): altındaki paneller (genel sıralama, parkur) onun altından başlar
  const ref = useRef(null);
  useEdge(ref, "--bx-t", (r) => r.bottom);
  useLayoutEffect(() => {
    const el = ref.current;
    const sc = el?.closest(".sc");
    if (!el || !sc) return undefined;
    const set = () => sc.style.setProperty("--sc-ckh", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      sc.style.removeProperty("--sc-ckh");
    };
  }, []);
  const fw = mode === "race" && sel ? winLeft(sel, now) : null;
  const ev = ckEvre(t, mode, fw, up ? null : rem);
  const seq = mode === "seq" && num && dur >= 290 && dur <= 310; // 5 dakikalık dizi: basamaklı
  const st = seq ? (rem > 240 ? 0 : rem > 60 ? 1 : rem > 0 ? 2 : 3) : -1;
  const lfill = seq ? [(dur - rem) / (dur - 240), (240 - rem) / 180, (60 - rem) / 60, 1][st] : 0;
  const prep = t.pr || t.fl?.kind || "";
  const go = mode === "seq" && !num && /^start$/i.test(String(t.tm || ""));
  const sig = cardSig(data, today);
  const fwL = useLast(fw);
  const flL = useLast(t.fl && !seq ? t.fl : null);
  const eaL = useLast(ea.length ? ea.map((x) => ({ c: x.c, sail: x.sail })) : null);
  const sigL = useLast(sig ? sig.id || sig.short : null);
  // rüzgâr ara sıra açılır (Seyhun 2026-11-06 "rüzgâr zaten ara sıra açılıp gösterilsin"): SC_WIND sn'de bir SC_WON sn; dizide hiç
  const wl = noWind && !drop ? null : curWind(data, null, true, now);
  const wOn = !!wl && mode !== "seq" && !go && (now / 1000) % SC_WIND >= SC_WIND - SC_WON;
  const red = ev?.[1] === "r";
  const redL = useLast(red && t.flag ? { f: t.flag, n: ev[0] } : null);
  const tick = mode === "seq" && rem != null && rem <= 10 && rem > 0;
  return (
    <div ref={ref} className={`sc-ck ${up ? "up" : "dn"}${t.tone ? ` ${t.tone}` : ""}${red ? " red" : ""}`}>
      <div className="sc-ckm">
        {g && mode !== "summary" ? <span className="sc-ckgb" style={{ background: gc, color: gc }} aria-label={`${g} grup`} /> : null}
        <div key={num ? `n${up}` : String(t.tm)} className={`sc-ckt${num ? "" : " tx"}`}>
          {num ? <i aria-hidden="true">{up ? "+" : "−"}</i> : null}
          <b key={tick ? t.tm : "b"} className={tick ? "tk" : ""}>{t.tm}</b>
          {t.un ? <small>{t.un}</small> : null}
          {go ? <span className="sc-go" aria-hidden="true" /> : null}
        </div>
      </div>
      {seq ? (
        <div className="sc-lad" aria-hidden="true">
          {["cls", prep, prep, ""].map((f, i) => (
            <div key={i} className={i < st ? "done" : i === st ? "now" : ""}>
              {f ? <Flag kind={f} cls={t.who?.cls} grp={f === "cls" ? g : ""} down={i === 2} /> : <i className="sc-ladgo" />}
              <s style={i === st ? { width: `${Math.max(0, Math.min(1, lfill)) * 100}%` } : undefined} />
            </div>
          ))}
        </div>
      ) : tot > 0 ? (
        <div className="sc-ckb" aria-hidden="true">
          <u style={{ width: `${Math.min(100, (rem / tot) * 100)}%` }} />
        </div>
      ) : null}
      <ScXp on={fw != null}>
        <div className="sc-ckf">
          <span>Finiş penceresi</span>
          <b>{fwL != null ? `${Math.floor(fwL / 60)}:${String(fwL % 60).padStart(2, "0")}` : ""}</b>
          <i aria-hidden="true">
            <u style={{ width: `${Math.min(100, ((fwL || 0) / (FIN_WIN * 60)) * 100)}%` }} />
          </i>
        </div>
      </ScXp>
      <ScXp on={!!t.fl && !seq}>
        {flL ? (
          <div className="sc-fl">
            <Flag kind={flL.kind} down={flL.down} />
            <b>{flL.t}</b>
          </div>
        ) : null}
      </ScXp>
      <ScXp on={!!t.orange && !seq}>
        <div className="sc-fl">
          <i className="sc-of" aria-hidden="true" />
          <b>Turuncu bayrak</b>
        </div>
      </ScXp>
      <ScXp on={ea.length > 0}>
        {eaL ? (
          <div className="sc-ocs">
            <b>{eaL[0].c}</b>
            <span>{eaL.map((x) => `TUR ${x.sail}`).join(" · ")}</span>
          </div>
        ) : null}
      </ScXp>
      <ScXp on={!!sig}>{sigL ? <ScSig data={data} today={today} s={sig || signalOf(sigL)} /> : null}</ScXp>
      <ScXp on={red && !!t.flag}>
        {redL ? (
          <div className="sc-fl">
            <Flag kind={redL.f} />
            <b>{redL.n}</b>
          </div>
        ) : null}
      </ScXp>
      <ScXp on={wOn}>{wl ? <ScWindLine data={data} now={now} /> : null}</ScXp>
      {drop}
    </div>
  );
}

// col: kart sağ üst sütunda, Canlı'nın altında (start dizisi ve yarış)
export function Sc02({ t, data, sel, mode, now, today, col = false }) {
  const ea = mode === "race" && sel && now - Date.parse(sel.at) < 15 * 60e3 ? earlyOf(data, sel.id) : [];
  if (!t) {
    return (
      <div className="sc-c2">
        <ScSig data={data} today={today} />
        <ScWindLine data={data} now={now} />
      </div>
    );
  }
  const n = /^(\d+)\./.exec(t.who?.name || "")?.[1];
  return (
    <>
      <div className={`sc-c2${col ? " col" : ""}`}>
        <ScWho who={t.who} tag={n ? `Yarış ${n}` : t.who?.name || ""} />
        <ScTime t={t} />
        {t.fl ? (
          <div className="sc-fl">
            <Flag kind={t.fl.kind} down={t.fl.down} />
            <b>{t.fl.t}</b>
            <em>{t.fl.s}</em>
          </div>
        ) : null}
        {ea.length ? (
          <div className="sc-ocs">
            <b>{ea[0].c}</b>
            <span>{ea.map((x) => `TUR ${x.sail}`).join(" · ")}</span>
          </div>
        ) : null}
        <ScSig data={data} today={today} />
        <ScWindLine data={data} now={now} />
      </div>
    </>
  );
}

const SC_VIEW_S = 15;

// izleyicinin Sıralama sekmesinde Oto açıksa sekme değişimi (sn)
function sc03Slides(data, sel, mode) {
  const rr = mode === "between" && sel?.fin ? raceRows(data, sel) : null;
  const out = rr?.rows.length ? [{ rr }] : [];
  for (const b of scBoards(data)) {
    out.push({ b, pg: 0, n: 1 });
    // kategori sayfası: kızlar (Junior, Bambino) kendi içinde ilk 10
    for (const cat of b.catList) out.push({ b, pg: 0, n: 1, cat });
  }
  return out;
}

export const sc03Len = (data, sel, mode) => Math.max(15, sc03Slides(data, sel, mode).length * SC_PAGE_S);

export function Sc03({ data, sel, mode, now, onFull, ctl = null }) {
  const [t0] = useState(now);
  const all = sc03Slides(data, sel, mode);
  // izleyici açtıysa (telefon › Sıralama): yarış sonucu sayfası yok, sekmeler (Genel, Kızlar…) elle ya da Oto ile; liste tam, kaydırılır
  const slides = ctl ? all.filter((x) => !x.rr) : all;
  if (!slides.length) return null;
  const k = ctl && !ctl.auto ? Math.min(ctl.tab, slides.length - 1) : Math.floor(Math.max(0, now - t0) / 1000 / (ctl ? SC_VIEW_S : SC_PAGE_S));
  const cur = slides[k % slides.length];
  if (cur.rr) {
    const rr = cur.rr;
    return (
      <button type="button" className="sc-board" onClick={onFull ? () => onFull("race") : undefined}>
        <header>
          <b>{rr.head === "Resmî sonuç" ? "Sonuç" : "Yarış sonucu"}</b>
          <div>
            <strong>{gWhat({ name: raceName(sel), grp: data.rounds?.[sel.id]?.grp || sel.grp })}</strong>
            <span>{rr.head === "Resmî sonuç" ? "Resmî" : "Geçici"}</span>
          </div>
        </header>
        <table>
          <tbody>
            {rr.rows.slice(0, SC_PAGE).map((r, i) => (
              <tr key={`${r.sail}${i}`} className={`p${r.p}`}>
                <td className="r">{r.p}</td>
                <td className="sn">{r.sail}</td>
                <td className="n">{r.name}</td>
                <td className="t">{r.gap && r.gap !== "Lider" ? r.gap : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </button>
    );
  }
  const { b, cat } = cur;
  const inCat = cat ? onlyCat(b.all, cat) : null;
  const lim = ctl ? Infinity : SC_GEN;
  const rows = cat ? inCat.slice(0, lim).map((r) => ({ ...r, p: r.place })) : b.all.slice(0, lim);
  const to = rows.length;
  const catName = (c) => (c === "Kız" ? "Kızlar" : c);
  // kız (ve Junior, Bambino) sporcunun kendi kategorisindeki derecesi (Seyhun 2026-11-04 "kızsa kızlar arasındaki derecesini de genel sıralamada
  // gösterelim; herkes Junior ise göstermiyoruz"): "K3"; hepsinde olan kategori catList'te yok
  const cm = catMarks(b);
  const marks = (r) => (cm.get(String(r.sail)) || []).filter((m) => !cat || m[0] !== cat[0]);
  const Box = ctl ? "div" : "button";
  const many = new Set(slides.map((x) => x.b.cls)).size > 1;
  const tabName = (x) => [many ? x.b.cls : "", x.cat ? catName(x.cat) : many ? "" : "Genel"].filter(Boolean).join(" · ");
  const pick = (i) => {
    ctl.setAuto(false);
    ctl.setTab(i);
  };
  return (
    <Box {...(ctl ? {} : { type: "button", onClick: onFull ? () => onFull("all") : undefined })} className={`sc-board wide${ctl ? " ctl" : ""}`}>
      <header>
        <b>Genel sıralama</b>
        <div>
          <strong>{[b.cls || "Genel", cat ? catName(cat) : ""].filter(Boolean).join(" · ")}</strong>
          <span>{b.tag}</span>
        </div>
      </header>
      {ctl ? (
        <div className="sc-tabs">
          {slides.map((x, i) => (
            <button key={`${x.b.cls}${x.cat || ""}`} type="button" className={i === k % slides.length ? "on" : ""} aria-pressed={i === k % slides.length} onClick={() => pick(i)}>
              {tabName(x)}
            </button>
          ))}
          {/* Oto düğmesi kalktı (Seyhun 2026-11-05 "ona gerek yok"): sekmeler yalnız elle */}
        </div>
      ) : null}
      <div className={ctl ? "sc-scr" : undefined} key={ctl ? `${b.cls}${cat || ""}` : undefined} onTouchStart={ctl?.auto ? () => ctl.setAuto(false) : undefined} onWheel={ctl?.auto ? () => ctl.setAuto(false) : undefined}>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Yelken</th>
            <th>Sporcu</th>
            <th className="cl">Kulüp</th>
            {b.races.map((x) => (
              <th key={x} className="y">{`Y${x}`}</th>
            ))}
            <th className="t">Net</th>
          </tr>
        </thead>
        <tbody key={`${b.cls}${cat || ""}`}>
          {rows.map((r, i) => (
            <tr key={`${r.sail}${i}`} className={`p${r.p}`}>
              <td className="r">{r.p}</td>
              <td className="sn">{r.sail}</td>
              <td className="n">
                {r.name || ""}
                {marks(r).map((m) => (
                  <em key={m} className={`sc-cat${m[0] === "K" ? " k" : ""}`}>
                    {m}
                  </em>
                ))}
                <small className={`sc-cl2${clubName(r.club) ? "" : " no"}`}>{clubName(r.club) || "Kulüpsüz"}</small>
              </td>
              <td className={`cl${clubName(r.club) ? "" : " no"}`}>
                <span>{clubName(r.club) || "Kulüpsüz"}</span>
              </td>
              {b.races.map((x, j) => (
                <td key={x} className={`y${/^\(.*\)$/.test(r.sc[j] || "") ? " x" : ""}`}>
                  {String(r.sc[j] || "").replace(/^\((.*)\)$/, "$1")}
                </td>
              ))}
              <td className="t">{r.t ?? ""}</td>
            </tr>
          ))}
          {Array.from({ length: !ctl && b.all.length > SC_GEN ? SC_GEN - rows.length : 0 }, (_, i) => (
            <tr key={`e${i}`} className="e" aria-hidden="true">
              <td colSpan={b.races.length + 5}>&nbsp;</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <footer>
        <span>{cat ? `${catName(cat)} · ${inCat.length} sporcu` : !ctl && b.total > to ? `İlk ${to} · ${b.total} tekne` : `${b.total} tekne`}</span>
        <span>{!ctl && scBoards(data).length > 1 ? scBoards(data).map((x) => x.cls).filter(Boolean).join(" · ") : ""}</span>
      </footer>
    </Box>
  );
}

// 04: tekrar videosu; sol üstte yarış ve ekrandaki yazı
const scRecNo = (m, starts) => (m.phase ? momentRace(m, starts) : [...(starts || [])].filter((x) => !x.void && x.at <= m.at).at(-1)?.n || 0);

export function Sc04({ data }) {
  const scr = data.screen || {};
  const starts = data.starts || [];
  const rec = (data.media || []).find((m) => m.id === scr.mid) || null;
  const no = rec ? scRecNo(rec, starts) : 0;
  const st = no ? starts.find((x) => x.n === no && !x.void) || null : null;
  const en = st ? data.rounds?.[st.id] : null;
  const title = rec ? recTitle(rec, rec.phase ? momentRaceName(rec, starts) : no ? `${no}. yarış` : "") : "";
  return (
    <div className="sc-c2">
      <ScWho who={st ? { grp: en?.grp || st.grp || "", cls: en?.cls || "" } : null} tag={no ? `Yarış ${no}` : ""} />
      <div className="sc-x">
        <b>{title || "Tekrar"}</b>
        {rec?.at ? <span>{hmOf(rec.at)}</span> : null}
      </div>
      {scr.caption ? <div className="sc-note">{scr.caption}</div> : null}
    </div>
  );
}

// 05: parkur; sol üstte kartın adı büyük şeritte, ortada çizim, sağda rota · eksen · hat
export function Sc05({ data, sel, mode, now }) {
  const racing = mode === "race";
  const route = sceneRoute(data, racing ? sel : null, true, racing ? "race" : "wait");
  // çizimde eksen / avantaj / rüzgâr yazısı yok, yanındaki kutularda bir kez (Seyhun 2026-11-06 "çok fazla tekrar")
  const svg = courseSvg(data, route, { W: 900, H: 760, bare: true });
  if (!svg) return null;
  const crs = cleanCourse(data.course || {});
  const card = selCard(crs);
  const ty = CARD_TYPES[card?.type] || "";
  let bias = null;
  try {
    bias = lineBias(crs);
  } catch {
    bias = null;
  }
  const ax = axisInfo(data);
  const c = curWind(data, null, true, now);
  // TV düzeni (Seyhun 2026-11-04 "her zaman arkada video varmış gibi"): parkur tam ekran lacivert değil, solda tek cam panel; video görünür
  return (
    <div className="sc-cpn">
      <div className="sc-cbn">
        <b>{[ty.split(" ")[0], card?.id ? `Kart ${card.id}` : ""].filter(Boolean).join(" · ") || "Parkur"}</b>
        <span>{[data.race?.place, data.rounds?.[sel?.id]?.cls].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="sc-crs" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="sc-ci">
        {route.length ? (
          <section>
            <small>Rota</small>
            <div className="sc-rt">
              <span className="s">Start</span>
              {route.map((m, i) => (
                <span key={`${m}${i}`}>{m === "F" ? "Finiş" : markLabel(m)}</span>
              ))}
            </div>
          </section>
        ) : null}
        <section>
          <small>Eksen</small>
          <b>{[axisText(data), ax?.sh != null ? shiftText(ax.sh) : ""].filter(Boolean).join(" · ")}</b>
        </section>
        {bias?.end ? (
          <section>
            <small>Hat</small>
            <b>{`${bias.end === "pin" ? "Pin" : "Komite"} tarafı ${Math.round(bias.deg)}° avantajlı`}</b>
          </section>
        ) : null}
        {c ? (
          <section>
            <small>Rüzgâr</small>
            <b>{[`${c.kn} kn`, dirText(c), gustText(c)].filter(Boolean).join(" · ")}</b>
          </section>
        ) : null}
      </div>
    </div>
  );
}

// Parkur seçimi (Seyhun 2026-11-06 "parkur seçimini canlı yayın sayfasında yapabilmeliyim; seçtiğimde kalsın; ilk baş en basit parkuru seçtim,
// bitti; çoklu parkurda sınıfa özel kalıcı"): üstte seçili parkur + Değiştir; açınca parkur şekilleri ve rota; "Sınıflara göre" ile sınıf
// çipleri, sınıfa dokununca o sınıfın parkuru seçilir (raceLive.cards: kartlar, sel, by "Sınıf|"). Yarış boyu kalır, Başlat o kartı yarışa yazar.
const crsClasses = (data) => {
  const out = [];
  const add = (c) => c && !out.includes(c) && out.push(c);
  (data.plan?.order || []).forEach((o) => add(o.cls));
  Object.values(data.rounds || {}).forEach((r) => add(r?.cls));
  Object.keys(cleanCourse(data.course || {}).by || {}).forEach((k) => add(k.split("|")[0]));
  return out.slice(0, 8);
};

// parkur şeklinin küçük çizimi (rüzgârsız, yazısız)
const crsMini = (data, type, route) => courseSvg({ ...data, course: { ...(data.course || {}), cards: [{ id: "A", type, route }], sel: "A", by: {} } }, route, { W: 360, H: 300, bare: true, sail: false, pre: `mn${type}` });

export function ScCrsPick({ data, view, onView, onCards, onClose }) {
  const crs = cleanCourse(data.course || {});
  const [more, setMore] = useState(false);
  const cls = crsClasses(data);
  const own = (c) => !!crs.by[cardKey(c, "")];
  const card = view ? cardFor(crs, view, "") : selCard(crs);
  const [rt, setRt] = useState(null); // yazılan rota (null: kartınki)
  const split = cls.some(own);
  const put = (next) => onCards?.(cleanCards({ ...crs, ...next }));
  // bu kartı başka bir sınıf ya da Herkes de kullanıyor mu (kullanıyorsa sınıfa yeni kart açılır)
  const shared = (id) => (view ? crs.sel === id || cls.some((c) => c !== view && cardFor(crs, c, "").id === id) : false);
  const forClass = (type, route) => {
    const same = crs.cards.find((k) => k.type === type && routeText(k.route) === routeText(route));
    if (same) return put({ by: { ...crs.by, [cardKey(view, "")]: same.id } });
    const id = CARD_IDS.find((x) => !crs.cards.some((k) => k.id === x));
    if (!id) return;
    put({ cards: [...crs.cards, { id, type, route }], by: { ...crs.by, [cardKey(view, "")]: id } });
  };
  const setType = (t) => {
    // seçince alan kapanır (sınıflara göre bakılırken açık kalır, sıradaki sınıf seçilebilsin)
    if (!view) onClose?.();
    if (t === card.type) return;
    if (view && shared(card.id)) return forClass(t, card.route);
    put({ cards: crs.cards.map((k) => (k.id === card.id ? { ...k, type: t } : k)) });
  };
  const saveRt = () => {
    const r = cleanRoute(String(rt ?? "").replace(/fini[sş]/gi, "F").split(/[\s·›,>-]+/));
    setRt(null);
    if (r.length < 2 || routeText(r) === routeText(card.route)) return;
    if (r.at(-1) !== "F") r.push("F");
    if (view && shared(card.id)) return forClass(card.type, r);
    put({ cards: crs.cards.map((k) => (k.id === card.id ? { ...k, route: r } : k)) });
  };
  const toAll = () => put({ by: Object.fromEntries(Object.entries(crs.by).filter(([k]) => k.split("|")[0] !== view)) });
  return (
    <div className="sc-pk">
      {split || more ? (
        <div className="sc-pkc" role="tablist">
          {["", ...cls].map((c) => (
            <button key={c || "all"} type="button" role="tab" aria-selected={view === c} onClick={() => (setRt(null), onView(c))}>
              {c || (split ? "Diğerleri" : "Herkes")}
            </button>
          ))}
        </div>
      ) : null}
      <div className="sc-pkt">
        {Object.entries(CARD_TYPES).map(([t, n]) => (
          <button key={t} type="button" aria-pressed={card.type === t} onClick={() => setType(t)}>
            <i dangerouslySetInnerHTML={{ __html: crsMini(data, t, card.route) }} />
            <b>{n}</b>
          </button>
        ))}
      </div>
      <label className="sc-pkr">
        <small>Rota</small>
        <input value={rt ?? card.route.map((x) => (x === "F" ? "Finiş" : x)).join(" ")} inputMode="text" enterKeyHint="done" onChange={(e) => setRt(e.target.value)} onBlur={saveRt} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      </label>
      {view && own(view) ? (
        <button type="button" className="sc-pkx" onClick={toAll}>
          {`${view} herkesle aynı olsun`}
        </button>
      ) : cls.length && !more && !split ? (
        <button type="button" className="sc-pkx" onClick={() => setMore(true)}>
          Sınıflara göre
        </button>
      ) : null}
    </div>
  );
}

// Telefon/tablet Parkur (Seyhun 2026-11-05 "rüzgâr gibi yukarıdan açılsın; rota, eksen daha iyi gösterilsin"): kartın altında çizim, altında
// rota adımları (Start › 1 › 2 › Finiş) ve iki kutu: eksen (derece + rüzgârın farkı), hat avantajı. Rüzgâr kartta zaten yazıyor, tekrar yok.
// Büyük parkur çizimi: sahnenin en-boyu panelin en-boyuna göre (dikey telefonda uzun, yatay iPad'de geniş), parkur alanı doldurur
function ScCourseBig({ data, route }) {
  const ref = useRef(null);
  const [ar, setAr] = useState(0.85);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      if (w > 0 && h > 0) setAr(Math.round(Math.min(1.7, Math.max(0.5, h / w)) * 20) / 20);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const svg = courseSvg(data, route, { W: 900, H: Math.round(900 * ar), bare: true });
  return (
    <div className="sc-ckx crs bare">
      <div ref={ref} className="sc-cxd" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}

export function ScCourseDrop({ data: data0, sel, mode, bare = false, view = null }) {
  const racing = mode === "race";
  // sınıfın parkuru seçiliyse (ScCrsPick) o kartın şekli ve rotası
  const vk = view ? cardFor(cleanCourse(data0.course || {}), view, "") : null;
  const data = vk ? { ...data0, course: { ...data0.course, sel: vk.id } } : data0;
  const route = vk ? vk.route : view === "" ? selCard(cleanCourse(data.course || {})).route : sceneRoute(data, racing ? sel : null, true, racing ? "race" : "wait");
  const svg = courseSvg(data, route, { W: 900, H: 760, bare });
  if (!svg) return null;
  // Parkur ve rüzgâr paneli (Seyhun 2026-11-06 "çok fazla tekrar; bir kere parkur büyük"): sayılar üstteki rüzgâr kartında, burada yalnız çizim
  if (bare) return <ScCourseBig data={data} route={route} />;
  const crs = cleanCourse(data.course || {});
  const card = selCard(crs);
  const ty = CARD_TYPES[card?.type] || "";
  let bias = null;
  try {
    bias = lineBias(crs);
  } catch {
    bias = null;
  }
  // eksen başlıkta (Seyhun 2026-11-05 "ekseni yukarıda başlık; elle girildiyse belirt"): kartta girilen eksen "Elle", yoksa rüzgârdan tahmin
  const ax = axisInfo(data);
  const g = ax ? null : guessAxis(data);
  const deg = ax ? ax.deg : g != null ? Math.round(g) : null;
  const sub = [ax?.sh != null ? shiftText(ax.sh) : "", [ty.split(" ")[0], card?.id ? `Kart ${card.id}` : ""].filter(Boolean).join(" · ")].filter(Boolean).join(" · ");
  return (
    <div className="sc-ckx crs">
      <div className="sc-cxh">
        {deg != null ? (
          <div>
            <small>Eksen</small>
            <b>{`${deg}° ${dirShort(deg)}`}</b>
            <i className={ax ? "m" : ""}>{ax ? "Elle girildi" : "Tahmin"}</i>
          </div>
        ) : (
          <div />
        )}
        {bias?.end ? <em>{`${bias.end === "pin" ? "Pin" : "Komite"} +${Math.round(bias.deg)}°`}</em> : null}
      </div>
      {sub ? <div className="sc-cxu">{sub}</div> : null}
      <div className="sc-cxd" dangerouslySetInnerHTML={{ __html: svg }} />
      {route.length ? <div className="sc-cxr">{["Start", ...route.map((m) => (m === "F" ? "Finiş" : markLabel(m)))].join("  ›  ")}</div> : null}
    </div>
  );
}

// 06: sıradaki yarış; büyük numara, sınıf · grup, tahmini start, kalan, beklenen rüzgâr; sağda sonraki startlar
export function Sc06({ data, prog, now, today }) {
  const up = prog.filter((x) => x.state !== "done" && x.state !== "now");
  const nx = up[0] || null;
  const plan = data.plan;
  if (!nx) {
    const t = nextText(plan, today);
    return (
      <div className="sc-nx">
        <div className="sc-k">Sıradaki yarış günü</div>
        <h1>{t.big}</h1>
        {t.sub ? <div className="sc-sub">{t.sub}</div> : null}
      </div>
    );
  }
  const atMs = nx.at && plan.at ? Date.parse(plan.at) : null;
  const left = atMs && atMs > now ? Math.round((atMs - now) / 60e3) : null;
  const w = nx.at ? expWind(data.forecast, plan.at) : null;
  const n = /^(\d+)\./.exec(nx.name || "")?.[1];
  return (
    <>
      <div className="sc-nx">
        <div className="sc-k">Sıradaki yarış</div>
        <h1>{n ? `Yarış ${n}` : nx.name}</h1>
        <ScWho who={{ grp: nx.grp, cls: nx.cls }} />
        {nx.at || w ? (
          <div className="sc-nw">
            {nx.at ? (
              <div>
                <small>Tahmini start</small>
                <b>{nx.at}</b>
              </div>
            ) : null}
            {left != null ? (
              <div>
                <small>Kalan</small>
                <b>{left >= 60 ? `${Math.floor(left / 60)} sa ${left % 60} dk` : `${left} dk`}</b>
              </div>
            ) : null}
            {w?.kn != null ? (
              <div>
                <small>Beklenen rüzgâr</small>
                <b>{expKn(w)}</b>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {up.length > 1 ? (
        <div className="sc-later">
          <div className="sc-src">Sonra</div>
          <ul>
            {up.slice(1, 4).map((x) => (
              <li key={x.key}>
                {x.at ? <b>{x.at}</b> : null}
                <i style={{ background: groupColor(x.grp) || "rgba(255,255,255,.45)" }} />
                <span>{gWhat(x) || x.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

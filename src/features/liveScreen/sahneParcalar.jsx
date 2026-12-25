"use client";

import { raceName, apPlace, raceTime, daysUntil, orangeUp, apSigId, dirShort } from "@/lib/raceLive";
import { voidLast, nextText, voidShort, voidFlag, gWhat, dayText, holdState, raceRows, Flag, inkOn, progRows, curWind, wdText, gArrow, dirText, gustText } from "./liveYardim";
import { prepName, nowPos, markName, windAhead, clubName, shortName, shortClub } from "@/lib/raceRounds";
import { groupColor, groupMap, groupsOn, onlyCat } from "@/lib/roundScore";
import { VeloraGlyph } from "@/components/ui/AppLogo";
import { signalOf, flagSvg, sigOnCard } from "@/lib/raceSignals";
import { GDot, scAth, scBoards } from "./sonuclar";
import { useMemo, Fragment, useState, useRef, useEffect, useLayoutEffect } from "react";

export const gWho = (x) => (x ? { name: x.name || "", grp: x.grp || "", cls: x.cls || "" } : null);

// ---- Yayın sahneleri (Seyhun 2026-11-04 "yap", örnek artifact MWmT63Sb1mmtJ4s6izg82N): 01 Yarış öncesi (ortada tek kart: Süre · Program ·
// Rüzgâr sırayla), 02 Yarışta (görüntü önde, sol üstte tek kart; start'a dakikalar · geri sayım · start sonrası · dönüş), 03 Genel sıralama,
// 04 Tekrar, 05 Parkur, 06 Sıradaki yarış. Hepsinde sağ üstte Canlı + saat, sağ altta yarışın adı ve Velora. Sahne kendiliğinden seçilir
// (lib/raceRounds sceneOf); Yayın'dan elle seçilen (courseShow.scene) üstüne yazar.
export const SC_TAB = 10;

// sn, 01'deki kartın her bölümü
const SC_ROUND_MS = 60e3;

// şamandıra dönüşünden sonra ilk 3 bu kadar görünür
// Süre kartının içeriği (eski Grafik "top" mantığı): kicker, büyük süre, kim, start saati, alt satır, bayrak
export function scTime({ data, sel, entry, cs, prog, today, now, mode, seqMode, fsLast }) {
  const plan = data.plan;
  const r = data.race || {};
  const first = prog.find((x) => x.state === "next") || null;
  const e = entry?.cls || entry?.grp ? { ...entry, name: sel ? raceName(sel) : first?.name } : plan.order?.[0] ? { ...plan.order[0], name: first?.name || "" } : first;
  const vd = mode === "wait" || mode === "between" ? voidLast(data, today, now) : null;
  if (mode === "summary") {
    const t = nextText(plan, today);
    return { k: "Gün bitti", tm: t.big, sub: t.sub, tx: true };
  }
  if (mode === "seq" && seqMode === "fs") return { k: "Genel geri çağırma", tone: "r", flag: "FS", tm: "Yeniden start", tx: true, who: fsLast ? gWho({ name: raceName(fsLast), grp: fsLast.grp || data.rounds?.[fsLast.id]?.grp || "", cls: data.rounds?.[fsLast.id]?.cls || "" }) : null, sub: "Uyarı işareti bekleniyor" };
  if (mode === "seq" || (mode === "ap" && plan.ap?.seq != null)) {
    if (seqMode === "ap" || mode === "ap") return { k: "Tehir · dizi durdu", tone: "r", flag: "AP", tm: plan.ap?.why || "Start ertelendi", tx: true, who: gWho(e) };
    const hm = /Start (\d\d:\d\d)/.exec(cs.right || "")?.[1] || "";
    const prep = e?.prep || "";
    // yalnız o an çekili bayrak (Seyhun 2026-11-04 örnek 02 geri sayım): 4 dk'dan sonra kural bayrağı çekili, son dakikada indi
    const flag = prep && cs.rem != null && cs.rem <= 240 && cs.rem > 60 ? { kind: prep, t: `${prepName(prep)} çekili`, s: "1 dk kala iner" } : prep && cs.rem != null && cs.rem <= 60 && cs.rem > 0 ? { kind: prep, down: true, t: `${prepName(prep)} indi`, s: "Son dakika" } : null;
    return { k: cs.rem != null && cs.rem <= 60 ? "Son dakika" : "Start'a", tone: cs.rem != null && cs.rem <= 60 ? "o" : "", tm: cs.rem === 0 ? "Start" : cs.value, at: hm, who: gWho(e), fl: flag, pr: prep };
  }
  if (mode === "ap") {
    const apDown = plan.status !== "ap";
    const counting = !apDown && cs.label === "Tehir inişine";
    return { k: apDown ? "Tehir indi" : "Tehir", tone: "r", flag: "AP", tm: apDown ? "Start yakında" : counting ? cs.value : plan.ap?.why || "Belirsiz", tx: !counting, who: null, sub: apDown ? "Uyarı işareti bekleniyor" : [counting ? plan.ap?.why : "", apPlace(plan)].filter(Boolean).join(" · ") };
  }
  if (mode === "race") return { k: cs.label || "Geçen süre", tm: cs.value, who: gWho({ name: sel ? raceName(sel) : "", grp: entry?.grp || sel?.grp || "", cls: entry?.cls || sel?.cls || "" }) };
  if (mode === "none") {
    const t = nextText(plan, today);
    return { k: "Bugün yarış yok", tm: t.big, sub: t.sub, tx: true };
  }
  if (vd) {
    const g = vd.grp || data.rounds?.[vd.id]?.grp || "";
    return { k: voidShort(vd.void), tone: "r", flag: voidFlag(vd.void), tm: cs.rem ? cs.value : "Yeniden start", tx: !cs.rem, who: gWho({ name: raceName(vd), grp: g, cls: data.rounds?.[vd.id]?.cls || vd.cls || "" }), sub: cs.rem ? "" : "Uyarı işareti bekleniyor" };
  }
  if (mode === "between" && sel?.fin) return { k: "Bitti", tm: raceTime(sel) || "—", who: gWho({ name: raceName(sel), grp: entry?.grp || sel.grp, cls: entry?.cls || "" }), sub: first ? `Sıradaki · ${gWhat(first)}${first.at ? ` · ${first.at}` : ""}` : "" };
  // bir günden uzaksa saat:dakika değil gün (Seyhun 2026-11-04 "yarışa 14 gün var")
  const far = !cs.rem || cs.rem >= 86400;
  const left0 = far && r.startDate > today ? daysUntil(r.startDate, today) : far && cs.rem ? Math.ceil(cs.rem / 86400) : 0;
  if (left0) return { k: "Yarışa", tm: String(left0), un: "gün", sub: [r.endDate && r.endDate !== r.startDate ? `${dayText(r.startDate)} – ${dayText(r.endDate)}` : dayText(r.startDate), r.place].filter(Boolean).join(" · ") };
  const orange = orangeUp(plan, today);
  const { kick } = holdState(data, today, cs, now);
  return { k: orange ? "Turuncu bayrak · start hattı kuruldu" : kick, tone: orange ? "o" : "", orange, tm: cs.rem ? cs.value : first?.at ? "Start bekleniyor" : "Program bekleniyor", tx: !cs.rem, at: first?.at || "", who: gWho(first) };
}

// son şamandıra dönüşü (ms) ve o şamandıradaki ilk 3
function scRound(data, sel) {
  const en = sel ? data.rounds?.[sel.id] : null;
  if (!en) return null;
  const pos = nowPos(en);
  if (pos < 0) return null;
  const t = Math.max(0, ...((en.legs?.[pos]?.t || []).map(Number).filter(Number.isFinite)));
  const rr = raceRows(data, sel);
  return rr.rows.length ? { t, head: rr.head, tag: rr.tag, n: rr.rows.length, rows: rr.rows.slice(0, SC_FLEET) } : null;
}

// Sağ üst sütun (Seyhun 2026-11-04 "canlı yazısı sağ üstte, yanındaki saat kalksın; altında hangi yarış, geri sayım, bayrak, rüzgâr; sol üstte
// olmasın"): Canlı / Tekrar, start dizisinde ve yarışta altında yarışın kartı (Sc02 col), en altta grubun sporcuları / şamandıra dönüşü
// Diğer gruplar (Seyhun 2026-11-04 aynı anda üç grup: "seçili grup büyük, diğerleri küçük satır"): ekrandaki yarışın dışında bugün
// yarışta ya da start geri sayımında olan her grup bir satır: renk, grup · yarış, son dönülen şamandıra, süre (yarışta ileri, geri sayımda kalan)
const mmssOf = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

function otherGroups(data, sel, today, now) {
  const tm = data.timer;
  return (data.starts || [])
    .filter((x) => x.id !== sel?.id && x.day === today && !x.void && !x.fin)
    .map((x) => {
      const e = data.rounds?.[x.id] || {};
      const grp = x.grp || e.grp || "";
      const at = Date.parse(x.at);
      const paused = tm?.rid === x.id && tm.left != null;
      const seq = paused || at > now;
      const last = (e.route || []).reduce((a, _, k) => ((e.legs?.[k] || []).length ? k : a), -1);
      const where = !seq && last >= 0 ? markName(e.route[last]) : "";
      const time = paused ? mmssOf(Math.max(0, Math.round(tm.left))) : seq ? `−${mmssOf(Math.max(0, Math.ceil((at - now) / 1000)))}` : mmssOf(Math.max(0, Math.floor((now - at) / 1000)));
      return { id: x.id, grp, name: raceName(x), what: seq ? (paused ? "Start · durdu" : "Start") : where || "Yarışta", time, at };
    })
    .filter((x) => x.grp)
    .sort((a, b) => a.at - b.at)
    .concat(
      // tek gruba tehir (Seyhun 2026-11-04): tehirdeki grup da küçük satır, "Tehir · sebep", sağda AP
      [...new Map((data.plan?.order || []).filter((o) => o.ap && o.grp && o.grp !== (sel?.grp || data.rounds?.[sel?.id]?.grp)).map((o) => [o.grp, o])).values()].map((o) => ({ id: `ap-${o.grp}`, grp: o.grp, name: "Tehir", what: [o.ap.why, o.ap.land ? "Karada" : ""].filter(Boolean).join(" · ") || "Tehir", time: o.ap.land ? "AP/H" : "AP", at: Infinity }))
    )
    .slice(0, 4);
}

export function ScOthers({ data, sel, today, now }) {
  const rows = otherGroups(data, sel, today, now);
  if (!rows.length) return null;
  return (
    <div className="sc-og">
      {rows.map((x) => (
        <div key={x.id}>
          <i style={{ background: groupColor(x.grp) || "rgba(255,255,255,.45)" }} aria-hidden="true" />
          <span>
            <b>{`${x.grp} · ${x.name}`}</b>
            <em>{x.what}</em>
          </span>
          <u>{x.time}</u>
        </div>
      ))}
    </div>
  );
}

// Sol alt sütun (Seyhun 2026-11-04 "sol alt köşeye; altta süre alanı, üstünde sıralama"): Canlı sağ üstte tek başına; sütunda en altta yarışın
// kartı, üstünde diğer gruplar ve grubun sporcuları / dönüş (sahne.css .sc-rcol column-reverse)
// Canlı rozetinin yanında görüntünün grubu (grp): drone ya da kamera bir gruba bağlıysa "Mavi grup"
export function ScTop({ rep, on, grp = "", auto = false, card = null, logo = null, children }) {
  return (
    <>
      {/* sağ üst: Canlı (+ görüntünün grubu) ve hemen altında süre kartı (Seyhun 2026-11-04 "süre hepsi için geçerli, canlının altına") */}
      <div className="sc-tcol">
      {(on && (rep || auto || grp)) || logo ? (
        <div className="sc-tr">
          {/* uygulama içinde logo sağ üstte, Canlı altında; logoya dokununca geri (Seyhun 2026-11-06 "alttaki logoyu canlı kısmına al") */}
          {logo ? (
            <button type="button" className="sc-tlogo" aria-label="Geri" onClick={logo.back || undefined} disabled={!logo.back}>
              {/* kendi ekranımda canlı işareti yok (Seyhun 2026-11-06 "benim canlı yayın sekmemde yapmayalım") */}
              <VeloraGlyph size={40} />
              <small>Arvoyo</small>
            </button>
          ) : null}
          {/* herkese açık ekranda "Canlı" yazısı yok: canlıyken alttaki Velora logosunun dairesi kırmızılaşıp beyazlaşır (sc-vl.live) */}
          {on && rep && !logo ? <span className="sc-live rep">Tekrar</span> : null}
          {on && !rep && auto && !grp ? <span className="sc-lgrp">Tekrar</span> : null}
          {on && !rep && grp ? (
            <span className="sc-lgrp">
              <i style={{ background: groupColor(grp) || "rgba(255,255,255,.6)" }} aria-hidden="true" />
              {`${grp} grup`}
            </span>
          ) : null}
        </div>
      ) : null}
      {card}
      </div>
      <div className="sc-rcol">{children}</div>
    </>
  );
}

// Tehir rozeti: sağ üstte Canlı + saatin altında; karada (dizi dışı) tehir bütün gruplar için, dizide çekildiyse o start
export function ScAp({ t, plan, seq }) {
  const down = plan.status !== "ap";
  const counting = !down && !t.tx && /\d/.test(String(t.tm || ""));
  const why = plan.ap?.why || "";
  // çekilen tehir işareti (AP, AP üzeri H, AP üzeri 6…): bayrak düğmesindekiyle aynı bayraklar
  const s = signalOf(apSigId(plan));
  const line = down ? ["Start yakında", "Uyarı işareti bekleniyor"] : [s.hours ? "" : why || "Belirsiz", apPlace(plan), seq && t.who ? gWhat(t.who) || t.who.name : "Tüm gruplar"];
  return (
    <div className="sc-ap">
      <span className="sc-sgf" aria-hidden="true">
        {(down ? ["AP"] : s.flags).map((f) => (
          <i key={f} dangerouslySetInnerHTML={{ __html: flagSvg(f) }} />
        ))}
      </span>
      <div>
        <b>
          {down ? "Tehir indi" : s.hours ? s.short : "Tehir"}
          {counting ? <em>{t.tm}</em> : null}
        </b>
        <span>{line.filter(Boolean).join(" · ")}</span>
      </div>
    </div>
  );
}

export function ScWho({ who, tag }) {
  if (!who && !tag) return null;
  return (
    <div className="sc-who">
      {tag ? <span className="sc-tag">{tag}</span> : null}
      {who?.grp || who?.cls ? (
        <span className="sc-g">
          {who.grp ? <i style={{ background: groupColor(who.grp) || "#fff" }} /> : null}
          {[who.cls, who.grp ? `${who.grp} grup` : ""].filter(Boolean).join(" · ")}
        </span>
      ) : null}
    </div>
  );
}

// kartta gösterilecek işaret (yoksa null)
export function cardSig(data, today) {
  const sig = data.plan?.sig;
  const s = sig ? signalOf(sig.id) : null;
  if (!s || !sigOnCard(s)) return null;
  // tehir işaretleri (AP/H, AP 6 saat) saatin altındaki tehir rozetinde; tehir inince hiç gösterilmez
  if (s.kind === "ap" && !s.end) return null;
  if (new Date(Date.parse(sig.at) + 3 * 3600e3).toISOString().slice(0, 10) !== today) return null;
  return s;
}

export function ScSig({ data, today, s: s0 = null }) {
  const s = s0 || cardSig(data, today);
  if (!s) return null;
  return (
    <div className="sc-fl">
      <span className="sc-sgf" aria-hidden="true">
        {s.flags.map((f) => (
          <i key={f} dangerouslySetInnerHTML={{ __html: flagSvg(f) }} />
        ))}
      </span>
      <b>{s.short}</b>
      <em>{s.info}</em>
    </div>
  );
}

export function ScTime({ t, big = false }) {
  const tx = t.tx || !/\d/.test(String(t.tm || ""));
  return (
    <div className={`sc-t${big ? " big" : ""}${t.tone ? ` ${t.tone}` : ""}`}>
      <div className="sc-k">
        {t.flag ? <Flag kind={t.flag} /> : t.orange ? <i className="sc-of" aria-hidden="true" /> : null}
        {[big && t.who?.name ? t.who.name : "", t.k].filter(Boolean).join(" · ")}
      </div>
      <div className={`sc-tm${tx ? " tx" : ""}`}>
        {t.tm}
        {t.un ? <small className="sc-un">{t.un}</small> : null}
      </div>
      {big && (t.who?.grp || t.who?.cls || t.at) ? (
        <div className="sc-tw">
          {t.who?.cls ? <span>{t.who.cls}</span> : null}
          {t.who?.grp ? <span className="sc-gp" style={{ background: groupColor(t.who.grp) || "#ffd23f", color: inkOn(groupColor(t.who.grp) || "#ffd23f") }}>{`${t.who.grp} grup`}</span> : null}
          {t.at ? <em>{`start ${t.at}`}</em> : null}
        </div>
      ) : null}
      {t.sub ? <div className="sc-sub">{t.sub}</div> : null}
    </div>
  );
}

export function ScProg({ prog }) {
  const { rows, foot } = progRows(prog);
  return (
    <div className="sc-pg">
      <div className="sc-src">Program · bugün</div>
      <ul>
        {rows.map((x) => (
          <li key={x.key} className={x.state}>
            <b>{x.at || ""}</b>
            <i style={{ background: groupColor(x.grp) || "rgba(255,255,255,.45)" }} />
            <span>{gWhat(x) || x.name}</span>
            {x.state === "next" ? <small>Sıradaki</small> : x.state === "now" ? <small>Yarışta</small> : x.state === "done" ? <small className="d">Bitti</small> : null}
          </li>
        ))}
      </ul>
      {foot ? <div className="sc-more">{foot}</div> : null}
    </div>
  );
}

// Ekranda Bizimkiler kartı (Seyhun 2026-11-09 örnek onaylandı): bizim sporcuların genel sırası ve bugünkü grubu; dokununca Sporcular açılır
export function ScOurs({ ath, onTap }) {
  const rows = ath.flatMap((b) => b.rows.filter((r) => r.our && r.p !== "")).slice(0, 5);
  if (!rows.length) return null;
  return (
    <button type="button" className="sc-ours" onClick={onTap}>
      <span className="h">Bizimkiler</span>
      {rows.map((r) => (
        <span key={r.sail} className="r">
          <b>{`${r.p}${/^\d+$/.test(String(r.p)) ? "." : ""}`}</b>
          {r.g ? <GDot g={r.g} /> : <i aria-hidden="true" />}
          <span>{r.name || r.sail}</span>
          <small>{r.t}</small>
        </span>
      ))}
    </button>
  );
}

// iPad yatay açılış (Seyhun 2026-11-13 "boşken arkada bulanık fotoğraf çok kötü; açtığımda ihtiyacım olan dolu dolu görünsün"):
// yayın kapalıyken ortada üç sütun. Yarıştan önce: kalan gün + yarış günlerinin beklenen rüzgârı | Sporcularımız | Katılım.
// Yarış günü: süre kartı + günün programı | Rüzgâr | Sporcularımız (bugünün grubu, sonuç gelince sırası). Yalnız iPad yatayda görünür (sahne.css)
const PANO_ROWS = 6;

export function ScPano({ data, t, prog, today, now, onAth = null }) {
  const r = data.race || {};
  const pre = !!r.startDate && r.startDate > today;
  const ath = useMemo(() => scAth(data, today), [data, today]);
  const ours = ath.flatMap((b) => b.rows.filter((x) => x.our).map((x) => ({ ...x, cls: b.cls })));
  const days = (data.ahead?.days || []).slice(0, PANO_ROWS);
  const pr = progRows(prog).rows;
  const c = curWind(data, null, true, now);
  const hrs = windAhead(data, now).slice(0, 5);
  const en = data.entries || [];
  const byCls = [...en.reduce((m, e) => m.set(e.cls || "", (m.get(e.cls || "") || 0) + 1), new Map())].filter(([k]) => k).sort((a, b) => b[1] - a[1]);
  const girls = en.filter((e) => /^(k|f)/i.test(e.sex || "")).length;
  const clubs = new Set(en.map((e) => clubName(e.club || "", 40)).filter(Boolean)).size;
  const kn = (w) => (w?.wind != null ? `${w.wind} kn` : "—");
  const clock = (
    <section className="sc-pn">
      <h3>{t.k}</h3>
      <div className={`sc-pnb${t.tx ? " tx" : ""}`}>
        {t.tm}
        {t.un ? <small>{t.un}</small> : null}
      </div>
      {t.sub || t.at ? <p className="sc-pns">{t.sub || `Start ${t.at}`}</p> : null}
      {pre && days.length ? (
        <ul className="sc-pnl end">
          {days.map((d) => (
            <li key={d.day}>
              <b>{`${dayText(d.day)} ${wdText(d.day)}`}</b>
              <small>{d.at || ""}</small>
              <span className="v">
                {d.dir != null ? gArrow(d.dir) : null}
                {kn(d)}
                {d.gust != null && d.gust > (d.wind ?? 0) ? <small>{`sağanak ${d.gust}`}</small> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : !pre && pr.length ? (
        <ul className="sc-pnl end">
          {pr.map((x) => (
            <li key={x.key} className={x.state}>
              <i className="dot" style={{ background: groupColor(x.grp) || "rgba(255,255,255,.45)" }} aria-hidden="true" />
              <b>{gWhat(x) || x.name}</b>
              <span className="v">{x.at || ""}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
  const wind = c || hrs.length ? (
    <section className="sc-pn">
      <h3>
        Rüzgâr
        {c?.by ? <small>{c.by}</small> : null}
      </h3>
      {c ? (
        <>
          <div className="sc-pnb">
            {c.kn}
            <small>kn</small>
          </div>
          <p className="sc-pns">
            {c.dir != null ? gArrow(c.dir) : null}
            {[dirText(c), gustText(c)].filter(Boolean).join(" · ")}
          </p>
        </>
      ) : null}
      {hrs.length ? (
        <ul className="sc-pnl end">
          {hrs.map((h) => (
            <li key={`${h.tm ? 1 : 0}${h.hh}`}>
              <b>{`${h.tm ? "Yarın " : ""}${h.hh}:00`}</b>
              <span className="v">
                {h.dir != null ? gArrow(h.dir) : null}
                {kn(h)}
                {h.dir != null ? <small>{dirShort(h.dir)}</small> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  ) : null;
  const ranked = ours.some((x) => x.p !== "");
  const oursCol = ours.length ? (
    <section className={`sc-pn${onAth ? " tap" : ""}`} onClick={onAth || undefined}>
      <h3>
        Sporcularımız
        <small>{ranked ? "Sıra" : ours.length}</small>
      </h3>
      <ul className="sc-pnl">
        {ours.map((x) => (
          <li key={`${x.cls}${x.sail}`}>
            <small className="no">{x.sail}</small>
            <b>{x.name || x.sail}</b>
            <span className="v">
              {x.g ? <i className="dot" style={{ background: groupColor(x.g) || "#ffd23f" }} aria-hidden="true" /> : null}
              {x.p !== "" ? `${x.p}${/^\d+$/.test(String(x.p)) ? "." : ""}` : pre || !x.g ? <small>{x.cls}</small> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ) : null;
  const join = byCls.length ? (
    <section className="sc-pn">
      <h3>
        Katılım
        <small>{en.length}</small>
      </h3>
      <ul className="sc-pnl">
        {byCls.map(([k, n]) => (
          <li key={k}>
            <b>{k}</b>
            <span className="v">{n}</span>
          </li>
        ))}
        {girls ? (
          <li>
            <b>Kızlar</b>
            <span className="v">{girls}</span>
          </li>
        ) : null}
        {clubs ? (
          <li>
            <b>Kulüp</b>
            <span className="v">{clubs}</span>
          </li>
        ) : null}
      </ul>
    </section>
  ) : null;
  const cols = (pre ? [clock, oursCol, join] : [clock, wind, oursCol || join]).filter(Boolean);
  return (
    <div className="sc-pano" style={{ "--pn-n": cols.length }}>
      <header className="sc-pnh">
        <b>{data.plan?.title || r.name || "Yarış"}</b>
        <span>{[r.place, r.startDate ? (r.endDate && r.endDate !== r.startDate ? `${dayText(r.startDate)} – ${dayText(r.endDate)}` : dayText(r.startDate)) : ""].filter(Boolean).join(" · ")}</span>
      </header>
      <div className="sc-pnc">{cols.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</div>
    </div>
  );
}

// sıradaki startın grubundaki sporcular (eski sol sütun, Seyhun 2026-11-03 19:59): günün grup listesi, yoksa sınıfın kayıt listesi
function scBoats(data, who, today) {
  const all = data.entries || [];
  if (!all.length) return [];
  const gm = groupMap(groupsOn(data.groups, today));
  const grp = who?.grp || "";
  const cls = who?.cls || "";
  const inGrp = grp && Object.keys(gm).length ? all.filter((x) => gm[x.sail] === grp) : [];
  return (inGrp.length ? inGrp : all.filter((x) => !cls || !x.cls || x.cls === cls)).slice().sort((a, b) => Number(a.sail) - Number(b.sail));
}

// 01 Sıralama sekmesi: genel sıralamanın ilk 10'u, iki sütun (1–5, 6–10)
// Sağ üstte grubun sporcuları (start dizisinde ve ilk dönüşe kadar), şamandıra dönüşünden sonra aynı yerde dönüş sırası
// (Seyhun 2026-11-04 "starttan önce grubun sporcuları, sonra aynı sporcular şamandıra dönüşleriyle devam")
const SC_FLEET = 10;

// Sol altta genel sıralamanın ilk 10'u (kartın sınıfı; yoksa ilk sınıf)
export function ScGen({ data, who, now, onFull }) {
  const bs = scBoards(data);
  const b = bs.find((x) => who?.cls && x.cls === who.cls) || bs[0];
  if (!b?.all.length) return null;
  const cm = catMarks(b);
  const list = b.all.map((r) => ({ ...r, mk: cm.get(String(r.sail)) || [] }));
  const k = Math.floor(now / 1000 / SC_PAGE_S);
  const pg = scPaged(list, k, SC_TOP, SC_GEN, scCatPages(b));
  return (
    <button type="button" className="sc-rd" onClick={onFull ? () => onFull("all") : undefined}>
      <div className="sc-rdh">
        <span>{[b.cls || "Genel", "Genel sıra"].join(" · ")}</span>
        <span>{`${b.total} tekne`}</span>
      </div>
      <ScRows pg={pg} ranked />
    </button>
  );
}

// Sol alt liste satırları (Seyhun 2026-11-04 "ilk 5 hep sabit kalsın, alttakilerin animasyonu olsun; hep birlikte animasyon gözü bozuyor"):
// sayfa saati sahneden bağımsız (sahne değişince baştan başlamaz); ilk 5 hiç yeniden çizilmez; yalnız alttaki satırlar sayfa değişince sakin solarak gelir. Kulüp her satırda, yoksa "Kulüpsüz".
function ScRows({ pg, ranked }) {
  const { n, rows, top } = pg;
  return (
    <>
      <ol className="st">
        {rows.map((x, i) => {
          const low = n > 1 && i >= top;
          return (
            <li key={low ? `${pg.pg}-${i}-${x.sail}` : x.sail} className={`p${x.p ?? ""}${n > 1 && top && i === top ? " cut" : ""}${low ? " fl" : ""}`} style={low ? { animationDelay: `${(i - top) * 0.07}s` } : undefined}>
              {ranked ? <u>{x.p ?? ""}</u> : null}
              <b>{x.sail}</b>
              <em>{shortName(x.name) || ""}</em>
              <ScMk mk={x.mk} />
              <i className={`cl${shortClub(x.club) ? "" : " no"}`}>{shortClub(x.club) || "Kulüpsüz"}</i>
            </li>
          );
        })}
      </ol>
      {n > 1 ? (
        <div className="sc-rdm sc-rdp">
          <span>{pg.sub ? `${pg.sub} · ilk ${pg.ilk}` : `${pg.from}–${pg.to}`}</span>
          <ScPgs n={n} pg={pg.pg} k={pg.k} />
        </div>
      ) : null}
    </>
  );
}

// Kategori sayfaları (Seyhun 2026-11-04 "kızlar varsa kız ilk 5'i de görmek istiyorum"): ilk 5 genel sabit kalır, altta kızların ilk 5'i (K1–K5).
// catList'te olmayan kategori (herkes Junior) gösterilmez. only: yalnız bu yelkenler (grup listesi)
function scCatPages(b, only) {
  return (b?.catList || [])
    .map((c) => ({ sub: c === "Kız" ? "Kızlar" : c, rows: onlyCat(b.all, c).filter((x) => !only || only.has(String(x.sail))).slice(0, SC_TOP).map((x) => ({ ...x, p: `${c[0]}${x.place}`, mk: [] })) }))
    .filter((x) => x.rows.length);
}

// Genel sayfalar (ilk 5 sabit + akanlar) ardından kategori sayfaları
function scPaged(list, k, top, size, cats = []) {
  const n0 = scPages(list.length, top, size);
  const n = n0 + cats.length;
  const i = ((k % n) + n) % n;
  if (i < n0) return { ...scPageOf(list, i, top, size), n, pg: i, k, top: n > 1 ? top : 0, sub: "" };
  // ilk 5'teki kızlar zaten orada (çipte K1); altta kalan kızlar K sırasıyla, böylece kızların ilk 5'i birlikte görünür
  const c = cats[i - n0];
  const up = new Set(list.slice(0, top).map((x) => String(x.sail)));
  const rest = c.rows.filter((x) => !up.has(String(x.sail))).slice(0, Math.max(1, size - top));
  return { n, pg: i, k, top, rows: [...list.slice(0, top), ...rest], sub: c.sub, ilk: c.rows.length };
}

// kategori derecesi çipi (K3)
const ScMk = ({ mk }) =>
  mk?.length ? (
    <s className="mk">
      {mk.map((m) => (
        <span key={m} className={m[0] === "K" ? "k" : ""}>
          {m}
        </span>
      ))}
    </s>
  ) : null;

// Grup etiketi (süre kartıyla aynı renk)
function ScGrp({ g }) {
  if (!g) return null;
  const c = groupColor(g) || "#ffd23f";
  return (
    <b className="sc-ckg" style={{ background: c, color: inkOn(c) }}>
      {g}
    </b>
  );
}

export function ScFleet({ data, sel, mode, now, who, today, onFull }) {
  const rd = mode === "race" ? scRound(data, sel) : null;
  if (rd) {
    const fresh = rd.t && now - rd.t < SC_ROUND_MS;
    return (
      <button type="button" className="sc-rd" onClick={onFull ? () => onFull("race") : undefined}>
        <div className="sc-rdh">
          <span>
            <ScGrp g={who?.grp} />
            {fresh ? `${rd.head} · az önce` : rd.head}
          </span>
          <span>{rd.tag || "Dönüş"}</span>
        </div>
        <ol>
          {rd.rows.slice(0, SC_FLEET_MAX).map((r, i) => (
            <li key={`${r.sail}${i}`}>
              <u>{r.p}</u>
              <b>{r.sail}</b>
              <em>{r.gap || r.name}</em>
            </li>
          ))}
        </ol>
        {rd.n > Math.min(rd.rows.length, SC_FLEET_MAX) ? <div className="sc-rdm">{`+${rd.n - Math.min(rd.rows.length, SC_FLEET_MAX)} tekne`}</div> : null}
      </button>
    );
  }
  return <ScGroup data={data} who={who} today={today} now={now} />;
}

// Grubun sporcuları (Seyhun 2026-11-04 "genel sıralamadaki derecesi de gösterilmeli; ilk beş sabit, sonrakiler ileriye doğru; sıralama yoksa
// baştan itibaren sırayla, tüm tekneler"): 03 genel sıralamayla aynı sayfa mantığı (scPageOf, ScPgs)
// kız / Junior / Bambino sporcunun kendi kategorisindeki derecesi: yelken → "K3" (hepsinde olan kategori catList'te yok, yazılmaz)
export function catMarks(b) {
  const m = new Map();
  for (const c of b?.catList || []) for (const x of onlyCat(b.all, c)) m.set(String(x.sail), [...(m.get(String(x.sail)) || []), `${c[0]}${x.place}`]);
  return m;
}

function scGroupRows(data, who, today) {
  const boats = scBoats(data, who, today);
  if (!boats.length) return { list: [], ranked: false };
  const bs = scBoards(data);
  const b = bs.find((x) => who?.cls && x.cls === who.cls) || (bs.length === 1 ? bs[0] : null);
  const rk = new Map((b?.all || []).map((r) => [String(r.sail), r.p]));
  const cm = catMarks(b);
  const list = boats.map((x) => ({ ...x, p: rk.get(String(x.sail)) ?? null, mk: cm.get(String(x.sail)) || [] }));
  const ranked = list.some((x) => x.p != null);
  if (ranked) list.sort((a, c) => (a.p == null) - (c.p == null) || (Number(a.p) || 0) - (Number(c.p) || 0) || Number(a.sail) - Number(c.sail));
  return { list, ranked, cats: scCatPages(b, new Set(list.map((x) => String(x.sail)))) };
}

// Sağ sütunda üstte yarışın kartı varken yer azalır: sayfa boyu sütuna sığan satır sayısı kadar (ölçülür), ilk 5 yine sabit
export function ScGroup({ data, who, today, now, slim = false }) {
  const [fit, setFit] = useState(SC_PAGE);
  const ref = useRef(null);
  const { list, ranked, cats } = scGroupRows(data, who, today);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const col = el.parentElement;
      const li = el.querySelector("li");
      if (!col || !li || getComputedStyle(col).display === "contents") return setFit(SC_PAGE);
      const used = [...col.children].filter((c) => c !== el).reduce((a, c) => a + c.getBoundingClientRect().height, 0);
      const gap = parseFloat(getComputedStyle(col).rowGap) || 0;
      const room = (col.parentElement?.clientHeight || 0) - 12 * (parseFloat(getComputedStyle(col).fontSize) || 16); // .sc-rcol max-height: 100% - 12em (sahne.css hafif panel)
      const head = [...el.children].filter((c) => c.tagName !== "OL").reduce((a, c) => a + c.getBoundingClientRect().height, 0) + (el.querySelector(".sc-rdp") ? 0 : 2.2 * (parseFloat(getComputedStyle(el).fontSize) || 16)); // başlık + sayfa satırı
      const rows = Math.floor((room - used - gap * (col.children.length - 1) - head - (parseFloat(getComputedStyle(el).marginTop) || 0)) / li.getBoundingClientRect().height);
      setFit(Math.max(SC_TOP + 2, Math.min(SC_FLEET_MAX, rows || SC_FLEET_MAX)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el.parentElement?.parentElement || el);
    return () => ro.disconnect();
  }, [list.length]);
  useEdge(ref, "--bx-l", (r) => r.right, slim);
  useEdge(ref, "--bx-b", (r) => window.innerHeight - r.top, slim);
  if (!list.length) return null;
  const top = ranked ? SC_TOP : 0;
  const k = Math.floor(now / 1000 / SC_PAGE_S);
  const pg = scPaged(list, k, top, slim ? Math.min(fit, SC_SLIM) : fit, ranked ? cats : []);
  return (
    <div className={`sc-rd${slim ? " slim" : ""}`} ref={ref} data-pg={k}>
      <div className="sc-rdh">
        <span>
          <ScGrp g={who?.grp} />
          {ranked ? "Genel sıra" : who?.grp ? "Tekneler" : who?.cls || "Tekneler"}
        </span>
        <span>{`${list.length} tekne`}</span>
      </div>
      <ScRows pg={pg} ranked={ranked} />
    </div>
  );
}

// 03: ortada ayrıntılı genel sıralama (Seyhun 2026-11-04 "sıralamayı daha detaylı; uzun bir liste olacak"): sınıf sınıf bütün tekneler,
// 12'şer satırlık sayfalar 8 sn'de bir ilerler (altta sayfa çizgileri); sıra, yelken, sporcu, kulüp, yarış yarış puan, net. Yarış yeni bittiyse önce o yarışın sonucu.
// Sahne girince ilk sayfadan başlar; sahnenin ekranda kalma süresi sayfa sayısı kadar (sc03Len → sceneOf dwell)
export const SC_PAGE = 11;

// satır: ilk 5 sabit + 6 akan (Seyhun 2026-11-04 "ilk 5 her zaman gösterilsin, sonrası ileri doğru aksın")
const SC_TOP = 5;

const SC_SLIM = 8;

// canlı konum haritası arkadayken grup listesi en çok bu kadar satır, dar (Seyhun 2026-11-05 "haritayı kapatıyor")
const SC_FLEET_MAX = 8;

// sağ sütundaki grup listesi en çok bu kadar satır (Seyhun 2026-11-04 "göz yoruyor, arka planı kapatıyor")
export const SC_PAGE_S = 8;

const scPages = (len, top = SC_TOP, size = SC_PAGE) => (len <= size ? 1 : Math.ceil((len - top) / (size - top)));

// Bir panelin ekrandaki yerini sayfaya yazar (canlı konum haritası panellerin arasındaki boş alana sığsın): .lv üstünde CSS değişkeni
export function useEdge(ref, name, pick, on = true) {
  useLayoutEffect(() => {
    const el = ref.current;
    const lv = el?.closest(".lv");
    if (!on || !el || !lv) return undefined;
    const set = () => lv.style.setProperty(name, `${Math.round(pick(el.getBoundingClientRect()))}px`);
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    window.addEventListener("resize", set);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", set);
      lv.style.removeProperty(name);
    };
  }, [on]);
}

// Sayfalı liste (03 genel sıralama ve sağdaki grup listesi aynı mantık): sıralama varsa ilk `top` (5) sabit + 6'şar akan,
// sıralama yoksa top = 0, baştan 11'er; hiçbir tekne atlanmaz. from/to ekranda "6–11" yazısı için.
function scPageOf(list, pg, top = SC_TOP, size = SC_PAGE) {
  const n = scPages(list.length, top, size);
  const step = size - top;
  if (n <= 1) return { n, rows: list.slice(0, size), from: 1, to: Math.min(list.length, size) };
  const p = ((pg % n) + n) % n;
  return { n, pg: p, rows: [...list.slice(0, top), ...list.slice(top + p * step, top + (p + 1) * step)], from: top + p * step + 1, to: Math.min(list.length, top + (p + 1) * step) };
}

// Sayfa çizgileri: dolan çizgi o sayfanın süresi
function ScPgs({ n, pg, k }) {
  return (
    <span className="sc-pgs">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={i === pg ? "on" : ""}>
          {i === pg ? <u key={k} style={{ animationDuration: `${SC_PAGE_S}s` }} /> : null}
        </i>
      ))}
    </span>
  );
}

// Genel sıralama sahnesi yalnız ilk 10 (Seyhun 2026-11-04 "genel sıralamada ilk 10 gösterilmeli"); tamamı dokununca (Tümü)
export const SC_GEN = 10;

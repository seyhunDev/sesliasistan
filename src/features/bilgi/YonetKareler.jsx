"use client";

import { kareSpans, LIVE_MS, PEN, deliveryOf } from "@/lib/bilgi";
import { t as tr } from "@/lib/i18n";
import { Ic, pad } from "./yonetOrtak";
import { Wave } from "./Wave";
import { useToast } from "@/components/ui/ToastProvider";
import { useState, useEffect } from "react";
import { setCeza, logEv } from "./bilgiStore";
import { Sheet } from "@/components/ui/Sheet";
import { RecPick } from "@/features/raceMedia/RecPick";
import { Button } from "@/components/ui/Button";

// Sporcu kareleri (Seyhun 2026-11-28 "Hangisine basarsam onunla konuşurum", örnek 2 "Yap"): sayıya göre alttan dolar (kareSpans,
// 6 sütunlu ızgara), en çok 3 satır görünür, fazlası kaydırılır. Kayıttaki kare kırmızı; basılı tutunca sporcu penceresi.
export const sailNo = (m) => String(m?.sail || "").match(/\d+/)?.[0] || (m?.name || "?").slice(0, 3);

// all: Yönet C (Seyhun 2026-12-06): ilk kare "Hepsi" (koyu, mikrofonlu); dokununca herkese konuşur
// now: verilirse kopan (LIVE_MS) kare soluk ve "koptu", bağlıysa hızı (Yönet ikinci tur, Seyhun 2026-12-07); cdLeft: cezada karede 3-2-1
// fixed: sade kutular (Seyhun 2026-12-22 örnek "Sarı bayrak" 5 "Yap"): dikeyde yan yana 3, yatayda 4; yayılma yok
export function Kareler({ list, ceza, hot, cd, cdLeft, stOf, hold, onTap, all = null, now = 0, fixed = false, pick = "" }) {
  const n0 = all ? 1 : 0;
  const sp = fixed ? [] : kareSpans(list.length + n0);
  return (
    <div className="bzk-g" data-c={fixed ? "f" : list.length + n0 <= 4 ? "2" : "3"}>
      {all && (
        <button
          type="button"
          className="bzk-k bzk-all2"
          style={fixed ? undefined : { gridColumn: `span ${sp[0]}` }}
          data-hot={hot?.key === "all" ? hot.st : undefined}
          aria-label={hot?.key === "all" ? tr("Bitir ve gönder · Hepsi") : tr("Konuş · Hepsi")}
          onClick={(e) => onTap(e, null)}
          data-press
        >
          <Ic n="mic" />
          <small>{hot?.key === "all" ? (hot.st === "arm" ? tr("Açılıyor") : tr("Gönder")) : tr("Hepsi")}</small>
          {all.st ? <i data-k={all.st.k} /> : null}
        </button>
      )}
      {list.map((m, i0) => {
        const i = i0 + n0;
        const st = stOf?.(m);
        return (
          <button
            key={m.id}
            type="button"
            className="bzk-k"
            style={fixed ? { "--i": i0 } : { gridColumn: `span ${sp[i]}` }}
            data-hot={hot?.key === m.id ? hot.st : undefined}
            data-on={pick === m.id ? "1" : undefined}
            data-cd={cd === m.id ? "1" : undefined}
            data-off={now && now - (m.t || 0) >= LIVE_MS ? "1" : undefined}
            data-pen={ceza[m.id] ? "1" : undefined}
            aria-label={`${m.sail || ""} ${m.name || ""}`.trim() || tr("Sporcu")}
            onPointerDown={hold ? () => hold.on(m.id) : undefined}
            onPointerUp={hold?.off}
            onPointerLeave={hold?.off}
            onPointerCancel={hold?.off}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => onTap(e, m)}
            data-press
          >
            <b className="num">{sailNo(m)}</b>
            <small>
              <span>{m.name || m.sail || tr("Sporcu")}</span>
              {now ? now - (m.t || 0) >= LIVE_MS ? <span className="bzk-sp">{tr("koptu")}</span> : m.spd != null ? <span className="bzk-sp num">{(Math.round(m.spd * 10) / 10).toFixed(1).replace(".", ",")}</span> : null : null}
            </small>
            {cd === m.id && cdLeft ? <span className="bzk-cn num">{cdLeft}</span> : null}
            {st && <i data-k={st.k} aria-label={st.t} />}
            {ceza[m.id] ? <em data-k={ceza[m.id].k}>{PEN[ceza[m.id].k].short}</em> : null}
            {fixed && m.spd != null && now - (m.t || 0) < LIVE_MS ? <span className="bzk-bar" style={{ "--v": Math.min(1, m.spd / 6) }} aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}

// Konuşurken üstte kırmızı şerit: kime, süre, Vazgeç (gönderilmeden kapanır). Göndermek için aynı kareye bir daha dokunulur.
export function RecBar({ ptt, name, now }) {
  const rec = ptt.rec;
  const sec = rec ? Math.max(0, Math.floor((now - rec.t0) / 1000)) : 0;
  return (
    <div className="bzk-rec" data-st={rec ? (rec.cancel ? "cancel" : "rec") : "arm"} aria-live="polite">
      <span>
        {rec ? `● ${name} · ${Math.floor(sec / 60)}:${pad(sec % 60)}${ptt.max - sec <= 10 ? ` · ${ptt.max - sec} sn kaldı` : ""}` : `${name} · mikrofon açılıyor…`}
      </span>
      {rec && !rec.cancel && <Wave />}
      {rec && (
        <button type="button" onClick={ptt.cancel} data-press>
          {tr("Vazgeç")}
        </button>
      )}
    </div>
  );
}

// Sporcu penceresi (Seyhun 2026-12-22 örnek "Sarı bayrak" 5 "Yap"): kutuya dokununca alttan açılır; büyük Konuş · Ceza · Sarı bayrak.
// Konuş: kayıt burada (süre, Vazgeç, Gönder). Sarı bayrak: hemen 3-2-1 + İptal. Ceza: önce tür (1 / 2 ceza dönüşü, Erken start), sonra
// aynı 3-2-1. Sayım bitince gider, pencere kapanır, panelde 5 sn Geri al şeridi (onSent).
export function AthSheet({ org, m, cur, ctx, ptt, now, onClose, onSent }) {
  const toast = useToast();
  const [mode, setMode] = useState(""); // "" | "ceza"
  const [cd, setCd] = useState(null); // { v }
  const [left, setLeft] = useState(3);
  const id = m?.id || "";
  const rec = ptt.rec?.key === id ? ptt.rec : null;
  const arm = !rec && ptt.arm?.key === id;
  const [sent, setSent] = useState(false);
  // Kayıt bitip gidince pencere kapanır
  useEffect(() => {
    if (!sent || rec || arm) return;
    const t = setTimeout(() => (setSent(false), onClose()), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sent, rec, arm]);
  useEffect(() => {
    if (!cd || !m) return;
    const iv = setInterval(() => setLeft((x) => Math.max(1, x - 1)), 1000);
    const to = setTimeout(async () => {
      const prev = cur?.k || "";
      setCd(null);
      try {
        await setCeza(org, m.id, cd.v);
        if (cd.v || prev) logEv(org, cd.v ? { kind: "ceza", k: cd.v, to: sailName(m), dev: m.id } : { kind: "ceza-off", k: prev, to: sailName(m), dev: m.id }, ctx);
        onSent({ id: m.id, v: cd.v, prev, name: nm2(m), at: Date.now() });
      } catch {
        toast("Gönderilemedi, tekrar dene.");
      }
      onClose();
    }, 3000);
    return () => (clearInterval(iv), clearTimeout(to));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cd]);
  const go = (v) => (setLeft(3), setCd({ v }));
  const close = () => {
    if (rec || arm) ptt.cancel();
    setMode("");
    setCd(null);
    onClose();
  };
  const sec = rec ? Math.max(0, Math.floor((now - rec.t0) / 1000)) : 0;
  return (
    <Sheet open={!!m} onClose={close} title={m ? [sailNo(m), nm2(m)].filter(Boolean).join(" · ") : ""}>
      {m && (
        <div className="bzs">
          {cd ? (
            <>
              <div className="bzs-big" data-k={cd.v || "off"} aria-live="assertive">
                <b className="num">{left}</b>
                <span>{cd.v ? PEN[cd.v].name : tr("Ceza kaldırılıyor")}</span>
              </div>
              <button type="button" className="bzs-b bzs-x" onClick={() => setCd(null)} data-press>
                {tr("İptal")}
              </button>
            </>
          ) : rec || arm ? (
            <>
              <div className="bzs-big" data-k="rec" aria-live="polite">
                <b className="num">{rec ? `${Math.floor(sec / 60)}:${pad(sec % 60)}` : "…"}</b>
                <span>{rec ? tr("Konuşuyor") : tr("Mikrofon açılıyor…")}</span>
              </div>
              <div className="bzs-two">
                <button type="button" className="bzs-b" onClick={ptt.cancel} data-press>
                  {tr("Vazgeç")}
                </button>
                <button
                  type="button"
                  className="bzs-b bzs-w"
                  disabled={!rec}
                  onClick={(e) => {
                    setSent(true);
                    ptt.flip(e, id, null);
                  }}
                  data-press
                >
                  {tr("Gönder")}
                </button>
              </div>
            </>
          ) : mode === "ceza" ? (
            <>
              {["1", "2", "fd"].map((v) => (
                <button key={v} type="button" className="bzs-b" data-k={v} onClick={() => go(v)} data-press>
                  <i className="bzs-sw" data-k={v} />
                  <span>
                    {PEN[v].name}
                    {PEN[v].deg ? <small>{PEN[v].deg}</small> : null}
                  </span>
                </button>
              ))}
              <button type="button" className="bzs-back" onClick={() => setMode("")} data-press>
                {tr("Geri")}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="bzs-b" onClick={(e) => ptt.flip(e, id, { dev: id, name: nm2(m) })} data-press>
                <Ic n="mic" />
                <span>{tr("Konuş")}</span>
              </button>
              <button type="button" className="bzs-b" onClick={() => setMode("ceza")} data-press>
                <i className="bzs-sw" data-k="1" />
                <span>{tr("Ceza")}</span>
              </button>
              <button type="button" className="bzs-b" onClick={() => go("sb")} data-press>
                <i className="bzs-sw" data-k="sb" />
                <span>{PEN.sb.name}</span>
              </button>
              {cur?.k ? (
                <button type="button" className="bzs-back" onClick={() => go("")} data-press>
                  {tr("{n} kaldır", { n: PEN[cur.k].name })}
                </button>
              ) : null}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

const nm2 = (m) => m?.name || m?.sail || tr("Sporcu");

// Sporcu penceresi (Seyhun 2026-11-25 örnek "Yönet Ceza Uyarısı"): adına basılı tutunca açılır. Ceza: 1 / 2 ceza dönüşü, sarı bayrak, erken start;
// sporcunun ekranında 10 sn tam ekran, sonra şerit; buradan "Cezayı kaldır" ile kalkar. Haritada noktası renkli, adının yanında rozet.
export const sailName = (bt) => [bt?.sail, bt?.name].filter(Boolean).join(" · ");

export function SporcuSheet({ org, id, boat, cur, ctx, onClose, onVideo, onNot }) {
  const toast = useToast();
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const k = pick || cur?.k || "";
  const name = [boat?.sail, boat?.name].filter(Boolean).join(" · ") || "Sporcu";
  const run = async (v) => {
    setBusy(true);
    try {
      await setCeza(org, id, v);
      if (v || cur?.k) logEv(org, v ? { kind: "ceza", k: v, to: sailName(boat), dev: id } : { kind: "ceza-off", k: cur.k, to: sailName(boat), dev: id }, ctx);
      toast(v ? tr("{n} gönderildi", { n: PEN[v].name }) : tr("Ceza kaldırıldı"));
      setPick("");
      onClose();
    } catch {
      toast("Gönderilemedi, tekrar dene.");
    }
    setBusy(false);
  };
  return (
    <Sheet open={!!id} onClose={() => (setPick(""), onClose())} title={name}>
      <div className="bzy-pens" role="radiogroup" aria-label={tr("Ceza")}>
        {Object.entries(PEN).map(([v, p]) => (
          <button key={v} type="button" role="radio" aria-checked={k === v} data-k={v} onClick={() => setPick(v)} data-press>
            <b>{p.name}</b>
            {p.deg ? <small>{p.deg}</small> : null}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-2">
        <div className="grid grid-cols-2 gap-2">
          <RecPick onFile={onVideo(boat)} className="btn btn-secondary w-full" aria-label={`${name}: video çek`}>
            {tr("● Video")}
          </RecPick>
          <Button variant="secondary" full onClick={() => onNot(id)}>
            {tr("Sesli not")}
          </Button>
        </div>
        <Button variant="primary" full disabled={busy || !k || k === cur?.k} onClick={() => run(k)}>
          {cur && k !== cur.k ? tr("Cezayı değiştir") : tr("Cezayı gönder")}
        </Button>
        {cur && (
          <Button variant="danger" full disabled={busy} onClick={() => run("")}>
            {tr("Cezayı kaldır")}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

// Kanal satırının sağındaki durum: konuşurken ne olduğu, sonra son gidenin durumu (birkaç saniye)
export function talkSt(ptt, last, d, now, to) {
  const name = last?.to?.name || tr("Hepsi");
  if (ptt.rec) return ["rec", tr("{n} · bitirmek için dokun", { n: to?.name || tr("Hepsi") })];
  if (ptt.arm) return ["", tr("Mikrofon açılıyor…")];
  if (!last || !d || now - last.at > 8000) return null;
  if (d.state === "wait") return ["", `${name} · gidiyor…`];
  if (d.state === "seen") return ["ok", `✓✓ ${name} gördü`];
  if (d.state === "sent") return ["", `✓ ${name} · iletildi`];
  return ["bad", d.state === "part" ? tr("{n}/{m} gördü", { n: d.seen, m: d.of }) : tr("Ulaşmadı")];
}

// Son gönderilenin durumu: İletildi (sunucu onayı, tik çizilerek) → Görüldü (ekran gösterdi/çaldı) → 15 sn'de görmeyen Ulaşmadı + Tekrar
// Ulaşmayan gönderim (Seyhun 2026-11-27 "istersem gönderirim, istersem iptal"): kendiliğinden yeniden gitmez; Gönder ya da İptal.
// Bir dakikadan eskiyse ne zaman gönderildiği yazar.
export function LastSent({ last, boats, ch, now, onAgain, onDrop }) {
  const d = deliveryOf(last && { id: last.id, at: last.at, to: last.to?.dev || "", ok: last.ok }, boats, ch, now);
  if (!last || !d) return null;
  const what = last.kind === "ses" ? `Ses · ${last.dur || 0} sn` : last.text;
  const who = last.to ? `${last.to.name} · ` : "";
  const age = Math.floor((now - last.at) / 60000);
  return (
    <div className="bzy-sent" data-st={d.state}>
      <p>
        {who}
        {what}
        {age >= 1 ? <small className="bzy-age"> · {age} dk önce</small> : null}
      </p>
      {d.state === "wait" ? (
        <span className="bzy-st">…</span>
      ) : d.state === "sent" ? (
        <span className="bzy-st ok" key="ok">
          <svg viewBox="0 0 24 24" className="bzy-ck">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          {tr("İletildi")}
        </span>
      ) : d.state === "seen" ? (
        <span className="bzy-st seen" key="seen">
          <svg viewBox="0 0 26 24" className="bzy-ck w2">
            <path d="M2 12.5l4.5 4.5L16 7.5" />
            <path d="M8 12.5l4.5 4.5L22 7.5" />
          </svg>
          {tr("Görüldü")}{d.of > 1 ? ` ${d.seen}/${d.of}` : ""}
        </span>
      ) : (
        <>
          <span className="bzy-st bad">{d.state === "part" ? `${d.seen}/${d.of} · ${d.missing.join(", ")} görmedi` : "Ulaşmadı"}</span>
          <button type="button" className="bzy-again" onClick={onAgain} data-press>
            {tr("Gönder")}
          </button>
          <button type="button" className="bzy-drop" onClick={onDrop} aria-label={tr("İptal")} data-press>
            {tr("İptal")}
          </button>
        </>
      )}
    </div>
  );
}

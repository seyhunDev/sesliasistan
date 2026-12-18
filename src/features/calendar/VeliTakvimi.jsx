"use client";

import "./toplu.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Sheet, SheetActions, SheetTone } from "@/components/ui/Sheet";
import { PdfViewer } from "@/components/ui/PdfViewer";
import { useData } from "@/features/data/DataProvider";
import { todayStr } from "@/lib/utils/format";
import { monthLabel, monthsAhead } from "@/lib/topluAntrenman";
import { cleanHide, fitDefault, fitDows, fitSpan, fitWeek, monthOf, parentEvents, parentRaces, parentTrainings, periodTitle, SHOW_KINDS } from "@/lib/veliTakvimi";
import { useOrtak } from "@/features/fitness/useOrtak";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/features/auth/AuthProvider";
import { audLabel } from "@/lib/kimler";
import { KimlerPick, useKimler } from "./Kimler";
import { authFetch } from "@/lib/authFetch";
import { useToast } from "@/components/ui/ToastProvider";
import { DIKILI, DIKILI_ID } from "@/lib/club";
import { locale, t as tr } from "@/lib/i18n";

// Veli takvimi (Seyhun 2026-11-26; örnek project-files/toplu-antrenman/ornek.html): aylar · başlık · not → "PDF hazırla".
// PDF görüntüleyicide Paylaş: iPhone paylaşım penceresi (Mail, WhatsApp, Dosyalar). Çizim veliPdf.js, veri lib/veliTakvimi.js.
// Son yazılan başlık ve not bu cihazda hatırlanır (yalnız kolaylık).
const KEY = "sa-veli-takvim";
const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};
const WK = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]; // ekranda tr() ile seçili dilde
const STATE_NEXT = { ana: "yrd", yrd: "yok", yok: "ana" };
const STATE_LABEL = { ana: "Ana", yrd: "Yrd", yok: "—" }; // ekranda tr()
// Sesle gelen istekte hazır programı adından bulur ("yelken ev kuvvetini ekle"); bulunamazsa ilk hazır program
const findProg = (list, q) => {
  const t = String(q || "").toLocaleLowerCase("tr-TR");
  return list.find((x) => t && x.title.toLocaleLowerCase("tr-TR").split(/\s+/).filter((w) => w.length > 3).some((w) => t.includes(w.slice(0, -1)))) || list[0] || null;
};
const short = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });
const range = (a, b) => (!b || a === b ? short(a) : `${short(a)} – ${short(b)}`);
export function VeliTakvimi({ open, onClose, month, prefill }) {
  const { plans, updateRecord } = useData();
  const { profile } = useAuth();
  const kim = useKimler();
  const [raceOpen, setRaceOpen] = useState("");
  const today = todayStr();
  const all = useMemo(() => monthsAhead(today, 13), [today]);
  const [f, setF] = useState(() => {
    const s = saved();
    const start = month && all.includes(month) ? month : today.slice(0, 7);
    const i = all.indexOf(start);
    // fit: { id, title, pick: { dow: "ana" | "yrd" | "yok" } } ya da null (fitness programı; bu cihazda hatırlanır)
    return { months: prefill?.months?.length ? prefill.months.filter((m) => all.includes(m)) : all.slice(i, i + 3), title: s.title || "", note: s.note || "", size: s.size === "a4" ? "a4" : "tel", fit: s.fit?.id ? s.fit : null, hide: cleanHide(s.hide) };
  });
  const [view, setView] = useState(false);
  // Fitness programı (Seyhun 2026-11-30): hazır programlar (koddakiler + Velora'nın yayınladıkları); yalnız PDF'e yansır
  const { hazir } = useOrtak();
  const [pickOpen, setPickOpen] = useState(false);
  const prog = f.fit ? hazir.find((x) => x.id === f.fit.id) || null : null;
  const fit = useMemo(() => (prog ? fitWeek(prog.prog, f.fit.pick, prog.title) : null), [prog, f.fit]);
  const choose = (t) => {
    setPickOpen(false);
    put({ fit: t ? { id: t.id, title: t.title, pick: fitDefault(t.prog) } : null });
  };
  const cycle = (dow) => put({ fit: { ...f.fit, pick: { ...f.fit.pick, [dow]: STATE_NEXT[f.fit.pick?.[dow] || "yok"] } } });
  // Sesli asistandan "fitness programını ekle": pencere program seçili açılır
  const [askedFit, setAskedFit] = useState(false);
  if (prefill?.fitness && !askedFit && hazir.length) {
    setAskedFit(true);
    const t = findProg(hazir, prefill.fitness);
    if (t && f.fit?.id !== t.id) setF((x) => ({ ...x, fit: { id: t.id, title: t.title, pick: fitDefault(t.prog) } }));
  }
  const put = (p) => setF((x) => ({ ...x, ...p }));
  const flip = (m) => put({ months: f.months.includes(m) ? f.months.filter((x) => x !== m) : [...f.months, m] });
  const months = useMemo(() => [...f.months].sort(), [f.months]);
  const off = (k) => f.hide.includes(k);
  const n = useMemo(() => (f.hide.includes("Antrenman") ? 0 : parentTrainings(plans, months).length), [plans, months, f.hide]);
  // Asıl yarış günleri yarış kayıtlarından (plan gidiş–dönüşü kapsayabilir)
  const [real, setReal] = useState({});
  const orgId = profile?.orgId || profile?.uid;
  useEffect(() => {
    if (!open || !orgId) return;
    let on = true;
    import("@/features/athletes/races")
      .then((m) => m.loadRaces(orgId))
      .then((list) => on && setReal(Object.fromEntries(list.filter((r) => r.startDate).map((r) => [r.id, { startDate: r.startDate, endDate: r.endDate || "" }]))))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [open, orgId]);
  const races = useMemo(() => parentRaces(plans, months, null, real), [plans, months, real]);
  const evs = useMemo(() => parentEvents(plans, months, null, real), [plans, months, real]);
  const cnt = (k) => (off(k) ? 0 : evs.filter((e) => e.kind === k).length);
  // Yarışın kimleri yarış planına yazılır (Takvim, PDF); yarışa katılacak hesaplar audUids (sporcu tarafında yalnız görünürlük)
  const setRaceAud = (r, aud) => updateRecord("plan", r.id, aud ? { aud, audUids: kim.uidsOf(aud) } : { aud: null, audUids: null }, { name: profile?.name ?? "Kullanıcı" });
  const hol = useMemo(() => (f.hide.includes("Tatil") ? 0 : months.reduce((a, ym) => a + monthOf(ym).notes.filter((x) => !x.half).length, 0)), [months, plans, f.hide]); // eslint-disable-line react-hooks/exhaustive-deps

  // Canlı takvim linki (Seyhun 2026-12-01): kulübün sitesindeki /takvim sayfası (dikiliyelken.com/takvim?k=…) uygulamadan canlı okur
  // (api/veli-takvim). Başlık, not ve fitness haftası linkle birlikte kaydedilir. Şimdilik yalnız Dikili'nin sitesinde sayfa var.
  const toast = useToast();
  const [linking, setLinking] = useState(false);
  const site = profile?.role === "owner" && profile?.clubId === DIKILI_ID ? `https://${DIKILI.web.replace(/^https?:\/\//, "")}/takvim` : "";
  const copyLink = async () => {
    if (linking) return;
    setLinking(true);
    const url = authFetch("/api/veli-takvim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "save", title: f.title.trim(), note: f.note.trim(), fit, hide: f.hide }) })
      .then((r) => r.json())
      .then((j) => {
        if (!j.token) throw new Error(j.error || "Link hazırlanamadı");
        return `${site}?k=${j.token}`;
      });
    try {
      // iPhone: pano izni dokunuşla aynı anda istenir, link sonra gelir (ClipboardItem sözü)
      if (typeof ClipboardItem === "undefined") throw new Error("eski");
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": url.then((u) => new Blob([u], { type: "text/plain" })) })]);
      toast("Link kopyalandı");
    } catch {
      try {
        await navigator.clipboard.writeText(await url);
        toast("Link kopyalandı");
      } catch (e) {
        toast(e?.message && !/clipboard|document|denied|eski/i.test(e.message) ? e.message : "Link kopyalanamadı");
      }
    }
    setLinking(false);
  };

  // Tür aç/kapat (Seyhun 2026-12-17): PDF'e ve canlı linke birlikte yansır; link varsa seçim hemen sunucuya yazılır
  const flipKind = (k) => {
    const hide = off(k) ? f.hide.filter((x) => x !== k) : [...f.hide, k];
    put({ hide });
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...saved(), hide }));
    } catch {}
    if (site) authFetch("/api/veli-takvim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "hide", hide }) }).catch(() => {});
  };

  const make = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ title: f.title, note: f.note, size: f.size, fit: f.fit, hide: f.hide }));
    } catch {}
    setView(true);
  };
  const load = useCallback(async () => {
    // Telefon (varsayılan, Seyhun 2026-11-27: WhatsApp'tan telefonda açılıyor): her ay ayrı uzun sayfa; A4: yazdırmak için
    const opts = { plans, months, title: f.title.trim(), note: f.note.trim(), real, fit, hide: f.hide };
    const [{ loadFonts }] = await Promise.all([import("@/features/athletes/raceDocs")]);
    if (f.size === "a4") return (await import("./veliPdf")).buildParentPdf(opts, await loadFonts());
    return (await import("./veliPdfTelefon")).buildPhonePdf(opts, await loadFonts());
    // PDF bir kez hazırlanır (açıkken veri değişse de yeniden çizilmez)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  return (
    <>
      <SheetTone.Provider value="sahne">
        <Sheet open={open && !view} onClose={onClose} title="PDF hazırla" footer={<SheetActions onCancel={onClose} yes="PDF hazırla" onYes={make} disabled={!months.length} />}>
          <div className="tb">
            <div>
              <div className="tb-k">{tr("Aylar")}</div>
              <div className="tb-chips">
                {all.map((m) => (
                  <button key={m} type="button" data-press aria-pressed={f.months.includes(m)} className="tb-chip" onClick={() => flip(m)}>
                    {monthLabel(m, locale())}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="tb-k">{tr("Takvimde")}</div>
              <div className="tb-chips">
                {SHOW_KINDS.map((k) => (
                  <button key={k} type="button" data-press aria-pressed={!off(k)} className="tb-chip" onClick={() => flipKind(k)}>
                    {tr(k)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="tb-k">{tr("Fitness programı")}</div>
              {f.fit ? (
                <div className="tb-fit">
                  <button type="button" data-press="row" className="tb-row" onClick={() => setPickOpen(true)}>
                    <span className="tb-fi" aria-hidden="true">
                      <Icon name="dumbbell" className="size-4" />
                    </span>
                    <span className="tb-rn">
                      {prog?.title || f.fit.title}
                      <small>{fit ? fitSpan(fit, tr) : tr("Gün seç")}</small>
                    </span>
                    <b className="text-[0.875rem] font-semibold text-[#a1a1aa]">{tr("Değiştir")}</b>
                  </button>
                  <div className="tb-days">
                    {WK.map((d, k) => {
                      const dow = k + 1;
                      const has = prog ? fitDows(prog.prog).includes(dow) : false;
                      const st = has ? f.fit.pick?.[dow] || "yok" : "yok";
                      return (
                        <button key={d} type="button" data-press className="tb-day" data-s={st} disabled={!has} aria-label={`${tr(d)}: ${tr(st === "ana" ? "ana antrenman" : st === "yrd" ? "yardımcı" : "yok")}`} onClick={() => cycle(dow)}>
                          {tr(d)}
                          <small>{tr(STATE_LABEL[st])}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <button type="button" data-press="row" className="tb-row" onClick={() => setPickOpen(true)}>
                  <span>{tr("Fitness programı")}</span>
                  <b className="text-[0.9375rem] font-bold text-[#d4ff3a]">{tr("Ekle")}</b>
                </button>
              )}
            </div>
            {races.length > 0 && !off("Yarış") && (
              <div>
                <div className="tb-k">{tr("Yarışlar · kimler katılır")}</div>
                <div className="tb-list">
                  {races.map((r) => (
                    <div key={r.id} className="tb-li">
                      <button type="button" data-press="row" className="tb-row" aria-expanded={raceOpen === r.id} onClick={() => setRaceOpen(raceOpen === r.id ? "" : r.id)}>
                        <span className="tb-rn">
                          {r.title}
                          <small>{range(r.date, r.endDate)}</small>
                        </span>
                        <b>{audLabel(r.aud, tr)}</b>
                      </button>
                      {raceOpen === r.id && <KimlerPick value={r.aud} onChange={(aud) => setRaceAud(r, aud)} classes={kim.classes} />}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <label className="tb-row">
              <span>{tr("Başlık")}</span>
              <input value={f.title} onChange={(e) => put({ title: e.target.value })} placeholder={tr("İsteğe bağlı")} maxLength={40} />
            </label>
            <label className="tb-row tb-note">
              <span>{tr("Not")}</span>
              <textarea value={f.note} onChange={(e) => put({ note: e.target.value })} placeholder={tr("Yer, iletişim…")} rows={3} maxLength={300} />
            </label>
            <div>
              <div className="tb-k">{tr("Sayfa")}</div>
              <div className="tb-seg tb-seg2" role="radiogroup">
                {[["tel", "Telefon"], ["a4", "A4 · yazdır"]].map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={f.size === k} onClick={() => put({ size: k })}>
                    {tr(l)}
                  </button>
                ))}
              </div>
            </div>
            {site && (
              <button type="button" data-press="row" className="tb-row" onClick={copyLink} disabled={linking}>
                <span className="tb-rn">
                  {tr("Canlı takvim")}
                  <small>{site.replace(/^https:\/\/(www\.)?/, "")}</small>
                </span>
                <b className="text-[0.9375rem] font-bold text-[#d4ff3a]">{linking ? "…" : tr("Linki kopyala")}</b>
              </button>
            )}
            <div className="tb-sum" aria-live="polite">
              <b>{periodTitle(months, locale()) || tr("Ay seç")}</b>
              {months.length > 0 && <small>{[!off("Antrenman") && tr("{n} antrenman", { n }), cnt("Yarış") > 0 && tr("{n} yarış", { n: cnt("Yarış") }), cnt("Kamp") > 0 && tr("{n} kamp", { n: cnt("Kamp") }), cnt("Toplantı") > 0 && tr("{n} toplantı", { n: cnt("Toplantı") }), fit && `${tr("fitness")} ${fitSpan(fit, tr)}`, !off("Tatil") && tr("{n} tatil", { n: hol })].filter(Boolean).join(" · ")}</small>}
            </div>
          </div>
        </Sheet>
        <Sheet open={open && !view && pickOpen} onClose={() => setPickOpen(false)} title="Fitness programı" top>
          <div className="tb pb-3">
            <div className="tb-list">
              {hazir.map((t) => (
                <button key={t.id} type="button" data-press="row" className="tb-row tb-grp" aria-pressed={f.fit?.id === t.id} onClick={() => choose(t)}>
                  <span className="tb-fi" aria-hidden="true">
                    <Icon name="dumbbell" className="size-4" />
                  </span>
                  <span className="tb-rn">
                    {t.title}
                    {t.sub && <small>{t.sub}</small>}
                  </span>
                  {f.fit?.id === t.id && <Icon name="check" className="size-5 shrink-0 text-[#d4ff3a]" />}
                </button>
              ))}
              {f.fit && (
                <button type="button" data-press="row" className="tb-row" onClick={() => choose(null)}>
                  <span>{tr("Fitness yok")}</span>
                </button>
              )}
            </div>
          </div>
        </Sheet>
      </SheetTone.Provider>
      {view && (
        <PdfViewer
          title="Veli takvimi"
          load={load}
          onClose={() => {
            setView(false);
            onClose();
          }}
        />
      )}
    </>
  );
}

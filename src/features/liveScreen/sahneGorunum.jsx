"use client";

import { sourcesOf, liveUrl, videoGroup } from "@/lib/raceCams";
import { groupMap, groupsOn, GROUP_PICK, groupColor } from "@/lib/roundScore";
import { useState, useRef, useMemo, useLayoutEffect, useEffect, Fragment } from "react";
import { cardFor, cleanCourse, selCard, CARD_TYPES } from "@/lib/raceCourse";
import { raceRows, curWind, courseSvg, sceneRoute, seeDay, voidLast, SCENE_T, autoOn } from "./liveYardim";
import { scBoards, scAth, ScProgPanel, ScAthPanel } from "./sonuclar";
import { windAhead, SRC_CATS, srcCat, ytId, evreOf, cleanCourseShow, evreScreen, showPlan, itemScene, screenUrl, EVRE_NAME } from "@/lib/raceRounds";
import { agendaView } from "@/lib/raceProgram";
import { ScWindNow, ScWindDay, ScWindDrop } from "./liveRuzgar";
import { ScCrsPick, ScCourseDrop, Sc03, sc03Len, Sc01, Sc02, Sc04, Sc05, Sc06, ScClock } from "./sahneEkranlar";
import { ScOurs, scTime, gWho, ScPano, ScTop, ScOthers, ScGroup, ScGen, ScFleet, ScAp } from "./sahneParcalar";
import { orangeUp } from "@/lib/raceLive";
import { useInAppBack } from "./InAppBack";
import { VeloraGlyph } from "@/components/ui/AppLogo";

// Evre ve o an gösterilen öğe (lib/raceRounds showPlan; Yayın › Ekran aynı işlevle bakar). Evrenin görüntüsü (evreScreen) önce seçilir,
// öğelerden verisi olmayan atlanır: Görüntü yalnız video varken (start ve yarışta fotoğraf üstünde de), Süre tehirde yalnız iniş sayılırken
// İzleyicinin seçebileceği görüntüler: gruba bağlı, bağlantısı olan kaynaklar (Yayın › kaynaklar, camBy "sınıf|grup" → kaynak); grubu
// olmayan bağlantılı kaynak adıyla (Drone 1)
export function viewCams(data) {
  const list = sourcesOf(data.stream).filter((x) => x.url);
  const out = [];
  for (const [k, v] of Object.entries(data.camBy || {})) {
    const grp = k.split("|")[1] || "";
    if (!grp || !list.some((x) => x.id === v) || out.some((x) => x.grp === grp)) continue;
    out.push({ src: v, grp, name: grp });
  }
  for (const x of list) if (!out.some((y) => y.src === x.id)) out.push({ src: x.id, grp: "", name: x.name });
  return out;
}

// İzleyicinin seçebileceği canlı konum grupları (Seyhun 2026-11-05 "canlı konumları da butonlarla"): günün grupları renk sırasında;
// grup listesi yoksa tek "Tekneler"
export function viewPos(data, today) {
  const gs = [...new Set(Object.values(groupMap(groupsOn(data.groups, today))))].filter(Boolean);
  const rank = (g) => (GROUP_PICK.indexOf(g) + 1 || 99);
  gs.sort((a, b) => rank(a) - rank(b));
  return gs.length ? gs.map((g) => ({ grp: g, name: g })) : (data.entries || []).length ? [{ grp: "", name: "Tekneler" }] : [];
}

// Telefonda alt şerit (Seyhun 2026-11-05): solda görüntü (Yayın = yayın odasının seçtiği, sonra grupların kamerası), sağda Sıralama,
// Sonuçlar, Rüzgâr, Parkur. Seçilen dolu; aynı düğmeye yeniden basınca yayının akışına döner. Geniş ekranda (TV) yok.
// Alt çubuk (Seyhun 2026-11-05 "kamera, konum, ekran gibi; parkur, rüzgâr, sıralama ayrı düğme; dokununca alttan yukarı açılsın,
// start alanına kadar gelsin"; örnek canli-tv/alt-cubuk-ornek.png onaylandı): tek sıra eşit düğme Kamera · Konum · Parkur · Rüzgâr ·
// Sıralama · Start (Start yalnız ana hesap). Dokunulanın içeriği çubuğun üstünde açılır, en çok süre kartının altına kadar; aynı düğme
// kapatır. Start penceresi (LiveStart) de aynı yerde (--vb-b, --vb-t). Yalnız telefon / dikey ekranda.
// Ekrandaki kendi videom (Seyhun 2026-11-06): ekranın düğmeleri kalkar, cihazın kendi video kontrolleri ve Kapat (LiveScreen .lv.mine)
// Kaynak seçimi (Seyhun 2026-11-06 "benim alanım ayrı, yayın alanı ayrı; yayın butonu ayrı olsun, benim manuel seçimim öncelikli";
// örnek canli-tv/kaynak-secimi/ornek.png onaylandı): çubuğun üstünde Benim | Yayın anahtarı ve "Ekranda: … ˄". Benim'de ekranda
// kendi seçimin (kamera, drone, telefon, grubun canlı konumu ya da kendi videon), seçmediysen yayınınki; Yayın'da izleyicilerin
// gördüğü. Seçim yalnız bu telefonda, yayına gitmez. "Ekranda"ya basınca "Ne izleyeyim?" paneli açılır (dikeyde alttan, yatayda
// sağdan kayarak); seçince kapanır. Alt çubukta yalnız Parkur · Rüzgâr · Sıralama · Video · Start; paneller açılıp kapanırken kayar.
const SHUT_MS = 190;

const FULL_VP = ["course", "wind", "rank", "prog", "ath"];

// Alt çubuğun simgeleri (Seyhun 2026-11-06 "butonları düzelt, daha güzel tasarım"): simge + kısa ad, Start mavi, Ayarlar yuvarlak çark
const bi = (d) => <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;

const BAR_ICON = {
  course: bi(<><path d="M5 20l4-14 6 8 4-9" /><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="14" r="1.6" /><circle cx="19" cy="5" r="1.6" /></>),
  rank: bi(<><path d="M5 20v-6M12 20V6M19 20v-9" /></>),
  prog: bi(<><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" /></>),
  ath: bi(<><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M3 19c.6-3 2.6-5 5-5s4.4 2 5 5M11 19c.6-3 2.6-5 5-5s4.4 2 5 5" /></>),
  vid: bi(<><rect x="3" y="6" width="13" height="12" rx="2.5" /><path d="M16 10.5l5-3v9l-5-3" /></>),
  start: bi(<><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4l2.5 2M10 2.5h4" /></>),
  mic: bi(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" /></>),
  gear: bi(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" /></>),
  now: bi(<><circle cx="12" cy="12" r="3" /><path d="M5.6 5.6a9 9 0 000 12.8M18.4 5.6a9 9 0 010 12.8" /></>),
  ev: bi(<><path d="M4 7h10M4 17h6M18 7h2M14 17h6" /><circle cx="16" cy="7" r="2" /><circle cx="12" cy="17" r="2" /></>),
  src: bi(<><rect x="3" y="5" width="18" height="12" rx="2.5" /><path d="M8 21h8M12 17v4" /></>),
  txt: bi(<><path d="M5 6h14M12 6v13M9 19h6" /></>),
};

export function ScView({ data, sel, mode, now, prog = [], cams, pos, cam, onCam, open, onOpen, rk = null, onFull, ctl = null, hide = false, onHide, label = "", boat = null, photos = [], defCam = "", onCards = null }) {
  const [crsView, setCrsView] = useState(null); // Parkur panelinde bakılan sınıf (null: o anki yarışın parkuru, "": herkes)
  const [crsOpen, setCrsOpen] = useState(false); // üstteki Parkur kutusuna dokununca açılan seçim alanı
  const [more, setMore] = useState(false); // ⋯ menüsü açık
  // üstte yazan parkur: o anki / sıradaki yarışın sınıfınınki, yoksa seçili
  const pkCls = (sel && data.rounds?.[sel.id]?.cls) || (data.plan?.order || [])[0]?.cls || "";
  const pkCard = pkCls ? cardFor(cleanCourse(data.course || {}), pkCls, "") : selCard(cleanCourse(data.course || {}));
  const ref = useRef(null);
  const [shut, setShut] = useState(""); // kapanırken kayan panel (animasyon bitince kalkar)
  const dragRef = useRef(null);
  const rr = sel && (sel.fin || mode === "between") ? raceRows(data, sel) : null;
  const res = !!rr?.rows.length;
  const rank = scBoards(data).length > 0;
  const wind = windAhead(data, now).length >= 2;
  const nowW = !!curWind(data, null, true, now);
  const course = !!courseSvg(data, sceneRoute(data, mode === "race" ? sel : null, true, mode === "race" ? "race" : "wait"));
  const all = sourcesOf(data.stream); // Yayın › kaynaklar: kendi verdiğin adla (Start kamerası, Drone…)
  const off = all.filter((x) => !x.url); // bağlantısı olmayan kaynak: soluk
  const picks = cams.length > 0 || pos.length > 0 || off.length > 0;
  // Program düğmesi (Seyhun 2026-11-07 "canlı sayfasında grupları görebilmeliyim, programı görebilmeliyim"): start sırası, talimattaki
  // program (plan.agenda) ve günün grupları (entries/list.groups; siteden ya da elle her eklenişte güncellenir)
  const pgDay = seeDay(data, now);
  const pgAg = agendaView(data.plan?.agenda, pgDay, new Date(now + 3 * 3600e3).toISOString().slice(11, 16));
  const ath = useMemo(() => scAth(data, pgDay), [data, pgDay]);
  const btns = [
    // Parkur ve rüzgâr tek düğme (Seyhun 2026-11-06): üstte şu anki ölçüm, ortada büyük parkur, altta beklenen rüzgâr
    (course || wind || nowW) && ["course", "Parkur ve rüzgâr"],
    // Sporcular (Seyhun 2026-11-09): Sıralama ve Gruplar tek düğme; genel sıra, bugünkü grup, puan, dokununca dereceler
    ath.length > 0 && ["ath", "Sonuçlar"],
    (prog.length > 0 || pgAg) && ["prog", "Program"],
  ].filter(Boolean);
  // Ekranda penceresinin sekmeleri (Seyhun 2026-11-06 "ekranda sekmesi karman çorman, daha organize"): Arka plan · Yayınlar · Konum · Videolarım
  const [sTab, setSTab] = useState("");
  // Yayınla aynı anahtarı (Seyhun 2026-11-06 "kocaman butona gerek yok, bir anahtar olsun"): açıkken ekran yayını izler, seçenekler gizli;
  // kapatınca sekmeler açılır, bir şey seçince kendi seçimin ekrana gelir. Kendi seçimin varken anahtar kapalı; açınca yayına döner.
  const synced = !cam;
  const [free, setFree] = useState(false);
  const sameOn = synced && !free;
  const flip = () => (sameOn ? (setFree(false), onCam(defCam || "")) : (setFree(false), setSTab(""), onCam("")));
  const tabNow = sTab || (cam.startsWith("ph:") ? "bg" : cam.startsWith("b:") ? "pos" : "yy");
  const sTabs = [["bg", "Arka plan"], ["yy", "Yayınlar"], pos.length ? ["pos", "Konum"] : null].filter(Boolean);
  // kendi fotoğrafım bu cihazda kalır (küçültülmüş JPEG)
  const [myPh, setMyPh] = useState(() => {
    try {
      return localStorage.getItem("canli-arka") || "";
    } catch {
      return "";
    }
  });
  const addPh = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const img = new Image();
    const u = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      const d = c.toDataURL("image/jpeg", 0.82);
      setMyPh(d);
      try {
        localStorage.setItem("canli-arka", d);
      } catch {}
      onCam(`ph:${d}`);
    };
    img.src = u;
  };
  const phList = [...(myPh ? [myPh] : []), ...photos];
  const bar = btns;
  // açık panelin yeri: çubuğun üstü (--vb-b, alttan) ile süre kartının altı (--vb-t, üstten) arası
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const root = document.documentElement;
    const set = () => {
      const r = el.getBoundingClientRect();
      const ck = el.closest(".sc")?.querySelector(".sc-ck")?.getBoundingClientRect();
      const em = parseFloat(getComputedStyle(el).fontSize) || 16;
      root.style.setProperty("--vb-b", `${Math.round(window.innerHeight - r.top + em * 0.5)}px`);
      root.style.setProperty("--vb-t", `${Math.round((ck ? ck.bottom : r.top / 3) + em * 0.6)}px`);
      // yatayda çubuk üstte ortada: altı (--vb-d) ve iki yandaki süre kartı / Canlı'ya değmeyecek genişlik (--vb-s)
      const tr = el.closest(".sc")?.querySelector(".sc-tr")?.getBoundingClientRect();
      root.style.setProperty("--vb-d", `${Math.round(r.bottom)}px`);
      root.style.setProperty("--vb-s", `${Math.round(Math.max(ck ? ck.right : 0, tr ? window.innerWidth - tr.left : 0) + em)}px`);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    const ck = el.closest(".sc")?.querySelector(".sc-ck");
    if (ck) ro.observe(ck);
    const tr = el.closest(".sc")?.querySelector(".sc-tr");
    if (tr) ro.observe(tr);
    window.addEventListener("resize", set);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", set);
    };
  }, [btns.length, hide, picks]);
  useEffect(() => {
    if (!shut) return undefined;
    const t = setTimeout(() => setShut(""), SHUT_MS);
    return () => clearTimeout(t);
  }, [shut]);
  // boşluğa dokununca kapat (Seyhun 2026-11-06 "herhangi bir yere tıklayınca da kapansın"): açık panel varken ekranda çubuğun dışına
  // dokunmak yalnız paneli kapatır (alttaki şeye tıklanmaz); ekranın dışındaki pencereler (ölçüm ekle vb.) etkilenmez
  const openK = btns.some(([k]) => k === open) || open === "src" ? open : "";
  useEffect(() => {
    if (!openK) return undefined;
    const down = (e) => {
      const el = ref.current;
      const sc = el?.closest(".lv") || el?.closest(".sc");
      if (!el || !sc || el.contains(e.target) || !sc.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const eat = (c) => (c.preventDefault(), c.stopPropagation());
      document.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", eat, { capture: true }), 600);
      setShut(openK);
      onOpen("");
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [openK, onOpen]);
  if (!btns.length && !picks) return null;
  const on = btns.some(([k]) => k === open) || (open === "src" && picks) ? open : "";
  const isOn = (k) => on === k;
  const close = () => {
    if (on) setShut(on);
    onOpen("");
  };
  // aşağı çekerek kapat (Seyhun 2026-11-06 "aşağı çekerek kapatabilelim"): panelin içi en üstteyken parmak 80 px'ten fazla inerse kapanır
  const drag = {
    onTouchStart: (e) => {
      const el = e.currentTarget;
      const sc = e.target.closest?.(".sc-vp, .sc-board, .gr-wc, [data-scroll]");
      const top = el.scrollTop <= 0 && (!sc || sc === el || sc.scrollTop <= 0);
      dragRef.current = top ? { y: e.touches[0].clientY, x: e.touches[0].clientX, d: 0 } : null;
    },
    onTouchMove: (e) => {
      const g = dragRef.current;
      if (!g) return;
      const d = e.touches[0].clientY - g.y;
      if (Math.abs(e.touches[0].clientX - g.x) > Math.abs(d) && g.d === 0) return (dragRef.current = null);
      g.d = Math.max(0, d);
      e.currentTarget.style.translate = g.d ? `0 ${g.d}px` : "";
      e.currentTarget.style.transition = "none";
    },
    onTouchEnd: (e) => {
      const g = dragRef.current;
      dragRef.current = null;
      const el = e.currentTarget;
      el.style.transition = "";
      el.style.translate = "";
      if (g && g.d > 80) close();
    },
  };
  // ⋯ (Seyhun 2026-11-13 "o butonlar hiç kullanışlı değil"): iPad yatayda çubuk altta tek sıra; Ekranda, Ayarlar ve Gizle bu menüde (sahne.css)
  const menu = [
    picks ? ["src", "Ekranda", label, () => tap("src")] : null,
    onHide ? ["hide", "Düğmeleri gizle", "", () => (onOpen(""), onHide(true))] : null,
  ].filter(Boolean);
  const tap = (k) => {
    if (on === k) return close();
    onOpen(k);
  };
  const pick = (k) => {
    // seçili olana yeniden dokununca kalkar (Seyhun 2026-11-06 "seçili bir kaynak varsa tekrar tıklandığında kaldırılmalı"): yayın kapalı fotoğrafa döner, pencere açık kalır
    if (k === cam) return (onCam(defCam || ""), setFree(true));
    onCam(k);
    setFree(false);
    close();
  };
  const panel = (k) =>
    k === "src" ? (
      <>
        <div className="sc-vph">
          <b>Ekranda</b>
          <label className="sc-sw">
            Yayınla aynı
            <input type="checkbox" role="switch" checked={sameOn} onChange={flip} />
            <i aria-hidden="true" />
          </label>
        </div>
        {sameOn ? null : (<>
        <div className="sc-vtabs" role="tablist">
          {sTabs.map(([t, n]) => (
            <button key={t} type="button" role="tab" aria-selected={tabNow === t} className={tabNow === t ? "on" : ""} onClick={() => setSTab(t)}>
              {n}
            </button>
          ))}
        </div>
        {tabNow === "bg" ? (
          <>
            <div className="sc-vph2">
              {phList.map((u, i) => (
                <button key={`${i}${u.slice(-24)}`} type="button" className={`sc-vph1${cam === `ph:${u}` ? " on" : ""}`} aria-pressed={cam === `ph:${u}`} aria-label="Arka plan fotoğrafı" style={{ backgroundImage: `url(${u})` }} onClick={() => pick(`ph:${u}`)} />
              ))}
              <label className="sc-vph1 add">
                + Fotoğraf
                <input type="file" accept="image/*" onChange={addPh} hidden />
              </label>
            </div>
          </>
        ) : tabNow === "pos" ? (
          <>
            <div className="sc-vg">
              {pos.map((x) => (
                <button key={x.grp || "t"} type="button" className={`sc-vt${cam === `b:${x.grp}` ? " on" : ""}`} aria-pressed={cam === `b:${x.grp}`} onClick={() => pick(`b:${x.grp}`)}>
                  {x.grp ? <i style={{ background: groupColor(x.grp) || "#ffd23f" }} aria-hidden="true" /> : null}
                  {x.name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
        {/* kategoriler (Seyhun 2026-11-06): Canlı yayınlar, Kanalımdaki canlılar, Etraftaki kameralar, YouTube videoları; boş olan görünmez */}
        {SRC_CATS.map(([c, title]) => {
          const list = all.filter((x) => srcCat(x) === c);
          if (!list.length) return null;
          return (
            <Fragment key={c}>
              <div className="sc-vshr">
                <h4 className="sc-vsh">{title}</h4>
              </div>
              {list.length ? <div className="sc-vg">
                {list.map((x) => {
                  const grp = cams.find((y) => y.src === x.id)?.grp || "";
                  // önizleme kartı (Seyhun 2026-11-06 "yazı küçük ve ince, asıl görüntüyü, önizlemeyi gösterelim"): YouTube küçük resmi, altında ince ad
                  const yid = ytId(x.url);
                  const th = (
                    <span className="sc-vth">
                      {/* eslint-disable-next-line @next/next/no-img-element -- YouTube küçük resmi */}
                      {yid ? <img src={`https://i.ytimg.com/vi/${yid}/mqdefault.jpg`} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} /> : null}
                    </span>
                  );
                  const nm = (
                    <span className="sc-vtn">
                      {grp ? <i style={{ background: groupColor(grp) || "#ffd23f" }} aria-hidden="true" /> : null}
                      <span>{x.name}</span>
                      {x.url ? null : <small>bağlı değil</small>}
                    </span>
                  );
                  return x.url ? (
                    <button key={x.id} type="button" className={`sc-vt pv${cam === x.id ? " on" : ""}`} aria-pressed={cam === x.id} onClick={() => pick(x.id)}>
                      {th}
                      {nm}
                    </button>
                  ) : (
                    <span key={x.id} className="sc-vt pv off">
                      {th}
                      {nm}
                    </span>
                  );
                })}
              </div> : null}
            </Fragment>
          );
        })}
          </>
        )}
        </>)}
      </>
    ) : k === "prog" ? (
      // günün programı (Seyhun 2026-11-06 "varsa program butonumuzda olsun"): biten soluk, süren mavi, sıradaki sarı
      <ScProgPanel prog={prog} ag={pgAg} />
    ) : k === "ath" ? (
      <ScAthPanel data={data} ath={ath} day={pgDay} res={res} onFull={onFull} />
    ) : k === "course" ? (
      <>
        <ScWindNow data={data} now={now} pk={course || onCards ? { name: (CARD_TYPES[pkCard.type] || "").split(" ")[0], open: crsOpen, onTap: onCards ? () => (setCrsOpen(!crsOpen), setCrsView(null)) : null } : null} />
        {crsOpen && onCards ? <ScCrsPick data={data} view={crsView ?? ""} onView={setCrsView} onCards={onCards} onClose={() => (setCrsOpen(false), setCrsView(null))} /> : null}
        {course ? <ScCourseDrop data={data} sel={sel} mode={mode} bare view={crsOpen ? crsView : null} /> : <p className="sc-vno">Parkur yok</p>}
        <ScWindDay data={data} now={now} />
      </>
    ) : k === "rank" ? (
      <>
        {rank ? <div className="sc-ckx rk"><Sc03 data={data} sel={sel} mode={mode} now={now} onFull={onFull} ctl={rk} /></div> : null}
        {res ? (
          <button type="button" className="sc-vadd" onClick={() => onFull("race")}>
            Yarışın sonuçları
          </button>
        ) : null}
      </>
    ) : null;
  const body = on ? panel(on) : null;
  const gone = !on && shut ? panel(shut) : null; // kapanış animasyonu
  // Gizle (Seyhun 2026-11-05 "arka planda video varken alt butonlar çok yer kaplıyor"): yalnız küçük "Düğmeler" kalır
  if (boat)
    return (
      <nav className="sc-vb bar bt" ref={ref} aria-label="Tekne konumu">
        <div className="sc-btop">
          <button type="button" className="sc-bx" aria-label="Kapat" onClick={boat.onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
          </button>
        </div>
        {ctl}
      </nav>
    );
  if (hide)
    return (
      <nav className="sc-vb bar hid" ref={ref} aria-label="İzleyici seçimi">
        <button type="button" className="sc-vshow" aria-label="Düğmeleri göster" onClick={() => onHide?.(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </nav>
    );
  return (
    <nav className={`sc-vb bar${picks ? " pk" : ""}`} ref={ref} aria-label="İzleyici seçimi">
      {/* Parkur, Rüzgâr, Sıralama, Program telefonda ve iPad'de tam ekran, tek X ile kapanır (Seyhun 2026-11-06; web ve Mac'te eskisi gibi) */}
      {body ? (
        <div className={`sc-vp ${on}${FULL_VP.includes(on) ? " full" : ""}`} {...drag}>
          {FULL_VP.includes(on) ? (
            <button type="button" className="sc-vpx" aria-label="Kapat" onClick={close}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
            </button>
          ) : null}
          {body}
        </div>
      ) : gone ? <div className={`sc-vp ${shut} out`} aria-hidden="true" inert>{gone}</div> : null}
      {!body && ctl ? ctl : null}
      {!body && !ctl ? <ScOurs ath={ath} onTap={() => tap("ath")} /> : null}
      <div className="sc-vrow">
        {picks || onHide ? (
          <div className="sc-vtop">
            {picks ? (
              <>
                <button type="button" className={`sc-now${on === "src" ? " on" : ""}`} aria-expanded={on === "src"} onClick={() => tap("src")}>
                  <span>Ekranda</span>
                  <b>{label}</b>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </>
            ) : null}
            {onHide && !body && !bar.length ? (
              <button type="button" className="sc-vhide" aria-label="Düğmeleri gizle" onClick={() => (onOpen(""), onHide(true))}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            ) : null}
          </div>
        ) : null}
        {bar.length ? (
          <div className="sc-vr2">
            {bar.map(([k, l]) => (
              <button key={k} type="button" data-k={k} className={isOn(k) ? "on" : ""} aria-pressed={isOn(k)} onClick={() => tap(k)}>
                {BAR_ICON[k] || null}
                <span>{k === "course" ? "Parkur" : l}</span>
              </button>
            ))}
            {onHide && !body ? (
              <button type="button" className="gear hide" aria-label="Düğmeleri gizle" onClick={() => (onOpen(""), onHide(true))}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            ) : null}
          </div>
        ) : null}
        {menu.length ? (
          <div className={`sc-vmenu${more ? " on" : ""}`}>
            <button type="button" className="sc-vmb" aria-label="Daha fazla" aria-expanded={more} onClick={() => setMore(!more)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg>
            </button>
            {more ? (
              <div className="sc-vmp" role="menu">
                {menu.map(([k, n, v, go]) => (
                  <button key={k} type="button" role="menuitem" onClick={() => (setMore(false), go())}>
                    <span>{n}</span>
                    {v ? <small>{v}</small> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </nav>
  );
}

export function scPick({ data, sel, entry, cs, prog, today, now, mode, seqMode, fsLast }) {
  // Start öncesi: turuncu bayrak çekili ya da start'a 10 dk'dan az; Yayın'dan elle seçilen evre (courseShow.evre) üstüne yazar
  const soon = mode === "wait" && (orangeUp(data.plan, today) || (cs.rem != null && cs.rem > 0 && cs.rem <= 600));
  const vd = mode === "wait" || mode === "between" ? voidLast(data, today, now) : null;
  const evre = evreOf(mode, seqMode, soon, cleanCourseShow(data.courseShow).evre, { fs: /genel/i.test(vd?.void || ""), aban: /abandone|iptal/i.test(vd?.void || "") });
  const sd = { ...data, screen: evreScreen(data.screen, data.courseShow, evre) };
  const vid = ["live", "drone", "src", "rec", "boats"].includes(sd.screen?.kind);
  const t = scTime({ data: sd, sel, entry, cs, prog, today, now, mode, seqMode, fsLast });
  const ap = evre === "ap";
  const route = sceneRoute(sd, mode === "race" ? sel : null, true, mode === "race" ? "race" : "wait");
  const has = {
    video: vid || evre === "start" || evre === "race",
    time: !(ap && t.tx),
    prog: prog.some((x) => x.state !== "done"),
    wind: !!curWind(sd, null, true, now) || windAhead(sd, now).length >= 2,
    course: !!courseSvg(sd, route),
    rank: mode === "between" || scBoards(sd).length > 0,
    next: true,
  };
  const p = showPlan({ show: sd.courseShow, evre, has, now, dwell: { rank: sc03Len(sd, sel, mode), course: SCENE_T + 2 } });
  // kendiliğinden olacak evre (Yayın masası "elle seçildi · kendiliğinden … olurdu")
  const auto = evreOf(mode, seqMode, soon, "", { fs: /genel/i.test(vd?.void || ""), aban: /abandone|iptal/i.test(vd?.void || "") });
  return { ...p, sd, vid, evre, auto, has, sc: itemScene(p.item, sd.screen?.kind === "rec") };
}

export function Sahne({ data, sel, entry, cs, prog, today, now, mode, seqMode, fsLast, sc, item = "", evre = "", onFull, bar = null, view = "", rk = null, past = false, still = false, onAth = null }) {
  const back = useInAppBack(); // uygulama içinden açıldıysa yarış adının başında geri oku
  // izleyicinin açtığı Rüzgâr / Sıralama / Parkur (Seyhun 2026-11-05 "yukarıdan açılsın"): süre kartının altından açılır, sahne değişmez
  const drop =
    view === "wind" ? <ScWindDrop data={data} now={now} at={(prog || []).find((x) => x.state === "next")?.at || ""} />
    : view === "rank" ? <div className="sc-ckx rk"><Sc03 data={data} sel={sel} mode={mode} now={now} onFull={onFull} ctl={rk} /></div>
    : view === "course" ? <ScCourseDrop data={data} sel={sel} mode={mode} />
    : null;
  const plan = data.plan;
  const r = data.race || {};
  const t = scTime({ data, sel, entry, cs, prog, today, now, mode, seqMode, fsLast });
  // Tehir (Seyhun 2026-11-04 "ortada kocaman değil, saatin altında; karada çekildiyse bütün gruplar için; ortada parkur, sıralama, rüzgâr devam")
  const ap = mode === "ap" || (mode === "seq" && seqMode === "ap");
  const lock = !ap && (mode === "seq" || t.tone === "r");
  // start dizisinde ve yarışta yarışın kartı sağ üstte (Görüntü; yarışta Program / Rüzgâr ortadayken de)
  // süre kartı her evrede Canlı'nın altında (ortadaki 01 Süre kartı ekrandayken yok, aynı bilgi iki yerde olmasın); tehirde rozet (ScAp)
  // TV düzeni: süre kartı hep sağ üstte; ortadaki "Süre" öğesi ayrıca bir şey göstermez (ortası görüntüye kalır)
  const colCard = !ap;
  const body =
    sc === "01" && item === "time" && !ap ? null
    : sc === "01" ? <Sc01 t={t} data={data} prog={prog} now={now} today={today} lock={lock} ap={ap} only={["time", "prog", "wind"].includes(item) ? item : ""} />
    : sc === "02" ? (colCard ? null : <Sc02 t={ap ? null : t} data={data} sel={sel} mode={mode} now={now} today={today} />)
    : sc === "03" ? <Sc03 data={data} sel={sel} mode={mode} now={now} onFull={onFull} ctl={rk} />
    : sc === "04" ? <Sc04 data={data} />
    : sc === "05" ? <Sc05 data={data} sel={sel} mode={mode} now={now} />
    : <Sc06 data={data} prog={prog} now={now} today={today} />;
  const live = !past && mode !== "none" && plan.status !== "done"; // geçmiş yarışta (?y=) Canlı rozeti yok
  // Evre bandı (Seyhun 2026-11-04 "TV show kıvamında; geçişler"): evre değişince altta 3 sn evrenin adı (sayfa ilk açılışında yok)
  const [bump, setBump] = useState({ e: evre, t: 0 });
  if (bump.e !== evre) setBump({ e: evre, t: now });
  const bumpOn = bump.t > 0 && now - bump.t < 3200;
  // Sol alt liste tek kural (Seyhun 2026-11-04 "hangi durumda ne zaman gösteriliyor, karışıklık var"): süre kartındaki grubun listesi;
  // start öncesinden yarış bitene kadar (tehir dahil) her öğede yerinde, yalnız ortada genel sıralama ya da parkur (sol yarıyı kaplar) varken yok; yarış öncesi ve sonrası yok
  // Yayın › Ekran'da evre başına seçilir (Grup ve sıra / Genel ilk 10 / Yok)
  const side = cleanCourseShow(data.courseShow).ev[evre]?.side || "off";
  const listOn = side !== "off" && sc !== "03" && sc !== "05";
  // canlı konumda bir grubun tekneleri ekrandayken (Seyhun 2026-11-04 "grubu gösterirken genel sıralamayı da solda altta"): sol altta o grubun
  // tekneleri ve genel sıralamadaki yerleri (Grup ve sıra; evrede Yok seçiliyse de)
  const bgrp = data.screen?.kind === "boats" ? data.screen.grp || "" : "";
  const bside = bgrp && sc !== "03" && sc !== "05";
  const lwho = bgrp ? { name: "", grp: bgrp, cls: (data.plan?.sets || []).find((x) => (x.grps || []).includes(bgrp))?.cls || t.who?.cls || entry?.cls || "" } : t.who || gWho(entry);
  // ekrandaki görüntünün grubu (yalnız video gösterilirken; tekrar ve tekne haritası değil)
  const liveGrps = (data.starts || []).filter((x) => x.day === today && !x.void && !x.fin).map((x) => x.grp || data.rounds?.[x.id]?.grp || "");
  const vEntry = { ...entry, cls: entry?.cls || "", grp: entry?.grp || sel?.grp || "" };
  const autoRep = !bgrp && autoOn(data, true, vEntry, today);
  const vOn = (mode === "seq" || mode === "race") && !!liveUrl(screenUrl(data.screen, data.stream), data.screen, data.stream, data.camBy, vEntry);
  const vgrp = vOn ? videoGroup(data.screen, data.stream, data.camBy, vEntry, liveGrps) : "";
  return (
    <div className={`sc s${sc}${bar ? " own" : ""}`} data-scene={sc}>
      <div className="sc-body" key={sc}>
        {body}
      </div>
      {still && bar ? <ScPano data={data} t={t} prog={prog} today={today} now={now} onAth={onAth} /> : null}
      <ScTop rep={sc === "04"} on={live || sc === "04"} grp={vgrp || bgrp} auto={autoRep} logo={bar ? { back } : null} card={colCard ? <ScClock t={t} data={data} sel={sel} mode={mode} now={now} today={today} noWind={still || (sc === "01" && item === "wind")} drop={drop} /> : null}>
        {mode === "seq" || mode === "race" ? <ScOthers data={data} sel={sel} today={today} now={now} /> : null}
        {bside ? <ScGroup key={bgrp} data={data} who={lwho} today={today} now={now} slim /> : listOn ? side === "gen" || (!lwho?.grp && mode !== "race" && scBoards(data).length) ? <ScGen data={data} who={lwho} now={now} onFull={onFull} /> : <ScFleet data={data} sel={sel} mode={mode} now={now} who={lwho} today={today} onFull={onFull} /> : null}
      </ScTop>
      {bumpOn ? (
        <div className="sc-bump" key={bump.t} aria-hidden="true">
          <i />
          <b>{EVRE_NAME[evre] || ""}</b>
        </div>
      ) : null}
      {ap && sc !== "04" ? <ScAp t={t} plan={plan} seq={mode === "seq"} /> : null}
      {/* uygulama içinde yarış adı ve alttaki logo yok (Seyhun 2026-11-06 "ekranı iyi kullanamıyoruz"): düğmeler en altta */}
      {bar ? null : <div className="sc-name">
        {back ? (
          <button type="button" className="sc-back" aria-label="Geri" onClick={back}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : null}
        <div className="sc-nt">
          <b className={(plan.title || r.name || "").length > 22 ? "lg" : ""}>{plan.title || r.name || "Yarış"}</b>
          {plan.sub ? <small>{plan.sub}</small> : null}
        </div>
        {/* Seyhun 2026-11-06 "Velora'nın alttaki beyaz kısmı yavaşça kırmızılaşıp beyazlaşsın": canlı işareti bu */}
        <span className={`sc-vl${live && sc !== "04" ? " live" : ""}`} {...(live && sc !== "04" ? { role: "img", "aria-label": "Canlı" } : {})}>
          <VeloraGlyph size={40} />
          <small>Velora</small>
        </span>
      </div>}
      {bar}
    </div>
  );
}

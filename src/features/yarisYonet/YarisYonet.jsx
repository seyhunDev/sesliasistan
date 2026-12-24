"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BackLink } from "@/components/ui/BackLink";
import { useRouter, useSearchParams } from "next/navigation";
import { BackButton } from "@/components/ui/BackButton";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { useData } from "@/features/data/DataProvider";
import { AccessSheet } from "@/features/athletes/AccessSheet";
import { createAthlete, loadAthletes } from "@/features/athletes/data";
import { isPast } from "@/features/athletes/RaceList";
import { loadRaces, saveRaceResults } from "@/features/athletes/races";
import { clearStarts, dropSheetDoc, loadRoundsOf, loadSheets, saveRounds } from "@/features/athletes/raceLiveStore";
import { PenSheet } from "@/features/broadcast/PenSheet";
import { YarisKontrol } from "./YarisKontrol";
import { useSaha } from "./useSaha";
import { takipForget, useTakip } from "@/features/liveScreen/Takip";
import { TekneMap } from "@/features/bilgi/TekneMap";
import { poolAdd, poolDropRace, poolOnce } from "@/features/havuz/havuz";
import { nameKey } from "@/lib/havuz";

import { liveHead } from "@/features/liveScreen/fonts";
import { EntriesView } from "@/features/rounds/EntriesView";
import { bagla, dropEntries, dropGroups, loadEntryDoc, readEntryFile, saveEntries, saveGroups } from "@/features/rounds/roundsStore";
import { cleanStarts, raceName } from "@/lib/raceLive";
import { PEN_NAME, cezaList } from "@/lib/raceRounds";
import { FLEETS, GROUP_PICK, cleanGroups, dayGroups, fleetOf, groupColor, groupMap, groupsOn } from "@/lib/roundScore";
import { mergeEntries, sailOf } from "@/lib/roundSay";
import { classGroups } from "@/lib/fleetSplit";
import { GrupSor } from "@/features/rounds/GrupSor";
import { todayStr } from "@/lib/utils/format";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import "@/features/bilgi/bilgi.css";
import "./yaris.css";

const bagli = new Set(); // bu oturumda bağı kurulan yarışlar (eski listeler için bir kez)

// Yarış Yönet (Seyhun 2026-12-07, örnek VhHRMZDj1XQdzAsC8bnFGf "Yap"): yarış detayının altındaki "Yarışı yönet" ile açılan ayrı sayfa,
// yalnız Seyhun. Üç sekme aynı yerde: Yönet (grup kareleri; süre, bayrak, ceza, dönüş, bitiş sıradaki parçada), Gruplar (gün gün, grup
// listesi PDF'i), Cezalar (aramalı, yarış yarış). Ana düğme her sekmede en altta. Veri yarış detayı ve Yayın ile aynı
// (orgs/{org}/raceLive/{yarış}: kayıt listesi + günün grupları entries/list, startlar ve cezalar canlı kayıtta).
// Karede dokununca grubu değişir ve uygulamaya eklenir: sporcularını eklediğin yöntemin aynısı (AccessSheet); kulübün sporcusu değilse
// önce pasif sporcu kaydı (yoklama ve aidata girmez).
const NONE = "";
const short = (c) => String(c || "").replace(/^optimist\b/i, "Opt");
const title = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("tr-TR"));
const AY = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const dayLbl = (d) => `${+d.slice(8)} ${AY[+d.slice(5, 7) - 1]}`;
const addDay = (d, n) => new Date(Date.parse(`${d}T12:00`) + n * 864e5).toLocaleDateString("sv-SE");
// Yarışın günleri (başlangıç → bitiş, en çok 10)
const raceDays = (r) => {
  const out = [];
  for (let d = r.startDate; d && d <= (r.endDate || r.startDate) && out.length < 10; d = addDay(d, 1)) out.push(d);
  return out;
};
const gunText = (r, today) => {
  if (!r?.startDate) return "";
  const n = Math.round((Date.parse(`${today}T12:00`) - Date.parse(`${r.startDate}T12:00`)) / 864e5);
  if (r.endDate && today > r.endDate) return "bitti";
  return n < 0 ? (n === -1 ? "yarın" : `${-n} gün sonra`) : `${n + 1}. gün`;
};

export function YarisYonet() {
  const { profile } = useAuth();
  const orgId = profile?.orgId || "";
  const owner = profile?.role === "owner" && isVeloraAdmin(profile?.email); // yalnız Seyhun; diğer antrenörlere Yarış Takip
  const q = useSearchParams();
  const router = useRouter();
  const today = todayStr();
  const want = (q.get("r") || "").replace(/[^\w-]/g, "");
  const [races, setRaces] = useState(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [tab, setTab] = useState("yonet");
  const [rev, setRev] = useState(0);
  const ask = useConfirm();
  const toast = useToast();
  // Denemeleri sil (Seyhun 2026-12-07 "denemeler yapıyorum, eklediklerimi silebilmeliyim"): her biri ayrı, onaylı
  const dropResults = async () => {
    for (const x of await loadSheets(orgId, race.id).catch(() => [])) await dropSheetDoc(orgId, race.id, x.id);
    await saveRaceResults(orgId, race.id, null);
  };
  const dropAll = async () => {
    await Promise.all([dropEntries(orgId, race.id), clearStarts(orgId, race.id), dropResults()]);
    await poolDropRace(race.id).catch(() => null);
  };
  const wipe = (title, text, job) => {
    setMore(false);
    ask({
      title,
      text,
      run: async () => {
        try {
          await job();
          setRev((n) => n + 1);
          toast("Silindi");
        } catch (e) {
          toast("Silinemedi. İnterneti kontrol et.");
          throw e;
        }
      },
    });
  };

  useEffect(() => {
    if (!owner || !orgId) return;
    let on = true;
    loadRaces(orgId).then(
      // Yaklaşan ve süren yarışlar; yarış detayından (?r=) geçmiş bir yarış da açılır
      (l) => on && setRaces(l.filter((r) => r.startDate && (!isPast(r) || r.id === want)).sort((a, b) => a.startDate.localeCompare(b.startDate))),
      () => on && setRaces([]),
    );
    return () => {
      on = false;
    };
  }, [owner, orgId, want]);

  const race = races ? races.find((r) => r.id === want) || races.find((r) => r.startDate <= today) || races[0] || null : null;
  const live = race && race.startDate <= today && (race.endDate || race.startDate) >= today;

  return (
    <main className={`sahne-pg yy dz dzp ${liveHead.variable}`}>
      <header className="yy-hd">
        <BackLink href={race ? `/athletes/races/${race.id}` : "/"} className="yy-exit" data-press>
          Çıkış
        </BackLink>
        <button type="button" className="yy-tt" onClick={() => races?.length > 1 && setPickOpen(true)} data-press>
          <b>{race?.name || "Yarış Yönet"}</b>
          <small className={live ? "yy-live" : ""}>
            {race ? gunText(race, today) : "Yarış Yönet"}
            {races?.length > 1 && " ▾"}
          </small>
        </button>
        {race && (
          <button type="button" className="yy-more" aria-label="Yarış ayarları" onClick={() => setMore(true)} data-press>
            <Icon name="more" className="size-5" />
          </button>
        )}
      </header>
      {!owner ? (
        <p className="yy-empty">Yarış Yönet yalnız yarışı yöneten hesapta açılır.</p>
      ) : !races ? (
        <Skel />
      ) : !race ? (
        <p className="yy-empty">Yaklaşan yarış yok.</p>
      ) : (
        <>
          <div className="yy-seg" role="tablist" aria-label="Yarış Yönet">
            {[
              ["yonet", "Yönet"],
              ["grup", "Gruplar"],
              ["ceza", "Cezalar"],
            ].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-press>
                {l}
              </button>
            ))}
          </div>
          <Race key={`${race.id}:${rev}`} orgId={orgId} race={race} today={today} tab={tab} />
        </>
      )}
      <Sheet open={more} onClose={() => setMore(false)} title="Yarış">
        {race && (
          <div className="yy-list">
            <TakipAc raceId={race.id} />
            {[
              [`/athletes/races/${race.id}/sonuclar`, "Sonuçlar"],
              [`/athletes/races/${race.id}`, "Yarış sayfası"],
              ["/parkur", "Parkur kur (Beta)"], // kendi giden şamandıralar (Seyhun 2026-12-24: yarışta; antrenmanda Yönet › Parkur)
            ].map(([h, l]) => (
              <Link key={h} href={h} className="yy-row" data-press>
                <span className="yy-n">{l}</span>
                <span className="yy-ch">›</span>
              </Link>
            ))}
            <p className="yy-sec">Denemeleri sil</p>
            <button type="button" className="yy-row yy-del" onClick={() => wipe("Bu yarışla ilgili her şey silinsin mi?", "Sporcu listesi, gruplar, startlar, dönüşler, bitişler, cezalar ve sonuçlar silinir. Yarışın kendisi kalır.", () => dropAll())} data-press>
              <span className="yy-n">Hepsini sil</span>
            </button>
            <button type="button" className="yy-row yy-del" onClick={() => wipe("Sporcu listesi silinsin mi?", "Kayıt listesi ve bütün günlerin grupları silinir.", () => Promise.all([dropEntries(orgId, race.id), poolDropRace(race.id).catch(() => null)]))} data-press>
              <span className="yy-n">Sporcu listesini sil</span>
            </button>
            <button type="button" className="yy-row yy-del" onClick={() => wipe("Bütün gruplar silinsin mi?", "Bütün günlerin grup listeleri silinir. Kayıt listesi kalır.", () => dropGroups(orgId, race.id))} data-press>
              <span className="yy-n">Grupları sil</span>
            </button>
            <button type="button" className="yy-row yy-del" onClick={() => wipe("Yarışlar silinsin mi?", "Verilen startlar, dönüşler, bitişler ve cezalar silinir. Gruplar kalır.", () => clearStarts(orgId, race.id))} data-press>
              <span className="yy-n">Yarışları ve cezaları sil</span>
            </button>
            <button
              type="button"
              className="yy-row yy-del"
              onClick={() =>
                wipe("Sonuçlar silinsin mi?", "Yüklenen sonuç listeleri ve sporcuların sıraları silinir.", dropResults)
              }
              data-press
            >
              <span className="yy-n">Sonuçları sil</span>
            </button>
          </div>
        )}
      </Sheet>
      <Sheet open={pickOpen} onClose={() => setPickOpen(false)} title="Yarış">
        <div className="yy-list">
          {(races || []).map((r) => (
            <button key={r.id} type="button" className="yy-row" data-on={r.id === race?.id ? "1" : undefined} onClick={() => (setPickOpen(false), router.replace(`/yaris?r=${r.id}`))} data-press>
              <span className="yy-n">{r.name || "Yarış"}</span>
              <span className="yy-s">{gunText(r, today)}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}

function Skel() {
  return (
    <div className="yy-sk" aria-label="Yükleniyor">
      <i />
      <i />
      <i />
    </div>
  );
}

// Bir yarışın verisi: kayıt listesi + gruplar, canlı kayıt (startlar, cezalar), kulübün sporcuları; üç sekme bunu paylaşır
function Race({ orgId, race, today, tab }) {
  const toast = useToast();
  const { members } = useData();
  const days = useMemo(() => raceDays(race), [race]);
  const [d, setD] = useState(null); // { rows, groups }
  const [L, setL] = useState(null); // canlı kayıt { starts, rounds }
  const [ath, setAth] = useState([]);
  const [list, setList] = useState(false);
  const [acc, setAcc] = useState(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let on = true;
    loadEntryDoc(orgId, race.id).then(
      (x) => {
        if (!on) return;
        setD(x);
        if (x.rows.length) poolOnce(race.id, x.rows);
        // Bu sistemden önce yüklenmiş liste: bağ (races/{id}.listeIds) oturumda bir kez kurulur (sonrası liste kaydedilince)
        if (x.rows.length && !bagli.has(race.id)) bagli.add(race.id) && bagla(race.id);
      },
      () => on && setD({ rows: [], groups: {} }),
    );
    loadRoundsOf(orgId, race.id).then(
      (x) => on && setL(x),
      () => on && setL({ starts: [], rounds: {} }),
    );
    loadAthletes().then(
      (x) => on && setAth(x.athletes),
      () => {},
    );
    // Asistanla gruplanınca ("bu yarışta Optimist, Junior, Bambino olacak") liste yeniden okunur
    const again = (e) => e.detail?.id === race.id && loadEntryDoc(orgId, race.id).then((x) => on && setD(x), () => {});
    window.addEventListener("sa-yaris-gruplar", again);
    return () => {
      on = false;
      window.removeEventListener("sa-yaris-gruplar", again);
    };
  }, [orgId, race.id]);

  const rows = useMemo(() => d?.rows || [], [d]);
  // Listedeki sporcu ↔ uygulamadaki sporcu: yelken no değil ad (Seyhun 2026-12-07 "numaraları değil ismi önemli"; sunucu tarafı lib/server/yarisBag.js)
  const byName = useMemo(() => new Map(ath.map((a) => [nameKey(a.studentName || ""), a]).filter(([k]) => k.length >= 3)), [ath]);
  const nameBySail = useMemo(() => new Map(rows.map((r) => [r.sail, r.name])), [rows]);
  const athOf = (r) => byName.get(nameKey(r?.name || nameBySail.get(r?.sail) || "")) || null;
  const linked = useMemo(() => new Set(members.filter((m) => m.athleteId && m.account !== false && m.status !== "left").map((m) => m.athleteId)), [members]);
  const inApp = (sail) => {
    const a = athOf({ sail });
    return !!a && linked.has(a.id);
  };

  const writeDay = async (day, next) => {
    await saveGroups(orgId, race.id, day, next);
    setD((x) => ({ ...x, groups: { ...x.groups, ...cleanGroups({ [day]: next }) } }));
  };
  const addApp = async (r) => {
    let a = athOf(r);
    if (!a) {
      setBusy(r.sail);
      try {
        const name = title(r.name) || `Yelken ${r.sail}`;
        const id = await createAthlete({ studentName: name, sailNo: r.sail, status: "passive", studentGender: r.sex === "K" ? "Kız" : r.sex === "E" ? "Erkek" : "", raceClub: r.club || "" });
        const x = await loadAthletes({ fresh: true });
        setAth(x.athletes);
        a = x.athletes.find((y) => y.id === id) || { id, studentName: name, sailNo: r.sail };
      } catch (e) {
        setBusy("");
        return toast(e?.message || "Eklenemedi");
      }
      setBusy("");
    }
    setAcc(a);
  };

  if (list)
    return (
      <div className="yy-entries">
        <EntriesView
          onClose={() => setList(false)}
          orgId={orgId}
          raceId={race.id}
          rows={rows}
          setRows={(rs) => setD((x) => ({ ...x, rows: typeof rs === "function" ? rs(x.rows) : rs }))}
          groups={d?.groups || {}}
          setGroups={(f) => setD((x) => ({ ...x, groups: typeof f === "function" ? f(x.groups) : f }))}
        />
      </div>
    );
  if (!d) return <Skel />;

  const common = { orgId, race, today, days, rows, d, setD, writeDay, inApp, onList: () => setList(true) };
  return (
    <>
      {tab === "yonet" && <Yonet {...common} onApp={(r) => busy !== r.sail && addApp(r)} />}
      {tab === "grup" && <Gruplar {...common} />}
      {tab === "ceza" && <Cezalar {...common} L={L} setL={setL} />}
      <AccessSheet key={acc?.id || "-"} open={!!acc} onClose={() => setAcc(null)} athletes={acc ? [acc] : []} />
    </>
  );
}

// Grupların sırası: Sarı, Mavi, Kırmızı… sonra diğerleri, en sonda grupsuz
const gOrder = (g) => (g === NONE ? 99 : GROUP_PICK.indexOf(g) >= 0 ? GROUP_PICK.indexOf(g) : FLEETS.findIndex(([n]) => n === g) >= 0 ? 30 + FLEETS.findIndex(([n]) => n === g) : 50);
function chipsOf(rows, gm) {
  const m = new Map();
  for (const r of rows) {
    const g = gm[r.sail] || NONE;
    const c = m.get(g) || { g, n: 0, cls: {} };
    c.n++;
    c.cls[r.cls] = (c.cls[r.cls] || 0) + 1;
    m.set(g, c);
  }
  return [...m.values()].sort((a, b) => gOrder(a.g) - gOrder(b.g)).map((c) => ({ ...c, top: Object.entries(c.cls).sort((a, b) => b[1] - a[1])[0]?.[0] || "" }));
}

// Yönet: grubun yarışmacıları kare kare (soluk = uygulaması yok). Süre, bayraklar, ceza, dönüş, bitiş sıradaki parçada alta gelir.
function Yonet({ orgId, race, today, rows, d, writeDay, inApp, onApp, onList }) {
  const [sel, setSel] = useState(null);
  const [st, setSt] = useState({ fin: {}, pen: {}, sb: {}, sbN: {} });
  const [row, setRow] = useState(null);
  const [whoS, setWho] = useState("");
  const [view, setView] = useState("kare");
  const [q, setQ] = useState("");
  const dayList = useMemo(() => groupsOn(d.groups, today), [d, today]);
  const gm = useMemo(() => groupMap(dayList), [dayList]);
  const classes = [...new Set(rows.map((r) => r.cls))];
  const many = classes.length > 1;
  const chips = useMemo(() => chipsOf(rows, gm), [rows, gm]);
  const cur = chips.find((c) => c.g === sel) || chips[0];
  const label = (c) => `${many && c.g !== NONE && !fleetOf(c.g) ? `${short(c.top)} ` : ""}${c.g || "Grupsuz"}`;
  const shown = cur ? rows.filter((r) => (gm[r.sail] || NONE) === cur.g).sort((a, b) => Number(a.sail) - Number(b.sail)) : [];
  // Hepsiyle konuş: bu yarışın kanaldaki bütün sporcuları
  const saha = useSaha({ raceName: race.name || "", sails: rows.map((r) => r.sail), grpName: "", rows });
  // Ara (Seyhun 2026-12-07 "sporcu arayabilmeliyim, kareler ve haritada"): numara ya da ad; bugünkü tüm gruplarda
  const qk = q.trim().toLocaleLowerCase("tr");
  const qd = qk.replace(/\D/g, "");
  const found = qk ? rows.filter((r) => (qd && String(r.sail).includes(qd)) || title(r.name).toLocaleLowerCase("tr").includes(qk) || String(r.club || "").toLocaleLowerCase("tr").includes(qk)).sort((a, b) => Number(a.sail) - Number(b.sail)) : null;
  // Sporcular (Seyhun 2026-12-10 "konuşma ayrı bir buton ile açılmalı, önce online olanlar, Hepsiyle konuş burada; online ve offline ayrı
  // liste"): telefonda alttaki Sporcular düğmesiyle pencere, iPad'de solda hep açık. Bütün gruplar; ara numara, ad ya da kulüp.
  const [spOpen, setSpOpen] = useState(false);
  const bySail = (a, b) => Number(sailOf(a.sail)) - Number(sailOf(b.sail));
  const pool = found || rows;
  const onRows = pool.filter((r) => saha.devOf(r.sail)).sort(bySail);
  const offRows = pool.filter((r) => !saha.devOf(r.sail)).sort(bySail);
  const list = pool;
  const mapBoats = saha.boatsOf(onRows.map((r) => r.sail));
  const whoRow = rows.find((r) => r.sail === whoS) || null;
  const who = whoRow ? { ...whoRow, title: title(whoRow.name) || "—", cls: short(whoRow.cls), grp: gm[whoRow.sail] || "", pen: st.pen[whoRow.sail] || "" } : null;
  const tapDev = (id) => {
    const m = mapBoats.find((x) => x.id === id);
    const r = m && list.find((x) => saha.devOf(x.sail)?.id === id);
    if (r) setWho(r.sail);
  };
  if (!rows.length)
    return (
      <div className="yy-none">
        <p>Kayıt listesi yok.</p>
        <button type="button" className="btn btn-primary" onClick={onList} data-press>
          Kayıt listesi ekle
        </button>
      </div>
    );
  const spRow = (r, on) => {
    const pen = st.pen[r.sail];
    const fin = st.fin[r.sail];
    const sb = st.sbN?.[r.sail] || (saha.sbOf(r.sail) || st.sb?.[r.sail] ? 1 : 0);
    const g = gm[r.sail] || "";
    return (
      <button
        key={`${r.cls}|${r.sail}`}
        type="button"
        className="yy-sr"
        aria-pressed={whoS === r.sail}
        data-on={on ? "1" : undefined}
        onClick={() => (setWho(whoS === r.sail ? "" : r.sail), setSpOpen(false))}
        data-press
      >
        <i style={{ background: on ? "#2f9e5e" : "transparent" }} aria-hidden="true" />
        <b className="num">{r.sail}</b>
        <span>{title(r.name) || "—"}</span>
        <small>
          {[pen || (fin ? `${fin}.` : ""), sb ? `${sb} sarı` : "", g].filter(Boolean).join(" · ")}
        </small>
      </button>
    );
  };
  const spList = (sheet) => (
    <div className="yy-sp">
      {saha.ch ? (
        <button type="button" className="yy-all" onClick={(e) => (setSpOpen(false), saha.talk(e))} disabled={!onRows.length && !found} data-press>
          Hepsiyle konuş
        </button>
      ) : (
        <button type="button" className="yy-all yy-all2" onClick={() => saha.openIt()} data-press>
          Kanalı aç
        </button>
      )}
      <div className="yy-cnt">
        <input className="yy-q" type="search" value={q} onChange={(e) => (setQ(e.target.value), setWho(""))} placeholder="Ara: numara ya da ad" enterKeyHint="search" aria-label="Sporcu ara" />
        <div className="yy-seg" role="tablist">
          <button type="button" aria-pressed={view === "kare"} onClick={() => setView("kare")} data-press>
            Liste
          </button>
          <button type="button" aria-pressed={view === "harita"} onClick={() => setView("harita")} data-press>
            Harita
          </button>
        </div>
      </div>
      {view === "harita" ? (
        <div className="yy-map">
          <TekneMap boats={mapBoats} talk={saha.devOf(whoS)?.id || ""} full me onTap={(id) => (tapDev(id), sheet && setSpOpen(false))} />
          {!mapBoats.length && <p className="yy-mapn">{!saha.ch ? "Kanal kapalı." : "Kanalda kimse yok."}</p>}
        </div>
      ) : (
        <>
          <p className="yy-sph">Online · {onRows.length}</p>
          {onRows.length ? <div className="yy-spl">{onRows.map((r) => spRow(r, true))}</div> : <p className="yy-spn">{saha.ch ? "Kanalda kimse yok." : "Kanal kapalı."}</p>}
          <p className="yy-sph">Offline · {offRows.length}</p>
          <div className="yy-spl yy-off">{offRows.map((r) => spRow(r, false))}</div>
        </>
      )}
    </div>
  );
  const setGroup = (sail, g) => writeDay(today, [...dayList.filter(([x]) => String(x) !== sail), ...(g ? [[sail, g]] : [])]);
  return (
    <>
      <div className="yy-yon">
        <YarisKontrol
          orgId={orgId}
          race={race}
          today={today}
          grp={cur?.g || ""}
          cls={cur?.top || ""}
          groups={d.groups}
          entries={rows}
          onStatus={setSt}
          chips={chips.map((c) => ({ g: c.g, label: label(c), cls: c.top }))}
          onSel={(g) => (setSel(g), setWho(""))}
          onSp={() => setSpOpen(true)}
          spText={saha.ch ? `Sporcular · ${rows.filter((r) => saha.devOf(r.sail)).length} online` : "Sporcular"}
          who={who}
          onWho={() => setWho("")}
          saha={saha}
          inApp={inApp}
          onApp={onApp}
          onGrp={() => setRow(whoRow)}
        >
          <div className="yy-spw">{spList(false)}</div>
        </YarisKontrol>
      </div>
      <Sheet open={spOpen} onClose={() => setSpOpen(false)} title="Sporcular">
        {spList(true)}
      </Sheet>
      <Sheet open={!!row} onClose={() => setRow(null)} title={row ? `${row.sail} · ${title(row.name)}` : ""}>
        {row && (
          <div className="yy-sh">
            <p className="yy-kk">{[short(row.cls), row.club].filter(Boolean).join(" · ")}</p>
            <p className="yy-kk">Bugünkü grubu</p>
            <div className="yy-pick">
              {[...GROUP_PICK.slice(0, 5), NONE].map((g) => (
                <button key={g || "-"} type="button" aria-pressed={(gm[row.sail] || NONE) === g} onClick={() => setGroup(row.sail, g)} data-press>
                  {g && <i style={{ background: groupColor(g) }} aria-hidden="true" />}
                  {g || "Yok"}
                </button>
              ))}
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

// Gruplar (Seyhun 2026-12-07 "grup listelerini PDF olarak yükleyeceğim, tasarım basit olsun"): gün seç, o günün grupları, altta PDF yükle.
// Altın, Gümüş, Bronz da aynı şekilde; final listesi sonraki günlerde kendiliğinden geçerli (lib/roundScore groupsOn).
function Gruplar({ orgId, race, today, days, rows, d, setD, writeDay, onList }) {
  const toast = useToast();
  const ask = useConfirm();
  const file = useRef(null);
  const [day, setDay] = useState(() => (days.includes(today) ? today : days[0] || today));
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState("");
  const [sor, setSor] = useState(null);
  const dayList = groupsOn(d.groups, day);
  const own = !!d.groups[day];
  const gm = groupMap(dayList);
  const counts = Object.values(gm).reduce((m, g) => ((m[g] = (m[g] || 0) + 1), m), {});
  const gs = Object.keys(counts).sort((a, b) => gOrder(a) - gOrder(b));
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try {
      const add = await readEntryFile(f);
      const grouped = add.filter((r) => r.grp);
      // Grup yazmayan liste (Seyhun 2026-12-10, Yosun Cup): sınıflar ayrıysa öneri, değilse grupları yazması istenir
      if (!grouped.length) {
        poolAdd(add, race.id);
        const merged = mergeEntries(rows, add);
        if (merged.length !== rows.length || merged.some((r, i) => r.name !== rows[i]?.name)) {
          await saveEntries(orgId, race.id, merged);
          setD((x) => ({ ...x, rows: merged }));
        }
        setSor({ rows: add, suggest: classGroups(add) });
        setBusy(false);
        return;
      }
      const next = dayGroups(d.groups[day] || null, grouped.map((r) => [r.sail, r.grp]));
      await writeDay(day, next);
      // grup listesindeki yeni yarışmacılar kayıt listesine de eklenir
      poolAdd(add, race.id); // ortak sporcu havuzu (ad + kulüp; lib/havuz.js)
      const merged = mergeEntries(rows, add);
      if (merged.length !== rows.length || merged.some((r, i) => r.name !== rows[i]?.name)) {
        await saveEntries(orgId, race.id, merged);
        setD((x) => ({ ...x, rows: merged }));
      }
      const n = new Set(grouped.map((r) => r.grp)).size;
      toast(`${dayLbl(day)}: ${grouped.length} yarışmacı, ${n} grup`);
    } catch (er) {
      toast(er?.message || "Okunamadı, tekrar dene.");
    }
    setBusy(false);
  };
  const who = Object.fromEntries(rows.map((r) => [r.sail, r]));
  const fail = (e) => {
    toast("Silinemedi. İnterneti kontrol et.");
    throw e;
  };
  const delGroup = (g) =>
    ask({
      title: `${g} grubu silinsin mi?`,
      text: `${dayLbl(day)} listesinden ${counts[g]} yarışmacı çıkar.`,
      run: () => writeDay(day, dayList.filter(([, x]) => x !== g)).then(() => setOpen(""), fail),
    });
  const delDay = () =>
    ask({
      title: `${dayLbl(day)} grup listesi silinsin mi?`,
      text: "Kayıt listesi kalır.",
      run: () =>
        dropGroups(orgId, race.id, day).then(() => {
          setOpen("");
          setD((x) => {
            const groups = { ...x.groups };
            delete groups[day];
            return { ...x, groups };
          });
        }, fail),
    });
  return (
    <>
      <div className="yy-chips yy-days">
        {days.map((x) => (
          <button key={x} type="button" aria-pressed={x === day} onClick={() => setDay(x)} data-press>
            {dayLbl(x)}
          </button>
        ))}
      </div>
      <div className="yy-list">
        {gs.map((g) => (
          <div key={g}>
            <button type="button" className="yy-row" onClick={() => setOpen(open === g ? "" : g)} aria-expanded={open === g} data-press>
              <i className="yy-dot" style={{ background: groupColor(g) || "#b3b0a6" }} aria-hidden="true" />
              <span className="yy-n">{g}</span>
              <span className="yy-s num">{counts[g]}</span>
              <span className="yy-ch">{open === g ? "⌄" : "›"}</span>
            </button>
            {open === g && (
              <div className="yy-in-list">
                {dayList
                  .filter(([, x]) => x === g)
                  .map(([s]) => String(s))
                  .sort((a, b) => Number(a) - Number(b))
                  .map((s) => (
                    <div key={s} className="yy-mini">
                      <span className="yy-sl num">{s}</span>
                      <span className="yy-n">{title(who[s]?.name) || "—"}</span>
                    </div>
                  ))}
                {own && (
                  <button type="button" className="yy-link yy-red" onClick={() => delGroup(g)} data-press>
                    Grubu sil
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {!gs.length && <p className="yy-empty">{dayLbl(day)} için grup listesi yok.</p>}
      {gs.length > 0 && !own && <p className="yy-note">Önceki günün listesi geçerli.</p>}
      {!gs.length && rows.length > 3 && (
        <button type="button" className="yy-link" onClick={() => setSor({ rows, suggest: classGroups(rows) })} data-press>
          Grupla
        </button>
      )}
      {!rows.length && (
        <button type="button" className="yy-link" onClick={onList} data-press>
          Kayıt listesi
        </button>
      )}
      <input ref={file} type="file" accept="application/pdf,image/*,.xls,.xlsx,.csv" className="hidden" onChange={pick} />
      {/* Seçili günün listesi varsa altta Sil ve Güncelle (Seyhun 2026-12-10); yoksa PDF yükle */}
      <Foot>
        {own ? (
          <div className="yy-foot2">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={delDay} data-press>
              Sil
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => file.current?.click()} data-press>
              {busy ? "Okunuyor…" : "Güncelle"}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => file.current?.click()} data-press>
            {busy ? "Okunuyor…" : "PDF yükle"}
          </button>
        )}
      </Foot>
      {sor && <GrupSor open rows={sor.rows} suggest={sor.suggest} onClose={() => setSor(null)} onSave={(map) => writeDay(day, Object.entries(map))} />}
    </>
  );
}

// Cezalar: arama (ad ya da yelken no), yarış yarış liste; "+ Ceza" son starta (birden çok start varsa seçilir)
// Küçük sarı bayrak simgesi (sporcu karesi; arka plan sarı olmaz)
function SariBayrak() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2 1v10" stroke="#8a877e" strokeWidth="1.2" />
      <path d="M2.6 1.5h7.4v5H2.6z" fill="#e8c33a" stroke="#c9a520" strokeWidth=".6" />
    </svg>
  );
}

function Cezalar({ orgId, race, rows, d, today, L, setL }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [pickSt, setPickSt] = useState(false);
  const [stId, setStId] = useState("");
  const starts = useMemo(() => cleanStarts(L?.starts || []).filter((s) => !s.void), [L]);
  const who = Object.fromEntries(rows.map((r) => [r.sail, r]));
  const t = q.toLocaleLowerCase("tr-TR").trim();
  const dg = t.replace(/\D/g, "");
  const hit = (sail) => !t || (dg && sail.startsWith(dg)) || (!/^\d+$/.test(t) && String(who[sail]?.name || "").toLocaleLowerCase("tr-TR").includes(t));
  const grpOf = (s) => s.grp || L?.rounds?.[s.id]?.grp || "";
  const sections = [...starts]
    .reverse()
    .map((s) => ({ s, pens: [...Object.entries(L?.rounds?.[s.id]?.pen || {}), ...Object.keys(L?.rounds?.[s.id]?.sb || {}).map((sail) => [sail, "SB"])].filter(([sail]) => hit(sail)) }))
    .filter((x) => x.pens.length);
  const sbNth = Object.fromEntries(cezaList(starts, L?.rounds).flatMap((x) => x.items.filter((i) => i.code === "SB").map((i) => [`${x.s.id}|${i.sail}`, i.n])));
  const st = starts.find((s) => s.id === stId) || null;
  const pen = st ? L?.rounds?.[st.id]?.pen || {} : {};
  const members = st && grpOf(st) ? Object.entries(groupMap(groupsOn(d.groups, st.day))).filter(([, g]) => g === grpOf(st)).map(([s]) => s) : null;
  const setPen = async (sail, code) => {
    if (!st) return;
    const prev = L?.rounds?.[st.id] || { route: [], legs: [] };
    const next = { ...(prev.pen || {}) };
    if (code) next[sail] = code;
    else delete next[sail];
    try {
      await saveRounds(orgId, race.id, st.id, { ...prev, pen: next }, prev);
      setL((x) => ({ ...x, rounds: { ...x.rounds, [st.id]: { ...prev, pen: next } } }));
    } catch {
      toast("Kaydedilemedi. İnterneti kontrol et.");
    }
  };
  const add = () => {
    if (!starts.length) return toast("Henüz yarış başlamadı.");
    const todays = starts.filter((s) => s.day === today);
    if (todays.length === 1 || (!todays.length && starts.length === 1)) return setStId((todays[0] || starts[0]).id);
    setPickSt(true);
  };
  const stName = (s) => [grpOf(s), raceName(s)].filter(Boolean).join(" · ");
  return (
    <>
      <input value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" placeholder="Ad ya da yelken no" className="yy-srch" aria-label="Sporcu ara" />
      {sections.map(({ s, pens }) => (
        <section key={s.id}>
          <p className="yy-sec">
            {stName(s)}
            {s.day !== today ? ` · ${dayLbl(s.day)}` : ""}
          </p>
          <div className="yy-list">
            {pens.map(([sail, code]) => (
              <button key={`${sail}-${code}`} type="button" className="yy-row" onClick={() => setStId(s.id)} data-press>
                <span className="yy-c" data-sb={code === "SB" ? "1" : undefined} title={PEN_NAME[code] || (code === "SB" ? "Sarı bayrak" : code)}>
                  {code === "SB" ? `${sbNth[`${s.id}|${sail}`] || 1}. sarı` : code}
                </span>
                <span className="yy-sl num">{sail}</span>
                <span className="yy-n">{title(who[sail]?.name) || "—"}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {!sections.length && <p className="yy-empty">{L ? (t ? "Bulunamadı." : "Ceza yok.") : "Yükleniyor…"}</p>}
      <Foot>
        <button type="button" className="btn btn-primary" onClick={add} data-press>
          + Ceza
        </button>
      </Foot>
      <Sheet open={pickSt} onClose={() => setPickSt(false)} title="Hangi yarış?">
        <div className="yy-list">
          {[...starts]
            .reverse()
            .slice(0, 20)
            .map((s) => (
              <button key={s.id} type="button" className="yy-row" onClick={() => (setPickSt(false), setStId(s.id))} data-press>
                <span className="yy-n">{stName(s)}</span>
                <span className="yy-s">{dayLbl(s.day)}</span>
              </button>
            ))}
        </div>
      </Sheet>
      <PenSheet open={!!st} onClose={() => setStId("")} title={st ? `Ceza · ${stName(st)}` : "Ceza"} entries={rows} members={members} pen={pen} onSet={setPen} />
    </>
  );
}

// Ana düğme hep en altta (alt çubuğun üstünde), başparmağın altında
function Foot({ children }) {
  return <div className="yy-foot">{children}</div>;
}

// Takip (Seyhun 2026-12-07 örnek FTra1aLDZYuPLVmjj1RHtm "Yap"): açıkken yarış herkesin ana sayfasında ve Yarışlar'da "Canlı · İzle"
// (canlı ekran /canli/<id>, yalnız izleme). /api/canli POST { race, takip }
function TakipAc({ raceId }) {
  const toast = useToast();
  const list = useTakip(120e3);
  const [on, setOn] = useState(null);
  const busy = useRef(false);
  const cur = on ?? list.some((r) => r.id === raceId);
  // Anahtar dokununca hemen döner, kayıt arkada yapılır; olmazsa geri döner (Seyhun 2026-12-08 "anahtar önce açılmalı, sonra işlem")
  const flip = async () => {
    if (busy.current) return;
    busy.current = true;
    const next = !cur;
    setOn(next);
    try {
      const { authFetch } = await import("@/lib/authFetch");
      const res = await authFetch("/api/canli", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ race: raceId, takip: next }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "");
      takipForget();
      toast(next ? "Takip açıldı. Herkes ana sayfasında görür." : "Takip kapandı.");
    } catch (e) {
      setOn(!next);
      toast(e?.message || "Olmadı. İnterneti kontrol et.");
    }
    busy.current = false;
  };
  return (
    <button type="button" className="yy-row yy-tk" role="switch" aria-checked={cur} onClick={flip} data-press>
      <span className="yy-n">
        Takip
        <small>{"Herkes ana sayfasında ve Yarışlar'da görür, izler"}</small>
      </span>
      <span className="yy-sw" aria-hidden="true" />
    </button>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BackButton } from "@/components/ui/BackButton";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { useData } from "@/features/data/DataProvider";
import { AccessSheet } from "@/features/athletes/AccessSheet";
import { createAthlete, loadAthletes } from "@/features/athletes/data";
import { isPast } from "@/features/athletes/RaceList";
import { loadRaces } from "@/features/athletes/races";
import { liveHead } from "@/features/liveScreen/fonts";
import { EntriesView } from "@/features/rounds/EntriesView";
import { loadEntryDoc, saveGroups } from "@/features/rounds/roundsStore";
import { GROUP_PICK, groupColor, groupMap, groupsOn } from "@/lib/roundScore";
import { sailOf } from "@/lib/roundSay";
import { todayStr } from "@/lib/utils/format";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import "./yaris.css";

// Yarış Yönet (Seyhun 2026-12-07 "3 farklı model", örnek ShUFw9XykoA57ATaJ4VbUi onaylandı "Yap"): antrenman Yönet'inden ayrı, yalnız ana hesap.
// Sporcularım: bu yarıştaki kendi sporcuların (Yönet ?yaris= ile açılır). Genel: kayıt listesindeki bütün yarışmacılar grup grup;
// grupları sen eklersin (günün grup listesi, lib/roundScore). Her yarışmacının yanında "Uygulamada" ya da "+ Uygulamaya ekle":
// sporcularını eklediğin yöntemin aynısı (AccessSheet). Kulübün sporcusu değilse önce sporcu kaydı açılır (pasif: yoklama ve aidata girmez).
const NONE = "";
const short = (c) => String(c || "").replace(/^optimist\b/i, "Opt");
const title = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("tr-TR"));
const gun = (r, today) => {
  if (!r?.startDate) return "";
  const n = Math.round((Date.parse(`${today}T12:00`) - Date.parse(`${r.startDate}T12:00`)) / 864e5);
  return n < 0 ? (n === -1 ? "yarın" : `${-n} gün sonra`) : `bugün ${n + 1}. gün`;
};

export function YarisYonet() {
  const { profile } = useAuth();
  const orgId = profile?.orgId || "";
  const owner = profile?.role === "owner" && isVeloraAdmin(profile?.email); // yalnız Seyhun; diğer antrenörlere Yarış Takip gelecek
  const q = useSearchParams();
  const router = useRouter();
  const today = todayStr();
  const [races, setRaces] = useState(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [tab, setTab] = useState("genel");
  const [more, setMore] = useState(false);
  const want0 = (q.get("r") || "").replace(/[^\w-]/g, "");

  useEffect(() => {
    if (!owner || !orgId) return;
    let on = true;
    loadRaces(orgId).then(
      // Yaklaşan ve süren yarışlar; yarış detayından (?r=) geçmiş bir yarış da açılır
      (l) => on && setRaces(l.filter((r) => r.startDate && (!isPast(r) || r.id === want0)).sort((a, b) => a.startDate.localeCompare(b.startDate))),
      () => on && setRaces([]),
    );
    return () => {
      on = false;
    };
  }, [owner, orgId, want0]);

  const want = want0;
  const race = races ? races.find((r) => r.id === want) || races.find((r) => r.startDate <= today) || races[0] || null : null;

  const head = (
    <header className="yy-hd">
      <BackButton href="/" />
      <div className="min-w-0 flex-1">
        <h1 className="yy-t">Yarış Yönet</h1>
        {race && (
          <button type="button" className="yy-race" onClick={() => races.length > 1 && setPickOpen(true)} data-press>
            {race.name || "Yarış"} · {gun(race, today)}
            {races.length > 1 && " ›"}
          </button>
        )}
      </div>
      {race && (
        <button type="button" className="btn btn-round" aria-label="Yarış ayarları" onClick={() => setMore(true)} data-press>
          <Icon name="more" className="size-6" />
        </button>
      )}
    </header>
  );

  return (
    <main className={`sahne-pg yy ${liveHead.variable}`}>
      {head}
      {!owner ? (
        <p className="yy-empty">Yarış Yönet yalnız yarışı yöneten hesapta açılır.</p>
      ) : !races ? (
        <div className="yy-sk" aria-label="Yükleniyor">
          <i />
          <i />
          <i />
        </div>
      ) : !race ? (
        <p className="yy-empty">Yaklaşan yarış yok.</p>
      ) : (
        <>
          <div className="yy-seg" role="tablist">
            {[
              ["sporcu", "Sporcularım"],
              ["genel", "Genel"],
            ].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-press>
                {l}
              </button>
            ))}
          </div>
          {tab === "sporcu" ? <Sporcularim race={race} /> : <Genel key={race.id} orgId={orgId} race={race} today={today} />}
        </>
      )}
      <Sheet open={more} onClose={() => setMore(false)} title="Yarış">
        <div className="yy-list">
          {race && (
            <>
              <Link href={`/athletes/races/${race.id}/yayin`} className="yy-row" data-press>
                <span className="yy-n">Yayın ayarları</span>
              </Link>
              <Link href={`/athletes/races/${race.id}`} className="yy-row" data-press>
                <span className="yy-n">Yarış sayfası</span>
              </Link>
            </>
          )}
        </div>
      </Sheet>
      <Sheet open={pickOpen} onClose={() => setPickOpen(false)} title="Yarış">
        <div className="yy-list">
          {(races || []).map((r) => (
            <button
              key={r.id}
              type="button"
              className="yy-row"
              data-on={r.id === race?.id ? "1" : undefined}
              onClick={() => (setPickOpen(false), router.replace(`/yaris?r=${r.id}`))}
              data-press
            >
              <span className="yy-n">{r.name || "Yarış"}</span>
              <span className="yy-s">{gun(r, today)}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}

// Sporcularım: yarışa kayıtlı kendi sporcuların; Yönet bu yarışla açılır (konuş, kalıp, ceza)
function Sporcularim({ race }) {
  const [ath, setAth] = useState(null);
  useEffect(() => {
    let on = true;
    loadAthletes().then(
      (d) => on && setAth(d.athletes),
      () => on && setAth([]),
    );
    return () => {
      on = false;
    };
  }, []);
  const ids = new Set(race.athleteIds || []);
  const mine = (ath || []).filter((a) => ids.has(a.id)).sort((a, b) => a.studentName.localeCompare(b.studentName, "tr"));
  return (
    <>
      <Link href={`/bilgi/yonet?yaris=${race.id}`} className="btn btn-primary yy-go" data-press>
        Sporcularımla yönet
      </Link>
      <div className="yy-list">
        {mine.map((a) => (
          <div key={a.id} className="yy-row">
            <span className="yy-sl num">{sailOf(a.sailNo) || "—"}</span>
            <span className="yy-n">{a.studentName}</span>
          </div>
        ))}
      </div>
    </>
  );
}

// Genel: grup şeridi (+ Grup), seçili grubun yarışmacıları; satıra dokununca grup ve uygulama
function Genel({ orgId, race, today }) {
  const toast = useToast();
  const { members } = useData();
  const [d, setD] = useState(null); // { rows, groups }
  const [ath, setAth] = useState([]);
  const [sel, setSel] = useState(null);
  const [row, setRow] = useState(null);
  const [grp, setGrp] = useState(null); // + Grup penceresi: { g, cls, on: Set }
  const [acc, setAcc] = useState(null);
  const [busy, setBusy] = useState("");
  const [list, setList] = useState(false);

  useEffect(() => {
    let on = true;
    loadEntryDoc(orgId, race.id).then(
      (x) => on && setD(x),
      () => on && setD({ rows: [], groups: {} }),
    );
    loadAthletes().then(
      (x) => on && setAth(x.athletes),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [orgId, race.id]);

  const dayList = useMemo(() => (d ? groupsOn(d.groups, today) : []), [d, today]);
  const gm = useMemo(() => groupMap(dayList), [dayList]);
  const bySail = useMemo(() => new Map(ath.filter((a) => sailOf(a.sailNo)).map((a) => [sailOf(a.sailNo), a])), [ath]);
  const linked = useMemo(() => new Set(members.filter((m) => m.athleteId && m.account !== false && m.status !== "left").map((m) => m.athleteId)), [members]);
  const rows = useMemo(() => d?.rows || [], [d]);
  const classes = [...new Set(rows.map((r) => r.cls))];
  const many = classes.length > 1;
  const grpOf = (r) => gm[r.sail] || NONE;
  const chips = useMemo(() => {
    const m = new Map();
    for (const r of rows) {
      const g = gm[r.sail] || NONE;
      const c = m.get(g) || { g, n: 0, cls: {} };
      c.n++;
      c.cls[r.cls] = (c.cls[r.cls] || 0) + 1;
      m.set(g, c);
    }
    const order = (g) => (g === NONE ? 99 : GROUP_PICK.indexOf(g) < 0 ? 50 : GROUP_PICK.indexOf(g));
    return [...m.values()].sort((a, b) => order(a.g) - order(b.g)).map((c) => ({ ...c, top: Object.entries(c.cls).sort((a, b) => b[1] - a[1])[0]?.[0] || "" }));
  }, [rows, gm]);
  const cur = chips.find((c) => c.g === sel) || chips[0];
  const label = (c) => `${many && c.g !== NONE ? `${short(c.top)} ` : ""}${c.g || "Grupsuz"}`;
  const shown = cur ? rows.filter((r) => grpOf(r) === cur.g).sort((a, b) => Number(a.sail) - Number(b.sail)) : [];

  const writeDay = async (next) => {
    await saveGroups(orgId, race.id, today, next);
    setD((x) => ({ ...x, groups: { ...x.groups, [today]: next } }));
  };
  const setGroupOf = async (sails, g) => {
    const s = new Set(sails);
    const next = [...dayList.filter(([x]) => !s.has(String(x))), ...(g ? sails.map((x) => [x, g]) : [])];
    setBusy("grp");
    try {
      await writeDay(next);
    } catch {
      toast("Kaydedilemedi");
    }
    setBusy("");
  };

  const addApp = async (r) => {
    let a = bySail.get(r.sail);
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
    setRow(null);
    setAcc(a);
  };

  if (list)
    return (
      <div className="yy-entries">
        <EntriesView onClose={() => setList(false)} orgId={orgId} raceId={race.id} rows={rows} setRows={(rs) => setD((x) => ({ ...x, rows: typeof rs === "function" ? rs(x.rows) : rs }))} groups={d?.groups || {}} setGroups={(f) => setD((x) => ({ ...x, groups: typeof f === "function" ? f(x.groups) : f }))} />
      </div>
    );
  if (!d)
    return (
      <div className="yy-sk" aria-label="Yükleniyor">
        <i />
        <i />
        <i />
      </div>
    );
  if (!rows.length)
    return (
      <div className="yy-none">
        <p>Kayıt listesi yok.</p>
        <button type="button" className="btn btn-primary" onClick={() => setList(true)} data-press>
          Kayıt listesi ekle
        </button>
        <Link href={`/athletes/races/${race.id}/sonuclar`} className="btn btn-secondary" data-press>
          Sonuçlar
        </Link>
      </div>
    );

  const status = (r) => {
    const a = bySail.get(r.sail);
    if (a && linked.has(a.id)) return <span className="yy-in">Uygulamada</span>;
    return (
      <button type="button" className="yy-add" disabled={busy === r.sail} onClick={(e) => (e.stopPropagation(), addApp(r))} data-press>
        {busy === r.sail ? "…" : "+ Uygulamaya ekle"}
      </button>
    );
  };
  const openGrp = () => {
    const used = new Set(chips.map((c) => c.g));
    const g = GROUP_PICK.find((x) => !used.has(x)) || GROUP_PICK[0];
    const cls = classes[0] || "";
    setGrp({ g, cls, on: new Set(rows.filter((r) => r.cls === cls && !gm[r.sail]).map((r) => r.sail)) });
  };

  return (
    <>
      <div className="yy-chips" role="tablist" aria-label="Gruplar">
        {chips.map((c) => (
          <button key={c.g || "-"} type="button" role="tab" aria-selected={cur?.g === c.g} onClick={() => setSel(c.g)} data-press>
            {c.g && <i style={{ background: groupColor(c.g) || "#8a877e" }} aria-hidden="true" />}
            {label(c)} <span className="num">{c.n}</span>
          </button>
        ))}
        <button type="button" className="yy-plus" onClick={openGrp} data-press>
          + Grup
        </button>
      </div>
      <div className="yy-gh">
        <span>
          {cur ? label(cur) : ""} · <span className="num">{shown.length}</span> yarışmacı
        </span>
        <span className="yy-acts">
          <button type="button" onClick={() => setList(true)} data-press>
            Liste
          </button>
          {/* Sonuç ekleme (Seyhun 2026-12-07 "Yönet sayfasında grup ekleme sonuç ekleme yapılabilmeli"): yarışın sonuç sayfası, aynı veri */}
          <Link href={`/athletes/races/${race.id}/sonuclar`} data-press>
            Sonuçlar
          </Link>
        </span>
      </div>
      <div className="yy-list">
        {shown.map((r) => (
          <div key={`${r.cls}|${r.sail}`} className="yy-row" role="button" tabIndex={0} onClick={() => setRow(r)} onKeyDown={(e) => e.key === "Enter" && setRow(r)} data-press>
            <span className="yy-sl num">{r.sail}</span>
            <span className="yy-n">
              {title(r.name) || "—"}
              {r.club && <small>{r.club}</small>}
            </span>
            {status(r)}
          </div>
        ))}
      </div>

      <Sheet open={!!row} onClose={() => setRow(null)} title={row ? `${row.sail} · ${title(row.name)}` : ""}>
        {row && (
          <div className="yy-sh">
            <p className="yy-k">{[short(row.cls), row.club].filter(Boolean).join(" · ")}</p>
            <p className="yy-k">Grup</p>
            <div className="yy-pick">
              {[...GROUP_PICK.slice(0, 5), NONE].map((g) => (
                <button key={g || "-"} type="button" aria-pressed={grpOf(row) === g} disabled={busy === "grp"} onClick={() => setGroupOf([row.sail], g)} data-press>
                  {g && <i style={{ background: groupColor(g) }} aria-hidden="true" />}
                  {g || "Yok"}
                </button>
              ))}
            </div>
            {bySail.get(row.sail) && linked.has(bySail.get(row.sail).id) ? (
              <p className="yy-in yy-big">Uygulamada</p>
            ) : (
              <button type="button" className="btn btn-primary" disabled={busy === row.sail} onClick={() => addApp(row)} data-press>
                {busy === row.sail ? "Ekleniyor…" : "Uygulamaya ekle"}
              </button>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={!!grp} onClose={() => setGrp(null)} title="Grup">
        {grp && (
          <div className="yy-sh">
            <div className="yy-pick">
              {GROUP_PICK.slice(0, 5).map((g) => (
                <button key={g} type="button" aria-pressed={grp.g === g} onClick={() => setGrp((x) => ({ ...x, g }))} data-press>
                  <i style={{ background: groupColor(g) }} aria-hidden="true" />
                  {g}
                </button>
              ))}
            </div>
            {many && (
              <div className="yy-pick">
                {classes.map((c) => (
                  <button key={c} type="button" aria-pressed={grp.cls === c} onClick={() => setGrp((x) => ({ ...x, cls: c, on: new Set(rows.filter((r) => r.cls === c && !gm[r.sail]).map((r) => r.sail)) }))} data-press>
                    {short(c) || "Sınıfsız"}
                  </button>
                ))}
              </div>
            )}
            <div className="yy-gh">
              <span>
                <span className="num">{grp.on.size}</span> seçili
              </span>
              <button type="button" onClick={() => setGrp((x) => ({ ...x, on: x.on.size ? new Set() : new Set(rows.filter((r) => r.cls === x.cls).map((r) => r.sail)) }))} data-press>
                {grp.on.size ? "Hiçbiri" : "Hepsi"}
              </button>
            </div>
            <div className="yy-list yy-scroll">
              {rows
                .filter((r) => r.cls === grp.cls)
                .sort((a, b) => Number(a.sail) - Number(b.sail))
                .map((r) => (
                  <button
                    key={r.sail}
                    type="button"
                    className="yy-row"
                    onClick={() =>
                      setGrp((x) => {
                        const on = new Set(x.on);
                        if (on.has(r.sail)) on.delete(r.sail);
                        else on.add(r.sail);
                        return { ...x, on };
                      })
                    }
                  >
                    <span className="yy-sl num">{r.sail}</span>
                    <span className="yy-n">
                      {title(r.name)}
                      {gm[r.sail] && gm[r.sail] !== grp.g && <small>{gm[r.sail]}</small>}
                    </span>
                    <span className="yy-cb" data-on={grp.on.has(r.sail) ? "1" : undefined} aria-hidden="true" />
                  </button>
                ))}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!grp.on.size || busy === "grp"}
              onClick={async () => {
                await setGroupOf([...grp.on], grp.g);
                setSel(grp.g);
                setGrp(null);
              }}
              data-press
            >
              Kaydet
            </button>
          </div>
        )}
      </Sheet>

      <AccessSheet key={acc?.id || "-"} open={!!acc} onClose={() => setAcc(null)} athletes={acc ? [acc] : []} />
    </>
  );
}

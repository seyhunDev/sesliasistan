"use client";

import { useEffect, useMemo, useState } from "react";
import { BackLink } from "@/components/ui/BackLink";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { Sheet } from "@/components/ui/Sheet";
import { useAuth } from "@/features/auth/AuthProvider";
import { loadAthletes } from "@/features/athletes/data";
import { useData } from "@/features/data/DataProvider";
import { isCoach } from "@/lib/kinds";
import { canliDay, scBoards, useCanliRace } from "@/features/liveScreen/sonuclar";
import { startView } from "@/lib/bilgi";
import { nameKey, titleTr } from "@/lib/havuz";
import { liveFlags, raceName } from "@/lib/raceLive";
import { PEN_NAME, cezaList, currentStart, sbCount } from "@/lib/raceRounds";
import { groupColor, groupMap, groupsOn } from "@/lib/roundScore";
import { useSaha } from "./useSaha";
import { Bayraklar } from "./Bayraklar";
import "./bayraklar.css";
import "./yaris-izle.css";

// Yarış İzle (Seyhun 2026-12-08, örnek 9q2sBpkUqu1t8yueENhNFx "yap"): antrenör ve kulüp takipteki yarışta. Süre, bayrak, ceza yalnız Yarış Yönet'te
// (ana hesap); burada üstte süre yalnız görünür. Sekmeler: Sporcularım (kendi sporcuları kare kare; dokun → Konuş, Mesaj; kendi kanalı
// üzerinden, useSaha) | Gruplar (günün grupları, kaç sporcun var, durumu) | Sonuçlar (Genel/Kız/Junior…, sporcuların işaretli).
// Veri /api/canli?id= (sunucu, herkese açık; 3 sn). Kendi sporcuları: hesabın sporcuları, yoksa kulübün sporcu havuzu; kayıt listesiyle ADLA eşlenir.
const pad = (n) => String(n).padStart(2, "0");
const first = (n) => titleTr(String(n || "").split(" ")[0]);

function useTick(ms) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const f = () => setNow(Date.now());
    const a = setTimeout(f, 0);
    const i = setInterval(f, ms);
    return () => (clearTimeout(a), clearInterval(i));
  }, [ms]);
  return now;
}

// Hesabın sporcuları → ad anahtarı: antrenör uid'leri. Ana hesap / kulüp: kendi sporcuları (kulüp sisteminde antrenorlar ile);
// antrenör (çalışan): kulübün ona verdiği sporcular (antrenorlar içinde uid; kural firestore.rules); başka çalışan: kulübün havuzu.
function useMyAthletes(profile, uid) {
  const [map, setMap] = useState(null);
  const org = profile?.orgId || "";
  const owner = profile?.role === "owner";
  const coach = isCoach(profile);
  useEffect(() => {
    if (!profile) return;
    let on = true;
    const done = (rows) => on && setMap(new Map(rows.map((a) => [nameKey(a.name), a.coaches || []]).filter(([k]) => k.length >= 3)));
    const pool = async () => {
      try {
        const r = await authFetch("/api/havuz", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "liste" }) });
        const j = r.ok ? await r.json() : {};
        done((j.rows || []).map((x) => ({ name: x.name || "" })));
      } catch {
        done([]);
      }
    };
    if (owner)
      loadAthletes()
        .then((x) => done((x.athletes || []).map((a) => ({ name: a.studentName || "", coaches: a.antrenorlar || [] }))))
        .catch(pool);
    else if (coach && org && uid)
      getDocs(query(collection(db, "orgs", org, "athletes"), where("antrenorlar", "array-contains", uid)))
        .then((snap) => (snap.empty ? pool() : done(snap.docs.map((d) => ({ name: d.data().studentName || "", coaches: [uid] })))))
        .catch(pool);
    else pool();
    return () => {
      on = false;
    };
  }, [profile, owner, coach, org, uid]);
  return map;
}

const grpOfStart = (s, rounds) => (s ? s.grp || rounds?.[s.id]?.grp || "" : "");

export function YarisIzle({ raceId }) {
  // Geri: gelinen sayfaya; uygulama burada açıldıysa (bildirim, yenileme) yarışın sayfasına (ortak BackLink)
  const up = raceId ? `/athletes/races/${raceId}` : "/athletes/races";
  const { profile, user } = useAuth();
  const { members } = useData();
  const { data } = useCanliRace(!!raceId, 3000, raceId);
  const now = useTick(500);
  const names = useMyAthletes(profile, user?.uid || "");
  const [hoca, setHoca] = useState("");
  const [tab, setTab] = useState("sp");
  const [sel, setSel] = useState("");
  const [open, setOpen] = useState("");
  const [cat, setCat] = useState("Genel");
  const [yaz, setYaz] = useState(false);
  const [text, setText] = useState("");

  const day = data ? canliDay(data, now || undefined) : "";
  const gmap = useMemo(() => (data ? groupMap(groupsOn(data.groups, day)) : {}), [data, day]);
  const kulup = !!profile?.kulupHesap;
  const all = useMemo(() => (data && names ? data.entries.filter((e) => names.has(nameKey(e.name))) : []), [data, names]);
  // Kulüp: antrenöre göre (örnek 3); seçili antrenörün sporcuları
  const hocalar = useMemo(() => {
    if (!kulup) return [];
    const n = new Map();
    for (const e of all) for (const c of names.get(nameKey(e.name)) || []) n.set(c, (n.get(c) || 0) + 1);
    const nm = new Map((members || []).map((m) => [m.uid || m.id, m.name || ""]));
    return [...n.entries()].map(([uid, k]) => ({ uid, k, name: nm.get(uid) || "Antrenör" })).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [kulup, all, names, members]);
  const mine = useMemo(() => (hoca ? all.filter((e) => (names.get(nameKey(e.name)) || []).includes(hoca)) : all), [hoca, all, names]);
  const mineSet = useMemo(() => new Set(mine.map((e) => e.sail)), [mine]);
  const saha = useSaha({ raceName: data?.race?.name || "", sails: mine.map((e) => e.sail), grpName: hoca ? hocalar.find((h) => h.uid === hoca)?.name || "" : "", rows: mine });

  // Yüklenirken sayfanın iskeleti (Seyhun 2026-12-08 "önce loading, sayfayı hazır açalım"): yarış ve sporcular gelince tam açılır
  if (!data || names === null)
    return (
      <main className="sahne-pg yi dz dzp" aria-busy="true">
        <header className="yi-top">
          <BackLink href={up} className="yi-rb" aria-label="Geri" data-press>
            ‹
          </BackLink>
          <span className="yi-tt">
            <b>{data?.race?.name || "Yarış"}</b>
            <small>Yükleniyor…</small>
          </span>
          <span className="yi-rb" style={{ visibility: "hidden" }} />
        </header>
        <div className="yi-ts shimmer" style={{ height: "4.25rem" }} />
        <div className="yi-seg shimmer" style={{ height: "2.375rem" }} />
        <div className="yi-sq" style={{ marginTop: "1.5rem" }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="shimmer" style={{ height: "4.5rem", borderRadius: "0.75rem" }} />
          ))}
        </div>
        <div className="yi-bar">
          <div className="shimmer" style={{ flex: 1.6, height: "3rem", borderRadius: "0.875rem" }} />
          <div className="shimmer" style={{ flex: 1, height: "3rem", borderRadius: "0.875rem" }} />
        </div>
      </main>
    );

  const timer = data.timer;
  const sv = startView(timer, now || undefined);
  const cur = currentStart(data.starts, timer);
  const curG = grpOfStart(cur, data.rounds);
  const today = data.starts.filter((s) => s.day === day && !s.void);
  const label = cur && cur.day === day ? [curG, raceName(cur)].filter(Boolean).join(" · ") : "Bugün henüz start yok";
  const who = sel ? mine.find((e) => e.sail === sel) : null;

  // Gruplar: günün grupları, kaç tekne, kaçı benim, durum
  const gs = {};
  for (const [sail, g] of Object.entries(gmap)) {
    gs[g] = gs[g] || { g, all: [], mine: 0 };
    gs[g].all.push(sail);
    if (mineSet.has(sail)) gs[g].mine++;
  }
  const gState = (g) => {
    const ss = today.filter((s) => grpOfStart(s, data.rounds) === g);
    if (curG === g && cur && !cur.fin && cur.day === day) return `${raceName(cur)} sürüyor`;
    if (ss.length) return `${ss.length} yarış bitti`;
    return "sırada";
  };
  const groups = Object.values(gs).sort((a, b) => a.g.localeCompare(b.g, "tr"));
  const bySail = new Map(data.entries.map((e) => [e.sail, e]));

  // Cezalar (Seyhun 2026-12-08): karede sporcunun grubunun bugünkü son yarışındaki cezası / sarı bayrağı; sekmede yarış yarış, en yeni üstte
  const lastOf = (g) => [...today].filter((x) => !g || grpOfStart(x, data.rounds) === g).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
  const badge = (sail) => {
    const st = lastOf(gmap[sail] || "");
    const r = st ? data.rounds?.[st.id] : null;
    return r?.pen?.[sail] || "";
  };
  const sbN = sbCount(data.starts, data.rounds);
  // Herkesin cezası bilgi olarak (Seyhun 2026-12-08 "tüm sporcuların cezalarını görmeli"); kendi sporcuları üstte, yeşil
  const cz = cezaList(data.starts, data.rounds).map((x) => ({ ...x, items: [...x.items].sort((a, b) => Number(mineSet.has(b.sail)) - Number(mineSet.has(a.sail))) }));
  const czN = cz.reduce((n, x) => n + x.items.length, 0);
  const czDay = (d) => (d === day ? "bugün" : new Date(`${d}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }));
  const czHm = (at) => (at ? new Date(at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }) : "");
  const cezalar = (
    <>
      {!cz.length && <p className="yi-none">Ceza verilmedi.</p>}
      {cz.map(({ s, grp, items }) => (
        <div key={s.id} className="yi-cz">
          <p className="yi-czh">
            <b>{[raceName(s), grp].filter(Boolean).join(" · ")}</b>
            <span>{[czDay(s.day), czHm(s.at)].filter(Boolean).join(" ")}</span>
          </p>
          {items.map(({ sail, code, n }) => (
            <div key={`${sail}-${code}-${n || 0}`} className="yi-czr" data-mine={mineSet.has(sail) ? "1" : undefined}>
              <span className="num">{sail}</span>
              <span className="yi-n">
                {titleTr(bySail.get(sail)?.name || "") || "—"}
                {bySail.get(sail)?.club ? <small>{bySail.get(sail).club}</small> : null}
              </span>
              <i data-sb={code === "SB" ? "1" : undefined}>{code === "SB" ? `${n || 1}. sarı bayrak` : `${PEN_NAME[code] || code} · ${code}`}</i>
            </div>
          ))}
        </div>
      ))}
    </>
  );

  // Sonuçlar
  const boards = scBoards(data);
  const cats = ["Genel", ...new Set(boards.flatMap((b) => b.catList || []))];
  const rowsOf = (b) => (cat === "Genel" ? b.all : b.all.filter((r) => r.cats.includes(cat)));

  const recSec = saha.ptt.rec ? Math.max(0, Math.floor((now - saha.ptt.rec.t0) / 1000)) : 0;
  const send = async () => {
    if (!text.trim()) return;
    if (await saha.msg(text.trim(), who)) {
      setText("");
      setYaz(false);
    }
  };

  return (
    <main className="sahne-pg yi dz dzp">
      <header className="yi-top">
        <BackLink href={up} className="yi-rb" aria-label="Geri" data-press>
          ‹
        </BackLink>
        <span className="yi-tt">
          <b>{data.race?.name || "Yarış"}</b>
          <small>{kulup ? "Kulübün sporcuları" : "Sporcularım"} · {all.length}</small>
        </span>
        <span className="yi-rb" style={{ visibility: "hidden" }} />
      </header>

      <div className="yi-ts" aria-label="Süre">
        <i className="yi-dot" style={{ background: groupColor(curG) || "var(--mut2)" }} aria-hidden="true" />
        <span className="yi-tn">
          <b>{label}</b>
          <small>Süreyi Yarış Yönet başlatır</small>
        </span>
        <b className="yi-big num">{sv.phase === "none" ? "--:--" : sv.phase === "down" ? `−${sv.txt.replace(/^0/, "")}` : sv.txt}</b>
      </div>
      <Bayraklar list={liveFlags(data.plan, data.starts, data.rounds, day)} className="yi-bf" />

      <div className="yi-seg" role="tablist">
        {[
          ["sp", kulup ? "Sporcular" : "Sporcularım"],
          ["gr", "Gruplar"],
          ["cz", czN ? `Cezalar · ${czN}` : "Cezalar"],
          ["so", "Sonuçlar"],
        ].map(([k, t]) => (
          <button key={k} type="button" role="tab" className={k === "cz" ? "yi-tcz" : undefined} aria-selected={tab === k} onClick={() => setTab(k)} data-press>
            {t}
          </button>
        ))}
      </div>

      {tab === "sp" && (
        <section className="yi-body">
          {names === null ? (
            <div className="yi-sq">
              {[0, 1, 2].map((i) => (
                <div key={i} className="shimmer" style={{ height: "4.5rem" }} />
              ))}
            </div>
          ) : !mine.length ? (
            <p className="yi-none">Bu yarışın listesinde {kulup ? "kulübün" : "senin"} sporcun yok.</p>
          ) : (
            <>
              {hocalar.length > 0 && (
                <div className="yi-chips">
                  <button type="button" aria-pressed={!hoca} onClick={() => (setHoca(""), setSel(""))} data-press>
                    Hepsi · {all.length}
                  </button>
                  {hocalar.map((h) => (
                    <button key={h.uid} type="button" aria-pressed={hoca === h.uid} onClick={() => (setHoca(h.uid), setSel(""))} data-press>
                      {first(h.name)} · {h.k}
                    </button>
                  ))}
                </div>
              )}
              <p className="yi-k">
                Kanalda {saha.live} / {mine.length}
              </p>
              <div className="yi-sq">
                {mine.map((e) => {
                  const g = gmap[e.sail] || "";
                  const inCh = !!saha.devOf(e.sail);
                  const bd = badge(e.sail);
                  return (
                    <button key={e.sail} type="button" aria-pressed={sel === e.sail} data-off={inCh ? undefined : "1"} data-pen={bd ? "1" : undefined} onClick={() => setSel((x) => (x === e.sail ? "" : e.sail))} data-press>
                      {bd ? <strong className="yi-bd">{bd}</strong> : <em aria-hidden="true" />}
                      {sbN[e.sail] ? (
                        <i className="yi-sbf" aria-label={`${sbN[e.sail]}. sarı bayrak`}>
                          <svg viewBox="0 0 12 12" aria-hidden="true">
                            <path d="M2 1v10" stroke="#8a877e" strokeWidth="1.2" />
                            <path d="M2.6 1.5h7.4v5H2.6z" fill="#e8c33a" stroke="#c9a520" strokeWidth=".6" />
                          </svg>
                          {sbN[e.sail]}
                        </i>
                      ) : null}
                      <b className="num">{e.sail}</b>
                      <span>{first(e.name)}</span>
                      <small>
                        {g && <i style={{ background: groupColor(g) || "#c9c6bd" }} aria-hidden="true" />}
                        {g || "Grupsuz"}
                      </small>
                    </button>
                  );
                })}
              </div>
              {who && (
                <div className="yi-who">
                  <b>
                    {titleTr(who.name)} · {who.sail}
                  </b>
                  <span>{[gmap[who.sail] ? `${gmap[who.sail]} grup` : "", who.cls, saha.devOf(who.sail) ? "kanalda" : "kanalda değil", badge(who.sail), sbN[who.sail] ? `${sbN[who.sail]}. sarı bayrak` : ""].filter(Boolean).join(" · ")}</span>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === "cz" && <section className="yi-body yi-czb">{cezalar}</section>}
      <aside className="yi-side" aria-label="Cezalar">
        <p className="yi-sideh">Cezalar{czN ? ` · ${czN}` : ""}</p>
        {cezalar}
      </aside>

      {tab === "gr" && (
        <section className="yi-body">
          <p className="yi-k">{new Date(`${day}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}</p>
          {!groups.length && <p className="yi-none">Bugünün grupları henüz yüklenmedi.</p>}
          {groups.map((x) => (
            <div key={x.g} className="yi-g" data-dim={x.mine ? undefined : "1"}>
              <button type="button" className="yi-row" onClick={() => setOpen((o) => (o === x.g ? "" : x.g))} aria-expanded={open === x.g} data-press>
                <i className="yi-dot" style={{ background: groupColor(x.g) || "#c9c6bd" }} aria-hidden="true" />
                <span className="yi-n">
                  {x.g}
                  <small>{[`${x.all.length} tekne`, x.mine ? `${kulup ? "kulübün" : "senin"} ${x.mine}` : `${kulup ? "kulübün" : "senin"}ki yok`, gState(x.g)].join(" · ")}</small>
                </span>
                <span className="yi-ch">{open === x.g ? "⌃" : "›"}</span>
              </button>
              {open === x.g && (
                <ul className="yi-gl">
                  {[...x.all]
                    .sort((a, b) => Number(mineSet.has(b)) - Number(mineSet.has(a)) || a.localeCompare(b, "tr", { numeric: true }))
                    .map((s) => (
                      <li key={s} data-mine={mineSet.has(s) ? "1" : undefined}>
                        <b className="num">{s}</b>
                        <span>
                          {titleTr(bySail.get(s)?.name || "")}
                          {badge(s) ? <i className="yi-glp">{badge(s)}</i> : null}
                          {sbN[s] ? <i className="yi-glp" data-sb="1">{sbN[s]}. sarı</i> : null}
                        </span>
                        <small>{bySail.get(s)?.club || ""}</small>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === "so" && (
        <section className="yi-body">
          {!boards.length ? (
            <p className="yi-none">Henüz sonuç yok.</p>
          ) : (
            <>
              {cats.length > 1 && (
                <div className="yi-chips">
                  {cats.map((c) => (
                    <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} data-press>
                      {c}
                    </button>
                  ))}
                </div>
              )}
              {boards.map((b) => {
                const rows = rowsOf(b);
                const my = rows.map((r, i) => ({ ...r, k: cat === "Genel" ? r.p : i + 1 })).filter((r) => mineSet.has(r.sail));
                return (
                  <div key={`${b.cls}-${b.tag}`}>
                    <p className="yi-k">
                      {[b.cls, cat === "Genel" ? "" : cat].filter(Boolean).join(" · ") || "Sonuç"}
                      <span>{b.tag}</span>
                    </p>
                    {my.length > 0 && (
                      <>
                        {my.map((r) => (
                          <div key={`m${r.sail}`} className="yi-r" data-mine="1">
                            <b className="num">{r.k}</b>
                            <span>
                              {r.sail} · {r.name}
                              <small>{r.t != null && r.t !== "" ? `${r.t} puan` : ""}</small>
                            </span>
                          </div>
                        ))}
                        <p className="yi-k yi-k2">Hepsi</p>
                      </>
                    )}
                    {rows.slice(0, 30).map((r, i) => (
                      <div key={r.sail || i} className="yi-r" data-mine={mineSet.has(r.sail) ? "1" : undefined}>
                        <b className="num">{cat === "Genel" ? r.p : i + 1}</b>
                        <span>
                          {r.sail} · {r.name}
                          <small>{[r.club, r.t != null && r.t !== "" ? `${r.t} puan` : ""].filter(Boolean).join(" · ")}</small>
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}

      {tab === "sp" && mine.length > 0 && (
        <div className="yi-bar">
          {saha.ptt.rec || saha.ptt.arm ? (
            <>
              <span className="yi-rec">
                {saha.ptt.rec ? `Konuşuyorsun · ${saha.tname}` : "Mikrofon açılıyor…"} <b className="num">{saha.ptt.rec ? `${Math.floor(recSec / 60)}:${pad(recSec % 60)}` : ""}</b>
              </span>
              <button type="button" className="yi-m" onClick={(e) => saha.talk(e)} disabled={!saha.ptt.rec} data-press>
                Bitir
              </button>
              <button type="button" onClick={saha.ptt.cancel} data-press>
                Vazgeç
              </button>
            </>
          ) : (
            <>
              <button type="button" className="yi-m" onClick={(e) => saha.talk(e, who)} data-press>
                {who ? `Konuş · ${first(who.name)}` : "Hepsiyle konuş"}
              </button>
              <button type="button" onClick={() => setYaz(true)} data-press>
                Mesaj
              </button>
            </>
          )}
        </div>
      )}

      <Sheet open={yaz} onClose={() => setYaz(false)} title={who ? `Mesaj · ${titleTr(who.name)}` : kulup ? "Mesaj · kulübün sporcuları" : "Mesaj · sporcularım"}>
        <div className="yi-yaz">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={200} placeholder="Mesaj" />
          <button type="button" className="btn btn-primary" onClick={send} disabled={!text.trim()} data-press>
            Gönder
          </button>
        </div>
      </Sheet>
    </main>
  );
}

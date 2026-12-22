"use client";

import { useEffect, useRef, useState } from "react";
import { card } from "@/components/ui/Page";
import { Loading } from "@/components/ui/Loader";
import { useToast } from "@/components/ui/ToastProvider";
import { bornYear, findOurs, followKey, raceYear, sheetMatch, withCats } from "@/lib/resultSheet";
import { rowRanks, sheetFilters, sheetRows } from "@/lib/raceLive";
import { fleetsOf } from "@/lib/sharedRace";
import { loadSheets } from "@/features/athletes/raceLiveStore";
import { importResults, importToast } from "@/features/athletes/resultsImport";
import { saveRaceFollow, saveRaceResults } from "@/features/athletes/races";
import { Bar } from "@/features/training/Countdown";
import { Sheet } from "@/components/ui/Sheet";
import { RaceResults } from "@/features/athletes/RaceResults";
import { openFile } from "@/features/athletes/fileActions";
import { placeMove, stampResults } from "@/lib/raceDay";
import { todayStr } from "@/lib/utils/format";
import { t as tr } from "@/lib/i18n";

// Sonuçlar (Seyhun 2026-10-29 onayı, örnek yaris-tasarim/sonuclar-genel-sira.png): süzgeçler Bizimkiler · Takip · Genel · Junior · Kızlar ·
// Junior Kızlar, altında arama (ad, yelken no, kulüp). Her liste lacivert başlıklı ("ILCA 4 · 42 kişi") aynı satırlarla: solda her zaman büyük
// GENEL sıra (ilk 3 camgöbeği; Junior/Kızlar süzgecinde de genel sıra), ortada 1. satır ad (doğum yılı), 2. satır yelken no · kulüp (kulüp
// uzunsa "…"), 3. satır Junior / Kızlar / Junior Kızlar sıraları kutularda (birinci dolu camgöbeği); sağda net puan, Genel/Takip'te ☆.
// ☆ ile genel listeden sporcu bu yarış için takibe alınır (race.follow, followKey), Takip'te görünür. Bizimkiler açık mavi, solda camgöbeği
// çizgi; Genel'de ilk 10, sonra Tümü. Üstte sınıf seçici (her yüklenen PDF kendi sınıfıyla; bizimkilerin sınıfı noktalı ve açılışta seçili;
// o sınıfta bizimkiler yoksa Bizimkiler düğmesi çıkmaz). Altta sınıf başına yükleme günü ve "Sonuç PDF'i ekle"; hiç yoksa büyük "Sonuç PDF'i yükle".
const TOP = 10;
const SUB = ["Junior", "Bambino"];
const shortDay = (s) => (s ? new Date(`${s.slice(0, 10)}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) : "");
const ptsOf = (p) => (p === "" || p == null ? "" : String(p).replace(".", ","));
const yearOf = (s) => String(bornYear(s) || "");

// Listede bulunmayan sporcunun ek sıraları (kayıtlı sonuçtan): kategori, kızlar, kategori kızları
const boxesOf = (x) =>
  [
    x?.grp && x.fp && [x.grp, x.fp, x.fn],
    x?.cp && SUB.includes(x.cat) && [x.cat, x.cp, x.cn],
    x?.gp && [tr("Kızlar"), x.gp, x.gn],
    x?.jp && SUB.includes(x.cat) && [`${x.cat} Kızlar`, x.jp, x.jn],
  ].filter(Boolean);

function Table({ title, count, children }) {
  return (
    <div className={`${card} mt-3 overflow-hidden`}>
      <div className="flex justify-between gap-3 bg-deep px-3.5 py-2.5 text-[0.875rem] font-bold text-white">
        <span className="truncate">{title}</span>
        <span className="shrink-0 font-semibold text-white/70">{count}</span>
      </div>
      <ul className="divide-y divide-line">{children}</ul>
    </div>
  );
}

// Satır (3 haneli sıra tek satırda, biraz küçük; Seyhun 2026-11-10 "3 haneli olunca alta sarkıyor"): büyük genel sıra · ad (yıl) / yelken no · kulüp / kategori sıraları · net (· ☆)
// move: dünden fark (Bizimkiler, ↑2 / ↓1; Seyhun 2026-10-30 Sonuç sekmesi)
function Row({ pos, name, born, sail, club, ranks = [], pts, mine, star, followed, onStar, move = null }) {
  return (
    <li className={`relative flex items-start gap-2.5 py-2.5 pl-2.5 pr-3 ${mine ? "bg-accbg/60" : ""}`}>
      {mine && <i className="absolute inset-y-2 left-0 w-1 rounded-r bg-acc" />}
      <span className={`w-11 shrink-0 whitespace-nowrap text-center font-extrabold leading-tight tracking-[-0.02em] tabular-nums ${pos >= 100 ? "text-[1.125rem] leading-[1.75rem]" : "text-[1.375rem]"} ${pos && pos <= 3 ? "text-acc" : ""}`}>{pos || "–"}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1">
          <b className="min-w-0 truncate text-[0.9375rem] font-semibold">{name}</b>
          {born && <span className="shrink-0 text-[0.8125rem] tabular-nums text-mut">({born})</span>}
          {move ? <span className={`shrink-0 text-[0.8125rem] font-semibold tabular-nums ${move > 0 ? "text-acc" : "text-warn"}`}>{move > 0 ? `↑${move}` : `↓${-move}`}</span> : null}
        </span>
        {(sail || club) && (
          <span className="mt-0.5 flex gap-1 text-[0.78rem] text-mut">
            {sail && <span className="shrink-0 tabular-nums">{sail}</span>}
            {sail && club && <span className="shrink-0">·</span>}
            {club && <span className="min-w-0 truncate">{club}</span>}
          </span>
        )}
        {ranks.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {ranks.map(([l, p, n]) => (
              <span key={l} className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[0.71875rem] font-semibold ${p === 1 ? "bg-acc text-white" : "bg-accbg text-acc"}`}>
                {l} <b>{p}.</b>
                <small className="opacity-70">/{n}</small>
              </span>
            ))}
          </span>
        )}
      </span>
      {pts && (
        <span className="shrink-0 text-right leading-tight">
          <b className="block text-[1.0625rem] font-bold tabular-nums">{pts}</b>
          <small className="text-[0.65625rem] text-mut">{tr("net")}</small>
        </span>
      )}
      {star &&
        (onStar ? (
          <button type="button" onClick={onStar} aria-pressed={followed} aria-label={followed ? tr("Takibi bırak") : tr("Takip et")} className={`-my-1 w-6 shrink-0 self-center py-2 text-center text-[1.125rem] leading-none active:scale-90 ${followed ? "text-acc" : "text-mut"}`}>
            {followed ? "★" : "☆"}
          </button>
        ) : (
          <span className="w-6 shrink-0" />
        ))}
    </li>
  );
}

export function ResultsTab({ orgId, race, ours, club, onRace }) {
  const toast = useToast();
  const pick = useRef(null);
  const [want, setView] = useState(ours.length ? "ours" : "all"); // ours | follow | all | Junior | girls | Junior-girls …
  const [sheets, setSheets] = useState(null);
  const [cls, setCls] = useState(""); // seçili sınıf; boşsa bizimkilerin sınıfı
  const [more, setMore] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  // Elle yaz (2026-10-28, sonuçların tek yeri burası): PDF yoksa sıra ve tekne sayısı, yüklenen belgeler (aç, sil); yazdıkça kısa süre sonra kaydedilir
  const [hand, setHand] = useState(false);
  const wait = useRef(null);
  const edit = (v, add = []) => {
    const results = stampResults(race.results, v, todayStr());
    onRace({ ...race, results, athleteIds: add.length ? [...new Set([...race.athleteIds, ...add])] : race.athleteIds });
    clearTimeout(wait.current);
    wait.current = setTimeout(() => saveRaceResults(orgId, race.id, results, add).catch(() => toast("Sonuç kaydedilemedi")), add.length ? 0 : 800);
  };
  useEffect(() => () => clearTimeout(wait.current), []);
  // Genel liste: sonuç belgeleri değişince (başka cihazdan yeni sonuç, sayfa açıkken; Seyhun 2026-11-10) yeniden okunur
  const filesKey = (race.results?.files || []).map((f) => f.id).join();
  useEffect(() => {
    let on = true;
    loadSheets(orgId, race.id).then(
      (l) => on && setSheets(l),
      () => on && setSheets((p) => p || []),
    );
    return () => {
      on = false;
    };
  }, [orgId, race.id, filesKey]);

  const upload = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const got = await importResults({ orgId, race, athletes: ours, club, file });
      got.results = stampResults(race.results, got.results, todayStr());
      await saveRaceResults(orgId, race.id, got.results, got.extra);
      onRace({ ...race, results: got.results, athleteIds: [...new Set([...race.athleteIds, ...got.extra])] });
      setSheets(await loadSheets(orgId, race.id).catch(() => sheets));
      setCls("");
      setView(ours.length ? "ours" : "all");
      toast(importToast(got));
    } catch (e) {
      toast(e?.message || "Sonuçlar okunamadı");
    }
    setBusy(false);
  };

  // Her sınıfın son yüklenen listesi (birden çok PDF: Optimist, ILCA 4, ILCA 6 …; aynı sınıf yeniden yüklenirse yenisi; sharedRace.fleetsOf).
  // Yaş kategorileri (ILCA 4 Junior) doğum yılından; daha önce yüklenen listelerde de
  const fleets = withCats(fleetsOf(sheets || []), raceYear(race));
  const pool = [...ours, ...club.filter((a) => !ours.some((o) => o.id === a.id))];
  const found = findOurs(fleets, pool);
  const res = race.results || {};
  // Bizimkilerin sınıfları (noktalı); açılışta ilki seçili
  const oursFi = new Set(ours.map((a) => found[a.id]?.fi).filter((i) => i != null));
  const fleet = fleets.find((f) => f.cls === cls) || fleets[[...oursFi][0] ?? 0];
  // Bizimkiler: seçili sınıftakiler (listede bulunanlar ya da sonucu bu sınıfa yazılanlar); sonucu olmayanlar en sonda
  const inFleet = (a) => (found[a.id] ? fleets[found[a.id].fi] === fleet : !res.rows?.[a.id]?.cls || res.rows[a.id].cls === fleet?.cls);
  const mine = ours.filter((a) => fleets.length < 2 || inFleet(a));
  // Bu sınıfta bizimkiler yoksa Bizimkiler düğmesi çıkmaz, Genel açılır
  const view = want === "ours" && fleet && !mine.length ? "all" : want;
  const filter = view === "ours" ? "all" : view;
  // Takip: bu yarış için yıldızlananlar (sınıf + yelken no ya da ad)
  const follow = new Set(race.follow || []);
  const isFollowed = (r) => !!fleet && follow.has(followKey(fleet.cls, r));
  const all = view === "follow" ? sheetRows(fleet, "all").filter(isFollowed).map((r) => ({ ...r, pos: r.rank || r.pos })) : sheetRows(fleet, filter);
  const rows = q.trim() ? all.filter((r) => sheetMatch(r, q)) : all;
  const nFollow = fleet ? fleet.rows.filter(isFollowed).length : 0;
  const toggle = (r) => {
    const k = followKey(fleet.cls, r);
    const next = follow.has(k) ? [...follow].filter((x) => x !== k) : [...follow, k];
    onRace({ ...race, follow: next });
    saveRaceFollow(orgId, race.id, next).catch(() => toast("Takip kaydedilemedi"));
  };
  const ranks = fleet ? rowRanks(fleet) : {};
  const hit = new Set(Object.values(found).filter((x) => fleets[x.fi] === fleet).map((x) => x.ri));
  const rowOf = (id) => {
    const f = found[id];
    return f ? fleets[f.fi]?.rows[f.ri] : null;
  };
  const sailOf = (a) => rowOf(a.id)?.sail || a.sailNo || "";
  const sorted = [...mine]
    .filter((a) => !q.trim() || sheetMatch({ name: a.studentName, club: rowOf(a.id)?.club, sail: sailOf(a) }, q))
    .sort((a, b) => (res.rows?.[a.id]?.place || 999) - (res.rows?.[b.id]?.place || 999));
  const firstX = sorted.map((a) => res.rows?.[a.id]).find((x) => x?.place);
  const oursCls = fleet?.cls || firstX?.cls || "";
  const oursN = fleet?.rows.length || firstX?.n || 0;
  // Yüklenenler: sınıf başına son yükleme günü
  const upAt = new Map();
  for (const sh of sheets || []) for (const f of sh.fleets || []) if (f?.cls && f.rows?.length) upAt.set(f.cls, sh.at);
  const lastFile = (res.files || []).at(-1);
  const loaded = !!fleet || !!lastFile;
  const chip = (on) => `h-8 shrink-0 rounded-full px-3 text-[0.8125rem] font-semibold active:scale-95 ${on ? "bg-acc text-white" : "bg-card ring-1 ring-line"}`;
  const filters = [...(mine.length || !fleet ? [["ours", tr("Bizimkiler · {n}", { n: mine.length })]] : []), ...(fleet ? [["follow", tr("Takip · {n}", { n: nFollow })], ...sheetFilters(fleet)] : [["all", tr("Genel")]])];
  const star = view === "all" || view === "follow";

  return (
    <>
      {fleets.length > 0 && (
        <div className="mt-3 flex gap-1 overflow-x-auto rounded-2xl bg-line/60 p-1 [scrollbar-width:none]" role="tablist" aria-label={tr("Sınıf")}>
          {fleets.map((f, i) => (
            <button
              key={f.cls}
              type="button"
              role="tab"
              onClick={() => (setCls(f.cls), setView((v) => (v === "follow" ? v : oursFi.has(i) ? "ours" : "all")), setMore(false))}
              aria-selected={fleet === f}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[0.84375rem] font-semibold active:scale-95 ${fleet === f ? "bg-deep text-white" : "text-fg2"}`}
            >
              {oursFi.has(i) && <i className={`size-1.5 rounded-full ${fleet === f ? "bg-white" : "bg-acc"}`} />}
              {f.cls}
              <small className={`text-[0.71875rem] font-semibold ${fleet === f ? "text-white/70" : "text-mut"}`}>{f.rows.length}</small>
            </button>
          ))}
        </div>
      )}
      <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {filters.map(([k, l]) => (
          <button key={k} type="button" onClick={() => (setView(k), setMore(false))} aria-pressed={view === k} className={chip(view === k)}>
            {l}
          </button>
        ))}
      </div>
      {(fleet || mine.length > 0) && (
        <input
          type="search"
          value={q}
          onChange={(e) => (setQ(e.target.value), setMore(false))}
          placeholder={tr("Ara: ad, yelken no, kulüp")}
          aria-label={tr("Sonuçlarda ara")}
          enterKeyHint="search"
          className="mt-3 h-10 w-full rounded-xl bg-card px-3.5 text-[0.9375rem] ring-1 ring-line placeholder:text-mut focus:outline-none focus:ring-acc"
        />
      )}

      {view === "ours" ? (
        <Table title={oursCls || tr("Bizimkiler")} count={oursN ? tr("{n} kişi", { n: oursN }) : ""}>
          {!sorted.length && <li className="px-4 py-6 text-center text-[0.875rem] text-mut">{q.trim() && mine.length ? tr("Bulunamadı.") : tr("Yarışta sporcu seçilmedi.")}</li>}
          {sorted.map((a) => {
            const x = res.rows?.[a.id];
            const r = rowOf(a.id);
            const f = found[a.id];
            return (
              <Row
                key={a.id}
                pos={x?.place}
                mine
                name={a.studentName}
                born={yearOf(r?.born)}
                sail={sailOf(a)}
                club={x?.place ? r?.club || "" : x?.note || tr("Sonuç yok")}
                ranks={x?.place ? (f && fleets[f.fi] === fleet ? ranks[f.ri] : boxesOf(x)) || [] : []}
                pts={x?.place ? ptsOf(r?.pts) : ""}
                move={placeMove(res, a.id)}
              />
            );
          })}
        </Table>
      ) : !sheets ? (
        <Loading label="Sonuçlar yükleniyor" className="py-8" />
      ) : !fleet ? (
        <p className={`${card} mt-3 px-4 py-6 text-center text-[0.875rem] text-mut`}>{res.files?.length ? tr("Genel sıralama için sonuç PDF'ini yeniden yükle.") : tr("Sonuç PDF'i yüklenmedi.")}</p>
      ) : (
        <Table
          title={[fleet.cls, filter !== "all" ? filters.find(([k]) => k === view)?.[1].replace(/ · \d+$/, "") : ""].filter(Boolean).join(" · ")}
          count={q.trim() ? `${rows.length} / ${all.length} kişi` : `${rows.length} kişi`}
          star={star}
        >
          {!rows.length && <li className="px-4 py-6 text-center text-[0.875rem] text-mut">{view === "follow" && !q.trim() ? tr("Takip ettiğin sporcu yok.") : tr("Bulunamadı.")}</li>}
          {(more || q.trim() || view === "follow" ? rows : rows.slice(0, TOP)).map((r) => (
            <Row
              key={r.i}
              pos={r.rank || r.pos}
              mine={hit.has(r.i)}
              name={r.name}
              born={yearOf(r.born)}
              sail={r.sail}
              club={r.club}
              ranks={ranks[r.i]}
              pts={ptsOf(r.pts)}
              star={star}
              followed={isFollowed(r)}
              onStar={hit.has(r.i) ? null : () => toggle(r)}
            />
          ))}
          {!more && !q.trim() && view !== "follow" && rows.length > TOP && (
            <li>
              <button type="button" onClick={() => setMore(true)} data-press className="btn btn-text btn-sm w-full text-acc">
                {tr("Tümünü göster")} · {rows.length}
              </button>
            </li>
          )}
        </Table>
      )}

      <input ref={pick} type="file" accept="application/pdf,image/*,.pdf" className="hidden" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ""))} />
      {loaded ? (
        <>
          {upAt.size > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 px-1 text-[0.8125rem] text-mut">
              {[...upAt].map(([c, at]) => (
                <span key={c} className="truncate">
                  {c}
                  {at ? ` · ${shortDay(at)}` : ""}
                </span>
              ))}
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setHand(true)} data-press className="btn btn-secondary h-12 flex-1">
              {tr("Elle yaz")}
            </button>
            <button type="button" disabled={busy} onClick={() => pick.current?.click()} data-press className="btn btn-secondary h-12 flex-[2]">
              {tr("Sonuç PDF'i ekle")}
            </button>
          </div>
        </>
      ) : (
        <Bar>
          {ours.length > 0 && (
            <button type="button" onClick={() => setHand(true)} data-press className="btn btn-text mb-1 w-full text-acc">
              {tr("PDF yok, elle yaz")}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => pick.current?.click()} data-press className="btn btn-primary h-14 w-full">
            {tr("Sonuç PDF'i yükle")}
          </button>
        </Bar>
      )}
      <Sheet open={hand} onClose={() => setHand(false)} title="Sonuçlar">
        <RaceResults orgId={orgId} race={race} athletes={ours} club={club} upload={false} onChange={(v) => edit(v)} onAddAthletes={(ids) => edit(race.results, ids)} onOpen={(f) => openFile(f)} />
      </Sheet>
    </>
  );
}

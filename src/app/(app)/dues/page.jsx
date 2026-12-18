"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BackButton } from "@/components/ui/BackButton";
import { ListHead } from "@/components/ui/Row";
import { buttonClass } from "@/components/ui/buttonClass";
import { Loading } from "@/components/ui/Loader";
import { Sheet } from "@/components/ui/Sheet";
import { PickSheet } from "@/components/ui/PickSheet";
import { AddButton } from "@/components/ui/AddButton";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import { isActive, loadAthletes, useDikili } from "@/features/athletes/data";
import { monthLabel } from "@/features/athletes/attendanceReport";
import { EXCEL_UPLOAD } from "@/features/bank/LedgerCard";
import { deleteStatement, loadDuesRange, loadMovementsRange, loadStatements, saveCfg, saveMonth, saveRoster, uploadStatement } from "@/features/dues/duesData";
import { allocate, athleteDues, dropGroup, moveGroup, gridOf, historyOf, incomeOf, lastMonths, movKey, payerOf, paymentsOf, pendingOf, splitAmount, words } from "@/lib/dues";
import { money } from "@/lib/bankSheet";
import { todayStr } from "@/lib/utils/format";
import { saveSum } from "@/lib/homeTiles";
import { rosterOf } from "@/lib/duesAuto";
import { dueDayOf, unpaidOf } from "@/lib/duesRemind";
import { DuesRemind } from "@/features/dues/DuesRemind";
import { useData } from "@/features/data/DataProvider";
import { doc } from "firebase/firestore";
import { updateDoc } from "@/lib/firebase/write";
import { db } from "@/lib/firebase/clientApp";
import { locale, t as tr } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

// Aidatlar (ana hesap + sporcu yetkisi). Ay seçimi yok: sporcu sporcu son 12 ayın borcu.
// Gruplar: Borcu var (borca göre) · Borcu yok · Aidat sayılmayanlar. Satıra dokun: 12 aylık şerit, ödeme geçmişi (sil), "Ödeme ekle", sporcuya özel ayar.
// Ödeme (nakit, banka, geçmiş tarihli) en eski borçlu aydan başlayarak aylara dağıtılır (allocate); aylar elle de seçilir.
// Bankadan gelen ve sporcuya yazılmamış paralar "Eşleştir"de; onaylanınca da en eski borçlu aya yazılır.
// Aidat tutarı, hatırlatma ve ay ödemeleri (Excel) ayar düğmesinde; banka Excel'i yükleme kapalı (EXCEL_UPLOAD, LedgerCard.jsx).
export default function DuesPage() {
  useT(); // dil değişince sayfa yeniden çizilir
  const { profile } = useAuth();
  const router = useRouter();
  const allowed = profile?.role === "owner" && canSeeAthletes(profile?.email);
  useEffect(() => {
    if (profile && !allowed) router.replace("/");
  }, [profile, allowed, router]);
  if (!allowed) return null;
  // Kulüp hesapları ve öteki ana hesaplar (Seyhun 2026-12-07 "banka şimdilik olmasın, hep manuel giriş", örnek
  // https://claude.ai/artifact/YDNJwJ9ACYGmooMcdWVYYw): banka düğmesi, eşleştirme, banka maili ve ödeme türü yok. Velora ana hesabı aynı.
  return <Dues uid={profile.uid} duesAt={profile.duesAt} sade={!isVeloraAdmin(profile.email)} />;
}

const day = (s) => String(s || "").slice(0, 10);
const TL = (n) => `${money(n).replace(/,00$/, "")} ₺`;
const card = "rounded-[1.25rem] border border-line bg-card";
const shortMonth = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString(locale(), { month: "short" }).replace(".", "");
// "12.09.2026", "2026-09-12…" → "12 Eyl"
function dayShort(v) {
  const s = String(v || "");
  const m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/) || s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s.slice(0, 10);
  const [y, mo, d] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  return new Date(`${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" }).replace(".", "");
}
const VIA = (v) => tr(v === "cash" ? "Nakit" : "Banka");
const monthsText = (list) => list.map(shortMonth).join(", ");
// "Eylül, Ekim" (ödemenin yazıldığı aylar, uzun ad)
const monthsLong = (list) => list.map((ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString(locale(), { month: "long" })).join(", ");

function Dues({ uid, duesAt, sade = false }) {
  const toast = useToast();
  const { members } = useData();
  // Ana hesaba "Aidat: N sporcu ödemedi" bildirimi (son günün ertesi, plan-reminders.mjs): varsayılan açık, bir kez yazılır
  const [notifyAt, setNotifyAt] = useState(duesAt ?? "10:00");
  useEffect(() => {
    if (duesAt == null) updateDoc(doc(db, "users", uid), { duesAt: "10:00" }).catch(() => {});
  }, [duesAt, uid]);
  const { data, err, reload } = useDikili("list", loadAthletes);
  const thisMonth = todayStr().slice(0, 7);
  const [yms] = useState(() => lastMonths(thisMonth, 12));
  const [d, setD] = useState(null); // { cfg, months }
  const [mv, setMv] = useState(null); // { movements } | { error }
  const [tick, setTick] = useState(0);
  const [openId, setOpenId] = useState(""); // açılan satır
  const [payFor, setPayFor] = useState(null); // ödeme eklenen sporcu
  const [monthOpen, setMonthOpen] = useState(""); // ay ödemeleri
  const [matchOpen, setMatchOpen] = useState(false);
  const [warnOpen, setWarnOpen] = useState(false);
  const [setOpen, setSetOpen] = useState(false);
  const [q, setQ] = useState("");
  const [pickOpen, setPickOpen] = useState(false); // Ödeme ekle: sporcu seç
  const addRef = useRef(null); // iPad'de sporcu listesi "+ Ödeme"nin altında açılır

  // Mail gelince sunucu aidatı kendiliğinden yazabilir: uygulamaya dönünce yeniden okunur (eski kayıtla üstüne yazılmasın)
  const [fresh, setFresh] = useState(0);
  useEffect(() => {
    const on = () => document.visibilityState === "visible" && setFresh((n) => n + 1);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  useEffect(() => {
    let live = true;
    loadDuesRange(uid, yms).then(
      (x) => live && setD(x),
      () => live && setD({ cfg: {}, months: {}, error: true }),
    );
    return () => {
      live = false;
    };
  }, [uid, yms, fresh]);
  useEffect(() => {
    let live = true;
    (sade ? Promise.resolve({ movements: [] }) : loadMovementsRange(uid, yms[0], yms.at(-1))).then(
      (x) => live && setMv(x),
      () => live && setMv({ movements: [], error: true }),
    );
    return () => {
      live = false;
    };
  }, [uid, yms, tick, sade]);

  // Sunucunun eşleştirme listesi (yalnız adlar): sporcular değişince yazılır
  useEffect(() => {
    if (sade || !data?.athletes || !d || d.error) return;
    const roster = rosterOf(data.athletes.filter(isActive), d.cfg);
    if (roster.length && JSON.stringify(roster) !== JSON.stringify(d.cfg.roster || [])) {
      saveRoster(uid, roster).then(() => setD((p) => ({ ...p, cfg: { ...p.cfg, roster } })), () => {});
    }
  }, [data, d, uid, sade]);

  // Ana sayfadaki Aidatlar kartı için bu ayın özeti bu cihazda saklanır (ek okuma yok)
  useEffect(() => {
    if (!data || !d || d.error || !mv) return;
    const active = (data.athletes || []).filter(isActive);
    const t = gridOf(active, d.months, d.cfg, yms).totals[thisMonth];
    const pending = mv.error ? 0 : pendingOf(mv.movements, d.months, active, d.cfg, yms).length;
    saveSum("dues", { ym: thisMonth, paidCount: t.paidCount, count: t.count, pending });
  }, [data, d, mv, yms, thisMonth]);

  if (err)
    return (
      <Shell>
        <button onClick={reload} className={`mt-4 w-full px-4 py-4 text-left text-[0.875rem] ${card}`}>
          <span className="block font-semibold text-rec">{err.text}</span>
          <span className="text-mut">{tr("Tekrar denemek için dokun")}</span>
        </button>
      </Shell>
    );
  if (!data || !d) return <Shell><Loading label={tr("Aidatlar yükleniyor")} /></Shell>;

  const { cfg, months } = d;
  const active = (data.athletes || []).filter(isActive);
  const pending = mv && !mv.error ? pendingOf(mv.movements, months, active, cfg, yms) : [];
  const rows = active.map((a) => ({ a, info: athleteDues(a, cfg, months, yms), hist: historyOf(a, months, yms) }));
  const qw = words(q).join(" ");
  const found = rows.filter((r) => !qw || words(`${r.a.studentName} ${r.a.parentName}`).join(" ").includes(qw));
  const byName = (x, y) => String(x.a.studentName).localeCompare(String(y.a.studentName), "tr");
  const isBurs = (r) => !!cfg.burs?.[r.a.id];
  const isOff = (r) => isBurs(r) || ["free", "none"].includes(r.info.now.state);
  const oweRows = found.filter((r) => r.info.debt > 0).sort((x, y) => y.info.debt - x.info.debt || byName(x, y));
  const okRows = found.filter((r) => !(r.info.debt > 0) && !isOff(r)).sort(byName);
  const offRows = found.filter((r) => !(r.info.debt > 0) && isOff(r) && !isBurs(r)).sort(byName);
  const bursRows = found.filter((r) => !(r.info.debt > 0) && isBurs(r)).sort(byName);
  const debtAll = rows.reduce((s, r) => s + r.info.debt, 0);
  const owers = rows.filter((r) => r.info.debt > 0).length;
  const owed = unpaidOf(gridOf(active, months, cfg, [thisMonth]).rows.map((r) => r.cells[thisMonth]));
  const fees = Object.entries(cfg.fees || {}).filter(([, v]) => v > 0);
  const sub = !(cfg.fee > 0) ? tr("{n} sporcu", { n: active.length }) : debtAll > 0 ? `${tr("{n} borçlu", { n: owers })} · ${TL(debtAll)}` : tr("Borç yok");
  const inc = incomeOf(active, months, cfg, yms);
  const pct = inc.now.expected > 0 ? Math.min(1, inc.now.paid / inc.now.expected) : 0;

  // Birden çok ay kaydını tek seferde yazar
  async function writeMonths(next, msg) {
    setD((p) => ({ ...p, months: { ...p.months, ...next } }));
    try {
      await Promise.all(Object.entries(next).map(([ym, m]) => saveMonth(uid, ym, m)));
      if (msg) toast(msg);
    } catch {
      toast("Kaydedilemedi");
    }
  }
  const writeMonth = (ym, next, msg) => writeMonths({ [ym]: next }, msg);
  async function writeCfg(next) {
    setD((p) => ({ ...p, cfg: next }));
    await saveCfg(uid, next).catch(() => toast("Ayar kaydedilemedi"));
  }
  const learn = (payers, m, picks) => {
    let changed = false;
    for (const a of picks) {
      const p = payerOf(m.desc, a);
      if (p && !(payers[a.id] || []).includes(p)) {
        payers[a.id] = [...(payers[a.id] || []), p].slice(-4);
        changed = true;
      }
    }
    return changed;
  };
  // Elle ödeme: parçaları aylara yazar; aynı ödeme grp ile tek satır görünür
  function addPayment(a, { parts, via, date }) {
    const grp = `g${Date.now().toString(36)}`;
    const at = new Date().toISOString();
    const next = {};
    for (const { ym, amt } of parts) {
      const m = next[ym] || months[ym] || {};
      next[ym] = { ...m, paid: { ...(m.paid || {}), [a.id]: [...(m.paid?.[a.id] || []), { amt, via, date, by: "aidat", at, grp }] } };
    }
    const total = parts.reduce((s, p) => s + p.amt, 0);
    writeMonths(next, `${a.studentName}: ${tr("{x} yazıldı", { x: TL(total) })} (${monthsText(parts.map((p) => p.ym))})`);
  }
  // Banka onayı: ödeme sporcu(lar)a, en eski borçlu aydan başlayarak yazılır; gönderen adı öğrenilir. list: [{ ym, m, picks }]
  async function takeBank(list) {
    const payers = { ...(cfg.payers || {}) };
    let learned = false;
    const cur = { ...months };
    const next = {};
    const put = (ym, doc) => ((cur[ym] = doc), (next[ym] = doc));
    for (const { ym, m, picks } of list) {
      const k = movKey(m);
      const at = new Date().toISOString();
      let landed = false;
      for (const [a, amt] of splitAmount(m.amount, picks, cfg)) {
        // Ödeme geldiği aydan sonraki aylara kendiliğinden yazılmaz (sunucu da böyle; duesAuto.js)
        for (const part of allocate(amt, a, cfg, cur, yms.filter((x) => x <= ym), null, ym)) {
          const mo = cur[part.ym] || {};
          put(part.ym, { ...mo, paid: { ...(mo.paid || {}), [a.id]: [...(mo.paid?.[a.id] || []), { amt: part.amt, via: "eft", date: m.date, mov: k, desc: String(m.desc).slice(0, 120), at }] } });
          if (part.ym === ym) landed = true;
        }
      }
      if (!landed) {
        const mo = cur[ym] || {};
        put(ym, { ...mo, used: [...new Set([...(mo.used || []), k])] });
      }
      learned = learn(payers, m, picks) || learned;
    }
    if (learned) writeCfg({ ...cfg, payers });
    await writeMonths(next);
    toast(list.length === 1 ? `${list[0].picks.map((a) => a.studentName).join(", ")}: ${tr("{x} yazıldı", { x: TL(list[0].m.amount) })}` : tr("{n} ödeme yazıldı", { n: list.length }));
  }
  // Burslu: hiçbir ay borç sayılmaz, ödeyen/ödemeyen sayısına girmez (aidatı 0 yazmak da burslu yapar)
  const setBurs = (a, yes) => {
    const burs = { ...(cfg.burs || {}) };
    if (yes) burs[a.id] = true;
    else delete burs[a.id];
    writeCfg({ ...cfg, burs, fees: yes ? { ...(cfg.fees || {}), [a.id]: null } : cfg.fees });
    toast(tr(yes ? "{x} burslu" : "{x} artık burslu değil", { x: a.studentName }));
  };
  const ignore = (ym, m) => writeMonth(ym, { ...(months[ym] || {}), ignored: [...(months[ym]?.ignored || []), movKey(m)] }, "Aidat değil olarak işaretlendi");

  // Satırın sağı: borç (kırmızı), burslu etiketi, sayılmıyor yazısı ya da borcu yoksa yeşil ✓
  const right = (info, burs) => {
    if (info.debt > 0) return <span className="text-[0.9375rem] font-bold tabular-nums text-rec">{info.dueMonths.length > 1 ? `${info.dueMonths.length} ay · ` : ""}{TL(info.debt)}</span>;
    if (burs) return <span className="rounded-full bg-accbg px-2 py-0.5 text-[0.75rem] font-semibold text-acc">{tr("Burslu")}</span>;
    if (info.now.state === "none") return <span className="text-[0.8125rem] font-semibold text-mut">{tr("Başlamadı")}</span>;
    if (info.now.state === "free") return <span className="text-[0.8125rem] font-semibold text-mut">{tr("Sayılmıyor")}</span>;
    if (!(cfg.fee || info.fee)) return null;
    return (
      <span role="img" aria-label={tr("Borcu yok")} className="grid size-6 place-items-center rounded-full bg-ok/15 text-ok">
        <Icon name="check" className="size-3.5 [stroke-width:3]" />
      </span>
    );
  };
  const row = (r) => {
    const on = openId === r.a.id;
    const last = r.hist[0];
    return (
      <li key={r.a.id} className="border-t border-line first:border-t-0">
        <button type="button" onClick={() => setOpenId(on ? "" : r.a.id)} aria-expanded={on} data-press="row" className="flex min-h-[3.5rem] w-full items-center gap-3 py-2.5 text-left">
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[0.9375rem] font-semibold">{r.a.studentName}</b>
            <small className="block truncate text-[0.8125rem] text-mut">{last ? `${tr("Son ödeme")} ${dayShort(last.date)} · ${tr("{m} aidatı", { m: monthsLong(last.months) })}` : tr("Ödeme yok")}</small>
          </span>
          <span className="shrink-0">{right(r.info, isBurs(r))}</span>
          <Icon name="chev" className={`size-4 shrink-0 text-mut transition-transform ${on ? "rotate-90" : ""}`} />
        </button>
        {on && (
          <AthleteView
            key={r.a.id}
            a={r.a}
            info={r.info}
            hist={r.hist}
            cfg={cfg}
            yms={yms}
            onPay={() => setPayFor(r.a)}
            onDrop={(g) => writeMonths(dropGroup(r.a, months, g), "Ödeme silindi")}
            onMove={(g, picked) => writeMonths(moveGroup(r.a, months, g, picked, cfg), tr("{m} aidatına yazıldı", { m: monthsLong(picked) }))}
            onStart={(ym) => (writeCfg({ ...cfg, start: { ...(cfg.start || {}), [r.a.id]: ym } }), toast(`${r.a.studentName}: ${tr("aidat {m} ayından başlıyor", { m: monthLabel(ym) })}`))}
            onFree={(ym, yes) => {
              const free = { ...(months[ym]?.free || {}) };
              if (yes) free[r.a.id] = true;
              else delete free[r.a.id];
              writeMonth(ym, { ...(months[ym] || {}), free }, tr(yes ? "{m} sayılmayacak" : "{m} yeniden sayılıyor", { m: monthLabel(ym) }));
            }}
            onFee={(v) => (v === 0 ? setBurs(r.a, true) : (writeCfg({ ...cfg, burs: { ...(cfg.burs || {}), [r.a.id]: null }, fees: { ...(cfg.fees || {}), [r.a.id]: v || null } }), toast("Aidat tutarı kaydedildi")))}
            onBurs={(yes) => setBurs(r.a, yes)}
          />
        )}
      </li>
    );
  };
  const group = (title, list) =>
    list.length > 0 && (
      <section>
        <ListHead title={title} count={list.length} />
        <ul className={`card-grid overflow-hidden px-3.5 ${card}`}>{list.map(row)}</ul>
      </section>
    );
  const top = (
    <>
      {cfg.fee > 0 && (
        <div className="mt-4">
          <p className="flex items-baseline gap-1.5 tabular-nums">
            <b className="text-[2.125rem] font-bold leading-none tracking-[-.02em] text-white">{TL(inc.now.paid)}</b>
            <span className="text-[1rem] text-white/60">/ {TL(inc.now.expected)}</span>
          </p>
          <span aria-hidden="true" className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/15">
            <span className="block h-full rounded-full bg-[#8fb3ff]" style={{ width: `${Math.round(pct * 100)}%` }} />
          </span>
          <p className="mt-1.5 flex justify-between gap-3 text-[0.8125rem] text-white/65">
            <span className="truncate capitalize">
              {shortMonth(inc.now.ym)} · %{Math.round(pct * 100)} alındı
            </span>
            <span className="shrink-0 tabular-nums">Kalan {TL(Math.max(0, inc.now.expected - inc.now.paid))}</span>
          </p>
        </div>
      )}
      <div className={sade ? "hidden" : "mt-4"}>
        <button type="button" onClick={() => setMatchOpen(true)} data-press className="btn btn-secondary h-10 w-full gap-1.5 text-[0.9375rem]">
          Banka
          {pending.length > 0 && <span className="rounded-full bg-warnbg px-1.5 text-[0.75rem] font-bold tabular-nums text-warn">{pending.length}</span>}
        </button>
      </div>
      <label className="ck-glass mt-3 flex h-11 items-center gap-2 rounded-xl px-3">
        <Icon name="search" className="size-[1.125rem] shrink-0 text-white/55" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Sporcu ya da veli")} inputMode="search" className="min-w-0 flex-1 bg-transparent text-[0.9375rem] text-white outline-none placeholder:text-white/55" />
        {q && (
          <button type="button" onClick={() => setQ("")} aria-label={tr("Temizle")} data-press className="grid size-7 place-items-center rounded-full text-white/70">
            <Icon name="x" className="size-4" />
          </button>
        )}
      </label>
    </>
  );

  return (
    <Shell sub={sub} top={top} onMore={() => setSetOpen(true)} add={<AddButton ref={addRef} onClick={() => setPickOpen(true)}>{tr("Ödeme")}</AddButton>}>
      <div className="space-y-6">
        {!sade && mv?.error && <p className="px-1 text-[0.8125rem] text-rec">{tr("Banka mailleri okunamadı. Gmail bağlantısı kurulu mu?")}</p>}
        {group("Borcu var", oweRows)}
        {group("Borcu yok", okRows)}
        {group("Burslu", bursRows)}
        {group("Aidat sayılmayanlar", offRows)}
        {!found.length && <p className="text-center text-[0.875rem] text-mut">{tr("Sporcu bulunamadı.")}</p>}
        {cfg.fee > 0 && !q && <Income inc={inc} />}
      </div>

      {/* Ödeme ekle: önce sporcu seçilir */}
      <PickSheet
        open={pickOpen}
        onClose={() => setPickOpen(false)}
        title="Sporcu seç"
        anchor={addRef}
        items={[...oweRows, ...okRows, ...offRows, ...bursRows].map((r) => ({ id: r.a.id, title: r.a.studentName, right: r.info.debt > 0 ? TL(r.info.debt) : null, rightTone: "rec" }))}
        onPick={(id) => setPayFor([...oweRows, ...okRows, ...offRows, ...bursRows].find((r) => r.a.id === id)?.a || null)}
      />

      {/* Ödeme ekle */}
      <Sheet open={!!payFor} onClose={() => setPayFor(null)} title={payFor ? `${payFor.studentName} · ${tr("ödeme ekle")}` : ""}>
        {payFor && (
          <div className="overflow-y-auto px-5 pb-2">
            <PayForm key={payFor.id} sade={sade} a={payFor} cfg={cfg} months={months} yms={yms} onSave={(x) => (addPayment(payFor, x), setPayFor(null))} />
          </div>
        )}
      </Sheet>

      {/* Hatırlatma */}
      <Sheet open={warnOpen} onClose={() => setWarnOpen(false)} title="Velilere hatırlat">
        <div className="overflow-y-auto px-5 pb-2">
          {cfg.fee > 0 ? (
            <DuesRemind
              list={owed}
              ym={thisMonth}
              dueDay={dueDayOf(cfg)}
              members={members || []}
              reminded={months[thisMonth]?.reminded}
              onMark={(ids) => {
                const at = new Date().toISOString();
                const m = months[thisMonth] || {};
                writeMonth(thisMonth, { ...m, reminded: { ...(m.reminded || {}), ...Object.fromEntries(ids.map((id) => [id, at])) } });
              }}
            />
          ) : (
            <p className="py-2 text-[0.875rem] text-mut">{tr("Önce aylık aidat tutarını gir.")}</p>
          )}
        </div>
      </Sheet>

      {/* Ay ödemeleri + Excel */}
      <Sheet open={!!monthOpen} onClose={() => setMonthOpen("")} title={monthOpen ? tr("{m} ödemeleri", { m: monthLabel(monthOpen) }) : ""}>
        {monthOpen && (
          <div className="overflow-y-auto px-5 pb-2">
            <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-2">
              {[...yms].reverse().map((ym) => (
                <button key={ym} type="button" onClick={() => setMonthOpen(ym)} className={`h-9 shrink-0 rounded-full px-3.5 text-[0.8125rem] font-semibold capitalize ${monthOpen === ym ? "bg-acc text-white" : "border border-line bg-card"}`}>
                  {shortMonth(ym)}
                </button>
              ))}
            </div>
            <Payments list={mv && !mv.error ? paymentsOf(mv.movements, months[monthOpen] || {}, active, cfg, monthOpen, months) : null} ym={monthOpen} error={mv?.error} />
          </div>
        )}
      </Sheet>

      {/* Eşleştir */}
      <Sheet open={matchOpen} onClose={() => setMatchOpen(false)} title="Banka ödemelerini eşleştir">
        <div className="overflow-y-auto px-5 pb-2">
          <MatchList pending={pending} athletes={active} onConfirm={takeBank} onIgnore={ignore} />
        </div>
      </Sheet>

      {/* Ayarlar */}
      <Sheet open={setOpen} onClose={() => setSetOpen(false)} title="Aidat ayarları">
        <div className="overflow-y-auto px-5 pb-2">
          <Settings
            sade={sade}
            cfg={cfg}
            athletes={active}
            fees={fees}
            notifyAt={notifyAt}
            pending={pending.length}
            owed={cfg.fee > 0 ? owed.length : 0}
            ym={thisMonth}
            onFee={(fee) => (writeCfg({ ...cfg, fee }), toast("Aidat tutarı kaydedildi"))}
            onDropFee={(id) => writeCfg({ ...cfg, fees: { ...(cfg.fees || {}), [id]: null } })}
            onDay={(dueDay) => (writeCfg({ ...cfg, dueDay }), toast(tr("Son ödeme günü ayın {n}. günü", { n: dueDay })))}
            onNotify={(v) => {
              setNotifyAt(v);
              updateDoc(doc(db, "users", uid), { duesAt: v }).catch(() => (setNotifyAt(notifyAt), toast("Kaydedilemedi")));
            }}
            onMatch={() => (setSetOpen(false), setMatchOpen(true))}
            onRemind={() => (setSetOpen(false), setWarnOpen(true))}
            onMonth={() => (setSetOpen(false), setMonthOpen(thisMonth))}
          />
          {EXCEL_UPLOAD && !sade && <BankFiles uid={uid} onChange={() => setTick((t) => t + 1)} />}
        </div>
      </Sheet>
    </Shell>
  );
}

// Son 12 ayda alınan (bu ayın beklenen / alınanı lacivert üstte); dokununca ay ay beklenen / alınan
function Income({ inc }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`px-3.5 ${card}`}>
      <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open} data-press="row" className="flex min-h-[3.5rem] w-full items-center gap-3 py-2.5 text-left">
        <b className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">{tr("Son 12 ayda alınan")}</b>
        <span className="shrink-0 text-[0.9375rem] font-bold tabular-nums">{TL(inc.total)}</span>
        <Icon name="chev" className={`size-4 shrink-0 text-mut transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <ul className="border-t border-line pb-1 text-[0.875rem]">
          {inc.list.map((x) => (
            <li key={x.ym} className="flex items-center justify-between gap-3 py-1.5">
              <span className="capitalize text-fg2">{monthLabel(x.ym)}</span>
              <span className="tabular-nums">
                <span className="text-mut">{TL(x.expected)} / </span>
                <b className="font-semibold">{TL(x.paid)}</b>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const CELL = { paid: "bg-ok text-on-ok", part: "bg-amber-500 text-white", due: "border border-rec/60 text-rec", free: "bg-line text-mut", burs: "bg-line text-mut", none: "bg-line/60 text-mut" };
const MARK = { paid: "✓", part: "½", due: "", free: "–", burs: "–", none: "–" };

// Açılan satır: 12 aylık şerit, ödemeler, Ödeme ekle, sporcuya özel ayar
function AthleteView({ a, info, hist, cfg, yms, onPay, onDrop, onMove, onStart, onFree, onFee, onBurs }) {
  const now = yms.at(-1);
  const ask = useConfirm();
  const [sel, setSel] = useState(now);
  const [more, setMore] = useState(false);
  const [own, setOwn] = useState(cfg.fees?.[a.id] ? String(cfg.fees[a.id]) : "");
  const c = info.cells.find((x) => x.ym === sel) || info.now;
  const [edit, setEdit] = useState(""); // ayı değiştirilen ödeme
  const [pick, setPick] = useState([]);
  const paidBy = hist.find((g) => g.months.includes(sel));
  const status = { paid: paidBy ? `${tr("Ödendi")} · ${dayShort(paidBy.date)} ${VIA(paidBy.via).toLocaleLowerCase(locale())}` : tr("Ödendi"), part: tr("{x} ödendi · {y} eksik", { x: TL(c.paid), y: TL(c.rest) }), due: info.fee ? `${tr("Ödenmedi")} · ${TL(c.rest)}` : tr("Ödenmedi"), free: tr("Bu ay sayılmıyor"), burs: tr("Burslu, aidat ödemiyor"), none: tr("Aidat henüz başlamadı") }[c.state];
  const btn = "min-h-10 rounded-xl border border-line px-3 py-2 text-[0.8125rem] font-semibold disabled:opacity-50";
  return (
    <div className="border-t border-line px-4 pb-3 pt-3 text-[0.875rem]">
      <div className="grid grid-cols-12 gap-1">
        {info.cells.map((x) => (
          <button key={x.ym} type="button" onClick={() => setSel(x.ym)} aria-label={monthLabel(x.ym)} className="flex flex-col items-center gap-0.5">
            <span className={`grid aspect-square w-full place-items-center rounded-md text-[0.6875rem] font-semibold ${CELL[x.state]} ${x.ym === sel ? "ring-2 ring-acc ring-offset-1 ring-offset-card" : ""}`}>{MARK[x.state]}</span>
            <span className="text-[0.625rem] capitalize text-mut">{shortMonth(x.ym).slice(0, 3)}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-fg2">
        <span className="capitalize">{monthLabel(sel)}</span>: {status}
      </p>

      {hist.length > 0 ? (
        <ul className="mt-2 divide-y divide-line">
          {hist.map((g) => (
            <li key={g.key} className="py-1.5">
              <div className="flex items-start gap-2">
                <button type="button" onClick={() => (setEdit(edit === g.key ? "" : g.key), setPick(g.months))} aria-expanded={edit === g.key} className="min-w-0 flex-1 text-left">
                  <b className="block font-semibold">
                    {tr("{m} aidatı", { m: monthsLong(g.months) })}
                  </b>
                  <small className="block text-[0.8125rem] text-mut">
                    {tr("{d} ödendi", { d: dayShort(g.date) })} · {VIA(g.via)}
                    {g.by === "auto" ? ` · ${tr("otomatik")}` : ""}
                  </small>
                  {g.desc && <small className="mt-0.5 block break-words text-[0.75rem] leading-snug text-mut">{g.desc}</small>}
                </button>
                <span className="font-semibold tabular-nums">{TL(g.amt)}</span>
                <button type="button" onClick={() => ask({ title: "Ödeme silinsin mi?", text: `${tr("{m} aidatı", { m: monthsLong(g.months) })} · ${TL(g.amt)} · ${dayShort(g.date)}`, run: () => onDrop(g) })} aria-label={tr("Sil")} data-press className="btn btn-icon btn-sm size-7 shrink-0 text-mut">
                  <Icon name="trash" className="size-4" />
                </button>
              </div>
              {edit === g.key && (
                <div className="mt-2">
                  <p className="mb-1.5 text-[0.8125rem] font-semibold text-mut">{tr("Hangi ayın aidatı")}</p>
                  <div className="grid grid-cols-6 gap-1.5">
                    {yms.map((ym) => (
                      <button
                        key={ym}
                        type="button"
                        onClick={() => setPick((p) => (p.includes(ym) ? p.filter((x) => x !== ym) : [...p, ym].sort()))}
                        aria-pressed={pick.includes(ym)}
                        className={`h-9 rounded-lg text-[0.8125rem] font-semibold capitalize ${pick.includes(ym) ? "bg-acc text-white" : "border border-line"}`}
                      >
                        {shortMonth(ym).slice(0, 3)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={!pick.length || pick.join() === g.months.join()}
                    onClick={() => (onMove(g, pick), setEdit(""))}
                    data-press
                    className={`${buttonClass({ size: "sm" })} mt-2`}
                  >
                    {tr("Kaydet")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-mut">{tr("Son 12 ayda ödeme yok.")}</p>
      )}

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setMore((x) => !x)} aria-expanded={more} data-press className={buttonClass({ variant: "secondary", size: "sm" })}>
          {tr("Ayarlar")}
        </button>
        <button type="button" onClick={onPay} data-press className={buttonClass({ size: "sm" })}>
          {tr("Ödeme ekle")}
        </button>
      </div>
      {more && (
        <div className="mt-1 space-y-2">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-fg2">{tr("Bu sporcunun aidatı")}</span>
            <input inputMode="decimal" value={own} onChange={(e) => setOwn(e.target.value)} placeholder={String(cfg.fee || "")} className="h-10 w-24 rounded-xl bg-bg px-3 text-right outline-none" />
            <button type="button" onClick={() => onFee(String(own).trim() === "" ? null : Number(String(own).replace(",", ".")) || 0)} data-press className="btn btn-secondary btn-sm">
              {tr("Kaydet")}
            </button>
          </div>
          <button type="button" onClick={() => onBurs(!cfg.burs?.[a.id])} className={`${btn} w-full`}>
            {tr(cfg.burs?.[a.id] ? "Burslu değil" : "Burslu yap")}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onFree(sel, c.state !== "free")} disabled={c.state === "none" || c.state === "burs"} className={`${btn} capitalize`}>
              {shortMonth(sel)} {tr(c.state === "free" ? "sayılsın" : "sayılmasın")}
            </button>
            <button type="button" onClick={() => onStart(sel)} disabled={info.start === sel} className={btn}>
              {info.start === sel ? tr("Aidat bu ay başlıyor") : <>{tr("Aidatı")} <span className="capitalize">{shortMonth(sel)}</span> {tr("ayından başlat")}</>}
            </button>
          </div>
          <Link href={`/athletes/${a.id}`} className="block py-1 text-[0.8125rem] font-semibold text-acc">
            {tr("Sporcu sayfası ›")}
          </Link>
        </div>
      )}
    </div>
  );
}

// Ödeme ekle: tutar, tarih (geçmiş olabilir), Nakit/Banka, hangi aylar (kendiliğinden en eski borçtan; elle değişir)
function PayForm({ a, cfg, months, yms, onSave, sade = false }) {
  const info = athleteDues(a, cfg, months, yms);
  const [amt, setAmt] = useState(String(info.debt || info.fee || ""));
  const [date, setDate] = useState(todayStr());
  const [via, setVia] = useState("cash");
  const [picked, setPicked] = useState(null);
  const n = Number(String(amt).replace(",", ".")) || 0;
  const dateYm = day(date).slice(0, 7);
  // Ay seçilmezse ödeme tarihine kadarki en eski borçlu aya; borç yoksa ödeme ayına (sonraki aylar elle seçilir)
  const upto = yms.filter((ym) => ym <= dateYm);
  const parts = n > 0 ? allocate(n, a, cfg, months, upto.length ? upto : yms, picked, yms.includes(dateYm) ? dateYm : yms.at(-1)) : [];
  const on = new Set(picked ?? parts.map((p) => p.ym));
  const toggle = (ym) => {
    const next = new Set(on);
    if (next.has(ym)) next.delete(ym);
    else next.add(ym);
    setPicked(next.size ? [...next].sort() : null);
  };
  const seg = (v, label) => (
    <button type="button" onClick={() => setVia(v)} className={`h-10 flex-1 rounded-xl text-[0.875rem] font-semibold ${via === v ? "bg-acc text-white" : "border border-line"}`}>
      {tr(label)}
    </button>
  );
  return (
    <div className="space-y-3 text-[0.9375rem]">
      <label className="flex items-center gap-3">
        <span className="w-16 text-mut">{tr("Tutar")}</span>
        <input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} className="h-10 min-w-0 flex-1 rounded-xl bg-bg px-3 outline-none" />
        <span className="text-mut">₺</span>
      </label>
      <label className="flex items-center gap-3">
        <span className="w-16 text-mut">{tr("Tarih")}</span>
        <input type="date" value={date} min={`${yms[0]}-01`} max={todayStr()} onChange={(e) => setDate(e.target.value || todayStr())} className="h-10 min-w-0 flex-1 appearance-none rounded-xl bg-bg px-3 outline-none" />
      </label>
      <div className={sade ? "hidden" : "flex gap-2"}>
        {seg("cash", "Nakit")}
        {seg("eft", "Banka")}
      </div>
      <div>
        <p className="mb-1.5 text-[0.8125rem] font-semibold text-mut">{tr("Hangi aylar")}</p>
        <div className="grid grid-cols-6 gap-1.5">
          {yms.map((ym) => (
            <button key={ym} type="button" onClick={() => toggle(ym)} className={`h-9 rounded-lg text-[0.8125rem] font-semibold capitalize ${on.has(ym) ? "bg-acc text-white" : "border border-line"}`}>
              {shortMonth(ym).slice(0, 3)}
            </button>
          ))}
        </div>
        {parts.length > 0 && (
          <p className="mt-2 text-[0.8125rem] text-fg2">
            {parts.map((p) => (
              <span key={p.ym} className="mr-2 inline-block">
                <span className="capitalize">{shortMonth(p.ym)}</span> {TL(p.amt)}
              </span>
            ))}
          </p>
        )}
      </div>
      <button type="button" disabled={!(n > 0)} onClick={() => onSave({ parts, via, date: day(date) })} data-press className="btn btn-primary w-full">
        {tr("Kaydet")}
      </button>
    </div>
  );
}

// Yeni tasarım (velora-tasarim): lacivert üst (geri, ad, ⋯ ayarlar; top: bu ayın geliri, düğmeler, arama), altında açık alan
function Shell({ children, sub, top, onMore, add }) {
  return (
    <main className="sahne-pg split dz dzp mx-auto max-w-[30rem] px-5 pb-[calc(var(--stage-h,6rem)+2rem)]">
      <section className="ck -mx-5 px-5 pb-9 pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={tr("Aidatlar")}>
        <header className="flex items-center gap-2.5">
          <BackButton href="/" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="truncate text-[1.375rem] font-bold tracking-[-.02em]">{tr("Aidatlar")}</h1>
            {sub && <p className="truncate text-[0.8125rem] text-white/65">{sub}</p>}
          </div>
          {add}
          {onMore && (
            <button type="button" onClick={onMore} aria-label={tr("Aidat ayarları")} data-press className={`${buttonClass({ variant: "round" })} size-10`}>
              <Icon name="more" className="size-5" />
            </button>
          )}
        </header>
        {top}
      </section>
      <div className="relative -mx-5 -mt-6 min-h-[50vh] rounded-t-[1.75rem] bg-bg px-5 pt-5">{children}</div>
    </main>
  );
}

// Ayarlar: Tutar, Hatırlatma, Banka
function Settings({ sade = false, cfg, athletes, fees, notifyAt, pending, owed, ym, onFee, onDropFee, onDay, onNotify, onMatch, onRemind, onMonth }) {
  const [v, setV] = useState(cfg.fee ? String(cfg.fee) : "");
  const [showFees, setShowFees] = useState(false);
  const save = () => {
    const n = Number(String(v).replace(",", "."));
    if (n > 0 && n !== cfg.fee) onFee(n);
  };
  const head = (t) => (
    <div className="mt-5 first:mt-0">
      <ListHead title={t} />
    </div>
  );
  const line = "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-[0.9375rem]";
  const name = (id) => athletes.find((a) => a.id === id)?.studentName || "Sporcu";
  return (
    <div>
      {head("Tutar")}
      <div className={`divide-y divide-line ${card}`}>
        <label className={line}>
          <span className="min-w-0 flex-1">{tr("Aylık aidat")}</span>
          <input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} placeholder="1500" className="h-9 w-24 rounded-xl bg-bg px-3 text-right outline-none" />
          <span className="text-mut">₺</span>
        </label>
        <button type="button" onClick={() => setShowFees((x) => !x)} className={line}>
          <span className="min-w-0 flex-1">{tr("Özel tutarlar")}</span>
          <span className="text-mut">{fees.length ? `${fees.length} sporcu` : "Yok"} ›</span>
        </button>
        {showFees &&
          (fees.length ? (
            fees.map(([id, fee]) => (
              <div key={id} className="flex items-center gap-3 px-4 py-2 text-[0.875rem]">
                <span className="min-w-0 flex-1 truncate">{name(id)}</span>
                <span className="tabular-nums">{TL(fee)}</span>
                <button type="button" onClick={() => onDropFee(id)} aria-label={tr("Kaldır")} data-press className="btn btn-icon btn-sm size-8 text-mut">
                  <Icon name="x" className="size-4" />
                </button>
              </div>
            ))
          ) : (
            <p className="px-4 py-2 text-[0.8125rem] text-mut">{tr("Sporcunun satırından girilir.")}</p>
          ))}
      </div>

      {head("Hatırlatma")}
      <div className={`divide-y divide-line ${card}`}>
        <label className={line}>
          <span className="min-w-0 flex-1">{tr("Son ödeme günü")}</span>
          <select value={dueDayOf(cfg)} onChange={(e) => onDay(Number(e.target.value))} className="h-9 rounded-xl bg-bg px-3 outline-none">
            {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className={line}>
          <span className="min-w-0 flex-1">{tr("Ertesi sabah bana bildir")}</span>
          <button type="button" role="switch" aria-checked={!!notifyAt} onClick={() => onNotify(notifyAt ? "" : "10:00")} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${notifyAt ? "bg-acc" : "bg-line"}`}>
            <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-[left] ${notifyAt ? "left-[1.375rem]" : "left-0.5"}`} />
          </button>
        </div>
      </div>

      {head(sade ? "Ödemeler" : "Banka")}
      <div className={`divide-y divide-line ${card}`}>
        {!sade && (
          <button type="button" onClick={onMatch} className={line}>
            <span className="min-w-0 flex-1">{tr("Eşleşmeyi bekleyen")}</span>
            <span className="text-mut">{pending} ›</span>
          </button>
        )}
        <button type="button" onClick={onRemind} className={line}>
          <span className="min-w-0 flex-1">
            Velilere hatırlat
            {owed > 0 && <small className="block text-[0.8125rem] capitalize text-mut">{shortMonth(ym)} · {owed} sporcu ödemedi</small>}
          </span>
          <span className="text-mut">›</span>
        </button>
        <button type="button" onClick={onMonth} className={line}>
          <span className="min-w-0 flex-1">{tr("Ay ödemeleri · Excel")}</span>
          <span className="text-mut">›</span>
        </button>
      </div>
    </div>
  );
}


// Eşleşme bekleyen banka ödemeleri: ay ay; öneri → Onayla, Başka sporcu, Aidat değil
function MatchList({ pending, athletes, onConfirm, onIgnore }) {
  const [pick, setPick] = useState("");
  const [q, setQ] = useState("");
  if (!pending.length) return <p className="py-4 text-center text-[0.875rem] text-mut">{tr("Eşleşme bekleyen ödeme kalmadı.")}</p>;
  const sure = pending.filter((x) => x.r.sure && x.r.picks.length);
  const qw = words(q).join(" ");
  const choices = athletes.filter((a) => !qw || words(`${a.studentName} ${a.parentName}`).join(" ").includes(qw));
  return (
    <div>
      {sure.length > 1 && (
        <button type="button" onClick={() => onConfirm(sure.map(({ ym, m, r }) => ({ ym, m, picks: r.picks })))} data-press className="btn btn-primary mb-3 w-full">
          Eminleri onayla ({sure.length})
        </button>
      )}
      <ul className="divide-y divide-line">
        {pending.map(({ ym, m, r }, i) => {
          const k = movKey(m);
          const head = i === 0 || pending[i - 1].ym !== ym;
          return (
            <li key={k} className="py-3">
              {head && <p className="mb-2 text-[0.75rem] font-semibold capitalize text-mut">{monthLabel(ym)}</p>}
              <div className="flex items-baseline justify-between gap-2">
                <b className="text-[1rem] font-semibold tabular-nums text-ok">+{TL(m.amount)}</b>
                <small className="shrink-0 text-[0.75rem] text-mut">{day(m.date)}</small>
              </div>
              <p className="mt-0.5 break-words text-[0.8125rem] leading-snug text-mut">{m.desc}</p>
              {pick === k ? (
                <div className="mt-2">
                  <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Sporcu ya da veli adı")} className="h-10 w-full rounded-xl bg-bg px-3 text-[0.9375rem] outline-none" />
                  <ul className="mt-1 max-h-56 overflow-y-auto">
                    {[...r.list.map((x) => x.a), ...choices.filter((a) => !r.list.some((x) => x.a.id === a.id))].slice(0, 30).map((a) => (
                      <li key={a.id}>
                        <button type="button" onClick={() => (setPick(""), onConfirm([{ ym, m, picks: [a] }]))} data-press="row" className="flex w-full items-baseline justify-between gap-2 py-2 text-left">
                          <span className="text-[0.9375rem]">{a.studentName}</span>
                          <small className="truncate text-[0.75rem] text-mut">{a.parentName}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={() => setPick("")} data-press className="btn btn-text btn-sm mt-1 text-mut">{tr("Vazgeç")}</button>
                </div>
              ) : (
                <>
                  {r.picks.length > 0 ? (
                    <p className="mt-1.5 text-[0.875rem]">
                      <b className="font-semibold">{r.picks.map((a) => a.studentName).join(" + ")}</b>
                      <span className={`ml-1.5 text-[0.75rem] ${r.sure ? "text-ok" : "text-amber-700"}`}>{r.why}</span>
                    </p>
                  ) : r.list.length > 0 ? (
                    <p className="mt-1.5 text-[0.8125rem] text-amber-700">Aynı soyadlı: {r.list.slice(0, 4).map((x) => x.a.studentName).join(", ")}</p>
                  ) : null}
                  <div className="mt-2 flex gap-2">
                    {r.picks.length > 0 && (
                      <button type="button" onClick={() => onConfirm([{ ym, m, picks: r.picks }])} data-press className="btn btn-primary btn-sm">{tr("Onayla")}</button>
                    )}
                    <button type="button" onClick={() => (setPick(k), setQ(""))} data-press className="btn btn-secondary btn-sm">
                      {tr(r.picks.length ? "Başka sporcu" : "Sporcu seç")}
                    </button>
                    <button type="button" onClick={() => onIgnore(ym, m)} data-press className="btn btn-text btn-sm text-mut">{tr("Aidat değil")}</button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Banka Excel'i yükle: bankadan indirilen hesap hareketleri (ör. son 3 ay). Gelen paralar saklanır, geçmiş aylarda da görünür.
function BankFiles({ uid, onChange }) {
  const toast = useToast();
  const ask = useConfirm();
  const input = useRef(null);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => loadStatements(uid).then(setList, () => setList([]));
  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try {
      const r = await uploadStatement(uid, f);
      toast(`${tr("{n} yeni hareket eklendi", { n: r.added })} (${r.from.split("-").reverse().join(".")} – ${r.to.split("-").reverse().join(".")})`);
      onChange();
      if (open) refresh();
    } catch (x) {
      toast(x?.message || "Dosya okunamadı");
    }
    setBusy(false);
  }
  function del(f) {
    ask({
      title: "Banka dosyası silinsin mi?",
      text: `${f.name} · ${tr("onayladığın ödemeler kalır")}`,
      run: async () => {
        await deleteStatement(uid, f).catch(() => toast("Silinemedi"));
        refresh();
        onChange();
      },
    });
  }
  const day = (s) => String(s || "").split("-").reverse().join(".");
  return (
    <div className={`mt-3 ${card} !bg-bg shadow-none`}>
      <div className="flex items-center gap-2 px-4 py-2.5">
        <Icon name="download" className="size-5 shrink-0 text-mut" />
        <button type="button" onClick={() => (setOpen((o) => !o), !open && !list && refresh())} className="min-w-0 flex-1 text-left">
          <b className="block text-[0.9375rem] font-medium">{tr("Banka Excel’i")}</b>
          <small className="block text-[0.75rem] text-mut">{tr("Geçmiş aylar için bankadan indirdiğin hesap hareketleri")}</small>
        </button>
        <input ref={input} type="file" accept=".xls,.xlsx,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="hidden" onChange={pick} />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} data-press className="btn btn-primary btn-sm shrink-0">
          {tr(busy ? "Okunuyor…" : "Yükle")}
        </button>
      </div>
      {open && (
        <ul className="divide-y divide-line border-t border-line px-4">
          {!list ? (
            <li className="py-2 text-[0.8125rem] text-mut">{tr("Yükleniyor…")}</li>
          ) : !list.length ? (
            <li className="py-2 text-[0.8125rem] text-mut">{tr("Henüz dosya yüklenmedi.")}</li>
          ) : (
            list.map((f) => (
              <li key={f.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[0.875rem] font-medium">{f.name}</b>
                  <small className="text-[0.75rem] text-mut">{day(f.from)} – {day(f.to)} · {f.total ? `${f.total} hareket` : `${f.count} gelen para`}</small>
                </span>
                <button type="button" onClick={() => del(f)} aria-label={tr("Sil")} data-press className="btn btn-icon btn-sm size-8 text-mut">
                  <Icon name="trash" className="size-4" />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

// Ödemeler: ayın bankadan gelen (sporcuyla eşleşen) ve nakit ödemeleri; tarih, tutar, sporcu, açıklama. Excel'e aktarılır.
const PAY_STATE = { ok: ["Onaylı", "text-ok"], guess: ["Öneri", "text-amber-700"], cash: ["Nakit", "text-acc"] };
function Payments({ list, ym, error }) {
  const toast = useToast();
  if (error) return <p className={`mt-3 px-4 py-3 text-[0.875rem] text-rec ${card}`}>{tr("Mailler okunamadı. Gmail bağlantısı kurulu mu?")}</p>;
  if (!list) return <p className={`mt-3 px-4 py-3 text-[0.875rem] text-mut ${card}`}>{tr("Hesap özetleri okunuyor…")}</p>;
  if (!list.length) return <p className={`mt-3 px-4 py-3 text-[0.875rem] text-mut ${card}`}>{tr("Bu ay sporculardan gelen ödeme yok.")}</p>;
  const total = list.reduce((s, p) => s + p.amount, 0);
  async function excel() {
    try {
      const XLSX = await import("xlsx");
      const rows = [["Tarih", "Tutar (TL)", "Sporcu", "Durum", "Açıklama"], ...list.map((p) => [p.date, p.amount, p.names.join(", "), PAY_STATE[p.state][0], p.desc])];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Ödemeler");
      XLSX.writeFile(wb, `aidat-odemeleri-${ym}.xlsx`);
    } catch {
      toast("Excel dosyası hazırlanamadı");
    }
  }
  return (
    <section className="mt-3">
      <div className="flex items-center justify-between px-1">
        <p className="text-[0.8125rem] font-semibold text-mut">{list.length} ÖDEME · {TL(total)}</p>
        <button type="button" onClick={excel} data-press className="btn btn-text btn-sm text-acc">{tr("Excel’e aktar")}</button>
      </div>
      <ul className={`mt-2 divide-y divide-line ${card}`}>
        {list.map((p) => (
          <li key={p.key} className="px-4 py-3">
            <div className="flex items-baseline justify-between gap-2">
              <b className="min-w-0 truncate text-[0.9375rem] font-semibold">{p.names.join(" + ")}</b>
              <b className="shrink-0 tabular-nums text-ok">+{TL(p.amount)}</b>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[0.75rem]">
              <span className="text-mut">{String(p.date).slice(0, 16)}</span>
              <span className={`font-semibold ${PAY_STATE[p.state][1]}`}>{PAY_STATE[p.state][0]}{p.state === "guess" ? ` · ${p.why}` : ""}</span>
            </div>
            {p.state !== "cash" && <p className="mt-1 break-words text-[0.8125rem] leading-snug text-mut">{p.desc}</p>}
          </li>
        ))}
      </ul>
      {list.some((p) => p.state === "guess") && <p className="mt-2 px-1 text-[0.75rem] text-mut">{tr("“Öneri” olanları Sporcular sekmesindeki Bankadan gelenler bölümünden onayla.")}</p>}
    </section>
  );
}


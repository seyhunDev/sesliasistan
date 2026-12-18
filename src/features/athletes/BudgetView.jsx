"use client";

// Yarış bütçesi sekmesi: özet, kişi/gece sayısı, kategoriye göre kalemler, sporcu başına ödeme (ödendi işareti),
// talimattaki ücretleri ekleme (tek dokunuş), PDF çıktı; serbest anlatım ana asistanla ("bütçeye otel … ekle"). Kayıt yarışın "budget" alanına (RaceEditor otomatik kaydeder).
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Hero, Label, Seg, Stat, card } from "@/components/ui/Page";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { CATS, UNITS, WHO, cleanBudget, cleanItem, cleanRooms, emptyBudget, forAthlete, howLine, nearReceipts, newId, roomFromNotice, roomLine, roomPeople, spentTotal, tl, totals } from "./budget";
import { useData } from "@/features/data/DataProvider";
import { totalTL } from "@/lib/receipts";
import { buildBudgetPdf } from "./budgetDoc";
import { BUDGET_ONLY, buildAthleteSheet } from "./athleteSheet";
import { shareFile } from "./fileActions";
import { PdfViewer } from "@/components/ui/PdfViewer";
import { loadFonts } from "./raceDocs";
import { askBudget, mergeBudget } from "./raceBudgetAi";
import { raceHotels } from "./races";
import { t as tr } from "@/lib/i18n";

const CAT_ICON = { Kayıt: "receipt", Konaklama: "home", Ulaşım: "nav", Yemek: "utensils", "Tekne/Ekipman": "anchor", Diğer: "wallet" };

function Stepper({ label, value, onChange, max }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <span className="flex-1 text-[0.9375rem]">{tr(label)}</span>
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} aria-label={tr("{n} azalt", { n: tr(label) })} data-press className="btn btn-round btn-sm size-8 text-acc">
        <Icon name="minus" className="size-4" />
      </button>
      <b className="w-6 text-center text-[1rem] tabular-nums">{value}</b>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label={tr("{n} artır", { n: tr(label) })} data-press className="btn btn-round btn-sm size-8 text-acc">
        <Icon name="plus" className="size-4" />
      </button>
    </div>
  );
}

export function BudgetView({ r, athletes, onChange }) {
  const toast = useToast();
  const b = r.budget || emptyBudget(r);
  const t = totals(b, athletes.length, athletes.map((a) => a.id));
  const nameOf = Object.fromEntries(athletes.map((a) => [a.id, a.studentName]));
  const set = (patch) => onChange(cleanBudget({ ...b, ...patch }));
  const [edit, setEdit] = useState(null); // düzenlenen kalem (yeni için id'siz)
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [view, setView] = useState(null); // açık çıktı (uygulama içinde, kapat düğmesiyle)
  const [viewTitle, setViewTitle] = useState("Bütçe çıktısı");
  const [link, setLink] = useState(false); // fiş bağlama
  const { receipts = [] } = useData();
  const spent = b.spent || [];
  const used = spentTotal(receipts, spent, totalTL);
  const near = nearReceipts(receipts, r, spent);

  const saveItem = (it) => {
    const x = cleanItem(it);
    const items = b.items.some((y) => y.id === x.id) ? b.items.map((y) => (y.id === x.id ? x : y)) : [...b.items, x];
    set({ items });
    setEdit(null);
  };
  const removeItem = (id) => {
    set({ items: b.items.filter((y) => y.id !== id) });
    setEdit(null);
  };
  const runAi = async (text) => {
    setBusy(true);
    try {
      const p = await askBudget({ ...r, budget: b }, athletes.length, text);
      if (!p.items?.length && p.staff == null && p.nights == null) toast(p.message || "Eklenecek bir tutar bulamadım");
      else {
        onChange(mergeBudget({ ...r, budget: b }, p, athletes));
        toast(p.message || tr("{n} kalem eklendi", { n: p.items.length }));
        // Tutarı boş ya da tahmini gelen tek kalem: kontrol için hemen açılır
        const check = p.items.filter((x) => !x.amount || x.est);
        if (check.length === 1) setEdit(check[0]);
      }
    } catch (e) {
      toast(e?.message || "Bütçe hazırlanamadı");
    }
    setBusy(false);
  };
  const pdf = async (share) => {
    setPdfBusy(true);
    try {
      const bytes = await buildBudgetPdf({ ...r, budget: b }, athletes, await loadFonts());
      const name = `${r.name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "yaris"}-butce.pdf`;
      const f = new File([bytes], name, { type: "application/pdf" });
      if (share) await shareFile(f);
      else {
        setViewTitle("Bütçe çıktısı");
        setView(f);
      }
    } catch (e) {
      toast(e?.message || "Çıktı hazırlanamadı");
    }
    setPdfBusy(false);
  };

  // Tek sporcunun bütçesi: yalnız onun payı, kalem kalem (bilgi notunun bütçe bölümü); açılır, Paylaş ile gönderilir
  const [oneBusy, setOneBusy] = useState("");
  const onePdf = async (a) => {
    setOneBusy(a.id);
    try {
      const bytes = await buildAthleteSheet({ ...r, budget: b }, [a], await loadFonts(), athletes.length, BUDGET_ONLY);
      const base = `${r.name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "yaris"}`;
      setViewTitle(`${a.studentName} · ${tr("bütçe")}`);
      setView(new File([bytes], `${base}-${a.studentName.replace(/[^\p{L}\p{N}]+/gu, "-")}-butce.pdf`, { type: "application/pdf" }));
    } catch (e) {
      toast(e?.message || "Çıktı hazırlanamadı");
    }
    setOneBusy("");
  };

  const groups = CATS.map((c) => [c, t.lines.filter((l) => l.cat === c)]).filter(([, l]) => l.length);
  const inRooms = roomPeople(b);
  const roomGap = inRooms && (inRooms.athlete !== athletes.length || inRooms.staff !== b.staff);
  const hasNoticeFees = !!(r.notice?.fees?.length || raceHotels(r).length);

  return (
    <>
      <Hero className="mt-4">
        <span className="block text-[0.6875rem] font-semibold tracking-[.1em] text-white/70">{tr("TOPLAM BÜTÇE")}</span>
        <b className="mt-1 block text-[1.75rem] font-semibold leading-tight tabular-nums">{tl(t.total)}</b>
        <div className="mt-3 flex gap-2">
          <Stat n={t.athletes ? tl(t.perAthlete) : "-"} label={t.varies ? "Herkesin payı" : "Sporcu başı"} />
          <Stat n={tl(t.club)} label="Kulüp karşılar" />
        </div>
      </Hero>

      <Label right={spent.length ? tr("{n} fiş", { n: spent.length }) : ""}>{tr("HARCANAN")}</Label>
      <div className={`${card} px-4 py-3`}>
        <div className="flex items-baseline justify-between gap-3">
          <b className="text-[1.125rem] font-semibold tabular-nums">{tl(used)}</b>
          <span className={`text-[0.8125rem] tabular-nums ${t.total && used > t.total ? "font-semibold text-rec" : "text-mut"}`}>
            {t.total ? `${tr("planlanan {x}", { x: tl(t.total) })} · ${used > t.total ? tr("{x} aştı", { x: tl(used - t.total) }) : tr("{x} kaldı", { x: tl(t.total - used) })}` : tr("plan yok")}
          </span>
        </div>
        {t.total > 0 && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
            <div className={`h-full rounded-full ${used > t.total ? "bg-rec" : "bg-acc"}`} style={{ width: `${Math.min(100, Math.round((used / t.total) * 100))}%` }} />
          </div>
        )}
        <button type="button" onClick={() => setLink(true)} data-press className="btn btn-text btn-sm mt-2 text-acc">
          {tr(near.length ? "Fiş bağla" : "Yarış tarihlerine yakın fiş yok")}
        </button>
      </div>
      <Sheet open={link} onClose={() => setLink(false)} title="Bu yarışın fişleri">
        <p className="mb-2 text-[0.8125rem] text-mut">{tr("Yarıştan 7 gün önce ile 3 gün sonrası arasındaki fişler. Seçtiklerin harcanan tutara girer.")}</p>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-bg">
          {near.map((x) => {
            const on = spent.includes(x.id);
            return (
              <li key={x.id}>
                <button type="button" onClick={() => set({ spent: on ? spent.filter((y) => y !== x.id) : [...spent, x.id] })} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full ring-2 ${on ? "bg-acc text-white ring-acc" : "ring-line"}`}>{on && <Icon name="check" className="size-4 [stroke-width:3]" />}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[0.9375rem] font-medium">{x.merchant || "Fiş"}</b>
                    <small className="block text-[0.75rem] text-mut">{[x.date, x.cat].filter(Boolean).join(" · ")}</small>
                  </span>
                  <b className="shrink-0 tabular-nums">{tl(totalTL(x))}</b>
                </button>
              </li>
            );
          })}
        </ul>
        {!near.length && <p className="py-6 text-center text-[0.875rem] text-mut">{tr("Bağlanacak fiş yok. Fişler sayfasından fiş ekle.")}</p>}
      </Sheet>

      <Label>{tr("KİŞİLER")}</Label>
      <div className={`${card} divide-y divide-line overflow-hidden`}>
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="flex-1 text-[0.9375rem]">{tr("Sporcu")}</span>
          <b className="tabular-nums">{athletes.length}</b>
        </div>
        <Stepper label="Antrenör / refakatçi" value={b.staff} max={50} onChange={(v) => set({ staff: v })} />
        <Stepper label="Gece" value={b.nights} max={60} onChange={(v) => set({ nights: v })} />
      </div>
      {!athletes.length && <p className="mt-2 px-1 text-[0.75rem] text-mut">{tr("Sporcu başı tutar için Sporcu sekmesinden sporcuları seç.")}</p>}

      <Label right={b.items.length ? tr("{n} kalem", { n: b.items.length }) : ""}>{tr("KALEMLER")}</Label>
      {groups.map(([c, lines]) => (
        <div key={c} className={`${card} mb-2 divide-y divide-line overflow-hidden`}>
          {lines.map((l) => (
            <button key={l.id} type="button" onClick={() => setEdit(l)} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-acc/10 text-acc">
                <Icon name={CAT_ICON[l.cat] || "wallet"} className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[0.9375rem] font-semibold">
                  {l.title}
                  {l.club && <span className="ml-1.5 rounded-md bg-ok/10 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-ok">{tr("kulüp")}</span>}
                  {!l.amount ? (
                    <span className="ml-1.5 rounded-md bg-rec/10 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-rec">{tr("tutar gir")}</span>
                  ) : (
                    l.est && <span className="ml-1.5 rounded-md bg-acc/10 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-acc">{tr("tahmini")}</span>
                  )}
                </b>
                <span className="block break-words text-[0.8125rem] text-mut">
                  {howLine(l, t)}
                </span>
                {l.note && <span className="block break-words text-[0.8125rem] text-fg2">{l.note}</span>}
                {l.only && <span className="block truncate text-[0.8125rem] font-medium text-acc">Yalnız {l.only.map((id) => nameOf[id]).filter(Boolean).join(", ")}</span>}
              </span>
              <b className="shrink-0 text-[0.9375rem] tabular-nums">{tl(l.total)}</b>
            </button>
          ))}
        </div>
      ))}
      {inRooms && (
        <p className={`mb-2 px-1 text-[0.75rem] ${roomGap ? "font-semibold text-rec" : "text-mut"}`}>
          {tr("Odalarda bizden {a} sporcu, {b} antrenör kalıyor", { a: inRooms.athlete, b: inRooms.staff })}
          {roomGap ? ` · ${tr("yarışta {a} sporcu, {b} antrenör var", { a: athletes.length, b: b.staff })}` : "."}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => setEdit({ cat: "Kayıt", title: "", amount: "", unit: "athlete", qty: 1, club: false })} className={`${card} flex h-12 flex-1 items-center justify-center gap-1.5 text-[0.875rem] font-semibold text-acc`}>
          <Icon name="plus" className="size-5" />
          {tr("Kalem ekle")}
        </button>
        <button type="button" onClick={() => setEdit(newRoom(b.nights))} className={`${card} flex h-12 flex-1 items-center justify-center gap-1.5 text-[0.875rem] font-semibold text-acc`}>
          <Icon name="home" className="size-5" />
          {tr("Otel odası ekle")}
        </button>
      </div>
      {hasNoticeFees && (
        <button type="button" disabled={busy} onClick={() => runAi("Talimattaki kayıt ücretlerini ve otel fiyatlarını bütçeye ekle.")} className="mt-2 w-full rounded-xl px-4 py-2.5 text-left text-[0.8125rem] font-semibold text-acc ring-1 ring-line disabled:opacity-50">
          {tr(busy ? "Hazırlanıyor…" : "Talimattaki ücretleri ve otelleri ekle")}
        </button>
      )}

      {athletes.length > 0 && b.items.length > 0 && (
        <>
          <Label right={`${athletes.filter((a) => b.paid?.[a.id]).length}/${athletes.length} ödedi`}>{tr("SPORCU ÖDEMELERİ")}</Label>
          <ul className={`${card} divide-y divide-line overflow-hidden`}>
            {athletes.map((a) => {
              const on = !!b.paid?.[a.id];
              return (
                <li key={a.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => set({ paid: Object.fromEntries(Object.entries({ ...b.paid, [a.id]: !on }).filter(([, v]) => v)) })}
                    aria-pressed={on}
                    className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-2 text-left active:bg-bg"
                  >
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full ring-2 ${on ? "bg-ok text-on-ok ring-ok" : "ring-line"}`}>{on && <Icon name="check" className="size-4 [stroke-width:3]" />}</span>
                    <span className={`min-w-0 flex-1 truncate text-[0.9375rem] ${on ? "text-mut" : "font-medium"}`}>{a.studentName}</span>
                    <span className="shrink-0 text-[0.875rem] tabular-nums text-mut">{tl(forAthlete(t, a.id))}</span>
                  </button>
                  <button type="button" onClick={() => onePdf(a)} disabled={!!oneBusy} data-press className="btn btn-text btn-sm mr-2 shrink-0 text-acc">
                    {oneBusy === a.id ? "…" : tr("Çıktı")}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* Alt çubuk: bütçe çıktısı */}
      <div data-pagebar="" className="fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-bg via-bg to-transparent px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-6">
        <div className="mx-auto flex max-w-[26rem] gap-2">
          <button type="button" disabled={pdfBusy || !b.items.length} onClick={() => pdf(false)} data-press className="btn btn-secondary text-acc">
            <Icon name="print" className="size-5" />
            {tr("Aç")}
          </button>
          <button type="button" disabled={pdfBusy || !b.items.length} onClick={() => pdf(true)} className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-deep text-[0.9375rem] font-semibold text-white disabled:opacity-50">
            <Icon name="up" className="size-5" />
            {tr(pdfBusy ? "Hazırlanıyor…" : "Bütçe çıktısı")}
          </button>
        </div>
      </div>

      {view && <PdfViewer title={viewTitle} load={() => Promise.resolve(view)} onClose={() => setView(null)} />}

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Kalemi düzenle" : "Kalem ekle"}>
        {edit && <ItemForm key={edit.id || "new"} item={edit} athletes={athletes} nights={b.nights} hotels={raceHotels(r)} onSave={saveItem} onRemove={edit.id ? () => removeItem(edit.id) : null} />}
      </Sheet>
    </>
  );
}

// Yeni otel odası: 3 kişilik, bizden 3 sporcu, gece sayısı yarıştan
const newRoom = (nights) => ({ cat: "Konaklama", title: "Otel odası", amount: "", unit: "room", cap: 3, beds: 3, rooms: 1, who: "athlete", qty: nights || 1, club: false });

function Count({ label, value, min = 1, max, onChange }) {
  const v = Number(value) || min;
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 text-[0.9375rem]">{tr(label)}</span>
      <button type="button" onClick={() => onChange(Math.max(min, v - 1))} aria-label={tr("{n} azalt", { n: tr(label) })} data-press className="btn btn-round btn-sm text-acc">
        <Icon name="minus" className="size-4" />
      </button>
      <b className="w-6 text-center text-[1rem] tabular-nums">{v}</b>
      <button type="button" onClick={() => onChange(Math.min(max, v + 1))} aria-label={tr("{n} artır", { n: tr(label) })} data-press className="btn btn-round btn-sm text-acc">
        <Icon name="plus" className="size-4" />
      </button>
    </div>
  );
}

function ItemForm({ item, athletes, nights, hotels, onSave, onRemove }) {
  const [x, setX] = useState({ ...item, id: item.id || newId(), amount: item.amount === "" || item.amount === 0 ? "" : String(item.amount).replace(".", ",") });
  const put = (k) => (v) => setX((p) => ({ ...p, [k]: v }));
  const amount = Number(String(x.amount).replace(/\./g, "").replace(",", ".")) || 0;
  const room = x.unit === "room";
  const offers = hotels.flatMap((h) => cleanRooms(h.rooms).map((o) => ({ h, x: o })));
  const hotelCount = new Set(offers.map((o) => o.h.name)).size;
  const cap = Number(x.cap) || 1;
  const beds = Math.min(cap, Number(x.beds) || 1);
  const field = "h-11 w-full rounded-xl bg-bg px-3.5 text-[0.9375rem] outline-none placeholder:text-mut/70";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {CATS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setX((p) => (c === "Konaklama" && p.unit === "athlete" ? { ...newRoom(nights), ...p, cat: c, unit: "room", qty: (p.qty || 1) === 1 && nights ? nights : p.qty, title: p.title || "Otel odası" } : { ...p, cat: c }))}
            aria-pressed={x.cat === c}
            className={`rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold ${x.cat === c ? "bg-acc text-white" : "bg-bg text-mut"}`}
          >
            {tr(c === "Kayıt" ? "Kayıt|ücret" : c)}
          </button>
        ))}
      </div>
      <input value={x.title} onChange={(e) => put("title")(e.target.value)} placeholder={tr("Kalem adı (ör. Kayıt ücreti)")} className={field} />
      <input value={x.note || ""} onChange={(e) => put("note")(e.target.value)} maxLength={140} placeholder={tr("Not")} className={field} />
      <div className="flex items-center gap-2">
        <input value={x.amount} onChange={(e) => put("amount")(e.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" placeholder={tr(room ? "Odanın gecelik fiyatı (oda toplamı)" : "Tutar")} className={`${field} flex-1`} />
        <span className="text-[0.9375rem] font-semibold text-mut">₺</span>
      </div>
      <Seg value={x.unit} onChange={(u) => setX((p) => (u === "room" ? { ...newRoom(nights), ...p, unit: u, cap: p.cap || 3, beds: p.beds || 1, rooms: p.rooms || 1, who: p.who || "athlete" } : { ...p, unit: u }))} options={UNITS} />
      <p className="-mt-2 px-1 text-[0.75rem] text-mut">
        {tr(
          x.unit === "athlete"
            ? "Her sporcu için (kayıt ücreti)."
            : x.unit === "person"
              ? "Antrenör dahil herkes için (otel, yemek)."
              : room
                ? "Otel odası: odanın gecelik toplam fiyatını gir; yalnız bizden kalan kişilerin payı ödenir."
                : "Toplam tutar; sporculara bölünür (minibüs, yakıt).",
        )}
      </p>
      {room && offers.length > 0 && (
        <div>
          <span className="mb-1.5 block text-[0.8125rem] text-mut">{tr("Talimattaki odalar · seç, fiyat dolsun")}</span>
          <div className="flex flex-col gap-1.5">
            {offers.map(({ h, x: o }, i) => {
              const on = o.amount > 0 && o.cap === cap && amount === roomFromNotice(h, o).amount;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!o.amount}
                  onClick={() => setX((p) => { const n = roomFromNotice(h, o, nights); return { ...p, title: n.title, amount: String(n.amount).replace(".", ","), cap: n.cap, beds: Math.min(n.cap, Number(p.beds) || n.cap) }; })}
                  aria-pressed={on}
                  className={`rounded-xl px-3 py-2 text-left text-[0.8125rem] disabled:opacity-50 ${on ? "bg-acc text-white" : "bg-bg"}`}
                >
                  {hotelCount > 1 && <b className="block font-semibold">{h.name}</b>}
                  {roomLine(o)}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {room && (
        <div className="space-y-3 rounded-2xl bg-bg/60 p-3">
          <div>
            <span className="mb-1.5 block text-[0.8125rem] text-mut">{tr("Oda kaç kişilik?")}</span>
            <Seg value={String(cap)} onChange={(v) => setX((p) => ({ ...p, cap: Number(v), beds: Math.min(Number(v), Number(p.beds) || 1) }))} options={[["1", "Tek"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"]]} />
          </div>
          <div>
            <span className="mb-1.5 block text-[0.8125rem] text-mut">{tr("Odada kim kalıyor?")}</span>
            <Seg value={x.who || "athlete"} onChange={put("who")} options={WHO} />
          </div>
          <Count label="Odada bizden kaç kişi" value={beds} max={cap} onChange={put("beds")} />
          <Count label="Bu odadan kaç tane" value={x.rooms} max={30} onChange={put("rooms")} />
          {amount > 0 && (
            <p className="px-1 text-[0.8125rem] text-mut">
              {tr("Kişi başı gecelik")} <b className="text-fg">{tl(amount / cap)}</b> {tr("· bu satır toplam")} <b className="text-fg">{tl((amount / cap) * beds * (Number(x.rooms) || 1) * (Number(x.qty) || 1))}</b>
            </p>
          )}
        </div>
      )}
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[0.9375rem]">{tr(x.cat === "Konaklama" || room ? "Gece" : "Adet")}</span>
        <input type="number" min="1" value={x.qty} onChange={(e) => put("qty")(e.target.value)} className="h-11 w-24 rounded-xl bg-bg px-3 text-center text-[0.9375rem] outline-none" />
      </div>
      {athletes.length > 1 && (
        <div>
          <span className="mb-1.5 block text-[0.8125rem] text-mut">{tr("Kimin için")}</span>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => put("only")([])} aria-pressed={!x.only?.length} className={`rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold ${!x.only?.length ? "bg-acc text-white" : "bg-bg text-mut"}`}>
              {tr("Hepsi")}
            </button>
            {athletes.map((a) => {
              const on = !!x.only?.includes(a.id);
              const toggle = () => {
                const next = on ? x.only.filter((v) => v !== a.id) : [...(x.only || []), a.id];
                put("only")(next.length === athletes.length ? [] : next);
              };
              return (
                <button key={a.id} type="button" onClick={toggle} aria-pressed={on} className={`rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold ${on ? "bg-acc text-white" : "bg-bg text-mut"}`}>
                  {a.studentName}
                </button>
              );
            })}
          </div>
          {x.only?.length > 0 && <p className="mt-1.5 px-1 text-[0.75rem] text-mut">{tr("Yalnız seçilen sporcuların payına girer.")}</p>}
        </div>
      )}
      <button type="button" onClick={() => put("club")(!x.club)} aria-pressed={x.club} className="flex w-full items-center gap-3 text-left">
        <span className={`grid size-6 shrink-0 place-items-center rounded-full ring-2 ${x.club ? "bg-ok text-on-ok ring-ok" : "ring-line"}`}>{x.club && <Icon name="check" className="size-4 [stroke-width:3]" />}</span>
        <span className="text-[0.9375rem]">Kulüp karşılar (sporcu payına girmez)</span>
      </button>
      <div className="flex gap-2 pt-1">
        {onRemove && (
          <button type="button" onClick={onRemove} data-press className="btn btn-danger">
            {tr("Sil")}
          </button>
        )}
        <button type="button" disabled={!amount} onClick={() => onSave({ ...x, amount, est: false })} data-press className="btn btn-primary flex-1">
          {tr("Kaydet")}
        </button>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ListHead } from "@/components/ui/Row";
import { useData } from "@/features/data/DataProvider";
import { TLk, totalOf } from "@/lib/receipts";
import { t as tr, locale } from "@/lib/i18n";

const when = (iso) => (iso ? new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "short" }) : "");

// "Öde"ye basınca nasıl ödendiği sorulur: Nakit (kasadan düşer) ya da EFT (bankadan zaten görünür).
// Kişisel fiş (ör. Garanti kartıyla kendi harcaman) kulüp kasasına dokunmaz: tek "Ödendi".
function PayButtons({ id, small, personal }) {
  const { markPaid } = useData();
  const [ask, setAsk] = useState(false);
  const pad = small ? "px-3 py-1.5" : "px-3.5 py-2";
  if (personal)
    return (
      <button onClick={() => markPaid(id, true, "card")} className={`shrink-0 rounded-full bg-ok ${pad} text-[0.8125rem] font-semibold text-white`}>
        {tr("Ödendi")}
      </button>
    );
  if (!ask)
    return (
      <button onClick={() => setAsk(true)} className={`shrink-0 rounded-full bg-ok ${pad} text-[0.8125rem] font-semibold text-white`}>
        {tr("Öde")}
      </button>
    );
  return (
    <span className="flex shrink-0 gap-1.5">
      <button onClick={() => markPaid(id, true, "cash")} className={`rounded-full bg-ok ${pad} text-[0.8125rem] font-semibold text-white`}>
        {tr("Nakit")}
      </button>
      <button onClick={() => markPaid(id, true, "eft")} className={`rounded-full bg-ok/15 ${pad} text-[0.8125rem] font-semibold text-ok`}>
        {tr("EFT")}
      </button>
    </span>
  );
}

// Fiş satırındaki küçük ödeme etiketi
export function PayBadge({ r }) {
  if (r.payStatus === "pending") return <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-amber-800">{tr("Ödeme bekliyor")}</span>;
  if (r.payStatus === "paid") return <span className="shrink-0 rounded-full bg-ok/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-ok">{tr("Ödendi")}</span>;
  return null;
}

// Fiş detayında ödeme kartı: ana hesap "Ödendi" der / geri alır; çalışan durumu görür
export function PayBox({ r }) {
  const { isStaff, markPaid, nameOf } = useData();
  if (!r.payStatus) return null;
  const who = nameOf(r.createdByUid);
  if (r.payStatus === "paid") {
    return (
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-ok/10 px-4 py-3">
        <Icon name="check" className="size-5 shrink-0 text-ok" />
        <span className="min-w-0 flex-1 text-[0.875rem]">
          <b className="block font-semibold text-ok">{tr("Ödendi")}</b>
          <small className="text-[0.8125rem] text-mut">{[when(r.paidAt), r.paidBy?.name, r.paidVia === "cash" ? tr("nakit · kasadan düştü") : r.paidVia === "eft" ? tr("EFT") : r.paidVia === "card" ? tr("kart") : ""].filter(Boolean).join(" · ")}</small>
        </span>
        {!isStaff && (
          <button onClick={() => markPaid(r.id, false)} data-press className="btn btn-text btn-sm shrink-0 text-mut">
            {tr("Geri al")}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="mt-3 flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3">
      <Icon name="wallet" className="size-5 shrink-0 text-amber-700" />
      <span className="min-w-0 flex-1 text-[0.875rem] text-amber-900">
        <b className="block font-semibold">{tr("Ödeme bekliyor")}</b>
        <small className="text-[0.8125rem] opacity-80">{isStaff ? tr("Ana hesap ödeyince bildirim gelecek") : `${r.src === "garanti" ? `Garanti${r.card ? ` ·${r.card}` : ""}` : who || tr("Üye")} · ${TLk(totalOf(r))}`}</small>
      </span>
      {!isStaff && <PayButtons id={r.id} personal={r.scope === "personal"} />}
    </div>
  );
}

// Ana hesap: fiş listesinin üstünde ödeme bekleyenler (tek dokunuşla "Öde"); yeni tasarım (2026-11-03): başlık listenin dışında, satırlar ince çizgili kartta
export function PendingPayments() {
  const { receipts, isStaff, nameOf } = useData();
  const list = receipts.filter((r) => r.payStatus === "pending").sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  if (isStaff || !list.length) return null;
  const sum = list.reduce((a, r) => a + totalOf(r), 0);
  return (
    <section>
      <ListHead title={tr("Ödeme bekleyen · {n}", { n: TLk(sum) })} count={list.length} />
      <ul className="divide-y divide-line overflow-hidden rounded-[1.25rem] border border-line bg-card">
        {list.map((r) => (
          <li key={r.id} className="flex min-h-[3.5rem] items-center gap-3 px-3.5 py-2.5">
            <Link href={`/receipts/${r.id}`} data-press="row" className="min-w-0 flex-1">
              <b className="block truncate text-[0.9375rem] font-semibold">{r.merchant || tr("İsimsiz")}</b>
              <small className="block truncate text-[0.8125rem] text-mut">{[r.src === "garanti" ? tr("Garanti") : nameOf(r.createdByUid), r.scope === "personal" && tr("Kişisel"), when(r.date)].filter(Boolean).join(" · ")}</small>
            </Link>
            <span className="shrink-0 text-[0.9375rem] font-bold tabular-nums">{TLk(totalOf(r))}</span>
            <PayButtons id={r.id} small personal={r.scope === "personal"} />
          </li>
        ))}
      </ul>
    </section>
  );
}

// Çalışan: "ödemen yapıldı" bildirimi (görene kadar). Ana sayfalardan kalktı (Seyhun 2026-11-27: para bilgisi yalnız ana hesapta,
// lib/hesapGorunum.js seesMoney); bileşen duruyor.
export function PaidNotice() {
  const { receipts, isStaff, markPaySeen } = useData();
  const fresh = receipts.filter((r) => r.payStatus === "paid" && !r.paySeenAt);
  if (!isStaff || !fresh.length) return null;
  const sum = fresh.reduce((a, r) => a + totalOf(r), 0);
  return (
    <div className="fade-in mt-4 flex items-center gap-3 rounded-2xl bg-ok/10 px-4 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ok text-on-ok">
        <Icon name="check" className="size-5" />
      </span>
      <Link href="/receipts" className="min-w-0 flex-1 active:opacity-60">
        <b className="block text-[0.9375rem] font-semibold">{fresh.length === 1 ? tr("{n} ödendi", { n: fresh[0].merchant || tr("Fiş") }) : tr("{n} fişin ödendi", { n: fresh.length })}</b>
        <small className="text-[0.8125rem] text-mut">Toplam {TLk(sum)}</small>
      </Link>
      <button onClick={() => markPaySeen(fresh.map((r) => r.id))} className="shrink-0 text-[0.8125rem] font-semibold text-ok active:opacity-60">
        {tr("Tamam")}
      </button>
    </div>
  );
}

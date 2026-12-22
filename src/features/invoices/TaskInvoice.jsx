"use client";

import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/ToastProvider";
import { amountText, payText, shortDay } from "@/lib/invoices";
import { t as tr, locale } from "@/lib/i18n";

// "Fatura öde" görevinde ödeme bilgisi (görevli de görür; fatura dosyası yalnız ana hesapta)
export function TaskInvoice({ inv }) {
  const toast = useToast();
  const rows = [
    ["Tutar", amountText(inv)],
    inv.due && ["Son ödeme", shortDay(inv.due, locale())],
    inv.no && ["Fatura no", inv.no],
    inv.iban && ["IBAN", inv.iban],
  ].filter(Boolean);
  return (
    <div className="mt-3 rounded-2xl bg-card px-4 py-3 shadow-[0_1px_3px_rgba(38,40,44,.05)]">
      <div className="flex items-center gap-2">
        <Icon name="receipt" className="size-5 shrink-0 text-acc" />
        <b className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">{inv.seller || tr("Fatura")}</b>
      </div>
      <dl className="mt-2 space-y-1 text-[0.875rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-3">
            <dt className="w-20 shrink-0 text-mut">{tr(k)}</dt>
            <dd className="min-w-0 flex-1 break-words font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[0.75rem] leading-snug text-mut">{tr("Ödeyince görevi tamamla; fatura ödendi olarak işaretlenir.")}</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(payText(inv)).then(() => toast("Ödeme bilgisi kopyalandı"), () => toast("Kopyalanamadı"))}
          data-press className="btn btn-secondary btn-sm flex-1"
        >
          <Icon name="copy" className="size-4" /> {tr("Kopyala")}
        </button>
      </div>
    </div>
  );
}

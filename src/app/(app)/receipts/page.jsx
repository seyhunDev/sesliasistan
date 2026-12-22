"use client";

import { ReceiptBook } from "@/features/receipts/ReceiptBook";
import { useT } from "@/features/i18n/LangProvider";

// Fişler ve faturalar tek listede (ana hesapta üstte Tümü / Fiş / Fatura)
export default function ReceiptsPage() {
  useT();
  return <ReceiptBook />;
}

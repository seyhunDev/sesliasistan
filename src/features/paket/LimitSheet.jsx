"use client";

import { useRouter } from "next/navigation";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { BASLANGIC, UCRETSIZ, fiyatOf } from "@/lib/paket";

// Sporcu hakkı dolunca (Seyhun 2026-12-07 Başlangıç paketi, örnek https://claude.ai/artifact/LWx1ECQMZ3kCuT6K8cNEEz):
// "Başlangıç paketi doldu · 3 sporcu hakkını kullandın. 10 sporcu için ayda 149 ₺."; Paketi yükselt / Vazgeç
export function LimitSheet({ open, limit, onClose, kulup = false }) {
  const router = useRouter();
  const l = limit || UCRETSIZ;
  const bas = l === UCRETSIZ;
  return (
    <Sheet open={open} onClose={onClose} title={bas ? `${BASLANGIC} paketi doldu` : `${l} sporcu hakkın doldu`} footer={<SheetActions onCancel={onClose} onYes={() => router.push("/settings/paket")} yes="Paketi yükselt" />}>
      <p className="pb-2 text-[0.9375rem] text-mut">{bas ? `${UCRETSIZ} sporcu hakkını kullandın${kulup ? " (antrenörlere verilen sporcular)" : ""}. 10 sporcu için ayda ${fiyatOf(10)} ₺.` : kulup ? "Antrenörlere yeni sporcu vermek için paketini yükselt." : "Yeni sporcu eklemek için paketini yükselt."}</p>
    </Sheet>
  );
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { groupColor } from "@/lib/roundScore";
import { splitGroups } from "./roundsStore";
import { t as tr } from "@/lib/i18n";

// Kayıt listesi okununca grupları sor (Seyhun 2026-12-10, örnek PKvcgGxVKJ1Fcf1GFCnDat): listede renk/final grubu yok ama sınıflar
// ayrıysa öneri (Optimist, Optimist Junior, Bambino ve sayıları) → Böyle grupla / Tek grup / Değiştir. Değiştir'de yazılan gruplara
// göre bölünür (roundsStore.splitGroups), sonra yine sayılar gösterilip onay istenir. Öneri yoksa doğrudan yazma ile açılır.
// onSave(map): { yelken: grup } kaydedilir (bütün yarış günlerinde geçerli; lib/roundScore groupsOn).
export function GrupSor({ open, rows, suggest, onClose, onSave }) {
  const toast = useToast();
  const [plan, setPlan] = useState(suggest ? { ...suggest, by: "cls", left: 0 } : null);
  const [edit, setEdit] = useState(!suggest);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const split = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const r = await splitGroups(rows, text);
      setPlan({ ...r, by: "say" });
      setEdit(false);
    } catch (e) {
      toast(e?.message || "Gruplara bölünemedi, tekrar dene.");
    }
    setBusy(false);
  };
  const save = async () => {
    setBusy(true);
    try {
      await onSave(plan.map);
      toast(`${plan.groups.length} grup kaydedildi`);
      onClose();
    } catch {
      toast("Kaydedilemedi. İnterneti kontrol et.");
    }
    setBusy(false);
  };
  const total = plan ? plan.groups.reduce((a, x) => a + x.n, 0) : 0;
  return (
    <Sheet open={open} onClose={onClose} title={edit ? tr("Gruplar ne olacak?") : tr("{n} grup buldum", { n: plan?.groups.length || 0 })}>
      {edit ? (
        <div className="space-y-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            autoFocus
            placeholder={tr("Optimist, Optimist Junior, Bambino")}
            className="w-full resize-none rounded-xl border border-line bg-card px-3 py-2.5 text-[0.9375rem] outline-none [field-sizing:content] placeholder:text-mut"
          />
          <Button loading={busy} disabled={!text.trim()} onClick={split}>
            {tr("Grupla")}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => (plan ? setEdit(false) : onClose())}>
            {tr("Vazgeç")}
          </Button>
        </div>
      ) : plan ? (
        <div className="space-y-3">
          <p className="text-[0.875rem] text-mut">
            {tr("{n} yarışmacı", { n: total })} · {plan.by === "cls" ? tr("listedeki sınıfa göre") : tr("söylediğine göre")}
            {plan.left ? ` · ${plan.left} kişi gruba girmedi` : ""}
          </p>
          <div className="border-y border-line">
            {plan.groups.map((x) => (
              <div key={x.g} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                <i className="size-2.5 rounded-full" style={{ background: groupColor(x.g) || "#b3b0a6" }} aria-hidden="true" />
                <span className="flex-1">{x.g}</span>
                <span className="num text-mut">{x.n}</span>
              </div>
            ))}
          </div>
          <Button loading={busy} onClick={save}>
            {tr("Böyle grupla")}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={busy} onClick={onClose}>
              {tr("Tek grup")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setEdit(true)}>
              {tr("Değiştir")}
            </Button>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}

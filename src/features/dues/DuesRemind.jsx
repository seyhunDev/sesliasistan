"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/ToastProvider";
import { authFetch } from "@/lib/authFetch";
import { waPhone, waTo } from "@/lib/absent";
import { remindText } from "@/lib/duesRemind";
import { money } from "@/lib/bankSheet";
import { locale, t as tr } from "@/lib/i18n";

const TL = (n) => `${money(n).replace(/,00$/, "")} TL`;
const when = (iso) => new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "short" });

// Aidat hatırlatması (Aidatlar sayfası, son ödeme günü geçince): bu ay ödemeyenlerin velilerine. Uygulamada hesabı olan
// veliye tek dokunuşla bildirim, diğerlerine veli telefonuyla hazır WhatsApp metni (gönderen sensin). Hatırlatılanlar
// ay kaydına yazılır (reminded), her cihazda "hatırlatıldı" görünür.
// list: unpaidOf(...) · members: ana hesabın kişileri (sporcu hesabı athleteId ile bağlı) · reminded: { sporcuId: ISO }
export function DuesRemind({ list, ym, dueDay, members, reminded = {}, onMark }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!list.length) return null;
  const linked = new Map(members.filter((m) => m.athleteId && m.status !== "left").map((m) => [m.athleteId, m.uid]));
  const inApp = list.filter((x) => linked.has(x.a.id) && !reminded[x.a.id]);
  const done = list.filter((x) => reminded[x.a.id]).length;

  async function notify() {
    setBusy(true);
    try {
      const res = await authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "dues", ym, ids: inApp.map((x) => linked.get(x.a.id)) }) });
      const d = await res.json().catch(() => ({}));
      onMark(inApp.map((x) => x.a.id));
      toast(d.parents ? tr("{n} veliye hatırlatma gitti", { n: d.parents }) : "Uygulamada bağlı veli yok ya da bu ay hatırlatıldı");
    } catch {
      toast("Hatırlatma gönderilemedi");
    }
    setBusy(false);
  }

  return (
    <div className="mt-2 rounded-2xl bg-rec/10">
      <button type="button" onClick={() => setOpen((o) => !o)} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <Icon name="bell" className="size-5 shrink-0 text-rec" />
        <span className="min-w-0 flex-1">
          <b className="block text-[0.9375rem] font-semibold">{list.length} sporcu ödemedi · velilere hatırlat</b>
          <small className="text-[0.8125rem] text-mut">Son ödeme günü {dueDay} {new Date(`${ym}-15T12:00:00`).toLocaleDateString("tr-TR", { month: "long" })}{done ? ` · ${done} hatırlatıldı` : ""}</small>
        </span>
        <Icon name="chev" className={`size-4 text-mut transition ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-line px-4 pb-3">
          {inApp.length > 0 && (
            <button type="button" disabled={busy} onClick={notify} data-press className="btn btn-primary btn-sm mt-3 w-full">
              {busy ? tr("Gönderiliyor…") : tr("Uygulamadaki velilere bildir ({n} sporcu)", { n: inApp.length })}
            </button>
          )}
          <ul className="mt-2 divide-y divide-line">
            {list.map((x) => {
              const phone = waPhone(x.a.parentPhone);
              const at = reminded[x.a.id];
              return (
                <li key={x.a.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <Link href={`/athletes/${x.a.id}`} className="block truncate text-[0.875rem] font-medium active:opacity-60">{x.a.studentName}</Link>
                    <small className="block truncate text-[0.75rem] text-mut">
                      {[x.state === "part" ? tr("{x} eksik", { x: TL(x.rest) }) : TL(x.fee), x.a.parentName, linked.has(x.a.id) ? tr("uygulamada") : "", at ? `${tr("hatırlatıldı")} ${when(at)}` : ""].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  {phone ? (
                    <a href={waTo(phone, remindText(x, ym))} target="_blank" rel="noreferrer" onClick={() => onMark([x.a.id])} className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-semibold active:scale-95 ${at ? "text-mut ring-1 ring-line" : "text-ok ring-1 ring-ok/30"}`}>
                      <Icon name="whatsapp" className="size-4" /> {tr("WhatsApp")}
                    </a>
                  ) : (
                    <small className="shrink-0 text-[0.75rem] text-mut">{tr("telefon yok")}</small>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

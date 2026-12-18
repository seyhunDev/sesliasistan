"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useAdd } from "@/features/add/AddProvider";
import { useChat } from "@/features/chat/ChatProvider";
import { Avatar, listTime } from "@/features/chat/bits";
import { GROUPS } from "@/lib/kinds";
import { useData } from "@/features/data/DataProvider";
import { useReceipt } from "@/features/receipts/ReceiptProvider";
import { assigneesOf, isNewFor } from "@/lib/people";
import { fitGroups, fitText } from "@/lib/fitness/newProgram";
import { TLk, totalOf } from "@/lib/receipts";
import { todayStr } from "@/lib/utils/format";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHesap } from "@/features/auth/useHesap";
import { useOpenInvoices } from "@/features/invoices/openInvoices";
import { amountText, dueText, urgentInvoices } from "@/lib/invoices";
import { t as tr, locale } from "@/lib/i18n";

const KIND = { plan: "Plan", task: "Görev", note: "Not", receipt: "Fiş" };
const KIND_ICON = { plan: "cal", task: "task", note: "note", receipt: "receipt" };
const TONE = {
  rec: "bg-rec/10 text-rec",
  amb: "bg-amber-500/12 text-amber-700",
  acc: "bg-acc/10 text-acc",
  ok: "bg-ok/10 text-ok",
  mut: "bg-bg text-mut",
};

// Kapatılan öneriler bu cihazda gün boyu gizli kalır (ertesi gün yeniden değerlendirilir)
const hideKey = () => `sa-foryou-${todayStr()}`;
function readHidden() {
  try {
    return new Set(JSON.parse(localStorage.getItem(hideKey()) || "[]"));
  } catch {
    return new Set();
  }
}

export const IconDot = ({ icon, tone }) => (
  <span className={`grid size-11 shrink-0 place-items-center rounded-full ${TONE[tone]}`}>
    <Icon name={icon} className="size-5" />
  </span>
);

// Görevi bitir: boş daire, dokununca işaretlenir (satırın kendisi görevi açar)
const DoneBtn = ({ onClick }) => (
  <button
    type="button"
    aria-label={tr("Yapıldı olarak işaretle")}
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-line text-transparent transition hover:text-ok active:scale-90 active:border-ok active:text-ok"
  >
    <Icon name="check" className="size-4 [stroke-width:3]" />
  </button>
);

// Sağdaki tek eylem: küçük yuvarlak düğme (işaret) ya da kısa yazılı düğme
function Pill({ children, onClick, tone = "light", label }) {
  const cls = { light: "bg-bg text-fg", rec: "bg-rec/10 text-rec", ok: "bg-ok text-on-ok", acc: "bg-acc text-white" }[tone];
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[0.8125rem] font-semibold transition active:scale-95 ${cls}`}
    >
      {children}
    </button>
  );
}

// "Senin için" öğeleri (ana sayfadaki liste ve asistan sahnesindeki kısa özet aynı listeyi kullanır).
// Sıra: Karar › Mesaj › Fatura › Geciken › Bugünkü görev › Yeni › Ödeme. Gizlenenler çıkarılmış hâliyle döner.
export function useForYou() {
  const router = useRouter();
  const { plans, tasks, notes, receipts, myUid, nameOf, isStaff, markSeen, deleteRecord, rejectDelete, toggleTask, markPaid } = useData();
  const { chats, personName } = useChat();
  const { side } = useHesap(); // sporcu tarafında Mesajlar yok (Seyhun 2026-11-25)
  const { openAdd } = useAdd();
  const { openReceipt } = useReceipt();
  const orgId = useAuth().profile?.orgId;
  const openInv = useOpenInvoices(orgId, !isStaff);
  const [hidden, setHidden] = useState(() => (typeof window === "undefined" ? new Set() : readHidden()));
  // Sayfadaki listede gizlenen, sahnedeki özetten de kalkar (ikisi ayrı kopya)
  useEffect(() => {
    const on = () => setHidden(readHidden());
    window.addEventListener("sa-foryou-hide", on);
    return () => window.removeEventListener("sa-foryou-hide", on);
  }, []);
  const today = todayStr();
  const open = (kind, id) => openAdd({ edit: { kind, id } });
  const recs = [...plans.map((r) => ["plan", r]), ...tasks.map((r) => ["task", r]), ...notes.map((r) => ["note", r])];
  const first = (n) => String(n || "Kişi").split(" ")[0];

  const items = [];
  // Karar: çalışanın silme isteği (ana hesap)
  if (!isStaff)
    for (const [kind, r] of [...recs, ...receipts.map((r) => ["receipt", { ...r, title: r.merchant || "Fiş" }])])
      if (r.deleteReq?.by)
        items.push({
          id: `del:${kind}:${r.id}`,
          lead: <IconDot icon="trash" tone="rec" />,
          title: r.title,
          sub: tr("{n} silmek istiyor · {m}", { n: first(nameOf(r.deleteReq.by)), m: tr(KIND[kind]) }),
          subTone: "text-rec",
          onOpen: () => (kind === "receipt" ? openReceipt({ edit: r.id }) : open(kind, r.id)),
          trail: (
            <span className="flex gap-1.5">
              <Pill tone="light" onClick={() => rejectDelete(kind, r.id)} label={tr("Silme, kalsın")}>
                {tr("Kalsın")}
              </Pill>
              <Pill tone="rec" onClick={() => deleteRecord(kind, r.id)} label={tr("Sil")}>
                {tr("Sil")}
              </Pill>
            </span>
          ),
        });
  // Mesaj: sohbetler (kişi, grup, Ekip) — okunmamış
  for (const c of side ? [] : chats)
    if (c.unread > 0 && !c.mutedByMe && c.last && !(c.last.deleted && c.unread < 2) && c.last.by !== myUid)
      items.push({
        id: `chat:${c.id}:${c.seq}`,
        lead: <Avatar name={c.title} icon={GROUPS[c.id]?.icon || (c.type === "group" ? "chat" : null)} size="size-11" tone={GROUPS[c.id] ? "bg-deep text-white" : undefined} />,
        title: c.title,
        sub: c.last.deleted ? "Mesaj silindi" : `${c.type === "dm" ? "" : `${first(personName(c.last.by))}: `}${c.last.text}`,
        time: listTime(c.last.at),
        badge: c.unread,
        onOpen: () => router.push(`/messages?c=${c.id}`),
      });
  // Fatura: son günü geçen ya da 3 gün içinde olan ödenmemiş fatura (ana hesap). Görevi ayrıca "Geciken" olarak çıkmaz.
  const invTasks = new Set();
  if (!isStaff)
    for (const inv of urgentInvoices(openInv || [], today)) {
      if (inv.taskId) invTasks.add(inv.taskId);
      const late = inv.due < today;
      items.push({
        id: `inv:${inv.id}:${inv.due}`,
        lead: <IconDot icon="receipt" tone={late ? "rec" : "amb"} />,
        title: `${inv.seller || tr("Fatura")} · ${amountText(inv)}`,
        sub: `${tr("Fatura ödenmedi")} · ${dueText(inv, today).toLocaleLowerCase("tr-TR")}`,
        subTone: late ? "text-rec" : "text-amber-700",
        onOpen: () => router.push("/invoices"),
        trail: (
          <Pill
            tone="ok"
            label={tr("Ödendi olarak işaretle")}
            onClick={() => import("@/features/invoices/invoiceData").then((m) => m.setPaid(orgId, inv, true, "hand")).catch(() => {})}
          >
            {tr("Ödendi")}
          </Pill>
        ),
      });
    }
  // Geciken görev: sağda tek dokunuşla "bitti"
  for (const t of tasks)
    if (!t.done && !t.doneBy?.[myUid] && t.due && t.due < today && !invTasks.has(t.id)) {
      const days = Math.round((Date.parse(today) - Date.parse(t.due)) / 864e5);
      items.push({
        id: `late:${t.id}:${t.due}`,
        lead: <IconDot icon="alert" tone="rec" />,
        title: t.title,
        sub: tr("{n} gün gecikti", { n: days }),
        subTone: "text-rec",
        onOpen: () => open("task", t.id),
        trail: <DoneBtn onClick={() => toggleTask(t.id)} />,
      });
    }
  // Bugün son günü olan görev (ana sayfada Bugün listesi yok; görevler burada, sağda tek dokunuşla "bitti")
  for (const t of tasks)
    if (!t.done && !t.doneBy?.[myUid] && t.due === today && !invTasks.has(t.id))
      items.push({
        id: `due:${t.id}:${t.due}`,
        lead: <IconDot icon="task" tone="acc" />,
        title: t.title,
        sub: tr("Bugün yapılacak"),
        onOpen: () => open("task", t.id),
        trail: <DoneBtn onClick={() => toggleTask(t.id)} />,
      });
  // Yeni verilen fitness programı: her antrenman ayrı satır değil, program başına tek satır (sporcuya 80+ plan düşer)
  for (const g of fitGroups(plans.filter((r) => r.fit?.prog && isNewFor(r, myUid))))
    items.push({
      id: `new:fit:${g.prog}`,
      lead: <IconDot icon="dumbbell" tone="acc" />,
      title: tr("Yeni antrenman programı"),
      sub: `${first(nameOf(g.by))} · ${fitText(g)}`,
      time: g.at ? listTime(g.at) : "",
      dot: true,
      onOpen: () => router.push("/fitness"),
    });
  // Yeni verilen / eklenen
  for (const [kind, r] of recs)
    if (isNewFor(r, myUid) && !(kind === "task" && r.done) && !(kind === "plan" && r.fit?.prog))
      items.push({
        id: `new:${kind}:${r.id}`,
        lead: <IconDot icon={KIND_ICON[kind]} tone="acc" />,
        title: r.title,
        sub: `${first(nameOf(r.createdByUid))} · ${assigneesOf(r).includes(myUid) ? tr("sana {n} verdi", { n: tr(KIND[kind]).toLocaleLowerCase(locale()) }) : tr("yeni {n}", { n: tr(KIND[kind]).toLocaleLowerCase(locale()) })}`,
        time: r.createdAt ? listTime(r.createdAt) : "",
        dot: true,
        onOpen: () => {
          markSeen(kind, r.id);
          open(kind, r.id);
        },
      });
  // Ödeme bekleyen fiş (ana hesap)
  if (!isStaff)
    for (const r of receipts)
      if (r.payStatus === "pending" && !r.deleteReq)
        items.push({
          id: `pay:${r.id}`,
          lead: <IconDot icon="receipt" tone="ok" />,
          title: `${r.merchant || tr("Fiş")} · ${TLk(totalOf(r))}`,
          sub: `${first(nameOf(r.createdByUid))} · ödeme bekliyor`,
          onOpen: () => openReceipt({ edit: r.id }),
          trail: (
            <span className="flex shrink-0 gap-1.5">
              <Pill tone="ok" onClick={() => markPaid(r.id, true, "cash")} label={tr("Nakit öde, kasadan düşsün")}>
                {tr("Nakit")}
              </Pill>
              <Pill onClick={() => markPaid(r.id, true, "eft")} label={tr("EFT ile ödendi")}>
                {tr("EFT")}
              </Pill>
            </span>
          ),
        });

  const list = items.filter((x) => !hidden.has(x.id));
  const hide = (id) =>
    setHidden((h) => {
      const next = new Set(h).add(id);
      try {
        localStorage.setItem(hideKey(), JSON.stringify([...next]));
      } catch {}
      setTimeout(() => window.dispatchEvent(new Event("sa-foryou-hide")));
      return next;
    });
  return { list, hide };
}

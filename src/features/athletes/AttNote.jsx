"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/features/auth/AuthProvider";
import { useData } from "@/features/data/DataProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { attNoteDue, attRemindText } from "@/lib/attRemind";
import { updateDoc } from "@/lib/firebase/write";
import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { todayStr } from "@/lib/utils/format";
import { t as tr } from "@/lib/i18n";

// "Yoklama alınmadı" (Seyhun 2026-11-29: "bildirim olarak gelmesin, ekranda bir kere gösterilsin"): bugünkü antrenman bitti
// (bitiş saati yoksa gün batımı) ve yoklama girilmediyse uygulama açıkken altta bir kez uyarı. Gösterilince o gün bir daha
// çıkmaz (users.attShown, cihazlar arası). Ayarlar › Günlük özetler › Yoklama hatırlatması ile kapanır. Yönet › Günü bitir
// penceresinde de yazar (BilgiAntrenman).
const hmNow = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function AttNote() {
  const { profile } = useAuth();
  const { plans } = useData();
  const path = usePathname() || "";
  const router = useRouter();
  const [tick, setTick] = useState(0);
  const [show, setShow] = useState(null); // { today, text }
  const done = useRef(""); // bu cihazda gösterildiği gün (kayıt gecikse de ikinci kez açılmasın)
  const owner = profile?.role === "owner" && profile?.attAt === "on" && canSeeAthletes(profile?.email);

  // Antrenman bitişi uygulama açıkken de yakalansın: dakikada bir bakılır
  useEffect(() => {
    if (!owner) return;
    const id = setInterval(() => setTick((n) => n + 1), 60e3);
    return () => clearInterval(id);
  }, [owner]);

  useEffect(() => {
    if (!owner || show || path.startsWith("/athletes/attendance")) return;
    const today = todayStr();
    if (done.current === today) return;
    if (!attNoteDue({ plans, today, nowHM: hmNow(), place: profile.weatherPlace, shown: profile.attShown, taken: profile.attLast })) return;
    done.current = today;
    const m = attRemindText(plans, today);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- zaman geçince bir kez açılır
    setShow({ today, text: m.body });
    updateDoc(doc(db, "users", profile.uid), { attShown: today }).catch(() => {});
  }, [owner, show, path, plans, profile, tick]);

  if (!show) return null;
  const close = () => setShow(null);
  return (
    <div role="status" className="fade-in pointer-events-none fixed inset-x-0 bottom-[calc(var(--dome-h,var(--stage-h,5.5rem))+0.5rem)] z-[46] flex justify-center px-4">
      <div className="pointer-events-auto flex w-full max-w-[26.25rem] items-center gap-2.5 rounded-2xl bg-card px-3.5 py-2.5 shadow-[0_4px_16px_rgba(38,40,44,.14)]">
        <span className="size-2 shrink-0 rounded-full bg-warn" />
        <span className="min-w-0 flex-1 text-[0.875rem] leading-snug">
          <span className="block font-semibold">{tr("Yoklama alınmadı")}</span>
          <span className="block truncate text-mut">{show.text}</span>
        </span>
        <button
          type="button"
          data-press
          onClick={() => (close(), router.push(`/athletes/attendance?gun=${show.today}`))}
          className="shrink-0 rounded-full bg-acc px-3 py-1.5 text-[0.8125rem] font-semibold text-white"
        >
          {tr("Yoklama al")}
        </button>
        <button type="button" aria-label={tr("Kapat")} onClick={close} className="-mr-1 grid size-7 shrink-0 place-items-center rounded-full text-mut">
          <Icon name="x" className="size-4" />
        </button>
      </div>
    </div>
  );
}

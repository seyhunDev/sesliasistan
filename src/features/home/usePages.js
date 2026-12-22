"use client";

import { useData } from "@/features/data/DataProvider";
import { useHesap } from "@/features/auth/useHesap";
import { useRaceHome } from "@/features/athletes/raceHome";
import { useMeeting } from "@/features/meeting/MeetingProvider";
import { listsFor } from "@/features/shop/shop";
import { myFit } from "@/lib/fitness/model";
import { homeActions, isVeloraAdmin, seesMoney } from "@/lib/hesapGorunum";
import { canReceipts } from "@/lib/kinds";

// Tümü penceresi (HomeGrid) ve sol menü (SideNav) aynı sayfa listesini kullanır: hesap görünümüne göre (lib/hesapGorunum.js homeActions)
export function usePages() {
  const h = useHesap();
  const { plans, lessons, members } = useData();
  const race = useRaceHome();
  const { openMeeting } = useMeeting();
  return homeActions({
    staff: h.staff,
    owner: h.owner,
    money: seesMoney(h.view),
    side: h.side,
    parent: h.kind === "parent",
    athletes: h.athletes,
    admin: !h.preview && isVeloraAdmin(h.profile?.email),
    races: race.on,
    training: plans.some((p) => (p.cat || p.category) === "Antrenman"),
    receipts: canReceipts(h.kind),
    shop: listsFor(h.kind, members).length > 0,
    lessons: lessons.length > 0,
    fit: h.staff && myFit(plans, h.profile?.uid).length > 0,
    plain: h.plain,
    sade: h.plain || (h.owner && !(!h.preview && isVeloraAdmin(h.profile?.email))), // kayıt olan antrenör ve normal kullanıcı: sade menü
    coach: h.coach,
    kulup: !h.preview && !!h.profile?.kulupHesap,
  }).map((g) => ({ ...g, items: g.items.map((a) => (a.id === "meeting" ? { ...a, onClick: openMeeting } : a)) }));
}

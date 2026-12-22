"use client";

import { useEffect } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTimer } from "@/features/training/Countdown";
import { bilgiOrg } from "@/lib/kinds";
import { clockOffset, syncClock } from "@/lib/serverClock";
import { saveBilgi } from "./bilgiStore";

// Ana hesabın telefonundaki ortak sayaç (Yayın › Süre, antrenman, Bilgi ekranı yönetimi aynı sayaç) bilgi ekranına aynen gider.
// Sayaç değişince yazılır; değişmeyen sayaç yeniden yazılmaz. Önceden yönetimde "Start: Ekranda" seçimi gerekiyordu, varsayılan
// kapalıydı ve Seyhun sayacı başlatınca ekranlarda süre çıkmadı (2026-11-15); seçim kaldırıldı, sayaç her zaman ekrana gider.
const LAST = "sa-bilgi-son";
const get = (k) => {
  try {
    return localStorage.getItem(k) || "";
  } catch {
    return "";
  }
};
const put = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

export function BilgiSync() {
  const { profile } = useAuth();
  const t = useTimer();
  const org = bilgiOrg(profile); // ana hesap kulübün, antrenör kendi ekranına (orgs/k-{uid})
  useEffect(() => {
    if (!org) return;
    const timer = { dur: t.dur ?? 300, end: t.end ?? null, left: t.left ?? null, mode: t.mode || "" };
    const k = JSON.stringify(timer);
    if (k === get(LAST)) return;
    // Bitiş anı sunucu saatiyle yazılır; sporcu ekranı da sunucu saatiyle sayar: iki telefonun saat farkı süreye yansımaz (Seyhun 2026-12-22)
    const id = setTimeout(() => {
      put(LAST, k);
      syncClock()
        .then(() => saveBilgi(org, { timer: { ...timer, end: timer.end != null ? Math.round(timer.end + clockOffset()) : null, srv: true } }))
        .catch(() => put(LAST, ""));
    }, 50);
    return () => clearTimeout(id);
  }, [org, t]);
  return null;
}

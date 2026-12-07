"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { isVeloraAdmin } from "@/lib/hesapGorunum";

// Yayın sayfası kalktı (Seyhun 2026-12-07 "canlı yayını tamamen kaldıralım, her şey Yarış Yönet'e"). Bu adres yalnız yönlendirme:
// süre adası, eski bildirimler ve sayacın sahibi (startFlow yayinPath) hâlâ bu adresi taşır. Velora ana hesabı Yarış Yönet'e,
// öteki hesaplar yarışın sayfasına gider.
export default function Page() {
  const { profile } = useAuth();
  const router = useRouter();
  const { id } = useParams();
  useEffect(() => {
    if (!profile) return;
    router.replace(isVeloraAdmin(profile.email) ? `/yaris?r=${encodeURIComponent(id)}` : `/athletes/races/${id}`);
  }, [profile, router, id]);
  return null;
}

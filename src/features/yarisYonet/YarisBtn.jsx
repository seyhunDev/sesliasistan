"use client";

import Link from "next/link";
import { useAuth } from "@/features/auth/AuthProvider";
import { isVeloraAdmin } from "@/lib/hesapGorunum";
import "./yaris.css";

// Yarış detayının altında "Yarışı yönet" (Seyhun 2026-12-07 "yöneti sekmede değil başka sayfada yapmalıyım"): yalnız Seyhun; Yarış Yönet'i açar
export function YarisBtn({ id }) {
  const { profile } = useAuth();
  if (!id || !isVeloraAdmin(profile?.email)) return null;
  return (
    <>
      <div className="h-16" aria-hidden="true" />
      <div className="rz-yy">
        <Link href={`/yaris?r=${encodeURIComponent(id)}`} className="btn btn-primary" data-press>
          Yarışı yönet
        </Link>
      </div>
    </>
  );
}

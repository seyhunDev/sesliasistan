"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { BackButton } from "@/components/ui/BackButton";
import { ListLoading } from "@/components/ui/Loader";
import { useAuth } from "@/features/auth/AuthProvider";
import { isCoach } from "@/lib/kinds";
import { t as tr, locale } from "@/lib/i18n";

// Antrenörün sporcuları (Seyhun 2026-12-07 kulüp sistemi): kulübün bu antrenöre verdiği sporcular (sporcu belgesinde antrenorlar).
// Kural: firestore.rules orgs/{org}/athletes okuma (çalışan, tür staff, antrenorlar içinde). Satıra dokununca ayrıntı açılır.
const low = (s) => String(s || "").toLocaleLowerCase("tr-TR");

export function SporcularimSayfasi() {
  const { profile, user } = useAuth();
  const router = useRouter();
  const ok = isCoach(profile);
  useEffect(() => {
    if (profile && !ok) router.replace("/");
  }, [profile, ok, router]);
  if (!ok || !user) return null;
  return <Sporcularim org={profile.orgId} uid={user.uid} />;
}

function Sporcularim({ org, uid }) {
  const [list, setList] = useState(null);
  const [hata, setHata] = useState("");
  const [q, setQ] = useState("");
  const [acik, setAcik] = useState("");
  useEffect(() => {
    let on = true;
    getDocs(query(collection(db, "orgs", org, "athletes"), where("antrenorlar", "array-contains", uid))).then(
      (s) => on && setList(s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => a.status !== "passive").sort((a, b) => String(a.studentName).localeCompare(String(b.studentName), "tr"))),
      () => on && setHata(tr("Sporcular alınamadı.")),
    );
    return () => {
      on = false;
    };
  }, [org, uid]);
  const t = low(q).trim();
  const shown = (list || []).filter((a) => !t || low(a.studentName).includes(t) || String(a.sailNo || "").includes(t));
  const tarih = (v) => (v?.toDate ? v.toDate().toLocaleDateString(locale()) : "");
  const eksik = (a) => [!a.studentBirthDate && !a.dogumYili && tr("doğum tarihi"), !a.tyfNo && tr("TYF no"), !a.parentPhone && tr("veli telefonu")].filter(Boolean);
  return (
    <main className="sahne-pg dz dzp mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
      <section className="pb-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="flex items-center gap-2.5">
          <BackButton href="/" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="sahne-t truncate text-[2rem]">{tr("Sporcularım")}</h1>
            <p className="mt-1 truncate text-[0.8125rem] text-mut">{list ? tr("{n} sporcu", { n: list.length }) : tr("Kulübün sana verdiği sporcular")}</p>
          </div>
        </header>
      </section>
      {hata && <p className="py-4 text-[0.9375rem] text-rec">{hata}</p>}
      {!list && !hata && <ListLoading height="12rem" />}
      {list && (
        <>
          {list.length > 8 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Sporcu ara")} className="mb-3 h-11 w-full rounded-xl border border-line bg-card px-3.5 text-[0.9375rem] outline-none focus:border-acc" />}
          <ul className="divide-y divide-line border-y border-line">
            {shown.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => setAcik(acik === a.id ? "" : a.id)} className="flex min-h-[3.25rem] w-full items-center gap-3 py-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem] font-medium">{a.studentName}</span>
                    <span className="block truncate text-[0.8125rem] text-mut">{[a.sinif, a.tyfNo && `TYF ${a.tyfNo}`].filter(Boolean).join(" · ") || " "}</span>
                  </span>
                  <span className="shrink-0 text-[0.8125rem] tabular-nums text-mut">{a.sailNo || ""}</span>
                </button>
                {acik === a.id && (
                  <div className="space-y-1 pb-3 text-[0.875rem]">
                    {[
                      [tr("Doğum"), tarih(a.studentBirthDate) || a.dogumYili],
                      [tr("Cinsiyet"), a.studentGender],
                      [tr("Veli"), [a.parentName, a.parentPhone].filter(Boolean).join(" · ")],
                    ]
                      .filter(([, v]) => v)
                      .map(([k, v]) => (
                        <p key={k} className="flex justify-between gap-3"><span className="text-mut">{k}</span><span className="truncate">{v}</span></p>
                      ))}
                    {!!eksik(a).length && <p className="text-mut">Eksik: {eksik(a).join(", ")}</p>}
                  </div>
                )}
              </li>
            ))}
            {!shown.length && <li className="py-4 text-[0.9375rem] text-mut">{list.length ? tr("Bulunamadı.") : tr("Kulüp sana henüz sporcu vermedi.")}</li>}
          </ul>
        </>
      )}
    </main>
  );
}

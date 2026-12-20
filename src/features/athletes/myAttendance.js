"use client";

import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { useAuth } from "@/features/auth/AuthProvider";
import { db } from "@/lib/firebase/clientApp";
import { todayStr } from "@/lib/utils/format";
import { fastGet } from "@/lib/firebase/swr";
import { authFetch } from "@/lib/authFetch";

// Sporcu kendi yoklamasını, veli bağlı olduğu sporcuların yoklamasını görür. Yoklamam sayfası ve ana sayfadaki Yoklama kartı aynı kaydı kullanır.
// Önce telefondaki/Firestore'daki kopya (orgs/{orgId}/athleteAtt) hemen çizilir; ardından sunucu (/api/yoklamam) yoklamayı doğrudan
// sporcu kartından okur, kopyayı tazeler ve ekran onunla güncellenir (Seyhun 2026-12-20: kopya yazılmadıysa sporcu boş görüyordu).
// Sunucuya ulaşılamazsa kopya kalır. { recs: null (yükleniyor) | [...], err }
const KEEP = 2 * 60e3;
let memo = null; // { key, at, p } ana sayfadaki iki kart ve sayfa aynı isteği paylaşsın
const fromServer = (key) => {
  if (memo?.key === key && Date.now() - memo.at < KEEP) return memo.p;
  const p = authFetch("/api/yoklamam", { timeout: 15000 })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (Array.isArray(d?.recs) ? d.recs : null));
  memo = { key, at: Date.now(), p };
  p.then((x) => x || (memo = null), () => (memo = null));
  return p;
};

export function useMyAttendance(kind, on = true) {
  const { profile } = useAuth();
  const [recs, setRecs] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!on || !profile?.uid || !profile.orgId) return;
    let live = true;
    let got = false; // sunucunun cevabı geldiyse kopya üstüne yazmaz
    const col = collection(db, "orgs", profile.orgId, "athleteAtt");
    const job =
      kind === "parent"
        ? fastGet(query(col, where("parents", "array-contains", profile.uid))).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
        : fastGet(doc(col, profile.uid)).then((d) => (d.exists() ? [{ id: d.id, ...d.data() }] : []));
    const server = fromServer(`${profile.uid}|${kind}`).catch(() => null);
    job
      .then((r) => live && !got && (r.length || !server) && setRecs(r))
      .catch((e) => live && !got && setErr(e.code === "permission-denied" ? "Yoklama bilgisine erişim yok." : "Yoklama yüklenemedi."));
    server.then((r) => {
      if (!live) return;
      if (r) {
        got = true;
        setErr("");
        setRecs(r);
      } else job.then((x) => live && setRecs(x), () => live && setRecs([]));
    });
    return () => {
      live = false;
    };
  }, [on, profile?.uid, profile?.orgId, kind]);
  return { recs, err };
}

// Bu ayın özeti (ana sayfa): geldi, gelmedi, izinli, devam % (izinli sayılmaz), son kayıt [tarih, durum]
export function monthOf(rec, ym = todayStr().slice(0, 7)) {
  const days = Object.entries(rec.att || {}).sort((a, b) => b[0].localeCompare(a[0]));
  const month = days.filter(([d]) => d.startsWith(ym));
  const n = (s) => month.filter(([, v]) => v === s).length;
  const present = n("present");
  const absent = n("absent");
  return { present, absent, excused: n("excused"), rate: present + absent ? Math.round((present / (present + absent)) * 100) : null, last: days[0] || null };
}

"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { setDoc } from "@/lib/firebase/write";
import { db } from "@/lib/firebase/clientApp";
import { cleanKur, kurDoc } from "@/lib/parkurKur";

// Parkur kur kaydı orgs/{org}/bilgi/kur (lib/parkurKur.js). "bilgi" bölümü: ana hesap ve antrenörün kendi alanı yazabilir (kural değişmez).
// Yalnız komutta yazılır; şamandıranın yeri zamandan hesaplanır.
const ref = (org) => doc(db, "orgs", org, "bilgi", "kur");

export function useKur(org) {
  const [v, setV] = useState({ org: "", k: undefined });
  useEffect(() => {
    if (!org) return undefined;
    return onSnapshot(
      ref(org),
      (s) => setV({ org, k: cleanKur(s.exists() ? s.data() : {}) }),
      () => setV({ org, k: cleanKur({}) }),
    );
  }, [org]);
  return v.org === org ? v.k : undefined; // undefined: yükleniyor
}

export const saveKur = (org, k) => setDoc(ref(org), { ...kurDoc(k), at: new Date().toISOString() });

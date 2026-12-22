"use client";
// Telefondaki kopyayla açılan sayfaya sunucudan farklı veri gelince (lib/firebase/swr.js "sa-fresh") sayfa yeniden okunur:
// sayfa bir kez yeniden kurulur (veriler artık kopyada, anında gelir), üstte ince çizgi görünür. Yazarken, pencere açıkken
// ya da 15 sn içinde ikinci kez yapılmaz (yazılan yarım kalmasın, döngü olmasın).
import { Fragment, useEffect, useState } from "react";
import { quietNow } from "@/lib/newVersion";
import { pulseSync } from "@/lib/syncLine";

const GAP = 15e3;

export function FreshPage({ children }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let t = 0;
    let last = 0;
    const go = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (document.visibilityState !== "visible" || Date.now() - last < GAP || !quietNow()) return;
        last = Date.now();
        setTick((n) => n + 1);
        pulseSync();
      }, 400);
    };
    window.addEventListener("sa-fresh", go);
    return () => (window.removeEventListener("sa-fresh", go), clearTimeout(t));
  }, []);
  return <Fragment key={tick}>{children}</Fragment>;
}

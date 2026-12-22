"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useHesap } from "@/features/auth/useHesap";
import { useNow } from "@/hooks/useNow";
import { kanalLive } from "@/lib/bilgi";
import { useBilgiDoc } from "@/features/bilgi/bilgiStore";
import { todayStr } from "@/lib/utils/format";

// Otomatik katılma (Seyhun 2026-12-07 "uygulama açıksa otomatik katılsın… uyarı gösterip 3 sn geri sayım"; örnek
// https://claude.ai/artifact/Luy3UHus85UsEQgYGLjqbW, B seçildi): sporcu ana sayfadayken Yönet günü başlatırsa (ya da kanal açıkken
// ana sayfa açılırsa) alttan pencere gelir, 3'ten geri sayar, Tekne ekranı /bilgi?oto=1 ile açılır ve kendiliğinden katılır.
// Vazgeç ya da bir kez açılış: o kanal o gün bir daha sorulmaz (localStorage). Veli ve "gibi gör" önizlemesi hariç.
const KEY = "sa-oto-katil";
const SEC = 3;
const seen = (id) => {
  try {
    return localStorage.getItem(KEY) === `${id}|${todayStr()}`;
  } catch {
    return false;
  }
};
const mark = (id) => {
  try {
    localStorage.setItem(KEY, `${id}|${todayStr()}`);
  } catch {}
};
const visSub = (cb) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

export function OtoKatil({ kanal }) {
  const h = useHesap();
  const router = useRouter();
  const visible = useSyncExternalStore(visSub, () => document.visibilityState === "visible", () => false);
  const id = kanal?.id || "";
  const now = useNow(30000);
  const [done, setDone] = useState("");
  // Antrenör bu sporcuyu otomatik katılımdan çıkardıysa (Yönet › Günü başlat › Otomatik katılım) sayaç yok, Katıl kartı durur
  const oto = useBilgiDoc(h.profile?.orgId || "", "oto");
  const out = oto === undefined || (oto?.kanal === id && (oto.yok || []).includes(h.profile?.uid));
  const ok = !!id && !out && kanalLive(kanal, +now) && visible && h.kind !== "parent" && !h.preview && done !== id && !seen(id);
  const [left, setLeft] = useState(SEC);
  const go = () => {
    mark(id);
    setDone(id);
    router.push("/bilgi?oto=1");
  };
  const no = () => {
    mark(id);
    setDone(id);
  };
  // Sayaç: pencere görünür olunca başlar; 0'da Tekne ekranı açılır (yeni kanal için bileşen key={id} ile baştan kurulur)
  useEffect(() => {
    if (!ok) return;
    const t0 = Date.now();
    const t = setInterval(() => {
      const l = Math.max(0, SEC - Math.floor((Date.now() - t0) / 1000));
      setLeft(l);
      if (!l) {
        clearInterval(t);
        go();
      }
    }, 200);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok]);
  if (!ok) return null;
  return (
    <div className="ok-dim" role="dialog" aria-modal="true" aria-label="Antrenman başladı">
      <div className="ok-sh">
        <span className="ok-grab" aria-hidden="true" />
        <div className="ok-top">
          <div className="ok-ring" aria-hidden="true">
            <svg viewBox="0 0 76 76">
              <circle className="ok-bg" cx="38" cy="38" r="36" />
              <circle className="ok-fg" cx="38" cy="38" r="36" />
            </svg>
            <b key={left}>{left || 1}</b>
          </div>
          <div className="min-w-0">
            <div className="ok-t">
              <i aria-hidden="true" />
              Antrenman başladı
            </div>
            <div className="ok-ch">{kanal.name || "Antrenman"}</div>
          </div>
        </div>
        <div className="ok-acts">
          <button type="button" data-press className="ok-no" onClick={no}>
            Vazgeç
          </button>
          <button type="button" data-press className="ok-go" onClick={go}>
            Şimdi katıl
          </button>
        </div>
      </div>
    </div>
  );
}

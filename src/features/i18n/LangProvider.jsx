"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { updateDoc } from "@/lib/firebase/write";
import { useAuth } from "@/features/auth/AuthProvider";
import { detectLang, localLang, okLang, saveLocalLang, setCurrentLang, translate } from "@/lib/i18n";

// Uygulamanın dili (lib/i18n). Sunucu çizimi Türkçe; ilk boyamadan önce (useLayoutEffect) cihazdaki seçim ya da bölge uygulanır.
// Girişten sonra kullanıcı kaydındaki dil (users/{uid}.lang) gelir ve her cihazda o kullanılır. Kayıtta dil yoksa ve kişi bu cihazda
// (giriş ekranında) dil seçtiyse seçim kayda yazılır. Değiştirince (Ayarlar › Dil, giriş ekranı) hem cihaza hem kayda yazılır.
// Girişten önce bu açılışta seçilen dil: kayıttakinin yerine geçer (kişi giriş ekranında İngilizceyi seçip girdiyse İngilizce kalır)
let pickedBeforeLogin = "";

const Ctx = createContext({ lang: "tr", setLang: () => {}, t: (s, v) => translate("tr", s, v) });

export function LangProvider({ children }) {
  const { profile } = useAuth();
  const [lang, setL] = useState("tr");
  setCurrentLang(lang);

  useLayoutEffect(() => {
    const l = localLang() || detectLang();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (l !== "tr") setL(l);
  }, []);

  const uid = profile?.uid || "";
  const saved = okLang(profile?.lang);
  const loaded = profile?.onboarded !== null && profile?.onboarded !== undefined; // profil belgesi okundu
  useEffect(() => {
    if (!uid || !loaded) return;
    if (pickedBeforeLogin && pickedBeforeLogin !== saved) {
      updateDoc(doc(db, "users", uid), { lang: pickedBeforeLogin }).catch(() => {});
      pickedBeforeLogin = "";
      return;
    }
    pickedBeforeLogin = "";
    if (saved) {
      saveLocalLang(saved);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setL(saved);
      return;
    }
    const chosen = localLang();
    if (chosen) updateDoc(doc(db, "users", uid), { lang: chosen }).catch(() => {});
  }, [uid, saved, loaded]);

  const setLang = useCallback(
    (l) => {
      l = okLang(l);
      if (!l) return;
      setL(l);
      setCurrentLang(l);
      saveLocalLang(l);
      if (uid) updateDoc(doc(db, "users", uid), { lang: l }).catch(() => {});
      else pickedBeforeLogin = l;
    },
    [uid],
  );

  const value = useMemo(() => ({ lang, setLang, t: (s, v) => translate(lang, s, v) }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// İçindeki ortak parçalar (Row, Button, Sheet…) dil ne olursa olsun Türkçe yazar: İngilizce çalışma sayfaları (Seyhun 2026-12-18)
const TR_ONLY = { lang: "tr", setLang: () => {}, t: (s, v) => translate("tr", s, v) };
export function TurkishOnly({ children }) {
  const { setLang } = useContext(Ctx);
  const value = useMemo(() => ({ ...TR_ONLY, setLang }), [setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;

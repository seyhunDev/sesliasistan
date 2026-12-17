"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { applySize } from "@/lib/textSize";
import { doc, onSnapshot, setDoc as setDocument } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/clientApp";
import { clearWarm, readWarmMe, saveWarmMe } from "@/lib/warmStart";
import { kayitSuruyor } from "@/lib/auth";
import { setAthleteAccount } from "@/features/athletes/access";

const Ctx = createContext(null);

// Oturum + profil. Profil users/{uid} belgesinden okunur: role "owner" (ana hesap) | "staff" (çalışan), orgId (işletme).
// Profil belgesi yoksa (konsoldan açılmış ya da eski hesap) kullanıcı kendi işletmesinin sahibidir ve profili bir kez oluşturulur;
// böylece veri yapısı her hesapta aynıdır: users/{uid} = { role: "owner", orgId: uid }. Çalışan profilini yalnızca sunucu yazar.
export function AuthProvider({ children }) {
    const [user, setUser] = useState(undefined); // undefined = henüz bilinmiyor
    const [doc_, setDoc] = useState(null); // users/{uid} içeriği
    const [loading, setLoading] = useState(true);

    // Anında açılış: önceki açılışın profil kopyası varsa (lib/warmStart.js) oturum beklenmeden açılır; ilk çizimden önce
    // (useLayoutEffect) uygulanır, açılış ekranı hiç görünmez. Firebase oturumu birkaç yüz ms sonra gelip aynı kişiyse yerine geçer.
    useLayoutEffect(() => {
        const w = readWarmMe();
        if (!w || auth.currentUser) return;
        // Sunucu çizimiyle aynı başlamak için (hidrasyon) ilk durum burada, boyamadan önce değişir
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setUser({ uid: w.uid, email: w.email, displayName: w.name, warm: true });
        setDoc(w.doc);
        setLoading(false);
    }, []);

    useEffect(() => {
        let unsubDoc = () => {};
        const unsub = onAuthStateChanged(auth, (firebaseUser) => {
            unsubDoc();
            setUser(firebaseUser ?? null);
            if (!firebaseUser) {
                clearWarm();
                setDoc(null);
                setLoading(false);
                return;
            }
            // Kopyadaki kişi: ekran kopyayla açık kalır, profil arkada tazelenir
            const same = firebaseUser.uid === readWarmMe()?.uid;
            let t = 0;
            if (!same) {
                setDoc(null);
                setLoading(true);
                // Bağlantı yavaşsa bekletme: 3 sn içinde profil gelmezse varsayılanla aç
                t = setTimeout(() => setLoading(false), 3000);
            }
            unsubDoc = onSnapshot(
                doc(db, "users", firebaseUser.uid),
                (snap) => {
                    clearTimeout(t);
                    if (same && !snap.exists() && snap.metadata.fromCache) return; // önbellek boş: kopyadaki profil kalır
                    setDoc(snap.exists() ? snap.data() : {});
                    setLoading(false);
                    if (snap.exists()) saveWarmMe(firebaseUser, snap.data());
                    // Sunucudan gelen kesin "yok" bilgisinde (önbellekten değil) ana hesap profilini oluştur
                    if (!snap.exists() && !snap.metadata.fromCache && !kayitSuruyor()) {
                        setDocument(doc(db, "users", firebaseUser.uid), {
                            name: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "",
                            email: firebaseUser.email || "",
                            role: "owner",
                            orgId: firebaseUser.uid,
                            createdAt: new Date().toISOString(),
                        }).catch((e) => console.warn("[auth] profil oluşturulamadı:", e?.code));
                    }
                },
                () => {
                    clearTimeout(t);
                    if (!same) setDoc({});
                    setLoading(false);
                },
            );
        });
        return () => {
            unsubDoc();
            unsub();
        };
    }, []);

    const profile = user
        ? {
            uid: user.uid,
            name: doc_?.name || user.displayName || user.email?.split("@")[0] || "Kullanıcı",
            email: user.email,
            role: doc_?.role === "staff" || doc_?.role === "courier" ? doc_.role : "owner", // courier: Velora Food kurye hesabı (Velora'da yalnız "Velora Food'dan gir" ekranı)
            orgId: doc_?.orgId || user.uid,
            courierOf: doc_?.role === "courier" ? doc_?.courierOf || "" : "", // kuryenin çalıştığı işletme (sunucu yazar)
            kind: doc_?.role === "staff" ? doc_?.kind || "staff" : "owner", // kişi türü (lib/kinds): staff | family | athlete | student | parent | other
            clubId: typeof doc_?.clubId === "string" ? doc_.clubId : "", // resmi kulüp listesinden kulübü (clubs/{id}; lib/club.js), boş: kulüpsüz
            kulupHesap: doc_?.role !== "staff" && typeof doc_?.kulupHesap === "string" ? doc_.kulupHesap : "", // kulüp hesabı: kulübün kimliği (yalnız sunucu yazar; lib/server/kulupHesap.js)
            clubAsked: !!doc_?.clubAsked, // "Kulübün?" bir kez soruldu (ClubGate)
            paket: doc_?.paket && typeof doc_.paket === "object" ? doc_.paket : null, // sporcu paketi (lib/paket.js; yalnız sunucu yazar)
            dogrula: doc_?.dogrula === true, // kayıtla açılan hesap: e-posta doğrulanana kadar DogrulaGate (2026-11-27)
            paketIstek: doc_?.paketIstek && typeof doc_.paketIstek === "object" ? doc_.paketIstek : null, // paket isteği / havale bildirimi
            photo: doc_?.photo || "", // profil fotoğrafı adresi (Storage; /api/photo yazar)
            photoPath: doc_?.photoPath || "",
            icsToken: doc_?.icsToken || "", // takvim aboneliği gizli bağlantısı (Ayarlar › iPhone takvimi; sunucu yazar)
            bilgiKim: doc_?.bilgiKim && typeof doc_.bilgiKim === "object" ? doc_.bilgiKim : null, // tekne ekranı: yelken no + isim (Ayarlar › Tekne ekranı; bilgiStore useTekneKim)
            weatherPlace: doc_?.weatherPlace || null, // hava durumu konumu (Ayarlar; cihazlar arası)
            homeTools: Array.isArray(doc_?.homeTools) ? doc_.homeTools : null, // ana sayfada seçili ekstralar (null: seçim yapılmadı)
            athleteIndex: doc_?.athleteIndex || null, // sporcu "ses adları" dizini (yoklamada yapay zekaya gider)
            aiPower: doc_?.aiPower === "strong" ? "strong" : "standard", // ayarlar: güçlü sürüm
            summaryAt: doc_?.summaryAt || "", // ayarlar: sabah özeti saati ("HH:MM", boş = kapalı)
            summaryTomorrow: !!doc_?.summaryTomorrow, // sabah özetine yarını da ekle
            eveningAt: doc_?.eveningAt || "", // ayarlar: akşam (ertesi gün) özeti saati
            birthdayAt: doc_?.birthdayAt || "", // ayarlar: doğum günü bildirimi saati ("HH:MM", boş = kapalı)
            windAt: doc_?.windAt || "", // ayarlar: rüzgâr uyarısı saati
            windKn: Number(doc_?.windKn) || 0, // ayarlar: rüzgâr uyarısı eşiği (knot; 0 = varsayılan, notifyExtra.js)
            fit: doc_?.fit && typeof doc_.fit === "object" ? doc_.fit : null, // fitness profili (hedef, seviye, yer, ekipman, boy, kilo; Fitness sayfası)
            fitUzman: doc_?.fitUzman && typeof doc_.fitUzman === "object" ? doc_.fitUzman : null, // uzman antrenörü { id, ad, istek, bas, bit } (Admin atayınca sunucu yazar)
            fitW: Array.isArray(doc_?.fitW) ? doc_.fitW : [], // kilo kayıtları [{ d, kg }] (Fitness › Beslenme; lib/fitness/food)
            weeklyAt: doc_?.weeklyAt || "", // ayarlar: pazartesi haftalık özet saati
            duesAt: typeof doc_?.duesAt === "string" ? doc_.duesAt : null, // aidat: ödemeyenler bildirimi saati ("" kapalı, null henüz yazılmadı; duesRemind.js)
            attAt: typeof doc_?.attAt === "string" ? doc_.attAt : null, // yoklama hatırlatması ("on" açık, "" kapalı, null henüz yazılmadı; lib/attRemind.js)
            attLast: doc_?.attLast || "", // bugünün yoklaması alındı mı (YYYY-MM-DD; athletes/mirror.js, /api/notify attTaken)
            attShown: doc_?.attShown || "", // "Yoklama alınmadı" uyarısı bu gün gösterildi (YYYY-MM-DD; athletes/AttNote.jsx)
            mailMute: doc_?.mailMute === true, // banka hesap özeti bildirimi kapalı (Ayarlar › Günlük özetler)
            homeLinks: Array.isArray(doc_?.homeLinks) ? doc_.homeLinks : null, // ana sayfa kısayolları (Tümü › Kısayolları düzenle; homeTiles.js shortcutsOf)
            inbox: Array.isArray(doc_?.inbox) ? doc_.inbox : [], // bildirim kutusu (sunucu yazar, lib/inbox; ana sayfa zili ve Senin için)
            inboxSeen: doc_?.inboxSeen || "", // bildirim kutusunun okunduğu an (ISO; ana sayfa yazar)
            summaryHidden: doc_?.summaryHidden || "", // ana ekranda kapatılan özet ("YYYY-MM-DD:morning|evening")
            mailFrom: Array.isArray(doc_?.mailFrom) ? doc_.mailFrom : [], // mail: izlenen gönderenler [{ name, from }]
            mailSeen: doc_?.mailSeen || "", // mail: Gmail betiğinin son kontrolü (ISO; betik yazar)
            mailOutbox: doc_?.mailOutbox === true ? 1 : Number(doc_?.mailOutbox) || 0, // mail: betik sürümü (1: kendine mail, 2: başka adreslere de)
            mailTo: Array.isArray(doc_?.mailTo) ? doc_.mailTo : [], // mail: kayıtlı alıcı adresleri
            payee: doc_?.payee && typeof doc_.payee === "object" ? doc_.payee : null, // Hesaplar: kişisel hesap ayarı { name, account } (payee.js)
            payeeNames: Array.isArray(doc_?.payeeNames) ? doc_.payeeNames : [], // Hesaplar › Kişiler: eklenen adlar
            ledgerCard: !!doc_?.ledgerCard, // ayarlar: Hesaplar'da Banka defteri kartı
            coach: doc_?.coach && typeof doc_.coach === "object" ? doc_.coach : null, // yarış evrakı: antrenör ve destek botu bilgisi
            races: doc_?.races === "on" || doc_?.races === "off" ? doc_.races : "", // ayarlar: ana sayfada Yarışlar düğmesi (raceHome.js)
            raceLive: doc_?.raceLive === "off" ? "off" : "", // ayarlar: süren yarışın ana sayfa Multimedya kısayolu (RaceLive; "off" gizli)
            lang: doc_?.lang === "tr" || doc_?.lang === "en" ? doc_.lang : "", // uygulama dili (lib/i18n; "" = seçilmedi, bölgeye göre)
            textSize: doc_?.textSize === "l" || doc_?.textSize === "xl" ? doc_.textSize : "", // ayarlar: yazı ve simge boyutu
            introV: Number(doc_?.introV) || (doc_?.onboarded ? 1 : 0), // görülen en son tanıtım sürümü (yeni slaytlar bundan büyük)
            sport: typeof doc_?.sport === "string" ? doc_.sport : "", // spor (src/sports; "" = henüz seçmedi, SportGate bir kez sorar)
            onboarded: doc_ ? !!doc_.onboarded : null, // ilk açılış izin slaytları görüldü mü (null: henüz bilinmiyor)
            tourDone: !!doc_?.tourDone, // "Şimdi sen dene" (asistan düğmesini gösteren yönlendirme) görüldü/denendi mi
        }
        : null;

    // Yazı boyutu başka cihazda değiştiyse burada da uygulansın (profilde yoksa cihazdaki seçim kalır)
    const savedSize = doc_ && "textSize" in doc_ ? String(doc_.textSize) : null;
    useEffect(() => {
        if (savedSize !== null) applySize(savedSize);
    }, [savedSize]);

    // Güçlü sürüm seçimi cihazda da tutulur: her yapay zeka isteğine başlık olarak eklenir (authFetch)
    useEffect(() => {
        try {
            localStorage.setItem("sa-ai-power", doc_?.aiPower === "strong" ? "strong" : "");
        } catch {}
    }, [doc_?.aiPower]);

    // Sporcu işleri: profil belgesi okunmuş ana hesap kendi sporcularını yönetir (features/athletes/access.js)
    setAthleteAccount(doc_ && profile?.role === "owner" ? profile.email : "");

    const value = {
        user,
        profile,
        role: profile?.role ?? null,
        isOwner: profile?.role === "owner",
        loading,
        error: null,
    };

    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
    const v = useContext(Ctx);
    if (!v) throw new Error("useAuth, AuthProvider içinde kullanılmalı");
    return v;
}

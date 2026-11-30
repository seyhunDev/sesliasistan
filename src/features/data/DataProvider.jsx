"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, where } from "firebase/firestore";
import { afterSent, setDoc, updateDoc, writeBatch } from "@/lib/firebase/write";
import { Splash } from "@/components/ui/Splash";
import { checkWrites } from "@/features/pwa/netWatch";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { useAuth } from "@/features/auth/AuthProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { calcTotals, mismatch, newPay, noText, totalOf } from "@/lib/receipts";
import { cashOutFor, dropCashFor, linkCashTo, setCashFor } from "@/features/dues/duesData";
import { dropReceiptPhoto, forgetPending, pendingPhoto, uploadReceiptPhoto } from "@/features/receipts/receiptPhoto";
import { isNewFor, lockedFor, peopleFor, pushWhy } from "@/lib/people";
import { loadQuota } from "@/lib/quota";
import { inboxBadge } from "@/lib/inbox";
import { showInbox } from "@/lib/notifyRules";
import { iosBadgeKind, setIosBadge } from "@/lib/nativeIos";
import { seriesDates } from "@/lib/repeat";
import { canSeeAthletes } from "@/features/athletes/access";
import { readWarmData, saveWarmData, slim } from "@/lib/warmStart";
import { pulseSync } from "@/lib/syncLine";
import { trainingShares } from "@/lib/sporcuPaylas";
import { isAthleteSide, kindOf } from "@/lib/kinds";
import { isTraining } from "@/lib/trainingLog";
import { todayStr } from "@/lib/utils/format";
import { seesPlan } from "@/lib/kimler";
import { setOwnHolidays } from "@/lib/tatiller";

// Bu alanlardan biri değişince kayıttaki kişilere "değişti" bildirimi gider
const CHANGE_KEYS = ["title", "date", "endDate", "time", "allDay", "place", "due", "body", "status"];

// Veri: orgs/{işletme}/plans | tasks | notes | receipts (+ receiptImages, members). İşletme = ana hesabın uid'si.
// Her kayıtta createdByUid (ekleyen), assignees (sorumlu çalışanlar; boş = genel) ve people (görebilenler: ekleyen + sorumlular) bulunur.
// Ana hesap işletmenin tamamını, çalışan yalnızca people listesinde kendisi olan kayıtları okur (Firestore kuralları da bunu uygular).
const KEYS = { plan: "plans", task: "tasks", note: "notes", receipt: "receipts", birthday: "birthdays", lesson: "lessons" };
const COLS = Object.values(KEYS);
const EMPTY = { plans: [], tasks: [], notes: [], receipts: [], birthdays: [], lessons: [] };
const NAMES = { plan: "Plan", task: "Görev", note: "Not", receipt: "Fiş", birthday: "Doğum günü", lesson: "Ders" };
// Kişiye özel kayıtlar: çalışan da kendi eklediğini onaysız siler (Firestore kuralları da izin verir)
const PERSONAL = ["birthday", "lesson"];
const UNDO_MS = 5000; // silme bu süre boyunca geri alınabilir
const SYNC_MS = 20e3; // anında açılıştan sonra bu süre içinde gelen farklar üstte ince çizgiyle gösterilir (SyncLine)
const SEEN_MS = 5 * 60e3;
// Okuma tasarrufu (ana hesap): 90 günden eski planlar canlı dinlenmez; günde bir kez sunucudan okunur, arada cihazdaki
// önbellekten gösterilir (yerel değişiklikler de görünür). Uygulama her açılışta tüm planları yeniden saymaz.
const OLD_DAYS = 90;
const ymdLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const oldKey = (orgId) => `sa-old-plans:${orgId}`;
function oldFresh(orgId) {
  try {
    return localStorage.getItem(oldKey(orgId)) === ymdLocal(new Date());
  } catch {
    return false;
  }
}
function oldFetched(orgId) {
  try {
    localStorage.setItem(oldKey(orgId), ymdLocal(new Date()));
  } catch {}
} // çalışanın "son görülme" bilgisi bu aralıkla güncellenir
const Ctx = createContext(null);

const tzName = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Istanbul";
  } catch {
    return "Europe/Istanbul";
  }
};

// Fiş taslağını kaydedilecek biçime çevirir (toplamlar her zaman kalemlerden yeniden hesaplanır)
// Plan süresi (dk): bitiş saati varsa aradaki süre, yoksa 60
const durOf = (a, b) => {
  const m = (t) => (/^\d{2}:\d{2}$/.test(t || "") ? +t.slice(0, 2) * 60 + +t.slice(3) : null);
  return m(a) != null && m(b) != null && m(b) > m(a) ? m(b) - m(a) : 60;
};
function receiptBody(d) {
  const items = (d.items || []).map((i) => ({ n: String(i.n || "").trim() || "Kalem", q: Number(i.q) || 1, u: Math.round(i.u || 0), r: Number(i.r) || 0 }));
  const body = {
    merchant: String(d.merchant || "").trim(),
    taxId: d.taxId || "",
    address: d.address || "",
    docType: d.docType || "fis",
    docNo: d.docNo || "",
    date: d.date,
    time: d.time || "",
    items,
    totals: calcTotals(items),
    declared: d.declared > 0 ? d.declared : null,
    declaredVat: d.declaredVat > 0 ? d.declaredVat : null,
    pay: d.pay || "",
    cat: d.cat || "Diğer",
    note: d.note || "",
    conf: d.conf || null,
    // Kişisel (kendi harcaman, ör. Garanti kart maili) ya da Kulüp; eski fişlerde alan yok = Kulüp
    scope: d.scope === "personal" ? "personal" : "club",
  };
  // Kullanıcı formu görüp kaydetti: yalnızca toplam uyuşmazlığı "kontrol" durumunda bırakır
  body.status = mismatch(body) ? "review" : "ok";
  return body;
}

export function DataProvider({ children }) {
  const toast = useToast();
  const { profile } = useAuth();
  const uid = profile?.uid ?? null;
  const orgId = profile?.orgId ?? null;
  const staff = profile?.role === "staff";
  const side = staff && isAthleteSide(kindOf(profile)); // sporcu tarafı hesap
  // Anında açılış (lib/warmStart.js): önceki açılışın kopyası varsa ekran onunla hemen çizilir, dinleyiciler arkada tazeler
  const [warm0] = useState(() => readWarmData(uid, orgId, staff));
  const warmKey = useRef(warm0 ? `${uid}|${orgId}|${staff}` : ""); // kopyanın ait olduğu oturum
  const full = useRef(false); // her liste en az bir kez geldi (kopyaya yarım veri yazılmaz)
  const [data, setData] = useState(() => (warm0 ? { ...EMPTY, ...warm0 } : EMPTY));
  const [members, setMembers] = useState([]); // ana hesabın çalışanları: [{ uid, name, email }]
  const [ready, setReady] = useState(!!warm0);
  const cur = useRef(data); // geri çağrılarda her zaman güncel veri
  cur.current = data;

  // Ana sayfa özeti için yarış ve açık fatura okumaları açılış ekranı sürerken başlar (açılışı uzatmaz, okuma sayısı aynı)
  const owner = profile?.role === "owner";
  const races = profile?.races;
  const email = profile?.email;
  useEffect(() => {
    if (!orgId) return;
    import("@/features/athletes/raceHome").then((m) => m.prefetchRaces({ email, orgId, races })).catch(() => {});
    if (owner) import("@/features/invoices/openInvoices").then((m) => m.prefetchOpen(orgId)).catch(() => {});
  }, [orgId, owner, races, email]);
  // Yoklama hatırlatması sporcu yetkili ana hesapta kendiliğinden açılır (bir kez; Ayarlar › Günlük özetler'den kapatılır; lib/attRemind.js)
  const attAt = profile?.attAt;
  useEffect(() => {
    if (owner && uid && attAt === null && canSeeAthletes(email)) updateDoc(doc(db, "users", uid), { attAt: "on" }).catch(() => {});
  }, [owner, uid, attAt, email]);

  // Ana hesabın antrenman planları uygulamadaki sporculara açılır (people'a eklenir; lib/sporcuPaylas.js). Yalnız eksik olana yazılır.
  const sharedRef = useRef(new Set());
  useEffect(() => {
    if (!owner || !uid || !orgId) return;
    for (const x of trainingShares(data.plans, members, uid, todayStr())) {
      const key = `${x.id}|${x.people.join()}`;
      if (sharedRef.current.has(key)) continue;
      sharedRef.current.add(key);
      updateDoc(doc(db, "orgs", orgId, "plans", x.id), { people: x.people, ...(x.cat ? { cat: x.cat } : {}) }).catch(() => {});
    }
  }, [owner, uid, orgId, data.plans, members]);

  const memRef = useRef([]);
  useEffect(() => {
    memRef.current = members;
  }, [members]);
  const me = useRef({});
  useEffect(() => {
    me.current = { uid, orgId, staff, name: profile?.name };
  });

  const getOrgId = useCallback(() => {
    const id = me.current.orgId;
    if (!id) throw Object.assign(new Error("Oturum bulunamadı"), { code: "no-auth" });
    return id;
  }, []);
  // Yeni kayıt: ekleyen + sorumlular. Çalışanın eklediği kaydın sorumlusu her zaman kendisidir.
  const owners = (assignees = []) => {
    const list = me.current.staff ? [me.current.uid] : [...new Set(assignees.filter(Boolean))];
    return { createdByUid: me.current.uid, assignees: list, people: peopleFor(me.current.uid, list) };
  };

  // Sorumlulara "sana atandı" bildirimi (sunucu her kişiye bir kez gönderir)
  // Sorumlunun telefonuna gitmediyse ana hesaba hemen söylenir (neden kaydın Sorumlu bölümünde de yazar)
  const notifyAssign = useCallback((kind, id) =>
    afterSent(() => authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id }) }))
      .then((r) => r.json())
      .then((j) => {
        const f = j?.fail?.[0];
        if (!f) return;
        const name = memRef.current.find((m) => m.uid === f.u)?.name?.split(" ")[0] || "Sorumlu";
        toast(`${name}: bildirim gitmedi. ${pushWhy(f)}`);
      })
      .catch(() => {}), [toast]);
  // "Yeniden gönder": telefonuna henüz gitmemiş sorumlulara yeniden dener (sonuç kayda yazılır, ekran canlı güncellenir)
  const resendAssign = useCallback(async (kind, id) => {
    try {
      const res = await authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id, retry: true }) });
      const j = await res.json().catch(() => ({}));
      toast(j.sent ? "Bildirim gönderildi." : "Yine gitmedi; nedeni altta yazıyor.");
    } catch {
      toast("İnternete ulaşılamadı, tekrar dene.");
    }
  }, [toast]);
  // Plana özel hatırlatma gitmediyse "Yeniden gönder": gitmeyenlere şimdi gönderilir
  const resendRemind = useCallback(async (id) => {
    try {
      const res = await authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "plan", id, event: "remind" }) });
      const j = await res.json().catch(() => ({}));
      toast(j.sent ? "Hatırlatma gönderildi." : "Yine gitmedi; nedeni altta yazıyor.");
    } catch {
      toast("İnternete ulaşılamadı, tekrar dene.");
    }
  }, [toast]);
  // Kayda not eklendi / kişi tamamladı: kaydı verene ve ana hesaba bildirim (metni sunucu kayıttan okur)
  const notifyEvent = (kind, id, event) =>
    afterSent(() => authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id, event }) })).catch(() => {});

  // Hata olursa kullanıcıya söyle. Ekrandaki iyimser değişikliği canlı dinleyici zaten geri alır.
  const fail = useCallback(
    (e, what) => {
      console.error(`[DataProvider] ${what}:`, e?.code, e?.message);
      toast(
        e?.code === "permission-denied"
          ? "Bu işlem için yetkin yok. Çıkış yapıp tekrar giriş yapmayı dene."
          : e?.code === "no-auth"
            ? "Oturum bulunamadı, tekrar giriş yap."
            : `${what} başarısız, tekrar dene.`,
      );
    },
    [toast],
  );

  // Canlı dinleme: başka cihazdaki değişiklik de anında görünür
  useEffect(() => {
    if (!uid || !orgId) {
      setData(EMPTY);
      setReady(true);
      return;
    }
    // Kopyayla açıldıysa ekran boşaltılmaz; gelen liste kopyadan farklıysa üstte ince çizgi (SyncLine) görünür
    const key = `${uid}|${orgId}|${staff}`;
    const warm = warmKey.current === key;
    if (!warm) warmKey.current = "";
    full.current = false;
    if (!warm) {
      setReady(false);
      setData(EMPTY);
    }
    const syncUntil = warm ? Date.now() + SYNC_MS : 0;
    const changed = (k, rows, snap) => {
      if (Date.now() < syncUntil && !snap.metadata.hasPendingWrites && slim(rows) !== slim(cur.current[k])) pulseSync();
    };
    const loaded = new Set();
    const done = (k) => {
      loaded.add(k);
      if (loaded.size === COLS.length) (full.current = true), setReady(true);
    };
    const put = (k) => (snap) => {
      const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      changed(k, rows, snap);
      setData((p) => ({ ...p, [k]: rows }));
      done(k);
    };
    const bad = (k) => (err) => {
      console.error(`[DataProvider] ${k} okunamadı:`, err.code, err.message);
      if (err.code === "permission-denied") toast("Verilerine şu an ulaşılamıyor. Çıkış yapıp tekrar giriş yapmayı dene.");
      done(k);
    };
    // Ana hesabın planları üç parça: son 90 gün ve sonrası (canlı), tarihsiz (canlı), daha eskiler (günde bir kez)
    const ownerPlans = () => {
      const col = collection(db, "orgs", orgId, "plans");
      const cutoff = ymdLocal(new Date(Date.now() - OLD_DAYS * 864e5));
      // Kopyayla açıldıysa parçalar kopyadan başlar: önce gelen parça diğerlerini bir an silmesin
      const wp = warm ? cur.current.plans || [] : [];
      const parts = { live: wp.filter((x) => x.date >= cutoff), none: wp.filter((x) => !x.date), old: wp.filter((x) => x.date && x.date < cutoff) };
      const merged = () => [...new Map([...parts.old, ...parts.none, ...parts.live].map((x) => [x.id, x])).values()];
      const show = (snap) => {
        const plans = merged();
        if (snap) changed("plans", plans, snap);
        setData((p) => ({ ...p, plans }));
      };
      const rows = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      const oldQ = query(col, where("date", ">", ""), where("date", "<", cutoff));
      // Sunucudan tazele (günde bir kez ya da önbellek boşsa); sonuç önbelleğe yazılır, aşağıdaki dinleyici gösterir
      // (Cihaz önbelleği kapalıysa, ör. gizli pencere, boş önbellek sunucudan gelen listeyi silmez.)
      let fetched = false;
      let alive = true;
      const refresh = () => {
        fetched = true;
        getDocs(oldQ)
          .then((snap) => {
            oldFetched(orgId);
            if (alive) (parts.old = rows(snap)), show();
          })
          .catch((e) => console.error("[DataProvider] eski planlar okunamadı:", e.code, e.message));
      };
      if (!oldFresh(orgId)) refresh();
      const c = onSnapshot(
        oldQ,
        { source: "cache" },
        (snap) => {
          if (snap.empty && !fetched) return refresh();
          if (snap.empty && parts.old.length) return;
          parts.old = rows(snap);
          show();
        },
        () => {},
      );
      const a = onSnapshot(query(col, where("date", ">=", cutoff)), (snap) => ((parts.live = rows(snap)), show(snap), done("plans")), bad("plans"));
      const b = onSnapshot(query(col, where("date", "==", "")), (snap) => ((parts.none = rows(snap)), show(snap)), () => {});
      return () => {
        alive = false;
        a();
        b();
        c();
      };
    };
    // Sporcu tarafı hesap (sporcu, öğrenci, veli): kendi planlarına ek olarak alanın antrenman planları (tür "Antrenman") doğrudan,
    // people'da olmasa da (Seyhun 2026-11-25 "eklediğim antrenmanı bütün sporcularım görebilmeli"; firestore.rules). Kural yayınlanmadıysa
    // ikinci dinleyici sessizce boş kalır, people yolu çalışır.
    const sidePlans = () => {
      const col = collection(db, "orgs", orgId, "plans");
      const parts = { mine: [], club: [] };
      const show = (snap) => {
        const plans = [...new Map([...parts.club, ...parts.mine].map((x) => [x.id, x])).values()];
        if (snap) changed("plans", plans, snap);
        setData((p) => ({ ...p, plans }));
      };
      const rows = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      const a = onSnapshot(query(col, where("people", "array-contains", uid)), (snap) => ((parts.mine = rows(snap)), show(snap), done("plans")), bad("plans"));
      const b = onSnapshot(query(col, where("cat", "==", "Antrenman")), (snap) => ((parts.club = rows(snap).filter((p) => !p.fit && seesPlan(p, uid))), show(snap)), () => {});
      return () => {
        a();
        b();
      };
    };
    const unsubs = COLS.map((k) =>
      !staff && k === "plans"
        ? ownerPlans()
        : staff && side && k === "plans"
          ? sidePlans()
          : onSnapshot(
        staff
          ? query(collection(db, "orgs", orgId, k), where("people", "array-contains", uid))
          : k === "birthdays" || k === "lessons" // doğum günleri ve ders programı kişiye özel: ana hesap da yalnızca kendi eklediklerini görür
            ? query(collection(db, "orgs", orgId, k), where("createdByUid", "==", uid))
            : collection(db, "orgs", orgId, k),
        put(k),
        bad(k),
      ),
    );
    const t = setTimeout(() => setReady(true), 3000); // bağlantı yavaşsa ekranı bekletme
    return () => {
      clearTimeout(t);
      unsubs.forEach((u) => u());
    };
  }, [uid, orgId, staff, side, toast]);

  // Ana hesap: çalışan listesi (isimleri göstermek ve atama için)
  useEffect(() => {
    if (!uid || staff) return;
    return onSnapshot(
      collection(db, "orgs", uid, "members"),
      (snap) => setMembers(snap.docs.map((d) => ({ ...d.data(), uid: d.id }))),
      () => setMembers([]),
    );
  }, [uid, staff]);

  // Çalışan: "son görülme" (ana hesap çalışan listesinde görür). Uygulama açıkken birkaç dakikada bir güncellenir.
  useEffect(() => {
    if (!uid || !orgId || !staff) return;
    let last = 0;
    const ping = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false || Date.now() - last < SEEN_MS - 5e3) return;
      last = Date.now();
      updateDoc(doc(db, "orgs", orgId, "members", uid), { lastSeen: serverTimestamp() }).catch(() => {});
    };
    ping();
    const t = setInterval(ping, SEEN_MS);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [uid, orgId, staff]);

  // ---- Plan / görev / not ----
  // Taslak kartları gerçek kayıtlara çevirir. Sonucu hemen döndürür, yazma arka planda biter.
  // Kaydet: yazmanın sunucuya ulaşması kısa süre beklenir. Sonuç: { plans, tasks, notes } ve
  //   error: yazılamadı (sayılar 0) · queued: internet yok, kayıt cihazda sırada (internet gelince gider)
  const saveDrafts = useCallback(
    async (drafts, { source, by }) => {
      let ownerId;
      try {
        ownerId = getOrgId();
      } catch (e) {
        fail(e, "Kaydetme");
        return { plans: 0, tasks: 0, notes: 0 };
      }
      const batch = writeBatch(db);
      const now = new Date().toISOString();
      const newId = (k) => doc(collection(db, "orgs", ownerId, k)).id;
      // Görev ve notlar yalnızca İLK plana bağlanır; her plan kendi kimliğini alır
      const firstPlanIdx = drafts.findIndex((d) => d.type === "plan");
      const planIds = drafts.map((d) => (d.type === "plan" ? newId("plans") : null));
      const pid = firstPlanIdx >= 0 ? planIds[firstPlanIdx] : null;
      const count = { plans: 0, tasks: 0, notes: 0 };
      const toNotify = []; // [tür, kimlik]: sorumlusu olan kayıtlar; kişinin eklediği her kayıt (ana hesaba bildirim)
      const ids = []; // [tür, kimlik]: taslak sırasıyla (asistan kartındaki Düzenle için)

      drafts.forEach((d, i) => {
        const base = { ownerId, cat: d.cat || "Genel", src: source, createdBy: by, createdAt: now, ...owners(d.assignees) };
        if (d.type === "plan") {
          const timed = !!d.time;
          if (base.assignees.length || me.current.staff) toNotify.push(["plan", planIds[i]]);
          const rec = {
            ...base,
            // Adında antrenman geçen Genel plan "Antrenman" türünde kaydedilir: sporcular kuralla doğrudan görür (2026-11-25)
            ...(!side && base.cat === "Genel" && isTraining({ title: d.title }) ? { cat: "Antrenman" } : {}),
            title: d.title.trim(),
            date: d.date,
            endDate: d.endDate && d.endDate !== d.date ? d.endDate : "", // dahil (son gün)
            time: timed ? d.time : "",
            allDay: !timed,
            durationMin: timed ? durOf(d.time, d.endTime) : null,
            ...(timed && d.endTime > d.time ? { endTime: d.endTime } : {}), // bitiş saati (toplu antrenman)
            tz: tzName(),
            timeSource: timed ? "user" : "none",
            place: (d.place || "").trim(),
            status: "planned",
            // Hatırlat: seçildiyse o; sorumlusu olan planda varsayılan 1 saat önce (sorumlulara ve ana hesaba gider)
            ...(d.remind != null ? { remind: d.remind } : base.assignees.length ? { remind: 60 } : {}),
            ...(d.alarm != null ? { alarm: d.alarm } : {}), // iPhone alarmı (lib/planAlarm.js)
            ...(d.log ? { log: d.log } : {}), // antrenman günlüğüyle açılan plan
            ...(d.important ? { important: true } : {}), // Önemli (elle ya da sesle; lib/planImportant.js)
            ...(d.aud ? { aud: d.aud, audUids: d.audUids || [] } : {}), // Kimler: yalnız bir takım/sınıf (lib/kimler.js)
            ...(d.raceId ? { raceId: d.raceId } : {}), // yarıştan eklenen plan: dokununca yarış sayfası (features/athletes/raceLinks.js)
            ...(d.fromMsg ? { fromMsg: String(d.fromMsg).slice(0, 120) } : {}), // mesajdaki dosyadan eklenen plan (lib/chatPlan.js): "sohbet/mesaj"
          };
          // Yeni antrenman: uygulamadaki sporculara da bildirim gider (sunucu seçer; lib/notifyRules trainees). Sporcunun eklediği hariç.
          if (!side && isTraining(rec) && !toNotify.some(([, x]) => x === planIds[i])) toNotify.push(["plan", planIds[i]]);
          ids.push(["plan", planIds[i]]);
          // Haftalık tekrar: her hafta için ayrı plan (seriesId ortak); bildirim yalnız ilki için
          // Toplu antrenman (lib/topluAntrenman.js): verilen günlerin hepsi tek seri (every "bulk"); Geri al seriyi siler
          const bulk = Array.isArray(d.dates) && d.dates.length > 1 && !rec.endDate;
          const dates = bulk ? d.dates : d.repeat === "week" && !rec.endDate ? seriesDates(d.date, d.repeatUntil) : [];
          if (dates.length > 1) {
            const repeat = { every: bulk ? "bulk" : "week", until: dates.at(-1) };
            dates.forEach((date, k) => {
              const id = k ? newId("plans") : planIds[i];
              batch.set(doc(db, "orgs", ownerId, "plans", id), { ...rec, date, seriesId: planIds[i], repeat });
            });
            count[bulk ? "bulk" : "weeks"] = dates.length;
            if (bulk) count.seriesId = planIds[i];
          } else batch.set(doc(db, "orgs", ownerId, "plans", planIds[i]), rec);
          count.plans++;
        } else {
          const planId = d.link && pid ? pid : null;
          if (d.type === "task") {
            const tid = newId("tasks");
            if (base.assignees.length || me.current.staff) toNotify.push(["task", tid]);
            batch.set(doc(db, "orgs", ownerId, "tasks", tid), { ...base, title: d.title.trim(), due: d.date || null, done: false, doneAt: null, planId });
            ids.push(["task", tid]);
            count.tasks++;
          } else {
            const nid = newId("notes");
            if (base.assignees.length || me.current.staff) toNotify.push(["note", nid]);
            batch.set(doc(db, "orgs", ownerId, "notes", nid), {
              ...base,
              title: (d.title || d.body).trim(),
              body: (d.body || d.title).trim(),
              tags: [],
              planId,
            });
            ids.push(["note", nid]);
            count.notes++;
          }
        }
      });

      const done = batch
        .commit()
        .then(() => {
          toNotify.forEach(([k, id]) => notifyAssign(k, id));
          return "ok";
        })
        .catch((e) => {
          fail(e, "Kaydetme");
          return "err";
        });
      // Sunucu onayı en çok 2,5 sn beklenir (önceden 8 sn); gelmezse kayıt cihazda yazılmıştır, arkada gönderilir ve
      // "Ekledim" denir (Seyhun'un seçimi, 2026-10-04). Yazma sonradan reddedilirse fail() uyarı gösterir.
      // queued yalnız internet yokken: "sıraya alındı, internet gelince kaydedilecek"
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      const st = await Promise.race([done, new Promise((r) => setTimeout(() => r("slow"), offline ? 300 : 2500))]);
      if (st === "err") return { plans: 0, tasks: 0, notes: 0, error: true };
      if (st === "slow") checkWrites(); // üstteki şerit: "kaydedildi, bağlantı gelince gönderilecek"
      return { ...count, ids, queued: st === "slow" && offline };
    },
    [getOrgId, fail, notifyAssign, side],
  );

  // Başkasının eklediği kayıt (çalışan için): değiştirilemez, silinemez
  const isLocked = useCallback((kind, id) => {
    const rec = cur.current[KEYS[kind]]?.find((x) => x.id === id);
    return lockedFor(rec, me.current.uid, me.current.staff);
  }, []);
  const lockedMsg = useCallback(() => toast("Bu kaydı yalnızca ekleyen değiştirebilir. Tamamladım diyebilir ya da mesaj yazabilirsin."), [toast]);

  // Atanan kişi: yalnızca kendisi için tamamlandı (doneBy.{uid})
  const setMyDone = useCallback(
    async (kind, id, on) => {
      const k = KEYS[kind];
      const u = me.current.uid;
      const now = new Date().toISOString();
      setData((p) => ({ ...p, [k]: p[k].map((x) => (x.id === id ? { ...x, doneBy: { ...(x.doneBy || {}), [u]: on ? now : undefined } } : x)) }));
      try {
        await updateDoc(doc(db, "orgs", getOrgId(), k, id), { [`doneBy.${u}`]: on ? now : deleteField() });
        if (on) notifyEvent(kind, id, "done");
      } catch (e) {
        fail(e, "Güncelleme");
      }
    },
    [getOrgId, fail],
  );

  const toggleTask = useCallback(
    async (id) => {
      const target = cur.current.tasks.find((t) => t.id === id);
      if (!target) return;
      if (lockedFor(target, me.current.uid, me.current.staff)) return setMyDone("task", id, !target.doneBy?.[me.current.uid]);
      const done = !target.done;
      const doneAt = done ? new Date().toISOString() : null;
      setData((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, done, doneAt } : t)) }));
      try {
        await updateDoc(doc(db, "orgs", getOrgId(), "tasks", id), { done, doneAt });
      } catch (e) {
        fail(e, "Görev güncelleme");
      }
    },
    [getOrgId, fail, setMyDone],
  );

  const updateRecord = useCallback(
    async (kind, id, patch, by) => {
      // Sporcu, ana hesabın kendisine hazırladığı fitness antrenmanına yalnız sonucunu (fit.res) yazar (kural: fitResOnly)
      const own = kind === "plan" && cur.current.plans?.find((x) => x.id === id)?.fit?.for === me.current.uid && Object.keys(patch).every((x) => x === "fit");
      if (!own && isLocked(kind, id)) return lockedMsg();
      const k = KEYS[kind];
      const { assignees, ...rest } = patch;
      const full = { ...rest, updatedAt: new Date().toISOString(), updatedBy: by };
      // Ana hesap sorumluları değiştirdiyse görebilecekler yeniden hesaplanır (ekleyen hep kalır)
      if (Array.isArray(assignees) && !me.current.staff) {
        const rec = cur.current[k].find((x) => x.id === id);
        full.assignees = [...new Set(assignees.filter(Boolean))];
        full.people = peopleFor(rec?.createdByUid || me.current.orgId, full.assignees);
      }
      setData((p) => ({ ...p, [k]: p[k].map((x) => (x.id === id ? { ...x, ...full } : x)) }));
      try {
        await updateDoc(doc(db, "orgs", getOrgId(), k, id), own ? { "fit.res": patch.fit?.res || {}, updatedAt: full.updatedAt, updatedBy: by } : full);
        if (full.assignees?.length && ["plan", "task", "note"].includes(kind)) notifyAssign(kind, id); // yeni eklenen sorumlulara
        // Zaman, yer, başlık ya da metin değiştiyse kayıttaki diğer kişilere "değişti" bildirimi (sunucu kayıttan okur)
        if (["plan", "task", "note"].includes(kind) && Object.keys(rest).some((x) => CHANGE_KEYS.includes(x))) notifyEvent(kind, id, "changed");
      } catch (e) {
        fail(e, "Güncelleme");
      }
    },
    [getOrgId, fail, isLocked, lockedMsg, notifyAssign],
  );

  // Çalışan silemez: kendi eklediği kayıt için silme isteği gönderir (deleteReq), ana hesap onaylarsa silinir.
  // Başkasının kaydı için istek de gönderilemez (değiştiremediği kayıt).
  const requestDelete = useCallback(
    async (kind, id, undo = true) => {
      const k = KEYS[kind];
      const rec = cur.current[k]?.find((x) => x.id === id);
      const u = me.current.uid;
      if (!rec || !u) return;
      if (rec.createdByUid && rec.createdByUid !== u) return toast("Bu kaydı yalnızca ekleyen değiştirebilir.");
      if (rec.deleteReq) return toast("Silme isteği zaten ana hesapta bekliyor.");
      try {
        await updateDoc(doc(db, "orgs", getOrgId(), k, id), { deleteReq: { by: u, at: new Date().toISOString() } });
        toast(
          "Silme isteği ana hesaba gönderildi",
          undo
            ? { duration: UNDO_MS, action: { label: "Geri al", onClick: () => updateDoc(doc(db, "orgs", getOrgId(), k, id), { deleteReq: deleteField() }).catch(() => {}) } }
            : undefined,
        );
      } catch (e) {
        fail(e, "Silme isteği");
      }
    },
    [getOrgId, fail, toast],
  );
  // Ana hesap: çalışanın silme isteğini reddeder (kayıt kalır)
  const rejectDelete = useCallback(
    async (kind, id) => {
      try {
        await updateDoc(doc(db, "orgs", getOrgId(), KEYS[kind], id), { deleteReq: deleteField() });
        toast("Silme isteği reddedildi, kayıt duruyor");
      } catch (e) {
        fail(e, "Reddetme");
      }
    },
    [getOrgId, fail, toast],
  );

  // Tekrarlayan planın bu ve sonraki haftaları (yalnız ana hesap). Bağlı görev/notların bağı kopar.
  const deleteSeries = useCallback(
    async (seriesId, from) => {
      if (!seriesId || me.current.staff) return 0;
      const { plans: all, tasks, notes } = cur.current;
      const ids = all.filter((p) => p.seriesId === seriesId && (p.date || "") >= (from || "")).map((p) => p.id);
      if (!ids.length) return 0;
      setData((p) => ({
        ...p,
        plans: p.plans.filter((x) => !ids.includes(x.id)),
        tasks: p.tasks.map((t) => (ids.includes(t.planId) ? { ...t, planId: null } : t)),
        notes: p.notes.map((n) => (ids.includes(n.planId) ? { ...n, planId: null } : n)),
      }));
      try {
        const ownerId = getOrgId();
        const batch = writeBatch(db);
        ids.forEach((id) => batch.delete(doc(db, "orgs", ownerId, "plans", id)));
        tasks.filter((t) => ids.includes(t.planId)).forEach((t) => batch.update(doc(db, "orgs", ownerId, "tasks", t.id), { planId: null }));
        notes.filter((n) => ids.includes(n.planId)).forEach((n) => batch.update(doc(db, "orgs", ownerId, "notes", n.id), { planId: null }));
        await batch.commit();
        return ids.length;
      } catch (e) {
        fail(e, "Silme");
        return 0;
      }
    },
    [getOrgId, fail],
  );

  // Serinin bütün planlarını birden değiştir (toplu antrenmanda saat, ad, yer; yalnız ana hesap). Kaç plan değişti döner.
  const updateSeries = useCallback(
    async (seriesId, patch, from = "") => {
      if (!seriesId || me.current.staff) return 0;
      const ids = cur.current.plans.filter((p) => p.seriesId === seriesId && (p.date || "") >= from).map((p) => p.id);
      if (!ids.length) return 0;
      const full = { ...patch, updatedAt: new Date().toISOString() };
      if ("time" in patch) {
        full.allDay = !patch.time;
        full.timeSource = patch.time ? "user" : "none";
        full.durationMin = patch.time ? durOf(patch.time, patch.endTime) : null;
        full.endTime = patch.time && patch.endTime > patch.time ? patch.endTime : "";
      }
      setData((p) => ({ ...p, plans: p.plans.map((x) => (ids.includes(x.id) ? { ...x, ...full } : x)) }));
      try {
        const ownerId = getOrgId();
        for (let i = 0; i < ids.length; i += 400) {
          const batch = writeBatch(db);
          ids.slice(i, i + 400).forEach((id) => batch.update(doc(db, "orgs", ownerId, "plans", id), full));
          await batch.commit();
        }
        return ids.length;
      } catch (e) {
        fail(e, "Kaydetme");
        return 0;
      }
    },
    [getOrgId, fail],
  );

  const deleteRecord = useCallback(
    async (kind, id) => {
      if (me.current.staff && !PERSONAL.includes(kind)) return requestDelete(kind, id, false); // çalışan: ana hesabın onayına (doğum günü ve ders kişiye özel, kendisi siler)
      const k = KEYS[kind];
      const { tasks, notes } = cur.current; // silmeden önceki bağlı kayıtlar
      setData((p) => {
        const next = { ...p, [k]: p[k].filter((x) => x.id !== id) };
        if (kind === "plan") {
          next.tasks = next.tasks.map((t) => (t.planId === id ? { ...t, planId: null } : t));
          next.notes = next.notes.map((n) => (n.planId === id ? { ...n, planId: null } : n));
        }
        return next;
      });
      try {
        const ownerId = getOrgId();
        // Silme bildirim göndermez (Seyhun'un kuralı)
        const batch = writeBatch(db);
        batch.delete(doc(db, "orgs", ownerId, k, id));
        if (kind === "plan") {
          // Plan silinince bağlı görev ve notlar korunur, yalnızca bağ kopar
          tasks.filter((t) => t.planId === id).forEach((t) => batch.update(doc(db, "orgs", ownerId, "tasks", t.id), { planId: null }));
          notes.filter((n) => n.planId === id).forEach((n) => batch.update(doc(db, "orgs", ownerId, "notes", n.id), { planId: null }));
        }
        if (kind === "receipt") {
          batch.delete(doc(db, "orgs", ownerId, "receiptImages", id));
          forgetPending(id);
          dropReceiptPhoto(cur.current.receipts.find((x) => x.id === id)?.imgPath);
        }
        if (kind === "receipt" && cur.current.receipts.find((x) => x.id === id)?.paidVia === "cash") dropCashFor(ownerId, `rc:${id}`).catch(() => {});
        await batch.commit(); // ya hepsi ya hiçbiri
      } catch (e) {
        fail(e, "Silme");
      }
    },
    [getOrgId, fail, requestDelete],
  );

  // ---- İletildi / görüldü ----
  // Kayıt açıldı: bu kişi için "görüldü" (iletildi yoksa o da yazılır). updatedAt değişmez.
  const markSeen = useCallback(
    (kind, id) => {
      const k = KEYS[kind];
      const rec = cur.current[k]?.find((x) => x.id === id);
      const u = me.current.uid;
      if (!rec || !u) return;
      const now = new Date().toISOString();
      const patch = {};
      // Başkasının eklediği kayıt ilk kez açıldı: görüldü (ve iletildi)
      if (rec.createdByUid && rec.createdByUid !== u && !rec.ack?.[u]?.r) Object.assign(patch, { [`ack.${u}.r`]: now, ...(rec.ack?.[u]?.d ? {} : { [`ack.${u}.d`]: now }) });
      if (!Object.keys(patch).length) return;
      try {
        updateDoc(doc(db, "orgs", getOrgId(), k, id), patch).catch(() => {});
      } catch {}
    },
    [getOrgId],
  );

  // Şu an açık olan konuşma ("plan-abc"): sunucu bu kişi o kaydı görürken yeni mesaj için telefona bildirim göndermez.
  // Ekran açıkken 30 sn'de bir tazelenir; sunucu 75 sn'den eski bilgiyi yok sayar (uygulama kapanınca kendiliğinden düşer).
  const setViewing = useCallback((key) => {
    const u = me.current.uid;
    if (!u) return;
    updateDoc(doc(db, "users", u), { viewing: key ? { key, at: new Date().toISOString() } : deleteField() }).catch(() => {});
  }, []);

  // Anında açılış kopyası: veri değişince kısa aralıkla (ve uygulama arkaya geçerken) telefona yazılır (lib/warmStart.js)
  useEffect(() => {
    if (!uid || !orgId || !ready) return;
    const save = () => full.current && saveWarmData(uid, orgId, staff, cur.current);
    const t = setTimeout(save, 1500);
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [data, uid, orgId, staff, ready]);

  // Uygulama açıkken gelen yeni kayıtlar bu kişiye "iletildi" (bildirim kapalı olsa da)
  useEffect(() => {
    if (!uid || !orgId || !ready) return;
    const now = new Date().toISOString();
    const batch = writeBatch(db);
    let n = 0;
    for (const k of ["plans", "tasks", "notes"]) {
      for (const r of data[k]) {
        if (n >= 50 || !isNewFor(r, uid) || r.ack?.[uid]?.d) continue;
        batch.update(doc(db, "orgs", orgId, k, r.id), { [`ack.${uid}.d`]: now });
        n++;
      }
    }
    if (n) batch.commit().catch(() => {});
  }, [data, uid, orgId, ready]);

  // Kişi (çalışan) hesabında günlük hakları sunucudan al (asistan ve fiş geri sayımı için)
  useEffect(() => {
    if (staff && ready) loadQuota(authFetch);
  }, [staff, ready]);

  // Uygulama simgesindeki sayı (iPhone'da ana ekrandaki uygulama, iOS 16.4+): gönderilen bildirimlerden okunmamışların sayısı.
  // Sunucu her bildirimle aynısını gönderir (lib/inbox); ana sayfadaki "Bildirimler" kartı bu listeyi gösterir, görülünce sıfırlanır.
  const inbox = profile?.inbox;
  const inboxSeen = profile?.inboxSeen;
  // iPhone uygulamasında (Capacitor) navigator.setAppBadge yok: sayıyı uygulama kendisi yazar (VeloraPlugin.badge); bu parça
  // olmadan kurulmuş eski uygulamada sunucu sessiz bildirimle düzeltir (/api/badge, yalnız sayı değişince). Önceden hiçbiri
  // yoktu, APNs'in koyduğu sayı zil görülse de simgede kalıyordu (Seyhun, 2026-10-26).
  const badgeSent = useRef(null);
  useEffect(() => {
    if (!uid || typeof navigator === "undefined") return;
    // Sporcu tarafında zilde görünmeyen satırlar sayılmaz (Inbox.jsx ile aynı süzgeç, lib/notifyRules showInbox)
    const n = inboxBadge(side ? (inbox || []).filter((x) => showInbox(profile, x)) : inbox, inboxSeen);
    const ios = iosBadgeKind();
    if (ios === "plugin") return void setIosBadge(n);
    if (ios === "server") {
      if (badgeSent.current === n) return;
      badgeSent.current = n;
      authFetch("/api/badge", { method: "POST" }).catch(() => (badgeSent.current = null));
      return;
    }
    if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
  }, [uid, inbox, inboxSeen, side, profile]);

  // ---- Geri alınabilir silme ----
  // Kayıt hemen listeden kalkar, "Geri al" düğmeli bildirim çıkar. Süre dolunca gerçekten silinir.
  // Uygulama arka plana geçerse ya da kapanırsa bekleyen silmeler hemen uygulanır (kayıp olmaz).
  const [hidden, setHidden] = useState(() => new Set());
  const pending = useRef(new Map()); // "tür:id" -> { timer, commit }
  const unhide = (key) =>
    setHidden((h) => {
      const n = new Set(h);
      n.delete(key);
      return n;
    });

  const removeWithUndo = useCallback(
    (kind, id) => {
      if (isLocked(kind, id)) return lockedMsg();
      if (me.current.staff && !PERSONAL.includes(kind)) return requestDelete(kind, id); // çalışan: silme isteği (ana hesap onaylar); doğum günü ve ders kişiye özel, kendisi siler
      const key = `${kind}:${id}`;
      if (pending.current.has(key)) return;
      const commit = () => {
        pending.current.delete(key);
        deleteRecord(kind, id);
        unhide(key);
      };
      const timer = setTimeout(commit, UNDO_MS + 500);
      pending.current.set(key, { timer, commit });
      setHidden((h) => new Set(h).add(key));
      navigator.vibrate?.(10);
      toast(`${NAMES[kind] || "Kayıt"} silindi`, {
        duration: UNDO_MS,
        action: {
          label: "Geri al",
          onClick: () => {
            clearTimeout(timer);
            pending.current.delete(key);
            unhide(key);
          },
        },
      });
    },
    [deleteRecord, toast, isLocked, lockedMsg, requestDelete],
  );

  useEffect(() => {
    const map = pending.current;
    const flush = () =>
      map.forEach((p) => {
        clearTimeout(p.timer);
        p.commit();
      });
    const onVis = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // Silinmeyi bekleyenler ekranda görünmez
  // Çalışanın gördüğü görev "tamam" durumu: başkasının verdiği görevde kendi tamamlaması (doneBy)
  const view = useMemo(() => {
    const out = {};
    for (const [kind, k] of Object.entries(KEYS)) out[k] = hidden.size ? data[k].filter((x) => !hidden.has(`${kind}:${x.id}`)) : data[k];
    if (staff) out.tasks = out.tasks.map((t) => (lockedFor(t, uid, true) ? { ...t, done: !!t.doneBy?.[uid], doneAt: t.doneBy?.[uid] || null } : t));
    // Sporcuya hazırlanan fitness antrenmanları ana hesabın takvimine girmez; yalnız Fitness › Sporcular'da
    out.fitOthers = [];
    if (!staff) {
      const others = (p) => !!p.fit?.for && p.fit.for !== uid;
      out.fitOthers = out.plans.filter(others);
      if (out.fitOthers.length) out.plans = out.plans.filter((p) => !others(p));
    }
    // Takvimdeki "Tatil" planları tatil sayılır (lib/tatiller.js); ekran bu listeyle çizilmeden önce
    setOwnHolidays(out.plans);
    return out;
  }, [data, hidden, staff, uid]);

  // ---- Doğum günleri (her yıl tekrarlanır) ----
  // b: { name, month, day, year|null, memberUid|null, note, phone }. id verilirse günceller.
  const saveBirthday = useCallback(
    (b, id) => {
      let ownerId;
      try {
        ownerId = getOrgId();
      } catch (e) {
        fail(e, "Kaydetme");
        return;
      }
      const body = {
        name: String(b.name || "").trim(),
        month: Number(b.month),
        day: Number(b.day),
        year: b.year ? Number(b.year) : null,
        memberUid: b.memberUid || null,
        note: String(b.note || "").trim(),
        phone: String(b.phone || "").replace(/[^\d+ ]/g, "").trim(),
        ...(b.athleteId ? { athleteId: String(b.athleteId) } : {}), // sporcudan eklendiyse (tekrar önerilmesin)
      };
      const now = new Date().toISOString();
      const p = id
        ? updateDoc(doc(db, "orgs", ownerId, "birthdays", id), { ...body, updatedAt: now })
        : writeBatch(db).set(doc(collection(db, "orgs", ownerId, "birthdays")), { ...body, ownerId, createdAt: now, createdBy: { name: me.current.name || "" }, ...owners() }).commit();
      p.catch((e) => fail(e, "Kaydetme"));
    },
    [getOrgId, fail],
  );

  // ---- Ders programı (her hafta tekrarlanır) ----
  // list: [{ title, day (1=Pzt … 7=Paz), start "HH:MM", end "HH:MM", place, teacher }]
  const saveLessons = useCallback(
    (list, { replace = false } = {}) => {
      let ownerId;
      try {
        ownerId = getOrgId();
      } catch (e) {
        fail(e, "Kaydetme");
        return 0;
      }
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      // replace: bu kişinin önceki programı silinir (yeni fotoğraf/metinle baştan kurulunca)
      if (replace) cur.current.lessons.filter((l) => l.createdByUid === me.current.uid).forEach((l) => batch.delete(doc(db, "orgs", ownerId, "lessons", l.id)));
      list.forEach((l) =>
        batch.set(doc(collection(db, "orgs", ownerId, "lessons")), {
          title: String(l.title || "").trim(),
          day: Number(l.day),
          start: l.start || "",
          end: l.end || "",
          place: String(l.place || "").trim(),
          teacher: String(l.teacher || "").trim(),
          ownerId,
          createdAt: now,
          createdBy: { name: me.current.name || "" },
          ...owners(),
        }),
      );
      batch.commit().catch((e) => fail(e, "Kaydetme"));
      return list.length;
    },
    [getOrgId, fail],
  );

  const updateLesson = useCallback(
    (id, patch) => {
      try {
        updateDoc(doc(db, "orgs", getOrgId(), "lessons", id), { ...patch, updatedAt: new Date().toISOString() }).catch((e) => fail(e, "Güncelleme"));
      } catch (e) {
        fail(e, "Güncelleme");
      }
    },
    [getOrgId, fail],
  );

  // Tüm programı sil: bu kişinin bütün dersleri. Hemen ekrandan kalkar, "Geri al" süresi dolunca silinir.
  const clearLessons = useCallback(() => {
    const ids = cur.current.lessons.filter((l) => l.createdByUid === me.current.uid).map((l) => l.id);
    if (!ids.length) return 0;
    const keys = ids.map((id) => `lesson:${id}`);
    const unhideAll = () =>
      setHidden((h) => {
        const n = new Set(h);
        keys.forEach((k) => n.delete(k));
        return n;
      });
    const commit = async () => {
      pending.current.delete("lessons:all");
      setData((p) => ({ ...p, lessons: p.lessons.filter((l) => !ids.includes(l.id)) }));
      unhideAll();
      try {
        const ownerId = getOrgId();
        for (let i = 0; i < ids.length; i += 400) {
          const batch = writeBatch(db);
          ids.slice(i, i + 400).forEach((id) => batch.delete(doc(db, "orgs", ownerId, "lessons", id)));
          await batch.commit();
        }
      } catch (e) {
        fail(e, "Silme");
      }
    };
    const timer = setTimeout(commit, UNDO_MS + 500);
    pending.current.set("lessons:all", { timer, commit });
    setHidden((h) => new Set([...h, ...keys]));
    navigator.vibrate?.(10);
    toast(`Program silindi (${ids.length} ders)`, {
      duration: UNDO_MS,
      action: {
        label: "Geri al",
        onClick: () => {
          clearTimeout(timer);
          pending.current.delete("lessons:all");
          unhideAll();
        },
      },
    });
    return ids.length;
  }, [getOrgId, fail, toast]);

  // ---- Fişler ----
  // Numarasız fişlere numara ister (ana hesap: hepsi; diğerleri: kendi eklediği). { id: n }
  const receiptNos = async (ids) => {
    const r = await authFetch("/api/receipt-no", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids }) });
    if (!r.ok) throw new Error(`receipt-no ${r.status}`);
    const { nos = {} } = await r.json();
    if (Object.keys(nos).length) setData((p) => ({ ...p, receipts: p.receipts.map((x) => (nos[x.id] ? { ...x, no: nos[x.id] } : x)) }));
    return nos;
  };
  // Fotoğraf Firebase Storage'a yüklenir, fişe adresi yazılır (receiptPhoto.js); liste hafif kalır.
  // Yüklenemezse (internet yok, kural yayınlanmamış) eski yol: ayrı Firestore belgesi orgs/{uid}/receiptImages/{id}.
  // oldPath: yükleme olunca silinecek önceki fotoğraf.
  const putPhoto = (ownerId, id, image, who, now, oldPath) =>
    uploadReceiptPhoto(ownerId, who.createdByUid, id, image)
      .then(async (u) => {
        await updateDoc(doc(db, "orgs", ownerId, "receipts", id), u);
        dropReceiptPhoto(oldPath);
      })
      .catch((e) => {
        console.warn("[DataProvider] fotoğraf Storage'a yüklenemedi, Firestore'a yazılıyor:", e?.code || e?.message);
        return setDoc(doc(db, "orgs", ownerId, "receiptImages", id), { data: image, createdAt: now, ...who }).then(() => dropReceiptPhoto(oldPath));
      })
      .catch((e) => fail(e, "Fiş fotoğrafı"));
  // image: dataURL | undefined (değişmedi) | null (kaldır)
  const saveReceipt = useCallback(
    // kasa: Hesaplar › Kasa'dan fiş fotoğrafıyla çıkış. true → nakit ödendi, kasadan çıkış yazılır (src "rc:<id>"); false → ödeme bekliyor
    // link: { incomeId, who } fişsiz nakit çıkışa fiş eklendi: yeni çıkış yazılmaz, o çıkış bu fişe bağlanır
    (d, { by, image, src, kasa, link }) => {
      let ownerId;
      try {
        ownerId = getOrgId();
      } catch (e) {
        fail(e, "Fiş kaydetme");
        return null;
      }
      const ref = doc(collection(db, "orgs", ownerId, "receipts"));
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      const who = owners();
      // Çalışanın eklediği fiş: ödemesi ana hesaptan bekleniyor. Ana hesabın eklediği: kendisi ödedi, "ödendi".
      const pay =
        kasa === true
          ? { payStatus: "paid", paidAt: now, paidBy: { name: me.current.name || "Ana hesap" }, paySeenAt: now, paidVia: "cash" }
          : kasa === false
            ? { payStatus: "pending", paidAt: null, paidBy: null, paySeenAt: null }
            : newPay(me.current.staff, me.current.name, now);
      const body = receiptBody(d);
      batch.set(ref, { ...body, hasImage: !!image, src: src || (image ? "photo" : "manual"), ownerId, createdBy: by, createdAt: now, ...who, ...pay });
      const saved = batch.commit();
      if (image) putPhoto(ownerId, ref.id, image, who, now);
      if (kasa === true && link?.incomeId) linkCashTo(ownerId, link.incomeId, { src: `rc:${ref.id}`, amount: totalOf(body) / 100, who: link.who ? "" : body.merchant }).catch((e) => fail(e, "Kasa çıkışı"));
      else if (kasa === true) cashOutFor(ownerId, { src: `rc:${ref.id}`, book: body.scope, cat: "Fiş", who: body.merchant, amount: totalOf(body) / 100, note: [body.cat, body.note].filter(Boolean).join(" · "), date: body.date }).catch((e) => fail(e, "Kasa çıkışı"));
      saved
        .then(() => kasa === undefined && pay.payStatus === "pending" && afterSent(() => authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ receiptId: ref.id, event: "new" }) })).catch(() => {}))
        .catch((e) => fail(e, "Fiş kaydetme"));
      // Fiş numarası (kulüp genelinde sıralı) sunucudan; internet yoksa sonra verilir (aşağıdaki numarasız fiş taraması)
      const no = saved.then(() => afterSent(() => receiptNos([ref.id]))).then((m) => m[ref.id] || null).catch(() => null);
      return { id: ref.id, no };
    },
    [getOrgId, fail],
  );

  // Eski ya da internetsiz eklenen fişler: bir dakikadan eski numarasızlar oturumda bir kez toplu numaralanır
  const askedNos = useRef(new Set());
  useEffect(() => {
    if (!ready || !uid) return;
    const cut = Date.now() - 60e3;
    const ids = data.receipts
      .filter((r) => !(r.no > 0) && !askedNos.current.has(r.id) && Date.parse(r.createdAt || 0) < cut && (!me.current.staff || r.createdByUid === me.current.uid))
      .map((r) => r.id);
    if (!ids.length) return;
    ids.forEach((id) => askedNos.current.add(id));
    receiptNos(ids.slice(0, 200)).catch(() => {}); // olmazsa sonraki açılışta yeniden denenir
  }, [data.receipts, ready, uid]);

  const updateReceipt = useCallback(
    (id, d, { by, image }) => {
      let ownerId;
      try {
        ownerId = getOrgId();
      } catch (e) {
        fail(e, "Fiş güncelleme");
        return;
      }
      const now = new Date().toISOString();
      const patch = { ...receiptBody(d), updatedAt: now, updatedBy: by };
      const rec = cur.current.receipts.find((x) => x.id === id);
      if (image !== undefined) Object.assign(patch, { hasImage: !!image, imgPath: null, imgUrl: null });
      setData((p) => ({ ...p, receipts: p.receipts.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
      const batch = writeBatch(db);
      batch.update(doc(db, "orgs", ownerId, "receipts", id), patch);
      const imgRef = doc(db, "orgs", ownerId, "receiptImages", id);
      const who = rec?.people ? { people: rec.people, createdByUid: rec.createdByUid, ...(rec.assignees ? { assignees: rec.assignees } : {}) } : owners();
      if (image !== undefined) batch.delete(imgRef); // eski yoldaki fotoğraf da kalkar
      batch.commit().catch((e) => fail(e, "Fiş güncelleme"));
      if (image) putPhoto(ownerId, id, image, who, now, rec?.imgPath); // yazmalar sırayla gider: adres bu güncellemeden sonra yazılır
      else if (image === null) {
        forgetPending(id);
        dropReceiptPhoto(rec?.imgPath);
      }
      // Nakit ödenmiş fiş: kasadaki çıkış da yeni tutar ve deftere göre düzelir
      if (rec?.paidVia === "cash" && (totalOf(rec) !== totalOf(patch) || (rec.scope || "club") !== patch.scope))
        setCashFor(ownerId, `rc:${id}`, { amount: totalOf(patch) / 100, book: patch.scope }).catch(() => {});
    },
    [getOrgId, fail],
  );

  // Ana hesap: çalışanın fişini "ödendi" yapar (ya da geri alır); ödendiyse çalışana bildirim gider
  const markPaid = useCallback(
    // via: "eft" | "cash"; nakit ödenen fiş kasadan çıkış olarak yazılır (src "rc:<id>"), geri alınınca kalkar
    async (id, paid = true, via = "eft") => {
      const r = cur.current.receipts.find((x) => x.id === id);
      const patch = paid
        ? { payStatus: "paid", paidAt: new Date().toISOString(), paidBy: { name: me.current.name || "Ana hesap" }, paySeenAt: null, paidVia: via }
        : { payStatus: "pending", paidAt: null, paidBy: null, paySeenAt: null, paidVia: null };
      setData((p) => ({ ...p, receipts: p.receipts.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
      try {
        const org = getOrgId();
        const wasCash = r?.paidVia === "cash";
        if (wasCash && !(paid && via === "cash")) dropCashFor(org, `rc:${id}`).catch(() => {});
        if (paid && via === "cash" && !wasCash && r) {
          const who = r.createdBy?.name || members.find((m) => m.uid === r.createdByUid)?.name || "";
          cashOutFor(org, { src: `rc:${id}`, book: r.scope, cat: "Fiş", who, amount: totalOf(r) / 100, note: [r.merchant, noText(r.no)].filter(Boolean).join(" · ") }).catch((e) => fail(e, "Kasa çıkışı"));
        }
        await updateDoc(doc(db, "orgs", org, "receipts", id), patch);
        if (paid) afterSent(() => authFetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ receiptId: id }) })).catch(() => {});
      } catch (e) {
        fail(e, "Ödeme güncelleme");
      }
    },
    [getOrgId, fail, members],
  );

  // Fiş Kişisel ↔ Kulüp (fiş ekranı ve asistan). Garanti'den gelen fişte kartın son 4 hanesi hatırlanır:
  // o karttan sonraki harcamalar da bu seçimle gelir (users.cardScope, garanti.js)
  const setReceiptScope = useCallback(
    async (id, scope) => {
      const r = cur.current.receipts.find((x) => x.id === id);
      if (!r) return false;
      const v = scope === "personal" ? "personal" : "club";
      const now = new Date().toISOString();
      setData((p) => ({ ...p, receipts: p.receipts.map((x) => (x.id === id ? { ...x, scope: v, updatedAt: now } : x)) }));
      try {
        await updateDoc(doc(db, "orgs", getOrgId(), "receipts", id), { scope: v, updatedAt: now });
        if (r.card && !me.current.staff && me.current.uid) updateDoc(doc(db, "users", me.current.uid), { [`cardScope.${r.card}`]: v }).catch(() => {});
        return true;
      } catch (e) {
        fail(e, "Fiş güncelleme");
        return false;
      }
    },
    [getOrgId, fail],
  );

  // Kontrol bekleyen fiş "Doğru": uyarı kalkar (status "ok")
  const setReceiptChecked = useCallback(
    async (id) => {
      const now = new Date().toISOString();
      setData((p) => ({ ...p, receipts: p.receipts.map((x) => (x.id === id ? { ...x, status: "ok", updatedAt: now } : x)) }));
      try {
        await updateDoc(doc(db, "orgs", getOrgId(), "receipts", id), { status: "ok", updatedAt: now });
        return true;
      } catch (e) {
        fail(e, "Fiş güncelleme");
        return false;
      }
    },
    [getOrgId, fail],
  );

  // Çalışan: ödendi bildirimini gördü
  const markPaySeen = useCallback(
    async (ids) => {
      if (!ids.length) return;
      const now = new Date().toISOString();
      setData((p) => ({ ...p, receipts: p.receipts.map((x) => (ids.includes(x.id) ? { ...x, paySeenAt: now } : x)) }));
      try {
        const batch = writeBatch(db);
        ids.forEach((id) => batch.update(doc(db, "orgs", getOrgId(), "receipts", id), { paySeenAt: now }));
        await batch.commit();
      } catch (e) {
        fail(e, "Güncelleme");
      }
    },
    [getOrgId, fail],
  );

  // Kişiler: ayrılanlar (silinenler) listelerde ve atamada çıkmaz; adları arşivde görünsün diye nameOf hepsini bilir
  const activeMembers = useMemo(() => members.filter((m) => m.status !== "left"), [members]);

  // Kişi adı: ben → "Sen", çalışan → adı
  const nameOf = useCallback(
    (id) => (!id ? "" : id === me.current.uid ? "Sen" : members.find((m) => m.uid === id)?.name || (id === me.current.orgId ? "Ana hesap" : "")),
    [members],
  );

  // Fiş fotoğrafı (yalnızca detay ve düzenlemede): yükleniyorsa bellekten, Storage'daysa adresi, eskiyse Firestore belgesinden
  const loadReceiptImage = useCallback(async (id) => {
    const wait = pendingPhoto(id);
    if (wait) return wait;
    const url = cur.current.receipts.find((x) => x.id === id)?.imgUrl;
    if (url) return url;
    try {
      const snap = await getDoc(doc(db, "orgs", getOrgId(), "receiptImages", id));
      return snap.exists() ? snap.data().data : null;
    } catch (e) {
      console.error("[DataProvider] fotoğraf okunamadı:", e?.code, e?.message);
      return null;
    }
  }, [getOrgId]);

  return (
    <Ctx.Provider
      value={{
        ...view, loading: !ready, members: staff ? [] : activeMembers, allMembers: staff ? [] : members, nameOf, isStaff: staff, myUid: uid,
        saveDrafts, toggleTask, updateRecord, deleteRecord, deleteSeries, updateSeries, removeWithUndo, requestDelete, rejectDelete, saveReceipt, updateReceipt, markPaid, setReceiptScope, setReceiptChecked, markPaySeen, loadReceiptImage,
        saveBirthday, saveLessons, updateLesson, clearLessons, markSeen, setViewing, setMyDone, isLocked, resendAssign, resendRemind,
      }}
    >
      {/* Veriler gelene kadar açılış ekranı sürer (boş beyaz ekran görünmez) */}
      {ready ? children : <Splash />}
    </Ctx.Provider>
  );
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useData, DataProvider içinde kullanılmalı");
  return v;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { cancelSes, closeKanal, finishSes, logEv, openKanal, sendMsg, sendSes, sendSesPart, setCeza, useBilgi, useTekneler } from "@/features/bilgi/bilgiStore";
import { usePtt } from "@/features/bilgi/usePtt";
import { PEN, membersOf } from "@/lib/bilgi";
import { bilgiOrg } from "@/lib/kinds";
import { sailOf } from "@/lib/roundSay";
import { plainTr } from "@/lib/club";

// Yarış Yönet › denizdeki sporcular (Seyhun 2026-12-07 örnek QVia27LPjHMCPg8NPLa8vk "Yap"): Antrenmanı yönet ile aynı canlı katman
// (bilgi kanalı, bilgiTekne konumları, ses, mesaj, ceza uyarısı). Sporcu yelken numarasıyla eşlenir. Konuş sayfadan çıkmaz.
const pad = (n) => String(n).padStart(2, "0");
// Ad sözcükleri (büyük/küçük harf, Türkçe harf ve sıra fark etmez)
const words = (n) => [...new Set(plainTr(n || "").split(" ").filter((w) => w.length > 1))];
// İki ad aynı kişi mi: sözcükler aynı ya da en az iki sözcüklü olan kısa ad uzunun içinde (listede ikinci ad yazılı olabilir)
const sameName = (a, b) => {
  const [x, y] = a.length <= b.length ? [a, b] : [b, a];
  return x.length > 0 && (x.length >= 2 || y.length === 1) && x.every((w) => y.includes(w));
};
// rows: yarış listesindeki satırlar ({ sail, name }); sporcu kanalda yelken numarasıyla, o tutmazsa adıyla bulunur
// (Seyhun 2026-12-10 "Zübeyde giriyor ama yönetim onu göremiyor"; kural: yarışta eşleme ad ile)
export function useSaha({ raceName = "", sails = [], grpName = "", rows = [] }) {
  const { profile } = useAuth();
  const toast = useToast();
  const org = bilgiOrg(profile);
  const b = useBilgi(org);
  const boats = useTekneler(org);
  const [now, setNow] = useState(0);
  const [tname, setTname] = useState("");
  useEffect(() => {
    const f = () => setNow(Date.now());
    const a = setTimeout(f, 0);
    const i = setInterval(f, 1000);
    return () => (clearTimeout(a), clearInterval(i));
  }, []);
  const kanal = b?.kanal;
  const ch = kanal?.open ? kanal.id : "";
  const ctx = { label: b?.label || "", state: b?.state || "", course: b?.course || "", ch, by: profile?.name || "" };
  const members = useMemo(() => (now ? membersOf(boats, ch, now) : []), [boats, ch, now]);
  // yelken no → kanaldaki cihaz
  const bySail = useMemo(() => new Map(members.filter((m) => sailOf(m.sail)).map((m) => [sailOf(m.sail), m])), [members]);
  const ceza = b?.ceza || {};
  const nameBySail = useMemo(() => new Map(rows.filter((r) => r?.name).map((r) => [sailOf(r.sail), words(r.name)])), [rows]);
  const byName = useMemo(() => members.map((m) => [words(m.name), m]).filter(([w]) => w.length), [members]);
  const devOf = (sail) => {
    const s = sailOf(sail);
    const nw = nameBySail.get(s);
    // Önce ad (hesaptaki yelken numarası listedekinden farklı olabilir), sonra numara
    const hit = nw ? byName.find(([w]) => sameName(w, nw)) : null;
    return hit ? hit[1] : bySail.get(s) || null;
  };
  const sbOf = (sail) => ceza[devOf(sail)?.id]?.k === "sb";
  const grpDevs = sails.map(devOf).filter(Boolean);
  // Haritadaki tekneler: yalnız bu grubun sporcuları; ceza rozeti
  const boatsOf = (list) =>
    list
      .map(devOf)
      .filter(Boolean)
      .map((m) => {
        const c = ceza[m.id];
        return { ...m, ...(c && PEN[c.k] ? { pen: PEN[c.k].short, penK: c.k } : {}) };
      });
  const ptt = usePtt({
    send: (blob, dur, to) => sendSes(org, blob, dur, ctx, to),
    max: 60,
    live: {
      part: (blob, seq, end, id, to, dur) => sendSesPart(org, { id, seq, end, blob, dur, to }),
      finish: (id, dur, to) => finishSes(org, ctx, id, dur, to),
      cancel: (id) => cancelSes(org, id),
    },
  });
  const openIt = () =>
    openKanal(org, raceName || "Yarış", kanal).then(
      () => toast("Kanal açıldı. Sporcular katılınca burada görünür."),
      () => toast("Açılamadı"),
    );
  const closeIt = () => closeKanal(org, kanal?.id || "").then(() => toast("Kanal kapandı"), () => toast("Kapatılamadı"));
  // Kimse yoksa ne olduğunu söyle; kanal kapalıysa tek dokunuşla açılır
  const none = (who) =>
    ch ? toast(`${who} kanalda değil.`) : toast("Kanal kapalı.", { action: { label: "Kanalı aç", onClick: openIt }, duration: 6000 });
  // Hedef: sporcu (row) ya da grubun hepsi
  const target = (row) => {
    if (row) {
      const m = devOf(row.sail);
      return m ? { key: m.id, to: { dev: m.id, name: row.sail } } : null;
    }
    if (!grpDevs.length) return null;
    return { key: "all", to: { dev: grpDevs.map((m) => m.id).join(","), name: grpName ? `${grpName} grubu` : "Hepsi" } };
  };
  const talk = (e, row = null) => {
    if (ptt.rec || ptt.arm) return ptt.flip(e, ptt.rec?.key || ptt.arm?.key, null);
    const t = target(row);
    if (!t) return none(row ? row.sail : "Grubun sporcuları");
    setTname(t.to.name);
    ptt.flip(e, t.key, t.to);
  };
  const msg = async (text, row = null) => {
    const t = target(row);
    if (!t) return none(row ? row.sail : "Grubun sporcuları"), false;
    const r = await sendMsg(org, text, ctx, t.to).catch(() => ({ ok: false }));
    toast(r.ok ? "Mesaj gitti" : "Gönderilemedi");
    return !!r.ok;
  };
  // Sarı bayrak (bilgi cezası sb: sporcu ekranında "Sarı bayrak · 2 ceza dönüşü"); açıksa kaldırır
  const sb = async (row) => {
    const m = devOf(row.sail);
    if (!m) return none(row.sail);
    const on = sbOf(row.sail);
    try {
      await setCeza(org, m.id, on ? null : "sb");
      logEv(org, on ? { kind: "ceza-off", k: "sb", to: row.sail, dev: m.id } : { kind: "ceza", k: "sb", to: row.sail, dev: m.id }, ctx);
      toast(on ? "Sarı bayrak kaldırıldı" : `${row.sail} · Sarı bayrak gönderildi`);
    } catch {
      toast("Gönderilemedi");
    }
  };
  // Sarı bayrağı ekrana yeniden gönder ya da kaldır (aç/kapa değil; Seyhun 2026-12-08 "tekrar verince geri çekiliyor")
  const sbSet = async (row, on) => {
    const m = devOf(row.sail);
    if (!m) return;
    try {
      await setCeza(org, m.id, on ? "sb" : null);
      logEv(org, on ? { kind: "ceza", k: "sb", to: row.sail, dev: m.id } : { kind: "ceza-off", k: "sb", to: row.sail, dev: m.id }, ctx);
    } catch {
      toast("Ekrana gönderilemedi");
    }
  };
  const recSec = ptt.rec ? Math.max(0, Math.floor((now - ptt.rec.t0) / 1000)) : 0;
  const recTime = `${Math.floor(recSec / 60)}:${pad(recSec % 60)}`;
  return { openIt, closeIt, kanalName: kanal?.name || "", inCh: members.length, tname, org, ch, ptt, talk, msg, sb, sbSet, sbOf, devOf, boatsOf, recTime, live: grpDevs.length };
}

import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { adminDb, adminReady } from "@/lib/server/admin";
import { isAthleteSide } from "@/lib/kinds";

export const runtime = "nodejs";

// Sporcunun (veli için bağlı sporcuların) yoklaması, doğrudan sporcu kartından (Seyhun 2026-12-20 "sporcu kendi yoklamasını göremiyor").
// Eskiden sporcu yalnız kopyayı (orgs/{org}/athleteAtt/{uid}) okuyordu; kopya yalnız ana hesabın telefonundan yazılıyordu
// (Sporcular açılınca, yoklama alınınca) ve yalnız sporcu kartına bağlı hesaplar için. Kopya hiç yazılmadıysa sporcu boş görüyordu.
// Şimdi sunucu kişinin bağlı olduğu sporcu kartını bulur (bağ yoksa aynı adlı, başkasına bağlı olmayan tek kartı bağlar),
// yoklamayı karttan okur ve kopyayı tazeler (Yarışlarım, tekne ekranı da kopyayı kullanır). Sağlık, T.C., veli bilgisi dönmez.
// GET → { recs: [{ id, name, att: { "YYYY-MM-DD": durum } }] }
const low = (s) => String(s || "").trim().toLocaleLowerCase("tr-TR");

// Sporcu kartının yoklaması: attendance_YYYY = { "AA-GG": durum } → { "YYYY-AA-GG": durum }
function flat(card) {
  const out = {};
  for (const [k, days] of Object.entries(card || {})) {
    const y = /^attendance_(\d{4})$/.exec(k)?.[1];
    if (y && days && typeof days === "object") for (const [md, v] of Object.entries(days)) if (["present", "absent", "excused"].includes(v)) out[`${y}-${md}`] = v;
  }
  return out;
}
const same = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b || {}).sort());

export async function GET(request) {
  const au = await requireUser(request, { free: true }); // yapay zeka değil, kullanım sınırına sayılmaz
  if (!au.ok) return unauthorized(au);
  if (!adminReady()) return NextResponse.json({ error: "Sunucu hazır değil." }, { status: 503 });
  const db = adminDb();
  const u = (await db.collection("users").doc(au.uid).get()).data() || {};
  if (u.role !== "staff" || !u.orgId || !isAthleteSide(u.kind)) return NextResponse.json({ recs: [] });
  const org = db.collection("orgs").doc(u.orgId);
  const attCol = org.collection("athleteAtt");

  // Kimlerin yoklaması: sporcu/öğrenci kendisi; veli kişi kaydındaki çocukları ve kopyada veli olarak bağlı olanlar
  let kids = [au.uid];
  if (u.kind === "parent") {
    const me = (await org.collection("members").doc(au.uid).get()).data() || {};
    const linked = (await attCol.where("parents", "array-contains", au.uid).limit(10).get()).docs.map((d) => d.id);
    kids = [...new Set([...(Array.isArray(me.children) ? me.children.map(String) : []), ...linked])].slice(0, 10);
  }

  const recs = [];
  for (const kid of kids) {
    const mRef = org.collection("members").doc(kid);
    const m = (await mRef.get()).data();
    if (!m || m.status === "left") continue;
    let athleteId = String(m.athleteId || "");
    let card = athleteId ? await org.collection("athletes").doc(athleteId).get() : null;
    // Bağ yok ya da kart silinmiş: aynı adlı tek sporcu kartı, başka kişiye bağlı değilse bağlanır
    if (!card?.exists && m.name) {
      const byName = (await org.collection("athletes").where("studentName", "==", String(m.name).trim()).limit(3).get()).docs.filter((d) => low(d.get("studentName")) === low(m.name));
      if (byName.length === 1) {
        const taken = await org.collection("members").where("athleteId", "==", byName[0].id).limit(2).get();
        if (taken.docs.every((d) => d.id === kid || d.get("status") === "left")) {
          card = byName[0];
          athleteId = card.id;
          await mRef.set({ athleteId, updatedAt: new Date().toISOString() }, { merge: true });
        }
      }
    }
    if (!card?.exists) continue;
    const c = card.data();
    const att = flat(c);
    const name = String(c.studentName || m.name || "");
    const sailNo = String(c.sailNo || "").slice(0, 12);
    // Kopya tazelenir (yalnız değiştiyse yazılır); veli bağı da kopyaya eklenir
    const old = (await attCol.doc(kid).get()).data() || {};
    const parents = u.kind === "parent" && !(old.parents || []).includes(au.uid) ? [...(old.parents || []), au.uid] : null;
    if (!same(old.att, att) || old.athleteId !== athleteId || old.name !== name || (old.sailNo || "") !== sailNo || parents) {
      await attCol.doc(kid).set(
        { name, athleteId, sailNo, att, updatedAt: new Date().toISOString(), ...(parents ? { parents } : {}) },
        { mergeFields: ["name", "athleteId", "sailNo", "att", "updatedAt", ...(parents ? ["parents"] : [])] },
      );
    }
    recs.push({ id: kid, name, att });
  }
  return NextResponse.json({ recs }, { headers: { "cache-control": "no-store" } });
}

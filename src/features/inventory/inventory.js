"use client";

import { collection, doc, getDocs, runTransaction, serverTimestamp } from "firebase/firestore";
import { deleteDoc, setDoc } from "@/lib/firebase/write";
import { db } from "@/lib/firebase/clientApp";
import { authFetch } from "@/lib/authFetch";
import { todayStr } from "@/lib/utils/format";
import { STARTERS, brief, cleanInv, freshInv } from "./invModel";

// Envanterler: orgs/{orgId}/inventories/{id} (yalnız ana hesap; mevcut kural ana hesaba orgs altındaki her koleksiyonu açıyor).
// Ürünler belgenin içinde: tüm envanterler tek sorguda okunur, 3 dakika bellekte kalır (sayfa ve asistan paylaşır).
const col = (orgId) => collection(db, "orgs", orgId, "inventories");
const TTL = 3 * 60_000;
let cache = { org: "", at: 0, list: null };
const LAST = "sa-inv-last";

const sorted = (list) => [...list].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "tr"));
const put = (orgId, inv) => {
  if (cache.org !== orgId || !cache.list) return;
  cache.list = sorted([...cache.list.filter((x) => x.id !== inv.id), inv]);
};
// Sayfa ve asistan birbirinin değişikliğini görsün
const told = (id) => window.dispatchEvent(new CustomEvent("sa-inv-saved", { detail: { id } }));

// Aynı anda gelen okumalar (sayfa, asistan) tek işi paylaşır
let pending = { org: "", p: null };
export function loadInventories(orgId, { force = false } = {}) {
  if (!force && cache.org === orgId && cache.list && Date.now() - cache.at < TTL) return Promise.resolve(cache.list);
  if (pending.org === orgId && pending.p) return pending.p;
  const p = readAll(orgId).finally(() => {
    if (pending.p === p) pending = { org: "", p: null };
  });
  pending = { org: orgId, p };
  return p;
}

async function readAll(orgId) {
  const snap = await getDocs(col(orgId));
  let list = snap.docs.map((d) => ({ id: d.id, ...cleanInv(d.data()) }));
  // İlk açılış: "Yelken Kulübü" ve "Normal" hazır gelir. Sabit belge adı + "yoksa yaz": iki sekme ya da iki cihaz
  // aynı anda açsa da çift envanter olmaz (kontrol listesi 2026-11-29: yeni hesapta ikişer tane çıkıyordu).
  if (!list.length) list = await Promise.all(STARTERS.map((s, i) => starter(orgId, s, i)));
  cache = { org: orgId, at: Date.now(), list: sorted(list) };
  return cache.list;
}

async function starter(orgId, s, order) {
  const ref = doc(col(orgId), `hazir-${s.kind}`);
  const inv = freshInv(s.name, s.kind, order);
  const out = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists()) return cleanInv(snap.data());
    tx.set(ref, { ...inv, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return inv;
  });
  return { id: ref.id, ...out };
}

export async function createInventory(orgId, name, kind, order = 0, notify = true) {
  const ref = doc(col(orgId));
  const inv = freshInv(name, kind, order);
  await setDoc(ref, { ...inv, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  const out = { id: ref.id, ...inv };
  if (notify) {
    put(orgId, out);
    told(out.id);
  }
  return out;
}

// Değişiklik: belgenin güncel hâli okunur, fn uygulanır, yazılır (iki cihaz aynı anda yazarsa biri kaybolmasın).
// İnternet yoksa bellekteki hâle uygulanır, Firestore sıraya alır.
export async function changeInventory(orgId, id, fn) {
  const ref = doc(col(orgId), id);
  let out;
  try {
    out = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw Object.assign(new Error("Envanter bulunamadı"), { code: "not-found" });
      const next = cleanInv(fn(cleanInv(snap.data())));
      tx.set(ref, { ...next, updatedAt: serverTimestamp() }, { merge: true });
      return next;
    });
  } catch (e) {
    const cur = cache.org === orgId && cache.list?.find((x) => x.id === id);
    if (e?.code === "not-found" || !cur || !/unavailable|failed-precondition|offline/i.test(`${e?.code} ${e?.message}`)) throw e;
    out = cleanInv(fn(cur));
    setDoc(ref, { ...out, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
  }
  const inv = { id, ...out };
  put(orgId, inv);
  told(id);
  return inv;
}

export async function deleteInventory(orgId, id) {
  await deleteDoc(doc(col(orgId), id));
  if (cache.org === orgId && cache.list) cache.list = cache.list.filter((x) => x.id !== id);
  told(id);
}

export const lastInv = () => {
  try {
    return localStorage.getItem(LAST) || "";
  } catch {
    return "";
  }
};
export const setLastInv = (id) => {
  try {
    localStorage.setItem(LAST, id);
  } catch {}
};

// Yapay zeka: cümleden envanter işlemleri ({ ops, message, newInv })
// files: [{ mimeType, data (base64) }] fotoğraf ya da belge (yapay zeka okur)
export async function askInventory(text, inv, others = [], files = []) {
  const res = await authFetch("/api/inventory", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, today: todayStr(), inv: { name: inv.name, kind: inv.kind, cats: inv.cats, items: brief(inv) }, others, files }),
  });
  const p = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(p.error || "Envanter işlenemedi");
  return p;
}

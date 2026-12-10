import { NextResponse } from "next/server";
import { countAi } from "@/lib/server/aiUsage";
import { callGemini, withAiCool } from "@/lib/ai/gemini";
import { requireUser, unauthorized } from "@/lib/server/auth";
import { ownsAthletes } from "@/lib/server/athleteAccess";
import { logAiError } from "@/lib/ai/errors";
import { grpName } from "@/lib/roundScore";

export const runtime = "nodejs";

// Kayıt listesini söylenen gruplara böl (Seyhun 2026-12-10 "yapay zeka analiz yaparak sormalı"; lib/fleetSplit.js yerel eşleyemezse).
// Girdi: söylenen ("Optimist, Optimist Junior, Bambino; 3 grup") ve satırlar (yelken no, sınıf, kategori, doğum, cinsiyet). Ad gitmez.
const SYSTEM = `Bir yelken yarışının kayıt listesini gruplara böleceksin. Antrenör grupların ne olacağını söyler (ör. "Optimist, Optimist Junior, Bambino; 3 grup", "Sarı ve Mavi").
Her satırı sınıfına (cls), kategori işaretine (cat), doğum yılına (born) ve cinsiyetine (sex) bakarak tam olarak bir gruba koy. Bambino ve Junior genelde sınıfta ya da kategoride yazar; yazmıyorsa doğum yılından karar ver (Bambino en küçükler, Junior ortadakiler).
- groups: söylenen grup adları, söylendiği sırayla.
- rows: { sail, grp } her satır için; grp groups içindeki adlardan biri. Karar veremediğin satırı boş bırak.`;

const s = { type: "string" };
const SCHEMA = {
  type: "object",
  properties: { groups: { type: "array", items: s }, rows: { type: "array", items: { type: "object", properties: { sail: s, grp: s }, required: ["sail", "grp"] } } },
  required: ["groups", "rows"],
};
const bad = (error, status = 400) => NextResponse.json({ error }, { status });
const S = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

async function handle(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  countAi(au, "race-groups");
  if (!(await ownsAthletes(au))) return bad("Sporcu yetkin yok.", 403);
  const body = await request.json().catch(() => ({}));
  const say = S(body?.say, 300);
  const rows = (Array.isArray(body?.rows) ? body.rows : []).slice(0, 600).map((r) => ({ sail: S(r?.sail, 8), cls: S(r?.cls, 30), cat: S(r?.cat, 12), born: S(r?.born, 4), sex: S(r?.sex, 1) })).filter((r) => r.sail);
  if (!say || !rows.length) return bad("Grupları ve listeyi gönder.");
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) return bad("Yapay zeka anahtarı tanımlı değil.", 503);
  try {
    const raw = await callGemini({
      model: process.env.GEMINI_MODEL,
      system: SYSTEM,
      user: `Gruplar: ${say}\nListe (JSON): ${JSON.stringify(rows)}`,
      schema: SCHEMA,
      maxTokens: 16000,
      timeoutMs: 55000,
    });
    const groups = [...new Set((raw?.groups || []).map(grpName).filter(Boolean))];
    if (!groups.length) return bad("Bu grup adlarını tanıyamadım. Ör: Optimist, Optimist Junior, Bambino ya da Sarı, Mavi.", 422);
    const sails = new Set(rows.map((r) => r.sail));
    const out = (raw?.rows || []).map((r) => ({ sail: S(r?.sail, 8), grp: grpName(r?.grp) })).filter((r) => sails.has(r.sail) && groups.includes(r.grp));
    return NextResponse.json({ groups, rows: out });
  } catch (e) {
    logAiError("race-groups", "gemini", e);
    if (e.status === 429) return bad("Yapay zeka kotası şu an dolu. Biraz sonra tekrar dene.", 429);
    return bad("Gruplara bölünemedi, tekrar dene.", 502);
  }
}

export const POST = withAiCool(handle);

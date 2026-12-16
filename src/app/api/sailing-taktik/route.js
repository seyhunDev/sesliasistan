import { NextResponse } from "next/server";
import { countAi } from "@/lib/server/aiUsage";
import { callGemini, withAiCool } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/server/auth";
import { logAiError } from "@/lib/ai/errors";
import { TAKTIK_SYSTEM, TAKTIK_SCHEMA, cleanTaktikPlan, currentForPrompt, sailingOriginOk } from "@/lib/sailingTaktik";

export const runtime = "nodejs";

// Velora Sailing → Taktik oluştur → "Yapay zekaya anlat" (Seyhun 2026-12-16). Sailing başka bir sitede (statik), bu yüzden
// CORS yalnız Sailing adreslerine açık. Kimlik: Sailing'deki Velora oturumunun Firebase kimlik belirteci (aynı proje).
// Gövde: { text, current? (mevcut taktik, değiştirme isteği), maxBoats? }. Yanıt: { plan } (lib/sailingTaktik.js).

const cors = (request) => {
  const o = request.headers.get("origin") || "";
  return sailingOriginOk(o)
    ? {
        "Access-Control-Allow-Origin": o,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "authorization, content-type",
        "Access-Control-Max-Age": "600",
        Vary: "Origin",
      }
    : { Vary: "Origin" };
};

export function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: cors(request) });
}

async function handle(request) {
  const h = cors(request);
  const bad = (error, status = 400) => NextResponse.json({ error }, { status, headers: h });
  const au = await requireUser(request);
  if (!au.ok) return bad(au.error || "Velora hesabınla giriş yapıp tekrar dene.", au.status || 401);
  let body;
  try {
    body = await request.json();
  } catch {
    return bad("Geçersiz istek");
  }
  const text = String(body?.text || "").trim().slice(0, 1500);
  if (text.length < 4) return bad("Ne kurmak istediğini birkaç cümleyle anlat.");
  const model = process.env.GEMINI_MODEL_STRONG || process.env.GEMINI_MODEL;
  if (!process.env.GEMINI_API_KEY || !model) return bad("Yapay zeka anahtarı tanımlı değil.", 503);
  const maxBoats = Math.max(1, Math.min(12, Number(body?.maxBoats) || 6));
  const cur = currentForPrompt(body?.current);

  const user = [
    `En çok ${maxBoats} tekne kullan.`,
    cur ? `MEVCUT TAKTİK (bunu değiştir):\n${JSON.stringify(cur)}` : "Yeni bir taktik kur.",
    `KULLANICININ İSTEĞİ:\n${text}`,
  ].join("\n\n");

  countAi(au, "sailing-taktik");
  try {
    const t0 = Date.now();
    const raw = await callGemini({ model, system: TAKTIK_SYSTEM, user, schema: TAKTIK_SCHEMA, maxTokens: 6000, timeoutMs: 50000 });
    const plan = cleanTaktikPlan(raw, { maxBoats });
    console.log(`[sailing-taktik] ${Date.now() - t0} ms, tekne=${plan.boats.length}, ${cur ? "değiştir" : "yeni"}`);
    return NextResponse.json({ plan }, { headers: h });
  } catch (e) {
    logAiError("sailing-taktik", "gemini", e);
    if (e.status === 429) return bad("Yapay zeka şu an çok yoğun. Biraz sonra tekrar dene.", 429);
    return bad("Yapay zeka cevap veremedi, tekrar dene.", 502);
  }
}

export const POST = withAiCool(handle);

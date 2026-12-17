import { requireUser, unauthorized } from "@/lib/server/auth";
import { countAi } from "@/lib/server/aiUsage";
import { NextResponse } from "next/server";
import { callGemini, clearCool, isCooling, markCool, withAiCool } from "@/lib/ai/gemini";
import { dropHallucination, spokenText } from "@/lib/speech/hallucination";
import { audioSecs, sttBody, sttText, sttVocab } from "@/lib/speech/geminiStt";
import { sailingOriginOk } from "@/lib/sailingTaktik";

export const runtime = "nodejs";

// Sık kelimeler: kulüp işleri, tekne sınıfları, parkur sözleri ("bin" değil "pin", "nat" değil "knot") ve asistanın sayfa adları
// (komutlar doğru yazılsın: "Optimus" değil "Optimist")
const HINT =
  "Spor kulübü, yelken, antrenman, yarış, regat, ayak, Optimist, ILCA, Laser, 420, 470, Techno 293, iQFoil, Finn, Nacra, ıskota, fiş, fatura, KDV, " +
  "rüzgar, knot, derece, eksen, pin, komite, orsa, apaz, şamandıra, " +
  "plan, görev, not, yoklama, takvim, planlar, görevler, notlar, fişler, yarışlar, sporcular, mesajlar, ayarlar, ana sayfa, aç, git, göster.";
const MIN = 60 * 1000;
const BUDGET = 9500; // işlevin toplam süresi (Netlify eşzamanlı işlev sınırı ~10 sn): yedek servisler kalan süreyle denenir

// OpenAI uyumlu ses çeviri servisleri (aynı istek biçimi). Groq: Türkçede tam model (whisper-large-v3) "turbo"dan daha doğru yazar
const WHISPER = {
  groq: { url: "https://api.groq.com/openai/v1/audio/transcriptions", key: () => process.env.GROQ_API_KEY, model: () => process.env.GROQ_STT_MODEL || "whisper-large-v3" },
  openai: { url: "https://api.openai.com/v1/audio/transcriptions", key: () => process.env.OPENAI_API_KEY, model: () => process.env.STT_MODEL || "gpt-4o-mini-transcribe" },
};

// Kişi adları (çalışanlar): ses tanıma bunları doğru yazsın diye ipucuna eklenir
// Özel adlar (yarış adları): aynı yazımla yazılsın
const namesHint = (names, terms = []) =>
  (names.length ? ` Kişi adları (bu yazımla, bitişik yaz): ${names.join(", ")}.` : "") + (terms.length ? ` Yarış adları (bu yazımla): ${terms.join(", ")}.` : "");

async function viaWhisper(name, file, names, terms, partial = false, ms = 0) {
  const s = WHISPER[name];
  const send = (model) => {
    const fd = new FormData();
    fd.append("file", file, file.name || "kayit.webm");
    fd.append("model", model);
    fd.append("language", "tr");
    // Whisper ipucu en çok 224 token (Groq uzununu reddediyor): uzun ad listesi kesilir
    fd.append("prompt", (HINT + namesHint(names, terms)).slice(0, 600));
    // Groq: parça başına "konuşma yok" olasılığı gelir; sessiz parçalar (uydurma metin) atılır
    if (name === "groq") fd.append("response_format", "verbose_json");
    return fetch(s.url, { method: "POST", headers: { Authorization: `Bearer ${s.key()}` }, body: fd, signal: AbortSignal.timeout(ms || (partial ? 8000 : 20000)) });
  };
  let res = await send(s.model());
  // OpenAI'da model adı hesapta yoksa eski, yaygın modele düş
  if (name === "openai" && !res.ok && [400, 404].includes(res.status) && s.model() !== "whisper-1") res = await send("whisper-1");
  if (res.ok) return spokenText(await res.json());
  const body = (await res.text()).slice(0, 300);
  const err = new Error(`${name} ${res.status}: ${body}`);
  err.status = res.status;
  if (partial) throw err; // ara yazı: servisi beklemeye alma, asıl (son) çeviri denesin
  // Kota/bakiye yok ya da anahtar geçersiz: bir süre bu servisi hiç deneme
  if (res.status === 401 || res.status === 403 || /insufficient_quota|billing/i.test(body)) markCool(`stt:${name}`, 6 * 60 * MIN);
  else if (res.status === 429) markCool(`stt:${name}`, (Number(res.headers.get("retry-after")) || 60) * 1000);
  throw err;
}

// Gemini 3.5 Transcribe: Google'ın konuşma modeli, SMART kipte dolguları ve "yok, şöyle olsun" düzeltmelerini temizler.
// Son yazı önce bununla denenir; olmazsa Whisper (Groq, OpenAI). GEMINI_TRANSCRIBE_MODEL=off ile kapatılır.
const gtModel = () => process.env.GEMINI_TRANSCRIBE_MODEL || "gemini-3.5-transcribe";
// live: dinlerken ara yazı (kısa süre; hatası son çeviriyi beklemeye almaz, kendi beklemesi "stt:gtlive")
// maxMs: kalan süre (son çare denemesinde işlev süresi aşılmasın)
async function viaTranscribe(file, names, terms, live = false, maxMs = 0) {
  const buf = Buffer.from(await file.arrayBuffer());
  const mimeType = (file.type || "audio/wav").split(";")[0];
  // Uzun konuşma (sıralı işler) daha uzun sürer: süre sesin uzunluğuyla artar (6-9 sn). Üst sınır kısa: yedek Whisper'a
  // da süre kalsın, toplam işlev süresi (Netlify ~10 sn) aşılmasın
  const wait = live ? 5000 : Math.min(maxMs || 9000, 6000 + audioSecs(buf, mimeType) * 150);
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gtModel())}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify(sttBody(buf.toString("base64"), mimeType, sttVocab(HINT, names, terms))),
      signal: AbortSignal.timeout(wait),
    });
  } catch (e) {
    markCool(live ? "stt:gtlive" : "stt:gtranscribe", live ? MIN : 3 * MIN); // yanıt gelmedi: kısa bir süre doğrudan Whisper
    throw e;
  }
  const body = await res.text();
  if (res.ok) return { text: sttText(JSON.parse(body)), secs: audioSecs(buf, mimeType), shape: body.slice(0, 200) };
  const err = new Error(`gtranscribe ${res.status}: ${body.slice(0, 300)}`);
  err.status = res.status;
  // Model yok/istek biçimi kabul edilmedi ya da anahtar geçersiz: bir süre deneme, Whisper çalışsın. Kota: söylenen süre kadar
  // 400 yalnız istek biçimi/model hatasıysa; bozuk ya da kısa ses (tek kayıt) Google'ı 6 saat kapatmasın (denetim A7)
  const badReq = res.status === 400 && /model|field|unknown name|not found|invalid json|cannot find/i.test(body) && !/audio|duration|too short|decode|empty/i.test(body);
  if ([401, 403, 404].includes(res.status) || badReq) markCool("stt:gtranscribe", 6 * 60 * MIN);
  else if (res.status === 429) markCool(live ? "stt:gtlive" : "stt:gtranscribe", (Number(res.headers.get("retry-after")) || 60) * 1000);
  throw err;
}

// Gemini: ses dosyası doğrudan modele verilir
const GSCHEMA = { type: "object", properties: { text: { type: "string", description: "Konuşmanın aynen yazıya dökülmüş hali" } }, required: ["text"] };
async function viaGemini(file, names, terms, ms = 20000) {
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const mimeType = (file.type || "audio/webm").split(";")[0];
  const out = await callGemini({
    model: process.env.GEMINI_STT_MODEL || process.env.GEMINI_MODEL,
    system: `Konuşma dili TÜRKÇE. Ses kaydını Türkçe olarak AYNEN yazıya dök; başka bir dile benzese de Türkçe kelimelerle yaz, İngilizceye ya da başka dile ÇEVİRME. Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) doğru kullan. Yorum yapma, özetleme, cevap verme; yalnızca söyleneni yaz. Konuşma yoksa text boş olsun. Sık geçen kelimeler: ${HINT}${namesHint(names, terms)}`,
    user: "Bu Türkçe kaydı yazıya dök.",
    schema: GSCHEMA,
    images: [{ mimeType, data }],
    maxTokens: 1024,
    timeoutMs: ms,
    attemptMs: ms,
  });
  return String(out?.text || "").trim();
}

// Denenecek servisler sırayla: Gemini Transcribe her zaman önce (GEMINI_TRANSCRIBE_MODEL=off değilse),
// sonra STT_PROVIDER ile seçilen yedek, sonra Groq, OpenAI, Gemini (anahtarı olanlar)
function providers() {
  const has = {
    gtranscribe: !!process.env.GEMINI_API_KEY && gtModel() !== "off",
    groq: !!process.env.GROQ_API_KEY,
    openai: !!process.env.OPENAI_API_KEY,
    gemini: !!(process.env.GEMINI_API_KEY && (process.env.GEMINI_STT_MODEL || process.env.GEMINI_MODEL)),
  };
  const first = (process.env.STT_PROVIDER || "").toLowerCase();
  return [...new Set(["gtranscribe", first, "groq", "openai", "gemini"])].filter((p) => has[p]);
}

async function handle(request) {
  const au = await requireUser(request);
  if (!au.ok) return unauthorized(au);
  const list = providers();
  if (!list.length) {
    return NextResponse.json({ error: "Ses çevirisi için sunucuda GROQ_API_KEY, OPENAI_API_KEY ya da GEMINI_API_KEY gerekli." }, { status: 501 });
  }
  let form;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  const file = form.get("audio");
  if (!file || typeof file === "string") return NextResponse.json({ error: "Ses dosyası yok" }, { status: 400 });
  if (file.size > 12 * 1024 * 1024) return NextResponse.json({ error: "Kayıt çok uzun" }, { status: 413 });
  const names = [...new Set(String(form.get("names") || "").split(",").map((n) => n.replace(/[^\p{L} .'-]/gu, "").trim().slice(0, 40)).filter(Boolean))].slice(0, 60); // sporcu yoklamasında liste uzun olabilir
  // Ara yazı (dinlerken ekranda gösterilir): yalnız hızlı Whisper servisi, sayaca yazılmaz, hata sessiz
  const partial = form.get("partial") === "1";
  const terms = [...new Set(String(form.get("terms") || "").split("|").map((n) => n.replace(/[^\p{L}\p{N} .'’&-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 50)).filter(Boolean))].slice(0, 12);

  if (partial) {
    // Parça yazı (dinlerken): önce Gemini Transcribe (SMART kip, kişi/sporcu/yarış adları kelime listesinde: düzeltilmiş yazı;
    // Seyhun: "kelimeler düzeltilmiş olarak gösterilsin", 2026-10-09), olmazsa hızlı Whisper. LIVE_STT=whisper ile eski sıra.
    // ms: sunucudaki çeviri süresi (süre kaydında canlı yazı gecikmesi)
    const gOk = list.includes("gtranscribe") && !isCooling("stt:gtranscribe") && !isCooling("stt:gtlive");
    const wh = list.filter((x) => WHISPER[x] && !isCooling(`stt:${x}`));
    const order = process.env.LIVE_STT === "whisper" ? [...wh, ...(gOk ? ["gtranscribe"] : [])] : [...(gOk ? ["gtranscribe"] : []), ...wh];
    const t0 = Date.now();
    let why = order.length ? "" : "servis yok";
    for (const p of order.slice(0, 2)) {
      try {
        if (p === "gtranscribe") {
          const r = await viaTranscribe(file, names, terms, true);
          countAi(au, "stt-sec", r.secs);
          return NextResponse.json({ text: dropHallucination(r.text, HINT), provider: p, ms: Date.now() - t0 });
        }
        return NextResponse.json({ text: dropHallucination(await viaWhisper(p, file, names, terms, true), HINT), provider: p, ms: Date.now() - t0 });
      } catch (e) {
        console.warn(`[transcribe:ara:${p}]`, e.message.slice(0, 200));
        why = `${p === "gtranscribe" ? "Gemini" : "Whisper"} ${e.status || "süre"}`;
        if (Date.now() - t0 > 6000) break; // ara yazı geç kaldı: sonraki parça gelir
      }
    }
    return NextResponse.json({ text: "", why });
  }
  countAi(au, "transcribe");

  const tried = [];
  const start = Date.now();
  // Kota yazısı yalnız gerçekten kota/izin hatası (429/401/403) ya da kota yüzünden beklemedeki servisler kaldıysa;
  // başka bir hata (400, 500, süre) varsa genel yazı ve denenenler (denetim A6)
  let quota = 0;
  let other = 0;
  const left = () => BUDGET - (Date.now() - start);
  // Gemini Transcribe beklemede (ör. bir kez geç kaldı): yedekler ona da süre bıraksın, sonda son çare olarak yine denenir
  const gtWait = list.includes("gtranscribe") && isCooling("stt:gtranscribe");
  const ok = (p, raw, t0) => {
    const text = dropHallucination(raw, HINT);
    if (raw && !text) console.log(`[transcribe] ${p} uydurma metin atıldı: ${raw.slice(0, 60)}`);
    console.log(`[transcribe] ${p} ${Date.now() - t0} ms${tried.length ? ` · önce: ${tried.join(", ")}` : ""}`);
    if (p !== "gemini") clearCool(`stt:${p}`); // çalıştı: telefondaki bekleme kaydı da silinsin
    return NextResponse.json({ text, provider: p });
  };
  for (const p of list) {
    // Süre bitmek üzere: işlev kesilmeden hata dönülür (telefon bir kez daha dener)
    if (Date.now() - start > BUDGET - 2500) {
      tried.push(`${p}:süre`);
      break;
    }
    if (p !== "gemini" && isCooling(`stt:${p}`)) {
      tried.push(`${p}:beklemede`);
      quota++;
      continue;
    }
    try {
      const t0 = Date.now();
      let raw;
      if (p === "gtranscribe") {
        const r = await viaTranscribe(file, names, terms);
        countAi(au, "stt-sec", r.secs); // Kullanım: Gemini ses tanıma dakikası (ücret dakika başına)
        // Boş yazı: konuşma yok mu, yanıt mı okunamadı bilinemez; bir sonraki servis (Whisper) de denensin
        if (!r.text && list.indexOf(p) < list.length - 1) {
          console.warn(`[transcribe] gtranscribe boş yazı döndü (${r.shape}), sıradaki deneniyor`);
          tried.push("gtranscribe:boş");
          continue;
        }
        raw = r.text;
      } else {
        const ms = Math.max(3000, left() - (gtWait ? 4500 : 0));
        raw = p === "gemini" ? await viaGemini(file, names, terms, ms) : await viaWhisper(p, file, names, terms, false, ms);
      }
      return ok(p, raw, t0);
    } catch (e) {
      if (e.status === 429 || e.status === 401 || e.status === 403) quota++;
      else other++;
      tried.push(`${p}:${e.status || "hata"}`);
      console.error(`[transcribe:${p}]`, e.message.slice(0, 300));
    }
  }
  // Son çare: beklemedeki Gemini Transcribe kalan süreyle bir kez daha (çoğu bekleme tek bir geç yanıttan)
  if (gtWait && left() > 4000) {
    const t0 = Date.now();
    try {
      const r = await viaTranscribe(file, names, terms, false, left() - 500);
      countAi(au, "stt-sec", r.secs);
      if (r.text) return ok("gtranscribe", r.text, t0);
      tried.push("gtranscribe:boş");
    } catch (e) {
      tried.push(`gtranscribe:${e.status || "süre"}`);
      if (e.status === 429 || e.status === 401 || e.status === 403) quota++;
      else other++;
      console.error("[transcribe:gtranscribe:son]", e.message.slice(0, 300));
    }
  }
  console.warn(`[transcribe] başarısız · ${tried.join(", ")}`);
  return NextResponse.json(
    {
      error: quota && !other
        ? "Ses yazıya çevrilemedi: çeviri servislerinin kotası dolu. Şimdilik klavyedeki mikrofonla yazabilirsin."
        : `Ses yazıya çevrilemedi, tekrar dene. (${tried.join(", ")})`,
      tried,
    },
    { status: 502 },
  );
}

// Velora Sailing (başka site) Taktik oluştur → yapay zeka sohbetinde sesli kayıt da buraya gelir (Seyhun 2026-12-17):
// CORS yalnız Sailing adreslerine (lib/sailingTaktik.js), kimlik yine Velora oturumu.
const cors = (request) => {
  const o = request.headers.get("origin") || "";
  return sailingOriginOk(o)
    ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Max-Age": "600" }
    : null;
};
export function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: { ...(cors(request) || {}), Vary: "Origin" } });
}
const inner = withAiCool(handle);
export async function POST(request, ctx) {
  const res = await inner(request, ctx);
  const h = cors(request);
  if (h) for (const [k, v] of Object.entries(h)) res.headers.set(k, v);
  res.headers.append("Vary", "Origin");
  return res;
}

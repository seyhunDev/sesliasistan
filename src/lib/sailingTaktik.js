// Velora Sailing → "Taktik oluştur" sayfasında yapay zekaya anlat (Seyhun 2026-12-16: "bir şey anlatacağım, onunla ilgili
// taktik oluşturacak"). Sailing (velora-sailing.netlify.app, statik site) isteği /api/sailing-taktik'e gönderir; burada
// istem, şema ve çıktı temizliği var. Taktik biçimi Sailing'deki src/js/taktik-core.js `clean()` ile aynıdır; Sailing gelen
// planı kendi tarafında da `clean()`'den geçirir. Rota bacaklarla gelir (seyir + kontra + mesafe): koordinat yerine
// "orsada sancak kontra 300 px" demek modelin geometri hatasını azaltır, Sailing bacakları rüzgara göre noktaya çevirir.

export const SAILING_ORIGINS = [
  "https://velora-sailing.netlify.app",
  /^https:\/\/[a-z0-9-]+--velora-sailing\.netlify\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
export const sailingOriginOk = (o) => !!o && SAILING_ORIGINS.some((x) => (typeof x === "string" ? x === o : x.test(o)));

export const TAKTIK_SYSTEM = `Sen Arvoyo Sailing uygulamasının taktik kurucususun. Kullanıcı (yelken antrenörü) bir yarış durumu anlatır; sen onu üstten görünen, oynatılabilir bir taktik sahnesine çevirirsin. Sahneyi 10-14 yaş Optimist sporcuları izler.

SAHNE
- Alan 1000 x 680 birim. x sağa, y AŞAĞI artar. (0,0) sol üst köşe. Her şey bu alanın içinde kalsın (kenarlardan en az 40 birim içeride).
- 1 tekne boyu = 50 birim. Şamandıra bölgesi (zone) = 3 tekne boyu = 150 birim yarıçap.
- wind = rüzgarın GELDİĞİ yön, derece. 0 = ekranın üstünden eser (aksi istenmedikçe 0 kullan). kn = rüzgar hızı (4-20, genelde 8-12).
- Rüzgar üstten (wind 0) eserken orsa şamandırası üstte (y 80-200), start hattı altta (y 420-560), tekneler start hattının altından (rüzgaraltından) başlar.

TEKNELER VE ROTA
- Her teknenin başlangıç yeri (x, y) ve rota listesi (route) var. Rota sırayla gidilen adımlardır. Bir adım iki türlü olabilir:
  1) Bacak: { m, s, len } → m seyir: "orsa" (rüzgara 45°), "apaz" (90°), "genis" (geniş apaz 135°), "pupa" (180°). s: -1 = sancak kontra, +1 = iskele kontra. len = gidilecek mesafe (birim).
     wind 0 iken: orsa s=-1 sol yukarı (kuzeybatı), orsa s=+1 sağ yukarı (kuzeydoğu); apaz s=-1 sola, s=+1 sağa; genis s=-1 sol aşağı, s=+1 sağ aşağı; pupa düz aşağı.
     Tramola = orsada s'nin işaret değiştirmesi (ör. orsa -1 sonra orsa +1). Kavança = pupa/geniş apazda kontra değişmesi.
  2) Nokta: { x, y } → tekne oraya düz gider (şamandıra dönüşü, belli bir yere gitmek için). Rüzgara 45°'den dar bir noktaya giderse uygulama kendisi tramola ekler.
- Bir adıma stop (saniye, 1-5) eklersen tekne o noktada durur (rüzgara dönüp ya da apazda yelkeni boşaltıp bekler).
- Tekneler 10-40 saniyelik bir sahnede gider (BASE hız ≈ 50 birim/sn, orsada daha yavaş). Bir teknenin rotası toplam 300-900 birim olsun.
- Tekneler birbirinin üstünden başlamasın (aralarında en az 60 birim). Çarpışma istenmiyorsa rotalar kesişmesin ya da aynı anda aynı yerde olmasınlar; uygulama yol vermesi gereken tekneyi kurala göre kendisi kaçırır.
- role: "dogru" (doğru yapan, yeşil), "hata" (yanlış yapan, kırmızı), "hak" (yol hakkı olan), "yol" (yol vermesi gereken), "" (otomatik). Anlatılan durumda doğru/yanlış varsa dogru/hata kullan.
- name: tek harf (A, B, C…) ya da kullanıcının verdiği ad (en çok 12 harf). ignore: true → bu tekne kurala uymaz, yol vermez (temas göstermek için).

PARKUR
- marks: şamandıralar { x, y, zone } (zone: 3 boy bölgesi çizilsin mi; orsa şamandırası için true).
- line: start hattı { pin: {x,y}, boat: {x,y} }. pin = hattın sol ucundaki şamandıra, boat = hakem botu (sağ uç). Hat rüzgara dik olur (wind 0 iken pin ve boat aynı y). Start yoksa line yazma.
- zones: farklı rüzgar bölgesi { sh: "c" (daire, r) | "r" (dikdörtgen, w, h), x, y (merkez), d (o bölgede rüzgarın geldiği yön, derece), kn (isteğe bağlı) }.
- shifts: zamanla rüzgar dönüşü [{ t: saniye, d: derece (+ sağa döner, - sola) }]. Rüzgar sağa dönerse (d>0) sancak kontraya çeken (lift), iskele kontraya açan (header) olur.

METİNLER (Türkçe, çocuk diliyle, kısa)
- title: kısa ad (en çok 40 harf). text: sahnenin 1-3 cümlelik açıklaması, ne öğretildiği.
- notes: oynatırken sahnede çıkan kısa notlar [{ t: saniye, text }], 2-5 tane, her biri tek kısa cümle. Ne olduğunu ve nedenini anlat.
- quiz: true → sahne soru gibi sorulur ("Sence kim yol vermeli?"). Kullanıcı soru isterse kullan.
- Yerleşik Türkçe yelken terimleri: sancak/iskele kontra, orsa, apaz, pupa, tramola, kavança, bordalamak, hakem botu, pin, açan (header) / çeken (lift) rüzgar, rüzgarüstü, rüzgaraltı, layline. "Orsa şamandırası" = parkurun rüzgarüstü şamandırası; start hattının şamandıra ucu "pin"dir.
- Kurallar: Kural 10 (iskele kontra sancak kontraya yol verir), Kural 11 (aynı kontrada rüzgarüstü tekne yol verir), Kural 12 (aynı kontrada arkadaki yol verir), Kural 13 (tramola atan yol verir), Kural 18 (şamandırada içerdeki tekneye yer ver).

DEĞİŞTİRME
- Kullanıcı mevcut bir taktik verip değişiklik isterse, mevcut taktiği temel al, yalnız isteneni değiştir, gerisini (yerler, adlar, rotalar) aynı bırak ve tam taktiği yeniden yaz. Mevcut rotadaki { x, y, m, s } adımları nokta olarak aynen kalabilir.

ÇIKTI
- Yalnız şemaya uyan JSON. say: kullanıcıya tek cümlelik Türkçe cevap (ne kurdun / neyi değiştirdin). Anlatım yelkenle ilgisizse ya da anlaşılmıyorsa boats boş, say içinde ne gerektiğini sor.`;

const PT = { type: "object", properties: { x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"] };

export const TAKTIK_SCHEMA = {
  type: "object",
  properties: {
    say: { type: "string" },
    title: { type: "string" },
    text: { type: "string" },
    wind: { type: "number" },
    kn: { type: "number" },
    quiz: { type: "boolean" },
    marks: { type: "array", items: { type: "object", properties: { x: { type: "number" }, y: { type: "number" }, zone: { type: "boolean" } }, required: ["x", "y"] } },
    line: { type: "object", properties: { pin: PT, boat: PT }, required: ["pin", "boat"] },
    boats: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          x: { type: "number" },
          y: { type: "number" },
          role: { type: "string", enum: ["", "dogru", "hata", "hak", "yol"] },
          ignore: { type: "boolean" },
          route: {
            type: "array",
            items: {
              type: "object",
              properties: {
                m: { type: "string", enum: ["orsa", "apaz", "genis", "pupa"] },
                s: { type: "number" },
                len: { type: "number" },
                x: { type: "number" },
                y: { type: "number" },
                stop: { type: "number" },
              },
            },
          },
        },
        required: ["x", "y", "route"],
      },
    },
    notes: { type: "array", items: { type: "object", properties: { t: { type: "number" }, text: { type: "string" } }, required: ["t", "text"] } },
    zones: {
      type: "array",
      items: {
        type: "object",
        properties: {
          sh: { type: "string", enum: ["c", "r"] },
          x: { type: "number" },
          y: { type: "number" },
          r: { type: "number" },
          w: { type: "number" },
          h: { type: "number" },
          d: { type: "number" },
          kn: { type: "number" },
        },
        required: ["sh", "x", "y", "d"],
      },
    },
    shifts: { type: "array", items: { type: "object", properties: { t: { type: "number" }, d: { type: "number" } }, required: ["t", "d"] } },
  },
  required: ["say", "title", "text", "wind", "kn", "boats"],
};

const num = (v, lo, hi, def = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : def;
};
const str = (v, n) => String(v ?? "").trim().slice(0, n);
const pt = (p) => ({ x: num(p?.x, -500, 1500, 500), y: num(p?.y, -500, 1200, 340) });

// Sailing'e gidecek plan: bilinmeyen alanlar atılır, sayılar sınırda. Asıl doğrulama Sailing'de (taktik-core.js clean).
export function cleanTaktikPlan(raw, { maxBoats = 6 } = {}) {
  const r = raw && typeof raw === "object" ? raw : {};
  const legs = (route) =>
    (Array.isArray(route) ? route : []).slice(0, 30).map((p) => {
      const o = {};
      if (["orsa", "apaz", "genis", "pupa"].includes(p?.m)) {
        o.m = p.m;
        o.s = Number(p.s) < 0 ? -1 : 1;
      }
      if (o.m && Number(p.len) > 0) o.len = num(p.len, 10, 1500);
      else if (Number.isFinite(Number(p?.x)) && Number.isFinite(Number(p?.y))) Object.assign(o, pt(p));
      else return null;
      if (Number(p?.stop) > 0) o.stop = Math.min(10, Math.round(Number(p.stop) * 2) / 2);
      return o;
    }).filter(Boolean);
  const out = {
    say: str(r.say, 300),
    title: str(r.title, 60),
    text: str(r.text, 600),
    wind: ((num(r.wind, -720, 720, 0) % 360) + 360) % 360,
    kn: num(r.kn, 4, 20, 8),
    quiz: !!r.quiz,
    marks: (Array.isArray(r.marks) ? r.marks : []).slice(0, 8).map((m) => ({ ...pt(m), zone: m?.zone !== false })),
    line: r.line?.pin && r.line?.boat ? { pin: pt(r.line.pin), boat: pt(r.line.boat) } : null,
    boats: (Array.isArray(r.boats) ? r.boats : []).slice(0, maxBoats).map((b) => ({
      name: str(b?.name, 12),
      ...pt(b),
      role: ["dogru", "hata", "hak", "yol"].includes(b?.role) ? b.role : "",
      ...(b?.ignore ? { ignore: true } : {}),
      route: legs(b?.route),
    })),
    notes: (Array.isArray(r.notes) ? r.notes : []).slice(0, 10).map((n) => ({ t: num(n?.t, 0, 120, 0), text: str(n?.text, 200) })).filter((n) => n.text),
    zones: (Array.isArray(r.zones) ? r.zones : []).slice(0, 4).map((z) => ({
      sh: z?.sh === "r" ? "r" : "c",
      ...pt(z),
      ...(z?.sh === "r" ? { w: num(z?.w, 60, 1600, 240), h: num(z?.h, 60, 1600, 180) } : { r: num(z?.r, 40, 800, 120) }),
      d: ((num(z?.d, -720, 720, 0) % 360) + 360) % 360,
      ...(Number(z?.kn) > 0 ? { kn: num(z.kn, 3, 25, 8) } : {}),
    })),
    shifts: (Array.isArray(r.shifts) ? r.shifts : []).slice(0, 4).map((x) => ({ t: num(x?.t, 0, 120, 0), d: num(x?.d, -40, 40, 0) })).filter((x) => x.d),
  };
  return out;
}

// Mevcut taktik (değiştirme isteği): modele yalnız gereken alanlar gider, kısa kalsın
export function currentForPrompt(doc) {
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.boats) || !doc.boats.length) return null;
  const c = cleanTaktikPlan({ ...doc, say: "" }, { maxBoats: 12 });
  delete c.say;
  return c;
}

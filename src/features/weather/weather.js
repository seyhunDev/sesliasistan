// Hava durumu ve rüzgâr: Open-Meteo (ücretsiz, anahtarsız). Rüzgâr knot (kn) olarak alınır.
// Sonuç cihazda 30 dk saklanır; bağlantı yoksa son alınan gösterilir.

// Varsayılan konum; kişi Ayarlar › Hava durumu konumu'ndan il/ilçe seçebilir (cihazda ve profilde saklanır)
import { WX_MODEL } from "@/lib/wxModel";
import { getLang } from "@/lib/i18n";
export const PLACE = { name: "Dikili", region: "İzmir", lat: 39.0717, lon: 26.8886, tz: "Europe/Istanbul" };
const TTL = 30 * 60e3;
const KEY = "sa-weather";
const PKEY = "sa-place";
const placeKey = (p) => `${(+p.lat).toFixed(3)},${(+p.lon).toFixed(3)}`;

export function getPlace() {
  try {
    const p = JSON.parse(localStorage.getItem(PKEY) || "null");
    if (p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && p.name) return { ...PLACE, ...p };
  } catch {}
  return PLACE;
}
export const samePlace = (a, b) => !!a && !!b && placeKey(a) === placeKey(b);
// Konum modu (Seyhun 2026-12-08 "kim girerse girsin ana sayfadaki hava kullanıcının bulunduğu yeri göstermeli, yer seçimini değiştirebilmeli"):
// varsayılan "otomatik": hava cihazın konumundan alınır; yer elle seçilince (auto: false) o sabit kalır, "Konumumu kullan" otomatiğe döner.
export function isAutoPlace() {
  try {
    const p = JSON.parse(localStorage.getItem(PKEY) || "null");
    return !p || p.auto !== false;
  } catch {
    return true;
  }
}
// Konumu değiştirir: önbellek geçersiz olur, açık ekranlar yenilenir. auto: cihaz konumundan (kullanıcı seçmedi)
export function setPlace(p, auto = false) {
  const clean = { name: String(p.name).slice(0, 60), region: String(p.region || "").slice(0, 60), lat: +p.lat, lon: +p.lon, auto: !!auto };
  try {
    localStorage.setItem(PKEY, JSON.stringify(clean));
    localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event("sa-place"));
  return clean;
}
// Dokunulan noktanın adı (OpenStreetMap): köy / mahalle / ilçe; bulunamazsa "Seçilen nokta"
export async function pointName({ lat, lon }) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=tr&lat=${lat}&lon=${lon}`);
    const j = r.ok ? await r.json() : null;
    const a = j?.address || {};
    const name = a.village || a.suburb || a.neighbourhood || a.town || a.hamlet || a.city_district || a.county || a.city || "";
    return { name: name || "Seçilen nokta", region: a.province || a.state || "" };
  } catch {
    return { name: "Seçilen nokta", region: "" };
  }
}
const kmBetween = (a, b) => {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
// Otomatik modda cihaz konumunu alır; kayıtlı yerden 5 km'den fazla uzaktaysa yeri günceller (uygulama açılınca ve öne gelince; 2 dk'da bir en çok).
// Konum izni yoksa ya da alınamazsa son yer kalır. force: "Konumumu kullan" (süre sınırı yok)
let locAt = 0;
let locBusy = false;
export function refreshAutoPlace(force = false) {
  if (typeof navigator === "undefined" || !navigator.geolocation || locBusy || !isAutoPlace()) return Promise.resolve(false);
  if (!force && Date.now() - locAt < 120e3) return Promise.resolve(false);
  locAt = Date.now();
  locBusy = true;
  return new Promise((done) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const at = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          let stored = null;
          try {
            stored = JSON.parse(localStorage.getItem(PKEY) || "null");
          } catch {}
          if (stored?.auto === true && kmBetween(at, stored) < 5) return done(false);
          const got = await pointName(at);
          if (isAutoPlace()) setPlace({ ...got, ...at }, true);
          done(true);
        } finally {
          locBusy = false;
        }
      },
      () => {
        locBusy = false;
        done(false);
      },
      { timeout: 10000, maximumAge: 5 * 60e3 },
    );
  });
}
// "Konumumu kullan" (goAutoPlace): otomatiğe döner (yer hemen konumdan alınır)
export function goAutoPlace() {
  try {
    const cur = getPlace();
    localStorage.setItem(PKEY, JSON.stringify({ ...cur, auto: true }));
  } catch {}
  return refreshAutoPlace(true);
}
export const placeLabel = (p = getPlace()) => (p.region && p.region !== p.name ? `${p.name} · ${p.region}` : p.name);

// İl/ilçe arama (Open-Meteo konum servisi, Türkiye): [{ name, region, lat, lon }]
export async function searchPlaces(q, signal) {
  const name = String(q || "").trim();
  if (name.length < 2) return [];
  const u = `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name, count: "10", language: "tr", countryCode: "TR", format: "json" })}`;
  const res = await fetch(u, { signal });
  if (!res.ok) throw new Error("Konum aranamadı");
  const j = await res.json();
  return (j.results || []).map((r) => ({ name: r.name, region: r.admin1 || "", district: r.admin2 && r.admin2 !== r.name ? r.admin2 : "", lat: r.latitude, lon: r.longitude }));
}

// Karşılaştırma bağlantıları: aynı yerin MGM (resmi) ve Windy tahmini
export function compareLinks(p = getPlace()) {
  const mgm = p.region ? `https://www.mgm.gov.tr/tahmin/il-ve-ilceler.aspx?${new URLSearchParams({ il: p.region, ilce: p.name })}` : "https://www.mgm.gov.tr/";
  return { mgm, windy: `https://www.windy.com/?${(+p.lat).toFixed(3)},${(+p.lon).toFixed(3)},11` };
}

// WMO hava kodu -> Türkçe ad + simge
// Rüzgâr ve sağanak tek yerde, "alt rüzgâr–sağanak" (Seyhun 2026-10-24: "2-4 knot gibi, 4'ün sağanak olduğunu anlarım"): 2–4, sağanak yoksa 2
export const kn = (wind, gust) => (gust != null && gust > wind ? `${wind}–${gust}` : `${wind ?? ""}`);

export function sky(code, day = true) {
  if (code === 0) return { label: "Açık", icon: day ? "sun" : "moon" };
  if (code === 1 || code === 2) return { label: code === 1 ? "Az bulutlu" : "Parçalı bulutlu", icon: day ? "cloudSun" : "cloud" };
  if (code === 3) return { label: "Kapalı", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Sisli", icon: "fog" };
  if (code >= 51 && code <= 57) return { label: "Çisenti", icon: "rain" };
  if (code >= 61 && code <= 67) return { label: "Yağmurlu", icon: "rain" };
  if (code >= 71 && code <= 77) return { label: "Kar", icon: "snow" };
  if (code >= 80 && code <= 82) return { label: "Sağanak yağış", icon: "rain" };
  if (code === 85 || code === 86) return { label: "Kar sağanağı", icon: "snow" };
  if (code >= 95) return { label: "Gök gürültülü", icon: "storm" };
  return { label: "—", icon: "cloud" };
}

// Ekranda gök: seçili dilde (Türkçe "Açık" ayarlardaki "Açık" ile karışmasın diye sözlük burada); ses ve özetler sky().label ile Türkçe
const SKY_EN = { Açık: "Clear", "Az bulutlu": "Mostly clear", "Parçalı bulutlu": "Partly cloudy", Kapalı: "Overcast", Sisli: "Fog", Çisenti: "Drizzle", Yağmurlu: "Rain", Kar: "Snow", "Sağanak yağış": "Showers", "Kar sağanağı": "Snow showers", "Gök gürültülü": "Thunderstorm" };
export const skyLabel = (code, day = true) => {
  const l = sky(code, day).label;
  return getLang() === "en" ? SKY_EN[l] || l : l;
};

// Hava simgesinin rengi (ana sayfa hava satırı ve rüzgâr grafiğindeki saat simgeleri): güneş sarı, ay gri-mavi, bulut gri, yağmur mavi…
const SKY_TONE = { sun: "text-[#d39a2c]", moon: "text-[#7f8daa]", cloudSun: "text-[#c9953a]", cloud: "text-[#8a9099]", fog: "text-[#8a9099]", rain: "text-[#4f7fae]", storm: "text-[#5d6f9e]", snow: "text-[#7fa6c9]" };
export const skyTone = (icon) => SKY_TONE[icon] || "text-acc";

// Grafiğin üstündeki gökyüzü şeridinin rengi: açık sarı, az bulutlu açık sarı, parçalı gri, kapalı koyu gri, sis gri,
// yağışta mavi; yağmur ihtimali yüksekse mavi koyulaşır (rain: yüzde, yoksa null).
export function skyBand(code, rain = null) {
  const wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  if (wet || rain >= 50) return rain >= 70 || code >= 95 ? "#2f5f93" : "#4f7fae";
  if (code >= 71 && code <= 86) return "#9fbad4";
  if (rain >= 30) return "#8fb0d0";
  if (code === 0) return "#e9b949";
  if (code === 1) return "#f1d37e";
  if (code === 2) return "#c9cfd6";
  return "#8f98a3";
}

// Rüzgâr yönü (geldiği yön, derece) -> Türkçe rüzgâr adı ve kısa yön
const WINDS = [
  ["Yıldız", "K"], ["Poyraz", "KD"], ["Gündoğusu", "D"], ["Keşişleme", "GD"],
  ["Kıble", "G"], ["Lodos", "GB"], ["Günbatısı", "B"], ["Karayel", "KB"],
];
// Rüzgârın geldiği yön derece olarak (Seyhun: "120'den geliyor, 140'tan geliyor… bize derece olacak"); yön yoksa boş
export const dirDeg = (deg) => (deg == null || !Number.isFinite(+deg) ? "" : `${Math.round(((+deg % 360) + 360) % 360)}°`);
export const windName = (deg) => WINDS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// Rüzgâr şiddeti (kn): renk ve kısa açıklama (yelken için)
export function windLevel(kn) {
  if (kn < 7) return { label: "Hafif", tone: "text-mut" };
  if (kn < 12) return { label: "Tatlı", tone: "text-ok" };
  if (kn < 17) return { label: "Orta", tone: "text-acc" };
  if (kn < 22) return { label: "Sert", tone: "text-amber-700" };
  if (kn < 28) return { label: "Kuvvetli", tone: "text-rec" };
  return { label: "Fırtına", tone: "text-rec" };
}

const r = Math.round;

// Open-Meteo yanıtını sade biçime çevirir: şimdi, sonraki 15 saat, sonraki 5 gün
export function shape(j, now = new Date()) {
  const c = j.current;
  const h = j.hourly;
  const d = j.daily;
  const cur = c.time.slice(0, 13); // "2026-09-29T14"
  let i0 = h.time.findIndex((t) => t.slice(0, 13) >= cur);
  if (i0 < 0) i0 = 0;
  const hours = h.time.slice(i0 + 1, i0 + 16).map((t, k) => {
    const i = i0 + 1 + k;
    return { time: t, hh: t.slice(11, 13), t: r(h.temperature_2m[i]), code: h.weather_code[i], day: h.is_day ? !!h.is_day[i] : true,
      wind: r(h.wind_speed_10m[i]), gust: r(h.wind_gusts_10m[i]), dir: h.wind_direction_10m[i] };
  });
  const today = c.time.slice(0, 10);
  const days = d.time
    .map((t, i) => ({ date: t, code: d.weather_code[i], min: r(d.temperature_2m_min[i]), max: r(d.temperature_2m_max[i]),
      wind: r(d.wind_speed_10m_max[i]), gust: r(d.wind_gusts_10m_max[i]), dir: d.wind_direction_10m_dominant[i], mm: d.precipitation_sum?.[i] ?? null }))
    .filter((x) => x.date > today)
    .slice(0, 5);
  // Önceki 5 gün (Seyhun 2026-11-03): kapalı başlar, hava sayfasında "Önceki 5 gün" ile açılır; Open-Meteo'nun o günkü model değerleri (tahmin), gerçekleşen istasyondan
  const past = d.time
    .map((t, i) => ({ date: t, code: d.weather_code[i], min: r(d.temperature_2m_min[i]), max: r(d.temperature_2m_max[i]),
      wind: r(d.wind_speed_10m_max[i]), gust: r(d.wind_gusts_10m_max[i]), dir: d.wind_direction_10m_dominant[i], mm: d.precipitation_sum?.[i] ?? null }))
    .filter((x) => x.date < today)
    .slice(-5);
  const todayRow = d.time.indexOf(today) >= 0 ? d.time.indexOf(today) : 0;
  // Yapay zeka için: önümüzdeki 48 saat, saat saat (kısa biçim)
  const h48 = h.time.slice(i0, i0 + 48).map((t, k) => {
    const i = i0 + k;
    return [t, r(h.temperature_2m[i]), h.weather_code[i], r(h.wind_speed_10m[i]), r(h.wind_gusts_10m[i]), r(h.wind_direction_10m[i])];
  });
  // Gün detayı için: tüm saatler (bugün 00:00'dan itibaren, 7 gün; ana sayfanın 7 günlük şeridi her güne hava gösterir) kısa biçimde
  const hourly = h.time.map((t, i) => [t, r(h.temperature_2m[i]), h.weather_code[i], h.is_day ? h.is_day[i] : 1,
    r(h.wind_speed_10m[i]), r(h.wind_gusts_10m[i]), r(h.wind_direction_10m[i]), h.precipitation_probability?.[i] ?? null, h.precipitation?.[i] ?? null, h.apparent_temperature?.[i] != null ? r(h.apparent_temperature[i]) : null]);
  return {
    at: now.getTime(),
    h48,
    hourly,
    now: { t: r(c.temperature_2m), code: c.weather_code, day: c.is_day !== 0, wind: r(c.wind_speed_10m), gust: r(c.wind_gusts_10m), dir: c.wind_direction_10m },
    today: {
      min: r(d.temperature_2m_min[todayRow]), max: r(d.temperature_2m_max[todayRow]), code: d.weather_code[todayRow],
      wind: r(d.wind_speed_10m_max[todayRow]), gust: r(d.wind_gusts_10m_max[todayRow]), dir: d.wind_direction_10m_dominant[todayRow], mm: d.precipitation_sum?.[todayRow] ?? null, date: today,
    },
    hours,
    days,
    past,
  };
}

// Bir günün saatleri (gün detayı ve grafik için); eski önbellekte yoksa null
// Rüzgâr grafiklerinin ortak üst sınırı (Seyhun 2026-11-29 "rüzgâr azken grafik yukarıda, artınca aşağı düşüyor"): ölçek her gün kendi sağanağına göre değişiyordu,
// 15 kn sakin günde yüksek, fırtınalı günde alçak görünüyordu. Şimdi bugünden itibaren tüm günlerin (06–24) en sert sağanağına göre tek ölçek (geçmiş günler ölçeği şişirmesin); günler ve iki grafik karşılaştırılabilir.
export function windTop(w) {
  const n = new Date();
  const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  const g = (w?.hourly || []).filter(([t]) => t.slice(0, 10) >= today && +t.slice(11, 13) >= 6).map((r) => r[5] ?? r[4] ?? 0);
  return Math.max(20, ...g);
}

export function dayHours(w, date) {
  if (!w?.hourly) return null;
  return w.hourly
    .filter(([t]) => t.startsWith(date))
    .map(([time, t, code, day, wind, gust, dir, rain, mm, feel]) => ({ time, hh: time.slice(11, 13), t, code: softCode(code, rain), day: !!day, wind, gust, dir, rain: rain ?? null, mm: mm ?? null, feel: feel ?? null }));
}

// Tahminde yağmur simgesi yalnız ihtimal %50 ve üstündeyse (Seyhun 2026-11-04 kart "İkisi de"): model ~10 km'lik karenin ortalamasını verir,
// düşük ihtimalli "yağmurlu" saat noktada çoğu zaman kuru geçer; o saat "Kapalı" (bulut) gösterilir, mm yine yazılır. Radar şu anı ayrıca düzeltir (rainLine radarRows).
export const wetCode = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
export function softCode(code, p) {
  return wetCode(code) && p != null && p < 50 ? 3 : code;
}
// Günün simgesi (günlük kod): günün hiçbir saatinde ihtimal %50'ye varmıyorsa yağmurlu gösterilmez
export function dayCode(code, rows) {
  if (!wetCode(code)) return code;
  const ps = (rows || []).map((h) => h.rain).filter((v) => v != null);
  return ps.length && Math.max(...ps) < 50 ? 3 : code;
}

// Şu anki hava: veri 20 dakikadan yeniyse alındığı andaki değer (w.now); eskiyse (uygulama sabah açıldı, yenileme gelmedi ya da bağlantı yok)
// saatlik tahminden bu saatin satırı. Böylece başlıktaki satır dünkü ya da saatler önceki değeri göstermez, rüzgâr grafiğiyle aynı saati söyler.
const pad2 = (n) => String(n).padStart(2, "0");
export function nowOf(w, at = new Date()) {
  if (!w) return null;
  if (w.now && at.getTime() - (w.at || 0) < 20 * 60e3) return w.now;
  const key = `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(at.getDate())}T${pad2(at.getHours())}`;
  const row = (w.hourly || []).find(([t]) => t.startsWith(key));
  if (!row) return w.now || null;
  const [, t, code, day, wind, gust, dir] = row;
  return { t, code, day: !!day, wind, gust, dir };
}

// Saatlik yağış (mm) rengi (rüzgâr grafiğinin altındaki şerit; Seyhun 2026-10-26 "A · Altında renkli şerit"): hafif <1 açık mavi, orta 1–4 mavi,
// kuvvetli 4–8 koyu mavi, çok kuvvetli 8+ mor; 0,1 altı boş
export function mmTone(v) {
  if (v == null || v < 0.1) return null;
  return v < 1 ? "#8fb0d0" : v < 4 ? "#4f86c0" : v < 8 ? "#2b5f9e" : "#7b5cc4";
}

// Kuvvetli yağış uyarısı: saatte 4 mm ve üstü beklenen saatler. { from: "15:00", to: "17:00", total } (total: günün toplam yağışı, mm) ya da null
export function heavyRain(rows) {
  const hot = (rows || []).filter((h) => h.mm != null && h.mm >= 4);
  if (!hot.length) return null;
  const total = Math.round((rows || []).reduce((t, h) => t + (h.mm || 0), 0));
  const end = String(+hot[hot.length - 1].hh + 1).padStart(2, "0");
  return { from: `${hot[0].hh}:00`, to: `${end}:00`, total };
}

// Yelkene uygun saat aralıkları: gündüz, 7–16 kn, sağanak 22 kn altı. Örn. ["11–17"]
export function sailWindows(rows) {
  const out = [];
  let a = null;
  rows.forEach((h, i) => {
    const good = h.day && h.wind >= 7 && h.wind < 17 && h.gust < 22;
    if (good && a === null) a = i;
    if ((!good || i === rows.length - 1) && a !== null) {
      const b = good ? i : i - 1;
      if (b > a) out.push(`${rows[a].hh}–${String(+rows[b].hh + 1).padStart(2, "0")}`);
      a = null;
    }
  });
  return out;
}

function url(p) {
  const q = new URLSearchParams({
    latitude: p.lat, longitude: p.lon, timezone: p.tz, wind_speed_unit: "kn", models: WX_MODEL, forecast_days: "7", past_days: "5",
    current: "temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
    hourly: "temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation_probability,precipitation,apparent_temperature",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,precipitation_sum",
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

// Önbellek yalnızca seçili konuma aitse kullanılır
export function cached() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || "null");
    return c && (!c.place || c.place === placeKey(getPlace())) ? c : null;
  } catch {
    return null;
  }
}

// force: süre dolmamış olsa da yenile
export async function loadWeather(force = false) {
  const old = cached();
  if (!force && old && Date.now() - old.at < TTL) return old;
  const p = getPlace();
  const res = await fetch(url(p), { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Hava durumu alınamadı (${res.status})`);
  const j = await res.json();
  const data = { ...shape(j), place: placeKey(p), placeName: p.name, model: { lat: j.latitude, lon: j.longitude, elevation: j.elevation } };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {}
  return data;
}

// Belli bir yerin havası (Bilgi › Yönet › Hava, Seyhun 2026-11-20 "yarışın yapıldığı yerdeki hava"): loadWeather ile aynı biçim,
// seçili konumu değiştirmez; yer başına ayrı önbellek
export async function loadWeatherAt(at, force = false) {
  const p = { ...PLACE, ...at, tz: at.tz || PLACE.tz };
  const key = `${KEY}@${placeKey(p)}`;
  try {
    const c = JSON.parse(localStorage.getItem(key) || "null");
    if (!force && c && Date.now() - c.at < TTL) return c;
  } catch {}
  const res = await fetch(url(p), { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Hava durumu alınamadı (${res.status})`);
  const j = await res.json();
  const data = { ...shape(j), place: placeKey(p), placeName: p.name, model: { lat: j.latitude, lon: j.longitude, elevation: j.elevation } };
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
  return data;
}

// ---- Yapay zeka için ----
// Hava ile ilgili bir soru mu (yalnızca o zaman veri gönderilir; kota boşa gitmesin)
const WX = new RegExp(
  "(?<![\\p{L}])(hava|havalar|rüzg[aâ]r|ruzgar|esinti|poyraz|lodos|karayel|kıble|keşişleme|imbat|meltem|fırtına|firtina|yağmur|yagmur|yağış|sağanak|kar(?![\\p{L}])|dolu(?![\\p{L}])|sis(?![\\p{L}])|bulut|güneş|gunes|sıcaklık|sicaklik|derece|soğuk|sıcak|serin|knot|kn(?![\\p{L}])|beaufort|dalga|denize (çık|cik)|yelken(e|de)? uygun|tekneye uygun|şemsiye|semsiye)",
  "iu",
);
export const wantsWeather = (text) => WX.test(String(text || "").toLocaleLowerCase("tr-TR"));

const DAYS = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: PLACE.tz });
const dname = (s) => DAYS.format(new Date(`${s}T12:00:00`));
const wind = (kn, gust, dir) => `${windName(dir)[0]} (${windName(dir)[1]}, ${dirDeg(dir)}) ${kn} kn, sağanak ${gust} kn, ${windLevel(kn).label.toLocaleLowerCase("tr-TR")}`;

// Yapay zekaya giden hava özeti (düz metin, kısa)
export function weatherDigest(w) {
  if (!w) return "";
  const age = Math.round((Date.now() - w.at) / 60000);
  const lines = [
    `## HAVA DURUMU (${placeLabel()}, Open-Meteo; ${age < 2 ? "az önce" : `${age} dk önce`} alındı; rüzgâr knot, yön rüzgârın geldiği yön)`,
    `ŞİMDİ: ${w.now.t}°C, ${sky(w.now.code, w.now.day).label}, ${wind(w.now.wind, w.now.gust, w.now.dir)}`,
    `BUGÜN (${dname(w.today.date || new Date().toISOString().slice(0, 10))}): ${w.today.min}–${w.today.max}°C${w.today.wind != null ? `, en yüksek rüzgâr ${wind(w.today.wind, w.today.gust, w.today.dir)}` : ""}`,
  ];
  if (w.h48?.length) {
    lines.push("SAATLİK (48 saat; saat | °C | gökyüzü | rüzgâr):");
    w.h48.forEach(([t, temp, code, kn, gust, dir]) =>
      lines.push(`${t.slice(5, 10)} ${t.slice(11, 16)} | ${temp}° | ${sky(code).label} | ${windName(dir)[1]} ${dirDeg(dir)} ${kn}/${gust} kn`),
    );
  }
  lines.push("GÜNLÜK:");
  w.days.forEach((d) => lines.push(`${dname(d.date)}: ${d.min}–${d.max}°C, ${sky(d.code).label}, en yüksek rüzgâr ${wind(d.wind, d.gust, d.dir)}`));
  return lines.join("\n");
}

// Windguru tarzı hücre rengi (Seyhun 2026-12-08 "Windguru gibi göstersek, grafiğin altında ve günlerde"): kâğıt görünümünde saatlik tablonun rüzgâr ve
// sağanak hücreleri ile ana sayfa gün şeridi aynı tek ölçeği kullanır (kn → pastel zemin; koyu yazı).
const KN_RAMP = [[0, "#e8eef2"], [6, "#b8e0d0"], [10, "#8fd49a"], [14, "#d9e36a"], [18, "#f3c75a"], [22, "#f0954a"], [28, "#e0605a"], [34, "#b05ab0"]];
export function knColor(v) {
  let c = KN_RAMP[0][1];
  for (const [t, x] of KN_RAMP) if ((v ?? 0) >= t) c = x;
  return c;
}

// Bir günün tek özeti (Seyhun 2026-12-18 "aynı gün için tek bir yerde tek sayı"): 06–21 arası en düşük–en yüksek rüzgâr ve en güçlü sağanak.
// Büyük rakam, gün kartları ve tablo başlığı bunu kullanır. Bugünse geçen saatler istasyon ölçümünden (obs: {hh, wind, gust}), kalanlar tahminden.
export function daySummary(rows, obs = [], today = false) {
  const r = (rows || []).filter((h) => h.hh >= "06" && h.hh <= "21");
  if (!r.length) return null;
  const ob = today ? Object.fromEntries((obs || []).filter((o) => o.wind != null).map((o) => [o.hh, o])) : {};
  const ws = r.map((h) => (ob[h.hh] ? ob[h.hh].wind : h.wind ?? 0));
  const gs = r.map((h, i) => (ob[h.hh] ? ob[h.hh].gust ?? ob[h.hh].wind : h.gust ?? ws[i]));
  return { lo: Math.round(Math.min(...ws)), hi: Math.round(Math.max(...ws)), gust: Math.round(Math.max(...gs, ...ws)) };
}

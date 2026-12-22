// iPhone uygulamasında (mobil/ios, Capacitor) navigator.geolocation telefonun kendi konumundan gelir (VeloraPlugin.swift Konum).
// Neden (Seyhun 2026-12-22 "antrenmanı her açtığımda konum izni soruyor"): uygulama canlı siteyi WKWebView'da açar; WebKit
// sitenin konum iznini saklamaz, her açılışta "sesliasistan.netlify.app konumunuzu kullanmak istiyor" diye yeniden sorar.
// Telefonun kendi izni (Ayarlar › Velora › Konum) ise bir kez sorulur. Sayfalar değişmeden navigator.geolocation kullanır.
// Tarayıcıda, Android'de ve bu parça olmadan kurulmuş eski iPhone uygulamasında hiçbir şey değişmez.
const ERR = { PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };

function plugin() {
  const C = typeof window !== "undefined" ? window.Capacitor : null;
  const p = C?.isNativePlatform?.() && C.getPlatform?.() === "ios" ? C.Plugins?.Velora : null;
  return typeof p?.geoStart === "function" && typeof p.addListener === "function" ? p : null;
}

const toPos = (v) => ({
  timestamp: Math.round(v.t || Date.now()),
  coords: {
    latitude: v.lat,
    longitude: v.lon,
    accuracy: v.acc ?? 0,
    altitude: v.alt ?? null,
    altitudeAccuracy: v.altAcc ?? null,
    heading: v.hdg ?? null,
    speed: v.spd ?? null,
  },
});
const toErr = (code, message) => ({ code, message: message || "", ...ERR });

export function installNativeGeo() {
  const p = plugin();
  const geo = typeof navigator !== "undefined" ? navigator.geolocation : null;
  if (!p || !geo || geo.__velora) return false;
  const subs = new Map();
  let last = null;
  let n = 0;
  let listening = null;
  const listen = () => {
    if (listening) return;
    listening = p.addListener("geo", (e) => {
      if (!e) return;
      if (e.err) {
        for (const s of [...subs.values()]) s.bad?.(toErr(e.err, e.msg));
        return;
      }
      if (!Number.isFinite(e.lat) || !Number.isFinite(e.lon)) return;
      last = toPos(e);
      for (const s of [...subs.values()]) s.ok(last);
    });
  };
  const stop = (id) => {
    const s = subs.get(id);
    if (!s) return;
    clearTimeout(s.timer);
    subs.delete(id);
    p.geoStop({ id: String(id) }).catch(() => {});
  };
  const watch = (ok, bad, opt = {}, once = false) => {
    const id = ++n;
    const s = { ok, bad };
    const wait = Number.isFinite(opt.timeout) && opt.timeout >= 0 ? opt.timeout : Infinity;
    const arm = () => {
      clearTimeout(s.timer);
      if (wait !== Infinity) s.timer = setTimeout(() => s.bad?.(toErr(3, "Timeout")), wait);
    };
    s.ok = (pos) => {
      if (once) stop(id);
      else arm();
      ok(pos);
    };
    s.bad = (e) => {
      if (once) stop(id);
      bad?.(e);
    };
    const age = Number.isFinite(opt.maximumAge) ? opt.maximumAge : 0;
    if (once && last && Date.now() - last.timestamp <= age) {
      setTimeout(() => ok(last), 0);
      return id;
    }
    subs.set(id, s);
    listen();
    arm();
    p.geoStart({ id: String(id), high: !!opt.enableHighAccuracy }).catch(() => s.bad(toErr(2, "Konum alınamadı")));
    return id;
  };
  try {
    geo.getCurrentPosition = (ok, bad, opt) => void watch(ok, bad, opt || {}, true);
    geo.watchPosition = (ok, bad, opt) => watch(ok, bad, opt || {}, false);
    geo.clearWatch = (id) => stop(id);
    geo.__velora = true;
  } catch {
    return false;
  }
  // Sayfa yeniden yüklendiyse önceki sayfanın açık bıraktığı izlemeler kapanır
  p.geoStop({}).catch(() => {});
  return true;
}

installNativeGeo();

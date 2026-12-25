// Bluetooth yolu: iPhone ve Android uygulamasında @capacitor-community/bluetooth-le eklentisi (mobil/), Chrome'da Web Bluetooth.
// İkisi de aynı küçük bağ nesnesini verir: { oku, yaz, yazHizli, dinle, kes, koptu }. Konuşulan dil: lib/ruzgarOturum.js.
import { HIZMET, cihazAdi, fromHex, toHex } from "./ruzgarPaket";

const cap = () => (typeof window !== "undefined" ? window.Capacitor : null);
const eklenti = () => (cap()?.isNativePlatform?.() ? cap().Plugins?.BluetoothLe || null : null);

// "uygulama" kendi arar ve bağlanır · "tarayici" her açılışta bir dokunuş ister · "eski" uygulama yenilenmeli · "yok"
export const btYolu = () => (eklenti() ? "uygulama" : cap()?.isNativePlatform?.() ? "eski" : typeof navigator !== "undefined" && navigator.bluetooth ? "tarayici" : "yok");

const hata = (kod, m) => Object.assign(new Error(m), { kod });
const sureli = (p, ms, m) => {
  let z;
  return Promise.race([p, new Promise((_, r) => (z = setTimeout(() => r(new Error(m)), ms)))]).finally(() => clearTimeout(z));
};

let hazir = null;
async function hazirla(P) {
  hazir ||= P.initialize({ androidNeverForLocation: true });
  try {
    await hazir;
  } catch {
    hazir = null; // izin sonradan verilirse yeniden denensin
    throw hata("izin", "Bluetooth izni verilmedi");
  }
  if (!(await P.isEnabled()).value) throw hata("kapali", "Telefonun Bluetooth'u kapalı");
}

// Uygulamada: yakındaki ölçerler. onBul({ id, ad }) true dönerse arama biter. Dönen işlev aramayı durdurur.
export async function tara(onBul) {
  const P = eklenti();
  await hazirla(P);
  const gorulen = new Set();
  let bitti = false;
  const h = await P.addListener("onScanResult", (r) => {
    const id = r?.device?.deviceId;
    const ad = r?.localName || r?.device?.name || "";
    if (bitti || !id || !ad || gorulen.has(id)) return;
    gorulen.add(id);
    onBul({ id, ad });
  });
  const dur = async () => {
    if (bitti) return;
    bitti = true;
    await h.remove();
    await P.stopLEScan().catch(() => {});
  };
  await P.requestLEScan({ services: [HIZMET] }).catch(async (e) => {
    await dur();
    throw e;
  });
  return dur;
}

async function bul(ad, ms = 12000) {
  let dur;
  let z;
  try {
    return await new Promise((ok, no) => {
      z = setTimeout(() => no(hata("uzak", "Cihaz bulunamadı")), ms);
      tara((c) => c.ad === ad && ok(c.id)).then((d) => (dur = d), no);
    });
  } finally {
    clearTimeout(z);
    await dur?.();
  }
}

async function uygulamaBagla(id) {
  const P = eklenti();
  await hazirla(P);
  const hs = [];
  let koptuDe;
  const koptu = new Promise((r) => (koptuDe = r));
  const temizle = () => hs.splice(0).forEach((h) => h.remove());
  hs.push(await P.addListener(`disconnected|${id}`, () => (temizle(), koptuDe())));
  try {
    await P.connect({ deviceId: id, timeout: 10000 });
  } catch (e) {
    temizle();
    throw e;
  }
  const o = (characteristic, x) => ({ deviceId: id, service: HIZMET, characteristic, ...x });
  return {
    koptu,
    oku: async (c) => fromHex((await P.read(o(c))).value),
    yaz: (c, b) => P.write(o(c, { value: toHex(b) })),
    yazHizli: (c, b) => P.writeWithoutResponse(o(c, { value: toHex(b) })),
    dinle: async (c, f) => {
      hs.push(await P.addListener(`notification|${id}|${HIZMET}|${c}`, (e) => f(fromHex(e?.value))));
      await P.startNotifications(o(c));
    },
    kes: () => P.disconnect({ deviceId: id }).catch(() => {}).finally(() => (temizle(), koptuDe())),
  };
}

// Tarayıcının seçtirdiği cihazlar (sayfa yenilenene kadar yeniden seçtirmeden bağlanır)
const secilen = new Map();
export const secili = (dev) => secilen.has(cihazAdi(dev));

// Tarayıcı penceresini açar; dokunuşun içinde çağrılmalı. dev verilirse yalnız o cihaz listelenir.
export async function sec(dev) {
  const d = await navigator.bluetooth.requestDevice({ filters: [{ services: [HIZMET], ...(dev ? { name: cihazAdi(dev) } : { namePrefix: "Arvoyo-" }) }] });
  secilen.set(d.name, d);
  return { id: d.name, ad: d.name };
}

async function tarayiciBagla(ad) {
  const d = secilen.get(ad);
  if (!d) throw new Error("Cihaz bulunamadı");
  const s = await sureli(d.gatt.connect(), 12000, "Cihaz bulunamadı").catch((e) => {
    d.gatt.disconnect(); // geç gelen bağlantı açık kalmasın
    throw e;
  });
  const koptu = new Promise((r) => d.addEventListener("gattserverdisconnected", () => r(), { once: true }));
  const h = await s.getPrimaryService(HIZMET);
  const ch = {};
  const al = async (c) => (ch[c] ||= await h.getCharacteristic(c));
  const bayt = (v) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice();
  return {
    koptu,
    oku: async (c) => bayt(await (await al(c)).readValue()),
    yaz: async (c, b) => (await al(c)).writeValueWithResponse(b),
    yazHizli: async (c, b) => (await al(c)).writeValueWithoutResponse(b),
    dinle: async (c, f) => {
      const x = await al(c);
      x.addEventListener("characteristicvaluechanged", (e) => f(bayt(e.target.value)));
      await x.startNotifications();
    },
    kes: async () => d.gatt.disconnect(),
  };
}

// Ekleme penceresinde seçilen cihaza bağlan
export const baglan = (id) => (eklenti() ? uygulamaBagla(id) : tarayiciBagla(id));
// Hesaptaki cihaza bağlan: uygulamada önce yakında aranır
export const cihazaBaglan = async (dev) => (eklenti() ? uygulamaBagla(await bul(cihazAdi(dev))) : tarayiciBagla(cihazAdi(dev)));

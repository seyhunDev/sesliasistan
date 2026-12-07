// Basit .xlsx okuyucu (TYF sitesinin Excel'i, 2026-12-07): bu dosyalarda hücreler "<is >" biçiminde satır içi yazı ve SheetJS boş
// okuyor. Zip içinden ilk sayfayı tarayıcının DecompressionStream'iyle açar, satırları dizi dizisi döner. Ortak yazılar da okunur.
const dec = new TextDecoder();

async function inflate(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// Zip dosyasındaki adlar → { ad: Uint8Array }
async function zipAc(ab, istenen) {
  const u = new Uint8Array(ab);
  const v = new DataView(ab);
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Excel dosyası okunamadı.");
  const n = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const out = {};
  for (let i = 0; i < n; i++) {
    const yontem = v.getUint16(p + 10, true);
    const boy = v.getUint32(p + 20, true);
    const al = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    const yer = v.getUint32(p + 42, true);
    const ad = dec.decode(u.subarray(p + 46, p + 46 + al));
    p += 46 + al + el + cl;
    if (!istenen(ad)) continue;
    const bas = yer + 30 + v.getUint16(yer + 26, true) + v.getUint16(yer + 28, true);
    const ham = u.subarray(bas, bas + boy);
    out[ad] = yontem === 0 ? ham : await inflate(ham);
  }
  return out;
}

const yazi = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d))).replace(/&amp;/g, "&");
const metinler = (x) => [...x.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => yazi(m[1])).join("");
const sutun = (ref) => [...ref.replace(/\d+/g, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function xlsxSatirlar(ab) {
  const z = await zipAc(ab, (ad) => /^xl\/(worksheets\/sheet\d+\.xml|sharedStrings\.xml)$/.test(ad));
  const ss = z["xl/sharedStrings.xml"] ? [...dec.decode(z["xl/sharedStrings.xml"]).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => metinler(m[1])) : [];
  const ad = Object.keys(z).filter((k) => k.includes("worksheets")).sort()[0];
  if (!ad) throw new Error("Excel'de sayfa yok.");
  const xml = dec.decode(z[ad]);
  const rows = [];
  for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const satir = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = c[1] || "";
      const ref = (at.match(/\br="([A-Z]+\d+)"/) || [])[1];
      const t = (at.match(/\bt="(\w+)"/) || [])[1];
      const ic = c[2] || "";
      const val = (ic.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      const deger = t === "inlineStr" ? metinler(ic) : t === "s" ? ss[Number(val)] ?? "" : val != null ? yazi(val) : "";
      satir[ref ? sutun(ref) : satir.length] = deger;
    }
    rows.push(Array.from(satir, (x) => x ?? ""));
  }
  return rows;
}

// Kısa tanıtımın (/tanitim/kisa) seslendirme cümleleri (Seyhun 2026-11-27: "doğal sesle, bir kere üretilip saklansın").
// Sesler yayında dosya olarak hazırlanır (scripts/tanitim-ses/uret.mjs → /tanitim/kisa/ses/<id>.mp3, Storage tanitim-ses/).
// Metin değişince özeti değişir ve yalnız o cümle bir kez yeniden üretilir. Yedek yol: /api/tanitim-ses?id=…
// Metni değiştirirsen sayfadaki (public/tanitim/kisa/index.html) aynı adımın "say" metnini de değiştir.
import { createHash } from "node:crypto";

export const TANITIM_SES = {
  "giris": "Velora. Denizde, kıyıda ve yarışta.",
  "son": "Sezona hazır mısın? Velora'ya hemen katıl.",
  "yonet-1": "Antrenmanı denizden yönet: konuş, ceza ver, kalıp gönder.",
  "etiket-1": "Videoyu çek, sporcu ve manevrayla etiketle.",
  "simulator-1": "Denize çıkmadan taktik çalış.",
  "ana-1": "Günün işi tek kartta; antrenmanı buradan başlat.",
  "katil-1": "Antrenman başlayınca sporcu tek dokunuşla katılır.",
  "yaris2-1": "Yarışı ekle; evrak ve takvim Velora'da.",
};
export const TANITIM_SES_STIL = { voice: "Aoede", style: "anlatim" };
// Cümlenin özeti (ses + stil + metin): dosya adı ve "metin değişti mi" denetimi
export const tanitimOzet = (text) =>
  createHash("sha256").update([TANITIM_SES_STIL.voice, TANITIM_SES_STIL.style, String(text).replace(/\s+/g, " ").trim()].join("|")).digest("hex").slice(0, 24);

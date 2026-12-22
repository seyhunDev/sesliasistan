// İnternet / gönderilmeyi bekleyen kayıt göstergesi (üstteki şerit). Saf kısım: hangi durumda ne yazılır.
// online: tarayıcı bağlı mı (kısa kopmalar sayılmaz, netWatch.js) · pending: kullanıcının kaydı uzun süredir sunucuya gitmeyi
// bekliyor mu · sent: bekleyen kayıtlar az önce gitti. İnternet varken arka plandaki küçük yazmalar ("son görülme") şerit açmaz.
// hush: internet varken bekleyen kayıt bir kez kısa gösterildi, şerit kapalı (gönderim arkada sürer)
// 2026-12-10 (Seyhun "kayıtlar gönderiliyor yazısını kaldıralım"): internet varken şerit hiç çıkmaz; yalnız internet yokken
// "İnternet yok" yazar. Kayıtlar yine telefonda tutulur, bağlantı gelince sessizce gider.
export function netText({ online, pending }) {
  if (!online) return pending ? "İnternet yok · kayıtların telefonda, bağlantı gelince gönderilecek" : "İnternet yok · kaydettiklerin telefonda saklanır";
  return "";
}

// Şerit tonu: bekliyor / gönderildi (ikisi de sakin; renk patlaması yok)
export const netTone = ({ online, pending }) => (!online || pending ? "wait" : "ok");

// Bekleyen kayıt ne zaman şerit açar (ms): internet yokken hemen, varken uzun süre gitmezse
export const pendingGrace = (online) => (online ? 12e3 : 0);
// İnternet kopunca şerit bu kadar sonra açılır (Wi-Fi ↔ mobil veri geçişindeki kısa kopma uyarı göstermesin)
export const OFFLINE_GRACE = 2500;
// İnternet varken bekleyen kayıt şeridi: bu kadar görünür, sonra kapanır; en çok bu aralıkta bir kez
export const FLASH_MS = 4000;
export const FLASH_GAP = 10 * 60e3;
// Uygulama en az bu kadar arkada kaldıysa öne gelince Firestore bağlantısı yenilenir (netWatch.js watchReconnect)
export const RESUME_KICK_MS = 15e3;
// Bağlantı bekçisi (netWatch.js watchLink): sunucudan bu sürede cevap gelmezse bağlantı yenilenir; sonra artan aralıklarla
export const LINK_WAIT = [8e3, 15e3, 30e3, 60e3];

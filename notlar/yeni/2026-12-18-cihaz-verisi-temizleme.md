## Nerede kaldım

Cihaza yazılanlar tarandı, çıkışta hepsi silinir (Seyhun 2026-12-18: "uygulama silinirse tüm bunlar da silinmeli, telefona neler yükleniyor tara, temizlensin").

Cihazda duranlar:
- localStorage (~100 `sa-*` anahtarı: anında açılış kopyası sa-warm-*, kelimeler, fitness, gelen kutusu, sayaç, ayarlar…) → çıkışta dil/tema/yazı boyu/Sailing dönüşü hariç hepsi silinir.
- sessionStorage → çıkışta temizlenir.
- IndexedDB: Firestore önbelleği (en çok 40 MB), Firebase oturumu, sa-race-media (bekleyen + 7 gün tutulan medya), sa-race-docs (evrak kopyaları + gönderilmemiş evrak), sa-meetings (toplantı kayıtları), Firebase bildirim/kurulum veritabanları → çıkışta Firestore kopyası, tutulan medya, evrak kopyaları ve diğer veritabanları silinir.
- Cache Storage: uygulama dosyaları (sw.js), en-tts (İngilizce cümle sesleri, #1926), sa-plan-cache → çıkışta ve Ayarlar › Telefondaki veriler › Hepsini sil ile silinir.
- iPhone: App Group (widget verisi), Live Activity sayacı, plan alarmları, simge sayısı → çıkışta boşaltılır. Kamera videoları Fotoğraflar'a kaydedilir (kullanıcının galerisi, uygulama silinince kalır; medya silinince oradan da silinir).
- Keychain'e kendi kodumuz bir şey yazmaz; yalnız Firebase iOS SDK anonim cihaz kimliği/bildirim anahtarı tutar (uygulama silinince iOS'ta kalabilir, kişisel veri yok).

Kod: `src/lib/deviceWipe.js` (wipeForLogout, dropCopies, dropFirestoreCache, writesSent), `lib/auth.js` logout (önce bu cihazın bildirim anahtarı hesaptan silinir `push.js forgetDevicePush`, bekleyen yazılar ≤5 sn gönderilir, sonra çıkış + silme + sayfa yenileme). Ayarlar › Telefondaki veriler › Hepsini sil artık "Çevrimdışı kayıtlar"ı (Firestore kopyası) da siler ve sayfayı yeniler.

Bilerek silinmeyenler: yüklenmeyi bekleyen medya, gönderilmemiş evrak, özetlenmemiş toplantı (yalnız bu cihazda; silinirse kaybolur).

## Sıradaki işler

- Telefonda dene: çıkış yap → widget boş, giriş ekranı açılır, yeniden girince veriler buluttan iner.

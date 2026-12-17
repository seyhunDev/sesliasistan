## Nerede kaldım
- /sailing açılış ekranı (SailingBoot) artık %0'da durmuyor: dalga yavaşça %30'a kadar dolar, altında adımlar: "Velora hesabın doğrulanıyor" → doğrulandı ✓, "Velora Sailing açılıyor", "Giriş yapılıyor". Sailing (v1.316) çerçevede aynı satırlarla devam eder ve "Giriş yapıldı · Ad" ile biter.
- Sailing'de "Çıkış yap" çerçevede Sailing oturumunu kapatır ve { event: "close" } gönderir; /sailing ana sayfaya döner (Velora oturumu açık kalır).

## Sıradaki işler
- Gerçek iPhone'da Velora uygulamasında dene.
- STEPS yazıları ve ölçüler Sailing app-shell.js ile aynı kalmalı.

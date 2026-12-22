## Nerede kaldım
- Sorun (Seyhun 2026-12-18 "yeniden açınca cümlelerin sesi gelmiyor"): İngilizce sesler yalnız bellekte (blob URL) tutuluyordu; uygulama kapanınca gidiyor, her açılışta /api/tts'ten yeniden isteniyordu. Sunucu yavaşsa 8 sn sonra telefonun sesine düşüyor, iPhone'da dokunuşsuz o da çalmıyordu.
- Düzeltme: `WordView.fetchEn` önce cihazdaki Cache Storage `en-tts`'e bakar, yoksa sunucudan alır ve oraya yazar (en çok 1500 satır). `public/sw.js` activate `en-tts`'i silmez. Sunucu bekleme 15 sn. `EnHome` açılışta kaldığın kalıbın 8 örneğinin sesini arkada indirir. Bir kez inen ses internetsiz de okunur.

## Sıradaki işler
- Telefonda dene: bir kalıbı aç, uygulamayı kapat, uçak modunda yeniden aç; sesler okunmalı.

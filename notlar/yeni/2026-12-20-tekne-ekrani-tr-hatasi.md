## Nerede kaldım

- Sporcu "Katıl ve başlat"a basınca tekne ekranı "Bu sayfa açılamadı / tr is not a function" veriyordu. Sebep: `src/features/bilgi/CourseMap.jsx` içinde iz çizgisi değişkeni `tr` adını almıştı, çeviri fonksiyonu `tr`yi (i18n) gölgeliyordu. Değişken `trailD` oldu. Emülatörde açık kanalla katılım denendi: önce hata, sonra ekran açıldı.

## Sıradaki işler

- Telefonda denenmedi.

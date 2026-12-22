## Nerede kaldım
- İngilizce Konuş düğmesi (SpeakPill, Altyazi.jsx; Örnekler, Hatırla, Pratik, Konuş): basınca yazı yok ("Açılıyor"/"Dinliyorum" kalktı). Hemen akan çizgi (`ListenWave flow`), konuşunca dalgalanır; sağda beyaz durdur düğmesi (basınca gönderir). Bakarken yalnız üç nokta. Örnek: artifact PKGfabczXaMqpue9YNsgX4 (Seyhun "Yap").
- useEnMic analizcisi ortak ölçere bağlanır (`setMeter`); sessizlik bekçisi: konuştuktan sonra 2 sn sessizlik → gönderir (onLong); hiç konuşmazsa 8 sn sonra kapanır, "Sesini duyamadım".

## Sıradaki işler
- Telefonda dene: sessizlik eşiği (LOUD 0,12) gürültülü ortamda erken/geç durabilir; gerekirse ayarla.

## Nerede kaldım
- İngilizce mikrofonu (useEnMic: Örnekler, Hatırla, Konuş) basınca bekliyordu: okumadan sonra 0,6 sn bekleme + her basışta mikrofonun sıfırdan açılması.
- Seyhun mikrofonun hazırda beklemesini istemedi ("Kapalı kalsın, hızlansın"). Okumadan sonraki bekleme İngilizce'de 0,25 sn'ye indi (SETTLE_MS); ses gelmezse deadCheck bir kez yeniden açar.
- Telefonda denenmedi.

## Sıradaki işler
- Telefonda dene: cümle okunduktan hemen sonra basınca ses alınıyor mu. Alınmıyorsa SETTLE_MS'i 400'e çıkar.

## Asistan
- İngilizce mikrofonu hazırda bekletilmez (Seyhun 2026-11-30); her basışta açılıp kapanır.

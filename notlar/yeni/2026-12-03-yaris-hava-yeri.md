## Nerede kaldım
Yarış sayfasının havasına "Hava yeri" satırı eklendi (RaceWx.jsx RaceSahneWx + yeni RacePlace.jsx): satır gösterilen yeri yazar, "Değiştir" ya da yer ilçeden tahmin edildiyse limon "Yeri seç" düğmesi alttan pencere açar: aday yerler (yarış alanı, ilanın yeri, ilçe, il), yazarak arama (Open-Meteo konum arama) ve "Konumumu kullan" (telefon konumu, adı pointName ile). Seçim yarışa kaydedilir (`spot`, saveRaceSpot) ve hava o yere geçer. Yer sırası (raceWeather.racePlace): spot › Çevre'deki yarış alanı › ilanın yeri (notice.venue) › ilçe › il. raceHome.wxOf de notice.venue'yu alıyor (ana sayfa ile aynı yer).

## Sıradaki işler
- Telefonda deneme (denenmedi); orgId RaceEditor'dan RaceDayTop ve RaceSahneWx'e geçiyor.
- Sesle yer seçme (asistan görevi) yok; istenirse eklenir.

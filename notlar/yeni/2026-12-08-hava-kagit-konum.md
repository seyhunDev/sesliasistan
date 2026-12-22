## Nerede kaldım
Hava kâğıt görünümüne geçti (örnek https://claude.ai/artifact/8scn6LYxRJhbb6Hp5sX6RC, Seyhun "Hepsini yap"). Yeni ortak `src/features/weather/HavaKutu.jsx` (+ havaKagit.css): "Konumun · yer" + Değiştir, ölçülen/tahmin büyük ince rakam, ortak WindChart, tek satır yağış. Ana sayfada TÜM hesap türleri (ana hesap, normal, sporcu telefon + iPad) aynı kutuyu kullanır (eski KgHava, SahneHava, sporcu tek satır hava kalktı); Hava sayfası (WeatherTop) da.
Konum modu (weather.js): varsayılan otomatik; `refreshAutoPlace` cihaz konumunu alır, kayıtlı yerden >5 km uzaksa günceller (açılışta ve öne gelince, 2 dk'da bir en çok; izin yoksa son yer). Yer elle seçilince `setPlace(p, false)` sabit kalır ve profile `weatherPlace` yazılır; `goAutoPlace` ("Konumumu kullan") otomatiğe döner, profilde `{auto:true}`. Eski profildeki (auto alanı yok) yerler yok sayılır. Hava yeri penceresi `PlacePicker.jsx` (Konumumu kullan, arama, son seçilenler `sa-place-recent`). `pointName` artık weather.js'te (RegionMap yeniden dışa aktarır).
Yarış havası: ortak yarış sayfasına (/races/[id], kulüp ve antrenör) RaceSahneWx eklendi; yarış havası paneli (.rsh-wx .sh-wxp) kâğıt renklerine geçti.

## Sıradaki işler
- Telefonda ve iPad'de deneme (denenmedi); konum izni ilk açılışta sorulur.
- Sporcu telefonunda hava artık selamın hemen altında (`.sp .sh-ipwx` order -1).
- Yarış detayındaki gün şeridi / Harita kutusu kâğıtta gözle kontrol edilmeli.

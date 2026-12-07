## Nerede kaldım
- Yarış Yönet › Yönet 2. parça (örnek QVia27LPjHMCPg8NPLa8vk "Yap"): kareye ya da haritada tekneye dokununca alt panel o sporcuya geçer (Konuş, Ceza, Sarı bayrak, Dönüş; uygulamada değilse Uygulamaya ekle; adına dokununca bugünkü grubu; ✕ Hepsi'ne döner).
- Hepsi panelinde Ceza yerine Mesaj (grubun kanaldaki sporcularına). Konuş artık sayfadan çıkmaz: kayıt şeridi (Bitir / Vazgeç), hedef grup ya da seçili sporcu.
- Kareler | Harita: TekneMap yalnız grubun kanaldaki tekneleri; TekneMap'e onTap eklendi.
- Canlı katman Antrenmanı yönet ile aynı (src/features/yarisYonet/useSaha.js: bilgi kanalı, bilgiTekne, sendSes parça parça, sendMsg, setCeza). Sporcu yelken numarasıyla eşlenir. Sarı bayrak = bilgi cezası "sb" (sporcu ekranında "Sarı bayrak · 2 ceza dönüşü"); yarış sonuç ceza kodlarına girmez. Kanal kapalıysa uyarıda "Kanalı aç".
## Sıradaki işler
- Telefonda deneme. Yarış Takip (diğer antrenörler, sporcular), sporcu yarış ekranı.
- Ara (Seyhun 2026-12-07): Kareler ve Harita üstünde arama kutusu; numara, ad ya da kulüp; bugünkü tüm gruplarda arar, bulunanlar karede ve haritada kalır.
- Ayarlar (Seyhun 2026-12-07): seçili grubun satırında "Ayarlar": süre (her zaman değiştirilir; önceden yalnız sırada/durmuşken görünüyordu), hazırlık bayrağı, Tehir, Abandone, X, Genel geri çağırma, Dönüş, Bitiş, Mesaj; geri sayımda Baştan başlat, İptal. Alttaki Hepsi işlem alanı kalktı, yerine tek "Hepsiyle konuş". Seçili sporcu paneli aynı.
- Denemeleri sil: "Hepsini sil" (sporcu listesi, gruplar, startlar, cezalar, sonuçlar) ve "Sporcu listesini sil" (roundsStore dropEntries). Havuzdan yalnız bu yarıştan gelen, bağlanmamış kayıtlar düşer (/api/havuz op yarisSil).
- Süre düzeltmesi: duran sayaç Countdown'da bu telefonda saklanan seçili süreyle (sa-sayac-dk) açılıyordu, Ayarlar'daki seçim o yüzden geri dönüyordu; Ayarlar artık seçimi de saklar (Countdown keepDur). Seçenekler 1, 2, 3, 4, 5, 10 dk.
- Ayarlar › Kanal: açıksa "Açık · n sporcu · ad" + Kapat (onaylı), kapalıysa "Kanalı aç".

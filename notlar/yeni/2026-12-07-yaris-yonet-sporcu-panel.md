## Nerede kaldım
- Yarış Yönet › Yönet 2. parça (örnek QVia27LPjHMCPg8NPLa8vk "Yap"): kareye ya da haritada tekneye dokununca alt panel o sporcuya geçer (Konuş, Ceza, Sarı bayrak, Dönüş; uygulamada değilse Uygulamaya ekle; adına dokununca bugünkü grubu; ✕ Hepsi'ne döner).
- Hepsi panelinde Ceza yerine Mesaj (grubun kanaldaki sporcularına). Konuş artık sayfadan çıkmaz: kayıt şeridi (Bitir / Vazgeç), hedef grup ya da seçili sporcu.
- Kareler | Harita: TekneMap yalnız grubun kanaldaki tekneleri; TekneMap'e onTap eklendi.
- Canlı katman Antrenmanı yönet ile aynı (src/features/yarisYonet/useSaha.js: bilgi kanalı, bilgiTekne, sendSes parça parça, sendMsg, setCeza). Sporcu yelken numarasıyla eşlenir. Sarı bayrak = bilgi cezası "sb" (sporcu ekranında "Sarı bayrak · 2 ceza dönüşü"); yarış sonuç ceza kodlarına girmez. Kanal kapalıysa uyarıda "Kanalı aç".
## Sıradaki işler
- Telefonda deneme. Yarış Takip (diğer antrenörler, sporcular), sporcu yarış ekranı.
- Ara (Seyhun 2026-12-07): Kareler ve Harita üstünde arama kutusu; numara, ad ya da kulüp; bugünkü tüm gruplarda arar, bulunanlar karede ve haritada kalır.

## Nerede kaldım
- Seyhun 2026-12-17: Takvim, Yoklama, Hava (örnek https://claude.ai/artifact/731rrT9z2rqzRT1ScXzWEX "Yap") ve ardından Hesaplar, Aidatlar, Yarışlar, yarış detay, Ayarlar, ☰ Menü ana sayfanın deniz diline geçti.
- Ortak dosya `src/app/deniz-sayfa.css` (layout'ta kagit-sayfa.css'ten sonra): sayfa main'ine `dz dzp` sınıfı verilir; zemin html'de üstten tek renk geçiş (#1c3463 → #0d3552 → #0b1424), cam kutular, beyaz yazı, vurgu turuncu #ff6b4a.
- Kâğıt dosyalarındaki (kagit-sayfa.css, kagit.css, calKagit.css, havaKagit.css, raceDetayKagit.css) renkler artık `var(--k-*, kâğıt rengi)`; deniz sayfasında bu değişkenler koyuya döner. Kâğıt sayfalar aynen kalır.
- Alt çubuk / iPad sol menü koyu kuralları deniz.css'ten deniz-sayfa.css'e taşındı (body:has(main.dz)).
- Hava tablosu tone="dark" (ortak HourTable, veri mantığı aynı). Telefonda denenmedi; Hesaplar (/mail) yalnız kod olarak (test hesabında açılmadı).

## Sıradaki işler
- Diğer sayfalar da aynı yolla: main'e `dz dzp` ekle, gerekirse deniz-sayfa.css'e sayfa kuralı.
- Normal, kulüp, sporcu ana sayfaları deniz diline.

## Nerede kaldım
Rüzgâr grafiklerinin ölçeği her gün kendi en sert sağanağına göre değişiyordu (WxPanel.WindChart: max(20, gün sağanağı)+3; HourTable.WindChart: max(10, ...)×1.1). 15 kn sakin günde yüksek, fırtınalı günde alçak çiziliyordu; iki grafik de birbirinden farklıydı. Artık `windTop(w)` (weather.js): tüm günlerin 06–24 en sert sağanağı (en az 20 kn), `maxKn` ile WxPanel.WindChart, HourTable ve SahneHome'a veriliyor.

## Sıradaki işler
- Telefonda kontrol (denenmedi). Yarış detayı ve canlı yayın tablosu `maxKn` vermiyor (kendi günü ölçeği kalır).

## Ek (2026-11-29, ana sayfa ekran görüntüsü)
Grafik doğruydu: 12–15 bloğunun etiketi ölçülen ("5–12") gösterirken çizgi 13'teki tahmin tepesini (≈18–39) çiziyordu. Şimdi içinde bulunulan blokta ölçülen + kalan saatlerin tahmini birlikte gösterilir (tahmin renginde). windTop yalnız bugünden itibaren günlere bakar.

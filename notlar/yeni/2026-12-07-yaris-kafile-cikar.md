## Nerede kaldım

- Seyhun 2026-12-07 (kulüp hesabı): yarışa sporcu ekle/çıkar olmuyor, bazı sporcular kendiliğinden ekli geliyor. Kendiliğinden gelenler: yarışın ortak sonuç/grup listelerinden adı eşleşen kulüp sporcuları (sharedRaces.pullSheets, resultsImport) athleteIds'e ekleniyordu; çıkarılan da yeni liste gelince geri geliyordu.
- Düzeltme: races.cikan (elle çıkarılanlar); liste bunları yeniden eklemez, Sporcu seç'te yeniden işaretlenince cikan'dan düşer. Sporcu seç penceresinde seçililer en üstte (açılışta sıralanır). Kafile satırında listeden gelen sporcuda "Yarış listesinden".

## Sıradaki işler

- Yarış testleri 496/535, temel dal ile aynı (canlı yayın testleri önceden kırmızı).

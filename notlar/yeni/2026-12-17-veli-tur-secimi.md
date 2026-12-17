## Nerede kaldım
- Takvim › PDF hazırla'da "Takvimde" çipleri: Antrenman, Yarış, Kamp, Toplantı, Tatil (Seyhun 2026-12-17: "kampı çıkarırsam kamplar gösterilmesin, canlı linkte de"). Kapatılan tür PDF'e (telefon + A4) ve canlı takvime girmez. Tatil kapalıysa resmi tatiller de gösterilmez.
- Seçim cihazda (sa-veli-takvim.hide) ve link varsa sunucuda: api/veli-takvim POST {action:"hide"} → veliTakvim/{token}.hide (link yoksa oluşturmaz); "save" de hide yazar. GET liveCalendar({hide}).
- Kod: lib/veliTakvimi.js SHOW_KINDS / cleanHide / shownEvents, monthOf(..., { noHol }).
- Site sayfası takvim.html: Tatil lejantı yalnız tatil varsa (talimat artifact'i yenilendi).

## Sıradaki işler
- Tanıtım sorusu.

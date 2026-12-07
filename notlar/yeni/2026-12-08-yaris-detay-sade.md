## Nerede kaldım

- Yarış detayı sade (Seyhun 2026-12-07 "çok karışık, çok tekrar var, sporcuya tıklanınca ekleme çıkarma anlaşılmıyor"; örnek https://claude.ai/artifact/MA1rzRVH3aVuvk5vT7w1fz "Yap"):
  - Sekme kutuları (Takip, Hazırlık, Sporcu, Belgeler) ve koyu yarış kartı kalktı; tek sayfa: Sporcular, Yapılacaklar | Evrak, Yolculuk (+Bütçe), Yarış (Hava, Takip, Belgeler, Plan, Instagram, Talimat, Not).
  - Üst kâğıt başlık (raceUi.RaceTitle): tarih · yer (yarış günü "Yarışta · N. gün"), ince büyük ad, kalan gün · sınıflar. Yarış günü altında Bugün (dayStats satırları) ve RaceDayTop.
  - Sporcular başlığında sayı ve "Ekle / çıkar"; ilk 4 sporcu, gerisi "N sporcu daha". Kafile penceresi (Pick): Kafilede (Çıkar) ve Diğer sporcular (Ekle).
  - Evrak: durum satırı ve Eksikler görünür; belge seçimi, ayarlar, eklenen evrak "Belgeler ve ayarlar" satırının altında (kapalı).
  - Hava yarıştan önce Yarış › Hava satırında açılır; sitesi bağlı yarışta Takip/Belgeler Yarış'ta satır (yarış günü Takip açık gelir).
  - Eski ?sec= ve "Evraka git" gibi bağlantılar o bölüme kayar (tab artık kayma hedefi).
  - CSS raceDetayKagit.css (main.rsk); iPad/Mac ≥48rem üst tam genişlik, bölümler iki sütun. Sol sabit sütun (split) bu sayfada yok.
- Emülatörle telefon, iPad, yarış günü ve Kafile penceresi açıldı, sayfa hatası yok.

## Sıradaki işler

- Telefonda dene.

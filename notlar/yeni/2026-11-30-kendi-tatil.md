## Nerede kaldım

- Kendi tatil dönemin (Seyhun 2026-11-30, ör. yarıyıl tatili 3–15 Şubat): yeni plan penceresinde "Tatil" türü (kırmızı, Başlar/Biter). Takvimde, toplu antrenmanda ve veli takvimi PDF'inde resmi tatil gibi sayılır.
- Kod: `lib/tatiller.js` `setOwnHolidays` / `isHolidayPlan` (DataProvider `view` her plan değişiminde verir); `holidayOn` kendi tatilde `own: true` döner, resmi tatille aynı güne düşerse adlar birleşir.
- Takvimde tatil plan olarak listede görünür (açıp düzenle/sil); ayrı "tatil" satırı çıkmaz. O günlere antrenman tek tek ya da toplu ("tatillerde de") eklenir; o günün antrenmanı açılıp düzenlenir ya da silinir (zaten vardı).
- Sesle: "3 Şubat'tan 15 Şubat'a kadar yarıyıl tatili ekle" (rules.js `rng2` aralık; yapay zeka kategorisi Tatil).

## Sıradaki işler

- Telefonda deneme yapılmadı.

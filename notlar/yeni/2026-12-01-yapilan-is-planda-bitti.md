## Nerede kaldım
- Yarış detayında Yapıldı denen işin son tarih planı ("Yarış adı: iş", Plana ekle ile eklenen) artık bitti sayılır; takvimde ve ana sayfada yapılacak olarak görünmez (Seyhun 2026-12-01). Kural tek yerde: `raceLinks.racePlanSync` (doneOf = `races.doneFor`). Yapıldı geri alınınca yalnız yarışın kapattığı plan (`doneFrom: "race"`) yeniden açılır; elle Bitti denen plan dokunulmaz.
- Önceden Yapıldı denmiş işler: Yarışlar sayfası ana hesapta açılınca bir kez düzeltilir (aynı tarama, tarih düzeltmesiyle birlikte).

## Sıradaki işler
- Telefonda denenmedi.

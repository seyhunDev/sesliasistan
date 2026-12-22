## Nerede kaldım
- globals.css'teki eski tema katmanlarından (sahne-pg, sahne pencere tonu, navy, acik, calm, grouped, fit-dark, vl-sm) 61 kural silindi, görünüm değişmez.
- Doğrulama: emülatör + next dev üzerinde ana hesap ve sporcu, telefon ve iPad boyunda bütün sayfalar eski/yeni CSS ile açılıp her öğenin hesaplanmış stili karşılaştırıldı; silinen kurallardan hiçbiri bir farka yol açmadı.
- Hâlâ iş gören 14 kural kaldı: iPad sol menü (.navy, .sidenav.navy), Antrenman günlüğü (main.navy), Hava zemini (main.acik), Fitness (fit-dark), Planlar kartı (sahne-pg .ck-plan), sahne-pg zemini, .navy.sahne pencereler, .sahne .btn.

## Sıradaki işler
- Kalan 14 kural sayfaları kendi sınıflarına (dz/dzp) taşıyınca silinebilir; her taşımada aynı karşılaştırma yapılmalı.
- scripts/css/olu-kurallar.mjs main'de 6 yeni ölü kural gösteriyor (sonraki PR'lardan); ayrıca temizlenebilir.

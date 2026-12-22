## Nerede kaldım
- Yapı temizliği 1. adım (Seyhun 2026-12-22 "1 ve 2'yi yapmaya başla"; görünüm değişmez): CSS'te hiçbir öğeye uyamayan 1.250 kural ve 52 seçici silindi (8.306 → 6.881 satır; en çok globals.css, bilgi.css, liveScreen/sahne.css, training/trainLive.css). Ölçüt: kuralın sınıflarından biri kodun hiçbir yerinde geçmiyor (`scripts/css/olu-kurallar.mjs`, tekrar çalıştırılabilir). Derleme geçti; yerel testlerde kalan 40 hata bu değişiklikten önce de aynıydı.

## Sıradaki işler
1. Tema katmanlarını tek Deniz temeline indirmek (sahne-pg / kg / dz dzp üst üste): görsel karşılaştırmayla, sayfa grubu sayfa grubu.
2. Dev dosyaları bölmek: LiveScreen.jsx, RaceEditor.jsx, BilgiAdmin.jsx.

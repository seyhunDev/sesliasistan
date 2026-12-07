## Nerede kaldım
- Yönet › Günü başlat'ta "Otomatik katılım · n/m sporcu" satırı (Seyhun 2026-12-07, örnek https://claude.ai/artifact/4u9mwDpGhjhbj7DJkxH82e): uygulamayı kullanan sporcular (orgs/{org}/athleteAtt), başta hepsi seçili; çıkarılanlar bu cihazda (localStorage sa-oto-yok) kalır. Başlatınca kanal açılmadan önce orgs/{org}/bilgi/oto = { kanal, yok: [uid] } yazılır (ayrı belge, herkese açık ekran linkine kopyalanmaz). Sporcu ana sayfası (OtoKatil.jsx) "yok"taysa geri sayım çıkmaz; Katıl kartı yine durur.
- Kod: YonetParts.jsx DayStart (.bzy-oto, .bzy-otor), bilgiStore.js (useOtoSporcular, setOtoKanal, openKanal/reopenKanal before), bilgi.css.

## Sıradaki işler
- Telefonda denenmedi.

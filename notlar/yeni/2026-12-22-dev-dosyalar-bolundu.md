## Nerede kaldım
- Yapı temizliği 2. adım (Seyhun 2026-12-22 "1 ve 2'yi yapmaya başla"; davranış değişmez, kod yalnız taşındı): üç dev dosya bölündü.
  - `liveScreen/LiveScreen.jsx` 3.395 → 294 satır: `liveYardim.jsx` (yardımcılar, kancalar, küçük parçalar), `liveSonuclar.jsx` (Ranking, Overall, Races, FullList), `liveRuzgar.jsx` (rüzgâr grafik ve kartları), `sahneParcalar.jsx` (ScTop…ScGroup, sayfalama), `sahneEkranlar.jsx` (Sc01–Sc06, ScClock, parkur seçimi), `sahneGorunum.jsx` (ScView, Sahne).
  - `athletes/RaceEditor.jsx` 2.274 → 1.388: `raceEditorOrtak.jsx` (yardımcılar, Row/Group/Pair…), `RaceEditorParcalar.jsx` (Pick, DocFields, RaceDone, SharedPick), `RaceBolumler.jsx` (Evrak, Sporcular, Yarış, Yolculuk bölümleri; durum RaceEditor'da kalır, prop ile gelir).
  - `bilgi/BilgiAdmin.jsx` 1.805 → 790: `YonetParkur.jsx`, `useGelenPlay.js`, `yonetOrtak.jsx` (IC/Ic, saat yardımcıları), `YonetKareler.jsx` (kareler, ceza, sporcu penceresi, son gönderilen), `YonetListeler.jsx`, `YonetPencereler.jsx` (Hava, yarış pencereleri, kanal), `YonetSaat.jsx` (süre paneli).
- Dışarıya açık adlar aynı dosyadan yeniden dışa verildi (`sessionsOf`, `PRE_KEY`, `Sea`…), başka dosyada değişiklik yok. Kaynak metnine bakan testler (elle.mjs, yaris.mjs) bölünen dosyaların hepsini birlikte okur. Derleme geçti; yerel testlerde 40 hata önceden de aynıydı.

## Sıradaki işler
1. Tema katmanlarını (sahne-pg / kg / dz dzp) görsel karşılaştırmayla tek Deniz temeline indirmek.

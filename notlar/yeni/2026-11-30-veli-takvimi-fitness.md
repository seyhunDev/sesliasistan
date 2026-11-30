## Nerede kaldım

- Veli takvimi PDF'ine fitness programı eklendi (Takvim › PDF hazırla › "Fitness programı" › Ekle). Hazır programlardan biri seçilir (`useOrtak().hazir`).
- Her gün için Ana / Yardımcı / — seçimi (gün düğmesine dokununca döner). Varsayılan: "Yelken sonrası" günleri yardımcı, diğerleri ana.
- PDF (telefon + A4): ana günde hücre açık şeftali, antrenman köşede küçük kare olarak görünür; yardımcı günde köşede turuncu dambıl işareti. Altta "Fitness · program adı" hafta düzeni.
- Sesle: "veli takvimine fitness programını ekle" (parentsCommand `fitness`).
- Veri: `lib/veliTakvimi.js` fitWeek / fitDay / fitLines / fitSpan / fitDefault.

## Sıradaki işler

- Telefonda deneme yapılmadı.

## Tasarım

- Fitness rengi yarış turuncusundan ayrı: ana gün şeftali zemin (FITBG), işaret koyu turuncu (FIT).

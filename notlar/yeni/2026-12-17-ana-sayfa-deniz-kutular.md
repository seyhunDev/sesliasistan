## Nerede kaldım
- Ana hesap ana sayfası yeni "Deniz + kutular" görünümünde (Seyhun 2026-12-17, örnek https://claude.ai/artifact/8CXPsGMkAKhEoQ8T5uvk9R, A+C seçildi, "Tam bir ana sayfa yapılsın").
- `src/features/home/DenizHome.jsx` (Deniz) + `deniz.css`; OwnerSahne artık bunu çizer (SahneFrame `dz`). Normal kullanıcı, kulüp ve sporcu eski kâğıt düzeninde.
- Üst bant canlı deniz (SeaCanvas): dalga ve rüzgâr çizgileri gerçek rüzgârla (kn, yön), gökyüzü saate göre (gece/sabah/öğle/akşam); ~30 kare/sn, görünmezken durur, hareket azaltılmışsa tek kare.
- Büyük rüzgâr rakamı → Hava. Günün tek işi useSimdi (Başlat turuncu). Kutular: Bugün, Bekleyen, Yoklama, Fitness, Aidat (dolan halka), Sıradaki yarış/Takipte, Hesaplar, Uygulamalar. Ana hesaba özel eski Kokpit/AttTile/DuesTile/MoneyTile SahneHome'dan çıktı (DenizHome'da).
- Telefonda test edilmedi.

## Sıradaki işler
- Seyhun telefonda/iPad'de baktıktan sonra düzeltmeler; sonra sırayla normal kullanıcı, kulüp, sporcu ana sayfaları aynı dile.
- Tanıtım: ana sayfa sahnesinin güncellenmesi için Seyhun'a sorulacak.

## Tasarım
- Ana sayfa dili: üstte canlı deniz, altında derin deniz zemini (#0d3552 → #0b1424), buzlu cam kutular, beyaz yazı, ince büyük rakamlar, tek aksiyon rengi turuncu #ff6b4a. Alt çubuk ve iPad sol menüsü bu sayfada koyu cam.

## Düzeltme (2026-12-17, Seyhun'un telefon ekranı)
- Rüzgâr rakamının sağında günün rüzgâr grafiği (MiniRuzgar: 06–24, beyaz tahmin + alan, noktalı sağanak, turuncu ölçülen, kesik şimdi çizgisi; dokununca Hava). Büyük rakam son 2 saatte ölçüm varsa ölçülenden.
- Ufuk ve bant sonu yumuşak (gökyüzü renginden denize geçiş, pus bandı, uzun koyulaşma); kutular bulanıktan netleşerek gelir.
- Tekrar yok: plan yokken günün işi kartı çıkmaz (Bugün kutusu "Plan yok +" der); kartta gösterilen plan Bugün listesinde yok, başka plan kalmazsa Bugün kutusu da yok.

## Tekne kaldırıldı (2026-12-17)
- Seyhun "yelkene özel animasyona gerek yok": deniz bandında tekne yok; dalga, rüzgâr çizgileri, gökyüzü geçişi kaldı.

## Hava satırı (2026-12-17)
- "hamle" yerine "sağanak" (ana sayfa ve Şimdi uyarısı). Yön ve sağanak rakamın altında küçük iki satır; grafiğin arka planı yok.

## Gökyüzü ve planlar (2026-12-17 akşam)
- Gökyüzü gerçek gün doğumu/batımına (hava saatlerindeki day) ve buluta (kod >= 3) bağlı: gece lacivert + sönük yıldız, gündüz mavi, bulutluda gri-mavi + kayan bulut; doğum/batımda yumuşak mor-mavi; güneş ve turuncu yok.
- Günün işi ve diğer planlar kutusuz, üst bölümün içinde (iPad sağ sütun). Plan yoksa hiçbir şey çıkmaz (Bugün kutusu kalktı).

## Üst bölüm tek renk geçiş (Seyhun 2026-12-17)
- Üst bant artık tek renk geçiş: gökyüzü rengi (saate/buluta göre) → koyu deniz #0d3552. Ufuk, deniz dolgusu, dalgalar, pus bandı, üst gölge ve alt solma kaldırıldı (beyazımsı şerit buradan geliyordu). Yıldız, bulut ve rüzgâr çizgileri duruyor; yazılar beyaz.

## Nerede kaldım

- Günü başlat, geçmiş günler (Seyhun 2026-12-14): gün değişince açık kanal (antrenman/yarış günü) kendiliğinden biter. `lib/bilgi.js` dayKey + kanalStale; kanalLive başka günde başlamış kanalı kapalı sayar (sporcu ekranı, ana sayfa Katıl). Yönet açılınca `BilgiAdmin` dünden açık kalan kanalı closeKanal ile kapatır ("Kapalı" süre seçili olsa da).
- `YonetParts` DayStart: bugün → Başlat ya da (bugünün kaydı varsa) Devam et + İzle. Başka gün → kayıt varsa yalnız İzle, yoksa "Kayıt yok"; süre ve otomatik katılım yalnız bugün görünür. Bitir açık gün ekranının üst çubuğunda.
- Günler listesi (`BilgiIz` KanalList): "Tekrar aç" yalnız bugünün kaydında.
- Telefonda denenmedi.

## Sıradaki işler

- Tanıtımda Günü başlat görünüyorsa güncellensin mi Seyhun'a soruldu.

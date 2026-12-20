## Nerede kaldım

- Sporcu kendi hesabında yoklamasını göremiyordu (Seyhun 2026-12-20). Sebep: sporcu yalnız yoklamanın kopyasını (`orgs/{org}/athleteAtt/{uid}`) okuyordu; kopya yalnız ana hesabın telefonundan yazılıyordu (Sporcular sayfası açılınca ya da yoklama alınınca) ve yalnız sporcu kartına bağlı (`members.athleteId`) hesaplar için. Kopya hiç yazılmamışsa ya da hesap karta bağlı değilse sporcu "Henüz yoklama bilgisi yok" görüyordu (emülatörde eski kodla tekrarlandı).
- Düzeltme: yeni `/api/yoklamam` (src/app/api/yoklamam/route.js) yoklamayı doğrudan sporcu kartından okur; bağ yoksa aynı adlı, başka kişiye bağlı olmayan tek kartı bağlar; kopyayı tazeler (Yarışlarım ve tekne ekranı da kopyayı okur). Veli için kişi kaydındaki çocuklar + kopyada bağlı olanlar. `useMyAttendance` önce kopyayı, sonra sunucu cevabını gösterir; sunucuya ulaşılamazsa kopya kalır.
- Kurallar değişmedi. Telefonda denenmedi.

## Sıradaki işler

- Adı sporcu kartındakinden farklı yazılmış hesaplar (ör. yalnız ad) otomatik bağlanmaz; onlar Kişiler'den karta bağlanmalı.

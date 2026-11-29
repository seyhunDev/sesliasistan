## Nerede kaldım

- Kontrol listesi bölüm 4 "Kulüp ve sporcular" bitti. `npm run test:yeni-kullanici` adım 19: 10 kulüp sayfası açılır ve yana kaymaz; yoklama (Geldi/Yok, yenileyince durur); sporcu ayrıntısında devam; sporcuyu düzenle-kaydet; aidat ödemesi; envanter; sporcu Yoklamam ve veli yoklaması aynı kaydı görür. 144/144.
- Düzeltme: yeni hesapta Envanter ikişer tane "Yelken Kulübü" ve "Normal" açıyordu (aynı anda iki okuma). Hazır envanterler artık sabit belge adıyla (`hazir-club`, `hazir-normal`) ve "yoksa yaz" işlemiyle açılır; aynı anda gelen okumalar tek işi paylaşır (`src/features/inventory/inventory.js`).
- Düzeltme: veli hesabı Sporcular › Uygulamaya ekle dışında açılınca (ör. /api/staff children) veli çocuğun yoklamasını göremiyordu (athleteAtt.parents boş). Sporcular sayfası artık velileri kişilerden (children) yeniden bulup yazar (`src/app/(app)/athletes/page.jsx`).

## Sıradaki işler

- Kontrol listesi bölüm 5 Para (p1–p4).
- Eski hesaplarda çift envanter kalmış olabilir: Envanter › ⋯ ile fazlası silinir.

## Nerede kaldım
- Yarışta çekili bayraklar sporcu, kulüp ve antrenörde görünüyor (Seyhun 2026-12-08 "teyir çekildiyse ya da diğer bayraklar çekildiyse hem sporcuda hem kulüpte hem antrenörde göstermeliyiz").
- `lib/raceLive.js` `liveFlags(plan, starts, rounds, today)`: genel Tehir (AP, AP/A, AP/H), genel tehir yoksa grup tehirleri, o gün gösterilen sinyal (plan.sig), her grubun son startı Genel geri çağırma / Abandone ise ilgili bayrak.
- `/api/canli?id=&sure=1` artık `flags` da döner; sporcu/veli tekne ekranı (`/bilgi?yaris=`) üstte bayrak şeridi (`Bayraklar` `bf-bz`).
- Antrenör/kulüp `/yaris/izle` sürenin altında bayrak satırı. Ortak parça `features/yarisYonet/Bayraklar.jsx` + `bayraklar.css`.
## Sıradaki işler
- Telefonda denenmedi.

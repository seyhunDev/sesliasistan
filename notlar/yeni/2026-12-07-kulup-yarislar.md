## Nerede kaldım

- Kulüp hesabında Yarışlar (Seyhun 2026-12-07, örnek https://claude.ai/artifact/Cu6gXLj8iK3pEXNSKLJyou "Yap"):
  - Menüdeki Yarışlar sporcu yetkisi olan hesapta her zaman /athletes/races; /races (Yarış takvimi) kulüpte /athletes/races'e döner, + Yarış düğmesi kalktı.
  - Liste: kulübün yarışları + başka kulüplerin herkese açık yarışları (lib/sharedRace.js othersOf; altında yer · açan kulüp, dokununca /races/{id}). Sıradaki yalnız kulübün yarışı. "Yarış takvimi" satırı kalktı.
  - + penceresi kulüpte Talimatla · Elle; TFF'den seç yalnız Velora ana hesabında (RaceAddSheet site).
  - Yarışın ⋯ menüsünde "Herkese açık" anahtarı (races.js gizli). Yeni yarış gizli başlar; alanı olmayan eski yarışlar açık kalır (Seyhun kararı "Açık kalsın"). Gizli yarış ortağa açılmaz; açıkken gizlenirse ortak belgede hidden: true, listelerden düşer (loadSharedAll, loadSharedList; Velora yönetimi Kulüpler hepsini görür).
  - Liste sayfası kâğıt görünüm (raceListSahne.css sonu, yalnız main.rsl): büyük ince "Yarışlar", sayılar, açık Sıradaki kartı ("Herkese açık" etiketi), satırlar tek kartta.
- Firestore kuralı değişmedi.

## Sıradaki işler

- Telefonda dene: kulüp hesabında Yarışlar, + penceresi, ⋯ Herkese açık.

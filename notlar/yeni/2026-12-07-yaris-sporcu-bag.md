## Nerede kaldım
- Yarış ↔ sporcu bağı İSİMLE (Seyhun 2026-12-07 "numaraları değil ismi önemli, sporcuda kod, sürekli tarama yok, çakışmasın"):
  - Kayıt listesi her kaydedilince (roundsStore saveEntries/dropEntries → /api/yaris-bagla; sunucuda raceSiteTake takeList, raceSiteSync mergeSite) lib/server/yarisBag.js listedeki adları kulübün sporcularıyla (studentName, lib/havuz nameKey) eşler → orgs/{org}/races/{id}.listeIds.
  - Elle kayıt athleteIds (izin yazısı, yolculuk) AYRI; listeIds ona hiç dokunmaz.
  - /api/my-races athleteIds + listeIds → Yarışlarım; sporcu ana sayfası "Canlı · İzle" = takibe açık yarışlardan yalnız Yarışlarım'dakiler (SporcuHome SporcuTakip). /api/canli sail filtresi kaldırıldı.
  - Yarış Yönet "uygulamada / Uygulamaya ekle" ad ile (byName); eski liste için sayfa açılınca listeIds yoksa bir kez bağla.
  - lib/havuz.js import'u göreli (./club.js) yapıldı (Netlify fonksiyonu paketlenebilsin).
## Sıradaki işler
- Telefonda dene: listede adı olan sporcu Yarışlarım'da ve takip açıkken ana sayfada görür.
- Başka antrenörlerin sporcuları (başka kulüp alanı) için de bağ: havuz by eşlemesiyle; şimdilik yalnız yarışın sahibi kulüp.

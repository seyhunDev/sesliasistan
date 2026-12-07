## Nerede kaldım
- Yarış Yönet 1. parça (Seyhun 2026-12-07 üç model, örnek ShUFw9XykoA57ATaJ4VbUi "Yap"): /yaris?r=<yarış> (src/app/(app)/yaris, src/features/yarisYonet/YarisYonet.jsx + yaris.css). Yalnız ana hesap. Başlıkta yarış adı (birden çok yarışta dokununca seçim), ⋯ içinde Yayın ayarları ve Yarış sayfası.
- Sekmeler Sporcularım (yarışa kayıtlı kendi sporcuların + "Sporcularımla yönet" → /bilgi/yonet?yaris=) | Genel (kayıt listesi orgs/{org}/raceLive/{id}/entries/list; günün grupları groupsOn; grup şeridi + "+ Grup" (renk, sınıf, yarışmacı seç → saveGroups); satıra dokununca grup değiştir ve uygulama; Liste = EntriesView; Sonuçlar = /athletes/races/{id}/sonuclar). Veri yarış detayı/Yayın ile aynı.
- "Uygulamada": kayıttaki yelken no = sporcunun sailNo ve sporcuya bağlı hesaplı kişi. "+ Uygulamaya ekle": sporcu varsa AccessSheet; yoksa önce sporcu kaydı (status passive, raceClub; yoklama/aidata girmez) sonra AccessSheet.
- Girişler: yarış detayı ⋯ "Yayın" → "Yönet" (/yaris?r=); yarış günü üstteki Yönet hapı da /yaris; ana sayfa Kulüp'te "Yarış Yönet" satırı (yarış bugün ya da yarın, SahneHome YarisTile).

## Sıradaki işler
- 2: Genel'de start/süre/bayrak/ceza/dönüş/bitiş → raceLive (/canli). 3: Yarış Takip (diğer antrenörler). 4: Sporcu yarış ekranı + otomatik katılım. Yayın sayfasının kaldırılması koordinatörün sorusunda, dokunma.
- Telefonda denenmedi.

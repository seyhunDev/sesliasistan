## Nerede kaldım

- Canlı yayın kaldırma 1. adım (Seyhun 2026-12-07 "canlı yayınla alakalı sayfaları kaldıralım, her şey Yarış Yönet'e"; tarama sayfası https://claude.ai/artifact/3zvne2LyoZJ561eq1BtikE, "Hepsini yap").
- Silindi: Yayın sayfası (BroadcastPage, AthletesTab, DocsTab, broadcastStore, masa.css, tracking/TrackPanel), Ayarlar › Yayın (`/settings/yayin`, BroadcastStats), Ayarlar › Durum "Canlı yayın · 30 gün" kutusu, ölü Gauge.jsx ve PlaceWx.jsx. Yarış ⋯ menüsünde (multimedya) "Yayın" ve Yarış Yönet ⋯ "Yayın ayarları" kalktı.
- `/athletes/races/<id>/yayin` artık yalnız yönlendirme (Velora ana hesabı → `/yaris?r=`, öteki → yarış sayfası). Sayacın sahibi kimliği (`startFlow.yayinPath`) aynı kaldı; süre adası, YarisKontrol, LiveScreen ve RaceLive bu kimliği karşılaştırıyor, değiştirilmedi.
- Testler: Yayın sayfasını okuyan 61 kaynak denetimi (yaris.mjs, elle.mjs) silindi; YouTube denetimlerinden BroadcastPage parçaları çıkarıldı.
- Derleme geçti. Telefonda denenmedi.

## Sıradaki işler

- 2. PR: /canli içindeki ana hesap yönetimi (LiveStart, LiveMasa, LiveVideos), YouTube/video kaynakları (MyChannel, NearCams, SrcKey, srcLive, lib/youtube, api/youtube, api/yayin-durum, ytAuth), ziyaret sayma (useVisit, visitStats, api/canli-iz). Yarış Takip için /canli/<id> yalnız izleme kalır.
- 3. PR: menüde olmayan sayfaların adresle açılması (Admin sayfaları, Uzmanlar, Hesaplar, Testler…) yönlendirilir.
- Veri: yayın alanları (raceLive camBy, srcLive, stream, onAir, courseShow), orgs/*/yayinEkran, ytAuth, Netlify Blobs canli-iz; önce dışa aktarma.

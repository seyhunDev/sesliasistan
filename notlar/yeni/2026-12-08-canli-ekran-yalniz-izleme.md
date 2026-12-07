## Nerede kaldım

- Canlı yayın kaldırma 2. adım (Seyhun 2026-12-07 "Hepsini yap"): /canli/<yarış> artık yalnız izleme ekranı (Yarış Takip). Kalktı: ana hesabın Start penceresi (LiveStart), Yayın masası (LiveMasa, ekranAyar.css), Benim videolarım (LiveVideos), Benim | Yayın anahtarı, "Yayına ver / Yayına al / Yayından çıkar", kaynak ekleme ve kaynak ⋯, Ölçüm ekle, Sesle parkur (CourseTalk, courseWrite), sonuç yükleme "+".
- YouTube ve video kaynakları kalktı: MyChannel, NearCams, SrcKey, lib/youtube.js, lib/server/ytAuth.js, api/youtube (+callback), api/yayin-durum, lib/srcLive.js (raceLive.srcLive artık okunmaz/yazılmaz).
- Ziyaret sayma kalktı: useVisit, lib/visitStats.js, api/canli-iz; /api/canli silmede dropVisits yok.
- raceLiveStore'dan yalnız yayının yazdığı işlevler (saveEvre, saveShowTpl/loadShowTpl, saveEvreMan, savePin, saveOnAir, saveCamBy, saveSrcLive, loadStream) silindi. Okuma (watch) camBy/onAir/courseShow'u hâlâ okur: eski veri ekranda aynı görünür.
- Kalanlar (Yarış Yönet ve Takip kullanıyor): startFlow, PenSheet, courseVoice, liveActions, raceLive belgesi, /api/canli, canliEkran, LiveScreen izleme, sonuclar.jsx, tracking (BoatMap/BoatLive/BoatCtl).
- Testlerden silinen dosyaları okuyan denetimler çıkarıldı (ziyaret, YouTube, kaynak yayında grupları).
- Derleme geçti; /canli/ornek telefon ve iPad boyunda, uygulama içinden açılmış gibi denendi (Parkur, Sonuçlar, Program, Ekranda panelleri açılıyor, hata yok). Telefonda denenmedi.

## Sıradaki işler

- 3. PR: menüde olmayan sayfaların adresle açılması yönlendirilir.
- Veri: raceLive camBy, srcLive, stream, onAir, courseShow; orgs/*/yayinEkran; ytAuth; Netlify Blobs canli-iz. Önce dışa aktarma. Google hesabında Velora'nın YouTube izni kaldırılmalı.
- İzleme ekranındaki "Yayın kapalı / Yayınlar" yazıları ve sahne.css'teki eski masa/video stilleri sonra sadeleştirilebilir.

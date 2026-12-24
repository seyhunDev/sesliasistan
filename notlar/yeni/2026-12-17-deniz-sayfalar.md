## Nerede kaldım
- Seyhun 2026-12-17: Takvim, Yoklama, Hava (örnek https://claude.ai/artifact/731rrT9z2rqzRT1ScXzWEX "Yap") ve ardından Hesaplar, Aidatlar, Yarışlar, yarış detay, Ayarlar, ☰ Menü ana sayfanın deniz diline geçti.
- Ortak dosya `src/app/deniz-sayfa.css` (layout'ta kagit-sayfa.css'ten sonra): sayfa main'ine `dz dzp` sınıfı verilir; zemin html'de üstten tek renk geçiş (#1c3463 → #0d3552 → #0b1424), cam kutular, beyaz yazı, vurgu turuncu #ff6b4a.
- Kâğıt dosyalarındaki (kagit-sayfa.css, kagit.css, calKagit.css, havaKagit.css, raceDetayKagit.css) renkler artık `var(--k-*, kâğıt rengi)`; deniz sayfasında bu değişkenler koyuya döner. Kâğıt sayfalar aynen kalır.
- Alt çubuk / iPad sol menü koyu kuralları deniz.css'ten deniz-sayfa.css'e taşındı (body:has(main.dz)).
- Hava tablosu tone="dark" (ortak HourTable, veri mantığı aynı). Telefonda denenmedi; Hesaplar (/mail) yalnız kod olarak (test hesabında açılmadı).

## Sıradaki işler
- Diğer sayfalar da aynı yolla: main'e `dz dzp` ekle, gerekirse deniz-sayfa.css'e sayfa kuralı.
- Normal, kulüp, sporcu ana sayfaları deniz diline.

## 2. tur (Seyhun "hangi sayfalar kaldı, devam edelim")
- Kalan bütün `sahne-pg` / `fs` sayfalarına `dz dzp` eklendi (Notlar, Mesajlar, Sporcular, sporcu sayfası, Fitness menüsü, Planlar, Görevler, Ders programı, İngilizce menüsü, Etkinlikler, Doğum günleri, Ödemeler, Alışveriş, Kişiler, Envanter, admin, kulüp, paket vb.).
- Normal kullanıcı ana sayfası da DenizHome (NormalSahne → Deniz; Aidat kutusu yalnız ana hesap). Kulüp hesabı zaten ana hesap ana sayfasıydı.
- Sporcu/veli ana sayfası (SporcuHome) ve Yoklamam deniz zemininde; açık kareler cam.
- Bilerek koyu/ayrı kalan: antrenman oynatıcı, İngilizce çalışma, rüzgâr haritası, sporcu Fitness "A · Enerji", Antrenmanı yönet (tekne ekranı), Yarış Yönet / Yarış İzle, testler.

## 3. tur (Seyhun "gerekli olan sayfaları da değiştir, uygulamayla uyumlu olmalı")
- Antrenmanı yönet (BilgiAdmin .bzy-app) ve tekne ekranı (BilgiScreen .bz), Yarış Yönet / Yarış İzle: `dz dzp`; bilgi.css ve yarisYonet css renkleri var(--k-*). Kâğıt rgba(244,243,239,x) → rgba(var(--k-bg-rgb), x).
- Sporcu Fitness (af) ve İngilizce çalışma (navy fit-dark): dzp, limon vurgu turuncu. Antrenman oynatıcı .fs-root deniz zemini.
- Rüzgâr haritası harita olarak kalıyor.

## Görünüm hataları (Yönet + tekne ekranı)
- Antrenmanı yönet: üst çubuk, bağlı hapı, geri/⋯ düğmeleri koyu cam (bilgi.css rgba(var(--k-card-rgb)) + deniz-sayfa.css --frost); Hepsi karesi ve seçili süre --k-inv; kayıt şeridi ve ceza kutuları --k-redbg/--k-fill.
- Tekne ekranı pusulası: sensör yoksa GPS rotası (hareket hâlinde), o da yoksa ince "–" + "Pusula" (eski "---°" kalın bloklar kalktı). Küçük harita deniz görünümünde koyu.

## Ayarlar iPad + sayfa geçişi
- Ayarlar durum kutuları (Harcama, Açılış, Telefonda…, Durum.jsx .ayr-t) ve Paketim deniz görünümünde iç boşluklu cam kutu (kâğıttaki padding 0 kuralı kenara yapıştırıyordu).
- Geçiş takılması/garipliği: deniz sayfalarında .page-in saydamdı, kayan yeni sayfanın görüntüsü de saydam olunca ana sayfa (grafik) altından görünüyordu. .page-in artık html ile aynı deniz zeminini taşıyor (deniz-sayfa.css SAYFA GEÇİŞİ).

## Açılan pencereler (Sheet) deniz görünümünde
- Panel bg-card (= %7 beyaz) olduğu için arkadaki sayfa içinden okunuyordu. Sheet.jsx panele `sheet-panel` sınıfı; deniz-sayfa.css'te neredeyse opak koyu deniz (rgba(14,29,50,.96)) + blur(28px). İçteki kutular cam kalır.

## Ana sayfa animasyonları gerçekçi (örnek QL8poBRpiMA4XTcwyqomn8, "Yap")
- public/vitrin/sail/live.js (Velora dosyası): SailLive.sail = hazır senaryo gerçek hızda, hepsi Optimist, iz + "kn"; SailLive.yonet = orsa-pupa antrenmanı (start hattı, şamandıra, laylinelar, tramolada yavaşlama, salınan rüzgâr, "1302 · 3,6 kn"). Ekranda değilken durur.
- SailDay kare ve Vitrin YonetCard kare bunu kullanır; eski 7 sn'lik hızlandırılmış ön izleme ve üçgenli YonetArt yalnız eski geniş kartta kaldı. Sailing klasörü yeniden kopyalanırsa live.js silinmemeli.

## Ana hesap: İngilizce kaldığın yer (örnek KYLnymoACYN1aSBXQ6XGML, "Yap" 2026-12-18)
- EnKare ayrı dosya (features/home/EnKare.jsx; sporcu ana sayfası da onu kullanır). `genis`: Uygulamalar'da telefonda tam genişlik kart (kalıp, Türkçesi, Devam), iPad'de üç sütun (Uygulamalar 3/4 genişlik). Vitrin `en` (DenizHome h.owner).
- Kalıp içi örnek ilerlemesi (on çizgi) yok: destede kalıp başına örnek sayısı tutulmuyor.

## Ana sayfa plan gösterimi (C · Şimdi büyük)
- DenizHome Bugun: Şimdi kartı yoksa süren/sıradaki plan büyük (Lead: "Şimdi · yer" ya da "Sıradaki · 2 sa sonra", büyük başlık, süren planda ilerleme çubuğu + kalan süre); diğer planlar ince çizgili sade liste (.dz-pl-u). Süren plan noktası başlığın yanında (sol kenara taşmıyor).

## + Ekle sayfası opak (2026-12-21)
- Ana sayfada + ile açılan "Ne ekleyelim?" (SporcuMenu .shm-dim.kg-m) şeffaftı, arkadaki Uygulamalar kutuları yazıya karışıyordu. deniz-sayfa.css: arka plan koyu + bulanık, sayfa opak koyu degrade.

## Antrenmanı yönet telefon yan (2026-12-21)
- bilgi.css sonu (landscape, max-height 32rem): harita solda dar sütun (--lw ~36vw), sağda geniş panel; büyük süre, Konuş·Ceza·Kalıp, sporcu kareleri (auto-fill, span yok). Haritanın sağ üstünde büyüt (mini): harita ~62vw, panel dar sütun (mini süre + kareler ızgara).
- TekneMap follow: telefon yanda harita her konumda seni ortalar.
- Sporcu ekranı yan: küçük harita sayacın üstüne binmiyor (.bz-rt grid alanından çıkarıldı).
- Yarış yönet: "Otomatik/Manuel" seçili düğme, ceza kareleri ve saat kutusu beyaz-üstüne-beyaz düzeltildi (--k-inv/--k-fill).

## Ekle pencereleri koyu deniz (2026-12-21)
- Ana sayfa main.kg.dz (dzp değil): Sheet "navy sahne" kâğıt renkleriyle açılıyordu (krem kutular, koyu başlık). deniz-sayfa.css: .sheet-panel ve yeni .screen-panel (Screen.jsx: Görev/Not ekranı) üzerinde koyu --k-*/--bg değişkenleri, Screen zemini deniz degradesi. PlanForm/DraftCard "Tüm gün" tr().

## Antrenmanı yönet telefon yan · C "Büyük sayaç" (2026-12-21, örnek AeqUANxcdB8FMsfX3Nyg3w, Seyhun "C")
- bilgi.css sonundaki yan blok yeniden: solda dar harita kutusu (--lw ~14rem), sağ üstte ad·kişi·Bitir, panel ızgara: sol üst büyük sayaç + büyük dakika düğmeleri (cam kutu, .bzk-clk display:contents), sağ üst büyük Başlat/Durdur, altında Konuş·Ceza·Kalıp; Ceza türleri 3. satır; en altta sporcular tek sıra yana kayan kareler. Büyüt (mini) aynı. Dik ekran değişmedi.

## Nerede kaldım (2026-12-22, yatay Yönet düzeltme)
- Yatay Antrenmanı yönet: harita artık ekranın sol kenarından (çentik dahil) üstten alta tam boy; video kayıt ve klavye düğmeleri sekme satırından çıkıp haritanın sağ üstüne, büyüt'ün altına yuvarlak düğme olarak taşındı; sekmeler (Konuş/Ceza/Kalıp) tüm sütunu kaplıyor, yazı tek satır. "{n} kişi", "Tekne yok", "{a}/{b} bağlı" çevrildi.

## Nerede kaldım (2026-12-22, harita açılışı)
- TekneMap açılışı: harita, konumun (Yönet'te) ve tekneler hazır olana dek sonar halkalı "yükleniyor" (.tkm-load); hazır olunca harita açılır, tekneler küçük bir büyüyerek-belirme ile gelir (sonradan katılan tekne de aynı yumuşak girişle). En çok 3 sn (harita yüklendikten sonra), her durumda 8 sn sonra açılır. Telefonda denenmedi.

## Nerede kaldım (2026-12-22, Bitir yeri + ana sayfada açık antrenman)
- Antrenmanı yönet: üst çubuktaki Bitir kalktı; ⋯ Araçlar penceresinin en altında sabit kırmızı "Bitir" (Sheet footer, liste kaysa da görünür).
- Ana sayfa (DenizHome Focus, useSimdi): Yönet'te gün açıkken (kanalLive) "Antrenmanı başlat" yerine "Devam ediyor · ad · HH:MM'den beri" + "Devam et" ve "Bitir". Bitir → /bilgi/yonet?bitir=1, orada Günü bitir penceresi bir kez açılır (bitirQ).

## Nerede kaldım (2026-12-22, süre sporcuda geç başlıyor)
- Neden: sporcu ekranı Yönet'in yazdığı bitiş anını kendi telefon saatiyle sayıyordu; iki telefonun saat farkı süreye doğrudan yansıyordu, ilk saniyelerde belge de geç ulaşıyordu.
- Çözüm 1: BilgiSync süreyi sunucu saatiyle yazar (timer.srv), BilgiScreen kendi sunucu farkını ekleyerek sayar; serverClock üç ölçümün en kısa gidiş-dönüşlüsünü alır.
- Çözüm 2: Yönet Başlat → 3-2-1 (raceStart delay 3000, timer.pre): süre hemen gider, herkeste 3 sn sonra birlikte akar; arada Vazgeç (yazılan start geri alınır, unnoteStart). 3-2-1'de kısa bip, akarken orta bip (TimerSound). startView kalan süreyi seçilen süreyle sınırlar. Telefonda denenmedi.

## Nerede kaldım (2026-12-22, süre kutusu tek dil + 3-2-1 ortada)
- Dikey Yönet süre kutusu: yuvarlak cam kutu (yataydaki gibi), üstte süre + Başlat/Durdur, altta tam genişlik 1-5 dk; ilerleme çizgisi kutunun içinde yuvarlak (--pn scaleX). Başlat/Durdur/Vazgeç aynı biçim (köşe 0.875rem), yalnız renk değişir.
- 3-2-1 artık ekranın ortasında büyük sayı (portal .bzk-321, bulanık arka), altında Vazgeç.

## Nerede kaldım (2026-12-22, yatay Günü başlat)
- Telefon yan: Günü başlat penceresi sığmıyor, Devam et/İzle eziliyordu. Şimdi geniş pencere, iki sütun (.bzy-dsc): solda başlık/gün/ad/kendiliğinden kapanma, sağda otomatik katılım, Başlat/Devam et, İzle, geçmiş günler (sütun kendi içinde kayar). Dikeyde değişmedi (display: contents); öğeler artık hiç ezilmez (flex-shrink 0).
- (2026-12-22 ikinci tur, "çok büyük boşluklar") Yatay Günü başlat artık yüzen kart değil: ekranın tam boyu, geri düğmesinin sağından sağ kenara. Solda başlık, büyük tarih (gün üstte, Bugün altta), ad ve kapanma sütun boyunca dağılır; sağda otomatik katılım, Devam et, İzle, kalan yeri geçmiş günler doldurur (kendi içinde kayar).

## Nerede kaldım (2026-12-22, sporcu ana sayfası Hava)
- Sporcu (sade) ana sayfasında Hava yoktu: #1876 (10 Aralık, sade örnek) kaldırmıştı. Şimdi Katıl/Fitness altında, Uygulamalar üstünde "Hava" katlanır satırı (açık başlar): ortak HavaKutu + 7 gün (SahneHome SporcuHava, artık telefonda da görünür).

## Nerede kaldım (2026-12-22, sporcu Katıl)
- Otomatik katılım 3-2-1 penceresi (OtoKatil .ok-sh) deniz görünümünde şeffaftı: deniz-sayfa.css'te koyu bulanık örtü + opak lacivert pencere.
- Sporcu ana sayfası büyük Katıl artık /bilgi?oto=1 açar: yelken no hesapta/telefonda varsa StartCard ("Katıl ve başlat") görünmeden doğrudan katılır; yoksa form kalır.
- Yatay Yönet: "✓✓ … gördü / iletildi" satırı (.bzy-kl) kareler satırına (grid-row 4) biniyordu; artık kendi ince satırında (row 3), karelerin üstünde.
- Katıl ?oto=1 ile gelince StartCard kimlik hazırsa hiç çizilmez (otoQ, ilk açılıştaki adresten); önceden kart bir an görünüyordu.
- Sporcu ana sayfası: bugün antrenman var ama kanal kapalıysa büyük Katıl yok, sade satır "Bugün antrenman · 10:30" + yer (tıklanmaz). Katıl yalnız kanal açıkken.
- Sporcu tekne ekranı (BilgiScreen): köşedeki harita ve sürekli Konuş kutusu kalktı; yerinde tek kare "Antrenör" düğmesi → alt pencere Konuş | Harita. Konuş = eski Konuş kutusu (✕ ile kapanır); Harita = tam ekran, yalnız sen + antrenör. Antrenör konumu: Yönet/Yarış Yönet haritası açıkken ana hesap orgs/{org}/bilgi/koc {lat,lon,t} yazar (TekneMap, 15 sn/60 sn), sporcu yalnız Harita açıkken okur; 10 dk'dan eskiyse gösterilmez. Diğer teknelerin konumu sporcuya hiç gelmez. Kural değişmedi (bilgi/* ana hesap yazar, kulüp okur). Açık link (pub) sporcusu antrenörü görmez.
- Günü başlat: Otomatik katılım satırı sporcular yüklenirken "Yükleniyor…" ile yer tutar (önce boştu, gelince altındaki düğmeleri aşağı itiyordu).
- Yatay telefon (landscape, max-height 32rem; örnek 6uAZYu3jBYD9ckubVoqnfh "B"): alt sekme çubuğu sağda dar dikey şerit (globals.css sonu; .atabbar-wrap fixed, NavTab .atab-l ad yalnız yatayda), en altta kare turuncu Konuş; body[data-dock] padding-right. Ana sayfa plan düğmeleri yazısı kadar (deniz.css). Dikey/iPad değişmedi.
- #1964 sonrası yatayda rüzgâr grafiği eziliyordu (plan sütunu sabit 27rem): yatay telefonda .dz-day esnek (18rem, en az 14rem), rüzgâr rakamı 6rem; sayfa sağ boşluğu şerit yanında 1.25rem (güvenli alan iki kez eklenmesin).

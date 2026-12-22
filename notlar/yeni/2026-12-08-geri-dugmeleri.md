## Nerede kaldım
- Geri düğmeleri (Seyhun: "Geri butonları neden çalışmıyor sayfalarda. Çoğunda telefonda sorun var"; telefonda denenmedi): ortak geri (BackButton/BackLink → navTrail.goBack) doğru çalışıyordu (45 sayfa telefon boyunda, üretim derlemesi + sahte Firebase ile denendi). Sorun ortak düğmeyi kullanmayan sayfalardaydı:
  - Takvim, Fitness (FsHead), Yoklamam, Velora Sanal geri düğmesi ve Yarış Yönet "Çıkış" `<Link href>` idi: geri değil ileri gidiyordu; sonra telefonun geri hareketi sayfaya geri dönüyordu (döngü), yeni sürüm varken tam yükleme yapıyordu. Şimdi `BackLink`.
  - Yarış İzle (iki geri), Rüzgâr haritası kapat, Bilgi ekranı çıkış, Sailing kapat, canlı ekran geri, Yemek takip `router.back()` kullanıyordu: uygulama o sayfada açıldıysa (bildirim, yenileme) hiçbir şey olmuyor ya da uygulama dışına gidiyordu. Şimdi `goBack(router, üst sayfa)`; Yarış İzle'nin üst sayfası yarışın sayfası.
  - Uzman programı Vazgeç `router.push` yerine goBack.
  - `goBack`: iz kurulmamış (uygulama dışı, herkese açık) sayfada eskisi gibi tarayıcı geçmişi, yoksa verilen sayfa.
- Gizli sayfa kilidi (#1821) `router.replace("/")` yapıyor, geçmişe kayıt eklemiyor: geri döngüsü yok.
- Kural: yeni sayfada geri/çıkış her zaman BackButton, BackLink ya da goBack; `<Link href>` ya da yalın `router.back()` yazılmaz.

## Sıradaki işler
0. Telefonda dene: Takvim, Fitness, Yarış İzle, Yarış Yönet Çıkış'tan geri; sonra telefonun geri hareketi aynı sayfaya geri dönmemeli.

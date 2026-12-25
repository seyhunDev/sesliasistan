## Nerede kaldım
- Rüzgâr ölçer sayfası `/ruzgar` (Seyhun 2026-12-25: "bluetooth ile telefondan bağlanabiliriz… sayfayı açtığımda verileri görebilmeliyim", "her alet tanımlı olacak, herkes kendi cihazını kullanabilecek"; gerçek cihazda ve telefonda DENENMEDİ, cihaz henüz yapılmadı): T006 cihazı bir kez eklenir, sayfa açılınca Bluetooth ile kendiliğinden bağlanır. Canlı yön (tekneye göre), knot, 2 ve 10 dk ortalama, 10 dk hamle, verinin yaşı, gün grafiği, yön sıfırlama, şiddet ayarı, cihaz yazılımını Bluetooth ile yenileme, hesaptan çıkarma, örnek veri.
- Dosyalar: `src/features/ruzgar`, `src/lib/ruzgarPaket.js` (paketler; cihaz yazılımındaki paket.h ile aynı kalmalı), `ruzgarBag.js` (uygulamada eklenti, Chrome'da Web Bluetooth; iPhone Safari'de yok), `ruzgarOturum.js`, `ruzgarOrnek.js`.
- Veri: `users/{uid}/ruzgarCihaz/{cihaz}` (ad, gizli anahtar) ve altında `iz/{t0}` (en çok 1 saatlik kayıt). Kural `firestore.rules`: yalnız hesabın sahibi. Cihaz kayıtları kendi belleğinde tutar, telefon bağlanınca hesaba aktarılır.
- Menüde yalnız ana yöneticide görünür (`hesapGorunum.js` o.admin).
- Kabuk: `@capacitor-community/bluetooth-le` 8.4.0, iPhone ve Android Bluetooth izinleri. Uygulamanın yeniden kurulması gerekir.
- Testler: `npm run test:ruzgar`, `npm run test:ruzgar-ekran` (sahte Firebase ve sahte cihaz).

## Sıradaki işler
0. `firestore.rules` Firebase konsolundan yayınlanacak; yayınlanmadan cihaz eklenemez.
0. iPhone uygulaması Xcode'dan, Android APK'sı yeniden kurulacak; gerçek cihazla ekleme, canlı veri, kayıt aktarma, yazılım yenileme denenecek.

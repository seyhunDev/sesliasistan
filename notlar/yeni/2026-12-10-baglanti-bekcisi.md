## Nerede kaldım
- Güncellemeden sonra "kayıtların gönderiliyor" ve internet kaybı (Seyhun 2026-12-10: "kayıt gönderme yazısını kaldıralım; güncelleme yapınca niye internet kaybı yaşıyorum, tekrar bağlanması sorun oluyor"; telefonda denenmedi).
- Neden: bağlantı yalnız belli anlarda bir kez yenileniyordu (arkadan dönüş, internet gelişi, takılan kayıt). Yeni sürüm göz önünde yüklenip Firestore bağlantısı açılırken asılı kalınca (ya da o tek yenileme de asılı kalınca) kimse yeniden denemiyordu; sayfa telefondaki kopyada kalıyordu, kapatıp açmak gerekiyordu.
- Bağlantı bekçisi `watchLink` (`src/features/pwa/netWatch.js`, Pwa.jsx OfflineBanner'da): kişinin profil belgesi (AuthProvider zaten dinliyor, fazladan okuma yok) metadata ile izlenir; uygulama açıkken ve internet varken sunucudan cevap gelmezse bağlantı 8 sn, 15 sn, 30 sn, sonra dakikada bir yenilenir (`LINK_WAIT`, netSync.js).
- Şerit: internet varken hiç çıkmaz ("Kayıtların gönderiliyor/gönderildi" kaldırıldı); yalnız internet 2,5 sn'den uzun yokken "İnternet yok". Kayıtlar yine telefonda tutulur, bağlantı gelince sessizce gider.
- Test: `npm run test:cevrimdisi` 34/34; yeni "Göz önünde güncellenince" (sayfa yüklenirken Firestore istekleri 12 sn asılı, sonra sunucuya eklenen madde kendiliğinden ekrana gelir). Bekçi olmadan bu test kalıyor (denendi: madde 25 sn'de gelmiyor). Yerel testlerdeki 38 kalan main'de de aynı.

## Sıradaki işler
0. Telefonda: güncellemeden sonra uygulamayı kullan; veriler kapatıp açmadan gelmeli, üstte "gönderiliyor" çıkmamalı.

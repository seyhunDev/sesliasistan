## Nerede kaldım

- Yarış yönetimi tanıtım animasyonu siteye taşındı: `/tanitim/yaris` (`public/tanitim/yaris/index.html`, next.config rewrite). Kaynağı ve eş artifact: `/mnt/project-files/tanitim-sayfasi/yaris-anim2/index.html`.
- Yapı: her an tek ekran büyük (Hakem iPad, Sporcu, Antrenör, Canlı yayın), Apple tarzı başlık üstte, ekranlar altta kayarak değişir. Trapez parkur (uygulamadaki buildCourse gibi), U bayrağı, toplu UFD (3 sporcu, tek 3-2-1), sporcu ekranında yalnız süre + pusula.
- Drone görüntüsü: Seyhun'un YouTube videosu (`uapbv0UL-G4`), sitede 1-4. sahnelerde üç yerde (iPad alt şerit, antrenör telefonu, TV) sessiz döngüde. `CAM={n:{yt:id}}` ya da `CAM={n:"dosya.mp4"}`; artifact'te YouTube açılmaz (CSP), yalnız sitede.
- Hemen katıl → `/register?k=yaris` (kaynak "Yarış yönetimi tanıtımı").

## Sıradaki işler

- Uygulamada toplu ceza (sarı bayrak hariç, çok sporcu + tek 3-2-1) ve sade sporcu yarış ekranı (süre + pusula) ilgili sohbetlerde; örnekleri gelince animasyon onlara uydurulacak.
- Seyhun'un diğer videoları gelince sahne numarasına göre `CAM`/`TV`/`VIDEOS` içine eklenecek.

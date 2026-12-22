## Nerede kaldım

- İngilizce › Kalıplar: 50 kalıbın hepsine 5 sn'lik döngü animasyonu kondu (Higgsfield: resim Nano Banana 2, video Seedance 2.0 fast 480p, ilk kare = son kare). Sade anime, tek yetişkin karakter, kadın/erkek sırayla.
- `src/lib/englishAnims.js` kalıp kimliği → Higgsfield sonuç dosyası; `features/words/LoopVid.jsx` sessiz döngü videosu. Başla, Örnekler ve Hatırla'da video varsa resim hiç yüklenmez, video döner.
- Liste ve sahneler: `/mnt/project-files/ingilizce-animasyon/liste.md` (✓ yapıldı, ○ sırada).

## Sıradaki işler

- Önemli fiiller (60) ve Günlük durumlar (40) animasyonları (≈6,5 kredi/tane, kredi yetmedi; Seyhun onayıyla).
- Telefonda deneme: video ilk açılışta yükleniyor mu, iPhone'da sessiz otomatik oynuyor mu.

## Tasarım

- Kalıp animasyonu: gerçekçi değil, sade anime; tek kişi; yetişkin (kadın ve erkek); kalıbın anlamını anlatan tek sahne; yazı yok.

## Nerede kaldım (2026-12-01)

- Yüklenirken iPhone'da ortada oynat tuşu çıkıyordu. Artık video oynamaya başlayana kadar gizli; altında ilk karenin bulanık küçük önizlemesi (`src/lib/englishAnimPosters.js`, 20×36 WebP) durur, video gelince yumuşakça biner. Düşük güç modunda otomatik oynatma kapalıysa önizleme kalır, oynat tuşu çıkmaz (CSS `video.loopvid`).
- "looking forward" yeniden yapıldı: sakin bir kadın, kalp/heyecan yok.

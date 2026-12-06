## Nerede kaldım
- Açılış (BootSplash), giriş, şifre, Kayıt ol (Basvuru), Başvuru alındı, kayıt formu (register), ilk girişte "Velora'da ayrıca" (IlkTanitim) ve sporcu karşılaması (AthleteWelcome) ana sayfayla aynı B "kâğıt" görünüme geçti (Seyhun 2026-12-06 "Tasarımları değiştirelim bu sayfaların"; örnek https://claude.ai/artifact/9YVcGf2fPgQVuUp7aSFUGE, kaynak /mnt/project-files/kayit-senaryosu/index.html).
- Ortak stil `src/features/auth/kagit-auth.css` (.kg-auth giriş düzeni, .kg-ilk ilk giriş ekranları; kg-h1, kg-sub, kg-alt, kg-tabs, kg-ok, kg-go). Açılış renkleri globals.css › .boot (kâğıt zemin, koyu daire içinde limon V, ince yazı).
- Kısa tanıtım (/tanitim/kisa) içeriği Tanıtım çalışmasının; burada değişmedi. Telefonda denenmedi.

## Sıradaki işler
- iPhone/Android yerel açılış ekranı (Xcode/Capacitor splash) hâlâ koyu olabilir; istenirse yerel kabukta da kâğıt renge geçilir (Xcode yeniden kurulum).
- Kalan sayfalar (Takvim, Sporcular, Ayarlar…) tek tek örnekle B görünüme.

## Tasarım
- Ana sayfadan önceki tüm ekranlar B kâğıt: zemin #f4f3ef, yazı #26262a, soluk #8a877e, çizgi #e3e0d8, tek yeşil #2f6f5e; kart yok, ince başlık (300), rol seçimi alt çizgili sekme.

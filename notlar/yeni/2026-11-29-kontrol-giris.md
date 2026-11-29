## Nerede kaldım
- 2026-11-29 Uygulama kontrol listesi başladı (Seyhun: "en baştan, girişten başla, sayfa sayfa"). Liste: https://claude.ai/artifact/43bwxkCpKpADXzAxTy9qmJ (107 madde, durumlar sayfanın kendi kaydında).
- 1. bölüm Giriş ve kayıt: `npm run test:yeni-kullanici` 73/73 geçti. Teste "16. Giriş kontrolleri" eklendi: giriş ve kayıt ekranı telefona sığar, yanlış şifre ve olmayan kullanıcı aynı hatayı verir, şifre sıfırlama bağlantısıyla yeni şifre (eskisi geçmez), Ayarlar › Çıkış yap, çıkıştan sonra geri tuşu ve iç adres girişe döner, antrenör veliye hesap açar, veli girer ve kendi ana sayfasını görür (Yoklama; Yönet, Admin, Mesajlar yok), kurallar veliye sporcu listesini okutmaz.
- Eski adım düzeltildi: Velora Sailing kartı artık yalnız günün senaryosunu yazıyor (#1699/#1700), test kartın /sailing bağlantısına bakıyor. Veli denetimi yalnız görünen yazıya bakar (kapalı Toplantı penceresi DOM'da duruyor, görünmüyor).

## Sıradaki işler
- Giriş ve kayıt ekranı hâlâ eski açık gri + mavi tasarımda; ana sayfa ve asistan düğmesi (mavi) Sailing görünümüne uymuyor. Örnek gösterilip onay alınacak.
- Kontrol listesinde sıradaki bölüm: Ana sayfa.

## Nerede kaldım

Kulüp → antrenör → sporcu sistemi (Seyhun 2026-12-07, plan https://claude.ai/artifact/MPw1df6MxSQUgqmw9ZwVpR, 1-4. adımlar):

- Kulüp hesabı: Admin › Kulüpler › kulüp › Hesap › "Hesabı aç" (`/api/kulup-hesap`, `lib/server/kulupHesap.js`). Ana hesap (role owner, orgId = uid) + `users.kulupHesap = kulüp kimliği`. Kullanıcı adı kısa ad, şifre üretilir; şimdilik `orgs/{Velora ana hesabı}/kulupHesap/{kulüp}` belgesinde görünür (clubs/{id} herkese açık, oraya yazılmaz). Başvurular › "Hesabı aç" artık yalnız kulüp başvurusu için ve aynı yolu kullanır.
- Sporcular: hesap açılınca ve sonra her havuz eklemesinde (`havuzSunucu.poolAdd` → `kuluplereAktar`) kulübün havuzdaki sporcuları `orgs/{kulüp uid}/athletes`'e girer (havuz `by.{uid}` ile bir kez). Alanlar: studentName, sailNo, sinif, studentGender, dogumYili, tyfNo boş, kaynak "yaris". "Yeni sporcuları ekle" elle tetikler.
- Antrenör: kulüp hesabı Sporcular › Antrenörler (`/kulup/antrenorler`): "+ Antrenör" (`/api/staff`, tür staff), antrenöre dokun → sporcu seç → sporcu belgesinde `antrenorlar: [uid]`. Antrenör menüde "Sporcularım" (`/sporcularim`), yalnız ona verilen sporcular (firestore.rules athletes okuma kuralı).
- Kayıt ol = "Kulübünü ekle" başvurusu (Basvuru.jsx yalnız Kulüp). Bireysel kayıt yalnız Velora Sailing dönüşünde.
- Admin › Kullanıcılar (`/api/kullanicilar`): kulüp hesapları + kendi kayıt olanlar, Sil (hesap, antrenörleri, orgs/{uid} tamamen), "Kendi kayıt olanları sil". Velora ana hesabı korunur.
- Kulüp hesabı şimdilik sporcu sınırsız (sporcu-ekle, athletes sayfası).
- firestore.rules: users.kulupHesap yalnız sunucu; antrenör athletes okuma. Konsoldan yayınlanmalı.

## Sıradaki işler

- 5. adım: paket kulübe bağlanır (Başlangıç paketi adlarını koru, #1803).
- Antrenör yoklama/antrenman işlemleri kulübün sporcularıyla; TYF numaralarıyla sporcu listesi (Seyhun sonra getirecek).
- Şifreler görünür: Seyhun söyleyince gizlenecek. Telefonda denenmedi. Tanıtım (Katıl formunda roller) güncellemesi sorulacak.

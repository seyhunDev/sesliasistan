## Nerede kaldım

Kulüp hesabı Sporcular'da "Bu hesabın asistanı kullanma izni yok" (Seyhun 2026-12-07): Netlify'daki ALLOWED_EMAILS izin listesi listede olmayan ana hesapların bütün sunucu çağrılarını (sporcu-giris dahil) reddediyordu. lib/server/auth.js roleOf: users.kulupHesap olan ana hesap (yalnız sunucu yazar) ve onun antrenörleri izinli. profileOf kulupHesap döner. #1793'te başvurudan açılmış eski bireysel hesaplar hâlâ izinsiz (temizlenecek).

## Sıradaki işler

- Telefonda denenmedi; kulüp hesabıyla çıkış/giriş yapıp Sporcular ve Aidatlar açılmalı.

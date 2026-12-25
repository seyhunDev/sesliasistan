## Nerede kaldım
- Giriş ekranında "Giriş yap" başlığı yazı kutusuna yapışıktı. Sebep: `kagit-auth.css`'teki katmansız `.kg-h1 { margin: 0 }` Tailwind'in `mb-4` sınıfını eziyordu (katmansız CSS katmanlı sınıfları her zaman yener). `.kg-word/.kg-h1/.kg-sub/.kg-alt` ve `sportKagit.css` `.kg-sp-h` artık `@layer components` içinde; sayfadaki `mb-4`, `mt-6`, `mt-4`, `text-[2.25rem]` gibi sınıflar uygulanıyor (giriş, başvuru, e-posta doğrula, kulüp seçimi, spor seçimi).

## Sıradaki işler
- Kayıt akışı yeni tasarımı (artifact BDbxTSqZX2XM6zfWGFbTPd, Deniz + kutular dili) Seyhun'un "yap"ını bekliyor.

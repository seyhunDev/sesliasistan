## Nerede kaldım
- 2026-12-07 yayın (Netlify yayın) Google Fonts'un Bricolage Grotesque CSS'i yüzünden kırıldı (Turbopack "next/font/google queries have exactly one entry"); yalnız bu yazı tipi. `src/features/words/fonts.js` artık next/font/local, dosyalar `src/features/words/fonts/bricolage-{600,700,800}.ttf` (Türkçe harfler var). Görünüm aynı.

## Sıradaki işler
- Diğer Google yazı tipleri (Inter, Space Grotesk, Barlow) şimdilik sorunsuz; aynı hata çıkarsa aynı yolla yerele alınır.

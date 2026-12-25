## Nerede kaldım

- 2026-12-25 Seyhun: Velora adı ve logosu bırakıldı, yeni ad **Arvoyo**. Onaylı logo dosyaları: https://claude.ai/artifact/2KxrmD99TkMEihCpGsjwAi (renkler lime #d4ff3a, siyah #0b0b0c, beyaz).
- Logo her yerde değişti: `src/components/ui/AppLogo.jsx` (MARK, MARK_BOX; VeloraGlyph artık Arvoyo işaretini çizer, adı aynı kaldı), `public/brand/velora-mark.svg` / `velora-glyph.svg` (dosya adları aynı), açılış ekranı (BootSplash: iki yelken sırayla yükselir), Velora English yüklemesi (ChunkStudy), favicon, PWA ikonları, apple-icon, bildirim rozeti, iOS AppIcon + Splash, saat ikonu ve LogoKure, widget logosu (Swift `isaretParcalari`), Android mipmap/splash/bildirim simgesi, tanıtım sayfaları.
- Görünen ad Velora → Arvoyo: metinler (TR + en.js anahtarları), manifest, sayfa başlıkları, asistan sistem metni, PDF üreticisi, bildirim başlığı, iOS görünen ad (Info.plist), Siri kısayol başlıkları, widget adları, Android app_name. "Velora Sailing / English / Food / Sanal" görünen adları da "Arvoyo …" oldu.
- DEĞİŞMEDİ (bilerek): alan adı sesliasistan.netlify.app, bundle id, Firebase, veri/anahtar adları (velora*, X-VELORA vCard satırları), Capacitor eklenti adı `Velora` (jsName), kod içi adlar (VeloraGlyph, Velora*.swift), yorumlar, tanıtım videoları (mp4 içindeki eski logo).
- iPhone/saat/widget ikon ve adları için Xcode ile yeniden kurulum, Android için APK gerekir.

## Sıradaki işler

- Velora Sailing (ayrı proje) ve velora-food / velora-sanal depolarında aynı ad + logo değişimi.
- Tanıtım videolarındaki (public/tanitim/*.mp4) eski logo yeniden kayıt ister.
- Alan adı / uygulama kimliği değişimi Seyhun'un kararı.

## Tasarım

- Logo: Arvoyo işareti (iki yelken). Koyu zeminde lime, açık zeminde siyah #0b0b0c. Uygulama ikonu: siyah kare, lime işaret (translate(19 17) scale(.62)).

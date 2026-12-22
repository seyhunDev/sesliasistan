## Nerede kaldım

- Hesaplar'da alttaki büyük ekle düğmesi (listeyle arasında boşluk bırakıyordu) kalktı; ekle düğmesi başlıkta "Ayarlar"ın solunda ortak `AddButton` ("+ Ad"). Seyhun 2026-11-30 A seçeneğini Claude'un önerisine bıraktı (örnek https://claude.ai/artifact/7Bg9xJFSBmTgCyviUGWuUS).
- Sekmeye göre: + Gelir (Banka), + Nakit (Kasa), + Fiş (Fişler), + Borç (Borçlar), + Kayıt (Kişisel); açılan pencereler aynı. `AddBar` silindi (src/features/bank/HesapViews.jsx).
- Telefonda denenmedi.

## Sıradaki işler

- Seyhun telefonda Hesaplar başlığına baksın (başlık, + düğmesi ve Ayarlar tek satıra sığıyor mu).

## Tasarım

- Hesaplar: ekle düğmesi başlıkta ortak "+ Ad", altta sabit düğme yok.

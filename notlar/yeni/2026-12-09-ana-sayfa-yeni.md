## Nerede kaldım
- Ana sayfa yeni düzen (Seyhun "Yap" 2026-12-09, örnek 5vDXbnBDwJxsNiJeMe8y7W): ana hesap, kulüp, antrenör, normal hesap.
- Üstte tek "Şimdi" kartı (src/features/home/Simdi.jsx useSimdi): canlı/takip yarış → İzle/Yönet, bugünkü yarış → Yönet, kuvvetli rüzgâr (≥22 kn) kırmızı, 5+ bekleyen iş sarı, bugünkü antrenman → Başlat, fitness → Başla, 7 gün içinde yarış → Hazırla, sıradaki plan → Aç.
- Altında Bugün listesi + Bekleyen; geri kalan her şey kapalı özet satırları (Fold): Hava (kötü havada açık), Yarışlar, Kulüp (Yoklama/Fitness/Aidat/Hesaplar), Fitness, Uygulamalar. Açık/kapalı localStorage sa-kg-fold-<id>. iPad iki sütun, sağ sütun açık gelir.
- Gün özet cümlesi kaldırıldı.

## Sıradaki işler
- Sporcu/veli ana sayfası aynı düzene (SporcuHome).
- Telefonda denenmedi.

## Sporcu ve veli (aynı gün, ikinci PR)
- SporcuHome artık SahneHome Layout'u kullanıyor (simdi + bugun props). Şimdi: kendi yarışı canlı/bugün → büyük "Yarış" (veli: İzle) · kanal açık ya da antrenman → Katıl videolu kart · kuvvetli rüzgâr · bitmemiş fitness · 7 gün içinde yarış (Gör).
- Bugün: planlar + bekleyen + Görevler satırı. Kapalı satırlar: Hava, Yarışlarım, Fitness, Dersler, İngilizce, Yoklamam, Uygulamalar (Velora Sailing). OtoKatil aynı.
- VARSAYIM (Seyhun'a soruldu, cevap yok): veli sayfasında Velora Sailing ve İngilizce yok.

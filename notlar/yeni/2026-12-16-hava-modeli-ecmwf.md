## Nerede kaldım
Windy ile tutmama (Seyhun 2026-12-15/16): Open-Meteo modelsiz çağrıda "best_match" (Dikili'de ICON) veriyordu; 16 Aralık Dikili 00–21 rüzgâr 2/5/5/0/2/1/4/2, hamle 5/7/11/6/4/4/9/6 (Windy 7/7/6/6/6/6/5/4, hamle 14/17/15/13/13/12/13/10). ecmwf_ifs (9 km) 5/6/7/5/4/5/2/1, hamle 12/13/14/14/10/14/6/3: Windy'ye çok yakın. ecmwf_ifs025 (28 km) ve GFS çok yüksek (hamle 27–34). Tüm tahmin istekleri src/lib/wxModel.js WX_MODEL="ecmwf_ifs" kullanır (Hava, harita, bölge, canlı ekran, yarış havası, bildirim). Tek modelde yanıt alan adları aynı; yağış ihtimali, 12 gün, current doğrulandı.
Ekran görüntüsünde uygulamada seçili yer "Gazipaşa Mahallesi · İzmir"di (Dikili değil): ikinci neden.

## Sıradaki işler
Windy kaynağı "mblue AI" görünüyordu (ECMWF değil); sayılar yine ECMWF'e en yakın. Seçili yer Dikili değilse Değiştir ile düzeltilecek.

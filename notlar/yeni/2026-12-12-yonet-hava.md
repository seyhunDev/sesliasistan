## Nerede kaldım
- Antrenmanı yönet › Hava yanlış yeri gösteriyordu (Seyhun 2026-12-12): RaceAtWx canlı yarış listesinin ilk yarışının yerini (başka kulübün yarışı olabilir) ya da eski kayıtlı yeri alıyordu.
  Artık BilgiAdmin.jsx `YonetHava`: ana sayfa/Hava sayfasıyla aynı ortak HavaKutu (konumun ya da seçili yer, Değiştir, saat göstergesi, 5 gün karesi) + altında RegionMap "Harita" (dokunulan nokta yeni yer, profile weatherPlace yazılır). YonetWx.jsx silindi.
- Antrenmanı yönet'te yarış bağı yok (#1792), bu yüzden varsayılan yer yarış yeri değil kullanıcının hava yeri.
- Telefonda ve önizlemede denenmedi.

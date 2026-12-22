## Nerede kaldım
- Yarış süresi senaryosu (Seyhun: durdurup uygulamayı kapatınca Başlat soluk kalıyordu; iPhone üstünde duran "4:42"):
  - Yarışta duran geri sayım yok. Yönet açılınca duran yarış sayacı startıyla birlikte silinir (grup sıraya döner), toast söyler.
  - Biten/iptal edilen starta ait ya da duran eski sayaç telefondan da silinir (iPhone canlı etkinlik/ada boşalır).
  - Geri sayımda Bitir: sayaç sıfırlanır, start kaydı silinir, grup sıraya döner (sebep sorulmaz). Ayarlar › Baştan başlat sayacı hemen tam süreyle yeniden akıtır (durmuş sayaç bırakmaz).
  - Her yerde: 3 saattir duran sayaç kapalı sayılır (Countdown parse).
  - Emülatörde denendi: başlat, Bitir, Tehir/İndir, durmuş sayaçla kapat-aç (Başlat açık), sayarken kapat-aç (sayaç sürer), A yarışta iken B geri sayımı (ikisi de kendi süresiyle, kapat-aç sonrası da).

## Sıradaki işler
- Sporcu yarış ekranı örneği RafF3AxdrhgvJoC1ExVjB9 onay bekliyor.

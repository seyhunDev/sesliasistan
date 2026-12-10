## Nerede kaldım
- Yarış Yönet süre kartı (Seyhun 2026-12-10, sade örnek B3RdJ2w43vMkjF6Hsr6dSG): kutusuz kart (YarisKontrol yk2-*), üç evre:
  - pre: turuncu bayrak yok, sayaç ve süren yarış yok → tek "Turuncu bayrak" düğmesi (plan.orange), altında soluk grup sırası.
  - wait: turuncu çekili, Otomatik, bu turda kimse başlamadı → büyük saat ilk işarete (turuncu + 5 dk), Otomatik/Manuel, "Şimdi başlat".
  - card: seçili grubun saati ve düğmeleri; altta zaman çizgisi (grup rengi nokta, start saatleri).
- Otomatik (plan.seq "", Manuel "el"; lib/raceLive cleanPlan): turuncudan 5 dk sonra ilk grubun işareti kendiliğinden, sonra bir grubun startı (sayaç sıfır) sıradakinin 5 dk'sını başlatır (yalnız 2 dk içinde, sayfa açık cihazda). Tur = turuncudan beri grubun start sayısı; ikinci turun ilk grubu elle başlar, gerisi zincirle.
- Turuncu bayrak Ayarlar'dan da çekilir/iner. startFor(g): seçili olmayan grubu başlatır (pickRow; rf nextGrp).
- Telefonda denenmedi (emülatörde üç evre ve "Şimdi başlat" görüldü).

## Sıradaki işler
- Yarışta dene: zincir, genel geri çağırma ve tehirle sıra.

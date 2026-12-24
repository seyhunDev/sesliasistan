## Nerede kaldım

- Seyhun 2026-12-24: iki ayrı parkur kurma. ANTRENMAN: Antrenmanı yönet › Parkur (şamandıraları kendimiz koyarız) = kolay kurulum (`src/features/parkur/KurAkis.jsx`, örnek HgcybKsRmo26PECG3woVVa "Yap"): hazır şekil (Sadece start + orsa, Trapez, İniş çıkış), hakem botu, rüzgâr pusulası, start hattı, orsa (kaydırınca metre + mil), trapezde 2 numara, iniş çıkışta kapı; son adım şamandıraları elle düzelt, durum, sıfırla, sil. Kaydırıcı durunca 0,4 sn sonra yazılır.
- YARIŞ: kendi giden şamandıralı Parkur kur (Beta) Antrenmanı yönet › Araçlar'dan çıktı, Yarış Yönet ⋯ › "Parkur kur (Beta)"; geri düğmesi /yaris.
- Parkur: yeni tip "start" (yalnız pin + 1), `reach` (1→2 uzaklığı, yoksa orsa %60), `gate` (kapı genişliği, yoksa 40 m) — lib/bilgi buildCourse; Parkur kur da aynısını kullanır.
- Ses: "bilgi parkuru start hattı 150 metre / 2 numara 500 / kapı 50 metre / sadece start ve orsa"; Parkur kur için "şamandıra orsası 800 metre", "şamandıra start hattı 120 metre", "şamandıra parkuru trapez".
- Telefonda denenmedi. Deneme ortamında Yönet'te Konumum zaman aşımına uğradı (emülatör), koordinat yazarak denendi.

## Sıradaki işler

- Yarış Yönet'teki Parkur kur'a da aynı kolay akış istenirse KurAkis hazır.

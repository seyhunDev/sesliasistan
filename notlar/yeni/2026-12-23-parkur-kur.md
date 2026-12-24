## Nerede kaldım

- Yeni sayfa **Parkur kur** `/parkur` (Seyhun 2026-12-22 "parkur kurma işi ayrı bir sayfada"; plan https://claude.ai/artifact/95pKHRRzpgBVxD1kQdwt4P). Giriş: Antrenmanı yönet › Araçlar › Parkur kur; sesle "parkur kur".
- Hakem botu (Konumum / Haritada / Koordinat) belirlenince şamandıralar botun 25 m önünde toplu bekler (Botta). Rüzgâr yönü ve şiddeti girilince her şamandıranın hedef koordinatı hesaplanır (lib/bilgi buildCourse şekli; şiddete göre orsa: 6 kn altı 500 m, 6-12 kn 800 m, üstü 1000 m; ⋯ içinden elle).
- Yerleştir: şamandıralar 4 knot ile (⋯: 2/4/6 kn) hedefe gider; haritada saniyede ~8 kez yer değiştirir, listede kalan süre. Şamandıraya dokun: Hedefe · Yönlendir (haritada gideceği yere dokun) · Durdur · Bota. Hepsini durdur; ⋯ Hepsini bota al, Parkuru sil, şekil, start hattı.
- Saf hesap `src/lib/parkurKur.js` (cleanKur, targets, samAt, samCmd, allCmd, withSpeed, kurCommand); kayıt `orgs/{org}/bilgi/kur` (kural değişmedi; yalnız komutta yazılır, yer zamandan hesaplanır). Sayfa `src/features/parkur` (ParkurKur, ParkurMap, kurStore, parkur.css).
- Sesle (isler/bilgi.js kurCmd): "şamandıraları yerleştir / durdur / bota al", "1 numaralı şamandırayı durdur", "şamandıra rüzgârı 320 12 knot".
- Telefonda ve denizde denenmedi.

## Sıradaki işler

- Antrenmanı yönet haritası, sporcu ekranı ve Yarış Yönet bu kaydı okusun (şimdilik eski Parkur ayrı).
- GPS'li şamandıra: aynı kayıtta gerçek konum cihazdan, komut cihaza (ayrı iş).

## Tasarım

- Seyhun 2026-12-22: her şamandıranın koordinatı; hareket şimdilik ekranda, hızı gerçekçi; her şamandıra seçilip elle yönlendirilir, durdurulur, hepsi durdurulur; parkur kurma ayrı sayfa.

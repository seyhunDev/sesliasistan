## Nerede kaldım
- Yarış takibi (Seyhun 2026-12-07 örnek FTra1aLDZYuPLVmjj1RHtm, "Yarış takibi" seçti): Yarış Yönet › ⋯ › Takip anahtarı → /api/canli POST { race, takip } (canliEkran/{yarış}.takip). Açık yarışlar /api/canli?takip=1; ana sayfada selamın altında "İzle" satırı (SahneHome TakipSatir), Yarışlar'ın üstünde "Canlı" (TakipBolum). İzle → /canli/<id> (yalnız izleme). Kod src/features/liveScreen/Takip.jsx + takip.css. Firestore kuralı değişmedi.
## Sıradaki işler
- Telefonda deneme. Sporcu ana sayfasında (SporcuHome) da gösterilsin mi sorulabilir.

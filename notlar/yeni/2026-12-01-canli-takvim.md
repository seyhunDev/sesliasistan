## Nerede kaldım

- Canlı veli takvimi (Seyhun 2026-12-01; örnek https://claude.ai/artifact/9QegRbxuHLYbJpSsXZRMRq): kulübün sitesinde dikiliyelken.com/takvim?k=KOD. Bütün aylar alt alta, geçmiş soluk, bugün ince halka, güne dokununca alttan pencere.
- Velora tarafı: `api/veli-takvim` (GET ?k → JSON, CORS *, CDN 5 dk; POST save/new/off yalnız kulüp sahibi). Kayıt `veliTakvim/{token}` (yalnız sunucu; kural değişmedi), `users/{uid}.veliToken`. Veri `lib/canliTakvim.js` liveCalendar: yalnız antrenman, yarış, tatil (resmi + Tatil planları), fitness haftası; kişisel planlar girmez.
- Takvim › PDF hazırla penceresinde "Canlı takvim · Linki kopyala" (yalnız Dikili kulübü sahibi). Başlık, not ve fitness linkle kaydedilir.
- Dikili Yelken sitesi ayrı proje: talimat /mnt/project-files/veli-takvim-sayfa/dikili-yelken-talimat.md (artifact https://claude.ai/artifact/XEDd2DhD4VdMLZPyScVtfZ), hazır sayfa takvim.html. Seyhun orada derleyip yükleyecek.

## Sıradaki işler

- Seyhun siteye yükleyince linkle telefonda dene.
- Başka kulüplerin sitesi yok: düğme şimdilik yalnız Dikili'de.

## Tasarım

- Canlı takvim sade: kart ve kalın kenarlık yok, bugün ince halka (Seyhun 2026-12-01).

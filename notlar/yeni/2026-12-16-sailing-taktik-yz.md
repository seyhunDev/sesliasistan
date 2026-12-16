## Nerede kaldım
- Velora Sailing → Taktik oluştur → "Yapay zekaya anlat" (Seyhun: "bir şey anlatacağım, onunla ilgili taktik oluşturacak"): yeni `/api/sailing-taktik` (Gemini, `GEMINI_MODEL_STRONG` varsa o, yoksa `GEMINI_MODEL`). Sailing başka sitede olduğu için CORS yalnız velora-sailing.netlify.app (+ önizleme ve localhost) adreslerine açık (`src/lib/sailingTaktik.js` `sailingOriginOk`). Kimlik: Sailing'deki Velora oturumunun Firebase belirteci (`requireUser`, aynı sınırlar). İstem, şema ve temizlik `src/lib/sailingTaktik.js`; rota bacakla gelir ({m, s, len}), Sailing noktaya çevirir (taktik-core.js `fromPlan`). Kullanım sayacı "Sailing taktik kurma". Gerçek Gemini ile denenmedi (bulut oturumunda anahtar yok).

## Sıradaki işler
0. Sailing'de (site sahibi hesabıyla) Taktik oluştur → Yeni taktik → Yapay zekaya anlat: birkaç durum dene; sahne kötüyse istem `TAKTIK_SYSTEM` düzeltilir.

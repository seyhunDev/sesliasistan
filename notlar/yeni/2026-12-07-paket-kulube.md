## Nerede kaldım

Paket kulübe bağlandı (Seyhun 2026-12-07 "paketleri kulübe taşı"; plan 5. adım). Kulüp hesabında (users.kulupHesap) yarış listelerinden gelen ve elle eklenen sporcular ücretsiz listede durur; pakette sayılan, antrenörlere verilen sporculardır (antrenorlar dolu; lib/server/paketSay.js sayOf kulup). Atama sunucudan: /api/antrenor-ata (sınır aşılırsa 402 → LimitSheet kulup). Antrenör ayrı paket saymaz. Başlangıç paketi adları (#1803) aynı; Paketim kartında "antrenöre verilen" yazısı. firestore.rules: antrenorlar alanını istemci değiştiremez. Bireysel ana hesaplarda eski sayım (bütün sporcular) sürüyor.

## Sıradaki işler

- Kurallar Firebase konsolundan yayınlanmalı. Telefonda denenmedi.

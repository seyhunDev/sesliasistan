## Nerede kaldım
- Tarama (2026-12-07) sonucu: menüde görünmeyen sayfalar adres yazılınca açılıyordu. `src/lib/sayfaIzni.js` (saf) + `app/(app)/layout.jsx` artık izinsiz sayfada ana sayfaya döner.
- Yalnız Velora sahibi: /settings/admin/*, /settings/tests, push-test, voice-test, /mail, /debts, /posts, /payments.
- Yalnız ana hesap (kulüp/bireysel): /settings/paket, /invoices. /kulup/antrenorler yalnız kulüp hesabı. /receipts sporcu/öğrenci/veli açamaz.
- /settings/report herkese açık kaldı (asistan oraya yönlendiriyor).
- Test: asistan alanı "Gizli sayfa adresle açılmaz" (kisi.mjs).

## Sıradaki işler
- Yeni gizli sayfa eklenirse ADMIN/SAHIP listesine ekle.

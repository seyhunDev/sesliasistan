## Nerede kaldım

- Kayıt ol (kayıt kapalıyken "Velora'ya katıl" başvurusu, açıkken "Hesap oluştur") ve tanıtımdaki Katıl formunda kulüp artık listeden seçilir; serbest yazı yok. Ortak satır `src/features/auth/KulupSec.jsx` → `ClubPick` (yeni `kagit` kâğıt görünüm, `yerel` girişsiz hazır liste). "Kulüpsüz devam et" duruyor.
- Hazır liste tek kaynak: `src/lib/kulupListe.js` (Dikili + 265 TYF kulübü); `clubs.js` BASE_CLUBS buradan; tanıtım `/api/kulupler`'den okur.
- Başvuru `kulupId` gönderir, sunucu adı listeden yazar (`lib/basvuru.js`); eski tanıtım önbelleği yazıyla da kabul edilir.
- Açık kayıtta seçilen kulüp profile yazılır (clubId, clubAsked), ilk açılışta "Kulübün?" yeniden sorulmaz.
- Firestore kuralı değişmedi.

## Sıradaki işler

- Uçtan uca testte bu işten olmayan 13 eski kırmızı: Ayarlar › Paketim yazısı, Takvime plan ekleme, alt çubuk/menü beklentileri (#1787 sade menü sonrası test güncellenmeli).

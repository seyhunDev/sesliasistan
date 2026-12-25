## Nerede kaldım
- Ürün tanıtım ve sipariş sayfası `/urunler` (statik: `public/urunler/`, next.config rewrite). Apple tarzı: Arvoyo uygulaması (gerçek ekran görüntüleri), Konsol, Telefon tutucu, Rüzgar ölçer, Kokpit Seti; 3D modeller "3D Tasarımlar" projesinden (three.js, `model.js`). Kaynak ve örnek sayfa: /mnt/project-files/tanitim-satis/ (Claude artifact NCq7LaYn9RECMY9jyU3dZH).
- Sipariş: form + Havale/EFT ya da kapıda ödeme. `/api/urun-siparis` GET katalog (herkese açık), POST sipariş (bal küpü, IP başına saatte 5, aynı telefon 10 dk), PATCH fiyatlar (yalnız Velora admin). Kayıt `orgs/{ana hesap}/urunSiparisler`, ana hesaba bildirim. Kurallar `src/lib/urunSiparis.js`; ana hesap bulma `src/lib/server/anaHesap.js` (başvuru ile ortak).
- Admin › Ürün siparişleri (`/settings/admin/siparisler`): siparişler (durum: yeni, ödendi, kargoda, teslim, iptal) ve fiyatlar.
- Fiyat girilmeyen ürün "Fiyat yakında", hiç fiyat yoksa sipariş kapalı. Havale için IBAN Admin › Paketler'deki ödeme bilgisinden (veloraAyar/odeme).
- Firestore kuralları değişmedi.

## Sıradaki işler
- Seyhun görünümü onaylayacak, gerçek fiyatları Admin'den girecek.
- Konsol ve set modelindeki mavi örnek rüzgar ölçer gerçek T006 ile değiştirilsin mi? (soruldu)

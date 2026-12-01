## Nerede kaldım

- Hesaplar'a her girişte sıra değişiyordu (Seyhun 2026-12-01). İki sebep düzeltildi:
  - Banka hesapları (Gösterilen hesaplar penceresi, ana sayfa toplamı) son özeti gelen hesap öne geçecek şekilde diziliyordu. Artık sabit: önce TL hesaplar, sonra hesap adı (Türkçe alfabe), son dört hane. Yeni hesap da bu kuralla yerine girer. `src/lib/mailBoard.js` `accountsOf`.
  - Banka hareketleri: defter yüklenmeden önce mailden gelen liste görünüyor, kimlikler farklı olduğundan aynı gündekiler yer değiştiriyordu. Satıra kaynaktan bağımsız içerik anahtarı (hesap | tutar | açıklama) eklendi; sıra: tarih/saat, eklenme zamanı, içerik anahtarı, kimlik. `src/lib/hesapRows.js` `rowOrder`.
- Test: elle.mjs "Hesaplar: hesapların sırası sabit". Telefonda denenmedi.

## Sıradaki işler

- Seyhun Hesaplar'a birkaç kez girip çıkarak sıranın sabit kaldığına baksın.

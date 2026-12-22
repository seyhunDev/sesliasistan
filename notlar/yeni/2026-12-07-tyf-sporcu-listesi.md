## Nerede kaldım

TYF sporcu listesi (Seyhun 2026-12-07, plan https://claude.ai/artifact/Xvn11A9uq5JWPLqiyHjFuL): Admin › TYF listesi (/settings/admin/tyf). TYF sitesinin Excel'i tarayıcıda okunur (lib/xlsxOku.js; SheetJS bu dosyada boş okuyor), lib/tyfListe.js satır + fark (yeni/değişen/çıkan), Seyhun hepsini ya da seçtiklerini onaylar → /api/tyf uygula. Liste tyfListe/p0…p7 (sicil'e göre parça, yalnız sunucu; kurallarda eşleşme yok = kapalı) + tyfListe/meta. Hesabı olan kulübe hemen, olmayana kulüp hesabı açılınca (kulupHesap tyfdenAktar) işlenir: sicil = tyfNo, lisans, doğum yılı, cinsiyet. Çıkan ya da kulübü değişen sporcu eski kulüpte arşive (passive), silinmez. Yarış listesinden gelen tam adlı sporcu gizli soyadlı TYF kaydıyla (ad aynı, soyad başı) birleşir, tam ad kalır. Ferdi ve yabancı uyruklu kulübe girmez. Soyadlar sitede gizli; kulüp sonra tamamlar. Emülatörde 12 kontrol geçti (gerçek dosya: 6599 sporcu, 4209 kulüplü).

## Sıradaki işler

- Seyhun Admin › TYF listesi › Excel yükle › Hepsini onayla (ilk yükleme). Telefonda denenmedi.
- İstenirse kulüp için toplu arşivle (şimdilik sporcu sayfasından tek tek).

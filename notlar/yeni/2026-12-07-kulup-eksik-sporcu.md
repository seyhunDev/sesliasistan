## Nerede kaldım

- Seyhun 2026-12-07: "daha önce giriş yapmış kulüpler yeni sporcuların hepsini göremiyor". Neden: TYF onayı önce listeyi (tyfListe) yazıp sonra hesabı olan kulüplere tek tek işliyordu; her kulüp için ayrı sorgu (kulupUid) yüzünden uzun onaylarda sunucu süresi doluyor, sondaki kulüpler eksik kalıyordu. Liste yazıldığı için ikinci yükleme farkı göstermiyordu, eksik kalıcıydı.
- Düzeltme: tyfSunucu.kulupHesaplari tek sorgu (kulüp → uid). Yeni /api/kulup-esitle: kulüp hesabı Sporcular sayfasını açınca TYF + havuzdan eksikleri tamamlar (TYF değişmediyse 30 dakikada bir; users.kulupEsit). kulupSporcuYaz değişmeyen kaydı yazmaz, kulübün arşivlediği sporcu arşivde kalır.
- Admin › Kulüpler hesap satırında "TYF listesinde n" (sporcu sayısıyla karşılaştırma için).
- Kulüp hesabının menüsünde "Antrenörler" (/kulup/antrenorler; hesapGorunum kulup seçeneği, sade menü listesine eklendi).

## Sıradaki işler

- Seyhun'un kendi (Dikili) hesabında kulupHesap yok: TYF oraya işlenmez (bilerek).

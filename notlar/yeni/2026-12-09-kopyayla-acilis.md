## Nerede kaldım

- Sayfalar telefondaki kopyayla açılıyor (Seyhun 2026-12-09, "A + B + C").
- B: `src/lib/firebase/swr.js` `fastGet` ekranda gösterilecek okumalarda getDoc/getDocs yerine kullanılıyor:
  - Sunucu 300 ms içinde cevap verirse o gösterilir, vermezse Firestore önbelleğindeki kopya hemen gösterilir.
  - Sunucunun cevabı kopyadan farklıysa `sa-fresh` olayı çıkar. `components/ui/FreshPage.jsx` sayfayı bir kez yeniden kurar ve SyncLine görünür. Yazarken, pencere açıkken ya da 15 sn içinde ikinci kez yapılmaz.
  - Kullanılan yerler: sporcu listesi/detay, ortak yarışlar, yarış site belgeleri, etkinlikler, fitness programları ve değerlendirmeler, beslenme, yoklamam, bilgi günü kaydı.
  - Yazmadan önceki okumalarda (silme, tekrar kontrolü, takımlar, para) kullanılmadı.
- A: `newVersion.js` uygulama arkaya gidince sürümü hemen soruyor. 30 sn'den uzun arkada kalınca yeni sürümü görünmeden alıyor (eskiden 3 dk).
  - Sınır: iPhone'da arkadaki uygulamanın kodu durur. Bu yüzden yeni sürüm yine de ilk sayfa geçişinde tam yüklemeyle gelir; Next sürüm farkında bunu kendisi yapıyor.
- C: Firestore önbelleği `cacheSizeBytes` 40 MB (clientApp.js). Anında açılış kopyası zaten en çok 2,5 MB.
- Telefonda denenmedi.

## Sıradaki işler

- Diğer sayfalardaki tek seferlik okumalar da gerekirse `fastGet`'e geçirilir. Yazmadan önceki okumalara dokunulmaz.
- iPhone'da kodun telefonda kalması (App-Bound Domains + service worker, Xcode gerekir) ertelendi.

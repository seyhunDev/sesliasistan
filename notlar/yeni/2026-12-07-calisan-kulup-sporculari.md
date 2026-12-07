## Nerede kaldım
- Çalışan hesabı (normal kullanıcı, kind staff) Sporcular'da "Bu hesabın sporcuları görme izni yok" görüyordu: sporcu listesi yalnız ana hesabın kendi verisi (/api/sporcu-giris yalnız owner). Artık çalışanda hata yerine "Kulübün sporcuları" listesi (yalnız görme, arama): /api/havuz liste çalışana da açık; kulüp = kendi clubId, yoksa bağlı ana hesabın clubId. Firestore kuralı değişmedi (havuz sunucudan).
## Sıradaki işler
- Çalışan hesabıyla telefonda deneme.

## Nerede kaldım

- Admin › Başvurular › başvuru › "Hesabı aç" (yalnız Antrenör ve Kulüp başvurusu): `/api/basvuru-hesap` kendi alanı olan ana hesap açar (kullanıcı adı = başvurudaki e-posta, şifre üretilir, e-posta doğrulanmış sayılır, kulüp listeden seçildiyse profile yazılır). Başvuru "Hesap açıldı" olur.
- Seyhun'un isteğiyle ŞİMDİLİK şifre başvuru kaydında (hesap.sifre, yalnız ana hesap okur) duruyor ve Admin'de görünüyor; "Giriş bilgilerini kopyala" adres + kullanıcı adı + şifreyi tek mesaj yapar.
- Firestore kuralı değişmedi.

## Sıradaki işler

- Şifreyi gizleme (Seyhun "sonra gizleyeceğiz"): hesap.sifre alanını silme ya da gösterip silme.
- Sporcu/veli başvurusunda hesap açma yok (antrenörü açar).

## Nerede kaldım

- Seyhun 2026-12-08 (örnek QDduGESr1FTnLsXZxkHt93 "Yap"): kulüp hesabı Sporcular › Antrenörler › antrenör sayfası (?a=<uid>; iPad'de solda liste sağda sayfa): fotoğraf (ProfilePhoto, members.photo), ad + telefon Düzenle, Giriş bilgileri (kullanıcı adı, şifre, kopyala; eski antrenörde "Kayıtlı değil" → Yeni şifre ver), Sporcuları (Çıkar, + Sporcu ver), ⋯ Yeni şifre ver / Arşivle (Arşivden çıkar) / Sil. Ekle: fotoğraf, ad, telefon, kullanıcı adı, şifre → antrenör sayfasına gider.
- Sunucu /api/kulup-antrenor (giris, sifre, duzenle, arsiv, sil). Şifre yalnız kulüp hesabının açtığı/yenilediği antrenörlerde top-level antrenorGiris/{uid} {org, login, sifre}: kural eşleşmesi yok = istemci okuyamaz (emülatörde denendi). /api/staff POST kulüp hesabıysa yazar.
- Arşiv: members.status "archived", Auth disabled, sporcular kalır. Sil: status "left", silindi, Auth disabled (silinmez), antrenorlar'dan çıkar, şifre kaydı silinir; veri kalır. Admin › Kulüpler › kulüp: "Antrenörler" bölümü etiketli (Arşivde/Silindi/Ayrıldı) (op antrenorler).
- Firestore kuralı değişmedi.

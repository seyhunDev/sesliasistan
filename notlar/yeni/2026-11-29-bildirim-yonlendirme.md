## Nerede kaldım
- Bildirim denetimi (Seyhun 2026-11-29: "sporcuya, normal kullanıcıya, ana hesaba hangi bildirimler gidiyor, hatalı olmasın"; telefonda denenmedi). Tüm gönderen yerler tarandı, sahte sunucuyla uçtan uca denendi (`npm run test:bildirim`).
- Hata 1: sporcu antrenmanı "yeni antrenman" bildirimiyle öğreniyor ama plana kişi olarak yazılmadığı için değişikliği, iptali (rüzgâr) ve hatırlatması ona gitmiyordu. Düzeltme: `lib/reminders.js` heardOf (antrenmanda `plan.notified` kişileri) + remindRecipients; `/api/notify` "changed" bunlara da gönderir; zamanlayıcı (plan-reminders.mjs) hem plana özel hem kişinin kendi hatırlatmasında bunları sayar. Antrenman dışı planda değişiklik yok.
- Hata 2: paket bildirimleri (`/api/paket`) ve arama kotası (`callUsage.js`) türsüzdü (payload.cat); artık `paket` ve `calls`. Test: her sunucu bildiriminde cat var.
- Hata 3: ana hesaba gösterilen "gitmedi" nedeni "Sporcuya ... ve mesaj" diyordu; mesaj sporcu tarafında 2026-11-25'ten beri kapalı. Metin düzeldi, eski test (sporcuya mesaj gider) kurala göre düzeldi.
- Test: bildirim.mjs "Antrenmanın tüm yolu (sporcu)" ve "Her bildirimin türü var" grupları.

## Sıradaki işler
0. Telefonda: yeni antrenman ekle (sporcu hesabı bildirimi alsın), saatini değiştir, iptal et; sporcuya ikisi de gelmeli. Hatırlat 1 saat seç, sporcuya hatırlatma gelmeli.
1. Bildirim metinlerinin profesyonel hâli (başlık + ayrıntı iki satır, Android'de tek renk küçük simge) örnek sayfada, Seyhun'un "yap"ını bekliyor.

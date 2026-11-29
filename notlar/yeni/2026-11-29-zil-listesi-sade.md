## Nerede kaldım
- Zil listesi sade (Seyhun: "yoklama alınmadı ... ekranda bir kere gösterilsin ... böyle bildirim olarak gelmesin. Başka ne var gereksiz?"; telefonda denenmedi):
  - "Yoklama alınmadı" artık bildirim değil (plan-reminders sendAttRemind kalktı). Uygulama açıkken antrenman bitince (bitiş yoksa gün batımı) yoklama girilmediyse altta bir kez uyarı: `features/athletes/AttNote.jsx` (Yoklama al / ×; users.attShown, lib/attRemind attNoteDue). Yönet › Günü bitir penceresinde kanalda kimse yoksa "Yoklama alınmadı · Al" satırı (BilgiAntrenman).
  - Zil listesi kendiliğinden temizlenir: `lib/inbox` inboxPrune (ekran, simge sayısı, sunucu yazarken): süresi geçen (exp: plan hatırlatması planın saatinde, saatsizde 12 saat), geçmiş günün özeti (summary/evening/weekly-tarih), eski att-remind satırları, okunmuş ve 3 günden eski.
  - Banka hesap özeti tek satır (etiket "mail-ozet", yenisi eskisinin yerine); Ayarlar › Günlük özetler › "Hesap özeti" anahtarı (users.mailMute; aidat/fatura/kart bildirimleri yine gider).
  - Testler: bildirim.mjs "Zil listesi sade" (6 durum); elle.mjs "simge sayısı" saati sabitlendi.

## Sıradaki işler
0. Telefonda: antrenman bitince yoklama almadan uygulamayı aç, altta "Yoklama alınmadı" bir kez çıksın; zilde dünkü özet ve geçmiş hatırlatmalar görünmesin.

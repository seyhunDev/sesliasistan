## Nerede kaldım

- Kısa tanıtım (/tanitim/kisa) sadeleşti (Seyhun 2026-12-09 "daha sade, kısa, profesyonel, başlangıcı değiştir"; örnek UGZJHjtBki6xQxFh3V1a9T, "yeni tasarımları kullan, alt yazıyı kaldır"): uygulamanın B kâğıt görünümü, 6 sahne (Denizde, Video, Simülatör, Ana sayfa, Sporcu, Yarış), her sahnede tek cümle (ekrandaki cümle = ses), toplam ~45 sn.
- Açılış: logo, "Velora", "Denizde, kıyıda ve yarışta." (ses "giris"); kapanış: "Sezona hazır mısın?" + Hemen katıl / Giriş yap. Müzik daha kısık.
- Yeni klipler: ana-t/i (ana sayfa Şimdi kartı, Başlat, Hava satırı), katil-t/i (sporcu Katıl, 3-2-1 penceresi). yonet ve etiket yeniden kaydedildi. Toplu antrenman ve antrenör Fitness sahneleri çıktı (dosyaları uzun tanıtım kullanıyor, silinmedi).
- Ses cümleleri src/lib/tanitimSes.js: giris, son ve <v>-1 (yonet, etiket, simulator, ana, katil, yaris). ?app (Atla, bitti) ve ses kapısı aynı.

## Sıradaki işler

- Yeni sesler ilk yayında canlıdan bir kez üretilir; ikinci "Netlify yayın" ile dosya olarak gelir.
- Yarış klibinde örnek yarış hâlâ "Didim Kulüp Yarışı · Didim, Aydın".

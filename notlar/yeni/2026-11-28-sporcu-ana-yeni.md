## Nerede kaldım

- Sporcu ana sayfası yönetim paneli diline geçti (lacivert + tek mavi, pano.css `.pro.sp`), örnek https://claude.ai/artifact/UuzwkxoGUEy1Q6uabvLj61 v4 onaylandı ("Yap" 2026-11-28).
- Katıl kartı yazısız: arkada sakin tekne videosu (public/vitrin/katil.mp4, Sailing'in tekne çizimleriyle 20 sn döngü), ortada tek düğme. Yönet günü başlattıysa "Katıl", yalnız antrenman varsa "Tekne ekranı".
- Velora Sailing kartı (sporcu, antrenör, ana hesap): her gün başka senaryo, gerçek animasyonu (SailDay.jsx, Sailing kodu public/vitrin/sail/ kopyası), önce izlenmeyenler; İzle → /sailing?s=kimlik, Daha fazlası → Sailing ana sayfa, ↻ başka senaryo.
- İngilizce kartı sıradaki kalıp: boşluk kendiliğinden dolar, Başla → /english?k=kimlik doğrudan o kalıp.
- Telefonda denenmedi.

## Sıradaki işler

- Sailing'de izlenenler Sailing sitesinde (ps.watch.v1) duruyor, Velora göremiyor; Velora yalnız karttan açılanları hatırlıyor (sa-sail-izlenen). Sailing'in izleneni Velora'ya postMessage ile bildirmesi için Sailing projesine komut verilebilir.
- Sailing'e yeni senaryo eklenince public/vitrin/sail/ yeniden kopyalanmalı.

## Tasarım

- Sporcu ana sayfası sırası (telefon): fitness · Katıl · Sailing senaryosu · İngilizce · Yarışım · kutular; iPad: sol Katıl + kutular + hava, sağ Sailing + İngilizce + Yarışım.

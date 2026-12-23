## Nerede kaldım

- Antrenmanı yönet "Sade" (Seyhun 2026-12-23 "Apple'ın tasarım anlayışını kullan", örnek TZ8tQgEhq9DDAzhraZTtYA "Yap"); Halka (#1960) ve önceki Yörünge/Petek/Kadran/Kronometre fikirleri reddedildi.
- iPhone Zamanlayıcı gibi: harita üstte (köşelerde küçük cam ‹ ⤢ ⋯), altında büyük başlık (kanal adı) + "9/10 bağlı · rüzgâr" (dokun = kanal penceresi), kocaman ince süre (`PanelClock` → `.bzs`), ince ilerleme çizgisi, iki yuvarlak düğme: "2 dk" (1–5 seçici, `chooseDur` varsayılanı tutar; 3-2-1'de Vazgeç) ve Başlat/Durdur. 5 dk'da 5·4·1·0, start sonrası "Start hh:mm".
- Sporcular düz gruplu liste (`Satirlar`, `.bzl`): canlı nokta, numara, tam ad, kn ya da ceza, ›; dokun = sporcu penceresi (tapAth), basılı tut eskisi gibi. Eski Kareler kaldırıldı.
- Alt çubuk: ⌨ · turuncu "Hepsiyle konuş" (konuşurken kırmızı "Bitir ve gönder") · Video.
- Düzen: dik telefon (harita 27dvh, kısa ekranda 22dvh ve süre düğmelerin arasında), yan telefon (harita solda 40vw), iPad yatay (sağda 28rem sütun), iPad dik (harita 36dvh, ortalı 40rem). ⤢ büyütülmüş harita eskisi gibi (üstte cam kapsülde ad). CSS `bilgi.css` sonundaki "YÖNET · Sade"; Halka CSS'i silindi.
- Telefonda denenmedi.

## Sıradaki işler

- Seyhun denedikten sonra boyut ayarı; tanıtım güncellemesi sorusu.
- Düzeltme: #1961'de `Satirlar` bileşeni ve `sailNo` eksik kalmıştı (Yönet sporcu listesi çizilince ReferenceError); BilgiAdmin.jsx'e eklendi (CSS .bzl hazırdı). Liste boşsa çizilmez.

## Nerede kaldım
- Antrenman Yönet her açılışta "konum izni" soruyordu. Neden: iPhone uygulaması canlı siteyi WKWebView'da açıyor; WebKit sitenin konum iznini saklamıyor, her açılışta yeniden soruyor.
- Çözüm: iPhone uygulamasında navigator.geolocation telefonun kendi konumundan geliyor (`src/lib/nativeGeo.js`, `VeloraPlugin.swift` Konum: geoStart/geoStop, "geo" olayı). İzin bir kez sorulur (Ayarlar › Velora › Konum). Sayfalar değişmedi.
- Xcode ile yeniden kurulum gerekir; eski kurulumda eskisi gibi çalışır. Ana ekran web uygulamasında (PWA) iOS her açılışta sormaya devam eder, web tarafından düzeltilemez.

## Sıradaki işler
- Telefonda dene: Xcode kurulumu sonrası Yönet'i aç, kapat, tekrar aç; izin sorulmamalı.

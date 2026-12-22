## Nerede kaldım
- Yarış Yönet grupları (Seyhun 2026-12-10 "Yap", örnek PKvcgGxVKJ1Fcf1GFCnDat): Yosun Cup listesi tek liste oluyordu.
  - pdfLines.tableOf: "Sınıf Adı", "Yelken / Tekne No." başlıkları; alt satıra taşan sınıf/ad/kulüp ("OPTIMIST" + "JUNIOR") üstteki sporcuya eklenir. Yosun Cup: Optimist 31, Optimist Junior 58, Optimist Bambino 25.
  - roundScore: FLEETS sınıf grupları (Optimist, Optimist Junior, Bambino, ILCA 4/6/7, 420, Techno 293), fleetOf, grpName; cleanGroups bunları da kabul eder; groupsOn sınıf grubu listesini final gibi sonraki günlere taşır.
  - lib/fleetSplit: classGroups (öneri), groupNamesOf ("Optimist, Junior ve Bambino olacak, 3 grup"), matchGroups (sınıf/kategoriden); eşlenemezse /api/race-groups (Gemini, ad gitmez).
  - GrupSor penceresi: "N grup buldum" + Böyle grupla / Tek grup / Değiştir (yaz). Kayıt listesi (EntriesView) ve Gruplar sekmesi (PDF'te grup yoksa) açar; listede grup yoksa "Grupla" bağlantısı.
  - Asistan: yarış sayfasında ya da Yarış Yönet'te "bu yarışta Optimist, Optimist Junior ve Bambino olacak" → raceHereCommand op groups (isler/yaris.js).
  - Telefonda denenmedi.

## Sıradaki işler
- Yosun Cup listesini yeniden yükleyince gruplar Yönet'te ayrı kare/start olarak görünüyor mu, Seyhun'la bak.

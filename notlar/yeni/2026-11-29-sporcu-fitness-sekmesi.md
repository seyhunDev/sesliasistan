## Nerede kaldım
- Sporcu alt çubuğuna Fitness sekmesi (Seyhun 2026-11-29: "alt tabda da bir fitness butonumuz olsun… programı yoksa henüz bir program eklenmemiş yazsın"; telefonda denenmedi): sporcu ve öğrenci alt çubuğu Ana sayfa · Takvim · Fitness · İngilizce (veli görmez, fitness'ı yok). `src/lib/hesapGorunum.js` TABS.sporcu + `tabsOf(view, kind)`; TabBar ve SideNav kind geçirir. Fitness sekmesi mevcut sporcu sayfasını açar (`AthleteFitness.jsx`); programı yoksa yalnız "Henüz bir program eklenmemiş" (eski yazı "Programın hazırlanıyor"). Program atanınca (antrenör ya da uzman, plan people:[uid] + fit.for) aynı sayfada bugünün antrenmanı, hafta, Antrenmana başla görünür.

## Sıradaki işler
0. Telefonda sporcu hesabıyla (ya da Ayarlar › Görünüm › Sporcu gibi gör) alt çubukta Fitness'a dokun: programsızken yalnız "Henüz bir program eklenmemiş", program atanınca program.

## Nerede kaldım
- Yarış cezaları (Seyhun 2026-12-08, örnek LEvNfdnqCndaktbx2MS7qM "Yap"):
  - Yarış Yönet sporcu › Ceza: yeni `CezaSheet.jsx` (numara + ad, büyük kareler: Sarı bayrak + PEN_CODES, dokun = verildi ve kapanır, "Cezayı kaldır"). Seçili sporcu yeniden seçilmez. Grup arama penceresi (PenSheet) yalnız Cezalar sekmesi "+ Ceza"da.
  - Sarı bayrak artık yarışa da yazılır: `raceLive.rounds[start].sb { yelken: 1 }` (cleanEntry/entryPatch/saveRounds dropSb). Uygulamada olmayan sporcuya da verilir; uygulamadaysa eskisi gibi bilgi cezası "sb" de gider. Puana girmez.
  - Antrenör/kulüp Yarış İzle: karede rozet (grubun bugünkü son yarışındaki ceza, sarı bayrak sarı), yeni Cezalar sekmesi (`cezaList` lib/raceRounds.js; yarış yarış, en yeni üstte, yalnız kendi sporcuları). iPad yatay (≥60rem landscape): sağda Cezalar hep açık, sekme gizli.
  - Sporcu tekne ekranı (`/bilgi?yaris=`): `/api/canli?sure=1` `pens` (her grubun bugünkü son yarışı, ad ile); kendi cezası kırmızı, sarı bayrak sarı şerit (Bayraklar `pens`), yelken no ya da adla eşleşir.
## Sıradaki işler
- Telefonda denenmedi; sporcu şeridi önizlenmedi.

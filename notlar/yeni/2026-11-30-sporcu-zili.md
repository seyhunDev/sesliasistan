## Nerede kaldım
- Sporcunun zili (Seyhun: "sporcu bildiriminde yapılacaklar diye bir alan gösteriyor, göstermeyelim ... hepsi aynı gün perşembe antrenman yeni plan ... gereksiz bildirim olmasın"; telefonda denenmedi): sporcu tarafında (sporcu, öğrenci, veli) "Senin için" penceresinde Yapılacaklar yok (paylaşılan her antrenman "yeni plan" satırı oluyordu). Zil yalnız ona özel satırları gösterir: `lib/notifyRules` tagCat/showInbox (sporcu: plan/remind/done-plan = antrenman, fit/fitn; veli: absent, dues). Simgedeki sayı da aynı süzgeçle (DataProvider, recordInbox, /api/badge).
  - Testler: bildirim.mjs "Sporcunun zili" (5 durum).

## Sıradaki işler
0. Telefonda sporcu hesabıyla zili aç: Yapılacaklar yok, yalnız antrenman ve fitness bildirimleri.

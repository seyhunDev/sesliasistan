## Nerede kaldım
- Ortak sporcu havuzu (Seyhun 2026-12-07 "Yap"): üst düzey sporcuHavuz/{ad anahtarı~kulüp} (lib/havuz.js; ad sırası/büyük harf fark etmez). Yazma ve okuma yalnız sunucudan: /api/havuz (ekle: yalnız Velora ana hesabı; liste: kendi kulübünün kayıtları; birak: bağı kaldır), sunucu işleri lib/server/havuzSunucu.js. firestore.rules değişmedi (istemci erişimi yok).
- Girişler: Yarış Yönet › Gruplar PDF yükleme, yarış açılınca kayıt listesi (cihazda bir kez, poolOnce), /api/sporcu-ekle (elle eklenen sporcu antrenörün kulübüyle, yarış listesinden eklenen raceClub kulübüyle; by { uid: sporcu id }). Kulübü bulunamayan liste kaydı clubId "" ile gizli durur.
- Sporcular sayfası: "Kulübünün sporcuları · n" (features/havuz/KulupSporcu.jsx) yalnız listede yeni kulüp sporcusu varsa; seç, ekle (paket sınırı sunucuda). Sporcu silinince yalnız bağ kalkar.

## Sıradaki işler
- Admin için havuzdan silme düğmesi, KVKK notu; sonuç listelerinden (Sonuçlar yükleme) havuza ekleme.

## Nerede kaldım
- Veli takvimi PDF (telefon + A4) ve canlı takvim artık Kamp ve Toplantı planlarını da gösteriyor (Seyhun 2026-12-17). Her tür kendi rengiyle: Yarış turuncu, Kamp kahverengi, Toplantı mor. Lejant yalnız takvimde olan türleri gösterir.
- Kod: `lib/veliTakvimi.js` parentEvents / eventKinds / EVENT_KINDS; PDF'ler kc(kind); `lib/canliTakvim.js` races alanı (adı uyum için aynı) artık `kind` ve Toplantı için `time` taşır.
- Genel / Diğer planlar bilerek girmez (kişisel olabilir, #1597 kararı).
- Canlı link zaten tek: "Linki kopyala" var olan kodu kullanır, değişiklik birkaç dakika içinde (5 dk önbellek) sayfaya yansır.
- Dikili Yelken sitesindeki takvim sayfası (`/mnt/project-files/veli-takvim-sayfa/takvim.html`) renkler için güncellendi; talimat artifact'i yenilendi, Seyhun bir kez yapıştırmalı. Eski sayfa yeni veriyle çalışır (hepsini turuncu "Yarış" gösterir).

## Sıradaki işler
- Tanıtım güncellemesi sorusu.

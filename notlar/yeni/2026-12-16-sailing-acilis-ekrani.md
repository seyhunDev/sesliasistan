## Nerede kaldım
- /sailing: giriş anahtarı alınırken ve Velora Sailing yüklenirken boş (beyaz görünen) kâğıt yerine Sailing'in açılış ekranının aynısı çizilir (`SailingBoot` in `src/app/(app)/sailing/page.jsx`). Sailing çerçevede ilk boyamada `{ type: "velora-sailing", event: "boot" }` gönderir (Sailing v1.290), çerçeve o an görünür; `onLoad` yedek.

## Sıradaki işler
- Gerçek iPhone'da Velora → Velora Sailing açılışını dene.

## Tasarım
- `SailingBoot` ölçüleri Sailing `src/js/app-shell.js` `.vboot` ile aynı tutulur; biri değişirse öteki de.

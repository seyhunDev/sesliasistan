## Nerede kaldım
- Seyhun 2026-12-22: ana hesaptan çıkılan, sonra sporcu hesabıyla girilen telefona ana hesabın bildirimleri gelmeye devam ediyordu.
- Neden: çıkışta cihaz kaydı (users/{uid}.push) telefonun yazma kuyruğuyla siliniyordu (3 sn sınır, iPhone anahtarı geç geliyor); girişte /api/push-claim yalnız yeni hesap bildirimi açtıysa eski hesaptan siliyordu.
- Çözüm: /api/push-claim `release: true` (giren hesap bildirimi açmamış olsa da telefon diğer hesaplardan çıkarılır, her oturumda bir kez, izin sormaz) ve `forget: true` (çıkışta sunucu çağıranın hesabından da siler). Telefonun son anahtarı localStorage `sa_push_dev` (çıkışta silinmez, KEEP_LOCAL).
- Ana hesabın bildirimleri başka sporculara hiç gitmez: her bildirim yalnız o hesabın kendi push kayıtlarına gider.
- Test: npm run test:bildirim › "Telefonda hesap değiştirme".

## Sıradaki işler
- Telefonda denenmedi: ana hesaptan çık, sporcu hesabıyla gir, ana hesaba bildirim gönder; o telefona gelmemeli.

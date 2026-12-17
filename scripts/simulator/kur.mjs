// SİMÜLATÖR ALTYAPISI: gerçek uygulama + sahte Firebase (emülatör) + örnek kulüp verisi.
// Uygulama kodunun aynısı çalışır (birebir görünüm); gerçek veriye hiç dokunulmaz, yapay zekaya istek gitmez.
// Uygulama değişince simülatör yeniden çalıştırılır, animasyon kendiliğinden yeni görünümü alır.
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";

const { startEmulator, seed, AUTH_HOST, FS_HOST, PROJECT } = await import("../asistan-ekran-test/emulator.mjs");
const { startServer } = await import("../tam-test/sunucu.mjs");

export const SIFRE = "Ornek1234";
export const VELORA_ADMIN = readFileSync(new URL("../../src/lib/sharedRace.js", import.meta.url), "utf8").match(/VELORA_ADMIN\s*=\s*"([^"]+)"/)[1];
export { AUTH_HOST, FS_HOST, PROJECT, seed };

export async function kur({ log = console.log, port = 3927 } = {}) {
  const emu = await startEmulator({ log });
  const key = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
  log("    Uygulama açılıyor (ilk derleme 1-3 dakika)…");
  const server = await startServer({
    port,
    log,
    env: {
      NEXT_PUBLIC_TEST_EMULATOR: `${AUTH_HOST},${FS_HOST}`,
      NEXT_PUBLIC_ALLOW_SIGNUP: "1",
      FIREBASE_CLIENT_EMAIL: `deneme@${PROJECT}.iam.gserviceaccount.com`,
      FIREBASE_PRIVATE_KEY: key,
      FIRESTORE_EMULATOR_HOST: FS_HOST,
      FIREBASE_AUTH_EMULATOR_HOST: AUTH_HOST,
      GCLOUD_PROJECT: PROJECT,
    },
  });
  return { url: server.url, stop: async () => (await server.stop(), await emu.stop()) };
}

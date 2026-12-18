import { Icon } from "@/components/ui/Icon";
import { FadeImg } from "@/components/ui/FadeImg";
import { toMs } from "./ChatProvider";
import { locale, t as tr } from "@/lib/i18n";

export const ONLINE_MS = 7 * 60e3; // "son görülme" 5 dakikada bir yazılır (ChatProvider SEEN_MS)
const dayKey = (ms) => new Date(ms).toDateString();

// Liste zamanı: bugün saat, dün "Dün", bu hafta gün adı, daha eski tarih
export function listTime(v) {
  const t = toMs(v);
  if (!t) return "";
  if (dayKey(t) === dayKey(Date.now())) return new Date(t).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (dayKey(t) === dayKey(Date.now() - 864e5)) return tr("Dün");
  if (Date.now() - t < 6 * 864e5) return new Date(t).toLocaleDateString(locale(), { weekday: "long" });
  return new Date(t).toLocaleDateString(locale(), { day: "numeric", month: "short" });
}
export const hm = (v) => (toMs(v) ? new Date(toMs(v)).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) : "");
export function dayText(v) {
  const t = toMs(v);
  if (dayKey(t) === dayKey(Date.now())) return tr("Bugün");
  if (dayKey(t) === dayKey(Date.now() - 864e5)) return tr("Dün");
  return new Date(t).toLocaleDateString(locale(), { day: "numeric", month: "long", weekday: "short" });
}
export const sameDay = (a, b) => dayKey(toMs(a)) === dayKey(toMs(b));

// "çevrimiçi" ya da "son görülme 14:05 / dün 21:10 / 12 Eki"
export function seenText(lastSeen) {
  const t = toMs(lastSeen);
  if (!t) return "";
  if (Date.now() - t < ONLINE_MS) return tr("çevrimiçi");
  if (dayKey(t) === dayKey(Date.now())) return tr("son görülme {t}", { t: hm(t) });
  if (dayKey(t) === dayKey(Date.now() - 864e5)) return tr("son görülme dün {t}", { t: hm(t) });
  return tr("son görülme {t}", { t: new Date(t).toLocaleDateString(locale(), { day: "numeric", month: "short" }) });
}
export const isOnline = (p) => !!p && Date.now() - toMs(p.lastSeen) < ONLINE_MS;

export const initialsOf = (n = "") =>
  String(n)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0].toLocaleUpperCase("tr-TR"))
    .join("") || "?";

// Kişiye göre sabit renk (aynı kişi hep aynı renk; yazı ile zemin arası yeterli kontrast)
const TONES = [
  "bg-[#dcefe7] text-deep dark:bg-[#1f3d35] dark:text-[#9fdcc8]",
  "bg-[#f3e3cf] text-[#8a4f0c] dark:bg-[#43321d] dark:text-[#f0c38a]",
  "bg-[#dcebe0] text-[#2f6446] dark:bg-[#233a2b] dark:text-[#9fd8b2]",
  "bg-[#f1dcdc] text-[#8e3a34] dark:bg-[#442827] dark:text-[#f2aaa2]",
  "bg-[#e5e0f0] text-[#553f86] dark:bg-[#322b47] dark:text-[#c6b8f2]",
  "bg-[#dbe9e9] text-[#2c6262] dark:bg-[#213a3a] dark:text-[#9ad4d4]",
];
export const toneFor = (key = "") => TONES[[...String(key)].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];

// Yuvarlak kişi/grup simgesi; online: yeşil nokta. text: harf boyutu (avatar boyutuna göre)
// photo: profil fotoğrafı adresi (varsa baş harflerin yerine)
export function Avatar({ name, icon, online, size = "size-12", tone, text = "text-[0.9375rem]", photo }) {
  return (
    <span className={`relative grid ${size} shrink-0 place-items-center rounded-full ${tone || toneFor(name)} ${text} font-semibold tracking-tight`}>
      {icon ? <Icon name={icon} className="size-[45%]" /> : initialsOf(name)}
      {!icon && photo && <FadeImg src={photo} className="size-full rounded-full object-cover" />}
      {online && <span className="absolute bottom-0 right-0 size-[28%] min-h-2.5 min-w-2.5 rounded-full bg-[#34a853] ring-2 ring-bg" />}
    </span>
  );
}

// Gönderildi / iletildi / okundu (benim mesajım): saat bekliyor, tek tik sunucuda, iki gri tik herkese ulaştı, iki mavi tik herkes okudu
export function Ticks({ read, delivered, pending, readTone = "text-sky-300" }) {
  if (pending) return <Icon name="clock" className="size-3 opacity-70" />;
  return <Icon name={read || delivered ? "checks" : "check"} className={`size-3.5 [stroke-width:2.5] ${read ? readTone : "opacity-70"}`} />;
}

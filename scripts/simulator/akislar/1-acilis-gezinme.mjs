// Akış 1: uygulama açılır, ana sayfa, alt çubukla sayfalarda dolaşma (giriş yapılmış antrenör).
import { ANTRENOR } from "../ornek-kulup.mjs";
export default {
  ad: "Açılış ve sayfalarda dolaşma",
  kim: "Antrenör (giriş yapılmış)",
  hesap: ANTRENOR.email,
  isit: ["/calendar", "/tasks", "/"],
  adimlar: [
    { yazi: "Velora açılır", git: "/", bekle: 3500 },
    { yazi: "Ana sayfa: bugün, hava, sporcular", kaydir: 500, bekle: 1800 },
    { yazi: "Aşağıda kalan kutular", kaydir: 600, bekle: 1800 },
    { yazi: "Yukarı dön", kaydir: -1100, bekle: 1200 },
    { yazi: "Takvim", dokun: { rol: "link", ad: "Takvim", tam: true }, bekle: 2600 },
    { yazi: "Görevler", dokun: { rol: "link", ad: "Görevler", tam: true }, bekle: 2600 },
    { yazi: "Ana sayfaya dön", dokun: { rol: "link", ad: "Ana sayfa", tam: true }, bekle: 2600 },
  ],
};

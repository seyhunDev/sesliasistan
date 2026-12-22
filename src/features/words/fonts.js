import localFont from "next/font/local";

// İngilizce Hatırla "Altyazı" ekranının başlık yazısı (Seyhun 2026-11-25 A · Altyazı seçti): film altyazısı gibi iri, yuvarlak hatlı.
// Dosyalar depoda (fonts/, Google Fonts Bricolage Grotesque, OFL): 2026-12-07'de Google'ın bu yazı tipine verdiği CSS (font-stretch)
// Next'in derlemesini kırdı, yayın durdu; yerel dosyayla derleme Google'a bağlı değil. Yalnız bu ekranda kullanılır.
export const enHead = localFont({
  src: [
    { path: "./fonts/bricolage-600.ttf", weight: "600", style: "normal" },
    { path: "./fonts/bricolage-700.ttf", weight: "700", style: "normal" },
    { path: "./fonts/bricolage-800.ttf", weight: "800", style: "normal" },
  ],
  display: "swap",
  variable: "--en-font",
});

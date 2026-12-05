// Hazır hareket animasyonları (Seyhun 2026-11-27): Higgsfield'da (Kling 3.0 Omni) hazır programın fotoğraflarından üretildi,
// küçültülüp (≈0,2–0,4 MB) Higgsfield'ın kalıcı adresine kondu. Ana hesap Hareketler › "Animasyonlar" ile bir kez alır:
// sunucu (/api/fitness-anim, action "import") videoyu indirip Storage'a (orgs/{org}/fitMedia) yazar, harekete { a: true, hf: id }
// olarak eklenir. Ayakta yapılanlarda kız ve erkek yan yana, yerde yapılanlarda tek kişi (hareketten harekete kız/erkek sırayla).
// Yeni video eklemek: listeye { id, name, url } satırı (name hazır programdaki ad). Liste ve adresler:
// /mnt/project-files/fitness-animasyon/liste.md (proje dosyaları).
import { libEntry } from "./library";

const CDN = "https://d2ol7oe51mr4n9.cloudfront.net/user_3MhQKkyxfjSy1iPjd2Pchp5WjUF/";
export const ANIM_HOST = /^https:\/\/d2ol7oe51mr4n9\.cloudfront\.net\/[\w/-]+\.mp4$/;

export const ANIMS = [
  { id: "d3b0560c-aee1-4924-a938-c0212987f60b", name: "Sırt çantalı squat" },
  { id: "00b10595-3b89-42fb-9eb5-543bab8c96cc", name: "Sırt çantalı split squat" },
  { id: "91a5b67e-e730-4902-a17e-111277722e87", name: "Side plank kısa kol" },
  { id: "51d511fc-3fce-4378-8143-bfb2eac51af9", name: "Tek bacak Romanian deadlift" },
  { id: "3226e6b6-7eec-407f-bf51-1f1bf226da18", name: "Band row" },
  { id: "de9a25b1-2e48-4dd5-94fd-be12fd7e4ea7", name: "Eğimli şınav" },
  { id: "f24ada6e-3c27-48ce-a2ef-2776cc04922c", name: "Crocodile breathing" },
  { id: "e8cc25ec-edd6-4ffe-8787-e2a7dbe90cec", name: "Open book" },
  { id: "87f91bb6-617d-4c54-9384-146864c06e78", name: "Hip hinge drill" },
  { id: "9781fcfa-8c1c-4694-9fe0-a0fcc1a9799c", name: "Squat to reach" },
].map((x) => ({ ...x, url: `${CDN}${x.id}.mp4` }));

// Kütüphanede olup bu animasyonu henüz almamış hareketler: [{ it, anim }]
export function animTodo(lib, list = ANIMS) {
  return list
    .map((anim) => ({ it: { ex: "", name: anim.name }, anim }))
    .filter(({ it, anim }) => {
      const e = libEntry(lib, it);
      return e && !(e.media || []).some((m) => m.a && m.hf === anim.id);
    });
}

// Animasyon eklenince hareketin dosyaları: yeni animasyon başta, eskisi çıkar, fotoğraflar kalır (en çok 3)
export const withAnim = (media, meta) => [{ ...meta, a: true }, ...(media || []).filter((m) => !m.a)].slice(0, 3);

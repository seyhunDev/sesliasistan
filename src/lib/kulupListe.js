// Hazır kulüp listesi (tek kaynak, saf; Seyhun 2026-11-27 / 2026-12-07): Dikili + TYF kulüpleri (lib/clubsTyf.js, 265 kulüp).
// Uygulamada features/clubs/clubs.js BASE_CLUBS, girişsiz başvuru/kayıt formunda ClubPick yerel, tanıtımdaki Katıl
// formunda /api/kulupler ve sunucuda başvuru kontrolü (lib/basvuru.js) bunu kullanır.
import { DIKILI, DIKILI_ID } from "./club.js";
import { DIKILI_GSB, TYF_CLUBS } from "./clubsTyf.js";

export const HAZIR_KULUPLER = [{ id: DIKILI_ID, ...DIKILI, tfId: DIKILI_GSB }, ...TYF_CLUBS.map(([id, tyfName, name, city, tfId]) => ({ id, name, tyfName, city, district: "", tfId }))];
const BY_ID = new Map(HAZIR_KULUPLER.map((c) => [c.id, c]));
export const hazirKulup = (id) => BY_ID.get(String(id || "")) || null;
// Başvurularda görünen yazı: "Kulüp adı · İl"
export const kulupYazi = (c) => (c ? [c.name, c.district || c.city].filter(Boolean).join(" · ") : "Kulüpsüz");

// Yarış listesi kaynakları, ülke ülke (Seyhun 2026-12-17 "TFF'den seç değil, Türkiye olsun; sonra başka ülkeleri de ekleyebilirim").
// Türkiye = TYF Yelken Ligi sitesi (raceSite.siteListLive). Yeni ülke: buraya bir satır + o ülkenin listesini getiren işlev;
// "+ Yarış" › Listeden seç ekranı (RaceAddSheet.SiteList) aynı kalır. Ad ekranda t() ile çevrilir.
import { siteListLive } from "./raceSite";

export const RACE_SOURCES = [{ id: "tr", name: "Türkiye", live: siteListLive }];
const KEY = "velora:yaris-ulke";
export const sourceOf = (id) => RACE_SOURCES.find((s) => s.id === id) || RACE_SOURCES[0];
export function savedSource() {
  try {
    return sourceOf(localStorage.getItem(KEY) || "").id;
  } catch {
    return RACE_SOURCES[0].id;
  }
}
export function keepSource(id) {
  try {
    localStorage.setItem(KEY, id);
  } catch {}
}

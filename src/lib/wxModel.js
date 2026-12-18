// Hava tahmin modeli (Seyhun 2026-12-16 "Windy ile veriler tutmuyor"): Open-Meteo model verilmeyince "best_match" (Türkiye'de ICON) kullanır; Dikili için
// rüzgâr ve sağanak Windy'nin (ECMWF) yarısı kadar çıkıyordu (ör. 16 Aralık 03:00 rüzgâr 5 kn, hamle 7; ECMWF 9 km 6 ve 13, Windy 7 ve 17).
// Uygulamadaki bütün tahmin istekleri (Hava, harita, bölge, canlı ekran, yarış havası, bildirim) bu tek modeli kullanır; sabah ve akşam
// yazılan rakamlar her yerde aynı olsun diye. ecmwf_ifs = ECMWF IFS 9 km (12 gün, yağış ihtimali ve hamle dahil, doğrulandı).
export const WX_MODEL = "ecmwf_ifs";

// Ekranda kaynak etiketi (Seyhun 2026-12-18 "verinin nereden geldiğini gösterelim"): her tahmin bloğunda yazılır.
export const WX_MODEL_LABEL = "ECMWF 9 km";

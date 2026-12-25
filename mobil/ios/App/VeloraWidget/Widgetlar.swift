import AppIntents
import SwiftUI
import WidgetKit

// Velora widget'ları (Seyhun 2026-10-22 onayı: /mnt/project-files/iphone/widget-ornek-4.png, "daha sade, tek parça"):
// - Velora (büyük, iOS 17+): rüzgâr grafiği, antrenman / sayaç ("Süre" doğrudan antrenmanın sayacı, "Yoklama" o günün yoklaması), banka ve aidat;
//   widget'a basılı tut › Edit Widget ile bölümler seçilir (sıradaki planlar ve kelime de eklenebilir)
// - Rüzgâr (orta, kilit ekranı), Antrenman (küçük, kilit ekranı; sayaç çalışırken koyu mavi ve canlı), Banka ve aidat (küçük, kilit ekranı),
//   Kelime (orta, kilit ekranı), Özet (kilit ekranında saatin üstü: "Antrenman 16:00 · 12 kn")
// Banka tutarı telefon kilitliyken gizlenir (privacySensitive).

private func url(_ yol: String) -> URL { URL(string: "velora://ac\(yol)")! }
private let sayacURL = URL(string: "velora://sayac")!
private let vurguDugme = Color(red: 0.239, green: 0.482, blue: 1) // Velora vurgusu #3d7bff
private let sayacZemin = Color(red: 0.145, green: 0.388, blue: 0.922) // sayaç çalışırken koyu mavi #2563eb
private let yesil = Color(red: 0.56, green: 0.82, blue: 0.65)
private let soluk = Color.white.opacity(0.55)

// "12–18 kn": rüzgâr ve sağanak tek yazı (ana sayfadaki kn(), Seyhun 2026-10-24)
private func ruzgarYazi(_ r: GunRuzgar?, _ now: Date) -> String {
    guard let r else { return "" }
    let s = r.simdi(now)
    return "\(knYazi(s.wind, s.gust)) kn"
}

private func antrenmanURL(_ a: WidgetVeri.Antrenman?) -> URL {
    guard let a, !a.id.isEmpty else { return url("/training/day") }
    return url("/training/day?id=\(a.id)")
}

// Yoklama: antrenmanın günü (bugün ya da geçmişse), yoksa bugünün yoklaması
private func yoklamaURL(_ a: WidgetVeri.Antrenman?, _ now: Date) -> URL {
    if let a, !a.date.isEmpty, a.date <= GunRuzgar.gun(now) { return url("/athletes/attendance?gun=\(a.date)") }
    return url("/athletes/attendance")
}

// Başlık "Antrenman" / "Optimist antrenmanı" gibiyse "Antrenman" bir daha yazılmaz: başlık etiket olur
private func antrenmanAdi(_ a: WidgetVeri.Antrenman) -> String {
    a.title.lowercased(with: Locale(identifier: "tr_TR")).contains("antrenman") ? a.title : "Antrenman"
}

private func antrenmanPlan(_ a: WidgetVeri.Antrenman) -> WidgetVeri.Plan {
    WidgetVeri.Plan(title: a.title, date: a.date, time: a.time, important: nil)
}

// "Bugün" / "Yarın" / "Cum 24"
private func gunAdi(_ a: WidgetVeri.Antrenman, _ now: Date) -> String {
    let p = antrenmanPlan(a)
    guard let d = WidgetVeri.baslangic(p) else { return "" }
    if Calendar.current.isDate(d, inSameDayAs: now) { return "Bugün" }
    return planZamani(WidgetVeri.Plan(title: "", date: a.date, time: "", important: nil), now)
}

// "6 sa sonra", "şimdi"
private func kalanYazi(_ a: WidgetVeri.Antrenman, _ now: Date) -> String {
    let k = kalan(antrenmanPlan(a), now)
    return k == "şimdi" || k == "bugün" ? k : "\(k) sonra"
}

// "Ekim aidatı"
private func aidatAdi(_ now: Date) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "tr_TR")
    f.dateFormat = "LLLL"
    return f.string(from: now).capitalized(with: Locale(identifier: "tr_TR")) + " aidatı"
}

private struct Etiket: View {
    let yazi: String
    var body: some View {
        Text(yazi).font(.system(size: 11, weight: .semibold)).foregroundStyle(soluk).lineLimit(1)
    }
}

// Büyük sayı + yanında küçük soluk ek ("12–18 kn")
private struct Sayi: View {
    let deger: String
    var ek: String = ""
    var boy: CGFloat = 28
    var body: some View {
        (Text(deger).font(.system(size: boy, weight: .bold).monospacedDigit()).kerning(-0.6)
            + Text(ek.isEmpty ? "" : " \(ek)").font(.system(size: 14, weight: .semibold)).foregroundColor(soluk))
            .lineLimit(1)
            .minimumScaleFactor(0.6)
    }
}

private struct Ayrac: View {
    var body: some View {
        Rectangle().fill(Color.white.opacity(0.09)).frame(height: 1).padding(.vertical, 10)
    }
}

private struct Cubuk: View {
    let oran: Double
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.12))
                Capsule().fill(yesil).frame(width: g.size.width * CGFloat(min(1, max(0, oran))))
            }
        }
        .frame(height: 4)
    }
}

// Antrenmanın düğmeleri: Yoklama (o günün yoklaması) ve Süre (antrenmanın sayacı, ana düğme mavi)
private struct Dugme: View {
    let yazi: String
    let hedef: URL
    var ana = false
    var body: some View {
        Link(destination: hedef) {
            Text(yazi)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(.white)
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .background(Capsule().fill(ana ? vurguDugme : Color.white.opacity(0.16)))
        }
    }
}

private struct AntrenmanDugmeleri: View {
    let sure: URL
    let yoklama: URL
    var body: some View {
        HStack(spacing: 6) {
            Dugme(yazi: "Yoklama", hedef: yoklama)
            Dugme(yazi: "Süre", hedef: sure, ana: true)
        }
    }
}

private struct SayacYazi: View {
    let t: WidgetVeri.Zaman
    var body: some View {
        if t.paused == true {
            Text(String(format: "%d:%02d", (t.left ?? 0) / 60, (t.left ?? 0) % 60))
        } else {
            Text(t.bitis, style: .timer)
        }
    }
}

// MARK: Büyük widget'ın üstü: logo, rüzgâr başlığı

// Arvoyo işareti (Seyhun 2026-12-25): iki yelken. Çizim src/components/ui/AppLogo.jsx MARK ile aynı;
// işaret kutusu x 2…98, y 11…89 (96 × 78 birim). Her parça x, y, x, y… sırasıyla.
private let isaretParcalari: [[CGFloat]] = [
    [6.69, 82.28, 4.48, 83.99, 4.28, 84.23, 4.09, 84.61, 4, 85.02, 4.01, 85.34, 4.05, 85.55, 4.12, 85.75, 4.27, 86.03, 4.54, 86.35, 4.71, 86.47, 4.99, 86.62, 5.29, 86.72, 5.5, 86.74, 36.61, 86.75, 37.02, 86.69, 37.31, 86.59, 37.66, 86.36, 37.93, 86.06, 38.52, 84.93, 39.45, 83.02, 40.34, 81.08, 41.22, 79.07, 42.07, 76.99, 42.89, 74.85, 43.69, 72.64, 44.45, 70.38, 45.2, 68.01, 45.9, 65.6, 46.91, 61.81, 47.54, 59.19, 48.13, 56.51, 48.95, 52.3, 49.46, 49.38, 49.92, 46.4, 50.54, 41.73, 50.9, 38.5, 51.21, 35.2, 51.6, 30.04, 51.8, 26.48, 51.96, 22.82, 52.06, 19.06, 52.11, 14.87, 52.06, 14.45, 51.9, 14.05, 51.71, 13.8, 51.39, 13.52, 51.11, 13.37, 50.7, 13.26, 50.38, 13.26, 50.06, 13.31, 49.77, 13.43, 49.5, 13.6, 49.27, 13.83, 49.04, 14.19, 48.94, 14.49, 48.11, 17.87, 47.19, 21.23, 46.71, 22.9, 45.68, 26.19, 44.57, 29.44, 43.98, 31.06, 42.75, 34.24, 42.1, 35.83, 40.75, 38.95, 39.31, 42.02, 38.55, 43.55, 36.99, 46.54, 35.33, 49.5, 34.46, 50.98, 32.68, 53.85, 31.74, 55.29, 29.82, 58.09, 28.81, 59.49, 26.75, 62.22, 25.68, 63.57, 24.58, 64.92, 22.33, 67.55, 19.97, 70.15, 17.52, 72.67, 16.25, 73.93, 13.65, 76.38, 12.31, 77.58, 10.94, 78.78, 8.14, 81.12],
    [52.56, 66.1, 52.48, 66.41, 52.47, 66.84, 52.53, 67.16, 52.65, 67.45, 54.36, 70.17, 55.77, 72.49, 57.13, 74.81, 58.43, 77.13, 59.68, 79.45, 60.69, 81.44, 61.66, 83.43, 62.84, 85.97, 63.1, 86.29, 63.52, 86.59, 63.91, 86.72, 64.22, 86.75, 94.39, 86.75, 94.7, 86.72, 94.9, 86.66, 95.28, 86.48, 95.59, 86.21, 95.78, 85.96, 95.87, 85.77, 95.98, 85.37, 95.99, 84.95, 95.89, 84.55, 95.69, 84.18, 92.11, 80.26, 89.61, 77.36, 87.19, 74.38, 84.85, 71.33, 82.58, 68.2, 80.4, 65, 78.28, 61.72, 76.25, 58.37, 74.3, 54.94, 73.05, 52.61, 71.24, 49.04, 70.08, 46.62, 68.95, 44.17, 67.87, 41.68, 66.31, 37.87, 64.84, 33.99, 63.2, 29.24, 63.05, 28.96, 62.78, 28.65, 62.53, 28.46, 62.15, 28.3, 61.84, 28.24, 61.53, 28.24, 61.22, 28.31, 60.93, 28.43, 60.67, 28.61, 60.39, 28.91, 60.23, 29.19, 60.13, 29.48, 60.09, 29.79, 60, 32.22, 59.82, 34.92, 59.67, 36.68, 59.4, 39.27, 59.18, 40.96, 58.82, 43.44, 58.4, 45.87, 57.93, 48.24, 57.42, 50.56, 56.87, 52.82, 56.27, 55.04, 55.64, 57.21, 54.97, 59.35, 54.27, 61.44, 53.54, 63.5],
]

private struct LogoSekli: Shape {
    func path(in rect: CGRect) -> Path {
        let o = rect.width / 96
        var p = Path()
        for parca in isaretParcalari {
            // x, y sırayla
            let noktalar = stride(from: 0, to: parca.count - 1, by: 2).map { i in
                CGPoint(x: rect.minX + (parca[i] - 2) * o, y: rect.minY + (parca[i + 1] - 11) * o)
            }
            p.addLines(noktalar)
            p.closeSubpath()
        }
        return p
    }
}

// Zeminsiz işaret: lime
private struct LogoIsaret: View {
    var boy: CGFloat
    var body: some View {
        LogoSekli()
            .fill(Color(red: 0.831, green: 1.0, blue: 0.227))
            .frame(width: boy, height: boy * 78 / 96)
    }
}

private struct Logo: View {
    var boy: CGFloat = 20
    var body: some View {
        LogoIsaret(boy: boy * 0.9)
            .frame(width: boy, height: boy)
    }
}

private struct MarkaSatiri: View {
    let now: Date
    var body: some View {
        HStack(spacing: 7) {
            Logo()
            Text("Arvoyo").font(.system(size: 14, weight: .semibold))
            Spacer(minLength: 4)
            Text(gunBicim.string(from: now)).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.6))
        }
    }
}

// Rüzgârın geldiği yön adı ve derecesi: "Poyraz 45°" (web weather.js windName + dirDeg ile aynı, Seyhun 2026-10-30)
private func yonAdi(_ d: Double) -> String {
    let adlar = ["Yıldız", "Poyraz", "Gündoğusu", "Keşişleme", "Kıble", "Lodos", "Günbatısı", "Karayel"]
    let derece = Int(((d.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)).rounded()) % 360
    return "\(adlar[Int((Double(derece) + 22.5) / 45) % 8]) \(derece)°"
}

// Büyük widget'ın üstü (Seyhun 2026-10-27 onayı, derli toplu): küçük logo + başlık + tarih tek satır; altında büyük "rüzgâr–sağanak kn",
// yarış günü altında evin tek satırı; sağda yön ve pusula (ok grafikteki gibi rüzgârın estiği yöne bakar)
private struct RuzgarKafasi: View {
    let r: GunRuzgar
    let now: Date
    let baslik: String
    var evSatiri: String?
    var body: some View {
        let s = r.simdi(now)
        let d = r.yon(now)
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Logo(boy: 14)
                Text(baslik).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.75)).lineLimit(1)
                Spacer(minLength: 4)
                Text(gunBicim.string(from: now)).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.6)).lineLimit(1)
            }
            HStack(alignment: .center, spacing: 6) {
                VStack(alignment: .leading, spacing: 1) {
                    (Text(knYazi(s.wind, s.gust)).font(.system(size: 36, weight: .bold).monospacedDigit()).kerning(-1.2)
                        + Text(" kn").font(.system(size: 14, weight: .semibold)).foregroundColor(wAcik))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    if let evSatiri { EvSatiri(yazi: evSatiri) }
                }
                Spacer(minLength: 4)
                Text(yonAdi(d)).font(.system(size: 11, weight: .bold).monospacedDigit()).foregroundStyle(.white.opacity(0.75)).lineLimit(1)
                ZStack {
                    Circle().fill(wAcik.opacity(0.08))
                    Circle().stroke(wAcik.opacity(0.4), lineWidth: 1.5)
                    Image(systemName: "arrow.down")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(wAcik)
                        .rotationEffect(.degrees(d))
                }
                .frame(width: 32, height: 32)
            }
        }
    }
}

// Yarış günü evin tek satırı: "Dikili · 17° · 6–10 kn"
private struct EvSatiri: View {
    let yazi: String
    var body: some View {
        Text(yazi).font(.system(size: 11, weight: .semibold).monospacedDigit()).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
    }
}

// MARK: Bölümler (büyük widget ve tek başına widget'lar aynı parçaları kullanır)

private struct RuzgarBolumu: View {
    let e: VeloraGiris
    var buyuk = true
    var body: some View {
        if let r = e.r {
            let s = r.simdi(e.date)
            let ev = e.v?.place ?? "Dikili"
            // Yarış günü: "Foça · Ege Kupası", altında evin tek satırı "Dikili · 17° · 6–10 kn"
            let y = e.ev != nil ? e.v?.yaris(e.date) : nil
            let baslik = y.map { "\($0.place) · \($0.name)" } ?? "Rüzgâr · \(ev)\(r.bugun ? "" : " · Yarın")"
            let evSatiri: String? = y != nil ? e.ev.map { (h: GunRuzgar) -> String in
                let hs = h.simdi(e.date)
                return "\(ev) · \(h.sicaklik(e.date))° · \(knYazi(hs.wind, hs.gust)) kn"
            } : nil
            VStack(alignment: .leading, spacing: 4) {
                if buyuk {
                    RuzgarKafasi(r: r, now: e.date, baslik: baslik, evSatiri: evSatiri)
                    RuzgarGrafik(g: r, now: e.date).frame(height: 66)
                    RuzgarEtiket(g: r, kisa: true)
                } else {
                    HStack(alignment: .firstTextBaseline) {
                        Etiket(yazi: baslik)
                        Spacer()
                        Sayi(deger: knYazi(s.wind, s.gust), ek: "kn", boy: 20)
                    }
                    RuzgarGrafik(g: r, now: e.date).frame(minHeight: 48, maxHeight: 80)
                    RuzgarEtiket(g: r)
                    if let evSatiri { EvSatiri(yazi: evSatiri) }
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Etiket(yazi: "Rüzgâr")
                Bos(yazi: "Rüzgâr alınamadı")
            }
        }
    }
}

private struct AntrenmanBolumu: View {
    let e: VeloraGiris
    var body: some View {
        if let t = e.v?.sayac(e.date) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Etiket(yazi: t.title)
                    SayacYazi(t: t).font(.system(size: 28, weight: .bold).monospacedDigit())
                }
                Spacer()
                AntrenmanDugmeleri(sure: sayacURL, yoklama: yoklamaURL(e.v?.antrenman(e.date), e.date))
            }
        } else if let a = e.v?.antrenman(e.date) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    let ad = antrenmanAdi(a)
                    Etiket(yazi: gunAdi(a, e.date) == "Bugün" ? ad : "\(ad) · \(gunAdi(a, e.date))")
                    Sayi(deger: a.time.isEmpty ? gunAdi(a, e.date) : a.time, ek: a.place?.isEmpty == false ? a.place! : (ad == a.title ? "" : a.title), boy: 22)
                }
                Spacer()
                AntrenmanDugmeleri(sure: antrenmanURL(a), yoklama: yoklamaURL(a, e.date))
            }
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Etiket(yazi: "Antrenman")
                Bos(yazi: "Yakında antrenman yok")
            }
        }
    }
}

private struct ParaBolumu: View {
    let e: VeloraGiris
    var banka = true
    var aidat = true
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            if banka {
                Link(destination: url("/mail")) {
                    VStack(alignment: .leading, spacing: 4) {
                        Etiket(yazi: e.v?.money?.label ?? "Banka")
                        Sayi(deger: e.v?.money?.big ?? "–", boy: 18).privacySensitive()
                        if let s = e.v?.money?.sub, !s.isEmpty { Etiket(yazi: s).privacySensitive() }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            if aidat {
                Link(destination: url("/dues")) {
                    VStack(alignment: .leading, spacing: 4) {
                        Etiket(yazi: aidatAdi(e.date))
                        if let d = e.v?.dues {
                            Sayi(deger: "\(d.paid)/\(d.count)", boy: 18)
                            Cubuk(oran: Double(d.paid) / Double(max(1, d.count))).padding(.top, 3)
                        } else {
                            Sayi(deger: "–", boy: 18)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
}

private struct PlanlarBolumu: View {
    let e: VeloraGiris
    var body: some View {
        let plans = e.v?.siradaki(e.date) ?? []
        Link(destination: url("/plans")) {
            VStack(alignment: .leading, spacing: 5) {
                Etiket(yazi: "Sıradaki")
                if plans.isEmpty { Bos(yazi: "Sırada plan yok") }
                ForEach(plans.prefix(2), id: \.self) { PlanSatiri(p: $0, now: e.date) }
            }
        }
    }
}

private struct KelimeBolumu: View {
    let e: VeloraGiris
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Etiket(yazi: e.v?.word?.study == true ? "Kelime · çalışıyorum" : "Kelime")
            if let w = e.v?.word {
                (Text(w.en).font(.system(size: 17, weight: .bold)) + Text("  \(w.tr)").font(.system(size: 13, weight: .semibold)).foregroundColor(wAcik))
                    .lineLimit(1)
            }
        }
    }
}

// MARK: Velora (büyük, bölümler seçilir)

private enum Bolum: Hashable {
    case ruzgar, antrenman, planlar, kelime, para
}

struct VeloraGorunum: View {
    let e: VeloraGiris
    private var liste: [Bolum] {
        let b = e.b
        var l: [Bolum] = []
        if b.ruzgar { l.append(.ruzgar) }
        if b.antrenman { l.append(.antrenman) }
        if b.planlar { l.append(.planlar) }
        if b.kelime { l.append(.kelime) }
        if b.banka || b.aidat { l.append(.para) }
        return l
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Rüzgâr başta ise logo ve tarih onun başlık satırında; değilse ayrı satır
            if liste.first != .ruzgar || e.r == nil { MarkaSatiri(now: e.date).padding(.bottom, 10) }
            if liste.isEmpty { Bos(yazi: "Edit Widget ile bölüm seç") }
            ForEach(Array(liste.enumerated()), id: \.element) { i, bolum in
                if i > 0 { Ayrac() }
                parca(bolum)
            }
            Spacer(minLength: 0)
        }
    }

    @ViewBuilder
    private func parca(_ b: Bolum) -> some View {
        switch b {
        case .ruzgar: Link(destination: url("/weather")) { RuzgarBolumu(e: e) }
        case .antrenman: AntrenmanBolumu(e: e)
        case .planlar: PlanlarBolumu(e: e)
        case .kelime: KelimeBolumu(e: e)
        case .para: ParaBolumu(e: e, banka: e.b.banka, aidat: e.b.aidat)
        }
    }
}

@available(iOS 17.0, *)
struct VeloraAyar: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Widget'ta ne olsun?"
    static var description = IntentDescription("Arvoyo widget'ında görünen bölümler")

    @Parameter(title: "Rüzgâr grafiği", default: true) var ruzgar: Bool
    @Parameter(title: "Antrenman ve sayaç", default: true) var antrenman: Bool
    @Parameter(title: "Banka", default: true) var banka: Bool
    @Parameter(title: "Aidat", default: true) var aidat: Bool
    @Parameter(title: "Sıradaki planlar", default: false) var planlar: Bool
    @Parameter(title: "İngilizce kelime", default: false) var kelime: Bool

    var bolumler: Bolumler {
        Bolumler(ruzgar: ruzgar, antrenman: antrenman, banka: banka, aidat: aidat, planlar: planlar, kelime: kelime)
    }
}

@available(iOS 17.0, *)
struct VeloraAyarliSaglayici: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> VeloraGiris {
        VeloraGiris(date: Date(), v: .ornek, r: .ornek)
    }

    func snapshot(for c: VeloraAyar, in context: Context) async -> VeloraGiris {
        if context.isPreview { return VeloraGiris(date: Date(), v: .ornek, r: .ornek, b: c.bolumler) }
        var e = await VeloraSaglayici(ruzgar: c.ruzgar).giris(Date())
        e.b = c.bolumler
        return e
    }

    func timeline(for c: VeloraAyar, in context: Context) async -> Timeline<VeloraGiris> {
        var e = await VeloraSaglayici(ruzgar: c.ruzgar).giris(Date())
        e.b = c.bolumler
        return VeloraSaglayici.akis(e, ruzgar: c.ruzgar)
    }
}

@available(iOS 17.0, *)
struct VeloraBuyukWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "com.seyhunyildiz.sesliasistan.bugun", intent: VeloraAyar.self, provider: VeloraAyarliSaglayici()) { e in
            VeloraGorunum(e: e).modifier(Zemin()).widgetURL(url("/"))
        }
        .configurationDisplayName("Arvoyo")
        .description("Rüzgâr, antrenman, banka ve aidat bir arada")
        .supportedFamilies([.systemLarge])
    }
}

// MARK: Rüzgâr

struct RuzgarGorunum: View {
    @Environment(\.widgetFamily) var family
    let e: VeloraGiris
    var body: some View {
        if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 1) {
                HStack {
                    Text("Rüzgâr").font(.system(size: 12, weight: .semibold)).opacity(0.75)
                    Spacer()
                    Text(ruzgarYazi(e.r, e.date)).font(.system(size: 12, weight: .semibold).monospacedDigit())
                }
                if let r = e.r { RuzgarGrafik(g: r, now: e.date, mono: true) } else { Text("Alınamadı").font(.system(size: 12)) }
            }
            .padding(.horizontal, 4)
            .padding(.vertical, 2)
        } else if family == .systemSmall {
            RuzgarKucuk(e: e)
        } else {
            RuzgarBolumu(e: e, buyuk: false)
        }
    }
}

// Küçük Rüzgâr: ana ekranda ve iOS 26'dan itibaren CarPlay'in widget ekranında (Seyhun 2026-11-01). Yer (yarış günü yarışın yeri),
// büyük "12–18 kn", yön "Poyraz 45°" ve grafik; saat etiketleri yok (sığmaz, arabada tek bakışta okunsun)
private struct RuzgarKucuk: View {
    let e: VeloraGiris
    var body: some View {
        if let r = e.r {
            let s = r.simdi(e.date)
            let y = e.ev != nil ? e.v?.yaris(e.date) : nil
            VStack(alignment: .leading, spacing: 2) {
                Etiket(yazi: "\(y?.place ?? e.v?.place ?? "Dikili")\(r.bugun ? "" : " · Yarın")")
                Sayi(deger: knYazi(s.wind, s.gust), ek: "kn", boy: 28)
                Text(yonAdi(r.yon(e.date))).font(.system(size: 11, weight: .bold).monospacedDigit()).foregroundStyle(wAcik).lineLimit(1)
                RuzgarGrafik(g: r, now: e.date).frame(maxHeight: .infinity)
            }
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Etiket(yazi: "Rüzgâr")
                Bos(yazi: "Rüzgâr alınamadı")
            }
        }
    }
}

struct RuzgarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "com.seyhunyildiz.sesliasistan.ruzgar", provider: VeloraSaglayici(ruzgar: true)) { e in
            RuzgarGorunum(e: e).modifier(Zemin()).widgetURL(url("/weather"))
        }
        .configurationDisplayName("Rüzgâr")
        .description("Bugünün rüzgâr grafiği")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// MARK: Antrenman (sayaç çalışırken canlı sayaç)

struct AntrenmanGorunum: View {
    @Environment(\.widgetFamily) var family
    let e: VeloraGiris
    var body: some View {
        let t = e.v?.sayac(e.date)
        let a = e.v?.antrenman(e.date)
        if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text(t?.title ?? a.map(antrenmanAdi) ?? "Antrenman").font(.system(size: 12, weight: .semibold)).opacity(0.75).lineLimit(1)
                    Spacer()
                    Text(t != nil ? "süre" : a.map { gunAdi($0, e.date).lowercased(with: Locale(identifier: "tr_TR")) } ?? "")
                        .font(.system(size: 12, weight: .semibold)).opacity(0.75)
                }
                if let t {
                    SayacYazi(t: t).font(.system(size: 24, weight: .bold).monospacedDigit())
                } else if let a {
                    Text(a.time.isEmpty ? gunAdi(a, e.date) : a.time).font(.system(size: 24, weight: .bold).monospacedDigit())
                    Text(kalanYazi(a, e.date)).font(.system(size: 12, weight: .semibold)).lineLimit(1)
                } else {
                    Text("Antrenman yok").font(.system(size: 13, weight: .semibold))
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 4)
        } else {
            VStack(alignment: .leading) {
                Text(t?.title ?? a.map(antrenmanAdi) ?? "Antrenman").font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
                Spacer(minLength: 0)
                if let t {
                    SayacYazi(t: t).font(.system(size: 34, weight: .bold).monospacedDigit()).minimumScaleFactor(0.6)
                    Text(t.paused == true ? "durdu" : "sayaç").font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.7))
                } else if let a {
                    Text(a.time.isEmpty ? gunAdi(a, e.date) : a.time).font(.system(size: 34, weight: .bold).monospacedDigit()).minimumScaleFactor(0.6)
                    Text([gunAdi(a, e.date) == "Bugün" ? "" : gunAdi(a, e.date), a.place ?? ""].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.system(size: 11, weight: .semibold)).foregroundStyle(soluk).lineLimit(1)
                } else {
                    Bos(yazi: "Yakında antrenman yok")
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct AntrenmanWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "com.seyhunyildiz.sesliasistan.antrenman", provider: VeloraSaglayici()) { e in
            AntrenmanGorunum(e: e)
                .modifier(Zemin(renk: e.v?.sayac(e.date) == nil ? wZemin : sayacZemin))
                .widgetURL(e.v?.sayac(e.date) != nil ? sayacURL : antrenmanURL(e.v?.antrenman(e.date)))
        }
        .configurationDisplayName("Antrenman")
        .description("Bugünkü antrenman; sayaç çalışırken canlı süre")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}

// MARK: Banka ve aidat

struct ParaGorunum: View {
    @Environment(\.widgetFamily) var family
    let e: VeloraGiris
    var body: some View {
        let d = e.v?.dues
        if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text("Aidat").font(.system(size: 12, weight: .semibold)).opacity(0.75)
                    Spacer()
                    Text(d.map { "\($0.paid)/\($0.count)" } ?? "–").font(.system(size: 13, weight: .bold).monospacedDigit())
                }
                if let d { Cubuk(oran: Double(d.paid) / Double(max(1, d.count))) }
                Text(e.v?.money?.big ?? "").font(.system(size: 15, weight: .bold).monospacedDigit()).privacySensitive()
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 4)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Etiket(yazi: e.v?.money?.label ?? "Banka")
                Sayi(deger: e.v?.money?.big ?? "–", boy: 19).privacySensitive()
                Spacer(minLength: 0)
                Etiket(yazi: d.map { "Aidat \($0.paid)/\($0.count)" } ?? "Aidat")
                if let d { Cubuk(oran: Double(d.paid) / Double(max(1, d.count))) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct ParaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "com.seyhunyildiz.sesliasistan.para", provider: VeloraSaglayici()) { e in
            ParaGorunum(e: e).modifier(Zemin()).widgetURL(url("/mail"))
        }
        .configurationDisplayName("Banka ve aidat")
        .description("Banka (kilitliyken gizli) ve bu ayın aidatı")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}

// MARK: Kelime

struct KelimeGorunum: View {
    @Environment(\.widgetFamily) var family
    let e: VeloraGiris
    var body: some View {
        if let w = e.v?.word {
            if family == .accessoryRectangular {
                // Kilit ekranında örnek cümle yok (sığmıyordu): kelime, türü, anlamı
                VStack(alignment: .leading, spacing: 1) {
                    (Text(w.en).font(.system(size: 17, weight: .bold)) + Text(w.type.map { "  \($0)" } ?? "").font(.system(size: 11, weight: .semibold)).foregroundColor(.white.opacity(0.75)))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Text(w.tr).font(.system(size: 14, weight: .semibold)).opacity(0.9).lineLimit(2)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 4)
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    Etiket(yazi: w.study == true ? "Kelime · çalışıyorum" : "Kelime")
                    HStack(alignment: .firstTextBaseline, spacing: 7) {
                        Text(w.en).font(.system(size: 24, weight: .bold)).lineLimit(1).minimumScaleFactor(0.6)
                        if let t = w.type { Etiket(yazi: t) }
                    }
                    Text(w.tr).font(.system(size: 14, weight: .semibold)).foregroundStyle(wAcik).lineLimit(1)
                    if let ex = w.ex { Text(ex).font(.system(size: 12, weight: .medium)).foregroundStyle(.white.opacity(0.75)).lineLimit(2) }
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            Bos(yazi: "Kelime yok")
        }
    }
}

struct KelimeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "com.seyhunyildiz.sesliasistan.kelime", provider: VeloraSaglayici()) { e in
            KelimeGorunum(e: e).modifier(Zemin()).widgetURL(url("/"))
        }
        .configurationDisplayName("Kelime")
        .description("Günün İngilizce kelimesi")
        .supportedFamilies([.systemMedium, .accessoryRectangular])
    }
}

// MARK: Özet (kilit ekranında saatin üstü)

struct OzetGorunum: View {
    let e: VeloraGiris
    var body: some View {
        let w = e.r.map { "\($0.simdi(e.date).wind) kn" } ?? ""
        if e.v?.sayac(e.date) != nil {
            Text(["Antrenman sürüyor", w].filter { !$0.isEmpty }.joined(separator: " · "))
        } else if let a = e.v?.antrenman(e.date), gunAdi(a, e.date) == "Bugün" {
            Text([a.time.isEmpty ? "Antrenman bugün" : "Antrenman \(a.time)", w].filter { !$0.isEmpty }.joined(separator: " · "))
        } else {
            Text(e.r == nil ? "Arvoyo" : "Rüzgâr \(ruzgarYazi(e.r, e.date))")
        }
    }
}

struct OzetWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "com.seyhunyildiz.sesliasistan.ozet", provider: VeloraSaglayici(ruzgar: true)) { e in
            OzetGorunum(e: e).modifier(Zemin()).widgetURL(e.v?.sayac(e.date) != nil ? sayacURL : antrenmanURL(e.v?.antrenman(e.date)))
        }
        .configurationDisplayName("Özet")
        .description("Antrenman saati ve rüzgâr")
        .supportedFamilies([.accessoryInline])
    }
}

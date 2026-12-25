import SwiftUI
import WatchKit

// Okyanus renkleri (widget'lardaki gibi), siyah saat zemini
let vurgu = Color(red: 0.239, green: 0.482, blue: 1) // #3d7bff
let acik = Color(red: 0.561, green: 0.702, blue: 1) // #8fb3ff
let yesil = Color(red: 0.29, green: 0.87, blue: 0.5)
let koyu = Color(white: 0.17)

struct Soru: Hashable, Identifiable {
    let id: String
    let metin: String
}

private func dokun() {
    WKInterfaceDevice.current().play(.click)
}

// 1 · Ana ekran: logoya dokun, saatin dikte ekranında söyle. Altta sayaç (çalışıyorsa adı ve süresi), dokununca Süre.
struct AnaEkran: View {
    @EnvironmentObject var b: Baglanti
    @State private var soru: Soru?

    var body: some View {
        VStack(spacing: 6) {
            TextFieldLink(prompt: Text("Ne yapayım?")) {
                VStack(spacing: 4) {
                    LogoKure().frame(width: 92, height: 92)
                    Text("Konuş").font(.system(size: 17, weight: .semibold)).foregroundStyle(.white)
                }
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
            } onSubmit: { metin in
                let m = metin.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !m.isEmpty else { return }
                soru = Soru(id: b.sor(m), metin: m)
            }
            .buttonStyle(.plain)
            Spacer(minLength: 0)
            NavigationLink {
                SureEkrani()
            } label: {
                SayacSeridi(s: b.sayac)
            }
            .buttonStyle(.plain)
        }
        .navigationTitle("Arvoyo")
        .navigationDestination(item: $soru) { s in
            CevapEkrani(ilk: s)
        }
    }
}

private struct SayacSeridi: View {
    let s: SaatSayac?
    var body: some View {
        HStack {
            if let s, s.state != "idle" {
                Text(s.title).lineLimit(1)
                Spacer(minLength: 4)
                TimelineView(.periodic(from: .now, by: 1)) { c in
                    Text(sureYazi(s, c.date)).font(.system(size: 20, weight: .bold).monospacedDigit())
                }
            } else {
                Text("Süre")
                Spacer(minLength: 4)
                Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.6))
            }
        }
        .font(.system(size: 16, weight: .semibold))
        .foregroundStyle(.white)
        .padding(.horizontal, 14)
        .frame(height: 44)
        .background(Capsule().fill(s != nil && s?.state != "idle" ? AnyShapeStyle(LinearGradient(colors: [Color(red: 0.145, green: 0.388, blue: 0.922), vurgu], startPoint: .leading, endPoint: .trailing)) : AnyShapeStyle(koyu)))
    }
}

// 2 · Cevap: söylenen, asistanın cevabı, Kaydedildi. Cevap soruysa (silme, para onayı) "Cevapla" ile devam edilir.
struct CevapEkrani: View {
    @EnvironmentObject var b: Baglanti
    @Environment(\.dismiss) private var kapat
    @State private var soru: Soru

    init(ilk: Soru) {
        _soru = State(initialValue: ilk)
    }

    var body: some View {
        let c = b.cevaplar[soru.id]
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Text("“\(soru.metin)”").font(.system(size: 15, weight: .medium)).foregroundStyle(.white.opacity(0.6))
                if let c {
                    Text(c.metin ?? "").font(.system(size: 18, weight: .semibold)).foregroundStyle(c.hata == true ? .white.opacity(0.8) : .white)
                    if c.kaydedildi == true {
                        Label("Kaydedildi", systemImage: "checkmark").font(.system(size: 15, weight: .semibold)).foregroundStyle(yesil)
                    }
                    HStack(spacing: 6) {
                        if c.soru == true {
                            TextFieldLink(prompt: Text("Cevabın")) {
                                Text("Cevapla").frame(maxWidth: .infinity)
                            } onSubmit: { metin in
                                yeni(metin)
                            }
                            .buttonStyle(Hap(dolu: true))
                        } else {
                            if c.kaydedildi == true {
                                Button("Geri al") { yeni("son kaydı geri al") }.buttonStyle(Hap(dolu: false))
                            }
                            Button("Tamam") { kapat() }.buttonStyle(Hap(dolu: true))
                        }
                    }
                    .padding(.top, 6)
                } else {
                    HStack(spacing: 8) {
                        ProgressView().frame(width: 22)
                        Text("Telefonda çalışıyor…").font(.system(size: 15, weight: .semibold)).foregroundStyle(.white.opacity(0.7))
                    }
                    .padding(.top, 4)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .navigationTitle("Arvoyo")
        .onChange(of: c) { _, yeni in
            if let yeni { WKInterfaceDevice.current().play(yeni.hata == true ? .failure : .success) }
        }
    }

    private func yeni(_ metin: String) {
        let m = metin.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !m.isEmpty else { return }
        dokun()
        soru = Soru(id: b.sor(m), metin: m)
    }
}

// 3 · 4 · Süre: telefondaki tek sayaç. Başlamadan 2/5/10 dk ve Başlat; çalışırken start sırası, −1 / Durdur / +1; durunca Bitir / Devam;
// sıfırdan sonra ileri sayar, Bitir. Yarışa bağlı sayaç yalnız görünür (telefondan yönetilir).
struct SureEkrani: View {
    @EnvironmentObject var b: Baglanti
    @State private var secim = 5

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { c in
            icerik(c.date)
        }
        .navigationTitle("Süre")
        .onAppear {
            if let d = b.sayac?.dur, [2, 5, 10].contains(d / 60) { secim = d / 60 }
        }
    }

    @ViewBuilder
    private func icerik(_ now: Date) -> some View {
        let s = b.sayac
        let durum = s?.state ?? "idle"
        let up = durum == "run" && s.map { $0.bitis <= now } == true
        VStack(spacing: 4) {
            Text(baslik(s, durum, up)).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
            Text(durum == "idle" ? "\(secim):00" : sureYazi(s!, now))
                .font(.system(size: up ? 46 : 54, weight: .bold).monospacedDigit())
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            if durum == "idle" {
                HStack(spacing: 12) {
                    ForEach([2, 5, 10], id: \.self) { d in
                        Button("\(d) dk") {
                            dokun()
                            secim = d
                        }
                        .buttonStyle(.plain)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(secim == d ? acik : .white.opacity(0.6))
                    }
                }
            } else if let s, !s.steps.isEmpty, !up {
                Adimlar(steps: s.steps, kalan: durum == "pause" ? Double(s.left) : s.bitis.timeIntervalSince(now), akiyor: durum == "run")
            }
            if !b.uyari.isEmpty {
                Text(b.uyari).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white.opacity(0.7)).multilineTextAlignment(.center)
            }
            Spacer(minLength: 2)
            dugmeler(s, durum, up)
        }
    }

    private func baslik(_ s: SaatSayac?, _ durum: String, _ up: Bool) -> String {
        if durum == "idle" { return s?.label.isEmpty == false ? s!.label : "Antrenman" }
        if up { return "Startan beri" }
        if durum == "pause" { return "Durdu" }
        return s?.title ?? ""
    }

    @ViewBuilder
    private func dugmeler(_ s: SaatSayac?, _ durum: String, _ up: Bool) -> some View {
        if s?.lock == true {
            Text("Telefondan yönet").font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.6))
        } else if durum == "idle" {
            Button("Başlat") { is_("start", sn: secim * 60) }.buttonStyle(Hap(dolu: true))
        } else if up {
            Button("Bitir") { is_("finish") }.buttonStyle(Hap(dolu: true))
        } else if durum == "pause" {
            HStack(spacing: 6) {
                Button("Bitir") { is_("finish") }.buttonStyle(Hap(dolu: false))
                Button("Devam") { is_("resume") }.buttonStyle(Hap(dolu: true))
            }
        } else {
            HStack(spacing: 6) {
                Button("−1") { is_("add", sn: -60) }.buttonStyle(Hap(dolu: false)).frame(width: 46)
                Button("Durdur") { is_("pause") }.buttonStyle(Hap(dolu: true))
                Button("+1") { is_("add", sn: 60) }.buttonStyle(Hap(dolu: false)).frame(width: 46)
            }
        }
    }

    private func is_(_ ne: String, sn: Int = 0) {
        dokun()
        b.sayacIs(ne, sn: sn)
    }
}

// Start sırası (5 4 1 0): telefondaki gibi son geçilen işaret vurgulu
private struct Adimlar: View {
    let steps: [Int]
    let kalan: Double
    let akiyor: Bool
    var body: some View {
        let gecen = steps.lastIndex { kalan <= Double($0 * 60) }
        HStack(spacing: 12) {
            ForEach(Array(steps.enumerated()), id: \.offset) { x in
                Text("\(x.element)").font(.system(size: 15, weight: .semibold).monospacedDigit())
                    .foregroundStyle(akiyor && x.offset == gecen ? acik : .white.opacity(0.55))
            }
        }
    }
}

// Kalan süre "4:12"; sıfırdan sonra "+0:08"; durmuşsa kalan
func sureYazi(_ s: SaatSayac, _ now: Date) -> String {
    if s.state == "pause" { return dkSn(s.left) }
    let fark = s.bitis.timeIntervalSince(now)
    return fark > 0 ? dkSn(Int(fark.rounded(.up))) : "+" + dkSn(min(3599, Int(-fark)))
}

private func dkSn(_ sn: Int) -> String {
    String(format: "%d:%02d", sn / 60, sn % 60)
}

// Dolu (vurgu) ya da koyu yuvarlak düğme, basınca içeri
struct Hap: ButtonStyle {
    let dolu: Bool
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(.white)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity)
            .frame(height: 44)
            .background(Capsule().fill(dolu ? vurgu : koyu))
            .scaleEffect(configuration.isPressed ? 0.95 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
    }
}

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

// Saat ana ekranındaki logo: siyah (#0b0b0c) kürenin içinde lime Arvoyo işareti (2026-12-25)
struct LogoKure: View {
    var body: some View {
        GeometryReader { g in
            let w = min(g.size.width, g.size.height)
            ZStack {
                Circle().fill(Color(red: 0.043, green: 0.043, blue: 0.047))
                Circle().stroke(Color.white.opacity(0.14), lineWidth: 1.5)
                LogoIsaret(boy: w * 0.56)
            }
            .frame(width: w, height: w)
        }
    }
}

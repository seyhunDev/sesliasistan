import ActivityKit
import Capacitor
import CoreLocation
import CoreMotion
import CryptoKit
import Foundation
import SwiftUI
import UserNotifications
#if canImport(AlarmKit)
import AlarmKit
#endif

// iPhone'a özel işler (web: src/lib/nativeIos.js):
// - open olayı / takeOpen: bas-konuş ("talk") ya da kilit ekranındaki sayaca dokunuş ("timer")
// - timerShow / timerEnd: kilit ekranı ve Dynamic Island'da sayaç (iOS 16.2+)
// - alarmSync: planların alarmları; iOS 26'da saat alarmı (AlarmKit, sessiz modda da çalar), eski iOS'ta bildirim
// - haptic, biometry / unlock (Face ID kilidi), widgetData (ana ekran widget'ı): VeloraDokunus.swift
// - camera: üstünde sayaç akan iPhone kamerası (Medya › Kayıt): VeloraKamera.swift
// - galleryPick / galleryOpen: Fotoğraflar'dan video, kopyasız (yalnız kimlik; oynatırken geçici dosya): VeloraKamera.swift
// - pushReady: bildirimler kurulu mu (AppDelegate, Firebase)
// - compassStart / compassStop: kameranın baktığı pusula yönü ("compass" olayı; Parkur › Pusula), aşağıda Pusula
// - badge: simgedeki sayı (zildeki okunmamışlar); 0 olunca bildirim merkezindeki Velora bildirimleri de kalkar
// - geoStart / geoStop: sayfanın konumu (navigator.geolocation yerine, src/lib/nativeGeo.js), aşağıda Konum
// - sharedTake: Paylaş › Velora ile gelen dosyalar (WhatsApp'taki sonuç PDF'i, fotoğraf), alınınca silinir (Ortak/PaylasilanDosyalar.swift)
// - watch olayı / watchTake, watchReply, watchState: Apple Watch'tan asistana iş ve tek sayaç (VeloraSaatKoprusu.swift)
@objc(VeloraPlugin)
public class VeloraPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VeloraPlugin"
    public let jsName = "Velora"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeOpen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "timerShow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "timerEnd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "alarmSync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "biometry", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "widgetData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "camera", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cameraRead", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "photosDelete", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "galleryPick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "galleryOpen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchTake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchReply", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pushReady", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "badge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "compassStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "compassStop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sharedTake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "geoStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "geoStop", returnType: CAPPluginReturnPromise),
    ]

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(bekleyen), name: Bekleyen.olay, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(saatIstegi), name: SaatKoprusu.olay, object: nil)
    }

    // Saatten gelen istek sayfa dinliyorsa hemen gider; dinlemiyorsa watchTake ile alınır
    @objc func saatIstegi() {
        guard hasListeners("watch") else { return }
        for json in SaatKoprusu.shared.al() { notifyListeners("watch", data: ["json": json]) }
    }

    // Paylaşılan dosyalar: [{ name, type, data (base64) }], eskiden yeniye; verilen dosya klasörden silinir
    @objc func sharedTake(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            var list: [[String: Any]] = []
            for u in Paylasilan.hepsi() {
                defer { try? FileManager.default.removeItem(at: u) }
                guard let veri = try? Data(contentsOf: u) else { continue }
                var ad = u.lastPathComponent
                if let i = ad.firstIndex(of: "-"), ad[..<i].allSatisfy(\.isNumber) { ad = String(ad[ad.index(after: i)...]) }
                let uz = u.pathExtension.lowercased()
                let tur = uz == "pdf" ? "application/pdf" : uz == "png" ? "image/png" : uz == "heic" ? "image/heic" : "image/jpeg"
                list.append(["name": ad, "type": tur, "data": veri.base64EncodedString()])
            }
            call.resolve(["list": list])
        }
    }

    @objc func watchTake(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["list": SaatKoprusu.shared.al()]) }
    }

    @objc func watchReply(_ call: CAPPluginCall) {
        SaatKoprusu.shared.cevap(call.getString("id", ""), json: call.getString("json", "{}"))
        call.resolve()
    }

    @objc func watchState(_ call: CAPPluginCall) {
        SaatKoprusu.shared.durum(call.getString("json", "{}"))
        call.resolve()
    }

    // Sayfa dinliyorsa istek hemen iletilir; dinlemiyorsa (yükleniyor) takeOpen ile alınana kadar bekler
    @objc func bekleyen() {
        guard hasListeners("open") else { return }
        if let ne = Bekleyen.al() { notifyListeners("open", data: ["what": ne]) }
    }

    @objc func info(_ call: CAPPluginCall) {
        var alarm = false
        if #available(iOS 26.0, *) { alarm = SaatAlarmi.hazir }
        var live = false
        if #available(iOS 16.2, *) { live = ActivityAuthorizationInfo().areActivitiesEnabled }
        call.resolve(["alarm": alarm, "live": live, "ios": UIDevice.current.systemVersion])
    }

    // Bildirimler kurulu mu (GoogleService-Info.plist; AppDelegate)
    @objc func pushReady(_ call: CAPPluginCall) {
        call.resolve(["ready": Bildirim.hazir])
    }

    // Simgedeki sayı: WKWebView'da navigator.setAppBadge yok, APNs'in koyduğu sayıyı yalnız uygulama indirebilir
    @objc func badge(_ call: CAPPluginCall) {
        let n = max(0, call.getInt("count", 0))
        DispatchQueue.main.async {
            let c = UNUserNotificationCenter.current()
            if #available(iOS 16.0, *) {
                c.setBadgeCount(n)
            } else {
                UIApplication.shared.applicationIconBadgeNumber = n
            }
            if n == 0 { c.removeAllDeliveredNotifications() }
            call.resolve(["ok": true])
        }
    }

    @objc func compassStart(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let ok = Pusula.shared.basla { [weak self] veri in self?.notifyListeners("compass", data: veri) }
            call.resolve(["ok": ok])
        }
    }

    @objc func compassStop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            Pusula.shared.dur()
            call.resolve()
        }
    }

    // Konum: { id, high } ile izleme başlar, "geo" olayı { lat, lon, acc, … } ya da { err } verir; geoStop { id } (id yoksa hepsi)
    @objc func geoStart(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        let high = call.getBool("high") ?? false
        DispatchQueue.main.async {
            Konum.shared.gonder = { [weak self] veri in self?.notifyListeners("geo", data: veri) }
            Konum.shared.basla(id, high)
            call.resolve()
        }
    }

    @objc func geoStop(_ call: CAPPluginCall) {
        let id = call.getString("id")
        DispatchQueue.main.async {
            Konum.shared.dur(id)
            call.resolve()
        }
    }

    @objc func takeOpen(_ call: CAPPluginCall) {
        call.resolve(["what": Bekleyen.al() ?? ""])
    }

    @objc func timerShow(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { return call.resolve(["ok": false]) }
        let state = SayacAttributes.ContentState(
            end: Date(timeIntervalSince1970: call.getDouble("end", 0) / 1000),
            paused: call.getBool("paused", false),
            left: max(0, call.getInt("left", 0)),
            title: call.getString("title", "Sayaç")
        )
        Task {
            let ok = await Sayac.goster(state)
            call.resolve(["ok": ok])
        }
    }

    @objc func timerEnd(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { return call.resolve() }
        Task {
            await Sayac.bitir()
            call.resolve()
        }
    }

    // items: [{ key, at (ms), title }]. Listede olmayan eski alarmlar silinir, yeniler kurulur.
    @objc func alarmSync(_ call: CAPPluginCall) {
        let now = Date()
        let items: [AlarmIstek] = (call.getArray("items") ?? []).compactMap { v in
            guard let o = v as? JSObject, let key = o["key"] as? String, let at = (o["at"] as? NSNumber)?.doubleValue else { return nil }
            let date = Date(timeIntervalSince1970: at / 1000)
            return date > now ? AlarmIstek(id: AlarmIstek.uuid(key), at: date, title: (o["title"] as? String) ?? "Velora") : nil
        }
        Task {
            var kind = "notification"
            var n = -1
            if #available(iOS 26.0, *), SaatAlarmi.hazir {
                kind = "alarm"
                n = await SaatAlarmi.esitle(items)
            } else {
                n = await BildirimAlarmi.esitle(items)
            }
            call.resolve(["kind": kind, "count": n])
        }
    }
}

struct AlarmIstek: Sendable {
    let id: UUID
    let at: Date
    let title: String

    // Aynı plan ve saat her eşitlemede aynı kimliği alır (kurulu alarm yeniden kurulmaz)
    static func uuid(_ key: String) -> UUID {
        var b = Array(SHA256.hash(data: Data(key.utf8)).prefix(16))
        b[6] = (b[6] & 0x0F) | 0x50
        b[8] = (b[8] & 0x3F) | 0x80
        return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
    }
}

@available(iOS 16.2, *)
enum Sayac {
    static func goster(_ state: SayacAttributes.ContentState) async -> Bool {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
        let content = ActivityContent(state: state, staleDate: state.paused ? nil : state.end.addingTimeInterval(3600))
        let list = Activity<SayacAttributes>.activities
        if let first = list.first {
            for extra in list.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
            await first.update(content)
            return true
        }
        do {
            _ = try Activity.request(attributes: SayacAttributes(), content: content, pushType: nil)
            return true
        } catch {
            return false
        }
    }

    static func bitir() async {
        for a in Activity<SayacAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
    }
}

// iOS 26 öncesi: alarm saatinde sesli bildirim
enum BildirimAlarmi {
    static let onEk = "velora-alarm-"

    static func esitle(_ items: [AlarmIstek]) async -> Int {
        let c = UNUserNotificationCenter.current()
        let ok = (try? await c.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        guard ok else { return -1 }
        var want: [String: AlarmIstek] = [:]
        for it in items { want[onEk + it.id.uuidString] = it }
        let have = await c.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(onEk) }
        c.removePendingNotificationRequests(withIdentifiers: have.filter { want[$0] == nil })
        for (id, it) in want where !have.contains(id) {
            let ct = UNMutableNotificationContent()
            ct.title = it.title
            ct.body = "Alarm"
            ct.sound = .default
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: it.at)
            let req = UNNotificationRequest(identifier: id, content: ct, trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false))
            try? await c.add(req)
        }
        return want.count
    }
}

#if canImport(AlarmKit)
@available(iOS 26.0, *)
struct VeloraAlarmBilgi: AlarmMetadata {}

@available(iOS 26.0, *)
enum SaatAlarmi {
    static var hazir: Bool { AlarmManager.shared.authorizationState != .denied }

    static func izin() async -> Bool {
        let m = AlarmManager.shared
        switch m.authorizationState {
        case .authorized: return true
        case .denied: return false
        default: return (try? await m.requestAuthorization()) == .authorized
        }
    }

    static func esitle(_ items: [AlarmIstek]) async -> Int {
        guard await izin() else { return -1 }
        let m = AlarmManager.shared
        var want: [UUID: AlarmIstek] = [:]
        for it in items { want[it.id] = it }
        let have = Set(((try? m.alarms) ?? []).map(\.id))
        for id in have where want[id] == nil { try? m.cancel(id: id) }
        for (id, it) in want where !have.contains(id) {
            let alert = AlarmPresentation.Alert(
                title: LocalizedStringResource(stringLiteral: it.title),
                stopButton: AlarmButton(text: "Kapat", textColor: .white, systemImageName: "stop.circle")
            )
            let attrs = AlarmAttributes<VeloraAlarmBilgi>(
                presentation: AlarmPresentation(alert: alert),
                metadata: nil,
                tintColor: Color(red: 0.357, green: 0.31, blue: 0.839)
            )
            _ = try? await m.schedule(id: id, configuration: .alarm(schedule: .fixed(it.at), attributes: attrs))
        }
        return want.count
    }
}
#else
@available(iOS 26.0, *)
enum SaatAlarmi {
    static var hazir: Bool { false }
    static func esitle(_ items: [AlarmIstek]) async -> Int { -1 }
}
#endif

// Pusula (Seyhun 2026-10-29 "telefondaki pusula gibi çalışsın"): sayfadaki deviceorientation telefon dik tutulunca güvenilmez.
// Burada yön, telefonun kendi pusulası gibi yerçekimi + manyetik alandan hesaplanır (ikisi de telefonun kendi eksenlerinde,
// karışıklık yok): arka kameranın baktığı yön; telefon düzken üst kenarın yönü. Gerçek kuzey için sapma CLHeading'den
// (trueHeading − magneticHeading, konum izni gerekir). Olay: { mag, true (yoksa -1), acc (0 ayarsız, 1-3 iyi) }.
final class Pusula: NSObject, CLLocationManagerDelegate {
    static let shared = Pusula()
    private let hareket = CMMotionManager()
    private let konum = CLLocationManager()
    private var sapma: Double?
    private var gonder: (([String: Any]) -> Void)?

    func basla(_ fn: @escaping ([String: Any]) -> Void) -> Bool {
        gonder = fn
        guard hareket.isDeviceMotionAvailable, CMMotionManager.availableAttitudeReferenceFrames().contains(.xMagneticNorthZVertical) else { return false }
        konum.delegate = self
        konum.headingFilter = kCLHeadingFilterNone
        if konum.authorizationStatus == .notDetermined { konum.requestWhenInUseAuthorization() }
        if CLLocationManager.headingAvailable() { konum.startUpdatingHeading() }
        if hareket.isDeviceMotionActive { return true }
        hareket.deviceMotionUpdateInterval = 1.0 / 20
        hareket.startDeviceMotionUpdates(using: .xMagneticNorthZVertical, to: .main) { [weak self] m, _ in
            guard let self, let m, let d = Pusula.yon(m) else { return }
            let mag = d
            var tr = -1.0
            if let s = self.sapma { tr = (mag + s).truncatingRemainder(dividingBy: 360); if tr < 0 { tr += 360 } }
            self.gonder?(["mag": mag, "true": tr, "acc": Int(m.magneticField.accuracy.rawValue) + 1])
        }
        return true
    }

    func dur() {
        hareket.stopDeviceMotionUpdates()
        konum.stopUpdatingHeading()
        gonder = nil
    }

    // Manyetik yön (0-360): yukarı = −yerçekimi, doğu = alan × yukarı, kuzey = yukarı × doğu; kamera = −z, üst kenar = +y
    static func yon(_ m: CMDeviceMotion) -> Double? {
        let g = m.gravity, f = m.magneticField.field
        let up = (-g.x, -g.y, -g.z)
        var e = (f.y * up.2 - f.z * up.1, f.z * up.0 - f.x * up.2, f.x * up.1 - f.y * up.0)
        let en = sqrt(e.0 * e.0 + e.1 * e.1 + e.2 * e.2)
        guard en > 1e-6 else { return nil }
        e = (e.0 / en, e.1 / en, e.2 / en)
        var n = (up.1 * e.2 - up.2 * e.1, up.2 * e.0 - up.0 * e.2, up.0 * e.1 - up.1 * e.0)
        let nn = sqrt(n.0 * n.0 + n.1 * n.1 + n.2 * n.2)
        guard nn > 1e-6 else { return nil }
        n = (n.0 / nn, n.1 / nn, n.2 / nn)
        let kamera = (e.2 * e.2 + n.2 * n.2).squareRoot() >= 0.5
        let r = kamera ? atan2(-e.2, -n.2) : atan2(e.1, n.1)
        var d = r * 180 / .pi
        if d < 0 { d += 360 }
        return d
    }

    func locationManager(_ manager: CLLocationManager, didUpdateHeading h: CLHeading) {
        guard h.trueHeading >= 0, h.headingAccuracy >= 0 else { return }
        var s = h.trueHeading - h.magneticHeading
        if s > 180 { s -= 360 } else if s < -180 { s += 360 }
        sapma = s
    }

    func locationManagerShouldDisplayHeadingCalibration(_ manager: CLLocationManager) -> Bool { true }
}

// Konum (Seyhun 2026-12-22 "antrenmanı her açtığımda konum izni soruyor"): WKWebView'da sayfanın navigator.geolocation'ı
// canlı sitenin adresiyle her açılışta yeniden izin sorar (WebKit bu izni uygulamada saklamaz). Konum burada telefonun
// kendisinden alınır: izin bir kez sorulur (Ayarlar › Velora › Konum), sonra hiç sorulmaz. Web tarafı src/lib/nativeGeo.js.
final class Konum: NSObject, CLLocationManagerDelegate {
    static let shared = Konum()
    private let yonetici = CLLocationManager()
    private var izleyen: [String: Bool] = [:]
    var gonder: (([String: Any]) -> Void)?

    override init() {
        super.init()
        yonetici.delegate = self
    }

    func basla(_ id: String, _ high: Bool) {
        izleyen[id] = high
        switch yonetici.authorizationStatus {
        case .notDetermined: yonetici.requestWhenInUseAuthorization()
        case .denied, .restricted: hata(1, "Konum izni verilmedi")
        default: calistir()
        }
    }

    func dur(_ id: String?) {
        if let id { izleyen[id] = nil } else { izleyen.removeAll() }
        if izleyen.isEmpty { yonetici.stopUpdatingLocation() } else { calistir() }
    }

    private func calistir() {
        guard !izleyen.isEmpty else { return }
        yonetici.desiredAccuracy = izleyen.values.contains(true) ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
        yonetici.distanceFilter = kCLDistanceFilterNone
        yonetici.startUpdatingLocation()
        if let l = yonetici.location, Date().timeIntervalSince(l.timestamp) < 30 { yolla(l) }
    }

    private func hata(_ kod: Int, _ metin: String) {
        gonder?(["err": kod, "msg": metin])
    }

    private func yolla(_ l: CLLocation) {
        var v: [String: Any] = [
            "lat": l.coordinate.latitude, "lon": l.coordinate.longitude, "acc": l.horizontalAccuracy,
            "t": l.timestamp.timeIntervalSince1970 * 1000,
        ]
        if l.verticalAccuracy >= 0 { v["alt"] = l.altitude; v["altAcc"] = l.verticalAccuracy }
        if l.speed >= 0 { v["spd"] = l.speed }
        if l.course >= 0 { v["hdg"] = l.course }
        gonder?(v)
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard !izleyen.isEmpty else { return }
        switch manager.authorizationStatus {
        case .notDetermined: break
        case .denied, .restricted: hata(1, "Konum izni verilmedi")
        default: calistir()
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        if let l = locations.last { yolla(l) }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        let kod = (error as? CLError)?.code
        if kod == .locationUnknown { return }
        hata(kod == .denied ? 1 : 2, kod == .denied ? "Konum izni verilmedi" : "Konum bulunamadı")
    }
}

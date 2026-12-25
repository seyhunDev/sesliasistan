"use client";

import { useEffect, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Loader, Loading } from "@/components/ui/Loader";
import { Chips } from "@/components/ui/Page";
import { useAuth } from "@/features/auth/AuthProvider";
import { useT } from "@/features/i18n/LangProvider";
import { btYolu, sec } from "@/lib/ruzgarBag";
import { ORNEK } from "@/lib/ruzgarOrnek";
import { t as tr, locale } from "@/lib/i18n";
import { CihazAyar } from "./CihazAyar";
import { CihazEkle } from "./CihazEkle";
import { Gecmis } from "./Gecmis";
import { Kadran } from "./Kadran";
import { useCihazlar, useGun, useRuzgar } from "./useRuzgar";
import "./ruzgar.css";

// Rüzgâr ölçer (T006, Seyhun 2026-12-25 "her alet tanımlı olacak, herkes kendi cihazını kullanabilecek… sayfayı açtığımda verileri
// görebilmeliyim"): cihaz bir kez eklenir, sayfa açılınca Bluetooth ile kendiliğinden bağlanır. İnternet gerekmez.
const SECIM = "sa-ruzgar";
const YOK = { eski: "Bluetooth için uygulamanın yeni sürümünü kur", yok: "Bu tarayıcıda Bluetooth yok, Arvoyo uygulamasından aç" };
const sn = (v) => v.toFixed(1).replace(".", ",");
const gunBasi = (k = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - k);
  return d.getTime();
};

function useSaniye(acik) {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => {
    if (!acik) return undefined;
    const z = setInterval(() => setN(Date.now()), 1000);
    return () => clearInterval(z);
  }, [acik]);
  return n;
}

function Durum({ cihaz, rz }) {
  const simdi = useSaniye(true);
  const yas = rz.an ? Math.max(0, Math.round((simdi - rz.an) / 1000)) : null;
  if (rz.durum === "bagli" && yas != null && yas < 4)
    return (
      <p className="rz-du" data-canli={!cihaz.ornek || undefined}>
        <i /> {cihaz.ornek ? tr("Örnek veri, gerçek değil") : tr("Canlı")}
      </p>
    );
  if (rz.durum === "dokun")
    return (
      <Button onClick={() => sec(cihaz.id).then(rz.yenidenDene, () => {})} className="mx-auto">
        Bağlan
      </Button>
    );
  if (rz.durum === "engel") return <p className="rz-du">{tr(YOK[btYolu()])}</p>;
  return (
    <p className="rz-du" role="status">
      {rz.durum !== "hata" || rz.kod === "uzak" ? <Loader size="sm" /> : null}
      {rz.durum === "hata" ? tr(rz.hata) : tr("Bağlanıyor…")}
      {yas != null ? ` · ${yas < 60 ? tr("{n} sn önce", { n: yas }) : tr("{n} dk önce", { n: Math.floor(yas / 60) })}` : ""}
    </p>
  );
}

function Olcer({ uid, cihaz, onEkle, onSilindi }) {
  const rz = useRuzgar(uid, cihaz);
  const [geri, setGeri] = useState(0); // kaç gün önce
  const [ayar, setAyar] = useState(false);
  const gun = gunBasi(geri);
  const kayit = useGun(uid, cihaz, gun);
  const c = rz.canli;
  // Bugün: kayıtlar + henüz aktarılmamış canlı değerler
  const sonKayit = kayit?.at(-1)?.t || gun;
  const nok = geri || !kayit ? kayit || [] : [...kayit, ...rz.canliNok.filter((p) => p.t > sonKayit)];
  const uyari = c?.sensorYok ? "Yön sensörü okunmuyor" : c?.miknatis ? "Yön mıknatısı uzak ya da yakın" : rz.bilgi && !rz.bilgi.sifirlandi ? "Yön sıfırlanmadı" : "";
  const eski = rz.durum !== "bagli";
  return (
    <>
      <section className="iph-pn rz-ust" aria-label={tr("Şimdi")}>
        <button type="button" data-press className="iph-me rz-ay" aria-label={tr("Cihaz ayarları")} onClick={() => setAyar(true)}>
          <Icon name="sliders" className="size-4" />
        </button>
        <Durum cihaz={cihaz} rz={rz} />
        <Kadran canli={c} eski={eski} />
        {uyari && !eski && <p className="rz-uy">{tr(uyari)}</p>}
        <dl className="rz-uc num" data-eski={eski || undefined}>
          <div>
            <dt>{tr("2 dk ort.")}</dt>
            <dd>{c ? sn(c.hiz2) : "–"}</dd>
          </div>
          <div>
            <dt>{tr("10 dk ort.")}</dt>
            <dd>{c ? sn(c.hiz10) : "–"}</dd>
          </div>
          <div>
            <dt>{tr("10 dk hamle")}</dt>
            <dd>{c ? sn(c.hamle10) : "–"}</dd>
          </div>
        </dl>
      </section>
      <section className="iph-pn" aria-label={tr("Geçmiş")}>
        <div className="rz-gun">
          <button type="button" data-press aria-label={tr("Önceki gün")} onClick={() => setGeri(geri + 1)}>
            <Icon name="chev" className="size-4 rotate-180" />
          </button>
          <b>{geri === 0 ? tr("Bugün") : geri === 1 ? tr("Dün") : new Date(gun).toLocaleDateString(locale(), { day: "numeric", month: "long", weekday: "short" })}</b>
          <button type="button" data-press aria-label={tr("Sonraki gün")} disabled={!geri} onClick={() => setGeri(geri - 1)}>
            <Icon name="chev" className="size-4" />
          </button>
        </div>
        {kayit ? <Gecmis key={gun} nok={nok} /> : <Loading className="py-8" />}
      </section>
      <CihazAyar open={ayar} onClose={() => setAyar(false)} uid={uid} cihaz={cihaz} rz={rz} onEkle={() => (setAyar(false), onEkle())} onSilindi={() => (setAyar(false), onSilindi())} />
    </>
  );
}

export function RuzgarPage() {
  useT();
  const { user } = useAuth();
  const uid = user?.uid;
  const cihazlar = useCihazlar(uid);
  const [secim, setSecim] = useState(() => {
    try {
      return localStorage.getItem(SECIM) || "";
    } catch {
      return "";
    }
  });
  const [ornek, setOrnek] = useState(false);
  const [ekle, setEkle] = useState(false);
  const [yolu, setYolu] = useState("");
  // Sunucu çiziminde Bluetooth bilinmez
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setYolu(btYolu()), []);
  const secKayit = (id) => {
    setSecim(id);
    setOrnek(false);
    try {
      localStorage.setItem(SECIM, id);
    } catch {}
  };
  const cihaz = ornek ? ORNEK : cihazlar?.find((c) => c.id === secim) || cihazlar?.[0];
  const engel = YOK[yolu];
  return (
    <main className="iph iph-page acik sahne-pg hv-kg dz dzp rz" aria-label={tr("Rüzgâr ölçer")}>
      <header className="iph-hd">
        <BackButton href="/" onClick={ornek ? (e) => (e.preventDefault(), setOrnek(false)) : undefined} />
        <h1 className="iph-date sahne-t">
          <b>{tr("Rüzgâr")}</b>
          <small className="truncate">{cihaz?.ad ? tr(cihaz.ad) : ""}</small>
        </h1>
      </header>
      {!cihazlar || !yolu ? (
        <Loading className="py-8" />
      ) : cihaz && (ornek || !engel || cihazlar.length > 0) ? (
        <>
          {!ornek && cihazlar.length > 1 && <Chips value={cihaz.id} onChange={secKayit} options={cihazlar.map((c) => [c.id, c.ad])} />}
          <Olcer key={cihaz.id} uid={uid} cihaz={cihaz} onEkle={() => setEkle(true)} onSilindi={() => (setOrnek(false), secKayit(""))} />
        </>
      ) : (
        <section className="iph-pn rz-ilk">
          <Icon name="wind" className="size-10 text-mut" />
          {engel ? <p>{tr(engel)}</p> : <Button onClick={() => setEkle(true)}>Cihaz ekle</Button>}
          <Button variant="text" onClick={() => setOrnek(true)}>
            Örnek veriyle bak
          </Button>
        </section>
      )}
      <CihazEkle open={ekle} onClose={() => setEkle(false)} uid={uid} cihazlar={cihazlar || []} onEklendi={(id) => (setEkle(false), secKayit(id))} />
    </main>
  );
}

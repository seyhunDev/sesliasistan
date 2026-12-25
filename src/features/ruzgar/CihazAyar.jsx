"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { Field } from "@/components/ui/Field";
import { Row, RowList } from "@/components/ui/Row";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { cihazAdi } from "@/lib/ruzgarPaket";
import { t as tr } from "@/lib/i18n";
import { cihazAd, cihazSil } from "./useRuzgar";

// Cihaz penceresi: ad, yönü sıfırla (yelkovan buruna bakarken), şiddeti başka bir ölçere göre ayarla, yazılım, hesaptan çıkar.
function YazSheet({ open, onClose, title, label, ilk, onYes, ...p }) {
  const [v, setV] = useState(ilk);
  return (
    <Sheet top open={open} onClose={onClose} title={title} footer={<SheetActions onCancel={onClose} onYes={() => onYes(v.trim())} disabled={!v.trim()} />}>
      <Field label={label} value={v} onChange={(e) => setV(e.target.value)} {...p} />
    </Sheet>
  );
}

export function CihazAyar({ open, onClose, uid, cihaz, rz, onEkle, onSilindi }) {
  const toast = useToast();
  const ask = useConfirm();
  const [ac, setAc] = useState("");
  const [yuzde, setYuzde] = useState(null);
  const dosya = useRef(null);
  const bagli = rz.durum === "bagli";
  const { bilgi } = rz;
  const dene = async (is, ok) => {
    try {
      await is();
      toast(ok);
      return true;
    } catch (e) {
      toast(e?.message || "Olmadı", { duration: 5000 });
      return false;
    }
  };

  const sifirla = () =>
    ask({ title: "Yön sıfırlansın mı?", text: "Yelkovanın ucunu teknenin burnuna çevir ve öyle tut.", yes: "Sıfırla", danger: false, run: () => dene(() => rz.komut((o) => o.sifirla()), "Yön sıfırlandı") });
  const kalibre = async (v) => {
    const n = parseFloat(v.replace(",", "."));
    if (!(n >= 3 && n <= 60)) return toast("3 ile 60 knot arası yaz");
    if (await dene(() => rz.komut((o) => o.kalibre(n)), "Şiddet ayarlandı")) setAc("");
  };
  const cikar = () =>
    ask({
      title: "Cihaz hesaptan çıkarılsın mı?",
      text: bagli ? "Hesabındaki eski kayıtlar durur." : "Cihaz bağlı değil. Yeniden eklemek için önce powerbank'i 5 kez kısa takıp çıkarman gerekir.",
      yes: "Çıkar",
      run: async () => {
        if (!cihaz.ornek && bagli && !(await dene(() => rz.komut((o) => o.birak()), "Cihaz çıkarıldı"))) return;
        if (!cihaz.ornek) await cihazSil(uid, cihaz.id);
        onSilindi();
      },
    });
  const yukle = async (f) => {
    if (!f) return rz.bagliTut(false);
    const b = new Uint8Array(await f.arrayBuffer());
    // ESP32 uygulama dosyası E9 ile başlar; 4 MB'lik ilk kurulum dosyası buradan yüklenmez
    if (b[0] !== 0xe9 || b.length > 1310720) {
      rz.bagliTut(false);
      return toast("Bu dosya güncelleme dosyası değil", { duration: 5000 });
    }
    setYuzde(0);
    await dene(() => rz.komut((o) => o.yazilimYukle(b, setYuzde)), "Yazılım yüklendi, cihaz yeniden açılıyor");
    setYuzde(null);
    rz.bagliTut(false);
  };

  return (
    <>
      <Sheet open={open} onClose={onClose} title={cihaz.ad}>
        <div className="grid gap-3 pb-2">
          <RowList>
            {!cihaz.ornek && <Row title="Ad" sub={cihazAdi(cihaz.id)} right={cihaz.ad} onClick={() => setAc("ad")} />}
            {bagli && <Row title="Yönü sıfırla" right={bilgi?.sifirlandi ? "" : "Yapılmadı"} onClick={sifirla} />}
            {bagli && <Row title="Şiddeti ayarla" sub="Başka bir ölçerle" onClick={() => setAc("kalibre")} />}
            {bagli && !cihaz.ornek && (
              <Row
                title="Cihaz yazılımı"
                sub={yuzde != null ? tr("Yükleniyor %{n}", { n: yuzde }) : ""}
                right={bilgi?.surum}
                onClick={() => {
                  if (yuzde != null) return;
                  rz.bagliTut(true);
                  dosya.current.click();
                }}
              />
            )}
          </RowList>
          <input
            ref={dosya}
            type="file"
            accept=".bin,application/octet-stream"
            hidden
            onChange={(e) => {
              yukle(e.target.files[0]);
              e.target.value = "";
            }}
            onCancel={() => rz.bagliTut(false)}
          />
          <Button variant="secondary" full onClick={onEkle}>
            Başka cihaz ekle
          </Button>
          <Button variant="text" full className="text-rec" onClick={cikar}>
            Hesaptan çıkar
          </Button>
        </div>
      </Sheet>
      <YazSheet key={`ad${ac}`} open={ac === "ad"} onClose={() => setAc("")} title="Cihazın adı" label="Ad" ilk={cihaz.ad} maxLength={30} onYes={async (v) => (await dene(() => cihazAd(uid, cihaz.id, v), "Kaydedildi")) && setAc("")} />
      <YazSheet key={`k${ac}`} open={ac === "kalibre"} onClose={() => setAc("")} title="Şiddeti ayarla" label="Öbür ölçerin son 1 dakika ortalaması (kn)" ilk="" inputMode="decimal" onYes={kalibre} />
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Loader } from "@/components/ui/Loader";
import { Row, RowList } from "@/components/ui/Row";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { baglan, btYolu, sec, tara } from "@/lib/ruzgarBag";
import { oturumAc } from "@/lib/ruzgarOturum";
import { yeniAnahtar } from "@/lib/ruzgarPaket";
import { t as tr } from "@/lib/i18n";
import { cihazKaydet, cihazSil } from "./useRuzgar";

// Cihaz ekleme: uygulamada yakındaki ölçerler kendiliğinden listelenir, Chrome'da tarayıcının kendi seçme penceresi açılır.
// Sıra: bağlan, sahipsiz mi bak, anahtarı önce hesaba yaz, sonra cihaza ver. Eklenince cihaz başka hesaba eklenemez.
async function ekle(uid, id, var_) {
  const bag = await baglan(id);
  try {
    const o = await oturumAc(bag);
    const { dev, sahipli } = o.bilgi;
    if (var_.some((c) => c.id === dev)) return dev;
    if (sahipli) throw new Error("Bu cihaz başka bir hesaba ekli");
    const anahtar = yeniAnahtar();
    await cihazKaydet(uid, dev, { ad: tr("Rüzgâr ölçer"), anahtar, at: Date.now() });
    try {
      await o.sahip(anahtar);
    } catch (e) {
      await cihazSil(uid, dev);
      throw e;
    }
    return dev;
  } finally {
    await bag.kes();
  }
}

function Govde({ uid, cihazlar, onEklendi }) {
  const toast = useToast();
  const yolu = btYolu();
  const [bulunan, setBulunan] = useState([]);
  const [hata, setHata] = useState("");
  const [dene, setDene] = useState(0);
  const [is, setIs] = useState("");

  useEffect(() => {
    if (yolu !== "uygulama" || is) return undefined;
    let kapandi = false;
    let dur;
    tara((c) => setBulunan((l) => (l.some((x) => x.id === c.id) ? l : [...l, c]))).then(
      (d) => (kapandi ? d() : (dur = d)),
      (e) => !kapandi && setHata(e.message),
    );
    return () => {
      kapandi = true;
      dur?.();
    };
  }, [yolu, dene, is]);

  const sectim = async (c) => {
    setIs(c.id);
    try {
      onEklendi(await ekle(uid, c.id, cihazlar));
      toast("Cihaz eklendi");
    } catch (e) {
      toast(e?.code === "permission-denied" ? "Hesaba kaydedilemedi" : e?.message || "Eklenemedi", { duration: 5000 });
      setIs("");
    }
  };

  if (yolu === "tarayici")
    return (
      <Button
        full
        onClick={async () => {
          const c = await sec().catch(() => null); // pencere kapatıldı
          if (c) await sectim(c);
        }}
      >
        Cihazı seç
      </Button>
    );
  if (hata)
    return (
      <div className="grid gap-3">
        <p className="text-center text-[0.9375rem]">{tr(hata)}</p>
        <Button full onClick={() => (setHata(""), setDene((n) => n + 1))}>
          Yeniden dene
        </Button>
      </div>
    );
  return (
    <div className="grid gap-3">
      {bulunan.length > 0 && (
        <RowList>
          {bulunan.map((c) => (
            <Row key={c.id} title={c.ad} right={is === c.id ? <Loader size="sm" /> : "Ekle"} chev={false} onClick={() => !is && sectim(c)} />
          ))}
        </RowList>
      )}
      {!is && (
        <p className="flex items-center justify-center gap-2 py-3 text-[0.9375rem] text-mut">
          <Loader size="sm" /> {tr("Cihaz aranıyor…")}
        </p>
      )}
    </div>
  );
}

export function CihazEkle({ open, onClose, ...p }) {
  return (
    <Sheet open={open} onClose={onClose} title="Cihaz ekle">
      {open && <Govde {...p} />}
    </Sheet>
  );
}

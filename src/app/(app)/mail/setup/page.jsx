"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { doc } from "firebase/firestore";
import { updateDoc } from "@/lib/firebase/write";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { MANIFEST, gmailScript } from "@/features/mail/script";
import { Group, Row } from "@/features/settings/ui";
import { sendersOf } from "@/lib/bankSheet";
import { GARANTI_SENDERS } from "@/lib/garanti";
import { db } from "@/lib/firebase/clientApp";
import { payeeOf } from "@/lib/payee";
import { LedgerCard } from "@/features/bank/LedgerCard";
import { MailInbox } from "@/features/mail/MailInbox";
import { t as tr } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

const VALID = /^([^\s@]+@)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "";
const LIVE_SITE = "https://sesliasistan.netlify.app";
// Betiğin bildirim için çağıracağı site: yayındaki adres (kod bilgisayardaki denemede kopyalansa da yayındaki site yazılır)
const siteOf = () => {
  const o = typeof window === "undefined" ? "" : window.location.origin;
  return !o || /localhost|127\.0\.0\.1|192\.168\./.test(o) ? process.env.NEXT_PUBLIC_SITE_URL || LIVE_SITE : o;
};

const ago = (iso, now) => {
  const m = Math.round((now - Date.parse(iso)) / 60e3);
  if (m < 1) return tr("az önce");
  if (m < 60) return tr("{n} dk önce", { n: m });
  if (m < 1440) return tr("{n} saat önce", { n: Math.round(m / 60) });
  return tr("{n} gün önce", { n: Math.round(m / 1440) });
};

// Kopyalanabilir kod kutusu
function CodeBox({ label, code, toast }) {
  const [open, setOpen] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(code).then(
      () => toast(tr("{n} kopyalandı", { n: tr(label) })),
      () => toast("Kopyalanamadı; kodu seçip kopyala"),
    );
  return (
    <div className="px-4 pb-3.5 pl-[3.75rem]">
      <div className="flex gap-2">
        <button type="button" onClick={copy} data-press className="btn btn-primary btn-sm flex-1">
          <Icon name="checks" className="size-[1.125rem]" /> {tr("{n} kopyala", { n: tr(label) })}
        </button>
        <button type="button" onClick={() => setOpen((v) => !v)} data-press className="btn btn-secondary btn-sm shrink-0">
          {open ? tr("Gizle") : tr("Göster")}
        </button>
      </div>
      {open && <pre className="mt-2 max-h-[12rem] overflow-auto rounded-xl bg-bg p-3 text-[0.6875rem] leading-snug text-fg/80">{code}</pre>}
    </div>
  );
}

// Numaralı adım
function Step({ n, title, children }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-acc text-[0.75rem] font-bold text-white">{n}</span>
      <span className="min-w-0 text-[0.875rem] leading-snug">
        <b className="block text-[0.9375rem] font-semibold">{tr(title)}</b>
        <span className="text-mut">{children}</span>
      </span>
    </li>
  );
}

// Mail kurulumu. Gmail betiği mailleri doğrudan bu hesabın veritabanına yazar (sunucu ve gizli anahtar yok):
// kod bu sayfada hazırlanır, kullanıcı Apps Script'e yapıştırır ve kendi Google hesabıyla izin verir.
export default function MailSetupPage() {
  useT();
  const { profile } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const owner = profile?.role === "owner";
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (profile && !owner) router.replace("/");
  }, [profile, owner, router]);
  if (!owner) return null;

  const rules = sendersOf(profile.mailFrom); // sabit İş Bankası + eklenenler
  const own = rules.filter((r) => !r.fixed);
  const save = (list, msg) =>
    updateDoc(doc(db, "users", profile.uid), { mailFrom: list.map(({ name: n, from: f }) => ({ name: n, from: f })) })
      .then(() => msg && toast(msg))
      .catch(() => toast("Kaydedilemedi, tekrar dene"));
  const add = () => {
    const f = from.trim().toLowerCase().replace(/^@/, "");
    if (!name.trim() || !VALID.test(f)) return toast("Ad ve geçerli bir adres yaz");
    if (rules.some((x) => x.from === f)) return toast("Bu adres zaten ekli");
    save([...own, { name: name.trim().slice(0, 40), from: f }], `${name.trim()} eklendi`);
    setName("");
    setFrom("");
  };
  const remove = (f) => save(own.filter((x) => x.from !== f), tr("Kaldırıldı"));
  // Garanti BBVA kart harcaması mailleri: tek dokunuşla iki alan adı eklenir, her harcama ödeme bekleyen fiş olur (garanti.js)
  const garantiMissing = GARANTI_SENDERS.filter((g) => !rules.some((r) => r.from === g.from));
  const addGaranti = () => save([...own, ...garantiMissing], tr("Garanti BBVA takip ediliyor"));

  const code = gmailScript({ project: PROJECT, uid: profile.uid, site: siteOf() });
  const seen = profile.mailSeen;
  const live = seen && now - Date.parse(seen) < 20 * 60e3;

  return (
    <main className="sahne-pg dz dzp mx-auto max-w-[30rem] px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
      <PageHeader title="Mail ayarları" back="/mail" />

      <Group title="Durum" footer={seen && profile.mailOutbox < 2 ? "Yeni: yarış evrakını Mail düğmesiyle kendine ve eklediğin adreslere gönderebilirsin. Bunun için aşağıdaki kodu ve appsscript.json'u yeniden kopyala, kur'u çalıştır." : seen ? "Yarış evrakını Mail düğmesiyle kendine ve eklediğin adreslere gönderebilirsin." : undefined}>
        <Row
          icon="mail"
          tone={live ? "ok" : "slate"}
          title={live ? tr("Gmail bağlı") : seen ? tr("Gmail bir süredir bağlanmadı") : tr("Gmail henüz bağlanmadı")}
          desc={seen ? tr("Son kontrol {n} · 5 dakikada bir bakılır", { n: ago(seen, now) }) : "Aşağıdaki kurulumu bir kez yap"}
        />
      </Group>

      {/* Hesaplar'dan taşındı: banka defteri (Ayarlar'da açıksa) ve gelen mailler */}
      {profile.ledgerCard && <LedgerCard uid={profile.uid} self={payeeOf(profile).name} payee={payeeOf(profile)} />}
      <MailInbox uid={profile.uid} mailFrom={profile.mailFrom} ready={!!seen} />
      <div className="mt-6" />

      <Group title="Garanti BBVA kart harcamaları" footer="Garanti'den gelen her harcama maili Fişler'e ödeme bekleyen Kişisel fiş olarak eklenir. Garanti BBVA uygulamasında kart işlem bildirimleri için e-postayı aç; e-posta adresin bu Gmail olmalı.">
        <Row
          icon="receipt"
          tone={garantiMissing.length ? "acc" : "ok"}
          title={garantiMissing.length ? "Garanti BBVA'yı takip et" : "Garanti BBVA takip ediliyor"}
          desc={garantiMissing.length ? tr("Harcama mailleri fiş olsun") : tr("Yeni harcama mailleri 5 dakika içinde fiş olur")}
          onClick={garantiMissing.length ? addGaranti : undefined}
          chevron={!!garantiMissing.length}
        />
      </Group>

      <Group title="Takip edilen gönderenler" footer="Yalnızca bu adreslerden gelen mailler alınır. İş Bankası sabittir. Eklediğin adres betiğe kendiliğinden geçer; kodu yeniden kopyalaman gerekmez.">
        {rules.map((r) => (
          <Row
            key={r.from}
            icon="mail"
            tone="acc"
            title={r.name}
            desc={r.from}
            right={
              r.fixed ? (
                <span className="shrink-0 rounded-full bg-acc/10 px-2.5 py-1 text-[0.75rem] font-semibold text-acc">{tr("Sabit")}</span>
              ) : (
                <button type="button" onClick={() => remove(r.from)} aria-label={tr("{n} kaldır", { n: r.name })} data-press className="btn btn-icon btn-sm text-mut">
                  <Icon name="trash" className="size-[1.125rem]" />
                </button>
              )
            }
          />
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="space-y-2 px-4 py-3.5"
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Ad (ör. Garanti)")} className="h-11 w-full rounded-xl bg-bg px-3.5 text-[0.9375rem]" />
          <div className="flex gap-2">
            <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder={tr("Gönderen adresi")} inputMode="email" autoCapitalize="off" autoCorrect="off" className="h-11 min-w-0 flex-1 rounded-xl bg-bg px-3.5 text-[0.9375rem]" />
            <button type="submit" data-press className="btn btn-primary shrink-0">
              {tr("Ekle")}
            </button>
          </div>
        </form>
      </Group>

      <Group title="Kurulum (bir kez, bilgisayardan)" footer="Betik senin Gmail hesabında çalışır ve mailleri doğrudan senin veritabanına yazar. Yeni mail bulunca telefonuna hemen bildirim gönderilir (bildirimler açık olmalı). Başka mailler okunmaz. Gizli anahtar yoktur; kodu tekrar tekrar kopyalayabilirsin.">
        <ol className="space-y-3.5 px-4 py-3.5">
          <Step n={1} title="Apps Script projesini aç">
            {tr("script.google.com › Yeni proje (varsa eski projeni aç). Bankanın maillerinin geldiği Gmail hesabıyla gir; bu hesap Firebase projende de yetkili olmalı (projeyi açan hesap ise zaten öyle).")}
          </Step>
          <Step n={2} title="İzin dosyasını ekle">
            {tr("Sol menü › Proje Ayarları (dişli) › “appsscript.json manifest dosyasını düzenleyicide göster” kutusunu işaretle. Düzenleyiciye dön, appsscript.json dosyasının içini sil ve aşağıdaki izin dosyasını yapıştır.")}
          </Step>
        </ol>
        <CodeBox label="İzin dosyasını" code={MANIFEST} toast={toast} />
        <ol className="space-y-3.5 px-4 pb-3.5" start={3}>
          <Step n={3} title="Kodu yapıştır">
            {tr("Kod.gs dosyasının içini tamamen sil, aşağıdaki kodu yapıştır, Kaydet.")}
          </Step>
        </ol>
        <CodeBox label="Kodu" code={code} toast={toast} />
        <ol className="space-y-3.5 px-4 pb-3.5">
          <Step n={4} title="Çalıştır ve izin ver">
            {tr("Üstteki listeden kur'u seç, Çalıştır. “Doğrulanmadı” uyarısında Gelişmiş › Projeye git › Tümünü seç › Devam. Yürütme günlüğünde “Kontrol bitti” görünmeli; birkaç saniye içinde yukarıdaki durum Gmail bağlı olur.")}
          </Step>
        </ol>
      </Group>

      <Group title="Nasıl denerim?">
        <p className="px-4 py-3.5 text-[0.875rem] leading-snug">
          {tr("Gönderenlere geçici olarak kendi Gmail adresini ekle, kendine ekinde Excel olan bir mail gönder. Apps Script'te kontrol'ü çalıştır (ya da 5 dakika bekle): mail Mailler sayfasına düşer, Excel tabloya çevrilir. Deneme bitince kendi adresini kaldır.")}
        </p>
      </Group>
    </main>
  );
}

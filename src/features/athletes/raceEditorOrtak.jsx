"use client";

import { t as tr, locale } from "@/lib/i18n";
import { cleanNotice, mergeHotels } from "./races";
import { todayStr } from "@/lib/utils/format";
import { Icon } from "@/components/ui/Icon";
import { DOCS } from "./raceDocs";
import { card } from "@/components/ui/Page";
import { RACE_SECS } from "@/lib/raceMenu";

// Yazı ise seçili dile çevir (yerel parçalar: satır, adım, bağlantı satırı)
export const T = (x) => (typeof x === "string" ? tr(x) : x);

export const withHotels = (p, n) => (p.notice ? { ...p, notice: cleanNotice({ ...p.notice, hotels: n.hotels }), hotels: mergeHotels(p.hotels, n.hotels) } : p);

export const shortDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });

export const daysTo = (d) => Math.round((new Date(`${d}T12:00:00`) - new Date(`${todayStr()}T12:00:00`)) / 864e5);

// Sporcunun evrağa giren bilgileri (özet için; yoklama, son görülme gibi alanlar evrağı eskitmesin)
export const docPerson = (a) => Object.fromEntries(Object.entries(a).filter(([k]) => /^(id|student|parent|father|mother|school|letterSchool|sailNo|licen|tyf|boatClass|currentClassId|phone|relation)/.test(k)).sort());

export const madeText = (iso) => new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const sizeText = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

const partName = (all, title) => `${all.replace(/-evrak\.pdf$/, "")}-${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}.pdf`;

// Saklanan parçadan dosyalar: belge + (sporcu başına belgede) her sporcunun tek sayfası
export const partFiles = (all, x) => ({
  ...x,
  file: new File([x.blob], partName(all, x.title), { type: "application/pdf" }),
  people: (x.people || []).map((p) => ({ ...p, file: new File([p.blob], partName(all, `${x.title} ${p.name}`), { type: "application/pdf" }) })),
});

export const asFile = (x) => new File([x.blob], x.name, { type: x.type });

export const low = (s) => String(s || "").toLocaleLowerCase("tr-TR");

export const input = "mt-0.5 block h-7 w-full min-w-0 bg-transparent text-[0.9375rem] outline-none placeholder:text-mut/60";

// Belgelerin kısa tanımı
// Yalnız TYF formlarında kullanılan antrenör alanları
export const TYF_ONLY = ["sicil", "level", "club", "city", "email", "adb", "team", "boatNo", "boatLength", "boatColor", "boatPower", "boatCount"];

export const DOC_INFO = {
  school: ["book", "GSİM'e: sporcuların okul ve il-ilçe listesi"],
  kafile: ["flag", "Valilik onayı: kafile ve lisans numaraları"],
  travel: ["mail", "GSİM Spor Faaliyetleri Birimine dilekçe"],
  parent: ["users", "Her sporcu için bir sayfa, veli imzalar"],
  adult: ["user", "Antrenör için: kendi imkânlarıyla seyahat taahhüdü"],
  club: ["note", "Kulüpten okula, her sporcuya ayrı; tarihleri ayrı"],
  hotel: ["home", "Tek sayfa: tüm velilerin otel konaklama imzası"],
  coach: ["user", "TYF: antrenör ve destek botu bilgileri, beyan"],
  entry: ["users", "TYF: kulüp, antrenör ve sporcular (sicil, yelken no)"],
};

// Dosya satırı: tür etiketi, ad, alt bilgi; aç, paylaş, (varsa) sil
export function FileRow({ tag, title, sub, onOpen, onShare, onRemove }) {
  return (
    <li className="flex items-center gap-1 pl-4 pr-1.5">
      <button type="button" onClick={onOpen} data-press="row" className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rec/10 text-[0.625rem] font-bold text-rec">{tag}</span>
        <span className="min-w-0 flex-1">
          <b className="block break-words text-[0.9375rem] font-semibold">{T(title)}</b>
          <span className="block break-words text-[0.8125rem] text-mut">{T(sub)}</span>
        </span>
      </button>
      <button type="button" onClick={onShare} aria-label={tr("{n} paylaş", { n: T(title) })} data-press className="btn btn-icon size-10 shrink-0 text-acc">
        <Icon name="up" className="size-5" />
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={tr("{n} sil", { n: T(title) })} data-press className="btn btn-icon size-10 shrink-0 text-mut">
          <Icon name="x" className="size-4" />
        </button>
      )}
    </li>
  );
}

// Belgeler gruplara ayrılır; her belgenin seçimi, ayarı ve hazır dosyası tek satırda
export const DOC_GROUPS = [
  ["İL MÜDÜRLÜĞÜ · RESMİ", ["kafile", "travel", "school"]],
  ["VELİ VE OKUL · HER SPORCUYA AYRI", ["parent", "club", "hotel"]],
  ["ANTRENÖR", ["adult"]],
  ["FEDERASYON (TYF)", ["coach", "entry"]],
];

export const DOC_TITLE = Object.fromEntries(DOCS);

export const DOC_SET = ["travel", "club", "hotel", "entry"];

// açılınca ayarı olan belgeler

// Sporcu başına sayfalar: ada dokun aç, okla paylaş
export function PeopleList({ people, openPdf, share }) {
  return (
    <ul className="divide-y divide-line">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-1 pl-1">
          <button type="button" onClick={() => openPdf(p.file)} data-press="row" className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 text-left">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-acc/10 text-[0.6875rem] font-bold text-acc">{initialsOf(p.name)}</span>
            <span className="min-w-0 flex-1 break-words text-[0.9375rem]">{p.name}</span>
          </button>
          <button type="button" onClick={() => share(p.file)} aria-label={tr("{n} paylaş", { n: p.name })} data-press className="btn btn-icon size-10 shrink-0 text-acc">
            <Icon name="up" className="size-5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

const initialsOf = (n) =>
  String(n || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toLocaleUpperCase("tr-TR"))
    .join("");

// Etiketli satır (gruplu kart içinde)
export function Row({ label, children, className = "" }) {
  return (
    <label className={`block min-w-0 px-4 py-2.5 ${className}`}>
      <span className="block text-[0.6875rem] font-semibold tracking-wide text-mut">{T(label)}</span>
      {children}
    </label>
  );
}

export const Group = ({ children, className = "" }) => <div className={`${card} divide-y divide-line overflow-hidden ${className}`}>{children}</div>;

export const Pair = ({ children }) => <div className="grid grid-cols-2 divide-x divide-line">{children}</div>;

export function Check({ on, tone = "ok" }) {
  return (
    <span className={`grid size-6 shrink-0 place-items-center rounded-full ring-2 transition ${on ? (tone === "ok" ? "bg-ok text-on-ok ring-ok" : "bg-acc text-white ring-acc") : "ring-line"}`}>
      {on && <Icon name="check" className="size-4 [stroke-width:3]" />}
    </span>
  );
}

// Yolculuk satırı: "Çar 11 Kas"
export const tripDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });

// Tek yarış: özet (yapılacaklar, not, takvim), sporcular, bilgiler, evrak.
// Kayıt işleri dışarıdan gelir: onSave(yarış, kimlik) → kimlik, onDelete(kimlik), onPlan(yarış) → bool,
// onNoticePlan(yarış) → eklenen plan sayısı (talimattaki son tarihler), onSaveAthlete(sporcu, değişiklik)
// coach: hesabın antrenör bilgileri (users/{uid}.coach), onCoach(bilgi) kaydeder
// ⋯ menüsünün bölümleri (?sec=) ve multimedya işleri (?do=); liste lib/raceMenu.js
export const PEOPLE_N = 4;

// Sporcular bölümünde ilk gösterilen (gerisi "N sporcu daha")
export const SECS = [...RACE_SECS.map(([k]) => k), "site", "belge"];

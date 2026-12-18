import Link from "next/link";
import { Icon } from "./Icon";
import { t as tr } from "@/lib/i18n";

// Yeni tasarımın ortak parçaları (ana sayfadaki "akıllı akış" ile aynı dil)

export const card = "rounded-[1.25rem] bg-card shadow-[0_1px_2px_rgba(38,40,44,.05),0_8px_24px_-16px_rgba(38,40,44,.25)]";

// Koyu üst kart: sayfanın özeti (sayılar, küçük grafik)
export function Hero({ children, className = "" }) {
  return <section className={`rounded-[1.625rem] bg-deep px-[1.125rem] py-4 text-white ${className}`}>{children}</section>;
}

// Koyu kart içindeki küçük başlık
export function HeroLabel({ children }) {
  return <span className="block text-[0.6875rem] font-semibold tracking-[.1em] text-white/70">{children}</span>;
}

// Koyu kart içindeki sayı kutusu
export function Stat({ n, label, tone }) {
  return (
    <span className="min-w-0 flex-1 rounded-2xl bg-white/10 px-3 py-2">
      <b className={`block text-[1.375rem] font-semibold leading-none tabular-nums ${tone === "rec" ? "text-[#ffb4a8]" : ""}`}>{n}</b>
      <small className="mt-1 block truncate text-[0.6875rem] text-white/75">{typeof label === "string" ? tr(label) : label}</small>
    </span>
  );
}

// Bölüm etiketi: BÜYÜK HARF, sağda isteğe bağlı kısa bilgi
export function Label({ children, right, tone, className = "" }) {
  return (
    <div className={`mb-2 mt-6 flex items-center justify-between gap-3 px-1 text-[0.75rem] ${className}`}>
      <span className={`truncate font-bold tracking-[.08em] ${tone === "rec" ? "text-rec" : "text-mut"}`}>{typeof children === "string" ? tr(children) : children}</span>
      {right != null && <span className="shrink-0 tabular-nums text-mut">{typeof right === "string" ? tr(right) : right}</span>}
    </div>
  );
}

// Segment seçici: [["up", "Yaklaşan", 3], ...] → "Yaklaşan (3)"
export function Seg({ value, onChange, options, className = "" }) {
  return (
    <div className={`flex rounded-full bg-line/60 p-1 ${className}`}>
      {options.map(([k, l, n]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={`flex-1 whitespace-nowrap rounded-full py-1.5 text-[0.8125rem] font-semibold transition ${value === k ? "bg-card text-fg shadow-[0_1px_3px_rgba(38,40,44,.1)]" : "text-mut"}`}
        >
          {typeof l === "string" ? tr(l) : l}
          {/* Sayı yazının yanında parantezle, alt satıra inmez (Seyhun 2026-10-20) */}
          {n > 0 && <span className="ml-0.5 font-normal text-mut tabular-nums">({n})</span>}
        </button>
      ))}
    </div>
  );
}

// Çalışanın silme isteği ana hesabın onayını bekliyor
export function DelBadge({ rec }) {
  if (!rec?.deleteReq) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rec/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-rec">
      <Icon name="trash" className="size-3" />
      {tr("Silme onayı bekliyor")}
    </span>
  );
}

// Boş durum (ortak eylemler 2026-11-09): süs simgesi yok; tek satır ve varsa ekle düğmesi ("+ Görev").
// icon eski çağrılar için kabul edilir ama çizilmez.
export function Empty({ icon, title, sub, add, onAdd }) {
  return (
    <div className={`${card} mt-4 flex flex-col items-center gap-3 px-6 py-7 text-center`}>
      <b className="text-[0.9375rem] font-semibold text-mut">{tr(title)}</b>
      {sub && <p className="-mt-2 text-[0.8125rem] leading-snug text-mut">{tr(sub)}</p>}
      {add && onAdd && (
        <button type="button" onClick={onAdd} data-press className="btn btn-primary btn-sm px-4">
          <Icon name="plus" className="size-4" />
          {tr(add)}
        </button>
      )}
    </div>
  );
}

// Sayfa başlığındaki Arşiv düğmesi (tamamlanan/geçmiş kayıtlar arşiv tablosunda)
export function ArchiveLink({ type = "" }) {
  return (
    <Link
      href={`/archive${type ? `?t=${type}` : ""}`}
      aria-label="Arşiv"
      className="grid size-10 place-items-center rounded-full bg-card text-acc shadow-[0_1px_3px_rgba(38,40,44,.08)] active:scale-90"
    >
      <Icon name="archive" className="size-5" />
    </Link>
  );
}

// Plan/görev/not kategorileri: renk ve simge (listede bir bakışta ayırt etmek için)
export const CAT_STYLE = {
  Antrenman: { bar: "bg-sky-500", chip: "bg-sky-500/10 text-sky-700", icon: "anchor" },
  Yarış: { bar: "bg-rose-500", chip: "bg-rose-500/10 text-rose-700", icon: "flag" },
  Kamp: { bar: "bg-amber-500", chip: "bg-amber-500/10 text-amber-700", icon: "pin" },
  Toplantı: { bar: "bg-violet-500", chip: "bg-violet-500/10 text-violet-700", icon: "users" },
  Fitness: { bar: "bg-orange-500", chip: "bg-orange-500/10 text-orange-700", icon: "dumbbell" },
  Ekipman: { bar: "bg-slate-500", chip: "bg-slate-500/10 text-slate-700", icon: "wrench" },
  Genel: { bar: "bg-acc", chip: "bg-acc/10 text-acc", icon: "cal" },
};
export const catStyle = (c) => CAT_STYLE[c] || CAT_STYLE.Genel;

// Kişi süzgeci (ana hesap): Herkes · Benim · kişiler. options: [[anahtar, etiket, sayı]]
export function Chips({ value, onChange, options, className = "" }) {
  return (
    <div className={`-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5 [scrollbar-width:none] ${className}`}>
      {options.map(([k, l, n]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-semibold transition active:scale-95 ${value === k ? "bg-deep text-white" : "bg-card text-fg ring-1 ring-line"}`}
        >
          {l}
          {n != null && <span className={`tabular-nums ${value === k ? "text-white/75" : "text-mut"}`}>{n}</span>}
        </button>
      ))}
    </div>
  );
}

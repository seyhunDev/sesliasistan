"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Loader } from "@/components/ui/Loader";
import { FILE_LABELS, prepFile, sizeText } from "./invFiles";
import { Button } from "@/components/ui/Button";
import { OWNERS, SERVICE_KINDS, STATES, UNITS, ageText, canLink, cleanItem, cleanService, extraHints, hasSailNo, hostsOf, isBoat, isBot, isMotor, itemLabel, kitOf, lastService, motorsOf, serviceText } from "./invModel";
import { t as tr, locale } from "@/lib/i18n";

export const input =
  "h-11 w-full min-w-0 max-w-full rounded-xl border border-transparent bg-bg px-3 text-base text-fg outline-none transition placeholder:text-mut/70 focus:border-acc focus:bg-card";
// iPhone tarih kutusu kendi genişliğini dayatıp formu yana taşırıyordu
const dateFix = "appearance-none [&::-webkit-date-and-time-value]:text-left";
const lab = "block text-[0.75rem] font-medium text-mut";

function F({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className={lab}>{typeof label === "string" ? tr(label) : label}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

// Ürün formu: her alan düzenlenebilir (numara ve eklenme tarihi dahil).
// Takım parçasında (salma, dümen, direk, bumba, yelken) bağlı olduğu tekne; teknede takımı (aç, eksikleri oluştur).
// Belgeler ve fotoğraflar: kaydedilmiş olanlar açılır/silinir; yeni seçilenler (pend) Kaydet'te yüklenir.
// onRead(dosya, form): yapay zeka fotoğrafı/belgeyi okur, boş alanları doldurur. onFile(meta): kayıtlı dosyayı açar.
// formId verilirse Kaydet / Sil düğmeleri formda çizilmez; pencerenin altındaki SheetActions bu formu gönderir.
// onState({ dirty, ready }): yazılmış bir şey var mı (kapatırken sorulur), kaydedilebilir mi.
export function ItemForm({ start, cats, inv, onSave, onDelete, onOpen, onKit, onRead, onFile, formId, onState }) {
  const [x, setX] = useState(start);
  const [pend, setPend] = useState([]);
  const [busy, setBusy] = useState(""); // "read" | ""
  const [msg, setMsg] = useState("");
  const pick = useRef(null);
  const readNext = useRef(false); // seçilen dosya hemen okunsun mu ("Fotoğraf ya da belgeden doldur")

  const read = async (f) => {
    if (!onRead) return;
    setBusy("read");
    setMsg("");
    try {
      const r = await onRead(f, x);
      if (r?.fields) {
        setX((v) => {
          const out = { ...v };
          for (const [k, val] of Object.entries(r.fields)) {
            if (val == null || val === "") continue;
            if (k === "extra") {
              const list = [...(v.extra || [])];
              for (const e of val) if (!list.some((y) => y.k.toLocaleLowerCase("tr-TR") === e.k.toLocaleLowerCase("tr-TR"))) list.push(e);
              out.extra = list;
            } else if (k === "service") out.service = [val, ...(v.service || [])];
            else if (k === "note") out.note = v.note && !v.note.includes(val) ? `${v.note}\n${val}` : v.note || val;
            else if (!v[k] || v[k] === "good" || (k === "cat" && !v.id) || (k === "name" && !v.id) || (k === "qty" && !v.id)) out[k] = val;
          }
          return out;
        });
      }
      if (r?.label) setPend((l) => l.map((p) => (p.tmp === f.tmp ? { ...p, label: r.label } : p)));
      setMsg(r?.message || (r?.fields ? tr("Bilgileri doldurdum, kontrol edip kaydet.") : tr("Okuyamadım; bilgileri elle yaz.")));
    } catch (e) {
      setMsg(e?.message || tr("Okunamadı"));
    } finally {
      setBusy("");
    }
  };
  const add = async (e) => {
    const list = [...(e.target.files || [])];
    e.target.value = "";
    const now = readNext.current;
    readNext.current = false;
    for (const file of list.slice(0, 5)) {
      try {
        const f = { ...(await prepFile(file)), tmp: Math.random().toString(36).slice(2) };
        setPend((l) => [...l, f]);
        if (now) await read(f);
      } catch (err) {
        setMsg(err?.message || tr("Dosya eklenemedi"));
      }
    }
  };
  const set = (k) => (e) => setX((v) => ({ ...v, [k]: e.target.value }));
  const step = (d) => setX((v) => ({ ...v, qty: Math.max(0, (Number(v.qty) || 0) + d) }));
  const catList = cats.includes(x.cat) ? cats : [...cats, x.cat];
  const boats = hostsOf(inv, x);
  const kit = x.id && isBoat(x) && inv ? kitOf(inv, x) : null;
  // Botun (ya da teknenin) motoru: ayrı ürün, bakımları kendi kaydında
  const motors = x.id && (isBot(x) || isBoat(x)) && inv ? motorsOf(inv, x) : [];
  const newMotor = () => onOpen?.({ ...cleanItem({ name: `${x.name} motoru`, cat: "Motor", parent: x.id, owner: x.owner, ownerName: x.ownerName }), id: "" });
  const setExtra = (i, k) => (e) => setX((v) => ({ ...v, extra: v.extra.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)) }));
  const addExtra = (k = "") => setX((v) => ({ ...v, extra: [...(v.extra || []), { k, v: "" }] }));
  const hints = extraHints(x.cat).filter((h) => !(x.extra || []).some((e) => e.k.toLocaleLowerCase("tr-TR") === h.toLocaleLowerCase("tr-TR")));

  const dirty = pend.length > 0 || JSON.stringify(x) !== JSON.stringify(start);
  const ready = !!x.name.trim() && busy !== "read";
  useEffect(() => {
    onState?.({ dirty, ready });
  }, [dirty, ready, onState]);

  return (
    <form
      id={formId}
      className="w-full min-w-0 space-y-3 overflow-x-hidden pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (x.name.trim()) onSave(x, pend);
      }}
    >
      <input ref={pick} type="file" accept="image/*,application/pdf" multiple hidden onChange={add} />
      {!start.id && onRead && (
        <button
          type="button"
          disabled={!!busy}
          onClick={() => ((readNext.current = true), pick.current?.click())}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-acc/10 text-[0.9375rem] font-semibold text-acc active:scale-[.98] disabled:opacity-60"
        >
          {busy === "read" ? <Loader size="sm" className="text-current" /> : <Icon name="camera" className="size-5" />}
          {busy === "read" ? tr("Okunuyor…") : tr("Fotoğraf ya da belgeden doldur")}
        </button>
      )}
      {!start.id && msg && <p className="text-[0.8125rem] text-mut">{msg}</p>}
      <div>
        {/* Belgeler en üstte: fotoğraf eklemek için aşağı inmek gerekmesin */}
        <span className={lab}>{tr("Belgeler ve fotoğraflar (kütük belgesi, ruhsat, fatura…)")}</span>
        {(x.files?.length > 0 || pend.length > 0) && (
          <ul className="mt-1 divide-y divide-line/70 rounded-xl bg-bg">
            {(x.files || []).map((f) => (
              <FileRow
                key={f.id}
                f={f}
                onOpen={() => onFile?.(f)}
                onLabel={(label) => setX((v) => ({ ...v, files: v.files.map((y) => (y.id === f.id ? { ...y, label } : y)) }))}
                onDrop={() => setX((v) => ({ ...v, files: v.files.filter((y) => y.id !== f.id) }))}
              />
            ))}
            {pend.map((f) => (
              <FileRow
                key={f.tmp}
                f={{ ...f, size: f.blob.size }}
                pending
                onRead={onRead && !busy ? () => read(f) : null}
                onLabel={(label) => setPend((l) => l.map((y) => (y.tmp === f.tmp ? { ...y, label } : y)))}
                onDrop={() => setPend((l) => l.filter((y) => y.tmp !== f.tmp))}
              />
            ))}
          </ul>
        )}
        {start.id && msg && <p className="mt-1 text-[0.8125rem] text-mut">{msg}</p>}
        <button type="button" onClick={() => pick.current?.click()} data-press className="btn btn-secondary btn-sm mt-1.5 w-full text-acc">
          <Icon name="paperclip" className="size-4" />
          {tr("Fotoğraf ya da belge ekle")}
        </button>
      </div>
      <div className="flex gap-2">
        <F label="No" className="w-24 shrink-0">
          <input value={x.no} onChange={set("no")} maxLength={20} className={`${input} tabular-nums`} />
        </F>
        <F label="Ürün" className="min-w-0 flex-1">
          <input value={x.name} onChange={set("name")} maxLength={80} placeholder={tr("ör. Optimist teknesi")} className={input} />
        </F>
      </div>
      <div className="flex gap-2">
        <F label="Kategori" className="min-w-0 flex-1">
          <select value={x.cat} onChange={set("cat")} className={input}>
            {catList.map((c) => (
              <option key={c} value={c}>{tr(c)}</option>
            ))}
          </select>
        </F>
        <F label="Durum" className="min-w-0 flex-1">
          <select value={x.state} onChange={set("state")} className={input}>
            {STATES.map(([k, l]) => (
              <option key={k} value={k}>
                {tr(l)}
              </option>
            ))}
          </select>
        </F>
      </div>
      <div>
        <span className={lab}>{tr("Sahibi")}</span>
        <div className="mt-1 flex gap-2">
          {OWNERS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setX((v) => ({ ...v, owner: k }))} aria-pressed={x.owner === k} className={`h-11 flex-1 rounded-xl text-[0.875rem] font-semibold ${x.owner === k ? "bg-deep text-white" : "bg-bg text-fg"}`}>
              {tr(l)}
            </button>
          ))}
        </div>
        {x.owner === "private" && <input value={x.ownerName} onChange={set("ownerName")} maxLength={60} placeholder={tr("Sahibinin adı (ör. sporcu ya da velisi)")} className={`mt-2 ${input}`} />}
      </div>
      {(canLink(x) || x.parent) && (
        <F label={isMotor(x) ? "Takılı olduğu bot / tekne" : "Bağlı olduğu tekne (takımı)"}>
          <select value={x.parent} onChange={set("parent")} className={input}>
            <option value="">{isMotor(x) ? tr("Takılı değil (boşta)") : tr("Teknede değil (boşta)")}</option>
            {boats.map((b) => (
              <option key={b.id} value={b.id}>
                {itemLabel(b)}
                {b.sailNo ? ` · ${b.sailNo}` : ""}
              </option>
            ))}
          </select>
        </F>
      )}
      {kit && (
        <div className="rounded-xl bg-bg p-3">
          <span className={lab}>{tr("Takımı (ayrıca kendi kategorisinde de sayılır)")}</span>
          {kit.parts.length > 0 && (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {kit.parts.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onOpen?.(p)} data-press className="btn btn-secondary btn-sm">
                    {p.cat} · {p.no}
                    {p.damage ? " ⚠" : ""}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {kit.missing.length > 0 ? (
            <button type="button" onClick={() => onKit?.(x.id)} data-press className="btn btn-secondary btn-sm mt-2 w-full text-acc">
              {tr("Eksik takımı ekle: {n}", { n: kit.missing.map((c) => tr(c)).join(", ") })}
            </button>
          ) : (
            <p className="mt-1.5 text-[0.8125rem] font-semibold text-ok">{tr("Tam takım")}</p>
          )}
        </div>
      )}
      {(motors.length > 0 || (x.id && isBot(x))) && (
        <div className="rounded-xl bg-bg p-3">
          <span className={lab}>{tr("Motoru (bakımlar motorun kaydında tutulur)")}</span>
          {motors.map((m) => (
            <button key={m.id} type="button" onClick={() => onOpen?.(m)} className="mt-1.5 flex w-full items-center gap-2 rounded-lg bg-card px-3 py-2 text-left ring-1 ring-line active:scale-[.98]">
              <Icon name="wrench" className="size-4 shrink-0 text-mut" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.875rem] font-semibold">{[m.brand || m.name, ...(m.extra || []).filter((e) => /güç|hp|beygir/i.test(e.k)).map((e) => e.v)].join(" · ")}</span>
                <small className="block truncate text-[0.75rem] text-mut">{lastService(m) ? tr("Son bakım: {n}", { n: serviceText(lastService(m), tr) }) : tr("Bakım kaydı yok")}</small>
              </span>
              <Icon name="chev" className="size-4 shrink-0 text-mut" />
            </button>
          ))}
          {motors.length === 0 && (
            <button type="button" onClick={newMotor} data-press className="btn btn-secondary btn-sm mt-1.5 w-full text-acc">
              {tr("Motor ekle")}
            </button>
          )}
        </div>
      )}
      <div className="flex items-end gap-2">
        <F label="Adet" className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <button type="button" onClick={() => step(-1)} data-press className="btn btn-round shrink-0" aria-label={tr("Azalt")}>
              −
            </button>
            <input value={x.qty} onChange={set("qty")} inputMode="numeric" className={`${input} text-center tabular-nums`} />
            <button type="button" onClick={() => step(1)} data-press className="btn btn-round shrink-0" aria-label={tr("Artır")}>
              +
            </button>
          </span>
        </F>
        <F label="Birim" className="w-28 shrink-0">
          <select value={x.unit} onChange={set("unit")} className={input}>
            {(UNITS.includes(x.unit) ? UNITS : [...UNITS, x.unit]).map((u) => (
              <option key={u} value={u}>{tr(u)}</option>
            ))}
          </select>
        </F>
      </div>
      <div className="flex gap-2">
        <F label={`${tr("Alım yılı")}${x.year ? ` · ${ageText(Number(x.year), undefined, tr)}` : ""}`} className="min-w-0 flex-1">
          <input value={x.year || ""} onChange={set("year")} inputMode="numeric" maxLength={4} placeholder={tr("ör. 2021")} className={`${input} tabular-nums`} />
        </F>
        {(hasSailNo(x.cat) || x.sailNo) && (
          <F label="Yelken no" className="min-w-0 flex-1">
            <input value={x.sailNo} onChange={set("sailNo")} maxLength={20} placeholder={tr("ör. TUR 1204")} className={input} />
          </F>
        )}
      </div>
      <F label="Hasar / kusur">
        <input value={x.damage} onChange={set("damage")} maxLength={120} placeholder={tr("ör. yelkende yırtık, baş tarafta çatlak")} className={input} />
      </F>
      <div className="flex gap-2">
        <F label="Eklenme tarihi" className="min-w-0 flex-1">
          <input type="date" value={x.addedAt} onChange={set("addedAt")} className={`${input} ${dateFix}`} />
        </F>
        <F label="Son kontrol / bakım" className="min-w-0 flex-1">
          <input type="date" value={x.checkAt} onChange={set("checkAt")} className={`${input} ${dateFix}`} />
        </F>
      </div>
      <div className="flex gap-2">
        <F label="Marka / model" className="min-w-0 flex-1">
          <input value={x.brand} onChange={set("brand")} maxLength={60} className={input} />
        </F>
        <F label="Seri no" className="min-w-0 flex-1">
          <input value={x.serial} onChange={set("serial")} maxLength={40} className={input} />
        </F>
      </div>
      <div className="flex gap-2">
        <F label="Yer" className="min-w-0 flex-1">
          <input value={x.place} onChange={set("place")} maxLength={60} placeholder={tr("Depo, hangar…")} className={input} />
        </F>
        <F label="Kimde (zimmet)" className="min-w-0 flex-1">
          <input value={x.assignee} onChange={set("assignee")} maxLength={60} className={input} />
        </F>
      </div>
      <div>
        <span className={lab}>{tr("Ek bilgiler")}</span>
        {(x.extra || []).map((e, i) => (
          <div key={i} className="mt-1.5 flex gap-2">
            <input value={e.k} onChange={setExtra(i, "k")} maxLength={40} placeholder={tr("Başlık (ör. Dümen)")} className={`${input} w-[42%] shrink-0`} />
            <input value={e.v} onChange={setExtra(i, "v")} maxLength={120} placeholder={tr("Bilgi (ör. Hidrolik)")} className={input} />
            <button type="button" onClick={() => setX((v) => ({ ...v, extra: v.extra.filter((_, j) => j !== i) }))} aria-label={tr("Sil")} data-press className="btn btn-icon shrink-0 text-mut">
              <Icon name="x" className="size-4" />
            </button>
          </div>
        ))}
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {hints.map((h) => (
            <button key={h} type="button" onClick={() => addExtra(h)} data-press className="btn btn-secondary btn-sm">
              + {tr(h)}
            </button>
          ))}
          <button type="button" onClick={() => addExtra()} data-press className="btn btn-secondary btn-sm text-acc">
            {tr("+ Bilgi ekle")}
          </button>
        </div>
      </div>
      <Services list={x.service || []} onChange={(service) => setX((v) => ({ ...v, service, checkAt: service[0]?.date && service[0].date > (v.checkAt || "") ? service[0].date : v.checkAt }))} />
      <F label="Alış fiyatı (₺, birim)">
        <input value={x.price || ""} onChange={set("price")} inputMode="decimal" className={`${input} tabular-nums`} />
      </F>
      <F label="Not">
        <textarea value={x.note} onChange={set("note")} maxLength={600} rows={2} className={`${input} h-auto py-2`} />
      </F>
      {!formId && (
        <Button type="submit" disabled={!ready}>
          {tr("Kaydet")}
        </Button>
      )}
      {!formId && onDelete && (
        <button type="button" onClick={onDelete} data-press className="btn btn-danger w-full">
          {tr("Envanterden sil")}
        </button>
      )}
    </form>
  );
}

// Bakım kayıtları: tarih, tür (yaz/kış…), yapılan, tutar, yapan; en yenisi önde. Kaydet'te ürünle birlikte yazılır.
function Services({ list, onChange }) {
  const [add, setAdd] = useState(null);
  const today = new Date().toISOString().slice(0, 10);
  const save = () => {
    const e = cleanService(add);
    if (!e.date && !e.what) return setAdd(null);
    onChange([e, ...list].sort((a, b) => (b.date || "").localeCompare(a.date || "")));
    setAdd(null);
  };
  const set = (k) => (e) => setAdd((v) => ({ ...v, [k]: e.target.value }));
  return (
    <div>
      <span className={lab}>{tr("Bakımlar")}</span>
      {list.length > 0 && (
        <ul className="mt-1 divide-y divide-line/70 rounded-xl bg-bg">
          {list.map((e) => (
            <li key={e.id} className="flex items-start gap-2 py-2 pl-3 pr-1">
              <span className="min-w-0 flex-1">
                <span className="block text-[0.875rem] font-semibold">{serviceText(e, tr)}</span>
                {(e.what || e.cost > 0 || e.by) && <small className="block text-[0.75rem] text-mut">{[e.what, e.cost > 0 ? `${e.cost.toLocaleString(locale())} ₺` : "", e.by].filter(Boolean).join(" · ")}</small>}
              </span>
              <button type="button" onClick={() => onChange(list.filter((y) => y.id !== e.id))} aria-label={tr("Sil")} data-press className="btn btn-icon btn-sm size-8 shrink-0 text-mut">
                <Icon name="x" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {add ? (
        <div className="mt-1.5 space-y-2 rounded-xl bg-bg p-3">
          <div className="flex gap-2">
            <input type="date" value={add.date} onChange={set("date")} className={`${input} ${dateFix} bg-card`} />
            <select value={add.kind} onChange={set("kind")} className={`${input} bg-card`}>
              {SERVICE_KINDS.map(([k, l]) => (
                <option key={k} value={k}>
                  {tr(l)}
                </option>
              ))}
            </select>
          </div>
          <textarea value={add.what} onChange={set("what")} rows={2} maxLength={300} placeholder={tr("Yapılan (ör. yağ, filtre, pervane, impeller değişti)")} className={`${input} h-auto bg-card py-2`} />
          <div className="flex gap-2">
            <input value={add.cost} onChange={set("cost")} inputMode="decimal" placeholder={tr("Tutar ₺")} className={`${input} bg-card tabular-nums`} />
            <input value={add.by} onChange={set("by")} maxLength={60} placeholder={tr("Yapan (servis)")} className={`${input} bg-card`} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAdd(null)} data-press className="btn btn-text btn-sm flex-1 text-mut">
              {tr("Vazgeç")}
            </button>
            <button type="button" onClick={save} className="h-10 flex-1 rounded-xl bg-deep text-[0.875rem] font-semibold text-white active:scale-[.98]">
              {tr("Bakımı ekle")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAdd({ date: today, kind: "periyodik", what: "", cost: "", by: "" })} data-press className="btn btn-secondary btn-sm mt-1.5 w-full text-acc">
          {tr("+ Bakım ekle")}
        </button>
      )}
    </div>
  );
}

// Belge satırı: tür (seçilir), ad ve boyut; aç, oku (yapay zeka), sil
function FileRow({ f, pending, onOpen, onRead, onLabel, onDrop }) {
  const labels = FILE_LABELS.includes(f.label) || !f.label ? FILE_LABELS : [f.label, ...FILE_LABELS];
  return (
    <li className="flex items-center gap-2 py-1.5 pl-2.5 pr-1">
      <Icon name={f.type === "application/pdf" ? "clip" : "image"} className="size-4 shrink-0 text-mut" />
      <span className="min-w-0 flex-1">
        <select value={f.label || ""} onChange={(e) => onLabel(e.target.value)} className="max-w-full bg-transparent text-[0.875rem] font-medium outline-none">
          {!f.label && <option value="">{tr("Tür seç")}</option>}
          {labels.map((l) => (
            <option key={l} value={l}>{tr(l)}</option>
          ))}
        </select>
        <small className="block truncate text-[0.6875rem] text-mut">
          {f.name} · {sizeText(f.size)}
          {pending ? ` · ${tr("Kaydet'te yüklenir")}` : ""}
        </small>
      </span>
      {onRead && (
        <button type="button" onClick={onRead} data-press className="btn btn-text btn-sm shrink-0 text-acc">
          {tr("Bilgileri oku")}
        </button>
      )}
      {onOpen && (
        <button type="button" onClick={onOpen} data-press className="btn btn-text btn-sm shrink-0 text-acc">
          {tr("Aç")}
        </button>
      )}
      <button type="button" onClick={onDrop} aria-label={tr("Sil")} data-press className="btn btn-icon btn-sm size-8 shrink-0 text-mut">
        <Icon name="x" className="size-4" />
      </button>
    </li>
  );
}

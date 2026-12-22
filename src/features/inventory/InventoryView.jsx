"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BackButton } from "@/components/ui/BackButton";
import { AddButton } from "@/components/ui/AddButton";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { Loading } from "@/components/ui/Loader";
import { Empty, Label, Seg, card } from "@/components/ui/Page";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { todayStr } from "@/lib/utils/format";
import { BAD, KINDS, OWNERS, addKit, ageText, cleanItem, countText, dropItem, dropLog, dropOrphanLogs, excelRows, logKey, orphanLogs, groupItems, invStats, isBoat, isPart, itemLabel, kindOf, kitText, nextNo, searchItems, serviceText, stateLabel, upsertItem } from "./invModel";
import { askInventory, changeInventory, deleteInventory, loadInventories, setLastInv } from "./inventory";
import { dropInvFile, openInvFile, saveInvFile } from "./invFiles";
import { ItemForm, input } from "./ItemForm";
import { goBack } from "@/lib/navTrail";
import { t as tr, locale } from "@/lib/i18n";

const tl = (n) => `${Math.round(n || 0).toLocaleString(locale())} ₺`;
const OPS = { add: ["Eklendi", "text-ok"], remove: ["Çıkarıldı", "text-rec"], edit: ["Düzenlendi", "text-mut"], delete: ["Silindi", "text-rec"] };

export function InventoryView({ orgId, id, by }) {
  const router = useRouter();
  const toast = useToast();
  const [inv, setInv] = useState(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState("items");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [own, setOwn] = useState(""); // "" hepsi | club | private
  const [item, setItem] = useState(null); // düzenlenen ürün
  const [form, setForm] = useState({ dirty: false, ready: false }); // açık ürün formunun durumu
  const onForm = useCallback((v) => setForm(v), []);
  const [settings, setSettings] = useState(null);
  const ask = useConfirm();

  useEffect(() => {
    setLastInv(id);
    const load = () =>
      loadInventories(orgId).then(
        (list) => {
          const v = list.find((x) => x.id === id);
          if (v) setInv(v);
          else setMissing(true);
        },
        () => setMissing(true),
      );
    load();
    const on = (e) => e.detail?.id === id && load();
    window.addEventListener("sa-inv-saved", on);
    return () => window.removeEventListener("sa-inv-saved", on);
  }, [orgId, id]);

  const change = async (fn, ok) => {
    try {
      setInv(await changeInventory(orgId, id, fn));
      if (ok) toast(ok);
      return true;
    } catch {
      toast("Kaydedilemedi, bağlantını kontrol et");
      return false;
    }
  };

  const shown = useMemo(() => (inv ? searchItems(inv.items.filter((x) => (!cat || x.cat === cat) && (!own || x.owner === own)), q) : []), [inv, cat, own, q]);
  if (missing) return <Wrap title="Envanter">{<p className="mt-6 text-center text-[0.875rem] text-mut">{tr("Envanter bulunamadı.")}</p>}</Wrap>;
  if (!inv)
    return (
      <Wrap title="Envanter">
        <Loading label="Envanter yükleniyor" />
      </Wrap>
    );

  const st = invStats(inv);
  const counts = new Map();
  for (const x of inv.items) counts.set(x.cat, (counts.get(x.cat) || 0) + 1);
  const chips = [["", tr("Tümü"), inv.items.length], ...groupItems(inv.items, inv.cats).map(([c, l]) => [c, tr(c), l.length])];
  const groups = groupItems(shown, inv.cats);
  const byId = new Map(inv.items.map((x) => [x.id, x]));
  const hasPrivate = inv.items.some((x) => x.owner === "private");
  const orphans = orphanLogs(inv).length;

  // Yeni seçilen belgeler önce yüklenir, sonra ürün kaydedilir; formdan çıkarılan belgeler kayıttan sonra silinir
  const saveItem = async (x, pend = []) => {
    let metas = [];
    try {
      if (pend.length) toast(pend.length > 1 ? tr("{n} dosya yükleniyor…", { n: pend.length }) : "Dosya yükleniyor…");
      metas = await Promise.all(pend.map((f) => saveInvFile(orgId, f)));
    } catch {
      return toast("Dosya yüklenemedi, bağlantını kontrol et");
    }
    const old = inv.items.find((y) => y.id === x.id);
    const gone = (old?.files || []).filter((f) => !(x.files || []).some((y) => y.id === f.id));
    const done = await change((cur) => upsertItem(cur, { ...x, qty: Number(x.qty) || 0, files: [...(x.files || []), ...metas] }, { by }), x.id ? "Kaydedildi" : "Eklendi");
    if (done) {
      setItem(null);
      gone.forEach((f) => dropInvFile(orgId, f));
    } else metas.forEach((f) => dropInvFile(orgId, f));
  };
  // Fotoğrafı ya da belgeyi yapay zeka okur: formdaki alanlara önerilen bilgiler (kaydetmez)
  const readFile = async (f, form) => {
    const pdf = f.type === "application/pdf";
    const text = form.id
      ? `Bu ${pdf ? "belge" : "fotoğraf"} envanterdeki "${form.name}" (id ${form.id}) ürününe ait. Bilgilerini güncelle (update, id ${form.id}).`
      : `Bu ${pdf ? "belgedeki" : "fotoğraftaki"} ürünü envantere ekle (tek ürünse tek add).`;
    const r = await askInventory(text, inv, [], [{ mimeType: f.type, data: f.base64 }]);
    const op = r.ops.find((o) => (form.id ? o.id === form.id : o.op === "add" && !o.id)) || r.ops[0];
    if (!op) return { message: r.message || tr("Okuyamadım; bilgileri elle yaz."), label: r.fileLabel };
    const fields = { ...op };
    for (const k of ["op", "id", "key", "parent"]) delete fields[k];
    return { fields, label: r.fileLabel, message: r.message || (r.ops.length > 1 ? tr("İlk ürünü doldurdum; başka ürün de var, ayrı ekle.") : "") };
  };
  // Teknenin eksik takımı (salma, dümen, direk, bumba, yelken) oluşturulur ve bağlanır; form güncel tekneyle açık kalır
  const makeKit = async (boatId) => {
    let next = null;
    const ok = await change((cur) => (next = addKit(cur, boatId, { by })), "Takım eklendi");
    if (ok && next) setItem(next.items.find((x) => x.id === boatId) || null);
  };
  // Ürünü silmek geri alınabilir (ortak eylemler): soru yok, altta "Geri al". Belgeleri bildirim kapanınca silinir.
  const delItem = async (x) => {
    const at = new Date().toISOString();
    const i = inv.items.findIndex((y) => y.id === x.id);
    if (!(await change((cur) => dropItem(cur, x.id, { by, now: at })))) return;
    setItem(null);
    let back = false;
    toast(tr("{n} silindi", { n: x.name }), {
      action: {
        label: "Geri al",
        onClick: () => {
          back = true;
          change((cur) => {
            const items = [...cur.items];
            items.splice(Math.min(Math.max(i, 0), items.length), 0, x);
            return { ...cur, items, log: cur.log.filter((e) => !(e.op === "delete" && e.at === at && e.name === x.name)) };
          }, "Geri alındı");
        },
      },
    });
    if (x.files?.length) setTimeout(() => !back && x.files.forEach((f) => dropInvFile(orgId, f)), 5500);
  };
  const delLog = async (e) => {
    const i = inv.log.indexOf(e);
    if (!(await change((cur) => dropLog(cur, logKey(e))))) return;
    toast("Hareket silindi", {
      action: {
        label: "Geri al",
        onClick: () => change((cur) => {
          const log = [...cur.log];
          log.splice(Math.min(Math.max(i, 0), log.length), 0, e);
          return { ...cur, log };
        }),
      },
    });
  };
  const delOrphans = (n) =>
    ask({ title: tr("{n} hareket silinsin mi?", { n }), text: "Envanterde artık olmayan ürünlerin hareketleri. Ürünlerin adedi değişmez.", run: () => change((cur) => dropOrphanLogs(cur), "Hareketler silindi") });
  const exportXlsx = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    for (const [name, rows] of Object.entries(excelRows(inv))) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
    XLSX.writeFile(wb, `envanter-${inv.name.toLocaleLowerCase("tr-TR").replace(/\s+/g, "-")}-${todayStr()}.xlsx`);
  };

  const newItem = () => setItem({ ...cleanItem({ no: nextNo(inv), cat: cat || inv.cats[0], addedAt: todayStr(), qty: 1 }), id: "" });
  const pill0 = "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[0.8125rem] font-semibold";

  return (
    <Wrap
      title={inv.name}
      sub={`${tr(kindOf(inv.kind)[1])} · ${tr("{n} ürün", { n: st.items })}`}
      right={
        <>
          <button type="button" onClick={() => setSettings({ name: inv.name, kind: inv.kind, prefix: inv.prefix, cats: inv.cats, add: "" })} aria-label={tr("Envanter ayarları")} data-press className="btn btn-round size-10">
            <Icon name="more" className="size-5" />
          </button>
          <AddButton onClick={newItem}>{tr("Ürün")}</AddButton>
        </>
      }
      top={
        <>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              [st.qty, tr("toplam adet")],
              [st.bad, tr("sorunlu"), st.bad > 0],
              [st.value > 0 ? tl(st.value) : "–", tr("alış değeri")],
            ].map(([n, l, warn]) => (
              <div key={l} className="ck-glass min-w-0 rounded-xl px-3 py-2">
                <b className={`block truncate text-[1.125rem] font-bold leading-tight tabular-nums ${warn ? "text-rec" : "text-white"}`}>{n}</b>
                <small className="block truncate text-[0.75rem] text-white/65">{l}</small>
              </div>
            ))}
          </div>
          {tab === "items" && inv.items.length > 0 && (
            <>
              <label className="ck-glass mt-4 flex h-11 items-center gap-2 rounded-2xl px-3.5">
                <Icon name="search" className="size-[1.125rem] shrink-0 text-white/55" />
                <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder={tr("Ara")} enterKeyHint="search" className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/50" />
                {q && (
                  <button type="button" onClick={() => setQ("")} aria-label={tr("Aramayı temizle")} data-press className="grid size-7 place-items-center rounded-full text-white/70">
                    <Icon name="x" className="size-4" />
                  </button>
                )}
              </label>
              <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-0.5 [scrollbar-width:none]">
                {chips.map(([k, l, n]) => (
                  <button key={k || "all"} type="button" onClick={() => setCat(k)} aria-pressed={cat === k} data-press className={`${pill0} ${cat === k ? "border-white bg-white text-deep" : "ck-glass text-white"}`}>
                    <span className="max-w-[9rem] truncate">{l}</span>
                    <span className="ml-1.5 tabular-nums opacity-70">{n}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      }
    >
      <Seg value={tab} onChange={setTab} options={[["items", "Ürünler", inv.items.length], ["log", "Hareketler", inv.log.length]]} />

      {tab === "items" ? (
        inv.items.length === 0 ? (
          <Empty title="Ürün yok" add="Ürün" onAdd={newItem} />
        ) : (
          <>
            {hasPrivate && <Seg value={own} onChange={setOwn} options={[["", "Hepsi"], ...OWNERS]} className="mt-3" />}
            {groups.length === 0 && <p className="mt-6 text-center text-[0.875rem] text-mut">{tr("Bulunamadı.")}</p>}
            {groups.map(([c, list]) => (
              <section key={c}>
                <Label right={countText(list, isPart({ cat: c }), tr)}>{tr(c).toLocaleUpperCase(locale())}</Label>
                <ul className={`${card} divide-y divide-line/70 overflow-hidden`}>
                  {list.map((x) => (
                    <li key={x.id}>
                      <button type="button" onClick={() => setItem(x)} data-press="row" className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors duration-100">
                        <span className="w-12 shrink-0 text-[0.75rem] font-semibold tabular-nums text-mut">{x.no}</span>
                        <span className="min-w-0 flex-1">
                          <b className={`block truncate text-[0.9375rem] font-medium ${x.qty === 0 ? "text-mut line-through" : ""}`}>{x.name}</b>
                          <span className="block truncate text-[0.75rem] text-mut">
                            {[x.parent && byId.get(x.parent) && `→ ${itemLabel(byId.get(x.parent))}`, x.sailNo, x.brand, x.year && ageText(x.year, undefined, tr), x.place, x.assignee && tr("Kimde: {n}", { n: x.assignee }), x.service?.length && tr("Bakım {n}", { n: serviceText(x.service[0], tr) }), x.files?.length && tr("{n} belge", { n: x.files.length })].filter(Boolean).join(" · ") ||
                              tr("Eklendi {n}", { n: x.addedAt.split("-").reverse().join(".") })}
                          </span>
                          {(x.owner === "private" || x.damage || (isBoat(x) && kitText(inv, x, tr))) && (
                            <span className="mt-0.5 flex flex-wrap gap-x-2 text-[0.6875rem] font-semibold">
                              {x.owner === "private" && <span className="text-acc">{tr("Özel")}{x.ownerName ? ` · ${x.ownerName}` : ""}</span>}
                              {isBoat(x) && kitText(inv, x) && <span className={kitText(inv, x) === "Tam takım" ? "text-ok" : "text-mut"}>{kitText(inv, x, tr)}</span>}
                              {x.damage && <span className="text-rec">{tr("Hasar: {n}", { n: x.damage })}</span>}
                            </span>
                          )}
                        </span>
                        {x.state !== "good" && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${BAD.includes(x.state) ? "bg-rec/10 text-rec" : "bg-acc/10 text-acc"}`}>{tr(stateLabel(x.state))}</span>}
                        <span className="shrink-0 text-right tabular-nums">
                          <b className="block text-[1rem] font-semibold leading-tight">{x.qty}</b>
                          <small className="text-[0.6875rem] text-mut">{tr(x.unit)}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <button type="button" onClick={exportXlsx} data-press className="btn btn-secondary mt-5 w-full text-acc">
              <Icon name="download" className="size-4" />
              {tr("Excel’e aktar")}
            </button>
          </>
        )
      ) : inv.log.length === 0 ? (
        <Empty title="Hareket yok" />
      ) : (
        <>
        {orphans > 0 && (
          <button type="button" onClick={() => delOrphans(orphans)} data-press className="btn btn-secondary mt-4 w-full text-rec">
            {tr("Silinen ürünlerin hareketleri ({n})", { n: orphans })}
          </button>
        )}
        <ul className={`${card} mt-4 divide-y divide-line/70`}>
          {inv.log.map((e, i) => (
            <li key={i} className="flex items-center gap-2 py-2.5 pl-3.5 pr-1.5">
              <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <b className="min-w-0 truncate text-[0.875rem] font-medium">
                  {e.no && <span className="mr-1.5 tabular-nums text-mut">{e.no}</span>}
                  {e.name}
                </b>
                <small className={`shrink-0 text-[0.75rem] font-semibold ${OPS[e.op][1]}`}>
                  {tr(OPS[e.op][0])}
                  {e.qty && e.op !== "edit" ? ` ${e.qty > 0 ? "+" : ""}${e.qty}` : ""}
                </small>
              </div>
              <small className="block truncate text-[0.75rem] text-mut">{[e.at.slice(0, 16).replace("T", " ").split(" ").map((p, j) => (j ? p : p.split("-").reverse().join("."))).join(" "), e.text, e.by].filter(Boolean).join(" · ")}</small>
              </div>
              <button type="button" onClick={() => delLog(e)} aria-label={tr("Hareketi sil")} data-press className="btn btn-icon btn-sm shrink-0 text-mut">
                <Icon name="x" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        </>
      )}

      <Sheet
        open={!!item}
        onClose={() => setItem(null)}
        title={item?.id ? "Ürünü düzenle" : "Yeni ürün"}
        dirty={form.dirty}
        footer={item && <SheetActions form="inv-item" yes="Kaydet" disabled={!form.ready} onCancel={() => setItem(null)} onDelete={item.id ? () => delItem(item) : null} />}
      >
        {item && <ItemForm key={`${item.id || "new"}:${item.updatedAt}`} formId="inv-item" onState={onForm} start={item} cats={inv.cats} inv={inv} onSave={saveItem} onOpen={setItem} onKit={makeKit} onRead={readFile} onFile={(f) => openInvFile(orgId, f).catch(() => toast("Dosya açılamadı"))} />}
      </Sheet>

      <Sheet open={!!settings} onClose={() => setSettings(null)} title="Envanter ayarları">
        {settings && (
          <Settings
            v={settings}
            set={setSettings}
            counts={counts}
            onSave={async () => {
              const ok = await change((cur) => ({ ...cur, name: settings.name.trim() || cur.name, kind: settings.kind, prefix: settings.prefix, cats: settings.cats }), "Kaydedildi");
              if (ok) setSettings(null);
            }}
            onDelete={() =>
              ask({
                title: "Envanter silinsin mi?",
                text: `${inv.name} · ${tr("{n} ürün", { n: inv.items.length })}`,
                run: async () => {
                  try {
                    await deleteInventory(orgId, id);
                    inv.items.flatMap((x) => x.files || []).forEach((f) => dropInvFile(orgId, f));
                    toast("Envanter silindi");
                    setSettings(null);
                    goBack(router, "/inventory");
                  } catch {
                    toast("Silinemedi");
                  }
                },
              })
            }
          />
        )}
      </Sheet>
    </Wrap>
  );
}

// Lacivert üst (diğer yeni sayfalar gibi): geri, ad, sağda ⋯ ve "+ Ürün"; altında özet, arama ve kategori çipleri
function Wrap({ title, sub, right, top, children }) {
  return (
    <main className="sahne-pg dz dzp mx-auto max-w-[30rem] px-5 pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <section className="ck -mx-5 px-5 pb-9 pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={title}>
        <header className="flex items-center gap-2.5">
          <BackButton href="/inventory" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="truncate text-[1.375rem] font-bold tracking-[-.02em]">{title}</h1>
            {sub && <p className="truncate text-[0.8125rem] text-white/65">{sub}</p>}
          </div>
          {right}
        </header>
        {top}
      </section>
      <div className="relative -mx-5 -mt-6 min-h-[50vh] rounded-t-[1.75rem] bg-bg px-5 pt-5">{children}</div>
    </main>
  );
}

// Ad, tür, numara öneki, kategoriler (ekle, sil, sırala), envanteri sil
function Settings({ v, set, counts, onSave, onDelete }) {
  const addCat = () => {
    const c = v.add.trim();
    if (!c || v.cats.some((x) => x.toLocaleLowerCase("tr-TR") === c.toLocaleLowerCase("tr-TR"))) return set({ ...v, add: "" });
    set({ ...v, cats: [...v.cats, c], add: "" });
  };
  const move = (i, d) => {
    const cats = [...v.cats];
    const j = i + d;
    if (j < 0 || j >= cats.length) return;
    [cats[i], cats[j]] = [cats[j], cats[i]];
    set({ ...v, cats });
  };
  return (
    <div className="space-y-4 pb-2">
      <label className="block">
        <span className="text-[0.8125rem] font-medium text-mut">{tr("Adı")}</span>
        <input value={v.name} maxLength={40} onChange={(e) => set({ ...v, name: e.target.value })} className={`mt-1.5 ${input}`} />
      </label>
      <div>
        <span className="text-[0.8125rem] font-medium text-mut">{tr("Türü")}</span>
        <div className="mt-1.5 flex gap-2">
          {KINDS.map(([k, l, icon]) => (
            <button key={k} type="button" onClick={() => set({ ...v, kind: k })} aria-pressed={v.kind === k} className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-[0.875rem] font-semibold ${v.kind === k ? "bg-deep text-white" : "bg-bg text-fg"}`}>
              <Icon name={icon} className="size-4" />
              {tr(l)}
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="text-[0.8125rem] font-medium text-mut">{tr("Numara öneki (isteğe bağlı)")}</span>
        <input value={v.prefix} maxLength={6} placeholder={tr("ör. DYK → DYK-001")} onChange={(e) => set({ ...v, prefix: e.target.value.toLocaleUpperCase("tr-TR").replace(/\s/g, "") })} className={`mt-1.5 ${input}`} />
        <span className="mt-1 block text-[0.75rem] text-mut">{tr("Yeni ürünlere verilir; var olan numaralar değişmez (ürünün içinden elle değişir).")}</span>
      </label>
      <div>
        <span className="text-[0.8125rem] font-medium text-mut">{tr("Kategoriler")}</span>
        <ul className="mt-1.5 divide-y divide-line/70 rounded-xl bg-bg">
          {v.cats.map((c, i) => (
            <li key={c} className="flex items-center gap-1 py-1 pl-3 pr-1">
              <span className="min-w-0 flex-1 truncate text-[0.875rem]">{tr(c)}</span>
              {counts.get(c) > 0 && <small className="mr-1 tabular-nums text-mut">{counts.get(c)}</small>}
              <button type="button" onClick={() => move(i, -1)} aria-label={tr("Yukarı")} data-press className="btn btn-icon btn-sm size-8 text-mut">
                <Icon name="up" className="size-4" />
              </button>
              <button
                type="button"
                disabled={counts.get(c) > 0}
                onClick={() => set({ ...v, cats: v.cats.filter((x) => x !== c) })}
                aria-label={tr("Kategoriyi sil")}
                data-press className="btn btn-icon btn-sm size-8 text-mut"
              >
                <Icon name="x" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input value={v.add} maxLength={30} placeholder={tr("Yeni kategori")} onChange={(e) => set({ ...v, add: e.target.value })} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCat())} className={input} />
          <button type="button" onClick={addCat} data-press className="btn btn-secondary shrink-0 text-acc">
            {tr("Ekle")}
          </button>
        </div>
        <span className="mt-1 block text-[0.75rem] text-mut">{tr("İçinde ürün olan kategori silinmez; önce ürünleri başka kategoriye taşı.")}</span>
      </div>
      <Button onClick={onSave}>{tr("Kaydet")}</Button>
      <button type="button" onClick={onDelete} data-press className="btn btn-danger w-full">
        {tr("Envanteri sil")}
      </button>
    </div>
  );
}

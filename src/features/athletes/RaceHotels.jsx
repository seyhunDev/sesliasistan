"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Label, card } from "@/components/ui/Page";
import { Sheet } from "@/components/ui/Sheet";
import { cleanRooms, roomLine } from "./budget";
import { cleanHotel, telOf } from "./races";
import { t as tr } from "@/lib/i18n";

const input = "h-11 w-full rounded-xl bg-bg px-3 text-[0.9375rem] outline-none placeholder:text-mut/60";

// Özet › Konaklama: talimattaki oteller (bir ya da birden çok); telefonu olan aranır, otel elle eklenir/düzeltilir/silinir.
export function RaceHotels({ hotels, onChange, onRooms, roomsBusy }) {
  const [edit, setEdit] = useState(null); // { i (yeni: -1), name, phone, note, rooms }
  const save = () => {
    const h = cleanHotel(edit);
    if (!h) return;
    onChange(edit.i < 0 ? [...hotels, h] : hotels.map((x, i) => (i === edit.i ? h : x)));
    setEdit(null);
  };
  const drop = () => {
    onChange(hotels.filter((_, i) => i !== edit.i));
    setEdit(null);
  };
  const put = (k) => (e) => setEdit((p) => ({ ...p, [k]: e.target.value }));
  return (
    <>
      <Label right={hotels.length > 1 ? `${hotels.length} otel` : ""}>{tr("KONAKLAMA")}</Label>
      <ul className={`${card} divide-y divide-line overflow-hidden`}>
        {hotels.map((h, i) => {
          const tel = telOf(h.phone);
          const rooms = cleanRooms(h.rooms);
          return (
            <li key={`${h.name}-${i}`} className="py-1">
              <span className="flex items-center gap-2 pl-4 pr-2">
                <button type="button" onClick={() => setEdit({ i, ...h })} data-press="row" className="min-w-0 flex-1 py-2 text-left">
                  <b className="block text-[0.9375rem] font-semibold">{h.name}</b>
                  <span className="block text-[0.8125rem] tabular-nums text-mut">{h.phone || "Telefon yok · eklemek için dokun"}</span>
                  {h.note && <span className="block break-words text-[0.8125rem] text-mut">{h.note}</span>}
                </button>
                {tel && (
                  <a href={tel} aria-label={tr("{n} ara", { n: h.name })} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ok px-3.5 text-[0.8125rem] font-semibold text-on-ok active:scale-95">
                    <Icon name="phone" className="size-4" />
                    {tr("Ara")}
                  </a>
                )}
              </span>
              {rooms.length > 0 && (
                <ul className="mx-4 mb-2 mt-1 divide-y divide-line overflow-hidden rounded-xl bg-bg">
                  {rooms.map((x, j) => (
                    <li key={j} className="flex items-baseline gap-3 px-3 py-2">
                      <span className="min-w-0 flex-1 text-[0.875rem]">
                        {x.label || (x.cap === 1 ? tr("Tek kişilik") : tr("{n} kişilik", { n: x.cap }))}
                        {x.board && <span className="block text-[0.75rem] text-mut">{x.board}</span>}
                      </span>
                      <span className="shrink-0 text-right">
                        <b className="block text-[0.875rem] font-semibold tabular-nums">{x.price || roomLine(x)}</b>
                        {x.amount > 0 && x.cap > 1 && <span className="block text-[0.75rem] tabular-nums text-mut">{roomLine(x).split(" · ").find((t) => t.startsWith("kişi başı"))}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
        <li>
          <button type="button" onClick={() => setEdit({ i: -1, name: "", phone: "", note: "", rooms: [] })} data-press="row" className="flex w-full items-center gap-2 px-4 py-3 text-left text-[0.9375rem] font-semibold text-acc">
            <Icon name="plus" className="size-5" />
            {tr("Otel ekle")}
          </button>
        </li>
      </ul>
      {onRooms && hotels.length > 0 && !hotels.some((h) => cleanRooms(h.rooms).length) && (
        <button type="button" disabled={roomsBusy} onClick={onRooms} className="mt-2 w-full rounded-xl px-4 py-2.5 text-left text-[0.8125rem] font-semibold text-acc ring-1 ring-line disabled:opacity-50">
          {tr(roomsBusy ? "Talimat yeniden okunuyor…" : "Oda fiyatlarını talimattan yeniden oku")}
        </button>
      )}

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.i < 0 ? "Otel ekle" : "Otel"}>
        {edit && (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-[0.75rem] font-semibold text-mut">{tr("Otel adı")}</span>
              <input value={edit.name} onChange={put("name")} placeholder={tr("Ör. Foça Otel")} className={input} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.75rem] font-semibold text-mut">{tr("Telefon")}</span>
              <input type="tel" inputMode="tel" value={edit.phone} onChange={put("phone")} placeholder="0232 …" className={input} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.75rem] font-semibold text-mut">{tr("Not")}</span>
              <input value={edit.note} onChange={put("note")} placeholder={tr("İndirim kodu, pansiyon, rezervasyon yolu")} className={input} />
            </label>
            <div className="flex gap-2 pt-1">
              {edit.i >= 0 && (
                <button type="button" onClick={drop} data-press className="btn btn-danger">
                  {tr("Sil")}
                </button>
              )}
              <button type="button" disabled={!edit.name.trim()} onClick={save} data-press className="btn btn-primary flex-1">
                {tr("Kaydet")}
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

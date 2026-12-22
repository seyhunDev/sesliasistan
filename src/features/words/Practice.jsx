"use client";

import { useEffect, useRef, useState } from "react";
import { fillText, practiceItems } from "@/lib/englishChunkStudy";
import { chunkVid } from "@/lib/englishAnims";
import { chunkPoster } from "@/lib/englishAnimPosters";
import { EnLoad, ExampleRun, Frame } from "./ChunkStudy";
import { prepareEn, stopEn } from "./WordView";
import { trOnly as tr } from "@/lib/i18n";

// Pratik (Seyhun 2026-12-01, örnek /mnt/project-files/ingilizce-ornekler/akis-2.html onaylandı): çalışılan kalıplardan karışık
// 10 örnek. Önce Velora English yüklemesi, sonra Örnekler ile aynı ekran ve düğmeler (ExampleRun): Türkçesi görünür, İngilizcesi
// söylenir; doğruysa Devam, yanlışsa doğrusu okunur, Konuş ya da Atla; atlananlar sonda yeniden gelir. Tekrar takvimi değişmez.
const toItems = (list) =>
  list.map(({ c, i }) => {
    const f = c.fills[i];
    const tail = c.tail && !/^[?.!,]/.test(c.tail) ? c.tail : "";
    const punc = c.tail && /^[?.!,]/.test(c.tail) ? c.tail : "";
    const vid = chunkVid(c.id);
    return {
      key: `${c.id}:${i}`,
      en: fillText(c, f),
      tr: f[2],
      part: f[1],
      parts: [{ t: c.head }, { t: f[0], slot: true }, { t: tail || punc || "." }],
      hidden: true,
      pic: vid ? { vid, poster: chunkPoster(c.id) } : { img: null },
    };
  });

export function Practice({ deck, onClose }) {
  const [items, setItems] = useState(() => toItems(practiceItems(deck)));
  const [phase, setPhase] = useState("load"); // load · run · end
  const [round, setRound] = useState(0);
  const live = useRef(true);
  useEffect(() => () => void (live.current = false), []);
  useEffect(() => {
    prepareEn(items.map((x) => x.en)).then(() => live.current && setPhase("run"));
  }, [items]);
  const again = () => {
    setPhase("load");
    setRound((r) => r + 1);
    setItems(toItems(practiceItems(deck)));
  };
  const close = () => (stopEn(), onClose());
  if (phase === "load" || !items.length) return <EnLoad />;
  if (phase === "run") return <ExampleRun key={round} items={items} done={new Set()} pic={{ img: null }} label="Pratik" onClose={close} onFinish={() => setPhase("end")} />;
  return (
    <Frame
      solid
      at={null}
      mid="Pratik"
      onClose={close}
      foot={
        <>
          <button type="button" onClick={close} className="h-16 shrink-0 whitespace-nowrap rounded-full bg-white/12 px-6 text-[1.0625rem] font-semibold text-white/85 active:scale-[.97]">
            {tr("Bitir")}
          </button>
          <button type="button" onClick={again} className="h-16 flex-1 whitespace-nowrap rounded-full bg-[#3ddc84] text-[1.0625rem] font-bold text-[#06210f] active:scale-[.98]">
            {tr("Yeniden")}
          </button>
        </>
      }
    >
      <b className="font-[family-name:var(--en-font)] text-[2rem] font-extrabold leading-[1.1]">{items.length} örnek tamam</b>
    </Frame>
  );
}

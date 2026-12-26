"use client";

import { Label, card } from "@/components/ui/Page";
import { t as tr } from "@/lib/i18n";
import { madeText, Pair, Row, DOC_GROUPS, DOC_TITLE, DOC_SET, input, PeopleList, Group, TYF_ONLY, FileRow, sizeText, asFile, PEOPLE_N, tripDay } from "./raceEditorOrtak";
import { Button } from "@/components/ui/Button";
import { missing, leaveOf, nextNo, rangeText, COACH_FIELDS } from "./raceDocs";
import { raceExpired } from "@/lib/expiry";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { openFile, shareFile } from "./fileActions";
import { Loading } from "@/components/ui/Loader";
import { initials } from "./RaceList";
import { AroundView } from "./AroundView";
import { RaceTrack } from "./RaceTrack";
import { Fold } from "./raceUi";
import { raceHotels } from "./races";
import { RaceHotels } from "./RaceHotels";

export function RaceEvrak({ addExtras, autoClasses, busy, chosen, club, clubDate, coach, coachLack, coachLackKeys, coachOn, coachOpen, coachRef, coachSaved, docSub, docs, docsMore, docsOld, docsReady, docsRef, dropFile, extras, field, file, fixList, hotel, hotels, lacks, leaveDate, made, mailing, make, noticeOpen, onMail, openPart, openPdf, pages, parts, pickDoc, pickExtra, r, ready, removeExtra, removeStored, sendLocal, set, setCoachField, setCoachOpen, setDocView, setDocsMore, setEdit, setFix, setMailPick, setOpenPart, setR, setSheetOpen, setSignOpen, setTab, share, signOpen, signerAsk, storedFile, tyf, upload }) {
  return (
    <div ref={docsRef} className="scroll-mt-4">
      <Label>{tr("Evrak")}</Label>
      {/* Evrak tek satır (Seyhun 2026-11-12 "belgeleri hazırla butonu daha iyi bir yerde"; örnek ev-*.png "Yap"): alttaki yapışık çubuk
          yok; solda durum, sağda düğmeler. Hazırsa Paylaş · Aç (Mail varsa o da); hazırlanmadıysa Hazırla; bilgi değiştiyse Yenile;
          başka cihazda hazırlandıysa Aç (burada üretir). Hazır ve değişmemişse Hazırla hiç çıkmaz. */}
      {chosen.length > 0 && (
        <div className="rz-list mt-4">
          <div className="rz-row rz-doc">
            <span className="rz-k">
              {file ? tr("{n} belge hazır", { n: parts.length }) : tr(docsOld ? "Evrak eski" : docsReady ? "Evrak hazır" : "Evrak")}
              <small>
                {file
                  ? [tr("{n} sayfa", { n: made?.pages || pages }), made?.at && tr("{d} hazırlandı", { d: madeText(made.at) }), tr("{n} sporcu", { n: chosen.length })].filter(Boolean).join(" · ")
                  : docsOld
                    ? tr("Bir bilgi değişti")
                    : docsReady
                      ? tr("Başka cihazda hazırlandı")
                      : [tr("{n} belge", { n: docs.length }), pages && tr("{n} sayfa", { n: pages }), tr("{n} sporcu", { n: chosen.length })].filter(Boolean).join(" · ")}
              </small>
            </span>
            {file ? (
              <>
                {onMail && (
                  <Button variant="secondary" size="sm" full={false} onClick={() => setMailPick(true)} disabled={mailing}>
                    {mailing ? "…" : "Mail"}
                  </Button>
                )}
                <Button variant="secondary" size="sm" full={false} onClick={() => share()}>
                  {tr("Paylaş")}
                </Button>
                <Button size="sm" full={false} onClick={() => openPdf()}>
                  {tr("Aç")}
                </Button>
              </>
            ) : (
              <Button size="sm" full={false} onClick={make} disabled={busy}>
                {tr(docsOld ? "Yenile" : docsReady ? "Aç" : "Hazırla")}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Eksikler tek yerde; çoğu burada doldurulur */}
      {(lacks > 0 || signerAsk) && (
        <>
          <Label right={lacks ? `${lacks}` : "tamam"}>{tr("EKSİKLER")}</Label>
          <div className={`${card} divide-y divide-line overflow-hidden`}>
            {!ready[0][1] && (
              <button type="button" onClick={() => setEdit(true)} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="flex-1 text-[0.875rem] font-medium">{tr(ready[0][0])}</span>
                <span className="text-[0.8125rem] font-semibold text-acc">{tr("Düzelt")}</span>
              </button>
            )}
            {!chosen.length && (
              <button type="button" onClick={() => setTab("people")} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="flex-1 text-[0.875rem] font-medium">{tr("Sporcu seçilmedi")}</span>
                <span className="text-[0.8125rem] font-semibold text-acc">{tr("Sporcu ekle")}</span>
              </button>
            )}
            {signerAsk && (
              <div className={r.signer.trim() ? "" : "bg-amber-500/5"}>
                <p className="flex items-center gap-3 px-4 pt-3 text-[0.875rem] font-medium">
                  {tr("Belgeleri imzalayan kulüp yetkilisi")}
                </p>
                <Pair>
                  <Row label="Ad soyad">{field("signer", "Ad Soyad")}</Row>
                  <Row label="Görevi">{field("signerTitle", "Başkan")}</Row>
                </Pair>
              </div>
            )}
            {fixList.map((a) => {
              const miss = missing(a, docs);
              const gone = raceExpired(a, r);
              return (
                <button key={a.id} type="button" onClick={() => setFix(a)} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <b className="block break-words text-[0.875rem] font-medium">{a.studentName}</b>
                    <span className="block break-words text-[0.75rem] text-mut">{[miss.length && tr("Eksik: {x}", { x: miss.map((x) => tr(x)).join(", ") }), gone.length && tr("{x} yarışta geçersiz", { x: gone.map((x) => tr(x.label)).join(", ") })].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="text-[0.8125rem] font-semibold text-acc">{tr("Tamamla")}</span>
                </button>
              );
            })}
            {coachLack.length > 0 && (
              <button type="button" onClick={() => setCoachOpen(true)} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <b className="block text-[0.875rem] font-medium">{tr("Antrenör bilgisi")}</b>
                  <span className="block break-words text-[0.75rem] text-mut">Eksik: {coachLack.join(", ")}</span>
                </span>
                <span className="text-[0.8125rem] font-semibold text-acc">{tr("Tamamla")}</span>
              </button>
            )}
          </div>
        </>
      )}

      {/* Belgeler, ayarları ve eklenen evrak (Seyhun 2026-12-07 sade detay): varsayılan kapalı, tek satırla açılır */}
      <div className="rz-list mt-2">
        <button type="button" onClick={() => setDocsMore((v) => !v)} aria-expanded={docsMore} data-press="row" className="rz-row w-full text-left">
          <span className="rz-k">{tr("Belgeler ve ayarlar")}</span>
          <span className="rz-v">{docs.length} belge</span>
          <span className={`rz-chev ${docsMore ? "rz-up" : "rz-dn"}`} aria-hidden="true" />
        </button>
      </div>
      {docsMore && (
        <>
      {/* Belgeler kategorilere göre: seçim, durum, ayarlar ve sporcular tek satırda */}
      {DOC_GROUPS.map(([gTitle, keys]) => (
        <div key={gTitle}>
          <Label right={`${keys.filter((x) => docs.includes(x)).length}/${keys.length}`}>{gTitle}</Label>
          <ul className={`${card} divide-y divide-line overflow-hidden`}>
            {keys.map((k) => {
              const label = tr(DOC_TITLE[k]);
              const on = docs.includes(k);
              const part = parts.find((x) => x.key === k);
              const people = part?.people || [];
              const more = on && (DOC_SET.includes(k) || (k === "coach" && !docs.includes("entry")) || people.length > 0);
              const open = more && openPart === k;
              const warn = on && k === "hotel" && !hotel.hotel ? tr("Otel seçilmedi, elle yazılacak") : "";
              const status = !on ? tr("Seçili değil") : warn || (part ? `${tr("Hazır")} · ${docSub(k, part)}` : docSub(k));
              const main = () => (!on ? pickDoc(k, true) : more ? setOpenPart(open ? null : k) : part ? openPdf(part.file) : pickDoc(k, false));
              return (
                <li key={k}>
                  <div className="flex items-center gap-1 pl-2 pr-1.5">
                    <button type="button" onClick={() => pickDoc(k, !on)} aria-pressed={on} aria-label={`${label} ${tr(on ? "çıkar" : "seç")}`} data-press className="btn btn-icon size-10 shrink-0">
                      <span className={`grid size-6 place-items-center rounded-md ring-2 ${on ? "bg-acc text-white ring-acc" : "ring-line"}`}>
                        {on && <Icon name="check" className="size-4 [stroke-width:3]" />}
                      </span>
                    </button>
                    <button type="button" onClick={main} aria-expanded={more ? open : undefined} data-press="row" className="flex min-w-0 flex-1 items-center gap-2 py-3 text-left">
                      <span className="min-w-0 flex-1">
                        <b className={`block break-words text-[0.9375rem] font-semibold ${on ? "" : "text-mut"}`}>{label}</b>
                        <span className={`block break-words text-[0.8125rem] ${warn ? "text-amber-600" : part ? "text-acc" : "text-mut"}`}>{status}</span>
                      </span>
                      {more && <Icon name="chev" className={`size-5 shrink-0 text-mut transition-transform ${open ? "rotate-90" : ""}`} />}
                    </button>
                    {part && (
                      <button type="button" onClick={() => openPdf(part.file)} aria-label={`${label} ${tr("aç")}`} data-press className="btn btn-icon size-10 shrink-0 text-acc">
                        <Icon name="print" className="size-5" />
                      </button>
                    )}
                  </div>
                  {open && (
                    <div className="border-t border-line bg-bg/40 pb-1 pt-3">
              {on && k === "travel" && (
                <div className="mx-4 mb-3 divide-y divide-line overflow-hidden rounded-xl bg-bg ring-1 ring-line">
                  <Row label="Seyahat türü">{field("travel", "Kendi İmkanları İle")}</Row>
                  <Pair>
                    <Row label="Araç plaka / model">{field("vehicle", "-")}</Row>
                    <Row label="Şoför / ehliyet">{field("drivers", "-")}</Row>
                  </Pair>
                </div>
              )}
              {on && k === "club" && (
                <div className="mx-4 mb-3">
                  <div className="divide-y divide-line overflow-hidden rounded-xl bg-bg ring-1 ring-line">
                    <Row label="Sayı (ilk sporcu)">{field("clubNo", "GID-2026-14")}</Row>
                    <Pair>
                      <Row label="İzin başlangıcı">{clubDate("clubFrom", r.startDate)}</Row>
                      <Row label="İzin bitişi">{clubDate("clubTo", r.endDate || r.startDate)}</Row>
                    </Pair>
                    <Row label="Evrak tarihi">{field("letterDate", "", "date")}</Row>
                    <Row label="Etkinlik adı">{field("clubEvent", r.name || "Optimist Gelişim Kampı")}</Row>
                    <Row label="Yeri">{field("clubPlace", club.place || "Çeşme-İzmir")}</Row>
                    <Pair>
                      <Row label="İmzalayan">{field("clubSigner", "Ad SOYAD")}</Row>
                      <Row label="Görevi">{field("clubTitle", "Antrenör")}</Row>
                    </Pair>
                  </div>
                  {chosen.length > 0 && (
                    <>
                      <span className="mt-3 block px-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-mut">{tr("Sporcuların izni")}</span>
                      <div className="mt-1 divide-y divide-line overflow-hidden rounded-xl bg-bg ring-1 ring-line">
                        {chosen.map((a) => {
                          const d = leaveOf(club, a);
                          return (
                            <div key={a.id} className="px-4 py-2.5">
                              <b className="block break-words text-[0.875rem] font-semibold">{a.studentName}</b>
                              <div className="grid grid-cols-2 gap-3">
                                <input type="date" value={d.from || ""} onChange={(e) => leaveDate(a.id, "from", e.target.value)} aria-label={`${a.studentName} izin başlangıcı`} className={input} />
                                <input type="date" value={d.to || ""} onChange={(e) => leaveDate(a.id, "to", e.target.value)} aria-label={`${a.studentName} izin bitişi`} className={input} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <p className="mt-1.5 px-1 text-[0.75rem] text-mut">
                    {[club.no && chosen.length > 1 && tr("Sayı sporcu başına artar: {a} … {b}.", { a: club.no, b: nextNo(club.no, chosen.length - 1) }), tr("Boşlar yarış bilgisinden gelir.")].filter(Boolean).join(" ")}
                  </p>
                  {(r.clubFrom || r.clubTo || r.clubEvent || r.clubPlace || Object.keys(r.clubLeave || {}).length > 0) && (
                    <button
                      type="button"
                      onClick={() => (dropFile(), setR((p) => ({ ...p, clubFrom: "", clubTo: "", clubEvent: "", clubPlace: "", clubLeave: null })))}
                      data-press className="btn btn-text btn-sm mt-1 text-acc"
                    >
                      {tr("Yarışın tarih, ad ve yerine dön")}
                    </button>
                  )}
                </div>
              )}
              {on && k === "hotel" && (
                <div className="mx-4 mb-3">
                  {/* Otel tek yerde, Yolculuk'ta (2026-10-28): burada yalnız seçilir; Yolculuk'ta otel yoksa ad elle yazılır */}
                  {hotels.length > 0 || hotel.hotel ? (
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr("Otel")}>
                      {(hotel.hotel && !hotels.includes(hotel.hotel) ? [hotel.hotel, ...hotels] : hotels).map((n) => {
                        const sel = hotel.hotel === n;
                        return (
                          <button key={n} type="button" role="radio" aria-checked={sel} onClick={() => set("hotelName")(sel ? "" : n)} className={`rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold ${sel ? "bg-acc text-white" : "bg-acc/10 text-acc"}`}>
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <button type="button" onClick={() => setTab("trip")} data-press className="btn btn-text btn-sm text-acc">
                      {"Oteli Yolculuk'a ekle"}
                    </button>
                  )}
                  <div className="mt-2 divide-y divide-line overflow-hidden rounded-xl bg-bg ring-1 ring-line">
                    <Pair>
                      <Row label="Giriş">{clubDate("hotelFrom", hotel.from)}</Row>
                      <Row label="Çıkış">{clubDate("hotelTo", hotel.to)}</Row>
                    </Pair>
                  </div>
                </div>
              )}
              {on && k === (docs.includes("entry") ? "entry" : "coach") && (
                <div className="mx-4 mb-3">
                  <div className="overflow-hidden rounded-xl bg-bg ring-1 ring-line">
                    <Row label="Sınıf (formda)">
                      <input value={r.entryClass || ""} onChange={(e) => set("entryClass")(e.target.value)} placeholder={autoClasses.join(", ") || "ILCA 4"} className={input} />
                    </Row>
                  </div>
                  <p className="mt-1.5 px-1 text-[0.75rem] text-mut">
                    {autoClasses.length > 1 && !(r.entryClass || "").trim()
                      ? tr("Sporcular {n} sınıfta; her sınıfa ayrı form. Tek form için sınıfı yaz.", { n: autoClasses.length })
                      : tr("Boşsa sporcuların sınıfı yazılır.")}
                  </p>
                </div>
              )}
                      {people.length > 0 && (
                        <div className="mx-4 mb-3">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-mut">{tr("Sporcular")}</span>
                            <button type="button" onClick={() => share(part.file)} className="text-[0.8125rem] font-semibold text-acc">{tr("Hepsini paylaş")}</button>
                          </div>
                          <PeopleList people={people} openPdf={openPdf} share={share} />
                        </div>
                      )}
                      {/* Değiştirdiğin yerde Yenile (Seyhun 2026-12-07 "Yenile butonunun yeri yanlış", kart A): ayar değişince panelin altında da
                          çıkar, yukarı kaydırmak gerekmez; üstteki Evrak satırı durumu göstermeye devam eder */}
                      {!file && docsOld && (
                        <div className="mx-4 mb-3 flex justify-end">
                          <Button size="sm" full={false} onClick={make} disabled={busy}>
                            {tr("Yenile")}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <Label>{tr("VELİ")}</Label>
      <button type="button" onClick={() => setSheetOpen(true)} data-press="row" className={`${card} flex w-full items-center gap-3 px-4 py-3 text-left`}>
        <span className="min-w-0 flex-1">
          <b className="block break-words text-[0.9375rem] font-semibold">{tr("Veli bilgi notu")}</b>
          <span className="block break-words text-[0.8125rem] text-mut">{chosen.length ? `${chosen.length} sayfa · yolculuk, program, sporcu payı` : "Önce sporcuları ekle"}</span>
        </span>
        <Icon name="chev" className="size-5 shrink-0 text-mut" />
      </button>

      <Label>{tr("ORTAK BİLGİLER")}</Label>
      <div className={`${card} overflow-hidden`}>
        <button type="button" onClick={() => setSignOpen(!signOpen)} aria-expanded={signOpen} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
          <span className="min-w-0 flex-1">
            <b className="block text-[0.9375rem] font-semibold">{tr("İmza ve tarih")}</b>
            <span className="block break-words text-[0.8125rem] text-mut">{[r.signer.trim() && `${r.signer.trim()}${r.signerTitle?.trim() ? `, ${r.signerTitle.trim()}` : ""}`, r.letterDate ? `evrak tarihi ${rangeText(r.letterDate, r.letterDate)}` : "evrak tarihi ilk hazırlamada yazılır"].filter(Boolean).join(" · ")}</span>
          </span>
          <Icon name="chev" className={`size-5 shrink-0 text-mut transition-transform ${signOpen ? "rotate-90" : ""}`} />
        </button>
        {signOpen && (
          <div className="divide-y divide-line border-t border-line">
            {!signerAsk && (
              <Pair>
                <Row label="İmzalayan (kulüp yetkilisi)">{field("signer", "Ad Soyad")}</Row>
                <Row label="Görevi">{field("signerTitle", "Başkan")}</Row>
              </Pair>
            )}
            <Row label="Evrak tarihi">{field("letterDate", "", "date")}</Row>
            <Pair>
              <Row label="Okul izni başlangıcı">{field("leaveStart", "", "date")}</Row>
              <Row label="Okul izni bitişi">{field("leaveEnd", "", "date")}</Row>
            </Pair>
          </div>
        )}
      </div>

      {coachOn && (
        <div ref={coachRef} className="scroll-mt-4">
          <Label right={coachSaved ? "kaydedildi ✓" : "hesabına kaydedilir"}>{tr(tyf ? "ANTRENÖR VE DESTEK BOTU" : "ANTRENÖR")}</Label>
          <button type="button" onClick={() => setCoachOpen(true)} className={`${card} flex w-full items-center gap-3 px-4 py-3 text-left active:bg-bg`}>
            <span className="min-w-0 flex-1">
              <b className="block break-words text-[0.9375rem] font-semibold">{coach.name || "Antrenör"}</b>
              <span className="block text-[0.8125rem] text-mut">{coachLack.length ? `Eksik: ${coachLack.join(", ")}` : "Bilgiler hesabında kayıtlı, belgelere kendiliğinden yazılır"}</span>
            </span>
            <span className="text-[0.8125rem] font-semibold text-acc">{tr("Düzenle")}</span>
          </button>
          <Sheet open={coachOpen} onClose={() => setCoachOpen(false)} title={tyf ? "Antrenör ve destek botu" : "Antrenör"}>
            <div>
          <Group>
            {COACH_FIELDS.filter(([k]) => tyf || !TYF_ONLY.includes(k)).map(([k, label, mode]) => (
              <Row key={k} label={label} className={coach[k] || !coachLackKeys.includes(k) ? "" : "bg-amber-500/5"}>
                <input
                  value={coach[k]}
                  onChange={(e) => setCoachField(k)(e.target.value)}
                  type={mode === "date" ? "date" : undefined}
                  inputMode={mode && mode !== "date" ? mode : undefined}
                  maxLength={k === "tc" ? 11 : 120}
                  className={input}
                />
              </Row>
            ))}
          </Group>
            </div>
            <button type="button" onClick={() => setCoachOpen(false)} data-press className="btn btn-primary mt-4 w-full">
              {tr("Tamam")}
            </button>
          </Sheet>
        </div>
      )}

      <Label right={(r.files || []).length + extras.length ? `${(r.files || []).length + extras.length}` : ""}>{tr("EKLENEN EVRAK")}</Label>
      <ul className={`${card} divide-y divide-line overflow-hidden`}>
        {r.noticeFile && (
          <FileRow tag="PDF" title="Yarış talimatı" sub={`${sizeText(r.noticeFile.size)} · ${tr("her cihazdan açılır")}`} onOpen={noticeOpen} onShare={noticeOpen} />
        )}
        {(r.files || []).map((x) => (
          <FileRow
            key={x.id}
            tag={/pdf/.test(x.type) ? "PDF" : /image/.test(x.type) ? "FOTO" : "DOSYA"}
            title={x.name}
            sub={`${sizeText(x.size)} · ${madeText(x.at)}`}
            onOpen={() => storedFile(x, (f) => (/pdf/.test(x.type) ? setDocView(f) : openFile(f, false)))}
            onShare={() => storedFile(x, shareFile)}
            onRemove={() => removeStored(x)}
          />
        ))}
        {extras.length > 0 && (
          <li className="flex items-center gap-3 bg-amber-50 px-4 py-3 dark:bg-amber-400/10">
            <span className="min-w-0 flex-1 text-[0.8125rem] text-amber-900 dark:text-amber-200">
              <b className="block text-[0.875rem] font-semibold">{extras.length} evrak yalnız bu telefonda</b>
              {tr("Telefon değişirse kaybolur, Mac'ten açılmaz.")}
            </span>
            <button type="button" disabled={upload != null} onClick={sendLocal} data-press className="btn btn-primary btn-sm shrink-0">
              {tr("Firebase'e gönder")}
            </button>
          </li>
        )}
        {extras.map((x) => (
          <FileRow
            key={x.id}
            tag={/pdf/.test(x.type) ? "PDF" : /image/.test(x.type) ? "FOTO" : "DOSYA"}
            title={x.name}
            sub={`${sizeText(x.blob.size)} · ${tr("yalnız bu telefonda")}`}
            onOpen={() => (/pdf/.test(x.type) ? setDocView(asFile(x)) : openFile(asFile(x), false))}
            onShare={() => shareFile(asFile(x))}
            onRemove={() => removeExtra(x)}
          />
        ))}
        <li>
          <button type="button" disabled={upload != null} onClick={() => pickExtra.current?.click()} data-press="row" className="flex w-full items-center gap-3 px-4 py-3 text-left">
            <span className="min-w-0 flex-1">
              <b className="block text-[0.9375rem] font-semibold text-acc">{upload != null ? `Yükleniyor… %${Math.round(upload * 100)}` : "Evrak ekle"}</b>
            </span>
          </button>
          <input
            ref={pickExtra}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              addExtras([...(e.target.files || [])]);
              e.target.value = "";
            }}
          />
        </li>
      </ul>
        </>
      )}
    </div>
  );
}

export function RaceSporcular({ allPeople, athletes, athletesErr, chosen, docs, lost, onRetryAthletes, peopleRef, r, setAllPeople, setFix, setPick }) {
  return (
    <div ref={peopleRef} className="scroll-mt-4">
      <div className="rsk-h">
        <h2>
          Sporcular{chosen.length > 0 && <span>{chosen.length}</span>}
        </h2>
        {!athletesErr && athletes.length > 0 && chosen.length > 0 && (
          <button type="button" onClick={() => setPick(true)} data-press className="rsk-act">
            {tr("Ekle / çıkar")}
          </button>
        )}
      </div>
      {athletesErr ? (
        <button type="button" onClick={onRetryAthletes} className={`${card} w-full px-4 py-3.5 text-left text-[0.875rem]`}>
          <b className="block font-semibold text-rec">{athletesErr.text}</b>
          <span className="text-mut">{tr("Sporcular sayfasından kulüp hesabına bağlan, sonra tekrar dene")}</span>
        </button>
      ) : !athletes.length ? (
        <Loading label="Sporcular yükleniyor" className="py-8" />
      ) : !chosen.length ? (
        <button type="button" onClick={() => setPick(true)} data-press className="btn btn-primary w-full">
          {tr("Sporcu ekle")}
        </button>
      ) : (
        <div className="rz-list">
          {(allPeople ? chosen : chosen.slice(0, PEOPLE_N)).map((a) => {
            const miss = missing(a, docs);
            const gone = raceExpired(a, r);
            const sub = gone.length
              ? gone.map((x) => tr("{n} {d}’de biter", { n: tr(x.label), d: `${x.date.slice(8, 10)}.${x.date.slice(5, 7)}` })).join(" · ")
              : miss.length
                ? miss.map((x) => tr(x)).join(", ")
                : [a.licenseNo && `${tr("Lisans")} ${a.licenseNo}`, a.studentSchool || a.studentSchoolAndClass].filter(Boolean).join(" · ");
            return (
              <button key={a.id} type="button" onClick={() => setFix(a)} data-press="row" className="rz-row w-full text-left">
                <span className="rsk-av" aria-hidden="true">{initials(a.studentName)}</span>
                <span className="rz-k">
                  {a.studentName}
                  {sub && <small className={gone.length || miss.length ? "rsk-warn" : ""}>{sub}</small>}
                </span>
                <span className={`rz-v font-semibold ${gone.length ? "rz-rec" : miss.length ? "rz-warn" : "rz-ok"}`}>{gone.length ? "Geçersiz" : miss.length ? `${miss.length} eksik` : "Tamam"}</span>
                <span className="rz-chev" aria-hidden="true" />
              </button>
            );
          })}
          {chosen.length > PEOPLE_N && (
            <button type="button" onClick={() => setAllPeople((v) => !v)} aria-expanded={allPeople} data-press="row" className="rz-row w-full text-left">
              <span className="rz-k text-mut">{allPeople ? "Daha az" : `${chosen.length - PEOPLE_N} sporcu daha`}</span>
              <span className={`rz-chev ${allPeople ? "rz-up" : "rz-dn"}`} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {lost > 0 && <p className="mt-2 px-1 text-[0.75rem] text-mut">{lost} sporcu artık listede yok, belgeye girmez.</p>}
    </div>
  );
}

export function RaceYaris({ areaName, chosen, flipFold, flowOn, fold, linkRow, onResultsFile, orgId, put, r, raceRef, raceRows, rid, setTrk, siteDocs, trk }) {
  return (
    <div ref={raceRef} className="scroll-mt-4">
      <p className="rk-lb">{tr("Yarış alanı")}</p>
      <div className="rk-card">
        <div>
          <button type="button" onClick={() => flipFold("area")} aria-expanded={fold === "area"} data-press="row" className="rk-row">
            <span className="rk-map" aria-hidden="true" />
            <span className="rk-tx">
              <b>{areaName || tr("Yarış alanı")}</b>
              <small>{[r.district, r.city].filter(Boolean).join(", ") || tr("Çevre, ulaşım, harita")}</small>
            </span>
            <span className={`rk-ch ${fold === "area" ? "dn" : ""}`} aria-hidden="true" />
          </button>
          {fold === "area" && (
            <div className="rk-area">
              <AroundView r={r} onChange={(a) => put("around", a)} />
            </div>
          )}
        </div>
      </div>
      <p className="rk-lb">{tr("Yarış")}</p>
      <ul className="rk-card">{(flowOn ? raceRows.filter((x) => !(x.act && ["plan", "due", "notice"].includes(x.k))) : raceRows).map(linkRow)}</ul>
      <p className="rk-lb">{tr("Not")}</p>
      <div className="rk-card">
        <textarea
          value={r.note}
          onChange={(e) => put("note", e.target.value)}
          aria-label={tr("Not")}
          placeholder={tr("Not ekle")}
          rows={Math.max(1, Math.min(8, (r.note || "").split("\n").length + (r.note ? 1 : 0)))}
          className="rk-note"
        />
      </div>
      {siteDocs && rid && (
        <div hidden={!trk} className="mt-3">
          <RaceTrack orgId={orgId} race={{ ...r, id: rid }} chosen={chosen} view={trk === "belge" ? "docs" : "track"} onAll={() => setTrk("belge")} more={siteDocs(!!trk)} onResultsFile={onResultsFile} />
        </div>
      )}
    </div>
  );
}

export function RaceYolculuk({ flipFold, fold, put, r, rereadRooms, roomsBusy, tripField, tripRef }) {
  return (
    <div ref={tripRef} className="scroll-mt-4">
      <Label>{tr("Yolculuk")}</Label>
      <Fold label="Gidiş" value={[r.departDate && tripDay(r.departDate), r.departTime].filter(Boolean).join(" · ") || "Yazılmadı"} open={fold === "go"} onToggle={() => flipFold("go")}>
        <Group>
          <Pair>
            <Row label="Çıkış günü">{tripField("departDate", "", "date")}</Row>
            <Row label="Çıkış saati">{tripField("departTime", "", "time")}</Row>
          </Pair>
          <Row label="Çıkış yeri">{tripField("departFrom", "Dikili, kulüp önü")}</Row>
          <Row label="Buluşma noktası">{tripField("meetPoint", "Çıkış yeriyle aynıysa boş bırak")}</Row>
        </Group>
      </Fold>
      <Fold label="Dönüş" value={[r.returnDate && tripDay(r.returnDate), r.returnTime].filter(Boolean).join(" · ") || "Yazılmadı"} open={fold === "back"} onToggle={() => flipFold("back")}>
        <Group>
          <Pair>
            <Row label="Dönüş günü">{tripField("returnDate", "", "date")}</Row>
            <Row label="Dönüş saati">{tripField("returnTime", "", "time")}</Row>
          </Pair>
        </Group>
      </Fold>
      <Fold label="Otel" value={raceHotels(r).map((h) => h.name).filter(Boolean).join(", ") || "Yok"} open={fold === "hotel"} onToggle={() => flipFold("hotel")}>
        <RaceHotels hotels={raceHotels(r)} onChange={(list) => put("hotels", list)} onRooms={r.noticeFile ? rereadRooms : null} roomsBusy={roomsBusy} />
      </Fold>

    </div>
  );
}

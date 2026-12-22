"use client";

import { poolUnlink } from "@/features/havuz/havuz";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BackButton } from "@/components/ui/BackButton";
import { ListHead, Row as LRow, RowList } from "@/components/ui/Row";
import { Sheet } from "@/components/ui/Sheet";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { age, byId, deleteAthlete, fmtDate, isActive, loadAthlete, message, setArchived, useDikili } from "@/features/athletes/data";
import { unlinkMembers } from "@/features/athletes/memberSync";
import { useData } from "@/features/data/DataProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { EditAthlete } from "@/features/athletes/EditAthlete";
import { AppLogin } from "@/features/athletes/AppLogin";
import { alertText, expiryOf } from "@/lib/expiry";
import { todayStr } from "@/lib/utils/format";
import { loadRaces } from "@/features/athletes/races";
import { historyOf } from "@/lib/raceResults";
import { Loading } from "@/components/ui/Loader";
import { athleteDues, lastMonths } from "@/lib/dues";
import { loadDuesRange } from "@/features/dues/duesData";
import { saveBody } from "@/features/athletes/data";
import { setTeam, useTeams } from "@/features/athletes/takimlar";
import { TEAMS } from "@/lib/kimler";
import { bodyText, cleanBody, heightOf, lastBody, weightOf } from "@/lib/athleteBody";
import { locale, t as tr } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

// Ay adları ve tarihler seçili dilde (lib/i18n locale())
const MONTHS = () => Array.from({ length: 12 }, (_, i) => new Date(2026, i, 15).toLocaleDateString(locale(), { month: "long" }));
const fmtD = (iso, o) => fmtDate(iso, o, locale());
const STATE = {
  present: { label: "Geldi", tone: "text-ok", bg: "bg-ok" },
  absent: { label: "Gelmedi", tone: "text-rec", bg: "bg-rec" },
  excused: { label: "İzinli", tone: "text-amber-600", bg: "bg-amber-500" },
};
const LOG = { class_change: "Sınıf", coach_change: "Antrenör", status_change: "Durum" };

// Tek sporcu: bilgiler, düzenle, arşive al, sil. Yalnızca izinli hesap görür.
// Yeni tasarım (2026-11-03): lacivert üstte geri, ad, durum · sınıf · antrenör, ⋯ (Arşive al, Sil) ve Düzenle; altta bölüm bölüm ListHead + beyaz kart.
export default function AthletePage() {
  useT(); // dil değişince sayfa yeniden çizilir
  const { profile } = useAuth();
  const router = useRouter();
  const allowed = canSeeAthletes(profile?.email);
  useEffect(() => {
    if (profile && !allowed) router.replace("/");
  }, [profile, allowed, router]);
  if (!allowed) return null;
  return <Detail />;
}

// Bölüm (yeni tasarım): başlık ListHead ile kartın dışında, içerik düz ince çizgili beyaz kartta
function Card({ title, children }) {
  return (
    <section>
      {title && <ListHead title={title} />}
      <RowList className="py-1">{children}</RowList>
    </section>
  );
}

// Takım (A, B; Seyhun 2026-11-26): antrenmanda "Kimler" seçimi için (features/athletes/takimlar.js, lib/kimler.js)
function TeamRow({ id }) {
  const { myUid } = useData();
  const teams = useTeams(myUid);
  const cur = teams[id] || "";
  return (
    <div className="flex min-h-[2.75rem] items-center justify-between gap-4 border-t border-line py-2">
      <span className="shrink-0 text-[0.8125rem] text-mut">{tr("Takım")}</span>
      <span className="flex gap-1">
        {["", ...TEAMS].map((t) => (
          <button key={t || "yok"} type="button" data-press aria-pressed={cur === t} onClick={() => cur !== t && setTeam(myUid, id, t).catch(() => {})} className={`h-8 min-w-10 rounded-full px-3 text-[0.875rem] font-semibold ${cur === t ? "bg-acc text-white" : "bg-bg text-mut"}`}>
            {t || tr("Yok")}
          </button>
        ))}
      </span>
    </div>
  );
}

// Etiket solda, değer sağda; satırlar arasında ince çizgi; değer yoksa satır gösterilmez
function Row({ label, value, href, mono }) {
  if (!value) return null;
  const v = <span className={`min-w-0 text-right text-[0.9375rem] font-semibold ${mono ? "tabular-nums" : ""} ${href ? "text-acc" : ""}`}>{value}</span>;
  return (
    <div className="flex min-h-[2.75rem] items-center justify-between gap-4 border-t border-line py-2 first:border-t-0">
      <span className="shrink-0 text-[0.8125rem] text-mut">{tr(label)}</span>
      {href ? <a href={href} className="min-w-0 break-words text-right">{v}</a> : v}
    </div>
  );
}

// Boy ve kilo: son değer, "+" ile yeni ölçüm (tarih bugün), geçmiş ölçümler (× ile silinir)
function BodyCard({ a }) {
  const toast = useToast();
  const [mine, setList] = useState(null);
  const list = mine || cleanBody(a.body);
  const [form, setForm] = useState(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const last = lastBody(list);
  const open = () => setForm({ d: todayStr(), h: last.h ? String(last.h) : "", kg: "" });
  async function save(m, drop = "") {
    setBusy(true);
    try {
      setList(await saveBody(a.id, m, drop));
      setForm(null);
    } catch (e) {
      toast(e?.code === "permission-denied" ? "Kulüp hesabının yazma izni yok." : "Kaydedemedim, tekrar dene.");
    } finally {
      setBusy(false);
    }
  }
  const ok = form && form.d && (heightOf(form.h) || weightOf(form.kg));
  const rows = [...list].reverse();
  const field = "w-full min-w-0 appearance-none rounded-xl bg-bg px-3 py-2.5 text-[0.9375rem] tabular-nums outline-none";
  return (
    <Card title="Boy / Kilo">
      <div className="flex min-h-[3rem] items-center justify-between gap-3 py-1.5">
        <p className="min-w-0 truncate text-[1.0625rem] font-bold tabular-nums">{bodyText(last) || "—"}</p>
        {!form && (
          <button onClick={open} data-press className="btn btn-secondary btn-sm shrink-0">
            <Icon name="plus" className="size-4" />
            {tr("Ölçüm")}
          </button>
        )}
      </div>
      {form && (
        <div className="grid grid-cols-3 gap-2 pb-2">
          <input type="date" value={form.d} onChange={(e) => setForm({ ...form, d: e.target.value })} className={`${field} col-span-3`} />
          <input inputMode="numeric" placeholder={tr("Boy cm")} value={form.h} onChange={(e) => setForm({ ...form, h: e.target.value })} className={field} />
          <input inputMode="decimal" placeholder={tr("Kilo kg")} value={form.kg} onChange={(e) => setForm({ ...form, kg: e.target.value })} className={field} autoFocus />
          <button disabled={!ok || busy} onClick={() => save(form)} data-press className="btn btn-primary btn-sm h-auto">
            {tr("Kaydet")}
          </button>
          <button onClick={() => setForm(null)} data-press className="btn btn-text btn-sm col-span-3 text-mut">
            {tr("Vazgeç")}
          </button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="border-t border-line pt-1">
          {(all ? rows : rows.slice(0, 4)).map((m) => (
            <div key={m.d} className="flex items-center justify-between gap-3 py-1.5 text-[0.875rem]">
              <span className="text-mut">{fmtD(m.d)}</span>
              <span className="ml-auto tabular-nums">{bodyText(m)}</span>
              <button disabled={busy} onClick={() => save(null, m.d)} aria-label={tr("Ölçümü sil")} data-press className="btn btn-icon btn-sm size-7 -mr-1 text-mut">
                <Icon name="x" className="size-4" />
              </button>
            </div>
          ))}
          {rows.length > 4 && (
            <button onClick={() => setAll(!all)} data-press className="btn btn-text btn-sm text-acc">
              {all ? tr("Daha az") : `${tr("Tümü")} (${rows.length})`}
            </button>
          )}
        </div>
      )}
    </Card>
  );
}

// Aidat (yalnız ana hesap): son 6 ay noktaları, bu ay, borç, son ödemeler. Okuma: ayar + 6 ay belgesi (7 okuma)
const TLx = (n) => `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(n)} TL`;
function DuesCard({ a }) {
  const { profile } = useAuth();
  const owner = profile?.role === "owner";
  const [d, setD] = useState(null);
  useEffect(() => {
    if (!owner) return;
    let on = true;
    const yms = lastMonths(todayStr().slice(0, 7), 6);
    loadDuesRange(profile.orgId || profile.uid, yms)
      .then((x) => on && setD(athleteDues(a, x.cfg, x.months, yms)))
      .catch(() => on && setD({ error: true }));
    return () => void (on = false);
  }, [owner, profile?.orgId, profile?.uid, a]);
  if (!owner || !d || d.error) return null;
  const now = d.now.state === "paid" ? [tr("Ödendi"), "text-ok"] : d.now.state === "part" ? [`${tr("Eksik")} · ${TLx(d.now.paid)}`, "text-amber-700"] : d.now.state === "burs" ? [tr("Burslu"), "text-mut"] : d.now.state === "free" ? [tr("Sayılmıyor"), "text-mut"] : d.now.state === "none" ? [tr("Henüz başlamadı"), "text-mut"] : [tr("Ödenmedi"), "text-rec"];
  const mon = (ym, f = "long") => new Date(`${ym}-15T12:00:00`).toLocaleDateString(locale(), { month: f }).replace(".", "");
  return (
    <Card title="Aidat">
      <Link href="/dues" data-press="row" className="block py-2.5">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-[0.875rem] capitalize">{mon(d.now.ym)}</span>
          <b className={`text-[0.9375rem] font-semibold ${now[1]}`}>{now[0]}</b>
        </div>
        <div className="mt-2 flex justify-between">
          {d.cells.map((c) => (
            <span key={c.ym} className="flex w-9 flex-col items-center gap-1">
              <span className={`grid size-6 place-items-center rounded-full ${c.state === "paid" ? "bg-ok text-on-ok" : c.state === "part" ? "bg-amber-500/20 text-[0.625rem] font-bold text-amber-700" : ""}`}>
                {c.state === "paid" ? <Icon name="check" className="size-3.5" /> : c.state === "part" ? "½" : c.state === "free" || c.state === "burs" ? <span className="text-[0.75rem] text-mut">–</span> : <span className={`size-2 rounded-full ${c.state === "due" ? "bg-rec/50" : "bg-line"}`} />}
              </span>
              <small className="text-[0.6875rem] capitalize text-mut">{mon(c.ym, "short")}</small>
            </span>
          ))}
        </div>
        {d.fee > 0 && (
          <p className={`mt-2 text-[0.8125rem] ${d.debt ? "font-medium text-rec" : "text-mut"}`}>
            {d.debt ? tr("Borç: {n} ay · {x}", { n: d.dueMonths.length, x: TLx(d.debt) }) : tr("Borcu yok · aylık {x}", { x: TLx(d.fee) })}
            {d.start ? ` · ${tr("{m} ayından beri", { m: new Date(`${d.start}-15T12:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" }) })}` : ""}
          </p>
        )}
        {d.last.length > 0 && (
          <p className="mt-1 truncate text-[0.75rem] text-mut">
            {tr("Son")}: {d.last.map((p) => `${TLx(p.amt)} ${p.via === "cash" ? tr("nakit") : "EFT"}${p.date ? ` ${fmtD(p.date, { day: "numeric", month: "short" })}` : ""}`).join(" · ")}
          </p>
        )}
      </Link>
    </Card>
  );
}

// Katıldığı yarışlar ve sırası (yarışlar yalnız ana hesaba açık; diğerlerinde kart görünmez)
function RaceHistory({ athleteId }) {
  const { profile } = useAuth();
  const [rows, setRows] = useState(null);
  const owner = profile?.role === "owner";
  useEffect(() => {
    if (!owner) return;
    let on = true;
    loadRaces(profile.orgId || profile.uid)
      .then((list) => on && setRows(historyOf(list, athleteId)))
      .catch(() => on && setRows([]));
    return () => void (on = false);
  }, [owner, profile?.orgId, profile?.uid, athleteId]);
  if (!owner || !rows?.length) return null;
  return (
    <Card title="Yarışlar">
      {rows.map((x) => (
        <LRow
          key={x.id}
          href={`/athletes/races/${x.id}`}
          lead={
            <span className={`grid size-9 shrink-0 place-items-center rounded-full text-[0.875rem] font-bold tabular-nums ${x.place && x.place <= 3 ? "bg-amber-400/20 text-amber-700 dark:text-amber-300" : x.place ? "bg-accbg text-acc" : "bg-bg text-mut"}`}>
              {x.place ? `${x.place}.` : "–"}
            </span>
          }
          title={x.name}
          sub={[x.date ? fmtD(x.date, { day: "numeric", month: "short", year: "numeric" }) : "", x.text || tr("Sonuç yok")].filter(Boolean).join(" · ")}
        />
      ))}
    </Card>
  );
}

// Lacivert üst: geri (sporcular), ad, kısa alt satır, sağda düğmeler; altında açık alan
function Top({ title, sub, children }) {
  return (
    <section className="ck -mx-5 px-5 pb-9 pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-label={tr("Sporcu")}>
      <header className="flex items-center gap-2.5">
        <BackButton href="/athletes" />
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className="truncate text-[1.375rem] font-bold tracking-[-.02em]">{title}</h1>
          {sub && <p className="truncate text-[0.8125rem] text-white/65">{sub}</p>}
        </div>
        {children}
      </header>
    </section>
  );
}
const LIGHT = "wide-body wide-cols relative -mx-5 -mt-6 space-y-6 rounded-t-[1.75rem] bg-bg px-5 pt-5";

function Detail() {
  const { id } = useParams();
  const load = useCallback(() => loadAthlete(id), [id]);
  const { data, err, reload } = useDikili(`a:${id}`, load);
  const [edit, setEdit] = useState(false);
  const [more, setMore] = useState(false); // ⋯: Arşive al, Sil
  const a = err ? null : data?.athlete;

  if (!a) {
    return (
      <main className="sahne-pg dz dzp mx-auto max-w-[30rem] px-5">
        <Top title={tr("Sporcu")} />
        <div className={LIGHT}>
          {err ? (
            <RowList>
              <LRow onClick={reload} title={<span className="text-rec">{err.text}</span>} sub="Tekrar dene" />
            </RowList>
          ) : (
            <Loading />
          )}
        </div>
      </main>
    );
  }

  const cls = byId(data.classes)[a.currentClassId];
  const coach = byId(data.coaches)[a.currentCoachId];
  const yrs = age(a.studentBirthDate);
  const tel = (p) => (p ? `tel:${String(p).replace(/[^\d+]/g, "")}` : undefined);

  return (
    <main className="sahne-pg dz dzp wide mx-auto max-w-[30rem] px-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
      <Top title={a.studentName} sub={[tr(isActive(a) ? "Aktif" : "Arşivde"), cls, coach].filter(Boolean).join(" · ")}>
        <button type="button" onClick={() => setMore(true)} aria-label={tr("Diğer")} data-press className="btn btn-round size-10">
          <Icon name="more" className="size-5" />
        </button>
        <button type="button" onClick={() => setEdit(true)} data-press className="btn btn-primary btn-sm shrink-0">
          {tr("Düzenle")}
        </button>
      </Top>
      <EditAthlete
        athlete={a}
        names={{ classes: data.classes, coaches: data.coaches }}
        open={edit}
        onClose={() => setEdit(false)}
        onSaved={() => {
          setEdit(false);
          reload();
        }}
      />

      <div className={LIGHT}>
      {/* Kimlik */}
      <Card title="Bilgiler">
        <Row label="T.C." value={a.studentTc} mono />
        <Row label="Doğum" value={a.studentBirthDate && `${fmtD(a.studentBirthDate)}${yrs != null ? ` · ${tr("{n} yaş", { n: yrs })}` : ""}`} />
        <Row label="Cinsiyet" value={tr(a.studentGender)} />
        <Row label="Kan grubu" value={a.studentBloodType} />
        <Row label="Yelken sınıfı" value={cls || tr("Atanmamış")} />
        <Row label="Antrenör" value={coach || tr("Atanmamış")} />
        <TeamRow id={a.id} />
      </Card>

      <AppLogin athlete={a} />

      <BodyCard a={a} />

      {/* Sağlık */}
      <Card title="Sağlık">
        <p className={`py-2.5 text-[0.9375rem] leading-relaxed ${a.studentHealthNotes ? "font-semibold text-rec" : "text-mut"}`}>
          {a.studentHealthNotes || tr("Belirtilen sağlık notu yok")}
        </p>
      </Card>

      {/* Acil durum */}
      {(a.emergencyContactName || a.emergencyContactPhone) && (
        <Card title="Acil durumda">
          <Row label="Aranacak kişi" value={a.emergencyContactName} />
          <Row label="Telefon" value={a.emergencyContactPhone} href={tel(a.emergencyContactPhone)} mono />
        </Card>
      )}

      {/* Veli */}
      <Card title="Veli ve iletişim">
        <Row label="Veli" value={a.parentName || "—"} />
        <Row label="Telefon" value={a.parentPhone} href={tel(a.parentPhone)} mono />
        <Row label="E-posta" value={a.parentEmail} href={a.parentEmail && `mailto:${a.parentEmail}`} />
        <Row label="Adres" value={a.parentAddress} />
        <Row label="Anne" value={[a.motherName, a.motherProfession].filter(Boolean).join(" · ")} />
        <Row label="Baba" value={[a.fatherName, a.fatherProfession].filter(Boolean).join(" · ")} />
      </Card>

      {/* Eğitim ve spor */}
      {(a.studentSchoolAndClass || a.otherLicensedSports || a.swimmingSkill || a.seaFear) && (
        <Card title="Eğitim ve spor">
          <Row label="Okul / sınıf" value={a.studentSchoolAndClass} />
          <Row label="Diğer lisanslar" value={a.otherLicensedSports} />
          <Row label="Yüzme" value={a.swimmingSkill} />
          <Row label="Deniz korkusu" value={a.seaFear} />
          <Row label="Kayıt" value={tr(a.source === "summer_school" ? "Yaz okulundan" : "Doğrudan kayıt")} />
        </Card>
      )}

      {/* Lisans vizesi, sağlık raporu, sigorta bitişi */}
      {expiryOf(a, todayStr()).some((x) => x.date) && (
        <Card title="Belgeler">
          {expiryOf(a, todayStr()).filter((x) => x.date).map((x) => (
            <div key={x.key} className="flex min-h-[2.75rem] items-center justify-between gap-4 border-t border-line py-2 first:border-t-0">
              <span className="shrink-0 text-[0.8125rem] text-mut">{tr(x.label)}</span>
              <span className={`min-w-0 text-right text-[0.9375rem] font-semibold tabular-nums ${x.state === "expired" ? "font-semibold text-rec" : x.state === "soon" ? "font-medium text-amber-700" : ""}`}>
                {x.state === "ok" ? new Date(`${x.date}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }) : alertText(x, tr, locale()).replace(`${tr(x.label)} `, "")}
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* Yarış evrakında kullanılan bilgiler */}
      {(a.licenseNo || a.studentBirthPlace || a.parentTc || a.studentSchoolPlace || a.studentNo) && (
        <Card title="Yarış evrakı">
          <Row label="Lisans no" value={a.licenseNo} mono />
          <Row label="Okul (belgede)" value={[a.studentSchool, a.studentSchoolPlace].filter(Boolean).join(" · ")} />
          <Row label="Okul no · sınıf" value={[a.studentNo, a.studentClass].filter(Boolean).join(" · ")} />
          <Row label="Doğum yeri" value={a.studentBirthPlace} />
          <Row label="Sporcu telefonu" value={a.studentPhone} href={tel(a.studentPhone)} mono />
          <Row label="Veli T.C." value={a.parentTc} mono />
          <Row label="Yakınlık" value={a.parentRelation} />
        </Card>
      )}

      <DuesCard a={a} />
      <RaceHistory athleteId={a.id} />
      <Attendance a={a} />
      <History items={data.history} />
      </div>
      {/* Seyrek işler ⋯ penceresinde */}
      <Sheet open={more} onClose={() => setMore(false)} title={a.studentName}>
        <Manage a={a} names={{ classes: data.classes, coaches: data.coaches }} onChanged={() => (setMore(false), reload())} />
      </Sheet>
    </main>
  );
}

// Arşive al / arşivden çıkar / sil. Arşiv kulüp uygulamasındaki "Pasif" durumudur: listede gizlenir,
// yoklamaya ve aidat listesine girmez; yoklama geçmişi ve ödenmiş aidatlar kalır. Silme geri alınamaz, onay ister.
function Manage({ a, names, onChanged }) {
  const router = useRouter();
  const toast = useToast();
  const { members, birthdays, deleteRecord, myUid } = useData();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const active = isActive(a);
  const withAcc = members.filter((m) => m.athleteId === a.id && m.account !== false);

  const archive = async () => {
    setBusy(true);
    try {
      await setArchived(a, active, names);
      toast(tr(active ? "{x} arşive alındı" : "{x} arşivden çıkarıldı", { x: a.studentName }));
      onChanged();
    } catch (e) {
      toast(message(e));
    }
    setBusy(false);
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteAthlete(a.id);
      poolUnlink(a.id); // ortak havuzdaki bağ kalkar, kayıt kalır (lib/havuz.js)
      let kept = [];
      try {
        kept = await unlinkMembers(myUid, members, a.id);
        birthdays.filter((b) => b.athleteId === a.id).forEach((b) => deleteRecord("birthday", b.id));
      } catch {}
      toast(tr(kept.length ? "{x} silindi. Uygulama hesabı Kişiler'de duruyor." : "{x} silindi", { x: a.studentName }));
      router.replace("/athletes");
    } catch (e) {
      toast(e?.code === "permission-denied" ? "Kulüp hesabının sporcu silme izni yok." : message(e));
      setBusy(false);
    }
  };

  return (
    <section className="space-y-2 pb-2">
      <button type="button" disabled={busy} onClick={archive} data-press className="btn btn-secondary w-full">
        {tr(active ? "Arşive al" : "Arşivden çıkar")}
      </button>
      {ask ? (
        <div className="rounded-2xl bg-rec/10 p-3.5">
          <p className="text-[0.875rem] font-semibold text-rec">{tr("{x} silinsin mi?", { x: a.studentName })}</p>
          <p className="mt-1 text-[0.8125rem] leading-snug text-fg">
            {tr("Kulüp listesinden ve Kişiler’den silinir; yoklama geçmişi ve kartındaki bilgiler gider, geri alınamaz.")}
            {withAcc.length ? ` ${tr("Uygulama hesabı kalır, istersen Kişiler'den ayrıca silersin.")}` : ""} {tr("Ödenmiş aidat kayıtları kalır. Sadece listede görmek istemiyorsan arşive al.")}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAsk(false)} data-press className="btn btn-secondary">{tr("Vazgeç")}</button>
            <button type="button" disabled={busy} onClick={remove} data-press className="btn btn-danger">
              {tr(busy ? "Siliniyor…" : "Sil")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAsk(true)} data-press className="btn btn-danger w-full">
          {tr("Sporcuyu sil")}
        </button>
      )}
    </section>
  );
}

// Devam: attendance_YYYY = { "MM-DD": "present" | "absent" | "excused" }
function Attendance({ a }) {
  const years = Object.keys(a)
    .filter((k) => /^attendance_\d{4}$/.test(k))
    .map((k) => +k.slice(11))
    .sort((x, y) => y - x);
  const nowY = new Date().getFullYear();
  const [year, setYear] = useState(years.includes(nowY) ? nowY : years[0] || nowY);
  const [month, setMonth] = useState(null); // null = yıl özeti
  const att = a[`attendance_${year}`] || {};
  const count = (entries) => {
    const c = { present: 0, absent: 0, excused: 0 };
    entries.forEach(([, v]) => c[v] != null && c[v]++);
    return c;
  };
  const all = Object.entries(att);
  const months = MONTHS();
  const byMonth = months.map((_, i) => all.filter(([k]) => k.startsWith(String(i + 1).padStart(2, "0"))));
  const shown = month == null ? all : byMonth[month];
  const c = count(shown);
  const total = c.present + c.absent + c.excused;
  const pct = total ? Math.round((c.present / total) * 100) : 0;

  return (
    <Card title="Devam">
      {!years.length ? (
        <p className="py-2.5 text-[0.9375rem] text-mut">{tr("Devam kaydı yok")}</p>
      ) : (
        <>
          <div className="flex items-center gap-2 pt-2">
            <select value={year} onChange={(e) => { setYear(+e.target.value); setMonth(null); }} className="h-9 rounded-lg bg-bg px-3 text-[0.875rem] font-medium">
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select value={month ?? ""} onChange={(e) => setMonth(e.target.value === "" ? null : +e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg bg-bg px-3 text-[0.875rem] font-medium">
              <option value="">{tr("Tüm yıl")}</option>
              {months.map((m, i) => <option key={m} value={i} disabled={!byMonth[i].length}>{m}</option>)}
            </select>
            <span className={`ml-auto text-[1.125rem] font-semibold tabular-nums ${pct >= 70 ? "text-ok" : pct >= 40 ? "text-amber-600" : "text-mut"}`}>
              {total ? `%${pct}` : "—"}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 divide-x divide-line rounded-xl bg-bg py-2.5 text-center">
            {Object.entries(STATE).map(([k, s]) => (
              <div key={k}>
                <p className={`text-[1.25rem] font-semibold tabular-nums ${s.tone}`}>{c[k]}</p>
                <p className="text-[0.6875rem] text-mut">{s.label}</p>
              </div>
            ))}
          </div>

          {month == null ? (
            // Yıl: ay ay çubuk; aya dokununca o ayın günleri
            <div className="mt-3 space-y-1.5 pb-2.5">
              {byMonth.map((e, i) => {
                const m = count(e);
                const t = m.present + m.absent + m.excused;
                return (
                  <button key={months[i]} disabled={!t} onClick={() => setMonth(i)} data-press="row" className="flex w-full items-center gap-3 py-0.5 text-left disabled:opacity-40">
                    <span className="w-8 shrink-0 text-[0.75rem] text-mut">{months[i].slice(0, 3)}</span>
                    <span className="flex h-2 flex-1 overflow-hidden rounded-full bg-bg">
                      {t > 0 && Object.keys(STATE).map((k) => m[k] > 0 && <span key={k} className={STATE[k].bg} style={{ width: `${(m[k] / t) * 100}%` }} />)}
                    </span>
                    <span className="w-9 shrink-0 text-right text-[0.75rem] tabular-nums text-mut">{t ? `%${Math.round((m.present / t) * 100)}` : ""}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {[...shown].sort((x, y) => x[0].localeCompare(y[0])).map(([k, v]) => {
                const [m, d] = k.split("-");
                const day = new Date(year, +m - 1, +d).toLocaleDateString(locale(), { day: "numeric", month: "long", weekday: "short" });
                return (
                  <li key={k} className="flex items-center justify-between py-2 text-[0.875rem]">
                    <span>{day}</span>
                    <span className={`font-medium ${STATE[v]?.tone || "text-mut"}`}>{tr(STATE[v]?.label || v)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

function History({ items }) {
  if (!items?.length) return null;
  return (
    <Card title="Geçmiş">
      <ol className="relative space-y-3 py-2.5 pl-4 before:absolute before:inset-y-3.5 before:left-[0.1875rem] before:w-px before:bg-line">
        {items.map((h) => (
          <li key={h.id} className="relative">
            <span className="absolute -left-4 top-1.5 size-[0.4375rem] rounded-full bg-acc" />
            <p className="text-[0.75rem] text-mut">
              {fmtD(h.date, { day: "numeric", month: "short", year: "numeric" })} · {tr(LOG[h.type] || "Kayıt")}
            </p>
            <p className="text-[0.875rem] leading-snug">{h.note || [h.from, h.to].filter(Boolean).join(" → ")}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

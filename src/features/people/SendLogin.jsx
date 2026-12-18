"use client";

import { useState } from "react";
import { doc } from "firebase/firestore";
import { updateDoc } from "@/lib/firebase/write";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/ToastProvider";
import { useData } from "@/features/data/DataProvider";
import { authFetch } from "@/lib/authFetch";
import { db } from "@/lib/firebase/clientApp";
import { kindOf, shownLogin, waPhone } from "@/lib/kinds";
import { LoginResult } from "./LoginResult";
import { t as tr } from "@/lib/i18n";

const randomPw = () => Math.random().toString(36).slice(2, 6) + Math.floor(1000 + Math.random() * 9000);

// Giriş bilgilerini WhatsApp ile gönder. Şifreler okunamaz (güvenlik): her gönderimde yeni şifre oluşturulur,
// eski şifre geçersiz olur. Sporcunun telefonu yoksa bağlı velinin telefonuna gider.
export function SendLogin({ person, onClose }) {
  const { members, myUid } = useData();
  const toast = useToast();
  const parent = !person.phone && ["athlete", "student"].includes(kindOf(person)) ? members.find((m) => (m.children || []).includes(person.uid) && m.phone && m.status !== "left") : null;
  const [phone, setPhone] = useState(person.phone || parent?.phone || "");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const login = shownLogin(person.loginName || person.email);
  const to = waPhone(phone);

  async function make() {
    if (!to) return toast("Geçerli bir cep telefonu yaz");
    setBusy(true);
    const next = randomPw();
    try {
      const res = await authFetch("/api/staff", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ uid: person.uid, password: next }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || tr("Şifre oluşturulamadı"));
      if (!person.phone && !parent) updateDoc(doc(db, "orgs", myUid, "members", person.uid), { phone }).catch(() => {}); // yazılan numara kişiye kaydedilsin
      setPw(next);
    } catch (e) {
      toast(e.message);
    }
    setBusy(false);
  }

  return (
    <Sheet open onClose={onClose} title={tr("{n} · giriş bilgileri", { n: person.name })}>
      <div className="space-y-3.5 pb-2">
        {!pw && (
          <div className="rounded-2xl bg-bg p-3.5 text-[0.9375rem]">
            <p>
              {tr("Kullanıcı adı:")} <b className="font-semibold">{login || "—"}</b>
            </p>
          </div>
        )}
        {parent && !pw && <p className="text-[0.8125rem] text-mut">Sporcunun telefonu yok; velisi {parent.name} ({parent.phone}) numarasına gönderilecek.</p>}
        {!pw ? (
          <>
            <label className="block">
              <span className="text-[0.8125rem] font-medium text-mut">{tr("WhatsApp numarası")}</span>
              <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={tr("05xx xxx xx xx")} className="mt-1 h-11 w-full rounded-xl bg-card px-3 text-base outline-none ring-1 ring-line focus:ring-acc" />
            </label>
            <p className="text-[0.8125rem] leading-snug text-mut">{tr("Şifreler saklanmaz; gönderirken yeni bir şifre oluşturulur ve eskisi geçersiz olur.")}</p>
            <button type="button" onClick={make} disabled={busy || !to} className="h-12 w-full rounded-xl bg-deep text-[0.9375rem] font-semibold text-white disabled:opacity-40">
              {busy ? tr("Hazırlanıyor…") : tr("Yeni şifre oluştur")}
            </button>
          </>
        ) : (
          <LoginResult name={parent ? parent.name : person.name} forName={parent ? person.name : ""} login={login} password={pw} phone={phone} onDone={onClose} />
        )}
      </div>
    </Sheet>
  );
}

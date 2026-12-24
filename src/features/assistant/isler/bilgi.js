// Sporcu bilgi ekranı sesle (elle yapılanın aynısı, Bilgi ekranı yönetimi): "bilgi ekranına yaz: …" / "bilgi ekranına söyle: …" mesajı
// ekrana gönderir (ekranda görünür ve sesli okunur); "bilgi ekranını aç", "bilgi ekranını yönet". Yalnız ana hesap.
import { LIVE_MS, SHOW, bilgiCommand } from "@/lib/bilgi";
import { closeKanal, linkOf, linkUrl, loadTekneler, newLink, openKanal, saveBilgi, sendMsg } from "@/features/bilgi/bilgiStore";
import { getDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase/clientApp";
import { allCmd, cleanKur, keyOf, kurName, kurTypeName, samCmd } from "@/lib/parkurKur";
import { saveKur } from "@/features/parkur/kurStore";
import { serverNow } from "@/lib/serverClock";

const KUR_DONE = { yerlestir: "Şamandıralar yerlerine gidiyor.", durdur: "Şamandıraları durdurdum.", bota: "Şamandıralar bota dönüyor." };
async function kurCmd(ctx, kc, viaVoice) {
  const { profile, router, park, leave, showPage, done, reply, setPhase } = ctx;
  if (kc.op === "open") {
    park();
    router.push("/parkur");
    leave("Parkur kur sayfasını açtım.", viaVoice);
    showPage();
    return true;
  }
  setPhase?.("thinking");
  const org = profile?.orgId;
  const snap = await getDoc(doc(db, "orgs", org, "bilgi", "kur")).catch(() => null);
  if (!snap) return (reply("Parkuru okuyamadım, tekrar dene.", { fail: true, engine: "local" }, viaVoice), true);
  const k = cleanKur(snap.exists() ? snap.data() : {});
  const t = serverNow();
  let next = null;
  let text = "";
  if (kc.op === "set") {
    next = { ...k, ...kc.patch };
    const p = kc.patch;
    text = p.orsa ? `Şamandıra orsası ${p.orsa} m.` : p.line ? `Start hattı ${p.line} m.` : `Parkur: ${kurTypeName(p.type)}.`;
  } else if (kc.op === "wind") {
    next = { ...k, wind: { deg: kc.deg, kn: kc.kn ?? k.wind?.kn ?? null } };
    text = `Şamandıra rüzgârı ${kc.deg}°${next.wind.kn != null ? `, ${next.wind.kn} knot` : ""}.`;
  } else if (!k.bot) return (reply("Önce hakem botunun yerini belirle (Parkur kur).", { engine: "local" }, viaVoice), true);
  else if (kc.op === "all") {
    if (kc.cmd === "yerlestir" && !k.wind) return (reply("Önce rüzgârı söyle: “şamandıra rüzgârı 320 12 knot”.", { engine: "local" }, viaVoice), true);
    next = { ...k, sam: allCmd(k, kc.cmd, t) };
    text = KUR_DONE[kc.cmd];
  } else if (kc.op === "one") {
    const key = keyOf(k, kc.n);
    if (!key) return (reply("Bu parkurda o numara yok.", { engine: "local" }, viaVoice), true);
    next = { ...k, sam: samCmd(k, key, kc.cmd, t) };
    text = `${kurName(key)}: ${kc.cmd === "durdur" ? "durdu" : kc.cmd === "bota" ? "bota dönüyor" : "hedefine gidiyor"}.`;
  }
  const ok = await saveKur(org, cleanKur(next)).then(
    () => true,
    () => false,
  );
  if (!ok) return (reply("Kaydedemedim, tekrar dene.", { fail: true, engine: "local" }, viaVoice), true);
  done(text, { engine: "local" }, viaVoice);
  return true;
}

export async function bilgiCmd(ctx, s, viaVoice) {
  const { owner, profile, router, park, leave, showPage, done, reply, setPhase } = ctx;
  if (!owner) return undefined;
  const c = bilgiCommand(s);
  if (!c) return undefined;
  // Parkur kur (elle: /parkur sayfası): sayfayı aç, şamandıraları yerleştir / durdur / bota al, tek şamandıra, rüzgâr
  if (c.op === "kur") return kurCmd(ctx, c.kc, viaVoice);
  if (c.op === "open" || c.op === "admin") {
    park();
    router.push(c.op === "open" ? "/bilgi" : "/bilgi/yonet");
    leave(c.op === "open" ? "Bilgi ekranını açtım." : "Bilgi ekranı yönetimini açtım.", viaVoice);
    showPage();
    return true;
  }
  // "bilgi parkuru rüzgâr 220" / "… trapez" / "… hakem botu burada" (Yönet › Parkur; şamandıralar kendiliğinden yerleşir)
  if (c.op === "parkur" || c.op === "parkurHere") {
    setPhase?.("thinking");
    let patch = c.patch;
    if (c.op === "parkurHere") {
      const q = await new Promise((ok) => (navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) }), () => ok(null), { enableHighAccuracy: true, timeout: 15000 }) : ok(null)));
      if (!q) return (reply("Konumu alamadım, konum iznini kontrol et.", { fail: true, engine: "local" }, viaVoice), true);
      patch = { komite: q };
    }
    const ok = await saveBilgi(profile?.orgId, { parkur: patch }).then(
      () => true,
      () => false,
    );
    if (!ok) return (reply("Kaydedemedim, tekrar dene.", { fail: true, engine: "local" }, viaVoice), true);
    done(patch.komite ? "Hakem botunu buraya koydum." : patch.wind != null ? `Parkur rüzgârı ${patch.wind}°.` : patch.type ? "Parkur tipini değiştirdim." : patch.line ? `Start hattı ${patch.line} m.` : patch.reach ? `2 numara ${patch.reach} m.` : patch.gate ? `Alt kapı ${patch.gate} m.` : `1 numara ${patch.orsa} m.`, { engine: "local" }, viaVoice);
    return true;
  }
  // "bilgi kanalı aç: Antrenman" / "bilgi kanalını kapat" (Yönet › Kanal)
  if (c.op === "kanal" || c.op === "kanalKapat") {
    setPhase?.("thinking");
    const ok = await (c.op === "kanal" ? openKanal(profile?.orgId, c.name) : closeKanal(profile?.orgId)).then(
      () => true,
      () => false,
    );
    if (!ok) return (reply("Yapamadım, tekrar dene.", { fail: true, engine: "local" }, viaVoice), true);
    if (c.op === "kanalKapat") return (done("Bilgi kanalını kapattım.", { engine: "local" }, viaVoice), true);
    const url = linkUrl(await linkOf(profile?.orgId));
    await navigator.clipboard?.writeText(url).catch(() => {});
    done(`${c.name} kanalını açtım, linki kopyaladım: ${url}`, { engine: "local" }, viaVoice);
    return true;
  }
  // "bilgi ekranı linkini ver": herkese açık link (yoksa açılır) panoya kopyalanır ve söylenir (Yönet › Herkese açık link)
  if (c.op === "link") {
    setPhase?.("thinking");
    const org = profile?.orgId;
    const key = await linkOf(org).then((k) => k || newLink(org)).catch(() => "");
    if (!key) return (reply("Link açamadım, tekrar dene.", { fail: true, engine: "local" }, viaVoice), true);
    const url = linkUrl(key);
    await navigator.clipboard?.writeText(url).catch(() => {});
    done(`Bilgi ekranı linkini kopyaladım: ${url}`, { engine: "local" }, viaVoice);
    return true;
  }
  // "bilgi ekranında rüzgârı göster / saati gizle": start sonrası ekranda aç kapa (Yönet › Start sonrası ekranda)
  if (c.op === "show") {
    setPhase?.("thinking");
    const name = SHOW.find(([k]) => k === c.key)?.[1] || c.key;
    const ok = await saveBilgi(profile?.orgId, { show: { [c.key]: c.on } }).then(() => true, () => false);
    if (ok) done(`Bilgi ekranında ${name} ${c.on ? "açık" : "kapalı"}.`, { engine: "local" }, viaVoice);
    else reply("Kaydedemedim, tekrar dene.", { fail: true, engine: "local" }, viaVoice);
    return true;
  }
  if (!c.text) {
    reply("Ne yazayım?", { engine: "local" }, viaVoice);
    return true;
  }
  setPhase?.("thinking");
  const org = profile?.orgId;
  // "bilgi ekranında Mustafa'ya yaz: …": açık kanaldaki kişiler arasında adı ya da yelken no ile bulunur
  let to = null;
  if (c.to) {
    const k = (await getDoc(doc(db, "orgs", org, "bilgi", "ekran")).catch(() => null))?.data()?.kanal;
    const now = Date.now();
    const live = k?.open ? (await loadTekneler(org).catch(() => [])).filter((b) => b.ch === k.id && now - (b.t || 0) < LIVE_MS) : [];
    const low = (x) => String(x || "").toLocaleLowerCase("tr").trim();
    const hit = live.find((b) => low(b.name) === low(c.to) || low(b.sail) === low(c.to)) || live.find((b) => low(b.name).startsWith(low(c.to)));
    if (!hit) return (reply(`${c.to} kanalda görünmüyor.`, { engine: "local" }, viaVoice), true);
    to = { dev: hit.id, name: [hit.sail, hit.name].filter(Boolean).join(" ") };
  }
  const r = await sendMsg(org, c.text, undefined, to).catch(() => ({ ok: false }));
  if (r.ok) done(`${to ? `${to.name} için` : "Bilgi ekranına"} gönderdim: ${c.text}`, { engine: "local" }, viaVoice);
  else reply("Gönderemedim, tekrar dene.", { fail: true, engine: "local" }, viaVoice);
  return true;
}

// Ortak sporcu havuzu istemci çağrıları (/api/havuz; lib/havuz.js)
async function call(body) {
  const { authFetch } = await import("@/lib/authFetch");
  const res = await authFetch("/api/havuz", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Olmadı, tekrar dene.");
  return j;
}
// Yarışın listesi havuza (yalnız Velora ana hesabı; sessiz)
export const poolAdd = (rows, raceId = "") => (rows?.length ? call({ op: "ekle", rows, raceId }).catch(() => null) : Promise.resolve(null));
export const poolList = () => call({ op: "liste" });
export const poolUnlink = (athleteId) => call({ op: "birak", athleteId }).catch(() => null);

// Yarışın kayıt listesi bu cihazda bir kez havuza (eski yarışlar da girsin)
export function poolOnce(raceId, rows) {
  const k = `sa-havuz-${raceId}-${rows.length}`;
  try {
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, "1");
  } catch {}
  poolAdd(rows, raceId);
}

// Firebase über fetch, ohne Bibliothek. Fehler haben eine Art: netz, voll, weg, konflikt, konto
import { FIREBASE } from "./konfig.js";

export const fehler = (art) => Object.assign(new Error(art), { art });
let ausweis = null;   // {uid, token, bis}

async function anfrage(url, optionen = {}) {
  let r, text;
  try { r = await fetch(url, { signal: AbortSignal.timeout(15000), ...optionen }); text = await r.text(); } catch { throw fehler("netz"); }
  let json = {};
  try { json = JSON.parse(text) || {}; } catch { if (r.ok) throw fehler("netz"); }
  return { status: r.status, json };
}

// konto = {uid, erneuern} oder null; gibt das (neue) Konto zurück
export async function melde(konto) {
  if (konto && ausweis?.uid === konto.uid && ausweis.bis > Date.now() + 60000) return konto;
  let neu;
  if (!konto) {
    const r = await anfrage(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"returnSecureToken":true}' });
    if (r.status !== 200) throw fehler("netz");
    neu = { uid: r.json.localId, token: r.json.idToken, erneuern: r.json.refreshToken, s: r.json.expiresIn };
  } else {
    const r = await anfrage(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE.apiKey}`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: konto.erneuern }) });
    if (r.status === 400 && /USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN|TOKEN_EXPIRED/.test(r.json.error?.message)) throw fehler("konto");
    if (r.status !== 200) throw fehler("netz");
    neu = { uid: r.json.user_id, token: r.json.id_token, erneuern: r.json.refresh_token, s: r.json.expires_in };
  }
  ausweis = { uid: neu.uid, token: neu.token, bis: Date.now() + (Number(neu.s) || 0) * 1000 };
  return { uid: neu.uid, erneuern: neu.erneuern };
}

async function raum(methode, id, abfrage = "", felder) {
  const r = await anfrage(`https://firestore.googleapis.com/v1/projects/${FIREBASE.projekt}/databases/(default)/documents/raeume/${id}${abfrage}`, {
    method: methode, headers: { Authorization: `Bearer ${ausweis.token}`, ...(felder && { "Content-Type": "application/json" }) }, body: felder && JSON.stringify({ fields: felder })
  });
  if (r.status === 200) return r.json;
  if (r.status === 401) { ausweis = null; throw fehler("netz"); }
  if (r.status === 404) throw fehler("weg");
  if (r.status === 403) throw fehler("voll");
  if (r.status === 409 || (r.status === 400 && r.json.error?.status === "FAILED_PRECONDITION")) throw fehler("konflikt");
  throw fehler("netz");
}

const text = (s) => ({ stringValue: s });
const leute = (uids) => ({ arrayValue: { values: uids.map(text) } });
const lese = (d) => ({ zeit: d.updateTime, mitglieder: (d.fields.mitglieder.arrayValue.values || []).map((v) => v.stringValue), iv: d.fields.iv.stringValue, daten: d.fields.daten.stringValue });
const ab = (zeit) => `&currentDocument.updateTime=${encodeURIComponent(zeit)}`;

export const hole = async (id) => lese(await raum("GET", id));
export const lege = async (id, uid, p) => lese(await raum("PATCH", id, "?currentDocument.exists=false", { mitglieder: leute([uid]), iv: text(p.iv), daten: text(p.daten) }));
export const schreibe = async (id, zeit, p) => lese(await raum("PATCH", id, `?updateMask.fieldPaths=iv&updateMask.fieldPaths=daten${ab(zeit)}`, { iv: text(p.iv), daten: text(p.daten) }));
export const setzeLeute = async (id, zeit, uids) => lese(await raum("PATCH", id, `?updateMask.fieldPaths=mitglieder${ab(zeit)}`, { mitglieder: leute(uids) }));

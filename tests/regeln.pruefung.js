// Prüft firestore.rules am echten Firebase mit drei anonymen Konten. Aufruf: npm run pruefe:regeln
import crypto from "node:crypto";
import { FIREBASE } from "../src/konfig.js";
if (!FIREBASE.apiKey) throw new Error("src/konfig.js ist noch leer");
const konto = async () => { const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"returnSecureToken":true}' }), j = await r.json(); if (!r.ok) throw new Error("Anmeldung: " + j.error?.message); return { uid: j.localId, token: j.idToken, erneuern: j.refreshToken }; };
const ruf = async (m, id, k, f, q = "") => (await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE.projekt}/databases/(default)/documents/${id}${q}`, { method: m, headers: { "Content-Type": "application/json", ...(k && { Authorization: "Bearer " + k.token }) }, body: f && JSON.stringify({ fields: f }) })).status;
const t = (s) => ({ stringValue: s }), raum = (d, ...k) => ({ mitglieder: { arrayValue: { values: k.map((x) => t(x.uid)) } }, iv: t("iv"), daten: t(d) });
const [a, b, c] = [await konto(), await konto(), await konto()], id = "raeume/" + crypto.randomBytes(16).toString("hex");
let fehler = 0;
const soll = async (n, s, ...x) => { const i = await ruf(...x); if (i !== s) fehler++; console.log(`${i === s ? "✓" : "✗"} ${n}${i === s ? "" : `: ${i} statt ${s}`}`); };
const nur = "?updateMask.fieldPaths=mitglieder";
try {
  const e = await fetch(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE.apiKey}`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: a.erneuern }) });
  if (!e.ok) fehler++; console.log(`${e.ok ? "✓" : "✗"} Anmeldung erneuern`);
  await soll("fehlende Liste", 404, "GET", id, a);
  await soll("für andere anlegen", 403, "PATCH", id, a, raum("x", b));
  await soll("ohne Anmeldung anlegen", 403, "PATCH", id, null, raum("x", a));
  await soll("falsche Kennung", 403, "PATCH", "raeume/kurz", a, raum("x", a));
  await soll("anlegen", 200, "PATCH", id, a, raum("x", a));
  await soll("auflisten", 403, "GET", "raeume", a);
  await soll("fremd überschreiben", 403, "PATCH", id, b, raum("böse", a));
  await soll("beitreten und dabei Daten ändern", 403, "PATCH", id, b, raum("böse", a, b));
  await soll("beitreten", 200, "PATCH", id, b, raum("", a, b), nur);
  await soll("Dritte lesen", 403, "GET", id, c);
  await soll("Dritte beitreten", 403, "PATCH", id, c, raum("", a, b, c), nur);
  await soll("Dritte ersetzen", 403, "PATCH", id, c, raum("", a, c), nur);
  await soll("zweite Person schreibt", 200, "PATCH", id, b, raum("neu", a, b));
  await soll("Mitglied tauscht Fremde ein", 403, "PATCH", id, a, raum("", a, c), nur);
  await soll("zusätzliches Feld", 403, "PATCH", id, a, { ...raum("x", a, b), mehr: t("x") });
  await soll("zu groß", 403, "PATCH", id, a, raum("x".repeat(900001), a, b));
  await soll("Platz freigeben", 200, "PATCH", id, a, raum("", a), nur);
  await soll("löschen", 200, "DELETE", id, a);
} finally {
  await ruf("PATCH", id, a, raum("", a), nur + "&currentDocument.exists=true"); await ruf("DELETE", id, a);
  for (const k of [a, b, c]) await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${FIREBASE.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: k.token }) });
}
console.log(fehler ? `${fehler} Fehler` : "Alle Regeln in Ordnung."); process.exitCode = fehler ? 1 : 0;

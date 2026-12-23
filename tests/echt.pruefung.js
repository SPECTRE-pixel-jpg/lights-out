// Verbindet zwei "Handys" über das echte Firebase und räumt danach auf. Aufruf: node tests/echt.pruefung.js
import assert from "node:assert/strict";
import { wert } from "../src/daten.js";
let nr = 0;
async function handy() {
  const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  globalThis.localStorage = s; const a = await import("../src/abgleich.js?e=" + ++nr);
  return { a, mit: (f) => { globalThis.localStorage = s; return f(a); } };
}
const x = await handy(), y = await handy();
await x.mit((a) => a.neueListe("Test A")); await y.mit((a) => a.trittBei(x.a.L.raum.code, "Test B")); await x.mit((a) => a.gleicheAb());
assert.equal(wert(x.a.L.z, "name/" + y.a.ich()), "Test B");
await x.mit((a) => { a.aendere((s) => s("probe", "ä😀")); return a.gleicheAb(); }); await y.mit((a) => a.gleicheAb());
assert.equal(wert(y.a.L.z, "probe"), "ä😀"); assert.equal(x.a.lage, "ok");
await x.mit((a) => a.gibPlatzFrei()); await y.mit((a) => a.gleicheAb()); assert.equal(y.a.lage === "voll" || y.a.lage === "ok", true); assert.equal(y.a.lage, "voll");
console.log("✓ Echtes Firebase: verbinden, abgleichen, Platz freigeben");
// aufräumen
const { FIREBASE } = await import("../src/konfig.js");
for (const h of [x, y]) {
  const r = await (await fetch(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE.apiKey}`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: h.a.L.konto.erneuern }) })).json();
  if (h === x) console.log("Liste gelöscht:", (await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE.projekt}/databases/(default)/documents/raeume/${x.a.L.raum.id}`, { method: "DELETE", headers: { Authorization: "Bearer " + r.id_token } })).status);
  await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${FIREBASE.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: r.id_token }) });
}

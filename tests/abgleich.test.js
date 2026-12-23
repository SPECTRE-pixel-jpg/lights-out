import test from "node:test";
import assert from "node:assert/strict";
import { neuesFirebase } from "./nachbau.js";
import { wert, setze } from "../src/daten.js";

// Zwei Handys = zwei Kopien des Moduls mit eigenem Speicher (Node lädt je Abfrage eine eigene Kopie; wolke.js wird geteilt)
let nr = 0;
async function handy() {
  const m = new Map(), speicher = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  globalThis.localStorage = speicher;
  const a = await import("../src/abgleich.js?h=" + ++nr);
  return { a, m, mit: async (f) => { globalThis.localStorage = speicher; return f(a); } };
}
function netz(fb) {
  globalThis.fetch = async (url, o = {}) => { await new Promise((r) => setTimeout(r, 1)); const r = fb.beantworte(o.method || "GET", String(url), o.headers || {}, o.body && String(o.body)); if (!r) throw new TypeError("netz"); return { ok: r.status === 200, status: r.status, text: async () => JSON.stringify(r.json) }; };
  return fb;
}
async function paar() {
  const fb = netz(neuesFirebase()), x = await handy(), y = await handy();
  await x.mit((a) => a.neueListe("A")); const code = x.a.L.raum.code;
  await y.mit((a) => a.trittBei(code, "B")); await x.mit((a) => a.gleicheAb());
  return { fb, x, y, code };
}
test("verbinden, Namen auf beiden Handys, nichts lesbar in der Wolke", async () => {
  const { fb, x, y, code } = await paar();
  assert.equal(x.a.andere(), y.a.ich());
  assert.equal(wert(x.a.L.z, "name/" + y.a.ich()), "B"); assert.equal(wert(y.a.L.z, "name/" + x.a.ich()), "A");
  assert.ok(!JSON.stringify([...fb.raeume]).includes(code));
});
test("dritte Person kommt nicht hinein", async () => {
  const { code } = await paar(), c = await handy();
  await assert.rejects(c.mit((a) => a.trittBei(code, "C")), { art: "voll" });
  await assert.rejects(c.mit((a) => a.trittBei("ZZZZZZZZZZZZ", "C")), { art: "weg" });
});
test("beide ändern gleichzeitig, nichts geht verloren", async () => {
  const { x, y } = await paar();
  for (let i = 0; i < 5; i++) { setze(x.a.L.z, "x" + i, i); setze(y.a.L.z, "y" + i, i); await Promise.all([x.mit((a) => a.gleicheAb()), y.mit((a) => a.gleicheAb())]); }
  await x.mit((a) => a.gleicheAb()); await y.mit((a) => a.gleicheAb());
  for (const h of [x, y]) for (let i = 0; i < 5; i++) { assert.equal(wert(h.a.L.z, "x" + i), i); assert.equal(wert(h.a.L.z, "y" + i), i); }
});
test("ohne Netz ändern, später nachreichen", async () => {
  const { fb, x, y } = await paar();
  fb.aus = true; setze(x.a.L.z, "k", 1); await x.mit((a) => a.gleicheAb()); assert.equal(x.a.lage, "netz");
  fb.aus = false; await x.mit((a) => a.gleicheAb()); await y.mit((a) => a.gleicheAb());
  assert.equal(x.a.lage, "ok"); assert.equal(wert(y.a.L.z, "k"), 1);
});
test("unlesbare Daten werden nie überschrieben", async () => {
  const { fb, x } = await paar(); const d = [...fb.raeume.values()][0]; d.fields.daten.stringValue = "AAAA"; const n = fb.schreiben;
  setze(x.a.L.z, "k", 1); await x.mit((a) => a.gleicheAb());
  assert.equal(x.a.lage, "unlesbar"); assert.equal(fb.schreiben, n);
});
test("ohne Änderung wird nicht geschrieben", async () => { const { fb, x } = await paar(); const n = fb.schreiben; await x.mit((a) => a.gleicheAb()); assert.equal(fb.schreiben, n); });
test("neues Handy: Platz freigeben, mit demselben Code zurück", async () => {
  const { x, y, code } = await paar(); await x.mit((a) => a.gibPlatzFrei());
  const neu = await handy(); await neu.mit((a) => a.trittBei(code, "B"));
  await y.mit((a) => a.gleicheAb()); assert.equal(y.a.lage, "voll");
  assert.equal(neu.a.L.mitglieder.length, 2);
});

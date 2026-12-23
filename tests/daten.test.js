import test from "node:test";
import assert from "node:assert/strict";
import * as d from "../src/daten.js";
import * as k from "../src/krypto.js";

const film = (min) => ({ art: "film", titel: "F", min });
test("die neuere Angabe gewinnt, Reihenfolge egal", () => {
  const a = { x: ["alt", 1], nurA: [1, 5] }, b = { x: ["neu", 2], nurB: [2, 5] };
  assert.deepEqual(d.fuehreZusammen(a, b), { x: ["neu", 2], nurA: [1, 5], nurB: [2, 5] });
  assert.equal(d.alsText(d.fuehreZusammen(a, b)), d.alsText(d.fuehreZusammen(b, a)));
});
test("gleiche Zeit: beide Handys kommen zum selben Ergebnis", () => {
  assert.deepEqual(d.fuehreZusammen({ x: ["a", 1] }, { x: ["b", 1] }), d.fuehreZusammen({ x: ["b", 1] }, { x: ["a", 1] }));
});
test("falsch gehende Uhr: eine spätere Änderung gewinnt trotzdem", () => {
  const z = { x: ["zukunft", 9e14] }; d.setze(z, "x", "jetzt");
  assert.equal(d.fuehreZusammen({ x: ["zukunft", 9e14] }, z).x[0], "jetzt");
});
test("kaputte Einträge fallen heraus", () => assert.deepEqual(d.fuehreZusammen({ x: "quatsch", y: [1, 1] }, { x: null }), { y: [1, 1] }));
test("entfernt bleibt entfernt, Filter und unbekannte Laufzeit", () => {
  const z = {};
  for (const [id, info] of [["movie-1", film(80)], ["movie-2", film(150)], ["movie-3", film(null)], ["tv-1", { art: "serie", titel: "S", min: 45, staffeln: [{ nr: 1, n: 3 }, { nr: 2, n: 2 }] }]]) { d.setze(z, `t/${id}/info`, info); d.setze(z, `t/${id}/drin`, { an: true, von: "u", seit: 1 }); }
  assert.equal(d.filtere(d.offene(z), {}).length, 4);
  assert.deepEqual(d.filtere(d.offene(z), { max: 90 }).map((t) => t.id).sort(), ["movie-1", "tv-1"]);
  assert.deepEqual(d.filtere(d.offene(z), { art: "film", max: 90 }).map((t) => t.id), ["movie-1"]);
  d.setze(z, "t/movie-1/drin", { an: false }); d.setze(z, "t/movie-2/gesehen", "2026-12-23");
  assert.equal(d.offene(z).length, 2); assert.equal(d.geschaute(z)[0].id, "movie-2");
});
test("Folgen über Staffeln hinweg", () => {
  const t = { art: "serie", staffeln: [{ nr: 1, n: 3 }, { nr: 2, n: 2 }], stand: 3 };
  assert.deepEqual(d.naechsteFolge(t), { s: 2, f: 1 }); assert.equal(d.davor(t, 2), 3); assert.equal(d.anteil(t), 0.6);
  assert.equal(d.naechsteFolge({ ...t, stand: 5 }), null);
});
test("Wischrunde: Treffer nur bei zwei Ja, alte Runden verschwinden", () => {
  const z = { runde: [{ id: "neu", ids: ["a", "b", "c"] }, 2], "r/neu/i": ["110", 1], "r/neu/n": ["01", 1], "r/alt/i": ["1", 1] };
  assert.ok(!("r/alt/i" in d.fuehreZusammen(z, {})));
  const r = d.rundeVon(z, "i", "n");
  assert.deepEqual([r.treffer, r.ichFertig, r.alleFertig], [["b"], true, false]);
});
test("Code: lesen aus Nachricht, Tippfehler ablehnen", () => {
  const c = k.neuerCode(); assert.match(c, /^[2-9A-HJ-NP-Z]{12}$/);
  assert.equal(k.leseCode(`Unser Code: ${k.schreibeCode(c).toLowerCase()} bis gleich`), c);
  assert.equal(k.leseCode(c), c); assert.equal(k.leseCode("ABCD-EFGH"), null);
});
test("Verschlüsselung: nur mit dem richtigen Code lesbar", async () => {
  const a = await k.ausCode("ABCDEFGHJKLM"), b = await k.ausCode("ABCDEFGHJKLN"), p = await k.verschluessele(a.schluessel, { t: "Ä😀" });
  assert.match(a.id, /^[0-9a-f]{32}$/); assert.notEqual(a.id, b.id);
  assert.deepEqual(await k.entschluessele(a.schluessel, p), { t: "Ä😀" });
  await assert.rejects(k.entschluessele(b.schluessel, p));
});

test("Bewertungen: gültig, nach Handywechsel noch da, Statistik", () => {
  const z = {}, s = (k, w, t) => d.setze(z, k, w, t);
  s("name/a", "Anna"); s("name/b", "Ben"); s("name/alt", "ben ");
  const film = (id, tag, art = "film") => { s(`t/${id}/info`, { art, titel: id }); s(`t/${id}/drin`, { an: true, seit: 1 }); s(`t/${id}/gesehen`, tag); };
  film("movie-1", "2026-12-05"); film("movie-2", "2026-12-20"); film("movie-3", "2026-10-31"); film("movie-4", "2025-12-31"); film("tv-1", "2026-12-01", "serie");
  s("t/movie-1/note/a", 8); s("t/movie-1/note/alt", 5, 10); s("t/movie-2/note/a", 10); s("t/movie-3/note/a", 99); s("t/tv-1/note/b", 10);
  assert.equal(d.noteVon(z, "movie-1", "b", "a"), 5); assert.equal(d.noteVon(z, "movie-3", "a", "b"), null); assert.equal(d.noteVon(z, "movie-1", undefined, "a"), null);
  const x = d.statistik(z, "a", "b", "2026-12-23");
  assert.deepEqual([x.filme, x.serien, x.note, x.ich, x.andere], [4, 1, 8.25, 9, 5]);
  assert.deepEqual(x.monate.map((m) => [m.monat, m.n]), [["2026-07", 0], ["2026-08", 0], ["2026-09", 0], ["2026-10", 1], ["2026-11", 0], ["2026-12", 2]]);
  assert.deepEqual(x.beste.map((t) => t.note), [10, 10, 6.5]);
  s("t/movie-1/note/b", null, Date.now() + 5); assert.equal(d.noteVon(z, "movie-1", "b", "a"), null);
  assert.equal(d.statistik({}, "a", undefined, "2026-01-02").note, null); assert.equal(d.statistik({}, "a", undefined, "2026-01-02").monate[0].monat, "2025-08");
});

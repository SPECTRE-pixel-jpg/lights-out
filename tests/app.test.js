// Bedient die gebaute App mit zwei Handys, nachgebautem Firebase und nachgebautem Filmdienst
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import { chromium } from "playwright";
import { neuesFirebase } from "./nachbau.js";
import { FILME, tmdb, frei } from "./filme.js";

const BILDER = process.env.BILDER, TYP = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", webmanifest: "application/json" };
let browser, server, basis;
before(async () => {
  server = http.createServer((q, a) => { const p = "docs" + (q.url.split("?")[0] === "/" ? "/index.html" : q.url.split("?")[0]); if (!fs.existsSync(p)) { a.writeHead(404); return a.end(); } a.writeHead(200, { "Content-Type": TYP[p.split(".").pop()] }); a.end(p.endsWith("konfig.js") ? 'export const FIREBASE={projekt:"test",apiKey:"test"};export const VERSION="Test";' : fs.readFileSync(p)); }).listen(0);
  basis = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
});
after(async () => { await browser.close(); server.close(); });

async function handy(fb, o = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, locale: "de-DE", serviceWorkers: "block", ...o });
  await c.route(/googleapis\.com/, async (r) => { const q = r.request(), a = fb.beantworte(q.method(), q.url(), q.headers(), q.postData()); return a ? r.fulfill({ status: a.status, headers: { "access-control-allow-origin": "*" }, json: a.json }) : r.abort(); });
  await c.route(/api\.themoviedb\.org/, (r) => { if (fb.aus) return r.abort(); const [s, j] = tmdb(new URL(r.request().url())); return r.fulfill({ status: s, headers: { "access-control-allow-origin": "*" }, json: j }); });
  await c.route(/wikidata\.org|wikipedia\.org|api\.tvmaze/, (r) => { if (fb.aus) return r.abort(); const [s, j] = frei(new URL(r.request().url()), fb); return r.fulfill({ status: s, headers: { "access-control-allow-origin": "*" }, json: j }); });
  await c.route(/upload\.wikimedia|static\.tvmaze/, (r) => r.fulfill({ contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#a33"/></svg>' }));
  await c.route(/image\.tmdb\.org/, async (r) => {
    const u = r.request().url(), m = u.match(/\/(\d+)\.jpg/), kopf = { "access-control-allow-origin": "*" };
    if (m && BILDER) return r.fulfill({ path: `${BILDER}/${m[1]}.jpg`, headers: kopf });
    return r.fulfill({ contentType: "image/svg+xml", headers: kopf, body: `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#${u.match(/logo-(\w+)/)?.[1] || "a33"}"/></svg>` });
  });
  c.setDefaultTimeout(8000); const p = await c.newPage(); p.fehler = [];
  p.on("pageerror", (e) => p.fehler.push(e.message)); p.on("console", (m) => m.type() === "error" && !/Failed to load/.test(m.text()) && p.fehler.push(m.text()));
  await p.goto(basis); return p;
}
const tu = (p, t, extra = "") => p.locator(`[data-tu="${t}"]${extra}`).first().click();
const zurueck = async (p) => { await p.goBack(); };
const abgleich = (p) => p.evaluate(async () => { const a = await import("./abgleich.js"); await a.gleicheAb(); await a.gleicheAb(); });
const bild = async (p, n) => { if (BILDER) { await p.waitForTimeout(1300); await p.screenshot({ path: `${BILDER}/schirm-${n}.png` }); } };

async function paar() {
  const fb = neuesFirebase(), a = await handy(fb), b = await handy(fb);
  await bild(a, "00-start");
  await a.fill("#name", "Anna"); await tu(a, "ein-weiter"); await tu(a, "ein-neu"); await a.waitForSelector(".code");
  const code = await a.locator(".code").textContent(); await bild(a, "01-code"); await tu(a, "ein-los");
  await b.fill("#name", "Ben"); await tu(b, "ein-weiter"); await tu(b, "ein-code"); await b.fill("#code", code); await tu(b, "ein-bei"); await b.waitForSelector(".karten");
  await abgleich(a);
  return { fb, a, b };
}
async function fuelle(a, n = 9) {
  await a.locator(".wir").click(); await a.fill("#tmdb", "guter-schluessel"); await a.locator("#tmdb").blur(); await a.waitForSelector("#dienste .dienst"); await a.locator("#dienste .dienst").first().click(); await bild(a, "02-wir"); await tu(a, "zu");
  await tu(a, "tab", '[data-s="liste"]'); await bild(a, "03-leer"); await a.locator(".neu").click(); await a.waitForSelector(".fund");
  for (let i = n - 1; i >= 0; i--) await a.locator(".fund").nth(i).click();
  await bild(a, "04-suche"); await tu(a, "zu"); await a.waitForFunction((k) => document.querySelectorAll(".poster button").length === k, n); await abgleich(a);
}

test("einrichten, Titel eintragen, beim anderen sehen, entfernen und zurückholen", async () => {
  const { a, b } = await paar(); await fuelle(a, 4); await bild(a, "05-liste"); await abgleich(b);
  await tu(b, "tab", '[data-s="liste"]'); assert.equal(await b.locator(".poster button").count(), 4);
  await b.locator(".poster button").first().click(); await b.waitForSelector(".rumpf"); assert.match(await b.locator(".eck").textContent(), /von Anna/);
  await tu(b, "entfernen"); await b.waitForFunction(() => document.querySelectorAll(".poster button").length === 3);
  await b.locator("#meldung button").click(); await b.waitForFunction(() => document.querySelectorAll(".poster button").length === 4);
  assert.deepEqual([...a.fehler, ...b.fehler], []);
});
test("Film: Stelle merken, gesehen mit Datum, zurück auf die Liste", async () => {
  const { a, b } = await paar(); await fuelle(a, 3);
  await a.locator(".poster button", { has: a.locator('img[alt="Metropolis"]') }).click(); await a.waitForSelector("#stelle"); await a.waitForSelector(".leute"); await a.locator("#stelle").fill("67");
  assert.equal(await a.locator("output").textContent(), "1:07"); await bild(a, "06-film"); await zurueck(a); await a.waitForSelector(".weiter"); assert.match(await a.locator(".weiter").textContent(), /1:07 von 2:33/); await bild(a, "07-weiter");
  await a.locator(".weiter").click(); await a.waitForSelector("#stelle"); await tu(a, "gesehen"); assert.equal(await a.locator("#gesehenam").count(), 1);
  await abgleich(a); await abgleich(b); await tu(b, "tab", '[data-s="gesehen"]'); assert.equal(await b.locator(".tag").count(), 1);
  await zurueck(a); await tu(a, "tab", '[data-s="gesehen"]'); await bild(a, "08-gesehen"); await a.locator(".tag").click(); await a.waitForSelector("#gesehenam"); await tu(a, "zurueckliste"); assert.equal(await a.locator("#stelle").count(), 1);
  assert.deepEqual(a.fehler, []);
});
test("Serie: Folgen abhaken über Staffeln", async () => {
  const { a } = await paar(); await fuelle(a, 3);
  await a.locator(".poster button", { has: a.locator('img[alt="Flash Gordon"]') }).click(); await a.waitForSelector(".folgen"); await a.getByText("Tunnel of Terror").waitFor();
  await a.locator(".folgen button").nth(3).click(); assert.equal(await a.locator(".folgen .da").count(), 4); await bild(a, "09-serie");
  await a.locator(".gross", { hasText: "S1 F5 gesehen" }).click(); assert.equal(await a.locator(".folgen .da").count(), 5);
  await a.locator(".folgen button").nth(2).click(); assert.equal(await a.locator(".folgen .da").count(), 2);
  await tu(a, "staffel", '[data-nr="2"]'); await a.locator(".folgen button").nth(3).click(); await a.getByText("Ganz gesehen").waitFor();
  assert.deepEqual(a.fehler, []);
});
test("Wischrunde zu zweit mit Treffern, live auf beiden Handys", async () => {
  const { a, b } = await paar(); await fuelle(a, 5); await tu(a, "tab", '[data-s="heute"]'); await bild(a, "10-heute"); await abgleich(b);
  await tu(a, "wischen"); await bild(a, "11-runde"); await tu(a, "runde"); await a.waitForSelector(".karte"); await abgleich(a); await abgleich(b);
  await tu(b, "wischen"); await b.waitForSelector(".karte");
  assert.equal(await a.locator(".unter .t").textContent(), await b.locator(".unter .t").textContent());
  await bild(a, "12-wischen");
  const wisch = async (p, ja) => { const v = await p.locator(".balken i").first().getAttribute("style"); const k = await p.locator(".karte").first().boundingBox(); await p.mouse.move(k.x + 150, k.y + 200); await p.mouse.down(); await p.mouse.move(k.x + 150 + (ja ? 160 : -160), k.y + 210, { steps: 6 }); await p.mouse.up(); await p.waitForFunction((x) => document.querySelector(".treffer,.warten") || document.querySelector(".balken i").getAttribute("style") !== x, v); };
  for (const ja of [1, 1, 0, 1, 1]) await wisch(a, ja);
  await a.getByText("Warten auf Ben").waitFor(); await bild(a, "13-warten");
  for (const ja of [1, 0, 1, 1, 1]) { await b.locator(`[data-tu="urteil"][data-w="${ja}"]`).click(); await b.waitForTimeout(330); }
  await b.getByText("3 Treffer").waitFor({ timeout: 8000 }); await a.getByText("3 Treffer").waitFor({ timeout: 8000 }); await bild(a, "14-treffer");
  assert.deepEqual([...a.fehler, ...b.fehler], []);
});
test("beide starten gleichzeitig: am Ende dieselbe Runde", async () => {
  const { a, b } = await paar(); await fuelle(a, 5); await tu(a, "tab", '[data-s="heute"]'); await abgleich(b);
  await tu(a, "wischen"); await tu(b, "wischen"); await Promise.all([tu(a, "runde"), tu(b, "runde")]);
  await a.waitForTimeout(5500); assert.equal(await a.locator(".unter .t").textContent(), await b.locator(".unter .t").textContent());
});
test("Zufall mit Filter, leeres Ergebnis", async () => {
  const { a } = await paar(); await fuelle(a, 9); await tu(a, "tab", '[data-s="heute"]'); await tu(a, "zufall"); await a.waitForFunction(() => !document.querySelector('[data-tu="nimm"]').disabled, null, { timeout: 8000 }); await bild(a, "15-zufall");
  await tu(a, "filter", '[data-w="serie"]'); await a.waitForFunction(() => !document.querySelector('[data-tu="nimm"]').disabled); assert.equal(await a.locator(".unter .t").textContent(), "Flash Gordon");
  await tu(a, "nimm"); await a.waitForSelector(".folgen"); await zurueck(a); await a.waitForSelector(".trommel"); assert.deepEqual(a.fehler, []);
});
test("von Hand: Sonderzeichen, ohne Laufzeit, ohne Poster", async () => {
  const { a } = await paar(); await a.locator(".neu").click(); await a.fill("#suche", '<img src=x onerror="alert(1)">'); await a.getByText("Als Film").click();
  await tu(a, "tab", '[data-s="liste"]'); await a.locator(".poster button").click(); await a.waitForSelector("#stelle"); assert.equal(await a.locator("h1").textContent(), '<img src=x onerror="alert(1)">'); await bild(a, "16-hand"); assert.deepEqual(a.fehler, []);
});
test("ohne Schlüssel: echter Film mit Poster und Laufzeit, Serie mit Folgen", async () => {
  const { a, b } = await paar(); await a.locator(".neu").click(); await a.fill("#suche", "iron man 3"); await a.locator(".fund", { hasText: "Iron Man 3" }).click(); await a.waitForTimeout(400); await a.fill("#suche", "gilmore"); await a.locator(".fund", { hasText: "Gilmore Girls" }).click(); await a.waitForTimeout(400); await tu(a, "zu");
  await tu(a, "tab", '[data-s="liste"]'); await a.locator('.poster img[alt="Iron Man 3"]').waitFor(); await a.getByText("2 h 10 min").waitFor(); await a.getByText("2 Staffeln").waitFor(); await abgleich(a); await abgleich(b);
  await tu(b, "tab", '[data-s="liste"]'); await b.locator('.poster button', { has: b.locator('img[alt="Iron Man 3"]') }).click(); await b.getByText("Robert Downey Jr.").waitFor(); assert.equal(await b.getByText("Läuft bei").count(), 0); assert.deepEqual([...a.fehler, ...b.fehler], []);
});
test("leerer Eintrag wird beim nächsten Start zum echten Film, Stand bleibt", async () => {
  const { fb, a, b } = await paar(); fb.ohneFilme = true; await a.locator(".neu").click(); await a.fill("#suche", "iron man 3"); await a.getByText("Filme laden gerade nicht").waitFor(); await a.getByText("Als Film").click();
  await tu(a, "tab", '[data-s="liste"]'); await a.locator(".poster button").click(); await a.locator("#stelle").fill("50"); await abgleich(a); fb.ohneFilme = false; await a.reload(); await tu(a, "tab", '[data-s="liste"]');
  await a.locator('.weiter img[alt="Iron Man 3"]').waitFor(); assert.match(await a.locator(".weiter").textContent(), /0:50 von 2:10/); await abgleich(a); await abgleich(b); await tu(b, "tab", '[data-s="liste"]'); assert.equal(await b.locator(".weiter").count() + await b.locator(".poster button").count(), 1);
});
test("von Hand Eingetragenes selbst zuordnen", async () => {
  const { a } = await paar(); await a.locator(".neu").click(); await a.fill("#suche", "eisenmann"); await a.getByText("Als Film").click(); await tu(a, "tab", '[data-s="liste"]'); await a.locator(".poster button").click(); await tu(a, "zuordnen"); await a.fill("#suche", "iron man 3"); await a.locator(".fund", { hasText: "Iron Man 3" }).click();
  await a.waitForFunction(() => document.querySelector("h1")?.textContent === "Iron Man 3"); await zurueck(a); assert.equal(await a.locator(".poster button").count(), 1); assert.deepEqual(a.fehler, []);
});
test("kleines Handy und Neustart ohne Netz", async () => {
  const { fb, a } = await paar(); await fuelle(a, 6); await tu(a, "tab", '[data-s="heute"]'); await a.setViewportSize({ width: 375, height: 667 }); await bild(a, "17-klein");
  for (const s of ["liste", "gesehen", "heute"]) { await tu(a, "tab", `[data-s="${s}"]`); assert.equal(await a.evaluate(() => document.querySelector(".seite").scrollWidth > document.querySelector(".seite").clientWidth + 1 && !document.querySelector(".start")), false); }
  fb.aus = true; await a.reload(); await a.waitForSelector(".karten"); await tu(a, "tab", '[data-s="liste"]'); assert.equal(await a.locator(".poster button").count(), 6);
});
test("Offline-Speicher: App startet ganz ohne Netz", async () => {
  const fb = neuesFirebase(), a = await handy(fb, { serviceWorkers: "allow" });
  await a.evaluate(() => navigator.serviceWorker.ready); await a.waitForFunction(() => navigator.serviceWorker.controller); await a.context().setOffline(true); await a.reload(); await a.waitForSelector("#name");
});

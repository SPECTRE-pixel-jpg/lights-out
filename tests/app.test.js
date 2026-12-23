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
  const { a, b } = await paar(); await fuelle(a, 5); await tu(a, "tab", '[data-s="heute"]'); await bild(a, "10-heute"); assert.equal(await a.locator('[data-tu="wischen"] .t').textContent(), "Tinder"); await abgleich(b);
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
test("Leiste: ziehen wechselt den Bereich, tippen und Tastatur auch, Abbruch nicht", async () => {
  const { a } = await paar(), an = () => a.locator(".kapsel [aria-current]").textContent();
  const mitte = async (s) => { const k = await a.locator(`.kapsel [data-s="${s}"]`).boundingBox(); return [k.x + k.width / 2, k.y + k.height / 2]; };
  const linse = () => a.evaluate(() => { const k = document.querySelector(".kapsel"); return [k.classList.contains("zieht"), Number(k.style.getPropertyValue("--n"))]; });
  await a.waitForTimeout(700); const [hx, y] = await mitte("heute"), [lx] = await mitte("liste"), [gx] = await mitte("gesehen");
  await a.mouse.move(hx, y); await a.mouse.down(); await a.mouse.move(lx, y, { steps: 5 });
  await a.waitForTimeout(600); let [zieht, n] = await linse(); assert.ok(zieht); assert.ok(Math.abs(n - 1) < .02, "Linse liegt mittig unter dem Finger"); assert.equal(await a.locator(".kapsel .an").textContent(), "Liste"); assert.equal((await mitte("liste"))[1], y, "Symbole bleiben beim Ziehen auf ihrer Höhe"); assert.equal(await an(), "Heute");
  await a.mouse.move(gx + 200, y, { steps: 5 }); await a.waitForTimeout(600); [, n] = await linse(); assert.equal(n, 2, "Linse bleibt in der Leiste"); await bild(a, "18-leiste-ziehen");
  await a.mouse.up(); await a.getByText("Noch nichts gesehen").waitFor(); assert.equal(await an(), "Gesehen"); assert.equal((await linse())[0], false);
  await tu(a, "tab", '[data-s="liste"]'); assert.equal(await an(), "Liste");
  await a.locator('.kapsel [data-s="heute"]').focus(); await a.keyboard.press("Enter"); assert.equal(await an(), "Heute"); assert.equal(await a.evaluate(() => { const p = document.querySelector("#app"); p.scrollTop = 50; return p.scrollTop; }), 0, "die App selbst rutscht nie");
  await a.mouse.move(hx, y); await a.mouse.down(); await a.mouse.move(gx, y, { steps: 5 }); await a.evaluate(() => document.querySelector(".kapsel").dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1, bubbles: true }))); await a.mouse.up(); assert.equal(await an(), "Heute"); assert.equal((await linse())[0], false);
  await a.emulateMedia({ reducedMotion: "reduce" }); await a.mouse.move(hx, y); await a.mouse.down(); await a.mouse.move(lx, y, { steps: 5 }); await a.mouse.up(); assert.equal(await an(), "Liste");
  // stockende Bilder: die Linse kommt trotzdem in normaler Zeit an
  await a.emulateMedia({ reducedMotion: "no-preference" }); await a.evaluate(() => { const f = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (g) => f(() => setTimeout(() => f(g), 150)); }); await tu(a, "tab", '[data-s="heute"]'); await a.waitForTimeout(1500); assert.equal((await linse())[1], 0);
  assert.deepEqual(a.fehler, []);
});
test("seitlich wischen: Heute, Liste, Gesehen und zurück, ohne Antippen, Scrollen bleibt", async () => {
  const { a, b } = await paar(); await fuelle(a, 9); await tu(a, "tab", '[data-s="heute"]'); await a.waitForTimeout(700);
  const cdp = await a.context().newCDPSession(a), an = () => a.locator(".kapsel [aria-current]").textContent();
  const finger = async (dx, dy, y = 450, ende = true) => {
    const x0 = dx < 0 ? 320 : dx > 0 ? 70 : 195, p = (i) => [{ x: x0 + dx * i / 8, y: y + dy * i / 8 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: p(0) });
    for (let i = 1; i <= 8; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: p(i) }); await a.waitForTimeout(16); }
    if (ende) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const steht = async (t) => { await a.waitForFunction((t) => document.querySelector(".kapsel [aria-current]").textContent === t && document.querySelectorAll("#seite > .seite").length === 1 && !document.querySelector("#seite.zieht"), t); };
  await finger(-230, 6); await steht("Liste"); assert.equal(await a.locator(".poster button").count(), 9);
  await finger(0, -260); await a.waitForTimeout(500); assert.ok(await a.evaluate(() => document.querySelector(".seite").scrollTop) > 100, "senkrecht scrollt weiter"); assert.equal(await an(), "Liste");
  await finger(-230, 0, 450, false); await a.waitForTimeout(250); await bild(a, "19-wischen-seite"); await abgleich(b); await abgleich(a); assert.equal(await a.locator("#seite > .seite").count(), 2);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await steht("Gesehen");
  await finger(-230, 0); await a.waitForTimeout(700); await steht("Gesehen");
  await finger(230, 0); await steht("Liste"); assert.ok(await a.evaluate(() => document.querySelector(".seite").scrollTop) > 100, "Stelle in der Liste bleibt");
  await finger(230, 0); await steht("Heute"); await finger(40, 0); await a.waitForTimeout(500); await steht("Heute");
  await a.locator('[data-tu="zufall"]').tap(); await a.waitForSelector(".trommel"); await finger(-230, 0, 600); assert.equal(await a.locator(".trommel").count(), 1);
  await zurueck(a); await a.waitForSelector(".karten"); await finger(-230, 0); await a.locator(".poster button").first().waitFor(); await steht("Liste"); await a.locator(".poster button").nth(4).tap(); await a.waitForSelector(".rumpf");
  assert.deepEqual(a.fehler, []);
});
test("Farbe wählen: gilt sofort, bleibt nach Neustart, nur auf diesem Handy", async () => {
  const { a, b } = await paar(), grund = (p) => p.evaluate(() => getComputedStyle(document.querySelector("#app")).backgroundColor);
  assert.equal(await grund(a), "rgb(7, 13, 29)"); await a.locator(".wir").click(); assert.equal(await a.locator(".farben button").count(), 5);
  await tu(a, "thema", '[data-thema="petrol"]'); assert.equal(await grund(a), "rgb(3, 19, 23)"); assert.equal(await a.locator('.farben [aria-pressed="true"]').textContent(), "Petrol"); assert.equal(await a.locator('meta[name="theme-color"]').getAttribute("content"), "#031317"); await bild(a, "20-farbe");
  await tu(a, "zu"); await abgleich(a); await abgleich(b); await a.reload(); await a.waitForSelector(".karten"); assert.equal(await grund(a), "rgb(3, 19, 23)"); assert.equal(await grund(b), "rgb(7, 13, 29)");
  const k = await a.evaluate(() => [...document.querySelectorAll(".wir i")].map((i) => { const r = i.getBoundingClientRect(); return [r.left, r.right]; })); assert.ok(k[1][0] > k[0][1], "Kreise überschneiden sich nicht"); await bild(a, "21-heute-petrol");
  await a.locator(".wir").click(); await tu(a, "thema", '[data-thema="nacht"]'); assert.equal(await grund(a), "rgb(7, 13, 29)"); assert.deepEqual([...a.fehler, ...b.fehler], []);
});
test("Bewerten: Popup nach dem Schauen, beide Noten, Nachfrage beim anderen, Statistik", async () => {
  const { a, b } = await paar(); await fuelle(a, 5);
  const schaue = async (titel, anteil) => {
    await a.locator(".poster button", { has: a.locator(`img[alt="${titel}"]`) }).click(); await a.waitForSelector("#stelle"); await a.waitForSelector(".leute"); assert.equal(await a.locator(".film p").count(), 0, "keine Kurzbeschreibung");
    await tu(a, "gesehen"); await a.waitForSelector("#blatt.offen #sterne"); await a.waitForTimeout(700); assert.ok(await a.locator('[data-tu="note"]').isDisabled());
    const r = await a.locator("#sterne").boundingBox(); await a.mouse.move(r.x + 10, r.y + 30); await a.mouse.down(); await a.mouse.move(r.x + r.width * anteil, r.y + 30, { steps: 5 }); await a.mouse.up();
  };
  await schaue("Metropolis", .87); assert.equal(await a.locator("#blatt output").textContent(), "4,5"); await bild(a, "22-bewerten"); await tu(a, "note");
  await a.waitForSelector(".urteile"); assert.match(await a.locator("button.urteil").textContent(), /Anna4,5/); assert.match(await a.locator("div.urteil").textContent(), /BenNoch offen/);
  await abgleich(a); await abgleich(b); assert.equal(await b.locator("#blatt.offen").count(), 0, "kein Popup mitten in der Bedienung");
  await b.reload(); await b.waitForSelector("#blatt.offen #sterne"); assert.match(await b.locator(".bewertet").textContent(), /Metropolis/);
  await b.locator("#sterne").focus(); for (let i = 0; i < 6; i++) await b.keyboard.press("ArrowRight"); await tu(b, "note"); await b.waitForFunction(() => !document.querySelector("#blatt.offen")); await abgleich(b); await abgleich(a);
  assert.match(await a.locator("div.urteil").textContent(), /Ben3,0/); await a.waitForTimeout(600); await bild(a, "23-beide-noten");
  await zurueck(a); await a.waitForSelector(".poster"); await schaue("Charade", .55); await tu(a, "note"); await zurueck(a);
  await a.waitForSelector(".poster"); await a.locator('.poster img[alt="Flash Gordon"]').click(); await a.waitForSelector(".folgen"); await tu(a, "staffel", '[data-nr="2"]'); await a.locator(".folgen button").nth(3).click(); await a.getByText("Ganz gesehen").click(); await a.waitForSelector("#blatt.offen #sterne"); await tu(a, "zu"); await a.locator("#meldung.an").waitFor(); await zurueck(a);
  await tu(a, "tab", '[data-s="gesehen"]'); assert.equal(await a.locator(".tag").count(), 3); assert.equal(await a.locator(".tag .note").count(), 2); assert.equal(await a.locator(".fehlt").count(), 1); await a.locator(".fehlt").click(); await a.waitForSelector("#blatt.offen #sterne"); assert.match(await a.locator(".bewertet").textContent(), /Flash Gordon/); await tu(a, "zu"); await a.waitForTimeout(700); await bild(a, "24-verlauf");
  await tu(a, "reiter", '[data-w="statistik"]'); assert.match(await a.locator(".kacheln").textContent(), /2Filme insgesamtund 1 Serie3,4Ø Bewertung/); assert.equal(await a.locator(".saeulen li").count(), 6); assert.match(await a.locator(".saeulen li").last().getAttribute("aria-label"), /2 Filme/); assert.equal(await a.locator(".beste button").count(), 2);
  assert.equal(await a.evaluate(() => { const s = document.querySelector(".seite"); return s.scrollWidth > s.clientWidth + 1; }), false); await bild(a, "25-statistik"); await a.evaluate(() => { document.querySelector(".seite").scrollTop = 9999; }); await bild(a, "26-statistik-unten");
  await a.locator(".beste button").first().click(); await a.waitForSelector(".urteile"); await tu(a, "bewerten"); await a.waitForSelector("#blatt.offen #sterne"); assert.equal(await a.locator("#blatt output").textContent(), "4,5"); await tu(a, "zu");
  await a.reload(); await a.waitForSelector(".karten"); await a.waitForTimeout(1200); assert.equal(await a.locator("#blatt.offen").count(), 0, "Weggeklicktes wird nicht noch einmal gefragt");
  assert.deepEqual([...a.fehler, ...b.fehler], []);
});
test("Nach den Treffern weiterwischen oder von vorne, beide Handys gehen mit", async () => {
  const { a, b } = await paar(); await fuelle(a, 9);
  await a.evaluate(async () => { const m = await import("./abgleich.js"); m.aendere((s) => { for (let i = 1; i <= 6; i++) { s(`t/hand-x${i}/info`, { art: "film", titel: "Zusatz " + i, jahr: 2000, poster: null, min: 100 }); s(`t/hand-x${i}/drin`, { an: true, von: m.ich(), seit: i }); } }); });
  await tu(a, "tab", '[data-s="heute"]'); await abgleich(a); await abgleich(b); await tu(a, "wischen"); assert.equal(await a.locator('[data-tu="runde"]').textContent(), "Mit 10 von 15 starten"); await tu(a, "runde"); await a.waitForSelector(".karte"); await abgleich(a); await abgleich(b); await tu(b, "wischen"); await b.waitForSelector(".karte");
  const alle = async (p, n, ja) => { for (let i = 0; i < n; i++) { await p.locator(`[data-tu="urteil"][data-w="${ja(i) ? 1 : 0}"]`).click(); await p.waitForTimeout(330); } };
  await Promise.all([alle(a, 10, () => 1), alle(b, 10, (i) => i < 2)]); for (const p of [a, b]) await p.getByText("2 Treffer").waitFor(); await bild(a, "30-treffer");
  await a.getByText("Weiter wischen, noch 5").click(); await b.waitForSelector(".karte"); assert.equal(await a.locator(".unter .t").textContent(), await b.locator(".unter .t").textContent());
  await Promise.all([alle(a, 5, () => 1), alle(b, 5, (i) => i === 4)]); for (const p of [a, b]) await p.getByText("3 Treffer").waitFor(); assert.equal(await a.locator('[data-tu="weiter"]').count(), 0);
  // Stapel durchwischen: oberste Karte geht nach hinten, nach drei Zügen ist alles wie am Anfang
  const oben = () => a.locator(".oberster .t").textContent(), folge = () => a.evaluate(() => [...document.querySelectorAll(".hand button")].sort((x, y) => y.style.zIndex - x.style.zIndex).map((x) => x.dataset.id)); await a.waitForTimeout(1200); await bild(a, "40-stapel");
  const wisch = async (dx, los = true) => { const k = await a.locator(".hand").boundingBox(), x = k.x + k.width / 2, y = k.y + k.height / 2; await a.mouse.move(x, y); await a.mouse.down(); await a.mouse.move(x + dx, y + 5, { steps: 6 }); if (los) await a.mouse.up(); };
  const anfang = await folge(), titel = [await oben()]; assert.equal(anfang.length, 3);
  await wisch(30); await a.waitForTimeout(700); assert.deepEqual(await folge(), anfang, "kurzes Ziehen federt zurück"); assert.equal(await a.locator(".hand").count(), 1, "Ziehen öffnet keinen Film");
  for (const dx of [160, -160]) { await wisch(dx); await a.waitForTimeout(800); titel.push(await oben()); } assert.equal(new Set(titel).size, 3); assert.deepEqual(await folge(), [anfang[2], anfang[0], anfang[1]]);
  await wisch(130, false); await a.waitForTimeout(300); await bild(a, "41-stapel-ziehen"); await a.mouse.up(); await a.waitForTimeout(800); assert.deepEqual(await folge(), anfang); await a.keyboard.press("ArrowRight"); await a.waitForTimeout(800); assert.equal(await oben(), titel[1]);
  assert.equal(await a.evaluate(() => [...document.querySelectorAll(".hand button")].every((x) => !x.style.translate)), true);
  await Promise.all([tu(a, "vorne"), tu(b, "vorne")]); await a.waitForSelector(".karte"); await b.waitForSelector(".karte"); await a.waitForTimeout(3000); assert.equal(await a.locator(".unter .t").textContent(), await b.locator(".unter .t").textContent()); assert.deepEqual([...a.fehler, ...b.fehler], []);
});
test("Heute Abend: wählen, beim anderen sehen, wegnehmen, nach dem Schauen weg", async () => {
  const { a, b } = await paar(); await fuelle(a, 9); await a.locator(".poster button", { has: a.locator('img[alt="Metropolis"]') }).click(); await a.waitForSelector("#stelle"); await a.waitForSelector(".leute"); await tu(a, "abend"); assert.equal(await a.locator('[data-tu="abend"]').getAttribute("aria-pressed"), "true"); await a.waitForTimeout(400); await bild(a, "31-film-abend");
  await abgleich(a); await abgleich(b); assert.match(await b.locator(".abend").textContent(), /Heute AbendMetropolis2 h 33 min/); await bild(b, "32-heute-abend"); await b.setViewportSize({ width: 375, height: 667 }); await bild(b, "33-heute-abend-klein");
  await b.locator('[data-tu="abendweg"]').click(); assert.equal(await b.locator(".abend").count(), 0); await b.locator("#meldung button").click(); assert.equal(await b.locator(".abend").count(), 1);
  await b.locator(".abend button").first().click(); await b.waitForSelector("#stelle"); await tu(b, "gesehen"); await b.waitForSelector("#blatt.offen #sterne"); await tu(b, "zu"); await zurueck(b); await b.waitForSelector(".karten"); assert.equal(await b.locator(".abend").count(), 0); await abgleich(b); await abgleich(a);
  await zurueck(a); await tu(a, "tab", '[data-s="heute"]'); assert.equal(await a.locator(".karten > *").count(), 2); await bild(a, "34-heute-ohne"); await tu(a, "zufall"); await a.waitForFunction(() => !document.querySelector('[data-tu="nimm"]').disabled, null, { timeout: 8000 }); const t = await a.locator(".unter .t").textContent(); await tu(a, "nimm"); await a.waitForSelector(".rumpf"); await zurueck(a); await a.waitForSelector(".trommel"); await zurueck(a); assert.equal(await a.locator(".abend .t").textContent(), t);
  assert.deepEqual([...a.fehler, ...b.fehler], []);
});
test("Sichern und auf neuen Handys einspielen, TMDB-Feld klein", async () => {
  const { a } = await paar(); await fuelle(a, 4); await a.evaluate(async () => { const m = await import("./abgleich.js"); m.aendere((s) => { s("t/movie-1/gesehen", "2026-12-01"); s(`t/movie-1/note/${m.ich()}`, 9); }); Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }); });
  await tu(a, "tab", '[data-s="heute"]'); await a.locator(".wir").click(); assert.equal(await a.locator("#tmdb").count(), 0); await bild(a, "35-wir"); const [lade] = await Promise.all([a.waitForEvent("download"), tu(a, "sichern")]); assert.match(lade.suggestedFilename(), /^lights-out-\d{4}-\d\d-\d\d\.json$/);
  const inhalt = fs.readFileSync(await lade.path()); assert.ok(!inhalt.includes("guter-schluessel")); await a.getByText("Zuletzt gesichert am").waitFor(); await tu(a, "tmdbauf"); assert.equal(await a.locator("#tmdb").count(), 1);
  await a.evaluate(() => { Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true }); Object.defineProperty(navigator, "share", { value: async (x) => { window.geteilt = x.files[0].name; }, configurable: true }); }); await tu(a, "sichern"); await a.waitForFunction(() => window.geteilt?.endsWith(".json"));
  const { a: c } = await paar(); await c.locator(".wir").click(); const waehle = async (d) => { const [w] = await Promise.all([c.waitForEvent("filechooser"), tu(c, "einspielen")]); await w.setFiles({ name: "x.json", mimeType: "application/json", buffer: d }); };
  await waehle(Buffer.from("{}")); await c.getByText("Das ist keine Sicherung").waitFor(); await waehle(inhalt); await c.getByText("4 Titel eingespielt").waitFor();
  await tu(c, "tab", '[data-s="liste"]'); assert.equal(await c.locator(".poster button").count(), 3); await tu(c, "tab", '[data-s="gesehen"]'); await c.locator(".tag button").first().click(); await c.waitForSelector(".urteile"); assert.match(await c.locator("button.urteil").textContent(), /Anna4,5/); assert.deepEqual([...a.fehler, ...c.fehler], []);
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

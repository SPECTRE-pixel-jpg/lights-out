// Lokaler Speicher und Abgleich mit der Wolke
import { setze, fuehreZusammen, alsText } from "./daten.js";
import { neuerCode, ausCode, verschluessele, entschluessele } from "./krypto.js";
import * as wolke from "./wolke.js";

const ORT = "lightsout";
export let L = lade();        // {konto, raum: {code, id, schluessel}, mitglieder, z}
export let lage = "ok";       // ok, netz, voll (Platz weg), weg (Liste gelöscht), unlesbar
let melder = () => {};
let laeuft = null, nochmal = false;

function lade() {
  try { const x = JSON.parse(localStorage.getItem(ORT)); if (x && x.z) return x; } catch { /* leer anfangen */ }
  return { konto: null, raum: null, mitglieder: [], z: {} };
}
function sichere() {
  // ein zweites Fenster kann inzwischen etwas geändert haben
  const da = lade();
  if (da.raum && L.raum && da.raum.id === L.raum.id) L.z = fuehreZusammen(L.z, da.z);
  localStorage.setItem(ORT, JSON.stringify(L));
}
export const beiAenderung = (f) => { melder = f; };
export const ich = () => L.konto?.uid;
export const andere = () => L.mitglieder.find((u) => u !== ich());

export function aendere(f) {
  f((k, w) => setze(L.z, k, w), L.z);
  sichere();
  gleicheAb();
}

// Läuft nie doppelt; kommt währenddessen etwas dazu, folgt gleich noch ein Durchgang
export function gleicheAb() {
  if (!L.raum) return Promise.resolve();
  if (laeuft) { nochmal = true; return laeuft; }
  laeuft = (async () => {
    do {
      nochmal = false;
      const vorher = alsText(L.z) + L.mitglieder + lage;
      try { await durchgang(); lage = "ok"; } catch (e) { lage = e.art || "unlesbar"; if (lage === "konflikt") lage = "netz"; }
      if (alsText(L.z) + L.mitglieder + lage !== vorher) melder();
    } while (nochmal && lage === "ok");
  })().finally(() => { laeuft = null; });
  return laeuft;
}

async function durchgang() {
  const { id, schluessel } = L.raum;
  L.konto = await wolke.melde(L.konto);
  for (let versuch = 0; ; versuch++) {
    const fern = await wolke.hole(id);
    if (!fern.mitglieder.includes(ich())) throw wolke.fehler("voll");
    const drueben = await entschluessele(schluessel, fern);   // unlesbar: abbrechen, nie überschreiben
    L.z = fuehreZusammen(L.z, drueben);
    L.mitglieder = fern.mitglieder;
    sichere();
    if (alsText(L.z) === alsText(drueben)) return;
    try { await wolke.schreibe(id, fern.zeit, await verschluessele(schluessel, L.z)); return; } catch (e) {
      if (e.art !== "konflikt" || versuch >= 6) throw e;
      await new Promise((r) => setTimeout(r, 80 + Math.random() * 250 * (versuch + 1)));
    }
  }
}

export async function neueListe(name) {
  const code = neuerCode(), r = await ausCode(code);
  const konto = await wolke.melde(L.konto), z = {};
  setze(z, `name/${konto.uid}`, name);
  const fern = await wolke.lege(r.id, konto.uid, await verschluessele(r.schluessel, z));
  L = { konto, raum: { code, ...r }, mitglieder: fern.mitglieder, z };
  lage = "ok";
  localStorage.setItem(ORT, JSON.stringify(L));
}

export async function trittBei(code, name) {
  const r = await ausCode(code), konto = await wolke.melde(L.konto);
  let fern = await wolke.hole(r.id);
  const z = await entschluessele(r.schluessel, fern);
  if (!fern.mitglieder.includes(konto.uid)) {
    if (fern.mitglieder.length > 1) throw wolke.fehler("voll");
    fern = await wolke.setzeLeute(r.id, fern.zeit, [...fern.mitglieder, konto.uid]);
  }
  setze(z, `name/${konto.uid}`, name);
  L = { konto, raum: { code, ...r }, mitglieder: fern.mitglieder, z };
  lage = "ok";
  localStorage.setItem(ORT, JSON.stringify(L));
  await gleicheAb();
}

// Macht den zweiten Platz frei, z. B. für ein neues Handy
export async function gibPlatzFrei() {
  L.konto = await wolke.melde(L.konto);
  const fern = await wolke.hole(L.raum.id);
  L.mitglieder = (await wolke.setzeLeute(L.raum.id, fern.zeit, [ich()])).mitglieder;
  sichere();
}
export function vergiss() { localStorage.removeItem(ORT); L = lade(); lage = "ok"; }

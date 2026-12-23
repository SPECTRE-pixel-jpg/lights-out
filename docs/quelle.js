// Wählt die Filmquelle: TMDB, wenn ein Schlüssel da ist, sonst die freien Quellen
import * as tmdb from "./tmdb.js";
import * as frei from "./frei.js";
export const { nutze, bereit, pruefe, anbieter } = tmdb;
export const bildUrl = (pfad, breite) => pfad.startsWith("https://") ? pfad : tmdb.bildUrl(pfad, breite);
const mitTmdb = (id) => bereit() && !id.startsWith("tvm-");
export async function suche(q) {
  if (bereit()) try { return await tmdb.suche(q); } catch (e) { if (e.art !== "schluessel") throw e; }
  return frei.suche(q);
}
export const beliebt = () => bereit() ? tmdb.beliebt() : Promise.resolve([]);
export const kennt = (id) => /^(movie|tvm)-/.test(id) || (bereit() && id.startsWith("tv-"));
export const einzelheiten = (id, info) => mitTmdb(id) ? tmdb.einzelheiten(id) : frei.einzelheiten(id, info);
export const folgen = (id, nr) => mitTmdb(id) ? tmdb.folgen(id, nr) : frei.folgen(id, nr);
export async function genau(titel, art) {
  return (await suche(titel)).find((t) => t.art === art && t.poster && frei.glatt(t.titel) === frei.glatt(titel)) || null;
}

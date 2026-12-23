// Der gemeinsame Zustand ist eine flache Tabelle: Schlüssel -> [Wert, Zeitstempel]. Die neuere Angabe gewinnt.
//   t/<id>/info     {art, titel, jahr, min, poster, staffeln: [{nr, n}]}
//   t/<id>/drin     {an, von, seit}
//   t/<id>/stand    Film: Minute, Serie: Zahl der gesehenen Folgen
//   t/<id>/gesehen  "JJJJ-MM-TT" oder null
//   name/<uid>, tmdb, dienste, runde {id, ids, von, filter}, r/<runde>/<uid> "1011"

export const wert = (z, k) => z[k]?.[0];

export function setze(z, k, w, zeit = Date.now()) {
  // immer neuer als die vorige Angabe, auch wenn eine Uhr falsch geht
  z[k] = [w, Math.max(zeit, z[k] ? z[k][1] + 1 : 0)];
}

const gueltig = (e) => Array.isArray(e) && e.length === 2 && Number.isFinite(e[1]);

export function fuehreZusammen(a, b) {
  const neu = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = gueltig(a[k]) ? a[k] : null, y = gueltig(b[k]) ? b[k] : null;
    if (!x && !y) continue;
    if (!x || !y) neu[k] = x || y;
    else if (x[1] !== y[1]) neu[k] = x[1] > y[1] ? x : y;
    else neu[k] = JSON.stringify(x[0]) >= JSON.stringify(y[0]) ? x : y;
  }
  const runde = wert(neu, "runde")?.id;
  for (const k of Object.keys(neu)) if (k.startsWith("r/") && k.split("/")[1] !== runde) delete neu[k];
  return neu;
}

export const alsText = (z) => JSON.stringify(Object.keys(z).sort().map((k) => [k, z[k]]));

export function titelVon(z, id) {
  const info = wert(z, `t/${id}/info`);
  if (!info) return null;
  const drin = wert(z, `t/${id}/drin`) || {};
  return { ...info, id, an: !!drin.an, von: drin.von, seit: drin.seit || 0, stand: wert(z, `t/${id}/stand`) || 0, gesehen: wert(z, `t/${id}/gesehen`) || null };
}

export function titelListe(z) {
  return Object.keys(z).filter((k) => k.startsWith("t/") && k.endsWith("/info")).map((k) => titelVon(z, k.slice(2, -5))).filter((t) => t.an);
}
export const offene = (z) => titelListe(z).filter((t) => !t.gesehen).sort((a, b) => b.seit - a.seit);
export const geschaute = (z) => titelListe(z).filter((t) => t.gesehen).sort((a, b) => b.gesehen.localeCompare(a.gesehen) || b.seit - a.seit);

// filter = {art: "film" | "serie" | null, max: Minuten | null}; unbekannte Laufzeit fällt beim Laufzeitfilter heraus
export const filtere = (liste, f) => liste.filter((t) => (!f.art || t.art === f.art) && (!f.max || (t.min > 0 && t.min < f.max)));

export const folgenZahl = (t) => (t.staffeln || []).reduce((s, x) => s + x.n, 0);
export function anteil(t) {
  const ganz = t.art === "serie" ? folgenZahl(t) : t.min;
  return ganz ? Math.min(1, t.stand / ganz) : 0;
}
// Zahl gesehener Folgen -> nächste Folge {s, f}; null, wenn alles gesehen ist
export function naechsteFolge(t) {
  let rest = t.stand;
  for (const s of t.staffeln || []) {
    if (rest < s.n) return { s: s.nr, f: rest + 1 };
    rest -= s.n;
  }
  return null;
}
// Folgen vor dieser Staffel
export function davor(t, nr) {
  let n = 0;
  for (const s of t.staffeln) { if (s.nr === nr) break; n += s.n; }
  return n;
}

export function mische(liste, zufall = Math.random) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Stand der Wischrunde aus Sicht von ich; andere Person kann fehlen
export function rundeVon(z, ich, andere) {
  const r = wert(z, "runde");
  if (!r) return null;
  const meine = wert(z, `r/${r.id}/${ich}`) || "", ihre = (andere && wert(z, `r/${r.id}/${andere}`)) || "";
  const n = r.ids.length;
  return { ...r, n, meine, ihre, ichFertig: meine.length >= n, alleFertig: meine.length >= n && ihre.length >= n, treffer: r.ids.filter((_, i) => meine[i] === "1" && ihre[i] === "1") };
}

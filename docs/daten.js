// Der gemeinsame Zustand ist eine flache Tabelle: Schlüssel -> [Wert, Zeitstempel]. Die neuere Angabe gewinnt.
//   t/<id>/info     {art, titel, jahr, min, poster, staffeln: [{nr, n}]}
//   t/<id>/drin     {an, von, seit}
//   t/<id>/stand    Film: Minute, Serie: Zahl der gesehenen Folgen
//   t/<id>/gesehen  "JJJJ-MM-TT" oder null
//   t/<id>/note/<uid>  Bewertung in halben Sternen, 1 bis 10, oder null
//   name/<uid>, tmdb, dienste, abend {id, von, am}, runde {id, ids, von, filter, rest, vorher}, r/<runde>/<uid> "1011"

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

// Bewertung einer Person. Nach einem Handywechsel hat sie eine neue Kennung, deshalb zählen auch frühere mit demselben Namen
export function noteVon(z, id, uid, andere) {
  if (!uid) return null;
  const gleich = (n) => String(n ?? "").trim().toLowerCase(), name = gleich(wert(z, `name/${uid}`));
  let e = z[`t/${id}/note/${uid}`];
  for (const k of Object.keys(z)) if (name && k.startsWith("name/")) {
    const u = k.slice(5), x = z[`t/${id}/note/${u}`];
    if (x && u !== uid && u !== andere && gleich(z[k][0]) === name && (!e || x[1] > e[1])) e = x;
  }
  const n = e?.[0];
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;
}
const mittel = (l) => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
export const schnitt = (z, id, ich, andere) => mittel([noteVon(z, id, ich, andere), noteVon(z, id, andere, ich)].filter(Boolean));
// Zahlen für den Reiter Statistik; heute = "JJJJ-MM-TT"
export function statistik(z, ich, andere, heute, monate = 6) {
  const alle = geschaute(z), filme = alle.filter((t) => t.art === "film"), [j, m] = heute.split("-").map(Number);
  const je = (uid, fremd) => mittel(filme.map((t) => noteVon(z, t.id, uid, fremd)).filter(Boolean));
  return {
    filme: filme.length, serien: alle.length - filme.length,
    note: mittel(filme.map((t) => schnitt(z, t.id, ich, andere)).filter(Boolean)), ich: je(ich, andere), andere: je(andere, ich),
    monate: Array.from({ length: monate }, (_, i) => { const k = new Date(Date.UTC(j, m - monate + i, 1)).toISOString().slice(0, 7); return { monat: k, n: filme.filter((t) => t.gesehen.startsWith(k)).length }; }),
    beste: alle.map((t) => ({ ...t, note: schnitt(z, t.id, ich, andere) })).filter((t) => t.note).sort((a, b) => b.note - a.note).slice(0, 3)
  };
}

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
  const n = r.ids.length, treffer = r.ids.filter((_, i) => meine[i] === "1" && ihre[i] === "1");
  return { ...r, n, meine, ihre, ichFertig: meine.length >= n, alleFertig: meine.length >= n && ihre.length >= n, treffer, alleTreffer: [...(r.vorher || []), ...treffer] };
}

// Kurze Runden: zehn Titel, ein kleiner Rest kommt gleich mit
export function teile(l) { const n = l.length <= 13 ? l.length : 10; return { ids: l.slice(0, n), rest: l.slice(n) }; }
export const restVon = (z, r) => { const da = new Set(offene(z).map((t) => t.id)); return (r?.rest || []).filter((i) => da.has(i)); };
const pruefzahl = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };
const streu = (h) => () => { h = (h + 0x6D2B79F5) >>> 0; let t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Nächste Runde nach den Treffern: der Rest oder alles von vorne. Beide Handys kommen auf dieselbe Runde, auch wenn beide tippen
export function naechste(z, ich, andere, vorne) {
  const r = rundeVon(z, ich, andere);
  if (!r?.alleFertig) return null;
  const [stamm, zahl] = r.id.split("-"), nr = (parseInt(zahl, 10) || 1) + 1, filter = r.filter || {};
  const l = vorne ? mische(filtere(offene(z), filter).map((t) => t.id).sort(), streu(pruefzahl(stamm + nr))) : restVon(z, r);
  if (!l.length) return null;
  const { ids, rest } = teile(l);
  return { id: `${stamm}-${nr}${vorne ? "v" : "w"}${pruefzahl(ids.join()).toString(36)}`, ids, rest, filter, vorher: vorne ? [] : r.alleTreffer, von: ich };
}

// Der für heute Abend gewählte Titel, bis er gesehen oder entfernt ist
export function abendVon(z) {
  const t = titelVon(z, wert(z, "abend")?.id);
  return t?.an && !t.gesehen ? t : null;
}

// Sicherungsdatei: Titel, Stände, Noten, Namen und Dienste, aber kein TMDB-Schlüssel und kein Code
export const sicherung = (z) => ({ app: "lights-out", v: 1, z: Object.fromEntries(Object.entries(z).filter(([k]) => /^(t|name)\/|^dienste$/.test(k))) });
const ganz = (n) => Number.isInteger(n) && n >= 0 ? n : null;
const PRUEFE = {
  info: (w, id) => typeof w?.titel === "string" && w.titel && ["film", "serie"].includes(w.art) ? { id, art: w.art, titel: w.titel.slice(0, 200), jahr: ganz(w.jahr), poster: typeof w.poster === "string" && /^(\/|https:\/\/)/.test(w.poster) ? w.poster : null, min: ganz(w.min), ...(Array.isArray(w.staffeln) && { staffeln: w.staffeln.filter((s) => ganz(s?.nr) !== null && ganz(s?.n) !== null).map((s) => ({ nr: s.nr, n: s.n })) }) } : undefined,
  drin: (w) => w && typeof w === "object" ? { an: !!w.an, von: /^\w+$/.test(w.von) ? w.von : null, seit: ganz(w.seit) || 0 } : undefined,
  stand: (w) => ganz(w) ?? undefined,
  gesehen: (w) => w === null || /^\d{4}-\d\d-\d\d$/.test(w) ? w : undefined,
  note: (w) => w === null || (ganz(w) >= 1 && w <= 10) ? w : undefined
};
// Liest eine Sicherungsdatei und übernimmt nur, was gültig ist; null, wenn es keine ist
export function liesSicherung(text, jetzt = Date.now()) {
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (d?.app !== "lights-out" || typeof d.z !== "object" || !d.z) return null;
  const neu = {};
  for (const [k, e] of Object.entries(d.z)) {
    if (!gueltig(e)) continue;
    const m = k.match(/^t\/((?:movie|tv|tvm|hand)-\w+)\/(?:(info|drin|stand|gesehen)|(note)\/\w+)$/);
    const w = m ? PRUEFE[m[2] || m[3]](e[0], m[1]) : /^name\/\w+$/.test(k) && typeof e[0] === "string" ? e[0].slice(0, 20) : k === "dienste" && Array.isArray(e[0]) ? e[0].filter((n) => ganz(n) !== null) : undefined;
    if (w !== undefined) neu[k] = [w, Math.min(e[1], jetzt)];
  }
  return neu;
}

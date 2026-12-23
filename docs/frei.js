// Filme und Serien ohne Schlüssel: Filme aus Wikidata und Wikipedia, Serien von TVmaze.
// Filme behalten ihre TMDB-Nummer (movie-…), damit später ein TMDB-Schlüssel nahtlos passt; Serien heißen tvm-…
const WD = "https://www.wikidata.org/w/api.php", MAZE = "https://api.tvmaze.com/";

async function json(url, werte) {
  const u = new URL(url);
  for (const [k, w] of Object.entries(werte || {})) u.searchParams.set(k, w);
  const speicher = await globalThis.caches?.open("lightsout-frei").catch(() => null), merken = !/search/.test(u.href);
  try {
    let r = await fetch(u, { signal: AbortSignal.timeout(12000) });
    if (r.status === 429 || r.status >= 500) { await new Promise((f) => setTimeout(f, 1500)); r = await fetch(u, { signal: AbortSignal.timeout(12000) }); }
    if (!r.ok) throw new Error("quelle");
    if (merken) speicher?.put(u.href, r.clone()).catch(() => {});
    return await r.json();
  } catch (e) {
    const da = merken && await speicher?.match(u.href);
    if (da) return da.json();
    throw e;
  }
}
const wiki = (url, werte) => json(url, { format: "json", formatversion: "2", origin: "*", ...werte });
const objekte = async (ids, props) => ids.length ? (await wiki(WD, { action: "wbgetentities", ids: ids.join("|"), props, languages: "de|en|mul" })).entities : {};
const label = (e) => (e?.labels?.de || e?.labels?.mul || e?.labels?.en)?.value || "";
const werte = (e, p) => (e.claims?.[p] || []).filter((c) => c.rank !== "deprecated" && c.mainsnak.datavalue).map((c) => c.mainsnak.datavalue.value);
export const glatt = (s) => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/&/g, " und ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function jahrVon(e) {
  const j = werte(e, "P577").map((d) => Number(d.time.slice(1, 5))).filter(Boolean);
  return j.length ? Math.min(...j) : null;
}
function minuten(e) {
  const d = werte(e, "P2047").map((x) => ({ n: Number(x.amount), u: x.unit.split("/").pop() })).map(({ n, u }) => u === "Q7727" ? n : u === "Q11574" ? n / 60 : u === "Q25235" ? n * 60 : 0).filter((n) => n > 0);
  return d.length ? Math.round(d[0]) : null;
}
async function plakate(titel) {
  if (!titel.length) return new Map();
  const r = await wiki("https://en.wikipedia.org/w/api.php", { action: "query", titles: titel.join("|"), prop: "pageimages", piprop: "original", pilicense: "any", pilimit: "50" });
  // nur Hochformat, sonst ist es ein Szenenbild oder Schriftzug
  return new Map((r.query?.pages || []).filter((p) => p.original && p.original.height > p.original.width * 1.15).map((p) => [p.title, p.original.source.split("?")[0]]));
}
async function filme(q) {
  const wort = q.replace(/[^\p{L}\p{N}\s]/gu, " ").trim();
  if (!wort) return [];
  const such = (s) => wiki(WD, { action: "query", list: "search", srsearch: `${s} haswbstatement:P4947`, srlimit: "12", srprop: "" }).then((r) => r.query.search.map((x) => x.title));
  // das letzte Wort darf unfertig sein ("iron m")
  const ids = await such(wort.replace(/(\p{L}{1,})$/u, "$1*")), e = await objekte(ids, "labels|claims|sitelinks");
  const l = ids.map((i) => e[i]).filter((x) => x && werte(x, "P4947")[0]);
  const bilder = await plakate(l.map((x) => x.sitelinks?.enwiki?.title).filter(Boolean)).catch(() => new Map());
  return l.map((x) => ({ id: `movie-${werte(x, "P4947")[0]}`, art: "film", titel: label(x) || x.sitelinks?.enwiki?.title || "", jahr: jahrVon(x), poster: bilder.get(x.sitelinks?.enwiki?.title) || null, min: minuten(x), beliebt: Object.keys(x.sitelinks || {}).length })).filter((x) => x.titel);
}
const serie = (s) => ({ id: `tvm-${s.id}`, art: "serie", titel: s.name, jahr: Number((s.premiered || "").slice(0, 4)) || null, poster: s.image?.original || s.image?.medium || null, min: s.averageRuntime || s.runtime || null, beliebt: s.weight || 0 });
const serien = async (q) => (await json(`${MAZE}search/shows`, { q })).map((x) => serie(x.show));

export async function suche(q) {
  const [f, s] = await Promise.allSettled([filme(q), serien(q)]);
  if (f.status === "rejected" && s.status === "rejected") throw f.reason;
  const g = glatt(q), rang = (t) => (glatt(t.titel) === g ? 1000 : glatt(t.titel).startsWith(g) ? 300 : glatt(t.titel).includes(g) ? 120 : 0) + (t.poster ? 60 : 0) + Math.min(100, t.beliebt);
  const l = [...(f.value || []), ...(s.value || [])].sort((a, b) => rang(b) - rang(a)).slice(0, 20).map(({ beliebt, ...t }) => t);
  if (f.status === "rejected") l.lueckenhaft = true;   // Serien sind da, die Filme fehlen gerade
  return l;
}

// Wikidata-Eintrag über eine Kennung finden, z. B. P4947 = TMDB-Film, P345 = IMDb
async function eintrag(p, w) {
  const r = await wiki(WD, { action: "query", list: "search", srsearch: `haswbstatement:${p}=${w}`, srlimit: "1", srprop: "" }), id = r.query.search[0]?.title;
  return id ? (await objekte([id], "labels|claims|sitelinks"))[id] : null;
}
async function anriss(e) {
  for (const s of ["de", "en"]) {
    const t = e?.sitelinks?.[`${s}wiki`]?.title;
    if (!t) continue;
    const r = await wiki(`https://${s}.wikipedia.org/w/api.php`, { action: "query", titles: t, prop: "extracts", exintro: "1", explaintext: "1", exsentences: "4" });
    const x = r.query.pages[0]?.extract?.replace(/\s+/g, " ").trim();
    if (x) return x;
  }
  return "";
}
export async function einzelheiten(id, info) {
  const nr = id.split("-")[1];
  if (id.startsWith("tvm-")) {
    const s = await json(`${MAZE}shows/${nr}?embed[]=cast&embed[]=episodes`), zahl = new Map();
    for (const f of s._embedded.episodes) if (f.season > 0 && f.type === "regular") zahl.set(f.season, (zahl.get(f.season) || 0) + 1);
    const e = s.externals?.imdb ? await eintrag("P345", s.externals.imdb).catch(() => null) : null, { beliebt, ...neu } = serie(s);
    return { info: { ...neu, titel: e?.labels?.de?.value || neu.titel, staffeln: [...zahl].map(([n, k]) => ({ nr: n, n: k })) }, text: await anriss(e).catch(() => ""), genres: [], fsk: null, dienste: null, leute: s._embedded.cast.slice(0, 10).map((c) => ({ name: c.person.name, rolle: c.character?.name || "", bild: c.person.image?.medium || null })) };
  }
  const e = await eintrag("P4947", nr);
  if (!e) throw new Error("unbekannt");
  const en = e.sitelinks?.enwiki?.title, wer = werte(e, "P161").slice(0, 10).map((x) => x.id), was = werte(e, "P136").slice(0, 2).map((x) => x.id), ab = werte(e, "P1981").map((x) => x.id);
  const [bilder, namen, text] = await Promise.all([info?.poster ? new Map() : plakate(en ? [en] : []).catch(() => new Map()), objekte([...wer, ...was, ...ab].slice(0, 50), "labels").catch(() => ({})), anriss(e).catch(() => "")]);
  const fsk = ab.map((i) => label(namen[i]).match(/\d+/)?.[0]).filter(Boolean)[0] || null;
  return { info: { id, art: "film", titel: label(e) || info?.titel, jahr: jahrVon(e), poster: info?.poster || bilder.get(en) || null, min: minuten(e) || info?.min || null }, text, genres: was.map((i) => label(namen[i])).filter(Boolean), fsk, dienste: null, leute: wer.map((i) => ({ name: label(namen[i]), rolle: "", bild: null })).filter((p) => p.name) };
}
export const folgen = async (id, nr) => (await json(`${MAZE}shows/${id.split("-")[1]}?embed[]=cast&embed[]=episodes`))._embedded.episodes.filter((f) => f.season === nr && f.type === "regular").map((f) => f.name);

// Filmdienst TMDB. Der Schlüssel kommt aus der gemeinsamen, verschlüsselten Liste.
const API = "https://api.themoviedb.org/3/";
let schluessel = "";
export const nutze = (s) => { schluessel = s || ""; };
export const bereit = () => schluessel !== "";
export const bildUrl = (pfad, breite = 500) => `https://image.tmdb.org/t/p/w${breite}${pfad}`;

async function hole(pfad, werte = {}) {
  const url = new URL(API + pfad);
  for (const [k, w] of Object.entries({ language: "de-DE", ...werte })) url.searchParams.set(k, w);
  const ort = url.href;   // ohne Schlüssel, für den Offline-Speicher
  const lang = schluessel.length > 40;   // Lesetoken statt API-Schlüssel
  if (!lang) url.searchParams.set("api_key", schluessel);
  const speicher = await globalThis.caches?.open("lightsout-tmdb").catch(() => null);
  try {
    const r = await fetch(url, { headers: lang ? { Authorization: `Bearer ${schluessel}` } : {}, signal: AbortSignal.timeout(12000) });
    if (r.status === 401) throw Object.assign(new Error("schluessel"), { art: "schluessel" });
    if (!r.ok) throw new Error("tmdb");
    if (!pfad.startsWith("search")) speicher?.put(ort, r.clone()).catch(() => {});
    return await r.json();
  } catch (e) {
    const da = e.art ? null : await speicher?.match(ort);
    if (da) return da.json();
    throw e;
  }
}

const kurz = (x) => ({ id: `${x.media_type === "tv" ? "tv" : "movie"}-${x.id}`, art: x.media_type === "tv" ? "serie" : "film", titel: x.title || x.name, jahr: Number((x.release_date || x.first_air_date || "").slice(0, 4)) || null, poster: x.poster_path || null, min: null });
const brauchbar = (r) => r.results.filter((x) => x.media_type === "movie" || x.media_type === "tv").map(kurz);
export const suche = async (q) => brauchbar(await hole("search/multi", { query: q, include_adult: "false" }));
export const beliebt = async () => brauchbar(await hole("trending/all/week"));
export const pruefe = () => hole("configuration");

export async function einzelheiten(id) {
  const [art, nr] = id.split("-");
  const tv = art === "tv";
  const d = await hole(`${art}/${nr}`, { append_to_response: `credits,watch/providers,${tv ? "content_ratings" : "release_dates"}` });
  const de = d["watch/providers"]?.results?.DE || {};
  const fsk = tv ? d.content_ratings?.results?.find((x) => x.iso_3166_1 === "DE")?.rating : d.release_dates?.results?.find((x) => x.iso_3166_1 === "DE")?.release_dates.map((x) => x.certification).find(Boolean);
  const dienste = new Map([...(de.flatrate || []), ...(de.free || []), ...(de.ads || [])].map((p) => [p.provider_id, { id: p.provider_id, name: p.provider_name, logo: p.logo_path }]));
  return {
    info: { ...kurz({ ...d, media_type: art }), min: (tv ? d.episode_run_time?.[0] || d.last_episode_to_air?.runtime : d.runtime) || null, ...(tv && { staffeln: d.seasons.filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => ({ nr: s.season_number, n: s.episode_count })) }) },
    text: d.overview || "", genres: (d.genres || []).slice(0, 2).map((g) => g.name), fsk: /^\d+$/.test(fsk || "") ? fsk : null, dienste: [...dienste.values()],
    leute: (d.credits?.cast || []).slice(0, 10).map((p) => ({ name: p.name, rolle: p.character || p.roles?.[0]?.character || "", bild: p.profile_path }))
  };
}
export const folgen = async (id, nr) => (await hole(`tv/${id.split("-")[1]}/season/${nr}`)).episodes.map((e) => e.name);
export const anbieter = async () => (await hole("watch/providers/movie", { watch_region: "DE" })).results.sort((a, b) => (a.display_priorities?.DE ?? 999) - (b.display_priorities?.DE ?? 999)).slice(0, 24).map((p) => ({ id: p.provider_id, name: p.provider_name, logo: p.logo_path }));

// Testfilme mit gemeinfreien Plakaten von Wikimedia Commons; ohne Netz kommt ein einfaches Ersatzbild
const W = "https://thumb.wikimedia.org/wikipedia/commons/thumb/";
const p = (o, d) => `${W}${o}/${d}/500px-${d}`;
export const FILME = [
  [1, "movie", "Metropolis", 1927, 153, p("d/d5", "Boris_Bilinski_%281900-1948%29_Plakat_f%C3%BCr_den_Film_Metropolis_%283%29.jpg"), "In einer Stadt der Zukunft verliebt sich der Sohn des Herrschers in eine Arbeiterin.", ["Brigitte Helm", "Alfred Abel", "Gustav Fröhlich"]],
  [2, "movie", "Charade", 1963, 113, p("f/fd", "Charade_%281963_poster%29.jpg"), "Eine Witwe wird in Paris von Männern verfolgt, die ein verschwundenes Vermögen suchen.", ["Audrey Hepburn", "Cary Grant", "Walter Matthau"]],
  [3, "tv", "Flash Gordon", 1936, 20, p("1/14", "Flash_Gordon_%28serial%29.jpg"), "Flash Gordon fliegt zum Planeten Mongo, um die Erde zu retten.", ["Buster Crabbe", "Jean Rogers"]],
  [4, "movie", "Das Phantom der Oper", 1925, 93, p("5/53", "Phantom_of_the_opera_1925_poster.jpg"), "Unter der Pariser Oper lebt ein Maskierter.", ["Lon Chaney"]],
  [5, "movie", "Das Haus auf dem Geisterhügel", 1959, 75, p("2/24", "House_on_Haunted_Hill.jpg"), "Eine Nacht im Spukhaus.", ["Vincent Price"]],
  [6, "movie", "His Girl Friday", 1940, 92, p("2/21", "His_Girl_Friday_%281940_poster%29_crop.jpg"), "Ein Chefredakteur will seine beste Reporterin zurück.", ["Cary Grant"]],
  [7, "movie", "Sonnenaufgang", 1927, 94, p("2/27", "Sunrise_-_A_Song_of_Two_Humans.jpg"), "Ein Bauer zwischen zwei Frauen.", ["Janet Gaynor"]],
  [8, "movie", "Tanz der toten Seelen", 1962, 78, p("b/bd", "Carnival_of_Souls_%281962_pressbook_cover%29.jpg"), "Ein bleicher Fremder.", ["Candace Hilligoss"]],
  [9, "movie", "Der General", 1926, 79, p("0/0c", "The_General_%281926%29_-_Movie_Poster_2.png"), "Ein Lokführer jagt seiner Lok hinterher.", ["Buster Keaton"]]
];
const DIENSTE = [["8", "Netflix", "E50914"], ["337", "Disney Plus", "113CCF"], ["9", "Prime Video", "00A8E1"]].map(([id, n, f], i) => ({ provider_id: +id, provider_name: n, logo_path: `/logo-${f}.svg`, display_priorities: { DE: i } }));
const kurz = ([id, art, t, j, , ,]) => ({ id, media_type: art, title: t, name: t, release_date: `${j}-01-01`, first_air_date: `${j}-01-01`, poster_path: `/${id}.jpg` });
export function tmdb(url) {
  if (![...url.searchParams].some(([k, w]) => k === "api_key" && w === "guter-schluessel")) return [401, {}];
  const w = url.pathname.replace("/3/", "").split("/");
  if (w[0] === "configuration") return [200, {}];
  if (w[0] === "watch") return [200, { results: DIENSTE }];
  if (w[0] === "trending") return [200, { results: FILME.map(kurz) }];
  if (w[0] === "search") return [200, { results: FILME.filter((f) => f[2].toLowerCase().includes(url.searchParams.get("query").toLowerCase())).map(kurz) }];
  const f = FILME.find((x) => x[0] === +w[1]);
  if (w[2] === "season") return [200, { episodes: Array.from({ length: w[3] === "1" ? 13 : 4 }, (_, i) => ({ name: ["Planet of Peril", "Tunnel of Terror", "Captured by Shark Men", "Battling the Sea Beast", "The Destroying Ray"][i] || `Kapitel ${i + 1}` })) }];
  return [200, { ...kurz(f), media_type: undefined, runtime: f[4], episode_run_time: [f[4]], overview: f[6], genres: [{ name: "Abenteuer" }], seasons: [{ season_number: 0, episode_count: 2 }, { season_number: 1, episode_count: 13 }, { season_number: 2, episode_count: 4 }], credits: { cast: f[7].map((n) => ({ name: n, character: "Rolle", profile_path: null })) }, "watch/providers": { results: { DE: { flatrate: f[0] % 2 ? DIENSTE.slice(0, 2) : [] } } }, release_dates: { results: [{ iso_3166_1: "DE", release_dates: [{ certification: "12" }] }] }, content_ratings: { results: [] } }];
}
// Nachbau von Wikidata, Wikipedia und TVmaze mit einem Film und einer Serie; fb.ohneFilme = Wikidata bremst
export function frei(url, fb) {
  const w = url.searchParams, a = w.get("action"), p = (v) => [{ rank: "normal", mainsnak: { datavalue: { value: v } } }], l = (v) => ({ de: { value: v } });
  if (url.hostname.includes("tvmaze")) {
    const s = { id: 525, name: "Gilmore Girls", premiered: "2000-10-05", averageRuntime: 60, weight: 99, externals: {}, image: { original: "https://static.tvmaze.com/x/1.jpg" } };
    if (url.pathname.includes("search")) return [200, "gilmore girls".includes(w.get("q").toLowerCase()) ? [{ show: s }] : []];
    return [200, { ...s, _embedded: { cast: [{ person: { name: "Lauren Graham" }, character: { name: "Lorelai" } }], episodes: [1, 1, 2].map((n, i) => ({ season: n, type: "regular", name: `Folge ${i}` })) } }];
  }
  if (url.hostname.includes("wikipedia")) return [200, { query: { pages: [w.get("prop") === "extracts" ? { extract: "Ein Film." } : { title: "Iron Man 3", original: { source: "https://upload.wikimedia.org/x/i.jpg?utm=1", width: 260, height: 385 } }] } }];
  if (fb.ohneFilme) return [429, {}];
  if (a === "query") return [200, { query: { search: /iron|P4947=68721/i.test(w.get("srsearch")) ? [{ title: "Q1" }] : [] } }];
  return [200, { entities: { Q1: { labels: l("Iron Man 3"), sitelinks: { enwiki: { title: "Iron Man 3" }, dewiki: { title: "Iron Man 3" } }, claims: { P4947: p("68721"), P577: p({ time: "+2013-04-12T00:00:00Z" }), P2047: p({ amount: "+130", unit: "http://www.wikidata.org/entity/Q7727" }), P161: p({ id: "Q2" }) } }, Q2: { labels: l("Robert Downey Jr.") } } }];
}

import * as D from "./daten.js";
import * as A from "./abgleich.js";
import * as T from "./quelle.js";
import { leseCode, schreibeCode } from "./krypto.js";
import { FIREBASE, VERSION } from "./konfig.js";

const $ = (s, w = document) => w.querySelector(s);
const seite = $("#seite"), leiste = $("#leiste"), blatt = $("#blatt"), schleier = $("#schleier"), meldung = $("#meldung");
const S = { seite: "", film: null, filter: { art: null, max: null }, rollen: {}, blatt: null, ein: {}, details: new Map(), folgen: new Map(), ton: new Map(), versucht: new Set(), staffel: null };
const TABS = ["heute", "liste", "gesehen"];
const ruhig = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const z = () => A.L.z;
const name = (uid) => D.wert(z(), `name/${uid}`) || "";

// ---------- Farbthema: gilt nur für dieses Handy ----------
const THEMEN = [["nacht", "Nachtblau"], ["schwarz", "Schwarz"], ["espresso", "Espresso"], ["petrol", "Petrol"], ["graphit", "Graphit"]];
const thema = () => { const t = localStorage.getItem("lightsout-thema"); return THEMEN.some(([k]) => k === t) ? t : "nacht"; };
function zeigeThema() {
  document.documentElement.dataset.thema = thema();
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--grund").trim();
}
const farbTeil = () => `<h3>Farbe</h3><div class="farben">${THEMEN.map(([k, n]) => `<button data-tu="thema" data-thema="${k}" class="${k === thema() ? "an" : ""}" aria-pressed="${k === thema()}"><i></i>${n}</button>`).join("")}</div>`;
zeigeThema();

// ---------- Kleinteile ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ZEICHEN = {
  heute: '<path d="M4 8.200A1.700 1.700 0 0 1 5.700 6.500h12.600A1.700 1.700 0 0 1 20 8.200v1.700a2.100 2.100 0 0 0 0 4.200v1.700a1.700 1.700 0 0 1-1.700 1.700H5.700A1.700 1.700 0 0 1 4 15.800v-1.700a2.100 2.100 0 0 0 0-4.200z"/><path d="M14.500 9.700v.1M14.500 12v.1M14.500 14.300v.1"/>',
  liste: '<rect x="4" y="4.500" width="7" height="10" rx="1.800"/><rect x="13.500" y="4.500" width="6.500" height="6" rx="1.800"/><rect x="13.500" y="13" width="6.500" height="6.500" rx="1.800"/><path d="M4.500 19h6"/>',
  gesehen: '<path d="M3 12s3.300-6 9-6 9 6 9 6-3.300 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.700"/>',
  mond: '<path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', links: '<path d="M14.500 5.500L8 12l6.500 6.500"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 12.600l4.600 4.600L19 7.500"/>', lupe: '<circle cx="11" cy="11" r="6"/><path d="M15.500 15.500L20 20"/>'
};
const zeichen = (n) => `<svg class="z" viewBox="0 0 24 24" aria-hidden="true">${ZEICHEN[n]}</svg>`;
const KEGEL = '<svg class="kegel" viewBox="0 0 390 520" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="M316 74L20 400a176 46 0 0 0 350 0z" style="fill:var(--akzent)"/><ellipse cx="195" cy="400" rx="175" ry="45" style="fill:color-mix(in srgb,var(--akzent) 58%,#fff)"/><circle cx="322" cy="70" r="17" style="fill:color-mix(in srgb,var(--akzent) 14%,#fff)"/></svg>';
const KEGEL_KLEIN = '<svg viewBox="12 44 366 410" aria-hidden="true"><path d="M316 74L20 400a176 46 0 0 0 350 0z" style="fill:color-mix(in srgb,var(--tief) 88%,var(--hell))"/><ellipse cx="195" cy="400" rx="175" ry="45" style="fill:color-mix(in srgb,var(--tief) 80%,var(--hell))"/><circle cx="322" cy="70" r="17" style="fill:var(--akzent)"/></svg>';
const farbe = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.codePointAt(0)) % 360; return h; };
const plakat = (t, breite = 500, attr = "") => `<span class="rand" ${attr}>${t.poster ? `<img class="bild" crossorigin="anonymous" src="${esc(T.bildUrl(t.poster, breite))}" alt="${esc(t.titel)}" draggable="false">` : `<span class="ersatz" lang="de" style="--f:${farbe(t.titel)}"><span>${esc(t.titel)}</span></span>`}</span>`;
const uhr = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const dauer = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ` : "") + (m % 60 || m < 60 ? `${m % 60} min` : "");
const mehrzahl = (n, ein, viele) => `${n} ${n === 1 ? ein : viele}`;
const heuteTag = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const datum = (s, o) => new Date(s + "T12:00").toLocaleDateString("de-DE", o);
function wieWeit(t) {
  if (t.art === "serie") {
    const n = D.naechsteFolge(t);
    if (!t.staffeln?.length) return t.stand ? `Folge ${t.stand}` : "Serie";
    return !n ? "Alles gesehen" : t.stand ? `Weiter mit S${n.s} F${n.f}` : mehrzahl(t.staffeln.length, "Staffel", "Staffeln");
  }
  return t.stand ? (t.min ? `${uhr(t.stand)} von ${uhr(t.min)}` : `bei ${uhr(t.stand)}`) : t.min ? dauer(t.min) : "Film";
}
const eckdaten = (t) => [t.jahr, t.art === "serie" ? (t.staffeln?.length ? mehrzahl(t.staffeln.length, "Staffel", "Staffeln") : "Serie") : t.min && dauer(t.min)].filter(Boolean).join(" · ");
const chips = () => `<div class="chips quer">${[["art", "film", "Filme"], ["art", "serie", "Serien"], ["max", 90, "Unter 90 min"], ["max", 120, "Unter 2 h"]].map(([k, w, n]) => `<button data-tu="filter" data-k="${k}" data-w="${w}" class="${S.filter[k] === w ? "an" : ""}" aria-pressed="${S.filter[k] === w}">${n}</button>`).join("")}</div>`;
const punkte = (n) => (n / 2).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const sterne = (n) => `<span class="sterne" style="--v:${(n || 0) * 10}%" role="img" aria-label="${n ? `${punkte(n)} von 5 Sternen` : "Keine Bewertung"}"></span>`;
const meineNote = (id) => D.noteVon(z(), id, A.ich(), A.andere()), ihreNote = (id) => D.noteVon(z(), id, A.andere(), A.ich());
const auswahl = () => D.filtere(D.offene(z()), S.filter);

let meldeUhr;
function melde(text, knopf, f) {
  clearTimeout(meldeUhr);
  meldung.innerHTML = `<span>${esc(text)}</span>${knopf ? `<button>${esc(knopf)}</button>` : ""}`;
  if (knopf) $("button", meldung).onclick = () => { meldung.classList.remove("an"); f(); };
  meldung.classList.add("an");
  meldeUhr = setTimeout(() => meldung.classList.remove("an"), knopf ? 6000 : 3000);
}

// ---------- Seiten ----------
const SEITEN = {
  einrichten() {
    const s = S.ein.schritt || "name";
    const teile = {
      name: () => `<h1 class="t">Lights Out</h1><label class="feld"><input id="name" maxlength="20" autocomplete="given-name" placeholder="Dein Name" aria-label="Dein Name" value="${esc(S.ein.name)}"></label><button class="gross" data-tu="ein-weiter">Weiter</button><p class="fehler"></p>`,
      wahl: () => `<h1 class="t klein">Hallo ${esc(S.ein.name)}</h1><button class="gross" data-tu="ein-neu">Neue Liste</button><button class="gross still" data-tu="ein-code">Code eingeben</button><p class="fehler"></p>`,
      code: () => `<h1 class="t klein">Euer Code</h1><label class="feld"><input id="code" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="ABCD-EFGH-JKLM" aria-label="Code"></label><button class="gross" data-tu="ein-bei">Verbinden</button><button class="gross still" data-tu="ein-zurueck">Zurück</button><p class="fehler"></p>`,
      fertig: () => `<h1 class="t klein">Euer Code</h1>${codeTeil()}<button class="gross still" data-tu="ein-los">Los geht’s</button>`
    };
    return `<div class="seite einrichten ${s === "name" ? "an" : ""}">${KEGEL}${teile[s]()}</div>`;
  },
  heute() {
    const l = D.offene(z()), w = l.length ? l : D.geschaute(z()), r = D.rundeVon(z(), A.ich(), A.andere()), abend = D.abendVon(z());
    const wand = w.length ? Array.from({ length: 24 }, (_, i) => w[(i + Math.floor(i / 4) * 2) % w.length]) : [];
    const nimm = (...i) => w.length ? i.map((k) => plakat(w[k % w.length], 185)).join("") : "";
    const offen = r && !r.ichFertig && r.meine.length + r.ihre.length > 0;
    const spiel = offen && r.ihre.length ? `<span class="wartet">${esc(name(A.andere()))} wischt schon</span>` : r?.alleFertig && S.gezeigt !== r.id ? `<span class="wartet">${mehrzahl(r.alleTreffer.length, "Treffer", "Treffer")}</span>` : `<span class="leise">${offen ? "Weiter wischen" : "Zu zweit"}</span>`;
    return `<div class="seite start">${wand.length ? `<div class="wand" aria-hidden="true">${wand.map((t) => plakat(t, 342)).join("")}</div><div class="dunkel"></div>` : KEGEL}
    <button class="wir glas" data-tu="blatt" data-b="wir" aria-label="Wir zwei und Einstellungen"><i>${esc([...name(A.ich())][0]?.toUpperCase())}</i>${A.andere() ? `<i>${esc([...name(A.andere())][0]?.toUpperCase())}</i>` : `<i class="leer">+</i>`}</button>
    <div class="karten auf ${abend ? "" : "weit"}">${abend ? `<div class="glas abend" style="--i:0"><button data-tu="film" data-id="${abend.id}">${plakat(abend, 342)}<span><span class="wann">Heute Abend</span><span class="t">${esc(abend.titel)}</span><span class="leise zahl">${wieWeit(abend)}</span></span></button><button class="rund" data-tu="abendweg" aria-label="${esc(abend.titel)} von Heute Abend nehmen">${zeichen("x")}</button></div>` : ""}<button class="glas" data-tu="wischen" style="--i:0"><span class="t">Tinder</span>${spiel}<span class="mini faecher">${nimm(0, 1)}</span></button>
    <button class="glas" data-tu="zufall" style="--i:1"><span class="t">Zufall</span><span class="leise">${l.length ? `Einer aus ${l.length}` : "Noch leer"}</span><span class="mini rolle">${nimm(2, 3, 4, 5)}</span></button></div></div>`;
  },
  liste() {
    const alle = D.offene(z()), l = auswahl(), an = l.filter((t) => t.stand > 0), rest = l.filter((t) => !t.stand);
    if (!alle.length) return `<div class="seite auf"><div class="titelzeile"><h1 class="t">Liste</h1></div><div class="leer">${KEGEL_KLEIN}<h2 class="t">Noch kein Film</h2><button class="gross" data-tu="blatt" data-b="neu">Hinzufügen</button></div></div>`;
    return `<div class="seite auf"><div class="titelzeile"><h1 class="t">Liste</h1><span class="leise zahl">${l.length}</span></div><div style="--i:1">${chips()}</div>
    ${an.length ? `<div class="weiterreihe quer" style="--i:2">${an.map((t) => `<button class="weiter" data-tu="film" data-id="${t.id}">${plakat(t, 185)}<span><span class="t">${esc(t.titel)}</span><span class="leise zahl">${wieWeit(t)}</span><span class="balken"><i style="width:${D.anteil(t) * 100}%"></i></span></span></button>`).join("")}</div>` : ""}
    <div class="poster" style="--i:3">${rest.map((t) => `<button data-tu="film" data-id="${t.id}">${plakat(t, 342)}<small class="zahl"><span>${wieWeit(t)}</span><span>${t.jahr || ""}</span></small></button>`).join("")}</div>${l.length ? "" : '<div class="leer"><h2 class="t">Nichts gefunden</h2></div>'}</div>`;
  },
  gesehen() {
    let monat = "";
    const l = D.geschaute(z()), stat = l.length > 0 && S.reiter === "statistik";
    return `<div class="seite auf"><div class="titelzeile"><h1 class="t">Gesehen</h1>${l.length ? `<span class="leise zahl">${l.length}</span>` : ""}</div>${l.length ? `<div class="reiter" style="--i:1;--r:${stat ? 1 : 0}">${[["verlauf", "Verlauf"], ["statistik", "Statistik"]].map(([k, n]) => `<button data-tu="reiter" data-w="${k}" aria-pressed="${stat === (k === "statistik")}">${n}</button>`).join("")}</div>` : ""}${stat ? statistikTeil() : l.length ? l.map((t, i) => {
      const note = D.schnitt(z(), t.id, A.ich(), A.andere());
      const m = datum(t.gesehen, { month: "long", year: "numeric" });
      return (m !== monat ? `<h2 class="monat" style="--i:${Math.min(i, 8)}">${monat = m}</h2>` : "") + `<div class="tag" style="--i:${Math.min(i + 1, 9)}"><button data-tu="film" data-id="${t.id}">${plakat(t, 185)}<span><span class="t">${esc(t.titel)}</span><span class="leise">${datum(t.gesehen, { weekday: "short", day: "numeric", month: "short" })}</span></span>${note && meineNote(t.id) ? `<span class="note zahl"><i class="stern"></i>${punkte(note)}</span>` : ""}</button>${meineNote(t.id) ? "" : `<button class="fehlt" data-tu="bewerten" data-id="${t.id}" aria-label="${esc(t.titel)} bewerten">Bewerten</button>`}</div>`;
    }).join("") : `<div class="leer">${KEGEL_KLEIN}<h2 class="t">Noch nichts gesehen</h2></div>`}</div>`;
  },
  film() {
    const t = D.titelVon(z(), S.film);
    if (!t) return SEITEN.liste();
    const d = S.details.get(t.id), eigene = D.wert(z(), "dienste") || [];
    const dienste = d?.dienste ? [...d.dienste].sort((a, b) => eigene.includes(b.id) - eigene.includes(a.id)) : [];
    return `<div class="seite film" style="${S.ton.has(t.id) ? `--ton:${S.ton.get(t.id)}` : ""}"><div class="kopf">${plakat(t, 780)}</div><div class="rumpf auf"><h1 class="t name">${esc(t.titel)}</h1>
    <div class="eck leise" style="--i:1">${[eckdaten(t), d?.fsk && `ab ${d.fsk}`, ...(d?.genres || []).map(esc), t.von && name(t.von) && `von ${esc(name(t.von))}`].filter(Boolean).join(" · ")}</div>
    ${t.gesehen ? `${notenTeil(t)}<label class="datum" style="--i:3"><span>Gesehen am</span><input type="date" id="gesehenam" value="${t.gesehen}" max="${heuteTag()}"></label><button class="gross still" data-tu="zurueckliste" style="--i:4">Zurück auf die Liste</button>` : t.art === "serie" ? serienTeil(t) : filmTeil(t)}
    ${d?.dienste ? `<h3>Läuft bei</h3>${dienste.length ? `<div class="dienste">${dienste.map((p) => `<span class="dienst ${eigene.includes(p.id) ? "an" : ""}">${p.logo ? `<img crossorigin="anonymous" src="${esc(T.bildUrl(p.logo, 92))}" alt="">` : ""}${esc(p.name)}</span>`).join("")}</div>` : '<span class="leise">In keinem Abo</span>'}` : ""}
    ${d?.leute.length ? `<h3>Besetzung</h3><div class="leute quer">${d.leute.map((p) => `<div>${p.bild ? `<img class="kopfbild" loading="lazy" crossorigin="anonymous" src="${esc(T.bildUrl(p.bild, 185))}" alt="">` : `<span class="kopfbild">${esc([...p.name][0])}</span>`}${esc(p.name)}${p.rolle ? `<small>${esc(p.rolle)}</small>` : ""}</div>`).join("")}</div>` : ""}
    ${t.id.startsWith("hand-") ? `<button class="gross still" style="margin-top:12px" data-tu="zuordnen">Poster und Infos suchen</button>` : ""}<button class="weg-knopf" data-tu="entfernen" data-id="${t.id}">Entfernen</button></div></div><button class="rund glas fest links" data-tu="zurueck" aria-label="Zurück">${zeichen("links")}</button>`;
  },
  wischen() {
    const r = S.runde = D.rundeVon(z(), A.ich(), A.andere());
    if (!r) return SEITEN.heute();
    const zu = `<button class="rund glas" data-tu="zurueck" aria-label="Beenden">${zeichen("x")}</button>`;
    const er = esc(name(A.andere())) || "Zu zweit";
    if (r.alleFertig) {
      S.gezeigt = r.id;
      if (S.stapel?.id !== r.id) S.stapel = { id: r.id, ids: [...r.alleTreffer].reverse() };
      const t = S.stapel.ids.map((id) => D.titelVon(z(), id)).filter((x) => x?.an), k = t.length, rest = D.restVon(z(), r).length;
      return `<div class="seite spiel">${k ? `<div class="licht">${plakat(t[0], 185)}</div>` : ""}<div class="treffer"><h1 class="t riesig">${k ? mehrzahl(k, "Treffer", "Treffer") : "Kein Treffer"}</h1>
      <div class="hand">${t.map((x, i) => `<button data-tu="film" data-id="${x.id}" class="${i >= 5 ? "fern" : ""}" style="${platz(i, k)};--i:${Math.max(0, Math.min(k, 5) - 1 - i)}">${plakat(x, 342)}</button>`).join("") || `<div class="leer">${KEGEL_KLEIN}</div>`}</div>
      ${k ? `<div class="oberster">${oberster(t[0])}</div>` : ""}<div>${rest ? `<button class="gross" data-tu="weiter">Weiter wischen, noch ${rest}</button><button class="gross still" data-tu="vorne">Von vorne</button>` : '<button class="gross" data-tu="vorne">Von vorne</button><button class="gross still" data-tu="zurueck">Fertig</button>'}</div></div></div><div class="fest links">${zu}</div>`;
    }
    const balken = `<div class="fortschritt"><span>${esc(name(A.ich()))}<span class="balken"><i id="ichbalken" style="width:${r.meine.length / r.n * 100}%"></i></span></span><span>${er}<span class="balken"><i id="ihrbalken" style="width:${r.ihre.length / r.n * 100}%"></i></span></span></div>`;
    if (r.ichFertig) return `<div class="seite spiel"><div class="licht atmet">${plakat(D.titelVon(z(), r.ids.at(-1)), 185)}</div><div class="oben">${zu}${balken}</div><div class="warten auf">${KEGEL_KLEIN}<h1 class="t" style="text-align:center">Warten auf ${er}</h1></div></div>`;
    const i = r.meine.length, t = r.ids.slice(i, i + 3).map((id) => D.titelVon(z(), id));
    return `<div class="seite spiel"><div class="licht">${plakat(t[0], 185)}</div><div class="oben">${zu}${balken}</div><div class="stapel">${t.map((x, k) => `<div class="karte" style="--k:${k};z-index:${3 - k}">${plakat(x)}<div class="marke"></div></div>`).join("")}</div>
    <div class="unter"><div class="t">${esc(t[0].titel)}</div><div class="leise zahl">${eckdaten(t[0])}</div></div><div class="zwei"><button class="glas" data-tu="urteil" data-w="0" aria-label="Heute nicht">${zeichen("x")}</button><button class="ja" data-tu="urteil" data-w="1" aria-label="Will ich">${zeichen("ok")}</button></div></div>`;
  },
  zufall() {
    return `<div class="seite spiel zufall"><div class="licht"></div><div class="oben"><button class="rund glas" data-tu="zurueck" aria-label="Beenden">${zeichen("x")}</button>${chips()}</div><div class="trommel"><div class="band"></div></div><div class="unter"></div><div class="fuss"><button class="gross still" data-tu="drehen">Nochmal</button><button class="gross" data-tu="nimm">Schauen wir</button></div></div>`;
  }
};
const personNote = (uid, n, meins) => `<${meins ? 'button data-tu="bewerten"' : "div"} class="urteil"><i class="kreis">${esc([...name(uid)][0]?.toUpperCase())}</i><span class="wer">${esc(name(uid))}</span>${n ? `<b class="zahl">${punkte(n)}</b>${sterne(n)}` : `<b class="offen">${meins ? "Bewerten" : "Noch offen"}</b>${sterne(0)}`}</${meins ? "button" : "div"}>`;
const notenTeil = (t) => `<div class="urteile" style="--i:2">${personNote(A.ich(), meineNote(t.id), true)}${A.andere() ? personNote(A.andere(), ihreNote(t.id)) : ""}</div>`;
function statistikTeil() {
  const s = D.statistik(z(), A.ich(), A.andere(), heuteTag()), max = Math.max(1, ...s.monate.map((m) => m.n)), voll = (m) => datum(`${m}-01`, { month: "long", year: "numeric" });
  const zeile = (uid, n) => `<div class="schnitt"><i class="kreis">${esc([...name(uid)][0]?.toUpperCase())}</i><span>${esc(name(uid))}</span>${sterne(n)}<b class="zahl">${n ? punkte(n) : "–"}</b></div>`;
  return `<div class="kacheln" style="--i:2"><div><b class="zahl">${s.filme}</b><span>${s.filme === 1 ? "Film" : "Filme"} insgesamt</span>${s.serien ? `<small>und ${mehrzahl(s.serien, "Serie", "Serien")}</small>` : ""}</div><div><b class="zahl">${s.note ? punkte(s.note) : "–"}</b><span>Ø Bewertung</span>${sterne(s.note)}</div></div>
  <div class="tafel" style="--i:3"><h2>Filme pro Monat</h2><ol class="saeulen">${s.monate.map((m, i) => `<li aria-label="${voll(m.monat)}: ${mehrzahl(m.n, "Film", "Filme")}"><b class="zahl">${m.n || ""}</b><i style="height:${m.n / max * 112}px;--k:${i}"></i><span>${datum(`${m.monat}-01`, { month: "short" }).replace(".", "").slice(0, 3)}</span></li>`).join("")}</ol></div>
  <div class="tafel" style="--i:4"><h2>Im Schnitt</h2>${zeile(A.ich(), s.ich)}${A.andere() ? zeile(A.andere(), s.andere) : ""}</div>
  ${s.beste.length ? `<div style="--i:5"><h2 class="monat">Am besten bewertet</h2><div class="beste">${s.beste.map((t) => `<button data-tu="film" data-id="${t.id}">${plakat(t, 342)}<span class="note zahl"><i class="stern"></i>${punkte(t.note)}</span></button>`).join("")}</div></div>` : ""}`;
}
// Platz im Trefferfächer: 0 liegt oben, höchstens fünf Karten sind zu sehen
function platz(i, k) { const m = Math.min(k, 5), o = m - 1 - Math.min(i, m - 1) - (m - 1) / 2; const [w, x, y] = m > 3 ? [6, 26, 8] : [9, 40, 13]; return `--w:${o * w}deg;--x:${o * x}px;--y:${Math.abs(o) * y}px;z-index:${k - i}`; }
const oberster = (t) => `<div class="t">${esc(t.titel)}</div><div class="leise zahl">${eckdaten(t)}</div>`;
const filmTeil = (t) => `<div class="schieber" style="--i:3"><div class="zeile"><span>Aufgehört bei</span><span class="leise zahl">${t.min ? uhr(t.min) : ""}</span></div><output class="zahl">${uhr(t.stand)}</output><input type="range" id="stelle" min="0" max="${t.min || 240}" value="${t.stand}" style="--p:${t.stand / (t.min || 240) * 100}%" aria-label="Aufgehört bei Minute"></div><button class="gross" data-tu="gesehen" style="--i:4">${zeichen("ok")}Gesehen</button>${abendKnopf(t)}`;
const abendKnopf = (t) => { const an = D.abendVon(z())?.id === t.id; return `<button class="gross still abendknopf ${an ? "an" : ""}" data-tu="abend" aria-pressed="${an}" style="--i:4">${zeichen(an ? "ok" : "mond")}Heute Abend</button>`; };
function serienTeil(t) {
  const n = D.naechsteFolge(t);
  if (!t.staffeln?.length) return `<div class="zaehler" style="--i:3"><output class="zahl">Folge ${t.stand}</output><div><button class="rund" data-tu="folgen" data-n="${Math.max(0, t.stand - 1)}" aria-label="Eine Folge zurück">${zeichen("minus")}</button><button class="rund" data-tu="folgen" data-n="${t.stand + 1}" aria-label="Eine Folge weiter">${zeichen("plus")}</button></div></div><button class="gross" data-tu="gesehen" style="--i:4">${zeichen("ok")}Ganz gesehen</button>${abendKnopf(t)}`;
  const s = t.staffeln.find((x) => x.nr === S.staffel) || t.staffeln.find((x) => x.nr === n?.s) || t.staffeln.at(-1);
  const vor = D.davor(t, s.nr), namen = S.folgen.get(`${t.id}/${s.nr}`) || [];
  return `<div style="--i:3;margin-top:24px">${n ? `<button class="gross" data-tu="folgen" data-n="${t.stand + 1}">${zeichen("ok")}S${n.s} F${n.f} gesehen</button>` : `<button class="gross" data-tu="gesehen">${zeichen("ok")}Ganz gesehen</button>`}${abendKnopf(t)}</div>
  ${t.staffeln.length > 1 ? `<div class="chips quer" style="--i:4">${t.staffeln.map((x) => `<button data-tu="staffel" data-nr="${x.nr}" class="${x.nr === s.nr ? "an" : ""}">Staffel ${x.nr}</button>`).join("")}</div>` : ""}
  <div class="folgen" style="--i:5">${Array.from({ length: s.n }, (_, i) => { const nr = vor + i + 1, da = nr <= t.stand; return `<button data-tu="folgen" data-n="${da ? nr - 1 : nr}" class="${da ? "da" : ""} ${nr === t.stand && S.frisch ? "frisch" : ""}" aria-pressed="${da}"><b class="zahl">${i + 1}</b><span>${esc(namen[i] || `Folge ${i + 1}`)}</span><i class="haken">${zeichen("ok")}</i></button>`; }).join("")}</div>`;
}
const codeTeil = () => `<div class="code">${schreibeCode(A.L.raum.code)}</div><button class="gross" data-tu="teilen">Code teilen</button>`;

function zeigeLeiste() {
  const i = TABS.indexOf(S.seite);
  const war = leiste.classList.contains("weg");
  leiste.classList.toggle("weg", i < 0); seite.classList.toggle("tabs", i >= 0);
  if (!leiste.firstChild) leiste.innerHTML = `<div class="kapsel glas">${TABS.map((k) => `<button data-tu="tab" data-s="${k}">${zeichen(k)}${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div><button class="neu glas" data-tu="blatt" data-b="neu" aria-label="Hinzufügen">${zeichen("plus")}</button>`;
  if (i < 0) return;
  leiste.querySelectorAll(".kapsel button").forEach((b, k) => { k === i ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"); });
  if (war) linse.setz(i); else if (!zug?.ziel && !wisch?.an) linse.zu(i, 300, 25);
}
// ---------- Bewegung ----------
// Feder: folgt dem Ziel mit etwas Trägheit; k = Kraft, d = Dämpfung
function feder(setze, genau) {
  let x = 0, v = 0, ziel = 0, k, d, dann, bild = 0, zeit = 0;
  const schritt = (t) => {
    // kleine Rechenschritte, damit die Bewegung auch bei stockenden Bildern gleich schnell und ruhig bleibt
    const s = Math.min(.25, Math.max(.001, (t - zeit) / 1000)), n = Math.ceil(s / .004), h = s / n;
    zeit = t;
    for (let i = 0; i < n; i++) { v += (k * (ziel - x) - d * v) * h; x += v * h; }
    if (Math.abs(x - ziel) < genau && Math.abs(v) < genau * 12) { bild = 0; x = ziel; v = 0; setze(x, 0); const f = dann; dann = null; f?.(); } else { bild = requestAnimationFrame(schritt); setze(x, v); }
  };
  const halt = () => { cancelAnimationFrame(bild); bild = 0; v = 0; dann = null; };
  const setz = (w) => { halt(); x = ziel = w; setze(x, 0); };
  return { halt, setz, zu(w, kraft, daempfung, f) {
    if (ruhig()) { setz(w); return f?.(); }
    ziel = w; k = kraft; d = daempfung; dann = f;
    if (!bild) { zeit = performance.now(); bild = requestAnimationFrame(schritt); }
  } };
}
const enge = (x, a, b) => Math.min(b, Math.max(a, x));
const gummi = (d, w) => Math.sign(d) * w * (1 - 1 / (Math.abs(d) * .55 / w + 1));   // am Rand immer zäher, höchstens w

// Linse der Leiste: n = 0 bis 2, darüber hinaus gibt die ganze Leiste etwas nach
const linse = feder((n, v) => {
  const k = $(".kapsel", leiste), c = enge(n, 0, 2), s = Math.abs(v);
  if (!k) return;
  for (const [w, x] of [["--n", c], ["--dehn", `${(n - c) * 16}px`], ["--sx", 1 + Math.min(.16, s * .018)], ["--sy", 1 - Math.min(.1, s * .011)]]) k.style.setProperty(w, x);
  [...k.children].forEach((b, i) => b.classList.toggle("an", i === Math.round(c)));
  licht(c);
}, .002);
let lichtN = 0;
function licht(n = lichtN) {
  lichtN = n;
  const s = $(".seite", seite)?.scrollTop || 0;
  leiste.style.setProperty("--gx", `${18 + n * 32}%`); leiste.style.setProperty("--l", `${300 + n * 35 + s * .12}deg`);
}
seite.addEventListener("scroll", (e) => { if (TABS.includes(S.seite) && e.target.classList.contains("seite")) licht(); }, { capture: true, passive: true });

// Leiste zum Ziehen: beim Loslassen öffnet sich der Bereich unter der Linse
let zug = null, gezogen = false, zugUhr;
const zugFertig = () => { gezogen = true; clearTimeout(zugUhr); zugUhr = setTimeout(() => { gezogen = false; }, 300); };
const zugEnde = (wechseln) => {
  const ziel = zug?.ziel;
  zug = null;
  if (!ziel) return;
  $(".kapsel", leiste).classList.remove("zieht"); zugFertig();
  if (wechseln && TABS.includes(S.seite) && ziel.dataset.s !== S.seite) TU.tab(ziel); else linse.zu(TABS.indexOf(S.seite), 300, 25);
};
leiste.addEventListener("pointerdown", (e) => { const k = e.target.closest(".kapsel"); if (e.isPrimary && e.button === 0 && k) zug = { id: e.pointerId, x: e.clientX, r: k.getBoundingClientRect() }; });
leiste.addEventListener("pointermove", (e) => {
  if (e.pointerId !== zug?.id || (!zug.ziel && Math.abs(e.clientX - zug.x) < 8)) return;
  const k = $(".kapsel", leiste), b = (zug.r.width - 10) / 3, n = (e.clientX - zug.r.left - 5 - b / 2) / b, c = enge(n, 0, 2);
  if (!zug.ziel) { k.classList.add("zieht"); k.setPointerCapture(e.pointerId); }
  zug.ziel = k.children[Math.round(c)];
  linse.zu(c + gummi(n - c, .5), 700, 40);
});
leiste.addEventListener("pointerup", (e) => { if (e.pointerId === zug?.id) zugEnde(true); });
leiste.addEventListener("pointercancel", (e) => { if (e.pointerId === zug?.id) zugEnde(false); });
// Der Klick nach dem Loslassen gehört noch zum Ziehen
document.addEventListener("click", (e) => { if (gezogen) { gezogen = false; e.stopPropagation(); e.preventDefault(); } }, true);

// Seitlich wischen: die Nachbarseite kommt mit, die Linse der Leiste läuft mit
const LUECKE = 20;
let wisch = null;
const bahn = feder((x) => {
  if (!wisch?.an) return;
  const w = wisch.w + LUECKE;
  wisch.alt.style.transform = `translate3d(${x}px,0,0)`;
  for (const s of [-1, 1]) if (wisch[s]) wisch[s].style.transform = `translate3d(${x + s * w}px,0,0)`;
  linse.setz(wisch.i - x / w);
}, .4);
function nachbar(s) {
  const k = TABS[wisch.i + s];
  if (!k || wisch[s]) return;
  const d = document.createElement("div");
  d.innerHTML = SEITEN[k]();
  d.querySelectorAll(".auf").forEach((e) => e.classList.remove("auf"));
  const n = wisch[s] = d.firstElementChild;
  n.classList.remove("auf"); n.style.transform = `translate3d(${s * 110}%,0,0)`; n.inert = true;
  seite.append(n); n.scrollTop = S.rollen[k] || 0;
}
function wischAb() { if (wisch) { bahn.halt(); wisch = null; seite.classList.remove("zieht"); } }
function wischLos(s) {
  const zu = s && wisch[s], ende = () => {
    const { alt, i } = wisch, da = zu || alt;
    if (zu) { S.rollen[S.seite] = alt.scrollTop; S.seite = TABS[i + s]; }
    wischAb();
    for (const k of [...seite.children]) if (k !== da) k.remove();
    da.style.transform = ""; da.inert = false;
    zeigeLeiste(); plane();
    if (S.nachher) { S.nachher = false; neuZeichnen(); }
  };
  wisch.ende = ende;
  bahn.zu(zu ? -s * (wisch.w + LUECKE) : 0, 230, 27, ende);
}
// Wer weitertippt, bevor die Seite ganz steht, bekommt sie sofort
document.addEventListener("pointerdown", (e) => { gezogen = false; if (e.isPrimary) wisch?.ende?.(); }, true);
seite.addEventListener("pointerdown", (e) => {
  const q = e.target.closest(".quer");
  // Die Bildschirmränder gehören dem Zurückwischen von iOS, Querreihen ihrem eigenen Wischen
  if (!e.isPrimary || e.button || S.blatt || !TABS.includes(S.seite) || $(".flieger") || (q && q.scrollWidth > q.clientWidth) || e.clientX < 20 || e.clientX > innerWidth - 20) return;
  wisch = { id: e.pointerId, x: e.clientX, y: e.clientY, i: TABS.indexOf(S.seite), w: seite.clientWidth, alt: $(".seite", seite), v: 0, lx: e.clientX, lt: e.timeStamp };
});
seite.addEventListener("pointermove", (e) => {
  if (e.pointerId !== wisch?.id || wisch.ende) return;
  const d = e.clientX - wisch.x, y = Math.abs(e.clientY - wisch.y);
  if (!wisch.an) {
    if (y > 10 && y > Math.abs(d)) { wisch = null; return; }
    if (Math.abs(d) < 10 || Math.abs(d) < y * 1.3) return;
    wisch.an = true; wisch.x = e.clientX; seite.classList.add("zieht"); seite.setPointerCapture(e.pointerId); bahn.setz(0);
    return;
  }
  const t = Math.max(1, e.timeStamp - wisch.lt), s = d < 0 ? 1 : -1;
  wisch.v = .6 * (e.clientX - wisch.lx) / t + .4 * wisch.v; wisch.lx = e.clientX; wisch.lt = e.timeStamp; wisch.d = d;
  nachbar(s);
  bahn.zu(wisch[s] ? d * .94 : gummi(d, wisch.w * .3), 2500, 96);
});
const wischEnde = (e) => {
  if (e.pointerId !== wisch?.id || wisch.ende) return;
  if (!wisch.an) { wisch = null; return; }
  zugFertig();
  const d = wisch.d || 0, s = d < 0 ? 1 : -1, v = e.timeStamp - wisch.lt > 90 ? 0 : -s * wisch.v;
  wischLos(e.type === "pointerup" && (v > .4 || (Math.abs(d) > wisch.w * .34 && v > -.2)) ? s : 0);
};
seite.addEventListener("pointerup", wischEnde);
seite.addEventListener("pointercancel", wischEnde);

function zeichne(still) {
  const alt = $(".seite", seite)?.scrollTop || 0, quer = [...seite.querySelectorAll(".quer")].map((q) => q.scrollLeft);
  seite.innerHTML = SEITEN[S.seite]();
  if (still) {
    seite.querySelectorAll(".auf").forEach((e) => e.classList.remove("auf"));
    $(".seite", seite).scrollTop = alt;
    seite.querySelectorAll(".quer").forEach((q, i) => { q.scrollLeft = quer[i] || 0; });
  }
  zeigeLeiste();
  if (S.seite === "wischen") { ziehbar(); stapelZiehbar(); }
}
function geh(s, { still, rolle } = {}) {
  wischAb();
  if (S.seite) S.rollen[S.seite] = $(".seite", seite)?.scrollTop || 0;
  S.seite = s;
  zeichne(still);
  $(".seite", seite).scrollTop = rolle || 0;
  if (s === "zufall") drehe();
  plane();
}
// Tiefere Seiten kommen in den Verlauf, damit auch das Zurückwischen vom Rand funktioniert
function tief(s) { S.von = TABS.includes(S.seite) ? S.seite : S.von || "heute"; history.pushState({ s, film: S.film }, ""); geh(s); }
addEventListener("popstate", (e) => {
  if (S.blatt) schliesse();
  const st = e.state;
  if (st?.s) { S.film = st.film; geh(st.s, { still: true }); } else geh(S.von || "heute", { still: true, rolle: S.rollen[S.von] });
});

// ---------- Film ----------
function oeffne(id, von) {
  S.film = id; S.staffel = null; S.frisch = false;
  const r = von && $(".rand", von);
  if (!r || ruhig() || !r.getBoundingClientRect().width) { tief("film"); return ladeFilm(id); }
  const a = r.getBoundingClientRect(), h = $("#app").getBoundingClientRect(), c = r.cloneNode(true);
  c.classList.add("flieger");
  c.style.cssText = `left:${a.left - h.left}px;top:${a.top - h.top}px;width:${a.width}px;height:${a.height}px;border-radius:14px`;
  $("#app").append(c); c.getBoundingClientRect();
  Object.assign(c.style, { left: 0, top: 0, width: "100%", height: `${Math.min(h.width * 1.4, h.height * .64, 672)}px`, borderRadius: 0 });
  leiste.classList.add("weg");
  ladeFilm(id);
  setTimeout(() => { tief("film"); requestAnimationFrame(() => requestAnimationFrame(() => c.remove())); }, 430);
}
async function ladeFilm(id) {
  const t = D.titelVon(z(), id);
  ladeTon(t);
  if (!T.kennt(id)) return;
  try {
    const d = await T.einzelheiten(id, D.wert(z(), `t/${id}/info`)), neu = !S.details.has(id);
    S.details.set(id, d);
    const jetzt = D.wert(z(), `t/${id}/info`);
    if (jetzt && JSON.stringify([jetzt.min, jetzt.staffeln, jetzt.poster]) !== JSON.stringify([d.info.min, d.info.staffeln, d.info.poster])) A.aendere((s) => s(`t/${id}/info`, d.info));
    if (neu) filmNeu(id);
    if (d.info.art === "serie") for (const s of d.info.staffeln) await ladeFolgen(id, s.nr, s.nr === (S.staffel || D.naechsteFolge(D.titelVon(z(), id))?.s || 1));
  } catch (e) { if (e.art === "schluessel") melde("Der TMDB-Schlüssel stimmt nicht"); }
}
async function ladeFolgen(id, nr, zeigen) {
  const k = `${id}/${nr}`;
  if (!S.folgen.has(k)) S.folgen.set(k, await T.folgen(id, nr));
  if (zeigen) filmNeu(id);
}
const filmNeu = (id) => { if (S.seite === "film" && S.film === id && !S.schiebt) zeichne(true); };
// kräftigste Farbe des Plakats, stark abgedunkelt
function ladeTon(t) {
  if (!t || S.ton.has(t.id)) return;
  if (!t.poster) return S.ton.set(t.id, `hsl(${farbe(t.titel)} 40% 13%)`);
  const i = new Image(); i.crossOrigin = "anonymous";
  i.onload = () => {
    try {
      const c = document.createElement("canvas"); c.width = 24; c.height = 36;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(i, 0, 0, 24, 36);
      const d = x.getImageData(0, 0, 24, 36).data, k = {};
      for (let j = 0; j < d.length; j += 4) {
        const [r, g, b] = [d[j], d[j + 1], d[j + 2]], M = Math.max(r, g, b), s = M - Math.min(r, g, b);
        if (s < 12) continue;
        const h = M === r ? ((g - b) / s + 6) % 6 : M === g ? (b - r) / s + 2 : (r - g) / s + 4, q = s * s / M * (h > .5 && h < 1.35 ? .45 : 1), e = k[Math.floor(h * 2)] ??= [0, 0];
        e[0] += q; e[1] += h * 60 * q;
      }
      const e = Object.values(k).sort((a, b) => b[0] - a[0])[0], h = e && Math.round(e[1] / e[0]);
      S.ton.set(t.id, e ? `hsl(${h} ${h > 32 && h < 80 ? 16 : 40}% 14%)` : "#15181f");
      if (S.seite === "film" && S.film === t.id) $(".film", seite)?.style.setProperty("--ton", S.ton.get(t.id));
    } catch { /* ohne Farbton geht es auch */ }
  };
  i.src = T.bildUrl(t.poster, 185);
}
function entferne(id) {
  const t = D.titelVon(z(), id), alt = D.wert(z(), `t/${id}/drin`);
  A.aendere((s) => s(`t/${id}/drin`, { ...alt, an: false }));
  melde(`${t.titel} entfernt`, "Rückgängig", () => { A.aendere((s) => s(`t/${id}/drin`, alt)); neuZeichnen(); });
}
function trageEin(info) {
  const alt = D.titelVon(z(), info.id);
  A.aendere((s) => {
    s(`t/${info.id}/info`, alt?.staffeln || alt?.min ? { ...info, min: alt.min, ...(alt.staffeln && { staffeln: alt.staffeln }) } : info);
    s(`t/${info.id}/drin`, { an: true, von: A.ich(), seit: Date.now() });
    if (alt) { s(`t/${info.id}/gesehen`, null); s(`t/${info.id}/stand`, 0); }
  });
  if (T.kennt(info.id)) T.einzelheiten(info.id, info).then((d) => { S.details.set(info.id, d); A.aendere((s) => s(`t/${info.id}/info`, d.info)); }).catch(() => {});
}

// Ersetzt einen von Hand eingetragenen Titel durch den echten; Stand, Datum und wer ihn eingetragen hat bleiben
function ersetze(alt, info) {
  const t = D.titelVon(z(), alt), drin = D.wert(z(), `t/${alt}/drin`), da = D.titelVon(z(), info.id);
  if (!t?.an) return;
  A.aendere((s) => {
    s(`t/${alt}/drin`, { ...drin, an: false });
    if (da?.an) return;
    s(`t/${info.id}/info`, info); s(`t/${info.id}/drin`, drin); s(`t/${info.id}/stand`, t.stand); s(`t/${info.id}/gesehen`, t.gesehen);
    const abend = D.wert(z(), "abend"); if (abend?.id === alt) s("abend", { ...abend, id: info.id });
    for (const k of Object.keys(z()).filter((x) => x.startsWith(`t/${alt}/note/`))) s(k.replace(alt, info.id), D.wert(z(), k));
  });
  T.einzelheiten(info.id, info).then((d) => { S.details.set(info.id, d); A.aendere((s) => s(`t/${info.id}/info`, d.info)); neuZeichnen(); }).catch(() => {});
}
async function fuelleNach() {
  if (!navigator.onLine) return;
  for (const t of D.titelListe(z()).filter((x) => x.id.startsWith("hand-") && !S.versucht.has(x.id))) {
    S.versucht.add(t.id);
    try { const f = await T.genau(t.titel, t.art); if (f && S.film !== t.id) { ersetze(t.id, f); neuZeichnen(); } } catch { S.versucht.delete(t.id); return; }
  }
}

// ---------- Heute Abend ----------
const setzeAbend = (id) => A.aendere((s) => s("abend", id && { id, von: A.ich(), am: heuteTag() }));

// ---------- Sicherung ----------
const GESICHERT = "lightsout-gesichert";
async function sichere() {
  const datei = new File([JSON.stringify(D.sicherung(z()))], `lights-out-${heuteTag()}.json`, { type: "application/json" });
  if (navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); } catch (e) { if (e.name === "AbortError") return; ladeHerunter(datei); }
  } else ladeHerunter(datei);
  localStorage.setItem(GESICHERT, heuteTag());
  if (S.blatt === "wir") { const o = blatt.scrollTop; blatt.innerHTML = BLAETTER.wir(); blatt.scrollTop = o; if (T.bereit()) zeigeDienste(); }
}
function ladeHerunter(datei) {
  const a = document.createElement("a"), u = URL.createObjectURL(datei);
  a.href = u; a.download = datei.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
}
// Fügt eine Sicherung hinzu; bei jeder Angabe gewinnt wie sonst die neuere
function spieleEin() {
  const i = S.datei = document.createElement("input");
  i.type = "file"; i.accept = ".json,application/json";
  i.onchange = async () => {
    const neu = i.files[0] && D.liesSicherung(await i.files[0].text().catch(() => ""));
    if (!neu) return melde("Das ist keine Sicherung von Lights Out");
    const n = D.titelListe(neu).length;
    A.aendere((s, zz) => { Object.assign(zz, D.fuehreZusammen(zz, neu)); });
    schliesse(); neuZeichnen(); melde(`${mehrzahl(n, "Titel", "Titel")} eingespielt`);
  };
  i.click();
}

// ---------- Wischen ----------
function wischStart() {
  if (!A.andere()) return oeffneBlatt("wir");
  const r = D.rundeVon(z(), A.ich(), A.andere());
  if (r && (!r.ichFertig || !r.alleFertig || S.gezeigt !== r.id)) return tief("wischen");
  oeffneBlatt("runde");
}
function neueRunde() {
  const { ids, rest } = D.teile(D.mische(auswahl().map((t) => t.id)));
  if (ids.length) spiele({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ids, rest, filter: S.filter, vorher: [], von: A.ich() });
}
function spieleWeiter(vorne) {
  const n = D.naechste(z(), A.ich(), A.andere(), vorne);
  if (n) spiele(n); else if (!S.blatt) oeffneBlatt("runde");
}
function spiele(runde) {
  A.aendere((s, zz) => { for (const k of Object.keys(zz)) if (k.startsWith("r/")) delete zz[k]; s("runde", runde); });
  schliesse();
  S.seite === "wischen" ? zeichne() : tief("wischen");
  plane();
}
function urteile(ja) {
  const o = $(".karte", seite), r = S.runde;
  if (!o || S.fliegt) return;
  S.fliegt = true;
  o.classList.remove("zieht");
  o.style.transform = `translate(${ja ? 130 : -130}%,40px) rotate(${ja ? 22 : -22}deg)`;
  seite.querySelectorAll(".karte").forEach((k, i) => i && k.style.setProperty("--k", i - 1));
  setTimeout(() => {
    S.fliegt = false;
    const jetzt = D.rundeVon(z(), A.ich(), A.andere());
    if (jetzt?.id === r.id) A.aendere((s) => s(`r/${r.id}/${A.ich()}`, jetzt.meine + (ja ? "1" : "0")));
    if (S.seite === "wischen") zeichne();
  }, ruhig() ? 0 : 260);
}
function ziehbar() {
  const o = $(".karte", seite);
  if (!o) return;
  const m = $(".marke", o);
  let x = null, y, d = 0, t0 = 0, ky = 0;
  const kx = feder((w) => { o.style.transform = `translate(${w}px,${ky}px) rotate(${w / 16}deg)`; }, .3);
  o.onpointerdown = (e) => { if (S.fliegt) return; x = e.clientX; y = e.clientY; t0 = e.timeStamp; o.setPointerCapture(e.pointerId); o.classList.add("zieht"); };
  o.onpointermove = (e) => {
    if (x === null) return;
    d = e.clientX - x;
    ky = (e.clientY - y) * .35; kx.zu(d, 1500, 66);
    m.innerHTML = zeichen(d > 0 ? "ok" : "x"); m.classList.toggle("ja", d > 0); m.style.opacity = Math.min(1, Math.abs(d) / 110);
  };
  const los = (e) => {
    if (x === null) return;
    x = null; kx.halt(); o.classList.remove("zieht");
    const schnell = Math.abs(d) / Math.max(1, e.timeStamp - t0) > .6 && Math.abs(d) > 30;
    if (e.type === "pointerup" && (Math.abs(d) > 90 || schnell)) urteile(d > 0); else { o.style.transform = ""; m.style.opacity = 0; }
    d = 0;
  };
  o.onpointerup = los; o.onpointercancel = los;
}

// Treffer durchwischen: die oberste Karte fliegt zur Seite und schiebt sich unter den Stapel
const stapelKarten = () => S.stapel.ids.map((id) => $(`.hand [data-id="${id}"]`, seite)).filter(Boolean);
function legeUnter(rechts) {
  const l = stapelKarten(), o = l[0];
  if (l.length < 2 || S.fliegt) return;
  S.fliegt = true;
  S.stapel.ids = [...S.stapel.ids.filter((i) => i !== o.dataset.id), o.dataset.id];
  o.classList.remove("zieht"); o.classList.add("fliegt");
  o.style.translate = `${rechts ? 118 : -118}% 14px`; o.style.setProperty("--w", `${rechts ? 16 : -16}deg`);
  const lege = (b, i) => { for (const w of platz(i, l.length).split(";")) { const [k, v] = w.split(":"); b.style.setProperty(k, v); } b.classList.toggle("fern", i >= 5); };
  l.slice(1).forEach((b, i) => { lege(b, i); if (i === 0) b.style.zIndex = l.length - 1; });
  const t = D.titelVon(z(), l[1].dataset.id);
  $(".oberster", seite).innerHTML = oberster(t); $(".licht", seite).innerHTML = plakat(t, 185);
  setTimeout(() => {
    S.fliegt = false;
    if (!o.isConnected) return;
    o.classList.remove("fliegt"); l.slice(1).forEach(lege); lege(o, l.length - 1); o.style.translate = "";
  }, ruhig() ? 0 : 230);
}
function stapelZiehbar() {
  const h = $(".hand", seite);
  if (!h || h.children.length < 2) return;
  let zug = null;
  const kx = feder((w) => { if (zug?.o) { zug.o.style.translate = `${w}px ${zug.y}px`; zug.o.style.setProperty("--w", `${zug.w + w / 16}deg`); } }, .3);
  h.onpointerdown = (e) => { const o = e.target.closest("button"); if (e.isPrimary && !e.button && o && !S.fliegt) zug = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, d: 0, y: 0 }; };
  h.onpointermove = (e) => {
    if (e.pointerId !== zug?.id) return;
    zug.d = e.clientX - zug.x0; zug.y = (e.clientY - zug.y0) * .35;
    if (!zug.o) {
      if (Math.abs(zug.d) < 8) return;
      zug.o = stapelKarten()[0]; zug.w = parseFloat(zug.o.style.getPropertyValue("--w")) || 0;
      zug.o.classList.add("zieht"); h.setPointerCapture(e.pointerId); kx.setz(0);
    }
    kx.zu(zug.d, 1500, 66);
  };
  h.onpointerup = h.onpointercancel = (e) => {
    if (e.pointerId !== zug?.id) return;
    const { o, d, w, t0 } = zug;
    kx.halt(); zug = null;
    if (!o) return;
    zugFertig(); o.classList.remove("zieht");
    if (e.type === "pointerup" && (Math.abs(d) > 80 || (Math.abs(d) > 30 && Math.abs(d) / Math.max(1, e.timeStamp - t0) > .6))) legeUnter(d > 0);
    else { o.style.translate = ""; o.style.setProperty("--w", `${w}deg`); }
  };
}

// ---------- Zufall ----------
function drehe() {
  const a = auswahl(), b = $(".band", seite), u = $(".unter", seite), tr = $(".trommel", seite), kn = seite.querySelectorAll(".fuss button");
  S.los = null; u.style.opacity = 0; kn.forEach((k) => { k.disabled = true; });
  if (!a.length) { b.innerHTML = ""; b.getAnimations().forEach((x) => x.cancel()); u.innerHTML = '<div class="t">Nichts gefunden</div>'; u.style.opacity = 1; $(".licht", seite).innerHTML = ""; return; }
  const n = Math.max(3, a.length > 1 ? 22 : 3), los = a.length > 1 && S.letztes ? D.mische(a.filter((t) => t.id !== S.letztes))[0] : D.mische(a)[0];
  const misch = D.mische(a), r = Array.from({ length: n }, (_, i) => misch[i % a.length]);
  r[n - 2] = los; S.letztes = los.id;
  const hoehe = Math.min(tr.clientHeight * .74, tr.clientWidth * .68 * 1.5), schritt = hoehe + 16, mitte = (tr.clientHeight - hoehe) / 2;
  b.innerHTML = r.map((t) => plakat(t, 342, `style="width:${hoehe / 1.5}px"`)).join("");
  $(".licht", seite).innerHTML = plakat(los, 185);
  u.innerHTML = `<div class="t">${esc(los.titel)}</div><div class="leise zahl">${eckdaten(los)}</div>`;
  b.getAnimations().forEach((x) => x.cancel());
  const l = b.animate([{ transform: `translateY(${mitte}px)`, easing: "cubic-bezier(.12,.75,.12,1)" }, { transform: `translateY(${mitte - (n - 2) * schritt - 16}px)`, offset: .86, easing: "cubic-bezier(.4,0,.3,1)" }, { transform: `translateY(${mitte - (n - 2) * schritt}px)` }], { duration: ruhig() || a.length === 1 ? 1 : 3200, fill: "forwards" });
  l.onfinish = () => { S.los = los.id; u.style.opacity = 1; kn.forEach((k) => { k.disabled = false; }); };
}

// ---------- Blätter ----------
const kopf = (t) => `<div class="titelzeile"><h2 class="t">${t}</h2><button class="rund" data-tu="zu" aria-label="Schließen">${zeichen("x")}</button></div>`;
const BLAETTER = {
  bewerten: () => { const { t, n } = S.urteil; return `${kopf("Wie war’s?")}<div class="bewertet">${plakat(t, 185)}<span class="t">${esc(t.titel)}</span></div><output class="zahl">${n ? punkte(n) : "–"}</output><div class="sterne wahl" id="sterne" role="slider" tabindex="0" aria-label="Deine Bewertung" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${n}" aria-valuetext="${punkte(n)} von 5 Sternen" style="--v:${n * 10}%"></div><button class="gross" data-tu="note" ${n ? "" : "disabled"}>Speichern</button>`; },
  neu: () => `<div class="such"><label class="feld">${zeichen("lupe")}<input id="suche" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder="Film oder Serie" aria-label="Film oder Serie suchen"></label><button class="rund" data-tu="zu" aria-label="Schließen">${zeichen("x")}</button></div><div id="funde"></div>`,
  runde: () => { const l = auswahl(), n = l.length, k = D.teile(l).ids.length, r = D.rundeVon(z(), A.ich(), A.andere()), rest = r?.alleFertig ? D.restVon(z(), r).length : 0; return `${kopf("Neue Runde")}${chips()}<button class="gross" data-tu="runde" ${n ? "" : "disabled"}>${n > k ? `Mit ${k} von ${n} starten` : n ? `Mit ${mehrzahl(n, "Titel", "Titeln")} starten` : "Kein Titel passt"}</button>${rest ? `<button class="gross still" data-tu="weiter">Letzte Runde weiter, noch ${rest}</button>` : ""}`; },
  wir: () => `${kopf("Wir zwei")}<div style="margin-top:14px"><div class="person"><i>${esc([...name(A.ich())][0]?.toUpperCase())}</i><span>${esc(name(A.ich()))}</span></div>${A.andere() ? `<div class="person"><i>${esc([...name(A.andere())][0]?.toUpperCase())}</i><span>${esc(name(A.andere()))}</span><button data-tu="platz">Platz freigeben</button></div>` : ""}</div>
    ${A.andere() ? "" : codeTeil()}
    ${farbTeil()}
    <h3>Eure Streamingdienste</h3><div id="dienste" class="dienste">${T.bereit() ? "" : '<span class="leise">Braucht den TMDB-Schlüssel</span>'}</div>
    <h3>Sicherung</h3><div class="nebeneinander"><button class="gross still" data-tu="sichern">Sichern</button><button class="gross still" data-tu="einspielen">Einspielen</button></div>${localStorage.getItem(GESICHERT) ? `<p class="hinweis">Zuletzt gesichert am ${datum(localStorage.getItem(GESICHERT), { day: "numeric", month: "long" })}</p>` : ""}
    ${T.bereit() && !S.tmdbAuf ? '<div class="person tmdb"><span>TMDB-Schlüssel</span><span class="leise">Eingetragen</span><button data-tu="tmdbauf">Ändern</button></div>' : '<h3>TMDB-Schlüssel (für Streamingdienste)</h3><label class="feld"><input id="tmdb" type="password" autocomplete="off" placeholder="Einfügen" aria-label="TMDB-Schlüssel"></label><p class="fehler" style="color:var(--leise)"></p>'}
    <div class="quellen">Lights Out ${VERSION}. This product uses the TMDB API but is not endorsed or certified by TMDB. Streamingangaben von JustWatch. Ohne Schlüssel kommen Filme aus Wikidata und Wikipedia und Serien von TVmaze (CC BY-SA).</div>`
};
function oeffneBlatt(b) {
  S.blatt = b; S.fokus = document.activeElement; S.tmdbAuf = false;
  meldung.classList.remove("an");   // ein alter Hinweis läge sonst über dem Blatt und finge Berührungen ab
  blatt.innerHTML = BLAETTER[b]();
  blatt.classList.toggle("hoch", b === "neu"); blatt.classList.add("offen"); blatt.inert = false; blatt.scrollTop = 0;
  schleier.classList.add("an");
  if (b === "neu") { $("#suche").focus({ preventScroll: true }); suche(""); }
  if (b === "wir" && T.bereit()) zeigeDienste();
}
// ---------- Bewerten ----------
const SPAETER = "lightsout-spaeter";
const spaeter = () => { try { return JSON.parse(localStorage.getItem(SPAETER)) || []; } catch { return []; } };
function bewerte(id, danach) {
  S.urteil = { t: D.titelVon(z(), id), n: meineNote(id) || 0, danach };
  oeffneBlatt("bewerten");
}
// Hat die andere Person etwas als gesehen eingetragen, wird beim Öffnen der App einmal nach der eigenen Bewertung gefragt
function frageNach() {
  if (S.blatt || !TABS.includes(S.seite) || wisch || zug || $(".flieger")) return;
  const ab = Date.now() - 14 * 864e5, nein = spaeter(), t = D.geschaute(z()).find((x) => Date.parse(x.gesehen) > ab && !meineNote(x.id) && !nein.includes(x.id));
  if (t) bewerte(t.id);
}
const sternFeder = feder((v) => $("#sterne")?.style.setProperty("--v", `${v}%`), .2);
function setzeNote(n) {
  const w = $("#sterne"), u = S.urteil;
  n = enge(n, 0, 10);
  if (!w || n === u.n) return;
  u.n = n;
  $("output", blatt).textContent = n ? punkte(n) : "–";
  w.setAttribute("aria-valuenow", n); w.setAttribute("aria-valuetext", `${punkte(n)} von 5 Sternen`);
  $('[data-tu="note"]', blatt).disabled = !n && !meineNote(u.t.id);
  sternFeder.zu(n * 10, 700, 38);
}
let sternZug = null;
const sternBei = (e) => { const r = $("#sterne").getBoundingClientRect(); setzeNote(Math.ceil((e.clientX - r.left) / r.width * 10)); };
blatt.addEventListener("pointerdown", (e) => { const w = e.target.closest("#sterne"); if (!w || !e.isPrimary) return; sternZug = e.pointerId; w.setPointerCapture(sternZug); sternFeder.setz(S.urteil.n * 10); sternBei(e); });
blatt.addEventListener("pointermove", (e) => { if (e.pointerId === sternZug) sternBei(e); });
for (const a of ["pointerup", "pointercancel"]) blatt.addEventListener(a, (e) => { if (e.pointerId === sternZug) sternZug = null; });

function schliesse() {
  if (!S.blatt) return;
  const u = S.blatt === "bewerten" && S.urteil;
  if (u && !meineNote(u.t.id)) localStorage.setItem(SPAETER, JSON.stringify([...new Set([...spaeter(), u.t.id])].slice(-300)));
  S.blatt = null; S.ersetze = null;
  document.activeElement?.blur?.();
  blatt.classList.remove("offen"); blatt.inert = true; schleier.classList.remove("an");
  neuZeichnen(); S.fokus?.isConnected && S.fokus.focus({ preventScroll: true });
  if (u) { sternZug = null; u.danach?.(); }
}

let suchNr = 0, suchUhr;
const FUNDE = new Map();
async function suche(q) {
  const nr = ++suchNr, ort = $("#funde");
  const hand = q ? `<div class="hinweis">„${esc(q)}“ selbst eintragen</div><div class="hand-ein"><button class="gross still" data-tu="hand" data-art="film">Als Film</button><button class="gross still" data-tu="hand" data-art="serie">Als Serie</button></div>` : "";
  if (!q && !T.bereit()) { ort.innerHTML = `<div class="leer">${KEGEL_KLEIN}<h2 class="t">Was wollt ihr schauen?</h2></div>`; return; }
  if (!ort.querySelector(".fund")) ort.innerHTML = '<div class="hinweis">Sucht …</div>';
  try {
    const l = await (q ? T.suche(q) : T.beliebt());
    if (nr !== suchNr || S.blatt !== "neu") return;
    l.forEach((t) => FUNDE.set(t.id, t));
    ort.innerHTML = (q ? "" : "<h3 style=\"margin-top:10px\">Gerade beliebt</h3>") + l.map((t) => {
      const da = D.titelVon(z(), t.id), drin = da?.an && !da.gesehen;
      return `<button class="fund ${drin ? "da" : ""}" data-tu="fund" data-id="${t.id}" aria-pressed="${!!drin}">${plakat(t, 185)}<span>${esc(t.titel)}<small>${[t.jahr, t.art === "serie" ? "Serie" : "Film", da?.an && da.gesehen && "schon gesehen"].filter(Boolean).join(" · ")}</small></span><i class="haken">${zeichen("ok")}</i></button>`;
    }).join("") + (l.lueckenhaft ? '<div class="hinweis">Filme laden gerade nicht. Versuch es gleich noch einmal.</div>' : q && !l.length ? '<div class="hinweis">Nichts gefunden</div>' : "") + hand;
  } catch (e) {
    if (nr === suchNr && S.blatt === "neu") ort.innerHTML = `<div class="hinweis">${e.art === "schluessel" ? "Der TMDB-Schlüssel stimmt nicht" : "Gerade keine Verbindung zur Filmsuche"}</div>${hand}`;
  }
}
async function zeigeDienste() {
  try { S.anbieter ||= await T.anbieter(); } catch { return; }
  const ort = $("#dienste"), an = D.wert(z(), "dienste") || [];
  if (ort) ort.innerHTML = S.anbieter.map((p) => `<button class="dienst ${an.includes(p.id) ? "an" : ""}" data-tu="dienst" data-id="${p.id}" aria-pressed="${an.includes(p.id)}">${p.logo ? `<img crossorigin="anonymous" src="${esc(T.bildUrl(p.logo, 92))}" alt="">` : ""}${esc(p.name)}</button>`).join("");
}

// ---------- Bedienung ----------
const FEHLER = { netz: "Keine Verbindung. Versuch es gleich noch einmal.", weg: "Diesen Code gibt es nicht.", voll: "Diese Liste ist schon zu zweit." };
async function mitNetz(knopf, f) {
  const ort = $(".fehler", seite) || $(".fehler", blatt);
  knopf.disabled = true; if (ort) ort.textContent = "";
  try { await f(); } catch (e) { if (ort) ort.textContent = FEHLER[e.art] || "Das hat nicht geklappt. Prüf den Code."; } finally { knopf.disabled = false; }
}
const TU = {
  tab: (b) => { if (S.seite === b.dataset.s) $(".seite", seite).scrollTo({ top: 0, behavior: "smooth" }); else geh(b.dataset.s, { rolle: S.rollen[b.dataset.s] }); },
  zurueck: () => history.back(),
  film: (b) => oeffne(b.dataset.id, b),
  wischen: wischStart,
  zufall: () => D.offene(z()).length ? tief("zufall") : oeffneBlatt("neu"),
  blatt: (b) => { if (S.blatt) { S.blatt = b.dataset.b; blatt.innerHTML = BLAETTER[S.blatt](); blatt.classList.toggle("hoch", S.blatt === "neu"); if (S.blatt === "wir" && T.bereit()) zeigeDienste(); } else oeffneBlatt(b.dataset.b); },
  zu: () => schliesse(),
  filter: (b) => {
    const { k } = b.dataset, w = k === "max" ? Number(b.dataset.w) : b.dataset.w;
    S.filter = { ...S.filter, [k]: S.filter[k] === w ? null : w };
    if (S.blatt === "runde") { const l = $(".quer", blatt).scrollLeft; blatt.innerHTML = BLAETTER.runde(); $(".quer", blatt).scrollLeft = l; }
    else if (S.seite === "zufall") { const c = $(".chips", seite), l = c.scrollLeft; c.outerHTML = chips(); $(".chips", seite).scrollLeft = l; drehe(); } else zeichne(true);
  },
  staffel: (b) => { S.staffel = Number(b.dataset.nr); S.frisch = false; zeichne(true); if (T.kennt(S.film)) ladeFolgen(S.film, S.staffel, true).catch(() => {}); },
  folgen: (b) => { const n = Number(b.dataset.n); S.frisch = n > D.titelVon(z(), S.film).stand; if (b.classList.contains("gross")) S.staffel = null; A.aendere((s) => s(`t/${S.film}/stand`, n)); zeichne(true); S.frisch = false; },
  gesehen: () => {
    const id = S.film, t = D.titelVon(z(), id);
    const abend = D.wert(z(), "abend"), war = abend?.id === id;
    A.aendere((s) => { s(`t/${id}/gesehen`, heuteTag()); if (war) s("abend", null); });
    zeichne(true);
    bewerte(id, () => melde(`${t.titel} ist bei Gesehen`, "Rückgängig", () => { A.aendere((s) => { s(`t/${id}/gesehen`, null); if (war) s("abend", abend); }); neuZeichnen(); }));
  },
  bewerten: (b) => bewerte(b.dataset.id || S.film),
  note: () => { const { t, n } = S.urteil; A.aendere((s) => s(`t/${t.id}/note/${A.ich()}`, n || null)); schliesse(); },
  reiter: (b) => { S.reiter = b.dataset.w; zeichne(true); $(".seite", seite).scrollTop = 0; $(".reiter", seite).style.setProperty("--r", S.reiter === "statistik" ? 1 : 0); $(".saeulen", seite)?.classList.add("waechst"); },
  zurueckliste: () => { A.aendere((s) => { s(`t/${S.film}/gesehen`, null); s(`t/${S.film}/stand`, 0); }); zeichne(true); },
  entfernen: (b) => { entferne(b.dataset.id); history.back(); },
  urteil: (b) => urteile(b.dataset.w === "1"),
  runde: neueRunde,
  weiter: () => spieleWeiter(false),
  vorne: () => spieleWeiter(true),
  abend: () => { const t = D.titelVon(z(), S.film), an = D.abendVon(z())?.id === t.id; setzeAbend(an ? null : t.id); zeichne(true); },
  abendweg: () => { const alt = D.wert(z(), "abend"); A.aendere((s) => s("abend", null)); zeichne(true); melde("Von Heute genommen", "Rückgängig", () => { A.aendere((s) => s("abend", alt)); neuZeichnen(); }); },
  tmdbauf: () => { S.tmdbAuf = true; blatt.innerHTML = BLAETTER.wir(); zeigeDienste(); $("#tmdb").focus(); },
  sichern: sichere,
  einspielen: spieleEin,
  drehen: drehe,
  nimm: () => { if (!S.los) return; setzeAbend(S.los); oeffne(S.los, null); },
  fund: (b) => {
    const t = FUNDE.get(b.dataset.id), da = D.titelVon(z(), t.id);
    if (S.ersetze) { const alt = S.ersetze; ersetze(alt, t); S.ersetze = null; S.film = t.id; history.replaceState({ s: "film", film: t.id }, ""); schliesse(); ladeFilm(t.id); return; }
    if (da?.an && !da.gesehen) { b.classList.remove("da"); entferne(t.id); } else { trageEin(t); b.classList.add("da", "frisch"); }
    b.setAttribute("aria-pressed", b.classList.contains("da"));
  },
  hand: (b) => { const titel = $("#suche").value.trim().slice(0, 120); if (!titel) return; trageEin({ id: `hand-${Date.now().toString(36)}`, art: b.dataset.art, titel, jahr: null, poster: null, min: null }); schliesse(); melde(`${titel} ist auf der Liste`); },
  zuordnen: () => { const t = D.titelVon(z(), S.film); oeffneBlatt("neu"); S.ersetze = t.id; $("#suche").value = t.titel; suche(t.titel); },
  dienst: (b) => { const id = Number(b.dataset.id), an = D.wert(z(), "dienste") || []; A.aendere((s) => s("dienste", an.includes(id) ? an.filter((x) => x !== id) : [...an, id])); b.classList.toggle("an"); b.setAttribute("aria-pressed", b.classList.contains("an")); },
  thema: (b) => { localStorage.setItem("lightsout-thema", b.dataset.thema); zeigeThema(); b.parentNode.querySelectorAll("button").forEach((x) => { x.classList.toggle("an", x === b); x.setAttribute("aria-pressed", x === b); }); },
  platz: async (b) => { if (!confirm(`${name(A.andere())} verliert den Zugang, bis der Code neu eingegeben wird. Platz freigeben?`)) return; b.disabled = true; try { await A.gibPlatzFrei(); blatt.innerHTML = BLAETTER.wir(); if (T.bereit()) zeigeDienste(); } catch { b.disabled = false; melde("Keine Verbindung"); } },
  teilen: async () => {
    const text = `Unser Code für Lights Out: ${schreibeCode(A.L.raum.code)}\n${location.origin + location.pathname}`;
    if (navigator.share) { try { await navigator.share({ text }); } catch { /* abgebrochen */ } return; }
    try { await navigator.clipboard.writeText(text); melde("Code kopiert"); } catch { melde("Bitte abschreiben"); }
  },
  "ein-weiter": () => { S.ein.name = $("#name").value.trim(); if (!S.ein.name) return $("#name").focus(); S.ein.schritt = "wahl"; zeichne(); },
  "ein-code": () => { S.ein.schritt = "code"; zeichne(); $("#code").focus(); },
  "ein-zurueck": () => { S.ein.schritt = "wahl"; zeichne(); },
  "ein-neu": (b) => mitNetz(b, async () => { await A.neueListe(S.ein.name); S.ein.schritt = "fertig"; zeichne(); }),
  "ein-bei": (b) => mitNetz(b, async () => { const c = leseCode($("#code").value); if (!c) throw new Error("code"); await A.trittBei(c, S.ein.name); los(); }),
  "ein-los": () => los()
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-tu]"); if (b && !b.disabled) TU[b.dataset.tu](b); });
schleier.addEventListener("click", () => schliesse());
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && S.blatt) schliesse();
  if (e.key === "Enter" && e.target.id === "name") TU["ein-weiter"]();
  if (e.key === "Enter" && e.target.id === "code") $('[data-tu="ein-bei"]').click();
  if (e.key === "Enter" && e.target.id === "suche") e.target.blur();
  if (e.target.id === "sterne") { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); setzeNote(S.urteil.n + d); } if (e.key === "Enter" && S.urteil.n) TU.note(); }
  if (S.seite === "wischen" && !S.blatt && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { if ($(".hand button", seite)) legeUnter(e.key === "ArrowRight"); else urteile(e.key === "ArrowRight"); }
});
document.addEventListener("input", (e) => {
  const i = e.target;
  if (i.id === "stelle") { S.schiebt = true; i.style.setProperty("--p", `${i.value / i.max * 100}%`); $("output", seite).textContent = uhr(Number(i.value)); }
  if (i.id === "suche") { clearTimeout(suchUhr); suchNr++; suchUhr = setTimeout(() => S.blatt === "neu" && suche(i.value.trim()), T.bereit() ? 250 : 450); }
});
document.addEventListener("change", async (e) => {
  const i = e.target;
  if (i.id === "stelle") { S.schiebt = false; A.aendere((s) => s(`t/${S.film}/stand`, Number(i.value))); }
  if (i.id === "gesehenam" && i.value) A.aendere((s) => s(`t/${S.film}/gesehen`, i.value > heuteTag() ? heuteTag() : i.value));
  if (i.id === "tmdb" && i.value.trim()) {
    const w = i.value.trim(), ort = $(".fehler", blatt); T.nutze(w); ort.textContent = "Prüfe …";
    try { await T.pruefe(); A.aendere((s) => s("tmdb", w)); S.tmdbAuf = false; S.details.clear(); if (S.blatt === "wir") { blatt.innerHTML = BLAETTER.wir(); zeigeDienste(); } melde("Schlüssel gespeichert"); S.versucht.clear(); fuelleNach(); } catch (f) { T.nutze(D.wert(z(), "tmdb")); ort.textContent = f.art === "schluessel" ? "Dieser Schlüssel stimmt nicht." : "Keine Verbindung zu TMDB."; }
  }
});

// ---------- Abgleich ----------
function neuZeichnen() { if (wisch?.an) { S.nachher = true; return; } if (["heute", "liste", "gesehen", "film"].includes(S.seite) && !S.schiebt && !$(".flieger")) zeichne(true); }
A.beiAenderung(() => {
  T.nutze(D.wert(z(), "tmdb"));
  if (A.lage === "voll" || A.lage === "weg") return getrennt();
  if (S.seite === "einrichten" || S.blatt === "neu") return;
  if (S.blatt === "wir" && !blatt.contains(document.activeElement)) { blatt.innerHTML = BLAETTER.wir(); if (T.bereit()) zeigeDienste(); }
  if (S.seite === "wischen") {
    const r = D.rundeVon(z(), A.ich(), A.andere()), alt = S.runde;
    if (!r || S.fliegt) return;
    if (r.id !== alt?.id || (r.alleFertig && !alt.alleFertig)) return zeichne();
    S.runde = r;
    const b = $("#ihrbalken"); if (b) b.style.width = `${r.ihre.length / r.n * 100}%`;
    return;
  }
  neuZeichnen();
});
let sagteGetrennt = false;
function getrennt() {
  if (sagteGetrennt) return;
  sagteGetrennt = true;
  if (S.blatt) schliesse();
  const n = name(A.ich());
  melde("Dieses Handy ist nicht mehr verbunden", "Neu verbinden", () => { A.vergiss(); sagteGetrennt = false; S.ein = { name: n, schritt: "wahl" }; geh("einrichten"); });
  clearTimeout(meldeUhr);
}
let takt;
function plane() {
  clearTimeout(takt);
  if (!A.L.raum || document.hidden) return;
  takt = setTimeout(async () => { await A.gleicheAb(); plane(); }, S.seite === "wischen" ? 2000 : S.seite === "heute" ? 6000 : 20000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && A.L.raum) A.gleicheAb().then(() => { plane(); frageNach(); }); else plane(); });
addEventListener("online", () => A.gleicheAb());

function los() {
  T.nutze(D.wert(z(), "tmdb"));
  S.rollen = {};
  geh("heute");
  A.gleicheAb().then(() => { frageNach(); fuelleNach(); });
}
history.replaceState(null, "");
if (A.L.raum) los(); else geh("einrichten");
if (!FIREBASE.apiKey) melde("Der Online-Speicher ist noch nicht eingerichtet");

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  // Neue Version: nur kurz nach dem Öffnen neu laden und nur, wenn nichts offen ist
  let hatte = !!navigator.serviceWorker.controller, wartet = false, seit = Date.now();
  const neu = () => { if (wartet && Date.now() - seit < 15000 && !S.blatt && TABS.includes(S.seite)) location.reload(); };
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!hatte) { hatte = true; return; } wartet = true; neu(); });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => document.addEventListener("visibilitychange", () => { if (!document.hidden) { seit = Date.now(); neu(); r.update().catch(() => {}); } })).catch(() => {});
}
navigator.storage?.persist?.();

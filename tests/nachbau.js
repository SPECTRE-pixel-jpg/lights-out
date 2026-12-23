// Nachgebautes Firebase mit denselben Regeln wie firestore.rules. beantworte(methode, url, kopf, text) -> {status, json} oder null (kein Netz)
export function neuesFirebase() {
  const fb = { n: 0, uhr: 0, raeume: new Map(), konten: new Map(), aus: false, schreiben: 0 };
  const f = (status, s = "") => ({ status, json: { error: { status: s, message: s } } });
  fb.beantworte = (methode, adresse, kopf, text) => {
    if (fb.aus) return null;
    const url = new URL(adresse);
    if (url.hostname.startsWith("identitytoolkit")) { const uid = "uid" + ++fb.n; fb.konten.set("ref-" + uid, uid); return { status: 200, json: { localId: uid, idToken: "tok-" + uid, refreshToken: "ref-" + uid, expiresIn: "3600" } }; }
    if (url.hostname.startsWith("securetoken")) { const uid = fb.konten.get(new URLSearchParams(text).get("refresh_token")); return uid ? { status: 200, json: { user_id: uid, id_token: "tok-" + uid, refresh_token: "ref-" + uid, expires_in: "3600" } } : f(400, "INVALID_REFRESH_TOKEN"); }
    const uid = (kopf.authorization || kopf.Authorization || "").replace("Bearer tok-", ""), id = url.pathname.split("/raeume/")[1], da = fb.raeume.get(id);
    const leute = (d) => d.fields.mitglieder.arrayValue.values.map((v) => v.stringValue);
    if (methode === "GET") return !da ? f(404) : leute(da).includes(uid) || leute(da).length < 2 ? { status: 200, json: da } : f(403);
    const maske = url.searchParams.getAll("updateMask.fieldPaths"), zeit = url.searchParams.get("currentDocument.updateTime"), neu = JSON.parse(text).fields;
    if (url.searchParams.get("currentDocument.exists") === "false" && da) return f(409, "ALREADY_EXISTS");
    if (zeit && (!da || da.updateTime !== zeit)) return f(400, "FAILED_PRECONDITION");
    const d = { fields: maske.length ? { ...da.fields, ...Object.fromEntries(maske.map((m) => [m, neu[m]])) } : neu }, nach = leute(d).join();
    if (!da) { if (nach !== uid) return f(403); } else {
      const vor = leute(da), mitglied = vor.includes(uid) && (nach === vor.join() || nach === uid);
      const dazu = vor.length === 1 && !vor.includes(uid) && nach === [...vor, uid].join() && d.fields.daten.stringValue === da.fields.daten.stringValue;
      if (!mitglied && !dazu) return f(403);
    }
    d.updateTime = "zeit-" + ++fb.uhr; fb.schreiben++; fb.raeume.set(id, d);
    return { status: 200, json: d };
  };
  return fb;
}

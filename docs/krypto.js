const ZEICHEN = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";   // ohne 0, O, 1, I
const b64 = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const neuerCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => ZEICHEN[b % 32]).join("");
export const schreibeCode = (code) => code.match(/.{4}/g).join("-");
// Findet den Code auch in einer ganzen Nachricht; null, wenn keiner da ist
export function leseCode(text) {
  const t = String(text).toUpperCase();
  const m = t.match(/[2-9A-HJ-NP-Z]{4}[-–\s][2-9A-HJ-NP-Z]{4}[-–\s][2-9A-HJ-NP-Z]{4}(?![A-Z0-9])/) || t.match(/(?<![A-Z0-9])[2-9A-HJ-NP-Z]{12}(?![A-Z0-9])/);
  return m ? m[0].replace(/[^A-Z0-9]/g, "") : null;
}

// Aus dem Code werden Raumkennung und Schlüssel; der Code selbst verlässt das Handy nie
export async function ausCode(code) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"]);
  const roh = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode("lights-out/v1"), iterations: 310000 }, k, 384));
  return { id: [...roh.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join(""), schluessel: b64(roh.slice(16)) };
}

const aes = (schluessel, zweck) => crypto.subtle.importKey("raw", bytes(schluessel), "AES-GCM", false, [zweck]);
export async function verschluessele(schluessel, objekt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const geheim = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(schluessel, "encrypt"), new TextEncoder().encode(JSON.stringify(objekt)));
  return { iv: b64(iv), daten: b64(new Uint8Array(geheim)) };
}
// Wirft bei falschem Schlüssel oder veränderten Daten
export async function entschluessele(schluessel, { iv, daten }) {
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(iv) }, await aes(schluessel, "decrypt"), bytes(daten))));
}

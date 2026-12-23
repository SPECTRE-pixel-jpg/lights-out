// Baut die Offline-App nach docs/ (GitHub Pages: Branch main, Ordner /docs). Aufruf: npm run build
import fs from "node:fs";
import crypto from "node:crypto";
import { chromium } from "playwright";

const DATEIEN = ["index.html", "stil.css", "app.js", "daten.js", "krypto.js", "wolke.js", "abgleich.js", "tmdb.js", "frei.js", "quelle.js", "konfig.js"];
fs.rmSync("docs", { recursive: true, force: true });
fs.mkdirSync("docs/icons", { recursive: true });
for (const d of DATEIEN) fs.copyFileSync("src/" + d, "docs/" + d);

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
const seite = await browser.newPage(), svg = fs.readFileSync("src/symbol.svg", "utf8");
for (const g of [180, 192, 512]) {
  await seite.setViewportSize({ width: g, height: g });
  await seite.setContent(`<style>body{margin:0}svg{display:block;width:${g}px;height:${g}px}</style>${svg}`);
  await seite.screenshot({ path: `docs/icons/icon-${g}.png` });
}
await browser.close();

fs.writeFileSync("docs/manifest.webmanifest", JSON.stringify({ name: "Lights Out", short_name: "Lights Out", lang: "de", start_url: "./", scope: "./", display: "standalone", orientation: "portrait", background_color: "#070d1d", theme_color: "#070d1d", icons: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }] }, null, 2) + "\n");
fs.writeFileSync("docs/.nojekyll", "");
const alle = [...DATEIEN, "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"], vorlage = fs.readFileSync("src/sw-vorlage.js", "utf8");
const h = crypto.createHash("sha256").update(vorlage);
for (const d of alle) h.update(d).update(fs.readFileSync("docs/" + d));
const version = "lightsout-v-" + h.digest("hex").slice(0, 12);
fs.writeFileSync("docs/sw.js", `const VERSION = "${version}";\nconst DATEIEN = ${JSON.stringify(["./", ...alle.map((d) => "./" + d)])};\n${vorlage}`);
console.log("Gebaut: " + version);

const fs = require("fs"), path = require("path"), esbuild = require("esbuild");
const dir = __dirname, app = require("./app.json"), S = require("./screens.json");
const carbon = "data:image/jpeg;base64," + fs.readFileSync("/home/user/Trainingsplan/assets/carbon.jpg").toString("base64");
const opt = { bundle: true, minify: true, format: "iife", write: false, target: "es2020", legalComments: "none" };
const worker = esbuild.buildSync({ ...opt, entryPoints: [path.join(dir, "src/glitter-worker.js")] }).outputFiles[0].text;
const js = esbuild.buildSync({ ...opt, entryPoints: [path.join(dir, "src/app3.js")],
  define: { "process.env.NODE_ENV": '"production"', __GLITTER_WORKER__: JSON.stringify(worker) } }).outputFiles[0].text;
const css = app.css.replace(/url\('assets\/carbon\.jpg'\)/g, `url('${carbon}')`);
const probeCss = fs.readFileSync(path.join(dir, "src/probe3.css"), "utf8");
const safe = (s) => s.replace(/<\/script/gi, "<\\/script");
const off = (h) => h.replace('class="view is-active"', 'class="view"');
const sheet = `<dialog id="probe-sheet" class="sheet" aria-labelledby="probe-title"><div class="sheet-grip" aria-hidden="true"></div><div class="dlg-inner">
<h2 id="probe-title">Probe</h2>
<div class="probe-row"><p>Beim Speichern</p><div class="probe-seg">
<button type="button" data-opt="finish" data-val="sparks" aria-pressed="true">Funken</button>
<button type="button" data-opt="finish" data-val="off" aria-pressed="false">Aus</button></div></div>
<div class="probe-row"><p>Was ausprobieren</p><ul class="probe-list">
<li>Kachel <b>Total Body</b> antippen, unten links zurück zur Übersicht</li>
<li>Gewicht tippen, <b>▼ ● ▲</b> wählen, dann <b>Check</b> rechts</li>
<li><b>Check</b> ohne Tendenz: Halten wird gewählt</li>
<li><b>Stoppuhr</b>: kurz = Start/Stopp, lang = Zeit einstellen</li>
<li><b>⇄</b> rechts im Kartenkopf: Übung tauschen</li>
<li><b>Einheit speichern</b> unten</li>
<li><b>Fortschritt</b> (Übersicht): Zeitraum wechseln</li>
</ul></div>
<div class="probe-foot"><button type="button" class="btn-line" id="probe-reset">Zurücksetzen</button><button type="button" class="btn-primary" id="probe-close">Fertig</button></div>
</div></dialog>`;
const html = `<!DOCTYPE html>
<html lang="de" class="has-vt">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Animationen Probe 3</title>
<style>${css}</style>
<style>${probeCss}</style>
</head>
<body class="has-carbon is-overview">
${S.header}
<main id="main">
${off(S.overview)}
${off(S.total)}
${off(S.progress)}
</main>
${S.tabbar}
${S.restDialog}
${S.swapDialog}
<button type="button" id="probe-btn">Probe</button>
${sheet}
<script>${safe(js)}</script>
</body>
</html>`;
fs.writeFileSync(path.join(dir, "index.html"), html);
console.log("index.html", (html.length / 1024).toFixed(0) + " KB, js " + (js.length / 1024).toFixed(0) + " KB");

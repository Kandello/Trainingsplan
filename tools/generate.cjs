// Keep the deployable app self-contained. No runtime bundler or module downloads.
const fs = require('node:fs'),
  crypto = require('node:crypto'),
  vm = require('node:vm');
const assert = require('node:assert/strict');
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const hash = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 12);
const context = { window: {} };
vm.runInNewContext(read('firebase-config.js'), context);
const config = context.window.FIREBASE_CONFIG;
assert.equal(config.projectId, 'minmax-workouttracker');
for (const key of ['apiKey', 'authDomain', 'appId']) assert.equal(typeof config[key], 'string');
const { transformSync } = require('esbuild');
const used = new Set();
let html = read('src/index.template.html').replace(/\{\{([^{}\n]+)\}\}/g, (_, name) => {
  assert(!used.has(name), 'Duplicate source ' + name);
  used.add(name);
  if (name === 'firebase') return JSON.stringify(config, null, 2);
  assert(/^(src|tools)\/[\w-]+\.(js|css)$/.test(name), 'Invalid source ' + name);
  // The fragments share a lexical scope. Preserve every identifier and declaration.
  // Keep the plan literal, bootstrap and SDK import readable for the fixture loaders.
  const source = read(name).trimEnd();
  if (!name.endsWith('.js') || ['src/navigation.js', 'src/plans.js', 'src/sync.js'].includes(name))
    return source;
  const { code } = transformSync(source, {
    sourcefile: name,
    loader: 'js',
    target: 'esnext',
    charset: 'utf8',
    minifyWhitespace: true,
    treeShaking: false,
    lineLimit: 180,
    legalComments: 'inline',
  });
  return '/* ' + name + ' */\n' + code.trimEnd();
});
for (const f of fs
  .readdirSync('src')
  .filter((f) => /\.(css|js)$/.test(f))
  .map((f) => 'src/' + f)
  .concat(['firebase', 'tools/account-storage.js', 'tools/template-format.js', 'tools/studio-ui.js'])) {
  assert(used.has(f), 'Missing source ' + f);
}
const catalogue = read('studio-data.js').split('// Pure plan generator')[0];
assert(catalogue.endsWith(';\n') && catalogue.includes('var catalogue='));
const studio =
  catalogue + read('tools/studio-engine.js') + '\n})(typeof window!=="undefined"?window:globalThis);\n';
let sw = read('sw.js');
for (const file of ['firebase-config.js', 'vendor/firebase.js', 'vendor/number-flow.js', 'glitter.js']) {
  const pattern = new RegExp(file.replaceAll('.', '\\.') + '\\?v=[a-f0-9]+', 'g');
  const version = file + '?v=' + hash(fs.readFileSync(file));
  html = html.replace(pattern, version);
  sw = sw.replace(pattern, version);
  assert(html.includes(version) && sw.includes(version), 'Missing asset ' + file);
}
new vm.Script(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
new vm.Script(studio);
const cachePattern = /const CACHE = "trainingsplan-v[\w-]+";/;
assert(cachePattern.test(sw));
sw = sw.replace(
  cachePattern,
  'const CACHE = "trainingsplan-v' + hash(html + studio + sw.replace(cachePattern, '')) + '";',
);
for (const [file, out] of Object.entries({ 'studio-data.js': studio, 'index.html': html, 'sw.js': sw })) {
  if (read(file) === out) continue;
  if (process.argv.includes('--check')) throw Error(file + ' differs. Run node tools/generate.cjs');
  fs.writeFileSync(file, out);
}

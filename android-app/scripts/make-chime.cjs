// Erzeugt res/raw/rest_chime.wav: derselbe Zwei-Ton-Klang wie chime() in index.html
// (784 Hz ab 0 s, 1047 Hz ab 0,16 s, je 0,45 s, 20 ms Anschwellen, dann abklingend).
// Aufruf: node scripts/make-chime.cjs [Spitzenpegel 0..1, Standard 0.45]
const fs = require('node:fs'), path = require('node:path');
const RATE = 44100, PEAK = Number(process.argv[2] || 0.45);
if (!(PEAK > 0 && PEAK <= 1)) throw new Error('Pegel muss zwischen 0 und 1 liegen');
const notes = [[784, 0], [1047, 0.16]], LEN = 0.45, RISE = 0.02, FLOOR = 0.0001;
const total = Math.ceil((0.16 + LEN + 0.05) * RATE), mix = new Float64Array(total);
for (const [freq, start] of notes) {
  const from = Math.round(start * RATE), n = Math.round(LEN * RATE);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    // Exponentielle Rampen wie exponentialRampToValueAtTime im Web-Klang.
    const env = t < RISE ? FLOOR * Math.pow(1 / FLOOR, t / RISE)
      : t < 0.42 ? Math.pow(FLOOR, (t - RISE) / (0.42 - RISE)) : FLOOR;
    mix[from + i] += env * Math.sin(2 * Math.PI * freq * t);
  }
}
let max = 0; for (const v of mix) max = Math.max(max, Math.abs(v));
const data = Buffer.alloc(total * 2);
for (let i = 0; i < total; i++) data.writeInt16LE(Math.round(mix[i] / max * PEAK * 32767), i * 2);
const head = Buffer.alloc(44);
head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
head.write('data', 36); head.writeUInt32LE(data.length, 40);
const out = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res', 'raw', 'rest_chime.wav');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([head, data]));
console.log('rest_chime.wav: ' + (total / RATE).toFixed(2) + ' s, Spitze ' + PEAK);

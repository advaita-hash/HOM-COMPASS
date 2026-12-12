// The score: 10 s at 120 BPM in D major, synthesised here. Writes score.wav and beats.json.
//   node music.mjs <out dir>
// Happiness cues (Juslin & Sloboda): moderately fast steady tempo, major mode, consonant,
// bright soft attacks, staccato plucks; arousal builds from the pad alone to plucks + bass
// when the features arrive, then resolves on the tonic with the call to action.
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
const SR = 44100, DUR = 10, BPM = 120, BEAT = 60 / BPM;
const N = SR * DUR;
const L = new Float32Array(N), R = new Float32Array(N);
const hz = (m) => 440 * 2 ** ((m - 69) / 12); // MIDI note -> Hz
const NOTE = { D2: 38, A1: 33, B1: 35, G1: 31, D3: 50, E3: 52, Fs3: 54, G3: 55, A3: 57, B3: 59, Cs4: 61, D4: 62, E4: 64, Fs4: 66, A4: 69, B4: 71,
  D5: 74, E5: 76, Fs5: 78, A5: 81, D6: 86 };

// mono voice into the stereo bus, with a pan (-1 left .. 1 right)
function add(at, dur, gain, pan, sample) {
  const i0 = Math.floor(at * SR), n = Math.floor(dur * SR);
  const gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n && i0 + i < N; i++) {
    if (i0 + i < 0) continue;
    const v = sample(i / SR);
    L[i0 + i] += v * gl; R[i0 + i] += v * gr;
  }
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d)); // soft attack, exponential decay

// pad: chord per 2 s bar, slow attack and release, three detuned sines per note
const BARS = [['D3', 'Fs3', 'A3'], ['B3', 'D3', 'Fs3'], ['G3', 'B3', 'D4'], ['A3', 'Cs4', 'E4'], ['D3', 'Fs3', 'A3', 'D4']];
BARS.forEach((chord, b) => chord.forEach((n, k) => {
  const f = hz(NOTE[n]);
  add(b * 2, 2.4, 0.06, (k - 1) * 0.4, (t) => {
    const a = Math.min(1, t / 0.35) * (t > 2 ? Math.max(0, 1 - (t - 2) / 0.4) : 1);
    return a * (Math.sin(2 * Math.PI * f * t) + 0.6 * Math.sin(2 * Math.PI * f * 1.003 * t) + 0.6 * Math.sin(2 * Math.PI * f * 0.997 * t) + 0.15 * Math.sin(4 * Math.PI * f * t)) / 2.35;
  });
}));

// bass: chord root on beats 1 and 3, from bar 2 (the features)
const ROOTS = ['D2', 'B1', 'G1', 'A1', 'D2'];
for (let b = 1; b < 5; b++) for (const beat of [0, 2]) {
  const f = hz(NOTE[ROOTS[b]]);
  add(b * 2 + beat * BEAT, 0.9, 0.22, 0, (t) => env(t, 0.012, 0.28) * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)));
}

// plucks: staccato eighth-note arpeggio of the chord an octave up, bars 2-4
const tri = (x) => 2 * Math.abs(2 * (x - Math.floor(x + 0.5))) - 1;
for (let b = 1; b < 4; b++) {
  const chord = BARS[b].map((n) => NOTE[n] + 12);
  for (let e = 0; e < 8; e++) {
    const f = hz(chord[[0, 1, 2, 1][e % 4]]);
    add(b * 2 + e * BEAT / 2, 0.3, 0.045, e % 2 ? 0.35 : -0.35, (t) => env(t, 0.004, 0.07) * tri(f * t));
  }
}

// soft kick on beats 1 and 3, bars 2-4
for (let b = 1; b < 4; b++) for (const beat of [0, 2]) {
  add(b * 2 + beat * BEAT, 0.25, 0.35, 0, (t) => env(t, 0.002, 0.06) * Math.sin(2 * Math.PI * (50 + 70 * Math.exp(-t * 30)) * t));
}

// bells: a bright, soft sine with a quiet inharmonic partial (no startle: 5 ms attack)
const bell = (at, m, gain, pan = 0) => {
  const f = hz(m);
  add(at, 1.6, gain, pan, (t) => env(t, 0.005, 0.45) * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 6)));
};
const HITS = [];
const hit = (at, what) => HITS.push({ at, what });
bell(0, NOTE.D5, 0.16); hit(0, 'Premium');
bell(0.5, NOTE.A5, 0.16); hit(0.5, 'is free.');
[NOTE.D5, NOTE.E5, NOTE.Fs5, NOTE.A5].forEach((m, i) => { bell(2.5 + i, m, 0.15, 0.3); hit(2.5 + i, `card ${i + 1}`); });
// week ticks: short woody clicks rising with the fill
[NOTE.A4, NOTE.B4, NOTE.Cs4 + 12, NOTE.D5].forEach((m, i) => {
  const at = 7 + i * BEAT, f = hz(m + 12);
  add(at, 0.12, 0.12, -0.2, (t) => env(t, 0.001, 0.025) * Math.sin(2 * Math.PI * f * t));
  hit(at, `week ${i + 1}`);
});
// call to action: a quick D major strum, the resolution
[NOTE.D5, NOTE.Fs5, NOTE.A5, NOTE.D6].forEach((m, i) => bell(9 + i * 0.03, m, 0.11, -0.3 + i * 0.2));
hit(9, 'call to action');

// master: gentle fade at the very end, soft clip, 16-bit stereo WAV
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  const t = i / SR, fade = t > DUR - 0.5 ? (DUR - t) / 0.5 : 1;
  for (const [ch, x] of [[0, L[i]], [1, R[i]]]) buf.writeInt16LE(Math.round(Math.tanh(x * fade) * 32000), 44 + i * 4 + ch * 2);
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'score.wav'), buf);
fs.writeFileSync(path.join(out, 'beats.json'), JSON.stringify({ bpm: BPM, beats: Array.from({ length: DUR / BEAT }, (_, i) => i * BEAT), hits: HITS }, null, 1));
// every hit sits on the grid
for (const h of HITS) if (Math.abs(h.at / BEAT - Math.round(h.at / BEAT)) > 1e-9) throw new Error(`off the beat: ${h.what} at ${h.at}`);
console.log(`score.wav ${DUR}s, ${HITS.length} hits on the beat grid`);

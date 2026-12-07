import { compile, freqOf, nextTune, passesOf, tuneOf, tuneScene, type Compiled, type Scene, type TuneId, type TunePick } from './logic/music';

// Plays the tunes one after another. A timer looks a little ahead and books notes on the audio clock, so timing stays
// exact even when the page is busy. A tune goes round for a minute or two, then a short pause, then the next one
// (nextTune picks it); a new scene or a new pick crossfades straight away.

let noiseBuf: AudioBuffer | undefined;
export function noise(c: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

const AHEAD = 0.2; // seconds booked ahead
const TICK = 50; // ms between bookings
const FADE = 0.7;
const GAP = 1.2; // seconds of quiet between a tune ending and the next
const LEAD_VOL = 0.035;
const BASS_VOL = 0.05;

// left: loops still to play, this one included.
type Playing = { id: TuneId; song: Compiled; out: GainNode; step: number; next: number; timer: number; left: number };
let now: Playing | undefined;
let last: TuneId | undefined; // so music that comes back (the app shown again) carries on with the same tune
let want: { scene: Scene; pick: TunePick } = { scene: 'plain', pick: 'scene' };
let io: { c: AudioContext; bus: AudioNode } | undefined;
const songs = new Map<TuneId, Compiled>();

function tone(c: AudioContext, out: AudioNode, wave: OscillatorType, midi: number, t: number, dur: number, vol: number) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = wave;
  osc.frequency.value = freqOf(midi);
  const v = wave === 'square' ? vol * 0.7 : vol; // square is the loudest-sounding wave
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.01);
  g.gain.linearRampToValueAtTime(v * 0.6, t + Math.min(0.15, dur / 2));
  g.gain.setValueAtTime(v * 0.6, t + dur - 0.03);
  g.gain.linearRampToValueAtTime(0, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.01);
}

export function drum(c: AudioContext, out: AudioNode, kind: 'k' | 's' | 'h', t: number, vol = 1) {
  const g = c.createGain();
  g.connect(out);
  if (kind === 'k') {
    const osc = c.createOscillator();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.18 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.16);
    return;
  }
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = kind === 's' ? 1500 : 7000;
  const len = kind === 's' ? 0.12 : 0.04;
  g.gain.setValueAtTime((kind === 's' ? 0.07 : 0.03) * vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(f).connect(g);
  src.start(t, Math.random() * 0.5);
  src.stop(t + len + 0.01);
}

// Whether a tune suits what's wanted: with FOLLOW SCENE it has to be one of the scene's two.
const fits = (id: TuneId) => (want.pick === 'scene' ? tuneScene(id) === want.scene : want.pick === 'shuffle' || id === want.pick);

function book(p: Playing) {
  const { c } = io!;
  const { song } = p;
  while (p.next < c.currentTime + AHEAD) {
    for (const e of song.lead[p.step]) tone(c, p.out, song.track.lead.wave, e.midi, p.next, e.len * song.stepSec, LEAD_VOL);
    for (const e of song.bass[p.step]) tone(c, p.out, song.track.bass.wave, e.midi, p.next, e.len * song.stepSec, BASS_VOL);
    for (const k of song.drums[p.step]) drum(c, p.out, k, p.next);
    p.next += song.stepSec;
    p.step = (p.step + 1) % song.steps;
    if (p.step > 0 || --p.left > 0) continue;
    // The last loop is booked: hand over to the next tune after a pause. One tune on repeat just goes round again.
    const id = nextTune(want.pick, want.scene, p.id, Math.random);
    if (id === p.id) {
      p.left = passesOf(song);
      continue;
    }
    clearInterval(p.timer);
    const end = p.next;
    setTimeout(() => p.out.disconnect(), (end - c.currentTime + 0.5) * 1000);
    return begin(id, end + GAP, false);
  }
}

// Starts a tune at audio time at, fading it in when it cuts in over another.
function begin(id: TuneId, at: number, fade: boolean) {
  const { c, bus } = io!;
  if (!songs.has(id)) songs.set(id, compile(tuneOf(id)));
  const song = songs.get(id)!;
  const out = c.createGain();
  if (fade) {
    out.gain.setValueAtTime(0, c.currentTime);
    out.gain.linearRampToValueAtTime(1, c.currentTime + FADE);
  }
  out.connect(bus);
  const p: Playing = { id, song, out, step: 0, next: at, timer: 0, left: passesOf(song) };
  p.timer = window.setInterval(() => book(p), TICK);
  now = p;
  last = id;
  book(p);
  // Tells NOW PLAYING, once the tune can be heard.
  setTimeout(() => now === p && document.dispatchEvent(new CustomEvent('tune', { detail: id })), Math.max(0, (at - c.currentTime) * 1000));
}

function fadeOut(c: AudioContext, p: Playing) {
  clearInterval(p.timer);
  p.out.gain.cancelScheduledValues(c.currentTime);
  p.out.gain.setValueAtTime(p.out.gain.value, c.currentTime);
  p.out.gain.linearRampToValueAtTime(0, c.currentTime + FADE);
  setTimeout(() => p.out.disconnect(), FADE * 1000 + 300); // notes already booked play out under the fade
}

// Plays what suits the scene and the TUNES pick; a tune that still suits them keeps playing where it is.
export function startMusic(c: AudioContext, bus: AudioNode, scene: Scene, pick: TunePick) {
  io = { c, bus };
  want = { scene, pick };
  if (now && fits(now.id)) return;
  if (now) fadeOut(c, now);
  begin(!now && last && fits(last) ? last : nextTune(pick, scene, now?.id ?? last, Math.random), c.currentTime + 0.05, true);
}

// NEXT: on to the next tune now.
export function skipTune() {
  if (!now || !io) return;
  const id = nextTune(want.pick, want.scene, now.id, Math.random);
  if (id === now.id) return;
  fadeOut(io.c, now);
  begin(id, io.c.currentTime + 0.05, true);
}

export function stopMusic(c: AudioContext | undefined) {
  if (now && c) fadeOut(c, now);
  now = undefined;
}

export const musicPlaying = () => now?.id;

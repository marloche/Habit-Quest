import { describe, expect, it } from 'vitest';
import { B_SIDES, compile, freqOf, loopSeconds, midiOf, nextTune, passesOf, scaleOf, STEPS, tokens, TRACKS, TUNES, tuneOf, tuneScene, type TuneId } from './music';
import { BGS } from './scene';

const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

describe('note names', () => {
  it('turn into MIDI numbers and pitches', () => {
    expect(midiOf('A4')).toBe(69);
    expect(midiOf('C4')).toBe(60);
    expect(midiOf('F#5')).toBe(78);
    expect(midiOf('Bb3')).toBe(58);
    expect(midiOf('-')).toBeUndefined();
    expect(freqOf(69)).toBe(440);
    expect([...scaleOf('A minor')].sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect([...scaleOf('G harmonic-minor')].sort((a, b) => a - b)).toEqual([0, 2, 3, 6, 7, 9, 10]);
  });
});

describe('scene tunes', () => {
  it('give every scene two tunes, each with its own name', () => {
    for (const b of BGS.filter((x) => x !== 'auto')) {
      expect(TRACKS[b], b).toBeDefined();
      expect(B_SIDES[b], b).toBeDefined();
    }
    expect(TUNES).toHaveLength(2 * (BGS.length - 1));
    const names = TUNES.map((id) => tuneOf(id).name);
    expect(new Set(names).size).toBe(names.length);
  });
  for (const id of TUNES) {
    const t = tuneOf(id);
    it(`${id}: parts fit their section, notes are real, in key and in range, and the loop is long enough`, () => {
      const scale = scaleOf(t.key);
      const voices = [['lead', t.lead.parts, 48, 96], ['bass', t.bass.parts, 24, 60]] as const;
      for (const [name, parts, lo, hi] of voices) {
        expect(parts.A, `${id} ${name} needs an A part`).toBeDefined();
        for (const [sec, text] of Object.entries(parts)) {
          const toks = tokens(text);
          expect(STEPS % toks.length, `${id} ${name} ${sec}: ${toks.length} steps`).toBe(0);
          for (const tok of toks) {
            if (tok === '-' || tok === '.') continue;
            const m = midiOf(tok);
            expect(m, `${id} ${name} ${sec}: "${tok}"`).toBeDefined();
            expect(scale.has(m! % 12), `${id} ${name} ${sec}: ${tok} not in ${t.key}`).toBe(true);
            expect(m! >= lo && m! <= hi, `${id} ${name}: ${tok} out of range`).toBe(true);
          }
        }
      }
      for (const [sec, text] of Object.entries(t.drums ?? {})) {
        const toks = tokens(text);
        expect(STEPS % toks.length, `${id} drums ${sec}`).toBe(0);
        expect(toks.every((x) => ['k', 's', 'h', '.'].includes(x)), `${id} drums ${sec}`).toBe(true);
      }
      expect(t.bpm >= 60 && t.bpm <= 180).toBe(true);
      const c = compile(t);
      expect(loopSeconds(c), id).toBeGreaterThanOrEqual(20);
      expect(c.lead.flat().length).toBeGreaterThan(8);
      expect(passesOf(c) * loopSeconds(c), `${id} plays about 1.5 minutes`).toBeGreaterThanOrEqual(60);
      expect(passesOf(c) * loopSeconds(c), `${id} plays about 1.5 minutes`).toBeLessThanOrEqual(130);
    });
  }
  it('hold notes across "-" and stop them at rests', () => {
    const c = compile({ ...TRACKS.plain, form: 'A', lead: { wave: 'square', parts: { A: 'C5 - - . D5 . E5 - | C5 . . . . . . .' } } });
    expect(c.lead[0][0].len).toBe(3);
    expect(c.lead[4][0].len).toBe(1);
    expect(c.lead[6][0].len).toBe(2);
    expect(c.lead[16][0].midi).toBe(72); // the 16-step part repeats to fill the section
  });
});

describe('the next tune', () => {
  const rnd = seeded(5);
  it('FOLLOW SCENE: the scene\'s two tunes take turns, and a new scene starts on its first', () => {
    expect(nextTune('scene', 'castle', undefined, rnd)).toBe('castle:1');
    expect(nextTune('scene', 'castle', 'castle:1', rnd)).toBe('castle:2');
    expect(nextTune('scene', 'castle', 'castle:2', rnd)).toBe('castle:1');
    expect(nextTune('scene', 'shrine', 'castle:1', rnd)).toBe('shrine:1');
    expect(tuneScene('graveyard:2')).toBe('graveyard');
    expect(tuneOf('harbor:2')).toBe(B_SIDES.harbor);
    expect(tuneOf('harbor:1')).toBe(TRACKS.harbor);
  });
  it('ONE TUNE stays on its tune, whatever the scene', () => {
    expect(nextTune('lair:2', 'forest', 'lair:2', rnd)).toBe('lair:2');
    expect(nextTune('lair:2', 'forest', undefined, rnd)).toBe('lair:2');
  });
  it('SHUFFLE ALL never plays the same tune twice in a row, and gets round them all', () => {
    let last: TuneId | undefined;
    const seen = new Set<TuneId>();
    for (let i = 0; i < 2000; i++) {
      const id = nextTune('shuffle', 'castle', last, rnd);
      expect(id).not.toBe(last);
      expect(TUNES).toContain(id);
      seen.add(id);
      last = id;
    }
    expect(seen.size).toBe(TUNES.length);
  });
});

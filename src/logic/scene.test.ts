import { describe, expect, it } from 'vitest';
import { BGS, cyclePool, DAY_FROM, DAY_SCENES, display, NIGHT_SCENES, sceneFor, tickOf, type Cycle } from './scene';

const AUTO: Cycle = { off: [], every: 'day', shuffle: false, dayNight: true };

describe('background scene', () => {
  it('the default cycle is the village by day and the castle at night, and a picked scene just shows', () => {
    expect(sceneFor('auto', AUTO, 6, 0)).toBe('castle');
    expect(sceneFor('auto', AUTO, 7, 0)).toBe('forest');
    expect(sceneFor('auto', AUTO, 18, 0)).toBe('forest');
    expect(sceneFor('auto', AUTO, 19, 0)).toBe('castle');
    expect(sceneFor('hell', AUTO, 12, 5)).toBe('hell');
  });
  it('turns to the next scene each period, and between them the day and night lists hold every scene once', () => {
    expect(sceneFor('auto', AUTO, 12, 1)).toBe(DAY_SCENES[1]);
    expect(sceneFor('auto', AUTO, 22, 3)).toBe(NIGHT_SCENES[3]);
    expect(sceneFor('auto', AUTO, 12, DAY_SCENES.length)).toBe(DAY_SCENES[0]);
    expect(sceneFor('auto', AUTO, 12, -1)).toBe(DAY_SCENES[DAY_SCENES.length - 1]);
    const pooled = [...DAY_SCENES, ...NIGHT_SCENES];
    expect(new Set(pooled).size).toBe(pooled.length);
    expect(pooled.sort()).toEqual(BGS.filter((b) => b !== 'auto' && b !== 'plain').sort());
  });
  it('skips scenes taken out of the cycle', () => {
    const c = { ...AUTO, off: [DAY_SCENES[0], DAY_SCENES[2]] };
    const days = Array.from({ length: 12 }, (_, t) => sceneFor('auto', c, 12, t));
    expect(days).not.toContain(DAY_SCENES[0]);
    expect(days).not.toContain(DAY_SCENES[2]);
    expect(new Set(days).size).toBe(DAY_SCENES.length - 2);
  });
  it('with DAY & NIGHT off, every scene in the cycle takes turns at any hour', () => {
    const c = { ...AUTO, dayNight: false };
    expect(cyclePool(c, 12)).toEqual([...DAY_SCENES, ...NIGHT_SCENES]);
    expect(cyclePool(c, 2)).toEqual(cyclePool(c, 12));
  });
  it('when the cycle has no scene for this half of the day, the others fill in, and an empty cycle uses them all', () => {
    const nightOnly = { ...AUTO, off: [...DAY_SCENES] };
    expect(cyclePool(nightOnly, 12)).toEqual(NIGHT_SCENES);
    expect(cyclePool({ ...AUTO, off: [...DAY_SCENES, ...NIGHT_SCENES] }, 12)).toEqual(DAY_SCENES);
    expect(cyclePool({ ...AUTO, dayNight: false, off: [...DAY_SCENES, ...NIGHT_SCENES] }, 12)).toEqual([...DAY_SCENES, ...NIGHT_SCENES]);
  });
  it('SHUFFLE shows every scene once a round, in a new order each round, with no scene twice in a row', () => {
    const c = { ...AUTO, shuffle: true, dayNight: false };
    const n = cyclePool(c, 12).length;
    const run = Array.from({ length: n * 6 }, (_, t) => sceneFor('auto', c, 12, t));
    for (let r = 0; r < 6; r++) expect(new Set(run.slice(r * n, r * n + n)).size).toBe(n);
    for (let t = 1; t < run.length; t++) expect(run[t], `tick ${t}`).not.toBe(run[t - 1]);
    expect(run.slice(0, n)).not.toEqual(run.slice(n, 2 * n));
    expect(run.slice(0, n)).not.toEqual(cyclePool(c, 12));
    expect(sceneFor('auto', c, 12, 7)).toBe(run[7]); // the same tick always gives the same scene
  });
  it('counts periods by opens or by the clock, with a day starting at DAY_FROM', () => {
    expect(tickOf('open', 123456789, 42)).toBe(42);
    const at = (d: number, h: number, m = 0) => Date.UTC(1970, 0, 1 + d, h, m);
    expect(tickOf('15m', at(0, 0, 14), 0)).toBe(0);
    expect(tickOf('15m', at(0, 0, 15), 0)).toBe(1);
    expect(tickOf('hour', at(1, 3), 0)).toBe(27);
    expect(tickOf('day', at(10, DAY_FROM), 0)).toBe(10);
    expect(tickOf('day', at(11, 2), 0)).toBe(10); // 2 am is still the night before
    expect(tickOf('day', at(10, DAY_FROM) - 1, 0)).toBe(9);
  });
  it('fills in defaults, with animation off when reduced motion is asked for', () => {
    const s = { rolloverHour: 4, muted: false };
    expect(display(s, false)).toEqual({ bg: 'auto', strength: 2, anim: true, bossArt: true, cycle: AUTO });
    expect(display(s, true).anim).toBe(false);
    expect(display({ ...s, bgAnim: true }, true).anim).toBe(true);
    expect(display({ ...s, cycleOff: ['hell'], cycleEvery: 'hour', cycleShuffle: true, cycleDayNight: false }, false).cycle)
      .toEqual({ off: ['hell'], every: 'hour', shuffle: true, dayNight: false });
  });
});

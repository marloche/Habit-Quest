import type { Bg, Every, Settings } from './types';

export type Scene = Exclude<Bg, 'auto'>; // 'auto' is the CYCLE setting, not a scene
export type Painted = Exclude<Scene, 'plain'>;

export const BGS: Bg[] = ['auto', 'castle', 'dungeon', 'forest', 'hell', 'plain', 'snow', 'harbor', 'grove', 'desert', 'aurora', 'lair', 'storm', 'isles',
  'shrine', 'mushroom', 'ruins', 'farm', 'festival', 'cavern', 'tower', 'graveyard'];
export const BG_NAMES: Partial<Record<Bg, string>> = {
  forest: 'VILLAGE', snow: 'FROST PASS', grove: 'GROVE', lair: 'DRAGON LAIR', isles: 'SKY ISLES',
  shrine: 'BLOSSOM SHRINE', mushroom: 'MUSHROOM WOOD', ruins: 'SUNKEN RUINS', farm: 'HARVEST FARM',
  festival: 'LANTERN FESTIVAL', cavern: 'CRYSTAL CAVERN', tower: 'STARFALL TOWER', graveyard: 'HAUNTED GRAVEYARD',
};
export const bgName = (b: Bg) => BG_NAMES[b] ?? b.toUpperCase();
// Every painted scene is a day scene or a night scene. The cycle walks them in this order, mixed so that scenes next
// to each other look different.
export const DAY_SCENES: Painted[] = ['forest', 'harbor', 'shrine', 'desert', 'mushroom', 'snow', 'ruins', 'farm', 'isles'];
export const NIGHT_SCENES: Painted[] = ['castle', 'festival', 'aurora', 'graveyard', 'grove', 'cavern', 'storm', 'lair', 'tower', 'dungeon', 'hell'];
export const DAY_FROM = 7;
export const NIGHT_FROM = 19;

export const EVERY: Every[] = ['open', '15m', 'hour', 'day'];
export type Cycle = { off: Painted[]; every: Every; shuffle: boolean; dayNight: boolean };

const isDay = (hour: number) => hour >= DAY_FROM && hour < NIGHT_FROM;

// The scenes taking turns right now: the ones in the cycle, and with DAY & NIGHT on only this half of the day's (if the
// cycle has none of those, the others fill in). Never empty: a cycle with nothing in it uses every scene.
export function cyclePool(c: Cycle, hour: number): Painted[] {
  const all = [...DAY_SCENES, ...NIGHT_SCENES];
  const on = all.filter((b) => !c.off.includes(b));
  const pool = on.length ? on : all;
  if (!c.dayNight) return pool;
  const half = pool.filter((b) => (isDay(hour) ? DAY_SCENES : NIGHT_SCENES).includes(b));
  return half.length ? half : pool;
}

// The cycle's period count: opens so far, or clock slots of 15 minutes, an hour, or a day. A day starts at DAY_FROM,
// so a night keeps its scene past midnight. localMs: local time as milliseconds since 1970.
export function tickOf(every: Every, localMs: number, opens: number): number {
  if (every === 'open') return opens;
  const span = { '15m': 9e5, hour: 36e5, day: 864e5 }[every];
  return Math.floor((localMs - (every === 'day' ? DAY_FROM * 36e5 : 0)) / span);
}

// mulberry32: the same shuffle every time for the same round.
const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

// SHUFFLE deals the pool in a new order each round, so every scene shows once per round; a round never starts with
// the scene the one before ended on.
function dealt(pool: Painted[], round: number): Painted[] {
  const deal = (r: number) => {
    const rnd = seeded(r * 7919 + 13);
    const a = [...pool];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const a = deal(round);
  if (a.length > 2 && a[0] === deal(round - 1)[a.length - 1]) [a[0], a[1]] = [a[1], a[0]];
  return a;
}

// The scene to show: the one picked, or the cycle's turn for this period (tick, from tickOf).
export function sceneFor(bg: Bg, c: Cycle, hour: number, tick: number): Scene {
  if (bg !== 'auto') return bg;
  const pool = cyclePool(c, hour);
  const n = pool.length;
  const i = ((tick % n) + n) % n;
  return c.shuffle && n > 2 ? dealt(pool, Math.floor(tick / n))[i] : pool[i];
}

// Display settings with their defaults filled in; animation starts off when the device asks for reduced motion.
// The cycle starts as the old AUTO: every scene, a new one each day, in order, day scenes by day.
export const display = (s: Settings, reducedMotion: boolean) => ({
  bg: s.bg ?? 'auto',
  strength: s.bgStrength ?? 2,
  anim: s.bgAnim ?? !reducedMotion,
  bossArt: s.bossArt ?? true,
  cycle: { off: s.cycleOff ?? [], every: s.cycleEvery ?? 'day', shuffle: s.cycleShuffle ?? false, dayNight: s.cycleDayNight ?? true } as Cycle,
});

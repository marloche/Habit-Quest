import { describe, expect, it } from 'vitest';
import { backupAge, fresh, parseState } from './store';
import { emptyWardrobe } from './logic/items';
import type { State } from './logic/types';

describe('backupAge', () => {
  const s = (log: object, lastBackup?: string) => ({ v: 6, settings: { rolloverHour: 4, muted: false, lastBackup }, habits: [], log, wardrobe: emptyWardrobe(), journal: {}, focus: {}, epics: [] }) as State;
  it('is undefined while there is nothing to back up', () => {
    expect(backupAge(s({}), '2026-11-03')).toBeUndefined();
  });
  it('is Infinity when never backed up, else days since', () => {
    expect(backupAge(s({ '2026-11-01': {} }), '2026-11-03')).toBe(Infinity);
    expect(backupAge(s({ '2026-11-01': {} }, '2026-10-25'), '2026-11-03')).toBe(9);
  });
});

const epic = {
  id: 'e1', name: 'Run a 5K', icon: 'heart', color: 3, why: 'Feel strong', due: '2027-01-01', created: '2026-11-01', guardian: 2,
  by: 'links', target: 24, links: ['abc-1'], status: 'active', main: true,
  chapters: [{ name: 'First run', at: 1, note: 'Sore legs' }, { name: '5K day' }],
};

const good = {
  v: 6,
  settings: { rolloverHour: 4, muted: false, wakeLock: true },
  habits: [{ id: 'abc-1', name: 'Read', icon: 'book', schedule: { kind: 'daily' }, created: '2026-11-01', focus: 20 }],
  log: { '2026-11-01': { 'abc-1': 'full' } },
  wardrobe: {
    owned: { 'leaf-crown': { day: '2026-11-01', paid: 60 }, halo: { day: '2026-11-02', paid: 0 } },
    worn: { hat: 'leaf-crown' },
    opened: { 'b-2026-10-26': { day: '2026-11-02', item: 'halo' }, 'm-2026-11-01-abc-1': { day: '2026-11-02', gold: 80 } },
  },
  journal: { '2026-11-01': { mood: 4, text: 'Good run' }, '2026-11-02': { mood: 2 } },
  focus: { '2026-11-01': 20 },
  epics: [epic],
};

describe('parseState', () => {
  it('round-trips a valid save exactly', () => {
    const text = JSON.stringify(good);
    expect(JSON.stringify(parseState(text))).toBe(text);
  });
  it('rejects ids that could break out of HTML attributes', () => {
    const evil = { ...good, habits: [{ ...good.habits[0], id: 'x"><img src=x onerror=alert(1)>' }] };
    expect(() => parseState(JSON.stringify(evil))).toThrow();
  });
  it('rejects schedules and settings the renderer would crash on', () => {
    const habit = (schedule: object) => ({ ...good, habits: [{ ...good.habits[0], schedule }] });
    expect(() => parseState(JSON.stringify(habit({ kind: 'days' })))).toThrow();
    expect(() => parseState(JSON.stringify(habit({ kind: 'days', days: [] })))).toThrow();
    expect(() => parseState(JSON.stringify(habit({ kind: 'days', days: [1, 9] })))).toThrow();
    expect(() => parseState(JSON.stringify(habit({ kind: 'weekly', times: 0 })))).toThrow();
    expect(() => parseState(JSON.stringify(habit({ kind: 'weekly', times: '3' })))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, settings: { rolloverHour: 4 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, habits: [{ ...good.habits[0], archived: 'soon' }] }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, habits: [{ ...good.habits[0], icon: 3 }] }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, log: { '2026-11-01': null } }))).toThrow();
  });
  it('accepts every schedule kind and optional fields', () => {
    const habits = [
      { ...good.habits[0], id: 'a', schedule: { kind: 'days', days: [0, 6] }, tiny: '1 page', archived: '2026-11-02' },
      { ...good.habits[0], id: 'b', schedule: { kind: 'weekly', times: 3 } },
      { ...good.habits[0], id: 'c', schedule: { kind: 'once', day: '2026-11-06' } },
    ];
    const s = { ...good, habits, lastOpened: '2026-11-02', settings: { ...good.settings, lastBackup: '2026-11-01' } };
    expect(() => parseState(JSON.stringify(s))).not.toThrow();
    expect(() => parseState(JSON.stringify({ ...good, habits: [{ ...good.habits[0], schedule: { kind: 'once', day: 'friday' } }] }))).toThrow();
  });
  it('migrates v1-v5 saves to v6 with an empty wardrobe, journal, focus and epics, touching nothing else', () => {
    const { wardrobe, journal, focus, epics: _, ...old } = good;
    const want = { ...old, v: 6, wardrobe: emptyWardrobe(), journal: {}, focus: {}, epics: [] };
    expect(parseState(JSON.stringify({ ...old, v: 1 }))).toEqual(want);
    expect(parseState(JSON.stringify({ ...old, v: 2 }))).toEqual(want);
    expect(parseState(JSON.stringify({ ...old, v: 3, wardrobe }))).toEqual({ ...want, wardrobe });
    expect(parseState(JSON.stringify({ ...old, v: 4, wardrobe, journal }))).toEqual({ ...want, wardrobe, journal });
    expect(parseState(JSON.stringify({ ...old, v: 5, wardrobe, journal, focus }))).toEqual({ ...want, wardrobe, journal, focus });
    expect(() => parseState(JSON.stringify({ ...good, v: 7 }))).toThrow();
  });
  it('rejects broken epics', () => {
    const e = (patch: object) => JSON.stringify({ ...good, epics: [{ ...epic, ...patch }] });
    expect(() => parseState(JSON.stringify({ ...good, epics: undefined }))).toThrow();
    expect(() => parseState(e({ id: '"><b>' }))).toThrow();
    expect(() => parseState(e({ name: '' }))).toThrow();
    expect(() => parseState(e({ icon: '<svg>' }))).toThrow();
    expect(() => parseState(e({ color: 8 }))).toThrow();
    expect(() => parseState(e({ guardian: 12 }))).toThrow();
    expect(() => parseState(e({ by: 'vibes' }))).toThrow();
    expect(() => parseState(e({ target: 0 }))).toThrow();
    expect(() => parseState(e({ by: 'chapters' }))).toThrow(); // chapters mode has no target
    expect(() => parseState(e({ status: 'won' }))).toThrow();
    expect(() => parseState(e({ logs: { '2026-11-01': -3 } }))).toThrow();
    expect(() => parseState(e({ chapters: [{ name: 'x'.repeat(41) }] }))).toThrow();
    expect(() => parseState(e({ chapters: Array(13).fill({ name: 'c' }) }))).toThrow();
    expect(() => parseState(e({ chapters: [{ name: 'c', done: 'soon' }] }))).toThrow();
  });
  it('accepts every epic kind', () => {
    const epics = [
      { ...epic, id: 'a', by: 'count', target: 12.5, unit: 'km', logs: { '2026-11-01': 2.5 }, links: undefined },
      { ...epic, id: 'b', by: 'chapters', target: undefined, links: undefined, status: 'retired', ended: '2026-11-03', chapters: [{ name: 'Kitchen', done: '2026-11-02' }] },
      { ...epic, id: 'c', status: 'inn', main: false },
    ];
    expect(parseState(JSON.stringify({ ...good, epics })).epics).toEqual(JSON.parse(JSON.stringify(epics)));
  });
  it('rejects broken focus minutes, quest timers and wake settings', () => {
    expect(() => parseState(JSON.stringify({ ...good, focus: undefined }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, focus: { '2026-11-01': -1 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, focus: { '2026-11-01': 2000 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, habits: [{ ...good.habits[0], focus: 0 }] }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, habits: [{ ...good.habits[0], focus: 181 }] }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, settings: { ...good.settings, wakeLock: 'yes' } }))).toThrow();
  });
  it('rejects a broken journal', () => {
    const j = (journal: unknown) => JSON.stringify({ ...good, journal });
    expect(() => parseState(j(undefined))).toThrow();
    expect(() => parseState(j({ '2026-11-01': { mood: 6 } }))).toThrow();
    expect(() => parseState(j({ '2026-11-01': { text: 'no mood' } }))).toThrow();
    expect(() => parseState(j({ today: { mood: 3 } }))).toThrow();
    expect(() => parseState(j({ '2026-11-01': { mood: 3, text: 'x'.repeat(141) } }))).toThrow();
  });
  it('keeps Keep entries and rejects broken ones', () => {
    const e = (n: number) => ({ id: `e${n}`, at: '2026-11-01T21:05', text: 'By candlelight.' });
    const j = (entries: unknown) => JSON.stringify({ ...good, journal: { '2026-11-01': { mood: 4, entries } } });
    expect(parseState(j([e(1), e(2)])).journal['2026-11-01'].entries).toHaveLength(2);
    expect(() => parseState(j(Array.from({ length: 100 }, (_, i) => e(i))))).not.toThrow(); // two devices' worth, merged
    expect(() => parseState(j(Array.from({ length: 101 }, (_, i) => e(i))))).toThrow();
    expect(() => parseState(j([e(1), e(1)]))).toThrow(); // ids must be unique
    expect(() => parseState(j([{ ...e(1), at: '2026-11-01 21:05' }]))).toThrow();
    expect(() => parseState(j([{ ...e(1), text: 'x'.repeat(10_001) }]))).toThrow();
    expect(() => parseState(j([{ ...e(1), id: 'bad id!' }]))).toThrow();
    expect(() => parseState(j('lots'))).toThrow();
  });
  it('rejects a broken wardrobe', () => {
    const w = (wardrobe: object) => JSON.stringify({ ...good, wardrobe: { ...good.wardrobe, ...wardrobe } });
    expect(() => parseState(JSON.stringify({ ...good, wardrobe: undefined }))).toThrow();
    expect(() => parseState(w({ owned: { cat: { day: '2026-11-01', paid: -5 } } }))).toThrow();
    expect(() => parseState(w({ worn: { shoes: 'cat' } }))).toThrow();
    expect(() => parseState(w({ worn: { hat: '"><b>' } }))).toThrow();
    expect(() => parseState(w({ opened: { x: { day: 'today' } } }))).toThrow();
  });
  it('rejects unknown marks, bad dates and other files', () => {
    expect(() => parseState(JSON.stringify({ ...good, log: { '2026-11-01': { 'abc-1': 'cheat' } } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...good, log: { yesterday: {} } }))).toThrow();
    expect(() => parseState('{"hello":"world"}')).toThrow();
    expect(() => parseState('not json')).toThrow();
  });
});

describe('fresh', () => {
  it('starts with no quests and keeps the settings passed in (NEW GAME), as a valid save', () => {
    const s = fresh({ rolloverHour: 6, muted: true, wakeLock: true });
    expect(s.habits).toEqual([]);
    expect(s.settings).toEqual({ rolloverHour: 6, muted: true, wakeLock: true });
    expect(parseState(JSON.stringify(s))).toEqual(s);
  });
});

describe('hero look in the save', () => {
  const base = fresh();
  it('is optional: a v5 save without one loads unchanged', () => {
    expect(parseState(JSON.stringify(base)).look).toBeUndefined();
  });
  it('survives export and import', () => {
    const s = { ...base, look: { skin: 5, style: 3, hair: 7, outfit: 6 } };
    expect(parseState(JSON.stringify(s, null, 1)).look).toEqual(s.look);
  });
  it('keeps an outfit shape, and still loads a look saved before shapes existed', () => {
    const s = { ...base, look: { skin: 0, style: 0, hair: 0, outfit: 0, garb: 10 } };
    expect(parseState(JSON.stringify(s)).look).toEqual(s.look);
  });
  it('rejects a look with a part out of range or missing', () => {
    expect(() => parseState(JSON.stringify({ ...base, look: { skin: 9, style: 0, hair: 0, outfit: 0 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...base, look: { skin: 0, style: 0, hair: 0 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...base, look: { skin: 0, style: 0, hair: 0, outfit: 0, garb: 99 } }))).toThrow();
  });
  it('keeps the new hair, face options and name', () => {
    const s = { ...base, look: { skin: 0, style: 21, hair: 0, outfit: 0, eye: 7, beard: 4, mark: 3, face: 3, name: 'Marlo' } };
    expect(parseState(JSON.stringify(s)).look).toEqual(s.look);
  });
  it('rejects a bad face option or name', () => {
    const ok = { skin: 0, style: 0, hair: 0, outfit: 0 };
    for (const bad of [{ style: 22 }, { eye: 8 }, { beard: 5 }, { mark: 4 }, { face: 4 }, { name: '' }, { name: 'A'.repeat(13) }, { name: ' Marlo' }, { name: 7 }])
      expect(() => parseState(JSON.stringify({ ...base, look: { ...ok, ...bad } })), JSON.stringify(bad)).toThrow();
  });
  it('loads a save wearing wings from the cape slot, moved to the wings slot', () => {
    const s = { ...base, wardrobe: { ...base.wardrobe, owned: { 'feather-cape': { day: '2026-11-04', paid: 380 } }, worn: { cape: 'feather-cape' } } };
    expect(parseState(JSON.stringify(s)).wardrobe.worn).toEqual({ wings: 'feather-cape' });
    expect(parseState(JSON.stringify({ ...s, wardrobe: { ...s.wardrobe, worn: { wings: 'fairy-wings' } } })).wardrobe.worn).toEqual({ wings: 'fairy-wings' });
  });
  it('round-trips worn armor', () => {
    const s = { ...base, wardrobe: { ...base.wardrobe, owned: { chainmail: { day: '2026-11-04', paid: 220 } }, worn: { armor: 'chainmail' } } };
    expect(parseState(JSON.stringify(s)).wardrobe).toEqual(s.wardrobe);
  });
});

describe('display settings in the save', () => {
  const base = fresh();
  it('round-trip and are checked', () => {
    const s = { ...base, settings: { ...base.settings, bg: 'hell', bgStrength: 3, bgAnim: false, bossArt: false } } as State;
    expect(parseState(JSON.stringify(s)).settings).toEqual(s.settings);
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, bg: 'moon' } }))).toThrow();
    expect(parseState(JSON.stringify({ ...base, settings: { ...base.settings, bg: 'aurora' } })).settings.bg).toBe('aurora'); // scenes added later load too
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, bgStrength: 4 } }))).toThrow();
  });
  it('the scene cycle round-trips and is checked', () => {
    const cycle = { cycleOff: ['hell', 'storm'], cycleEvery: '15m', cycleShuffle: true, cycleDayNight: false };
    const s = { ...base, settings: { ...base.settings, ...cycle } } as State;
    expect(parseState(JSON.stringify(s)).settings).toEqual(s.settings);
    const bad = (x: object) => () => parseState(JSON.stringify({ ...base, settings: { ...base.settings, ...x } }));
    expect(bad({ cycleOff: ['plain'] })).toThrow(); // PLAIN isn't a scene to cycle
    expect(bad({ cycleOff: 'hell' })).toThrow();
    expect(bad({ cycleEvery: '5m' })).toThrow();
    expect(bad({ cycleShuffle: 'yes' })).toThrow();
  });
  it('the TUNES pick round-trips and is checked', () => {
    for (const tune of ['scene', 'shuffle', 'castle:2', 'graveyard:1']) {
      const s = { ...base, settings: { ...base.settings, tune } } as State;
      expect(parseState(JSON.stringify(s)).settings.tune).toBe(tune);
    }
    const bad = (tune: unknown) => () => parseState(JSON.stringify({ ...base, settings: { ...base.settings, tune } }));
    expect(bad('castle:3')).toThrow();
    expect(bad('moon:1')).toThrow();
    expect(bad('auto:1')).toThrow();
    expect(bad(2)).toThrow();
  });
  it('sound settings round-trip and are checked', () => {
    const s = { ...base, settings: { ...base.settings, sfxVol: 1, music: true, musicVol: 3, ambience: false, ambVol: 1 } } as State;
    expect(parseState(JSON.stringify(s)).settings).toEqual(s.settings);
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, musicVol: 0 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, ambVol: 4 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, sfxVol: 2.5 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, music: 'yes' } }))).toThrow();
    const p = { ...base, settings: { ...base.settings, sfxPct: 0, musicPct: 100, ambPct: 37 } } as State;
    expect(parseState(JSON.stringify(p)).settings).toEqual(p.settings);
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, musicPct: 101 } }))).toThrow();
    expect(() => parseState(JSON.stringify({ ...base, settings: { ...base.settings, ambPct: 12.5 } }))).toThrow();
  });
});

export type Schedule =
  | { kind: 'daily' }
  | { kind: 'days'; days: number[] } // 0 = Sunday
  // `times` checks in each block of `every` weeks (1 when unset; 2-4 for, say, bedsheets every 2 weeks).
  // Blocks line up on `from`, a Monday (the creation week when unset).
  | { kind: 'weekly'; times: number; every?: number; from?: string }
  | { kind: 'once'; day: string }; // a planned one-off quest, on that day only

export type Habit = {
  id: string;
  name: string;
  icon: string;
  tiny?: string;
  schedule: Schedule;
  created: string; // day key
  archived?: string; // day key; not due from this day on
  focus?: number; // focus timer length in minutes; finishing it checks the quest
};

export type Mark = 'full' | 'tiny';
export type Log = Record<string, Record<string, Mark>>; // day key -> habit id -> mark

export type Bg = 'auto' | 'castle' | 'dungeon' | 'forest' | 'hell' | 'plain'
  | 'snow' | 'harbor' | 'grove' | 'desert' | 'aurora' | 'lair' | 'storm' | 'isles'
  | 'shrine' | 'mushroom' | 'ruins' | 'farm' | 'festival' | 'cavern' | 'tower' | 'graveyard';

// A scene's first or second tune, e.g. 'castle:2'. ONE TUNE saves it: only ever add, never rename.
export type TuneId = `${Exclude<Bg, 'auto'>}:${1 | 2}`;

// How often the scene cycle moves on: each time the app opens, or every 15 minutes, hour or day.
export type Every = 'open' | '15m' | 'hour' | 'day';

// Display fields are optional; scene.ts fills in the defaults.
export type Settings = {
  rolloverHour: number; muted: boolean; lastBackup?: string; wakeLock?: boolean;
  bg?: Bg; bgStrength?: number; bgAnim?: boolean; bossArt?: boolean;
  // The CYCLE background (bg 'auto'): scenes taken out of it, how often it changes, shuffled or in order, and whether
  // day scenes keep to the day and night scenes to the night.
  cycleOff?: Exclude<Bg, 'auto' | 'plain'>[]; cycleEvery?: Every; cycleShuffle?: boolean; cycleDayNight?: boolean;
  music?: boolean; ambience?: boolean;
  tune?: 'scene' | 'shuffle' | TuneId; // TUNES: FOLLOW SCENE (the default), SHUFFLE ALL, or one tune on repeat
  sfxPct?: number; musicPct?: number; ambPct?: number; // volume sliders, 0-100
  sfxVol?: number; musicVol?: number; ambVol?: number; // the old LOW / MEDIUM / HIGH (1-3); a slider replaces it once moved
};

export type Slot = 'hat' | 'armor' | 'weapon' | 'cape' | 'wings' | 'pet';

// What you bought (and the price you paid, so retuning prices never rewrites the past),
// what you wear, and which chests you've opened with what came out.
export type Wardrobe = {
  owned: Record<string, { day: string; paid: number }>;
  worn: Partial<Record<Slot, string>>;
  opened: Record<string, { day: string; gold?: number; item?: string }>;
};

export type Mood = 1 | 2 | 3 | 4 | 5; // awful, low, ok, good, great
// One writing session in the Keep. at: local time it was begun, 'YYYY-MM-DDTHH:MM'; it never changes on edit.
export type Entry = { id: string; at: string; text: string };
// Per day: the mood (needed before anything is written), the day in a word, and the entries. Saves from before
// the Keep have no entries; older apps ignore the field, so no version bump.
export type JournalDay = { mood: Mood; text?: string; entries?: Entry[] };
export type Journal = Record<string, JournalDay>; // day key -> the day's page

export type Focus = Record<string, number>; // day key -> minutes focused

// Hero appearance, each part an index into the lists in look.ts. Optional: a save without one draws the classic hero.
// garb: the outfit's shape (GARBS); eye / beard / mark / face: face options. All optional because looks saved
// before them have none, and draw the first of each. name: the hero's name, shown as "NAME THE RANK".
export type Look = { skin: number; style: number; hair: number; outfit: number; garb?: number; eye?: number; beard?: number; mark?: number; face?: number; name?: string };
export type LookPart = Exclude<keyof Look, 'name'>;

// A long-term goal. Progress is worked out like everything else: from ticked chapters, logged amounts, or the
// log of linked quests from the epic's start. "Finished" is never stored, so unticking can take it back.
// at: the amount (count / links) that reaches this chapter; missing means evenly spaced. done: day ticked (chapters mode).
// about: what this step means, written ahead (optional); note: a line written after reaching it.
export type Chapter = { name: string; at?: number; done?: string; note?: string; about?: string };
export type EpicBy = 'chapters' | 'count' | 'links';
export type Epic = {
  id: string; name: string; icon: string; color: number; // color: index into EPIC_COLORS
  why?: string; due?: string; created: string;
  guardian: number; // index into the boss LADDER
  by: EpicBy; target?: number; unit?: string; links?: string[];
  logs?: Record<string, number>; // day key -> amount logged that day (count mode)
  chapters: Chapter[];
  status: 'active' | 'inn' | 'retired'; main?: boolean;
  ended?: string; // day it was retired; progress after it doesn't count
};

export type State = { v: 6; settings: Settings; habits: Habit[]; log: Log; wardrobe: Wardrobe; journal: Journal; focus: Focus; epics: Epic[]; look?: Look; lastOpened?: string };

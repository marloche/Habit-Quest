import { daysBetween, weekday } from './logic/day';
import { emptyWardrobe, fixWorn, SLOTS } from './logic/items';
import { FOCUS_MAX } from './logic/focus';
import { ENTRIES_MAX, ENTRY_MAX, JOURNAL_MAX, STAMP } from './logic/journal';
import { CORE, PARTS, validName } from './logic/look';
import { TUNES } from './logic/music';
import { BGS, DAY_SCENES, EVERY, NIGHT_SCENES } from './logic/scene';
import { ABOUT_MAX, AMOUNT_MAX, CHAPTERS_MAX, EPIC_COLORS, GUARDIANS, NAME_MAX, NOTE_MAX, UNIT_MAX, WHY_MAX } from './logic/epic';
import type { Settings, State } from './logic/types';

export const KEY = 'habit-quest';

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// A clean slate: no quests yet, so the app opens on the welcome goal picker. NEW GAME keeps your settings.
export function fresh(settings: Settings = { rolloverHour: 4, muted: false }): State {
  return {
    v: 6,
    settings,
    habits: [],
    log: {},
    wardrobe: emptyWardrobe(),
    journal: {},
    focus: {},
    epics: [],
  };
}

const isDay = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const isInt = (x: unknown, min: number, max: number) => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const optional = (x: unknown, check: (v: unknown) => boolean) => x === undefined || check(x);

function validSchedule(s: any) {
  if (s?.kind === 'daily') return true;
  if (s?.kind === 'days') return Array.isArray(s.days) && s.days.length > 0 && s.days.every((d: unknown) => isInt(d, 0, 6));
  if (s?.kind === 'weekly') return isInt(s.times, 1, 7) && optional(s.every, (e) => isInt(e, 2, 4)) && optional(s.from, (d) => isDay(d) && weekday(d as string) === 1);
  if (s?.kind === 'once') return isDay(s.day);
  return false;
}

const isId = (x: unknown) => typeof x === 'string' && /^[\w-]{1,80}$/.test(x);
const isRecord = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x);
const entriesOk = (x: unknown, ok: (k: string, v: any) => boolean) => isRecord(x) && Object.entries(x as object).every(([k, v]) => ok(k, v));

const validWardrobe = (w: any) =>
  isRecord(w) &&
  entriesOk(w.owned, (k, v) => isId(k) && isRecord(v) && isDay(v.day) && isInt(v.paid, 0, 1e6)) &&
  entriesOk(w.worn, (k, v) => (SLOTS as string[]).includes(k) && isId(v)) &&
  entriesOk(w.opened, (k, v) => isId(k) && isRecord(v) && isDay(v.day) && optional(v.gold, (g) => isInt(g, 0, 1e6)) && optional(v.item, isId));

const validEntry = (e: any) => isRecord(e) && isId(e.id) && typeof e.at === 'string' && STAMP.test(e.at) && typeof e.text === 'string' && e.text.length <= ENTRY_MAX;
// Ids must be unique within a day: sync merges entries by id. Each device seals at most ENTRIES_MAX a day,
// so two devices merged can hold twice that; a save that merged must still load.
const validEntries = (es: unknown) =>
  Array.isArray(es) && es.length <= 2 * ENTRIES_MAX &&es.every(validEntry) && new Set(es.map((e) => e.id)).size === es.length;

const validJournal = (j: unknown) =>
  entriesOk(j, (k, v) => isDay(k) && isRecord(v) && isInt(v.mood, 1, 5) && optional(v.text, (t) => typeof t === 'string' && t.length <= JOURNAL_MAX) &&
    optional(v.entries, validEntries));

const validHabit = (h: any) =>
  /^[\w-]{1,40}$/.test(h?.id) && typeof h.name === 'string' && typeof h.icon === 'string' && isDay(h.created) &&
  optional(h.archived, isDay) && optional(h.tiny, (t) => typeof t === 'string') && validSchedule(h.schedule) &&
  optional(h.focus, (m) => isInt(m, 1, FOCUS_MAX));

// Parts added later (garb, the face options) may be missing: older looks draw the first of each.
const validLook = (l: any) =>
  isRecord(l) && Object.entries(PARTS).every(([k, n]) => (!(k in CORE) && l[k] === undefined) || isInt(l[k], 0, n - 1)) && optional(l.name, validName);

const validFocus = (f: unknown) => entriesOk(f, (k, v) => isDay(k) && isInt(v, 0, 1440));

const isText = (max: number) => (t: unknown) => typeof t === 'string' && t.length <= max;
const isNum = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const validChapter = (c: any) =>
  isRecord(c) && isText(NAME_MAX)(c.name) && optional(c.at, (n) => isNum(n, 1, AMOUNT_MAX)) && optional(c.done, isDay) && optional(c.note, isText(NOTE_MAX)) && optional(c.about, isText(ABOUT_MAX));
const validEpic = (e: any) =>
  isRecord(e) && isId(e.id) && isText(NAME_MAX)(e.name) && e.name.length > 0 && isId(e.icon) && isInt(e.color, 0, EPIC_COLORS.length - 1) &&
  optional(e.why, isText(WHY_MAX)) && optional(e.due, isDay) && isDay(e.created) && isInt(e.guardian, 0, GUARDIANS - 1) &&
  ['chapters', 'count', 'links'].includes(e.by) && (e.by === 'chapters' ? e.target === undefined : isNum(e.target, 1, AMOUNT_MAX)) &&
  optional(e.unit, isText(UNIT_MAX)) && optional(e.links, (l) => Array.isArray(l) && l.every(isId)) &&
  optional(e.logs, (lg) => entriesOk(lg, (k, v) => isDay(k) && isNum(v, 0, AMOUNT_MAX))) &&
  Array.isArray(e.chapters) && e.chapters.length <= CHAPTERS_MAX && e.chapters.every(validChapter) &&
  ['active', 'inn', 'retired'].includes(e.status) && optional(e.main, (b) => typeof b === 'boolean') && optional(e.ended, isDay);

// Trust boundary: imported files and old saves go through here. Anything the renderer reads must be checked,
// because an invalid save is stored before the first render and would crash every launch after.
export function parseState(text: string): State {
  const x = JSON.parse(text);
  const s = x?.settings;
  const ok =
    x && isInt(x.v, 1, 6) &&
    (x.v < 3 || validWardrobe(x.wardrobe)) && (x.v < 4 || validJournal(x.journal)) && (x.v < 5 || validFocus(x.focus)) &&
    (x.v < 6 || (Array.isArray(x.epics) && x.epics.every(validEpic))) &&
    s && isInt(s.rolloverHour, 0, 23) && typeof s.muted === 'boolean' && optional(s.lastBackup, isDay) &&
    [s.wakeLock, s.bgAnim, s.bossArt, s.music, s.ambience, s.cycleShuffle, s.cycleDayNight].every((b) => optional(b, (v) => typeof v === 'boolean')) &&
    optional(s.bg, (b) => (BGS as unknown[]).includes(b)) && optional(s.bgStrength, (n) => isInt(n, 1, 3)) &&
    optional(s.cycleOff, (l) => Array.isArray(l) && l.every((b) => ([...DAY_SCENES, ...NIGHT_SCENES] as unknown[]).includes(b))) &&
    optional(s.cycleEvery, (e) => (EVERY as unknown[]).includes(e)) &&
    optional(s.tune, (v) => v === 'scene' || v === 'shuffle' || (TUNES as unknown[]).includes(v)) &&
    optional(s.sfxVol, (n) => isInt(n, 1, 3)) && optional(s.musicVol, (n) => isInt(n, 1, 3)) && optional(s.ambVol, (n) => isInt(n, 1, 3)) &&
    [s.sfxPct, s.musicPct, s.ambPct].every((p) => optional(p, (n) => isInt(n, 0, 100))) &&
    optional(x.lastOpened, isDay) && optional(x.look, validLook) &&
    Array.isArray(x.habits) && x.habits.every(validHabit) &&
    x.log && typeof x.log === 'object' && !Array.isArray(x.log) &&
    Object.entries(x.log).every(([d, marks]) => isDay(d) && marks && typeof marks === 'object' &&
      Object.values(marks).every((m) => m === 'full' || m === 'tiny'));
  if (!ok) throw new Error('Not a Habit Quest save file');
  // v1 -> v2 added planned quests (old data is valid as is); v2 -> v3 added the wardrobe; v3 -> v4 the journal;
  // v4 -> v5 focus minutes; v5 -> v6 epic quests. Optional fields (quest timers, the wake setting, the hero's look) need no version bump.
  if (x.v < 3) x.wardrobe = emptyWardrobe();
  if (x.v < 4) x.journal = {};
  if (x.v < 5) x.focus = {};
  if (x.v < 6) x.epics = [];
  x.wardrobe.worn = fixWorn(x.wardrobe.worn);
  x.v = 6;
  return x as State;
}

export function load(): State {
  const raw = localStorage.getItem(KEY);
  if (!raw) return fresh();
  try {
    return parseState(raw);
  } catch {
    // Never silently overwrite a save we can't read: park it for manual recovery.
    localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw);
    return fresh();
  }
}

// afterSave: sync listens here, so every save on this device gets synced.
export const afterSave: { fn?: () => void } = {};
export const save = (s: State) => {
  localStorage.setItem(KEY, JSON.stringify(s));
  afterSave.fn?.();
};

export const BACKUP_DAYS = 7;

// Days since the last export, or undefined if there's nothing worth backing up yet.
export function backupAge(s: State, today: string): number | undefined {
  if (!Object.keys(s.log).length) return undefined;
  return s.settings.lastBackup ? daysBetween(s.settings.lastBackup, today) : Infinity;
}

export async function exportFile(s: State, today: string) {
  const file = new File([JSON.stringify(s, null, 1)], `Habit-Quest-${today}.json`, { type: 'application/json' });
  // iPhone home-screen apps handle the share sheet (Save to Files) better than downloads. Desktops download: Chrome
  // and Edge on Windows can share files too, but that opens the Windows Share window and no file lands on disk.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

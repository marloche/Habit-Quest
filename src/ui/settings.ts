import { daysBetween } from '../logic/day';
import type { State } from '../logic/types';
import { bgName, DAY_FROM, DAY_SCENES, display, NIGHT_FROM, NIGHT_SCENES, type Painted, type Scene } from '../logic/scene';
import { tuneOf, TUNES, tuneScene, type TuneId } from '../logic/music';
import { pctOf, type VolKey } from '../logic/volume';
import { BACKUP_DAYS, backupAge } from '../store';
import type { SyncStatus } from '../sync';
import { esc } from './html';

export function syncText(s: SyncStatus, now = Date.now()) {
  if (s.state === 'syncing') return 'SYNCING...';
  if (s.state === 'error' || s.state === 'offline') return s.msg ?? 'Sync failed.';
  if (!s.last) return 'Not synced yet.';
  const min = Math.floor((now - s.last) / 60_000);
  return `Synced ${min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ago`}.`;
}

// What the settings screen shows of the live background and music: the scene on screen, a small still of each
// scene, and the tune playing.
export type SceneView = { shown: Scene; thumb: (s: Painted) => string; tune?: TuneId };

export const tuneLabel = (id: TuneId) => `${tuneOf(id).name.toUpperCase()} (${bgName(tuneScene(id))})`;

export function settingsView(state: State, today: string, reducedMotion: boolean, sync: SyncStatus, view: SceneView) {
  const { rolloverHour, muted, lastBackup } = state.settings;
  const age = lastBackup ? daysBetween(lastBackup, today) : undefined;
  const stale = (backupAge(state, today) ?? 0) > BACKUP_DAYS;
  const d = display(state.settings, reducedMotion);
  const mode = d.bg === 'auto' ? 'cycle' : d.bg === 'plain' ? 'plain' : 'one';
  const tabs = <T,>(action: string, items: [T, string][], on: T) =>
    items.map(([v, label]) => `<button role="tab" data-action="${action}" data-val="${v}" aria-selected="${v === on}">${label}</button>`).join('');
  // CYCLE: a lit tile is in the cycle. ONE SCENE: the lit tile is the one shown.
  const tile = (b: Painted) => {
    const on = mode === 'cycle' ? !d.cycle.off.includes(b) : b === d.bg;
    return `<button class="scene-tile" data-action="scene-tile" data-bg="${b}" aria-pressed="${on}"${b === view.shown ? ' data-now' : ''}><img src="${view.thumb(b)}" alt="">${bgName(b)}</button>`;
  };
  const tiles = mode === 'plain' ? '' : `
    <p class="muted small">${mode === 'cycle' ? 'Tap a scene to put it in the cycle or take it out.' : 'Tap a scene to show it.'}</p>
    <p class="muted small">DAY SCENES</p>
    <div class="scene-tiles ${mode}">${DAY_SCENES.map(tile).join('')}</div>
    <p class="muted small">NIGHT SCENES</p>
    <div class="scene-tiles ${mode}">${NIGHT_SCENES.map(tile).join('')}</div>`;
  const cycle = mode !== 'cycle' ? '' : `
    <p class="muted small">NEW SCENE</p>
    <div class="slot-tabs" role="tablist" aria-label="How often the scene changes">${tabs('cycle-every', [['open', 'EACH OPEN'], ['15m', '15 MIN'], ['hour', 'HOURLY'], ['day', 'DAILY']], d.cycle.every)}</div>
    <p class="muted small">EACH OPEN: when you open the app, or come back after a minute away. DAILY: at ${DAY_FROM}:00.</p>
    <p class="muted small">ORDER</p>
    <div class="slot-tabs two" role="tablist" aria-label="Scene order">${tabs('cycle-order', [['order', 'IN ORDER'], ['shuffle', 'SHUFFLE']], d.cycle.shuffle ? 'shuffle' : 'order')}</div>
    <label class="toggle"><input type="checkbox" data-setting="cycleDayNight" ${d.cycle.dayNight ? 'checked' : ''}> DAY &amp; NIGHT</label>
    <p class="muted small">Day scenes from ${DAY_FROM}:00, night scenes from ${NIGHT_FROM}:00. If the cycle has none for that time, the others fill in.</p>`;
  const strengths = ['LOW', 'MEDIUM', 'HIGH'].map((s, i) => `<button role="tab" data-action="bg-strength" data-val="${i + 1}" aria-selected="${i + 1 === d.strength}">${s}</button>`);
  const vols = (key: VolKey, label: string) => {
    const p = pctOf(state.settings, key);
    return `<div class="vol"><input type="range" min="0" max="100" step="1" value="${p}" data-setting="${key}" aria-label="${label}" aria-valuetext="${p}%"><span class="vol-pct small">${p}%</span></div>`;
  };
  const pick = state.settings.tune ?? 'scene';
  const tuneMode = pick === 'scene' || pick === 'shuffle' ? pick : 'one';
  const tuneHelp = {
    scene: 'Each scene has two tunes that take turns. The music changes when the scene does.',
    shuffle: `All ${TUNES.length} tunes in a random order, whatever the scene.`,
    one: 'The tune you pick, on repeat.',
  }[tuneMode];
  const tuneList = [...DAY_SCENES, ...NIGHT_SCENES, 'plain' as const].map((b) => `<optgroup label="${bgName(b)}">${([1, 2] as const).map((n) => {
    const id: TuneId = `${b}:${n}`;
    return `<option value="${id}"${id === pick ? ' selected' : ''}>${esc(tuneOf(id).name.toUpperCase())}</option>`;
  }).join('')}</optgroup>`).join('');
  const playing = state.settings.music && view.tune ? `
    <div class="now-playing"><p class="small">NOW PLAYING: <span data-now-tune>${esc(tuneLabel(view.tune))}</span></p>${tuneMode === 'one' ? '' : '<button class="btn small" data-action="next-tune">NEXT</button>'}</div>` : '';
  const hours = [0, 1, 2, 3, 4, 5, 6].map((h) => `<option value="${h}" ${h === rolloverHour ? 'selected' : ''}>${h === 0 ? '12' : h}:00 AM</option>`);
  return `
    <h2>SETUP</h2>
    <label>NEW DAY STARTS AT
      <select data-setting="rolloverHour">${hours.join('')}</select>
    </label>
    <p class="muted small">Checks before this hour count for the day before, so late nights still count.</p>
    <label class="toggle"><input type="checkbox" data-setting="wakeLock" ${state.settings.wakeLock ? 'checked' : ''}> KEEP SCREEN ON WHILE FOCUSING</label>
    <p class="muted small">Uses more battery. Without it, a locked phone can't play the end sound; the quest still gets checked when you come back.</p>
    <h3>SOUND</h3>
    <label class="toggle"><input type="checkbox" data-setting="sfx" ${muted ? '' : 'checked'}> SOUND EFFECTS</label>
    ${vols('sfxPct', 'Sound effects volume')}
    <label class="toggle"><input type="checkbox" data-setting="music" ${state.settings.music ? 'checked' : ''}> MUSIC</label>
    ${vols('musicPct', 'Music volume')}
    <p class="muted small">TUNES</p>
    <div class="slot-tabs three" role="tablist" aria-label="Tunes">${tabs('tune-mode', [['scene', 'FOLLOW SCENE'], ['shuffle', 'SHUFFLE ALL'], ['one', 'ONE TUNE']], tuneMode)}</div>
    ${tuneMode === 'one' ? `<label>TUNE<select data-setting="tune">${tuneList}</select></label>` : ''}
    <p class="muted small">${tuneHelp}</p>${playing}
    <label class="toggle"><input type="checkbox" data-setting="ambience" ${state.settings.ambience ? 'checked' : ''}> AMBIENCE</label>
    ${vols('ambPct', 'Ambience volume')}
    <p class="muted small">Scene sounds: rain, waves, wind, fire, birds.</p>
    <p class="muted small">Music pauses while the app is hidden. On iPhone the silent switch mutes everything.</p>
    <h3>DISPLAY</h3>
    <p class="muted small">BACKGROUND</p>
    <div class="slot-tabs three" role="tablist" aria-label="Background">${tabs('bg-mode', [['cycle', 'CYCLE'], ['one', 'ONE SCENE'], ['plain', 'PLAIN']], mode)}</div>
    ${cycle}${tiles}
    <p class="muted small">STRENGTH</p>
    <div class="slot-tabs three" role="tablist" aria-label="Background strength">${strengths.join('')}</div>
    <label class="toggle"><input type="checkbox" data-setting="bgAnim" ${d.anim ? 'checked' : ''}> ANIMATIONS</label>
    <p class="muted small">The background, bosses, pets and trophy shine.</p>
    ${reducedMotion ? '<p class="muted small">Your system asks for reduced motion, so these start off. Turning them on overrides that for these only; the rest of the app stays calm.</p>' : ''}
    <label class="toggle"><input type="checkbox" data-setting="bossArt" ${d.bossArt ? 'checked' : ''}> SHOW BOSS ART</label>
    <h3>SYNC</h3>
    ${sync.on ? `
    <p class="small">Synced through <b>${esc(sync.repo ?? '')}</b>. Progress and the new-day hour are shared; sound and display stay per device.</p>
    <p class="small sync-status${sync.state === 'error' ? ' hot' : ''}" role="status">${esc(syncText(sync))}</p>
    <button class="btn wide" data-action="sync-now">SYNC NOW</button>
    <details class="sync-token"${sync.state === 'error' ? ' open' : ''}>
      <summary class="small">NEW TOKEN</summary>
      <form class="sync-form" data-form="sync-token">
        <label>TOKEN<input name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <button class="btn wide" type="submit">SAVE TOKEN</button>
      </form>
    </details>
    <button class="btn wide ghost" data-action="sync-off">DISCONNECT</button>` : `
    <p class="muted small">Keep your devices the same through a private GitHub repo you own. Nothing else leaves the device.</p>
    <form class="sync-form" data-form="sync">
      <label>REPO<input name="repo" placeholder="yourname/habit-quest-save" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <label>TOKEN<input name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <button class="btn wide" type="submit">CONNECT</button>
    </form>
    <p class="muted small">1. On GitHub, make a new PRIVATE repo. 2. Make a fine-grained token for only that repo, with Contents: read and write. 3. Paste both here, on every device. On iPhone, paste inside the home-screen app, not Safari.</p>`}
    <h3>BACKUP</h3>
    <p class="${stale ? 'hot' : 'muted'} small">Last backup: ${age === undefined ? 'never' : age === 0 ? 'today' : `${age} days ago`}</p>
    <p class="muted small">Your save lives only on this device. On iPhone the home-screen app keeps its own save, separate from Safari.</p>
    <button class="btn wide" data-action="export">EXPORT SAVE</button>
    <label class="btn wide">IMPORT SAVE<input type="file" accept=".json,application/json" data-action="import" hidden></label>
    <h3>NEW GAME</h3>
    <p class="muted small">Start over from a clean slate: wipes quests, XP, gold, items, journal and focus minutes. Settings stay. Export first if you might want them back.${sync.on ? ' With sync on, it wipes your other devices too.' : ''}</p>
    <button class="btn wide danger" data-action="new-game">NEW GAME</button>
    <h3 class="kbd-help">KEYBOARD</h3>
    <p class="kbd-help muted small">1-9: check quest N (in your order). Shift+1-9: its tiny version. Press again twice to undo. Q / C / G / H / S / E: quests, calendar, goals (epics), hero, stats, edit. EDIT QUESTS: Tab to a quest's grip (the dots), then Up / Down moves it, Home / End to the top / bottom.</p>
    <p class="muted small center">Habit Quest v0.1 - build ${__BUILD__} UTC</p>`;
}

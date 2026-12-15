import { FOCUS_MAX } from '../logic/focus';
import { byIcon, iconsInUse } from '../logic/filter';
import { inEditList } from '../logic/order';
import type { Habit } from '../logic/types';
import { ICON_LABEL, ICONS, icon, svg } from '../sprites';
import { esc } from './html';

const DAYS: [number, string][] = [[1, 'M'], [2, 'T'], [3, 'W'], [4, 'T'], [5, 'F'], [6, 'S'], [0, 'S']];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const GRIP = svg(['ss.ss', 'ss.ss', '.....', 'ss.ss', 'ss.ss', '.....', 'ss.ss', 'ss.ss'], 16); // six dots

// The edit list's icon filter: its own pick, apart from the QUEST tab's. Chips show once two or more icons are in use.
export function editShown(habits: Habit[], pick: string) {
  const all = habits.filter(inEditList);
  const used = iconsInUse(all);
  return { all, used, ...byIcon(all, used.length > 1 ? pick : '') };
}

// Your order is your priority: hold a grip and drag, or TOP. Plans live in the calendar, so they aren't listed.
// Filtered, a drag moves a quest among the shown ones only; TOP still sends it to the very top.
export function editListView(habits: Habit[], pick = '') {
  const { all, used, shown: active, hidden, active: on } = editShown(habits, pick);
  const chip = (ic: string, label: string, inner: string) =>
    `<button class="f-chip" data-action="e-filter" data-icon="${ic}" aria-pressed="${on === ic}" aria-label="${label}">${inner}</button>`;
  const chips = used.length > 1
    ? `<div class="f-chips" role="group" aria-label="Show quests to edit by icon">${chip('', 'Show all quests', 'ALL')}${used.map((ic) => chip(ic, `Show only ${ICON_LABEL[ic] ?? ic} quests`, icon(ic, 20))).join('')}</div>`
    : '';
  const hiddenLine = hidden.length
    ? `<p class="f-hidden small muted">${hidden.length} more hidden <button class="btn small ghost" data-action="e-filter" data-icon="">SHOW ALL</button></p>`
    : '';
  const rows = active.map((h, i) => `
    <li class="edit-row">
      <button class="grip" type="button" data-grip data-id="${h.id}" aria-label="Move ${esc(h.name)}, place ${i + 1} of ${active.length}. Drag, or use the arrow keys; Home for the top.">${GRIP}</button>
      <span class="q-icon">${icon(h.icon, 24)}</span>
      <span class="q-name">${esc(h.name)}</span>
      <button class="btn small ghost" data-action="to-top" data-id="${h.id}" aria-label="Move ${esc(h.name)} to the top" ${all[0] === h ? 'disabled' : ''}>TOP</button>
      <button class="btn small" data-action="edit-habit" data-id="${h.id}">EDIT</button>
    </li>`);
  return `
    <h2>EDIT QUESTS</h2>
    ${chips}
    <ul class="edit-list">${rows.join('')}</ul>
    ${hiddenLine}
    <button class="btn wide" data-action="new">+ NEW QUEST</button>
    <button class="btn wide blue" data-action="suggest">+ SUGGEST QUESTS</button>
    <button class="btn wide ghost" data-action="tab" data-tab="quest">DONE</button>`;
}

// shortcut: editing a schedule re-scores past days under the new schedule; store schedule history if that ever matters.
export function formView(h?: Habit) {
  const s = h?.schedule ?? { kind: 'daily' as const };
  const days = s.kind === 'days' ? s.days : [1, 2, 3, 4, 5];
  const times = s.kind === 'weekly' ? s.times : 3;
  const every = s.kind === 'weekly' ? s.every ?? 1 : 1;
  const keep = every > 1; // an existing multi-week quest can keep the blocks it already lines up on
  const icons = Object.keys(ICONS).map((name) => `
    <label class="icon-pick"><input type="radio" name="icon" value="${name}" ${(h?.icon ?? 'sword') === name ? 'checked' : ''} aria-label="${ICON_LABEL[name] ?? name}">${icon(name, 32)}</label>`);
  return `
    <h2>${h ? 'EDIT QUEST' : 'NEW QUEST'}</h2>
    <form class="habit-form">
      <label>NAME<input name="name" required maxlength="40" value="${esc(h?.name ?? '')}" placeholder="Workout"></label>
      <label>TINY VERSION <span class="muted">(optional)</span><input name="tiny" maxlength="40" value="${esc(h?.tiny ?? '')}" placeholder="1 pushup"></label>
      <label>FOCUS TIMER <span class="muted">(minutes, optional)</span><input type="number" name="focus" min="1" max="${FOCUS_MAX}" value="${h?.focus ?? ''}" placeholder="20"></label>
      <fieldset><legend>ICON</legend><div class="icon-grid">${icons.join('')}</div></fieldset>
      <fieldset><legend>SCHEDULE</legend>
        <select name="kind" aria-label="Schedule">
          <option value="daily" ${s.kind === 'daily' ? 'selected' : ''}>Every day</option>
          <option value="days" ${s.kind === 'days' ? 'selected' : ''}>Certain days</option>
          <option value="weekly" ${s.kind === 'weekly' ? 'selected' : ''}>N per 1-4 weeks</option>
        </select>
        <div class="days">${DAYS.map(([d, l]) => `<label class="day-pick"><input type="checkbox" name="day" value="${d}" ${days.includes(d) ? 'checked' : ''} aria-label="${DAY_NAMES[d]}"><span>${l}</span></label>`).join('')}</div>
        <div class="times">
          <label>TIMES<input type="number" name="times" min="1" max="7" value="${times}"></label>
          <label>EVERY<select name="every">${[1, 2, 3, 4].map((n) => `<option value="${n}" ${every === n ? 'selected' : ''}>${n === 1 ? '1 week' : `${n} weeks`}</option>`).join('')}</select></label>
          <label class="start">FIRST BLOCK STARTS<select name="start">${keep ? '<option value="keep" selected>AS BEFORE</option>' : ''}<option value="this">THIS WEEK</option><option value="next">NEXT WEEK</option></select></label>
        </div>
      </fieldset>
      <button class="btn wide" type="submit">SAVE</button>
      <button class="btn wide ghost" type="button" data-action="tab" data-tab="edit">CANCEL</button>
      ${h ? `<button class="btn wide danger" type="button" data-action="archive" data-id="${h.id}">ARCHIVE QUEST</button>` : ''}
    </form>`;
}

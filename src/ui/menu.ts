// The menu's screens, drawn: a header with the game's name and the screen's title; the list of rows on the left, the
// row that the keys are on lit by a bar that moves to it (on the home the rows are tiles, and the tile is lit); the card on the right, with a stage's route or the chart of
// the worlds where the screen has one; on the setup's screen its preview beside the rows; and a line at the foot with
// the whole choice and the screen's keys; over them, where a screen has one, a dialog (a question before a step of the
// driving school), which then takes the keys, a click and the pointer. It is handed
// a screen (src/game/menu.ts: Screen) and says what the driver clicked: it knows nothing of choices, and the keys and
// the gamepad are read by the page.

import type { Card, MenuRow, Screen } from '../game/menu.ts';
import { createAtlas } from './atlas.ts';
import { createPreviewRows } from './preview.ts';
import { drawRoute, routeMap } from './route.ts';
import { drawSpeeds } from './speeds.ts';

export interface MenuActions {
  /** Row `row` was clicked: on its ◂ (−1) or its ▸ (1), or elsewhere (0); `touch`, by a finger. */
  click(row: number, part: -1 | 0 | 1, touch: boolean): void;
  /** A mouse's pointer came to row `row`, or to a body on the chart of the worlds. */
  hover(row: number): void;
  over(id: string): void;
  /** Row `row`'s slider was pressed, or dragged over, `share` of the way along it (0 to 1). */
  slide(row: number, share: number): void;
  /** A body on the chart of the worlds was clicked. */
  pick(id: string): void;
  /** The back button: as Esc. */
  back(): void;
  /** The card's button: as Enter. */
  confirm(): void;
}
export interface Menu { show(screen: Screen): void }

/** A stage's time on a rally's path: "04:31.2". */
const clock = (t: number): string => { const tenths = Math.round(t * 10), m = Math.floor(tenths / 600); return `${String(m).padStart(2, '0')}:${((tenths - m * 600) / 10).toFixed(1).padStart(4, '0')}`; };

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

export function createMenu(el: HTMLElement, on: MenuActions): Menu {
  // the parts that stay from screen to screen: the bar keeps its place, so that it can move to the next row
  const head = make('header', 'head'), title = make('h2', 'title'), sub = make('p', 'sub'), back = make('button', 'back', '◂ Back');
  const body = make('div', 'body'), list = make('div', 'list'), bar = make('div', 'bar'), rows = make('div', 'rows'), chart = make('div', 'chart'), card = make('aside', 'card');
  // the setup's preview: beside the rows, in a place of its own, so that it stays where it is whatever the card holds
  const preview = make('aside', 'preview'), previewTitle = make('h3', 'card-title'), previewSub = make('p', 'card-sub'), previewTable = make('table', 'table columns');
  preview.append(previewTitle, previewSub, previewTable);
  const foot = make('footer', 'foot'), choice = make('p', 'choice'), keys = make('p', 'keys');
  back.type = 'button';
  back.addEventListener('click', () => { back.blur(); on.back(); });
  const path = make('ol', 'path');
  // the back button first, at the upper left (until 2026-12-14 at the end of the title's line); the game's name is
  // the home's title, and is not said again beside every other screen's
  head.append(back, title, sub, path);
  list.append(bar, rows);
  body.append(chart, list, preview, card);
  foot.append(choice, keys);
  // the dialog: over the whole menu, on a ground that dims what is beneath and holds its clicks (a click on the ground
  // is Back, as a finger has no Esc); its rows are drawn as the list's, and a pointer over them moves the keys there
  const dialogBack = make('div', 'dialog-back'), dialog = make('section', 'dialog'), dialogTitle = make('h3', 'dialog-title'), dialogText = make('p', 'dialog-text'), dialogNote = make('p', 'dialog-note'), dialogRows = make('div', 'dialog-rows');
  dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true');
  // (named by its title, for a screen reader)
  dialogTitle.id = 'menu-dialog-title'; dialog.setAttribute('aria-labelledby', dialogTitle.id);
  dialog.append(dialogTitle, dialogText, dialogNote, dialogRows); dialogBack.append(dialog);
  dialogBack.hidden = true;
  dialogBack.addEventListener('click', e => { if (e.target === dialogBack) on.back(); });
  el.replaceChildren(head, body, foot, dialogBack);
  const atlas = createAtlas(chart, { pick: id => on.pick(id), over: id => on.over(id) });
  // a finger's tap is told from a mouse's click (a click's event says which in every browser since 2020), and while a
  // finger is what points, the card's button is drawn in every list to choose one from
  const byFinger = (e: Event): boolean => (e as PointerEvent).pointerType === 'touch';
  el.addEventListener('pointerdown', e => el.classList.toggle('touch', e.pointerType === 'touch'), true);
  // a mouse's pointer over a row moves the keys there, so that the card says what the row is before it is clicked.
  // Only as the pointer itself moves: rows drawn again under a pointer at rest, or a list that scrolls under it, do
  // not count, so that the keys are not taken back from where ↑ ↓ put them
  let shown = -1, hovering = false, lastX = NaN, lastY = NaN;
  // (the list's rows, and the dialog's while it is open, as the keys are on them then)
  const hoverIn = (box: HTMLElement): void => box.addEventListener('pointermove', e => {
    const moved = e.clientX !== lastX || e.clientY !== lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (!moved || e.pointerType !== 'mouse' || sliding !== null || (box === rows) !== dialogBack.hidden) return;
    const row = (e.target as HTMLElement).closest<HTMLElement>('.row'), n = row ? Number(row.dataset.row) : -1;
    if (n < 0 || n === shown) return;
    hovering = true;
    try { on.hover(n); } finally { hovering = false; }
  });
  hoverIn(rows); hoverIn(dialogRows);
  // the card's parts: the figure holds a stage's route, which src/ui/route.ts draws in a box of its own
  const figure = make('div', 'figure'), cardTitle = make('h3', 'card-title'), cardSub = make('p', 'card-sub'), facts = make('dl', 'facts'), lines = make('div', 'lines'), speedBox = make('div', 'speed-chart'), table = make('table', 'table'), note = make('p', 'note');
  const confirm = make('button', 'confirm');
  confirm.type = 'button';
  confirm.addEventListener('click', () => { confirm.blur(); on.confirm(); });
  const answer = make('section', 'answer');
  card.append(figure, cardTitle, cardSub, answer, facts, lines, speedBox, table, note, confirm);
  let shownRoute: Card['route'] | undefined, shownChart: Card['chart'] | undefined, was = '';
  // a slider pressed: it follows the pointer, held by the list, until the pointer lets go; its row is drawn again as
  // it changes, so the track is found again at each move
  let sliding: number | null = null;
  const slideTo = (x: number): void => {
    const track = sliding === null ? null : rows.querySelector<HTMLElement>(`.row[data-row="${sliding}"] .slider`);
    if (sliding === null || !track) return;
    const r = track.getBoundingClientRect();
    on.slide(sliding, Math.min(1, Math.max(0, (x - r.left) / (r.width || 1))));
  };
  rows.addEventListener('pointerdown', e => {
    const row = (e.target as HTMLElement).closest('.slider')?.closest<HTMLElement>('.row');
    if (!row || e.button !== 0) return;
    e.preventDefault();
    sliding = Number(row.dataset.row);
    rows.setPointerCapture(e.pointerId);
    slideTo(e.clientX);
  });
  rows.addEventListener('pointermove', e => slideTo(e.clientX));
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) rows.addEventListener(end, () => { sliding = null; });

  const rowOf = (r: MenuRow, n: number, focus: boolean): HTMLButtonElement => {
    const b = make('button', ['row', r.size ? 'tile ' + r.size : '', focus ? 'focus' : '', r.current ? 'current' : '', r.off ? 'off' : '', r.action ? 'action' : ''].filter(Boolean).join(' '));
    b.type = 'button';
    b.dataset.row = String(n);
    if (r.size) {
      // a tile: what it is, small; what it drives, large; a line under it, and a figure in its corner
      b.append(make('span', 'label', r.label), ...(r.tag ? [make('span', 'tag', r.tag)] : []), ...(r.value ? [make('span', 'value', r.value)] : []), ...(r.detail ? [make('span', 'detail', r.detail)] : []));
      // a stage's route beside its words (until 2026-12-17 a picture of the stage behind them)
      // (hidden from a screen reader, which reads the tile's words: the card's map says the route)
      if (r.route) { const map = make('span', 'tile-route'); map.setAttribute('aria-hidden', 'true'); map.append(routeMap(r.route)); b.classList.add('routed'); b.append(map); }
      b.addEventListener('click', e => { b.blur(); on.click(n, 0, byFinger(e)); });
      return b;
    }
    // a row that steps keeps the room of its ◂ ▸ when it is not focused, and they stand at the ends of the value's
    // room, the ◂ after the label and the ▸ at the row's end: so neither moves as the value changes, nor as the keys
    // come to the row (the user asked on 2026-12-14: the ◂ moved as the rumble went from 100% to 75%)
    const value = make('span', 'value'), arrows = r.steps && !r.off, arrow = (a: string): HTMLElement => make('span', focus ? 'step' : 'step unlit', a);
    if (arrows) { b.classList.add('steps'); value.append(arrow('◂')); }
    if (r.gauge?.slider) {
      // a track with a mark where it is set, filled from its left end to it (the least to what is set, as the numbers
      // go: since 2026-12-14 the field of view is said as 40° to 80°, and before it the fill ran from Standard), and
      // the step as built marked under
      const g = make('span', 'gauge slider'), last = Math.max(1, r.gauge.steps - 1), at = r.gauge.at / last, built = r.gauge.built / last;
      g.style.setProperty('--at', String(at)); g.style.setProperty('--built', String(built)); g.style.setProperty('--from', '0'); g.style.setProperty('--to', String(Math.max(0, at)));
      g.append(make('i', 'fill'), make('i', 'built'), ...(r.gauge.at >= 0 ? [make('i', 'mark')] : []));
      value.append(g);
    } else if (r.gauge) {
      const g = make('span', 'gauge');
      for (let k = 0; k < r.gauge.steps; k++) g.append(make('i', [k === r.gauge.at ? 'lit' : '', k === r.gauge.built ? 'built' : ''].filter(Boolean).join(' ')));
      value.append(g);
    }
    value.append(make('span', 'text', r.value));
    if (arrows) value.append(arrow('▸'));
    b.append(make('span', 'label', r.label), value);
    if (r.off) b.title = r.off;
    b.addEventListener('click', e => {
      b.blur();
      // a press on a slider set it already (above)
      if ((e.target as HTMLElement).closest('.slider')) return;
      const step = (e.target as HTMLElement).closest('.step');
      on.click(n, step ? (step.textContent === '◂' ? -1 : 1) : 0, byFinger(e));
    });
    return b;
  };

  // a row of one cell is a heading over those under it, as wide as the table; a row that names the columns is the
  // table's head, and then the columns after the first are figures, set to the right
  const tableRow = (r: Card['table'][number], columns: number): HTMLTableRowElement => {
    const head = r.cells.length === 1, tr = make('tr', [r.mark ? 'mark' : '', head ? 'heading' : '', r.head ? 'head' : ''].filter(Boolean).join(' '));
    tr.append(...r.cells.map(t => { const td = make(r.head ? 'th' : 'td', '', t); if (head) td.colSpan = columns; return td; }));
    return tr;
  };
  // the preview's rows flash where a step changed them (src/ui/preview.ts)
  const previewRows = createPreviewRows(previewTable);
  const showPreview = (p: Screen['preview'], fresh: boolean): void => {
    preview.hidden = !p;
    el.classList.toggle('previewing', !!p);
    previewRows.show(p ? p.table : null, fresh);
    if (!p) return;
    previewTitle.textContent = p.title; previewSub.textContent = p.sub; previewSub.hidden = !p.sub;
  };

  const showCard = (c: Card): void => {
    if (c.route !== shownRoute) { drawRoute(figure, c.route); shownRoute = c.route; }
    figure.hidden = !c.route;
    // a chapter's result: the speeds along the strip (src/ui/speeds.ts), drawn again only when they change
    const speeds = c.chart ?? null;
    if (JSON.stringify(speeds) !== JSON.stringify(shownChart ?? null)) { drawSpeeds(speedBox, speeds); shownChart = speeds; }
    speedBox.hidden = !speeds;
    cardTitle.textContent = c.title; cardSub.textContent = c.sub; cardSub.hidden = !c.sub;
    // a lesson's result: its question again, the guess and the answer marked in words and not by colour alone
    const a = c.answer ?? null;
    answer.hidden = !a;
    if (a) {
      answer.className = 'answer ' + a.guess;
      const options = make('ul', 'options');
      options.append(...a.options.map(o => { const li = make('li', o.mark); li.append(make('span', '', o.text), make('span', 'mark', o.note)); return li; }));
      answer.replaceChildren(make('h4', '', a.title), make('p', 'question', a.question), options, ...a.lines.map(t => make('p', '', t)));
    }
    facts.replaceChildren(...c.facts.map(f => {
      const d = make('div', 'fact'), dt = make('dt', '', f.label), dd = make('dd', '', f.value);
      d.append(dt, dd);
      if (f.share !== undefined) { const s = make('span', 'share'); s.style.setProperty('--share', String(Math.max(0, Math.min(1, f.share)))); d.append(s); }
      return d;
    }));
    lines.replaceChildren(...c.lines.map(t => make('p', '', t)));
    const columns = Math.max(1, ...c.table.map(r => r.cells.length));
    table.replaceChildren(...c.table.map(r => tableRow(r, columns)));
    table.classList.toggle('columns', c.table.some(r => r.head));
    table.hidden = !c.table.length;
    note.textContent = c.note; note.hidden = !c.note;
  };

  return {
    show(s) {
      // a new screen: the bar goes to its row at once; on the same screen it moves there
      const fresh = s.id !== was;
      was = s.id;
      el.dataset.screen = s.dialog?.over ?? s.id;
      el.classList.toggle('chart', !!s.chart);
      el.classList.toggle('tiles', s.tiles);
      el.classList.toggle('wide', s.wide);
      title.textContent = s.title; sub.textContent = s.sub; sub.hidden = !s.sub; back.hidden = !s.back;
      rows.replaceChildren(...s.rows.flatMap((r, n) => {
        const row = rowOf(r, n, n === s.focus);
        return r.group ? [make('p', 'group', r.group), row] : [row];
      }));
      chart.hidden = !s.chart;
      if (s.chart) atlas.show(s.chart);
      showCard(s.card);
      card.hidden = !s.card.title;
      showPreview(s.preview, fresh);
      confirm.textContent = s.confirm; confirm.hidden = !s.confirm;
      confirm.classList.toggle('finger', !s.pointed);
      // the dialog, over what is beneath, which cannot be reached while it is open
      const d = s.dialog;
      dialogBack.hidden = !d; head.inert = !!d; body.inert = !!d;
      if (d) {
        dialogTitle.textContent = d.title; dialogText.textContent = d.text; dialogNote.textContent = d.note; dialogNote.hidden = !d.note;
        dialogRows.replaceChildren(...d.rows.map((r, n) => rowOf(r, n, n === d.focus)));
        // on a short screen the dialog scrolls: from its top as it opens, and to the row the keys go to
        if (fresh) dialog.scrollTop = 0;
        if (!hovering) dialogRows.querySelector<HTMLElement>('.row.focus')?.scrollIntoView({ block: 'nearest' });
      }
      shown = d ? d.focus : s.focus;
      // a rally's path: each step with its name, and its time once driven; a service and the finish are marks
      path.hidden = !s.path.length;
      path.replaceChildren(...s.path.map(p => {
        const li = make('li', `${p.kind} ${p.state}`);
        li.append(make('span', 'name', p.label), ...(p.time === null ? [] : [make('span', 'time', clock(p.time))]));
        if (p.state === 'now') li.setAttribute('aria-current', 'step');
        return li;
      }));
      choice.textContent = s.footer;
      keys.replaceChildren(...s.keys.map(k => {
        const span = make('span');
        k.key.split('/').forEach((key, i) => span.append(...(i ? ['/'] : []), make('kbd', '', key)));
        span.append(' ' + k.does);
        return span;
      }));
      // the bar under the focused row, which is kept in view (on the chart's screen the list shows on a narrow screen only)
      const lit = rows.querySelector<HTMLElement>('.row.focus');
      // a tile is lit itself
      bar.hidden = !lit || s.tiles;
      if (lit) {
        if (fresh) bar.classList.add('jump');
        bar.style.transform = `translateY(${lit.offsetTop}px)`; bar.style.height = `${lit.offsetHeight}px`;
        if (fresh) { void bar.offsetWidth; bar.classList.remove('jump'); }
        // (a row that the pointer came to is in view already, and scrolling would move another under the pointer)
        if (!hovering) lit.scrollIntoView({ block: 'nearest' });
      }
      if (fresh) { list.scrollTop = 0; body.scrollTop = 0; lit?.scrollIntoView({ block: 'nearest' }); }
    },
  };
}

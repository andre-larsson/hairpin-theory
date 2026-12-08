// The menu: a row for each thing to choose, with the row that the arrow keys are on marked; a line about the run that
// is chosen; why what is struck in that row cannot be chosen; and Drive. It is handed what to show and says what the
// driver clicked: the keys and the gamepad are read by the page, and it knows nothing of the race.

import { reasonsOf, type Choice, type Row } from '../game/choice.ts';

export interface MenuState {
  rows: Row[];
  /** The row that the arrow keys are on. */
  focus: number;
  /** The run that is chosen: the stage, its length and its ground, and the best time there with this car. */
  about: string;
}
export interface MenuActions {
  /** A thing was clicked in row `row`: the choice that it makes. */
  pick(choice: Choice, row: number): void;
  drive(): void;
}
export interface Menu { show(state: MenuState): void }

const KEYS = '↑ ↓ to pick a row, ← → to choose · Enter to drive · Esc to go back · on a gamepad, the d-pad, A and B';

export function createMenu(el: HTMLElement, on: MenuActions): Menu {
  const line = (className: string, text: string): HTMLElement => { const p = document.createElement('p'); p.className = className; p.textContent = text; return p; };
  return {
    show(s) {
      const rows = s.rows.map((r, n) => {
        const row = document.createElement('p'), name = document.createElement('span'), items = document.createElement('span');
        row.className = n === s.focus ? 'row focus' : 'row';
        name.textContent = r.label; items.className = 'items';
        row.append(name, items);
        items.append(...r.items.map(item => {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = item.name;
          b.setAttribute('aria-pressed', String(item.current));
          // what cannot be chosen stays where it is, struck, with the reason on it and under the rows
          if (item.off) { b.setAttribute('aria-disabled', 'true'); b.title = item.off; }
          b.addEventListener('click', () => { b.blur(); if (!item.off) on.pick(item.choice, n); });
          return b;
        }));
        return row;
      });
      const drive = document.createElement('button');
      drive.type = 'button'; drive.className = 'drive'; drive.textContent = 'Drive';
      drive.addEventListener('click', () => { drive.blur(); on.drive(); });
      const focused = s.rows[s.focus];
      el.replaceChildren(...rows, line('about', s.about), line('why', focused ? reasonsOf(focused).join(' ') : ''), drive, line('keys', KEYS));
    },
  };
}

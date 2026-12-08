// The menu's screens: a row for each thing to choose, with the row that the arrow keys are on marked; a line about
// what is chosen, and lines under it; why something cannot be chosen, or what a choice costs; and one action. The
// page builds a screen for each step (src/main.ts): the run and the rally to choose, a rally's tyres for a loop, its
// service and its result. It is handed what to show and says what the driver clicked: the keys and the gamepad are
// read by the page, and it knows nothing of the race.

export interface ScreenItem { name: string; current: boolean; /** Why it cannot be chosen, if it cannot. */ off: string }
export interface ScreenRow { label: string; items: ScreenItem[] }
export interface Screen {
  rows: ScreenRow[];
  /** The row that the arrow keys are on. */
  focus: number;
  /** What is chosen, and lines under it. */
  about: string; lines: string[];
  /** Why what is struck in the focused row cannot be chosen, or what a choice costs. */
  why: string;
  /** The action, and the keys. */
  action: string; keys: string;
  /** The width of the rows' labels, where they are long: the service's parts. */
  label?: string;
}
export interface ScreenActions {
  /** Item `item` of row `row` was clicked. */
  pick(row: number, item: number): void;
  act(): void;
}
export interface Menu { show(screen: Screen): void }

export function createMenu(el: HTMLElement, on: ScreenActions): Menu {
  const line = (className: string, text: string): HTMLElement => { const p = document.createElement('p'); p.className = className; p.textContent = text; return p; };
  return {
    show(s) {
      el.style.setProperty('--label', s.label ?? '5.2em');
      const rows = s.rows.map((r, n) => {
        const row = document.createElement('p'), name = document.createElement('span'), items = document.createElement('span');
        row.className = n === s.focus ? 'row focus' : 'row';
        name.textContent = r.label; items.className = 'items';
        row.append(name, items);
        items.append(...r.items.map((item, k) => {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = item.name;
          b.setAttribute('aria-pressed', String(item.current));
          // what cannot be chosen stays where it is, struck, with the reason on it and under the rows
          if (item.off) { b.setAttribute('aria-disabled', 'true'); b.title = item.off; }
          b.addEventListener('click', () => { b.blur(); if (!item.off) on.pick(n, k); });
          return b;
        }));
        return row;
      });
      const act = document.createElement('button');
      act.type = 'button'; act.className = 'drive'; act.textContent = s.action;
      act.addEventListener('click', () => { act.blur(); on.act(); });
      el.replaceChildren(...rows, line('about', s.about), ...s.lines.map(t => line('line', t)), line('why', s.why), act, line('keys', s.keys));
    },
  };
}

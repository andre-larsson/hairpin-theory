// The setup's preview as a table (src/game/preview.ts: previewTable): on the setup's screen and a lesson of the setup's
// (src/ui/menu.ts), and on the lab's panel while the car drives (src/ui/readout.ts). Its rows are kept while they are
// the same rows, and their cells written again: a row that changed flashes (the class `moved`, which the page's style
// animates), and goes on flashing as other things are drawn again.

import type { PreviewRow } from '../game/preview.ts';

export interface PreviewRows {
  /** Draws the rows, or empties the table with none. `fresh`: another screen, whose rows do not flash. */
  show(rows: readonly PreviewRow[] | null, fresh?: boolean): void;
}

export function createPreviewRows(table: HTMLTableElement): PreviewRows {
  let shown: readonly PreviewRow[] | null = null;
  const rowOf = (r: PreviewRow): HTMLTableRowElement => {
    const tr = document.createElement('tr');
    tr.className = [r.mark ? 'mark' : '', r.head ? 'head' : ''].filter(Boolean).join(' ');
    tr.append(...r.cells.map(t => { const td = document.createElement(r.head ? 'th' : 'td'); td.textContent = t; return td; }));
    return tr;
  };
  return {
    show(rows, fresh = false) {
      if (rows === shown) return;
      const was = shown;
      shown = rows;
      if (!rows) { table.replaceChildren(); return; }
      const same = !fresh && !!was && was.length === rows.length && rows.every((r, i) => r.cells[0] === was[i]?.cells[0]);
      if (!same) { table.replaceChildren(...rows.map(rowOf)); return; }
      rows.forEach((r, i) => {
        const tr = table.rows[i], before = was[i];
        if (!tr || !before) return;
        tr.classList.toggle('mark', r.mark);
        r.cells.forEach((t, j) => { const td = tr.cells[j]; if (td && td.textContent !== t) td.textContent = t; });
        // (taken off and put on again, so that a second step while it flashes flashes again)
        if (r.cells.some((t, j) => t !== before.cells[j])) { tr.classList.remove('moved'); void tr.offsetWidth; tr.classList.add('moved'); }
      });
    },
  };
}

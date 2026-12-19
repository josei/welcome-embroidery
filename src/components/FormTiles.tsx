import type {ReactNode} from 'react';
import {t} from '../i18n.js';

export interface TileOption {
  value: string;
  /** The full name: the tile's words, and the title and accessible name of the option. */
  label: string;
  /** The name on the choice button, when the full name would not fit there. Left out, the button shows the full name. */
  short?: string;
  /** The desktop's icon id for this choice (for example i-fill), drawn at the tile's top. Left out for a choice that has no glyph: the tile is then its word alone. */
  glyph?: string;
  disabled?: boolean;
  /** A gloss for the option, added after its full name in the title and accessible name after a colon. */
  hint?: string;
}

/** The full name of an option as a tile shows it: its name, then its hint after a colon when it has one. */
export function tileName(o: TileOption): string {
  return o.hint ? `${t(o.label)}: ${t(o.hint)}` : t(o.label);
}

/**
 * The short name an option shows on its choice button. It is translated under its row's own key, `Row|Short`, so a word such as
 * "Round" can read differently in two rows. Without a translation the short name is shown as it is.
 */
export function shortName(row: string, o: TileOption): string {
  const short = o.short ?? o.label;
  const key = `${row}|${short}`;
  const out = t(key);
  return out === key ? short : out;
}

/** How a tile grid breaks into rows: threes, and never a lone tile on the last row (7 is 3 + 2 + 2, 10 is 3 + 3 + 2 + 2). */
export function tileRows(count: number): number[] {
  if (count <= 3) return [count];
  const rows: number[] = Array(Math.floor(count / 3)).fill(3);
  if (count % 3 === 2) rows.push(2);
  if (count % 3 === 1) rows.splice(-1, 1, 2, 2);
  return rows;
}

/**
 * A grid of named choices: three tiles to a row, every tile the same height, and a last row of one or two tiles keeps
 * them at the left. Each tile shows its glyph and its word. The group is named by its caption, as a radio group.
 * Any notes go in children, under the tiles.
 */
export function TileGrid({rowId, hidden, caption, options, value, onChange, disabled = false, children}: {
  /** The group's own id: app.js shows and hides it by id, like a form row. */
  rowId?: string;
  hidden?: boolean;
  caption: string;
  options: TileOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  let next = 0;
  return (
    <div className="form-group tile-group" id={rowId} hidden={hidden}>
      <div className="tile-grid" role="radiogroup" aria-label={caption}>
        {tileRows(options.length).map((size, row) => (
          <div key={row} className="tile-row" role="presentation">
            {options.slice(next, next += size).map(o => (
              <button
                key={o.value}
                type="button"
                className="tile"
                data-value={o.value}
                role="radio"
                aria-label={tileName(o)}
                aria-checked={value === o.value}
                aria-pressed={value === o.value}
                title={tileName(o)}
                disabled={disabled || o.disabled}
                onClick={e => { e.preventDefault(); if (value !== o.value && !o.disabled) onChange(o.value); }}
              >
                {o.glyph && <svg className="icon" aria-hidden="true" focusable="false"><use href={`#${o.glyph}`} /></svg>}
                <span>{t(o.label)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

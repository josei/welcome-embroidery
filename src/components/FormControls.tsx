import type {ReactNode} from 'react';
import {useDecimalNumber} from './useDecimalInput';
import type {FieldRange} from '../numberField.js';

// The Properties form on phones and tablets: one row is a label column, a control column and an optional action column.
// Every row sets its own height, border and radius here, so a panel body needs no size rules of its own.

/** One form row: the label starts at the heading's edge, the control fills the control column, and an action sits beside it. */
export function FormRow({label, htmlFor, control, action, note, id, hidden}: {
  label: string;
  htmlFor?: string;
  control: ReactNode;
  action?: ReactNode;
  note?: ReactNode;
  /** The row's own id: app.js shows and hides rows by id, so the converted rows keep theirs. */
  id?: string;
  hidden?: boolean;
}) {
  return (
    <div className="form-row" id={id} hidden={hidden}>
      <label className="form-label" htmlFor={htmlFor}>{label}</label>
      <div className="form-control">
        {control}
        {note}
      </div>
      {action && <div className="form-action-slot">{action}</div>}
    </div>
  );
}

/** A number field in a form row: the field keeps useDecimalNumber's draft, separator and range handling. */
export function FormNumber({id, rowId, hidden, label, stored, commit, range, action, ariaLabel, options, title, hint}: {
  id: string;
  /** The row's own id, when app.js shows and hides the row. */
  rowId?: string;
  hidden?: boolean;
  label: string;
  stored: string;
  commit: (text: string) => void;
  range?: FieldRange;
  action?: ReactNode;
  ariaLabel: string;
  options?: {allowEmpty?: boolean; unit?: string};
  title?: string;
  /** The range, shown under the field without its unit. */
  hint?: string;
}) {
  const field = useDecimalNumber(stored, commit, range, options);
  return (
    <FormRow
      id={rowId}
      hidden={hidden}
      label={label}
      htmlFor={id}
      action={action}
      note={<>{hint && <span className="field-range">{hint}</span>}{field.note && <span className="clamp-note" role="status">{field.note}</span>}</>}
      control={<input id={id} type="text" inputMode="decimal" className="form-field" aria-label={ariaLabel} {...field.inputProps} title={title ?? field.inputProps.title} />}
    />
  );
}

/** A native select drawn as the product's field: the chevron is the product's own, not the platform's. */
export function FormSelect({id, rowId, hidden, label, ariaLabel, value, onChange, title, children, action}: {
  id: string;
  rowId?: string;
  hidden?: boolean;
  label: string;
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <FormRow
      id={rowId}
      hidden={hidden}
      label={label}
      htmlFor={id}
      action={action}
      control={
        <select id={id} className="form-field form-select" aria-label={ariaLabel} title={title} value={value} onChange={e => onChange(e.target.value)}>
          {children}
        </select>
      }
    />
  );
}

/** A glyph-only action beside a field: 24 by 24 with its full name in aria-label and title. */
export function FormAction({id, name, onClick, glyph}: {id: string; name: string; onClick: () => void; glyph: string}) {
  return (
    <button id={id} type="button" className="form-action form-action-button" aria-label={name} title={name} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href={`#${glyph}`} /></svg>
    </button>
  );
}

export interface TileOption {
  value: string;
  label: string;
  /** The desktop's icon id for this choice (for example i-fill), drawn at the tile's top. */
  glyph: string;
  disabled?: boolean;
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
 * A choice among a few named options, as a form group: its caption starts at the heading's edge like every form label,
 * and the tiles take the form's full width under it, because a row of three words never fits the control column.
 * Each tile shows its glyph and its word. Tiles in a row share the width equally, and a tile whose word needs more
 * takes it, so no word wraps or clips. Every tile is the form's control height, border and radius.
 * The hidden native select (for the editor's wiring and tests) and any notes go in children, under the tiles.
 */
export function TileGrid({id, rowId, hidden, caption, options, value, onChange, disabled = false, children}: {
  id: string;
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
      <label className="form-caption" htmlFor={id}>{caption}</label>
      <div className="icon-seg labelled tile-grid" role="radiogroup" aria-label={caption} data-select={id}>
        {tileRows(options.length).map((size, row) => (
          <div key={row} className="tile-row" role="presentation">
            {options.slice(next, next += size).map(o => (
              <button
                key={o.value}
                type="button"
                className="tile"
                data-value={o.value}
                role="radio"
                aria-label={o.label}
                aria-checked={value === o.value}
                aria-pressed={value === o.value}
                title={o.label}
                disabled={disabled || o.disabled}
                onClick={e => { e.preventDefault(); if (value !== o.value && !o.disabled) onChange(o.value); }}
              >
                <svg className="icon" aria-hidden="true" focusable="false"><use href={`#${o.glyph}`} /></svg>
                <span>{o.label}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

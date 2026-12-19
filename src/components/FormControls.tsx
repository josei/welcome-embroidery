import {useEffect, useRef, useState} from 'react';
import type {FocusEvent as ReactFocusEvent, KeyboardEvent as ReactKeyboardEvent, ReactNode, Ref} from 'react';
import {useDecimalNumber} from './useDecimalInput';
import type {FieldRange} from '../numberField.js';
import {lang, t} from '../i18n.js';
import {decimalText} from '../decimalText.js';

// The Properties form on phones and tablets: one row is a label column, a control column and an optional action column.
// Every row sets its own height, border and radius here, so a panel body needs no size rules of its own.

/** One form row: the label starts at the heading's edge, the control fills the control column, and an action sits beside it. */
export function FormRow({label, htmlFor, control, action, note, id, hidden, variant}: {
  label: string;
  htmlFor?: string;
  control: ReactNode;
  action?: ReactNode;
  note?: ReactNode;
  /** The row's own id: app.js shows and hides rows by id, so the converted rows keep theirs. */
  id?: string;
  hidden?: boolean;
  /** A shared row shape: a switch row puts its control at the row's end, so its label keeps the full width. */
  variant?: 'switch';
}) {
  // The control column is always the row's second grid cell. An action lives inside that column, beside the field, so the
  // field shrinks to make room and the action sits at the column's right edge. A row without an action has no placeholder.
  return (
    <div className={variant === 'switch' ? 'form-row form-row-switch' : 'form-row'} id={id} hidden={hidden}>
      <label className="form-label" htmlFor={htmlFor}>{label}</label>
      {action ? (
        <div className="form-control form-control-action">
          <div className="form-control-field">{control}</div>
          <div className="form-action-slot">{action}</div>
          {note && <div className="form-control-note">{note}</div>}
        </div>
      ) : (
        <div className="form-control">{control}{note}</div>
      )}
    </div>
  );
}

/** A row of commands: no label, the commands take the whole row. */
export function FormCommandRow({id, hidden, note, children}: {id?: string; hidden?: boolean; note?: ReactNode; children: ReactNode}) {
  return <div className="form-commands" id={id} hidden={hidden}>{children}{note}</div>;
}

/** A number field in a form row, from a field the caller already drew with useDecimalNumber. */
export function FormNumberRow({id, rowId, hidden, label, field, action, ariaLabel, title, hint, suffix, placeholder, disabled = false, note, step, min, max}: {
  id: string;
  rowId?: string;
  hidden?: boolean;
  label: string;
  field: ReturnType<typeof useDecimalNumber>;
  action?: ReactNode;
  ariaLabel: string;
  title?: string;
  /** The range. It goes in the field's title, so no text sits under the field. */
  hint?: string;
  /** A unit drawn as a muted suffix inside the field, such as the degree sign or a percent. */
  suffix?: string;
  placeholder?: string;
  disabled?: boolean;
  /** A note under the field: a clamp message from the field, or a line the setting needs. */
  note?: ReactNode;
  /** The arrow-key step of the field, the same as the desktop field's step attribute. */
  step?: string;
  /** The range, on the input's min and max attributes. */
  min?: string;
  max?: string;
}) {
  const input = <input id={id} type="text" inputMode="decimal" className="form-field" aria-label={ariaLabel} placeholder={placeholder} step={step} min={min} max={max} disabled={disabled} {...field.inputProps} title={[title ?? field.inputProps.title, hint].filter(Boolean).join('. ') || undefined} />;
  // The note row is left out when there is nothing to show, so the row keeps the form height.
  const extra = field.note || note ? <>{field.note && <span className="clamp-note" role="status">{field.note}</span>}{note}</> : undefined;
  return (
    <FormRow
      id={rowId}
      hidden={hidden}
      label={label}
      htmlFor={id}
      action={action}
      note={extra}
      control={suffix ? (
        <span className="form-field-wrap">{input}<span className="form-suffix" aria-hidden="true">{suffix}</span></span>
      ) : input}
    />
  );
}

/** A number field in a form row: the field keeps useDecimalNumber's draft, separator and range handling. */
export function FormNumber({id, rowId, hidden, label, stored, commit, range, action, ariaLabel, options, title, hint, step}: {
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
  step?: string;
}) {
  const field = useDecimalNumber(stored, commit, range, options);
  return <FormNumberRow id={id} rowId={rowId} hidden={hidden} label={label} field={field} action={action} ariaLabel={ariaLabel} title={title} hint={hint} step={step} />;
}

/** A native select drawn as the product's field: the chevron is the product's own, not the platform's. */
export function FormSelect({id, rowId, hidden, label, ariaLabel, value, onChange, title, children, action, disabled = false}: {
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
  disabled?: boolean;
}) {
  return (
    <FormRow
      id={rowId}
      hidden={hidden}
      label={label}
      htmlFor={id}
      action={action}
      control={
        <select id={id} className="form-field form-select" aria-label={ariaLabel} title={title} value={value} onChange={e => onChange(e.target.value)} disabled={disabled}>
          {children}
        </select>
      }
    />
  );
}

/**
 * An action in a form row's control column: 24 by 24 with its full name in aria-label and title. A label puts a word
 * beside the glyph; the name still goes in aria-label and title, so the control keeps its full name.
 */
export function FormAction({id, name, onClick, glyph, pressed, set, hidden, label, disabled = false}: {
  id: string;
  name: string;
  onClick: () => void;
  /** The desktop's icon id; left out for a word-only action, which then shows its label alone. */
  glyph?: string;
  /** Set for a toggle, such as the pivot picker while it waits for a canvas click. */
  pressed?: boolean;
  /** Set when the point this action places already exists: its glyph draws filled. */
  set?: boolean;
  hidden?: boolean;
  /** A short word shown beside the glyph, for an action a first-time user cannot read from the glyph alone. */
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button id={id} type="button" className={`form-action form-action-button${label ? ' form-action-labelled' : ''}`} aria-label={name} title={name}
      aria-pressed={pressed} data-set={set ? 'true' : undefined} hidden={hidden} disabled={disabled} onClick={onClick}>
      {glyph && <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href={`#${glyph}`} /></svg>}
      {label && <span>{label}</span>}
    </button>
  );
}

export interface GlyphOption {
  id: string;
  name: string;
  glyph: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** Glyph commands that share one row in equal cells, so they fit the control column without a wrap. */
export function FormGlyphSet({label, name, options}: {label: string; name: string; options: GlyphOption[]}) {
  return <FormRow label={label} control={<div className="form-glyph-set" role="group" aria-label={name}>
    {options.map(o => <FormAction key={o.id} id={o.id} name={o.name} glyph={o.glyph} pressed={o.pressed} disabled={o.disabled} onClick={o.onClick} />)}</div>} />;
}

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

/**
 * An on/off setting in a form row: a native checkbox drawn as a 44 by 26 switch at the control column's right edge, with no
 * word beside it. The checkbox keeps its id and checked state, so the editor's wiring and the tests check it as before.
 */
export function FormToggle({id, rowId, hidden, label, checked, onChange, title, disabled = false}: {
  id: string;
  rowId?: string;
  hidden?: boolean;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <FormRow
      id={rowId}
      hidden={hidden}
      label={label}
      htmlFor={id}
      variant="switch"
      control={<input id={id} type="checkbox" role="switch" className="form-switch" checked={checked} disabled={disabled} title={title} onChange={e => onChange(e.target.checked)} />}
    />
  );
}

/**
 * A choice shown as its current tile in the form's control column. Tapping it opens the tile grid in a popover below the
 * field, and picking a tile closes it. The hidden native select keeps the id the editor and tests set the value through.
 */
export function FormChoice({id, rowId, hidden, label, options, value, onChange, disabled = false, hint}: {
  id: string;
  rowId?: string;
  hidden?: boolean;
  label: string;
  options: TileOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** A line about the choice, such as why it is limited; it goes in the button's title, not under the field. */
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value);
  useEffect(() => {
    if (!open) return;
    // Escape closes an open choice and goes no further: the same key must not also clear the selection or close the sheet
    // behind it. The listener runs in the capture phase so it sees the key before the editor's own handlers do.
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        setOpen(false);
      } else if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close, true);
    };
  }, [open]);
  return (
    <FormRow
      id={rowId}
      hidden={hidden}
      label={label}
      htmlFor={`${id}Choice`}
      control={
        <div className="form-choice" ref={wrap}>
          <select id={id} className="sr-only" tabIndex={-1} aria-hidden="true" value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
            {!current && <option value="" disabled>{label}</option>}
            {options.map(o => <option key={o.value} value={o.value} disabled={o.disabled} title={o.hint && t(o.hint)}>{o.label}</option>)}
          </select>
          <button id={`${id}Choice`} type="button" className="form-field form-select form-choice-button" aria-haspopup="dialog" aria-expanded={open}
            title={[current ? tileName(current) : label, hint].filter(Boolean).join('. ')} disabled={disabled} onClick={() => setOpen(o => !o)}>
            {current?.glyph && <svg className="icon" aria-hidden="true" focusable="false"><use href={`#${current.glyph}`} /></svg>}
            {/* Every short name sits in one grid cell and only the chosen one is visible, so the button is as wide as the longest name. */}
            <span className="form-choice-name">
              {options.map(o => <span key={o.value} aria-hidden={o.value !== value || undefined}>{shortName(label, o)}</span>)}
            </span>
          </button>
          {open && (
            <div className="form-choice-pop">
              <TileGrid caption={label} options={options} value={value} disabled={disabled}
                onChange={v => { setOpen(false); onChange(v); }} />
            </div>
          )}
        </div>
      }
    />
  );
}

/**
 * A button in the form's control column. Its label column is left empty, so the button starts on the control column's edge
 * like the fields do, and it keeps the field's height, border and radius.
 */
export function FormButton({id, rowId, hidden, label = '', onClick, title, disabled = false, className, children}: {
  id: string;
  rowId?: string;
  hidden?: boolean;
  label?: string;
  /** Left out when the button is wired by id elsewhere (a document-level listener), so it survives a remount. */
  onClick?: () => void;
  title?: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  void label;
  return (
    <FormCommandRow id={rowId} hidden={hidden}>
      <button id={id} type="button" className={`form-field form-button${className ? ` ${className}` : ""}`} title={title} disabled={disabled} onClick={onClick}>{children}</button>
    </FormCommandRow>
  );
}

/**
 * A full-width or half-width command button at the field height. Its colours are the desktop button's: a white fill, the field
 * line for its border and the hover edge. The half width leaves the gap a button pair needs; a row's own column uses full.
 */
export function FormCommand({id, label, onClick, title, disabled = false, pressed, width = 'full', glyph, children}: {
  id?: string;
  onClick?: () => void;
  title?: string;
  disabled?: boolean;
  /** Set for a command that stays on until it is pressed again, such as Move on canvas while it waits for a drag. */
  pressed?: boolean;
  width?: 'full' | 'half';
  /** The desktop's icon id, drawn before the label. */
  glyph?: string;
  /** The button's label; the same words as the desktop's button. */
  label?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <button id={id} type="button" className={`form-command form-command-${width}`} title={title} disabled={disabled} aria-pressed={pressed} onClick={onClick}>
      {glyph && <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href={`#${glyph}`} /></svg>}
      {label ?? children}
    </button>
  );
}

/** One half of a FormButtonPair: a command, and whether it stays pressed while it is armed. */
interface PairHalf {
  id?: string;
  label: ReactNode;
  onClick?: () => void;
  title?: string;
  disabled?: boolean;
  pressed?: boolean;
  glyph?: string;
}

/**
 * Two equal command halves in one row. The label column is left empty, so the pair starts on the control column's edge
 * like a field does, and each half keeps FormCommand's height, border and radius.
 */
export function FormButtonPair({id, rowId, hidden, label, first, second, note}: {
  id?: string;
  rowId?: string;
  hidden?: boolean;
  /** Set for a pair that is one row's control: the label names the row, and the pair fills the control column. */
  label?: string;
  first: PairHalf;
  second: PairHalf;
  /** A line under the pair, such as why the pair is off. */
  note?: ReactNode;
}) {
  const pair = (
    <div className="form-button-pair" id={id} role="group" aria-label={label}>
      <FormCommand {...first} width="full" />
      <FormCommand {...second} width="full" />
    </div>
  );
  if (label) return <FormRow id={rowId} hidden={hidden} label={label} control={pair} note={note} />;
  return (
    <FormCommandRow id={rowId} hidden={hidden} note={note}>
      {pair}
    </FormCommandRow>
  );
}

/**
 * A labelled text box in the form's row: the label takes the label column and the box fills the control column at the field
 * height, with the field's border and radius. Its value and change handler are the caller's.
 */
export function FormText({id, rowId, hidden, label, value, onChange, placeholder, inputMode, maxLength, disabled = false, rows, textRef, ariaLabel, onKeyDown, onFocus, onBlur}: {
  id: string;
  rowId?: string;
  hidden?: boolean;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'search';
  maxLength?: number;
  disabled?: boolean;
  /** Set for a list of lines (one value per line): the box is a textarea of that many lines, at the field's width. */
  rows?: number;
  /** The textarea's ref and handlers, for a field that commits its own draft. */
  textRef?: Ref<HTMLTextAreaElement>;
  ariaLabel?: string;
  onKeyDown?: (e: ReactKeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: (e: ReactFocusEvent<HTMLTextAreaElement>) => void;
  onBlur?: (e: ReactFocusEvent<HTMLTextAreaElement>) => void;
}) {
  return (
    <FormRow
      id={rowId}
      hidden={hidden}
      label={label}
      htmlFor={id}
      control={rows ? (
        <textarea id={id} ref={textRef} rows={Math.min(rows, Math.max(1, value.split('\n').length))} className="form-field form-textarea" value={value} placeholder={placeholder}
          aria-label={ariaLabel} maxLength={maxLength} disabled={disabled} onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown} onFocus={onFocus} onBlur={onBlur} />
      ) : (
        <input id={id} type="text" className="form-field" value={value} placeholder={placeholder} inputMode={inputMode}
          maxLength={maxLength} disabled={disabled} onChange={e => onChange(e.target.value)} />
      )}
    />
  );
}

/**
 * A section heading in Properties: the section's name and its unit, "NAME · MM", in capitals. A section without a unit
 * leaves `unit` out, and its heading is the name alone. The unit is named here once, so no field repeats it.
 */
export function SectionHeading({id, name, unit, hidden}: {id?: string; name: string; unit?: string; hidden?: boolean}) {
  const text = t(name).toLocaleUpperCase();
  return <h4 id={id} className="section-heading" hidden={hidden}>{unit ? `${text} · ${unit.toLocaleUpperCase()}` : text}</h4>;
}

/** A section heading that names its unit once, in capitals: "NOMBRE · MM". */
export function unitCaption(name: string, unit = 'mm'): string {
  return `${t(name).toLocaleUpperCase()} · ${unit.toLocaleUpperCase()}`;
}

/**
 * A panel body's section: the form rows and groups that follow its heading. A section holds no caption of its own; a group
 * inside it has a FormGroup title.
 */
export function FormSection({children}: {children: ReactNode}) {
  return <div className="form-section">{children}</div>;
}

/**
 * A group of two or more commands, or a block of facts, under a sentence-case title. It is the middle level of a panel body:
 * the section heading above it, and its rows below.
 */
export function FormGroup({title, hidden, children}: {title: string; hidden?: boolean; children: ReactNode}) {
  return (
    <div className="form-group-block">
      <p className="form-group-title" hidden={hidden}>{title}</p>
      {children}
    </div>
  );
}

/** A number placeholder in the UI language's separator, so "1.2" reads "1,2" in Spanish like every value does. */
export function numberPlaceholder(stored: string): string {
  return decimalText(stored, lang);
}

/** One read-only fact: a name in the label column and its value at the right. */
export interface FormFact {
  name: string;
  value: ReactNode;
  /** Shows the desktop's tick beside the value, for a fact that reads as confirmed. */
  tick?: boolean;
}

/** Read-only rows: each name starts on the label column's edge, each value sits at the right of the control column. */
export function FormFacts({id, facts}: {id?: string; facts: FormFact[]}) {
  return (
    <dl className="form-facts" id={id}>
      {facts.map((fact) => (
        <div className="form-row form-fact" key={fact.name}>
          <dt className="form-label">{fact.name}</dt>
          <dd className="form-control">
            {fact.tick && <svg className="icon form-fact-tick" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-apply" /></svg>}
            <span>{fact.value}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

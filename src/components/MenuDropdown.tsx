import {Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode} from 'react';
import {flushSync} from 'react-dom';
import type {KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent} from 'react';
import {closePhoneSheet} from '../phoneSheetState.js';
import {viewMode} from '../viewMode.js';

// The menu bar's dropdowns. Each item runs the same command as its toolbar button, context-menu row or keyboard shortcut,
// and is disabled exactly when that command does not apply, using the same flags the toolbar uses. Nothing here is removed
// from the toolbar, inspector, context menu or shortcut sheet; the menus are one more route to the same commands.

/** One dropdown row. `key` is shown as the shortcut; `hint` is a second line of explanation (File uses it). `reason` says why
 * the row is disabled; it is visible text, so it can be read without a hover (touch has none). Shown only when disabled. */
export interface Entry {
 id: string;
 label: string;
 /** The icon-sprite symbol id (without `#`) shown before the label; phone rows use it. */
 icon?: string;
 className?: string;
 key?: string;
 hint?: string;
 disabled?: boolean;
 /** For a row that switches something on or off: whether it is on now (sets aria-pressed). */
 pressed?: boolean;
 reason?: string;
 /** Short state shown on the row's line, right-aligned: On, Off, a value or Shown now. */
 state?: string;
 run: () => void;
}
/** A label that heads a group of rows. A phone group that can fold has `section`: the heading is then a button that shows or
 * hides the rows under it. */
export interface Heading {
 heading: string;
 section?: {id: string; open: boolean; toggle: () => void; status?: {icon: string; word?: string; label: string}; oneReason?: boolean};
}
export type Row = Entry | Heading | '-';

// A dropdown: a header button that opens a list of entries. Keyboard: Enter, Space or ArrowDown on the header opens it and
// focuses the first enabled item (ArrowUp, the last); ArrowUp and ArrowDown move between enabled items and wrap; Home and End
// go to the first and last; Enter runs an item and closes the menu; Escape closes it and returns focus to the header; Tab
// closes it and moves on; ArrowLeft and ArrowRight move to the neighbouring header, opening its menu if this one was open.
// Closes on an outside press, Escape, or after an entry runs.
// The phone Menu also closes on a downward swipe of at least TITLE_SWIPE_PX on its title row.
const TITLE_SWIPE_PX = 60;
export function Dropdown({id, label, triggerLabel, badge, rows, iconOnly, onOpen, sharedReasons}: {id: string; label: string; triggerLabel?: string; badge?: ReactNode; rows: Row[]; iconOnly?: boolean; onOpen?: () => void; sharedReasons?: boolean}) {
 const [open, setOpen] = useState(false);
 // A change of view closes an open menu, whichever way the view changed (the switch, a Menu row, or a key), so no menu is left
 // drawn over the screen it was opened on.
 const view = useSyncExternalStore(viewMode.subscribe, viewMode.get);
 useEffect(() => { setOpen(false); }, [view]);
 // The row the pointer or focus is on, when it is disabled. Shared-reason menus show its reason in one line under the list.
 const [notedId, setNotedId] = useState<string | null>(null);
 const wrap = useRef<HTMLDivElement>(null);
 const trigger = useRef<HTMLButtonElement>(null);
 // Where focus goes once the menu has rendered: set when a key opens it, cleared when it is used.
 const focusOnOpen = useRef<'first' | 'last' | null>(null);
 // With shared reasons a disabled row stays focusable, so keyboard users reach its reason; it just cannot be activated.
 const enabledItems = () => Array.from(wrap.current?.querySelectorAll<HTMLButtonElement>(sharedReasons ? '[role="menuitem"]' : '[role="menuitem"]:not(:disabled)') ?? []);
 useEffect(() => {
  if (!open) return;
  const want = focusOnOpen.current;
  focusOnOpen.current = null;
  if (want) { const items = enabledItems(); const item = want === 'first' ? items[0] : items[items.length - 1]; item?.focus(); item?.scrollIntoView({block: 'nearest'}); }
  const away = (e: Event) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
  const escape = (e: KeyboardEvent) => {
   if (e.key !== 'Escape') return;
   setOpen(false);
   trigger.current?.focus();
  };
  document.addEventListener('pointerdown', away);
  document.addEventListener('keydown', escape);
  return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
 }, [open]);
 // The phone Menu is full height with no grab handle, so a downward drag on its title row closes it.
 // A drag from the list or the search field scrolls or does nothing. The row captures the pointer so the release is seen wherever it lands.
 const titleDrag = useRef<{id: number; y: number} | null>(null);
 const titleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
  if (e.button !== 0) return;
  titleDrag.current = {id: e.pointerId, y: e.clientY};
  e.currentTarget.setPointerCapture?.(e.pointerId);
 };
 const titleUp = (e: ReactPointerEvent<HTMLDivElement>) => {
  const drag = titleDrag.current;
  titleDrag.current = null;
  if (!drag || drag.id !== e.pointerId || e.type !== 'pointerup' || e.clientY - drag.y < TITLE_SWIPE_PX) return;
  setOpen(false);
  trigger.current?.focus();
 };
 // Opening a menu closes any phone sheet (Layers or Properties), so only one of them is ever open.
 const openWith = (where: 'first' | 'last' | null) => { closePhoneSheet(); onOpen?.(); focusOnOpen.current = where; setOpen(true); };
 // Runs an item: the menu closes and focus goes back to the header, so keyboard users stay where they were.
 const choose = (row: Entry) => { setOpen(false); trigger.current?.focus(); row.run(); };
 function onKeyDown(e: ReactKeyboardEvent) {
  // Keys this menu moves focus with stop here, so the canvas shortcuts (arrows nudge, Home/End reorder) do not also act on the
  // selection. Other keys pass through, so Ctrl+Z and the rest still work with a menu open. Tab closes the menu and moves on.
  if (e.key === 'Tab') {
   if (!open) return;
   flushSync(() => setOpen(false));
   trigger.current?.focus();
   return;
  }
  if (e.key === 'Escape') {
   if (!open) return;
   e.stopPropagation();
   setOpen(false);
   trigger.current?.focus();
   return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
   const headers = Array.from(wrap.current?.parentElement?.querySelectorAll<HTMLButtonElement>(':scope > .file-menu > button[aria-haspopup]') ?? []);
   const here = headers.indexOf(trigger.current!);
   const next = headers[(here + (e.key === 'ArrowRight' ? 1 : -1) + headers.length) % headers.length];
   if (!next || next === trigger.current) return;
   e.preventDefault();
   e.stopPropagation();
   setOpen(false);
   next.focus();
   if (open) next.click(); // a click without a pointer opens that menu with its first item focused
   return;
  }
  if (!open) {
   if (e.target !== trigger.current) return;
   if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    e.stopPropagation();
    openWith(e.key === 'ArrowDown' ? 'first' : 'last');
   }
   return;
  }
  const items = enabledItems();
  if (!items.length) return;
  const at = items.indexOf(document.activeElement as HTMLButtonElement);
  let target: number | null = null;
  if (e.key === 'ArrowDown') target = at < 0 ? 0 : (at + 1) % items.length;
  else if (e.key === 'ArrowUp') target = at < 0 ? items.length - 1 : (at - 1 + items.length) % items.length;
  else if (e.key === 'Home') target = 0;
  else if (e.key === 'End') target = items.length - 1;
  if (target !== null) { e.preventDefault(); e.stopPropagation(); items[target].focus(); items[target].scrollIntoView({block: 'nearest'}); }
 }
 // One reason line for a shared-reason menu (Edit): it is drawn on the row the pointer or focus is on, else the first disabled row.
 const disabledRows = rows.filter((r): r is Entry => typeof r === 'object' && 'id' in r && Boolean(r.disabled && r.reason));
 const reasonRowId = sharedReasons ? (disabledRows.find(r => r.id === notedId) ?? disabledRows[0])?.id : undefined;
 // The phone Menu draws one reason line per group, under its heading: the reason most of the group's disabled rows give. A row
 // draws its own reason only when it differs from that line, and always keeps it as its tooltip.
 const groupReasons = new Map<number, string>();
 // A row draws its own reason on the phone Menu only when it differs from its group's line, so no reason is lost and none is repeated.
 const rowReasonShown = new Set<string>();
 if (id === 'phoneMenu') {
  let heading = -1;
  let tally = new Map<string, number>();
  let pending: Entry[] = [];
  // A group marked oneReason (Arrange) draws no row reasons at all: its one line stands for every disabled row in it.
  let oneReason = false;
  const close = () => {
   let best: string | undefined;
   for (const [reason, count] of tally) if (best === undefined || count > (tally.get(best) ?? 0)) best = reason;
   if (heading >= 0 && best !== undefined) groupReasons.set(heading, best);
   for (const row of pending) if (!oneReason && row.reason !== best) rowReasonShown.add(row.id);
   pending = [];
  };
  rows.forEach((row, i) => {
   if (row === '-') return;
   if ('heading' in row) { close(); heading = i; oneReason = Boolean(row.section?.oneReason); tally = new Map(); return; }
   if (row.disabled && row.reason) {
    tally.set(row.reason, (tally.get(row.reason) ?? 0) + 1);
    pending.push(row);
   }
  });
  close();
 }
 const quietRowReasons = id === 'phoneMenu';
 return (
  <div className="file-menu" ref={wrap} onKeyDown={onKeyDown}>
   <button ref={trigger} type="button" id={id} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? `${id}List` : undefined}
    className={iconOnly ? 'icon-button chrome-state menu-trigger chrome-control chrome-trigger chrome-square' : 'chrome-state chrome-control chrome-trigger'} aria-label={iconOnly ? (triggerLabel ?? label) : undefined} title={iconOnly ? (triggerLabel ?? label) : undefined}
    onClick={e => {
     // A click with no pointer (detail 0) came from the keyboard: Enter or Space opens the menu and focuses its first item.
     const keyboard = e.detail === 0;
     // Opening the phone Menu closes any Layers or Properties sheet, so the list is not under a sheet.
     if (open) setOpen(false); else { if (id === 'phoneMenu') closePhoneSheet(); openWith(keyboard ? 'first' : null); }
    }}>{iconOnly ? <><svg className="icon" aria-hidden="true"><use href="#i-menu" /></svg>{badge}</> : label}</button>
   {open && (
    <div role="menu" id={`${id}List`} className="file-menu-list">
     {id === 'phoneMenu' && (
      <div role="presentation" className="menu-title" data-menu-title="" onPointerDown={titleDown} onPointerUp={titleUp} onPointerCancel={titleUp}>{label}</div>
     )}
     {rows.map((row, i) => {
      if (row === '-') return <hr key={`sep${i}`} className="menu-sep" />;
      if ('heading' in row && row.section) {
       // A folding group's heading is a menu item, so arrow keys reach it. Enter or a tap folds or unfolds the group and keeps the Menu open.
       const groupReason = row.section.open ? groupReasons.get(i) : undefined;
       return (
        <Fragment key={`head${i}`}>
         <button type="button" role="menuitem" id={row.section.id} aria-expanded={row.section.open} className="menu-heading menu-section" onClick={row.section.toggle}>
          <svg className="icon menu-icon" aria-hidden="true"><use href={row.section.open ? '#i-chevron' : '#i-chevron-right'} /></svg>
          <span>{row.heading}</span>
          {row.section.status && <span className="menu-status" role="img" aria-label={row.section.status.label} title={row.section.status.label}><svg className="icon" aria-hidden="true"><use href={`#${row.section.status.icon}`} /></svg>{row.section.status.word && <span className="menu-status-word" aria-hidden="true">{row.section.status.word}</span>}</span>}
         </button>
         {groupReason && <small className="menu-reason menu-group-reason">{groupReason}</small>}
        </Fragment>
       );
      }
      if ('heading' in row) return <div key={`head${i}`} role="presentation" className="menu-heading">{row.heading}</div>;
      const shared = Boolean(sharedReasons) && row.disabled;
      return (
       <button key={row.id} type="button" role="menuitem" id={row.id} disabled={row.disabled && !sharedReasons}
        aria-disabled={shared || undefined} title={shared || (quietRowReasons && row.disabled) ? row.reason : undefined}
        onFocus={() => { if (shared) setNotedId(row.id); }} onPointerEnter={() => { if (shared) setNotedId(row.id); }}
        className={[row.key || row.icon ? 'menu-item' : '', row.className].filter(Boolean).join(' ') || undefined} aria-pressed={row.pressed}
        onClick={() => { if (!row.disabled) choose(row); }}>
        {row.icon && <svg className="icon menu-icon" aria-hidden="true"><use href={`#${row.icon}`} /></svg>}
        <span>{row.label}</span>
        {row.key && <kbd>{row.key}</kbd>}
        {row.state && <small className="menu-state">{row.state}</small>}
        {row.hint && <small>{row.hint}</small>}
        {(sharedReasons ? row.id === reasonRowId : row.disabled && row.reason) && <small className={quietRowReasons && !rowReasonShown.has(row.id) ? 'menu-reason menu-reason-quiet' : 'menu-reason'}>{row.reason}</small>}
       </button>
      );
     })}
    </div>
   )}
  </div>
 );
}

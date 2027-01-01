import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {DragEvent, MouseEvent} from 'react';
import {documentState} from '../documentState.js';
import {selectionState} from '../selectionState.js';
import {layersActions} from '../layersState.js';
import {sewingCountsState} from '../sewingCountsState.js';
import {threadTotalsState} from '../threadTotalsState.js';
import {compileIssueState} from '../compileIssueState.js';
import {inspectorOpenState, toggleInspectorOpen} from '../inspectorOpenState.js';
import {closePhoneSheet, openPropertiesAfterStitchesPick} from '../phoneSheetState.js';
import {LAYER_MOVED_EVENT} from '../sewingOrder.js';
import {lang, t} from '../i18n.js';
import {selectionChange} from '../objectListSelection.js';
import type {Click} from '../objectListSelection.js';
import {letteringLayerName} from '../objectNames.js';
import {useCompactLayout} from '../compactLayout';
import {Figure} from './Figure';
import {RowTag} from './RowTag';
import {CloseButton} from './CloseButton';
// The object list in sewing order, rendered by React. It is a listbox: each row is an option that a click, or Enter or Space,
// selects (Shift selects a range from the anchor, Ctrl or Cmd adds or removes one row). Hide and Lock are their own buttons beside each row, not inside it. Groups collapse,
// a double click renames, and rows drag to reorder. Ids and classes match the markup it replaced, because the styles and tests use them.
interface Obj {
 id: string;
 name?: string;
 kind: string;
 thread?: string;
 stitch?: string;
 visible?: boolean;
 locked?: boolean;
 groupId?: string;
}
// The icon of each stitch type, the same ones the stitch type cards show.
const STITCH_ICON: Record<string, string> = {
 fill: 'i-fill',
 run: 'i-run',
 satin: 'i-satin',
 motif: 'i-loops',
 sequin: 'i-ripple',
 bead: 'i-bead',
 bling: 'i-bling',
};
const icon = (name: string) => <svg className="icon" aria-hidden="true"><use href={`#${name}`} /></svg>;
type Drop = {id: string; after: boolean};
// How a click or key press selects: Shift is a range, Ctrl or Cmd toggles one row, anything else replaces the selection.
const clickOf = (e: {shiftKey: boolean; ctrlKey: boolean; metaKey: boolean}): Click => (e.shiftKey ? 'range' : e.ctrlKey || e.metaKey ? 'toggle' : 'plain');
type Entry = {kind: 'group'; groupId: string; members: Obj[]; open: boolean} | {kind: 'row'; o: Obj; depth: number};

// Groups are listed once, at their first member; the members follow, unless the group is collapsed.
function entriesOf(objects: Obj[], collapsed: Set<string>): Entry[] {
 const out: Entry[] = [], seen = new Set<string>();
 for (const o of objects) {
  if (seen.has(o.id)) continue;
  if (o.groupId) {
   const members = objects.filter(v => v.groupId === o.groupId);
   members.forEach(m => seen.add(m.id));
   const open = !collapsed.has(o.groupId);
   out.push({kind: 'group', groupId: o.groupId, members, open});
   if (open) for (const m of members) out.push({kind: 'row', o: m, depth: 1});
  } else {
   seen.add(o.id);
   out.push({kind: 'row', o, depth: 0});
  }
 }
 return out;
}

// A group's stitches are the sum of its members' counts, if any member has one.
function groupCount(members: Obj[], counts: Record<string, number>): number | undefined {
 const known = members.map(m => counts[m.id]).filter((n): n is number => n !== undefined);
 return known.length ? known.reduce((sum, n) => sum + n, 0) : undefined;
}

function useObjects(): Obj[] {
 const {doc} = useSyncExternalStore(documentState.subscribe, documentState.get);
 return doc.objects ?? [];
}

// The heading: the object count and the colours used in the last compiled plan, the same figure the Document panel shows.
// The page scroll before the inspector was opened from the Properties button, restored when it is folded again.
let scrollBeforeOpen: number | null = null;
export function ObjectListHead() {
 const objects = useObjects();
 const n = objects.length;
 const totals = useSyncExternalStore(threadTotalsState.subscribe, threadTotalsState.get);
 const objectsText = n === 1 ? t('1 object') : t('{n} objects', {n});
 const colours = totals?.colours ?? 0;
 const coloursText = colours === 1 ? t('1 color used') : t('{m} colors used', {m: colours});
 const compact = useCompactLayout();
 const open = useSyncExternalStore(inspectorOpenState.subscribe, inspectorOpenState.get);
 // At the stacked widths the inspector sits below the canvas, so this button is the way up to it; it folds it away again.
 // Opening scrolls the inspector into view, since it starts below the fold. (Phones use the dock's Properties button instead.)
 const toggle = () => {
  const opening = !inspectorOpenState.get();
  if (opening) scrollBeforeOpen = window.scrollY;
  toggleInspectorOpen();
  // Folding it away puts the page back where it was, so the header is not left scrolled out of view.
  requestAnimationFrame(() => {
   if (opening) document.getElementById('inspector')?.scrollIntoView({block: 'start'});
   else if (scrollBeforeOpen !== null) window.scrollTo({top: scrollBeforeOpen});
   scrollBeforeOpen = null;
  });
 };
 return (
  <div className="layers-head">
   <h2 className="section-heading sheet-title" tabIndex={-1}>{t('Layers')}</h2>
   {compact ? (
    <span className="layers-count">
     <Figure icon="i-layers" value={String(n)} label={objectsText} />
     {totals ? <Figure icon="i-colours" value={String(colours)} label={coloursText} /> : null}
    </span>
   ) : (
    <span className="layers-count">{totals ? `${objectsText} · ${colours === 1 ? t('1 color') : t('{m} colors', {m: colours})}` : objectsText}</span>
   )}
   <button type="button" className="inspector-toggle chrome-state" aria-expanded={open} aria-pressed={open} aria-controls="inspector" title={t('Properties')} aria-label={t('Properties')} onClick={toggle}>
    <svg className="icon" aria-hidden="true" focusable="false"><use href="#i-sliders" /></svg>
   </button>
   <CloseButton onClick={closePhoneSheet} />
  </div>
 );
}

// The name field of a row being renamed. Enter or leaving the field keeps the text, Escape drops it.
function RenameField({name, onDone}: {name: string; onDone: (text: string | null) => void}) {
 const ref = useRef<HTMLInputElement>(null);
 const finished = useRef(false);
 useEffect(() => {
  ref.current?.focus();
  ref.current?.select();
 }, []);
 const done = (keep: boolean) => {
  if (finished.current || !ref.current) return;
  finished.current = true;
  onDone(keep ? ref.current.value : null);
 };
 return (
  <input
   ref={ref}
   className="row-rename"
   defaultValue={name}
   maxLength={120}
   onClick={e => e.stopPropagation()}
   onKeyDown={e => {
    e.stopPropagation();
    if (e.key === 'Enter') done(true);
    else if (e.key === 'Escape') done(false);
   }}
   onBlur={() => done(true)}
  />
 );
}

// The stitch count as the row shows it. Before any count exists, a row the failed compile names says so instead of showing nothing.
const stitchesText = (count: number) => (count === 1 ? t('1 stitch') : t('{n} stitches', {n: count}));
const countText = (count: number | undefined, warning: string | undefined) => {
 if (count !== undefined) return stitchesText(count);
 return warning ? t('not compiled') : '';
};

function ObjectRow({o, depth, selected, dropping, renaming, count, warning, onRenameDone, onSelect, onToggleVisible, onToggleLock}: {
 o: Obj;
 depth: number;
 selected: boolean;
 dropping: Drop | null;
 renaming: boolean;
 count: number | undefined;
 warning: string | undefined;
 onRenameDone: (text: string | null) => void;
 onSelect: (click: Click) => void;
 onToggleVisible: () => void;
 onToggleLock: () => void;
}) {
 const name = o.kind === 'text' ? letteringLayerName(o.name) || o.kind : o.name || o.kind;
 const hidden = o.visible === false, locked = Boolean(o.locked);
 const drop = dropping && (dropping.after ? 'drop-after' : 'drop-before');
 const cls = ['object-row', selected && 'selected', hidden && 'is-hidden', locked && 'is-locked', drop].filter(Boolean).join(' ');
 const stitchIcon = o.kind === 'stitch_layer' ? undefined : STITCH_ICON[o.stitch ?? ''];
 const kindText = (o.kind === 'stitch_layer' ? t('stitch layer') : t(o.stitch)) || '';
 const countLabel = countText(count, warning);
 // A counted row's label is its number and its word. On a mouse desktop the number sits beside a needle icon and the word is
 // visually hidden, so the name keeps the room it needs; the full label stays in the count's title and in the DOM.
 // The row's name is translated for display and for its label, so the label says what the row shows: a Spanish row reads
 // "Hoja", not "Leaf", and no English object name from the starter design reaches the screen reader.
 const spokenName = t(name);
 const rowLabel = [spokenName, kindText, countLabel].filter(Boolean).join(' · ');
 // Hide and Lock are siblings of the row, not descendants: a list item may hold buttons, a button may not hold buttons. The row
 // takes its name from its visible text (name, stitch type and count), so the spoken name matches what is on screen.
 return (
  <div className={depth > 0 ? 'object-line is-member' : 'object-line'} role="listitem">
   <div
    className={cls}
    data-id={o.id}
    draggable={true}
    tabIndex={0}
    role="button"
    aria-label={rowLabel}
    title={rowLabel}
    aria-pressed={selected}
    onKeyDown={e => {
     if (e.target !== e.currentTarget) return;
     if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(clickOf(e));
     }
    }}
   >
    <i className="swatch" style={{background: o.thread}} />
    {stitchIcon && <svg className="icon row-icon" aria-hidden="true"><use href={`#${stitchIcon}`} /></svg>}
    <span className="row-text">
     {renaming ? <RenameField name={o.name || ''} onDone={onRenameDone} /> : <span className="row-name" title={spokenName}>{spokenName}{' '}</span>}
     {/* The type label may shorten; the count is its own box and never does, so a long label cannot cut the number.
         On a mouse desktop the type label is visually hidden (the row is one line of name and count) but stays in the DOM, so the spoken name is complete. */}
     <RowTag kind={kindText ? <span className="row-kind">{kindText}</span> : undefined} count={count} countLabel={countLabel} />
    </span>
    {warning && <span className="row-warn" role="img" aria-label={warning} title={warning}>⚠</span>}
   </div>
   <button
    type="button"
    className="row-btn row-eye"
    aria-label={`Hide ${name}`}
    aria-pressed={hidden}
    title={`Hide ${name}`}
    onClick={onToggleVisible}
   >
    {icon(hidden ? 'i-eye-off' : 'i-eye')}
   </button>
   <button
    type="button"
    className={`row-btn row-lock${locked ? ' on' : ''}`}
    aria-label={`Lock ${name}`}
    aria-pressed={locked}
    title={`Lock ${name}`}
    onClick={onToggleLock}
   >
    {icon(locked ? 'i-lock' : 'i-unlock')}
   </button>
  </div>
 );
}

function GroupRow({groupId, members, open, selectedIds, count, warning, onSelect, onToggleOpen, onToggleVisible, onToggleLock}: {
 groupId: string;
 members: Obj[];
 open: boolean;
 selectedIds: Set<string>;
 count: number | undefined;
 warning: string | undefined;
 onSelect: (click: Click) => void;
 onToggleOpen: () => void;
 onToggleVisible: () => void;
 onToggleLock: () => void;
}) {
 const all = members.every(m => selectedIds.has(m.id));
 const hiddenAll = members.every(m => m.visible === false);
 const lockedAll = members.every(m => m.locked);
 // The row names the group with a noun, not the Group command's verb ("Agrupar"); the English key is the same word, so the choice is by language.
 const groupNoun = lang === 'es' ? 'Grupo' : 'Group';
 // Hide and Lock take the name the Group command's count gives; the row itself shows the noun, its member count and the stitch count.
 const name = `${groupNoun} · ${t('{n} objects', {n: members.length})}`;
 const countLabel = countText(count, warning);
 const groupWord = lang === 'es' ? 'objetos' : 'objects';
 const rowLabel = [name, countLabel].filter(Boolean).join(' · ');
 return (
  <div className="object-line group-line" role="listitem">
   <button type="button" className="row-btn group-caret" aria-label={`${open ? 'Collapse' : 'Expand'} group`} aria-expanded={open} onClick={onToggleOpen}>
    {icon(open ? 'i-chevron' : 'i-chevron-right')}
   </button>
   <div
    className={['group-row', all && 'selected', hiddenAll && 'is-hidden', lockedAll && 'is-locked'].filter(Boolean).join(' ')}
    data-group={groupId}
    tabIndex={0}
    role="button"
    aria-label={rowLabel}
    title={rowLabel}
    aria-pressed={all}
    onKeyDown={e => {
     if (e.target !== e.currentTarget) return;
     if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(clickOf(e));
     }
    }}
   >
    <svg className="icon row-icon group-glyph" aria-hidden="true"><use href="#i-group" /></svg>
    <span className="row-text">
     <span className="row-name" title={groupNoun}>{groupNoun}</span>
     <RowTag
      kind={
       <span className="row-kind">
        <svg className="icon row-count-icon" aria-hidden="true"><use href="#i-layers" /></svg>
        <span className="row-count-num">{members.length}</span>
        <span className="row-count-unit"> {groupWord}</span>
       </span>
      }
      count={count}
      countLabel={countLabel}
     />
    </span>
    {warning && <span className="row-warn" role="img" aria-label={warning} title={warning}>⚠</span>}
   </div>
   <button type="button" className="row-btn row-eye" aria-label={`Hide ${name}`} aria-pressed={hiddenAll} title={`Hide ${name}`} onClick={onToggleVisible}>
    {icon(hiddenAll ? 'i-eye-off' : 'i-eye')}
   </button>
   <button type="button" className={`row-btn row-lock${lockedAll ? ' on' : ''}`} aria-label={`Lock ${name}`} aria-pressed={lockedAll} title={`Lock ${name}`} onClick={onToggleLock}>
    {icon(lockedAll ? 'i-lock' : 'i-unlock')}
   </button>
  </div>
 );
}

// Scrolls the panel that holds a row the least that shows the whole row, as block 'nearest' does. Only that panel moves, never the page.
function revealInPanel(row: HTMLElement) {
 let panel = row.parentElement;
 while (panel && !/(auto|scroll)/.test(getComputedStyle(panel).overflowY)) panel = panel.parentElement;
 if (!panel) return;
 const box = panel.getBoundingClientRect(), r = row.getBoundingClientRect();
 if (r.top < box.top) panel.scrollTop -= box.top - r.top;
 else if (r.bottom > box.bottom) panel.scrollTop += r.bottom - box.bottom;
}

export function ObjectList() {
 const objects = useObjects();
 const sel = useSyncExternalStore(selectionState.subscribe, selectionState.get);
 const listRef = useRef<HTMLDivElement>(null);
 // A newly selected row, a new shape or one picked on the canvas, is brought into view within its panel.
 useEffect(() => {
  const id = sel.selected;
  if (!id || !listRef.current) return;
  const row = [...listRef.current.querySelectorAll<HTMLElement>('.object-row')].find(r => r.dataset.id === id);
  if (row) revealInPanel(row);
 }, [sel.selected]);
 // An arrange command keeps the selection, so the moved row is revealed by the command's event, once the list has re-rendered.
 useEffect(() => {
  const reveal = () => {
   requestAnimationFrame(() => {
    const id = selectionState.get().selected;
    const row = id && listRef.current ? [...listRef.current.querySelectorAll<HTMLElement>('.object-row')].find(r => r.dataset.id === id) : undefined;
    if (row) revealInPanel(row);
   });
  };
  window.addEventListener(LAYER_MOVED_EVENT, reveal);
  return () => window.removeEventListener(LAYER_MOVED_EVENT, reveal);
 }, []);
 const counts = useSyncExternalStore(sewingCountsState.subscribe, sewingCountsState.get);
 const issue = useSyncExternalStore(compileIssueState.subscribe, compileIssueState.get);
 // The reason a failed compile gives, on the rows it names. The counts above stay on their rows meanwhile.
 const warningFor = (id: string) => (issue?.objectIds.includes(id) ? t('Can\'t compile: {e}', {e: t(issue.message)}) : undefined);
 const groupWarning = (members: Obj[]) => members.map(m => warningFor(m.id)).find(Boolean);
 const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
 const [renaming, setRenaming] = useState<string | null>(null);
 const [drop, setDrop] = useState<Drop | null>(null);
 const dragging = useRef<string | null>(null);
  const idsOfGroup = (groupId: string) => objects.filter(o => o.groupId === groupId).map(o => o.id);
 const idsWithGroup = (id: string) => {
  const g = objects.find(o => o.id === id)?.groupId;
  return g ? idsOfGroup(g) : [id];
 };
 // The anchor: the row last clicked with a plain or Ctrl/Cmd click. A Shift-click selects from it to the clicked row.
 const anchor = useRef<string | null>(null);
 // The rows as the list shows them, each with the ids it selects: a group row and the rows inside it select all the members.
 const entries = entriesOf(objects, collapsed);
 const rows = entries.map(entry => (entry.kind === 'group' ? entry.members.map(m => m.id) : idsWithGroup(entry.o.id)));
 // Selecting a row or group is the same whether a click or the keyboard (Enter or Space) asks for it. The index is the entry's
 // own, not found by id: an open group's header also lists its members, so an id match would land on the header.
 const pick = (at: number, click: Click) => {
  if (at < 0) return;
  const change = selectionChange(rows, sel.multi, anchor.current, at, click);
  if (!change) return;
  anchor.current = change.anchor;
  layersActions.select(change.ids, change.primary);
  openPropertiesAfterStitchesPick();
 };
 const selectRow = (id: string, click: Click) => pick(entries.findIndex(e => e.kind === 'row' && e.o.id === id), click);
 const selectGroup = (groupId: string, click: Click) => pick(entries.findIndex(e => e.kind === 'group' && e.groupId === groupId), click);
 // Hide and Lock toggle the given objects: they show or unlock unless every one already is.
 const toggleVisible = (ids: string[]) => {
  const hide = !objects.filter(o => ids.includes(o.id)).every(o => o.visible === false);
  layersActions.setVisible(ids, !hide);
 };
 const toggleLocked = (ids: string[]) => {
  const lock = !objects.filter(o => ids.includes(o.id)).every(o => o.locked);
  layersActions.setLocked(ids, lock);
 };
 const toggleGroupOpen = (groupId: string) => {
  setCollapsed(c => {
   const next = new Set(c);
   if (next.has(groupId)) next.delete(groupId);
   else next.add(groupId);
   return next;
  });
 };
 // One handler for the rows and group rows: it reads the row or group the click landed on. Hide, Lock and the group caret are
 // their own buttons, beside the row, with their own handlers.
 const onClick = (e: MouseEvent<HTMLDivElement>) => {
  const target = e.target as Element;
  const head = target.closest<HTMLElement>('.group-row');
  const row = target.closest<HTMLElement>('.object-row');
  if (head) {
   selectGroup(head.dataset.group!, clickOf(e));
   return;
  }
  if (!row) return;
  const id = row.dataset.id!;
  const click = clickOf(e);
  // A double-click on a name renames it. The browser counts the clicks (detail 2 on the second), so a click that merely
  // follows another one, with a menu or a Shift/Ctrl click in between, is not a double-click.
  if (click === 'plain' && e.detail === 2 && target.closest('.row-name')) {
   setRenaming(id);
   return;
  }
  selectRow(id, click);
 };
 const onDragStart = (e: DragEvent<HTMLDivElement>) => {
  const row = (e.target as Element).closest<HTMLElement>('.object-row');
  if (!row) return;
  dragging.current = row.dataset.id!;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', row.dataset.id!);
 };
 const onDragOver = (e: DragEvent<HTMLDivElement>) => {
  const row = (e.target as Element).closest<HTMLElement>('.object-row');
  if (!dragging.current || !row || row.dataset.id === dragging.current) return;
  e.preventDefault();
  const r = row.getBoundingClientRect();
  const next = {id: row.dataset.id!, after: e.clientY > r.top + r.height / 2};
  setDrop(d => (d && d.id === next.id && d.after === next.after ? d : next));
 };
 const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
  if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null);
 };
 const onDrop = (e: DragEvent<HTMLDivElement>) => {
  const row = (e.target as Element).closest<HTMLElement>('.object-row');
  const from = dragging.current;
  setDrop(null);
  if (!from || !row || row.dataset.id === from) {
   dragging.current = null;
   return;
  }
  e.preventDefault();
  const fromIndex = objects.findIndex(o => o.id === from), target = objects.findIndex(o => o.id === row.dataset.id);
  const after = e.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
  let to = target + (after ? 1 : 0);
  if (fromIndex < to) to--;
  dragging.current = null;
  if (to !== fromIndex) layersActions.reorder(from, to);
 };
 const onDragEnd = () => {
  dragging.current = null;
  setDrop(null);
 };
 return (
  <div id="objects" ref={listRef} onClick={onClick} onDragStart={onDragStart} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop} onDragEnd={onDragEnd}>
   {issue && <div className="list-warning" role="status">{t('⚠ Can\'t compile: {e}', {e: t(issue.message)})}</div>}
   {objects.length === 0 && <p className="sel-hint empty-hint">{t('No objects yet. Draw a shape or import an image to start.')}</p>}
   {objects.length > 0 && (
    <div className="object-rows" role="list" aria-label={t('Layers')}>
     {entriesOf(objects, collapsed).map(entry => entry.kind === 'group' ? (
      <GroupRow
       key={`group:${entry.groupId}`}
       groupId={entry.groupId}
       members={entry.members}
       open={entry.open}
       selectedIds={sel.multi}
       count={groupCount(entry.members, counts)}
       warning={groupWarning(entry.members)}
       onSelect={click => selectGroup(entry.groupId, click)}
       onToggleOpen={() => toggleGroupOpen(entry.groupId)}
       onToggleVisible={() => toggleVisible(entry.members.map(m => m.id))}
       onToggleLock={() => toggleLocked(entry.members.map(m => m.id))}
      />
     ) : (
      <ObjectRow
       key={entry.o.id}
       o={entry.o}
       depth={entry.depth}
       selected={sel.multi.has(entry.o.id)}
       dropping={drop && drop.id === entry.o.id ? drop : null}
       renaming={renaming === entry.o.id}
       count={counts[entry.o.id]}
       warning={warningFor(entry.o.id)}
       onRenameDone={text => {
        setRenaming(null);
        layersActions.rename(entry.o.id, text);
       }}
       onSelect={click => selectRow(entry.o.id, click)}
       onToggleVisible={() => toggleVisible([entry.o.id])}
       onToggleLock={() => toggleLocked([entry.o.id])}
      />
     ))}
    </div>
   )}
  </div>
 );
}

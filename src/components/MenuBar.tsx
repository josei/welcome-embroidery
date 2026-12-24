import {useRef, useState, useSyncExternalStore} from 'react';
import {toolActions} from '../toolMode.js';
import {toolbarActions} from '../toolbarCommands';
import {multiSelectState} from '../multiSelectState';
import {nodeActions, nodeButtonsState} from '../nodeButtonsState.js';
import {actionState} from '../actionState.js';
import {addPhoto} from '../photoCommands';
import {setTraceDialogOpen} from '../traceDialogState.js';
import {phoneSheetState, togglePhoneSheet, usePhoneWidth} from '../phoneSheetState.js';
import {alignActions, alignState} from '../alignState.js';
import {clipboardState} from '../clipboardState.js';
import {selectionState} from '../selectionState.js';
import {selectionToolbarActions, selectionToolbarState} from '../selectionToolbarState.js';
import {moveSelection} from '../sewingOrder.js';
import {hasFilePicker, newProject, projectSave, projectSaveAs} from '../projectIO.js';
import {t} from '../i18n.js';
import {runCommand} from '../commandRegistry';
import {setPaletteOpen} from '../commandPaletteState';
import {shortcutForCommand} from '../shortcutTable.js';
import {gridActions, gridState, GRID_SPACINGS} from '../gridState.js';
import {gridSnapActions, gridSnapState} from '../gridSnapState.js';
import {gridShownState, toggleGridShown} from '../gridState.js';
import {zoomActions} from '../zoomState';
import {toastActions} from '../toastState.js';
import {snapObjActions, snapObjState} from '../snapObjState.js';
import {statusState} from '../statusState.js';
import {openExportDialog} from '../exportCommands';
import {setSettingsOpen} from '../settingsState';
import {issuesSheetState} from '../issuesSheetState';
import {setShortcutsOpen} from '../shortcutsState';
import {agentLinkState} from '../agentLinkState';
import {viewActions, viewMode} from '../viewMode.js';
import {documentState, documentNow} from '../documentState.js';
import {saveState} from '../saveState.js';
import {saveStatusIcon, saveStatusShortWord, saveStatusWords} from '../saveMark.js';
import {menuReason, NEEDS_ONE, NEEDS_TWO, NEEDS_THREE} from '../menuReasons.js';
import {useTabletBar, useWideLandscapeTablet} from '../tabletLayoutState.js';
import {useLandscapeRail} from './ContextBar';
import {Dropdown, type Entry, type Row} from './MenuDropdown';

/** Save and Save As, the same commands as the floppy icon and Ctrl+S / Ctrl+Shift+S. Each item says which way it saves in this
 * browser: to the file the user picks, or as a download. The File menu and the phone Menu both list them. */
function saveRows(): Row[] {
 const picker = hasFilePicker();
 return [
  {id: 'menuSave', label: t('Save'), hint: picker ? t('Writes to the file you chose') : t('Downloads the project file'), run: () => void projectSave()},
  {id: 'menuSaveAs', label: t('Save As'), hint: picker ? t('Choose a new file') : t('Download under a name you type'), run: () => void projectSaveAs()},
 ];
}

/** The File menu: Save and Save As, then the command palette. Shown at desktop widths; the phone Menu lists the same rows. */
export function FileMenu() {
 const rows: Row[] = [
  ...saveRows(),
  '-',
  {id: 'menuCommandPalette', label: t('Command palette'), key: shortcutForCommand('openPalette'), run: () => setPaletteOpen(true)},
 ];
 return <Dropdown id="fileMenu" label={t('File')} rows={rows} />;
}

/** What the reason lookups need from the selection and the document. Re-renders when either changes. */
function useReasonContext() {
 const selection = useSyncExternalStore(selectionState.subscribe, selectionState.get);
 useSyncExternalStore(documentState.subscribe, documentState.get);
 const objects = (documentNow().doc.objects ?? []) as ReasonObjects;
 const picked = [...selection.multi].map(id => objects.find(o => o.id === id)).filter((o): o is ReasonObjects[number] => Boolean(o));
 const ordered = picked.slice().sort((a, b) => objects.indexOf(a) - objects.indexOf(b));
 return {count: selection.multi.size, selNode: selection.selNode, primary: objects.find(o => o.id === selection.selected), top: ordered.at(-1), picked};
}
type ReasonObjects = Array<{id?: string; kind?: string; groupId?: unknown; clipId?: unknown; mask?: unknown; along?: unknown; closed?: boolean; handles?: unknown[]}>;

/** The Edit menu's rows: history, the clipboard, duplicate, select all and delete. */
export function useEditRows(): Row[] {
 const actions = useSyncExternalStore(actionState.subscribe, actionState.get);
 const selection = useSyncExternalStore(selectionState.subscribe, selectionState.get);
 const clip = useSyncExternalStore(clipboardState.subscribe, clipboardState.get);
 const noneSelected = selection.multi.size === 0;
 const rows: Row[] = [
  {id: 'menuUndo', label: t('Undo'), key: shortcutForCommand('undo'), disabled: actions.undo, reason: t('Nothing to undo'), run: () => runCommand('undo')},
  {id: 'menuRedo', label: t('Redo'), key: shortcutForCommand('redo'), disabled: actions.redo, reason: t('Nothing to redo'), run: () => runCommand('redo')},
  '-',
  {id: 'menuCut', label: t('Cut'), key: shortcutForCommand('cut'), disabled: noneSelected, reason: t(NEEDS_ONE), run: () => runCommand('cut')},
  {id: 'menuCopy', label: t('Copy'), key: shortcutForCommand('copy'), disabled: noneSelected, reason: t(NEEDS_ONE), run: () => runCommand('copy')},
  {id: 'menuPaste', label: t('Paste'), key: shortcutForCommand('paste'), disabled: !clip.clipboard, reason: t('Copy something first'), run: () => runCommand('paste')},
  '-',
  {id: 'menuDuplicate', label: t('Duplicate'), key: shortcutForCommand('duplicate'), disabled: actions.duplicate, reason: t(NEEDS_ONE), run: () => runCommand('duplicate')},
  {id: 'menuSelectAll', label: t('Select all'), key: shortcutForCommand('selectAll'), run: () => runCommand('selectAll')},
  '-',
  {id: 'menuCommandPalette', label: t('Command palette'), key: shortcutForCommand('openPalette'), run: () => setPaletteOpen(true)},
  {id: 'menuRepeat', label: t('Repeat last action'), key: shortcutForCommand('repeatLast'), run: () => runCommand('repeatLast')},
  '-',
  {id: 'menuDelete', label: t('Delete'), key: 'Del', disabled: actions.remove, reason: t(NEEDS_ONE), run: () => runCommand('delete')},
 ];
 return rows;
}

/** The Edit menu. */
export function EditMenu() {
 return <Dropdown id="editMenu" label={t('Edit')} rows={useEditRows()} sharedReasons />;
}

/** The Arrange menu's rows: align and distribute, flip, sewing order (front and back) and the boolean shape operations. */
export function useArrangeRows(): Row[] {
 const align = useSyncExternalStore(alignState.subscribe, alignState.get);
 const toolbar = useSyncExternalStore(selectionToolbarState.subscribe, selectionToolbarState.get);
 const selection = useSyncExternalStore(selectionState.subscribe, selectionState.get);
 const noneSelected = selection.multi.size === 0;
 const press = (name: string) => () => alignActions.press(name);
 const flip = (name: 'flipH' | 'flipV') => () => selectionToolbarActions.press(name);
 const bool = (name: 'subtract' | 'union' | 'intersect') => () => selectionToolbarActions.press(name);
 const rows: Row[] = [
  {id: 'menuAlignLeft', label: t('Align left'), disabled: align.align, reason: t(NEEDS_ONE), run: press('left')},
  {id: 'menuAlignHCenter', label: t('Align horizontal centers'), disabled: align.align, reason: t(NEEDS_ONE), run: press('hcenter')},
  {id: 'menuAlignRight', label: t('Align right'), disabled: align.align, reason: t(NEEDS_ONE), run: press('right')},
  {id: 'menuAlignTop', label: t('Align top'), disabled: align.align, reason: t(NEEDS_ONE), run: press('top')},
  {id: 'menuAlignVCenter', label: t('Align vertical centers'), disabled: align.align, reason: t(NEEDS_ONE), run: press('vcenter')},
  {id: 'menuAlignBottom', label: t('Align bottom'), disabled: align.align, reason: t(NEEDS_ONE), run: press('bottom')},
  '-',
  {id: 'menuDistributeH', label: t('Distribute horizontally'), disabled: align.distribute, reason: t(NEEDS_THREE), run: press('horizontal')},
  {id: 'menuDistributeV', label: t('Distribute vertically'), disabled: align.distribute, reason: t(NEEDS_THREE), run: press('vertical')},
  '-',
  {id: 'menuFlipH', label: t('Flip horizontally'), disabled: toolbar.flip, reason: t(NEEDS_ONE), run: flip('flipH')},
  {id: 'menuFlipV', label: t('Flip vertically'), disabled: toolbar.flip, reason: t(NEEDS_ONE), run: flip('flipV')},
  '-',
  {id: 'menuToFront', label: t('Bring to front'), key: 'End', disabled: noneSelected, reason: t(NEEDS_ONE), run: () => moveSelection('front')},
  {id: 'menuToBack', label: t('Send to back'), key: 'Home', disabled: noneSelected, reason: t(NEEDS_ONE), run: () => moveSelection('back')},
  '-',
  {id: 'menuSubtract', label: t('Subtract'), disabled: toolbar.subtract, reason: t(NEEDS_TWO), run: bool('subtract')},
  {id: 'menuUnion', label: t('Union'), disabled: toolbar.union, reason: t(NEEDS_TWO), run: bool('union')},
  {id: 'menuIntersect', label: t('Intersect'), disabled: toolbar.intersect, reason: t(NEEDS_TWO), run: bool('intersect')},
 ];
 return rows;
}

/** The Arrange menu. */
export function ArrangeMenu() {
 return <Dropdown id="arrangeMenu" label={t('Arrange')} rows={useArrangeRows()} />;
}

/** The state word a toggle row shows, so its on or off state is visible text as well as the pressed flag. */
function onOff(on: boolean): string {
 return on ? t('On') : t('Off');
}

/** The View rows for grid and snap: Grid (dots on the canvas), the grid spacing, Snap and Snap to objects. The toggles carry
 * aria-pressed, so a screen reader hears their state. Used by the phone Menu and the compact desktop View menu. */
export function useGridSnapRows(): Row[] {
 const shown = useSyncExternalStore(gridShownState.subscribe, gridShownState.get);
 const snapOn = useSyncExternalStore(gridSnapState.subscribe, gridSnapState.get);
 const grid = useSyncExternalStore(gridState.subscribe, gridState.get);
 const snapObjects = useSyncExternalStore(snapObjState.subscribe, snapObjState.get);
 return [
  {id: 'menuGrid', label: t('Grid'), icon: 'i-grid', state: onOff(shown), pressed: shown, run: toggleGridShown},
  {id: 'menuGridSpacing', label: t('Grid spacing'), icon: 'i-grid-space', state: `${grid.value} mm`, run: () => {
    const spacings = GRID_SPACINGS;
    gridActions.choose(spacings[(spacings.indexOf(grid.value) + 1) % spacings.length]);
  }},
  {id: 'menuSnap', label: t('Snap'), icon: 'i-magnet', state: onOff(snapOn), pressed: snapOn, run: () => gridSnapActions.toggle()},
  {id: 'menuSnapObjects', label: t('Snap to objects'), icon: 'i-snap-obj', state: onOff(snapObjects), pressed: snapObjects, run: () => snapObjActions.toggle()},
 ];
}

/** The desktop-menu View menu, shown at compact widths (see useCompactLayout) where the grid chips are not on the canvas. */
export function ViewMenu() {
 return <Dropdown id="viewMenu" label={t('View')} rows={useGridSnapRows()} />;
}

/** The phone and tablet Menu: an icon button in the top bar opens a full-height sheet. It has a Command palette search field,
 * then View (Layers, Properties and the 2D, Stitches and 3D switch; a portrait tablet leaves these out, since they stay on
 * screen there), then the desktop menu groups in the desktop order (File, Edit, Arrange), then the drawing tools, nodes,
 * grid and zoom, and Settings and Help. Each group after View folds: its heading shows or hides its rows. Each row has an icon
 * and a short label. Keyboard shortcuts are not listed on phones. Every row runs the same command as its desktop counterpart.
 * On a phone the Menu is the only navigation: the canvas bar's commands and the More tools panel are listed here too. The File
 * group opens with the save status as its first line. */
const VIEW_ROWS = [
 {id: 'design', label: '2D', icon: 'i-view-2d'},
 {id: 'stitches', label: 'Stitches', icon: 'i-run'},
 {id: 'preview', label: '3D', icon: 'i-spiral'},
] as const;

/** The Edit rows a phone lists: the desktop Edit menu's rows minus the palette (which the search field opens). */
const PHONE_EDIT_ICONS: Record<string, string> = {
 menuUndo: 'i-undo', menuRedo: 'i-redo', menuCut: 'i-cut', menuCopy: 'i-copy-text', menuPaste: 'i-paste', menuDuplicate: 'i-copy',
 menuSelectAll: 'i-select-all', menuRepeat: 'i-repeat', menuDelete: 'i-delete',
};

/** The icon each Arrange row shows on a phone. Front and back have their own sprites, so no two rows share one. */
const PHONE_ARRANGE_ICONS: Record<string, string> = {
 menuAlignLeft: 'i-al-left', menuAlignHCenter: 'i-al-hcenter', menuAlignRight: 'i-al-right', menuAlignTop: 'i-al-top',
 menuAlignVCenter: 'i-al-vcenter', menuAlignBottom: 'i-al-bottom', menuDistributeH: 'i-dist-h', menuDistributeV: 'i-dist-v',
 menuFlipH: 'i-flip-h', menuFlipV: 'i-flip-v', menuToFront: 'i-to-front', menuToBack: 'i-to-back',
 menuSubtract: 'i-subtract', menuUnion: 'i-union', menuIntersect: 'i-intersect',
};

/** Where Help goes. The editor has no help pages of its own, so it opens the project's README. */
const HELP_URL = 'https://github.com/josei/welcome-embroidery#readme';

export function PhoneMenu() {
 const photoInput = useRef<HTMLInputElement>(null);
 const tablet = useTabletBar();
 const phone = usePhoneWidth();
 const wideLandscape = useWideLandscapeTablet();
 // A tablet's bar carries Undo, Redo, Save, Export, the view switch and (in the wide landscape window) New, Open and Import, so the
 // Menu lists each of them only where the bar does not. Each command has one route on the screen.
 const edit = useEditRows()
  .filter((r): r is Entry => typeof r === 'object' && 'id' in r && r.id in PHONE_EDIT_ICONS)
  .filter(r => !(tablet && (r.id === 'menuUndo' || r.id === 'menuRedo')))
  .map(r => ({...r, key: undefined, icon: PHONE_EDIT_ICONS[r.id]}));
 const arrange = useArrangeRows()
  .map(r => typeof r === 'object' && 'id' in r ? {...r, key: undefined, icon: PHONE_ARRANGE_ICONS[r.id]} : r);
 const view = useSyncExternalStore(viewMode.subscribe, viewMode.get);
 const gridRows = useGridSnapRows();
 const sheet = useSyncExternalStore(phoneSheetState.subscribe, phoneSheetState.get);
 const landscapeRail = useLandscapeRail();
 const status = useSyncExternalStore(statusState.subscribe, statusState.get);
 const saveDoc = useSyncExternalStore(documentState.subscribe, documentState.get);
 const saveMark = useSyncExternalStore(saveState.subscribe, saveState.get);
 const agent = useSyncExternalStore(agentLinkState.subscribe, agentLinkState.get);
 const actions = useSyncExternalStore(actionState.subscribe, actionState.get);
 const nodes = useSyncExternalStore(nodeButtonsState.subscribe, nodeButtonsState.get);
 const selectAdd = useSyncExternalStore(multiSelectState.subscribe, multiSelectState.get);
 const reasonCtx = useReasonContext();
 // Which groups are unfolded when the Menu opens. With an object selected, View (Layers and the view switch) and Arrange open, since
 // Arrange's rows act on the selection. With nothing selected only File opens, so New, Open and Export are visible at once on every
 // phone size, including landscape where a second open group would push New below the fold. View stays one tap away.
 // A tap on a heading shows or hides its rows.
 // File is the only group open by default, in both states: at 844×390 the list is 345 px tall, and New must show without a scroll.
// View, Arrange and the rest open with a tap on their heading.
const defaultUnfolded = (): Record<string, boolean> => ({File: true});
 const [unfolded, setUnfolded] = useState<Record<string, boolean>>(() => defaultUnfolded());
 const group = (name: string, groupRows: Row[], status?: {icon: string; word?: string; label: string}, oneReason?: boolean): Row[] => {
  const open = Boolean(unfolded[name]);
  const id = `menuSection-${name.replace(/\W+/g, '-')}`;
  return [{heading: t(name), section: {id, open, toggle: () => setUnfolded(u => ({...u, [name]: !open})), status, oneReason}}, ...(open ? groupRows : [])];
 };
 // The reason a disabled row gives. Every disabled row has one; the generic line is only a fallback.
 const why = (id: string) => menuReason(id, reasonCtx) ?? t(NEEDS_ONE);
 const viewRows: Row[] = VIEW_ROWS.map(v => ({
  id: `menuView-${v.id}`, label: t(v.label), icon: v.icon, state: view === v.id ? t('Shown now') : undefined, run: () => viewActions.choose(v.id),
 }));
 // A portrait tablet always shows Layers, Properties and the 2D, Stitches and 3D switch on screen, so the Menu leaves them out.
 // With an object selected, the selection bar's Properties control is the phone's one route, so the Menu row is listed only
 // when nothing is selected: that is the only phone route to the Document section (hoop preset, size, rotate).
 const menuPropertiesRows: Row[] = reasonCtx.count === 0 ? [
  {id: 'menuProperties', label: t('Properties'), icon: 'i-sliders', state: sheet === 'properties' ? t('Shown now') : undefined, run: () => togglePhoneSheet('properties')},
 ] : [];
 const panelAndViewRows: Row[] = tablet ? [] : group('View', [
  {id: 'menuLayers', label: t('Layers'), icon: 'i-layers', state: sheet === 'layers' ? t('Shown now') : undefined, run: () => togglePhoneSheet('layers')},
  ...menuPropertiesRows,
  ...viewRows,
 ]);
 // The drawing tools the canvas bar and More tools panel held on a phone. They run the same commands as those controls.
 // The add-to-selection row is listed on a tablet only: a phone's selection bar carries the toggle, so the Menu leaves it out there.
 const addSelectRow: Entry[] = tablet ? [
  {id: 'menuSelectAdd', label: t('Tap to add to selection'), icon: 'i-select-add', pressed: selectAdd, state: onOff(selectAdd), run: () => multiSelectState.set(!selectAdd)},
 ] : [];
 const toolRows: Entry[] = [
  ...addSelectRow,
  ...(landscapeRail ? [] : [{id: 'menuEllipse', label: t('Ellipse'), icon: 'i-ellipse', run: () => { toolActions.press('select'); toolbarActions.addShape('ellipse'); }}]),
  {id: 'menuPolygon', label: t('Polygon'), icon: 'i-polygon', run: () => toolActions.press('polygon')},
  {id: 'menuStar', label: t('Star'), icon: 'i-star', run: () => toolActions.press('star')},
  {id: 'menuPen', label: t('Pen'), icon: 'i-pen', run: () => toolActions.press('pen')},
  {id: 'menuTrace', label: t('Trace'), icon: 'i-trace', run: () => setTraceDialogOpen(true)},
  {id: 'menuPhoto', label: t('Photo stitch'), icon: 'i-photo', run: () => photoInput.current?.click()},
  // Measure left the phone dock for the Menu, beside the other shape tools.
  {id: 'menuMeasure', label: t('Measure'), icon: 'i-measure', run: () => toolActions.press('measure')},
 ];
 // Path-node commands. Each one needs a path with a node selected, and says which of those is missing.
 const nodeRows: Entry[] = [
  {id: 'menuEditNodes', label: t('Edit nodes'), icon: 'i-node-edit', disabled: actions.editNodes, reason: why('menuEditNodes'), run: () => toolbarActions.editNodes()},
  {id: 'menuNodeAdd', label: t('Add node'), icon: 'i-node-add', disabled: nodes.add, reason: why('menuNodeAdd'), run: () => nodeActions.add()},
  {id: 'menuNodeDelete', label: t('Delete node'), icon: 'i-node-del', disabled: nodes.del, reason: why('menuNodeDelete'), run: () => nodeActions.del()},
  {id: 'menuNodeSmooth', label: t('Smooth node'), icon: 'i-node-smooth', disabled: nodes.smooth, reason: why('menuNodeSmooth'), run: () => nodeActions.smooth()},
  {id: 'menuNodeCorner', label: t('Corner node'), icon: 'i-node-corner', disabled: nodes.corner, reason: why('menuNodeCorner'), run: () => nodeActions.corner()},
 ];
 const arrangeBarRows: Entry[] = [
  {id: 'menuGroup', label: t('Group'), icon: 'i-group', disabled: actions.group, reason: why('menuGroup'), run: () => toolbarActions.group()},
  {id: 'menuUngroup', label: t('Ungroup'), icon: 'i-ungroup', disabled: actions.ungroup, reason: why('menuUngroup'), run: () => toolbarActions.ungroup()},
  {id: 'menuClip', label: t('Clip'), icon: 'i-clip', disabled: actions.clip, reason: why('menuClip'), run: () => selectionToolbarActions.clip()},
  {id: 'menuUnclip', label: t('Release clip'), icon: 'i-unclip', disabled: actions.unclip, reason: why('menuUnclip'), run: () => selectionToolbarActions.unclip()},
  {id: 'menuTextOnPath', label: t('Text on path'), icon: 'i-text-path', disabled: actions.textOnPath, reason: why('menuTextOnPath'), run: () => selectionToolbarActions.textOnPath()},
  {id: 'menuTextOffPath', label: t('Detach text'), icon: 'i-text-detach', disabled: actions.textOffPath, reason: why('menuTextOffPath'), run: () => selectionToolbarActions.textOffPath()},
 ];
 // The Avisos row opens the issues sheet, the only route to the sewing tips on a phone or a portrait tablet. It shows only when
 // there is a tip or an issue to read.
 const issuesRows: Row[] = !status.issuesHidden ? [
  {id: 'menuIssues', label: t('Issues'), icon: status.issuesWarning ? 'i-issues' : 'i-tip', state: status.issuesText, run: () => issuesSheetState.set(true)},
 ] : [];
 const settingsHint = agent.active ? t('Settings: agent connected') : agent.waiting ? t('Settings: waiting for agent') : undefined;
 const rows: Row[] = [
  ...issuesRows,
  {id: 'menuCommandPalette', label: t('Command palette'), icon: 'i-search', className: 'menu-search', run: () => setPaletteOpen(true)},
  ...panelAndViewRows,
  ...group('File', [
   // The file inputs are hidden in the header; a click on them opens the same pickers as the Open and Import buttons did.
   ...(tablet && wideLandscape ? [] : [
    {id: 'menuNew', label: t('New'), icon: 'i-new', run: () => newProject()},
    {id: 'menuOpen', label: t('Open'), icon: 'i-open', run: () => document.getElementById('file')?.click()},
    {id: 'menuImport', label: t('Import'), icon: 'i-import', run: () => document.getElementById('machineFile')?.click()},
   ]),
   // On a tablet Save and Export are in the bar, so only Save As stays here.
   ...saveRows().filter((r): r is Entry => typeof r === 'object' && 'id' in r && (!tablet || r.id !== 'menuSave'))
    .map(r => ({...r, label: r.id === 'menuSave' ? t('Save') : t('Save As'), icon: r.id === 'menuSave' ? 'i-save' : 'i-save-as', hint: undefined})),
   ...(tablet ? [] : [{id: 'menuExport', label: t('Export'), icon: 'i-export', run: () => openExportDialog()}]),
  ], {
   // The save status is an indicator on the File heading, not a row: its glyph shows the state and its label gives the sentence.
   icon: saveStatusIcon(saveDoc.dirty, saveMark.savedAt, saveMark.savedFileName),
   word: saveStatusShortWord(saveDoc.dirty, saveMark.savedAt, saveMark.savedFileName, t),
   label: saveStatusWords(saveDoc.dirty, saveMark.savedAt, saveMark.savedFileName, t),
  }),
  ...group('Edit', edit),
  ...group('Tools', toolRows),
  ...group('Nodes', nodeRows),
  // Organize shows its reason once, as the section's line; its disabled rows keep their glyph and word.
  ...group('Arrange', [...arrange, ...arrangeBarRows], undefined, true),
  ...group('Grid and zoom', [
   ...gridRows,
   {id: 'menuFitHoop', label: t('Fit hoop'), icon: 'i-fit', run: () => zoomActions.fitHoop()},
  ]),
  ...group('Settings and Help', [
   // The tablet bar has no Help or Settings buttons, so the Menu carries the shortcut sheet and Settings.
   ...(tablet ? [{id: 'menuKeys', label: t('Keyboard shortcuts'), icon: 'i-keys', run: () => setShortcutsOpen(true)}] : []),
   {id: 'menuSettings', label: t('Settings'), icon: 'i-gear', hint: settingsHint, run: () => setSettingsOpen(true)},
   {id: 'menuMessages', label: t('Messages'), icon: 'i-msg', run: () => toastActions.setLogOpen(true)},
   {id: 'menuHelp', label: t('Help'), icon: 'i-help', run: () => window.open(HELP_URL, '_blank', 'noopener')},
  ]),
 ];
 return (
  <>
   <Dropdown id="phoneMenu" label={t('Menu')} triggerLabel={status.issuesHidden ? t('Menu') : `${t('Menu')} · ${status.issuesText}`} iconOnly rows={rows}
   badge={status.issuesHidden ? null : <span className={status.issuesWarning ? 'chrome-badge warning' : 'chrome-badge'} aria-hidden="true">{status.issuesWarning ? <svg className="icon" aria-hidden="true" focusable="false" style={{width: 10, height: 10, display: 'inline-block', verticalAlign: -1, marginRight: 2}}><use href="#i-issues" /></svg> : null}{status.issuesCount}</span>}
   onOpen={() => setUnfolded(defaultUnfolded())} />
   <input ref={photoInput} type="file" accept="image/*" hidden id="menuPhotoFile" onChange={event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void addPhoto(file);
   }} />
  </>
 );
}

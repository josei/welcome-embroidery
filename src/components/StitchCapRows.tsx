import {stitchRowsState} from '../stitchRowsState.js';
import {documentState} from '../documentState.js';
import {useSyncExternalStore} from 'react';
import {capRowsActions, capRowsState} from '../capRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {IconSelect} from './IconSelect';
import {stitchChoiceActions, stitchChoicesState} from '../stitchChoicesState.js';
import {FormButton, FormChoice, FormNumberRow, FormToggle, numberPlaceholder} from './FormControls';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
const CAP_ENDS = [
 {value: 'butt', label: 'Flat ends', short: 'Flat', icon: 'i-cap-butt'},
 {value: 'round', label: 'Round ends', short: 'Round', icon: 'i-cap-round'},
 {value: 'square', label: 'Square ends', short: 'Square', icon: 'i-cap-square'},
];
const JOIN_CORNERS = [
 {value: 'round', label: 'Rounded corners', short: 'Rounded', icon: 'i-join-round'},
 {value: 'miter', label: 'Sharp corners', short: 'Sharp', icon: 'i-join-miter',
  hint: 'Mitered: the columns meet in a point, cut on the diagonal.'},
 {value: 'bevel', label: 'Bevelled corners', short: 'Bevelled', icon: 'i-join-bevel'},
];
const CAP_TILES = CAP_ENDS.map(o => ({value: o.value, label: o.label, short: o.short, glyph: o.icon}));
const JOIN_TILES = JOIN_CORNERS.map(o => ({value: o.value, label: o.label, short: o.short, glyph: o.icon, hint: o.hint}));

export function StitchCapRows() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const cap = useSyncExternalStore(capRowsState.subscribe, capRowsState.get);
 const appliqueWidth = useDecimalNumber(cap.appliqueWidth, text => capRowsActions.commit('appliqueWidth', text), {min: 1, max: 8});
 // A blank compensation follows the document, so the document's value shows as the field's hint.
 const docCompensation = String(useSyncExternalStore(documentState.subscribe, documentState.get).doc.settings?.compensation ?? '');
 const compensation = useDecimalNumber(cap.compensation, text => capRowsActions.commit('compensation', text), {min: 0, max: 2}, {allowEmpty: true});
 const nodeWidth = useDecimalNumber(cap.nodeWidth, text => capRowsActions.commit('nodeWidth', text), {min: 0.5, max: 12});
   const choices = useSyncExternalStore(stitchChoicesState.subscribe, stitchChoicesState.get);
   return (
<>
   <FormChoice id="cap" rowId="capRow" hidden={rows.capRow} label="Line ends" options={CAP_TILES} value={choices.cap}
    onChange={v => stitchChoiceActions.choose('cap', v)} />
   <FormChoice id="join" rowId="joinRow" hidden={rows.joinRow} label="Corners" options={JOIN_TILES} value={choices.join}
    onChange={v => stitchChoiceActions.choose('join', v)} />
   <FormNumberRow id="nodeWidth" rowId="nodeWidthRow" hidden={rows.nodeWidthRow} label="Node width" ariaLabel="Node width" field={nodeWidth}
    title="Select a node of the satin path in node-edit mode, then set the column width there; the width eases between nodes" />
   <FormButton id="widthClear" rowId="widthClearRow" hidden={rows.widthClearRow} onClick={() => capRowsActions.clearWidth()}
    title="Remove the per-node widths and go back to one width">Clear node widths</FormButton>
   <FormToggle id="applique" rowId="appliqueRow" hidden={rows.appliqueRow} label="Appliqué" checked={cap.applique}
    onChange={v => capRowsActions.choose('applique', v)} title="Appliqué: sews a placement line, stops for the fabric, tacks it down, stops to trim, then covers the edge with satin (the area is not filled)" />
   <FormNumberRow id="appliqueWidth" rowId="appliqueWidthRow" hidden={rows.appliqueWidthRow} label="Cover width" ariaLabel="Cover width" field={appliqueWidth} />
   <div id="compRow" hidden={rows.compRow}>
    <FormNumberRow id="compensation" label="Pull compensation" ariaLabel="Pull compensation" field={compensation} placeholder={numberPlaceholder(docCompensation)}
     title="Overrides the document pull compensation for this object; leave empty to use the document value" />
    <FormButton id="compUseDoc" hidden={cap.compensation === ''} onClick={() => capRowsActions.commit('compensation', '')}>Use document value</FormButton>
   </div>
  </>
 );
}
